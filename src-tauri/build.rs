fn main() {
    // Tauri looks for an externalBin with the target triple appended.
    let target = std::env::var("TARGET").unwrap();
    let suffix = if target.contains("windows") {
        ".exe"
    } else {
        ""
    };
    let output = format!("target/sidecars/elucidator-{target}{suffix}");
    println!("cargo:rerun-if-changed=elucidator.rs");
    std::fs::create_dir_all("target/sidecars").unwrap();
    let status = std::process::Command::new(std::env::var_os("RUSTC").unwrap())
        .args([
            "--edition=2024",
            "--target",
            &target,
            "-Copt-level=z",
            "-Cstrip=symbols",
            "-Cpanic=abort",
            "elucidator.rs",
            "-o",
            &output,
        ])
        .status()
        .expect("compile elucidator");
    assert!(status.success(), "elucidator build failed");

    // Cargo tests and development builds can run before the first manual build.
    std::fs::create_dir_all("../site").expect("create manual output directory");
    tauri_build::build()
}
