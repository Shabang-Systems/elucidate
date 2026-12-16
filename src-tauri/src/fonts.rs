#[tauri::command]
pub(crate) fn font_families() -> Result<Vec<String>, &'static str> {
    #[cfg(target_os = "macos")]
    let mut names: Vec<String> = {
        let main = objc2::MainThreadMarker::new().ok_or("font_thread")?;
        objc2_app_kit::NSFontManager::sharedFontManager(main)
            .availableFontFamilies()
            .iter()
            .map(|name| name.to_string())
            .collect()
    };

    #[cfg(target_os = "windows")]
    let mut names: Vec<String> = {
        use windows_sys::Win32::Graphics::Gdi::*;
        unsafe extern "system" fn collect(
            font: *const LOGFONTW,
            _: *const TEXTMETRICW,
            _: u32,
            context: isize,
        ) -> i32 {
            // GDI invokes this synchronously while the collection is borrowed below.
            let names = unsafe { &mut *(context as *mut Vec<String>) };
            let face = unsafe { &(*font).lfFaceName };
            let end = face.iter().position(|&c| c == 0).unwrap_or(face.len());
            let name = String::from_utf16_lossy(&face[..end]);
            if !name.starts_with('@') {
                names.push(name);
            }
            1
        }
        let mut result = Vec::<String>::new();
        unsafe {
            let dc = GetDC(std::ptr::null_mut());
            if dc.is_null() {
                return Err("font_device");
            }
            let mut query = LOGFONTW::default();
            query.lfCharSet = DEFAULT_CHARSET;
            EnumFontFamiliesExW(
                dc,
                &mut query,
                Some(collect),
                &mut result as *mut _ as isize,
                0,
            );
            ReleaseDC(std::ptr::null_mut(), dc);
        }
        result
    };

    #[cfg(not(any(target_os = "macos", target_os = "windows")))]
    let mut names: Vec<String> = {
        let output = std::process::Command::new("fc-list")
            .arg("--format=%{family[0]}\\n")
            .output()
            .map_err(|_| "font_list")?;
        String::from_utf8_lossy(&output.stdout)
            .lines()
            .map(str::to_owned)
            .collect()
    };
    names.retain(|name| !name.is_empty());
    names.sort_unstable_by_key(|s| s.to_lowercase());
    names.dedup();
    Ok(names)
}
