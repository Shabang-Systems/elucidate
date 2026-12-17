use std::{fs, io::Write, path::PathBuf};
use tauri::ipc::{InvokeBody, Request, Response};

// Keep the original OOXML parts alongside their mapping. Only the first slide
// of this window's deck can identify a whole-document source.
fn source(window: &tauri::WebviewWindow) -> Result<PathBuf, &'static str> {
    let deck = crate::workspace::session(window)?;
    let session = deck.lock().map_err(|_| "session")?;
    let first = session
        .history
        .current()
        .scene
        .order
        .first()
        .ok_or("no_slide")?;
    let key = uuid::Uuid::try_parse(first).map_err(|_| "invalid_slide")?;
    let dir = session.assets_dir()?;
    Ok(dir.join(format!("{key}.pptx")))
}

#[tauri::command(async)]
pub(crate) fn archive_presentation(
    window: tauri::WebviewWindow,
    request: Request<'_>,
) -> Result<(), &'static str> {
    let InvokeBody::Raw(payload) = request.body() else {
        return Err("source_bytes");
    };
    let (header, body) = payload.split_at_checked(4).ok_or("source_header")?;
    let length = u32::from_le_bytes(header.try_into().unwrap()) as usize;
    let (metadata, bytes) = body.split_at_checked(length).ok_or("source_bytes")?;
    if !bytes.starts_with(b"PK\x03\x04")
        || length > 32 * 1024 * 1024
        || bytes.len() > 256 * 1024 * 1024
    {
        return Err("source_size");
    }
    let path = source(&window)?;
    fs::create_dir_all(path.parent().unwrap()).map_err(|_| "asset_directory")?;
    let mut original = fs::File::create_new(&path).map_err(|_| "asset_create")?;
    let index = path.with_extension("json");
    let result = original
        .write_all(bytes)
        .and_then(|_| fs::File::create_new(index)?.write_all(metadata));
    if result.is_err() {
        drop(original);
        let _ = fs::remove_file(path);
        return Err("asset_write");
    }
    Ok(())
}

#[tauri::command(async)]
pub(crate) fn presentation_source(
    window: tauri::WebviewWindow,
    metadata: bool,
) -> Result<Response, &'static str> {
    let mut path = source(&window)?;
    if metadata {
        path.set_extension("json");
    }
    if !path.try_exists().map_err(|_| "asset_read")? {
        return Ok(Response::new(Vec::new()));
    }
    let info = fs::symlink_metadata(&path).map_err(|_| "asset_read")?;
    if !info.is_file() || info.len() > (if metadata { 32 } else { 256 }) * 1024 * 1024 {
        return Err("source_size");
    }
    Ok(Response::new(fs::read(path).map_err(|_| "asset_read")?))
}
