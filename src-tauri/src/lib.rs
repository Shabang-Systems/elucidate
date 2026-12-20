#[cfg(target_os = "macos")]
mod clipboard;
#[cfg(target_os = "macos")]
mod color_panel;
mod document;
mod export;
mod fonts;
mod haptics;
mod momento;
mod player;
mod workspace;

use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // Finder can send documents before Tauri creates the first window.
    #[cfg(target_os = "macos")]
    let mut pending = Vec::new();
    tauri::Builder::default()
        .manage(export::Exports::default())
        .manage(workspace::Workspace::default())
        .on_window_event(|window, event| {
            if matches!(event, tauri::WindowEvent::Destroyed) {
                if let Some(view) = window
                    .app_handle()
                    .get_webview_window(&format!("presenter-{}", window.label()))
                {
                    let _ = view.destroy();
                }
                window.state::<export::Exports>().take(window.label());
                window.state::<workspace::Workspace>().close(window.label());
            }
        })
        .setup(|app| {
            workspace::Workspace::watch(app.handle().clone());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            #[cfg(target_os = "macos")]
            clipboard::read_clipboard,
            #[cfg(target_os = "macos")]
            clipboard::write_clipboard,
            #[cfg(target_os = "macos")]
            clipboard::edit_clipboard,
            #[cfg(target_os = "macos")]
            color_panel::color_panel,
            export::choose_export,
            export::write_export,
            player::presenter_window,
            workspace::new_window,
            workspace::open_manual,
            workspace::deck_path,
            workspace::recent_decks,
            workspace::choose_decks,
            workspace::choose_import,
            document::powerpoint::archive_presentation,
            document::powerpoint::presentation_source,
            document::assets::save_asset,
            document::assets::read_asset,
            document::clipboard::encode_fragment,
            document::clipboard::decode_fragment,
            document::document,
            document::preview_layout,
            document::evaluate_animation,
            document::remember_playheads,
            document::animation_scope,
            fonts::font_families,
            haptics::alignment_feedback
        ])
        .plugin(tauri_plugin_opener::init())
        .build(tauri::generate_context!())
        .expect("error while building tauri application")
        .run(move |_app, _event| {
            #[cfg(target_os = "macos")]
            {
                match _event {
                    tauri::RunEvent::Opened { urls } => {
                        pending.extend(urls.iter().filter_map(|url| url.to_file_path().ok()));
                    }
                    tauri::RunEvent::Ready => {}
                    _ => return,
                }
                if pending.is_empty() {
                    return;
                }
                let windows = _app.webview_windows();
                let Some(window) = windows
                    .get("main")
                    .or_else(|| {
                        windows
                            .values()
                            .find(|w| !w.label().starts_with("presenter-"))
                    })
                    .cloned()
                else {
                    return;
                };
                let paths = std::mem::take(&mut pending);
                tauri::async_runtime::spawn_blocking(move || {
                    if let Err(error) = workspace::open_decks(&window, paths, false) {
                        use tauri::Emitter;
                        let _ = window.emit("deck-open-failed", error);
                    }
                });
            }
        });
}
