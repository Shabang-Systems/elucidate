use super::super::{Edit, Scene};
use super::{Connection, Keyframe};
use crate::document::viewport::Viewport;
use serde_json::{Value, json};
use uuid::Uuid;

fn apply(scene: &mut Scene, value: Value) {
    scene.apply(serde_json::from_value(value).unwrap()).unwrap();
}

fn demo() -> (Scene, [String; 3]) {
    let mut scene = Scene::default();
    for (id, x) in [("s", 0), ("other", 1920)] {
        apply(
            &mut scene,
            json!({"type":"addSlide","id":id,"origin":{"x":x,"y":0}}),
        );
    }
    for (id, x) in [("a", 100), ("b", 400), ("c", 700)] {
        apply(
            &mut scene,
            json!({"type":"addObject","id":id,"origin":{"x":x,"y":100},"width":100,"height":100,"content":{"kind":"circle"}}),
        );
    }
    let keys = std::array::from_fn(|_| Uuid::new_v4().to_string());
    scene.animation.sequences.insert(
        "s".into(),
        keys.iter()
            .map(|id| Keyframe {
                id: id.clone(),
                ..Default::default()
            })
            .collect(),
    );
    (scene, keys)
}

#[test]
fn disconnecting_motion_preserves_both_poses() {
    let (mut scene, [key, _, _]) = demo();
    let step = scene.animation.transitions.entry(key).or_default();
    step.changes
        .insert("a".into(), json!({"x":300,"unlinked":true}));
    step.changes.insert("b".into(), json!({"x":600}));
    let mid = scene.evaluate("s", 1, 0.5).unwrap();
    assert_eq!(mid.objects["a"].local.x, 100.);
    assert_eq!(mid.objects["b"].local.x, 500.);
    assert_eq!(
        scene.evaluate("s", 1, 1.).unwrap().objects["a"].local.x,
        300.
    );
}

#[test]
fn editing_the_past_inherits_only_untouched_fields_and_never_mutates_design() {
    let (mut scene, [first, _, last]) = demo();
    scene
        .animation
        .transitions
        .entry(last)
        .or_default()
        .changes
        .insert("a".into(), json!({"x":900}));
    apply(
        &mut scene,
        json!({"type":"pose","owner":"s","index":1,"edit":{"type":"moveObject","id":"a","origin":{"x":300,"y":100},"pointer":{"x":300,"y":100}}}),
    );
    assert_eq!(
        scene.animation.transitions[&first].changes["a"],
        json!({"x":300.})
    );
    assert_eq!(
        scene.evaluate("s", 2, 1.).unwrap().objects["a"].local.x,
        300.
    );
    assert_eq!(
        scene.evaluate("s", 3, 1.).unwrap().objects["a"].local.x,
        900.
    );
    assert_eq!(scene.objects["a"].local.x, 100.);
}

#[test]
fn bindings_interpolate_on_motion_paths_and_hold_after_disconnect() {
    let (mut scene, [first, second, last]) = demo();
    let step = scene.animation.transitions.entry(first).or_default();
    step.connect = vec![
        Connection {
            id: "bc".into(),
            source: "b".into(),
            target: "c".into(),
            property: "y".into(),
            offset: 10.,
            ..Default::default()
        },
        Connection {
            id: "ab".into(),
            source: "a".into(),
            target: "b".into(),
            property: "y".into(),
            offset: 20.,
            ..Default::default()
        },
        Connection {
            id: "color".into(),
            source: "a".into(),
            target: "c".into(),
            property: "style.fill".into(),
            ..Default::default()
        },
    ];
    scene.animation.transitions.entry(second).or_default().changes.insert("a".into(),json!({"x":200.,"motion":{"x":0.,"y":40.},"style":{"fill":"#B9314F"},"content":{"arc":{"ratio":80}}}));
    let end = scene.animation.transitions.entry(last).or_default();
    end.disconnect.push("ab".into());
    end.changes.insert("a".into(), json!({"y":400.}));
    scene.validate_animation().unwrap();
    let mid = scene.evaluate("s", 2, 0.5).unwrap();
    assert_eq!(mid.objects["a"].local.x, 150.);
    assert_eq!(mid.objects["c"].local.y, 150.);
    assert_eq!(
        mid.objects["a"].properties()["content"]["arc"]["ratio"],
        40.
    );
    assert_eq!(mid.objects["a"].style, mid.objects["c"].style);
    assert_eq!(
        scene.evaluate("s", 3, 1.).unwrap().objects["c"].local.y,
        130.
    );
    assert_eq!(mid, scene.evaluate("s", 2, 0.5).unwrap());
}

#[test]
fn introduction_and_scope_use_the_active_slide_only() {
    let (mut scene, _) = demo();
    apply(
        &mut scene,
        json!({"type":"pose","owner":"s","index":2,"edit":{"type":"addObject","id":"d","origin":{"x":100,"y":500},"width":50,"height":90}}),
    );
    for owner in ["", "s", "other"] {
        assert!(
            !scene.evaluate(owner, 0, 1.).unwrap().objects["d"]
                .playback
                .show
        );
    }
    assert!(
        scene.evaluate("s", 2, 1.).unwrap().objects["d"]
            .playback
            .show
    );
    let view = Viewport {
        x: -1800.,
        y: 0.,
        zoom: 1.,
    };
    assert_eq!(
        scene.visible_slide(view, 800., 600.).as_deref(),
        Some("other")
    );
    assert_eq!(scene.visible_slide(view, 180., 600.).as_deref(), Some("s"));
}

#[test]
fn invalid_cycles_are_rejected() {
    let (mut scene, [first, _, _]) = demo();
    let mut animation = scene.animation.clone();
    let step = animation.transitions.entry(first).or_default();
    for (source, target) in [("a", "b"), ("b", "a")] {
        step.connect.push(Connection {
            id: Uuid::new_v4().to_string(),
            source: source.into(),
            target: target.into(),
            property: "x".into(),
            ..Default::default()
        });
    }
    assert!(matches!(
        scene.apply(Edit::Animate { animation }),
        Err("cyclic_binding")
    ));
}

#[test]
fn nested_group_motion_composes_with_parent_and_holds_its_final_position() {
    let (mut scene, [first, _, _]) = demo();
    let group = Uuid::new_v4().to_string();
    let child = Uuid::new_v4().to_string();
    apply(
        &mut scene,
        json!({"type":"group","id":group,"ids":["a","b"]}),
    );
    scene.animation.sequences.insert(
        group.clone(),
        vec![Keyframe {
            id: child.clone(),
            ..Default::default()
        }],
    );
    scene
        .animation
        .transitions
        .entry(first)
        .or_default()
        .changes
        .insert("a".into(), json!({"x":300.}));
    scene
        .animation
        .transitions
        .entry(child)
        .or_default()
        .changes
        .insert(
            "a".into(),
            json!({"x":150.,"opacity":0.,"content":{"arc":{"ratio":99}}}),
        );
    assert_eq!(
        scene.evaluate(&group, 1, 1.).unwrap().objects["a"].local.x,
        150.
    );
    assert_eq!(
        scene.evaluate("s", 1, 0.5).unwrap().objects["a"].local.x,
        225.
    );
    assert_eq!(
        scene.evaluate("s", 2, 1.).unwrap().objects["a"].local.x,
        350.
    );
    let spring = scene.evaluate("s", 1, 1.05).unwrap();
    assert_eq!(spring.objects["a"].playback.opacity, 0.);

    // Move both layers of the composition exactly once, including future keys.
    let edit = json!({"type":"moveObjects","ids":["a","b"],"delta":{"x":20,"y":0}});
    scene
        .edit_visible(
            serde_json::from_value(edit).unwrap(),
            &super::View::default(),
        )
        .unwrap();
    assert_eq!(
        scene.evaluate(&group, 1, 1.).unwrap().objects["a"].local.x,
        170.
    );
    let moved = scene.evaluate("s", 1, 0.5).unwrap();
    assert_eq!(moved.objects["a"].local.x, 245.);
    assert_eq!(moved.objects["b"].local.x, 420.);

    let mut positions = Default::default();
    let original = scene.clone();
    assert!(scene.migrate_group_tracks(&mut positions).unwrap());
    assert!(!scene.animation.sequences.contains_key(&group));
    for index in 0..=3 {
        for t in [0., 0.5, 1.] {
            let expected = original.evaluate("s", index, t).unwrap();
            let actual = scene.evaluate("s", index, t).unwrap();
            assert!(actual.objects == expected.objects);
        }
    }
    assert!(!scene.migrate_group_tracks(&mut positions).unwrap());
}

#[test]
fn sparse_indexed_changes_and_links_preserve_untouched_anchor_fields() {
    let (mut scene, [first, _, _]) = demo();
    apply(
        &mut scene,
        json!({"type":"addObject","id":"path","origin":{"x":100,"y":500},"width":50,"height":90,
      "content":{"kind":"path","tool":"pen","closed":false,"nodes":[{"x":0.,"y":0.},{"x":1.,"y":1.}]}}),
    );
    let step = scene.animation.transitions.entry(first).or_default();
    step.changes
        .insert("path".into(), json!({"content":{"nodes":{"0":{"x":0.5}}}}));
    step.connect.push(Connection {
        source: "path".into(),
        target: "path".into(),
        property: "content.nodes.0.x".into(),
        target_property: Some("content.nodes.1.y".into()),
        ..Default::default()
    });
    scene.validate_animation().unwrap();
    assert_eq!(
        scene.evaluate("s", 1, 1.).unwrap().objects["path"].properties()["content"]["nodes"],
        json!([{"x":0.5,"y":0.},{"x":1.,"y":0.5}])
    );
}

#[test]
fn self_morphs_preserve_visibility_and_destinations_respect_hide() {
    let (mut scene, [first, second, _]) = demo();
    let hide = scene.animation.transitions.entry(first).or_default();
    hide.changes.insert("a".into(), json!({"show":false}));
    let next = scene.animation.transitions.entry(second).or_default();
    next.changes.insert("b".into(), json!({"show":false}));
    for (from, to) in [("a", "a"), ("c", "b")] {
        next.morphs.push(super::Morph {
            from: from.into(),
            to: to.into(),
            ..Default::default()
        });
    }
    let end = scene.evaluate("s", 2, 1.).unwrap();
    for id in ["a", "b", "c"] {
        assert!(!end.objects[id].playback.show);
    }
}

#[test]
fn frame_visibility_and_reflow_follow_the_same_headless_time() {
    let (mut scene, [first, second, last]) = demo();
    apply(
        &mut scene,
        json!({"type":"addObject","id":"frame","origin":{"x":100,"y":500},"width":500,"height":400,"content":{"kind":"frame"}}),
    );
    apply(
        &mut scene,
        json!({"type":"addObject","id":"item","origin":{"x":150,"y":550},"width":50,"height":90}),
    );
    let enter = scene.animation.transitions.entry(first).or_default();
    enter.changes.insert("frame".into(), json!({"show":false}));
    let reveal = scene.animation.transitions.entry(second).or_default();
    reveal
        .changes
        .insert("frame".into(), json!({"show":true,"opacity":0.5}));
    let move_frame = scene.animation.transitions.entry(last).or_default();
    move_frame.ease = "ease-in".into();
    move_frame.changes.insert("frame".into(), json!({"x":300.}));
    let hidden = scene.evaluate("s", 1, 1.).unwrap();
    assert!(!hidden.objects["item"].playback.show);
    let start = scene.evaluate("s", 2, 1.).unwrap();
    let mid = scene.evaluate("s", 3, 0.5).unwrap();
    let end = scene.evaluate("s", 3, 1.).unwrap();
    assert_eq!(mid.objects["item"].playback.opacity, 0.5);
    let delta = mid.objects["item"].local.x - start.objects["item"].local.x;
    assert!((delta - 63.07).abs() < 0.1);
    assert_eq!(
        end.objects["item"].local.x - start.objects["item"].local.x,
        200.
    );
}

#[test]
fn a_new_curve_handle_tweens_from_the_anchor_and_does_not_override_its_neighbors() {
    use super::interpolate::{changes, merge, mix};
    let mut initial = json!([{"x":0.,"y":0.},{"x":1.,"y":1.}]);
    let end = json!([{"x":0.,"y":0.,"handle":{"x":1.,"y":-1.}},{"x":1.,"y":1.}]);
    let delta = changes(&initial, &end).unwrap();
    assert_eq!(delta, json!({"0":{"handle":{"x":1.,"y":-1.}}}));
    let mid = mix(&initial, &end, 0.5);
    assert_eq!(mid[0]["handle"], json!({"x":0.5,"y":-0.5}));
    initial[1]["y"] = json!(0.5);
    merge(&mut initial, &delta);
    assert_eq!(initial[1]["y"], 0.5);
}

#[test]
fn pinned_background_and_linked_paint_survive_sampling_without_changing_the_slide() {
    let (mut scene, [first, _, _]) = demo();
    let entry = scene
        .animation
        .transitions
        .entry(first.clone())
        .or_default();
    entry
        .changes
        .insert("s".into(), json!({"background":"#B9314F"}));
    entry.connect.push(Connection {
        factor: None,
        id: Uuid::new_v4().to_string(),
        source: "s".into(),
        target: "a".into(),
        property: "background".into(),
        target_property: Some("style.fill".into()),
        offset: 0.,
    });
    scene.animation.handles.push(super::Handle {
        id: Uuid::new_v4().to_string(),
        owner: "s".into(),
        start: first,
        object: "s".into(),
        property: "background".into(),
        x: 1.,
        y: 2.,
    });
    scene.validate_animation().unwrap();
    let resolved = scene.evaluate("s", 1, 1.).unwrap();
    assert_eq!(
        resolved.objects["a"].properties()["style"]["fill"],
        "#B9314F"
    );
    assert!(scene.slides["s"].background.is_none());
}

#[test]
fn blank_keyframe_survives_unchanged_pose_and_later_motion() {
    let (mut scene, _) = demo();
    let draft = Uuid::new_v4().to_string();
    let mut animation = scene.animation.clone();
    animation.sequences.get_mut("s").unwrap().insert(1, Keyframe {
        id: draft.clone(),
        ..Default::default()
    });
    animation.transitions.entry(draft.clone()).or_default();
    apply(&mut scene, json!({"type":"animate","animation": animation}));
    for x in [0, 60] {
        apply(
            &mut scene,
            json!({"type":"pose","owner":"s","index":2,
            "edit":{"type":"moveObjects","ids":["a"],"delta":{"x":x,"y":0}}}),
        );
    }
    assert_eq!(scene.animation.sequences["s"][1].id, draft);
    assert!(scene.animation.transitions[&draft].ease.is_empty());
    assert_eq!(scene.animation.transitions[&draft].duration, 0.6);
    assert_eq!(scene.animation.transitions[&draft].changes["a"]["x"], 160.);
    let mid = scene
        .evaluate_at(
            "other",
            0,
            0.1,
            &std::collections::HashMap::from([("s".to_owned(), draft)]),
        )
        .unwrap();
    assert_eq!(mid.objects["a"].local.x, 160.);
}

#[test]
fn arrows_turn_without_collapsing_and_respect_a_stationary_tip() {
    let start = json!({"x":0,"y":0,"width":150,"height":140,"content":{"tool":"line","nodes":[{"x":0,"y":0},{"x":1,"y":1}]}});
    let mut end = json!({"x":360,"y":-60,"width":1,"height":220,"content":{"tool":"line","nodes":[{"x":1,"y":1},{"x":0,"y":0}]}});
    let mut mid = super::interpolate::mix(&start, &end, 0.5);
    super::line::interpolate(&start, &end, 0.5, &mut mid);
    let w = mid["width"].as_f64().unwrap();
    let h = mid["height"].as_f64().unwrap();
    assert!((w.hypot(h) - (150f64.hypot(140.) + 1f64.hypot(220.)) / 2.).abs() < 1e-8);
    assert_eq!(mid["content"]["nodes"][1], json!({"x":1.,"y":0.}));
    end["x"] = json!(150);
    end["y"] = json!(140);
    super::line::interpolate(&start, &end, 0.5, &mut mid);
    assert!((mid["x"].as_f64().unwrap() + mid["width"].as_f64().unwrap() - 150.).abs() < 1e-8);
    assert!((mid["y"].as_f64().unwrap() - 140.).abs() < 1e-8);
}

#[test]
fn angles_take_the_shortest_turn_without_wrapping_sweep_lengths() {
    use super::interpolate::mix;
    let a = json!({"rotation":350, "arc":{"start":10,"sweep":30}});
    let b = json!({"rotation":10, "arc":{"start":350,"sweep":330}});
    let mid = mix(&a, &b, 0.5);
    assert_eq!(mid["rotation"], 360.);
    assert_eq!(mid["arc"], json!({"start":0.,"sweep":180.}));
    assert_eq!(mix(&a, &b, 1.), b);
}

#[test]
fn selection_turns_about_its_center_and_opacity_is_keyed_independently() {
    let (mut scene, _) = demo();
    for edit in [
        json!({"type":"transformSelection","ids":["a","b"],"field":"rotation","value":90}),
        json!({"type":"transformSelection","ids":["a","b"],"field":"opacity","value":0.4}),
        json!({"type":"setPlacement","id":"s","field":"opacity","value":0.2}),
        json!({"type":"setBackground","id":"s","color":"#B9314F"}),
    ] {
        apply(
            &mut scene,
            json!({"type":"pose","owner":"s","index":1,"edit":edit}),
        );
    }
    let end = scene.evaluate("s", 1, 1.).unwrap();
    assert_eq!(end.objects["a"].local.y, -50.);
    assert_eq!(end.objects["b"].local.y, 250.);
    assert_eq!(end.objects["b"].playback.rotation, 90.);
    assert_eq!(end.objects["a"].playback.opacity, 0.4);
    assert_eq!(end.objects["c"].playback.opacity, 1.);
    assert_eq!(end.slides["s"].opacity, 0.2);
    assert_eq!(scene.slides["s"].opacity, 1.);
}

#[test]
fn reversing_group_spin_travels_the_signed_arc_and_returns_to_its_origin() {
    let (mut scene, [key, ..]) = demo();
    apply(
        &mut scene,
        json!({"type":"group","id":Uuid::new_v4().to_string(),"ids":["a","b"]}),
    );
    let step = scene.animation.transitions.entry(key.clone()).or_default();
    for (id, y) in [("a", -50), ("b", 250)] {
        step.changes.insert(
            id.into(),
            json!({"x":250,"y":y,"rotation":-270,
                "timing":{"ease":"linear","duration":1,"spin":true,"autoReverse":true}}),
        );
    }
    for t in [0.25, 0.75] {
        let pose = scene.evaluate("s", 1, t).unwrap();
        let a = &pose.objects["a"];
        assert_eq!(a.playback.rotation, -135.);
        let offset = 150. / 2_f64.sqrt();
        assert!((a.local.x - 250. - offset).abs() < 1e-8);
        assert!((a.local.y - 100. - offset).abs() < 1e-8);
    }
    assert_eq!(
        scene.evaluate("s", 2, 1.).unwrap().objects["a"].local.x,
        100.
    );

    // The opacity change ends before the group finishes rotating.
    for patch in scene
        .animation
        .transitions
        .get_mut(&key)
        .unwrap()
        .changes
        .values_mut()
    {
        patch["rotationTiming"] = json!({"ease":"linear","duration":1,"spin":true});
        patch["timing"] = json!({"ease":"linear","duration":0.5});
        patch["opacity"] = json!(0.5);
    }
    let mid = scene.evaluate("s", 1, 0.5).unwrap();
    let a = &mid.objects["a"];
    assert_eq!(a.playback.opacity, 0.5);
    assert_eq!(a.playback.rotation, -135.);
    assert!((a.local.x - 250. - 150. / 2_f64.sqrt()).abs() < 1e-8);
    for patch in scene
        .animation
        .transitions
        .get_mut(&key)
        .unwrap()
        .changes
        .values_mut()
    {
        patch["rotationTiming"]["autoReverse"] = json!(true);
    }
    for index in [1, 2] {
        let end = scene.evaluate("s", index, 1.).unwrap();
        let a = &end.objects["a"];
        assert!((a.local.x - 100.).abs() < 1e-8);
        assert_eq!(a.playback.rotation, 0.);
        assert_eq!(a.playback.opacity, 0.5);
    }
}

#[test]
fn grouped_tick_stays_on_the_rim_through_a_turn() {
    let (mut scene, [key, ..]) = demo();
    apply(
        &mut scene,
        json!({"type":"addObject","id":"tick","origin":{"x":149.75,"y":95},
        "width":0.5,"height":10,"content":{"kind":"path","tool":"line","closed":false,
        "nodes":[{"x":0.5,"y":0},{"x":0.5,"y":1}]}}),
    );
    apply(
        &mut scene,
        json!({"type":"group","id":Uuid::new_v4().to_string(),"ids":["a","tick"]}),
    );
    apply(
        &mut scene,
        json!({"type":"pose","owner":"s","index":1,
        "edit":{"type":"transformSelection","ids":["a","tick"],"field":"rotation","value":-94}}),
    );
    for i in 0..=20 {
        let t = i as f64 / 20.;
        let frame = scene.evaluate("s", 1, t).unwrap();
        let ring = &frame.objects["a"];
        assert_eq!(ring.local, scene.objects["a"].local);
        let tick = &frame.objects["tick"];
        assert_eq!(tick.width, 0.5);
        let x = tick.local.x + tick.width / 2. - ring.local.x - 50.;
        let y = tick.local.y + tick.height / 2. - ring.local.y - 50.;
        let angle = ring.playback.rotation.to_radians();
        assert!((x - 50. * angle.sin()).abs() < 1e-8);
        assert!((y + 50. * angle.cos()).abs() < 1e-8);
    }
    // A separate edit to the tick must not be forced back onto the circle.
    let patch = scene
        .animation
        .transitions
        .get_mut(&key)
        .unwrap()
        .changes
        .get_mut("tick")
        .unwrap();
    patch["x"] = json!(180.);
    let mid = scene.evaluate("s", 1, 0.5).unwrap();
    let tick = &mid.objects["tick"];
    assert!((tick.local.x + tick.width / 2. - (150. + 180.25) / 2.).abs() < 1e-8);
}

#[test]
fn each_destination_samples_its_own_clock() {
    let (mut scene, [key, _, _]) = demo();
    let step = scene.animation.transitions.entry(key.clone()).or_default();
    step.changes
        .insert("a".into(), json!({"x":300,"timing":{"ease":"linear"}}));
    step.changes.insert("b".into(), json!({"x":600}));
    step.changes.insert("c".into(), json!({"opacity":0.25}));
    scene.validate_animation().unwrap();
    let quarter = scene.evaluate("s", 1, 0.25).unwrap();
    assert_eq!(quarter.objects["a"].local.x, 150.);
    assert!((425. ..427.).contains(&quarter.objects["b"].local.x));
    assert_eq!(quarter.objects["c"].playback.opacity, 0.25);
    let step = scene.animation.transitions.get_mut(&key).unwrap();
    step.changes.get_mut("c").unwrap()["timing"] = json!({"ease":"bezier","curve":[0.42,0.,1.,1.]});
    let half = scene.evaluate("s", 1, 0.5).unwrap();
    assert_eq!(half.objects["a"].local.x, 200.);
    assert!((0.76..0.77).contains(&half.objects["c"].playback.opacity));
    assert_eq!(
        scene.evaluate("s", 1, 1.).unwrap().objects["c"]
            .playback
            .opacity,
        0.25
    );
}

#[test]
fn shorter_links_finish_while_the_longest_keeps_moving() {
    let (mut scene, [key, _, _]) = demo();
    let step = scene.animation.transitions.entry(key).or_default();
    step.changes.insert(
        "a".into(),
        json!({"x":300,"timing":{"ease":"linear","duration":0.2}}),
    );
    step.changes.insert(
        "b".into(),
        json!({"x":600,"timing":{"ease":"linear","duration":0.8}}),
    );
    let early = scene.evaluate("s", 1, 0.125).unwrap();
    assert_eq!(early.objects["a"].local.x, 200.);
    assert_eq!(early.objects["b"].local.x, 425.);
    let mid = scene.evaluate("s", 1, 0.5).unwrap();
    assert_eq!(mid.objects["a"].local.x, 300.);
    assert_eq!(mid.objects["b"].local.x, 500.);
}

#[test]
fn motion_waypoints_sample_local_cubics_and_reject_duplicate_times() {
    let (mut scene, [key, _, _]) = demo();
    let zero = json!({"x":0,"y":0});
    let path = json!({"nodes":[
        {"at":0,"x":0,"y":0,"incoming":zero,"handle":{"x":0,"y":40}},
        {"at":0.25,"x":10,"y":50,"incoming":zero,"handle":zero},
        {"at":1,"x":0,"y":0,"incoming":zero,"handle":zero}
    ]});
    scene
        .animation
        .transitions
        .entry(key.clone())
        .or_default()
        .changes
        .insert(
            "a".into(),
            json!({"x":300,"motion":path,"timing":{"ease":"linear"}}),
        );
    scene.validate_animation().unwrap();
    let sample = scene.evaluate("s", 1, 0.125).unwrap();
    assert_eq!(sample.objects["a"].local.y, 140.);
    let waypoint = scene.evaluate("s", 1, 0.25).unwrap();
    assert_eq!(waypoint.objects["a"].local.x, 160.);
    assert_eq!(waypoint.objects["a"].local.y, 150.);
    assert_eq!(
        scene.evaluate("s", 1, 0.625).unwrap().objects["a"].local.y,
        125.
    );
    scene
        .animation
        .transitions
        .get_mut(&key)
        .unwrap()
        .changes
        .get_mut("a")
        .unwrap()["motion"]["nodes"][1]["at"] = json!(1);
    assert_eq!(scene.validate_animation(), Err("invalid_motion_path"));
}

#[test]
fn motion_contours_jump_without_spending_time_between_them() {
    let zero = json!({"x":0,"y":0});
    let mut path = json!({"nodes":[
        {"at":0,"x":0,"y":0,"incoming":zero,"handle":zero},
        {"at":0.5,"x":0,"y":0,"incoming":zero,"handle":zero},
        {"at":0.5,"x":0,"y":80,"incoming":zero,"handle":zero,"move":true},
        {"at":1,"x":0,"y":80,"incoming":zero,"handle":zero}
    ]});
    assert!(super::motion::valid(&path["nodes"]));
    for (time, y) in [(0.499, 0.), (0.5, 80.), (0.501, 80.), (1., 80.)] {
        let mut target = json!({"x":0,"y":0});
        super::motion::apply_offset(&mut target, &path, time);
        assert!((target["y"].as_f64().unwrap() - y).abs() < 1e-10);
    }
    path["nodes"][2]["at"] = json!(0.6);
    assert!(!super::motion::valid(&path["nodes"]));
}

#[test]
fn inserted_path_anchors_interpolate_in_both_directions() {
    let start = json!({"kind":"path","closed":true,"nodes":[
        {"x":0,"y":0,"handle":{"x":0.3,"y":0.3}},
        {"x":1,"y":0}, {"x":1,"y":1},{"x":0,"y":1}]});
    let end = json!({"kind":"path","closed":true,"nodes":[
        {"x":0,"y":0},{"x":0.25,"y":0.5},{"x":0.75,"y":0.5},
        {"x":1,"y":0},{"x":1,"y":1},{"x":0,"y":1},{"x":0.2,"y":0.5}]});
    for (a, b) in [(&start, &end), (&end, &start)] {
        let mid = super::interpolate::mix(a, b, 0.5);
        let nodes = mid["nodes"].as_array().unwrap();
        assert_eq!(nodes.len(), 7);
        assert!((nodes[1]["y"].as_f64().unwrap() - (0.25 + 0.3 * 2. / 9.)).abs() < 1e-8);
        assert_eq!(nodes[3]["x"].as_f64(), Some(1.));
        assert!((nodes[6]["x"].as_f64().unwrap() - 0.04375).abs() < 1e-8);
        assert_eq!(super::interpolate::mix(a, b, 0.), *a);
        assert_eq!(super::interpolate::mix(a, b, 1.), *b);
    }
}

#[test]
fn editing_a_bound_target_moves_the_source_without_replacing_the_wire() {
    let (mut scene, [first, second, _]) = demo();
    scene
        .animation
        .transitions
        .entry(first)
        .or_default()
        .connect
        .push(Connection {
            id: "ab".into(),
            source: "a".into(),
            target: "b".into(),
            property: "x".into(),
            offset: 40.,
            ..Default::default()
        });
    scene
        .animation
        .transitions
        .entry(second)
        .or_default()
        .changes
        .insert("b".into(), json!({"x":240.}));
    scene.validate_animation().unwrap();
    for index in [2, 3] {
        let pose = scene.evaluate("s", index, 1.).unwrap();
        assert_eq!(pose.objects["a"].local.x, 200.);
        assert_eq!(pose.objects["b"].local.x, 240.);
    }
}

#[test]
fn imported_motion_paces_the_curve_without_changing_the_endpoints() {
    let (mut scene, [key, _, _]) = demo();
    let zero = json!({"x":0, "y":0});
    let mut path = json!({"nodes":[
        {"at":0,"x":0,"y":0,"incoming":zero,"handle":zero,"pace":[0,0.25,1]},
        {"at":1,"x":0,"y":0,"incoming":zero,"handle":zero}
    ]});
    assert!(super::motion::valid(&path["nodes"]));
    let step = scene.animation.transitions.entry(key).or_default();
    step.changes.insert(
        "a".into(),
        json!({"x":300,"motion":path,"timing":{"ease":"linear","duration":1}}),
    );
    for (t, x) in [(0., 100.), (0.25, 200.), (1., 300.)] {
        assert_eq!(scene.evaluate("s", 1, t).unwrap().objects["a"].local.x, x);
    }
    path["nodes"][0]["pace"] = json!([0, 0.6, 0.2, 1]);
    assert!(!super::motion::valid(&path["nodes"]));
}

#[test]
fn explicit_spin_preserves_signed_turns_across_clicks() {
    let (mut scene, [first, second, _]) = demo();
    for (key, degrees) in [(first, 360), (second, -180)] {
        scene
            .animation
            .transitions
            .entry(key)
            .or_default()
            .changes
            .insert(
                "a".into(),
                json!({"rotation":degrees,"timing":{"ease":"linear","duration":1,"spin":true}}),
            );
    }
    for (index, degrees) in [(1, 180.), (2, 90.)] {
        let sample = scene.evaluate("s", index, 0.5).unwrap();
        assert_eq!(sample.objects["a"].playback.rotation, degrees);
    }
}

#[test]
fn smooth_timing_preserves_constant_velocity_between_ramps() {
    let (mut scene, [key, _, _]) = demo();
    scene.animation.transitions.entry(key).or_default().changes.insert(
        "a".into(),
        json!({"rotation":360,"timing":{"ease":"smooth","duration":1,"spin":true,"ramp":[0.3,0.1]}}),
    );
    for (time, angle) in [(0.1, 25. / 6.), (0.3, 67.5), (0.5, 157.5), (0.9, 337.5)] {
        let sample = scene.evaluate("s", 1, time).unwrap();
        assert!((sample.objects["a"].playback.rotation - angle).abs() < 1e-8);
    }
}

#[test]
fn smooth_sections_follow_the_original_rotation_through_both_ramps() {
    let (mut scene, [key, _, _]) = demo();
    let original = json!({"rotation":360,"timing":{"ease":"smooth","duration":1,"spin":true,"ramp":[0.3,0.1]}});
    scene.animation.transitions.entry(key.clone()).or_default().changes.insert("a".into(), original);
    let angle = |scene: &Scene, time| scene.evaluate("s", 1, time).unwrap().objects["a"].playback.rotation;
    let mut section = scene.clone();
    let set_range = |section: &mut Scene, range: Value| {
        let step = section.animation.transitions.get_mut(&key).unwrap();
        step.changes.get_mut("a").unwrap()["timing"]["rampRange"] = range;
    };
    for (lo, hi) in [(0., 0.1), (0.1, 0.95), (0.95, 1.), (0.9999, 1.)] {
        set_range(&mut section, json!([lo, hi]));
        section.validate_animation().unwrap();
        let start = angle(&scene, lo);
        let span = angle(&scene, hi) - start;
        for n in 0..=60 {
            let t = n as f64 / 60.;
            let travel = span * angle(&section, t) / 360.;
            assert!((angle(&scene, lo + t * (hi - lo)) - start - travel).abs() < 1e-9);
        }
    }
    for range in [json!([-0.1, 1]), json!([0, 1.1]), json!([0.5, 0.5]), json!([1, 0]), json!([0])] {
        set_range(&mut section, range);
        assert_eq!(section.validate_animation(), Err("invalid_easing"));
    }
}

#[test]
fn stretch_samples_from_identity_then_inherits_the_last_scale() {
    let (mut scene, [first, second, _]) = demo();
    for (key, factors) in [(first, [1.5, 1.]), (second, [2.25, 0.5])] {
        scene
            .animation
            .transitions
            .entry(key)
            .or_default()
            .changes
            .insert(
                "a".into(),
                json!({"stretch":factors,"timing":{"ease":"linear","duration":1}}),
            );
    }
    for (index, expected) in [(1, [1.25, 1.]), (2, [1.875, 0.75])] {
        let sample = scene.evaluate("s", index, 0.5).unwrap();
        assert_eq!(sample.objects["a"].playback.stretch, Some(expected));
    }
}

#[test]
fn partial_cycles_hold_the_sampled_pose_across_clicks() {
    let (mut scene, [first, second, _]) = demo();
    let step = scene.animation.transitions.entry(first).or_default();
    step.changes.insert("a".into(), json!({"rotation":360,"timing":{"ease":"linear","duration":1,"cycles":1.75,"autoReverse":true,"spin":true}}));
    step.changes.insert("b".into(), json!({"x":600,"timing":{"ease":"linear","duration":2,"cycles":0.25}}));
    scene.animation.transitions.entry(second).or_default().changes.insert(
        "a".into(), json!({"rotation":240,"timing":{"ease":"linear","duration":1}}),
    );
    for (index, t, angle, x) in [
        (1, 0.5, 180., 425.),
        (1, 1., 180., 450.),
        (2, 0., 180., 450.),
        (2, 0.5, 210., 450.),
        (2, 1., 240., 450.),
    ] {
        let pose = scene.evaluate("s", index, t).unwrap();
        assert_eq!(pose.objects["a"].playback.rotation, angle);
        assert_eq!(pose.objects["b"].local.x, x);
    }
}

#[test]
fn repeated_turns_reverse_to_the_resting_pose_before_later_clicks() {
    let (mut scene, [first, second, _]) = demo();
    let step = scene.animation.transitions.entry(first).or_default();
    step.changes.insert("a".into(), json!({"rotation":360,"timing":{"ease":"linear","duration":1,"cycles":2,"autoReverse":true,"spin":true}}));
    step.changes.insert(
        "b".into(),
        json!({"x":600,"timing":{"ease":"linear","duration":2,"cycles":2}}),
    );
    for (t, angle, x) in [
        (0.125, 360., 450.),
        (0.25, 0., 500.),
        (0.4375, 180., 575.),
        (0.5 - f64::EPSILON, 0., 400.),
        (0.5, 0., 400.),
        (0.75, 0., 500.),
        (1. - f64::EPSILON, 0., 600.),
        (1., 0., 600.),
    ] {
        let pose = scene.evaluate("s", 1, t).unwrap();
        assert_eq!(pose.objects["a"].playback.rotation, angle);
        assert_eq!(pose.objects["b"].local.x, x);
    }
    scene
        .animation
        .transitions
        .entry(second)
        .or_default()
        .changes
        .insert(
            "a".into(),
            json!({"rotation":90,"timing":{"ease":"linear","duration":1}}),
        );
    let pose = scene.evaluate("s", 2, 0.5).unwrap();
    assert_eq!(pose.objects["a"].playback.rotation, 45.);
    assert_eq!(pose.objects["b"].local.x, 600.);
}

#[test]
fn reversed_absolute_path_stays_at_the_first_knot_after_playback() {
    let (mut scene, [first, _, _]) = demo();
    let point = json!({"x":0,"y":0});
    scene
        .animation
        .transitions
        .entry(first)
        .or_default()
        .changes
        .insert(
            "a".into(),
            json!({
                "x":300,"y":100,"timing":{"ease":"linear","duration":1,"autoReverse":true},
                "motion":{"nodes":[
                    {"at":0,"x":30,"y":0,"handle":point,"incoming":point},
                    {"at":1,"x":0,"y":0,"handle":point,"incoming":point}
                ]}
            }),
        );
    for (index, t, x) in [(1, 0., 130.), (1, 0.5, 300.), (1, 1., 130.), (2, 1., 130.)] {
        let pose = scene.evaluate("s", index, t).unwrap();
        assert_eq!(pose.objects["a"].local.x, x);
    }
}

#[test]
fn staggered_links_hold_the_previous_pose_until_their_start() {
    let (mut scene, [key, _, _]) = demo();
    let step = scene.animation.transitions.entry(key).or_default();
    step.changes.insert(
        "a".into(),
        json!({"x":300,"timing":{"ease":"linear","duration":0.5,"offset":0.5}}),
    );
    step.changes.insert(
        "b".into(),
        json!({"x":600,"timing":{"ease":"cut","duration":0,"offset":0.65}}),
    );
    let before = scene.evaluate("s", 1, 0.4).unwrap();
    assert_eq!(before.objects["a"].local.x, 100.);
    assert_eq!(before.objects["b"].local.x, 400.);
    let after = scene.evaluate("s", 1, 0.75).unwrap();
    assert_eq!(after.objects["a"].local.x, 200.);
    assert_eq!(after.objects["b"].local.x, 600.);
}

#[test]
fn rotation_and_position_have_independent_clocks_and_resting_poses() {
    let (mut scene, [key, _, _]) = demo();
    let step = scene.animation.transitions.entry(key).or_default();
    for (id, reverse) in [("a", true), ("b", false)] {
        step.changes.insert(id.into(),json!({"x":800,"rotation":360,
            "timing":{"ease":"linear","duration":0.5,"autoReverse":reverse},
            "rotationTiming":{"ease":"linear","spin":true,"offset":0.5,"duration":1,"autoReverse":!reverse}}));
    }
    let sample = scene.evaluate("s", 1, 2. / 3.).unwrap();
    assert_eq!(sample.objects["a"].local.x, 100.);
    assert_eq!(sample.objects["a"].playback.rotation, 180.);
    assert_eq!(sample.objects["b"].local.x, 800.);
    assert_eq!(sample.objects["b"].playback.rotation, 360.);
    let after = scene.evaluate("s", 2, 1.).unwrap();
    assert_eq!(after.objects["a"].playback.rotation, 360.);
    assert_eq!(after.objects["b"].playback.rotation, 0.);
}

#[test]
fn morph_motion_matches_recorded_positions() {
    let (mut scene, [key, _, _]) = demo();
    let step = scene.animation.transitions.entry(key).or_default();
    step.changes.insert(
        "a".into(),
        json!({"x":1700,"timing":{"ease":"glide","duration":0.7}}),
    );
    scene.validate_animation().unwrap();
    for (ms, distance) in [(66., 114.36), (231., 790.57), (429., 1383.09)] {
        let sample = scene.evaluate("s", 1, ms / 700.).unwrap();
        assert!((sample.objects["a"].local.x - 100. - distance).abs() < 0.15);
    }
}

#[test]
fn compound_paths_subdivide_each_loop_without_bridging_the_gap() {
    let from = json!([
        {"x":0,"y":0},{"x":1,"y":0},{"x":1,"y":1},
        {"x":0.3,"y":0.3,"move":true},{"x":0.4,"y":0.3},{"x":0.5,"y":0.3},{"x":0.5,"y":0.5}
    ]);
    let to = json!([
        {"x":0,"y":0},{"x":0.5,"y":0},{"x":1,"y":0},{"x":1,"y":1},
        {"x":0.3,"y":0.3,"move":true},{"x":0.5,"y":0.3},{"x":0.5,"y":0.5}
    ]);
    for (start, end) in [(&from, &to), (&to, &from)] {
        let nodes = super::contour::mix(start, end, true, 0.5).unwrap();
        assert_eq!(nodes.as_array().unwrap().len(), 8);
        assert_eq!(nodes[4]["move"], true);
        assert_eq!(nodes[4]["x"], 0.3);
        assert_eq!(nodes[3]["y"], 1.);
    }
}

#[test]
fn rgb_text_fades_interpolate_alpha_without_tinting_visible_ink() {
    let style = json!({"fill":"#FFFFFF", "typography":{"runs":[
        {"start":0,"end":2,"fill":"#FF000000"},
        {"start":2,"end":4,"fill":"#00FF0080"}
    ]}});
    let target = json!({"typography":{"runs":[
        {"start":0,"end":2,"fill":"#0000FF"},
        {"start":2,"end":4,"fill":"#00000000"}
    ]}});
    let mut sample = target.clone();
    super::interpolate::mix_rgb_paint(&style, &target, &mut sample, 0.5, &serde_json::Value::Null);
    assert_eq!(sample["typography"]["runs"][0]["fill"], "#0000FF80");
    assert_eq!(sample["typography"]["runs"][1]["fill"], "#00FF0040");
    let solid = json!("#00FF0080");
    let clear = json!("#FF000000");
    assert_eq!(super::interpolate::mix(&solid, &clear, 0.5), "#00FF0040");
    assert_eq!(super::interpolate::mix(&clear, &solid, 0.5), "#00FF0040");
}

#[test]
fn office_rgb_tracks_hold_color_and_release_transparency() {
    let (mut scene, [one, two, _]) = demo();
    scene
        .animation
        .transitions
        .entry(one)
        .or_default()
        .changes
        .insert(
            "a".into(),
            json!({"style":{"fill":"#ED7D31"},"timing":{"rgb":true,"ease":"linear","duration":1}}),
        );
    scene
        .animation
        .transitions
        .entry(two)
        .or_default()
        .changes
        .insert(
            "a".into(),
            json!({"timing":{"temporaryOpacity":0.5,"ease":"linear","duration":1}}),
        );
    let at = |i, t| scene.evaluate("s", i, t).unwrap().objects["a"].properties();
    assert_eq!(at(1, 0.5)["style"]["fill"], "#967D71");
    assert_eq!(at(2, 0.5)["style"]["fill"], "#ED7D31");
    assert_eq!(at(2, 0.5)["opacity"], 0.5);
    assert_eq!(at(2, 1.)["opacity"], 1.);
}

#[test]
fn signed_hue_turns_inherit_the_previous_build() {
    let (mut scene, [first, second, third]) = demo();
    for (key, hue) in [(first, 120), (second, -120), (third, 360)] {
        scene
            .animation
            .transitions
            .entry(key)
            .or_default()
            .changes
            .insert(
                "a".into(),
                json!({"timing":{"hue":hue,"ease":"linear","duration":1}}),
            );
    }
    let color = |i, t| {
        scene.evaluate("s", i, t).unwrap().objects["a"].properties()["style"]["fill"].clone()
    };
    assert_eq!(color(1, 1.), "#B13E7C");
    assert_eq!(color(2, 0.5), color(1, 0.5));
    assert_eq!(color(2, 1.), "#3E7CB1");
    assert_eq!(color(3, 0.), "#3E7CB1");
    assert_eq!(color(3, 1. / 3.), "#B13E7C");
    assert_eq!(color(3, 1.), "#3E7CB1");
}

#[test]
fn angle_follower_starts_at_the_previous_pose_and_tracks_the_sampled_driver() {
    let (mut scene, [first, ..]) = demo();
    let base = &mut scene
        .animation
        .transitions
        .entry("s".into())
        .or_default()
        .changes;
    for (id, object, x) in [("left", "a", 150.), ("right", "b", 450.)] {
        base.insert(
            id.into(),
            json!({"widget":"handle","object":object,"x":x,"y":150.,
            "u":0.5,"v":0.5,"locks":{}}),
        );
    }
    base.insert(
        "span".into(),
        json!({"widget":"measure","a":"left","b":"right",
        "x":300.,"y":150.,"distance":300.,"angle":0.,"locks":{"angle":true}}),
    );
    scene
        .animation
        .transitions
        .entry(first)
        .or_default()
        .changes
        .insert("a".into(), json!({"y":500.}));
    for i in 0..=36 {
        let pose = scene.evaluate("s", 1, i as f64 / 36.).unwrap();
        let a = pose.objects["a"].local;
        let b = pose.objects["b"].local;
        assert!((a.y - b.y).abs() < 1e-6);
        assert!((b.x - a.x - 300f64.hypot(a.y - 100.)).abs() < 1e-6);
    }
}

#[test]
fn incoming_motion_does_not_inherit_a_destination_angle_lock() {
    let (mut scene, [first, second, third]) = demo();
    let steps = &mut scene.animation.transitions;
    steps
        .entry(first)
        .or_default()
        .changes
        .insert("a".into(), json!({"y":500.}));
    let arrival = &mut steps.entry(second).or_default().changes;
    arrival.insert("a".into(), json!({"y":100.}));
    for (id, object, x) in [("left", "a", 150.), ("right", "b", 450.)] {
        arrival.insert(
            id.into(),
            json!({"widget":"handle","object":object,
            "x":x,"y":150.,"u":0.5,"v":0.5,"locks":{}}),
        );
    }
    arrival.insert(
        "span".into(),
        json!({"widget":"measure","a":"left","b":"right",
        "x":300.,"y":150.,"distance":300.,"angle":0.,"locks":{"angle":true}}),
    );
    steps
        .entry(third)
        .or_default()
        .changes
        .insert("a".into(), json!({"y":500.}));
    for i in 0..=60 {
        let t = i as f64 / 60.;
        let incoming = scene.evaluate("s", 2, t).unwrap();
        let b = incoming.objects["b"].local;
        assert!((b.x - 400.).hypot(b.y - 100.) < 1e-6);
        let outgoing = scene.evaluate("s", 3, t).unwrap();
        assert!((outgoing.objects["a"].local.y - outgoing.objects["b"].local.y).abs() < 1e-6);
    }
}

#[test]
fn design_drag_translates_sparse_keys_without_recording_a_pose() {
    let (mut scene, [first, middle, last]) = demo();
    let start = scene
        .animation
        .transitions
        .entry(first.clone())
        .or_default();
    start
        .changes
        .insert("a".into(), json!({"x":300., "motion":{"x":20., "y":50.}}));
    start.connect.push(Connection {
        id: "ab".into(),
        source: "a".into(),
        target: "b".into(),
        property: "x".into(),
        offset: 25.,
        ..Default::default()
    });
    scene
        .animation
        .transitions
        .entry(last.clone())
        .or_default()
        .changes
        .insert("a".into(), json!({"y":240.}));
    let view = super::View {
        positions: [("s".into(), middle.clone())].into(),
        ..Default::default()
    };
    let edit = json!({"type":"moveObject","id":"a","origin":{"x":320,"y":115},"pointer":{"x":350,"y":150}});
    scene
        .edit_visible(serde_json::from_value(edit).unwrap(), &view)
        .unwrap();
    assert_eq!(scene.objects["a"].local.x, 120.);
    assert_eq!(scene.objects["a"].local.y, 115.);
    assert_eq!(
        scene.animation.transitions[&first].changes["a"],
        json!({"x":320., "motion":{"x":20., "y":50.}})
    );
    assert_eq!(
        scene.animation.transitions[&last].changes["a"],
        json!({"y":255.})
    );
    assert!(!scene.animation.transitions.contains_key(&middle));
    assert_eq!(view.visible(&scene).unwrap().objects["b"].local.x, 345.);
    assert_eq!(scene.objects["b"].local.x, 400.);
    let edit = json!({"type":"setPlacement","id":"a","field":"y","value":130});
    scene
        .edit_visible(serde_json::from_value(edit).unwrap(), &view)
        .unwrap();
    assert_eq!(
        scene.evaluate("s", 3, 1.).unwrap().objects["a"].local.y,
        270.
    );
    assert!(!scene.animation.transitions.contains_key(&middle));
}

#[test]
fn design_drag_of_either_rigid_endpoint_moves_both_without_keying() {
    for driver in ["a", "b"] {
        let (mut scene, _) = demo();
        let step = scene.animation.transitions.entry("s".into()).or_default();
        let [left, right, bridge] = std::array::from_fn(|_| Uuid::new_v4().to_string());
        step.changes = serde_json::from_value(json!({
            (left.clone()):{"widget":"handle","object":"a","u":0.5,"v":0.5,"x":150,"y":150,"locks":{}},
            (right.clone()):{"widget":"handle","object":"b","u":0.5,"v":0.5,"x":450,"y":150,"locks":{}},
            (bridge):{"widget":"measure","a":left,"b":right,"x":300,"y":150,"distance":300,"angle":0,"locks":{"distance":true,"angle":true}}
        })).unwrap();
        let original = scene.animation.clone();
        let edit = json!({"type":"moveObjects","ids":[driver],"delta":{"x":0,"y":75}});
        scene
            .edit_visible(
                serde_json::from_value(edit).unwrap(),
                &super::View::default(),
            )
            .unwrap();
        assert_eq!(scene.animation, original);
        for id in ["a", "b"] {
            assert_eq!(scene.objects[id].local.y, 175.);
        }
    }
}

#[test]
fn design_changes_preserve_sparse_keys_and_introductions() {
    let (mut scene, [first, middle, last]) = demo();
    scene
        .animation
        .transitions
        .entry(first.clone())
        .or_default()
        .changes
        .insert(
            "a".into(),
            json!({"rotation":45., "timing":{"ease":"linear"}}),
        );
    scene
        .animation
        .transitions
        .entry(last.clone())
        .or_default()
        .changes
        .insert("a".into(), json!({"rotation":90., "opacity":0.25}));
    let view = super::View {
        positions: [("s".into(), middle.clone())].into(),
        ..Default::default()
    };
    let edit = json!({"type":"setPlacement","id":"a","field":"rotation","value":65});
    scene
        .edit_visible(serde_json::from_value(edit).unwrap(), &view)
        .unwrap();
    assert_eq!(scene.objects["a"].playback.rotation, 20.);
    assert_eq!(
        scene.animation.transitions[&first].changes["a"],
        json!({"rotation":65., "timing":{"ease":"linear"}})
    );
    assert_eq!(
        scene.animation.transitions[&last].changes["a"],
        json!({"rotation":110., "opacity":0.25})
    );
    let edit = json!({"type":"addObject","id":"t","origin":{"x":40,"y":40},"width":200,"height":80,"content":{"kind":"text","text":"Old"}});
    scene
        .edit_visible(serde_json::from_value(edit).unwrap(), &view)
        .unwrap();
    let later = super::View {
        positions: [("s".into(), last)].into(),
        ..Default::default()
    };
    let edit = json!({"type":"setText","id":"t","text":"New"});
    scene
        .edit_visible(serde_json::from_value(edit).unwrap(), &later)
        .unwrap();
    assert_eq!(scene.animation.introduced["t"], middle);
    assert!(!scene.animation.transitions.contains_key(&middle));
    assert!(
        !scene.evaluate("s", 1, 1.).unwrap().objects["t"]
            .playback
            .show
    );
    let visible = scene.evaluate("s", 2, 1.).unwrap();
    assert_eq!(json!(visible.objects["t"])["content"]["text"], "New");
}

#[test]
fn first_crop_and_tracking_keys_use_displayed_defaults() {
    use super::interpolate::mix;
    let image = json!({"kind":"image"});
    let left = json!({"tile":{"width":80.,"x":-4.}});
    let right = json!({"tile":{"width":40.,"x":8.}});
    assert_eq!(mix(&left, &right, 0.5)["tile"], json!({"width":60.,"x":2.}));
    assert_eq!(mix(&left, &right, 1.5)["tile"], right["tile"]);
    let sheared = json!({"kind":"image","shear":0.6});
    assert_eq!(mix(&image, &sheared, 0.5)["shear"], 0.3);
    assert_eq!(mix(&image, &sheared, 2.)["shear"], 0.6);
    let cropped = json!({"kind":"image","crop":[0.8,-0.1,0.1,0.]});
    assert_eq!(mix(&image, &cropped, 0.5)["crop"], json!([0.4,-0.05,0.05,0.]));
    assert_eq!(mix(&image, &cropped, 1.2)["crop"], cropped["crop"]);
    let label = json!({"font":"Arial","size":40});
    assert_eq!(mix(&label, &json!({"letterSpacing":2}), 0.5)["letterSpacing"], 1.25);
}

#[test]
fn tracking_links_follow_automatic_spacing_without_fixing_the_source() {
    let link = Connection {
        source: "a".into(),
        target: "b".into(),
        property: "style.typography.letterSpacing".into(),
        offset: -1.,
        ..Default::default()
    };
    let text = json!({"style":{"typography":{"font":"Arial","size":40}}});
    let mut values = std::collections::HashMap::from([
        ("a".into(), text.clone()),
        ("b".into(), text),
    ]);
    for (size, expected) in [(40, -0.5), (80, 0.)] {
        values.get_mut("a").unwrap()["style"]["typography"]["size"] = json!(size);
        Connection::solve(&[&link], &mut values).unwrap();
        assert_eq!(values["b"]["style"]["typography"]["letterSpacing"], expected);
        assert!(values["a"]["style"]["typography"]["letterSpacing"].is_null());
    }
}

#[test]
fn design_detach_skips_the_constraint_trial_for_the_old_frame() {
    let (mut scene, [first, _, _]) = demo();
    apply(
        &mut scene,
        json!({"type":"addObject","id":"frame","origin":{"x":100,"y":500},"width":500,"height":400,"content":{"kind":"frame"}}),
    );
    apply(
        &mut scene,
        json!({"type":"addObject","id":"item","origin":{"x":150,"y":550},"width":50,"height":90}),
    );
    let step = scene
        .animation
        .transitions
        .entry(first.clone())
        .or_default();
    step.changes.insert("item".into(), json!({"opacity":0.5}));
    step.changes.insert(
        Uuid::new_v4().to_string(),
        json!({"widget":"handle","object":"a","u":0.5,"v":0.5,"x":150,"y":150,"locks":{}}),
    );
    let view = super::View {
        positions: [("s".into(), first)].into(),
        ..Default::default()
    };
    let drag = json!({"type":"moveObject","id":"item","origin":{"x":800,"y":500},"pointer":{"x":810,"y":510}});
    scene
        .edit_visible(serde_json::from_value(drag).unwrap(), &view)
        .unwrap();
    let child = &scene.objects["item"];
    assert!(child.frame.is_none() && child.sizing.is_none());
    assert_eq!(child.local.x, 800.);
    assert_eq!(child.playback.opacity, 1.);
    assert_eq!(
        view.visible(&scene).unwrap().objects["item"]
            .playback
            .opacity,
        0.5
    );
}


#[test]
fn animated_text_paint_uses_the_inherited_and_explicit_inks() {
    let (mut scene, [one, _, _]) = demo();
    apply(
        &mut scene,
        json!({"type":"addObject","id":"ink","origin":{"x":120,"y":250},"width":300,"height":100,"content":{"kind":"text","text":"ABC"}}),
    );
    scene.animation.transitions.entry("s".into()).or_default().changes.insert("ink".into(),
        json!({"style":{"fill":"#000000","typography":{"runs":[{"start":1,"end":2,"bold":true,"fill":"#0000FF"}]}}}));
    scene.animation.transitions.entry(one).or_default().changes.insert("ink".into(),
        json!({"style":{"typography":{"runs":[{"start":0,"end":1,"fill":"#FF0000"},{"start":1,"end":2,"bold":true,"fill":"#FF0000"}]}},
            "timing":{"rgb":true,"ease":"linear","duration":1}}));
    let mid = scene.evaluate("s", 1, 0.5).unwrap().objects["ink"].properties();
    let runs = &mid["style"]["typography"]["runs"];
    assert_eq!(runs[0]["fill"], "#800000");
    assert_eq!(runs[1]["fill"], "#800080");
    assert_eq!(runs[1]["bold"], true);
}

#[test]
fn group_turn_keeps_its_radius_on_a_shared_bend() {
    let (mut scene, [key, ..]) = demo();
    apply(
        &mut scene,
        json!({"type":"group","id":Uuid::new_v4().to_string(),"ids":["a","b"]}),
    );
    let step = scene.animation.transitions.entry(key.clone()).or_default();
    for (id, x) in [("a", 600), ("b", 300)] {
        step.changes.insert(
            id.into(),
            json!({"x":x,"y":100,"rotation":180,"motion":{"x":0,"y":-80},
                "timing":{"ease":"linear","duration":1},
                "rotationTiming":{"ease":"linear","duration":1,"spin":true}}),
        );
    }
    for frame in 0..=60 {
        let t = f64::from(frame) / 60.;
        let pose = scene.evaluate("s", 1, t).unwrap();
        let a = &pose.objects["a"].local;
        let b = &pose.objects["b"].local;
        assert!(((a.x - b.x).hypot(a.y - b.y) - 300.).abs() < 1e-8);
        assert!(((a.x + b.x) / 2. - (250. + 200. * t)).abs() < 1e-8);
        assert!(((a.y + b.y) / 2. - (100. - 160. * t * (1. - t))).abs() < 1e-8);
    }
    let step = scene.animation.transitions.get_mut(&key).unwrap();
    step.changes.get_mut("b").unwrap()["motion"]["y"] = json!(80);
    let pose = scene.evaluate("s", 1, 0.5).unwrap();
    assert_eq!(pose.objects["a"].local.y, 60.);
    assert_eq!(pose.objects["b"].local.y, 140.);
}

#[test]
fn image_shear_keys_leave_the_source_and_previous_build_unchanged() {
    let (mut scene, [_, key, _]) = demo();
    apply(&mut scene, json!({"type":"addObject","id":"photo","origin":{"x":160,"y":300},
        "width":320,"height":180,"content":{"kind":"image","src":"assets/photo.png"}}));
    apply(&mut scene, json!({"type":"pose","owner":"s","index":2,
        "edit":{"type":"setImageShear","ids":["photo"],"value":-0.4}}));
    let patch = &scene.animation.transitions[&key].changes["photo"];
    assert_eq!(patch["content"], json!({"shear":-0.4}));
    let before = scene.evaluate("s", 1, 1.).unwrap();
    assert_eq!(before.objects["photo"].content, scene.objects["photo"].content);
    let after = scene.evaluate("s", 3, 1.).unwrap();
    assert_eq!(json!(after.objects["photo"].content)["shear"], -0.4);
}

#[test]
fn absolute_opacity_restores_the_held_value() {
    let (mut scene, [one, two, _]) = demo();
    for (key, patch) in [
        (one, json!({"opacity":0.4})),
        (two, json!({"timing":{"ease":"linear","duration":1,"temporaryOpacity":0.7,"absoluteOpacity":true}})),
    ] {
        scene.animation.transitions.entry(key).or_default().changes.insert("a".into(), patch);
    }
    for (fraction, expected) in [(0., 0.4), (0.5, 0.7), (1., 0.4)] {
        let sample = scene.evaluate("s", 2, fraction).unwrap();
        assert_eq!(sample.objects["a"].properties()["opacity"], expected);
    }
}

#[test]
fn temporary_opacity_holds_through_turns_and_repeats() {
    let (mut scene, [one, two, _]) = demo();
    let marker = json!({"ease":"linear", "duration":1, "offset":0.25,
        "autoReverse":true, "cycles":2, "temporaryOpacity":0.4});
    for (key, patch) in [
        (one, json!({"timing":marker})),
        (two, json!({"x":300, "timing":{"ease":"linear","duration":2}, "emphasisTiming":marker})),
    ] {
        scene.animation.transitions.entry(key).or_default().changes.insert("a".into(), patch);
    }
    for (index, span) in [(1, 1.25), (2, 2.)] {
        for time in [0., 0.125, 0.25, 0.5, 0.75, 1., 1.25] {
            let sample = scene.evaluate("s", index, time / span).unwrap();
            let expected = if (0.25..1.25).contains(&time) { 0.4 } else { 1. };
            assert_eq!(sample.objects["a"].properties()["opacity"], expected);
        }
    }
}

#[test]
fn temporary_emphasis_and_motion_have_independent_intervals() {
    let (mut scene, [first, second, _]) = demo();
    for (key, x, movement, marker) in [(first, 300, 1., 0.), (second, 500, 0., 1.)] {
        scene.animation.transitions.entry(key).or_default().changes.insert(
            "a".into(), json!({"x":x,
                "timing":{"ease":"linear","duration":1,"offset":movement},
                "emphasisTiming":{"ease":"linear","duration":1,"offset":marker,"temporaryOpacity":0.4}}));
    }
    let at = |i, t| scene.evaluate("s", i, t).unwrap().objects["a"].properties();
    for (i, t, x, opacity) in [(1,0.25,100.,0.4),(1,0.75,200.,1.),(2,0.25,400.,1.),(2,0.75,500.,0.4),(2,1.,500.,1.)] {
        let pose = at(i,t);
        assert_eq!(pose["x"].as_f64(), Some(x));
        assert_eq!(pose["opacity"].as_f64(), Some(opacity));
    }
}

#[test]
fn legacy_style_keys_keep_the_trigger_offset_and_saved_pose() {
    let (mut scene, [one, _, _]) = demo();
    apply(
        &mut scene,
        json!({"type":"addObject","id":"ink","origin":{"x":120,"y":250},"width":300,"height":100,"content":{"kind":"text","text":"ABC"}}),
    );
    scene.animation.transitions.entry(one.clone()).or_default().changes.insert("ink".into(),
        json!({"style":{"typography":{"runs":[{"start":0,"end":3,"underline":true}]}},
            "timing":{"ease":"linear","offset":0.5,"duration":0.5,"runHolds":[
                {"until":0.5,"runs":[{"start":0,"end":3,"bold":true}]},
                {"until":1,"runs":[{"start":0,"end":3,"italic":true}]}
            ]}}));
    let mut positions = [("s".to_string(),one.clone())].into();
    assert!(scene.animation.expand_style_keys(&mut positions));
    assert!(!scene.animation.expand_style_keys(&mut positions));
    scene.validate_animation().unwrap();
    let keys = &scene.animation.sequences["s"];
    assert_eq!(keys.len(), 5);
    assert_eq!(positions["s"],keys[2].id);
    assert_eq!(keys[0].id,one);
    assert!(!keys[0].automatic);
    assert!(keys[1..3].iter().all(|k| k.automatic && k.delay == 0.25));
    for (index, mark) in [(1,"bold"), (2,"italic"), (3,"underline")] {
        let pose = scene.evaluate("s", index, 1.).unwrap();
        assert_eq!(pose.objects["ink"].properties()["style"]["typography"]["runs"][0][mark], true);
    }
}

#[test]
fn partial_text_cycles_keep_each_letters_opacity_on_the_next_click() {
    let (mut scene, [first, second, _]) = demo();
    apply(&mut scene, json!({"type":"addObject","id":"ink","origin":{"x":100,"y":110},
        "width":400,"height":100,"content":{"kind":"text","text":"ABCD"}}));
    scene.animation.transitions.entry(second).or_default().changes.insert("ink".into(), json!({"x":200}));
    for (show, reverse, cycles) in [(true, false, 2.5), (false, true, 1.75)] {
        scene.animation.transitions.entry("s".into()).or_default().changes
            .insert("ink".into(), json!({"show":!show}));
        scene.animation.transitions.entry(first.clone()).or_default().changes.insert("ink".into(),
            json!({"show":show,"timing":{"ease":"linear","cycles":cycles,"autoReverse":reverse,
                "duration":2.5,"textSteps":{"unit":"character","offsets":[0,1,2,3,4],"interval":0.2}}}));
        scene.validate_animation().unwrap();
        for (index, progress) in [(1, 1.), (2, 0.), (2, 0.5), (2, 1.)] {
            let pose = scene.evaluate("s", index, progress).unwrap();
            let ink = &pose.objects["ink"].playback;
            assert!(ink.show);
            let reveal = ink.reveal.as_ref().unwrap();
            assert_eq!(reveal.exiting, !show);
            assert_eq!(reveal.progress, 0.5);
            assert_eq!(reveal.text_steps.as_ref().unwrap()["offsets"], json!([0,1,2,3,4]));
        }
    }
}

#[test]
fn split_paragraph_fades_keep_the_siblings_and_the_original_word_clock() {
    let (mut scene, [first, mark, last]) = demo();
    apply(&mut scene, json!({"type":"addObject","id":"ink","origin":{"x":100,"y":110},
        "width":400,"height":300,"content":{"kind":"text","text":"A\nGo now\nB"}}));
    scene.animation.transitions.entry(mark).or_default().changes.insert("ink".into(),
        json!({"style":{"typography":{"runs":[{"start":2,"end":8,"bold":true}]}},
            "timing":{"ease":"cut","duration":0}}));
    for to in [0., 1.] {
        scene.animation.transitions.entry("s".into()).or_default().changes
            .insert("ink".into(), json!({"paragraphs":[1.,1.-to,0.]}));
        for (key, range) in [(&first, [0., 0.4]), (&last, [0.4, 1.])] {
            scene.animation.transitions.entry(key.clone()).or_default().changes.insert("ink".into(),
                json!({"paragraphs":[1.,to,0.],"timing":{"ease":"linear","duration":range[1]-range[0],
                    "textSteps":{"unit":"word","offsets":[2,5,8],"interval":0.25,"fadeRange":range}}}));
        }
        scene.validate_animation().unwrap();
        for (index, t, p) in [(1, 1., 0.4), (2, 1., 0.4), (3, 0., 0.4), (3, 0.5, 0.7)] {
            let pose = scene.evaluate("s", index, t).unwrap();
            let ink = &pose.objects["ink"].playback;
            assert!(ink.show);
            let reveal = ink.reveal.as_ref().unwrap();
            assert_eq!(reveal.rows, Some([vec![1.,1.-to,0.], vec![1.,to,0.]]));
            assert!((reveal.progress - p).abs() < 1e-9);
            assert!((ink.paragraphs[1] - if to == 1. { p } else { 1.-p }).abs() < 1e-9);
        }
        let end = scene.evaluate("s", 3, 1.).unwrap();
        assert_eq!(end.objects["ink"].playback.paragraphs, [1.,to,0.]);
        assert!(end.objects["ink"].playback.reveal.is_none());
    }
}

#[test]
fn a_text_fade_keeps_its_position_across_a_formatting_cut() {
    let (mut scene, [first, mark, last]) = demo();
    apply(&mut scene, json!({"type":"addObject","id":"ink","origin":{"x":100,"y":110},
        "width":400,"height":100,"content":{"kind":"text","text":"Go now"}}));
    scene.animation.transitions.entry(mark).or_default().changes.insert("ink".into(),
        json!({"style":{"typography":{"runs":[{"start":0,"end":6,"bold":true}]}},
            "timing":{"ease":"cut","duration":0}}));
    for show in [true, false] {
        scene.animation.transitions.entry("s".into()).or_default().changes
            .insert("ink".into(), json!({"show":!show}));
        for (key, range) in [(&first, [0., 0.4]), (&last, [0.4, 1.])] {
            scene.animation.transitions.entry(key.clone()).or_default().changes.insert("ink".into(),
                json!({"show":show,"timing":{"ease":"linear","duration":range[1]-range[0],
                    "textSteps":{"unit":"word","offsets":[0,3,6],"interval":0.25,"fadeRange":range}}}));
        }
        scene.validate_animation().unwrap();
        for (index, t, p) in [(1, 0.5, 0.2), (1, 1., 0.4), (2, 1., 0.4), (3, 0.5, 0.7)] {
            let pose = scene.evaluate("s", index, t).unwrap();
            let item = &pose.objects["ink"];
            assert!(item.playback.show);
            let reveal = item.playback.reveal.as_ref().unwrap();
            assert_eq!(reveal.exiting, !show);
            assert!((reveal.progress - if show { p } else { 1.-p }).abs() < 1e-9);
            assert_eq!(reveal.text_steps.as_ref().unwrap()["offsets"], json!([0,3,6]));
            assert!(item.properties().get("reveal").is_none());
        }
        let end = scene.evaluate("s", 3, 1.).unwrap();
        assert_eq!(end.objects["ink"].playback.show, show);
        assert!(end.objects["ink"].playback.reveal.is_none());
    }
    for invalid in [json!([0.4]), json!([0.6,0.5]), json!([-1,1]), json!([0,1.2])] {
        scene.animation.transitions.get_mut(&last).unwrap().changes.get_mut("ink").unwrap()
            ["timing"]["textSteps"]["fadeRange"] = invalid;
        assert!(scene.validate_animation().is_err());
    }
}

#[test]
fn formatting_steps_clip_runs_in_both_directions() {
    let (mut scene, [one, _, _]) = demo();
    apply(
        &mut scene,
        json!({"type":"addObject","id":"ink","origin":{"x":120,"y":250},"width":300,"height":100,"content":{"kind":"text","text":"ABC"}}),
    );
    scene.animation.transitions.entry("s".into()).or_default().changes.insert("ink".into(),
        json!({"style":{"fill":"#000000","typography":{"runs":[{"start":1,"end":2,"bold":true,"fill":"#0000FF"}]}}}));
    for (backwards, expected) in [(false, (0, 1)), (true, (2, 3))] {
        scene.animation.transitions.entry(one.clone()).or_default().changes.insert("ink".into(),
            json!({"style":{"typography":{"runs":[{"start":0,"end":3,"italic":true}]}},
                "timing":{"ease":"linear","duration":1,"textSteps":{"unit":"character","offsets":[0,1,2,3],"interval":0.25,"backwards":backwards}}}));
        let sample = scene.evaluate("s", 1, 0.1).unwrap().objects["ink"].properties();
        let runs = &sample["style"]["typography"]["runs"];
        let first = usize::from(backwards);
        assert_eq!(
            runs[first],
            json!({"start":expected.0,"end":expected.1,"italic":true})
        );
        assert_eq!(runs[1 - first]["bold"], true);
        let last = scene.evaluate("s", 1, 0.5).unwrap().objects["ink"].properties();
        assert_eq!(last["style"]["typography"]["runs"][0]["end"], 3);
    }
}

#[test]
fn text_steps_respect_both_ends_of_a_partial_range() {
    let steps = json!({"offsets":[1,4,7],"interval":0.5});
    assert_eq!(super::interpolate::step_progress(&steps, 0, 9, 0.25), (1, 0.25));
    assert_eq!(super::interpolate::step_progress(&steps, 1, 9, 0.25), (4, 0.5));
    assert_eq!(super::interpolate::step_progress(&steps, 7, 9, 0.25), (9, 0.25));
}

#[test]
fn interrupted_ink_uses_only_each_letters_remaining_time() {
    let (mut scene, [key, _, _]) = demo();
    apply(
        &mut scene,
        json!({"type":"addObject","id":"ink","origin":{"x":120,"y":250},"width":300,"height":100,"content":{"kind":"text","text":"ABCD"}}),
    );
    scene.animation.transitions.entry("s".into()).or_default().changes.insert("ink".into(),
        json!({"style":{"typography":{"runs":[{"start":1,"end":3,"fill":"#11223300"}]}}}));
    // At the cut, B has finished half its fade and C has yet to start.
    scene.animation.transitions.entry(key.clone()).or_default().changes.insert("ink".into(),
        json!({"style":{"typography":{"runs":[{"start":1,"end":2,"fill":"#11223380"},{"start":2,"end":3,"fill":"#11223300"}]}},
            "timing":{"ease":"linear","duration":0.2,"rgb":true,"textSteps":{"unit":"character","offsets":[1,2,3],"interval":0.3333333333333333,"fadeRange":[0,0.3333333333333333]}}}));
    let next = scene.animation.sequences["s"][1].id.clone();
    scene.animation.transitions.entry(next).or_default().changes.insert("ink".into(),
        json!({"style":{"typography":{"runs":[{"start":1,"end":3,"fill":"#112233"}]}},
            "timing":{"ease":"linear","duration":0.4,"rgb":true,"textSteps":{"unit":"character","offsets":[1,2,3],"interval":0.3333333333333333,"fadeRange":[0.3333333333333333,1]}}}));
    for (frame, expected) in [(1, ["#11223340", "#11223300"]), (2, ["#112233FF", "#11223380"])] {
        let sample = scene.evaluate("s", frame, 0.5).unwrap().objects["ink"].properties();
        let runs = &sample["style"]["typography"]["runs"];
        assert_eq!(runs[0]["fill"], expected[0]);
        assert_eq!(runs[1]["fill"], expected[1]);
    }
}

#[test]
fn rgb_steps_overlap_and_preserve_the_original_ink() {
    let (mut scene, [key, _, _]) = demo();
    apply(
        &mut scene,
        json!({"type":"addObject","id":"label","origin":{"x":120,"y":250},"width":300,"height":100,"content":{"kind":"text","text":"ABC"}}),
    );
    scene.animation.transitions.entry("s".into()).or_default().changes.insert("label".into(),
        json!({"style":{"fill":"#000000","typography":{"runs":[{"start":1,"end":2,"fill":"#0000FF"}]}}}));
    for (backwards, expected) in [
        (false, ["#FF0000", "#800080", "#000000"]),
        (true, ["#000000", "#800080", "#FF0000"]),
    ] {
        scene.animation.transitions.entry(key.clone()).or_default().changes.insert("label".into(),
            json!({"style":{"typography":{"runs":[{"start":0,"end":3,"fill":"#FF0000"}]}},
                "timing":{"ease":"linear","duration":1,"rgb":true,"textSteps":{"unit":"character","offsets":[0,1,2,3],"interval":0.25,"backwards":backwards}}}));
        let sample = scene.evaluate("s", 1, 0.5).unwrap().objects["label"].properties();
        let runs = &sample["style"]["typography"]["runs"];
        for (i, color) in expected.into_iter().enumerate() {
            assert_eq!(runs[i]["fill"], color);
        }
        let last = scene.evaluate("s", 1, 1.).unwrap().objects["label"].properties();
        assert_eq!(last["style"]["typography"]["runs"][0]["end"], 3);
    }
}

#[test]
fn group_turn_preserves_independent_axis_scales_in_both_orders() {
    for resize_last in [false, true] {
        let (mut scene, [key, ..]) = demo();
        apply(
            &mut scene,
            json!({"type":"group","id":Uuid::new_v4().to_string(),"ids":["a","b"]}),
        );
        let step = scene.animation.transitions.entry(key).or_default();
        let radius = if resize_last { 180. } else { 120. };
        for (id, sign) in [("a", -1.), ("b", 1.)] {
            step.changes.insert(
                id.into(),
                json!({"x":260,"y":90. + sign * radius,"width":80,"height":120,"rotation":90,
                    "timing":{"ease":"linear","duration":0.5},
                    "rotationTiming":{"ease":"linear","duration":1,"spin":true}}),
            );
        }
        for frame in 1..=60 {
            let t = frame as f64 / 60.;
            let pose = scene.evaluate("s", 1, t).unwrap();
            let (sin, cos) = (t * std::f64::consts::FRAC_PI_2).sin_cos();
            let dw = (2. * t).min(1.) * 0.2;
            let rx = 150. * (1. - dw);
            let ry = if resize_last { 150. * (1. + dw) } else { rx };
            for (id, sign) in [("a", -1.), ("b", 1.)] {
                let p = &pose.objects[id].local;
                assert!((p.x + 50. * (1. - dw) - 300. - sign * rx * cos).abs() < 1e-6);
                assert!((p.y + 50. * (1. + dw) - 150. - sign * ry * sin).abs() < 1e-6);
            }
        }
    }
}

#[test]
fn inline_measurements_follow_overlaps_and_return_to_box_defaults() {
    let (mut scene, [one, two, _]) = demo();
    apply(
        &mut scene,
        json!({"type":"addObject","id":"ink","origin":{"x":120,"y":250},"width":300,"height":100,"content":{"kind":"text","text":"ABCD"}}),
    );
    scene.animation.transitions.entry("s".into()).or_default().changes.insert("ink".into(),
        json!({"style":{"typography":{"letterSpacing":2,"size":48,"runs":[{"start":0,"end":2,"letterSpacing":-2,"bold":true}]}}}));
    scene.animation.transitions.entry(one).or_default().changes.insert("ink".into(),
        json!({"style":{"typography":{"letterSpacing":4,"runs":[{"start":1,"end":3,"letterSpacing":0,"size":32,"strokeWidth":4}]}},
            "timing":{"ease":"linear","duration":1}}));
    scene.animation.transitions.entry(two).or_default().changes.insert("ink".into(),
        json!({"style":{"typography":{"runs":[]}},"timing":{"ease":"linear","duration":1}}));
    let runs = |index| scene.evaluate("s", index, 0.5).unwrap().objects["ink"].properties()["style"]["typography"]["runs"].clone();
    assert_eq!(runs(1), json!([
        {"start":0,"end":1,"letterSpacing":1.,"bold":true},
        {"start":1,"end":2,"letterSpacing":-1.,"bold":true,"size":40.,"strokeWidth":2.},
        {"start":2,"end":3,"letterSpacing":1.,"size":40.,"strokeWidth":2.}
    ]));
    assert_eq!(runs(2), json!([{"start":1,"end":3,"letterSpacing":2.,"size":40.,"strokeWidth":2.}]));
}

#[test]
fn inline_springs_can_overshoot_without_invalid_sizes() {
    let from = json!({"typography":{"runs":[{"start":0,"end":2,"size":64,"letterSpacing":6,"strokeWidth":4}]}});
    let to = json!({"strokeWidth":0,"typography":{"runs":[],"size":1,"letterSpacing":0}});
    let result = super::run_metrics::interpolate(&from, &to, 1.25);
    assert_eq!(result, Some(json!([{"start":0,"end":2,"size":1.,"letterSpacing":-1.5,"strokeWidth":0.}])));
}

#[test]
fn partial_fades_hold_opacity_through_the_next_click() {
    let (mut scene, [first, second, _]) = demo();
    scene.animation.transitions.entry("s".into()).or_default().changes.insert(
        "b".into(), json!({"show":false,"opacity":0.5}),
    );
    let step = scene.animation.transitions.entry(first).or_default();
    step.changes.insert("a".into(), json!({"show":false,"disappear":"fade","timing":{"ease":"linear","duration":1,"cycles":1.25}}));
    step.changes.insert("b".into(), json!({"show":true,"appear":"fade","timing":{"ease":"linear","duration":1,"cycles":1.75,"autoReverse":true}}));
    scene.animation.transitions.entry(second).or_default().changes.insert(
        "a".into(), json!({"x":240,"timing":{"ease":"linear","duration":1}}),
    );
    for (index, t) in [(1, 1.), (2, 0.), (2, 0.5), (2, 1.)] {
        let pose = scene.evaluate("s", index, t).unwrap();
        assert!(pose.objects["a"].playback.show && pose.objects["b"].playback.show);
        assert_eq!(pose.objects["a"].playback.opacity, 0.75);
        assert_eq!(pose.objects["b"].playback.opacity, 0.25);
    }
}

#[test]
fn partial_wipe_follows_geometry_until_visibility_is_changed() {
    let (mut scene, [first, second, third]) = demo();
    scene.animation.transitions.entry(first).or_default().changes.insert(
        "a".into(),
        json!({"show":false,"disappear":"wipeRight","timing":{"ease":"linear","duration":1,"cycles":1.25}}),
    );
    scene.animation.transitions.entry(second).or_default().changes.insert(
        "a".into(), json!({"x":240,"timing":{"ease":"linear","duration":1}}),
    );
    scene.animation.transitions.entry(third).or_default().changes.insert(
        "a".into(), json!({"show":true}),
    );
    for (index, t, x) in [(1, 1., 100.), (2, 0.5, 170.), (2, 1., 240.)] {
        let pose = scene.evaluate("s", index, t).unwrap();
        let item = &pose.objects["a"];
        assert_eq!(item.local.x, x);
        assert!(item.playback.show);
        let mask = item.playback.reveal.as_ref().unwrap();
        assert_eq!(mask.effect, "wipeRight");
        assert_eq!(mask.progress, 0.75);
        assert!(mask.exiting);
        assert!(item.properties().get("reveal").is_none());
    }
    let pose = scene.evaluate("s", 3, 1.).unwrap();
    assert!(pose.objects["a"].playback.reveal.is_none());
}
