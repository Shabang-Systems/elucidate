use tauri::{Manager, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

#[tauri::command(async)]
pub fn presenter_window(window: WebviewWindow, open: bool, title: String) -> Result<(), String> {
    let app = window.app_handle();
    let label = format!("presenter-{}", window.label());
    if let Some(view) = app.get_webview_window(&label) {
        return if open {
            view.set_focus()
        } else {
            view.destroy()
        }
        .map_err(|e| e.to_string());
    }
    if !open {
        return Ok(());
    }
    crate::workspace::session(&window)?;
    let audience = window.current_monitor().map_err(|e| e.to_string())?;
    let other = window
        .available_monitors()
        .map_err(|e| e.to_string())?
        .into_iter()
        .find(|m| {
            audience
                .as_ref()
                .is_some_and(|a| a.position() != m.position())
        });
    let view =
        WebviewWindowBuilder::new(app, label, WebviewUrl::App("index.html#/presenter".into()))
            .title(title)
            .inner_size(720., 540.)
            .min_inner_size(420., 320.)
            .visible(false)
            .build()
            .map_err(|e| e.to_string())?;
    if let Some(monitor) = other {
        let mut position = *monitor.position();
        position.x += 36;
        position.y += 60;
        let _ = view.set_position(position);
    }
    view.show().map_err(|e| e.to_string())?;
    window.set_focus().map_err(|e| e.to_string())
}
