//! Локальный Tauri-плагин: сохранение файлов в публичную папку «Загрузки» Android.
//! На Android используется MediaStore (API 29+), чтобы файл был виден в обычном
//! файловом менеджере, а не только в скрытой папке Android/data.

use tauri::{plugin::{Builder, TauriPlugin}, Runtime};

#[cfg(target_os = "android")]
use tauri::{Manager, plugin::PluginHandle};

#[cfg(target_os = "android")]
pub struct SaveDownloads<R: Runtime>(PluginHandle<R>);

#[cfg(target_os = "android")]
#[derive(serde::Serialize)]
struct SaveRequest {
    path: String,
    filename: String,
    mime: String,
}

#[cfg(target_os = "android")]
#[derive(serde::Deserialize)]
struct SaveResponse {
    #[serde(default)]
    location: String,
    #[serde(default)]
    path: String,
}

#[cfg(target_os = "android")]
pub fn save_to_downloads<R: Runtime>(
    app: &tauri::AppHandle<R>,
    filename: &str,
    mime: &str,
    data: &[u8],
) -> Result<String, String> {
    let cache = app.path().app_cache_dir().map_err(|e| e.to_string())?;
    std::fs::create_dir_all(&cache).map_err(|e| e.to_string())?;
    let tmp_path = cache.join(filename);
    std::fs::write(&tmp_path, data).map_err(|e| e.to_string())?;
    let state = app.state::<SaveDownloads<R>>();
    let request = SaveRequest {
        path: tmp_path.to_string_lossy().to_string(),
        filename: filename.to_string(),
        mime: if mime.trim().is_empty() { "application/octet-stream".to_string() } else { mime.to_string() },
    };
    let result: Result<SaveResponse, _> = state.0.run_mobile_plugin("saveToDownloads", request);
    let _ = std::fs::remove_file(&tmp_path);
    let response = result.map_err(|e| e.to_string())?;
    if !response.path.trim().is_empty() {
        Ok(response.path)
    } else if !response.location.trim().is_empty() {
        Ok(response.location)
    } else {
        Ok(filename.to_string())
    }
}

pub fn init<R: Runtime>() -> TauriPlugin<R> {
    let builder = Builder::<R>::new("save-downloads");
    #[cfg(target_os = "android")]
    let builder = builder.setup(|app, api| {
        let handle = api.register_android_plugin(
            "app.electroassist.savedownloads",
            "SaveDownloadsPlugin",
        )?;
        app.manage(SaveDownloads(handle));
        Ok(())
    });
    builder.build()
}
