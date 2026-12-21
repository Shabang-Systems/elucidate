pub mod drops;
use crate::document::Session;
use std::{
    collections::HashMap,
    fs,
    path::{Path, PathBuf},
    sync::{Arc, Mutex},
};
use tauri::{AppHandle, Emitter, Manager, WebviewWindow, WebviewWindowBuilder};
use uuid::Uuid;

type Deck = Arc<Mutex<Session>>;

#[derive(Default)]
pub struct Workspace {
    windows: Mutex<HashMap<String, (PathBuf, Deck)>>,
    drops: Mutex<drops::Drops>,
}

pub fn session(window: &WebviewWindow) -> Result<Deck, &'static str> {
    window
        .state::<Workspace>()
        .windows
        .lock()
        .map_err(|_| "workspace")?
        .get(
            window
                .label()
                .strip_prefix("presenter-")
                .unwrap_or(window.label()),
        )
        .map(|(_, deck)| deck.clone())
        .ok_or("no_document")
}

impl Workspace {
    pub fn close(&self, label: &str) {
        if let Ok(mut windows) = self.windows.lock() {
            windows.remove(label);
        }
        if let Ok(mut drops) = self.drops.lock() {
            drops.clear(label);
        }
    }

    pub fn drop_files(
        &self,
        window: WebviewWindow,
        paths: &[PathBuf],
        position: tauri::PhysicalPosition<f64>,
    ) {
        let decks = drops::presentations(paths);
        if !decks.is_empty() {
            open_documents(window, decks);
        } else if !paths.is_empty() && session(&window).is_ok() {
            // Wry supplies Cocoa points and GTK widget coordinates. Windows
            // reports physical pixels relative to the webview.
            #[cfg(target_os = "windows")]
            let position = position.to_logical::<f64>(window.scale_factor().unwrap_or(1.0));
            let Ok(mut drops) = self.drops.lock() else {
                return;
            };
            let files = drops.register(window.label(), paths);
            drop(drops);
            let event = drops::MediaDrop {
                files,
                x: position.x,
                y: position.y,
            };
            let _ = window.emit_to(window.label(), "media-dropped", event);
        }
    }

    pub fn watch(app: AppHandle) {
        std::thread::spawn(move || {
            loop {
                std::thread::sleep(std::time::Duration::from_millis(250));
                let state = app.state::<Workspace>();
                let Ok(windows) = state.windows.lock() else {
                    continue;
                };
                let open: Vec<_> = windows
                    .iter()
                    .map(|(id, (_, deck))| (id.clone(), deck.clone()))
                    .collect();
                drop(windows);
                for (id, deck) in open {
                    if deck.try_lock().is_ok_and(|mut session| session.refresh()) {
                        let _ = app.emit_to(id, "document-changed", ());
                    }
                }
            }
        });
    }
}

fn recent_file(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir.join("recent.json"))
}

#[tauri::command]
pub fn recent_decks(app: AppHandle) -> Vec<PathBuf> {
    let mut paths: Vec<PathBuf> = recent_file(&app)
        .ok()
        .and_then(|p| fs::read(p).ok())
        .and_then(|bytes| serde_json::from_slice(&bytes).ok())
        .unwrap_or_default();
    paths.retain(|path| path.join("slides.org").is_file());
    paths
}

#[tauri::command]
pub fn deck_path(window: WebviewWindow) -> Option<PathBuf> {
    window
        .state::<Workspace>()
        .windows
        .lock()
        .ok()?
        .get(
            window
                .label()
                .strip_prefix("presenter-")
                .unwrap_or(window.label()),
        )
        .map(|(path, _)| path.clone())
}

#[tauri::command(async)]
pub fn open_manual(app: AppHandle, shortcuts: bool) -> Result<(), String> {
    let page = if shortcuts {
        "usage/shortcuts.html"
    } else {
        "manual.html"
    };
    let root = app.path().resource_dir().map_err(|e| e.to_string())?;
    let path = root.join("manual").join(page);
    if !path.is_file() {
        return Err("missing_manual".into());
    }
    tauri_plugin_opener::open_path(path, None::<&str>).map_err(|e| e.to_string())
}

#[tauri::command(async)]
pub fn new_window(app: AppHandle) -> Result<(), String> {
    build_window(&app, Uuid::new_v4().to_string(), None).map(|_| ())
}

pub fn build_window(
    app: &AppHandle,
    id: String,
    path: Option<&Path>,
) -> Result<WebviewWindow, String> {
    let mut config = app.config().app.windows[0].clone();
    config.label = id;
    if let Some(name) = path.and_then(Path::file_name) {
        config.title = name.to_string_lossy().into_owned();
    }
    WebviewWindowBuilder::from_config(app, &config)
        .and_then(|builder| builder.build())
        .map_err(|e| e.to_string())
}

#[tauri::command(async)]
pub fn choose_decks(
    window: WebviewWindow,
    create: bool,
    recent: Option<PathBuf>,
) -> Result<(), String> {
    let app = window.app_handle();
    let dialog = rfd::FileDialog::new().add_filter("Elucidate", &["elucidation"]);
    let selection = if let Some(path) = recent {
        if create || !recent_decks(app.clone()).contains(&path) {
            return Err("unknown_recent".into());
        }
        vec![path]
    } else if create {
        let Some(mut path) = dialog.save_file() else {
            return Ok(());
        };
        if path.extension().is_none_or(|e| e != "elucidation") {
            path.as_mut_os_string().push(".elucidation");
        }
        fs::create_dir(&path).map_err(|e| e.to_string())?;
        vec![path]
    } else {
        // Finder presents a deck as one document. Other platforms expose its directory.
        #[cfg(target_os = "macos")]
        let paths = dialog.pick_files();
        #[cfg(not(target_os = "macos"))]
        let paths = dialog.pick_folders();
        paths.unwrap_or_default()
    };
    open_decks(&window, selection, create)
}

pub fn open_documents(window: WebviewWindow, paths: Vec<PathBuf>) {
    tauri::async_runtime::spawn_blocking(move || {
        if let Err(error) = open_decks(&window, paths, false) {
            let _ = window.emit_to(window.label(), "deck-open-failed", error);
        }
    });
}

fn open_decks(window: &WebviewWindow, selection: Vec<PathBuf>, create: bool) -> Result<(), String> {
    let app = window.app_handle();
    let mut paths = recent_decks(app.clone());
    let width = window
        .inner_size()
        .map_err(|e| e.to_string())?
        .to_logical::<f64>(window.scale_factor().map_err(|e| e.to_string())?)
        .width;
    let state = window.state::<Workspace>();
    for path in selection {
        let path = path.canonicalize().map_err(|e| e.to_string())?;
        if !create && !(path.join("slides.org").is_file() && path.join("layout.lisp").is_file()) {
            return Err("invalid_deck".into());
        }
        let mut windows = state.windows.lock().map_err(|_| "workspace")?;
        if let Some((label, _)) = windows.iter().find(|(_, (root, _))| root == &path) {
            let label = label.clone();
            drop(windows);
            if let Some(open) = app.get_webview_window(&label) {
                let _ = open.unminimize();
                let _ = open.set_focus();
            }
            continue;
        }
        let picker = !windows.contains_key(window.label());
        let id = if picker {
            window.label().to_string()
        } else {
            Uuid::new_v4().to_string()
        };
        let deck = Session::open(path.clone(), width);
        if let Some(error) = deck.issue {
            return Err(error);
        }
        // Read-only presentations can still be opened without the optional guide.
        if let (Ok(resources), Ok(editor)) = (app.path().resource_dir(), std::env::current_exe()) {
            let _ = deck.guide_agents(&resources, &editor);
        }
        windows.insert(id.clone(), (path.clone(), Arc::new(Mutex::new(deck))));
        drop(windows);
        if picker {
            let _ = window.set_title(&path.file_name().unwrap_or_default().to_string_lossy());
            window
                .emit_to(window.label(), "deck-opened", &path)
                .map_err(|e| e.to_string())?;
        } else if let Err(error) = build_window(app, id.clone(), Some(&path)) {
            state.close(&id);
            return Err(error);
        }
        paths.retain(|p| p != &path);
        paths.insert(0, path);
        paths.truncate(12);
        if let Ok(file) = recent_file(app) {
            let _ = fs::write(file, serde_json::to_vec(&paths).map_err(|e| e.to_string())?);
        }
    }
    Ok(())
}

#[tauri::command(async)]
pub fn choose_import(label: String) -> Result<tauri::ipc::Response, &'static str> {
    let Some(path) = rfd::FileDialog::new()
        .add_filter(label, &["pdf", "pptx"])
        .pick_file()
    else {
        return Ok(tauri::ipc::Response::new(Vec::new()));
    };
    let info = fs::metadata(&path).map_err(|_| "import_read")?;
    if !info.is_file() || !(1..=256 * 1024 * 1024).contains(&info.len()) {
        return Err("import_size");
    }
    let bytes = fs::read(path).map_err(|_| "import_read")?;
    if !bytes.starts_with(b"PK\x03\x04") && !bytes.starts_with(b"%PDF-") {
        return Err("import_format");
    }
    Ok(tauri::ipc::Response::new(bytes))
}
