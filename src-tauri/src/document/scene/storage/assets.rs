use super::Session;
use std::{fs, io::Write, path::PathBuf};
use tauri::ipc::{InvokeBody, Request, Response};

const MAX_BYTES: usize = 64 * 1024 * 1024;

pub(crate) fn valid_asset(src: &str, pdf: bool) -> bool {
    let Some(name) = src.strip_prefix("assets/") else {
        return false;
    };
    let Some((stem, ext)) = name.rsplit_once('.') else {
        return false;
    };
    !stem.is_empty()
        && !stem.starts_with('.')
        && name
            .chars()
            .all(|c| c.is_alphanumeric() || "-_. ".contains(c))
        && if pdf {
            ext.eq_ignore_ascii_case("pdf")
        } else {
            matches!(
                ext.to_ascii_lowercase().as_str(),
                "png" | "jpg" | "jpeg" | "webp" | "gif" | "avif" | "bmp"
            )
        }
}

fn extension(bytes: &[u8]) -> Result<&'static str, &'static str> {
    match bytes {
        [137, 80, 78, 71, 13, 10, 26, 10, ..] => Ok("png"),
        [255, 216, 255, ..] => Ok("jpg"),
        _ if bytes.starts_with(b"%PDF-") => Ok("pdf"),
        _ if bytes.starts_with(b"GIF89a") || bytes.starts_with(b"GIF87a") => Ok("gif"),
        _ if bytes.starts_with(b"RIFF") && bytes.get(8..12) == Some(b"WEBP") => Ok("webp"),
        _ if bytes.get(4..12) == Some(b"ftypavif") => Ok("avif"),
        _ if bytes.len() >= 96
            && bytes.get(34..36) == Some(b"LP")
            && bytes.starts_with(&(bytes.len() as u32).to_le_bytes()) =>
        {
            Ok("fntdata")
        }
        _ if bytes.starts_with(b"BM") => Ok("bmp"),
        _ if bytes.len() >= 12
            && (bytes.starts_with(b"OTTO") || bytes.starts_with(&[0, 1, 0, 0])) =>
        {
            Ok("fntdata")
        }
        _ => Err("invalid_asset"),
    }
}

impl Session {
    pub(super) fn assets_dir(&self) -> Result<PathBuf, &'static str> {
        let dir = self.root.join("assets");
        if dir.is_symlink() {
            return Err("invalid_asset_directory");
        }
        Ok(dir)
    }
}

#[tauri::command]
pub(crate) fn save_asset(
    window: tauri::WebviewWindow,
    request: Request<'_>,
) -> Result<String, &'static str> {
    let InvokeBody::Raw(bytes) = request.body() else {
        return Err("invalid_asset");
    };
    if bytes.len() > MAX_BYTES {
        return Err("asset_size");
    }
    let name = format!("{}.{}", uuid::Uuid::new_v4(), extension(bytes)?);
    let dir = crate::workspace::session(&window)?
        .lock()
        .map_err(|_| "session")?
        .assets_dir()?;
    fs::create_dir_all(&dir).map_err(|_| "asset_directory")?;
    let path = dir.join(&name);
    let mut file = fs::File::create_new(&path).map_err(|_| "asset_create")?;
    if file.write_all(bytes).is_err() {
        drop(file);
        let _ = fs::remove_file(path);
        return Err("asset_write");
    }
    Ok(format!("assets/{name}"))
}

#[tauri::command]
pub(crate) fn read_asset(
    window: tauri::WebviewWindow,
    src: String,
) -> Result<Response, &'static str> {
    let dir = crate::workspace::session(&window)?
        .lock()
        .map_err(|_| "session")?
        .assets_dir()?;
    read_bytes(dir, &src).map(Response::new)
}

pub(super) fn read_bytes(dir: PathBuf, src: &str) -> Result<Vec<u8>, &'static str> {
    let pdf = valid_asset(src, true);
    let font = src
        .strip_prefix("assets/")
        .and_then(|name| name.rsplit_once('.'))
        .is_some_and(|(stem, ext)| {
            ext.eq_ignore_ascii_case("fntdata")
                && !stem.is_empty()
                && stem
                    .bytes()
                    .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_'))
        });
    if !pdf && !font && !valid_asset(src, false) {
        return Err("invalid_asset");
    }
    let path = dir.join(&src["assets/".len()..]);
    let (bytes, kind) = read_media(&path)?;
    if (kind == "pdf") != pdf || (kind == "fntdata") != font {
        return Err("invalid_asset");
    }
    Ok(bytes)
}

pub(crate) fn read_media(path: &std::path::Path) -> Result<(Vec<u8>, &'static str), &'static str> {
    let info = fs::symlink_metadata(path).map_err(|_| "asset_missing")?;
    if !info.is_file() || info.len() > MAX_BYTES as u64 {
        return Err("invalid_asset");
    }
    let bytes = fs::read(path).map_err(|_| "asset_read")?;
    let kind = if path
        .extension()
        .is_some_and(|ext| ext.eq_ignore_ascii_case("svg"))
    {
        // The source editor and dropped files share the same XML parser.
        std::str::from_utf8(&bytes).map_err(|_| "invalid_asset")?;
        "svg"
    } else {
        extension(&bytes)?
    };
    Ok((bytes, kind))
}

#[test]
fn font_headers_are_distinct_from_image_and_pdf_assets() {
    // An EOT length can start with the same two bytes as a bitmap.
    let mut data = vec![0; 0x4d42];
    data[..2].copy_from_slice(b"BM");
    data[34..36].copy_from_slice(b"LP");
    assert_eq!(extension(&data), Ok("fntdata"));
    assert_eq!(extension(&data[0..96]), Ok("bmp"));
    assert_eq!(extension(b"OTTO12345678"), Ok("fntdata"));
    assert_eq!(extension(b"OTTO"), Err("invalid_asset"));
    for pdf in [false, true] {
        assert!(!valid_asset("assets/sample.fntdata", pdf));
    }
}
