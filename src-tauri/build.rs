fn main() {
    // Cargo tests and development builds can run before the first manual build.
    std::fs::create_dir_all("../site").expect("create manual output directory");
    tauri_build::build()
}
