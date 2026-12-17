// Same codecs as a deck, without opening a session or touching the filesystem.
use super::{Constraints, Document, Layout, Outline, Scene, Warp, sexp};
use serde::{Deserialize, Serialize};
use std::sync::Arc;

#[derive(Serialize, Deserialize)]
pub(crate) struct Fragment {
    #[serde(rename = "slides.org")]
    org: String,
    #[serde(
        default,
        rename = "notes.org",
        skip_serializing_if = "String::is_empty"
    )]
    notes: String,
    #[serde(rename = "layout.lisp")]
    layout: String,
    #[serde(rename = "warp.lisp")]
    warp: String,
    #[serde(rename = "constraints.lisp")]
    constraints: String,
}

#[tauri::command]
pub(crate) fn encode_fragment(mut scene: Scene) -> Result<Fragment, String> {
    scene.validate_fragment()?;
    if !scene.canvas_children().is_empty() {
        scene.canvas_id = Some(uuid::Uuid::new_v4().to_string());
    }
    let doc = Document {
        scene: Arc::new(scene),
        ..Document::new(1920.)
    };
    Ok(Fragment {
        org: doc.scene.outline(""),
        notes: doc.scene.notes_source(),
        layout: Layout::from(&doc).source()?,
        warp: Warp::from(&doc).source()?,
        constraints: Constraints::from(&doc).source()?,
    })
}

#[tauri::command]
pub(crate) fn decode_fragment(files: Fragment) -> Result<Scene, String> {
    let outline = Outline::parse(&files.org, &Scene::default())?.resolve()?;
    let layout: Layout = sexp::decode(&files.layout)?;
    let mut doc = layout.document(&outline)?;
    Warp::read(&files.warp)?.apply(
        &mut doc,
        &outline.copies,
        &Constraints::read(&files.constraints)?,
    )?;
    let mut scene = Arc::unwrap_or_clone(doc.scene);
    scene.load_notes(&files.notes, &outline.copies, &Scene::default())?;
    scene.validate_fragment()?;
    Ok(scene)
}

#[test]
fn detached_text_uses_the_normal_canvas_outline() {
    let id = uuid::Uuid::new_v4().to_string();
    let scene = serde_json::from_value(serde_json::json!({
        "slides": {}, "order": [], "objectOrder": [&id],
        "objects": { &id: { "parent": null, "x": 110., "y": 140., "width": 180., "height": 90.,
                            "content": { "kind": "text", "text": "Hello" } } }
    })).unwrap();
    let files = encode_fragment(scene).unwrap();
    assert!(files.org.contains("Hello"));
    assert!(files.layout.contains(&id));
    let scene = decode_fragment(files).unwrap();
    assert_eq!(scene.object_order, [id]);
    assert!(scene.order.is_empty());
}
