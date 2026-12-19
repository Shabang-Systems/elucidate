use super::*;

#[test]
fn comments_and_metadata_stay_out_of_slide_content() {
    let mut f = Fixture::new();
    f.replace("slides.org", "#+title: Test\n* Slide\n  # draft\n#+caption: note\nOne\n#+BEGIN_COMMENT\n* Hidden\n#+END_COMMENT\nTwo\n** COMMENT Scratch\n*** Text\nNo\n** Circle\n# circle note\n** HTML\n#+begin_src html\n# CSS\n#+end_src\n* COMMENT Old\n** Text\nnot here\n");
    assert_eq!(f.0.issue, None);
    let scene = &f.0.history.current().scene;
    assert_eq!(scene.order.len(), 1);
    assert_eq!(scene.object_order.len(), 3);
    let id = scene.object_order[0].clone();
    assert_eq!(json!(scene.objects[&id])["content"]["text"], "One\nTwo");
    assert_eq!(
        json!(scene.objects[&scene.object_order[2]])["content"]["source"],
        "# CSS"
    );
    f.edit(json!({"type":"setText","id":id,"text":"New"}));
    let org = Files::read(&f.0.root).unwrap().org;
    for annotation in [
        "# draft",
        "#+caption: note",
        "* Hidden",
        "** COMMENT Scratch",
        "# circle note",
        "* COMMENT Old",
    ] {
        assert_eq!(org.matches(annotation).count(), 1, "{org}");
    }
    let loaded = Session::open(f.0.root.clone(), 800.);
    assert_eq!(loaded.issue, None);
    assert_eq!(loaded.history.current().scene, f.0.history.current().scene);
}

#[test]
fn list_continuation_keeps_one_item_and_preserves_run_offsets() {
    let mut f = Fixture::new();
    f.replace("slides.org", "* Example\n- First\u{2028}*continued*\n- Second\n");
    assert_eq!(f.0.issue, None);
    let scene = &f.0.history.current().scene;
    let obj = json!(scene.objects[&scene.object_order[0]]);
    assert_eq!(obj["content"]["text"], "First\u{2028}continued\nSecond");
    assert_eq!(obj["style"]["typography"]["runs"][0]["start"], 6);
    let loaded = Session::open(f.0.root.clone(), 800.);
    assert_eq!(loaded.history.current().scene, *scene);
}

#[test]
fn nested_org_styles_follow_utf16_text_and_list_indentation() {
    let mut f = Fixture::new();
    f.replace(
        "slides.org",
        "* Example\n- 😀 *bold /both/ plain*\n  - _under_ +gone+\n",
    );
    assert_eq!(f.0.issue, None);
    let scene = &f.0.history.current().scene;
    let obj = &scene.objects[&scene.object_order[0]];
    assert_eq!(
        json!(obj)["content"]["text"],
        "😀 bold both plain\n\tunder gone"
    );
    assert_eq!(
        json!(obj)["style"]["typography"]["runs"],
        json!([
            {"start":3,"end":8,"bold":true},
            {"start":8,"end":12,"bold":true,"italic":true},
            {"start":12,"end":18,"bold":true},
            {"start":20,"end":25,"underline":true},
            {"start":26,"end":30,"strikethrough":true}
        ])
    );
    let files = Files::read(&f.0.root).unwrap();
    assert!(files.org.contains("*bold /both/ plain*"));
    assert!(!files.lisp.contains(":runs"));
    let loaded = Session::open(f.0.root.clone(), 800.);
    assert_eq!(loaded.history.current().scene, *scene);
    f.replace(
        "slides.org",
        &files.org.replace("*bold /both/ plain*", "bold both plain"),
    );
    let scene = &f.0.history.current().scene;
    assert_eq!(
        json!(scene.objects[&scene.object_order[0]])["style"]["typography"]["runs"][0]["start"],
        20
    );
}

#[test]
fn literal_markup_in_editor_text_survives_save() {
    for source in ["* One\nHello", "* One\n- Hello"] {
        let mut f = Fixture::new();
        f.replace("slides.org", source);
        let id = f.0.history.current().scene.object_order[0].clone();
        let text = "# note\n*literal*\n\t/italic/\n,*literal*\n- *example*\n# *literal*\n#+TITLE: Title\n* Heading";
        f.edit(json!({"type":"setText","id":id,"text":text}));
        let loaded = Session::open(f.0.root.clone(), 800.);
        assert_eq!(loaded.issue, None);
        let object = json!(loaded.history.current().scene.objects[&id]);
        assert_eq!(
            object["content"]["text"],
            text,
            "{}",
            Files::read(&f.0.root).unwrap().org
        );
        assert!(object["style"]["typography"]["runs"].is_null());
    }
}

#[test]
fn org_emphasis_and_layout_colors_can_be_edited_independently() {
    let mut f = Fixture::new();
    f.replace("slides.org", "* Slide\n** Text\nInitial\n");
    let id = f.0.history.current().scene.object_order[0].clone();
    f.edit(json!({"type":"setText","id":id,"text":"New words","runs":[{"start":4,"end":9,"letterSpacing":-1.25,"italic":true,"fill":"#B9314F"}]}));
    let files = Files::read(&f.0.root).unwrap();
    assert!(files.org.contains("New /words/"));
    assert!(files.lisp.contains("#B9314F"));
    assert!(files.lisp.contains(":letter-spacing -1.25"));
    f.replace("slides.org", &files.org.replace("/words/", "*words*"));
    let scene = &f.0.history.current().scene;
    assert_eq!(
        json!(scene.objects[&id])["style"]["typography"]["runs"],
        json!([{"start":4,"end":9,"letterSpacing":-1.25,"bold":true,"fill":"#B9314F"}])
    );
}

#[test]
fn comments_and_unpaired_openers_leave_later_emphasis_intact() {
    let mut f = Fixture::new();
    f.replace(
        "slides.org",
        "* Tools\n** Text\n  # /draft/ *only*\n/usr/bin/env /here/\n#+caption: *private*\n*unfinished *bold /both/*",
    );
    assert_eq!(f.0.issue, None);
    let scene = &f.0.history.current().scene;
    let obj = &scene.objects[&scene.object_order[0]];
    assert_eq!(
        json!(obj)["content"]["text"],
        "/usr/bin/env here\n*unfinished bold both"
    );
    assert_eq!(
        json!(obj)["style"]["typography"]["runs"],
        json!([
            {"start":13,"end":17,"italic":true},
            {"start":30,"end":35,"bold":true},
            {"start":35,"end":39,"bold":true,"italic":true}
        ])
    );
    let loaded = Session::open(f.0.root.clone(), 800.);
    assert_eq!(loaded.issue, None);
    assert_eq!(loaded.history.current().scene, *scene);
}

#[test]
fn paths_identifiers_and_unmatched_markers_remain_literal() {
    let source = "a_b_c https://host/a/b /usr/bin/env #tag 2 * 3 + 4 = 10 ~*code*~ *unterminated";
    let (text, runs) = style::markup::decode(source);
    assert_eq!(text, source);
    assert!(runs.is_empty());

    for delimiter in ['=', '~'] {
        let source = format!("{delimiter}x *bold* /ok/ {delimiter}y");
        let (text, runs) = style::markup::decode(&source);
        assert_eq!(text, format!("{delimiter}x bold ok {delimiter}y"));
        assert_eq!(
            json!(runs),
            json!([{"start":3,"end":7,"bold":true},{"start":8,"end":10,"italic":true}])
        );
    }
}

#[test]
fn layout_emphasis_migrates_without_losing_style_on_second_open() {
    let mut f = Fixture::new();
    f.replace("slides.org", "* Slide\n** Text\nOne word\n");
    let raw = Files::read(&f.0.root).unwrap();
    let lisp = raw.lisp.replace(
        ":typography (",
        ":typography (:runs ((:start 4 :end 8 :bold t)) ",
    );
    f.replace("layout.lisp", &lisp);
    assert_eq!(f.0.issue, None);
    assert!(Files::read(&f.0.root).unwrap().org.contains("One *word*"));
    let restored = Session::open(f.0.root.clone(), 800.);
    assert_eq!(
        restored.history.current().scene,
        f.0.history.current().scene
    );
}

#[test]
fn commenting_out_a_shape_preserves_its_layout() {
    let mut f = Fixture::new();
    f.replace("slides.org", "* Slide\n** Rectangle\n");
    let files = Files::read(&f.0.root).unwrap();
    f.replace(
        "slides.org",
        &files.org.replace("** Rectangle", "** COMMENT Rectangle"),
    );
    assert_eq!(f.0.issue, None);
    assert!(f.0.history.current().scene.objects.is_empty());
    assert_eq!(Files::read(&f.0.root).unwrap().lisp, files.lisp);
}

#[test]
fn comment_block_keeps_geometry_and_sibling_order_through_edits() {
    let mut f = Fixture::new();
    f.replace(
        "slides.org",
        "* Slide\n** Text\nHello\n** Rectangle\n** Circle\n",
    );
    let files = Files::read(&f.0.root).unwrap();
    let scene = &f.0.history.current().scene;
    let order = scene.object_order.clone();
    let rect = scene.objects[&order[1]].clone();
    let hidden = files
        .org
        .replace("** Rectangle", "#+BEGIN_COMMENT\n** Rectangle")
        .replace("** Circle", "#+END_COMMENT\n** Circle");
    f.replace("slides.org", &hidden);
    assert_eq!(f.0.issue, None);
    assert_eq!(Files::read(&f.0.root).unwrap().lisp, files.lisp);
    f.edit(json!({"type":"setText","id":order[0],"text":"Updated"}));
    let edited = Files::read(&f.0.root).unwrap().org;
    f.replace(
        "slides.org",
        &edited
            .replace("#+BEGIN_COMMENT\n", "")
            .replace("#+END_COMMENT\n", ""),
    );
    assert_eq!(f.0.issue, None);
    let scene = &f.0.history.current().scene;
    assert_eq!(scene.object_order, order);
    assert_eq!(scene.objects[&order[1]], rect);
    assert_eq!(
        json!(scene.objects[&order[0]])["content"]["text"],
        "Updated"
    );
}

#[test]
fn commented_siblings_stay_with_their_slide_after_edits() {
    let mut f = Fixture::new();
    f.replace(
        "slides.org",
        "* ,COMMENT notes\n** Text\nHi\n** Rectangle\n* Second\n",
    );
    let files = Files::read(&f.0.root).unwrap();
    f.replace(
        "slides.org",
        &files.org.replace("** Rectangle", "** COMMENT Rectangle"),
    );
    let id = f.0.history.current().scene.object_order[0].clone();
    f.edit(json!({"type":"setText","id":id,"text":"Changed"}));
    let org = Files::read(&f.0.root).unwrap().org;
    assert!(org.find("** COMMENT Rectangle").unwrap() < org.find("* Second").unwrap());
    assert!(org.contains("* ,COMMENT notes"));
}

#[test]
fn incomplete_comment_does_not_discard_subsequent_slides() {
    let mut f = Fixture::new();
    f.replace("slides.org", "* First\n* Second\n");
    let before = f.0.history.current().scene.clone();
    let draft = "* First\n#+begin_comment\n* Second\n";
    f.replace("slides.org", draft);
    assert!(f.0.issue.as_ref().unwrap().contains("slides.org:2:1"));
    assert_eq!(Files::read(&f.0.root).unwrap().org, draft);
    assert_eq!(f.0.history.current().scene, before);
}

#[test]
fn comments_follow_ids_when_objects_reorder() {
    let a = "* First\n:PROPERTIES:\n:ID: A\n:END:\n";
    let b = "* Second\n:PROPERTIES:\n:ID: B\n:END:\n";
    let raw = format!("{a}# author note\n{b}");
    let (_, mut notes) = comments::Comments::split(&raw).unwrap();
    assert_eq!(
        notes.restore(format!("{b}{a}")),
        format!("{b}{a}# author note\n")
    );
}

#[test]
fn first_save_keeps_comments_with_anonymous_headings() {
    let mut f = Fixture::new();
    f.replace("slides.org", "* First\n# first note\n** Text\n*Hello*\n** COMMENT Rectangle\n** Circle\n# circle note\n* Second\n");
    assert_eq!(f.0.issue, None);
    let org = Files::read(&f.0.root).unwrap().org;
    let positions = [
        "* First",
        "# first note",
        "** Text",
        "** COMMENT Rectangle",
        "** Circle",
        "# circle note",
        "* Second",
    ]
    .map(|s| org.lines().position(|line| line.starts_with(s)).unwrap());
    assert!(positions.is_sorted(), "{org}");
    let restored = Session::open(f.0.root.clone(), 800.);
    assert_eq!(
        restored.history.current().scene,
        f.0.history.current().scene
    );
}

#[test]
fn leading_comment_block_stays_above_formatted_slide_text() {
    let mut f = Fixture::new();
    let comment = "#+begin_comment\n*private* /draft/\n#+end_comment\n";
    f.replace("slides.org", &format!("{comment}* Talk\n*One* /two/\n"));
    let saved = Files::read(&f.0.root).unwrap().org;
    assert!(saved.split_once("* Talk").unwrap().0.contains(comment), "{saved}");
    let loaded = Session::open(f.0.root.clone(), 800.);
    let scene = &loaded.history.current().scene;
    let text = json!(scene.objects[&scene.object_order[0]]);
    assert_eq!(text["content"]["text"], "One two");
    assert_eq!(text["style"]["typography"]["runs"], json!([
        {"start":0,"end":3,"bold":true},
        {"start":4,"end":7,"italic":true}
    ]));
}
