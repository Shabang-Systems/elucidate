mod arguments;
mod render;
mod selection;

use super::{Scene, Session, assets};
use arguments::Arguments;
use selection::Selection;
use serde_json::{Value, json};
use std::{collections::BTreeSet, path::PathBuf};

impl Session {
    fn inspect(root: PathBuf) -> Result<Self, String> {
        for name in ["slides.org", "layout.lisp"] {
            let path = root.join(name);
            if !path.is_file() {
                return Err(format!("Missing file: {}", path.display()));
            }
        }
        let mut session = Self::new(root, 1920.);
        session.sync(false)?;
        Ok(session)
    }
}

// Sparse changes and templates reference the same files as base objects.
// Restrict the walk to asset fields so arbitrary slide text stays literal.
fn collect_assets<'a>(value: &'a Value, paths: &mut BTreeSet<&'a str>) {
    match value {
        Value::Array(items) => {
            for item in items {
                collect_assets(item, paths);
            }
        }
        Value::Object(fields) => {
            for (key, item) in fields {
                match (key.as_str(), item.as_str()) {
                    ("pdf" | "src", Some(src)) if src.starts_with("assets/") => {
                        paths.insert(src);
                    }
                    ("font" | "bulletFont", Some(font)) => {
                        if let Some((source, _)) = font.split_once('#')
                            && let Some(("font" | "pdf", files)) = source.split_once(':')
                        {
                            paths.extend(
                                files.split(',').filter(|file| file.starts_with("assets/")),
                            );
                        }
                    }
                    _ => collect_assets(item, paths),
                }
            }
        }
        _ => {}
    }
}

pub(crate) fn run(context: tauri::Context<tauri::Wry>) -> Result<(), String> {
    let Some(args) = Arguments::parse(std::env::args_os().skip(2))? else {
        return Ok(());
    };
    let root = args.root;
    let session = Session::inspect(root)?;
    let scene = &session.history.current().scene;
    match args.command.as_str() {
        "validate" => {
            let data = serde_json::to_value(scene).map_err(|e| e.to_string())?;
            let mut paths = BTreeSet::new();
            collect_assets(&data, &mut paths);
            for src in paths {
                assets::read_bytes(session.assets_dir()?, src)
                    .map_err(|e| format!("{src}: {e}"))?;
            }
            println!("OK");
        }
        "status" if args.selection.is_empty() => println!("{}", scene.inventory()),
        _ => {
            let selected = Selection::resolve(scene, &args.selection)?;
            if args.command == "status" {
                if selected.end.is_some() {
                    return Err("Select a single build for status".into());
                }
                println!("{}", selected.status(scene)?);
            } else {
                render::run(
                    context,
                    scene.clone(),
                    session.assets_dir()?,
                    selected,
                    args.output,
                    args.fps,
                )?;
            }
        }
    }
    Ok(())
}

impl Scene {
    fn inventory(&self) -> Value {
        let slides: Vec<_> = self
            .order
            .iter()
            .enumerate()
            .map(|(i, id)| {
                let slide = &self.slides[id];
                let builds = self
                    .animation
                    .sequences
                    .get(id)
                    .map_or(&[][..], Vec::as_slice);
                json!({"number": i+1, "id":id, "name":slide.name,"width":slide.width,
                "height":slide.height, "lastBuild":builds.len(),"builds":builds})
            })
            .collect();
        json!({"slides": slides, "links":self.animation.slide_links})
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;
    use uuid::Uuid;

    #[test]
    fn inspection_leaves_source_and_playheads_untouched() {
        let root = std::env::temp_dir().join(format!("{}.elucidation", Uuid::new_v4()));
        assert!(Session::inspect(root.clone()).is_err());
        assert!(!root.exists());
        Session::open(root.clone(), 800.);
        let source = "* A\n** Text\nHi\n** Keyframe: Lift :click:\n* B\n* B\n";
        fs::write(root.join("slides.org"), source).unwrap();
        let before = super::super::Files::stamp(&root).unwrap();
        let session = Session::inspect(root.clone()).unwrap();
        let scene = &session.history.current().scene;
        let inventory = scene.inventory();
        assert_eq!(inventory["slides"][0]["lastBuild"], 1);
        assert!(Selection::resolve(scene, &["B".into()]).is_err());
        assert!(Selection::resolve(scene, &["0".into()]).is_err());
        assert!(Selection::resolve(scene, &["1".into(), "1..0".into()]).is_err());
        assert!(Selection::resolve(scene, &["A".into(), "2".into()]).is_err());
        let selected = Selection::resolve(scene, &["1".into(), "last".into()]).unwrap();
        let by_id = Selection::resolve(
            scene,
            &[
                scene.order[0].clone(),
                scene.animation.sequences[&scene.order[0]][0].id.clone(),
            ],
        )
        .unwrap();
        assert_eq!(
            selected.status(scene).unwrap(),
            by_id.status(scene).unwrap()
        );
        assert_eq!(
            selected.status(scene).unwrap()["objects"][0]["content"]["text"],
            "Hi"
        );
        assert_eq!(super::super::Files::stamp(&root).unwrap(), before);
        assert_eq!(fs::read_to_string(root.join("slides.org")).unwrap(), source);
        assert!(!root.join("playheads.json").exists());
        assert!(!root.join("AGENTS.md").exists());
        fs::write(root.join("layout.lisp"), ":version 2").unwrap();
        assert!(
            Session::inspect(root.clone())
                .err()
                .unwrap()
                .starts_with("layout.lisp:1:1:")
        );
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn sparse_media_and_fonts_are_checked_but_plain_text_is_ignored() {
        let data = json!({"text":"assets/not-an-image.png","changes":{"item":{"content":{"src":"assets/img.png"}}},
            "font":"font:assets/a.fntdata,,,assets/b.fntdata#Example", "bulletFont":"pdf:assets/p.pdf#abc"});
        let mut paths = BTreeSet::new();
        collect_assets(&data, &mut paths);
        assert_eq!(
            paths,
            BTreeSet::from([
                "assets/img.png",
                "assets/a.fntdata",
                "assets/b.fntdata",
                "assets/p.pdf"
            ])
        );
    }
}
