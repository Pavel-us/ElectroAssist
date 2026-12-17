#!/usr/bin/env python3
"""Сборка SQLite-базы кабельного каталога для приложения.

    python3 build_sqlite.py [catalog_dir] [out_sqlite]

Источник — собранный каталог v2 (catalog_v2.json + reference/ampacity_refs).
SQLite — клиентский read-model: провенанс, заметки и внешние ссылки в него не
попадают. Схема нормализована под фильтры и расчёты, редкие атрибуты лежат в
JSON-колонках. Сборка детерминирована: одинаковый вход даёт одинаковый файл.
"""
import hashlib
import json
import os
import pathlib
import re
import sqlite3
import sys

BUILD_SCHEMA_VERSION = "1"
USER_VERSION = 1
APPLICATION_ID = 0x45414342  # "EACB"

CATALOG_DIR = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "data/cable/cable_catalog_v2")
OUT = pathlib.Path(sys.argv[2] if len(sys.argv) > 2 else "data/cable/cable_catalog.sqlite")

SCHEMA = """
CREATE TABLE meta(
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
);

CREATE TABLE manufacturer(
    manufacturer_id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    country TEXT,
    status TEXT,
    data_json TEXT NOT NULL
);

CREATE TABLE category(
    category_id TEXT PRIMARY KEY,
    parent_id TEXT REFERENCES category(category_id),
    name_ru TEXT NOT NULL,
    name_en TEXT,
    sort_order INTEGER,
    status TEXT,
    data_json TEXT NOT NULL
);

CREATE TABLE family(
    family_id TEXT PRIMARY KEY,
    category_id TEXT NOT NULL REFERENCES category(category_id),
    name_ru TEXT NOT NULL,
    name_en TEXT,
    profile_group TEXT,
    status TEXT,
    data_json TEXT NOT NULL
);

CREATE TABLE standard(
    standard_id TEXT PRIMARY KEY,
    document TEXT,
    system TEXT,
    title TEXT,
    catalogued INTEGER,
    verification_status TEXT,
    source_id TEXT,
    data_json TEXT NOT NULL
);

CREATE TABLE product(
    product_id TEXT PRIMARY KEY,
    family_id TEXT NOT NULL REFERENCES family(family_id),
    category_id TEXT REFERENCES category(category_id),
    manufacturer_id TEXT REFERENCES manufacturer(manufacturer_id),
    marking TEXT NOT NULL,
    brand TEXT,
    mpn TEXT,
    conductor_material TEXT,
    conductor_class TEXT,
    insulation TEXT,
    sheath TEXT,
    armor TEXT,
    screen TEXT,
    k_a_sqrt_s_mm2 REAL,
    conductor_max_c REAL,
    temp_min_c REAL,
    temp_max_c REAL,
    voltage_system TEXT,
    fire_resistant_class TEXT,
    status TEXT,
    data_json TEXT NOT NULL
);

CREATE TABLE variant(
    variant_id TEXT PRIMARY KEY,
    product_id TEXT NOT NULL REFERENCES product(product_id),
    cores INTEGER,
    main_cores INTEGER,
    main_section_mm2 REAL,
    neutral_count INTEGER,
    neutral_section_mm2 REAL,
    pe_count INTEGER,
    pe_section_mm2 REAL,
    config_display TEXT,
    size_standard TEXT,
    cross_section_mm2 REAL,
    awg REAL,
    u_kv REAL,
    u0_kv REAL,
    od_mm REAL,
    od_min_mm REAL,
    od_max_mm REAL,
    width_mm REAL,
    height_mm REAL,
    tolerance_mm REAL,
    mass_kg_km REAL,
    r20_ohm_km REAL,
    r_max_20_ohm_km REAL,
    r90_ohm_km REAL,
    x_ohm_km REAL,
    c_nf_km REAL,
    l_mh_km REAL,
    z0_ohm REAL,
    charging_current_a_km REAL,
    r_ac_ohm_km REAL,
    electrical_method TEXT,
    electrical_confidence TEXT,
    electrical_tolerance_pct REAL,
    bend_static_mm REAL,
    bend_dynamic_mm REAL,
    bend_factor_static REAL,
    bend_factor_dynamic REAL,
    bend_source TEXT,
    bend_basis TEXT,
    bend_confidence TEXT,
    fibre_type TEXT,
    fibre_count INTEGER,
    designation TEXT,
    shape TEXT,
    status TEXT,
    extra_json TEXT
);

CREATE TABLE accessory(
    accessory_id TEXT PRIMARY KEY,
    kind TEXT,
    manufacturer_id TEXT REFERENCES manufacturer(manufacturer_id),
    series TEXT,
    type TEXT,
    thread_system TEXT,
    data_json TEXT NOT NULL
);

CREATE TABLE crosswalk(
    crosswalk_id TEXT PRIMARY KEY,
    system TEXT,
    har_reference TEXT,
    family_id TEXT REFERENCES family(family_id),
    status TEXT,
    data_json TEXT NOT NULL
);

CREATE TABLE crosswalk_designation(
    crosswalk_id TEXT NOT NULL REFERENCES crosswalk(crosswalk_id),
    code_norm TEXT NOT NULL,
    code TEXT NOT NULL,
    PRIMARY KEY(crosswalk_id, code_norm)
);

CREATE TABLE placeholder(
    placeholder_id TEXT PRIMARY KEY,
    marking TEXT,
    category_id TEXT REFERENCES category(category_id),
    suggested_family_id TEXT REFERENCES family(family_id),
    status TEXT,
    data_json TEXT NOT NULL
);

CREATE TABLE ampacity_ref(
    variant_id TEXT NOT NULL REFERENCES variant(variant_id),
    table_id TEXT NOT NULL,
    PRIMARY KEY(variant_id, table_id)
);

CREATE TABLE document(
    key TEXT PRIMARY KEY,
    data_json TEXT NOT NULL
);

CREATE VIRTUAL TABLE product_fts USING fts5(
    marking,
    brand,
    family_name,
    product_id UNINDEXED,
    family_id UNINDEXED,
    tokenize='unicode61 remove_diacritics 2'
);

CREATE INDEX ix_family_category ON family(category_id);
CREATE INDEX ix_product_family ON product(family_id);
CREATE INDEX ix_product_category ON product(category_id);
CREATE INDEX ix_product_marking ON product(marking);
CREATE INDEX ix_product_material_insulation ON product(conductor_material, insulation);
CREATE INDEX ix_variant_product ON variant(product_id);
CREATE INDEX ix_variant_cores_section ON variant(cores, cross_section_mm2);
CREATE INDEX ix_variant_section ON variant(cross_section_mm2);
CREATE INDEX ix_variant_voltage ON variant(u_kv);
CREATE INDEX ix_crosswalk_designation_code ON crosswalk_designation(code_norm);
"""


def compact(obj):
    return json.dumps(obj, ensure_ascii=False, separators=(",", ":"))


def num(value):
    if isinstance(value, bool) or value is None:
        return None
    if isinstance(value, (int, float)):
        return value
    try:
        text = str(value).replace(",", ".").strip()
        return float(text) if text else None
    except ValueError:
        return None


def int_or_none(value):
    if value is None or isinstance(value, bool):
        return None
    if isinstance(value, int):
        return value
    try:
        return int(value)
    except (TypeError, ValueError):
        return None


def text_or_none(value):
    if value is None:
        return None
    text = str(value).strip()
    return text if text else None


def normalize_code(value):
    return re.sub(r"\s+", " ", str(value or "").lower().replace("ё", "е")).strip()


def load_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def strip_product(product):
    """Клиентская карточка изделия: без провенанса и заметок."""
    out = {}
    for key, value in product.items():
        if key in ("provenance", "notes"):
            continue
        out[key] = value
    return out


def variant_row(variant):
    """Нормализованная строка варианта + JSON только для редких полей."""
    core_cfg = variant.get("core_configuration") or {}
    voltage = variant.get("voltage") or {}
    dims = variant.get("dimensions") or {}
    el = variant.get("electrical") or {}
    br = variant.get("bend_radius") or {}
    opt = variant.get("optical") or {}
    model = el.get("model") if isinstance(el.get("model"), dict) else {}
    attrs = variant.get("attrs")

    extra = {}
    if attrs:
        extra["attrs"] = attrs
    if opt:
        extra["optical"] = opt
    if variant.get("mechanical"):
        extra["mechanical"] = variant["mechanical"]
    if voltage.get("u0_kv") is not None and voltage.get("u0_kv") not in ("", {}):
        extra["u0_kv_present"] = True
    voltage_rest = {k: v for k, v in voltage.items() if k not in ("u_kv", "u0_kv")}
    if voltage_rest:
        extra["voltage"] = voltage_rest
    dims_rest = {k: v for k, v in dims.items() if k not in ("od_mm", "od_min_mm", "od_max_mm", "width_mm", "height_mm", "tolerance_mm")}
    if dims_rest:
        extra["dimensions"] = dims_rest
    el_rest = {k: v for k, v in el.items() if k not in (
        "r20_ohm_km", "r_max_20_ohm_km", "r90_ohm_km", "x_ohm_km", "c_nf_km", "l_mh_km", "z0_ohm",
        "charging_current_a_km", "r_ac_ohm_km", "model")}
    if el_rest:
        extra["electrical"] = el_rest
    br_rest = {k: v for k, v in br.items() if k not in (
        "static_mm", "dynamic_mm", "factor_static", "factor_dynamic", "source", "basis", "confidence")}
    if br_rest:
        extra["bend_radius"] = br_rest
    cfg_rest = {k: v for k, v in core_cfg.items() if k not in (
        "main_cores", "main_section_mm2", "neutral_count", "neutral_section_mm2", "pe_count", "pe_section_mm2", "display")}
    if cfg_rest:
        extra["core_configuration"] = cfg_rest
    known = {
        "variant_id", "product_id", "cores", "core_configuration", "size_standard", "cross_section_mm2",
        "awg", "voltage", "dimensions", "mass_kg_km", "bend_radius", "status", "provenance", "shape",
        "notes", "attrs", "electrical", "optical", "mechanical", "designation",
    }
    raw = {k: v for k, v in variant.items() if k not in known}
    if raw:
        extra["raw"] = raw

    return (
        variant["variant_id"],
        variant["product_id"],
        int_or_none(variant.get("cores")),
        int_or_none(core_cfg.get("main_cores")),
        num(core_cfg.get("main_section_mm2")),
        int_or_none(core_cfg.get("neutral_count")),
        num(core_cfg.get("neutral_section_mm2")),
        int_or_none(core_cfg.get("pe_count")),
        num(core_cfg.get("pe_section_mm2")),
        text_or_none(core_cfg.get("display")),
        text_or_none(variant.get("size_standard")),
        num(variant.get("cross_section_mm2")),
        num(variant.get("awg")),
        num(voltage.get("u_kv")),
        num(voltage.get("u0_kv")),
        num(dims.get("od_mm")),
        num(dims.get("od_min_mm")),
        num(dims.get("od_max_mm")),
        num(dims.get("width_mm")),
        num(dims.get("height_mm")),
        num(dims.get("tolerance_mm")),
        num(variant.get("mass_kg_km")),
        num(el.get("r20_ohm_km")),
        num(el.get("r_max_20_ohm_km")),
        num(el.get("r90_ohm_km")),
        num(el.get("x_ohm_km")),
        num(el.get("c_nf_km")),
        num(el.get("l_mh_km")),
        num(el.get("z0_ohm")),
        num(el.get("charging_current_a_km")),
        num(el.get("r_ac_ohm_km")),
        text_or_none(model.get("method")),
        text_or_none(model.get("confidence")),
        num(model.get("tolerance_pct")),
        num(br.get("static_mm")),
        num(br.get("dynamic_mm")),
        num(br.get("factor_static")),
        num(br.get("factor_dynamic")),
        text_or_none(br.get("source")),
        text_or_none(br.get("basis")),
        text_or_none(br.get("confidence")),
        text_or_none(opt.get("fibre_type")),
        int_or_none(opt.get("fibre_count")),
        text_or_none(variant.get("designation")),
        text_or_none(variant.get("shape")),
        text_or_none(variant.get("status")),
        compact(extra) if extra else None,
    )


def product_row(product):
    construction = product.get("construction") or {}
    ratings = product.get("ratings") or {}
    fire = product.get("fire") or {}
    return (
        product["product_id"],
        product["family_id"],
        product.get("category_id"),
        product.get("manufacturer_id"),
        product["marking"],
        text_or_none(product.get("brand")),
        text_or_none(product.get("mpn")),
        text_or_none(construction.get("conductor_material")),
        text_or_none(construction.get("conductor_class")),
        text_or_none(construction.get("insulation")),
        text_or_none(construction.get("sheath")),
        text_or_none(construction.get("armor")),
        text_or_none(construction.get("screen")),
        num(ratings.get("k_a_sqrt_s_mm2")),
        num(ratings.get("conductor_max_c")),
        num(ratings.get("temp_min_c")),
        num(ratings.get("temp_max_c")),
        text_or_none(ratings.get("voltage_system")),
        text_or_none(fire.get("fire_resistant_class")),
        text_or_none(product.get("status")),
        compact(strip_product(product)),
    )


def main():
    bundle = load_json(CATALOG_DIR / "catalog_v2.json")
    manifest = load_json(CATALOG_DIR / "manifest.json")
    refs = load_json(CATALOG_DIR / "modules" / "ampacity_refs.json")
    iec60228 = load_json(CATALOG_DIR / "reference" / "iec60228.json")

    OUT.parent.mkdir(parents=True, exist_ok=True)
    for suffix in ("", "-journal", "-wal", "-shm"):
        path = pathlib.Path(str(OUT) + suffix)
        if path.exists():
            path.unlink()

    con = sqlite3.connect(str(OUT))
    con.execute("PRAGMA page_size = 4096")
    con.execute("PRAGMA journal_mode = OFF")
    con.execute("PRAGMA synchronous = OFF")
    con.execute("PRAGMA foreign_keys = OFF")
    con.executescript(SCHEMA)
    con.execute("PRAGMA application_id = %d" % APPLICATION_ID)
    con.execute("PRAGMA user_version = %d" % USER_VERSION)

    cur = con.cursor()

    meta = {
        "build_schema_version": BUILD_SCHEMA_VERSION,
        "catalog_schema_version": bundle["schema_version"],
        "catalog_release_date": manifest.get("release_date") or bundle.get("meta", {}).get("release_date"),
        "generator": "catalog_build/build_sqlite.py",
        "data_origin": "catalog_v2.json (cable_db.json + sources)",
    }
    cur.executemany("INSERT INTO meta(key, value) VALUES(?, ?)", sorted(meta.items()))

    for item in bundle["manufacturers"]:
        cur.execute(
            "INSERT INTO manufacturer VALUES(?, ?, ?, ?, ?)",
            (item["manufacturer_id"], item.get("name") or item["manufacturer_id"], item.get("country"),
             item.get("status"), compact(item)),
        )

    for item in sorted(bundle["categories"], key=lambda c: (c.get("sort_order") is None, c.get("sort_order"), c["category_id"])):
        names = item.get("names") or {}
        cur.execute(
            "INSERT INTO category VALUES(?, ?, ?, ?, ?, ?, ?)",
            (item["category_id"], item.get("parent_id"), names.get("ru") or item["category_id"],
             names.get("en"), item.get("sort_order"), item.get("status"), compact(item)),
        )

    for item in bundle["families"]:
        names = item.get("names") or {}
        cur.execute(
            "INSERT INTO family VALUES(?, ?, ?, ?, ?, ?, ?)",
            (item["family_id"], item["category_id"], names.get("ru") or item["family_id"], names.get("en"),
             item.get("profile_group"), item.get("status"), compact(item)),
        )

    for item in bundle["standards"]:
        cur.execute(
            "INSERT INTO standard VALUES(?, ?, ?, ?, ?, ?, ?, ?)",
            (item["standard_id"], item.get("document"), item.get("system"), item.get("title"),
             1 if item.get("catalogued") else 0, item.get("verification_status"), item.get("source_id"),
             compact(item)),
        )

    for item in bundle["products"]:
        cur.execute("INSERT INTO product VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)", product_row(item))

    insert_variant = (
        "INSERT INTO variant VALUES(" + ",".join(["?"] * 47) + ")"
    )
    for item in bundle["variants"]:
        cur.execute(insert_variant, variant_row(item))

    for item in bundle["accessories"]:
        cur.execute(
            "INSERT INTO accessory VALUES(?, ?, ?, ?, ?, ?, ?)",
            (item["accessory_id"], item.get("kind"), item.get("manufacturer_id"), item.get("series"),
             item.get("type"), item.get("thread_system"), compact(item)),
        )

    designations = []
    for item in bundle["crosswalk"]:
        cur.execute(
            "INSERT INTO crosswalk VALUES(?, ?, ?, ?, ?, ?)",
            (item["crosswalk_id"], item.get("system"), item.get("har_reference"), item.get("family_id"),
             item.get("status"), compact(item)),
        )
        for code in item.get("designations") or []:
            designations.append((item["crosswalk_id"], normalize_code(code), str(code)))
    cur.executemany(
        "INSERT OR IGNORE INTO crosswalk_designation VALUES(?, ?, ?)",
        sorted(set(designations)),
    )

    for item in bundle["placeholders"]:
        cur.execute(
            "INSERT INTO placeholder VALUES(?, ?, ?, ?, ?, ?)",
            (item["placeholder_id"], item.get("marking"), item.get("category_id"),
             item.get("suggested_family_id"), item.get("status"), compact(item)),
        )

    refs_seen = set()
    for item in bundle["ampacity_refs"]:
        for table_id in item.get("table_ids") or []:
            row = (item["variant_id"], table_id)
            if row not in refs_seen:
                refs_seen.add(row)
                cur.execute("INSERT INTO ampacity_ref VALUES(?, ?)", row)

    documents = {
        "meta": bundle.get("meta"),
        "enums": bundle.get("enums"),
        "attributes": bundle.get("attributes"),
        "model": bundle.get("model"),
        "reference_iec60228": iec60228,
        "ampacity_tables": refs.get("tables"),
    }
    for key in sorted(documents):
        cur.execute("INSERT INTO document VALUES(?, ?)", (key, compact(documents[key])))

    family_names = {f["family_id"]: (f.get("names") or {}).get("ru") or f["family_id"] for f in bundle["families"]}
    fts_rows = []
    for product in bundle["products"]:
        fts_rows.append((
            product.get("marking") or "",
            product.get("brand") or "",
            family_names.get(product["family_id"], ""),
            product["product_id"],
            product["family_id"],
        ))
    cur.executemany("INSERT INTO product_fts(marking, brand, family_name, product_id, family_id) VALUES(?, ?, ?, ?, ?)", fts_rows)

    con.commit()
    problems = con.execute("PRAGMA foreign_key_check").fetchall()
    if problems:
        raise SystemExit("foreign_key_check: %r" % (problems[:10],))
    con.execute("ANALYZE")
    con.commit()
    con.execute("VACUUM")
    con.commit()
    con.close()

    digest = hashlib.sha256(OUT.read_bytes()).hexdigest()
    print(json.dumps({
        "output": str(OUT),
        "bytes": OUT.stat().st_size,
        "sha256": digest,
        "counts": {
            "products": len(bundle["products"]),
            "variants": len(bundle["variants"]),
            "families": len(bundle["families"]),
            "categories": len(bundle["categories"]),
        },
    }, ensure_ascii=False))


if __name__ == "__main__":
    main()
