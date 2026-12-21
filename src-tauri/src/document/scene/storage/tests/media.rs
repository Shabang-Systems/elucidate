use super::*;

#[test]
fn image_effects_keep_the_shared_asset_and_interpolate_after_reopen() {
    let mut f = Fixture::new();
    f.replace("slides.org", "* Test\n** Image\n[[file:assets/p.png]]\n** Image\n[[file:assets/p.png]]\n** Keyframe\n");
    let base = f.0.history.current().scene.clone();
    let owner = &base.order[0];
    let id = &base.object_order[0];
    let other = &base.object_order[1];
    let initial = base.evaluate_at(owner, 0, 1., &f.0.positions).unwrap();
    let style = json!({"fill":"#00000000","stroke":"#00000000","strokeWidth":0,"oval":100,"grayscale":80,"brightness":-60,"contrast":30});
    f.edit(json!({"type":"pose","owner":owner,"index":1,
        "edit":{"type":"setStyle","styles":{(id):style}}}));
    let restored = Session::open(f.0.root.clone(), 800.);
    assert_eq!(restored.issue, None);
    let scene = &restored.history.current().scene;
    for (progress, oval, gray) in [(0., 0., 0.), (0.5, 50., 40.), (1., 100., 80.)] {
        let pose = scene.evaluate_at(owner, 1, progress, &restored.positions).unwrap();
        let paint = json!(pose.objects[id].style);
        assert_eq!(paint["oval"].as_f64().unwrap_or_default(), oval);
        assert_eq!(paint["grayscale"].as_f64().unwrap_or_default(), gray);
        assert_eq!(paint["brightness"].as_f64().unwrap_or_default(), -60. * progress);
        assert_eq!(paint["contrast"].as_f64().unwrap_or_default(), 30. * progress);
        assert_eq!(pose.objects[id].content, base.objects[id].content);
        assert_eq!(pose.objects[other].style, initial.objects[other].style);
    }
}

#[test]
fn media_sources_live_in_org_and_reopen_without_changing_the_source() {
    let mut f = Fixture::new();
    f.replace("slides.org","* Media\n** Image\n[[file:assets/still.png]]\n** HTML\n#+BEGIN_SRC html\n<p>Hello</p>\n#+END_SRC\n** Math\n#+begin_src latex\nx^2\n#+end_src\n** SVG\n#+BEGIN_SRC svg\n<svg/>\n#+END_SRC\n");
    assert_eq!(f.0.issue, None);
    let ids = f.0.history.current().scene.object_order.clone();
    let html = "<style>\n* { color: red }\n</style>\n#+end_src\n,#+hello\n<p>Test</p>\n";
    f.edit(json!({"type":"setHtml","id":ids[1],"source":html}));
    let svg = "<svg viewBox='0 0 20 10'>\n<style>\n* {fill: blue}\n</style>\n<circle r='5'/>\n</svg>";
    f.edit(json!({"type":"setSvg","id":ids[3],"source":svg}));
    let math = "\\begin{aligned}\nA &= \\pi r^2 \\\\\nB &= \\dv{x}{t}\n\\end{aligned}";
    f.edit(json!({"type":"setMath","id":ids[2],"source":math}));
    let raw = Files::read(&f.0.root).unwrap();
    assert!(raw.org.contains("[[file:assets/still.png]]"));
    assert!(raw.org.contains("#+begin_src html\n<style>\n,*"));
    assert!(
        raw.org
            .contains(&format!("\\begin{{equation*}}\n{math}\n\\end{{equation*}}"))
    );
    assert!(raw.org.contains("** SVG"));
    assert!(raw.org.contains("#+begin_src svg\n<svg"));
    assert!(!raw.lisp.contains("<style>"));
    let loaded = Session::open(f.0.root.clone(), 800.);
    assert_eq!(loaded.issue, None);
    assert_eq!(loaded.history.current().scene, f.0.history.current().scene);
    f.replace(
        "slides.org",
        "* Unsafe\n** Image\n[[file:assets/../outside.png]]\n",
    );
    assert!(f.0.issue.is_some());
}

#[test]
fn pdf_is_a_single_history_edit_with_native_grouped_children() {
    let mut f = Fixture::new();
    f.replace("slides.org", "* Slide\n** Keyframe\n");
    let owner = f.0.history.current().scene.order[0].clone();
    let frame = f.0.history.current().scene.animation.sequences[&owner][0].id.clone();
    let [group, a, b, c] = std::array::from_fn(|_| Uuid::new_v4().to_string());
    let import = json!({"type":"importPdf","src":"assets/source.pdf","pages":[{
        "id":group,"pointer":{"x":20,"y":20},"items":[
            {"id":a,"x":10,"y":10,"width":500,"height":200,"content":{"kind":"rectangle"}},
            {"id":b,"x":40,"y":40,"width":350,"height":90,"rotation":10,"content":{"kind":"text","text":"Sample"}}
        ]
    },{
        "id":Uuid::new_v4().to_string(),"pointer":{"x":100,"y":100},"items":[
            {"id":c,"x":100,"y":100,"width":20,"height":30,"content":{"kind":"rectangle"}}
        ]
    }]});
    f.edit(json!({"type":"pose","owner":owner,"index":1,"edit":import}));
    let scene = &f.0.history.current().scene;
    assert_eq!(scene.objects[&b].groups, [group]);
    assert_eq!(scene.objects[&a].pdf_index, Some(0));
    assert_eq!(scene.objects[&a].pdf_page, Some(1));
    assert_eq!(scene.objects[&c].pdf_index, Some(0));
    assert_eq!(
        serde_json::to_value(&scene.objects[&c]).unwrap()["pdfPage"],
        2
    );
    assert!(Files::read(&f.0.root).unwrap().lisp.contains(":pdf-page 2"));
    assert_eq!(
        serde_json::to_value(&scene.objects[&b]).unwrap()["pdfIndex"],
        1
    );
    assert!(
        Files::read(&f.0.root)
            .unwrap()
            .lisp
            .contains(":pdf-index 1")
    );
    assert_eq!(scene.animation.introduced[&b], frame);
    assert_eq!(scene.objects[&a].parent.as_ref(), Some(&owner));
    let loaded = Session::open(f.0.root.clone(), 800.);
    assert_eq!(loaded.issue, None);
    assert_eq!(loaded.history.current().scene, *scene);
    assert_eq!(
        Files::read(&f.0.root)
            .unwrap()
            .org
            .matches(":PDF: [[file:assets/source.pdf]]")
            .count(),
        3
    );
    f.0.history.undo();
    assert!(f.0.history.current().scene.objects.is_empty());
}

#[test]
fn math_edits_update_intrinsic_size_on_the_displayed_keyframe() {
    let mut f = Fixture::new();
    f.replace(
        "slides.org",
        "* Demo\n** Math\n\\begin{equation*}\nx\n\\end{equation*}\n** Keyframe: Second\n",
    );
    let scene = &f.0.history.current().scene;
    let owner = scene.order[0].clone();
    let id = scene.object_order[0].clone();
    let key = scene.animation.sequences[&owner][0].id.clone();
    f.edit(json!({"type":"setMath","id":id,"source":"abc","size":[120,48]}));
    f.0.positions.insert(owner.clone(), key);
    f.edit(json!({"type":"pose","owner":owner,"index":1,
        "edit":{"type":"setMath","id":id,"source":"defg","size":[160,48]}}));
    let loaded = Session::open(f.0.root.clone(), 800.);
    assert_eq!(loaded.issue, None);
    for (index, source, width) in [(0, "abc", 120.), (1, "defg", 160.)] {
        let pose = loaded
            .history
            .current()
            .scene
            .evaluate(&owner, index, 1.)
            .unwrap();
        let obj = &pose.objects[&id];
        assert_eq!((obj.width, obj.height), (width, 48.));
        assert_eq!(
            obj.content,
            Content::Math {
                artwork: None,
                source: source.into()
            }
        );
    }
}

#[test]
fn existing_pdf_members_keep_source_indices_when_restacked() {
    let mut f = Fixture::new();
    let mut org = String::from("* Imported\n");
    for _ in 0..2 {
        let group = Uuid::new_v4();
        for _ in 0..2 {
            org.push_str(&format!("** Rectangle\n:PROPERTIES:\n:GROUPS: {group}\n:PDF: [[file:assets/source.pdf]]\n:END:\n"));
        }
    }
    f.replace("slides.org", &org);
    assert_eq!(f.0.issue, None);
    let scene = &f.0.history.current().scene;
    let ids = scene.object_order.clone();
    for (i, id) in ids.iter().enumerate() {
        assert_eq!(scene.objects[id].pdf_index, Some(i % 2));
        assert_eq!(scene.objects[id].pdf_page, Some(1));
    }
    let raw = Files::read(&f.0.root).unwrap();
    let mut parts = raw.org.split("** Rectangle").collect::<Vec<_>>();
    parts.swap(1, 2);
    f.replace("slides.org", &parts.join("** Rectangle"));
    let loaded = Session::open(f.0.root.clone(), 800.);
    assert_eq!(loaded.issue, None);
    let scene = &loaded.history.current().scene;
    assert_eq!(scene.object_order[0], ids[1]);
    assert_eq!(scene.objects[&ids[1]].pdf_index, Some(1));
}

#[test]
fn imported_sheets_round_trip_as_one_edit() {
    let mut f = Fixture::new();
    let id = Uuid::new_v4().to_string();
    let object = Uuid::new_v4().to_string();
    let gradient = json!({"kind":"linear","angle":23.5,"scaled":false,"color":"#3E7CB1",
        "stops":[{"offset":0.25,"color":"#B9314F60"},{"offset":0.7,"color":"#A0EEC0"}]});
    let edit = json!({"type":"importSlides","animation":{"sequences":{},"transitions":{},"introduced":{}},
        "pages":[{"id":id,"x":100,"y":100,"width":612,"height":792,"pdf":"assets/file.pdf","gradient":gradient,
        "items":[{"id":object,"x":12,"y":30,"width":25,"height":40,"content":{"kind":"rectangle"}}]}]});
    f.edit(edit);
    let loaded = Session::open(f.0.root.clone(), 800.);
    assert_eq!(loaded.issue, None);
    let scene = &loaded.history.current().scene;
    assert_eq!(scene.slides[&id].height, 792.);
    assert_eq!(json!(scene.slides[&id].gradient), gradient);
    assert_eq!(scene.objects[&object].local.x, 12.);
    assert_eq!(scene.objects[&object].pdf_page, Some(1));
    let radial = json!({"kind":"radial","color":"#3E7CB1","ellipse":[0.25,0.5,0.65,0.4],"focus":[-0.3,0.6]});
    f.edit(json!({"type":"setGradient","id":id,"gradient":radial}));
    let reopened = Session::open(f.0.root.clone(), 800.);
    assert_eq!(reopened.issue, None);
    assert_eq!(json!(reopened.history.current().scene.slides[&id].gradient), radial);
    f.0.history.undo();
    f.0.history.undo();
    assert!(f.0.history.current().scene.order.is_empty());
}

#[test]
#[ignore = "requires ELUCIDATE_IMPORT_FIXTURE from the browser decoder"]
fn local_import_fixture() {
    let file = std::env::var("ELUCIDATE_IMPORT_FIXTURE").unwrap();
    let mut f = Fixture::new();
    let edit: serde_json::Value = serde_json::from_slice(&fs::read(file).unwrap()).unwrap();
    let expected: crate::document::scene::animation::Animation = if edit["type"] == "importPdf" {
        Default::default()
    } else {
        serde_json::from_value(edit["animation"].clone()).unwrap()
    };
    let media = std::env::var_os("ELUCIDATE_IMPORT_ASSETS").map(PathBuf::from);
    if let Some(dir) = &media {
        let assets = f.0.assets_dir().unwrap();
        fs::create_dir_all(&assets).unwrap();
        for entry in fs::read_dir(dir).unwrap() {
            let entry = entry.unwrap();
            assert!(entry.file_type().unwrap().is_file());
            fs::copy(entry.path(), assets.join(entry.file_name())).unwrap();
        }
    }
    f.edit(edit.clone());
    let loaded = Session::open(f.0.root.clone(), 800.);
    assert_eq!(loaded.issue, None);
    if let Some(dir) = media {
        let output = dir.with_file_name("restored");
        fs::create_dir(&output).unwrap();
        for entry in fs::read_dir(dir).unwrap() {
            let name = entry.unwrap().file_name().into_string().unwrap();
            let src = format!("assets/{name}");
            let bytes = assets::read_bytes(loaded.assets_dir().unwrap(), &src).unwrap();
            fs::write(output.join(name), bytes).unwrap();
        }
    }
    let scene = &loaded.history.current().scene;
    let source = &f.0.history.current().scene;
    assert_eq!(scene.order, source.order);
    assert_eq!(scene.object_order, source.object_order);
    for page in edit["pages"].as_array().unwrap() {
        let id = page["id"].as_str().unwrap();
        if edit["type"] == "importPdf" {
            for item in page["items"].as_array().unwrap() {
                assert!(scene.objects.contains_key(item["id"].as_str().unwrap()));
            }
        } else {
            assert_eq!(scene.slides[id].notes.as_deref(), page["notes"].as_str());
        }
    }
    if let Some(path) = std::env::var_os("ELUCIDATE_REOPENED_SCENE") {
        let output = fs::File::create_new(path).unwrap();
        serde_json::to_writer(output, scene).unwrap();
    }
    for (id, slide) in &source.slides {
        assert_eq!(&scene.slides[id], slide, "imported slide {id}");
    }
    for (id, object) in &source.objects {
        assert_eq!(&scene.objects[id], object, "imported object {id}");
    }
    for (owner, frames) in &expected.sequences {
        for index in 1..=frames.len() {
            for progress in [0., 0.01, 0.5, 0.99, 1.] {
                let original = source.evaluate(owner, index, progress).unwrap();
                let reopened = scene.evaluate(owner, index, progress).unwrap();
                for (id, object) in &original.objects {
                    assert_eq!(&reopened.objects[id], object, "{owner} build {index} at {progress}, object {id}");
                }
            }
        }
    }
    for actual in [&source.animation, &scene.animation] {
        assert_eq!(actual.start, expected.start);
        assert_eq!(actual.ends, expected.ends);
        assert_eq!(actual.introduced, expected.introduced);
        assert_eq!(actual.handles, expected.handles);
        assert_eq!(actual.sequences, expected.sequences);
        assert_eq!(actual.end_delays, expected.end_delays);
        assert_eq!(actual.slide_links, expected.slide_links);
        for (id, step) in &expected.transitions {
            assert_eq!(&actual.transitions[id], step, "transition {id}");
        }
    }
}

#[test]
fn equation_artwork_is_optional_layout_data() {
    let mut f = Fixture::new();
    f.replace("slides.org", "* Math slide\n");
    let id = Uuid::new_v4().to_string();
    f.edit(
        json!({"type":"addObject","id":id,"origin":{"x":100,"y":100},"width":200,"height":80,
        "content":{"kind":"math","source":"x^2","artwork":{"src":"assets/math.png",
            "stamp":4080683584u32,"ink":[0.01,0.05,0.1,0.2],"x":-0.1,"y":0.,"width":1.1,"height":1.}}}),
    );
    let raw = Files::read(&f.0.root).unwrap();
    assert!(raw.org.contains("x^2") && !raw.org.contains("math.png"));
    assert!(raw.lisp.contains("assets/math.png"));
    f.edit(json!({"type":"setMath","id":id,"source":"x^3"}));
    let edited = Files::read(&f.0.root).unwrap();
    assert!(edited.org.contains("x^3"));
    assert_eq!(edited.lisp, raw.lisp);
    let reopened = Session::open(f.0.root.clone(), 800.);
    assert_eq!(reopened.issue, None);
    assert_eq!(
        reopened.history.current().scene,
        f.0.history.current().scene
    );
    f.replace(
        "layout.lisp",
        &raw.lisp.replace("assets/math.png", "assets/../bad.png"),
    );
    let value = serde_json::to_value(&f.0.history.current().scene.objects[&id]).unwrap();
    assert_eq!(value["content"], json!({"kind":"math","source":"x^3"}));
}

#[test]
fn assigned_default_paint_survives_reopen() {
    let mut f = Fixture::new();
    let id = Uuid::new_v4().to_string();
    f.edit(json!({"type":"addObject","id":id,"origin":{"x":10,"y":10},
        "width":100,"height":80,"content":{"kind":"rectangle"}}));
    let style = style::Style::from(&f.0.history.current().scene.objects[&id].content);
    f.edit(json!({"type":"setStyle","styles":{(id.clone()):style}}));
    let restored = Session::open(f.0.root.clone(), 800.);
    assert_eq!(restored.issue, None);
    assert_eq!(restored.history.current().scene.objects[&id].style, Some(style));
}

#[test]
fn source_crop_stays_in_layout_without_replacing_the_org_link() {
    let mut f = Fixture::new();
    f.replace("slides.org", "* Crops\n");
    let id = Uuid::new_v4().to_string();
    f.edit(json!({"type":"addObject","id":id,"origin":{"x":40,"y":80},"width":640,"height":240,
        "content":{"kind":"image","src":"assets/bands.png","pathCrop":true}}));
    f.edit(json!({"type":"setImageShear","ids":[id],"value":-0.25}));
    assert!(Files::read(&f.0.root).unwrap().lisp.contains(":shear -0.25"));
    assert!(serde_json::from_value::<Content>(json!({"kind":"image",
        "src":"assets/bands.png","shear":1.})).is_err());
    f.edit(json!({"type":"setCrops","crops":{(id.clone()):[0.125,-0.05,0.125,0]}}));
    let files = Files::read(&f.0.root).unwrap();
    assert!(files.org.contains("[[file:assets/bands.png]]"));
    assert!(files.lisp.contains(":crop"));
    assert!(files.lisp.contains(":path-crop t"));
    let tile = json!({"enabled":true,"width":96.,"height":72.,"x":-5.,"y":8.,
        "flipX":true,"flipY":false});
    f.edit(json!({"type":"setTiles","tiles":{(id.clone()):tile}}));
    assert!(Files::read(&f.0.root).unwrap().lisp.contains(":tile"));
    let mut invalid = tile.clone();
    invalid["height"] = json!(0);
    assert!(serde_json::from_value::<Content>(json!({"kind":"image",
        "src":"assets/bands.png","tile":invalid})).is_err());
    f.edit(json!({"type":"transform","ids":[id],"action":"flipX"}));
    assert_eq!(json!(f.0.history.current().scene.objects[&id].content)["mirror"], json!([true, false]));
    f.edit(json!({"type":"transform","ids":[id],"action":"right"}));
    let content = json!(f.0.history.current().scene.objects[&id].content);
    assert_eq!(content["transpose"], true);
    assert_eq!(content["mirror"], json!([true, true]));
    assert_eq!(content["shear"], -0.25);
    assert_eq!(content["pathCrop"], true);
    assert_eq!(content["crop"], json!([0.125, -0.05, 0.125, 0.]));
    assert_eq!(content["tile"], tile);
    assert_eq!(Files::read(&f.0.root).unwrap().org, files.org);
    let reopened = Session::open(f.0.root.clone(), 800.);
    assert_eq!(reopened.issue, None);
    assert_eq!(reopened.history.current().scene, f.0.history.current().scene);
    for crop in [[0.75, 0., 0.25, 0.], [0., 1.01, 0., 0.]] {
        let bad = json!({"kind":"image","src":"assets/bands.png","crop":crop});
        assert!(serde_json::from_value::<Content>(bad).is_err());
    }
}

#[test]
fn importing_a_route_preserves_markers_on_reopen_and_append() {
    let mut f = Fixture::new();
    let mut visible = Vec::new();
    for x in [0, 2000] {
        let hidden = Uuid::new_v4().to_string();
        let id = Uuid::new_v4().to_string();
        f.edit(json!({"type":"importSlides","animation":{
            "sequences":{},"transitions":{},"introduced":{},"start":id,"ends":[id]},
            "pages":[
                {"id":hidden,"x":x,"y":0,"width":640,"height":480,"items":[]},
                {"id":id,"x":x+700,"y":0,"width":640,"height":480,"items":[]}
            ]}));
        visible.push(id);
        let loaded = Session::open(f.0.root.clone(), 800.);
        assert_eq!(loaded.issue, None);
        let scene = &loaded.history.current().scene;
        assert_eq!(scene.order.len(), visible.len() * 2);
        assert_eq!(scene.animation.start.as_ref(), Some(&visible[0]));
        assert_eq!(scene.animation.ends, visible[..1]);
    }
}

#[test]
fn resize_scales_picture_repeats_and_rounding_together() {
    let mut f = Fixture::new();
    let id = Uuid::new_v4().to_string();
    let tile = json!({"enabled":true,"width":20.,"height":12.,"x":-2.,"y":3.,"flipX":true,"flipY":false});
    f.edit(json!({"type":"addObject","id":id,"origin":{"x":40,"y":80},"width":100,"height":60,
        "content":{"kind":"image","src":"assets/bands.png","tile":tile}}));
    let mut style = style::Style::from(&f.0.history.current().scene.objects[&id].content);
    style.radius = Some(8.);
    f.edit(json!({"type":"setStyle","styles":{(id.clone()):style}}));
    for scale in [false, true] {
        let width = f.0.history.current().scene.objects[&id].width;
        f.edit(json!({"type":"resizeGroup","id":id,"single":true,"scale":scale,
            "handle":"e","delta":{"x":width,"y":0}}));
        let obj = &f.0.history.current().scene.objects[&id];
        let expected = if scale {
            json!({"enabled":true,"width":40.,"height":24.,"x":-4.,"y":6.,"flipX":true,"flipY":false})
        } else {
            tile.clone()
        };
        assert_eq!(json!(obj.content)["tile"], expected);
        assert_eq!(obj.style.as_ref().unwrap().radius, Some(if scale { 16. } else { 8. }));
    }
    let restored = Session::open(f.0.root.clone(), 800.);
    assert_eq!(restored.issue, None);
    assert_eq!(restored.history.current().scene, f.0.history.current().scene);
}

#[test]
fn legacy_pdf_template_keeps_its_resolved_face_after_reopening() {
    let mut f = Fixture::new();
    f.replace("slides.org", "* Slide\n** Text\nTarget\n** Keyframe\n");
    let scene = &f.0.history.current().scene;
    let target = scene.object_order[0].clone();
    let owner = scene.order[0].clone();
    let source = Uuid::new_v4().to_string();
    let style = crate::document::scene::style::Style::from(&scene.objects[&target].content);
    let font = "pdf:assets/source.pdf#Chart";
    f.edit(
        json!({"type":"importPdf","src":"assets/source.pdf","pages":[{
            "id":Uuid::new_v4().to_string(),"pointer":{"x":20,"y":20},"items":[{
                "id":source,"x":10,"y":10,"width":100,"height":70,"style":style,
                "content":{"kind":"text","text":"Label"}
            }]
        }]}),
    );
    f.edit(json!({"type":"saveTemplate","id":source,"name":"Chart"}));
    f.edit(json!({"type":"pose","owner":owner,"index":1,"edit":{
        "type":"applyTemplate","id":target,"name":"Chart","pdfFont":font
    }}));
    f.edit(json!({"type":"setDefaultTemplate","kind":"text","name":"Chart","pdfFont":font}));
    f.0 = Session::open(f.0.root.clone(), 800.);
    assert_eq!(f.0.issue, None);
    let new = Uuid::new_v4().to_string();
    f.edit(
        json!({"type":"addObject","id":new,"origin":{"x":200,"y":100},
        "width":100,"height":100,"content":{"kind":"text","text":"New"}}),
    );
    let scene = &f.0.history.current().scene;
    let frame = &scene.animation.sequences[&owner][0].id;
    assert_eq!(
        scene.animation.transitions[frame].changes[&target]["style"]["typography"]["font"],
        font
    );
    assert_eq!(
        json!(scene.objects[&new])["style"]["typography"]["font"],
        font
    );
    assert_ne!(
        json!(scene.objects[&target])["style"]["typography"]["font"],
        font
    );
}

#[test]
fn named_font_in_a_keyframe_survives_reopen_and_clipboard() {
    let mut f = Fixture::new();
    f.replace("slides.org", "* Test\n** Text\nHello\n** Keyframe\n");
    let src = "assets/Body_1.FNTDATA";
    let font = format!("font:{src},,,#Body");
    let bytes = fs::read("../vendor/pdfjs/standard_fonts/LiberationSans-Regular.ttf").unwrap();
    fs::create_dir_all(f.0.assets_dir().unwrap()).unwrap();
    fs::write(f.0.root.join(src), &bytes).unwrap();
    let base = f.0.history.current().scene.clone();
    let owner = &base.order[0];
    let text = &base.object_order[0];
    let frame = &base.animation.sequences[owner][0].id;
    let mut animation = json!(&base.animation);
    animation["transitions"][frame] = json!({"duration":1,"changes":{(text):{
        "x":200,"style":{"typography":{"runs":[{"start":0,"end":5,"font":font}]}}
    }}});
    f.edit(json!({"type":"animate","animation":animation}));
    let reopened = Session::open(f.0.root.clone(), 800.);
    assert_eq!(reopened.issue, None);
    let scene = &reopened.history.current().scene;
    let files = clipboard::encode_fragment(scene.as_ref().clone()).unwrap();
    let pasted = clipboard::decode_fragment(files).unwrap();
    for deck in [scene.as_ref(), &pasted] {
        let pose = deck.evaluate(owner, 1, 1.).unwrap();
        assert_eq!(
            json!(pose.objects[text].style)["typography"]["runs"][0]["font"],
            font
        );
    }
    let dir = reopened.assets_dir().unwrap();
    assert_eq!(assets::read_bytes(dir.clone(), src).unwrap(), bytes);
    for invalid in [
        "assets/../Body.fntdata",
        "assets/.fntdata",
        "assets/nested/a.fntdata",
    ] {
        assert_eq!(
            assets::read_bytes(dir.clone(), invalid),
            Err("invalid_asset")
        );
    }
}

#[test]
fn svg_source_edits_on_a_build_preserve_the_original_drawing() {
    let mut f = Fixture::new();
    f.replace("slides.org", "* Slide\n** SVG\n#+begin_src svg\n<svg/>\n#+end_src\n** Keyframe\n");
    let base = &f.0.history.current().scene;
    let owner = base.order[0].clone();
    let id = base.object_order[0].clone();
    let changed = "<svg><circle r='5'/></svg>";
    f.edit(json!({"type":"pose","owner":owner,"index":1,
        "edit":{"type":"setSvg","id":id,"source":changed}}));
    let loaded = Session::open(f.0.root.clone(), 800.);
    assert_eq!(loaded.issue, None);
    for (index, source) in [(0, "<svg/>"), (1, changed)] {
        let pose = loaded.history.current().scene.evaluate_at(&owner, index, 1., &loaded.positions).unwrap();
        assert_eq!(json!(pose.objects[&id].content), json!({"kind":"svg","source":source}));
    }
}
