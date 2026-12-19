mod scene;
pub(crate) use scene::storage::Session;
pub(crate) use scene::storage::{assets, clipboard, powerpoint};
mod slide;
mod viewport;

use scene::{Edit, Scene, alignment::Alignment, animation::View};

use crate::momento::Momento;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use viewport::Viewport;

#[derive(Clone, PartialEq)]
pub(crate) struct Document {
    scene: Arc<Scene>,
    viewport: Viewport,
}

impl Document {
    pub fn new(width: f64) -> Self {
        Self {
            viewport: Viewport::new(width),
            scene: Arc::default(),
        }
    }
}

#[derive(Deserialize)]
#[serde(tag = "type", rename_all = "camelCase")]
pub(crate) enum Command {
    Read,
    Reset { width: f64 },
    Commit { viewport: Viewport },
    Edit { edit: Edit },
    Select { id: usize },
    Undo,
    Redo,
}

#[derive(Serialize)]
pub(crate) struct Reply {
    positions: Option<HashMap<String, String>>,
    issue: Option<String>,
    alignment: Option<Alignment>,
    scene: Option<Arc<Scene>>,
    viewport: Viewport,
    tree: Option<Vec<Node>>,
}

#[derive(Clone, Copy, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) enum Change {
    #[default]
    Start,
    SaveTemplate,
    ApplyTemplate,
    Swatches,
    Animate,
    ExternalEdit,
    Pan,
    Zoom,
    Reset,
    AddSlide,
    AddFrame,
    SetLayout,
    EqualizeChildren,
    SetBackground,
    MoveSlide,
    RenameSlide,
    SetNotes,
    AddObject,
    AddCircle,
    AddLine,
    AddSketch,
    AddPath,
    EditArc,
    EditCrop,
    EditTile,
    EditImageShear,
    EditPath,
    AddText,
    EditText,
    SetStyle,
    SetPlacement,
    MoveObject,
    MoveObjects,
    Duplicate,
    Paste,
    JoinPaths,
    Group,
    Ungroup,
    TransformObjects,
    ReorderObjects,
    AlignObjects,
    DistributeObjects,
    ResizeObject,
    DeleteSlide,
    DeleteObject,
    DeleteItems,
}

pub(crate) type History = Momento<Document, Change>;

#[derive(Serialize)]
struct Node {
    change: Change,
    parent: Option<usize>,
    redo: Option<usize>,
    current: bool,
}

// Previews use the same solver without touching the undo tree or disk.
#[tauri::command]
pub(crate) fn preview_layout(
    window: tauri::WebviewWindow,
    edit: Edit,
    view: View,
) -> Result<Scene, &'static str> {
    let mut scene = view.visible(current_scene(&window)?.as_ref())?;
    scene.apply(edit)?;
    scene.inherit_visibility();
    Ok(scene)
}

// Never hold the WebView event loop while saving a large deck.
#[tauri::command(async)]
pub(crate) fn document(
    window: tauri::WebviewWindow,
    command: Command,
    include_tree: bool,
    view: Option<View>,
) -> Result<Reply, &'static str> {
    let state = crate::workspace::session(&window)?;
    let mut session = state.lock().map_err(|_| "history_unavailable")?;
    let read = session.refresh() || matches!(command, Command::Read) || session.issue.is_some();
    let history = &session.history;
    let previous = Arc::clone(&history.current().scene);
    if session.issue.is_none() && !matches!(command, Command::Read) {
        let view = view.unwrap_or_else(|| View {
            positions: session.positions.clone(),
            ..Default::default()
        });
        command.apply_at(&mut session.history, &view)?;
        session.refresh();
    }
    let history = &session.history;
    let viewport = history.current().viewport;
    let current = &history.current().scene;
    let scene = (read || !Arc::ptr_eq(&previous, current)).then(|| Arc::clone(current));
    let tree = include_tree.then(|| {
        history
            .tree()
            .map(|(parent, redo, current, change)| Node {
                change: *change,
                parent,
                redo,
                current,
            })
            .collect()
    });
    let issue = session.issue.clone();
    let positions = read.then(|| session.positions.clone());
    drop(session);
    Ok(Reply {
        positions,
        issue,
        alignment: scene
            .as_deref()
            .map(|current| Alignment::new(current, (!read).then_some(previous.as_ref()))),
        viewport,
        tree,
        scene,
    })
}

impl Command {
    #[cfg(test)]
    pub(crate) fn apply(self, history: &mut History) -> Result<Viewport, &'static str> {
        self.apply_at(history, &View::default())
    }
    fn apply_at(self, history: &mut History, view: &View) -> Result<Viewport, &'static str> {
        match self {
            Command::Read => {}
            Command::Reset { width } => {
                if !width.is_finite() || width <= 0. {
                    return Err("invalid_window_width");
                }
                history.edit(Change::Reset, |doc| doc.viewport = Viewport::new(width));
            }
            Command::Commit { viewport } => {
                if !viewport.valid() {
                    return Err("invalid_viewport");
                }
                let label = if viewport.zoom != history.current().viewport.zoom {
                    Change::Zoom
                } else {
                    Change::Pan
                };
                history.edit(label, |doc| doc.viewport = viewport);
            }
            Command::Edit { edit } => {
                let mut scene = Arc::clone(&history.current().scene);
                let label = Arc::make_mut(&mut scene).edit_visible(edit, view)?;
                history.edit(label, |doc| doc.scene = scene);
            }
            Command::Select { id } => {
                if !history.select(id) {
                    return Err("unknown_moment");
                }
            }
            Command::Undo => history.undo(),
            Command::Redo => history.redo(),
        }
        Ok(history.current().viewport)
    }
}

fn current_scene(window: &tauri::WebviewWindow) -> Result<Arc<Scene>, &'static str> {
    let state = crate::workspace::session(window)?;
    let session = state.lock().map_err(|_| "history_unavailable")?;
    Ok(Arc::clone(&session.history.current().scene))
}

#[tauri::command]
pub(crate) fn remember_playheads(
    window: tauri::WebviewWindow,
    positions: HashMap<String, String>,
) -> Result<(), String> {
    crate::workspace::session(&window)?
        .lock()
        .map_err(|_| "history_unavailable")?
        .remember(positions)
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub(crate) fn evaluate_animation(
    window: tauri::WebviewWindow,
    owner: String,
    index: usize,
    progress: f64,
    positions: Option<HashMap<String, String>>,
) -> Result<Scene, &'static str> {
    let scene = current_scene(&window)?;
    scene.evaluate_at(&owner, index, progress, &positions.unwrap_or_default())
}

#[tauri::command]
pub(crate) fn animation_scope(
    window: tauri::WebviewWindow,
    viewport: Viewport,
    width: f64,
    height: f64,
) -> Result<Option<String>, &'static str> {
    if !viewport.valid() || !width.is_finite() || !height.is_finite() {
        return Err("invalid_viewport");
    }
    let scene = current_scene(&window)?;
    Ok(scene.visible_slide(viewport, width, height))
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn viewport_round_trip_and_invalid_input() {
        let mut history = History::new(Document::new(800.));
        let start = Command::Read.apply(&mut history).unwrap();
        assert_eq!(start.zoom * slide::Slide::WIDTH, 640.);
        Command::Reset { width: 1440. }.apply(&mut history).unwrap();
        assert_eq!(history.current().viewport.zoom * slide::Slide::WIDTH, 1152.);
        history.undo();
        let moved = json!({"x": -20.0, "y": 80.0, "zoom": 1.5});
        let commit: Command = serde_json::from_value(json!({
            "type": "commit", "viewport": moved
        }))
        .unwrap();
        let saved = commit.apply(&mut history).unwrap();
        assert_eq!(serde_json::to_value(saved).unwrap(), moved);
        assert_eq!(Command::Undo.apply(&mut history), Ok(start));
        let invalid: Command = serde_json::from_value(json!({
            "type": "commit", "viewport": {"x": 0, "y": 0, "zoom": 0}
        }))
        .unwrap();
        assert!(invalid.apply(&mut history).is_err());
        assert_eq!(Command::Redo.apply(&mut history), Ok(saved));
    }
}
