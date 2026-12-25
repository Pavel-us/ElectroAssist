#!/usr/bin/env python3
"""Проверка SQLite read-model кабельного каталога.

    python3 validate_catalog_sqlite.py <catalog_dir> <sqlite_file>

Сверяет счётчики с manifest.json, ссылочную целостность и полный паритет
плоского реестра исполнений (то, что панель показывает в Tauri) с данными
catalog_v2.json. Код возврата 1 при наличии FAIL.
"""
import json
import math
import pathlib
import sqlite3
import sys

FAIL = "FAIL"
WARN = "WARN"
PASS = "PASS"
checks = []
APPLICATION_ID = 0x45414342


def check(code, status, message):
    checks.append({"code": code, "status": status, "message": message})


def js_num(value):
    if isinstance(value, bool) or value is None:
        return None
    if isinstance(value, (int, float)):
        return float(value)
    text = str(value).replace(",", ".").strip()
    if not text:
        return None
    try:
        return float(text)
    except ValueError:
        return None


def finite(value):
    return isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value)


def neg_or_none(value):
    return value if finite(value) and value > 0 else None


def expected_records(bundle):
    categories = {c["category_id"]: c for c in bundle["categories"]}
    families = {f["family_id"]: (f.get("names") or {}).get("ru") or f["family_id"] for f in bundle["families"]}
    products = {p["product_id"]: p for p in bundle["products"]}
    ancestry_cache = {}

    def ancestry(cat_id):
        if cat_id in ancestry_cache:
            return ancestry_cache[cat_id]
        chain = []
        cursor = cat_id
        guard = set()
        while cursor and cursor not in guard:
            guard.add(cursor)
            chain.append(cursor)
            node = categories.get(cursor)
            cursor = node.get("parent_id") if node else None
        ancestry_cache[cat_id] = chain
        return chain

    out = {}
    for v in bundle["variants"]:
        p = products[v["product_id"]]
        construction = p.get("construction") or {}
        ratings = p.get("ratings") or {}
        config = v.get("core_configuration") or {}
        electrical = v.get("electrical") or {}
        dims = v.get("dimensions") or {}
        voltage = v.get("voltage")
        cat_id = p.get("category_id")
        cat_node = categories.get(cat_id)
        out[v["variant_id"]] = {
            "pid": p["product_id"],
            "m": p.get("marking"),
            "fam": families.get(p["family_id"], p["family_id"]),
            "catId": cat_id,
            "catPath": ancestry(cat_id),
            "cat": ((cat_node or {}).get("names") or {}).get("ru") or cat_id,
            "mat": construction.get("conductor_material") or None,
            "ins": construction.get("insulation") or None,
            "cls": construction.get("conductor_class") or None,
            "cores": neg_or_none(js_num(v.get("cores"))),
            "sec": neg_or_none(js_num(v.get("cross_section_mm2"))),
            "ukv": js_num(voltage.get("u_kv")) if isinstance(voltage, dict) else None,
            "od": js_num(dims.get("od_mm")),
            "mass": js_num(v.get("mass_kg_km")),
            "r20": js_num(electrical.get("r20_ohm_km")),
            "x": js_num(electrical.get("x_ohm_km")),
            "k": js_num(ratings.get("k_a_sqrt_s_mm2")),
            "tmax": js_num(ratings.get("conductor_max_c")),
            "display": config.get("display") or None,
        }
        for key in ("ukv", "od", "mass", "r20", "x", "k", "tmax"):
            if not finite(out[v["variant_id"]][key]):
                out[v["variant_id"]][key] = None
    return out


FLOAT_FIELDS = {"sec", "ukv", "od", "mass", "r20", "x", "k", "tmax"}
STRING_FIELDS = {"pid", "m", "fam", "catId", "cat", "mat", "ins", "cls", "display"}


def compare_rows(sql_rows, expected):
    errors = []
    seen = set()
    for row in sql_rows:
        vid = row[0]
        seen.add(vid)
        exp = expected.get(vid)
        if exp is None:
            errors.append("%s: лишний variant_id" % vid)
            if len(errors) > 20:
                break
            continue
        actual = {
            "pid": row[1], "m": row[2], "fam": row[3], "catId": row[4], "cat": row[5],
            "mat": row[6], "ins": row[7], "cls": row[8], "cores": row[9], "sec": row[10],
            "ukv": row[11], "od": row[12], "mass": row[13], "r20": row[14], "x": row[15],
            "k": row[16], "tmax": row[17], "display": row[18],
        }
        for key in STRING_FIELDS:
            if actual[key] != exp[key]:
                errors.append("%s.%s: sql=%r js=%r" % (vid, key, actual[key], exp[key]))
        if actual["cores"] != exp["cores"]:
            errors.append("%s.cores: sql=%r js=%r" % (vid, actual["cores"], exp["cores"]))
        for key in FLOAT_FIELDS:
            a, e = actual[key], exp[key]
            if a is None or e is None:
                if a is not e:
                    errors.append("%s.%s: sql=%r js=%r" % (vid, key, a, e))
            elif not math.isclose(float(a), float(e), rel_tol=1e-9, abs_tol=1e-9):
                errors.append("%s.%s: sql=%r js=%r" % (vid, key, a, e))
        if len(errors) > 20:
            break
    missing = set(expected) - seen
    if missing:
        errors.append("нет в SQLite: %d (например, %s)" % (len(missing), sorted(missing)[:3]))
    return errors


def main():
    catalog_dir = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "data/cable/cable_catalog_v2")
    db_path = pathlib.Path(sys.argv[2] if len(sys.argv) > 2 else "data/cable/cable_catalog.sqlite")
    if not db_path.exists():
        print("[FAIL] Q00  файл не найден: %s" % db_path)
        return 1

    bundle = json.loads((catalog_dir / "catalog_v2.json").read_text(encoding="utf-8"))
    manifest = json.loads((catalog_dir / "manifest.json").read_text(encoding="utf-8"))

    con = sqlite3.connect("file:%s?mode=ro&immutable=1" % db_path, uri=True)
    cur = con.cursor()

    # Q01: схема и служебные метаданные.
    meta = dict(cur.execute("SELECT key, value FROM meta").fetchall())
    user_version = cur.execute("PRAGMA user_version").fetchone()[0]
    app_id = cur.execute("PRAGMA application_id").fetchone()[0]
    fk_problems = cur.execute("PRAGMA foreign_key_check").fetchall()
    ok = (user_version == 1 and app_id == APPLICATION_ID
          and meta.get("catalog_schema_version") == bundle["schema_version"]
          and not fk_problems)
    check("Q01", PASS if ok else FAIL,
          "схема: user_version=%s, application_id=0x%X, SQLite %s, FK-ошибок %d" % (
              user_version, app_id, sqlite3.sqlite_version, len(fk_problems)))

    # Q02: счётчики совпадают с manifest.
    def count(table):
        return cur.execute("SELECT count(*) FROM %s" % table).fetchone()[0]

    counts = manifest["counts"]
    expected_counts = {
        "products": counts["products"], "variants": counts["variants"],
        "families": counts["families"], "categories": counts["categories"],
        "manufacturers": counts["manufacturers"], "standards": counts["standards"],
        "accessories": counts["accessories"], "crosswalk": counts["crosswalk"],
        "placeholders": counts["placeholders"],
    }
    actual_counts = {
        "products": count("product"), "variants": count("variant"),
        "families": count("family"), "categories": count("category"),
        "manufacturers": count("manufacturer"), "standards": count("standard"),
        "accessories": count("accessory"), "crosswalk": count("crosswalk"),
        "placeholders": count("placeholder"),
    }
    mismatches = {k: (actual_counts[k], v) for k, v in expected_counts.items() if actual_counts[k] != v}
    check("Q02", PASS if not mismatches else FAIL,
          "счётчики: изделий %d, вариантов %d, семейств %d, категорий %d%s" % (
              actual_counts["products"], actual_counts["variants"], actual_counts["families"],
              actual_counts["categories"], "" if not mismatches else " — расхождения " + str(mismatches)))

    total = count("variant")
    amprefs = count("ampacity_ref")
    fts = count("product_fts")
    check("Q03", PASS if fts == actual_counts["products"] else FAIL,
          "FTS5: %d марок (изделий %d), ссылок на таблицы токов: %d" % (fts, actual_counts["products"], amprefs))

    # Q04: в поставляемой базе нет внешних ссылок и провенанса.
    raw = db_path.read_bytes()
    has_url = (b"http://" in raw) or (b"https://" in raw)
    prov = cur.execute(
        "SELECT count(*) FROM product WHERE data_json LIKE '%\"provenance\"%'").fetchone()[0]
    notes = cur.execute(
        "SELECT count(*) FROM product WHERE data_json LIKE '%\"notes\"%'").fetchone()[0]
    extra_prov = cur.execute(
        "SELECT count(*) FROM variant WHERE extra_json LIKE '%provenance%'").fetchone()[0]
    ok = (not has_url) and prov == 0 and notes == 0 and extra_prov == 0
    check("Q04", PASS if ok else FAIL,
          "клиентская база без URL: %s; провенанс в изделиях: %d, заметки: %d, в вариантах: %d" % (
              "да" if not has_url else "НЕТ", prov, notes, extra_prov))

    # Q05: FTS находит марку и семейство.
    fts_vvg = [r[0] for r in cur.execute(
        "SELECT product_id FROM product_fts WHERE product_fts MATCH 'ввг*' LIMIT 20").fetchall()]
    fts_family = [r[0] for r in cur.execute(
        "SELECT product_id FROM product_fts WHERE product_fts MATCH 'оптическ*' LIMIT 5").fetchall()]
    ok = "prd_vvg_na" in fts_vvg and len(fts_family) > 0
    check("Q05", PASS if ok else FAIL,
          "FTS5-поиск: 'ввг*' даёт %d изделий, 'оптическ*' — %d" % (len(fts_vvg), len(fts_family)))

    # Q06: плоский реестр панели совпадает с catalog_v2.json по всем полям.
    sql_rows = cur.execute(
        """
        SELECT v.variant_id, p.product_id, p.marking, f.name_ru, p.category_id,
               COALESCE(c.name_ru, p.category_id), p.conductor_material, p.insulation,
               p.conductor_class, v.cores, v.cross_section_mm2, v.u_kv, v.od_mm,
               v.mass_kg_km, v.r20_ohm_km, v.x_ohm_km, p.k_a_sqrt_s_mm2,
               p.conductor_max_c, v.config_display
        FROM variant v
        JOIN product p ON p.product_id = v.product_id
        JOIN family f ON f.family_id = p.family_id
        LEFT JOIN category c ON c.category_id = p.category_id
        """
    ).fetchall()
    expected = expected_records(bundle)
    errors = compare_rows(sql_rows, expected)
    check("Q06", PASS if not errors else FAIL,
          "паритет реестра панели: %d из %d исполнений%s" % (
              len(sql_rows), len(expected),
              "" if not errors else " — " + "; ".join(errors[:3])))

    # Q07: индексы под фильтры и поиск.
    indexes = {r[0] for r in cur.execute(
        "SELECT name FROM sqlite_master WHERE type='index' AND name LIKE 'ix_%'").fetchall()}
    required = {
        "ix_variant_product", "ix_variant_cores_section", "ix_variant_section",
        "ix_product_family", "ix_product_category", "ix_crosswalk_designation_code",
    }
    missing_idx = sorted(required - indexes)
    plan = " ".join(str(r) for r in cur.execute(
        "EXPLAIN QUERY PLAN SELECT variant_id FROM variant WHERE product_id = ?", ("x",)).fetchall())
    uses_index = "ix_variant_product" in plan
    ok = not missing_idx and uses_index
    check("Q07", PASS if ok else FAIL,
          "индексы фильтров: %d, пропущены: %s; выборка по изделию использует индекс: %s" % (
              len(indexes), missing_idx or "нет", "да" if uses_index else "нет"))

    # Q08: документы каталога на месте.
    doc_count = count("document")
    keys = {r[0] for r in cur.execute("SELECT key FROM document").fetchall()}
    needed = {"meta", "enums", "attributes", "model", "reference_iec60228", "ampacity_tables"}
    check("Q08", PASS if needed <= keys else FAIL,
          "документы каталога: %d (%s)" % (doc_count, ", ".join(sorted(needed - keys) or ["все на месте"])))

    fails = [c for c in checks if c["status"] == FAIL]
    warns = [c for c in checks if c["status"] == WARN]
    for item in checks:
        print("[%s] %s  %s" % (item["status"], item["code"], item["message"]))
    print("=" * 100)
    print("ИТОГО: PASS=%d  WARN=%d  FAIL=%d" % (
        len(checks) - len(fails) - len(warns), len(warns), len(fails)))
    con.close()
    return 1 if fails else 0


if __name__ == "__main__":
    sys.exit(main())
