#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // ElectroAssist keeps Modbus utilities offline and reference-only.
    // No serial-port enumeration, device polling, or register-write commands
    // are exposed by the desktop backend.
    tauri::Builder::default()
        .run(tauri::generate_context!())
        .expect("ошибка запуска приложения");
}
