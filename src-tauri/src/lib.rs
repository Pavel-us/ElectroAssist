use rusqlite::{Connection, MAIN_DB};
use serde::Serialize;
use serde_json::{json, Value};
use std::sync::Mutex;
use tauri::State;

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

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let conn = open_catalog().expect("не удалось открыть встроенную базу кабельного каталога");
    tauri::Builder::default()
        .manage(CatalogState {
            conn: Mutex::new(conn),
            snapshot: Mutex::new(None),
        })
        .invoke_handler(tauri::generate_handler![cable_catalog_info, cable_catalog_records])
        .run(tauri::generate_context!())
        .expect("ошибка запуска приложения");
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::Value;

    #[test]
    fn opens_embedded_catalog_read_only() {
        let conn = open_catalog().expect("встроенная база открывается");
        assert_eq!(read_schema_version(&conn).unwrap(), "2.8.0");
        let counts = read_counts(&conn).unwrap();
        assert_eq!(counts.products, 1588);
        assert_eq!(counts.variants, 32259);
        assert_eq!(counts.families, 114);
        assert_eq!(counts.categories, 36);
        assert_eq!(counts.placeholders, 51);
        assert_eq!(counts.accessories, 62);
        assert_eq!(counts.standards, 295);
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
        assert_eq!(records.len(), 32259);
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
}
