use super::*;

#[test]
fn notes_round_trip_across_keyframes_clipboard_and_undo() {
    let mut f = Fixture::new();
    f.replace("slides.org", "* Demo\n** Text\nBody\n** Keyframe\n");
    let base = f.0.history.current().scene.clone();
    let id = &base.order[0];
    let frame = &base.animation.sequences[id][0].id;
    f.0.remember(HashMap::from([(id.clone(), frame.clone())]))
        .unwrap();
    let before = Files::read(&f.0.root).unwrap();
    let text = "\n  Hello 🌏\n* [[id:sample]]\n** Nested\n,* Already escaped\n,,* More\n\n";
    f.edit(json!({"type":"setNotes","id":id,"notes":text}));
    let files = Files::read(&f.0.root).unwrap();
    assert_eq!(files.org, before.org);
    assert_eq!(files.lisp, before.lisp);
    assert_eq!(files.warp, before.warp);
    assert!(files.notes.contains(&format!("* [[id:{id}]]\n")));
    let loaded = Session::open(f.0.root.clone(), 800.);
    assert_eq!(loaded.issue, None);
    let scene = loaded.history.current().scene.as_ref();
    assert_eq!(scene.slides[id].notes.as_deref(), Some(text));
    let copy =
        clipboard::decode_fragment(clipboard::encode_fragment(scene.clone()).unwrap()).unwrap();
    assert_eq!(copy.slides[id].notes.as_deref(), Some(text));
    f.0.history.undo();
    f.0.refresh();
    assert_eq!(f.0.history.current().scene, base);
    assert!(!Files::read(&f.0.root).unwrap().notes.contains("Hello"));
    f.0.history.redo();
    f.0.refresh();
    assert_eq!(Files::read(&f.0.root).unwrap().notes, files.notes);
    f.edit(json!({"type":"renameSlide","id":id,"name":"Renamed"}));
    assert_eq!(Files::read(&f.0.root).unwrap().notes, files.notes);
    f.edit(json!({"type":"setNotes","id":id,"notes":""}));
    let cleared = Session::open(f.0.root.clone(), 800.);
    assert_eq!(cleared.issue, None);
    assert_eq!(cleared.history.current().scene.slides[id].notes, None);
}

#[test]
fn notes_merge_by_id_and_preserve_conflicting_external_changes() {
    let mut f = Fixture::new();
    f.replace("slides.org", "* First\n* Second\n");
    let ids = f.0.history.current().scene.order.clone();
    let update = |id: &str| Command::Edit {
        edit: serde_json::from_value(json!({"type":"setNotes","id":id,"notes":"Local"})).unwrap(),
    };
    let path = f.0.root.join("notes.org");
    fs::write(&path, format!("* [[id:{}]]\nRemote\n", ids[1])).unwrap();
    update(&ids[0]).apply(&mut f.0.history).unwrap();
    f.0.refresh();
    assert_eq!(f.0.issue, None);
    let loaded = Session::open(f.0.root.clone(), 800.);
    let scene = &loaded.history.current().scene;
    assert_eq!(scene.slides[&ids[0]].notes.as_deref(), Some("Local"));
    assert_eq!(scene.slides[&ids[1]].notes.as_deref(), Some("Remote"));
    let conflicting = format!("* [[id:{}]]\nOther\n", ids[1]);
    fs::write(&path, &conflicting).unwrap();
    update(&ids[1]).apply(&mut f.0.history).unwrap();
    f.0.refresh();
    assert!(f.0.issue.is_some());
    assert_eq!(fs::read_to_string(path).unwrap(), conflicting);
}

#[test]
fn notes_reject_invalid_or_repeated_references_without_mutating_the_scene() {
    let mut f = Fixture::new();
    f.replace("slides.org", "* Slide\n");
    let before = f.0.history.current().scene.clone();
    let heading = format!("* [[id:{}]]\n", before.order[0]);
    for invalid in [
        "orphan".to_owned(),
        "* [[id:bad]]".to_owned(),
        format!("* [[id:{}]]", Uuid::new_v4()),
        heading.repeat(2),
    ] {
        f.replace("notes.org", &invalid);
        assert!(f.0.issue.as_ref().unwrap().contains("notes.org"));
        assert_eq!(f.0.history.current().scene, before);
        assert_eq!(Files::read(&f.0.root).unwrap().notes, invalid);
    }
    f.replace("notes.org", &(heading + "Repaired"));
    assert_eq!(f.0.issue, None);
}

#[test]
fn notes_follow_duplicate_and_delete_without_leaking_into_templates() {
    let mut f = Fixture::new();
    f.replace("slides.org", "* First\n");
    let id = f.0.history.current().scene.order[0].clone();
    let copy = Uuid::new_v4().to_string();
    f.edit(json!({"type":"setNotes","id":id,"notes":"Speaker only"}));
    f.edit(json!({"type":"saveTemplate","id":id,"name":"Theme"}));
    assert!(
        !Files::read(&f.0.root)
            .unwrap()
            .templates
            .contains("Speaker only")
    );
    f.edit(json!({"type":"duplicate","copies":{(id.clone()):copy},"delta":{"x":2500,"y":0},"pointer":{"x":2500,"y":0}}));
    f.edit(json!({"type":"deleteItems","ids":[id]}));
    let saved = Files::read(&f.0.root).unwrap();
    assert!(!saved.notes.contains(&id));
    let loaded = Session::open(f.0.root.clone(), 800.);
    assert_eq!(loaded.issue, None);
    assert_eq!(
        loaded.history.current().scene.slides[&copy]
            .notes
            .as_deref(),
        Some("Speaker only")
    );
    f.0.history.undo();
    f.0.refresh();
    assert_eq!(
        Files::read(&f.0.root)
            .unwrap()
            .notes
            .matches("Speaker only")
            .count(),
        2
    );
}
