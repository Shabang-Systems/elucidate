use super::*;

#[test]
fn frame_template_keeps_the_displayed_children_after_reopening() {
    let mut f = Fixture::new();
    f.replace(
        "slides.org",
        "* Sample\n** Frame\n*** Frame\n**** Text\nWide\n*** Circle\n* Copy\n** Frame\n",
    );
    let scene = &f.0.history.current().scene;
    let [source, _, label, circle, target]: [String; 5] =
        scene.object_order.clone().try_into().unwrap();
    let [first, second]: [String; 2] = scene.order.clone().try_into().unwrap();
    f.replace("warp.lisp", &format!(
        r#"(:version 1 :transitions (("{first}" (:changes (("{label}" (:stretch (1.5 1.0) :frame-offset (16.0 8.0))) ("{circle}" (:show nil)))))))"#
    ));
    assert_eq!(f.0.issue, None);
    f.edit(json!({"type":"saveTemplate","id":source,"name":"Wide"}));
    f.edit(json!({"type":"applyTemplate","id":target,"name":"Wide"}));
    let reopened = Session::open(f.0.root.clone(), 800.);
    assert_eq!(reopened.issue, None);
    for session in [&f.0, &reopened] {
        let scene = &session.history.current().scene;
        let visible = scene.evaluate(&second, 0, 1.).unwrap();
        let ids = &visible.object_order;
        let copy = &visible.objects[&ids[6]].playback;
        assert_eq!(copy.stretch, Some([1.5, 1.]));
        assert_eq!(copy.frame_offset, Some([16., 8.]));
        assert!(!visible.objects[&ids[7]].playback.show);
        assert!(!scene.animation.sequences.contains_key(&second));
    }
}

#[test]
fn keyframes_introduce_drawables_and_keep_stable_uuids() {
    let mut f = Fixture::new();
    let source = "* Demo\n** Rectangle\n** Keyframe: Reveal :click:\n*** Frame\n**** Text\nNested\n*** Circle\n** Keyframe :auto:\n:PROPERTIES:\n:DELAY: 0.25\n:END:\nGoodbye\n";
    f.replace("slides.org", source);
    assert_eq!(f.0.issue, None);
    let doc = f.0.history.current().clone();
    let scene = &doc.scene;
    let steps = &scene.animation.sequences[&scene.order[0]];
    assert_eq!(steps.len(), 2);
    assert_eq!(steps[0].name, "Reveal");
    assert!(!steps[0].automatic);
    assert!(steps[1].automatic);
    assert_eq!(steps[1].delay, 0.25);
    let ids = &scene.object_order;
    assert_eq!(ids.len(), 5);
    assert_eq!(scene.animation.introduced.len(), 3);
    assert_eq!(scene.animation.introduced[&ids[1]], steps[0].id);
    assert_eq!(scene.animation.introduced[&ids[3]], steps[0].id);
    assert_eq!(scene.animation.introduced[&ids[4]], steps[1].id);
    assert_eq!(scene.objects[&ids[2]].frame.as_ref(), Some(&ids[1]));
    let raw = Files::read(&f.0.root).unwrap();
    assert_eq!(raw.org.matches("[[file:warp.lisp::").count(), 2);
    assert!(raw.org.contains("*** Circle [[file:layout.lisp::"));
    assert!(raw.org.contains("**** Text [[file:layout.lisp::"));
    assert!(raw.warp.contains(&steps[0].id));
    assert!(!raw.lisp.contains(&steps[0].id));
    f.replace("slides.org", source);
    assert!(f.0.history.current() == &doc);
    let restored = Session::open(f.0.root.clone(), 800.);
    assert_eq!(restored.issue, None);
    assert!(restored.history.current() == &doc);
}

#[test]
fn transitions_round_trip_external_changes_and_undo() {
    let mut f = Fixture::new();
    f.replace("slides.org", "* Demo\n** Circle\n** Keyframe\n");
    let scene = &f.0.history.current().scene;
    let key = &scene.animation.sequences[&scene.order[0]][0].id;
    let object = &scene.object_order[0];
    let before = Files::read(&f.0.root).unwrap();
    let source = format!(
        r#"(:version 1 :transitions (("{key}" (:duration 0.6 :ease "linear" :changes (("{object}" (:x 500 :show t :timing (:ease "linear" :duration 0.6 :temporary-opacity 0.4))))))))"#
    );
    let (object, key) = (object.clone(), key.clone());
    f.replace("warp.lisp", &source);
    assert_eq!(f.0.issue, None);
    let doc = f.0.history.current().clone();
    assert_eq!(
        doc.scene.animation.transitions[&key].changes[&object]["x"],
        500
    );
    let slide = &doc.scene.order[0];
    assert_eq!(doc.scene.animation.sequences[slide].len(), 1);
    let opacity = |t| doc.scene.evaluate(slide, 1, t).unwrap().objects[&object].playback.opacity;
    assert_eq!(opacity(0.01), 0.4);
    assert_eq!(opacity(1.), 1.);
    assert_eq!(Files::read(&f.0.root).unwrap().org, before.org);
    f.0.history.undo();
    f.0.refresh();
    assert_eq!(Files::read(&f.0.root).unwrap().warp, before.warp);
    f.0.history.redo();
    f.0.refresh();
    let restored = Session::open(f.0.root.clone(), 800.);
    assert_eq!(restored.issue, None);
    assert!(restored.history.current() == &doc);
    f.replace("warp.lisp", "(:version 1 :transitions (");
    assert!(f.0.issue.as_ref().unwrap().contains("warp.lisp"));
    assert!(f.0.history.current() == &doc);
    assert_eq!(
        Files::read(&f.0.root).unwrap().warp,
        "(:version 1 :transitions ("
    );
    fs::remove_file(f.0.root.join("warp.lisp")).unwrap();
    f.0.refresh();
    assert_eq!(f.0.issue, None);
    assert_eq!(
        f.0.history.current().scene.animation.transitions[&key].duration,
        0.6
    );
}

#[test]
fn group_sequence_retains_spatial_hierarchy_and_order() {
    let mut f = Fixture::new();
    let group = Uuid::new_v4();
    let key = Uuid::new_v4();
    f.replace("slides.org",&format!("* Demo\n** Frame\n*** Circle\n:PROPERTIES:\n:GROUPS: {group}\n:APPEAR: {key}\n:END:\n*** Line\n:PROPERTIES:\n:GROUPS: {group}\n:END:\n** Keyframe: Go :auto:\n:PROPERTIES:\n:OWNER: {group}\n:ID: {key}\n:END:\n"));
    assert_eq!(f.0.issue, None);
    let doc = f.0.history.current();
    assert_eq!(
        doc.scene.animation.sequences[&doc.scene.order[0]][0].id,
        key.to_string()
    );
    let raw = Files::read(&f.0.root).unwrap();
    assert!(!raw.org.contains(":OWNER:"));
    assert!(raw.org.contains(&format!(":APPEAR: {key}")));
    let restored = Session::open(f.0.root.clone(), 800.);
    assert_eq!(restored.issue, None);
    assert!(restored.history.current() == doc);
}

#[test]
fn copied_sequences_target_their_own_children() {
    let mut f = Fixture::new();
    f.replace("slides.org", "* Demo\n** Keyframe: Enter\n*** Circle\n");
    let doc = f.0.history.current();
    let id = &doc.scene.object_order[0];
    let cel = &doc.scene.animation.sequences[&doc.scene.order[0]][0].id;
    f.replace("warp.lisp",&format!(r#"(:version 1 :transitions (("{cel}" (:duration 0.8 :ease "linear" :changes (("{id}" (:opacity 0.4)))))))"#));
    let raw = Files::read(&f.0.root).unwrap();
    let start = raw.org.find("\n* Demo").unwrap() + 1;
    f.replace("slides.org", &format!("{}{}", raw.org, &raw.org[start..]));
    assert_eq!(f.0.issue, None);
    let doc = f.0.history.current();
    assert_eq!(doc.scene.order.len(), 2);
    for slide in &doc.scene.order {
        let id = &doc.scene.slides[slide].children[0];
        let cel = &doc.scene.animation.sequences[slide][0].id;
        assert_eq!(&doc.scene.animation.introduced[id], cel);
        assert_eq!(
            doc.scene.animation.transitions[cel].changes[id]["opacity"],
            0.4
        );
    }
}

#[test]
fn transition_changes_distinguish_clear_empty_and_false() {
    let patch = json!({"changes":[["id",{"style":{"endCap":null},"show":false,"motion":{},"paragraphs":[]}]]});
    let text = sexp::encode(&patch).unwrap();
    assert_eq!(sexp::decode::<Value>(&text).unwrap(), patch);
}

#[test]
fn exposed_handles_bindings_morphs_and_custom_curves_survive_reopening() {
    let mut f = Fixture::new();
    f.replace(
        "slides.org",
        "* Slide\n** Text\nA B\n** Text\nB A\n** Keyframe\n** Keyframe\n",
    );
    let scene = &f.0.history.current().scene;
    let owner = &scene.order[0];
    let from = &scene.object_order[0];
    let to = &scene.object_order[1];
    let keys = &scene.animation.sequences[owner];
    let k = &keys[0].id;
    let after = &keys[1].id;
    let link = Uuid::new_v4().to_string();
    let mut animation = json!(&scene.animation);
    animation["handles"] = json!([{"id":Uuid::new_v4().to_string(),"owner":owner,"object":from,"property":"x","x":2,"y":5,"start":k}]);
    animation["transitions"][k] = json!({
        "duration":0.6, "ease":"custom", "curve":[0.2,0.7,0.3,0.9],
        "changes":{(from):{"x":680,"timing":{"ease":"linear"}},(to):{"timing":{"ease":"bezier","curve":[0.25,0.1,0.25,1.0]}}},
        "morphs":[{"from":from,"to":to,"mode":"move","unit":"word","matching":"manual","anchors":[[0,1],[1,0]]}],
        "connect":[{"source":from,"target":to,"property":"x","targetProperty":"y","offset":15,"id":link}]
    });
    let zero = json!({"x":0,"y":0});
    animation["transitions"][after] = json!({"disconnect":[link],"changes":{(to):{"motion":{"nodes":[
        {"at":0,"x":0,"y":0,"incoming":zero,"handle":zero},
        {"at":0.375,"independent":true,"x":10,"y":-45,"incoming":zero,"handle":{"x":20,"y":3}},
        {"at":1,"x":0,"y":0,"incoming":zero,"handle":zero}
    ]}}}});
    animation["transitions"][after]["changes"][to]["timing"] =
        json!({"ease":"smooth","ramp":[0.35,0.45],"rampRange":[0.125,0.87]});
    let raw = Files::read(&f.0.root).unwrap();
    f.edit(json!({"type":"animate","animation":animation}));
    let updated = Files::read(&f.0.root).unwrap();
    assert_eq!(updated.org, raw.org);
    assert_eq!(updated.lisp, raw.lisp);
    assert!(updated.warp.contains(":target-property"));
    assert!(updated.warp.contains(":ramp-range"));
    assert!(updated.warp.find(":transitions") < updated.warp.find(":handles"));
    let restored = Session::open(f.0.root.clone(), 800.);
    assert_eq!(restored.issue, None);
    assert!(restored.history.current() == f.0.history.current());
}

#[test]
fn invalid_animation_directives_leave_the_edited_file_in_place() {
    let mut f = Fixture::new();
    for source in [
        "* Slide\n** Keyframe\n:PROPERTIES:\n:DELAY: -1\n:END:\n",
        "* Slide\n** Keyframe\n:PROPERTIES:\n:OWNER: 89cf7cf1-faf7-41f3-86a8-8039b0ede2cf\n:END:\n",
        "* Slide\n** Keyframe\n:PROPERTIES:\n:DELAY: 1\n:DELAY: 2\n:END:\n",
        "* Slide\n** Text\n:PROPERTIES:\n:APPEAR: 89cf7cf1-faf7-41f3-86a8-8039b0ede2cf\n:END:\n",
    ] {
        f.replace("slides.org", source);
        assert!(f.0.issue.is_some());
        assert_eq!(Files::read(&f.0.root).unwrap().org, source);
        assert!(f.0.history.current().scene.order.is_empty());
    }
}

#[test]
fn playheads_survive_reopening_without_writing_animation_or_history() {
    let mut f = Fixture::new();
    f.replace(
        "slides.org",
        "* First\n** Keyframe\n*** Circle\n* Other\n** Keyframe\n*** Rectangle\n",
    );
    let original = Files::read(&f.0.root).unwrap();
    let scene = &f.0.history.current().scene;
    let positions = scene
        .order
        .iter()
        .map(|id| (id.clone(), scene.animation.sequences[id][0].id.clone()))
        .collect::<HashMap<_, _>>();
    let count = f.0.history.tree().count();
    f.0.remember(positions.clone()).unwrap();
    assert_eq!(count, f.0.history.tree().count());
    assert!(Files::read(&f.0.root).unwrap() == original);
    let restored = Session::open(f.0.root.clone(), 800.);
    assert_eq!(restored.positions, positions);
    let base = &restored.history.current().scene;
    let shown = base.evaluate_at("", 0, 1., &restored.positions).unwrap();
    assert!(shown.objects.values().all(|o| o.playback.show));
    let previous = base
        .evaluate_at(&base.order[0], 0, 1., &restored.positions)
        .unwrap();
    assert!(!previous.objects[&base.object_order[0]].playback.show);
    assert!(previous.objects[&base.object_order[1]].playback.show);
}

#[test]
fn design_edits_follow_each_visible_slide_across_history_and_reopen() {
    let mut f = Fixture::new();
    f.replace("slides.org","* One\n** Circle\n** Text\nOriginal\n** Keyframe\n* Two\n** Circle\n** Keyframe\n** Keyframe\n");
    let base = f.0.history.current().scene.clone();
    let [a, text, b]: [String; 3] = base.object_order.clone().try_into().unwrap();
    let positions = base
        .order
        .iter()
        .enumerate()
        .map(|(i, id)| (id.clone(), base.animation.sequences[id][i].id.clone()))
        .collect::<HashMap<_, _>>();
    f.0.remember(positions.clone()).unwrap();
    let style = json!({"fill":"#B9314F","stroke":"#0D1821","strokeWidth":2});
    f.edit(json!({"type":"setStyle","styles":{(a.clone()):style,(b.clone()):style}}));
    f.edit(json!({"type":"setText","id":text,"text":"Edited"}));
    f.edit(json!({"type":"setBackground","id":base.order[0],"color":"#A0EEC0"}));
    f.edit(json!({"type":"setPlacement","id":a,"field":"opacity","value":0.4}));
    f.edit(json!({"type":"setPlacement","id":a,"field":"opacity","value":0.7}));
    f.0.history.undo();
    assert_eq!(
        f.0.history.current().scene.objects[&a].playback.opacity,
        0.4
    );
    f.0.history.redo();
    f.0.refresh();
    let restored = Session::open(f.0.root.clone(), 800.);
    assert_eq!(restored.issue, None);
    let scene = &restored.history.current().scene;
    assert_eq!(scene.animation, base.animation);
    assert_eq!(scene.objects[&a].playback.opacity, 0.7);
    assert_eq!(json!(scene.objects[&text])["content"]["text"], "Edited");
    assert_eq!(
        scene.slides[&base.order[0]].background.as_deref(),
        Some("#A0EEC0")
    );
    let visible = scene.evaluate_at("", 0, 1., &restored.positions).unwrap();
    for id in [&a, &b] {
        assert_eq!(json!(visible.objects[id])["style"]["fill"], "#B9314F");
    }
    assert_eq!(visible.objects[&a].playback.opacity, 0.7);
    assert_eq!(json!(visible.objects[&text])["content"]["text"], "Edited");
    assert_eq!(
        visible.slides[&base.order[0]].background.as_deref(),
        Some("#A0EEC0")
    );
}

#[test]
fn inline_text_ranges_round_trip_and_undo_as_one_edit() {
    let mut f = Fixture::new();
    f.replace("slides.org", "* Slide\n** Text\nBefore\n** Keyframe\n");
    let base = f.0.history.current().scene.clone();
    let id = &base.object_order[0];
    let runs = json!([{"start":2,"end":6,"bold":true,"italic":true,"underline":true,"casing":"small-caps"}]);
    f.edit(json!({"type":"setText","id":id,"text":"😀word","runs":runs}));
    let restored = Session::open(f.0.root.clone(), 800.);
    assert_eq!(restored.issue, None);
    assert_eq!(
        json!(restored.history.current().scene.objects[id])["style"]["typography"]["runs"],
        runs
    );
    let slide = &base.order[0];
    f.0.remember(HashMap::from([(
        slide.clone(),
        base.animation.sequences[slide][0].id.clone(),
    )]))
    .unwrap();
    f.edit(json!({"type":"setText","id":id,"text":"😀word","runs":[{"start":2,"end":4,"strikethrough":true}]}));
    let restored = Session::open(f.0.root.clone(), 800.);
    assert_eq!(restored.issue, None);
    let scene = &restored.history.current().scene;
    let mid = scene.evaluate_at("", 0, 1., &restored.positions).unwrap();
    assert_eq!(
        json!(mid.objects[id])["style"]["typography"]["runs"][0]["end"],
        4
    );
    f.0.history.undo();
    assert_eq!(
        json!(f.0.history.current().scene.objects[id])["style"]["typography"]["runs"],
        runs
    );
    f.0.history.undo();
    assert_eq!(f.0.history.current().scene.objects, base.objects);
}

#[test]
fn measured_angle_drives_an_attached_object_through_a_quarter_turn() {
    let mut f = Fixture::new();
    f.replace(
        "slides.org",
        "* Dial\n** Circle\n** Keyframe\n** Keyframe\n",
    );
    let scene = &f.0.history.current().scene;
    let owner = scene.order[0].clone();
    let object = scene.object_order[0].clone();
    let k = &scene.animation.sequences[&owner][0].id;
    let [a, b, m] = std::array::from_fn(|_| Uuid::new_v4().to_string());
    let mut animation = json!(&scene.animation);
    let measure = json!({"widget":"measure","a":a,"b":b,"x":150,"y":100,"distance":100,"angle":0,"locks":{"distance":true,"angle":true}});
    animation["transitions"][&owner] = json!({"changes":{
        (&a):{"widget":"handle","x":100,"y":100,"locks":{"x":true,"y":true}},
        (&b):{"widget":"handle","x":200,"y":100,"object":object,"u":0.5,"v":0.5,"locks":{}},
        (&m):measure
    }});
    animation["transitions"][k] = json!({"ease":"linear","changes":{(&m):measure}});
    animation["transitions"][k]["changes"][&m]["angle"] = json!(90);
    let release = scene.animation.sequences[&owner][1].id.clone();
    let mut unlocked = animation["transitions"][k]["changes"][&m].clone();
    unlocked["locks"]["angle"] = json!(false);
    animation["transitions"][&release] = json!({"changes":{(&m):unlocked}});
    f.edit(json!({"type":"animate","animation":animation}));
    let files = Files::read(&f.0.root).unwrap();
    assert!(files.constraints.contains(":widget \"measure\""));
    assert!(!files.warp.contains(":widget"));
    assert!(files.warp.contains(":angle 90"));
    assert!(!files.warp.contains(":distance"));
    assert!(files.constraints.contains(&format!(":until \"{release}\"")));
    let restored = Session::open(f.0.root.clone(), 800.);
    assert_eq!(restored.issue, None);
    let scene = &restored.history.current().scene;
    assert_eq!(
        scene.animation.transitions[&release].changes[&m]["locks"]["angle"],
        false
    );
    for t in [1., 0.5, 0., 0.5] {
        let pose = scene.evaluate(&owner, 1, t).unwrap();
        let v = serde_json::to_value(&pose.objects[&object]).unwrap();
        let theta = t * std::f64::consts::FRAC_PI_2;
        for (axis, size, offset) in [("x", "width", theta.cos()), ("y", "height", theta.sin())] {
            let center = v[axis].as_f64().unwrap() + v[size].as_f64().unwrap() / 2.;
            assert!(
                (center - 100. - 100. * offset).abs() < 1e-6,
                "{t} {axis}: {center}"
            );
        }
    }
}

#[test]
fn linked_mechanisms_keep_their_ratios_during_playback() {
    let f = Fixture::new();
    let deck =
        std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../examples/mechanics.elucidation");
    for file in ["slides.org", "layout.lisp", "warp.lisp", "constraints.lisp"] {
        std::fs::copy(deck.join(file), f.0.root.join(file)).unwrap();
    }
    let session = Session::open(f.0.root.clone(), 800.);
    assert_eq!(session.issue, None);
    let scene = &session.history.current().scene;
    assert_eq!(scene.order.len(), 4);

    for (i, owner) in scene.order.iter().enumerate() {
        let step = &scene.animation.transitions[owner];
        let link = &step.connect[0];
        let endpoint = |measure: &str| {
            let b = step.changes[measure]["b"].as_str().unwrap();
            step.changes[b]["object"].as_str().unwrap()
        };
        let (a, b) = (endpoint(&link.source), endpoint(&link.target));
        for (frame, t, fraction) in [(1, 0., 0.), (1, 0.5, 0.5), (1, 1., 1.), (2, 1., 0.)] {
            let pose = scene.evaluate(owner, frame, t).unwrap();
            let (first, second) = (&pose.objects[a], &pose.objects[b]);
            let (actual, expected) = match i {
                0 => (
                    [first.height, second.height],
                    [170. + 320. * fraction, 490. - 320. * fraction],
                ),
                1 => (
                    [first.playback.rotation, second.playback.rotation],
                    [100. * fraction, -150. * fraction],
                ),
                2 => (
                    [first.playback.rotation, second.playback.rotation],
                    [-20. + 40. * fraction, 20. - 40. * fraction],
                ),
                _ => (
                    [first.local.y, second.local.y],
                    [347. + 320. * fraction, 607. - 160. * fraction],
                ),
            };
            for (value, want) in actual.into_iter().zip(expected) {
                assert!(
                    (value - want).abs() < 1e-6,
                    "{owner} frame {frame} at {t}: {actual:?} vs {expected:?}"
                );
            }
        }
    }
}

#[test]
fn slide_links_round_trip_without_adding_outline_frames() {
    let mut f = Fixture::new();
    f.replace(
        "slides.org",
        "* From\n** Circle\n* To\n** Circle\n* Other\n",
    );
    let scene = &f.0.history.current().scene;
    let slides = scene.order.clone();
    let objects = &scene.object_order;
    let mut animation = json!(scene.animation);
    let [a, b] = std::array::from_fn(|_| Uuid::new_v4().to_string());
    animation["start"] = json!(slides[0]);
    animation["ends"] = json!([slides[1], slides[2]]);
    for (id, to) in [(&a, &slides[1]), (&b, &slides[2])] {
        animation["slideLinks"][id] =
            json!({"from":slides[0],"to":to,"automatic":true,"delay":0.2});
        animation["transitions"][id] = json!({"duration":0.6});
    }
    animation["slideLinks"][&a]["stagedFade"] = json!(true);
    animation["slideLinks"][&b]["throughBlack"] = json!(true);
    animation["transitions"][&a]["morphs"] =
        json!([{"from": objects[0],"to": objects[1],"mode":"morph"}]);
    animation["transitions"][&a]["changes"] =
        json!({(objects[1].clone()):{"timing":{"ease":"linear","duration":1.2}}});
    f.edit(json!({"type":"animate","animation":animation}));
    let files = Files::read(&f.0.root).unwrap();
    assert!(files.warp.contains(":slide-links"));
    assert!(!files.org.contains("\n** Keyframe"));
    let loaded = Session::open(f.0.root.clone(), 800.);
    assert_eq!(loaded.issue, None);
    assert_eq!(loaded.history.current().scene, f.0.history.current().scene);
    f.edit(json!({"type":"deleteItems","ids":[slides[1]]}));
    let data = &f.0.history.current().scene.animation;
    assert!(!data.slide_links.contains_key(&a) && !data.transitions.contains_key(&a));
    assert!(data.slide_links.contains_key(&b));
    assert_eq!(data.ends, vec![slides[2].clone()]);
}

#[test]
fn save_text_template_then_seek_preserves_the_outgoing_keyframe_on_disk() {
    let mut f = Fixture::new();
    f.replace("slides.org", "* Slide\n** Text\nFirst\n** Keyframe\n");
    let base = f.0.history.current().scene.clone();
    let owner = &base.order[0];
    let label = &base.object_order[0];
    let frame = &base.animation.sequences[owner][0].id;
    f.0.remember(HashMap::from([(owner.clone(), frame.clone())]))
        .unwrap();
    f.edit(json!({"type":"pose","owner":owner,"index":1,
        "edit":{"type":"setText","id":label,"text":"Second"}}));
    f.edit(json!({"type":"saveTemplate","id":label,"name":"Heading"}));
    f.0.remember(HashMap::new()).unwrap();
    let restored = Session::open(f.0.root.clone(), 800.);
    assert_eq!(restored.issue, None);
    let scene = &restored.history.current().scene;
    assert_eq!(scene.objects, base.objects);
    assert_eq!(
        scene.animation.transitions[frame].changes[label]["content"]["text"],
        "Second"
    );
    let template = json!(scene.library.templates[0]);
    assert_eq!(template["objects"][0][1]["content"]["text"], "Second");
}

#[test]
fn slide_template_restores_the_timeline_after_the_source_is_deleted() {
    let mut f = Fixture::new();
    f.replace("slides.org", "* Demo\n** Circle\n** Keyframe: Reveal :auto:\n:PROPERTIES:\n:DELAY: 0.25\n:END:\n*** Text\nHello\n* Target\n** Keyframe: Old\n");
    let scene = &f.0.history.current().scene;
    let [source, target] = [scene.order[0].clone(), scene.order[1].clone()];
    let key = scene.animation.sequences[&source][0].id.clone();
    let circle = scene.object_order[0].clone();
    let mut animation = json!(scene.animation);
    animation["transitions"][&key] = json!({"duration":0.7,"changes":{circle:{"x":444.}}});
    f.edit(json!({"type":"animate","animation":animation}));
    f.edit(json!({"type":"saveTemplate","name":"Animated","id":source}));
    f.edit(json!({"type":"deleteItems","ids":[source]}));
    let restored = Session::open(f.0.root.clone(), 800.);
    assert_eq!(restored.issue, None);
    f.0 = restored;
    f.edit(json!({"type":"applyTemplate","name":"Animated","id":target}));
    let loaded = Session::open(f.0.root.clone(), 800.);
    assert_eq!(loaded.issue, None);
    let scene = &loaded.history.current().scene;
    let frames = &scene.animation.sequences[&target];
    assert_eq!(frames.len(), 1);
    assert_ne!(frames[0].id, key);
    assert_eq!(frames[0].delay, 0.25);
    assert!(frames[0].automatic);
    let children = &scene.slides[&target].children;
    assert_eq!(scene.animation.introduced[&children[1]], frames[0].id);
    assert_eq!(
        scene.evaluate(&target, 1, 1.).unwrap().objects[&children[0]]
            .local
            .x,
        444.
    );
    assert_ne!(scene.objects[&children[0]].local.x, 444.);
}

#[test]
fn page_field_survives_org_and_keeps_its_text_formatting() {
    let mut f = Fixture::new();
    f.replace("slides.org", "* Page\n** Text\nBefore\n");
    let id = f.0.history.current().scene.object_order[0].clone();
    let runs = json!([{"start":0,"end":10,"bold":true,"fill":"#B9314F"}]);
    f.edit(json!({"type":"setText","id":id,"text":"{{{page}}}","runs":runs}));
    let files = Files::read(&f.0.root).unwrap();
    assert!(files.org.contains("{{{page}}}"));
    let restored = Session::open(f.0.root.clone(), 800.);
    assert_eq!(restored.issue, None);
    let object = json!(restored.history.current().scene.objects[&id]);
    assert_eq!(object["content"]["text"], "{{{page}}}");
    assert_eq!(object["style"]["typography"]["runs"], runs);
}

#[test]
fn legacy_morph_links_rewrite_once_without_changing_object_pairs() {
    let mut f = Fixture::new();
    f.replace("slides.org", "* From\n** Circle\n* To\n** Circle\n");
    let scene = &f.0.history.current().scene;
    let slides = &scene.order;
    let objects = &scene.object_order;
    let id = Uuid::new_v4().to_string();
    let mut data = json!(scene.animation);
    data["slideLinks"][&id] = json!({"from":slides[0],"to":slides[1],"delay":0.25});
    data["transitions"][&id] = json!({"duration":0.7,"ease":"glide",
        "changes":{(slides[1].clone()):{"timing":{"ease":"glide","duration":0.7}}},
        "morphs":[{"from":objects[0],"to":objects[1],"mode":"morph"}]});
    f.edit(json!({"type":"animate","animation":data}));
    let original = Files::read(&f.0.root).unwrap().warp;
    let legacy = original.replace("\"glide\"", "\"morph\"");
    assert_ne!(legacy, original);
    fs::write(f.0.root.join("warp.lisp"), legacy).unwrap();
    let loaded = Session::open(f.0.root.clone(), 800.);
    assert_eq!(loaded.issue, None);
    let fixed = Files::read(&f.0.root).unwrap().warp;
    assert!(fixed.contains(":kind \"morph\""));
    assert!(fixed.contains(":mode \"morph\""));
    assert_eq!(fixed.matches(":ease \"glide\"").count(), 2);
    let reopened = Session::open(f.0.root.clone(), 800.);
    assert_eq!(
        loaded.history.current().scene,
        reopened.history.current().scene
    );
    assert_eq!(Files::read(&f.0.root).unwrap().warp, fixed);
}

#[test]
fn slide_template_keeps_its_key_zero_fill_when_inserted_mid_sequence() {
    let mut f = Fixture::new();
    f.replace(
        "slides.org",
        "* Source\n** Keyframe: Later\n* Target\n** Keyframe: Apply\n",
    );
    let scene = &f.0.history.current().scene;
    let [source, target] = [scene.order[0].clone(), scene.order[1].clone()];
    f.edit(json!({"type":"pose","owner":source,"index":0,
        "edit":{"type":"setBackground","id":source,"color":"#A0EEC0"}}));
    f.edit(json!({"type":"setBackground","id":target,"color":"#B9314F"}));
    f.edit(json!({"type":"saveTemplate","id":source,"name":"Mint"}));
    f.edit(json!({"type":"pose","owner":target,"index":1,
        "edit":{"type":"applyTemplate","id":target,"name":"Mint"}}));
    let loaded = Session::open(f.0.root.clone(), 800.);
    assert_eq!(loaded.issue, None);
    let scene = &loaded.history.current().scene;
    for (index, expected) in ["#B9314F", "#A0EEC0", "#A0EEC0"].into_iter().enumerate() {
        let pose = scene.evaluate(&target, index, 1.).unwrap();
        assert_eq!(pose.slides[&target].background.as_deref(), Some(expected));
    }
}

#[test]
fn keyed_slide_templates_replace_and_clear_gradient_geometry_on_reopen() {
    let mut f = Fixture::new();
    f.replace("slides.org", "* Plain\n* Target\n** Keyframe: Linear\n** Keyframe: Clear\n");
    let scene = &f.0.history.current().scene;
    let [plain, target] = [scene.order[0].clone(), scene.order[1].clone()];
    let radial = json!({"kind":"radial","color":"#112233","focus":[0.3,0.2],"ellipse":[0.5,0.4,0.8,0.5]});
    let linear = json!({"kind":"linear","color":"#112233","angle":15.0});
    f.edit(json!({"type":"saveTemplate","id":plain,"name":"Plain"}));
    f.edit(json!({"type":"setGradient","id":target,"gradient":radial}));
    f.edit(json!({"type":"pose","owner":target,"index":1,
        "edit":{"type":"setGradient","id":target,"gradient":linear}}));
    f.edit(json!({"type":"pose","owner":target,"index":2,
        "edit":{"type":"applyTemplate","id":target,"name":"Plain"}}));
    let loaded = Session::open(f.0.root.clone(), 800.);
    assert_eq!(loaded.issue, None);
    let scene = &loaded.history.current().scene;
    for (index, expected) in [radial, linear, Value::Null].into_iter().enumerate() {
        let pose = scene.evaluate(&target, index, 1.).unwrap();
        assert_eq!(json!(pose.slides[&target].gradient), expected);
    }
}

#[test]
fn template_at_third_key_keeps_prior_poses_and_inserts_template_builds() {
    let mut f = Fixture::new();
    f.replace("slides.org", "* Source\n** Frame\n*** Text\nNested\n** Keyframe: Reveal\n*** Text\nHello\n* Target\n** Rectangle\n** Keyframe: First\n** Keyframe: Second\n** Keyframe: Third\n** Keyframe: Fourth\n");
    let scene = &f.0.history.current().scene;
    let [source, target] = [scene.order[0].clone(), scene.order[1].clone()];
    let original = scene.slides[&target].children[0].clone();
    let keys = scene.animation.sequences[&target].clone();
    f.edit(json!({"type":"saveTemplate","id":source,"name":"Build"}));
    f.edit(json!({"type":"pose","owner":target,"index":3,"edit":{"type":"applyTemplate","name":"Build","id":target}}));
    let loaded = Session::open(f.0.root.clone(), 800.);
    assert_eq!(loaded.issue, None);
    let scene = &loaded.history.current().scene;
    let frames = &scene.animation.sequences[&target];
    assert_eq!(&frames[..3], &keys[..3]);
    assert_eq!(frames[3].name, "Reveal");
    assert_eq!(frames[4], keys[3]);
    let children = &scene.slides[&target].children;
    for i in 0..=5 {
        let pose = scene.evaluate(&target, i, 1.).unwrap();
        assert_eq!(pose.objects[&original].playback.show, i < 3);
        assert_eq!(pose.objects[&children[1]].playback.show, i >= 3);
        assert_eq!(pose.objects[&children[2]].frame.as_ref(), Some(&children[1]));
        assert_eq!(pose.objects[&children[2]].playback.show, i >= 3);
        assert_eq!(pose.objects[&children[3]].playback.show, i >= 4);
    }
}

#[test]
fn object_template_keys_the_playhead_without_changing_prior_text() {
    let mut f = Fixture::new();
    f.replace("slides.org", "* Source\n** Text\nSample\n** Text\nOriginal\n** Keyframe: First\n** Keyframe: Second\n** Keyframe: Third\n");
    let scene = &f.0.history.current().scene;
    let owner = scene.order[0].clone();
    let [source, target] = [scene.object_order[0].clone(), scene.object_order[1].clone()];
    f.edit(json!({"type":"setPlacement","id":source,"field":"opacity","value":0.4}));
    f.edit(json!({"type":"saveTemplate","id":source,"name":"Dim"}));
    f.edit(json!({"type":"pose","owner":owner,"index":3,"edit":{"type":"applyTemplate","name":"Dim","id":target}}));
    let loaded = Session::open(f.0.root.clone(), 800.);
    assert_eq!(loaded.issue, None);
    let scene = &loaded.history.current().scene;
    for i in 0..=3 {
        let pose = scene.evaluate(&owner, i, 1.).unwrap();
        assert_eq!(
            pose.objects[&target].playback.opacity,
            if i == 3 { 0.4 } else { 1. }
        );
        assert_eq!(json!(pose.objects[&target])["content"]["text"], "Original");
    }
}

#[test]
fn framed_motion_survives_reopen_and_does_not_move_a_sibling() {
    let mut f = Fixture::new();
    f.replace(
        "slides.org",
        "* Demo\n** Frame\n*** Text\nHello\n*** Rectangle\n** Keyframe: Away\n",
    );
    let scene = &f.0.history.current().scene;
    let owner = scene.order[0].clone();
    let [frame, text, sibling] = std::array::from_fn(|i| scene.object_order[i].clone());
    let origin = scene.objects[&text].local;
    let other = scene.objects[&sibling].local;
    f.edit(json!({"type":"pose","owner":owner,"index":1,"edit":{"type":"moveObjects","ids":[text],"delta":{"x":-500,"y":25}}}));
    let loaded = Session::open(f.0.root.clone(), 800.);
    assert_eq!(loaded.issue, None);
    let scene = &loaded.history.current().scene;
    let start = scene.evaluate(&owner, 0, 1.).unwrap();
    let mid = scene.evaluate(&owner, 1, 0.5).unwrap();
    let end = scene.evaluate(&owner, 1, 1.).unwrap();
    assert_eq!(start.objects[&text].local, origin);
    assert!(mid.objects[&text].local.x < origin.x && mid.objects[&text].local.x > origin.x - 500.);
    assert_eq!(end.objects[&text].local.x, origin.x - 500.);
    assert_eq!(end.objects[&text].local.y, origin.y + 25.);
    assert_eq!(end.objects[&text].frame.as_ref(), Some(&frame));
    assert_eq!(end.objects[&sibling].local, other);
    assert!(
        Files::read(&f.0.root)
            .unwrap()
            .warp
            .contains(":frame-offset")
    );
    f.edit(json!({"type":"pose","owner":owner,"index":1,"edit":{"type":"moveObjects","ids":[text,frame],"delta":{"x":50,"y":0}}}));
    let moved = f.0.history.current().scene.evaluate(&owner, 1, 1.).unwrap();
    assert_eq!(moved.objects[&text].local.x, origin.x - 450.);
    assert_eq!(moved.objects[&sibling].local.x, other.x + 50.);
}

#[test]
fn frame_preview_reflows_the_target_and_uses_the_active_keys_children() {
    let mut f = Fixture::new();
    f.replace("slides.org", "* Test\n** Frame\n*** Frame\n**** Rectangle\n** Frame\n*** Text\nOriginal\n** Keyframe: Second\n");
    let scene = &f.0.history.current().scene;
    let owner = scene.order[0].clone();
    let [source, _, _, target, label]: [String; 5] = scene.object_order.clone().try_into().unwrap();
    f.edit(json!({"type":"setPlacement","id":target,"field":"x","value":1000.0}));
    f.edit(json!({"type":"setPlacement","id":target,"field":"width","value":400.0}));
    f.edit(json!({"type":"setLayout","id":source,"layout":{"padding":[20,30,20,30]}}));
    f.edit(json!({"type":"saveTemplate","id":source,"name":"Inset"}));
    let apply = json!({"type":"applyTemplate","name":"Inset","id":target});
    let pose = json!({"type":"pose","owner":owner,"index":1,"edit":apply});
    let base = &f.0.history.current().scene;
    let key = base.animation.sequences[&owner][0].id.clone();
    let view = crate::document::View {
        owner: owner.clone(),
        positions: [(owner.clone(), key)].into(),
    };
    let design = view
        .preview(base, serde_json::from_value(apply.clone()).unwrap())
        .unwrap();
    assert_eq!(design.object_order.len(), 3);
    assert!(!design.objects.contains_key(&label));
    for id in &design.object_order[1..] {
        assert_eq!(design.objects[id].local.x, 1030.);
        assert_eq!(design.objects[id].width, 340.);
    }
    let preview = view
        .preview(base, serde_json::from_value(pose.clone()).unwrap())
        .unwrap();
    assert_eq!(preview.object_order, [target.clone(), label.clone()]);
    assert_eq!(preview.objects[&label].local.x, 1030.);
    assert_eq!(base.objects[&label].local.x, 1000.);
    f.edit(pose);
    let loaded = Session::open(f.0.root.clone(), 800.);
    assert_eq!(loaded.issue, None);
    let scene = &loaded.history.current().scene;
    assert_eq!(
        scene.evaluate(&owner, 0, 1.).unwrap().objects[&label]
            .local
            .x,
        1000.
    );
    let applied = view.visible(scene).unwrap();
    assert_eq!(preview.objects[&label].local, applied.objects[&label].local);
    assert_eq!(preview.objects[&label].width, applied.objects[&label].width);

    f.0.history.undo();
    f.0.refresh();
    f.edit(apply);
    let loaded = Session::open(f.0.root.clone(), 800.);
    assert_eq!(loaded.issue, None);
    let applied = view.visible(&loaded.history.current().scene).unwrap();
    assert!(!applied.objects.contains_key(&label));
    let start = applied.object_order.iter().position(|id| id == &target).unwrap();
    for (i, id) in design.object_order.iter().enumerate() {
        let saved = &applied.objects[&applied.object_order[start + i]];
        assert_eq!(design.objects[id].local, saved.local);
        assert_eq!(design.objects[id].width, saved.width);
        assert_eq!(design.objects[id].height, saved.height);
    }
}

#[test]
fn text_template_fits_graphemes_at_the_active_key_after_reopening() {
    let mut f = Fixture::new();
    f.replace("slides.org", "* Source\n** Text\nABC\n** Text\n🦦é\n** Keyframe: First\n");
    let scene = &f.0.history.current().scene;
    let owner = scene.order[0].clone();
    let [source, target] = [scene.object_order[0].clone(), scene.object_order[1].clone()];
    f.edit(json!({"type":"setText","id":source,"text":"ABC","runs":[
        {"start":0,"end":1,"bold":true},{"start":1,"end":2,"italic":true},
        {"start":2,"end":3,"underline":true}
    ]}));
    f.edit(json!({"type":"saveTemplate","id":source,"name":"Mixed"}));
    f.edit(json!({"type":"pose","owner":owner,"index":1,
        "edit":{"type":"applyTemplate","name":"Mixed","id":target}}));
    let loaded = Session::open(f.0.root.clone(), 800.);
    assert_eq!(loaded.issue, None);
    let scene = &loaded.history.current().scene;
    let first = scene.evaluate(&owner, 0, 1.).unwrap();
    assert!(json!(first.objects[&target])["style"]["typography"]["runs"].is_null());
    let next = scene.evaluate(&owner, 1, 1.).unwrap();
    let object = json!(next.objects[&target]);
    assert_eq!(object["content"]["text"], "🦦é");
    assert_eq!(
        object["style"]["typography"]["runs"],
        json!([{"start":0,"end":2,"bold":true},{"start":2,"end":4,"italic":true}])
    );
}

#[test]
fn auto_text_template_persists_measured_bounds_only_from_the_active_key() {
    let mut f = Fixture::new();
    f.replace(
        "slides.org",
        "* Slide\n** Text\nTitle\n** Text\nShort\n** Keyframe: Larger\n",
    );
    let scene = &f.0.history.current().scene;
    let owner = scene.order[0].clone();
    let [source, target] = [scene.object_order[0].clone(), scene.object_order[1].clone()];
    let fixed_width = scene.objects[&source].width;
    let mut style = json!(style::Style::from(&scene.objects[&source].content));
    style["typography"]["size"] = json!(120);
    f.edit(json!({"type":"setText","id":target,"text":"Short","autoSize":true,"size":[108,72]}));
    f.edit(json!({"type":"setStyle","styles":{(source.clone()):style},"sizes":{(source.clone()):[900,300]}}));
    assert_eq!(
        f.0.history.current().scene.objects[&source].width,
        fixed_width
    );
    f.edit(json!({"type":"saveTemplate","id":source,"name":"Large"}));
    f.edit(json!({"type":"pose","owner":owner,"index":1,
        "edit":{"type":"applyTemplate","id":target,"name":"Large","size":[297,150]}}));
    let loaded = Session::open(f.0.root.clone(), 800.);
    assert_eq!(loaded.issue, None);
    let scene = &loaded.history.current().scene;
    for (index, size) in [(0, [108., 72.]), (1, [297., 150.])] {
        let pose = scene.evaluate(&owner, index, 1.).unwrap();
        let object = &pose.objects[&target];
        assert_eq!([object.width, object.height], size);
        assert_eq!(json!(object)["content"]["text"], "Short");
    }
}

#[test]
fn design_edits_move_rich_text_and_stagger_offsets_through_reopen() {
    let mut f = Fixture::new();
    f.replace(
        "slides.org",
        "* Test\n** Text\nGo red fox!\n** Keyframe: Reveal :click:\n** Keyframe: Other :click:\n",
    );
    let doc = f.0.history.current().clone();
    let scene = &doc.scene;
    let owner = &scene.order[0];
    let text = &scene.object_order[0];
    let key = &scene.animation.sequences[owner][0].id;
    let other = &scene.animation.sequences[owner][1].id;
    let mut animation = json!(&scene.animation);
    animation["transitions"][owner] = json!({"changes":{(text):{
        "style":{"typography":{"runs":[{"start":3,"end":10,"fill":"#11111100"}]}}
    }}});
    animation["transitions"][key] = json!({"changes":{(text):{
        "style":{"typography":{"runs":[{"start":3,"end":10,"fill":"#111111"}]}},
        "timing":{"ease":"linear","rgb":true,"textSteps":{"unit":"word","offsets":[3,7,10],"interval":0.5}}
    }}});
    animation["transitions"][other] = json!({"changes":{(text):{
        "content":{"text":"Other words"},"style":{"typography":{"runs":[{"start":3,"end":10,"fill":"#111111"}]}},"timing":{"ease":"linear","textSteps":{"unit":"character","offsets":[0,1,2],"interval":0.5}}
    }}});
    f.edit(json!({"type":"animate","animation":animation}));
    f.0.remember([(owner.clone(), key.clone())].into()).unwrap();
    for (value, start, end, offsets) in [
        ("🚀 Go red fox!", 6, 13, json!([6, 10, 13])),
        ("See 🦊 red fox now!", 7, 14, json!([7, 11, 14])),
        ("🚀 Go red fox!", 6, 13, json!([6, 10, 13])),
        ("🚀 Go red sly fox!", 6, 17, json!([6, 10, 14, 17])),
        ("🚀 Go fox!", 6, 9, Value::Null),
    ] {
        f.edit(json!({"type":"setText","id":text,"text":value,"runs":[{"start":start,"end":end,"fill":"#111111"}]}));
        let restored = Session::open(f.0.root.clone(), 800.);
        assert_eq!(restored.issue, None);
        let steps = &restored.history.current().scene.animation.transitions;
        for frame in [owner, key] {
            let run = &steps[frame].changes[text]["style"]["typography"]["runs"][0];
            assert_eq!(run["start"], start);
            assert_eq!(run["end"], end);
        }
        assert_eq!(
            steps[key].changes[text]["timing"]["textSteps"]["offsets"],
            offsets
        );
        assert_eq!(steps[other].changes[text]["style"]["typography"]["runs"][0]["start"], 3);
        assert_eq!(
            steps[other].changes[text]["timing"]["textSteps"]["offsets"],
            json!([0, 1, 2])
        );
    }
}

#[test]
fn design_keeps_paragraph_builds_with_their_text_through_reopen() {
    let mut f = Fixture::new();
    f.replace("slides.org", "* Test\n** Text\nCheap\nVerify\nTrain\n** Keyframe: First :click:\n** Keyframe: Second :click:\n");
    let base = f.0.history.current().scene.clone();
    let owner = &base.order[0];
    let text = &base.object_order[0];
    let frames = &base.animation.sequences[owner];
    let mut data = json!(&base.animation);
    for (id, rows) in [(owner, [0, 0, 0]), (&frames[0].id, [1, 0, 0]), (&frames[1].id, [1, 1, 0])] {
        data["transitions"][id] = json!({"changes":{(text):{"paragraphs":rows}}});
    }
    f.edit(json!({"type":"animate","animation":data}));
    f.0.remember([(owner.clone(), frames[0].id.clone())].into()).unwrap();
    for (wording, expected) in [
        ("Overview\nCheap\nVerify\nTrain", [[1.,0.,0.,0.],[1.,1.,0.,0.],[1.,1.,1.,0.]]),
        ("Overview\nVerify\nTrain\nExtra", [[1.,0.,0.,1.],[1.,0.,0.,1.],[1.,1.,0.,1.]]),
    ] {
        f.edit(json!({"type":"setText","id":text,"text":wording}));
        let restored = Session::open(f.0.root.clone(), 800.);
        assert_eq!(restored.issue, None);
        let scene = &restored.history.current().scene;
        for (index, rows) in expected.iter().enumerate() {
            let pose = scene.evaluate_at(owner, index, 1., &restored.positions).unwrap();
            assert_eq!(pose.objects[text].playback.paragraphs, *rows);
        }
    }
}

#[test]
fn design_formats_matching_words_through_style_keys_and_reopen() {
    let mut f = Fixture::new();
    f.replace("slides.org", "* Test\n** Text\nGo now\n** Keyframe: Bold :click:\n** Keyframe: Strike :click:\n** Keyframe: Other :click:\n");
    let doc = f.0.history.current().clone();
    let scene = &doc.scene;
    let owner = &scene.order[0];
    let text = &scene.object_order[0];
    let bold = &scene.animation.sequences[owner][0].id;
    let key = &scene.animation.sequences[owner][1].id;
    let other = &scene.animation.sequences[owner][2].id;
    let mut animation = json!(&scene.animation);
    animation["transitions"][bold] = json!({"changes":{(text):{
        "style":{"typography":{"runs":[{"start":0,"end":6,"bold":true}]}}
    }}});
    animation["transitions"][key] = json!({"changes":{(text):{
        "style":{"typography":{"runs":[{"start":0,"end":6,"bold":true,"strikethrough":true}]}},
        "timing":{"ease":"cut"}
    }}});
    animation["transitions"][other] = json!({"changes":{(text):{
        "content":{"text":"Other"},"style":{"typography":{"runs":[{"start":0,"end":5,"bold":true}]}}
    }}});
    f.edit(json!({"type":"animate","animation":animation}));
    f.0.remember([(owner.clone(), key.clone())].into()).unwrap();
    let runs = json!([{"start":0,"end":2,"italic":true,"bold":true,"strikethrough":true},
        {"start":2,"end":6,"bold":true,"strikethrough":true}]);
    f.edit(json!({"type":"setText","id":text,"text":"Go now","runs":runs}));
    let loaded = Session::open(f.0.root.clone(), 800.);
    assert_eq!(loaded.issue, None);
    let restored = &loaded.history.current().scene;
    let at = |i, t| {
        let pose = restored.evaluate_at(owner, i, t, &loaded.positions).unwrap();
        json!(pose.objects[text].style)["typography"]["runs"].clone()
    };
    assert_eq!(at(0,1.), json!([{"start":0,"end":2,"italic":true}]));
    assert_eq!(at(1,1.), json!([{"start":0,"end":2,"italic":true,"bold":true},{"start":2,"end":6,"bold":true}]));
    assert_eq!(at(2,1.), runs);
    assert_eq!(at(3,1.), json!([{"start":0,"end":5,"bold":true}]));
    f.0.remember([(owner.clone(), owner.clone())].into()).unwrap();
    f.edit(json!({"type":"setText","id":text,"text":"Go now","runs":[]}));
    let updated = &f.0.history.current().scene.animation.transitions[bold].changes[text];
    assert_eq!(updated["style"]["typography"]["runs"], json!([{"start":0,"end":6,"bold":true}]));
}

#[test]
fn design_template_adjusts_the_displayed_rotation_across_keys() {
    let mut f = Fixture::new();
    f.replace("slides.org", "* Test\n** Rectangle\n** Rectangle\n** Keyframe: First\n** Keyframe: Second\n");
    let scene = f.0.history.current().scene.clone();
    let owner = &scene.order[0];
    let source = &scene.object_order[0];
    let target = &scene.object_order[1];
    let frames = &scene.animation.sequences[owner];
    f.edit(json!({"type":"saveTemplate","id":source,"name":"Plain"}));
    f.edit(json!({"type":"setPlacement","id":source,"field":"rotation","value":45}));
    f.edit(json!({"type":"saveTemplate","id":source,"name":"Tilt"}));
    let mut animation = json!(scene.animation);
    for (frame, angle) in frames.iter().zip([30, 90]) {
        animation["transitions"][&frame.id] = json!({"changes":{(target):{
            "rotation":angle,"timing":{"ease":"linear","duration":0.4}
        }}});
    }
    f.edit(json!({"type":"animate","animation":animation}));
    f.0.remember([(owner.clone(), frames[0].id.clone())].into()).unwrap();
    f.edit(json!({"type":"applyTemplate","id":target,"name":"Tilt"}));
    let loaded = Session::open(f.0.root.clone(), 800.);
    assert_eq!(loaded.issue, None);
    let result = &loaded.history.current().scene;
    for (i, angle) in [15.,45.,105.].into_iter().enumerate() {
        let pose = result.evaluate(owner,i,1.).unwrap();
        assert_eq!(pose.objects[target].playback.rotation, angle);
    }
    assert_eq!(result.animation.transitions[&frames[0].id].changes[target]["timing"]["duration"], 0.4);
    f.edit(json!({"type":"applyTemplate","id":target,"name":"Plain"}));
    for (i, angle) in [-30., 0., 60.].into_iter().enumerate() {
        let pose = f.0.history.current().scene.evaluate(owner, i, 1.).unwrap();
        assert_eq!(pose.objects[target].playback.rotation, angle);
    }
}

#[test]
fn legacy_text_switches_reopen_as_stable_automatic_keyframes() {
    let mut f = Fixture::new();
    f.replace("slides.org", "* Demo\n** Text\nABC\n** Keyframe: Start :click:\n");
    let doc = f.0.history.current().clone();
    let scene = &doc.scene;
    let owner = &scene.order[0];
    let id = &scene.object_order[0];
    let key = &scene.animation.sequences[owner][0].id;
    f.0.remember([(owner.clone(), key.clone())].into()).unwrap();
    let legacy = format!(r#"(:version 1 :transitions (("{key}" (:duration 0.6 :changes (("{id}"
        (:style (:typography (:runs ((:start 0 :end 3 :italic t))))
         :timing (:ease "linear" :duration 0.4
                  :run-holds ((:until 1 :runs ((:start 0 :end 3 :bold t))))))))))))"#);
    fs::write(f.0.root.join("warp.lisp"), legacy).unwrap();
    let loaded = Session::open(f.0.root.clone(), 800.);
    assert_eq!(loaded.issue, None);
    let keys = &loaded.history.current().scene.animation.sequences[owner];
    assert_eq!(keys.len(), 2);
    assert!(keys[1].automatic);
    assert_eq!(keys[1].delay, 0.4);
    assert_eq!(loaded.positions[owner], keys[1].id);
    let raw = Files::read(&f.0.root).unwrap();
    assert!(!raw.warp.contains("run-holds"));
    assert!(raw.org.contains(&keys[1].id));
    let reopened = Session::open(f.0.root.clone(), 800.);
    assert_eq!(reopened.issue, None);
    assert_eq!(&reopened.history.current().scene.animation.sequences[owner], keys);
}

#[test]
fn replacing_families_is_one_edit_across_text_keyframes_and_slide_templates() {
    let mut f = Fixture::new();
    f.replace("slides.org", "* Slide\n** Text\nFirst\n** Keyframe\n");
    let base = f.0.history.current().scene.clone();
    let owner = &base.order[0];
    let label = &base.object_order[0];
    let frame = &base.animation.sequences[owner][0].id;
    let mut style = json!(crate::document::scene::style::Style::from(&base.objects[label].content));
    style["typography"]["font"] = json!("Missing");
    style["typography"]["face"] = json!("boldItalic");
    style["typography"]["bulletFont"] = json!("Missing");
    style["typography"]["runs"] = json!([{"start":0,"end":2,"font":"Missing","italic":true}]);
    f.edit(json!({"type":"setStyle","styles":{label.clone():style}}));
    let mut animation = json!(base.animation);
    animation["transitions"][frame] = json!({"duration":0.7,"changes":{label.clone():
        {"style":{"typography":{"font":"fallback:Absent","runs":[{"start":0,"end":2,"font":"Missing","bold":true}]}}}}});
    f.edit(json!({"type":"animate","animation":animation}));
    f.edit(json!({"type":"saveTemplate","id":owner,"name":"Heading"}));
    f.0.remember(HashMap::from([(owner.clone(), frame.clone())])).unwrap();
    let before = f.0.history.current().scene.clone();
    f.edit(json!({"type":"replaceFonts","replacements":{"Missing":"Arial","fallback:Absent":"Georgia"}}));
    let loaded = Session::open(f.0.root.clone(), 800.);
    assert_eq!(loaded.issue, None);
    let scene = &loaded.history.current().scene;
    let template = json!(scene.library.templates[0]);
    for style in [json!(scene.objects[label].style), template["objects"][0][1]["style"].clone()] {
        let ty = &style["typography"];
        assert_eq!(ty["font"], "Arial");
        assert_eq!(ty["face"], "boldItalic");
        assert_eq!(ty["bulletFont"], "Arial");
        assert_eq!(ty["runs"][0]["font"], "Arial");
        assert_eq!(ty["runs"][0]["italic"], true);
    }
    for animation in [json!(scene.animation), template["animation"].clone()] {
        let key = animation["sequences"][owner][0]["id"].as_str().unwrap();
        let ty = &animation["transitions"][key]["changes"][label]["style"]["typography"];
        assert_eq!(ty["font"], "Georgia");
        assert_eq!(ty["runs"][0]["font"], "Arial");
        assert_eq!(ty["runs"][0]["bold"], true);
    }
    f.0.history.undo();
    assert_eq!(f.0.history.current().scene, before);
}
