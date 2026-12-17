fn main() {
    /* Встроенная база кабельного каталога подключается include_bytes! при
     * компиляции: меняем базу — пересобираем крейт, даже без правок Rust. */
    println!("cargo:rerun-if-changed=../data/cable/cable_catalog.sqlite");
    tauri_build::build()
}
