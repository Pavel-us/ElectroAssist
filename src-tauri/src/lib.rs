use rusqlite::{Connection, MAIN_DB};
use serde::Serialize;
use serde_json::{json, Value};
use std::sync::Mutex;
use tauri::{Manager, State};

/* Кабельный каталог поставляется одним read-only файлом SQLite. Встраиваем
 * байты в бинарник и открываем их через deserialize_bytes: это zero-copy
 * read-only база, одинаковая на десктопе и Android (не нужны файловый путь,
 * копирование из APK и права на запись). */
const CATALOG_DB: &[u8] = include_bytes!("../../data/cable/cable_catalog.sqlite");

struct CatalogState {
    conn: Mutex<Connection>,
    snapshot: Mutex<Option<String>>,
}

#[derive(Serialize)]
struct Counts {
    products: i64,
    variants: i64,
    families: i64,
    categories: i64,
    manufacturers: i64,
    standards: i64,
    accessories: i64,
    crosswalk: i64,
    placeholders: i64,
}

#[derive(Serialize)]
struct CategoryRow {
    category_id: String,
    parent_id: Option<String>,
    name_ru: String,
}

#[derive(Serialize)]
struct PanelRecord {
    vid: String,
    pid: String,
    m: String,
    fam: String,
    #[serde(rename = "catId")]
    cat_id: Option<String>,
    cat: Option<String>,
    mat: Option<String>,
    ins: Option<String>,
    cls: Option<String>,
    cores: Option<i64>,
    sec: Option<f64>,
    ukv: Option<f64>,
    od: Option<f64>,
    mass: Option<f64>,
    r20: Option<f64>,
    x: Option<f64>,
    k: Option<f64>,
    tmax: Option<f64>,
    display: Option<String>,
}

#[derive(Serialize)]
struct Snapshot {
    schema_version: String,
    counts: Counts,
    categories: Vec<CategoryRow>,
    records: Vec<PanelRecord>,
}

#[derive(Serialize)]
struct RelatedRecord {
    vid: String,
    pid: String,
    m: String,
    fam: String,
    #[serde(rename = "catId")]
    cat_id: Option<String>,
    cat: Option<String>,
    mat: Option<String>,
    ins: Option<String>,
    cls: Option<String>,
    cores: Option<i64>,
    sec: f64,
    ukv: Option<f64>,
    od: Option<f64>,
    mass: Option<f64>,
    r20: Option<f64>,
    x: Option<f64>,
    k: Option<f64>,
    tmax: Option<f64>,
    display: Option<String>,
    std: String,
}

fn open_catalog() -> Result<Connection, String> {
    let mut conn = Connection::open_in_memory().map_err(|e| format!("SQLite: {}", e))?;
    conn.deserialize_bytes(MAIN_DB, CATALOG_DB)
        .map_err(|e| format!("кабельный каталог: {}", e))?;
    conn.execute_batch("PRAGMA query_only = ON;")
        .map_err(|e| format!("кабельный каталог: {}", e))?;
    Ok(conn)
}

fn count(conn: &Connection, table: &str) -> Result<i64, String> {
    conn.query_row(&format!("SELECT count(*) FROM {}", table), [], |row| row.get(0))
        .map_err(|e| format!("кабельный каталог: {}", e))
}

fn read_counts(conn: &Connection) -> Result<Counts, String> {
    Ok(Counts {
        products: count(conn, "product")?,
        variants: count(conn, "variant")?,
        families: count(conn, "family")?,
        categories: count(conn, "category")?,
        manufacturers: count(conn, "manufacturer")?,
        standards: count(conn, "standard")?,
        accessories: count(conn, "accessory")?,
        crosswalk: count(conn, "crosswalk")?,
        placeholders: count(conn, "placeholder")?,
    })
}

fn read_schema_version(conn: &Connection) -> Result<String, String> {
    conn.query_row(
        "SELECT value FROM meta WHERE key = 'catalog_schema_version'",
        [],
        |row| row.get(0),
    )
    .map_err(|e| format!("кабельный каталог: {}", e))
}

fn catalog_info(conn: &Connection) -> Result<Value, String> {
    let counts = read_counts(conn)?;
    let schema_version = read_schema_version(conn)?;
    let user_version: i64 = conn
        .query_row("PRAGMA user_version", [], |row| row.get(0))
        .map_err(|e| format!("кабельный каталог: {}", e))?;
    Ok(json!({
        "schema_version": schema_version,
        "build_schema_version": user_version,
        "bytes": CATALOG_DB.len(),
        "counts": counts,
    }))
}

fn build_snapshot(conn: &Connection) -> Result<String, String> {
    let mut categories_stmt = conn
        .prepare("SELECT category_id, parent_id, name_ru FROM category ORDER BY sort_order, category_id")
        .map_err(|e| format!("кабельный каталог: {}", e))?;
    let categories = categories_stmt
        .query_map([], |row| {
            Ok(CategoryRow {
                category_id: row.get(0)?,
                parent_id: row.get(1)?,
                name_ru: row.get(2)?,
            })
        })
        .map_err(|e| format!("кабельный каталог: {}", e))?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| format!("кабельный каталог: {}", e))?;

    let mut records_stmt = conn
        .prepare(
            "SELECT v.variant_id, p.product_id, p.marking, f.name_ru, p.category_id, \
                    COALESCE(c.name_ru, p.category_id), p.conductor_material, p.insulation, \
                    p.conductor_class, v.cores, v.cross_section_mm2, v.u_kv, v.od_mm, \
                    v.mass_kg_km, v.r20_ohm_km, v.x_ohm_km, p.k_a_sqrt_s_mm2, \
                    p.conductor_max_c, v.config_display \
             FROM variant v \
             JOIN product p ON p.product_id = v.product_id \
             JOIN family f ON f.family_id = p.family_id \
             LEFT JOIN category c ON c.category_id = p.category_id",
        )
        .map_err(|e| format!("кабельный каталог: {}", e))?;
    let records = records_stmt
        .query_map([], |row| {
            Ok(PanelRecord {
                vid: row.get(0)?,
                pid: row.get(1)?,
                m: row.get(2)?,
                fam: row.get(3)?,
                cat_id: row.get(4)?,
                cat: row.get(5)?,
                mat: row.get(6)?,
                ins: row.get(7)?,
                cls: row.get(8)?,
                cores: row.get(9)?,
                sec: row.get(10)?,
                ukv: row.get(11)?,
                od: row.get(12)?,
                mass: row.get(13)?,
                r20: row.get(14)?,
                x: row.get(15)?,
                k: row.get(16)?,
                tmax: row.get(17)?,
                display: row.get(18)?,
            })
        })
        .map_err(|e| format!("кабельный каталог: {}", e))?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| format!("кабельный каталог: {}", e))?;

    let snapshot = Snapshot {
        schema_version: read_schema_version(conn)?,
        counts: read_counts(conn)?,
        categories,
        records,
    };
    serde_json::to_string(&snapshot).map_err(|e| format!("кабельный каталог: {}", e))
}

fn related_records(
    conn: &Connection,
    section: Option<f64>,
    mat: Option<&str>,
    ins: Option<&str>,
    cores: Option<i64>,
    ukv: Option<f64>,
    limit: i64,
) -> Result<Vec<RelatedRecord>, String> {
    let limit = limit.clamp(1, 200);
    let sql = r#"
        SELECT v.variant_id, p.product_id, p.marking, f.name_ru, p.category_id,
               COALESCE(c.name_ru, p.category_id), p.conductor_material, p.insulation,
               p.conductor_class, v.cores, v.cross_section_mm2, v.u_kv, v.od_mm,
               v.mass_kg_km, v.r20_ohm_km, v.x_ohm_km, p.k_a_sqrt_s_mm2,
               p.conductor_max_c, v.config_display,
               COALESCE((SELECT group_concat(s.document, ', ')
                         FROM json_each(p.data_json, '$.standard_refs') je
                         JOIN standard s ON s.standard_id = je.value), '')
        FROM variant v
        JOIN product p ON p.product_id = v.product_id
        JOIN family f ON f.family_id = p.family_id
        LEFT JOIN category c ON c.category_id = p.category_id
        WHERE v.cross_section_mm2 IS NOT NULL
          AND (?1 IS NULL OR p.conductor_material = ?1)
          AND (?2 IS NULL OR p.insulation = ?2)
          AND (?3 IS NULL OR v.cores = ?3)
          AND (?4 IS NULL OR v.u_kv IS NULL OR ABS(v.u_kv - ?4) <= 0.001)
          AND (?5 IS NULL OR (v.cross_section_mm2 >= ?5 * 0.5 AND v.cross_section_mm2 <= ?5 * 2.5))
        ORDER BY CASE WHEN ?5 IS NOT NULL AND v.cross_section_mm2 >= ?5 THEN 0 ELSE 1 END,
                 ABS(v.cross_section_mm2 - COALESCE(?5, 0)),
                 p.marking, v.cores, v.cross_section_mm2
        LIMIT ?6
    "#;
    let mut stmt = conn.prepare(sql).map_err(|e| format!("кабельный каталог: {}", e))?;
    let rows = stmt
        .query_map(rusqlite::params![mat, ins, cores, ukv, section, limit], |row| {
            Ok(RelatedRecord {
                vid: row.get(0)?,
                pid: row.get(1)?,
                m: row.get(2)?,
                fam: row.get(3)?,
                cat_id: row.get(4)?,
                cat: row.get(5)?,
                mat: row.get(6)?,
                ins: row.get(7)?,
                cls: row.get(8)?,
                cores: row.get(9)?,
                sec: row.get(10)?,
                ukv: row.get(11)?,
                od: row.get(12)?,
                mass: row.get(13)?,
                r20: row.get(14)?,
                x: row.get(15)?,
                k: row.get(16)?,
                tmax: row.get(17)?,
                display: row.get(18)?,
                std: row.get(19)?,
            })
        })
        .map_err(|e| format!("кабельный каталог: {}", e))?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| format!("кабельный каталог: {}", e))?;
    Ok(rows)
}

#[tauri::command]
fn cable_catalog_related(
    state: State<'_, CatalogState>,
    section: Option<f64>,
    mat: Option<String>,
    ins: Option<String>,
    cores: Option<i64>,
    ukv: Option<f64>,
    limit: Option<i64>,
) -> Result<String, String> {
    let conn = state.conn.lock().map_err(|_| "кабельный каталог: сбой блокировки".to_string())?;
    let rows = related_records(
        &conn,
        section,
        mat.as_deref(),
        ins.as_deref(),
        cores,
        ukv,
        limit.unwrap_or(80),
    )?;
    serde_json::to_string(&rows).map_err(|e| format!("кабельный каталог: {}", e))
}

#[tauri::command]
fn cable_catalog_info(state: State<'_, CatalogState>) -> Result<Value, String> {
    let conn = state.conn.lock().map_err(|_| "кабельный каталог: сбой блокировки".to_string())?;
    catalog_info(&conn)
}

#[tauri::command]
fn cable_catalog_records(state: State<'_, CatalogState>) -> Result<String, String> {
    if let Some(cached) = state
        .snapshot
        .lock()
        .map_err(|_| "кабельный каталог: сбой блокировки".to_string())?
        .as_ref()
    {
        return Ok(cached.clone());
    }
    let json = {
        let conn = state.conn.lock().map_err(|_| "кабельный каталог: сбой блокировки".to_string())?;
        build_snapshot(&conn)?
    };
    if let Ok(mut cached) = state.snapshot.lock() {
        *cached = Some(json.clone());
    }
    Ok(json)
}

/* Сохранение сформированного DOCX/файла протокола в «Загрузки» (или домашний
 * каталог), если нативное окружение Tauri доступно. В вебе используется
 * обычное скачивание через Blob. */
#[cfg(target_os = "android")]
fn save_file_mime(filename: &str, mime: Option<String>) -> String {
    if let Some(value) = mime {
        let trimmed = value.trim();
        if !trimmed.is_empty() && trimmed.len() <= 120 {
            return trimmed.to_string();
        }
    }
    let ext = std::path::Path::new(filename)
        .extension()
        .and_then(|s| s.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();
    match ext.as_str() {
        "png" => "image/png".to_string(),
        "svg" => "image/svg+xml".to_string(),
        "json" => "application/json".to_string(),
        "docx" => "application/vnd.openxmlformats-officedocument.wordprocessingml.document".to_string(),
        "zip" => "application/zip".to_string(),
        "csv" => "text/csv".to_string(),
        _ => "application/octet-stream".to_string(),
    }
}

#[tauri::command]
fn save_protocol_file(app: tauri::AppHandle, filename: String, data: Vec<u8>, mime: Option<String>) -> Result<String, String> {
    let safe: String = filename
        .chars()
        .map(|c| if c.is_alphanumeric() || matches!(c, '.' | '_' | '-' | '(' | ')' | ' ') { c } else { '_' })
        .collect();
    let safe = if safe.trim().is_empty() { "protocol.docx".to_string() } else { safe };
    #[cfg(target_os = "android")]
    {
        let mime_type = save_file_mime(&safe, mime);
        return tauri_plugin_save_downloads::save_to_downloads(&app, &safe, &mime_type, &data);
    }
    #[cfg(not(target_os = "android"))]
    {
    let _ = mime;
    let mut dir = app.path().download_dir().ok();
    if dir.as_ref().map_or(true, |d| std::fs::create_dir_all(d).is_err()) {
        let mut fallback = std::env::var_os("HOME")
            .or_else(|| std::env::var_os("USERPROFILE"))
            .map(std::path::PathBuf::from);
        if let Some(base) = fallback.take() {
            let downloads = base.join("Downloads");
            fallback = Some(if downloads.is_dir() { downloads } else { base });
        }
        dir = Some(fallback.unwrap_or_else(std::env::temp_dir));
        std::fs::create_dir_all(dir.as_ref().unwrap()).map_err(|e| e.to_string())?;
    }
    let dir = dir.unwrap_or_else(std::env::temp_dir);
    let mut path = dir.join(&safe);
    if path.exists() {
        let stem = std::path::Path::new(&safe).file_stem().and_then(|s| s.to_str()).unwrap_or("protocol");
        let ext = std::path::Path::new(&safe).extension().and_then(|s| s.to_str()).unwrap_or("docx");
        for i in 2..1000 {
            let candidate = dir.join(format!("{stem} ({i}).{ext}"));
            if !candidate.exists() { path = candidate; break; }
        }
    }
    std::fs::write(&path, &data).map_err(|e| e.to_string())?;
    Ok(path.to_string_lossy().to_string())
    }
}

/* Внешние ссылки из WebView: Tauri не открывает системный браузер по target=_blank,
 * поэтому проверяем http(s)-адрес и запускаем штатное средство ОС. */
fn validate_external_url(url: &str) -> Result<&str, String> {
    let value = url.trim();
    if value.is_empty() || value.len() > 2048 {
        return Err("Некорректная длина ссылки".to_string());
    }
    if !(value.starts_with("https://") || value.starts_with("http://")) {
        return Err("Разрешены только ссылки http:// и https://".to_string());
    }
    if value.chars().any(|c| c.is_control() || c.is_whitespace() || matches!(c, '"' | '\'' | '`')) {
        return Err("Ссылка содержит недопустимые символы".to_string());
    }
    Ok(value)
}

#[cfg(any(target_os = "windows", target_os = "macos", target_os = "android"))]
fn open_external_desktop(app: &tauri::AppHandle, url: &str) -> Result<(), String> {
    use tauri_plugin_opener::OpenerExt;
    app.opener()
        .open_url(url, None::<&str>)
        .map_err(|e| format!("Не удалось открыть браузер: {}", e))
}

#[cfg(all(unix, not(any(target_os = "macos", target_os = "android"))))]
fn filter_appdir_paths(value: &str, appdir: &str) -> Option<String> {
    let kept: Vec<&str> = value
        .split(':')
        .filter(|entry| !entry.is_empty() && !entry.starts_with(appdir))
        .collect();
    if kept.is_empty() {
        None
    } else {
        Some(kept.join(":"))
    }
}

#[cfg(all(unix, not(any(target_os = "macos", target_os = "android"))))]
fn appimage_clean_env(cmd: &mut std::process::Command) {
    /* AppRun в AppImage добавляет пути смонтированного AppDir в окружение.
     * Системный лаунчер и браузер не должны наследовать библиотеки приложения,
     * иначе запуск из AppImage может не найти или уронить браузер. */
    let appdir = std::env::var_os("APPDIR");
    if appdir.is_none() && std::env::var_os("APPIMAGE").is_none() {
        return;
    }
    cmd.env_remove("LD_LIBRARY_PATH");
    cmd.env_remove("LD_PRELOAD");
    cmd.env_remove("GTK_THEME");
    cmd.env_remove("APPIMAGE_GTK_THEME");
    let Some(dir) = appdir.as_deref().and_then(|value| value.to_str()) else {
        return;
    };
    for var in [
        "PATH",
        "XDG_DATA_DIRS",
        "XDG_CONFIG_DIRS",
        "GIO_EXTRA_MODULES",
        "GIO_MODULE_DIR",
        "GI_TYPELIB_PATH",
        "GSETTINGS_SCHEMA_DIR",
        "GTK_DATA_PREFIX",
        "GTK_EXE_PREFIX",
        "GTK_PATH",
        "GTK_IM_MODULE_FILE",
        "GDK_PIXBUF_MODULE_FILE",
        "QT_PLUGIN_PATH",
        "QT_QPA_PLATFORM_PLUGIN_PATH",
        "GST_PLUGIN_SYSTEM_PATH",
        "GST_PLUGIN_SYSTEM_PATH_1_0",
        "PERLLIB",
        "PYTHONHOME",
        "PYTHONPATH",
    ] {
        if let Some(value) = std::env::var_os(var) {
            let text = value.to_string_lossy();
            match filter_appdir_paths(&text, dir.trim_end_matches('/')) {
                Some(cleaned) => {
                    cmd.env(var, cleaned);
                }
                None => {
                    cmd.env_remove(var);
                }
            }
        }
    }
}

#[cfg(all(unix, not(any(target_os = "macos", target_os = "android"))))]
fn launch_external_linux(url: &str) -> Result<(), String> {
    use std::process::{Command, Stdio};
    use std::time::{Duration, Instant};
    const LAUNCHERS: &[(&str, &[&str])] = &[
        ("xdg-open", &[]),
        ("gio", &["open"]),
        ("gnome-open", &[]),
        ("kde-open6", &[]),
        ("kde-open5", &[]),
        ("kde-open", &[]),
        ("sensible-browser", &[]),
    ];
    let mut first_failure: Option<String> = None;
    let mut last_spawn_error: Option<String> = None;
    for &(program, args) in LAUNCHERS {
        let mut cmd = Command::new(program);
        cmd.args(args)
            .arg(url)
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null());
        appimage_clean_env(&mut cmd);
        let mut child = match cmd.spawn() {
            Ok(child) => child,
            Err(error) => {
                last_spawn_error = Some(format!("{}: {}", program, error));
                continue;
            }
        };
        let started = Instant::now();
        loop {
            match child.try_wait() {
                Ok(Some(status)) if status.success() => return Ok(()),
                Ok(Some(status)) => {
                    first_failure.get_or_insert_with(|| {
                        format!("{}: завершился со статусом {}", program, status)
                    });
                    break;
                }
                Ok(None) if started.elapsed() >= Duration::from_millis(300) => {
                    std::thread::spawn(move || {
                        let _ = child.wait();
                    });
                    return Ok(());
                }
                Ok(None) => std::thread::sleep(Duration::from_millis(10)),
                Err(error) => {
                    first_failure.get_or_insert_with(|| format!("{}: {}", program, error));
                    break;
                }
            }
        }
    }
    Err(format!(
        "Не удалось открыть браузер: {}",
        first_failure
            .or(last_spawn_error)
            .unwrap_or_else(|| "подходящий системный лаунчер не найден".to_string())
    ))
}

#[cfg(all(unix, not(any(target_os = "macos", target_os = "android"))))]
fn open_external_desktop(_app: &tauri::AppHandle, url: &str) -> Result<(), String> {
    launch_external_linux(url)
}

#[tauri::command]
fn open_external_url(app: tauri::AppHandle, url: String) -> Result<(), String> {
    let valid = validate_external_url(&url)?;
    open_external_desktop(&app, valid)
}

#[derive(Serialize)]
struct UpdateInfo {
    version: String,
    #[serde(rename = "currentVersion")]
    current_version: String,
    notes: Option<String>,
}

#[cfg(not(target_os = "android"))]
#[tauri::command]
async fn check_update(app: tauri::AppHandle) -> Result<Option<UpdateInfo>, String> {
    use tauri_plugin_updater::UpdaterExt;
    let updater = app.updater().map_err(|e| e.to_string())?;
    let update = updater.check().await.map_err(|e| e.to_string())?;
    Ok(update.map(|u| UpdateInfo {
        version: u.version,
        current_version: u.current_version,
        notes: u.body,
    }))
}

#[cfg(target_os = "android")]
#[tauri::command]
async fn check_update() -> Result<Option<UpdateInfo>, String> {
    Ok(None)
}

/* Windows: скачиваем проверенный установщик, кладём во временный файл и
 * запускаем скрытый PowerShell, который дождётся выхода приложения, выполнит
 * NSIS-установку и откроет уже обновлённый exe. */
#[cfg(any(target_os = "windows", test))]
fn base64_encode(bytes: &[u8]) -> String {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity((bytes.len() + 2) / 3 * 4);
    for chunk in bytes.chunks(3) {
        let b0 = chunk[0] as u32;
        let b1 = *chunk.get(1).unwrap_or(&0) as u32;
        let b2 = *chunk.get(2).unwrap_or(&0) as u32;
        let value = (b0 << 16) | (b1 << 8) | b2;
        out.push(TABLE[((value >> 18) & 63) as usize] as char);
        out.push(TABLE[((value >> 12) & 63) as usize] as char);
        out.push(if chunk.len() > 1 { TABLE[((value >> 6) & 63) as usize] as char } else { '=' });
        out.push(if chunk.len() > 2 { TABLE[(value & 63) as usize] as char } else { '=' });
    }
    out
}

#[cfg(any(target_os = "windows", test))]
fn encode_utf16le_base64(text: &str) -> String {
    let bytes: Vec<u8> = text.encode_utf16().flat_map(|unit| unit.to_le_bytes()).collect();
    base64_encode(&bytes)
}

#[cfg(any(target_os = "windows", test))]
fn windows_ps_quote(value: &str) -> String {
    format!("'{}'", value.replace('\'', "''"))
}

#[cfg(any(target_os = "windows", test))]
fn windows_update_script(parent_pid: u32, installer: &std::path::Path, target: &std::path::Path) -> String {
    let installer = windows_ps_quote(&installer.to_string_lossy());
    let target = windows_ps_quote(&target.to_string_lossy());
    format!(
        "$ErrorActionPreference = 'SilentlyContinue'\n\
         $parentPid = {parent_pid}\n\
         $installer = {installer}\n\
         $target = {target}\n\
         $deadline = (Get-Date).AddSeconds(60)\n\
         while ((Get-Process -Id $parentPid -ErrorAction SilentlyContinue) -and ((Get-Date) -lt $deadline)) {{ Start-Sleep -Milliseconds 200 }}\n\
         Start-Sleep -Milliseconds 500\n\
         Start-Process -FilePath $installer -ArgumentList @('/P','/UPDATE') -Wait\n\
         Remove-Item -LiteralPath $installer -Force -ErrorAction SilentlyContinue\n\
         Start-Sleep -Milliseconds 500\n\
         $launch = $target\n\
         foreach ($key in @('HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\ElectroAssist','HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\ElectroAssist')) {{\n\
             $entry = Get-ItemProperty -Path $key -ErrorAction SilentlyContinue\n\
             if ($entry) {{\n\
                 $location = $null\n\
                 if ($entry.InstallLocation) {{ $location = $entry.InstallLocation -replace '\"','' }}\n\
                 elseif ($entry.UninstallString) {{ $location = Split-Path -LiteralPath ($entry.UninstallString -replace '\"','') -Parent }}\n\
                 if ($location) {{\n\
                     $candidate = Join-Path $location 'ElectroAssist.exe'\n\
                     if (Test-Path -LiteralPath $candidate) {{ $launch = $candidate }}\n\
                 }}\n\
             }}\n\
         }}\n\
         if (Test-Path -LiteralPath $launch) {{ Start-Process -FilePath $launch -WorkingDirectory (Split-Path -LiteralPath $launch) }}\n"
    )
}

#[cfg(target_os = "windows")]
fn prepare_windows_install(bytes: &[u8], version: &str, target: &std::path::Path) -> Result<(), String> {
    use std::os::windows::process::CommandExt;
    use std::process::{Command, Stdio};
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    if !bytes.starts_with(b"MZ") {
        return Err("Загруженный установщик Windows имеет неверный формат".to_string());
    }
    let safe_version: String = version
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '_') { c } else { '_' })
        .collect();
    let installer = std::env::temp_dir().join(format!(
        "ElectroAssist-{}-{}-setup.exe",
        safe_version,
        std::process::id()
    ));
    std::fs::write(&installer, bytes)
        .map_err(|e| format!("Не удалось сохранить установщик обновления: {}", e))?;
    let script = windows_update_script(std::process::id(), &installer, target);
    let encoded = encode_utf16le_base64(&script);
    let result = Command::new("powershell.exe")
        .args([
            "-NoLogo",
            "-NoProfile",
            "-NonInteractive",
            "-ExecutionPolicy",
            "Bypass",
            "-WindowStyle",
            "Hidden",
            "-EncodedCommand",
            encoded.as_str(),
        ])
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .creation_flags(CREATE_NO_WINDOW)
        .spawn();
    if let Err(error) = result {
        let _ = std::fs::remove_file(&installer);
        return Err(format!("Не удалось запустить установку обновления: {}", error));
    }
    Ok(())
}

/* Linux: после замены AppImage/deb/rpm отсоединённый sh ждёт выхода старого
 * процесса, затем запускает новую версию с очищенным AppImage-окружением. */
#[cfg(target_os = "linux")]
const LINUX_RELAUNCH_SCRIPT: &str = r#"parent="$1"
target="$2"
shift 2
while kill -0 "$parent" 2>/dev/null; do sleep 0.1; done
sleep 0.4
exec "$target" "$@"
"#;

#[cfg(target_os = "linux")]
fn schedule_linux_relaunch() -> Result<(), String> {
    use std::process::{Command, Stdio};
    let target = match std::env::var_os("APPIMAGE") {
        Some(path) if !path.is_empty() => std::path::PathBuf::from(path),
        _ => std::env::current_exe().map_err(|e| format!("Не удалось определить путь приложения: {}", e))?,
    };
    let args: Vec<std::ffi::OsString> = std::env::args_os().skip(1).collect();
    let mut command = Command::new("sh");
    command
        .arg("-c")
        .arg(LINUX_RELAUNCH_SCRIPT)
        .arg("electroassist-relaunch")
        .arg(std::process::id().to_string())
        .arg(&target)
        .args(&args)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    appimage_clean_env(&mut command);
    command
        .env_remove("APPIMAGE")
        .env_remove("APPDIR")
        .env_remove("OWD");
    command
        .spawn()
        .map(|_| ())
        .map_err(|e| format!("Не удалось запустить перезапуск после обновления: {}", e))
}

#[cfg(not(target_os = "android"))]
#[tauri::command]
async fn install_update(app: tauri::AppHandle) -> Result<(), String> {
    use tauri_plugin_updater::UpdaterExt;
    let updater = app.updater().map_err(|e| e.to_string())?;
    let update = updater
        .check()
        .await
        .map_err(|e| e.to_string())?
        .ok_or_else(|| "Обновление не найдено".to_string())?;
    let bytes = update
        .download(|_, _| {}, || {})
        .await
        .map_err(|e| e.to_string())?;
    #[cfg(target_os = "windows")]
    let result: Result<(), String> = {
        let target = std::env::current_exe().map_err(|e| e.to_string())?;
        prepare_windows_install(&bytes, &update.version, &target)?;
        app.exit(0);
        Ok(())
    };
    #[cfg(target_os = "linux")]
    let result: Result<(), String> = {
        update.install(&bytes).map_err(|e| e.to_string())?;
        schedule_linux_relaunch()?;
        app.exit(0);
        Ok(())
    };
    #[cfg(not(any(target_os = "windows", target_os = "linux")))]
    let result: Result<(), String> = {
        update.install(&bytes).map_err(|e| e.to_string())?;
        app.restart()
    };
    result
}

#[cfg(target_os = "android")]
#[tauri::command]
async fn install_update() -> Result<(), String> {
    Err("Обновления недоступны для этой платформы".to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let conn = open_catalog().expect("не удалось открыть встроенную базу кабельного каталога");
    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_save_downloads::init())
        .manage(CatalogState {
            conn: Mutex::new(conn),
            snapshot: Mutex::new(None),
        });
    #[cfg(not(target_os = "android"))]
    let builder = builder
        .plugin(
            tauri_plugin_window_state::Builder::default()
                .with_state_flags(
                    tauri_plugin_window_state::StateFlags::SIZE
                        | tauri_plugin_window_state::StateFlags::POSITION
                        | tauri_plugin_window_state::StateFlags::MAXIMIZED,
                )
                .build(),
        )
        .plugin(tauri_plugin_updater::Builder::new().build());
    builder
        .invoke_handler(tauri::generate_handler![
            cable_catalog_info,
            cable_catalog_records,
            cable_catalog_related,
            save_protocol_file,
            open_external_url,
            check_update,
            install_update
        ])
        .run(tauri::generate_context!())
        .expect("ошибка запуска приложения");
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::Value;

    #[test]
    fn external_link_validation_allows_only_http_urls() {
        assert_eq!(validate_external_url(" https://github.com/Pavel-us/ElectroAssist ").unwrap(), "https://github.com/Pavel-us/ElectroAssist");
        assert!(validate_external_url("javascript:alert(1)").is_err());
        assert!(validate_external_url("file:///etc/passwd").is_err());
        assert!(validate_external_url("https://example.com/a b").is_err());
        let long = format!("https://example.com/{}", "a".repeat(2100));
        assert!(validate_external_url(&long).is_err());
    }

    #[cfg(all(unix, not(any(target_os = "macos", target_os = "android"))))]
    #[test]
    fn appimage_env_keeps_only_host_paths() {
        assert_eq!(
            filter_appdir_paths("/tmp/.mount/ea/usr/lib:/usr/lib", "/tmp/.mount/ea").as_deref(),
            Some("/usr/lib")
        );
        assert_eq!(
            filter_appdir_paths("/tmp/.mount/ea/usr/lib", "/tmp/.mount/ea"),
            None
        );
    }

    #[test]
    fn update_base64_encoding_matches_known_vectors() {
        assert_eq!(base64_encode(b""), "");
        assert_eq!(base64_encode(b"f"), "Zg==");
        assert_eq!(base64_encode(b"fo"), "Zm8=");
        assert_eq!(base64_encode(b"foo"), "Zm9v");
        assert_eq!(base64_encode(b"foobar"), "Zm9vYmFy");
        assert_eq!(encode_utf16le_base64("A"), "QQA=");
    }

    #[test]
    fn windows_update_script_waits_installs_and_relaunches() {
        let script = windows_update_script(
            4242,
            std::path::Path::new("C:\\Temp\\O'Brien setup.exe"),
            std::path::Path::new("C:\\Program Files\\ElectroAssist\\ElectroAssist.exe"),
        );
        assert!(script.contains("$parentPid = 4242"));
        assert!(script.contains("Get-Process -Id $parentPid"));
        assert!(script.contains("'C:\\Temp\\O''Brien setup.exe'"));
        assert!(script.contains("-ArgumentList @('/P','/UPDATE')"));
        assert!(!script.contains("/R"));
        assert!(script.contains("Start-Process -FilePath $launch"));
        assert!(script.contains("Uninstall\\ElectroAssist"));
    }

    #[cfg(target_os = "linux")]
    #[test]
    fn linux_relaunch_script_waits_for_exit_and_execs_target() {
        assert!(LINUX_RELAUNCH_SCRIPT.contains("while kill -0 \"$parent\""));
        assert!(LINUX_RELAUNCH_SCRIPT.contains("exec \"$target\" \"$@\""));
    }

    #[test]
    fn opens_embedded_catalog_read_only() {
        let conn = open_catalog().expect("встроенная база открывается");
        assert_eq!(read_schema_version(&conn).unwrap(), "2.8.0");
        let counts = read_counts(&conn).unwrap();
        assert_eq!(counts.products, 1593);
        assert_eq!(counts.variants, 32280);
        assert_eq!(counts.families, 114);
        assert_eq!(counts.categories, 36);
        assert_eq!(counts.placeholders, 51);
        assert_eq!(counts.accessories, 186);
        assert_eq!(counts.standards, 296);
        assert!(conn
            .execute("DELETE FROM meta WHERE key = 'generator'", [])
            .is_err());
    }

    #[test]
    fn fts_search_finds_marking_and_family() {
        let conn = open_catalog().unwrap();
        let vvg: i64 = conn
            .query_row(
                "SELECT count(*) FROM product_fts WHERE product_fts MATCH 'ввг*'",
                [],
                |row| row.get(0),
            )
            .unwrap();
        let optical: i64 = conn
            .query_row(
                "SELECT count(*) FROM product_fts WHERE product_fts MATCH 'оптическ*'",
                [],
                |row| row.get(0),
            )
            .unwrap();
        assert!(vvg > 0);
        assert!(optical > 0);
    }

    #[test]
    fn snapshot_has_all_records_and_expected_fields() {
        let conn = open_catalog().unwrap();
        let text = build_snapshot(&conn).unwrap();
        assert!(!text.contains("http://") && !text.contains("https://"));
        let parsed: Value = serde_json::from_str(&text).unwrap();
        assert_eq!(parsed["schema_version"], "2.8.0");
        assert_eq!(parsed["categories"].as_array().unwrap().len(), 36);
        let records = parsed["records"].as_array().unwrap();
        assert_eq!(records.len(), 32280);
        let vvg = records
            .iter()
            .find(|r| r["vid"] == "var_vvg_na_3_2_5_0_66")
            .expect("исполнение ВВГ 3×2,5 найдено");
        assert_eq!(vvg["pid"], "prd_vvg_na");
        assert_eq!(vvg["m"], "ВВГ");
        assert_eq!(vvg["fam"], "Силовые НН с ПВХ-изоляцией");
        assert_eq!(vvg["catId"], "power_lv");
        assert_eq!(vvg["cat"], "Силовые НН");
        assert_eq!(vvg["mat"], "cu");
        assert_eq!(vvg["ins"], "pvc");
        assert_eq!(vvg["cores"], 3);
        assert_eq!(vvg["sec"], 2.5);
        assert_eq!(vvg["ukv"], 0.66);
        assert_eq!(vvg["k"], 115.0);
        assert_eq!(vvg["tmax"], 70.0);
        assert_eq!(vvg["display"], "3×2.5");
        assert!(vvg["r20"].as_f64().unwrap() > 6.8 && vvg["r20"].as_f64().unwrap() < 7.0);
        assert!(vvg["od"].as_f64().unwrap() > 0.0);
        assert!(vvg["mass"].as_f64().unwrap() > 0.0);
        assert!(records.iter().all(|r| r["vid"].is_string() && r["m"].is_string()));
        /* В снимок панели не попадают провенанс, заметки и служебные поля. */
        assert!(records.iter().all(|r| r.get("provenance").is_none()));
        assert!(records.iter().all(|r| r.get("notes").is_none()));
    }
    #[test]
    fn related_records_returns_nearby_sections() {
        let conn = open_catalog().unwrap();
        let rows = related_records(&conn, Some(2.5), Some("cu"), Some("pvc"), None, None, 50).unwrap();
        assert!(!rows.is_empty());
        assert!(rows.iter().all(|r| r.mat.as_deref() == Some("cu") && r.ins.as_deref() == Some("pvc")));
        for r in rows.iter().take(5) {
            assert!(r.sec >= 1.25 && r.sec <= 6.25, "сечение кандидата рядом с 2.5: {}", r.sec);
            assert!(!r.m.is_empty());
        }
    }
}

