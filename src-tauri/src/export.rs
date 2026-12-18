use std::{collections::HashMap, path::PathBuf, sync::Mutex};
use tauri::{State, WebviewWindow};

#[derive(Default)]
pub struct Exports(Mutex<HashMap<String, PathBuf>>);

impl Exports {
    pub fn take(&self, label: &str) -> Option<PathBuf> {
        self.0.lock().ok()?.remove(label)
    }
}

#[cfg_attr(target_os = "macos", tauri::command)]
#[cfg_attr(not(target_os = "macos"), tauri::command(async))]
pub fn choose_export(
    window: WebviewWindow,
    exports: State<'_, Exports>,
    format: String,
    builds: bool,
    label: String,
) -> Result<Option<bool>, String> {
    if !matches!(format.as_str(), "pdf" | "pptx" | "html") {
        return Err("invalid_format".into());
    }
    exports.take(window.label());
    let path = crate::workspace::deck_path(window.clone()).ok_or("no_document")?;
    let name = path.file_stem().unwrap_or_default().to_string_lossy();
    let file = format!("{name}.{format}");
    #[cfg(target_os = "macos")]
    let (target, builds) = {
        use objc2::MainThreadMarker;
        use objc2_app_kit::{
            NSAccessibility, NSModalResponseOK, NSSavePanel, NSStackView, NSSwitch, NSTextField,
            NSView,
        };
        use objc2_foundation::{NSArray, NSEdgeInsets, NSString};
        let main = MainThreadMarker::new().ok_or("panel_thread")?;
        let panel = NSSavePanel::savePanel(main);
        panel.setNameFieldStringValue(&NSString::from_str(&file));
        #[allow(deprecated)]
        panel.setAllowedFileTypes(Some(&NSArray::from_slice(&[&*NSString::from_str(&format)])));
        let toggle = (format != "html").then(|| {
            let title = NSString::from_str(&label);
            let caption = NSTextField::labelWithString(&title, main);
            let toggle = NSSwitch::new(main);
            toggle.setAccessibilityLabel(Some(&title));
            toggle.setState(i64::from(builds) as _);
            let controls = NSArray::<NSView>::from_slice(&[&caption, &toggle]);
            let row = NSStackView::stackViewWithViews(&controls, main);
            row.setSpacing(12.);
            row.setEdgeInsets(NSEdgeInsets {
                top: 8.,
                left: 16.,
                bottom: 8.,
                right: 16.,
            });
            row.setFrameSize(row.fittingSize());
            panel.setAccessoryView(Some(&row));
            toggle
        });
        if panel.runModal() != NSModalResponseOK {
            return Ok(None);
        }
        let url = panel.URL().and_then(|u| u.path()).ok_or("export_path")?;
        (
            PathBuf::from(url.to_string()),
            toggle.is_some_and(|control| control.state() == 1),
        )
    };
    #[cfg(not(target_os = "macos"))]
    let target = {
        let _ = label;
        let Some(path) = rfd::FileDialog::new()
            .set_file_name(file)
            .add_filter(format.to_uppercase(), &[&format])
            .save_file()
        else {
            return Ok(None);
        };
        path
    };
    let mut target = target;
    if !target
        .extension()
        .is_some_and(|e| e.eq_ignore_ascii_case(&format))
    {
        target.as_mut_os_string().push(format!(".{format}"));
        if target.exists() {
            return Err("already_exists".into());
        }
    }
    exports
        .0
        .lock()
        .map_err(|_| "export_lock")?
        .insert(window.label().into(), target);
    Ok(Some(builds))
}

#[tauri::command(async)]
pub fn write_export(
    window: WebviewWindow,
    exports: State<'_, Exports>,
    request: tauri::ipc::Request<'_>,
) -> Result<(), String> {
    let target = exports.take(window.label()).ok_or("no_destination")?;
    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else {
        return Err("invalid_export".into());
    };
    let temp = target.with_file_name(format!(".{}.tmp", uuid::Uuid::new_v4()));
    let result = std::fs::write(&temp, bytes).and_then(|_| std::fs::rename(&temp, target));
    if result.is_err() {
        let _ = std::fs::remove_file(temp);
    }
    result.map_err(|e| e.to_string())
}
