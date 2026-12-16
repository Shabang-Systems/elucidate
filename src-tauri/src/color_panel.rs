use objc2::rc::Retained;
use objc2::runtime::NSObject;
use objc2::{DefinedClass, MainThreadMarker, MainThreadOnly, define_class, msg_send, sel};
use objc2_app_kit::{NSColor, NSColorPanel, NSColorPanelMode, NSColorSpace};
use std::cell::RefCell;
use tauri::ipc::Channel;

// AppKit shares a single panel and does not retain its action target.
thread_local! {
    static TARGET: RefCell<Option<Retained<ElucidateColorTarget>>> = const { RefCell::new(None) };
}

define_class!(
    // SAFETY: NSObject has no additional subclassing requirements.
    #[unsafe(super = NSObject)]
    #[thread_kind = MainThreadOnly]
    #[ivars = Channel<String>]
    struct ElucidateColorTarget;

    impl ElucidateColorTarget {
        // SAFETY: Only the color panel sends this action, with itself as sender.
        #[unsafe(method(pickedColor:))]
        fn picked_color(&self, panel: &NSColorPanel) {
            let Some(rgb) = panel.color().colorUsingColorSpace(&NSColorSpace::sRGBColorSpace()) else {
                return;
            };
            let [r, g, b] = [rgb.redComponent(), rgb.greenComponent(), rgb.blueComponent()]
                .map(|c| (c.clamp(0., 1.) * 255.).round() as u8);
            let _ = self.ivars().send(format!("#{r:02X}{g:02X}{b:02X}"));
        }
    }
);

#[tauri::command]
pub(crate) fn color_panel(
    color: Option<[u8; 3]>,
    changes: Option<tauri::ipc::JavaScriptChannelId>,
    webview: tauri::Webview,
) -> Result<(), &'static str> {
    let main = MainThreadMarker::new().ok_or("color_panel_thread")?;
    let panel = NSColorPanel::sharedColorPanel(main);
    // SAFETY: Disconnect before dropping the previous target or seeding a new color.
    unsafe {
        panel.setAction(None);
        panel.setTarget(None);
    }
    TARGET.set(None);
    let (Some(color), Some(changes)) = (color, changes) else {
        panel.orderOut(None);
        return Ok(());
    };
    let [r, g, b] = color.map(|c| f64::from(c) / 255.);
    panel.setMode(NSColorPanelMode::Wheel);
    panel.setShowsAlpha(false);
    panel.setContinuous(false);
    panel.setColor(&NSColor::colorWithSRGBRed_green_blue_alpha(r, g, b, 1.));
    let allocated = ElucidateColorTarget::alloc(main).set_ivars(changes.channel_on(webview));
    // SAFETY: NSObject init and the registered single-argument action match the types above.
    let target: Retained<ElucidateColorTarget> = unsafe { msg_send![super(allocated), init] };
    unsafe {
        panel.setTarget(Some(&target));
        panel.setAction(Some(sel!(pickedColor:)));
    }
    TARGET.set(Some(target));
    panel.makeKeyAndOrderFront(None);
    Ok(())
}
