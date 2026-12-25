#!/usr/bin/env python3
"""Слой наполнения v7: оставшиеся расхождения по второй рецензии.

  1. Экранирование силовых кабелей СН со сшитым ПЭ (ПвПу / АПвПу):
     у этих марок по ГОСТ Р 55025 медный проволочный экран является частью
     конструкции, поэтому screen='none' неверен.
  2. Теги flame_retardant / halogen_free у безгалогенных кабелей нг(А)-HF.
  3. core_configuration у КСПВ 52 — по образцу 27×0.4.
  4. cores у КГЕ 3×10 + 1×6 + 1×6 — общее число жил, а не только основные.

Провенант: rule/computed идут через src_calc_model с формулой.

    python3 enrich_v7.py <db/cable_db.json>
"""
from __future__ import annotations

import datetime
import json
import pathlib
import sys

CHECKED_AT = datetime.date.today().isoformat()
SRC = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "db/cable_db.json")
db = json.loads(SRC.read_text(encoding="utf-8"))

P = {p["product_id"]: p for p in db["products"]}
V = {v["variant_id"]: v for v in db["variants"]}
prov = db["provenance"]
max_id = max(int(r["provenance_id"].split("_")[1]) for r in prov)
seen = {(r["entity_type"], r["entity_id"], r["field_group"], r["source_id"], r.get("locator")) for r in prov}
log = db.get("enrichment_log") or []
added = {"fields": 0, "tags": 0, "provenance": 0}


def add_prov(entity_type, entity_id, field_group, basis, locator, formula):
    global max_id
    key = (entity_type, entity_id, field_group, "src_calc_model", locator)
    if key in seen:
        return
    max_id += 1
    prov.append({
        "provenance_id": "prv_%06d" % max_id,
        "entity_type": entity_type,
        "entity_id": entity_id,
        "field_group": field_group,
        "source_id": "src_calc_model",
        "locator": locator,
        "status": "provisional",
        "checked_date": CHECKED_AT,
        "notes": None,
        "basis": basis,
        "formula": formula,
    })
    seen.add(key)
    added["provenance"] += 1


def set_field(entity_type, entity_id, obj, field, value, basis, locator, formula):
    if obj.get(field) == value:
        return False
    old = obj.get(field)
    obj[field] = value
    added["fields"] += 1
    rec = {"entity": entity_type, "id": entity_id, "field": field,
           "value": value, "basis": basis, "locator": locator, "formula": formula}
    if old is not None:
        rec["old_value"] = old
    log.append(rec)
    add_prov(entity_type, entity_id, field, basis, locator, formula)
    return True


def add_tag(pid, tag_id, basis, locator, formula):
    row = {"product_id": pid, "tag_id": tag_id}
    if row in db["product_tags"]:
        return False
    db["product_tags"].append(row)
    added["tags"] += 1
    log.append({"entity": "product_tag", "id": pid, "field": "tag_id",
                "value": tag_id, "basis": basis, "locator": locator, "formula": formula})
    add_prov("product", pid, "product_tags", basis, locator, formula)
    return True


# ---------------------------------------------------------------------------
# 1. СПЭ кабели СН: медный проволочный экран по ГОСТ Р 55025
# ---------------------------------------------------------------------------
MV_LOC = "ГОСТ Р 55025 — конструкция кабелей СН с XLPE: медный проволочный экран обязателен"
MV_FORMULA = ("screen = copper_wire по правилу марки ПвПу/АПвПу (СН, XLPE): "
              "экран входит в конструкцию и не обозначается буквой Э")
for pid in ("prd_apvpu_na", "prd_apvpug_na", "prd_apvpu2g_na",
            "prd_pvpu_na", "prd_pvpug_na", "prd_pvpu2g_na"):
    p = P.get(pid)
    if not p:
        print("WARN: нет изделия", pid, file=sys.stderr)
        continue
    set_field("product", pid, p, "screen", "copper_wire", "rule", MV_LOC, MV_FORMULA)
    add_tag(pid, "construction.screened", "rule", MV_LOC, MV_FORMULA)
    old = p.get("notes")
    note = "Экран медный проволочный по ГОСТ Р 55025 (конструкция СН с XLPE)."
    if not old or note not in old:
        p["notes"] = (old + " " + note).strip() if old else note

# ---------------------------------------------------------------------------
# 2. Безгалогенные огнестойкие нг(А)-HF: недостающие теги
# ---------------------------------------------------------------------------
HF_LOC = "Обозначение нг(А)-HF: нг(А) — не распространяет горение; HF — безгалогенный"
HF_FORMULA = ("flame_retardant = true из «нг(А)»; halogen_free = true из «HF» "
              "по правилу маркировки кабелей")
for pid in ("prd_vvgng_a_hf_na", "prd_avvgng_a_hf_na", "prd_pvvgng_a_hf_na",
            "prd_vbbshvng_a_hf_na", "prd_avbbshvng_a_hf_na"):
    p = P.get(pid)
    if not p:
        print("WARN: нет изделия", pid, file=sys.stderr)
        continue
    add_tag(pid, "performance.flame_retardant", "rule", HF_LOC, HF_FORMULA)
    add_tag(pid, "performance.halogen_free", "rule", HF_LOC, HF_FORMULA)
    set_field("product", pid, p, "flame_retardant", True, "rule", HF_LOC, HF_FORMULA)
    set_field("product", pid, p, "halogen_free", True, "rule", HF_LOC, HF_FORMULA)

# ---------------------------------------------------------------------------
# 3. КСПВ 52: конфигурация жил по образцу 27-жильного варианта
# ---------------------------------------------------------------------------
KSPV_LOC = "Аналогичный вариант на 27 жил имеет core_configuration='27×0.4'; сечение 0,1257 мм²"
KSPV_FORMULA = "core_configuration = '52×0.4' по числу жил и диаметру жилы 0,4 мм из соседнего варианта"
set_field("variant", "var_kspv_na_geo_kspv_52_nov",
          V["var_kspv_na_geo_kspv_52_nov"], "core_configuration", "52×0.4",
          "rule", KSPV_LOC, KSPV_FORMULA)

# ---------------------------------------------------------------------------
# 4. КГЕ 3×10 + 1×6 + 1×6: cores = общее число жил
# ---------------------------------------------------------------------------
KGE_LOC = "core_configuration='3×10 + 1×6 + 1×6'; в других кабелях cores = сумма всех жил"
KGE_FORMULA = "cores = 3 основные + 1 нулевая + 1 заземляющая = 5"
set_field("variant", "var_kge_ge_group_3_10_1_6_1_6_nov",
          V["var_kge_ge_group_3_10_1_6_1_6_nov"], "cores", 5,
          "rule", KGE_LOC, KGE_FORMULA)

db["enrichment_log"] = log
db["updated_at"] = CHECKED_AT
SRC.write_text(json.dumps(db, ensure_ascii=False, indent=1), encoding="utf-8")
print("v7: fields +%d, tags +%d, provenance +%d" % (
    added["fields"], added["tags"], added["provenance"]))
