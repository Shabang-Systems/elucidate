use super::*;
use crate::document::Command;
use serde_json::{Value, json};
use uuid::Uuid;

struct Fixture(Session);
impl Fixture {
    fn new() -> Self {
        let root = std::env::temp_dir().join(format!("{}.elucidation", Uuid::new_v4()));
        let session = Session::open(root, 800.);
        assert_eq!(session.issue, None);
        Self(session)
    }

    fn edit(&mut self, edit: Value) {
        Command::Edit {
            edit: serde_json::from_value(edit).unwrap(),
        }
        .apply_at(
            &mut self.0.history,
            &crate::document::View {
                positions: self.0.positions.clone(),
                ..Default::default()
            },
        )
        .unwrap();
        self.0.refresh();
        assert_eq!(self.0.issue, None);
    }

    fn replace(&mut self, name: &str, body: &str) {
        let temp = self.0.root.join("replacement");
        fs::write(&temp, body).unwrap();
        fs::rename(temp, self.0.root.join(name)).unwrap();
        self.0.refresh();
    }
}
impl Drop for Fixture {
    fn drop(&mut self) {
        fs::remove_dir_all(&self.0.root).unwrap();
    }
}

#[test]
fn outline_import_assigns_stable_ids_and_text_edits_leave_layout_alone() {
    let mut f = Fixture::new();
    f.replace(
        "slides.org",
        "#+TITLE: Project\n* One\nHello 🌍\n\nMore\n* Two\n[[id:93453219-346c-4a8b-b262-150dbb134087]]\n",
    );
    let doc = f.0.history.current();
    assert_eq!(doc.scene.order.len(), 2);
    assert_eq!(doc.scene.object_order.len(), 3);
    let key = doc.scene.object_order[0].clone();
    let raw = Files::read(&f.0.root).unwrap();
    assert!(raw.org.starts_with("#+TITLE: Project"));
    assert!(raw.org.contains(&key));
    assert!(!raw.lisp.contains("Hello"));
    f.edit(
        json!({"type":"setText","id":key,"text":"* Heading\n,** comma\n:PROPERTIES:\n\nlast\n"}),
    );
    let changed = Files::read(&f.0.root).unwrap();
    assert_eq!(raw.lisp, changed.lisp);
    let restored = Session::open(f.0.root.clone(), 1200.);
    assert_eq!(restored.issue, None);
    assert!(restored.history.current() == f.0.history.current());
    assert_eq!(fs::read_dir(&f.0.root).unwrap().count(), 3);
}

#[test]
fn move_shape_subtree_and_change_style_then_undo_on_disk() {
    let mut f = Fixture::new();
    f.replace("slides.org", "* First\n* Second\n");
    let ring = Uuid::new_v4().to_string();
    f.edit(
        json!({"type":"addObject","id":ring,"origin":{"x":100,"y":100},"width":80,"height":80,
        "content":{"kind":"circle","arc":{"start":30,"sweep":270,"ratio":25}}}),
    );
    let raw = Files::read(&f.0.root).unwrap();
    let link = format!(
        "** Circle [[file:layout.lisp::{ring}][layout]]\n:PROPERTIES:\n:ID: {ring}\n:END:\n"
    );
    assert!(raw.org.contains(&link));
    f.replace("slides.org", &(raw.org.replace(&link, "") + &link));
    let scene = &f.0.history.current().scene;
    assert_eq!(scene.objects[&ring].parent.as_ref(), Some(&scene.order[1]));
    f.replace("layout.lisp", &raw.lisp.replace("#3E7CB1", "#123456"));
    assert!(f.0.history.current().scene.objects[&ring].style.is_some());
    f.0.history.undo();
    f.0.refresh();
    assert_eq!(Files::read(&f.0.root).unwrap().lisp, raw.lisp);
    f.0.history.redo();
    f.0.refresh();
    assert!(Files::read(&f.0.root).unwrap().lisp.contains("#123456"));
    f.edit(json!({"type":"deleteItems","ids":[ring]}));
    assert!(!Files::read(&f.0.root).unwrap().lisp.contains(&ring));
}

#[test]
fn bezier_tangents_and_escaped_font_names_round_trip() {
    let mut f = Fixture::new();
    f.edit(json!({"type":"addObject","id":Uuid::new_v4().to_string(),"origin":{"x":-100,"y":200},"width":90,"height":80,
        "content":{"kind":"path","tool":"pen","closed":false,"nodes":[{"x":0,"y":1,"handle":{"x":0.1,"y":-0.7}},{"x":1,"y":0}]}}));
    let restored = Session::open(f.0.root.clone(), 320.);
    assert_eq!(restored.issue, None);
    assert!(restored.history.current() == f.0.history.current());
    let font = "a \"name\" \\ b";
    assert_eq!(
        sexp::decode::<String>(&sexp::encode(&font).unwrap()).unwrap(),
        font
    );
}

#[test]
fn malformed_files_and_stale_writes_leave_both_versions_intact() {
    let mut f = Fixture::new();
    f.replace("slides.org", "* First\nHello\n");
    let raw = Files::read(&f.0.root).unwrap();
    let doc = f.0.history.current().clone();
    for invalid in [
        "",
        "* A\n:PROPERTIES:\n",
        "* A\n:PROPERTIES:\n:ID: bad\n:END:\n",
        "* A\n** [[file:layout.lisp::absent][Circle]]",
        "* A\n** Circle\nInvalid body",
    ] {
        f.replace("slides.org", invalid);
        assert!(f.0.issue.is_some());
        assert!(f.0.history.current() == &doc);
        assert_eq!(Files::read(&f.0.root).unwrap().org, invalid);
    }
    f.replace("slides.org", &raw.org);
    assert_eq!(f.0.issue, None);
    for invalid in [
        "#.(delete-file \"x\")",
        "(:x 1 :x 2)",
        "(:version 1",
        "() ()",
    ] {
        f.replace("layout.lisp", invalid);
        assert!(f.0.issue.is_some());
        assert!(Files::default().save(&f.0.root, Some(&raw)).is_err());
        assert_eq!(Files::read(&f.0.root).unwrap().lisp, invalid);
    }
    f.replace("layout.lisp", &raw.lisp);
    assert_eq!(f.0.issue, None);
}

#[test]
fn simultaneous_text_and_paint_edits_merge_and_same_file_conflicts_pause() {
    let mut f = Fixture::new();
    f.replace(
        "slides.org",
        "* Slide\n** Text\n:PROPERTIES:\n:ID: EBEE2BAD-F733-4A08-82E9-942B1FE223A7\n:END:\nInitial\n",
    );
    let raw = Files::read(&f.0.root).unwrap();
    let hero = f.0.history.current().scene.object_order[0].clone();
    assert_eq!(hero, "EBEE2BAD-F733-4A08-82E9-942B1FE223A7");
    let local = |text: &str| Command::Edit {
        edit: serde_json::from_value(json!({"type":"setText","id":hero,"text":text})).unwrap(),
    };
    local("Local").apply(&mut f.0.history).unwrap();
    f.replace("layout.lisp", &raw.lisp.replace("#0D1821", "#B9314F"));
    assert_eq!(f.0.issue, None);
    let merged = Files::read(&f.0.root).unwrap();
    assert!(merged.org.contains("Local") && merged.lisp.contains("#B9314F"));
    local("New").apply(&mut f.0.history).unwrap();
    f.replace("slides.org", &merged.org.replace("Local", "Disk"));
    assert!(f.0.issue.is_some());
    assert!(Files::read(&f.0.root).unwrap().org.contains("Disk"));
    f.replace("slides.org", &merged.org);
    assert_eq!(f.0.issue, None);
    assert!(Files::read(&f.0.root).unwrap().org.contains("New"));
}

#[test]
fn repeated_plain_outline_saves_keep_the_frame_and_text_positions() {
    let mut f = Fixture::new();
    f.replace("slides.org", "* Draft\nOriginal\n");
    let raw = Files::read(&f.0.root).unwrap();
    f.replace("slides.org", "* Final\nRevised\n");
    let updated = Files::read(&f.0.root).unwrap();
    assert_eq!(f.0.issue, None);
    assert_eq!(updated.lisp, raw.lisp);
    assert!(updated.org.contains("* Final") && updated.org.contains("Revised"));
}

#[test]
fn all_heading_types_gain_persistent_ids_and_org_controls_order() {
    let mut f = Fixture::new();
    f.replace(
        "slides.org",
        "* Intro\nHello\n\n** Circle\n** Rectangle\n** Path\n** Line\n** Sketch\n",
    );
    assert_eq!(f.0.issue, None);
    let raw = Files::read(&f.0.root).unwrap();
    assert_eq!(raw.org.matches("\n:ID: ").count(), 7);
    for id in raw
        .org
        .lines()
        .filter_map(|line| line.strip_prefix(":ID: "))
    {
        assert!(
            raw.org
                .contains(&format!("[[file:layout.lisp::{id}][layout]]"))
        );
        assert!(raw.lisp.contains(id));
    }
    assert!(!raw.lisp.contains(":kind"));
    let before = f.0.history.current().clone();
    let circle = before.scene.object_order[1].clone();
    let subtree = format!(
        "** Circle [[file:layout.lisp::{circle}][layout]]\n:PROPERTIES:\n:ID: {circle}\n:END:\n"
    );
    f.replace("slides.org", &(raw.org.replace(&subtree, "") + &subtree));
    let after = f.0.history.current();
    assert_eq!(after.scene.object_order.last(), Some(&circle));
    assert_eq!(Files::read(&f.0.root).unwrap().lisp, raw.lisp);
    let reopened = Session::open(f.0.root.clone(), 800.);
    assert!(reopened.history.current() == after);
    f.replace("slides.org", &raw.org.replace(&subtree, ""));
    assert!(!Files::read(&f.0.root).unwrap().lisp.contains(&circle));
}

#[test]
fn pasted_slide_gets_independent_ids_and_copies_local_geometry_and_style() {
    let mut f = Fixture::new();
    f.replace("slides.org", "* Intro\nWelcome\n** Circle\n");
    let raw = Files::read(&f.0.root).unwrap();
    f.replace(
        "layout.lisp",
        &raw.lisp
            .replace("#3E7CB1", "#ABCDEF")
            .replace(":x 96.0", ":x 51.0"),
    );
    let start = raw.org.find("\n* Intro").unwrap() + 1;
    f.replace("slides.org", &format!("{}{}", raw.org, &raw.org[start..]));
    assert_eq!(f.0.issue, None);
    let scene = &f.0.history.current().scene;
    assert_eq!(scene.slides.len(), 2);
    assert_eq!(scene.objects.len(), 4);
    let a = &scene.slides[&scene.order[0]];
    let b = &scene.slides[&scene.order[1]];
    assert_ne!(a.origin, b.origin);
    for (left, right) in a.children.iter().zip(&b.children) {
        assert_ne!(left, right);
        let original = &scene.objects[left];
        let copy = &scene.objects[right];
        assert_eq!(original.style, copy.style);
        assert_eq!(original.local, copy.local);
        assert_eq!(original.content, copy.content);
        assert_ne!(original.parent, copy.parent);
    }
    assert!(scene.objects[&b.children[1]].style.is_some());
    let reopened = Session::open(f.0.root.clone(), 800.);
    assert!(reopened.history.current() == f.0.history.current());
}

#[test]
fn canvas_gets_a_unique_persistent_org_uuid() {
    let mut f = Fixture::new();
    f.replace(
        "slides.org",
        "* Canvas\n:PROPERTIES:\n:ELUCIDATE: canvas\n:END:\n** Circle\n",
    );
    let raw = Files::read(&f.0.root).unwrap();
    assert!(raw.org.contains(":ELUCIDATE: canvas"));
    let ids: Vec<_> = raw
        .org
        .lines()
        .filter_map(|line| line.strip_prefix(":ID: "))
        .map(|id| Uuid::parse_str(id).unwrap())
        .collect();
    assert_eq!(ids.len(), 2);
    assert_ne!(ids[0], ids[1]);
    let reopened = Session::open(f.0.root.clone(), 800.);
    assert!(reopened.history.current().scene.order.is_empty());
    assert!(reopened.history.current() == f.0.history.current());
}

#[test]
fn nested_frames_fill_reorder_detach_and_round_trip() {
    let mut f = Fixture::new();
    f.replace(
        "slides.org",
        "* Test\n** Frame\n*** Frame\n**** Rectangle\n**** Circle\n*** Text\nWords\n",
    );
    assert_eq!(f.0.issue, None);
    let scene = &f.0.history.current().scene;
    let slide = scene.order[0].clone();
    let [root, inner, rect, circle, text]: [String; 5] =
        scene.object_order.clone().try_into().unwrap();
    assert_eq!(scene.objects[&inner].width, 360.);
    assert_eq!(scene.objects[&rect].width, 180.);
    assert_eq!(scene.objects[&circle].width, 180.);
    assert_eq!(scene.objects[&text].local.x, 456.);
    f.edit(json!({"type":"setBackground","id":slide,"color":"#A0EEC0"}));
    f.edit(json!({"type":"setLayout","id":root,"layout":{"direction":"column","gapY":20,"padding":[10,20,10,20]}}));
    let scene = &f.0.history.current().scene;
    assert_eq!(scene.objects[&inner].height, 220.);
    assert_eq!(scene.objects[&rect].width, 340.);
    assert_eq!(scene.objects[&circle].width, 220.);
    f.edit(json!({"type":"moveObject","id":text,"origin":{"x":100,"y":100},"pointer":{"x":102,"y":101}}));
    assert_eq!(f.0.history.current().scene.object_order[1], text);
    f.edit(json!({"type":"moveObject","id":inner,"origin":{"x":2010,"y":20},"pointer":{"x":2050,"y":120}}));
    let scene = &f.0.history.current().scene;
    assert_eq!(scene.objects[&inner].frame, None);
    assert_eq!(scene.objects[&inner].height, 220.);
    assert_eq!(scene.objects[&rect].parent, None);
    assert_eq!(scene.objects[&rect].frame.as_ref(), Some(&inner));
    let reopened = Session::open(f.0.root.clone(), 800.);
    assert_eq!(reopened.issue, None);
    assert!(reopened.history.current() == f.0.history.current());
    f.edit(json!({"type":"deleteItems","ids":[inner]}));
    assert!(!f.0.history.current().scene.objects.contains_key(&circle));
    f.0.history.undo();
    assert!(f.0.history.current().scene.objects.contains_key(&circle));
}

#[test]
fn drawing_in_a_frame_uses_weights_and_margin_without_persisting_computed_bounds() {
    let mut f = Fixture::new();
    f.replace("slides.org", "* A\n** Frame\n*** Rectangle\n");
    let scene = &f.0.history.current().scene;
    let first = scene.object_order[1].clone();
    let second = Uuid::new_v4().to_string();
    f.edit(json!({"type":"addObject","id":second,"origin":{"x":620,"y":320},"width":120,"height":70,"content":{"kind":"rectangle"}}));
    f.edit(json!({"type":"setLayout","id":first,"sizing":{"width":"fill","height":"fixed","basisWidth":88,"basisHeight":55,"weight":2,"margin":[5,0,0,0]}}));
    let scene = &f.0.history.current().scene;
    assert_eq!(scene.objects[&first].width, 480.);
    assert_eq!(scene.objects[&first].height, 55.);
    assert_eq!(scene.objects[&first].local.y, 101.);
    assert_eq!(scene.objects[&second].width, 240.);
    let raw = Files::read(&f.0.root).unwrap();
    assert!(raw.lisp.contains(":basis-width 88.0") && !raw.lisp.contains(":width 480.0"));
    assert!(Session::open(f.0.root.clone(), 800.).history.current() == f.0.history.current());
}

#[test]
fn wrapped_rows_and_hug_follow_the_parent_and_copy_as_a_subtree() {
    let mut f = Fixture::new();
    f.replace(
        "slides.org",
        "* A\n** Frame\n*** Rectangle\n*** Rectangle\n*** Rectangle\n",
    );
    let [root, a, b, c]: [String; 4] =
        f.0.history
            .current()
            .scene
            .object_order
            .clone()
            .try_into()
            .unwrap();
    f.edit(json!({"type":"setLayout","id":root,"layout":{"wrap":true,"gapX":20,"gapY":10,"clip":true}}));
    let scene = &f.0.history.current().scene;
    assert_eq!(scene.objects[&a].width, 350.);
    assert_eq!(scene.objects[&b].local.y, scene.objects[&a].local.y);
    assert!(scene.objects[&c].local.y > scene.objects[&b].local.y);
    f.edit(json!({"type":"setLayout","id":a,"sizing":{"width":"hug","height":"hug","weight":1,"basisWidth":200,"basisHeight":80,"margin":[0,0,0,0]}}));
    let scene = &f.0.history.current().scene;
    assert_eq!(scene.objects[&a].width, 200.);
    assert_eq!(scene.objects[&a].height, 80.);
    let copies: std::collections::HashMap<_, _> = scene
        .object_order
        .iter()
        .map(|id| (id.clone(), Uuid::new_v4().to_string()))
        .collect();
    f.edit(json!({"type":"duplicate","copies":copies,"delta":{"x":900,"y":0},"pointer":{"x":1190,"y":150}}));
    let scene = &f.0.history.current().scene;
    assert_eq!(
        scene.objects[&copies[&a]].frame.as_ref(),
        Some(&copies[&root])
    );
    assert_eq!(
        scene.objects[&copies[&a]].local.x,
        scene.objects[&a].local.x + 900.
    );
    assert!(Session::open(f.0.root.clone(), 800.).history.current() == f.0.history.current());
}

#[test]
fn invalid_nesting_and_background_keep_the_last_good_scene() {
    let mut f = Fixture::new();
    f.replace("slides.org", "* Test\n** Text\nBody\n");
    let original = f.0.history.current().clone();
    let raw = Files::read(&f.0.root).unwrap();
    f.replace("slides.org", &(raw.org.clone() + "*** Circle\n"));
    assert!(f.0.issue.is_some());
    assert!(f.0.history.current() == &original);
    f.replace("slides.org", &raw.org);
    f.replace(
        "layout.lisp",
        &raw.lisp
            .replace(":height 1080.0", ":height 1080.0 :background \"garbage\""),
    );
    assert!(f.0.issue.is_some());
    assert!(f.0.history.current() == &original);
}

#[test]
fn frame_edges_split_siblings_and_centers_nest() {
    for (direction, x, y) in [("row", 810, 300), ("column", 300, 100)] {
        let mut f = Fixture::new();
        f.replace("slides.org", "* A\n** Frame\n*** Frame\n**** Frame\n");
        let [outer, parent, child]: [String; 3] =
            f.0.history
                .current()
                .scene
                .object_order
                .clone()
                .try_into()
                .unwrap();
        f.edit(json!({"type":"setLayout","id":parent,"layout":{"direction":direction}}));
        let sibling = Uuid::new_v4().to_string();
        f.edit(json!({"type":"addObject","id":sibling,"origin":{"x":x,"y":y},"width":130,"height":80,"content":{"kind":"frame","layout":{}}}));
        let scene = &f.0.history.current().scene;
        assert_eq!(scene.objects[&sibling].frame.as_ref(), Some(&parent));
        assert_eq!(scene.objects[&parent].frame.as_ref(), Some(&outer));
        let a = &scene.objects[&child];
        let b = &scene.objects[&sibling];
        assert_eq!((a.width, a.height), (b.width, b.height));
        if direction == "row" {
            assert_eq!(b.local.x, a.local.x + a.width);
        } else {
            assert_eq!(a.local.y, b.local.y + b.height);
        }
        let center = json!({"x":a.local.x+a.width/2.,"y":a.local.y+a.height/2.});
        f.edit(json!({"type":"moveObject","id":sibling,"origin":center,"pointer":center}));
        assert_eq!(
            f.0.history.current().scene.objects[&sibling].frame.as_ref(),
            Some(&child)
        );
    }
}

#[test]
fn nested_text_snaps_to_its_column_and_follows_later_layout_changes() {
    let mut f = Fixture::new();
    f.replace(
        "slides.org",
        "* Columns\n** Frame\n*** Frame\n**** Text\nLeft\n*** Frame\n**** Text\nRight\n",
    );
    let [outer, left, first, right, second]: [String; 5] =
        f.0.history
            .current()
            .scene
            .object_order
            .clone()
            .try_into()
            .unwrap();
    f.edit(json!({"type":"setLayout","id":right,"sizing":{"width":"fixed","height":"fill","basisWidth":647.551148215929,"basisHeight":480,"weight":1,"margin":[0,0,0,0]}}));
    f.edit(json!({"type":"setLayout","id":second,"sizing":{"width":"fixed","height":"fill","basisWidth":667.2611015763674,"basisHeight":144,"weight":1,"margin":[0,0,0,0]}}));
    let before = &f.0.history.current().scene.objects;
    let delta = before[&right].width - before[&second].width;
    assert!(delta < -19.);
    f.edit(json!({"type":"resizeObject","id":second,"handle":"e","delta":{"x":delta,"y":0},"fit":[true,false]}));
    let objects = &f.0.history.current().scene.objects;
    assert_eq!(objects[&second].width, objects[&right].width);
    assert_eq!(objects[&first].width, objects[&left].width);
    assert_eq!(objects[&second].frame.as_ref(), Some(&right));
    f.edit(json!({"type":"setLayout","id":right,"layout":{"padding":[4,11,4,7]}}));
    let objects = &f.0.history.current().scene.objects;
    assert_eq!(objects[&second].width, objects[&right].width - 18.);
    assert_eq!(objects[&second].height, objects[&right].height - 8.);
    assert_eq!(objects[&right].frame.as_ref(), Some(&outer));
    let reopened = Session::open(f.0.root.clone(), 800.);
    assert_eq!(reopened.issue, None);
    assert!(reopened.history.current() == f.0.history.current());
}

#[test]
fn equalize_uses_available_space_and_preserves_descendant_sizing() {
    for (direction, wrap) in [
        ("row", false),
        ("column", false),
        ("row", true),
        ("column", true),
    ] {
        let mut f = Fixture::new();
        f.replace(
            "slides.org",
            "* Sizes\n** Frame\n*** Frame\n**** Text\nHello\n*** Rectangle\n*** Rectangle\n",
        );
        let [root, first, text, second, third]: [String; 5] =
            f.0.history
                .current()
                .scene
                .object_order
                .clone()
                .try_into()
                .unwrap();
        f.edit(json!({"type":"setLayout","id":root,"layout":{"direction":direction,"wrap":wrap,"gapX":9,"gapY":9,"padding":[12,12,12,12]}}));
        for (id, mode, weight) in [
            (&first, "fixed", 2),
            (&second, "hug", 3),
            (&third, "fill", 4),
        ] {
            f.edit(json!({"type":"setLayout","id":id,"sizing":{"width":mode,"height":mode,"basisWidth":300,"basisHeight":220,"weight":weight,"margin":[0,0,0,0]}}));
        }
        let original = f.0.history.current().scene.clone();
        assert!(matches!(
            (*original).clone().equalize_children(&text),
            Err("not_frame")
        ));
        f.edit(json!({"type":"equalizeChildren","id":root}));
        let scene = &f.0.history.current().scene;
        let row = direction == "row";
        for id in [&first, &second, &third] {
            let o = &scene.objects[id];
            let s = o.sizing.as_ref().unwrap();
            let previous = original.objects[id].sizing.as_ref().unwrap();
            assert_eq!(s.weight, 1.);
            if row {
                assert_eq!(o.width, 226.);
                assert_eq!(s.height, previous.height);
            } else {
                assert_eq!(o.height, 146.);
                assert_eq!(s.width, previous.width);
            }
        }
        assert_eq!(scene.objects[&text].sizing, original.objects[&text].sizing);
        assert!(Session::open(f.0.root.clone(), 800.).history.current() == f.0.history.current());
        f.0.history.undo();
        assert!(f.0.history.current().scene == original);
    }
}

#[test]
fn list_indentation_and_independent_path_caps_round_trip() {
    let mut f = Fixture::new();
    f.replace(
        "slides.org",
        "* Lists\n** Text\nFirst\n\tNested\nLast\n** Line\n",
    );
    let [text, line]: [String; 2] =
        f.0.history
            .current()
            .scene
            .object_order
            .clone()
            .try_into()
            .unwrap();
    let type_style = json!({"fill":"#0D1821","stroke":"#0D1821","strokeWidth":0,"typography":{
        "font":"fallback:Heading","face":"boldItalic","underline":true,"strikethrough":true,
        "runs":[{"start":0,"end":5,"font":"fallback:Caption","stroke":"#B9314F80","strokeWidth":1.5}],
        "size":48,"lineHeight":125,"align":"left","vertical":"top","casing":"normal","bullet":"disc","bulletGap":32,"bulletAlign":"start","bulletFont":"Arial"}});
    let caps = json!({"fill":"#0D1821","stroke":"#3E7CB1","strokeWidth":5,"startCap":"stealth","endCap":"triangle",
        "startCapSize":{"width":"sm","length":"lg"},"endCapSize":{"width":"med","length":"sm"}});
    f.edit(json!({"type":"setStyle","styles":{(text.clone()):type_style,(line.clone()):caps}}));
    let files = Files::read(&f.0.root).unwrap();
    assert!(files.org.contains("- First\n  - Nested\n- Last"));
    assert!(files.lisp.contains(":stroke-width 1.5"));
    assert!(files.lisp.contains("fallback:Heading") && files.lisp.contains("fallback:Caption"));
    assert!(files.lisp.contains(":underline t") && files.lisp.contains(":strikethrough t"));
    assert!(
        files.lisp.contains(":bullet \"disc\"") && files.lisp.contains(":end-cap \"triangle\"")
    );
    let restored = Session::open(f.0.root.clone(), 800.);
    assert!(restored.history.current() == f.0.history.current());
    let mut invalid = type_style;
    invalid["startCap"] = json!("arrow");
    let edit =
        serde_json::from_value(json!({"type":"setStyle","styles":{(text):invalid}})).unwrap();
    assert!(Command::Edit { edit }.apply(&mut f.0.history).is_err());
    f.0.history.undo();
    assert!(f.0.history.current().scene.objects[&line].style.is_none());
}

#[test]
fn org_lists_split_from_prose_and_keep_their_frame() {
    let mut f = Fixture::new();
    f.replace(
        "slides.org",
        "* Notes\nLead\n- First\n  + Child\n- Next\nAfter\n** Frame\n1. One\n2. Two\n",
    );
    let doc = f.0.history.current();
    let ids = &doc.scene.object_order;
    assert_eq!(ids.len(), 5);
    let objects = &doc.scene.objects;
    assert!(
        matches!(&objects[&ids[1]].content, Content::Text { text, .. } if text == "First\n\tChild\nNext")
    );
    assert_eq!(objects[&ids[4]].frame.as_ref(), Some(&ids[3]));
    let files = Files::read(&f.0.root).unwrap();
    assert!(files.org.contains("1. One\n2. Two"));
    assert!(Session::open(f.0.root.clone(), 800.).history.current() == doc);
    let id = ids[1].clone();
    f.replace(
        "slides.org",
        &files.org.replace("- First\n  - Child\n- Next", "Plain"),
    );
    assert!(f.0.history.current().scene.objects[&id].style.is_none());
}

#[test]
fn reflected_text_and_curve_survive_reopening_and_undo() {
    let mut f = Fixture::new();
    f.replace("slides.org", "* Mirror\n** Text\nHello\n** Path\n");
    let before = f.0.history.current().scene.clone();
    for id in &before.object_order {
        let old = &before.objects[id];
        f.edit(
            json!({"type":"resizeObject","id":id,"handle":"e","delta":{"x":-old.width-60.,"y":0}}),
        );
        let current = &f.0.history.current().scene.objects[id];
        assert_eq!(current.width, 60.);
        assert_eq!(current.local.x, old.local.x - 60.);
        if let Content::Path { nodes, .. } = &current.content {
            let Content::Path { nodes: prior, .. } = &old.content else {
                unreachable!()
            };
            assert_eq!(nodes[0].anchor.x, 1. - prior[0].anchor.x);
        } else {
            assert_eq!(
                current
                    .style
                    .as_ref()
                    .unwrap()
                    .typography
                    .as_ref()
                    .unwrap()
                    .mirror,
                Some([true, false])
            );
        }
    }
    assert!(Session::open(f.0.root.clone(), 800.).history.current() == f.0.history.current());
    f.0.history.undo();
    f.0.history.undo();
    assert!(f.0.history.current().scene == before);
}

#[test]
fn first_manual_resize_locks_both_text_dimensions_until_undo() {
    let mut f = Fixture::new();
    let id = Uuid::new_v4().to_string();
    f.edit(json!({"type":"addObject","id":id,"origin":{"x":20,"y":20},
        "width":108,"height":72,"content":{"kind":"text","text":"","autoSize":true}}));
    f.edit(json!({"type":"setText","id":id,"text":"Some longer text","size":[412,72]}));
    let grown = f.0.history.current().scene.clone();
    assert_eq!(grown.objects[&id].width, 412.);
    assert!(
        Session::open(f.0.root.clone(), 800.)
            .history
            .current()
            .scene
            == grown
    );
    f.edit(json!({"type":"resizeObject","id":id,"handle":"s","delta":{"x":0,"y":30}}));
    f.edit(json!({"type":"setText","id":id,"text":"A\nB","size":[108,120]}));
    let current = &f.0.history.current().scene;
    let object = &current.objects[&id];
    assert_eq!((object.width, object.height), (412., 102.));
    assert!(
        Session::open(f.0.root.clone(), 800.)
            .history
            .current()
            .scene
            == *current
    );
    f.0.history.undo();
    f.0.history.undo();
    assert!(f.0.history.current().scene == grown);
    for enabled in [false, true] {
        f.edit(json!({"type":"setText","id":id,"text":"A","autoSize":enabled,"size":[90,48]}));
        let scene = &f.0.history.current().scene;
        assert_eq!(scene.objects[&id].width, if enabled { 90. } else { 412. });
        assert!(Session::open(f.0.root.clone(), 800.).history.current().scene == *scene);
    }
}

#[test]
fn join_is_one_reversible_edit_and_preserves_the_straight_bridge() {
    let mut f = Fixture::new();
    f.replace("slides.org", "* Join\n** Path\n** Line\n");
    let original = f.0.history.current().scene.clone();
    let [a, b]: [String; 2] = original.object_order.clone().try_into().unwrap();
    let path = json!({"kind":"path","tool":"pen","closed":false,"nodes":[
        {"x":0,"y":1},{"x":0.25,"y":1},{"x":0.49,"y":0,"handle":{"x":0.35,"y":0}},
        {"x":0.51,"y":0,"straight":true},{"x":1,"y":1}]});
    let mut edit = json!({"type":"joinPaths","id":a,"remove":[b],"origin":{"x":125,"y":100},"width":260,"height":180,"content":path});
    f.edit(edit.clone());
    let joined = &f.0.history.current().scene;
    assert_eq!(joined.object_order, std::slice::from_ref(&a));
    assert!(Files::read(&f.0.root).unwrap().lisp.contains(":straight t"));
    assert!(
        Session::open(f.0.root.clone(), 800.)
            .history
            .current()
            .scene
            == *joined
    );
    edit["type"] = json!("setPath");
    edit.as_object_mut().unwrap().remove("remove");
    edit["width"] = json!(400);
    f.edit(edit);
    assert_eq!(f.0.history.current().scene.objects[&a].width, 400.);
    f.0.history.undo();
    f.0.history.undo();
    assert!(f.0.history.current().scene == original);
}

#[test]
fn frame_transforms_and_stacking_preserve_org_subtrees() {
    let mut f = Fixture::new();
    f.replace(
        "slides.org",
        "* Frame\n** Frame\n*** Text\nOne\n*** Rectangle\n** Line\n** Circle\n",
    );
    let [root, text, rect, line, circle]: [String; 5] =
        f.0.history
            .current()
            .scene
            .object_order
            .clone()
            .try_into()
            .unwrap();
    f.edit(json!({"type":"setLayout","id":root,"layout":{"padding":[10,20,30,40],"gapX":10}}));
    let before = f.0.history.current().scene.clone();
    f.edit(json!({"type":"transform","ids":[root,text,rect],"action":"right"}));
    let rotated = &f.0.history.current().scene;
    let a = &rotated.objects[&text];
    let b = &rotated.objects[&rect];
    assert_eq!(a.local.y + a.height + 10., b.local.y);
    assert_eq!(a.width, before.objects[&text].height);
    assert_eq!(a.local.x - rotated.objects[&root].local.x, 30.);
    assert!(
        a.style
            .as_ref()
            .unwrap()
            .typography
            .as_ref()
            .unwrap()
            .transpose
    );
    assert!(
        Session::open(f.0.root.clone(), 800.)
            .history
            .current()
            .scene
            == *rotated
    );
    f.edit(json!({"type":"transform","ids":[root],"action":"left"}));
    assert_eq!(
        f.0.history.current().scene.objects[&text].local,
        before.objects[&text].local
    );
    for (action, expected) in [
        ("forward", vec![&line, &root, &text, &rect, &circle]),
        ("front", vec![&line, &circle, &root, &text, &rect]),
        ("backward", vec![&line, &root, &text, &rect, &circle]),
        ("back", vec![&root, &text, &rect, &line, &circle]),
    ] {
        f.edit(json!({"type":"stack","action":action,"ids":[root,rect]}));
        assert_eq!(
            f.0.history
                .current()
                .scene
                .object_order
                .iter()
                .collect::<Vec<_>>(),
            expected
        );
        assert!(Session::open(f.0.root.clone(), 800.).history.current() == f.0.history.current());
    }
}

#[test]
fn nested_groups_preserve_geometry_membership_and_history() {
    let mut f = Fixture::new();
    f.replace(
        "slides.org",
        "* Slide\n** Circle\n** Rectangle\n** Text\nLabel\n",
    );
    let before = Files::read(&f.0.root).unwrap();
    let ids = f.0.history.current().scene.object_order.clone();
    let inner = Uuid::new_v4().to_string();
    let outer = Uuid::new_v4().to_string();
    f.edit(json!({"type":"group","id":inner,"ids":ids[..2]}));
    f.edit(json!({"type":"group","id":outer,"ids":ids}));
    let files = Files::read(&f.0.root).unwrap();
    assert_eq!(before.lisp, files.lisp);
    assert_eq!(
        files
            .org
            .matches(&format!(":GROUPS: {outer} {inner}"))
            .count(),
        2
    );
    let reopened = Session::open(f.0.root.clone(), 800.);
    assert_eq!(reopened.issue, None);
    assert!(reopened.history.current() == f.0.history.current());
    f.edit(json!({"type":"ungroup","id":outer}));
    assert_eq!(f.0.history.current().scene.objects[&ids[0]].groups, [inner]);
    f.0.history.undo();
    f.0.refresh();
    assert_eq!(Files::read(&f.0.root).unwrap().org, files.org);
    f.edit(json!({"type":"deleteItems","ids":[ids[1]]}));
    assert_eq!(f.0.history.current().scene.objects[&ids[0]].groups, [outer]);
}

mod animation;
mod media;
mod notes;
mod org;
mod paste;

#[test]
fn design_placement_round_trips_without_keyframes() {
    let mut f = Fixture::new();
    f.replace("slides.org", "* Demo\n** Circle\n");
    let id = f.0.history.current().scene.object_order[0].clone();
    let slide = f.0.history.current().scene.order[0].clone();
    f.edit(json!({"type":"setPlacement","id":slide,"field":"opacity","value":0.65}));
    for (field, value) in [
        ("x", 34.),
        ("y", 73.),
        ("width", 120.),
        ("rotation", 45.),
        ("opacity", 0.35),
    ] {
        f.edit(json!({"type":"setPlacement","id":id,"field":field,"value":value}));
    }
    let reopened = Session::open(f.0.root.clone(), 800.);
    assert_eq!(reopened.issue, None);
    let scene = &reopened.history.current().scene;
    let item = &scene.objects[&id];
    assert_eq!(scene.slides[&slide].opacity, 0.65);
    assert_eq!((item.local.x, item.local.y), (34., 73.));
    assert_eq!((item.width, item.height), (120., 120.));
    assert_eq!((item.playback.rotation, item.playback.opacity), (45., 0.35));
    assert!(scene.animation.transitions.is_empty());
}

#[test]
fn resizing_a_group_scales_nested_members_as_one_history_edit() {
    let mut f = Fixture::new();
    f.replace(
        "slides.org",
        "* Slide\n** Circle\n** Rectangle\n** Text\nLabel\n",
    );
    let ids = f.0.history.current().scene.object_order.clone();
    let inner = Uuid::new_v4().to_string();
    let outer = Uuid::new_v4().to_string();
    f.edit(json!({"type":"group","id":inner,"ids":ids[..2]}));
    f.edit(json!({"type":"group","id":outer,"ids":ids}));
    let before = f.0.history.current().scene.clone();
    let left = before
        .objects
        .values()
        .map(|o| o.local.x)
        .reduce(f64::min)
        .unwrap();
    let right = before
        .objects
        .values()
        .map(|o| o.local.x + o.width)
        .reduce(f64::max)
        .unwrap();
    f.edit(json!({"type":"resizeGroup","scale":true,"id":outer,"handle":"e","delta":{"x":right-left,"y":0}}));
    let after = &f.0.history.current().scene;
    for id in &ids {
        let old = &before.objects[id];
        let new = &after.objects[id];
        assert_eq!(new.groups, old.groups);
        assert_eq!(new.local.x, left + 2. * (old.local.x - left));
        assert_eq!((new.width, new.height), (2. * old.width, 2. * old.height));
    }
    assert_eq!(
        after.objects[&ids[2]]
            .style
            .as_ref()
            .unwrap()
            .typography
            .as_ref()
            .unwrap()
            .size,
        96.
    );
    assert!(Session::open(f.0.root.clone(), 800.).history.current() == f.0.history.current());
    f.0.history.undo();
    assert!(f.0.history.current().scene == before);
}

#[test]
fn camera_only_history_preserves_layout_entries_and_external_changes() {
    let mut f = Fixture::new();
    f.replace("slides.org", "* Demo\n** Circle\n** Text\nHello\n");
    let before = Files::read(&f.0.root).unwrap();
    let saved = f.0.history.current().viewport;
    let entries = before
        .lisp
        .strip_prefix(&Layout::viewport_prefix(saved).unwrap())
        .unwrap();
    let moved = crate::document::Viewport {
        x: 55.,
        y: -42.,
        zoom: 2.,
    };
    Command::Commit { viewport: moved }
        .apply(&mut f.0.history)
        .unwrap();
    f.0.refresh();
    let after = Files::read(&f.0.root).unwrap();
    assert_eq!(
        after.lisp,
        Layout::viewport_prefix(moved).unwrap() + entries
    );
    let loaded = Session::open(f.0.root.clone(), 800.);
    assert_eq!(loaded.history.current().viewport, moved);
    f.0.history.undo();
    f.0.refresh();
    assert_eq!(Files::read(&f.0.root).unwrap().lisp, before.lisp);
    fs::write(
        f.0.root.join("slides.org"),
        before.org.replace("Hello", "New"),
    )
    .unwrap();
    Command::Commit { viewport: moved }
        .apply(&mut f.0.history)
        .unwrap();
    f.0.refresh();
    assert_eq!(f.0.issue, None);
    assert!(Files::read(&f.0.root).unwrap().org.contains("New"));
    assert_eq!(f.0.history.current().viewport, moved);
}

#[test]
fn group_stretch_and_proportional_resize_leave_paint_and_type_alone() {
    for proportional in [false, true] {
        let mut f = Fixture::new();
        f.replace(
            "slides.org",
            "* Slide\n** Rectangle\n** Circle\n** Text\nCaption\n** Line\n",
        );
        let before = f.0.history.current().scene.clone();
        let ids = &before.object_order;
        let group = Uuid::new_v4().to_string();
        f.edit(json!({"type":"group","id":group,"ids":ids}));
        let width = before.objects[&ids[2]].width;
        f.edit(json!({"type":"resizeGroup","id":group,"handle":"e","proportional":proportional,"delta":{"x":width,"y":600}}));
        let scene = &f.0.history.current().scene;
        for id in ids {
            let old = &before.objects[id];
            let new = &scene.objects[id];
            assert_eq!(new.style, old.style);
            assert_eq!(new.height, old.height * if proportional { 2. } else { 1. });
            if id == &ids[1] {
                assert_eq!(new.width, new.height);
                assert_eq!(new.local.x + new.width / 2., old.local.x + old.width);
            } else {
                assert_eq!(new.width, old.width * 2.);
            }
        }
        assert_eq!(
            Session::open(f.0.root.clone(), 800.)
                .history
                .current()
                .scene,
            *scene
        );
    }
}

#[test]
fn single_frame_scale_includes_only_its_subtree() {
    let mut f = Fixture::new();
    f.replace(
        "slides.org",
        "* Slide\n** Frame\n*** Text\nInside\n** Text\nOutside\n",
    );
    let before = f.0.history.current().scene.clone();
    let ids = &before.object_order;
    f.edit(json!({"type":"resizeGroup","id":ids[0],"single":true,"scale":true,"handle":"s","delta":{"x":0,"y":before.objects[&ids[0]].height}}));
    let scene = &f.0.history.current().scene;
    assert_eq!(
        scene.objects[&ids[0]].width,
        2. * before.objects[&ids[0]].width
    );
    assert_eq!(
        scene.objects[&ids[1]]
            .style
            .as_ref()
            .unwrap()
            .typography
            .as_ref()
            .unwrap()
            .size,
        96.
    );
    assert_eq!(scene.objects[&ids[2]], before.objects[&ids[2]]);
}

#[test]
fn template_library_round_trip() {
    let mut f = Fixture::new();
    f.replace("slides.org", "* First\nHello\n* Second\n");
    let ids = f.0.history.current().scene.order.clone();
    assert!(f.0.history.current().scene.library.swatches.is_empty());
    f.edit(
        json!({"type":"setGradient","id":ids[0],"gradient":{"kind":"radial","color":"#A0EEC0"}}),
    );
    f.edit(json!({"type":"saveTemplate","id":ids[0],"name":"Title"}));
    f.edit(json!({"type":"swatches","colors":["#123456"]}));
    f.edit(json!({"type":"applyTemplate","id":ids[1],"name":"Title"}));
    let restored = Session::open(f.0.root.clone(), 800.);
    assert_eq!(restored.issue, None);
    let scene = &restored.history.current().scene;
    assert_eq!(scene.library.swatches, ["#123456"]);
    assert!(scene.slides[&ids[1]].gradient.is_some());
    assert_eq!(scene.object_order.len(), 2);
    assert_ne!(
        scene.slides[&ids[0]].children,
        scene.slides[&ids[1]].children
    );
    f.edit(json!({"type":"swatches","colors":[]}));
    f.0.history.undo();
    f.0.refresh();
    assert_eq!(f.0.history.current().scene.library.swatches, ["#123456"]);
}

#[test]
fn typography_axes_survive_reopening_a_formatted_word() {
    let mut f = Fixture::new();
    f.replace("slides.org", "* First\nTwo words\n");
    let id = f.0.history.current().scene.object_order[0].clone();
    let paint = json!({"fill":"#000000","stroke":"#000000","strokeWidth":0.0,
        "typography":{"font":"IBM Plex Sans","face":"regular","size":48.0,"lineHeight":125.0,
            "align":"left","vertical":"middle","casing":"normal","fontWeight":600.0,"fontWidth":90.0,
            "runs":[{"start":4,"end":9,"fontWeight":450.0,"fontWidth":77.5}]}});
    f.edit(json!({"type":"setStyle","styles":{(id.clone()):paint}}));
    let restored = Session::open(f.0.root.clone(), 800.);
    assert_eq!(restored.issue, None);
    assert_eq!(json!(restored.history.current().scene.objects[&id].style), paint);
}

#[test]
fn glass_and_blend_survive_reopening() {
    let mut f = Fixture::new();
    f.replace("slides.org", "* First\n** Rectangle\n");
    let id = f.0.history.current().scene.object_order[0].clone();
    let paint = json!({"fill":"#FFFFFF","stroke":"#000000","strokeWidth":0.0,"typography":null,
        "radius":24.0,"effect":"glass","depth":22.0,"blur":7.0,"blend":"soft-light"});
    f.edit(json!({"type":"setStyle","styles":{(id.clone()):paint}}));
    let restored = Session::open(f.0.root.clone(), 800.);
    assert_eq!(restored.issue, None);
    assert_eq!(
        json!(restored.history.current().scene.objects[&id].style),
        paint
    );
}

#[test]
fn repeat_survives_reopening_without_duplicating_objects() {
    let mut f = Fixture::new();
    f.replace("slides.org", "* First\n** Rectangle\n");
    let id = f.0.history.current().scene.object_order[0].clone();
    let paint = json!({"fill":"#FFFFFF","stroke":"#000000","strokeWidth":0.0,"typography":null,
        "effect":"repeat","repeatCount":16.0,"repeatX":50.0,"repeatY":106.34});
    f.edit(json!({"type":"setStyle","styles":{(id.clone()):paint}}));
    let restored = Session::open(f.0.root.clone(), 800.);
    assert_eq!(restored.issue, None);
    let objects = &restored.history.current().scene.objects;
    assert_eq!(objects.len(), 1);
    assert_eq!(json!(objects[&id].style), paint);
}

#[test]
fn colored_shadow_survives_reopening() {
    let mut f = Fixture::new();
    f.replace("slides.org", "* First\n** Rectangle\n");
    let id = f.0.history.current().scene.object_order[0].clone();
    let paint = json!({"fill":"#FFFFFF","stroke":"#000000","strokeWidth":0.0,"typography":null,
        "effect":"shadow","effectColor":"#B9314F80","shadowX":-12.5,"shadowY":0.0,"blur":4.0,
        "shadowScaleX":-50.0,"shadowScaleY":130.0,"shadowSkewX":-30.0,"shadowSkewY":0.0,
        "shadowOriginX":50.0,"shadowOriginY":100.0,"shadowRotate":true});
    f.edit(json!({"type":"setStyle","styles":{(id.clone()):paint}}));
    let restored = Session::open(f.0.root.clone(), 800.);
    assert_eq!(restored.issue, None);
    assert_eq!(json!(restored.history.current().scene.objects[&id].style), paint);
}

#[test]
fn programming_lesson_moves_the_circle_then_shortens_its_travel() {
    let lesson = include_str!("../../../../../docs/tutorials/programming.md");
    let blocks = |language: &str| {
        lesson.split(&format!("```{language}\n")).skip(1)
            .map(|s| s.split_once("\n```").unwrap().0).collect::<Vec<_>>()
    };
    let [slide, object, keyframe] = blocks("org")[..] else {
        panic!("Expected a slide, circle and keyframe in the programming tutorial");
    };
    let [layout, motion] = blocks("lisp")[..] else {
        panic!("Expected a layout entry and a transition in the programming tutorial");
    };
    let mut f = Fixture::new();
    let circle = "20000000-0000-4000-8000-000000000002";
    f.replace("slides.org", slide);
    assert_eq!(f.0.issue, None);
    let outline = fs::read_to_string(f.0.root.join("slides.org")).unwrap();
    f.replace("slides.org", &format!("{outline}\n\n{object}\n"));
    assert_eq!(f.0.issue, None);
    f.replace("layout.lisp", &format!(
        "(:version 2 :viewport (:x 0 :y 0 :zoom 0.5) :entries ({layout}))"));
    assert_eq!(f.0.issue, None);
    let outline = fs::read_to_string(f.0.root.join("slides.org")).unwrap();
    f.replace("slides.org", &format!("{outline}\n\n{keyframe}\n"));
    assert_eq!(f.0.issue, None);
    f.replace("warp.lisp", motion);
    assert_eq!(f.0.issue, None);
    let scene = &f.0.history.current().scene;
    let owner = &scene.order[0];
    assert_eq!(scene.animation.sequences[owner].len(), 1);
    assert_eq!(scene.objects[circle].local.x, 180.);
    assert_eq!(scene.evaluate(owner, 1, 0.5).unwrap().objects[circle].local.x, 860.);
    assert_eq!(scene.evaluate(owner, 1, 1.).unwrap().objects[circle].local.x, 1540.);

    // Repeat the tutorial's final edit on the file a reader would see.
    let path = f.0.root.join("warp.lisp");
    let saved = fs::read_to_string(&path).unwrap();
    fs::write(path, saved.replacen(":x 1540", ":x 860", 1)).unwrap();
    let reopened = Session::open(f.0.root.clone(), 800.);
    assert_eq!(reopened.issue, None);
    let scene = &reopened.history.current().scene;
    let owner = &scene.order[0];
    assert_eq!(scene.objects[circle].local.x, 180.);
    assert_eq!(scene.evaluate(owner, 1, 0.5).unwrap().objects[circle].local.x, 520.);
    assert_eq!(scene.evaluate(owner, 1, 1.).unwrap().objects[circle].local.x, 860.);
}

#[test]
fn template_defaults_survive_reopen_and_clear_on_removal() {
    let mut f = Fixture::new();
    f.replace("slides.org", "* First\n** Circle\n** Keyframe\n");
    let scene = &f.0.history.current().scene;
    let slide = scene.order[0].clone();
    let object = scene.object_order[0].clone();
    f.edit(json!({"type":"setPlacement","id":object,"field":"opacity","value":0.4}));
    for (id, kind) in [(&slide, "slide"), (&object, "circle")] {
        f.edit(json!({"type":"saveTemplate","id":id,"name":"Example"}));
        f.edit(json!({"type":"setDefaultTemplate","kind":kind,"name":"Example"}));
    }
    f.0 = Session::open(f.0.root.clone(), 800.);
    assert_eq!(f.0.issue, None);
    let new = Uuid::new_v4().to_string();
    f.edit(json!({"type":"addSlide","id":new,"origin":{"x":2200,"y":0}}));
    let scene = &f.0.history.current().scene;
    assert_eq!(scene.slides[&new].children.len(), 1);
    assert_ne!(scene.slides[&new].children[0], object);
    assert_ne!(scene.animation.sequences[&new][0].id, scene.animation.sequences[&slide][0].id);
    for opacity in [0.4, 1.] {
        let id = Uuid::new_v4().to_string();
        f.edit(json!({"type":"addObject","id":id,"origin":{"x":200,"y":100},
            "width":100,"height":100,"content":{"kind":"circle"}}));
        assert_eq!(f.0.history.current().scene.objects[&id].playback.opacity, opacity);
        if opacity == 0.4 {
            f.edit(json!({"type":"removeTemplate","kind":"circle","name":"Example"}));
        }
    }
    assert_eq!(f.0.history.current().scene.library.defaults["slide"], "Example");
    f.edit(json!({"type":"setDefaultTemplate","kind":"slide","name":null}));
    f.0 = Session::open(f.0.root.clone(), 800.);
    assert_eq!(f.0.issue, None);
    assert!(f.0.history.current().scene.library.defaults.is_empty());
}
