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
    let context = tauri::generate_context!();
    if std::env::args_os().nth(1).as_deref() == Some(std::ffi::OsStr::new("--elucidator")) {
        if let Err(error) = document::cli::run(context) {
            eprintln!("{error}");
            std::process::exit(1);
        }
        return;
    }
    // Finder can send documents before Tauri creates the first window.
    #[cfg(target_os = "macos")]
    let mut pending = Vec::new();
    tauri::Builder::default()
        .manage(export::Exports::default())
        .manage(workspace::Workspace::default())
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::DragDrop(tauri::DragDropEvent::Drop { paths, position }) =
                event
                && !window.label().starts_with("presenter-")
                && let Some(view) = window.app_handle().get_webview_window(window.label())
            {
                window
                    .state::<workspace::Workspace>()
                    .drop_files(view, paths, *position);
            }
            // Create Home before Tauri sees the last window disappear. A
            // presenter belongs to its deck and closes with it below.
            if matches!(event, tauri::WindowEvent::CloseRequested { .. })
                && !window.label().starts_with("presenter-")
                && let Some(view) = window.app_handle().get_webview_window(window.label())
                && workspace::session(&view).is_ok()
            {
                let app = window.app_handle();
                let mut others = app.webview_windows().into_values().filter(|other| {
                    other.label() != window.label() && !other.label().starts_with("presenter-")
                });
                if let Some(home) = others.next() {
                    if others.next().is_none() && workspace::session(&home).is_err() {
                        let _ = home.unminimize();
                        let _ = home.set_focus();
                    }
                } else if let Err(error) = workspace::new_window(app.clone()) {
                    eprintln!("Cannot open Home: {error}");
                }
            }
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
            workspace::drops::read_drop,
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
        .build(context)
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
                workspace::open_documents(window, std::mem::take(&mut pending));
            }
        });
}
