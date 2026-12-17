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
            color_panel::color_panel,
            export::choose_export,
            export::write_export,
            player::presenter_window,
            workspace::new_window,
            workspace::deck_path,
            workspace::recent_decks,
            workspace::choose_decks,
            workspace::choose_import,
            document::powerpoint::archive_presentation,
            document::powerpoint::presentation_source,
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
