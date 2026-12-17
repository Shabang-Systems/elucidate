use objc2::runtime::ProtocolObject;
use objc2_app_kit::{NSPasteboard, NSPasteboardItem, NSPasteboardWriting};
use objc2_foundation::{NSArray, NSData, NSString, ns_string};
use tauri::ipc::{InvokeBody, Request, Response};

// Each field crosses IPC as a little-endian u32 byte count followed by its raw
// bytes. The native pasteboard stores ordinary representations, never this frame.
fn formats() -> [&'static NSString; 4] {
    [
        ns_string!("io.shabang.elucidate.selection"),
        ns_string!("public.utf8-plain-text"),
        ns_string!("public.png"),
        ns_string!("public.html"),
    ]
}

fn write(board: &NSPasteboard, mut packet: &[u8]) -> Result<(), &'static str> {
    let item = NSPasteboardItem::new();
    for format in formats() {
        let (header, rest) = packet.split_at_checked(4).ok_or("clipboard_header")?;
        let size = u32::from_le_bytes(header.try_into().unwrap()) as usize;
        let (bytes, tail) = rest.split_at_checked(size).ok_or("clipboard_data")?;
        packet = tail;
        if size != 0 && !item.setData_forType(&NSData::with_bytes(bytes), format) {
            return Err("clipboard_data");
        }
    }
    if !packet.is_empty() {
        return Err("clipboard_data");
    }
    let writer = ProtocolObject::<dyn NSPasteboardWriting>::from_ref(&*item);
    board.clearContents();
    board
        .writeObjects(&NSArray::from_slice(&[writer]))
        .then_some(())
        .ok_or("clipboard_write")
}

fn read(board: &NSPasteboard) -> Result<Vec<u8>, &'static str> {
    let mut packet = Vec::new();
    let item = board
        .pasteboardItems()
        .and_then(|items| items.firstObject());
    for format in formats() {
        let data = item.as_ref().and_then(|item| item.dataForType(format));
        let bytes = data.map(|data| data.to_vec()).unwrap_or_default();
        let size = u32::try_from(bytes.len()).map_err(|_| "clipboard_size")?;
        packet.extend(size.to_le_bytes());
        packet.extend(bytes);
    }
    Ok(packet)
}

#[tauri::command]
pub(crate) fn write_clipboard(request: Request<'_>) -> Result<(), &'static str> {
    let InvokeBody::Raw(packet) = request.body() else {
        return Err("clipboard_data");
    };
    write(&NSPasteboard::generalPasteboard(), packet)
}

#[tauri::command]
pub(crate) fn read_clipboard() -> Result<Response, &'static str> {
    read(&NSPasteboard::generalPasteboard()).map(Response::new)
}

// Give the first responder its real AppKit command when a text field owns focus.
#[tauri::command]
pub(crate) fn edit_clipboard(command: &str) -> Result<(), &'static str> {
    use objc2::{MainThreadMarker, sel};
    use objc2_app_kit::NSApplication;
    let action = match command {
        "cut" => sel!(cut:),
        "copy" => sel!(copy:),
        "paste" => sel!(paste:),
        _ => return Err("clipboard_command"),
    };
    let main = MainThreadMarker::new().ok_or("clipboard_thread")?;
    // These standard edit selectors take a single nullable sender.
    unsafe { NSApplication::sharedApplication(main).sendAction_to_from(action, None, None) };
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn multiple_formats_on_a_private_board() {
        let board = NSPasteboard::pasteboardWithUniqueName();
        let text = "Déjà vu 🦜";
        let png = include_bytes!("../icons/32x32.png");
        let mut packet = Vec::new();
        for bytes in [b"{}".as_slice(), text.as_bytes(), png, b"<b>Hello</b>"] {
            packet.extend((bytes.len() as u32).to_le_bytes());
            packet.extend(bytes);
        }
        write(&board, &packet).unwrap();
        let other = NSPasteboard::pasteboardWithName(&board.name());
        let [_, plain, image, _] = formats();
        assert_eq!(other.stringForType(plain).unwrap().to_string(), text);
        assert_eq!(other.dataForType(image).unwrap().to_vec(), png);
        assert!(write(&other, &packet[1..]).is_err());
        assert_eq!(read(&other).unwrap(), packet);
        board.clearContents();
        assert_eq!(read(&other).unwrap(), [0; 16]);
    }
}
