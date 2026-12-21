// Use the installed editor's document engine and embedded web assets. Never
// search PATH or the presentation directory for an executable.
use std::{env, io, process::Command};

fn main() -> io::Result<()> {
    let editor =
        env::current_exe()?.with_file_name(format!("elucidate{}", env::consts::EXE_SUFFIX));
    let mut command = Command::new(editor);
    command.arg("--elucidator").args(env::args_os().skip(1));
    #[cfg(unix)]
    return Err(std::os::unix::process::CommandExt::exec(&mut command));
    #[cfg(not(unix))]
    std::process::exit(command.status()?.code().unwrap_or(1));
}
