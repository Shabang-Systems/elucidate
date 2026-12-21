use super::Workspace;
use crate::document::assets;
use std::{
    collections::HashMap,
    path::PathBuf,
    time::{Duration, Instant},
};
use tauri::{Manager, WebviewWindow, ipc::Response};
use uuid::Uuid;

#[derive(Clone, serde::Serialize)]
pub struct MediaDrop {
    pub files: Vec<(String, String)>,
    pub x: f64,
    pub y: f64,
}

// The webview gets one-use IDs for this drop, never a command to read arbitrary paths.
#[derive(Default)]
pub(super) struct Drops(HashMap<String, HashMap<String, (PathBuf, Instant)>>);

impl Drops {
    pub fn clear(&mut self, label: &str) {
        self.0.remove(label);
    }

    pub fn register(&mut self, label: &str, paths: &[PathBuf]) -> Vec<(String, String)> {
        // Large PDFs can still be importing when the next drag arrives.
        let pending = self.0.entry(label.into()).or_default();
        let now = Instant::now();
        pending.retain(|_, (_, expires)| *expires > now);
        let expires = now + Duration::from_secs(300);
        paths
            .iter()
            .filter_map(|path| {
                let name = path.file_name()?.to_string_lossy().into_owned();
                let id = Uuid::new_v4().to_string();
                pending.insert(id.clone(), (path.clone(), expires));
                Some((id, name))
            })
            .collect()
    }

    pub fn take(&mut self, label: &str, id: &str) -> Option<PathBuf> {
        let (path, expires) = self.0.get_mut(label)?.remove(id)?;
        (Instant::now() < expires).then_some(path)
    }
}

pub fn presentations(paths: &[PathBuf]) -> Vec<PathBuf> {
    paths
        .iter()
        .filter(|p| {
            p.extension()
                .is_some_and(|ext| ext.eq_ignore_ascii_case("elucidation"))
        })
        .cloned()
        .collect()
}

#[tauri::command(async)]
pub fn read_drop(window: WebviewWindow, id: String) -> Result<Response, &'static str> {
    let path = window
        .state::<Workspace>()
        .drops
        .lock()
        .map_err(|_| "workspace")?
        .take(window.label(), &id)
        .ok_or("unknown_drop")?;
    let (bytes, kind) = assets::read_media(&path)?;
    if kind == "fntdata" {
        return Err("invalid_asset");
    }
    Ok(Response::new(bytes))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn drops_keep_package_paths_and_order() {
        let files = [
            "a b/first.elucidation",
            "second.ELUCIDATION",
            "still.png",
            "not.elucidation.pdf",
        ]
        .map(PathBuf::from);
        assert_eq!(presentations(&files), files[..2]);
        assert!(presentations(&files[2..]).is_empty());
    }

    #[test]
    fn media_access_is_single_use_and_specific_to_the_receiving_window() {
        let mut drops = Drops::default();
        let paths = ["a/demo.png", "b/demo.png"].map(PathBuf::from);
        let files = drops.register("a", &paths);
        assert_eq!(files[0].1, "demo.png");
        assert!(drops.take("b", &files[0].0).is_none());
        assert_eq!(drops.take("a", &files[0].0), Some(paths[0].clone()));
        assert!(drops.take("a", &files[0].0).is_none());
        let next = drops.register("a", &paths[..1]);
        assert_eq!(drops.take("a", &files[1].0), Some(paths[1].clone()));
        drops.clear("a");
        assert!(drops.take("a", &next[0].0).is_none());
    }
}
