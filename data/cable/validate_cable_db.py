#!/usr/bin/env python3
"""
validate_cable_db.py — проверка кабельной базы ElectroAssist перед внедрением.

Запуск:
    python3 validate_cable_db.py cable_db.json
    python3 validate_cable_db.py cable_db.json --xlsx cable_db.xlsx --json audit_result.json

Скрипт не меняет данные. Он проверяет структуру, ссылочную целостность,
полноту каталога, нормативные таблицы и ограничения интеграции с ElectroAssist
(офлайн-приложение, запрет внешних URL в src/, модульная загрузка).
Код возврата 1 — есть FAIL, иначе 0.
"""
from __future__ import annotations

import argparse
import collections
import json
import math
import re
import sys
from pathlib import Path

REQUIRED_SECTIONS = [
    "schema_version", "updated_at", "categories", "sources", "products", "variants",
    "manufacturers", "provenance", "ampacity_tables", "ampacity_rows", "correction_factors",
    "thermal_constants", "variant_ampacity", "conduit_types", "gland_types",
    "legacy_map", "pue_conductor_tables", "pue_conductor_rows",
    "cable_families", "cable_designations", "standards_catalog",
    "family_profiles", "technical_attribute_dictionary",
]
ALLOWED_INSULATION = {"pvc", "xlpe", "epr", "rubber", "paper", "silicone", "ptfe", "fep", "pfa", "mi", "none"}
ALLOWED_METHODS = {"air", "ground", "pipe", "water", "tray", "conduit", "buried", "duct"}
# Словарь статусов источника. Значение описывает, как источник использован,
# а не степень доверия: за доверие отвечает provenance[*].status.
SOURCE_STATUSES = {
    "used": "значения перенесены в каталог",
    "used_for_scope_or_classification": "область применения / классификация",
    "used_for_scope_and_edition_status": "область применения и статус редакции",
    "used_for_family_coverage": "покрытие семейств",
    "transcribed": "перенесено вручную",
    "referenced": "упомянут, значения не переносились",
    "planned": "запланирован, значения не переносились",
    "unused": "не использован",
}

results: list[dict] = []


def check(code: str, status: str, message: str, details=None):
    results.append({"code": code, "status": status, "message": message, "details": details or {}})


def pct(a: int, b: int) -> float:
    return round(100.0 * a / b, 1) if b else 0.0


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("json_path", nargs="?", default="cable_db.json")
    ap.add_argument("--xlsx", default=None)
    ap.add_argument("--json", dest="json_out", default=None)
    args = ap.parse_args()

    path = Path(args.json_path)
    if not path.exists():
        print(f"Файл не найден: {path}", file=sys.stderr)
        return 2
    db = json.loads(path.read_text(encoding="utf-8"))
    products = db.get("products", [])
    variants = db.get("variants", [])
    families = db.get("cable_families", [])
    profiles = db.get("family_profiles", [])
    dictionary = db.get("technical_attribute_dictionary", [])
    sources = db.get("sources", [])
    amp_rows = db.get("ampacity_rows", [])
    amp_tables = db.get("ampacity_tables", [])
    prov = db.get("provenance", [])
    n_prod, n_var = len(products), len(variants)

    # ---------- S: структура ----------
    check("S01", "PASS" if db.get("schema_version") else "FAIL",
          f"schema_version = {db.get('schema_version')!r}, updated_at = {db.get('updated_at')!r}")
    missing = [k for k in REQUIRED_SECTIONS if k not in db]
    check("S02", "PASS" if not missing else "FAIL",
          "обязательные разделы присутствуют" if not missing else f"нет разделов: {missing}")

    v_block = db.get("validation") or {}
    actual_counts = {
        "family_count": len(families),
        "family_profile_count": len(profiles),
        "source_count": len(sources),
        "standard_count": len(db.get("standards_catalog", [])),
        "manufacturer_count": len(db.get("manufacturers") or []),
    }
    mismatched = {k: (v_block.get(k), n) for k, n in actual_counts.items() if v_block.get(k) != n}
    check("S03", "WARN" if not v_block else "FAIL" if mismatched else "PASS",
          "db.validation отсутствует" if not v_block else
          "счётчики db.validation совпадают с массивами" if not mismatched else
          f"счётчики db.validation устарели (в блоке / фактически): {mismatched}")

    # ---------- I: идентификаторы и ссылки ----------
    def dup_ids(rows, key):
        c = collections.Counter(r.get(key) for r in rows)
        return [k for k, v in c.items() if v > 1]

    dup_all = {
        "products": dup_ids(products, "product_id"),
        "variants": dup_ids(variants, "variant_id"),
        "families": dup_ids(families, "family_id"),
        "ampacity_rows": dup_ids(amp_rows, "row_id"),
    }
    bad = {k: v[:3] for k, v in dup_all.items() if v}
    check("I01", "PASS" if not bad else "FAIL", "уникальность идентификаторов" + ("" if not bad else f": дубли {bad}"), bad)

    cat_ids = {c["category_id"] for c in db.get("categories", [])}
    prod_ids = {p["product_id"] for p in products}
    var_ids = {v["variant_id"] for v in variants}
    fam_ids = {f["family_id"] for f in families}
    src_ids = {s["source_id"] for s in sources}
    table_ids = {t["table_id"] for t in amp_tables}
    std_ids = {s["document"] for s in db.get("standards_catalog", [])}

    bad_cat = [p["product_id"] for p in products if p.get("category_id") not in cat_ids]
    check("I02", "PASS" if not bad_cat else "FAIL", f"product.category_id → categories: ошибок {len(bad_cat)}")
    bad_var = [v["variant_id"] for v in variants if v.get("product_id") not in prod_ids]
    check("I03", "PASS" if not bad_var else "FAIL", f"variant.product_id → products: ошибок {len(bad_var)}")
    bad_prof = [p["family_id"] for p in profiles if p.get("family_id") not in fam_ids]
    attr_ids = {a["attribute_id"] for a in dictionary}
    undef_attr = sorted({a for p in profiles for a in p.get("required_for_catalogue_record", []) + p.get("conditional_or_optional", []) if a not in attr_ids})
    check("I04", "PASS" if not bad_prof and not undef_attr else "FAIL",
          f"профили → семейства: ошибок {len(bad_prof)}; атрибуты профилей не в словаре: {len(undef_attr)}", undef_attr[:5])
    bad_prov_src = sum(1 for p in prov if p.get("source_id") not in src_ids)
    bad_prov_ent = sum(1 for p in prov if p.get("entity_type") == "variant" and p.get("entity_id") not in var_ids) + \
                   sum(1 for p in prov if p.get("entity_type") == "product" and p.get("entity_id") not in prod_ids)
    check("I05", "PASS" if not bad_prov_src and not bad_prov_ent else "FAIL",
          f"provenance → sources: ошибок {bad_prov_src}; provenance → сущности: ошибок {bad_prov_ent}")
    bad_rows = sum(1 for a in amp_rows if a.get("table_id") not in table_ids)
    bad_va = sum(1 for x in db.get("variant_ampacity", []) if x.get("variant_id") not in var_ids or x.get("table_id") not in table_ids)
    check("I06", "PASS" if not bad_rows and not bad_va else "FAIL",
          f"ampacity_rows → tables: ошибок {bad_rows}; variant_ampacity: ошибок {bad_va}")

    # ---------- C: полнота каталога ----------
    var_products = {v["product_id"] for v in variants}
    with_variants = len(var_products)
    check("C01", "FAIL" if pct(with_variants, n_prod) < 50 else "WARN" if pct(with_variants, n_prod) < 90 else "PASS",
          f"изделий с типоразмерами: {with_variants}/{n_prod} ({pct(with_variants, n_prod)}%)")

    no_mfr = sum(1 for p in products if not p.get("manufacturer") or str(p.get("manufacturer")).strip().lower() in {"не указан", "unknown", ""})
    stubs = [p for p in products if (not p.get("manufacturer") or str(p.get("manufacturer")).strip().lower() == "не указан")
             and p["product_id"] not in var_products]
    check("C02", "FAIL" if len(stubs) > n_prod * 0.3 else "WARN" if stubs else "PASS",
          f"заготовок без изготовителя и без типоразмеров: {len(stubs)}/{n_prod} ({pct(len(stubs), n_prod)}%); без изготовителя всего: {no_mfr}")
    check("C03", "FAIL" if not any(p.get("family_id") for p in products) else "PASS",
          f"изделий с family_id: {sum(1 for p in products if p.get('family_id'))}/{n_prod} (семейств: {len(families)})")

    attr_required = ("attribute_id", "name_ru", "unit", "data_type")
    attr_incomplete = [a.get("attribute_id") for a in dictionary
                       if any(a.get(k) in (None, "") for k in attr_required)]
    dup_attr = dup_ids(dictionary, "attribute_id")
    check("C04", "FAIL" if dup_attr or attr_incomplete else "PASS",
          f"словарь атрибутов: заполнено {len(dictionary) - len(attr_incomplete)}/{len(dictionary)} "
          f"(id, name_ru, unit, data_type); дублей: {len(dup_attr)}"
          + (f"; неполные: {attr_incomplete[:5]}" if attr_incomplete else ""))

    # Реестр изготовителей: ID выдаёт база, сборка их не придумывает. Проверяем,
    # что каждая марка из изделий и арматуры есть в реестре, ID и имена уникальны,
    # а страна не выдумана — если она указана, у неё должен быть источник.
    registry = db.get("manufacturers") or []
    reg_ids = [m.get("manufacturer_id") for m in registry]
    reg_names = {m.get("name") for m in registry}
    dup_reg = [k for k, c in collections.Counter(reg_ids).items() if c > 1]
    dup_reg_names = [k for k, c in collections.Counter(m.get("name") for m in registry).items() if c > 1]
    used_mfr = {p.get("manufacturer") for p in products} \
        | {g.get("manufacturer") for g in db.get("gland_types", [])} \
        | {c.get("manufacturer") for c in db.get("conduit_types", [])}
    unknown_mfr = sorted(n for n in used_mfr if n and n != "не указан" and n not in reg_names)
    check("C05", "FAIL" if unknown_mfr or dup_reg or dup_reg_names else "PASS",
          f"изготовители: брендированных изделий {n_prod - no_mfr}/{n_prod}, родовых {no_mfr}; "
          f"вне реестра: {len(unknown_mfr)}" + (f" {unknown_mfr}" if unknown_mfr else "")
          + f"; дублей ID/имён в реестре: {len(dup_reg)}/{len(dup_reg_names)}")

    no_country = [m.get("name") for m in registry if not m.get("country")]
    bad_country_src = [m.get("name") for m in registry
                       if m.get("country_source_id") and m.get("country_source_id") not in src_ids]
    confirmed = sum(1 for m in registry if m.get("country") and m.get("country_source_id"))
    check("C06", "FAIL" if bad_country_src else "WARN" if no_country else "PASS",
          f"страна изготовителя: {len(registry) - len(no_country)}/{len(registry)}, "
          f"подтверждена источником: {confirmed}"
          + (f"; без страны: {no_country}" if no_country else "")
          + (f"; битые country_source_id: {bad_country_src}" if bad_country_src else ""))

    def filled(rows, key):
        return sum(1 for r in rows if r.get(key) not in (None, "", [], {}))

    checks_fill = [
        ("C07", "resistance_dc_20c_ohm_km", variants, 50, "R20 заполнено"),
        ("C08", "min_bend_radius_mm", variants, 50, "радиус изгиба заполнен"),
        ("C09", "ampacity_table_id", variants, 50, "ampacity_table_id заполнен"),
    ]
    for code, key, rows, threshold, label in checks_fill:
        f = filled(rows, key)
        p = pct(f, len(rows))
        status = "PASS" if p >= threshold else "WARN" if p >= 10 else "FAIL"
        check(code, status, f"{label}: {f}/{len(rows)} ({p}%)")
    for key, label in [("reactance_ohm_km", "X"), ("capacitance_nf_km", "C"), ("bend_radius_factor", "bend_radius_factor")]:
        f = filled(variants, key)
        check("C11" if key == "reactance_ohm_km" else ("C12" if key == "capacitance_nf_km" else "C13"),
              "PASS" if f else "FAIL", f"{label}: {f}/{len(variants)}")

    # ампцити: два источника истины
    linked = {x["variant_id"] for x in db.get("variant_ampacity", [])}
    check("C14", "FAIL" if filled(variants, "ampacity_table_id") == 0 and linked else "PASS",
          f"связь с токовыми таблицами: variant_ampacity={len(db.get('variant_ampacity', []))} строк на {len(linked)} вариантов; "
          f"variant.ampacity_table_id заполнен у {filled(variants, 'ampacity_table_id')}; без связи: {n_var - len(linked)}")

    # Сечение нейтрали: проверяем не «сколько заполнено из всех», а «везде ли,
    # где конфигурация жил однозначна». Контрольные и оптические кабели нейтрали
    # не имеют и в знаменатель не попадают.
    NEUTRAL_EQUAL = re.compile(r"^(\d+)[×x](\d+(?:[.,]\d+)?)(?:мс)?$")
    NEUTRAL_REDUCED = re.compile(r"^3[×x](\d+(?:[.,]\d+)?)\+([12])[×x](\d+(?:[.,]\d+)?)$")

    def neutral_expected(v):
        cc = str(v.get("core_configuration") or "").strip()
        m = NEUTRAL_REDUCED.match(cc)
        if m:
            return float(m.group(3).replace(",", "."))
        m = NEUTRAL_EQUAL.match(cc)
        if m and int(m.group(1)) in (4, 5):
            return float(m.group(2).replace(",", "."))
        return None

    prod_by_id = {p["product_id"]: p for p in products}
    neutral_cases = []
    for v in variants:
        if prod_by_id.get(v.get("product_id"), {}).get("product_type") != "power":
            continue
        exp = neutral_expected(v)
        if exp is not None:
            neutral_cases.append((v, exp))
    neutral_filled = sum(1 for v, _ in neutral_cases if v.get("neutral_section_mm2") is not None)
    neutral_conflict = [
        (v["variant_id"], v.get("neutral_section_mm2"), exp) for v, exp in neutral_cases
        if v.get("neutral_section_mm2") is not None
        and abs(float(v["neutral_section_mm2"]) - exp) > 1e-9
    ]
    check("C10", "FAIL" if neutral_conflict or neutral_filled < len(neutral_cases) else "PASS",
          f"сечение нейтрали: {neutral_filled}/{len(neutral_cases)} там, где конфигурация жил однозначна; "
          f"противоречий: {len(neutral_conflict)}" + (f" {neutral_conflict[:3]}" if neutral_conflict else ""))

    broken = [v["variant_id"] for v in variants if v.get("core_configuration") and "оптически×" in v["core_configuration"]]
    check("C15", "FAIL" if broken else "PASS", f"битые строки «оптически× волокон»: {len(broken)}", broken[:3])

    mark = collections.Counter((p.get("manufacturer"), p.get("marking")) for p in products)
    dup_mark = [(k, c) for k, c in collections.Counter(p.get("marking") for p in products).items() if c > 1]
    check("C16", "WARN" if dup_mark else "PASS",
          f"марок с одинаковым обозначением: {len(dup_mark)} (различаются изготовителем/конструкцией)", dup_mark)

    std_docs = {s["document"] for s in db.get("standards_catalog", [])}
    prod_std = {p.get("standard") for p in products if p.get("standard")}
    not_in_cat = sorted(s for s in prod_std if s not in std_docs)
    check("C17", "WARN" if not_in_cat else "PASS",
          f"стандартов в изделиях, отсутствующих в standards_catalog: {len(not_in_cat)}", not_in_cat)

    des_systems = {d.get("system") for d in db.get("cable_designations", [])}
    check("C18", "WARN" if len(des_systems) <= 1 else "PASS",
          f"системы обозначений в справочнике: {sorted(des_systems)}; связь с изделиями/семействами отсутствует")

    # покрытие приоритетных семейств типоразмерами (КИПиА, сигнальные, горные,
    # буровые, судовые, силовые, ...): семья считается покрытой, если у неё есть
    # хотя бы одно изделие с типоразмерами.
    priority_cats = {
        "instrumentation", "thermocouple", "compensating", "signal", "control",
        "coaxial", "rf", "mining", "excavator", "drilling", "geophysical", "well",
        "submersible", "ship", "offshore", "heat_resistant", "welding", "railway",
        "automotive", "special_industrial", "power_lv", "power_mv", "power_hv",
    }
    fams_prio = [f["family_id"] for f in families if f.get("category_id") in priority_cats]
    var_families = {p.get("family_id") for p in products if p["product_id"] in var_products}
    fams_cov = sorted(fid for fid in fams_prio if fid in var_families)
    fams_empty = sorted(fid for fid in fams_prio if fid not in var_families)
    check("C19", "PASS" if not fams_empty else "WARN",
          f"покрытие приоритетных семейств типоразмерами: {len(fams_cov)}/{len(fams_prio)} "
          f"({pct(len(fams_cov), len(fams_prio))}%); без типоразмеров: {len(fams_empty)}"
          + (f" {fams_empty[:12]}" if fams_empty else ""))

    # ---------- N: нормативные таблицы ----------
    rows_by_table = collections.Counter(a["table_id"] for a in amp_rows)
    empty_tables = [t["table_id"] for t in amp_tables if rows_by_table.get(t["table_id"], 0) == 0]
    check("N01", "WARN" if empty_tables else "PASS",
          f"таблиц с 0 строк: {len(empty_tables)} из {len(amp_tables)} ({empty_tables[:4]})")
    iec_rows = sum(1 for a in amp_rows if "iec" in str(a.get("table_id", "")).lower() or "60364" in str(a.get("table_id", "")).lower())
    check("N02", "WARN" if iec_rows == 0 else "PASS",
          f"строк IEC 60364-5-52: {iec_rows}; строк ПУЭ 1.3.x: {sum(1 for a in amp_rows if str(a.get('table_id','')).startswith('tbl_pue_1_3'))}")

    def value_key(a):
        return (a["table_id"], a["installation_method"], a["conductor_material"], a["cores"], a["loaded_conductors"],
                a["cross_section_mm2"], a.get("arrangement"), a.get("voltage_group"), a["ampacity_a"],
                a["conductor_temp_c"], a["ambient_temp_c"])

    pvc_keys = {value_key(a) for a in amp_rows if a.get("insulation") == "pvc"}
    rubber_dup = sum(1 for a in amp_rows if a.get("insulation") == "rubber" and value_key(a) in pvc_keys)
    check("N03", "WARN" if rubber_dup > len(amp_rows) * 0.1 else "PASS",
          f"строк rubber, дублирующих pvc: {rubber_dup}/{sum(1 for a in amp_rows if a.get('insulation') == 'rubber')} "
          f"(дублирование модели «резина/ПВХ»)")
    methods = collections.Counter(a.get("installation_method") for a in amp_rows)
    unknown_m = sorted(m for m in methods if m not in ALLOWED_METHODS)
    check("N04", "PASS" if not unknown_m else "WARN",
          f"значения installation_method: {dict(methods)}" + (f"; неизвестные: {unknown_m}" if unknown_m else ""))

    corr_tables = {c["table_id"] for c in db.get("correction_factors", [])}
    no_rows = [t for t in corr_tables if rows_by_table.get(t, 0) == 0]
    check("N05", "WARN" if no_rows else "PASS",
          f"таблиц поправок без строк тока: {no_rows}; типов поправок: {len({c['factor_type'] for c in db.get('correction_factors', [])})}")

    tc = db.get("thermal_constants", [])
    combos = {(c.get("conductor_material"), c.get("insulation")) for c in tc}
    needed = {("cu", "pvc"), ("cu", "xlpe"), ("al", "pvc"), ("al", "xlpe")}
    tc_bad_source = [c.get("constant_id") for c in tc if c.get("source_id") not in src_ids]
    tc_message = (f"thermal_constants: {len(tc)} записей, покрыто {sorted(combos)}; "
                  f"не хватает {sorted(needed - combos)}")
    if tc_bad_source:
        tc_message += f"; источник не найден: {tc_bad_source}"
    check("N06", "FAIL" if not needed <= combos or tc_bad_source else "PASS", tc_message)

    # ---------- G: интеграция и упаковка ----------
    raw = path.read_text(encoding="utf-8")
    # Ссылки на источники живут только в sources[*].url: это аудит-раздел, он не
    # попадает ни в бандл, ни в модули src/. Любой URL в поставляемых данных — FAIL.
    audit_urls = sum(1 for s in db.get("sources", [])
                     if str(s.get("url") or "").startswith(("http://", "https://")))
    shipped = {k: v for k, v in db.items() if k != "sources"}
    leaked = len(re.findall(r"https?://", json.dumps(shipped, ensure_ascii=False)))
    check("G01", "FAIL" if leaked else "PASS",
          f"URL вне sources[*].url: {leaked}; ссылок в аудит-разделе sources: {audit_urls}. "
          "Модули src/ отдельно проверяет tests/no-external-references.test.js")
    minified = len(json.dumps(db, ensure_ascii=False, separators=(",", ":")).encode())
    sizes = sorted(((len(json.dumps(v, ensure_ascii=False, separators=(",", ":")).encode()), k) for k, v in db.items()), reverse=True)
    top = ", ".join(f"{k}={s // 1024}KB" for s, k in sizes[:5])
    check("G02", "WARN" if minified > 1_500_000 else "PASS",
          f"размер: {len(raw.encode()) / 1e6:.2f} MB (JSON), {minified / 1e6:.2f} MB (minified); крупнейшие: {top}")

    xlsx_missing = []
    if args.xlsx:
        try:
            import openpyxl
            wb = openpyxl.load_workbook(args.xlsx, read_only=True)
            sheets = set(wb.sheetnames)
            skip = {"schema_version", "updated_at", "encyclopedia_meta", "validation"}
            sheet_of = {"cable_designations": "designations_HAR", "technical_attribute_dictionary": "attribute_dictionary"}
            xlsx_missing = [k for k in db if k not in skip and sheet_of.get(k, k) not in sheets]
            check("G03", "WARN" if xlsx_missing else "PASS",
                  f"XLSX не содержит разделов JSON: {sorted(set(xlsx_missing))}")
        except Exception as exc:  # noqa: BLE001
            check("G03", "WARN", f"не удалось проверить XLSX: {exc}")

    # ---------- V: валидация и происхождение ----------
    prov_status = collections.Counter(p.get("status") for p in prov)
    check("V01", "WARN" if prov_status.get("provisional", 0) > len(prov) * 0.5 else "PASS",
          f"provenance: {dict(prov_status)}; проверено {pct(prov_status.get('verified', 0), len(prov))}%")
    used_sources = {p["source_id"] for p in prov}
    check("V02", "WARN" if len(used_sources) < len(sources) * 0.5 else "PASS",
          f"источников задействовано в provenance: {len(used_sources)}/{len(sources)}; "
          f"без source_class/source_kind: {sum(1 for s in sources if 'source_class' not in s)}")
    statuses = collections.Counter(s.get("status") for s in sources)
    unknown_status = sorted({str(k) for k in statuses if k and k not in SOURCE_STATUSES})
    empty_status = statuses.get(None, 0) + statuses.get("", 0)
    check("V03", "FAIL" if unknown_status or empty_status else "PASS",
          f"статусы источников: {len(statuses)} из словаря ({len(SOURCE_STATUSES)} значений); "
          f"неизвестные: {unknown_status or 'нет'}; пустые: {empty_status}")
    verdict_fields = [k for k in ("status", "errors", "warnings") if k in v_block]
    check("V04", "WARN" if verdict_fields else "PASS",
          "db.validation не содержит собственного вердикта" if not verdict_fields else
          f"db.validation содержит устаревший вердикт: {verdict_fields} (вердикт даёт этот скрипт)")
    stds = db.get("standards_catalog", [])
    std_statuses = collections.Counter(s.get("verification_status") for s in stds)
    empty_std = sum(1 for s in stds if not s.get("verification_status"))
    no_src_std = [s.get("standard_id") for s in stds if not s.get("source_id")]
    check("V05", "FAIL" if empty_std else "WARN" if no_src_std else "PASS",
          f"стандартов: {len(stds)}, статусов проверки: {len(std_statuses)}; без статуса: {empty_std}; "
          f"без source_id: {len(no_src_std)}" + (f" ({no_src_std})" if no_src_std else ""))

    # ---------- вывод ----------
    counts = collections.Counter(r["status"] for r in results)
    print(f"\nElectroAssist cable DB audit — {path.name} (schema {db.get('schema_version')}, {db.get('updated_at')})")
    print("=" * 100)
    for r in results:
        print(f"[{r['status']:4}] {r['code']}  {r['message']}")
    print("=" * 100)
    print(f"ИТОГО: PASS={counts['PASS']}  WARN={counts['WARN']}  FAIL={counts['FAIL']}")
    if args.json_out:
        Path(args.json_out).write_text(json.dumps({"summary": dict(counts), "results": results}, ensure_ascii=False, indent=2), encoding="utf-8")
    return 1 if counts["FAIL"] else 0


if __name__ == "__main__":
    raise SystemExit(main())
