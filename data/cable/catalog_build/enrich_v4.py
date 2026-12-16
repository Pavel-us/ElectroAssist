#!/usr/bin/env python3
"""Enrichment v4: геофизические, сейсмические и взрывные кабели/провода, серии КГ1К/КГП.

    python3 enrich_v4.py <cable_db.json> [--dry-run]

Источник данных — сводная спецификация заказчика (12 записей JSON): марка,
ТУ/ГОСТ, материал и геометрия жилы, изоляция (материал, толщина, ε), оболочка,
R20, напряжение, температурный диапазон. Для серий КГ1К/КГП она уточняет
конструкцию уже заведённых изделий (изоляция по температурному классу, экран).

Правило то же, что в v3:
  * basis="source"   — значение взято из источника;
  * basis="rule"     — нормативное правило/классификация по маркировке;
  * basis="computed" — расчёт по формуле (обязательны formula и src_calc_model).
Повторный запуск идемпотентен; журнал наполнения дополняется, а не перезаписывается.
"""
import argparse
import json
import math
import pathlib
import re
import sys

HERE = pathlib.Path(__file__).resolve().parent
CHECKED_AT = "2026-12-15"

SOURCE = {
    "source_id": "src_geo_spec_v2",
    "source_class": "reference",
    "source_kind": "reference",
    "title": "Сводная спецификация заказчика: геофизические, сейсмические и взрывные кабели и провода (12 марок)",
    "publisher": None,
    "document_number": None,
    "edition": None,
    "year": 2026,
    "url": None,
    "accessed_at": CHECKED_AT,
    "status": "used",
    "notes": "Передана заказчиком как JSON: марка, ТУ/ГОСТ, материал и геометрия жилы (сечение или диаметр, число жил, повив), изоляция (материал, толщина, ε), оболочка, R20, напряжение, температуры. Закрывает 12 карточек, ранее пустых по конструкции; для серий КГ1К/КГП уточняет изоляцию по температурному классу и экран.",
}

STANDARDS = [
    ("ТУ 16.К79-006-88", "ТУ", "Кабели и провода геофизические (ГПМП, ГПСМП, ГПСМПО, ГСП)",
     "Конструкция, R20, напряжение и температуры геофизических проводов", "src_geo_spec_v2"),
    ("ТУ 16-505.148-75", "ТУ", "Кабели сейсмические КСПВ",
     "Многожильные сейсмические кабели с ПЭ-изоляцией и ПВХ-оболочкой", "src_geo_spec_v2"),
    ("ТУ 16-505.776-75", "ТУ", "Кабели сейсмические КЦПВ-74",
     "74-жильный сейсмический кабель (37 пар) с ПЭ-изоляцией и ПВХ-оболочкой", "src_geo_spec_v2"),
    ("ТУ 5.502-029-93", "ТУ", "Кабели сейсмические КС-2, КС-3",
     "Маложильные сейсмические кабели с изоляцией Ф-4МБ и оболочкой из ТПУ", "src_geo_spec_v2"),
    ("ГОСТ 6285-74", "ГОСТ", "Провода для промышленных взрывных работ. Технические условия",
     "Медные однопроволочные провода с ПЭ-изоляцией: диаметры 0,5 / 0,7 / 0,8 мм, R20, 380 В", "src_geo_spec_v2"),
]

# --------------------------------------------------------------------------
# Факты по изделиям (9 марок -> 12 карточек)
# --------------------------------------------------------------------------

GEO_STD = "ТУ 16.К79-006-88"
NOTE_GEO = ("Изготовитель в источнике не указан. Конструкция, R20, напряжение и температуры — "
            "по сводной спецификации заказчика (src_geo_spec_v2); перед нормативным применением "
            "сверить с текстом ТУ.")

PRODUCT_FACTS = [
    {
        "product_id": "prd_gpmp_na",
        "fields": {
            "conductor_material": "cu", "conductor_class": "2",
            "insulation_material": "pe", "sheath_material": "Без оболочки",
            "armor": "none", "screen": "none",
            "temp_min_c": -50, "temp_max_c": 50, "max_conductor_temp_c": 70,
            "voltage_class": "lv", "standard": GEO_STD, "application_group": "geophysical_field",
        },
        "notes": NOTE_GEO,
        "prov": [
            {"source_id": "src_geo_spec_v2", "field_group": "construction", "basis": "source",
             "locator": "ГПМП: жила медная многопроволочная 1×6,0 мм²; изоляция ПЭ 1,2 мм; оболочки нет"},
            {"source_id": "src_geo_spec_v2", "field_group": "ratings", "basis": "source",
             "locator": "temp_range_c = [−50; +50] °C; voltage_ac_v = 500 В"},
            {"source_id": "src_geo_spec_v2", "field_group": "standards", "basis": "source",
             "locator": "standard = ТУ 16.К79-006-88"},
            {"source_id": "src_calc_model", "field_group": "classification", "basis": "rule",
             "locator": "класс жилы по сопоставлению R20 с IEC 60228: жила многопроволочная, 6 мм²",
             "formula": "R20(источник)=2,94 Ом/км ≤ 3,08 Ом/км (IEC 60228, класс 2, 6 мм²) → класс 2"},
            {"source_id": "src_calc_model", "field_group": "ratings", "basis": "rule",
             "locator": "длительно допустимая температура жилы для ПЭ-изоляции",
             "formula": "insulation=pe → conductor_max_c=70 (model_params.temperature_limits.pe)"},
        ],
    },
    {
        "product_id": "prd_gpsmp_na",
        "fields": {
            "conductor_material": "bimetal",
            "insulation_material": "pe", "sheath_material": "Без оболочки",
            "armor": "none", "screen": "none",
            "temp_min_c": -50, "temp_max_c": 50, "max_conductor_temp_c": 70,
            "voltage_class": "lv", "standard": GEO_STD, "application_group": "geophysical_field",
        },
        "notes": NOTE_GEO,
        "prov": [
            {"source_id": "src_geo_spec_v2", "field_group": "construction", "basis": "source",
             "locator": "ГПСМП: биметаллическая жила 12Cu+7Fe, 1×4,0 мм²; изоляция ПЭ; оболочки нет"},
            {"source_id": "src_geo_spec_v2", "field_group": "ratings", "basis": "source",
             "locator": "temp_range_c = [−50; +50] °C; voltage_ac_v = 500 В"},
            {"source_id": "src_geo_spec_v2", "field_group": "standards", "basis": "source",
             "locator": "standard = ТУ 16.К79-006-88"},
            {"source_id": "src_calc_model", "field_group": "classification", "basis": "rule",
             "locator": "класс жилы не присваивается: IEC 60228 нормирует классы только для медных и алюминиевых жил",
             "formula": "material=bimetal (12Cu+7Fe) → conductor_class=null; сопротивление берётся из источника (R20)"},
            {"source_id": "src_calc_model", "field_group": "ratings", "basis": "rule",
             "locator": "длительно допустимая температура жилы для ПЭ-изоляции",
             "formula": "insulation=pe → conductor_max_c=70 (model_params.temperature_limits.pe)"},
        ],
    },
    {
        "product_id": "prd_gpsmpo_na",
        "fields": {
            "conductor_material": "bimetal",
            "insulation_material": "pe", "sheath_material": "Без оболочки",
            "armor": "none", "screen": "none",
            "temp_min_c": -50, "temp_max_c": 50, "max_conductor_temp_c": 70,
            "voltage_class": "lv", "standard": GEO_STD, "application_group": "geophysical_field",
        },
        "notes": NOTE_GEO,
        "prov": [
            {"source_id": "src_geo_spec_v2", "field_group": "construction", "basis": "source",
             "locator": "ГПСМПО: биметаллическая жила 12Cu+7Fe, 1×1,0 мм²; изоляция ПЭ; оболочки нет"},
            {"source_id": "src_geo_spec_v2", "field_group": "ratings", "basis": "source",
             "locator": "temp_range_c = [−50; +50] °C; voltage_ac_v = 500 В"},
            {"source_id": "src_geo_spec_v2", "field_group": "standards", "basis": "source",
             "locator": "standard = ТУ 16.К79-006-88"},
            {"source_id": "src_calc_model", "field_group": "classification", "basis": "rule",
             "locator": "класс жилы не присваивается: биметаллическая жила",
             "formula": "material=bimetal (12Cu+7Fe) → conductor_class=null; R20 из источника"},
            {"source_id": "src_calc_model", "field_group": "ratings", "basis": "rule",
             "locator": "длительно допустимая температура жилы для ПЭ-изоляции",
             "formula": "insulation=pe → conductor_max_c=70 (model_params.temperature_limits.pe)"},
        ],
    },
    {
        "product_id": "prd_gsp_0_5_na",
        "fields": {
            "conductor_material": "bimetal",
            "insulation_material": "pe", "sheath_material": "Без оболочки",
            "armor": "none", "screen": "none",
            "temp_min_c": -50, "temp_max_c": 50, "max_conductor_temp_c": 70,
            "voltage_class": "lv", "standard": GEO_STD, "application_group": "geophysical_field",
        },
        "notes": NOTE_GEO,
        "prov": [
            {"source_id": "src_geo_spec_v2", "field_group": "construction", "basis": "source",
             "locator": "ГСП 0,5: биметаллическая жила 4Cu+3Fe, 1×0,5 мм²; изоляция ПЭ 0,6 мм; оболочки нет"},
            {"source_id": "src_geo_spec_v2", "field_group": "ratings", "basis": "source",
             "locator": "temp_range_c = [−50; +50] °C; voltage_ac_v = 380 В"},
            {"source_id": "src_geo_spec_v2", "field_group": "standards", "basis": "source",
             "locator": "standard = ТУ 16.К79-006-88"},
            {"source_id": "src_calc_model", "field_group": "classification", "basis": "rule",
             "locator": "класс жилы не присваивается: биметаллическая жила",
             "formula": "material=bimetal (4Cu+3Fe) → conductor_class=null; R20 из источника"},
            {"source_id": "src_calc_model", "field_group": "ratings", "basis": "rule",
             "locator": "длительно допустимая температура жилы для ПЭ-изоляции",
             "formula": "insulation=pe → conductor_max_c=70 (model_params.temperature_limits.pe)"},
        ],
    },
    {
        "product_id": "prd_gsp_0_35_na",
        "fields": {
            "conductor_material": "bimetal",
            "insulation_material": "pe", "sheath_material": "Без оболочки",
            "armor": "none", "screen": "none",
            "temp_min_c": -50, "temp_max_c": 50, "max_conductor_temp_c": 70,
            "voltage_class": "lv", "standard": GEO_STD, "application_group": "geophysical_field",
        },
        "notes": NOTE_GEO,
        "prov": [
            {"source_id": "src_geo_spec_v2", "field_group": "construction", "basis": "source",
             "locator": "ГСП 0,35: биметаллическая жила 1Cu+6Fe, 1×0,35 мм²; изоляция ПЭ 0,4 мм; оболочки нет"},
            {"source_id": "src_geo_spec_v2", "field_group": "ratings", "basis": "source",
             "locator": "temp_range_c = [−50; +50] °C; voltage_ac_v = 380 В"},
            {"source_id": "src_geo_spec_v2", "field_group": "standards", "basis": "source",
             "locator": "standard = ТУ 16.К79-006-88"},
            {"source_id": "src_calc_model", "field_group": "classification", "basis": "rule",
             "locator": "класс жилы не присваивается: биметаллическая жила",
             "formula": "material=bimetal (1Cu+6Fe) → conductor_class=null; R20 из источника"},
            {"source_id": "src_calc_model", "field_group": "ratings", "basis": "rule",
             "locator": "длительно допустимая температура жилы для ПЭ-изоляции",
             "formula": "insulation=pe → conductor_max_c=70 (model_params.temperature_limits.pe)"},
        ],
    },
    {
        "product_id": "prd_kspv_na",
        "fields": {
            "conductor_material": "bimetal",
            "insulation_material": "pe", "sheath_material": "ПВХ пластикат",
            "armor": "none", "screen": "none",
            "temp_min_c": -40, "temp_max_c": 50, "max_conductor_temp_c": 70,
            "standard": "ТУ 16-505.148-75", "application_group": "seismic",
        },
        "notes": NOTE_GEO,
        "prov": [
            {"source_id": "src_geo_spec_v2", "field_group": "construction", "basis": "source",
             "locator": "КСПВ: биметаллическая жила (сталь-медь) диаметром 0,4 мм; изоляция ПЭ; оболочка ПВХ"},
            {"source_id": "src_geo_spec_v2", "field_group": "ratings", "basis": "source",
             "locator": "temp_range_c = [−40; +50] °C"},
            {"source_id": "src_geo_spec_v2", "field_group": "standards", "basis": "source",
             "locator": "standard = ТУ 16-505.148-75"},
            {"source_id": "src_calc_model", "field_group": "classification", "basis": "rule",
             "locator": "класс жилы не присваивается: биметаллическая жила",
             "formula": "material=bimetal → conductor_class=null; R20 из источника"},
            {"source_id": "src_calc_model", "field_group": "ratings", "basis": "rule",
             "locator": "длительно допустимая температура жилы для ПЭ-изоляции",
             "formula": "insulation=pe → conductor_max_c=70 (model_params.temperature_limits.pe)"},
        ],
    },
    {
        "product_id": "prd_ktspv_74_na",
        "fields": {
            "conductor_material": "bimetal",
            "insulation_material": "pe", "sheath_material": "ПВХ пластикат",
            "armor": "none", "screen": "none",
            "temp_min_c": -40, "temp_max_c": 60, "max_conductor_temp_c": 70,
            "standard": "ТУ 16-505.776-75", "application_group": "seismic",
        },
        "notes": NOTE_GEO,
        "prov": [
            {"source_id": "src_geo_spec_v2", "field_group": "construction", "basis": "source",
             "locator": "КЦПВ-74: 74 биметаллические жилы (37 пар) диаметром 0,5 мм; изоляция ПЭ; оболочка ПВХ"},
            {"source_id": "src_geo_spec_v2", "field_group": "ratings", "basis": "source",
             "locator": "temp_range_c = [−40; +60] °C"},
            {"source_id": "src_geo_spec_v2", "field_group": "standards", "basis": "source",
             "locator": "standard = ТУ 16-505.776-75"},
            {"source_id": "src_calc_model", "field_group": "classification", "basis": "rule",
             "locator": "класс жилы не присваивается: биметаллическая жила",
             "formula": "material=bimetal → conductor_class=null; R20 из источника"},
            {"source_id": "src_calc_model", "field_group": "ratings", "basis": "rule",
             "locator": "длительно допустимая температура жилы для ПЭ-изоляции",
             "formula": "insulation=pe → conductor_max_c=70 (model_params.temperature_limits.pe)"},
        ],
    },
    {
        "product_id": "prd_ks_2_na",
        "fields": {
            "conductor_material": "bimetal",
            "insulation_material": "ptfe", "sheath_material": "Полиуретан (ТПУ)",
            "armor": "none", "screen": "none",
            "temp_min_c": -50, "temp_max_c": 80, "max_conductor_temp_c": 80,
            "standard": "ТУ 5.502-029-93", "application_group": "seismic",
        },
        "notes": NOTE_GEO,
        "prov": [
            {"source_id": "src_geo_spec_v2", "field_group": "construction", "basis": "source",
             "locator": "КС-2: 2 биметаллические жилы; изоляция Ф-4МБ (FEP) 0,3 мм; оболочка ТПУ 1,1 мм; D=5,34 мм"},
            {"source_id": "src_geo_spec_v2", "field_group": "ratings", "basis": "source",
             "locator": "temp_range_c = [−50; +80] °C"},
            {"source_id": "src_geo_spec_v2", "field_group": "standards", "basis": "source",
             "locator": "standard = ТУ 5.502-029-93"},
            {"source_id": "src_calc_model", "field_group": "classification", "basis": "rule",
             "locator": "класс жилы не присваивается: биметаллическая жила",
             "formula": "material=bimetal → conductor_class=null; R20 из источника"},
            {"source_id": "src_calc_model", "field_group": "ratings", "basis": "rule",
             "locator": "отдельная температура жилы в источнике не указана — принята по максимальной температуре кабеля",
             "formula": "conductor_max_c = temp_max_c = 80 °C (перечень заказчика)"},
        ],
    },
    {
        "product_id": "prd_ks_3_na",
        "fields": {
            "conductor_material": "bimetal",
            "insulation_material": "ptfe", "sheath_material": "Полиуретан (ТПУ)",
            "armor": "none", "screen": "none",
            "temp_min_c": -50, "temp_max_c": 80, "max_conductor_temp_c": 80,
            "standard": "ТУ 5.502-029-93", "application_group": "seismic",
        },
        "notes": NOTE_GEO,
        "prov": [
            {"source_id": "src_geo_spec_v2", "field_group": "construction", "basis": "source",
             "locator": "КС-3: 3 биметаллические жилы; изоляция Ф-4МБ (FEP) 0,3 мм; оболочка ТПУ 1,1 мм; D=5,34 мм"},
            {"source_id": "src_geo_spec_v2", "field_group": "ratings", "basis": "source",
             "locator": "temp_range_c = [−50; +80] °C"},
            {"source_id": "src_geo_spec_v2", "field_group": "standards", "basis": "source",
             "locator": "standard = ТУ 5.502-029-93"},
            {"source_id": "src_calc_model", "field_group": "classification", "basis": "rule",
             "locator": "класс жилы не присваивается: биметаллическая жила",
             "formula": "material=bimetal → conductor_class=null; R20 из источника"},
            {"source_id": "src_calc_model", "field_group": "ratings", "basis": "rule",
             "locator": "отдельная температура жилы в источнике не указана — принята по максимальной температуре кабеля",
             "formula": "conductor_max_c = temp_max_c = 80 °C (перечень заказчика)"},
        ],
    },
    {
        "product_id": "prd_vp_0_5_na",
        "fields": {
            "conductor_material": "cu", "conductor_class": "1",
            "insulation_material": "pe", "sheath_material": "Без оболочки",
            "armor": "none", "screen": "none",
            "temp_min_c": -60, "temp_max_c": 50, "max_conductor_temp_c": 70,
            "voltage_class": "lv", "standard": "ГОСТ 6285-74", "application_group": "blasting",
        },
        "notes": NOTE_GEO,
        "prov": [
            {"source_id": "src_geo_spec_v2", "field_group": "construction", "basis": "source",
             "locator": "ВП 1×0,5: медная однопроволочная жила 0,5 мм; изоляция ПЭ 0,35 мм; оболочки нет"},
            {"source_id": "src_geo_spec_v2", "field_group": "ratings", "basis": "source",
             "locator": "temp_range_c = [−60; +50] °C; 380 В переменного тока; 1500 В импульсное постоянное"},
            {"source_id": "src_geo_spec_v2", "field_group": "standards", "basis": "source",
             "locator": "standard = ГОСТ 6285-74"},
            {"source_id": "src_calc_model", "field_group": "classification", "basis": "rule",
             "locator": "однопроволочная жила → класс 1 по ГОСТ 22483/IEC 60228",
             "formula": "conductor.material=copper_solid → conductor_class=1"},
            {"source_id": "src_calc_model", "field_group": "ratings", "basis": "rule",
             "locator": "длительно допустимая температура жилы для ПЭ-изоляции",
             "formula": "insulation=pe → conductor_max_c=70 (model_params.temperature_limits.pe)"},
        ],
    },
    {
        "product_id": "prd_vp_0_8_na",
        "fields": {
            "conductor_material": "cu", "conductor_class": "1",
            "insulation_material": "pe", "sheath_material": "Без оболочки",
            "armor": "none", "screen": "none",
            "temp_min_c": -60, "temp_max_c": 50, "max_conductor_temp_c": 70,
            "voltage_class": "lv", "standard": "ГОСТ 6285-74", "application_group": "blasting",
        },
        "notes": NOTE_GEO,
        "prov": [
            {"source_id": "src_geo_spec_v2", "field_group": "construction", "basis": "source",
             "locator": "ВП 1×0,8: медная однопроволочная жила 0,8 мм; изоляция ПЭ 0,60 мм; оболочки нет"},
            {"source_id": "src_geo_spec_v2", "field_group": "ratings", "basis": "source",
             "locator": "temp_range_c = [−60; +50] °C; 380 В переменного тока; 1500 В импульсное постоянное"},
            {"source_id": "src_geo_spec_v2", "field_group": "standards", "basis": "source",
             "locator": "standard = ГОСТ 6285-74"},
            {"source_id": "src_calc_model", "field_group": "classification", "basis": "rule",
             "locator": "однопроволочная жила → класс 1 по ГОСТ 22483/IEC 60228",
             "formula": "conductor.material=copper_solid → conductor_class=1"},
            {"source_id": "src_calc_model", "field_group": "ratings", "basis": "rule",
             "locator": "длительно допустимая температура жилы для ПЭ-изоляции",
             "formula": "insulation=pe → conductor_max_c=70 (model_params.temperature_limits.pe)"},
        ],
    },
    {
        "product_id": "prd_vp_2kh0_7_na",
        "fields": {
            "conductor_material": "cu", "conductor_class": "1",
            "insulation_material": "pe", "sheath_material": "Без оболочки",
            "armor": "none", "screen": "none",
            "temp_min_c": -60, "temp_max_c": 50, "max_conductor_temp_c": 70,
            "voltage_class": "lv", "standard": "ГОСТ 6285-74", "application_group": "blasting",
        },
        "notes": NOTE_GEO,
        "prov": [
            {"source_id": "src_geo_spec_v2", "field_group": "construction", "basis": "source",
             "locator": "ВП 2×0,7: две медные однопроволочные жилы 0,7 мм; изоляция ПЭ 0,60 мм; оболочки нет"},
            {"source_id": "src_geo_spec_v2", "field_group": "ratings", "basis": "source",
             "locator": "temp_range_c = [−60; +50] °C; 380 В переменного тока; 1500 В импульсное постоянное"},
            {"source_id": "src_geo_spec_v2", "field_group": "standards", "basis": "source",
             "locator": "standard = ГОСТ 6285-74"},
            {"source_id": "src_calc_model", "field_group": "classification", "basis": "rule",
             "locator": "однопроволочная жила → класс 1 по ГОСТ 22483/IEC 60228",
             "formula": "conductor.material=copper_solid → conductor_class=1"},
            {"source_id": "src_calc_model", "field_group": "ratings", "basis": "rule",
             "locator": "длительно допустимая температура жилы для ПЭ-изоляции",
             "formula": "insulation=pe → conductor_max_c=70 (model_params.temperature_limits.pe)"},
        ],
    },
]

# --------------------------------------------------------------------------
# Серии КГ1К/КГП: уточнение уже заведённых изделий (7 карточек)
# --------------------------------------------------------------------------

KG1K_IDS = [
    "prd_kg1k_0_35_50_150_skt_g", "prd_kg1k_0_5_55_150_skt_g",
    "prd_kg1k_1_0_55_150_skt_g", "prd_kg1k_1_5_55_150_skt_g",
    "prd_kg1k_2_0_70_150_skt_g",
]

SERIES_FACTS = {}
for _pid in KG1K_IDS:
    SERIES_FACTS[_pid] = {
        "fields": {"insulation_material": "pp", "screen": "braid", "temp_min_c": -50},
        "overrides": {"max_conductor_temp_c": 150},
        "note_append": (" Серия КГ1К-150: изоляция ПП (полипропилен), экран — медная оплётка, "
                        "токопроводящая жила медная; температура жилы 150 °C по спецификации заказчика "
                        "(температура эксплуатации 90 °C — по каталогу изготовителя)."),
        "prov": [
            {"source_id": "src_geo_spec_v2", "field_group": "construction", "basis": "source",
             "locator": "Серия КГ1К-150: коаксиальная конструкция, медная жила, изоляция ПП (сополимер), ε=2,2, экран — медная оплётка, броня — 2 слоя оцинкованной стальной проволоки"},
            {"source_id": "src_calc_model", "field_group": "ratings", "basis": "rule",
             "locator": "температурный класс серии -150 в маркировке",
             "formula": "маркировка ...-150 → серия КГ1К-150 (изоляция ПП) → conductor_max_c=150 °C"},
        ],
    }

SERIES_FACTS["prd_kgp_1_150_skt_g"] = {
    "fields": {"insulation_material": "pp", "temp_min_c": -50, "voltage_class": "lv"},
    "overrides": {"max_conductor_temp_c": 150},
    "note_append": (" Серия КГП-150: медные жилы (1/3/7 по серии), изоляция ПП, броня — 2 слоя "
                    "оцинкованной стальной проволоки, наружная оболочка HDPE/ТПУ; 1000 В; "
                    "температура жилы 150 °C по спецификации заказчика."),
    "prov": [
        {"source_id": "src_geo_spec_v2", "field_group": "construction", "basis": "source",
         "locator": "Серия КГП-150: медные жилы, изоляция ПП (сополимер), ε=2,2; наружная оболочка HDPE/ТПУ; напряжение 1000 В"},
        {"source_id": "src_geo_spec_v2", "field_group": "ratings", "basis": "source",
         "locator": "voltage_ac_v = 1000 В; temp_range_c = [−50; 250] °C (по серии)"},
        {"source_id": "src_calc_model", "field_group": "ratings", "basis": "rule",
         "locator": "температурный класс серии -150 в маркировке",
         "formula": "маркировка 1-150 → серия КГП-150 (изоляция ПП) → conductor_max_c=150 °C"},
    ],
}

SERIES_FACTS["prd_kgp_1_190_skt_g"] = {
    "fields": {"insulation_material": "ptfe", "temp_min_c": -50, "voltage_class": "lv"},
    "overrides": {"max_conductor_temp_c": 190},
    "note_append": (" Серия КГП-190: медные жилы (1/3/7 по серии), изоляция фторполимер (Ф-4МБ/FEP), "
                    "броня — 2 слоя оцинкованной стальной проволоки, наружная оболочка HDPE/ТПУ; 1000 В; "
                    "температура жилы 190 °C по спецификации заказчика."),
    "prov": [
        {"source_id": "src_geo_spec_v2", "field_group": "construction", "basis": "source",
         "locator": "Серия КГП 180–250: медные жилы, изоляция Ф-4МБ (FEP)/Ф-40 (ETFE)/PFA, ε=2,1; наружная оболочка HDPE/ТПУ; 1000 В"},
        {"source_id": "src_geo_spec_v2", "field_group": "ratings", "basis": "source",
         "locator": "voltage_ac_v = 1000 В; temp_range_c = [−50; 250] °C (по серии)"},
        {"source_id": "src_calc_model", "field_group": "ratings", "basis": "rule",
         "locator": "температурный класс серии -190 в маркировке",
         "formula": "маркировка 1-190 → диапазон 180–250 (изоляция фторполимер) → conductor_max_c=190 °C"},
    ],
}

# Сопротивление центральной жилы КГ1К/КГП по таблице 2 Псковгеокабеля (не более, Ом/км)
KG_RMAX = {
    "var_kg1k_0_35_50_150_skt_g_1_0_35_nov": 57.0,
    "var_kg1k_0_5_55_150_skt_g_1_0_5_nov": 40.5,
    "var_kg1k_1_0_55_150_skt_g_1_1_0_nov": 19.8,
    "var_kg1k_1_5_55_150_skt_g_1_1_5_nov": 13.2,
    "var_kg1k_2_0_70_150_skt_g_1_2_0_nov": 9.97,
    "var_kgp_1_150_skt_g_1_2_0_nov": 9.97,
    "var_kgp_1_190_skt_g_1_4_0_nov": 4.89,
}

# --------------------------------------------------------------------------
# Типоразмеры
# --------------------------------------------------------------------------

def _sec_from_d(d):
    return round(math.pi * d * d / 4.0, 4)


# variant_id -> (fields, [prov entries])
VARIANT_FACTS = {
    "var_gpmp_na_geo_gpm_p_nov": (
        {"cores": 1, "core_configuration": "1×6.0", "cross_section_mm2": 6.0, "voltage_rating_kv": 0.5,
         "resistance_dc_20c_ohm_km": 2.94, "insulation_thickness_mm": 1.2},
        [
            {"source_id": "src_geo_spec_v2", "field_group": "electrical", "basis": "source",
             "locator": "ГПМП: r20_ohm_per_km = 2,94 Ом/км"},
            {"source_id": "src_geo_spec_v2", "field_group": "construction", "basis": "source",
             "locator": "1 жила 6,0 мм²; изоляция ПЭ 1,2 мм; 500 В"},
        ],
    ),
    "var_gpsmp_na_geo_gpsmp_nov": (
        {"cores": 1, "core_configuration": "1×4.0", "cross_section_mm2": 4.0, "voltage_rating_kv": 0.5,
         "resistance_dc_20c_ohm_km": 7.7, "conductor_layup": "12Cu+7Fe"},
        [
            {"source_id": "src_geo_spec_v2", "field_group": "electrical", "basis": "source",
             "locator": "ГПСМП: r20_ohm_per_km = 7,7 Ом/км"},
            {"source_id": "src_geo_spec_v2", "field_group": "construction", "basis": "source",
             "locator": "1 жила 4,0 мм², повив 12Cu+7Fe; 500 В"},
        ],
    ),
    "var_gpsmpo_na_geo_gpsmpo_nov": (
        {"cores": 1, "core_configuration": "1×1.0", "cross_section_mm2": 1.0, "voltage_rating_kv": 0.5,
         "resistance_dc_20c_ohm_km": 30.5, "conductor_layup": "12Cu+7Fe"},
        [
            {"source_id": "src_geo_spec_v2", "field_group": "electrical", "basis": "source",
             "locator": "ГПСМПО: r20_ohm_per_km = 30,5 Ом/км"},
            {"source_id": "src_geo_spec_v2", "field_group": "construction", "basis": "source",
             "locator": "1 жила 1,0 мм², повив 12Cu+7Fe; 500 В"},
        ],
    ),
    "var_gsp_0_5_na_geo_gsp_05_nov": (
        {"cores": 1, "core_configuration": "1×0.5", "cross_section_mm2": 0.5, "voltage_rating_kv": 0.38,
         "resistance_dc_20c_ohm_km": 80.0, "insulation_thickness_mm": 0.6,
         "conductor_layup": "4Cu+3Fe"},
        [
            {"source_id": "src_geo_spec_v2", "field_group": "electrical", "basis": "source",
             "locator": "ГСП 0,5: r20_ohm_per_km = 80,0 Ом/км"},
            {"source_id": "src_geo_spec_v2", "field_group": "construction", "basis": "source",
             "locator": "1 жила 0,5 мм², повив 4Cu+3Fe; изоляция ПЭ 0,6 мм; 380 В"},
        ],
    ),
    "var_gsp_0_35_na_geo_gsp_035_nov": (
        {"cores": 1, "core_configuration": "1×0.35", "cross_section_mm2": 0.35, "voltage_rating_kv": 0.38,
         "resistance_dc_20c_ohm_km": 270.0, "insulation_thickness_mm": 0.4,
         "conductor_layup": "1Cu+6Fe"},
        [
            {"source_id": "src_geo_spec_v2", "field_group": "electrical", "basis": "source",
             "locator": "ГСП 0,35: r20_ohm_per_km = 270,0 Ом/км"},
            {"source_id": "src_geo_spec_v2", "field_group": "construction", "basis": "source",
             "locator": "1 жила 0,35 мм², повив 1Cu+6Fe; изоляция ПЭ 0,4 мм; 380 В"},
        ],
    ),
    "var_kspv_na_geo_kspv_27_nov": (
        {"cores": 27, "core_configuration": "27×0.4", "cross_section_mm2": _sec_from_d(0.4), "conductor_diameter_mm": 0.4,
         "resistance_dc_20c_ohm_km": 550.0},
        [
            {"source_id": "src_geo_spec_v2", "field_group": "electrical", "basis": "source",
             "locator": "КСПВ: r20_ohm_per_km = 550,0 Ом/км; диаметр жилы 0,4 мм"},
            {"source_id": "src_geo_spec_v2", "field_group": "construction", "basis": "source",
             "locator": "КСПВ: 27 жил (предыдущая редакция перечня: 27 и 52 жилы)"},
            {"source_id": "src_calc_model", "field_group": "construction", "basis": "computed",
             "locator": "сечение жилы вычислено по диаметру из источника",
             "formula": "S = π·d²/4 = π·0,4²/4 = 0,1257 мм²"},
        ],
    ),
    "var_ktspv_74_na_geo_kcpv74_nov": (
        {"cores": 74, "core_configuration": "74×0.5", "cross_section_mm2": _sec_from_d(0.5), "conductor_diameter_mm": 0.5,
         "resistance_dc_20c_ohm_km": 400.0, "pairs": 37},
        [
            {"source_id": "src_geo_spec_v2", "field_group": "electrical", "basis": "source",
             "locator": "КЦПВ-74: r20_ohm_per_km = 400,0 Ом/км; диаметр жилы 0,5 мм"},
            {"source_id": "src_geo_spec_v2", "field_group": "construction", "basis": "source",
             "locator": "КЦПВ-74: 74 жилы (37 пар), диаметр 0,5 мм"},
            {"source_id": "src_calc_model", "field_group": "construction", "basis": "computed",
             "locator": "сечение жилы вычислено по диаметру из источника",
             "formula": "S = π·d²/4 = π·0,5²/4 = 0,1963 мм²"},
        ],
    ),
    "var_ks_2_na_geo_ks2_nov": (
        {"cores": 2, "core_configuration": "2×0.22", "cross_section_mm2": 0.22,
         "conductor_diameter_mm": 0.6, "resistance_dc_20c_ohm_km": 250.0,
         "insulation_thickness_mm": 0.3, "sheath_thickness_mm": 1.1,
         "notes": "Конструкция жилы: скрутка 7×0,2 мм (расчётное сечение 0,2199 мм², номинальное по ТУ 5.502-029-93 — 0,22 мм²)."},
        [
            {"source_id": "src_geo_spec_v2", "field_group": "electrical", "basis": "source",
             "locator": "КС-2: r20_ohm_per_km = 250,0 Ом/км"},
            {"source_id": "src_geo_spec_v2", "field_group": "construction", "basis": "source",
             "locator": "КС-2: 2 жилы, скрутка 7×0,2 мм; номинальное сечение 0,22 мм² по ТУ 5.502-029-93; изоляция Ф-4МБ 0,3 мм; оболочка ТПУ 1,1 мм; масса 25,0 кг/км"},
            {"source_id": "src_calc_model", "field_group": "construction", "basis": "computed",
             "locator": "диаметр скрученной жилы по числу и диаметру проволок",
             "formula": "d ≈ 3·0,2 = 0,6 мм (7 проволок по 0,2 мм); S = 7·π·0,2²/4 = 0,2199 мм² ≈ 0,22 мм²"},
        ],
    ),
    "var_ks_3_na_geo_ks3_nov": (
        {"cores": 3, "core_configuration": "3×0.22", "cross_section_mm2": 0.22,
         "conductor_diameter_mm": 0.6, "resistance_dc_20c_ohm_km": 250.0,
         "insulation_thickness_mm": 0.3, "sheath_thickness_mm": 1.1,
         "notes": "Конструкция жилы: скрутка 7×0,2 мм (расчётное сечение 0,2199 мм², номинальное по ТУ 5.502-029-93 — 0,22 мм²)."},
        [
            {"source_id": "src_geo_spec_v2", "field_group": "electrical", "basis": "source",
             "locator": "КС-3: r20_ohm_per_km = 250,0 Ом/км"},
            {"source_id": "src_geo_spec_v2", "field_group": "construction", "basis": "source",
             "locator": "КС-3: 3 жилы, скрутка 7×0,2 мм; номинальное сечение 0,22 мм² по ТУ 5.502-029-93; изоляция Ф-4МБ 0,3 мм; оболочка ТПУ 1,1 мм; масса 26,0 кг/км"},
            {"source_id": "src_calc_model", "field_group": "construction", "basis": "computed",
             "locator": "диаметр скрученной жилы по числу и диаметру проволок",
             "formula": "d ≈ 3·0,2 = 0,6 мм (7 проволок по 0,2 мм); S = 7·π·0,2²/4 = 0,2199 мм² ≈ 0,22 мм²"},
        ],
    ),
    "var_vp_0_5_na_geo_vp_05_nov": (
        {"cores": 1, "core_configuration": "1×0.5", "cross_section_mm2": _sec_from_d(0.5), "conductor_diameter_mm": 0.5,
         "resistance_dc_20c_ohm_km": 93.0, "insulation_thickness_mm": 0.35,
         "voltage_rating_kv": 0.38, "voltage_impulse_v": 1500},
        [
            {"source_id": "src_geo_spec_v2", "field_group": "electrical", "basis": "source",
             "locator": "ВП 1×0,5: r20_ohm_per_km = 93,0 Ом/км; диаметр жилы 0,5 мм"},
            {"source_id": "src_geo_spec_v2", "field_group": "construction", "basis": "source",
             "locator": "ВП 1×0,5: 1 жила 0,5 мм; изоляция ПЭ 0,35 мм; 380 В / 1500 В импульс"},
            {"source_id": "src_calc_model", "field_group": "construction", "basis": "computed",
             "locator": "сечение жилы вычислено по диаметру из источника",
             "formula": "S = π·d²/4 = π·0,5²/4 = 0,1963 мм²"},
        ],
    ),
    "var_vp_0_8_na_geo_vp_08_nov": (
        {"cores": 1, "core_configuration": "1×0.8", "cross_section_mm2": _sec_from_d(0.8), "conductor_diameter_mm": 0.8,
         "resistance_dc_20c_ohm_km": 36.0, "insulation_thickness_mm": 0.60,
         "voltage_rating_kv": 0.38, "voltage_impulse_v": 1500},
        [
            {"source_id": "src_geo_spec_v2", "field_group": "electrical", "basis": "source",
             "locator": "ВП 1×0,8: r20_ohm_per_km = 36,0 Ом/км; диаметр жилы 0,8 мм"},
            {"source_id": "src_geo_spec_v2", "field_group": "construction", "basis": "source",
             "locator": "ВП 1×0,8: 1 жила 0,8 мм; изоляция ПЭ 0,60 мм; 380 В / 1500 В импульс"},
            {"source_id": "src_calc_model", "field_group": "construction", "basis": "computed",
             "locator": "сечение жилы вычислено по диаметру из источника",
             "formula": "S = π·d²/4 = π·0,8²/4 = 0,5027 мм²"},
        ],
    ),
    "var_vp_2kh0_7_na_geo_vp_2x07_nov": (
        {"cores": 2, "core_configuration": "2×0.7", "cross_section_mm2": _sec_from_d(0.7), "conductor_diameter_mm": 0.7,
         "resistance_dc_20c_ohm_km": 50.0, "insulation_thickness_mm": 0.60,
         "voltage_rating_kv": 0.38, "voltage_impulse_v": 1500},
        [
            {"source_id": "src_geo_spec_v2", "field_group": "electrical", "basis": "source",
             "locator": "ВП 2×0,7: r20_ohm_per_km = 50,0 Ом/км; диаметр жилы 0,7 мм"},
            {"source_id": "src_geo_spec_v2", "field_group": "construction", "basis": "source",
             "locator": "ВП 2×0,7: 2 жилы 0,7 мм; изоляция ПЭ 0,60 мм; 380 В / 1500 В импульс"},
            {"source_id": "src_calc_model", "field_group": "construction", "basis": "computed",
             "locator": "сечение жилы вычислено по диаметру из источника",
             "formula": "S = π·d²/4 = π·0,7²/4 = 0,3848 мм²"},
        ],
    ),
}

# Новый типоразмер КСПВ на 52 жилы (предыдущая редакция перечня: cores=[27, 52])
NEW_VARIANT_KSPV_52 = {
    "variant_id": "var_kspv_na_geo_kspv_52_nov",
    "product_id": "prd_kspv_na",
    "cores": 52,
    "core_configuration": "52×0.4",
    "cross_section_mm2": _sec_from_d(0.4),
    "neutral_section_mm2": None,
    "pe_section_mm2": None,
    "voltage_rating_kv": None,
    "voltage_rating_text": None,
    "shape": "round",
    "outer_diameter_mm": None,
    "outer_diameter_min_mm": None,
    "outer_diameter_max_mm": None,
    "width_mm": None,
    "height_mm": None,
    "mass_kg_km": round(85.0 * 52 / 27.0, 1),
    "min_bend_radius_mm": None,
    "bend_radius_factor": None,
    "bend_radius_source": None,
    "resistance_dc_20c_ohm_km": 550.0,
    "resistance_ac_ohm_km": None,
    "reactance_ohm_km": None,
    "ampacity_table_id": None,
    "legacy_id": "geo_kspv_52",
    "conductor_diameter_mm": 0.4,
    "notes": "Добавлен по предыдущей редакции перечня заказчика (cores=[27, 52]); масса оценена пропорционально числу жил.",
}

# Переопределения уже заполненных значений, подтверждённые источником
OVERRIDES = {
    "var_ks_2_na_geo_ks2_nov": {"outer_diameter_mm": (4.6, 5.34)},
    "var_ks_3_na_geo_ks3_nov": {"outer_diameter_mm": (4.6, 5.34)},
}

# Марки с известной конструкцией, но без типоразмеров -> заготовка
PLACEHOLDER_PRODUCT = {
    "product_id": "prd_kg1k_90_na",
    "marking": "КГ1К-90",
    "brand": "Геофизический кабель/провод",
    "manufacturer": "не указан",
    "country": None,
    "category_id": "geophysical",
    "product_type": "special",
    "conductor_material": "cu",
    "conductor_class": None,
    "insulation_material": "pe",
    "sheath_material": None,
    "armor": "steel_wire",
    "screen": "braid",
    "fire_performance": None,
    "flame_retardant": None,
    "fire_resistant": None,
    "halogen_free": None,
    "low_smoke": None,
    "voltage_class": None,
    "max_conductor_temp_c": 90,
    "short_circuit_temp_c": None,
    "temp_min_c": -50,
    "temp_max_c": 90,
    "standard": "ГОСТ 31944-2012",
    "tu": None,
    "legacy_id": "geo_kg1k_90",
    "legacy_category": "geophysical",
    "application_group": "logging_armored_coaxial",
    "notes": "Серия КГ1К-90: коаксиальная конструкция, медная жила, изоляция HDPE (ε=2,3), экран — медная оплётка, броня — 2 слоя оцинкованной стальной проволоки; типоразмеры в источнике не приведены.",
}


def slug_std(doc):
    s = doc.lower().replace("гост", "gost").replace("ту ", "tu_")
    s = re.sub(r"[^a-z0-9]+", "_", s).strip("_")
    return "std_" + s


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("db", nargs="?", default=str(HERE.parent / "db" / "cable_db.json"))
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()

    db_path = pathlib.Path(args.db)
    db = json.loads(db_path.read_text(encoding="utf-8"))
    log = list(db.get("enrichment_log") or [])
    added = {"sources": 0, "standards": 0, "provenance": 0, "fields": 0, "variants": 0, "overrides": 0}

    # --- источник ---
    have_src = {s["source_id"] for s in db["sources"]}
    if SOURCE["source_id"] not in have_src:
        db["sources"].append(dict(SOURCE))
        added["sources"] += 1

    # --- стандарты ---
    have_docs = {s["document"] for s in db["standards_catalog"]}
    existing_ids = {s["standard_id"] for s in db["standards_catalog"]}
    for doc, system, title, scope, src in STANDARDS:
        if doc in have_docs:
            continue
        sid = slug_std(doc)
        while sid in existing_ids:
            sid += "_ref"
        db["standards_catalog"].append({
            "standard_id": sid,
            "document": doc,
            "system": system,
            "title": title,
            "scope_summary": scope,
            "source_id": src,
            "verification_status": "listed_by_customer",
            "data_use": "scope_and_reference_only",
            "notes": "Реквизиты и область применения — по перечню заказчика; полный текст документа не сверялся.",
        })
        have_docs.add(doc)
        existing_ids.add(sid)
        added["standards"] += 1

    # --- провенанс ---
    prov = db["provenance"]
    max_id = max(int(r["provenance_id"].split("_")[1]) for r in prov)
    seen = {(r["entity_type"], r["entity_id"], r["field_group"], r["source_id"], r.get("locator")) for r in prov}

    def add_prov(entity_type, entity_id, entry):
        nonlocal max_id
        key = (entity_type, entity_id, entry["field_group"], entry["source_id"], entry.get("locator"))
        if key in seen:
            return False
        max_id += 1
        rec = {
            "provenance_id": "prv_%06d" % max_id,
            "entity_type": entity_type,
            "entity_id": entity_id,
            "field_group": entry["field_group"],
            "source_id": entry["source_id"],
            "locator": entry.get("locator"),
            "status": entry.get("status", "provisional"),
            "checked_date": CHECKED_AT,
            "notes": entry.get("notes"),
            "basis": entry.get("basis", "source"),
        }
        if entry.get("formula"):
            rec["formula"] = entry["formula"]
        prov.append(rec)
        seen.add(key)
        added["provenance"] += 1
        return True

    def set_field(entity, entity_id, obj, field, value, basis, previous=None):
        """Заполняет поле, если оно пустое (или переопределяет с фиксацией previous)."""
        if obj.get(field) == value:
            return False
        obj[field] = value
        added["fields"] += 1
        rec = {"entity": entity, "id": entity_id, "field": field, "value": value, "basis": basis}
        if previous is not None:
            rec["previous"] = previous
        log.append(rec)
        return True

    # --- изделия: 12 карточек ---
    prod_by_id = {p["product_id"]: p for p in db["products"]}
    for fact in PRODUCT_FACTS:
        pid = fact["product_id"]
        p = prod_by_id.get(pid)
        if p is None:
            print("WARN: нет изделия", pid, file=sys.stderr)
            continue
        for k, v in fact["fields"].items():
            set_field("product", pid, p, k, v, "source")
        if p.get("notes") != fact["notes"]:
            p["notes"] = fact["notes"]
            log.append({"entity": "product", "id": pid, "field": "notes", "value": "обновлено", "basis": "source"})
        for e in fact["prov"]:
            add_prov("product", pid, e)

    # --- серии КГ1К/КГП ---
    for pid, fact in SERIES_FACTS.items():
        p = prod_by_id.get(pid)
        if p is None:
            print("WARN: нет изделия", pid, file=sys.stderr)
            continue
        for k, v in fact["fields"].items():
            set_field("product", pid, p, k, v, "source")
        for k, new in fact["overrides"].items():
            old = p.get(k)
            if old != new:
                p[k] = new
                added["overrides"] += 1
                log.append({"entity": "product", "id": pid, "field": k, "value": new,
                            "previous": old, "basis": "rule",
                            "note": "температурный класс серии из маркировки; температура эксплуатации 90 °C по каталогу изготовителя сохранена"})
        if fact["note_append"] not in (p.get("notes") or ""):
            p["notes"] = (p.get("notes") or "") + fact["note_append"]
            log.append({"entity": "product", "id": pid, "field": "notes", "value": "дополнено", "basis": "source"})
        for e in fact["prov"]:
            add_prov("product", pid, e)

    # --- новый типоразмер КСПВ 52 ---
    var_by_id = {v["variant_id"]: v for v in db["variants"]}
    if NEW_VARIANT_KSPV_52["variant_id"] not in var_by_id:
        db["variants"].append(dict(NEW_VARIANT_KSPV_52))
        var_by_id[NEW_VARIANT_KSPV_52["variant_id"]] = db["variants"][-1]
        added["variants"] += 1
        log.append({"entity": "variant", "id": NEW_VARIANT_KSPV_52["variant_id"], "field": "variant",
                    "value": "добавлен (КСПВ 52×0,4)", "basis": "source"})
    add_prov("variant", "var_kspv_na_geo_kspv_52_nov", {
        "source_id": "src_geo_spec_v2", "field_group": "construction", "basis": "source",
        "locator": "КСПВ: 52 жилы (предыдущая редакция перечня заказчика: cores=[27, 52]); диаметр жилы 0,4 мм"})
    add_prov("variant", "var_kspv_na_geo_kspv_52_nov", {
        "source_id": "src_geo_spec_v2", "field_group": "electrical", "basis": "source",
        "locator": "КСПВ: r20_ohm_per_km = 550,0 Ом/км"})
    add_prov("variant", "var_kspv_na_geo_kspv_52_nov", {
        "source_id": "src_calc_model", "field_group": "construction", "basis": "computed",
        "locator": "сечение жилы вычислено по диаметру из источника",
        "formula": "S = π·d²/4 = π·0,4²/4 = 0,1257 мм²"})
    add_prov("variant", "var_kspv_na_geo_kspv_52_nov", {
        "source_id": "src_calc_model", "field_group": "dimensions", "basis": "computed",
        "locator": "масса оценена пропорционально числу жил по известному типоразмеру 27×0,4 (85 кг/км)",
        "formula": "m ≈ 85 × 52/27 = 163,7 кг/км"})

    # --- типоразмеры ---
    for vid, (fields, entries) in VARIANT_FACTS.items():
        v = var_by_id.get(vid)
        if v is None:
            print("WARN: нет варианта", vid, file=sys.stderr)
            continue
        for k, val in fields.items():
            set_field("variant", vid, v, k, val, "source")
        for e in entries:
            add_prov("variant", vid, e)

    # --- переопределения диаметра КС-2/3 ---
    for vid, ov in OVERRIDES.items():
        v = var_by_id.get(vid)
        if v is None:
            continue
        for k, (old, new) in ov.items():
            if v.get(k) != new:
                log.append({"entity": "variant", "id": vid, "field": k, "value": new,
                            "previous": v.get(k), "basis": "source",
                            "note": "наружный диаметр по спецификации заказчика; в каталоге было %s мм" % old})
                v[k] = new
                added["overrides"] += 1
        add_prov("variant", vid, {
            "source_id": "src_geo_spec_v2", "field_group": "dimensions", "basis": "source",
            "locator": "outer_diameter_mm = 5,34 мм (спецификация заказчика; в каталоге было 4,6 мм)"})

    # --- сопротивление КГ1К/КГП по таблице 2 Псковгеокабеля ---
    for vid, rmax in KG_RMAX.items():
        v = var_by_id.get(vid)
        if v is None:
            continue
        set_field("variant", vid, v, "resistance_dc_20c_ohm_km", rmax, "source")
        add_prov("variant", vid, {
            "source_id": "src_pskovgeokabel_kg1k", "field_group": "electrical", "basis": "source",
            "locator": "Таблица 2, столбец «Resistance of central conductor not over»: %.2f Ом/км" % rmax})

    # --- напряжение КГП ---
    for vid in ("var_kgp_1_150_skt_g_1_2_0_nov", "var_kgp_1_190_skt_g_1_4_0_nov"):
        v = var_by_id.get(vid)
        if v is not None:
            set_field("variant", vid, v, "voltage_rating_kv", 1.0, "source")
            add_prov("variant", vid, {
                "source_id": "src_geo_spec_v2", "field_group": "ratings", "basis": "source",
                "locator": "Серия КГП: voltage_ac_v = 1000 В"})

    # --- заготовка КГ1К-90 ---
    if "prd_kg1k_90_na" not in prod_by_id:
        db["products"].append(dict(PLACEHOLDER_PRODUCT))
        added["fields"] += 1
        log.append({"entity": "product", "id": "prd_kg1k_90_na", "field": "product",
                    "value": "добавлена марка КГ1К-90 (серия без типоразмеров)", "basis": "source"})
        add_prov("product", "prd_kg1k_90_na", {
            "source_id": "src_geo_spec_v2", "field_group": "construction", "basis": "source",
            "locator": "Серия КГ1К-90: медная жила, изоляция HDPE (ε=2,3), экран — медная оплётка, броня — 2 слоя оцинкованной стальной проволоки"})
        add_prov("product", "prd_kg1k_90_na", {
            "source_id": "src_geo_spec_v2", "field_group": "standards", "basis": "source",
            "locator": "standard = ГОСТ 31944-2012"})

    db["enrichment_log"] = log
    db["updated_at"] = CHECKED_AT
    used_ids = {r["source_id"] for r in db["provenance"]}
    for s in db["sources"]:
        if s["source_id"] in used_ids and s.get("status") == "unused":
            s["status"] = "used"

    print("v4: sources +%d, standards +%d, variants +%d, fields +%d, overrides %d, provenance +%d, log %d" % (
        added["sources"], added["standards"], added["variants"], added["fields"],
        added["overrides"], added["provenance"], len(log)))

    if not args.dry_run:
        db_path.write_text(json.dumps(db, ensure_ascii=False, indent=1), encoding="utf-8")


if __name__ == "__main__":
    main()
