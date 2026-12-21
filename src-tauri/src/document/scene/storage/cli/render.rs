use super::{Scene, Selection, assets};
use std::{
    fs,
    io::{self, Write},
    path::PathBuf,
    sync::{
        Arc,
        atomic::{AtomicUsize, Ordering},
    },
    time::Duration,
};
use tauri::{
    State,
    ipc::{InvokeBody, Request, Response},
};

#[derive(serde::Serialize)]
struct Input {
    deck: Arc<Scene>,
    #[serde(flatten)]
    selection: Selection,
    fps: u8,
}

struct Output {
    assets: PathBuf,
    path: Option<PathBuf>,
    frames: AtomicUsize,
}

#[tauri::command]
fn render_input<'a>(input: State<'a, Input>) -> &'a Input {
    input.inner()
}

#[tauri::command]
fn read_asset(output: State<'_, Output>, src: String) -> Result<Response, &'static str> {
    assets::read_bytes(output.assets.clone(), &src).map(Response::new)
}

#[tauri::command]
fn write_frame(
    input: State<'_, Input>,
    output: State<'_, Output>,
    request: Request<'_>,
) -> Result<(), String> {
    let InvokeBody::Raw(bytes) = request.body() else {
        return Err("Missing PNG".into());
    };
    if !bytes.starts_with(b"\x89PNG\r\n\x1a\n") {
        return Err("Invalid PNG".into());
    }
    let index = output.frames.load(Ordering::Relaxed);
    let result = if let Some(path) = &output.path {
        let path = if input.selection.end.is_some() {
            path.join(format!("{index:06}.png"))
        } else {
            path.clone()
        };
        fs::File::create_new(path).and_then(|mut file| file.write_all(bytes))
    } else {
        let mut stdout = io::stdout().lock();
        stdout.write_all(bytes).and_then(|_| stdout.flush())
    };
    result.map_err(|e| e.to_string())?;
    output.frames.fetch_add(1, Ordering::Relaxed);
    Ok(())
}

#[tauri::command]
fn finish_render(
    input: State<'_, Input>,
    output: State<'_, Output>,
    preview: Option<String>,
    error: Option<String>,
) {
    if let Some(message) = error {
        eprintln!("{message}");
        std::process::exit(1);
    }
    let count = output.frames.load(Ordering::Relaxed);
    if count == 0 {
        eprintln!("No frames rendered");
        std::process::exit(1);
    }
    if let (Some(_), Some(dir)) = (input.selection.end, &output.path) {
        let Some(html) = preview else {
            eprintln!("No preview generated");
            std::process::exit(1);
        };
        if let Err(e) = fs::File::create_new(dir.join("index.html"))
            .and_then(|mut file| file.write_all(html.as_bytes()))
        {
            eprintln!("{e}");
            std::process::exit(1);
        }
    }
    std::process::exit(0);
}

pub(super) fn run(
    mut context: tauri::Context<tauri::Wry>,
    deck: Arc<Scene>,
    assets: PathBuf,
    selection: Selection,
    path: Option<PathBuf>,
    fps: Option<u8>,
) -> Result<(), String> {
    if selection.end.is_some() {
        let dir = path
            .as_ref()
            .ok_or("Specify a new directory with -o for a build range")?;
        fs::create_dir(dir).map_err(|e| format!("{}: {e}", dir.display()))?;
    } else if fps.is_some() {
        return Err("--fps needs a build range".into());
    } else if path.as_ref().is_some_and(|p| p.exists()) {
        return Err("Output already exists. Choose a new PNG path.".into());
    }
    context.config_mut().app.windows.clear();
    let frames = AtomicUsize::new(0);
    tauri::Builder::default()
        .manage(Input {
            deck,
            selection,
            fps: fps.unwrap_or(60),
        })
        .manage(Output {
            assets,
            path,
            frames,
        })
        .invoke_handler(tauri::generate_handler![
            render_input,
            read_asset,
            write_frame,
            finish_render
        ])
        .setup(|app| {
            #[cfg(target_os = "macos")]
            app.set_activation_policy(tauri::ActivationPolicy::Prohibited);
            tauri::WebviewWindowBuilder::new(app, "elucidator", tauri::WebviewUrl::default())
                // A hidden WebKit view otherwise suspends long sequences.
                .background_throttling(tauri::utils::config::BackgroundThrottlingPolicy::Disabled)
                .visible(false)
                .focused(false)
                .skip_taskbar(true)
                .build()?;
            let handle = app.handle().clone();
            std::thread::spawn(move || {
                use tauri::Manager;
                let mut prior = 0;
                loop {
                    std::thread::sleep(Duration::from_secs(90));
                    let count = handle.state::<Output>().frames.load(Ordering::Relaxed);
                    if count == prior {
                        eprintln!("Rendering timed out at frame {count}");
                        std::process::exit(1);
                    }
                    prior = count;
                }
            });
            Ok(())
        })
        .run(context)
        .map_err(|e| e.to_string())
}
