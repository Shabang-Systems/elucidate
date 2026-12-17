use super::*;

#[test]
fn paste_animated_slide_round_trips_and_undoes_in_one_edit() {
    let mut source = Fixture::new();
    source.replace(
        "slides.org",
        "* A\n** Frame\n*** Text\nNested\n** Keyframe\n*** Circle\n* B\n",
    );
    let mut fragment = json!(source.0.history.current().scene);
    let route = Uuid::new_v4().to_string();
    let first = fragment["order"][0].clone();
    let last = fragment["order"][1].clone();
    fragment["animation"]["slideLinks"] = json!({(route.clone()):{"from":first,"to":last}});
    fragment["animation"]["transitions"][&route] = json!({"duration":0.5});
    let mut target = Fixture::new();
    target.replace("slides.org", "* Existing\n");
    let before = target.0.history.current().scene.clone();
    let edit = json!({"type":"paste","fragment":fragment});
    target.edit(edit.clone());
    let pasted = target.0.history.current().scene.clone();
    assert_eq!(pasted.order.len(), 3);
    assert_eq!(pasted.animation.transitions[&route].duration, 0.5);
    assert_eq!(pasted.animation.introduced.len(), 1);
    let reopened = Session::open(target.0.root.clone(), 800.);
    assert_eq!(reopened.issue, None);
    assert_eq!(reopened.history.current().scene, pasted);
    let repeat = Command::Edit {
        edit: serde_json::from_value(edit).unwrap(),
    };
    assert_eq!(repeat.apply(&mut target.0.history), Err("duplicate_id"));
    target.0.history.undo();
    assert_eq!(target.0.history.current().scene, before);
    target.0.history.redo();
    assert_eq!(target.0.history.current().scene, pasted);
}

#[test]
fn paste_on_active_frame_introduces_new_object_without_editing_earlier_frames() {
    let mut target = Fixture::new();
    target.replace("slides.org", "* Existing\n** Keyframe\n");
    let base = target.0.history.current().scene.clone();
    let owner = &base.order[0];
    let frame = &base.animation.sequences[owner][0].id;
    target
        .0
        .remember(HashMap::from([(owner.clone(), frame.clone())]))
        .unwrap();
    let id = Uuid::new_v4().to_string();
    let mut edit = json!({"type":"paste","fragment":{
        "order":[],"slides":{},"objectOrder":[id],
        "objects":{(id.clone()):{"x":42,"y":35,"width":60,"height":90,"parent":owner,"content":{"kind":"rectangle"}}}
    }});
    edit["fragment"]["objects"][&id]["frame"] = json!(id);
    let cyclic = Command::Edit {
        edit: serde_json::from_value(edit.clone()).unwrap(),
    };
    assert!(cyclic.apply(&mut target.0.history).is_err());
    assert_eq!(target.0.history.current().scene, base);
    edit["fragment"]["objects"][&id]["frame"] = Value::Null;
    target.edit(edit);
    let reopened = Session::open(target.0.root.clone(), 800.);
    assert_eq!(reopened.issue, None);
    let scene = &reopened.history.current().scene;
    assert_eq!(scene.animation.introduced[&id], *frame);
    assert_eq!(scene.slides[owner].children, [id.clone()]);
    assert_eq!(scene.objects[&id].local.x, 42.);
}

#[test]
fn paste_into_blank_keyframe_and_cut_only_change_the_current_pose() {
    let mut target = Fixture::new();
    target.replace("slides.org", "* Destination\n");
    let start = target.0.history.current().scene.clone();
    let owner = &start.order[0];
    let key = Uuid::new_v4().to_string();
    let id = Uuid::new_v4().to_string();
    target.edit(json!({"type":"animate", "animation":{
        "introduced":{}, "handles":[], "sequences":{(owner.clone()):[{"id":key}]}, "transitions":{(key.clone()):{}}
    }}));
    let reopened = Session::open(target.0.root.clone(), 800.);
    assert_eq!(reopened.issue, None);
    assert_eq!(reopened.history.current().scene.animation.sequences[owner][0].id, key);
    target.edit(json!({"type":"pose", "owner":owner, "index":1,
        "edit":{"type":"paste","fragment":{
            "order":[],"slides":{},"objectOrder":[id],
            "objects":{(id.clone()):{"x":42,"y":35,"width":60,"height":90,"parent":owner,"content":{"kind":"rectangle"}}}
        }}
    }));
    let pasted = target.0.history.current().scene.clone();
    assert_eq!(pasted.animation.introduced[&id], key);
    target.edit(json!({"type":"pose", "owner":owner, "index":1,
        "edit":{"type":"deleteItems","ids":[id]}
    }));
    let reopened = Session::open(target.0.root.clone(), 800.);
    assert_eq!(reopened.issue, None);
    let scene = &reopened.history.current().scene;
    assert_eq!(scene.animation.transitions[&key].changes[&id]["show"], false);
    target.0.history.undo();
    assert_eq!(target.0.history.current().scene, pasted);
    target.0.history.undo();
    assert_eq!(target.0.history.current().scene.animation.sequences[owner][0].id, key);
    target.0.history.undo();
    assert_eq!(target.0.history.current().scene, start);
}
