fn main() {
    println!("cargo:rerun-if-changed=../android/forge.jar");
    tauri_build::build()
}
