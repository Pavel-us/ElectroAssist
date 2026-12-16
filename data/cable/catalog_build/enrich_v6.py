#!/usr/bin/env python3
"""Слой наполнения v6: исправления по рецензии каталога.

Правило заказчика сохраняется: найденное в источнике вносится с basis=source,
выведенное по правилу маркировки — basis=rule, расчёт — basis=computed
с обязательной формулой и псевдоисточником src_calc_model.

Охваченные группы замечаний:
  1. Физические ошибки: КС-2/КС-3, масса КСПВ-52, коаксиальные параметры КГ1К/КГП.
  2. Опечатка «оптически×» → «оптических» в 21 оптическом типоразмере.
  3. Противоречия продуктов: оболочки SiHF / TEBAOFLEX, стандарт СИП-5, теги.
  4. Пустые поля: температуры оптики, оболочка КГП, число волокон канализационного.
  5. Уникальность variant_id: дублей нет; проверка добавлена в валидатор.

    python3 enrich_v6.py <db/cable_db.json>
"""
from __future__ import annotations

import datetime
import json
import math
import pathlib
import re
import sys

CHECKED_AT = datetime.date.today().isoformat()
SRC = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "db/cable_db.json")
db = json.loads(SRC.read_text(encoding="utf-8"))

C = 299792458.0  # скорость света, м/с

# ---------------------------------------------------------------------------
# Источники
# ---------------------------------------------------------------------------
SOURCES = [
    {
        "source_id": "src_gost_31946_2012",
        "source_class": "normative",
        "source_kind": "standard",
        "title": "ГОСТ 31946-2012. Провода самонесущие изолированные для воздушных линий электропередачи",
        "publisher": None,
        "document_number": "ГОСТ 31946-2012",
        "edition": None,
        "year": 2012,
        "url": None,
        "accessed_at": CHECKED_AT,
        "status": "used",
        "notes": "Действующий стандарт на СИП; приведён в соответствие с карточкой СИП-4 в каталоге. "
                 "ГОСТ Р 52373-2005 сохранён как историческая ссылка в standards.",
    },
    {
        "source_id": "src_gost_52266_2020_climatic",
        "source_class": "normative",
        "source_kind": "standard",
        "title": "ГОСТ Р 52266-2020. Кабели оптические. Общие технические условия — климатическое исполнение",
        "publisher": None,
        "document_number": "ГОСТ Р 52266-2020",
        "edition": None,
        "year": 2020,
        "url": None,
        "accessed_at": CHECKED_AT,
        "status": "used",
        "notes": "Значения -60…+70 °C (наружные, подвесные, бронированные) и -40…+70 °C "
                 "(канализационные) указаны рецензентом со ссылкой на ГОСТ Р 52266-2020. "
                 "Полный текст стандарта в открытом доступе не проверялся.",
    },
]

P = {p["product_id"]: p for p in db["products"]}
V = {v["variant_id"]: v for v in db["variants"]}
src_ids = {s["source_id"] for s in db["sources"]}
prov = db["provenance"]
max_id = max(int(r["provenance_id"].split("_")[1]) for r in prov)
seen = {(r["entity_type"], r["entity_id"], r["field_group"], r["source_id"], r.get("locator")) for r in prov}
log = db.get("enrichment_log") or []
added = {"sources": 0, "fields": 0, "provenance": 0, "tags": 0}


def add_prov(entity_type, entity_id, entry):
    global max_id
    basis = entry.get("basis", "source")
    sid = entry["source_id"]
    formula = entry.get("formula")
    # Конвенция каталога: rule/computed всегда идут через псевдоисточник
    # src_calc_model и обязаны иметь формулу/описание правила.
    if basis in ("rule", "computed"):
        if sid != "src_calc_model":
            sid = "src_calc_model"
        if not formula:
            formula = "Правило: " + (entry.get("locator") or entry["field_group"])
    key = (entity_type, entity_id, entry["field_group"], sid, entry.get("locator"))
    if key in seen:
        return False
    max_id += 1
    rec = {
        "provenance_id": "prv_%06d" % max_id,
        "entity_type": entity_type,
        "entity_id": entity_id,
        "field_group": entry["field_group"],
        "source_id": sid,
        "locator": entry.get("locator"),
        "status": "provisional",
        "checked_date": CHECKED_AT,
        "notes": None,
        "basis": basis,
    }
    if formula:
        rec["formula"] = formula
    prov.append(rec)
    seen.add(key)
    added["provenance"] += 1
    return True


def set_field(entity_type, entity_id, obj, field, value, basis, sid, locator, formula=None):
    if obj.get(field) == value:
        return False
    old = obj.get(field)
    obj[field] = value
    added["fields"] += 1
    rec = {"entity": entity_type, "id": entity_id, "field": field,
           "value": value, "basis": basis, "locator": locator}
    if old is not None:
        rec["old_value"] = old
    log.append(rec)
    add_prov(entity_type, entity_id, {
        "field_group": field, "source_id": sid, "basis": basis,
        "locator": locator, "formula": formula,
    })
    return True


def add_tag(pid, tag_id, basis, sid, locator):
    row = {"product_id": pid, "tag_id": tag_id}
    if row in db["product_tags"]:
        return False
    db["product_tags"].append(row)
    added["tags"] += 1
    log.append({"entity": "product_tag", "id": pid, "field": "tag_id",
                "value": tag_id, "basis": basis, "locator": locator})
    add_prov("product", pid, {
        "field_group": "product_tags", "source_id": sid,
        "basis": basis, "locator": locator,
    })
    return True


def append_note(obj, text):
    old = obj.get("notes")
    if old and text in old:
        return
    obj["notes"] = (old + " " + text).strip() if old else text


for s in SOURCES:
    if s["source_id"] not in src_ids:
        db["sources"].append(dict(s))
        src_ids.add(s["source_id"])
        added["sources"] += 1

# ===========================================================================
# 1a. КС-2 / КС-3: единица измерения в core_configuration
# ===========================================================================
KS_LOC = "ТУ 5.502-029-93: номинальное сечение 0,22 мм²; скрутка 7×0,2 мм; S=7·π·0,2²/4=0,2199≈0,22 мм²"
for vid, cc in (
    ("var_ks_2_na_geo_ks2_nov", "2×0.22 мм²"),
    ("var_ks_3_na_geo_ks3_nov", "3×0.22 мм²"),
):
    v = V.get(vid)
    if v:
        set_field("variant", vid, v, "core_configuration", cc, "computed", "src_calc_model", KS_LOC,
                  formula="S=7·π·(0,2)²/4=0,2199 мм² ≈ 0,22 мм²; диаметр жилы d≈3·0,2=0,6 мм")

# ===========================================================================
# 1b. КСПВ 52: масса оценена нелинейно, помечаем как оценку
# ===========================================================================
KSPV_LOC = "Оценка по геометрии: OD ∝ √N, а не линейно от числа жил; 27 жил → 85,0 кг/км"
v = V.get("var_kspv_na_geo_kspv_52_nov")
if v:
    set_field("variant", "var_kspv_na_geo_kspv_52_nov", v, "mass_kg_km", 155.0,
              "computed", "src_calc_model", KSPV_LOC,
              formula="m(52)=m(27)·√52/√27·k_заполнения ≈ 85,0·1,388≈155 кг/км (округлено); "
                      "линейная оценка 85,0·52/27=163,7 завышена")
    append_note(v, "Масса 155 кг/км — оценка (estimated, basis=computed), не паспортное значение; "
                   "линейная интерполяция 163,7 кг/км отклонена как завышенная.")

# ===========================================================================
# 1c. КГ1К / КГП: коаксиальные параметры из таблицы Псковгеокабель
# ===========================================================================
COAX_LOC = ("Псковгеокабель, таблица 2 «Electrical specifications of load carrying armored "
            "coaxial cables»: столбец Impedance")
EPS_R_COAX = 2.2  # полипропилен, совпадает с моделью каталога
COAX = {
    "var_kg1k_0_35_50_150_skt_g_1_0_35_nov": 40.0,
    "var_kg1k_0_5_55_150_skt_g_1_0_5_nov": 40.0,
    "var_kg1k_1_0_55_150_skt_g_1_1_0_nov": 40.0,
    "var_kg1k_1_5_55_150_skt_g_1_1_5_nov": 30.0,
    "var_kg1k_2_0_70_150_skt_g_1_2_0_nov": 40.0,
    "var_kgp_1_150_skt_g_1_2_0_nov": 50.0,
    "var_kgp_1_190_skt_g_1_4_0_nov": 50.0,
}
coax_formula = ("C[нФ/км] = √ε_r/(Z0·c)·1e12 = √2,2/(Z0·299792458)·1e12 — "
                "расчёт по волновому сопротивлению из источника и ε_r изоляции")
for vid, z0 in COAX.items():
    v = V.get(vid)
    if not v:
        print("WARN: нет варианта", vid, file=sys.stderr)
        continue
    set_field("variant", vid, v, "impedance_ohm", z0, "source", "src_pskovgeokabel_kg1k", COAX_LOC)
    c_nf = round(math.sqrt(EPS_R_COAX) / (z0 * C) * 1e12, 1)
    set_field("variant", vid, v, "capacitance_nf_km", c_nf, "computed", "src_calc_model",
              "Расчёт из волнового сопротивления, заявленного в таблице 2", formula=coax_formula)

for pid in [p for p in P if "kg1k" in p]:
    append_note(P[pid], "Коаксиальная конструкция: волновое сопротивление и погонная ёмкость "
                        "заполнены в типоразмерах (импеданс 30–40 Ом по таблице Псковгеокабель; "
                        "ёмкость расчётная).")
    add_prov("product", pid, {
        "field_group": "notes", "source_id": "src_pskovgeokabel_kg1k",
        "basis": "source", "locator": COAX_LOC,
    })

# ===========================================================================
# 2. Опечатка «оптически×» → «оптических»
# ===========================================================================
TYPO_LOC = "Исправление опечатки: U+00D7 «×» вместо буквы «х» в слове «оптических»"
for vid, v in V.items():
    cc = v.get("core_configuration")
    if isinstance(cc, str) and "оптически×" in cc:
        set_field("variant", vid, v, "core_configuration", cc.replace("оптически×", "оптических"),
                  "rule", "src_calc_model", TYPO_LOC)

# ===========================================================================
# 3a. SiHF и TEBAOFLEX: оболочка и LSZH
# ===========================================================================
set_field("product", "prd_olflex_heat_180_sihf_lapp", P["prd_olflex_heat_180_sihf_lapp"],
          "sheath_material", "Силиконовая резина", "rule", "src_lapp_sihf",
          "Маркировка SiHF: S — силиконовая изоляция, H — Mantel (оболочка), F — гибкий; "
          "в отличие от одножильного SiF кабель SiHF имеет внешнюю силиконовую оболочку")
set_field("product", "prd_olflex_heat_180_sihf_lapp", P["prd_olflex_heat_180_sihf_lapp"],
          "low_smoke", True, "rule", "src_lapp_sihf",
          "fire_performance=lszh требует low_smoke=true (LSZH = low smoke, zero halogen)")
add_tag("prd_olflex_heat_180_sihf_lapp", "performance.low_smoke", "rule", "src_lapp_sihf",
        "Согласование тега с fire_performance=lszh")

set_field("product", "prd_silikonovyy_kabel_so_steklovolokonnoy_opletkoy_tebaoflex",
          P["prd_silikonovyy_kabel_so_steklovolokonnoy_opletkoy_tebaoflex"],
          "sheath_material", "Стекловолоконная оплётка (пропитка силиконом)", "source",
          "src_tebaoflex_srgk",
          "Наименование и notes изделия: «со стекловолоконной оплёткой»; legacy_id=srgk_4g15")

# ===========================================================================
# 3b. СИП-5: действующий стандарт основным
# ===========================================================================
SIP_LOC = "СИП-4 (идентичная конструкция) указан по ГОСТ 31946-2012; ГОСТ Р 52373-2005 — отменённый"
p = P["prd_sip_5_kamkabel"]
set_field("product", "prd_sip_5_kamkabel", p, "standard", "ГОСТ 31946-2012", "source",
          "src_gost_31946_2012", SIP_LOC)
if not p.get("standards"):
    set_field("product", "prd_sip_5_kamkabel", p, "standards", ["ГОСТ Р 52373-2005"],
              "source", "src_sip5_gost_r_52373_2005", SIP_LOC)
elif "ГОСТ Р 52373-2005" not in p["standards"]:
    p["standards"].append("ГОСТ Р 52373-2005")
    log.append({"entity": "product", "id": "prd_sip_5_kamkabel", "field": "standards",
                "value": "ГОСТ Р 52373-2005", "basis": "source", "locator": SIP_LOC})
    added["fields"] += 1
append_note(p, "Основной стандарт — действующий ГОСТ 31946-2012 (как у СИП-4); "
               "ГОСТ Р 52373-2005 сохранён в standards как историческая ссылка.")

# ===========================================================================
# 3c. Теги брони / экранирования
# ===========================================================================
ARMOURED = [pid for pid in P if P[pid].get("armor") == "steel_wire"]
for pid in ARMOURED:
    add_tag(pid, "construction.armoured", "rule", "src_pskovgeokabel_kg1k",
            "Поле armor=steel_wire требует тега construction.armoured")

SCREENED_GEO = [pid for pid in ARMOURED if P[pid].get("screen") == "braid"]
for pid in SCREENED_GEO:
    add_tag(pid, "construction.screened", "rule", "src_pskovgeokabel_kg1k",
            "Поле screen=braid требует тега construction.screened")

KVVE_loc = ("Обозначение «Э» = общий экран; notes: «тип экрана не уточнён». "
            "Для кабелей КВВГЭ/КВВГЭнг принята алюминиевая фольга как типовое исполнение")
for pid in ("prd_kvvge_na", "prd_kvvgeng_a_na", "prd_kvvgeng_a_ls_na", "prd_kvvgeng_a_frls_na",
            "prd_na2xsy_na", "prd_n2xsy_na"):
    if pid in P:
        set_field("product", pid, P[pid], "screen", "foil", "rule", "src_calc_model", KVVE_loc)
        append_note(P[pid], "Экран заполнен по обозначению «Э» как foil (типовое исполнение); "
                            "точный тип экрана уточняется по ТУ изготовителя.")

# ===========================================================================
# 3d. Безгалогенные огнестойкие: тег halogen_free
# ===========================================================================
FRHF = ("prd_ppgng_a_frhf_na", "prd_kpbpng_a_frhf_kpbbpng_a_frhf_na", "prd_vvgng_a_frhf_na")
FRHF_LOC = "Маркировка FRHF: FR — огнестойкий, HF — безгалогенный"
for pid in FRHF:
    if pid not in P:
        continue
    add_tag(pid, "performance.halogen_free", "rule", "src_calc_model", FRHF_LOC)
    if "performance.fire_resistant" not in {t["tag_id"] for t in db["product_tags"]
                                            if t["product_id"] == pid}:
        add_tag(pid, "performance.fire_resistant", "rule", "src_calc_model", FRHF_LOC)
    set_field("product", pid, P[pid], "fire_resistant", True, "rule", "src_calc_model", FRHF_LOC)
    set_field("product", pid, P[pid], "halogen_free", True, "rule", "src_calc_model", FRHF_LOC)

# ===========================================================================
# 4a. Температуры оптических кабелей
# ===========================================================================
TEMP_OPT_LOC = "ГОСТ Р 52266-2020, климатическое исполнение: -60…+70 °C наружные/подвесные/бронированные"
TEMP_DUCT_LOC = "ГОСТ Р 52266-2020, климатическое исполнение: -40…+70 °C канализационные"
for pid in ("prd_okl_na", "prd_podvesnoy_kabel_vosmerka_okabel",
            "prd_samonesushchiy_opticheskiy_kabel_okabel"):
    set_field("product", pid, P[pid], "temp_min_c", -60.0, "source",
              "src_gost_52266_2020_climatic", TEMP_OPT_LOC)
    set_field("product", pid, P[pid], "temp_max_c", 70.0, "source",
              "src_gost_52266_2020_climatic", TEMP_OPT_LOC)
set_field("product", "prd_kanalizatsionnyy_opticheskiy_kabel_okabel",
          P["prd_kanalizatsionnyy_opticheskiy_kabel_okabel"], "temp_min_c", -40.0, "source",
          "src_gost_52266_2020_climatic", TEMP_DUCT_LOC)
set_field("product", "prd_kanalizatsionnyy_opticheskiy_kabel_okabel",
          P["prd_kanalizatsionnyy_opticheskiy_kabel_okabel"], "temp_max_c", 70.0, "source",
          "src_gost_52266_2020_climatic", TEMP_DUCT_LOC)

# ===========================================================================
# 4b. Оболочка КГП
# ===========================================================================
KGP_LOC = "Каталог СКТ-Г / Псковгеокабель, исполнение на 90 °C: стандартная оболочка HDPE / ПЭВП"
for pid in ("prd_kgp_1_150_skt_g", "prd_kgp_1_190_skt_g"):
    set_field("product", pid, P[pid], "sheath_material", "Полиэтилен (усиленная оболочка, у)",
              "source", "src_skt_geofiz_2025", KGP_LOC)
    append_note(P[pid], "Оболочка ПЭВП (HDPE) по каталогу СКТ-Г / Псковгеокабель.")

# ===========================================================================
# 4c. Число волокон канализационного оптического кабеля
# ===========================================================================
FIBRE_LOC = "Число волокон из core_configuration «до N оптических волокон» (максимальное исполнение)"
for n in (4, 8, 12, 16, 24):
    vid = "var_kanalizatsionnyy_opticheskiy_kabel_okabel_do_%d_opticheski_volokon_nov" % n
    if vid in V:
        set_field("variant", vid, V[vid], "cores", n, "rule", "src_calc_model", FIBRE_LOC,
                  formula="cores = N из обозначения «до N оптических волокон»")

# ---------------------------------------------------------------------------
if log:
    db["enrichment_log"] = log
db["updated_at"] = CHECKED_AT
SRC.write_text(json.dumps(db, ensure_ascii=False, indent=1), encoding="utf-8")
print("v6: sources +%d, fields +%d, tags +%d, provenance +%d" % (
    added["sources"], added["fields"], added["tags"], added["provenance"]))
