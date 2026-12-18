#!/usr/bin/env python3
"""Семантическая проверка каталога v2 (после JSON Schema).

    python3 validate_catalog_v2.py <catalog_dir> [--json report.json]

Проверяет ссылочную целостность, уникальность, отсутствие внешних ссылок в
поставляемых файлах, согласованность модулей и считает полноту по профилям
семейств. Код возврата 1 при наличии FAIL.
"""
import hashlib
import json
import pathlib
import re
import sys

FAIL = "FAIL"
WARN = "WARN"
PASS = "PASS"

checks = []


def check(code, status, message):
    checks.append({"code": code, "status": status, "message": message})


def load(path):
    return json.loads(path.read_text(encoding="utf-8"))


def resolve(product, variant, path):
    """Достаёт значение по пути product.* / variant.*; None если пусто."""
    if not path:
        return None
    head, _, rest = path.partition(".")
    obj = product if head == "product" else variant if head == "variant" else None
    if obj is None:
        return None
    for part in rest.split("."):
        if obj is None:
            return None
        obj = obj.get(part) if isinstance(obj, dict) else None
    if obj in (None, "", [], {}):
        return None
    return obj


def main():
    root = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "cable_catalog_v2")
    json_out = None
    if "--json" in sys.argv:
        json_out = sys.argv[sys.argv.index("--json") + 1]

    bundle = load(root / "catalog_v2.json")
    manifest = load(root / "manifest.json")

    # --- схема -----------------------------------------------------------
    try:
        import jsonschema
        schema_path = pathlib.Path(__file__).with_name("cable_catalog_v2.schema.json")
        schema = load(schema_path)
        errors = sorted(jsonschema.Draft202012Validator(schema).iter_errors(bundle), key=lambda e: list(e.path))
        check("S01", PASS if not errors else FAIL,
              "JSON Schema: ошибок %d%s" % (len(errors), "" if not errors else " — " + str(list(errors[0].path)[:4]) + " " + errors[0].message[:120]))
    except ImportError:
        check("S01", WARN, "jsonschema не установлен: проверка схемы пропущена")

    products = bundle["products"]
    variants = bundle["variants"]
    families = bundle["families"]
    categories = bundle["categories"]
    manufacturers = bundle["manufacturers"]
    standards = bundle["standards"]
    accessories = bundle["accessories"]
    crosswalk = bundle["crosswalk"]
    placeholders = bundle["placeholders"]
    sources = bundle["sources"]
    enums = bundle["enums"]

    fam_ids = {f["family_id"] for f in families}
    cat_ids = {c["category_id"] for c in categories}
    mfr_ids = {m["manufacturer_id"] for m in manufacturers}
    std_ids = {s["standard_id"] for s in standards}
    src_ids = {s["source_id"] for s in sources}
    prod_ids = {p["product_id"] for p in products}
    var_ids = {v["variant_id"] for v in variants}
    ph_ids = {p["placeholder_id"] for p in placeholders}

    # --- ссылочная целостность -------------------------------------------
    broken = []
    for p in products:
        if p["family_id"] not in fam_ids:
            broken.append("product %s -> family %s" % (p["product_id"], p["family_id"]))
        if p["manufacturer_id"] is not None and p["manufacturer_id"] not in mfr_ids:
            broken.append("product %s -> manufacturer" % p["product_id"])
        if p.get("category_id") and p["category_id"] not in cat_ids:
            broken.append("product %s -> category" % p["product_id"])
        for sid in p["standard_refs"]:
            if sid not in std_ids:
                broken.append("product %s -> standard %s" % (p["product_id"], sid))
    for v in variants:
        if v["product_id"] not in prod_ids:
            broken.append("variant %s -> product" % v["variant_id"])
    for f in families:
        if f["category_id"] not in cat_ids:
            broken.append("family %s -> category" % f["family_id"])
        for group in f["standards"].values():
            for sid in group:
                if sid not in std_ids:
                    broken.append("family %s -> standard %s" % (f["family_id"], sid))
    for c in categories:
        if c["parent_id"] and c["parent_id"] not in cat_ids:
            broken.append("category %s -> parent" % c["category_id"])
    for a in accessories:
        if a["manufacturer_id"] and a["manufacturer_id"] not in mfr_ids:
            broken.append("accessory %s -> manufacturer" % a["accessory_id"])
    for e in crosswalk:
        if e["family_id"] and e["family_id"] not in fam_ids:
            broken.append("crosswalk %s -> family" % e["crosswalk_id"])
        for pid in e["product_ids"]:
            if pid not in prod_ids:
                broken.append("crosswalk %s -> product %s" % (e["crosswalk_id"], pid))
        for pid in e.get("placeholder_ids", []):
            if pid not in ph_ids:
                broken.append("crosswalk %s -> placeholder %s" % (e["crosswalk_id"], pid))
    amp_module = load(root / "modules" / "ampacity_refs.json")
    amp_table_ids = {t["table_id"] for t in amp_module.get("tables", [])}
    for r in bundle["ampacity_refs"]:
        if r["variant_id"] not in var_ids:
            broken.append("ampacity_ref -> variant %s" % r["variant_id"])
        for tid in r.get("table_ids", []):
            if tid not in amp_table_ids:
                broken.append("ampacity_ref -> table %s" % tid)
    for ph in placeholders:
        if ph["suggested_family_id"] and ph["suggested_family_id"] not in fam_ids:
            broken.append("placeholder %s -> family" % ph["placeholder_id"])
    for p in products + variants:
        for ref in p.get("provenance", []):
            if ref["source_id"] not in src_ids:
                broken.append("provenance -> source %s" % ref["source_id"])
    check("R01", PASS if not broken else FAIL, "ссылочная целостность: разрывов %d%s" % (len(broken), "" if not broken else " — " + broken[0]))

    # --- происхождение значений: источник / правило / расчёт --------------
    basis_bad = []
    counts_basis = {"source": 0, "rule": 0, "computed": 0}
    for rec in products + variants:
        for ref in rec.get("provenance", []):
            basis = ref.get("basis") or "source"
            counts_basis[basis] = counts_basis.get(basis, 0) + 1
            if basis in ("rule", "computed"):
                if ref["source_id"] != "src_calc_model":
                    basis_bad.append("%s: basis=%s, но source_id=%s" % (rec.get("product_id") or rec.get("variant_id"), basis, ref["source_id"]))
                if not ref.get("formula"):
                    basis_bad.append("%s: basis=%s без formula" % (rec.get("product_id") or rec.get("variant_id"), basis))
            if basis == "computed" and not ref.get("formula"):
                basis_bad.append("%s: computed без формулы" % (rec.get("product_id") or rec.get("variant_id")))
    check("B01", PASS if not basis_bad else FAIL,
          "провенанс: источник %d, правило %d, расчёт %d%s" % (
              counts_basis["source"], counts_basis["rule"], counts_basis["computed"],
              "" if not basis_bad else " — " + basis_bad[0]))

    # --- родовые ГОСТ/ТУ без заглушек производителя (правило заказчика) ---
    doc_by_id = {s["standard_id"]: s.get("document") or "" for s in standards}
    gost_re = re.compile(r"^(ГОСТ|ТУ|ОСТ)\s", re.I)
    normative_re = re.compile(r"^(ГОСТ|ТУ|ОСТ|DIN|HD|IEC|EN|ICEA|NEK)\s", re.I)
    v01_bad = []
    v01_counts = {"generic_gost": 0, "branded": 0}
    for rec in products:
        pid = rec.get("product_id") or "?"
        refs = rec.get("standard_refs") or []
        if not refs:
            v01_bad.append("%s: нет standard_refs" % pid)
            continue
        docs = [doc_by_id.get(r, r) for r in refs]
        is_gost = any(gost_re.match(doc) for doc in docs)
        is_normative = is_gost or any(normative_re.match(doc) for doc in docs)
        mid = rec.get("manufacturer_id")
        is_generic = not mid or mid == "generic"
        if is_normative and is_generic:
            v01_counts["generic_gost"] += 1
            for fld in ("mpn", "gtin"):
                if rec.get(fld) not in (None, ""):
                    v01_bad.append("%s: родовая марка ГОСТ/ТУ с заполненным %s" % (pid, fld))
            if (rec.get("fire") or {}).get("euroclass") not in (None, ""):
                v01_bad.append("%s: родовая марка ГОСТ/ТУ с euroclass" % pid)
        else:
            v01_counts["branded"] += 1
            if not isinstance(mid, str) or not mid:
                v01_bad.append("%s: нужен manufacturer_id" % pid)
        r = rec.get("ratings") or {}
        lo, hi = r.get("temp_min_c"), r.get("temp_max_c")
        if lo is not None and hi is not None and not lo < hi:
            v01_bad.append("%s: temp_min_c >= temp_max_c" % pid)
    check("V01", PASS if not v01_bad else FAIL,
          "родовые марки по стандартам без mpn/gtin/euroclass: %d; брендированных: %d%s" % (
              v01_counts["generic_gost"], v01_counts["branded"],
              "" if not v01_bad else " — " + v01_bad[0]))

    # --- уникальность -----------------------------------------------------
    dup_marking = [k for k, c in _counter((p["marking"], p["manufacturer_id"]) for p in products).items() if c > 1]
    dup_var = [k for k, c in _counter(
        (v["product_id"], (v.get("core_configuration") or {}).get("display") if v.get("core_configuration") else v.get("designation"),
         (v.get("voltage") or {}).get("u_kv"))
        for v in variants).items() if c > 1]
    dup_ids = [k for k, c in _counter(v["variant_id"] for v in variants).items() if c > 1]
    check("U01", PASS if not dup_marking else WARN, "дубли «марка + изготовитель»: %d" % len(dup_marking))
    check("U02", PASS if not dup_var else FAIL, "дубли типоразмеров внутри изделия: %d%s" % (len(dup_var), "" if not dup_var else " — " + str(dup_var[0])))
    check("U03", PASS if not dup_ids else FAIL,
          "дубли variant_id (ключ SQL/индекса): %d%s" % (len(dup_ids), "" if not dup_ids else " — " + str(dup_ids[0])))

    # --- внешние ссылки в поставляемых файлах -----------------------------
    url_re = re.compile(r"https?://")
    leaked = []
    shipped = [root / "catalog_v2.json", root / "manifest.json"] + sorted((root / "modules").glob("*.json")) + sorted((root / "reference").glob("*.json"))
    for path in shipped:
        if url_re.search(path.read_text(encoding="utf-8")):
            leaked.append(path.name)
    check("X01", PASS if not leaked else FAIL, "внешние ссылки в поставляемых файлах: %d%s" % (len(leaked), "" if not leaked else " — " + ", ".join(leaked)))

    # --- оптика -----------------------------------------------------------
    bad_optical = []
    for v in variants:
        if "оптически×" in json.dumps(v, ensure_ascii=False):
            bad_optical.append(v["variant_id"])
        if v.get("optical") and v["optical"].get("fibre_count") is None:
            attrs = v.get("attrs", {})
            if attrs.get("fibre_count_max") is None and attrs.get("fibre_count_min") is None:
                bad_optical.append(v["variant_id"])
    check("O01", PASS if not bad_optical else FAIL, "оптические варианты без числа волокон: %d" % len(bad_optical))

    # --- cores == сумме по конфигурации -----------------------------------
    bad_cores = []
    for v in variants:
        cfg = v.get("core_configuration")
        if not cfg:
            continue
        total = (cfg.get("main_cores") or 0) + (cfg.get("neutral_count") or 0) + (cfg.get("pe_count") or 0)
        if v.get("cores") != total:
            bad_cores.append(v["variant_id"])
    check("C01", PASS if not bad_cores else FAIL, "cores ≠ сумме жил в конфигурации: %d" % len(bad_cores))

    # --- enum-значения ----------------------------------------------------
    enum_fields = [
        ("construction", "conductor_material", "conductor_material"),
        ("construction", "insulation", "insulation"),
        ("construction", "sheath", "sheath"),
        ("construction", "armor", "armor"),
        ("construction", "screen", "screen"),
    ]
    bad_enum = []
    for p in products:
        for section, field, enum_key in enum_fields:
            value = p[section].get(field)
            if value is not None and value not in enums[enum_key]:
                bad_enum.append("%s.%s=%s" % (p["product_id"], field, value))
        vs = p["ratings"].get("voltage_system")
        if vs is not None and vs not in enums["voltage_system"]:
            bad_enum.append("%s.voltage_system=%s" % (p["product_id"], vs))
    for f in families:
        if f["profile_group"] not in enums["profile_group"]:
            bad_enum.append("%s.profile_group" % f["family_id"])
        if f["ampacity_policy"] not in enums["ampacity_policy"]:
            bad_enum.append("%s.ampacity_policy" % f["family_id"])
    for a in accessories:
        if a["thread_system"] and a["thread_system"] not in enums["thread_system"]:
            bad_enum.append("%s.thread_system" % a["accessory_id"])
    check("E01", PASS if not bad_enum else FAIL, "значения вне enum: %d%s" % (len(bad_enum), "" if not bad_enum else " — " + bad_enum[0]))

    # --- расчётная модель --------------------------------------------------
    bad_model = []
    computed = 0
    optical_with_el = 0
    for v in variants:
        el = v.get("electrical")
        if not el:
            continue
        computed += 1
        model = el.get("model") or {}
        if model.get("method") != "computed":
            bad_model.append("%s.method" % v["variant_id"])
        if model.get("confidence") not in ("medium", "low", "high"):
            bad_model.append("%s.confidence" % v["variant_id"])
        for field in ("r20_ohm_km", "r90_ohm_km", "x_ohm_km", "c_nf_km"):
            if not el.get(field) or el[field] <= 0:
                bad_model.append("%s.%s" % (v["variant_id"], field))
        if el.get("r90_ohm_km") and el.get("r20_ohm_km") and el["r90_ohm_km"] <= el["r20_ohm_km"]:
            bad_model.append("%s.r90<=r20" % v["variant_id"])
        if not (model.get("inputs") or {}).get("insulation_thickness_mm"):
            bad_model.append("%s.no_thickness" % v["variant_id"])
    for p in products:
        if (p["ratings"] or {}).get("voltage_system") == "optical":
            if any(v.get("electrical") for v in variants if v["product_id"] == p["product_id"]):
                optical_with_el += 1
    check("E02", PASS if not bad_model and not optical_with_el else FAIL,
          "расчётная модель: посчитано %d, ошибок %d, оптических с электрикой %d%s" % (
              computed, len(bad_model), optical_with_el, "" if not bad_model else " — " + bad_model[0]))

    # --- числовая гигиена -------------------------------------------------
    bad_num = []
    for v in variants:
        for field in ("cross_section_mm2", "mass_kg_km"):
            if v.get(field) is not None and v[field] <= 0:
                bad_num.append("%s.%s" % (v["variant_id"], field))
        od = (v.get("dimensions") or {}).get("od_mm")
        if od is not None and od <= 0:
            bad_num.append("%s.od" % v["variant_id"])
    check("N01", PASS if not bad_num else FAIL, "неположительные размеры/масса: %d" % len(bad_num))

    # --- согласованность модулей с bundle ---------------------------------
    mismatch = []
    modules_dir = root / "modules"
    tax = load(modules_dir / "taxonomy.json")
    for key in ("categories", "families", "enums", "attributes", "standards"):
        if tax[key] != bundle[key]:
            mismatch.append("taxonomy." + key)
    if load(modules_dir / "products.json")["products"] != products:
        mismatch.append("products")
    if load(modules_dir / "accessories.json")["accessories"] != accessories:
        mismatch.append("accessories")
    if load(modules_dir / "placeholders.json")["placeholders"] != placeholders:
        mismatch.append("placeholders")
    if load(modules_dir / "crosswalk.json")["crosswalk"] != crosswalk:
        mismatch.append("crosswalk")
    if load(modules_dir / "ampacity_refs.json")["links"] != bundle["ampacity_refs"]:
        mismatch.append("ampacity_refs")
    rebuilt = []
    for path in sorted(modules_dir.glob("variants_*.json")):
        rebuilt.extend(load(path)["variants"])
    if sorted(v["variant_id"] for v in rebuilt) != sorted(var_ids):
        mismatch.append("variants")
    check("M01", PASS if not mismatch else FAIL, "модули совпадают с bundle: %s" % ("да" if not mismatch else ", ".join(mismatch)))

    # --- счётчики манифеста ------------------------------------------------
    counts = manifest["counts"]
    expected = {"products": len(products), "variants": len(variants), "families": len(families),
                "categories": len(categories), "standards": len(standards), "accessories": len(accessories),
                "placeholders": len(placeholders), "crosswalk": len(crosswalk)}
    bad_counts = {k: (counts.get(k), v) for k, v in expected.items() if counts.get(k) != v}
    check("M02", PASS if not bad_counts else FAIL, "счётчики манифеста: %s" % ("совпадают" if not bad_counts else bad_counts))

    # --- контрольные суммы манифеста ---------------------------------------
    bad_sums = []
    man_files = manifest.get("files", {})
    for name, meta in man_files.items():
        p = root / name
        if not p.exists():
            bad_sums.append("%s: нет файла" % name)
            continue
        data = p.read_bytes()
        if meta.get("bytes") != len(data):
            bad_sums.append("%s: размер %s ≠ %d" % (name, meta.get("bytes"), len(data)))
        elif meta.get("sha256") != hashlib.sha256(data).hexdigest():
            bad_sums.append("%s: sha256" % name)
    check("M03", PASS if not bad_sums else FAIL,
          "контрольные суммы манифеста: %s" % (
              "совпадают (%d файлов)" % len(man_files) if not bad_sums
              else "%d расхождений: %s" % (len(bad_sums), ", ".join(bad_sums[:5]))))

    # --- полнота по профилям ----------------------------------------------
    variants_by_product = {}
    for v in variants:
        variants_by_product.setdefault(v["product_id"], []).append(v)
    total_required = 0
    total_filled = 0
    family_fill = {}
    for f in families:
        fprods = [p for p in products if p["family_id"] == f["family_id"]]
        if not fprods:
            continue
        filled = 0
        required = 0
        for p in fprods:
            pvars = variants_by_product.get(p["product_id"], [])
            for path in f["required_attributes"]:
                required += 1
                if any(resolve(p, v, path) is not None for v in pvars):
                    filled += 1
        family_fill[f["family_id"]] = round(100.0 * filled / required) if required else 100
        total_required += required
        total_filled += filled
    overall = round(100.0 * total_filled / total_required) if total_required else 100
    check("P01", PASS if overall >= 80 else WARN if overall >= 50 else FAIL,
          "полнота обязательных атрибутов по семействам с изделиями: %d%% (%d из %d)" % (overall, total_filled, total_required))

    # --- покрытие ----------------------------------------------------------
    families_with_products = len({p["family_id"] for p in products})
    check("P02", WARN, "семейств с изделиями: %d из %d (%.0f%%); заготовок: %d" % (
        families_with_products, len(families), 100.0 * families_with_products / len(families), len(placeholders)))

    # --- итог --------------------------------------------------------------
    fails = [c for c in checks if c["status"] == FAIL]
    warns = [c for c in checks if c["status"] == WARN]
    for c in checks:
        print("%-4s %-4s %s" % (c["code"], c["status"], c["message"]))
    print("ИТОГО: PASS %d, WARN %d, FAIL %d" % (len(checks) - len(fails) - len(warns), len(warns), len(fails)))

    if json_out:
        pathlib.Path(json_out).write_text(json.dumps(
            {"checks": checks, "completeness": {"overall_percent": overall, "families": family_fill},
             "counts": counts}, ensure_ascii=False, indent=2), encoding="utf-8")
    return 1 if fails else 0


def _counter(items):
    import collections
    return collections.Counter(items)


if __name__ == "__main__":
    sys.exit(main())
