#!/usr/bin/env python3
"""Собирает модули данных для ElectroAssist из готового каталога v2.

    python3 emit_app_modules.py <catalog_dir> <app_dir>

Пишет в <app_dir>:
    cable-catalog-data-core.js     — таксономия, изделия, арматура, кросс-таблица
    cable-catalog-data-variants.js — типоразмеры (можно грузить отложенно)
    cable-catalog-reference.js     — справочник сопротивления IEC 60228
Провенанс в клиентские модули не попадает: он остаётся в audit/.
"""
import json
import pathlib
import sys

cat = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "cable_catalog_v2")
app = pathlib.Path(sys.argv[2] if len(sys.argv) > 2 else "cable_catalog_v2/app")

bundle = json.loads((cat / "catalog_v2.json").read_text(encoding="utf-8"))
manifest = json.loads((cat / "manifest.json").read_text(encoding="utf-8"))
refs = json.loads((cat / "modules" / "ampacity_refs.json").read_text(encoding="utf-8"))
reference = json.loads((cat / "reference" / "iec60228.json").read_text(encoding="utf-8"))

def strip_provenance(records):
    """Провенанс и расчётные входы в клиент не поставляются: остаются значения и статус."""
    out = []
    for record in records:
        item = dict(record)
        item.pop("provenance", None)
        el = item.get("electrical")
        if isinstance(el, dict) and isinstance(el.get("model"), dict):
            model = dict(el["model"])
            model.pop("inputs", None)
            model.pop("assumptions", None)
            el = dict(el)
            el["model"] = model
            item["electrical"] = el
        out.append(item)
    return out


core = {
    "schema_version": bundle["schema_version"],
    "meta": bundle["meta"],
    "enums": bundle["enums"],
    "attributes": bundle["attributes"],
    "categories": bundle["categories"],
    "manufacturers": bundle["manufacturers"],
    "families": bundle["families"],
    "products": strip_provenance(bundle["products"]),
    "standards": bundle["standards"],
    "accessories": bundle["accessories"],
    "crosswalk": bundle["crosswalk"],
    "ampacity_refs": bundle["ampacity_refs"],
    "ampacity_tables": refs["tables"],
    "placeholders": bundle["placeholders"],
    "model": bundle.get("model"),
}
variants = {"schema_version": bundle["schema_version"], "variants": strip_provenance(bundle["variants"])}


def emit(name, global_name, payload, note):
    text = (
        "/* %s\n * Сгенерировано catalog_build/emit_app_modules.py из каталога %s.\n"
        " * Правки вносятся в исходный каталог и пересобираются; файл не редактируется вручную. */\n"
        "(function(root){\n  root.%s = %s;\n})(typeof globalThis !== 'undefined' ? globalThis : "
        "(typeof window !== 'undefined' ? window : this));\n"
        % (note, bundle["schema_version"], global_name, json.dumps(payload, ensure_ascii=False, separators=(",", ":")))
    )
    path = app / name
    path.write_text(text, encoding="utf-8")
    return len(text.encode("utf-8"))


# Компактный индекс для таблицы близких кабелей под расчётами (грузится лениво).
def num(value):
    return value if isinstance(value, (int, float)) and not isinstance(value, bool) else None

standard_docs = {s["standard_id"]: s.get("document") for s in bundle["standards"]}
family_names = {f["family_id"]: (f.get("names") or {}).get("ru") or f["family_id"] for f in bundle["families"]}
product_rows = []
product_index = {}
for product in bundle["products"]:
    construction = product.get("construction") or {}
    ratings = product.get("ratings") or {}
    standards = "; ".join(dict.fromkeys(standard_docs.get(sid, sid) for sid in (product.get("standard_refs") or []) if sid))
    product_index[product["product_id"]] = len(product_rows)
    product_rows.append([
        product["product_id"], product.get("marking") or "",
        family_names.get(product["family_id"], product["family_id"]), product.get("category_id") or "",
        construction.get("conductor_material") or "", construction.get("insulation") or "",
        construction.get("conductor_class") or "", num(ratings.get("k_a_sqrt_s_mm2")),
        num(ratings.get("conductor_max_c")), standards,
    ])
variant_rows = []
for variant in bundle["variants"]:
    section = num(variant.get("cross_section_mm2"))
    if not section:
        continue
    cfg = variant.get("core_configuration") or {}
    electrical = variant.get("electrical") or {}
    dims = variant.get("dimensions") or {}
    voltage = variant.get("voltage") or {}
    variant_rows.append([
        product_index[variant["product_id"]], variant.get("cores"), section,
        num(voltage.get("u_kv")), num(dims.get("od_mm")), num(variant.get("mass_kg_km")),
        num(electrical.get("r20_ohm_km")), num(electrical.get("x_ohm_km")),
        cfg.get("display") or variant.get("designation") or "",
    ])
index_payload = {
    "schema_version": bundle["schema_version"],
    "product_fields": ["pid", "marking", "family", "category_id", "mat", "ins", "cls", "k", "tmax", "standard"],
    "variant_fields": ["product", "cores", "sec", "ukv", "od", "mass", "r20", "x", "display"],
    "products": product_rows,
    "variants": variant_rows,
}

sizes = {
    "cable-catalog-data-core.js": emit(
        "cable-catalog-data-core.js", "EACableCatalogDataCore", core,
        "Данные кабельного каталога v2: таксономия, изделия, арматура, кросс-таблица."),
    "cable-catalog-data-variants.js": emit(
        "cable-catalog-data-variants.js", "EACableCatalogDataVariants", variants,
        "Данные кабельного каталога v2: типоразмеры (отложенная загрузка)."),
    "cable-catalog-reference.js": emit(
        "cable-catalog-reference.js", "EACableCatalogReference", reference,
        "Справочник максимального сопротивления жилы при 20 °C (IEC 60228)."),
    "cable-catalog-index.js": emit(
        "cable-catalog-index.js", "EACableCatalogIndex", index_payload,
        "Компактный индекс кабелей для подбора близких типоразмеров под расчётами (ленивая загрузка)."),
}
for name, size in sizes.items():
    print("%-32s %8.0f KB" % (name, size / 1024))
print("итого %.0f KB" % (sum(sizes.values()) / 1024))
print("bundle schema", bundle["schema_version"], "manifest release", manifest["release_date"])
