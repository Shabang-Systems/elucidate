#[cfg(target_os = "macos")]
mod color_panel;
mod document;
mod fonts;
mod haptics;
mod momento;

use document::Session;
use std::sync::Mutex;
use tauri::{Emitter, Manager};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let window = app
                .get_webview_window("main")
                .ok_or("missing_main_window")?;
            let size = window
                .inner_size()?
                .to_logical::<f64>(window.scale_factor()?);
            let root = app.path().home_dir()?.join("Desktop/test.elucidation");
            app.manage(Mutex::new(Session::open(root, size.width)));
            let handle = app.handle().clone();
            std::thread::spawn(move || {
                loop {
                    std::thread::sleep(std::time::Duration::from_millis(250));
                    let state = handle.state::<Mutex<Session>>();
                    let changed = state.try_lock().is_ok_and(|mut session| session.refresh());
                    if changed {
                        let _ = handle.emit("document-changed", ());
                    }
                }
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            #[cfg(target_os = "macos")]
            color_panel::color_panel,
            document::assets::save_asset,
            document::assets::read_asset,
            document::document,
            document::preview_layout,
            document::evaluate_animation,
            document::remember_playheads,
            document::animation_scope,
            fonts::font_families,
            haptics::alignment_feedback
        ])
        .plugin(tauri_plugin_opener::init())
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
