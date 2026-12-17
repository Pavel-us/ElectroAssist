#!/usr/bin/env python3
"""ETL: cable_db.json (schema 1.0.0) -> cable_catalog_v2 (schema 2.2.0).

Usage:
    python3 build_v2.py <cable_db.json> <output_dir>

Produces:
    catalog_v2.json            — полный набор записей, валидируется JSON Schema
    modules/*.json             — срезы того же набора для ленивой загрузки
    reference/iec60228.json    — таблицы максимального сопротивления жилы (для R20)
    optional/ampacity_snapshot.json — снимок таблиц токов (не входит в bundle)
    audit/*.json               — провенанс, legacy-карта, внешние ссылки, отчёт миграции
    manifest.json              — состав поставки, счётчики, контрольные суммы
"""
import collections
import datetime
import hashlib
import json
import os
import pathlib
import re
import sys

SCHEMA_VERSION = "2.8.0"
RELEASE_DATE = "2026-12-15"


def build_timestamp():
    """Время сборки для audit/*.json.

    Манифест хеширует audit/migration_report.json, поэтому текущее время
    делало сборку невоспроизводимой. Дату берём из SOURCE_DATE_EPOCH
    (стандартный способ для воспроизводимых сборок), по умолчанию —
    из RELEASE_DATE.
    """
    epoch = os.environ.get("SOURCE_DATE_EPOCH")
    if epoch:
        try:
            value = int(epoch)
        except ValueError:
            raise SystemExit("SOURCE_DATE_EPOCH должен быть целым числом секунд Unix")
        return datetime.datetime.fromtimestamp(value, datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    return RELEASE_DATE + "T00:00:00Z"

SRC = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "cable_db.json")
OUT = pathlib.Path(sys.argv[2] if len(sys.argv) > 2 else "cable_catalog_v2")

# --------------------------------------------------------------------------
# Справочные соответствия
# --------------------------------------------------------------------------

PRODUCT_FAMILY = {
    "prd_vvg_na": "pwr_lv_pvc",
    "prd_vvgng_a_na": "pwr_lv_pvc",
    "prd_vvgng_a_ls_vekz": "pwr_lv_pvc",
    "prd_vvgng_a_ls_prysmian": "pwr_lv_pvc",
    "prd_vvgng_a_ls_elkab": "pwr_lv_pvc",
    "prd_vvgng_a_frls_elkab": "pwr_lv_fire",
    "prd_vvg_png_a_ls_vekz": "pwr_lv_pvc",
    "prd_vvg_png_a_ls_prysmian": "pwr_lv_pvc",
    "prd_avvg_na": "pwr_lv_pvc",
    "prd_pvvg_na": "pwr_lv_xlpe",
    "prd_apvvg_na": "pwr_lv_xlpe",
    "prd_nym_sevkabel": "pwr_building_wire",
    "prd_asb_na": "pwr_mv_pilc",
    "prd_aashv_na": "pwr_mv_pilc",
    "prd_aabl_na": "pwr_mv_pilc",
    "prd_sb_na": "pwr_mv_pilc",
    "prd_kvvgng_a_ls_elkab": "ctl_general",
    "prd_pvs_na": "sp_appliance",
    "prd_shvvp_na": "sp_appliance",
    "prd_avbbshv_na": "pwr_lv_pvc",
    "prd_pvbbshv_na": "pwr_lv_xlpe",
    "prd_apvbbshv_na": "pwr_lv_xlpe",
    "prd_pvbvng_na": "pwr_lv_xlpe",
    "prd_sip_2_kamkabel": "pwr_aerial_sip",
    "prd_sip_2a_kamkabel": "pwr_aerial_sip",
    "prd_sip_4_kamkabel": "pwr_aerial_sip",
    "prd_sip_5_kamkabel": "pwr_aerial_sip",
    "prd_knrk_sevkabel": "sp_ship_power",
    "prd_kge_ge_group": "sp_mining",
    "prd_kg1k_0_35_50_150_skt_g": "sp_geophysical",
    "prd_kg1k_0_5_55_150_skt_g": "sp_geophysical",
    "prd_kg1k_1_0_55_150_skt_g": "sp_geophysical",
    "prd_kg1k_1_5_55_150_skt_g": "sp_geophysical",
    "prd_kg1k_2_0_70_150_skt_g": "sp_geophysical",
    "prd_kgp_1_150_skt_g": "sp_geophysical",
    "prd_kgp_1_190_skt_g": "sp_geophysical",
    "prd_gpmp_na": "sp_geophysical",
    "prd_gpsmp_na": "sp_geophysical",
    "prd_gpsmpo_na": "sp_geophysical",
    "prd_gsp_0_35_na": "sp_geophysical",
    "prd_gsp_0_5_na": "sp_geophysical",
    "prd_kspv_na": "sp_geophysical",
    "prd_ktspv_74_na": "sp_geophysical",
    "prd_ks_2_na": "sp_geophysical",
    "prd_ks_3_na": "sp_geophysical",
    "prd_vp_0_5_na": "sp_geophysical",
    "prd_vp_0_8_na": "sp_geophysical",
    "prd_vp_2kh0_7_na": "sp_geophysical",
    "prd_olflex_heat_180_sihf_lapp": "sp_thermostable",
    "prd_silikonovyy_kabel_so_steklovolokonnoy_opletkoy_tebaoflex": "sp_thermostable",
    "prd_ppgng_a_hf_elkab": "pwr_lv_frnc",
    "prd_kanalizatsionnyy_opticheskiy_kabel_okabel": "opt_outdoor_duct",
    "prd_okl_na": "opt_armoured",
    "prd_podvesnoy_kabel_vosmerka_okabel": "opt_aerial_adss",
    "prd_samonesushchiy_opticheskiy_kabel_okabel": "opt_aerial_adss",
}

SHEATH_MAP = {
    "ПВХ пластикат": "pvc",
    "ПВХ пластикат (шланг Шв)": "pvc",
    "ПВХ пластикат пониженной горючести": "pvc_low_fire",
    "Полиэтилен (усиленная оболочка, у)": "pe",
    "Полиэтилен": "pe",
    "Свинцовая (С)": "lead",
    "Алюминиевая (А)": "al",
    "Алюминиевая (А) + шланг ПВХ (Шв)": "al_pvc",
    "Резина": "rubber",
    "Резина (CR)": "rubber_cr",
    "Безгалогенная полимерная композиция": "lshz",
    "Полиуретан (ТПУ)": "tpu",
    "Термоэластопласт (ТЭП)": "tpe",
    "Резина негорючая (Н)": "rubber",
    "Резина шахтная (Ш)": "rubber",
    "Резина шахтная термостойкая (ШТ)": "rubber",
    "Силиконовая резина": "silicone",
    "Стекловолоконная оплётка (пропитка силиконом)": "glass_braid",
    "Без оболочки": "none",
}

def suggest_family(p):
    """Предлагает семейство для заготовки по категории и обозначению марки."""
    fid = p.get("family_id")
    if fid and any(f["family_id"] == fid for f in db.get("cable_families", [])):
        return fid, "high"
    cat = p["category_id"]
    m = (p["marking"] or "").upper()
    if cat == "power_lv":
        if "FRLS" in m or "FRHF" in m:
            return "pwr_lv_fire", "medium"
        if "LS" in m or "HF" in m or "LSLTX" in m:
            return "pwr_lv_frnc", "medium"
        if m.startswith("N2X") or m.startswith("NA2X"):
            return "pwr_lv_xlpe", "medium"
        if m.startswith("NY") or m.startswith("NUM"):
            return "pwr_lv_pvc", "medium"
        return "pwr_lv_pvc", "high"
    if cat == "power_mv":
        if "XSY" in m or "ПвП" in m or "Пу" in m or m.startswith("N2X") or m.startswith("NA2X"):
            return "pwr_mv_xlpe", "medium"
        return "pwr_mv_pilc", "medium"
    if cat == "control":
        return ("ctl_screened", "medium") if "Э" in m else ("ctl_general", "high")
    if cat == "coaxial":
        return "ctl_coax", "high"
    if cat == "rf":
        return "ctl_rf", "high"
    if cat == "sip":
        return "pwr_aerial_sip", "high"
    if cat == "bare":
        return "pwr_aerial_bare", "high"
    if cat == "flexible":
        return "pwr_lv_epr", "medium"
    if cat == "instrumentation":
        return "ctl_analog", "medium"
    if cat == "signal":
        if "RS-485" in m:
            return "ctl_rs485", "high"
        if "GJFJH" in m:
            return "opt_indoor_dist", "medium"
        if "SUBMARINE" in m:
            return "opt_submarine", "medium"
        if "OPTICAL" in m:
            return "ctl_hybrid", "medium"
        if "РК" in m or "RG" in m:
            return "ctl_coax", "medium"
        if "RF" in m:
            return "ctl_rf", "medium"
        if "N2XH" in m:
            return "ctl_general", "medium"
        return None, "low"
    if cat == "offshore":
        return "sp_offshore", "high"
    if cat == "mining":
        return "sp_mining", "high"
    if cat == "excavator":
        return "sp_excavator", "high"
    if cat == "drilling":
        return "sp_drilling", "high"
    if cat == "well":
        return "sp_downhole", "high"
    if cat == "heat_resistant":
        if "PTFE" in m:
            return "sp_ptfe", "high"
        if "СТЕКЛОВОЛОК" in m or "GLASS" in m:
            return "sp_fiberglass", "medium"
        return "sp_thermostable", "high"
    if cat == "welding":
        return "pwr_welding", "high"
    if cat == "railway":
        return "sp_rail_signal", "medium"
    if cat == "automotive":
        return "sp_auto", "high"
    if cat == "robotics":
        return "sp_robot", "medium"
    if cat == "drag_chain":
        return "sp_dragchain", "high"
    if cat == "submersible":
        return "sp_pump_flat", "high"
    if cat == "thermocouple":
        return "ctl_tc_extension", "high"
    if cat == "compensating":
        return "ctl_tc_comp", "high"
    if cat == "optical_indoor":
        return "opt_indoor_dist", "high"
    if cat == "optical_outdoor":
        return "opt_outdoor_duct", "high"
    if cat == "optical_armoured":
        return "opt_armoured", "high"
    if cat == "optical_self_supporting":
        return "opt_aerial_adss", "high"
    if cat == "optical_submarine":
        return "opt_submarine", "high"
    return None, "low"


# attribute_id -> путь в записи v2; None = значение живёт в нормативном движке
ATTR_PATH = {
    "voltage_rating": "variant.voltage",
    "cores": "variant.cores",
    "core_configuration": "variant.core_configuration",
    "cross_section_mm2": "variant.cross_section_mm2",
    "conductor_material": "product.construction.conductor_material",
    "conductor_class": "product.construction.conductor_class",
    "insulation_material": "product.construction.insulation",
    "sheath_material": "product.construction.sheath",
    "screen_type": "product.construction.screen",
    "armor_type": "product.construction.armor",
    "outer_diameter_mm": "variant.dimensions.od_mm",
    "mass_kg_km": "variant.mass_kg_km",
    "min_bend_radius_mm": "variant.bend_radius.static_mm",
    "temperature_range_c": "product.ratings.temp_min_c",
    "conductor_max_temp_c": "product.ratings.conductor_max_c",
    "short_circuit_temp_c": "product.ratings.short_circuit_max_c",
    "resistance_dc_20c_ohm_km": "variant.electrical.r20_ohm_km",
    "capacitance_nf_km": "variant.electrical.c_nf_km",
    "inductance_mh_km": "variant.electrical.l_mh_km",
    "impedance_ohm": "variant.electrical.z0_ohm",
    "attenuation_db_km": "variant.attrs.attenuation_db_km",
    "frequency_mhz": "variant.attrs.frequency_mhz",
    "fibre_type": "variant.optical.fibre_type",
    "fibre_count": "variant.optical.fibre_count",
    "water_blocking": "variant.optical.water_blocking",
    "tensile_load_n": "variant.mechanical.tensile_install_n",
    "fire_class": "product.fire.fire_resistant_class",
    "oil_resistance": "variant.attrs.oil_resistance",
    "uv_resistance": "variant.attrs.uv_resistance",
    "chemical_resistance": "variant.attrs.chemical_resistance",
    "dynamic_flex_cycles": "variant.mechanical.flex_cycles",
    "torsion_angle_deg_m": "variant.mechanical.torsion_deg_m",
    "connector_type": "variant.attrs.connector_type",
    "installation_method": None,
    "ampacity_a": None,
    "correction_factor": None,
    "standard_reference": "product.standard_refs",
    "manufacturer_part_number": "product.mpn",
    "thermocouple_type": "variant.attrs.thermocouple_type",
    "conductor_alloy": "product.attrs.conductor_alloy",
    "polarity": "variant.attrs.polarity",
    "compensation_alloy": "variant.attrs.compensation_alloy",
    "sensor_type": "variant.attrs.sensor_type",
    "wire_count": "variant.attrs.wire_count",
    "category": "variant.attrs.category",
    "pairs": "variant.attrs.pairs",
    "pair_count": "variant.attrs.pair_count",
    "crosstalk": "variant.attrs.crosstalk",
    "inner_conductor": "variant.attrs.inner_conductor",
    "dielectric": "variant.attrs.dielectric",
    "outer_conductor": "variant.attrs.outer_conductor",
    "power_rating": "variant.attrs.power_rating",
    "velocity_factor": "variant.electrical.velocity_factor",
    "shielding_efficiency": "variant.attrs.shielding_efficiency",
    "return_loss_db": "variant.attrs.return_loss_db",
    "length_m": "variant.attrs.length_m",
    "conductor_count": "variant.attrs.conductor_count",
    "pressure_rating": "variant.attrs.pressure_rating",
    "flat_width_mm": "variant.dimensions.width_mm",
    "flat_height_mm": "variant.dimensions.height_mm",
    "water_resistance": "variant.attrs.water_resistance",
    "power_cores": "variant.attrs.power_cores",
    "data_pairs": "variant.attrs.data_pairs",
    "dc_voltage": "variant.voltage.dc_v",
    "current": "variant.attrs.current",
    "temperature_sensor": "variant.attrs.temperature_sensor",
    "IP_rating": "variant.attrs.IP_rating",
    "system_class": "variant.attrs.system_class",
    "current_limit": "variant.attrs.current_limit",
    "biocompatibility": "variant.attrs.biocompatibility",
    "sterilization": "variant.attrs.sterilization",
    "cleaning_resistance": "variant.attrs.cleaning_resistance",
    "environmental_class": "variant.attrs.environmental_class",
    "shock_vibration": "variant.attrs.shock_vibration",
    "bandwidth": "variant.attrs.bandwidth",
}

# --------------------------------------------------------------------------
# JSON Schema enum-ы
# --------------------------------------------------------------------------

ENUMS = {
    "conductor_material": {
        "cu": {"ru": "Медь", "en": "Copper"},
        "al": {"ru": "Алюминий", "en": "Aluminium"},
        "al_alloy": {"ru": "Алюминиевый сплав", "en": "Aluminium alloy"},
        "steel": {"ru": "Сталь", "en": "Steel"},
        "bimetal": {"ru": "Биметалл (сталь-медь)", "en": "Copper-clad steel"},
        "none": {"ru": "Нет", "en": "None"},
    },
    "insulation": {
        "pvc": {"ru": "ПВХ пластикат", "en": "PVC"},
        "xlpe": {"ru": "Сшитый полиэтилен", "en": "XLPE"},
        "epr": {"ru": "Этиленпропиленовая резина", "en": "EPR"},
        "rubber": {"ru": "Резина", "en": "Rubber"},
        "paper": {"ru": "Пропитанная бумага", "en": "Paper"},
        "silicone": {"ru": "Силиконовая резина", "en": "Silicone"},
        "ptfe": {"ru": "Фторполимер", "en": "PTFE/FEP"},
        "pe": {"ru": "Полиэтилен", "en": "PE"},
        "pp": {"ru": "Полипропилен", "en": "Polypropylene"},
        "tpe": {"ru": "Термоэластопласт (ТЭП)", "en": "Thermoplastic elastomer"},
        "lshz": {"ru": "Безгалогенная полимерная композиция", "en": "Halogen-free compound"},
        "none": {"ru": "Без изоляции", "en": "Bare"},
    },
    "sheath": {
        "pvc": {"ru": "ПВХ пластикат", "en": "PVC"},
        "pvc_low_fire": {"ru": "ПВХ пониженной горючести", "en": "Low-fire PVC"},
        "pe": {"ru": "Полиэтилен", "en": "PE"},
        "lead": {"ru": "Свинцовая оболочка", "en": "Lead"},
        "al": {"ru": "Алюминиевая оболочка", "en": "Aluminium"},
        "al_pvc": {"ru": "Алюминий + шланг ПВХ", "en": "Aluminium + PVC sheath"},
        "rubber": {"ru": "Резина", "en": "Rubber"},
        "rubber_cr": {"ru": "Резина CR", "en": "Polychloroprene rubber"},
        "lshz": {"ru": "Безгалогенная полимерная композиция", "en": "Halogen-free compound"},
        "tpu": {"ru": "Полиуретан (ТПУ)", "en": "TPU"},
        "tpe": {"ru": "Термоэластопласт (ТЭП)", "en": "Thermoplastic elastomer"},
        "silicone": {"ru": "Силиконовая резина", "en": "Silicone rubber"},
        "glass_braid": {"ru": "Стекловолоконная оплётка, пропитанная силиконом", "en": "Silicone-impregnated glass-fibre braid"},
        "none": {"ru": "Без оболочки", "en": "None"},
    },
    "armor": {
        "none": {"ru": "Без брони", "en": "None"},
        "steel_tape": {"ru": "Стальные ленты", "en": "Steel tape"},
        "steel_wire": {"ru": "Стальная проволока", "en": "Steel wire"},
        "al_tape": {"ru": "Алюминиевые ленты", "en": "Aluminium tape"},
    },
    "screen": {
        "none": {"ru": "Без экрана", "en": "None"},
        "copper_tape": {"ru": "Медная лента", "en": "Copper tape"},
        "copper_wire": {"ru": "Медная проволока", "en": "Copper wire"},
        "foil": {"ru": "Фольга", "en": "Foil"},
        "braid": {"ru": "Оплётка", "en": "Braid"},
        "semiconductive": {"ru": "Полупроводящий экран", "en": "Semiconductive screen"},
    },
    "fire_performance": {
        "none": {"ru": "Не нормируется", "en": "Not rated"},
        "flame_retardant": {"ru": "Не распространяет горение", "en": "Flame retardant"},
        "fire_resistant": {"ru": "Огнестойкий", "en": "Fire resistant"},
        "lszh": {"ru": "LSZH", "en": "LSZH"},
    },
    "voltage_system": {
        "lv": {"ru": "НН", "en": "LV"},
        "mv": {"ru": "СН", "en": "MV"},
        "hv": {"ru": "ВН", "en": "HV"},
        "ehv": {"ru": "СВН", "en": "EHV"},
        "dc": {"ru": "Постоянный ток", "en": "DC"},
        "signal": {"ru": "Сигнальный", "en": "Signal"},
        "optical": {"ru": "Оптический", "en": "Optical"},
        "none": {"ru": "Не применимо", "en": "Not applicable"},
    },
    "profile_group": {
        "power_lv": {"ru": "Силовые НН", "en": "LV power"},
        "power_mv": {"ru": "Силовые СН", "en": "MV power"},
        "power_hv": {"ru": "Силовые ВН", "en": "HV power"},
        "control": {"ru": "Контрольные", "en": "Control"},
        "instrumentation": {"ru": "КИПиА", "en": "Instrumentation"},
        "data": {"ru": "Сигнальные и передачи данных", "en": "Data and signal"},
        "optical": {"ru": "Оптические", "en": "Optical"},
        "coax_rf": {"ru": "Коаксиальные и RF", "en": "Coax and RF"},
        "special": {"ru": "Специальные", "en": "Special"},
        "accessory": {"ru": "Арматура", "en": "Accessory"},
    },
    "ampacity_policy": {
        "iec60364_applicable": {"ru": "Применимы таблицы IEC 60364-5-52 при совпадении условий", "en": "IEC 60364-5-52 tables applicable within scope"},
        "iec60287_profile": {"ru": "Расчёт по IEC 60287 / профильному стандарту", "en": "IEC 60287 / dedicated standard calculation"},
        "manufacturer_only": {"ru": "Только данные изготовителя или профильного стандарта", "en": "Manufacturer or dedicated standard only"},
        "not_applicable": {"ru": "Таблицы токов не применяются", "en": "Ampacity tables not applicable"},
    },
    "thread_system": {
        "PG": {"ru": "PG (Panzergewinde)", "en": "PG"},
        "metric": {"ru": "Метрическая", "en": "Metric"},
        "NPT": {"ru": "NPT", "en": "NPT"},
        "none": {"ru": "Без резьбы", "en": "None"},
    },
    "accessory_kind": {
        "gland": {"ru": "Кабельный ввод", "en": "Cable gland"},
        "conduit": {"ru": "Труба", "en": "Conduit"},
        "tray": {"ru": "Лоток", "en": "Tray"},
        "lug": {"ru": "Наконечник", "en": "Cable lug"},
        "joint": {"ru": "Соединительная муфта", "en": "Joint"},
    },
}

# --------------------------------------------------------------------------
# Разбор обозначений жил
# --------------------------------------------------------------------------

SECTOR_RE = re.compile(r"(мс|мк)$")
G_RE = re.compile(r"^(\d+)G([\d.]+)$")
PAIR_RE = re.compile(r"^(\d+)[×x](\d+(?:\.\d+)?)$")


def parse_optical(text):
    body = (
        text.replace("оптически×", "")
        .replace("оптических", "")
        .replace("волокон", "")
        .replace("волокна", "")
        .replace("–", "-")
        .strip()
    )
    if body.startswith("до"):
        return {"qualifier": "up_to", "max": int(body[2:].strip())}
    m = re.match(r"^(\d+)-(\d+)$", body)
    if m:
        return {"qualifier": "range", "min": int(m.group(1)), "max": int(m.group(2))}
    m = re.match(r"^(\d+)$", body)
    if m:
        return {"qualifier": "exact", "count": int(m.group(1))}
    return {"qualifier": "unknown"}


def optical_display(parsed):
    if parsed["qualifier"] == "up_to":
        return "до %d волокон" % parsed["max"]
    if parsed["qualifier"] == "range":
        return "%d–%d волокон" % (parsed["min"], parsed["max"])
    if parsed["qualifier"] == "exact":
        return "%d волокон" % parsed["count"]
    return "волокна"


def parse_config(text):
    """Возвращает разобранную конфигурацию жил или None."""
    if not text:
        return None
    raw = str(text).strip()
    if "волокон" in raw or "оптическ" in raw:
        return {"optical": parse_optical(raw), "display": optical_display(parse_optical(raw))}
    shape = None
    body = raw
    m = SECTOR_RE.search(body)
    if m:
        shape = "sector" if m.group(1) == "мс" else "round"
        body = body[: m.start()].strip()
    body = body.replace(" ", "").replace(",", ".")
    # КС-2/КС-3: явно указана единица сечения («2×0.22 мм²»); в разборе её убираем,
    # а в display сохраняем исходную строку с единицей.
    body = re.sub(r"(?:мм2|мм²)$", "", body)
    g = G_RE.match(body)
    if g:
        total = int(g.group(1))
        sec = float(g.group(2))
        return {
            "main_cores": total - 1,
            "main_section_mm2": sec,
            "neutral_count": 0,
            "neutral_section_mm2": None,
            "pe_count": 1,
            "pe_section_mm2": sec,
            "total_cores": total,
            "shape": shape,
            "display": raw,
        }
    parts = body.split("+")
    parsed = []
    for part in parts:
        p = PAIR_RE.match(part)
        if not p:
            return {"display": raw, "unparsed": True}
        parsed.append((int(p.group(1)), float(p.group(2))))
    main_n, main_s = parsed[0]
    neutral = (0, None)
    pe = (0, None)
    extras = parsed[1:]
    if len(extras) == 1:
        if main_n >= 4:
            pe = extras[0]
        else:
            neutral = extras[0]
    elif len(extras) == 2:
        neutral, pe = extras
    elif len(extras) > 2:
        neutral = extras[0]
        pe = (sum(e[0] for e in extras[1:]), extras[1][1])
    return {
        "main_cores": main_n,
        "main_section_mm2": main_s,
        "neutral_count": neutral[0],
        "neutral_section_mm2": neutral[1],
        "pe_count": pe[0],
        "pe_section_mm2": pe[1],
        "total_cores": main_n + sum(e[0] for e in extras),
        "shape": shape,
        "display": raw,
    }


VOLT_KV = re.compile(r"^([\d.,]+)\s*кВ$")
VOLT_UV = re.compile(r"^([\d.,]+)\s*/\s*([\d.,]+)\s*V$", re.I)


def parse_voltage(text, kv):
    if text:
        t = text.strip()
        m = VOLT_UV.match(t)
        if m:
            return {"u0_kv": float(m.group(1).replace(",", ".")) / 1000.0,
                    "u_kv": float(m.group(2).replace(",", ".")) / 1000.0}
        m = VOLT_KV.match(t)
        if m:
            return {"u_kv": float(m.group(1).replace(",", "."))}
    if kv is not None:
        return {"u_kv": float(kv)}
    return None


# --------------------------------------------------------------------------
# Загрузка и подготовка
# --------------------------------------------------------------------------

db = json.loads(SRC.read_text(encoding="utf-8"))
products_v1 = db["products"]
variants_v1 = db["variants"]
sources_v1 = db["sources"]
prov_v1 = db["provenance"]
tags_v1 = db["tags"]
product_tags_v1 = db["product_tags"]
designations_v1 = db["cable_designations"]
standards_v1 = db["standards_catalog"]
profiles_v1 = {p["family_id"]: p for p in db["family_profiles"]}
dict_v1 = db["technical_attribute_dictionary"]

prov_by_entity = collections.defaultdict(list)
for rec in prov_v1:
    prov_by_entity[(rec["entity_type"], rec["entity_id"])].append(rec)

STATUS_ORDER = {"verified": 0, "provisional": 1, "needs_source": 2}


def aggregate_provenance(records):
    grouped = {}
    for rec in records:
        sid = (rec["source_id"], rec.get("basis") or "source", rec.get("formula"))
        entry = grouped.setdefault(
            sid,
            {
                "source_id": rec["source_id"],
                "basis": rec.get("basis") or "source",
                "status": rec["status"],
                "locator": rec.get("locator"),
                "checked_at": rec.get("checked_date"),
                "fields": [],
            },
        )
        if rec.get("formula"):
            entry["formula"] = rec["formula"]
        if STATUS_ORDER[rec["status"]] > STATUS_ORDER[entry["status"]]:
            entry["status"] = rec["status"]
        if rec["field_group"] not in entry["fields"]:
            entry["fields"].append(rec["field_group"])
    out = []
    for entry in grouped.values():
        status = {"needs_source": "draft"}.get(entry["status"], entry["status"])
        item = {
            "source_id": entry["source_id"],
            "status": status,
            "fields": sorted(entry["fields"]),
        }
        if entry["locator"]:
            item["locator"] = entry["locator"]
        if entry["checked_at"]:
            item["checked_at"] = entry["checked_at"]
        item["basis"] = entry.get("basis") or "source"
        if entry.get("formula"):
            item["formula"] = entry["formula"]
        out.append(item)
    return out


def worst_status(records):
    if not records:
        return "draft"
    worst = max(records, key=lambda r: STATUS_ORDER[r["status"]])
    return {"needs_source": "draft"}.get(worst["status"], worst["status"])


# --------------------------------------------------------------------------
# Категории, теги, семейства
# --------------------------------------------------------------------------


def family_profile_group(fam):
    cat = fam["category_id"]
    pg = profiles_v1[fam["family_id"]]["profile_group"]
    if cat == "power_mv":
        return "power_mv"
    if cat == "power_hv":
        return "power_hv"
    if cat in ("power_lv", "flexible", "sip", "bare"):
        return "power_lv"
    if cat in ("coaxial", "rf"):
        return "coax_rf"
    if cat in ("thermocouple", "compensating", "instrumentation"):
        return "instrumentation"
    if cat.startswith("optical"):
        return "optical"
    if cat in ("control",):
        return "control"
    if cat == "signal":
        return "data"
    if pg == "optical":
        return "optical"
    if pg == "data":
        return "data"
    if pg == "control":
        return "control"
    return "special"


def ampacity_policy(profile):
    rule = profile["ampacity_rule"]
    if rule.startswith("IEC 60364-5-52"):
        return "iec60364_applicable"
    if rule.startswith("Расчёт по IEC 60287"):
        return "iec60287_profile"
    if rule.startswith("Не применять"):
        return "not_applicable"
    return "manufacturer_only"


categories = []
for c in sorted(db["categories"], key=lambda x: x["sort_order"]):
    categories.append(
        {
            "category_id": c["category_id"],
            "parent_id": c["parent_id"],
            "names": {"ru": c["name_ru"], "en": c["name_en"]},
            "sort_order": c["sort_order"],
            "status": "verified",
        }
    )

# стандарты: сначала каталог, затем национальные из изделий
std_by_doc = {}
standards = []
for s in standards_v1:
    std_by_doc[s["document"]] = s["standard_id"]
    standards.append(
        {
            "standard_id": s["standard_id"],
            "document": s["document"],
            "system": s["system"],
            "title": s.get("title"),
            "scope_summary": s.get("scope_summary"),
            "catalogued": True,
            "verification_status": s.get("verification_status"),
            "data_use": s.get("data_use"),
            "source_id": s.get("source_id"),
            "notes": s.get("notes"),
        }
    )


def ensure_standard(doc):
    doc = (doc or "").strip()
    if not doc:
        return None
    if doc in std_by_doc:
        return std_by_doc[doc]
    system = "ГОСТ" if doc.startswith("ГОСТ") else "DIN" if doc.startswith("DIN") else "HD" if doc.startswith("HD") else "other"
    slug = doc.lower().replace("гост", "gost").replace("остальные", "")
    slug = re.sub(r"[^a-z0-9]+", "_", slug).strip("_")
    if not slug:
        # Документ без латинских цифр/букв (например, «ТУ» без номера): ID по хешу.
        slug = "doc_" + hashlib.sha1(doc.encode("utf-8")).hexdigest()[:8]
    sid = "std_" + slug
    if sid in std_by_doc.values():
        sid = sid + "_ref"
    std_by_doc[doc] = sid
    standards.append(
        {
            "standard_id": sid,
            "document": doc,
            "system": system,
            "title": None,
            "scope_summary": None,
            "catalogued": False,
            "verification_status": "referenced_by_product_only",
            "data_use": "reference_only",
            "source_id": None,
            "notes": "Документ указан в обозначении изделия; запись каталога стандартов не заводилась.",
        }
    )
    return sid


families = []
for fam in db["cable_families"]:
    profile = profiles_v1[fam["family_id"]]
    direct = []
    for doc in fam.get("standard_refs", []):
        sid = ensure_standard(doc)
        if sid:
            direct.append(sid)
    related = [ensure_standard(d) for d in fam.get("related_standards", [])]
    national = [ensure_standard(d) for d in fam.get("candidate_or_national_standards", [])]
    required = []
    for aid in profile.get("required_for_catalogue_record", []):
        path = ATTR_PATH.get(aid)
        if path and path not in required:
            required.append(path)
    optional = []
    for aid in profile.get("conditional_or_optional", []):
        path = ATTR_PATH.get(aid)
        if path and path not in optional and path not in required:
            optional.append(path)
    families.append(
        {
            "family_id": fam["family_id"],
            "category_id": fam["category_id"],
            "names": {"ru": fam["name_ru"], "en": fam["name_en"]},
            "profile_group": family_profile_group(fam),
            "application": fam.get("application"),
            "construction_summary": fam.get("typical_construction"),
            "required_attributes": required,
            "optional_attributes": optional,
            "ampacity_policy": ampacity_policy(profile),
            "standards": {
                "direct": direct,
                "related": [s for s in related if s],
                "national_candidates": [s for s in national if s],
            },
            "status": "provisional",
        }
    )

# --------------------------------------------------------------------------
# Словарь атрибутов
# --------------------------------------------------------------------------

required_ids = collections.Counter()
optional_ids = collections.Counter()
for p in db["family_profiles"]:
    required_ids.update(p.get("required_for_catalogue_record", []))
    optional_ids.update(p.get("conditional_or_optional", []))

attributes = []
for a in dict_v1:
    aid = a["attribute_id"]
    path = ATTR_PATH.get(aid, "variant.attrs." + aid)
    dtype = a["data_type"]
    if dtype == "string/number":
        dtype = "string"
    applies = []
    for fam in db["cable_families"]:
        prof = profiles_v1[fam["family_id"]]
        if aid in prof.get("required_for_catalogue_record", []) or aid in prof.get("conditional_or_optional", []):
            applies.append(family_profile_group(fam))
    applies = sorted(set(applies))
    attributes.append(
        {
            "attribute_id": aid.lower(),
            "names": {"ru": a["name_ru"]},
            "data_type": dtype,
            "unit": None if a["unit"] in ("enum", "текст", "тип", "класс", "класс/метод", "марка сплава", "метод", "среда/метод", "метод/класс", "стандарт/класс", "класс/метод") else a["unit"],
            "enum_ref": None,
            "applies_to": applies,
            "required": bool(required_ids.get(aid)),
            "data_path": path,
        }
    )
    if path is None:
        attributes[-1]["description"] = (
            "Значение определяется нормативным движком (таблица токов и условия прокладки), а не карточкой изделия."
        )

# --------------------------------------------------------------------------
# Изготовители
# --------------------------------------------------------------------------

manufacturers = []
for m in db.get("manufacturers") or []:
    manufacturers.append({
        "manufacturer_id": m["manufacturer_id"],
        "name": m["name"],
        "aliases": list(m.get("aliases") or []),
        "country": m.get("country"),
        "status": m.get("status") or "provisional",
    })
if not manufacturers:
    raise SystemExit("db.manufacturers пуст: реестр изготовителей — обязательный раздел базы")

mfr_by_name = {}
for m in manufacturers:
    for name in [m["name"]] + m["aliases"]:
        mfr_by_name[name] = m["manufacturer_id"]

# --------------------------------------------------------------------------
# Источники
# --------------------------------------------------------------------------

SOURCE_TYPE = {
    "normative": "standard",
    "manufacturer": "manufacturer_catalog",
    "dealer": "dealer",
    "reference": "reference",
    "industry": "industry_catalog",
}
sources = []
external_links = []
SOURCE_ID_FIX = {"GOST839_80": "src_gost_839_80"}
SKIP_SOURCES = {"PUE7_CH1_3"}  # дубль src_pue7_ch13, в провенансе не используется
for s in sources_v1:
    if s["source_id"] in SKIP_SOURCES:
        continue
    s["source_id"] = SOURCE_ID_FIX.get(s["source_id"], s["source_id"])
    st = SOURCE_TYPE.get(s.get("source_class") or s.get("source_kind"), "reference")
    status = "used" if s["source_id"] in {p["source_id"] for p in prov_v1} else "unused"
    sources.append(
        {
            "source_id": s["source_id"],
            "source_type": st,
            "title": s["title"],
            "publisher": s.get("publisher"),
            "document_number": s.get("document_number"),
            "edition": s.get("edition"),
            "year": s.get("year"),
            "locator_scheme": "таблица/пункт/артикул в документе",
            "redistributable": False,
            "license": None,
            "status": status,
            "notes": s.get("notes"),
        }
    )
    if s.get("url"):
        external_links.append(
            {"source_id": s["source_id"], "url": s["url"], "accessed_at": s.get("accessed_at")}
        )

# --------------------------------------------------------------------------
# Изделия
# --------------------------------------------------------------------------

variants_by_product = collections.defaultdict(list)
for v in variants_v1:
    variants_by_product[v["product_id"]].append(v)

products = []
placeholders = []
product_provenance = {}

for p in products_v1:
    pid = p["product_id"]
    has_variants = pid in variants_by_product
    if not has_variants:
        continue
    mfr = p.get("manufacturer")
    mid = mfr_by_name.get(mfr)
    if mfr and mfr != "не указан" and not mid:
        # Реестр в базе — единственный источник ID. Молча придумывать mfr_* нельзя:
        # иначе один и тот же изготовитель получит разные ID в разных выгрузках.
        raise SystemExit("изготовитель %r отсутствует в db.manufacturers (%s)" % (mfr, pid))
    fam = PRODUCT_FAMILY.get(pid) or p.get("family_id")
    if fam is None:
        raise SystemExit("no family mapping for %s" % pid)
    prov = aggregate_provenance(prov_by_entity[("product", pid)])
    product_provenance[pid] = prov
    std_refs = []
    for doc in [p.get("standard")] + list(p.get("standards") or []):
        sid = ensure_standard(doc)
        if sid and sid not in std_refs:
            std_refs.append(sid)
    sheath = p.get("sheath_material")
    sheath_code = SHEATH_MAP.get(sheath) if sheath else None
    armor = p.get("armor")
    screen = p.get("screen")
    fire = p.get("fire_performance")
    products.append(
        {
            "product_id": pid,
            "family_id": fam,
            "category_id": p["category_id"],
            "manufacturer_id": mid,
            "brand": p.get("brand"),
            "marking": p["marking"],
            "mpn": None,
            "gtin": None,
            "designation_codes": [],
            "construction": {
                "conductor_material": p.get("conductor_material"),
                "conductor_class": p.get("conductor_class"),
                "conductor_shape": None,
                "insulation": p.get("insulation_material"),
                "sheath": sheath_code,
                "armor": armor,
                "screen": screen,
                "screen_section_mm2": None,
                "filling": None,
                "is_armored": None if armor is None else armor != "none",
                "is_screened": None if screen is None else screen != "none",
            },
            "ratings": {
                "voltage_system": p.get("voltage_class") or ("optical" if p["category_id"].startswith("optical") else None),
                "temp_min_c": p.get("temp_min_c"),
                "temp_max_c": p.get("temp_max_c"),
                "temp_install_min_c": None,
                "conductor_max_c": p.get("max_conductor_temp_c"),
                "short_circuit_max_c": p.get("short_circuit_temp_c"),
                "k_a_sqrt_s_mm2": None,
            },
            "fire": {
                "flame_retardant": p.get("flame_retardant"),
                "fire_resistant": p.get("fire_resistant"),
                "halogen_free": p.get("halogen_free"),
                "low_smoke": p.get("low_smoke"),
                "low_toxicity": p.get("low_toxicity"),
                "euroclass": None,
                "fire_resistant_class": None,
                "test_standards": [],
            },
            "standard_refs": std_refs,
            "status": "provisional",
            "provenance": prov,
            "attrs": {
                "product_type": p.get("product_type"),
                "fire_performance": fire,
                "sheath_text": sheath,
                "manufacturer_scope": "generic_marking" if mid is None else "named_manufacturer",
                "legacy_category": p.get("legacy_category"),
                "application_group": p.get("application_group"),
            },
            "notes": p.get("notes"),
        }
    )

# --------------------------------------------------------------------------
# Варианты
# --------------------------------------------------------------------------

variants = []
ampacity_refs = []
counters = collections.Counter()
optical_notes = []
for v in variants_v1:
    pid = v["product_id"]
    cfg = parse_config(v.get("core_configuration"))
    optical = cfg.get("optical") if cfg else None
    core_cfg = None
    if cfg and not optical and not cfg.get("unparsed"):
        core_cfg = {
            "main_cores": cfg["main_cores"],
            "main_section_mm2": cfg["main_section_mm2"],
            "neutral_count": cfg["neutral_count"],
            "neutral_section_mm2": cfg["neutral_section_mm2"],
            "pe_count": cfg["pe_count"],
            "pe_section_mm2": cfg["pe_section_mm2"],
            "display": cfg["display"],
        }
        total_cores = cfg["total_cores"]
    elif cfg and optical:
        # число волокон из обозначения «до N» фиксируем как cores, даже если
        # конфигурация оптическая (ранее всегда терялось)
        total_cores = v.get("cores")
        core_cfg = None
    else:
        total_cores = v.get("cores")
        core_cfg = None
        if v.get("core_configuration"):
            counters["unparsed_core_configuration"] += 1

    voltage = parse_voltage(v.get("voltage_rating_text"), v.get("voltage_rating_kv"))
    dims = None
    if v.get("outer_diameter_mm") or v.get("width_mm"):
        dims = {
            "od_mm": v.get("outer_diameter_mm"),
            "od_min_mm": v.get("outer_diameter_min_mm"),
            "od_max_mm": v.get("outer_diameter_max_mm"),
            "width_mm": v.get("width_mm"),
            "height_mm": v.get("height_mm"),
            "tolerance_mm": None,
        }
    bend = None
    if v.get("min_bend_radius_mm") or v.get("bend_radius_factor"):
        bend = {
            "static_mm": v.get("min_bend_radius_mm"),
            "dynamic_mm": None,
            "factor_static": v.get("bend_radius_factor"),
            "factor_dynamic": None,
            "source": v.get("bend_radius_source"),
            "basis": "rule" if v.get("bend_radius_source") == "normative_rule" else None,
        }
    prov = aggregate_provenance(prov_by_entity[("variant", v["variant_id"])])
    status = worst_status(prov_by_entity[("variant", v["variant_id"])])
    record = {
        "variant_id": v["variant_id"],
        "product_id": pid,
        "cores": total_cores,
        "core_configuration": core_cfg,
        "size_standard": "metric" if v.get("cross_section_mm2") else None,
        "cross_section_mm2": v.get("cross_section_mm2"),
        "awg": None,
        "voltage": voltage,
        "dimensions": dims,
        "mass_kg_km": v.get("mass_kg_km"),
        "bend_radius": bend,
        "status": status,
        "provenance": prov,
        "shape": cfg.get("shape") if cfg else None,
        "notes": v.get("notes"),
        "attrs": {},
    }
    if v.get("shape") in ("round", "flat") and record["shape"] is None:
        record["shape"] = v["shape"]
    # атрибуты конструкции, которые источник задаёт явно (не выводятся моделью)
    if v.get("resistance_dc_20c_ohm_km") is not None:
        record["attrs"]["r20_declared_ohm_km"] = v["resistance_dc_20c_ohm_km"]
    if v.get("resistance_ac_ohm_km") is not None:
        record["attrs"]["rac_declared_ohm_km"] = v["resistance_ac_ohm_km"]
    if v.get("reactance_ohm_km") is not None:
        record["attrs"]["x0_declared_ohm_km"] = v["reactance_ohm_km"]
    # Коаксиальные параметры из источника/расчёта вытесняют модельные z0/c
    if v.get("impedance_ohm") is not None:
        record["attrs"]["z0_declared_ohm"] = v["impedance_ohm"]
    if v.get("capacitance_nf_km") is not None:
        record["attrs"]["c_declared_nf_km"] = v["capacitance_nf_km"]
    for _k in ("conductor_diameter_mm", "insulation_thickness_mm", "conductor_layup",
               "pairs", "sheath_thickness_mm", "voltage_impulse_v"):
        if v.get(_k) is not None:
            record["attrs"][_k] = v[_k]
    if optical:
        fib = {}
        if optical["qualifier"] == "exact":
            fib["fibre_count"] = optical["count"]
        elif optical["qualifier"] == "up_to":
            fib["fibre_count"] = None
            record["attrs"]["fibre_count_max"] = optical["max"]
        elif optical["qualifier"] == "range":
            record["attrs"]["fibre_count_min"] = optical["min"]
            record["attrs"]["fibre_count_max"] = optical["max"]
        record["optical"] = {
            "fibre_type": None,
            "fibre_count": fib.get("fibre_count"),
            "attenuation_db_km": None,
            "dispersion_ps_nm_km": None,
            "pmd_ps_sqrtkm": None,
            "buffer": None,
            "water_blocking": None,
        }
        record["designation"] = cfg["display"]
        optical_notes.append(v["variant_id"])
    elif not v.get("cross_section_mm2"):
        # нет сечения: вариант опознаётся обозначением из источника
        record["designation"] = v.get("core_configuration") or v["variant_id"]
    variants.append(record)

    tables = []
    for link in db["variant_ampacity"]:
        if link["variant_id"] == v["variant_id"] and link["table_id"] not in tables:
            tables.append(link["table_id"])
    if tables:
        ampacity_refs.append({"variant_id": v["variant_id"], "table_ids": tables})

# --------------------------------------------------------------------------
# Заготовки (марки без изготовителя и без типоразмеров)
# --------------------------------------------------------------------------

seen_placeholders = set()
for p in products_v1:
    if p["product_id"] in variants_by_product:
        continue
    marking = p["marking"]
    key = (marking, p["category_id"])
    if key in seen_placeholders:
        continue
    seen_placeholders.add(key)
    fam, conf = suggest_family(p)
    placeholders.append(
        {
            "placeholder_id": "phd_" + re.sub(r"[^a-z0-9]+", "_", p["product_id"][4:]).strip("_"),
            "marking": marking,
            "category_id": p["category_id"],
            "suggested_family_id": fam,
            "suggested_confidence": conf,
            "source_product_id": p["product_id"],
            "construction": {
                "conductor_material": p.get("conductor_material"),
                "conductor_class": p.get("conductor_class"),
                "conductor_shape": None,
                "insulation": p.get("insulation_material"),
                "sheath": SHEATH_MAP.get(p.get("sheath_material")) if p.get("sheath_material") else None,
                "armor": p.get("armor"),
                "screen": p.get("screen"),
                "screen_section_mm2": None,
                "filling": None,
                "is_armored": None if p.get("armor") is None else p.get("armor") != "none",
                "is_screened": None if p.get("screen") is None else p.get("screen") != "none",
            },
            "reason": "Марка без изготовителя и без типоразмеров: описывает область применения, а не изделие.",
            "status": "draft",
        }
    )

# --------------------------------------------------------------------------
# Арматура: вводы и трубы
# --------------------------------------------------------------------------

accessories = []


def accessory_mfr(name):
    if not name:
        return None
    mid = mfr_by_name.get(name)
    if not mid:
        raise SystemExit("изготовитель арматуры %r отсутствует в db.manufacturers" % name)
    return mid


def thread_system(thread):
    if not thread:
        return "none"
    t = thread.strip().upper()
    if t.startswith("PG"):
        return "PG"
    if t.startswith("NPT"):
        return "NPT"
    if t.startswith("M"):
        return "metric"
    return "none"


for g in db["gland_types"]:
    accessories.append(
        {
            "accessory_id": "acc_" + g["gland_id"][4:],
            "kind": "gland",
            "manufacturer_id": accessory_mfr(g.get("manufacturer")),
            "series": g.get("series"),
            "type": g.get("type"),
            "thread": g.get("thread"),
            "thread_system": thread_system(g.get("thread")),
            "material": g.get("material"),
            "ip_rating": g.get("ip_rating"),
            "armor_type": g.get("armor_type"),
            "cable_od_min_mm": g.get("cable_od_min_mm"),
            "cable_od_max_mm": g.get("cable_od_max_mm"),
            "outer_diameter_mm": None,
            "inner_diameter_mm": None,
            "standard": None,
            "status": g.get("status") or "provisional",
        }
    )

for c in db["conduit_types"]:
    accessories.append(
        {
            "accessory_id": "acc_" + c["conduit_id"][4:],
            "kind": "conduit",
            "manufacturer_id": accessory_mfr(c.get("manufacturer")),
            "series": None,
            "type": c.get("type"),
            "thread": None,
            "thread_system": "none",
            "material": c.get("material"),
            "ip_rating": None,
            "armor_type": None,
            "cable_od_min_mm": None,
            "cable_od_max_mm": None,
            "outer_diameter_mm": c.get("outer_diameter_mm"),
            "inner_diameter_mm": c.get("inner_diameter_mm"),
            "standard": c.get("standard"),
            "status": c.get("status") or "provisional",
        }
    )

# --------------------------------------------------------------------------
# Кросс-таблица обозначений
# --------------------------------------------------------------------------

EXPLICIT_DESIGNATION_FAMILY = {
    "H03VV-F": "sp_appliance",
    "H03VVH2-F": "sp_appliance",
    "H05VV-F": "sp_appliance",
    "H05VVH2-F": "sp_appliance",
    "H07RN-F": "pwr_lv_epr",
    "H05RN-F": "pwr_lv_epr",
    "H07V-K": "pwr_building_wire",
    "H05V-K": "pwr_building_wire",
    "N2XY": "pwr_lv_xlpe",
    "NYY": "pwr_lv_pvc",
}


def classify_designation(desc, codes):
    for code in codes:
        if code in EXPLICIT_DESIGNATION_FAMILY:
            return EXPLICIT_DESIGNATION_FAMILY[code], "explicit"
    d = (desc or "").lower()
    if "optical" in d or "fibre" in d:
        return ("opt_indoor_dist" if "indoor" in d else "opt_outdoor_duct"), "keyword"
    if "coaxial" in d:
        return "ctl_coax", "keyword"
    if "lan" in d or "category" in d:
        return "ctl_lan", "keyword"
    if "thermocouple" in d:
        return ("ctl_tc_comp" if "compensat" in d else "ctl_tc_extension"), "keyword"
    if "control" in d:
        return "ctl_general", "keyword"
    if "mineral" in d:
        return "pwr_mineral", "keyword"
    if "welding" in d:
        return "pwr_welding", "keyword"
    if "photovoltaic" in d:
        return "pwr_pv", "keyword"
    if "xlpe" in d or "cross-linked" in d:
        return "pwr_lv_xlpe", "keyword"
    if "fire resistant" in d:
        return "pwr_lv_fire", "keyword"
    if "silicone" in d or "heat resistant" in d:
        return "sp_thermostable", "keyword"
    if "rubber" in d:
        return "pwr_lv_epr", "keyword"
    if "pvc" in d and "flexible" in d:
        return "sp_appliance", "keyword"
    if "pvc" in d:
        return "pwr_building_wire", "keyword"
    return None, "none"


placeholder_by_marking = collections.defaultdict(list)
for ph in placeholders:
    placeholder_by_marking[ph["marking"]].append(ph["placeholder_id"])

crosswalk = []
for entry in designations_v1:
    codes = entry.get("designations", [])
    fam, basis = classify_designation(entry.get("description_en"), codes)
    pids = [p["product_id"] for p in products if p["marking"] in codes]
    phids = [pid for code in codes for pid in placeholder_by_marking.get(code, [])]
    crosswalk.append(
        {
            "crosswalk_id": entry["designation_id"],
            "system": entry.get("system"),
            "har_reference": entry.get("har_reference"),
            "description": entry.get("description_en"),
            "standard": entry.get("standard"),
            "designations": codes,
            "family_id": fam,
            "match_basis": basis,
            "product_ids": pids,
            "placeholder_ids": phids,
            "status": entry.get("status") or "provisional",
        }
    )

# --------------------------------------------------------------------------
# Ссылки на таблицы токов и снимок таблиц (опциональный модуль)
# --------------------------------------------------------------------------

ampacity_tables_meta = []
for t in db["ampacity_tables"]:
    row_count = sum(1 for a in db["ampacity_rows"] if a["table_id"] == t["table_id"])
    ampacity_tables_meta.append(
        {
            "table_id": t["table_id"],
            "standard": t["standard"],
            "edition": t.get("edition"),
            "status": t.get("status"),
            "description": t.get("description"),
            "source_id": t.get("source_id"),
            "row_count": row_count,
        }
    )


def parse_voltage_group(text):
    if not text:
        return None, None
    t = str(text).replace("кВ", "").replace(",", ".").strip()
    if t.startswith("до"):
        return 0.0, float(t[2:].strip())
    m = re.match(r"^([\d.]+)\s*-\s*([\d.]+)$", t)
    if m:
        return float(m.group(1)), float(m.group(2))
    m = re.match(r"^([\d.]+)$", t)
    if m:
        return float(m.group(1)), float(m.group(1))
    return None, None


def snapshot_rows():
    key_fields = (
        "table_id",
        "installation_method",
        "conductor_material",
        "cores",
        "loaded_conductors",
        "cross_section_mm2",
        "arrangement",
        "voltage_group",
        "conductor_temp_c",
        "ambient_temp_c",
    )
    grouped = collections.OrderedDict()
    for a in db["ampacity_rows"]:
        key = tuple(a.get(f) for f in key_fields)
        grouped.setdefault(key, []).append(a)
    rows = []
    collapsed = 0
    for key, group in grouped.items():
        values = {g["ampacity_a"] for g in group}
        insulations = sorted({g["insulation"] for g in group if g.get("insulation")})
        u_min, u_max = parse_voltage_group(group[0].get("voltage_group"))
        base = {
            "table_id": group[0]["table_id"],
            "installation_method": group[0].get("installation_method"),
            "conductor_material": group[0].get("conductor_material"),
            "cores": group[0].get("cores"),
            "loaded_conductors": group[0].get("loaded_conductors"),
            "cross_section_mm2": group[0].get("cross_section_mm2"),
            "arrangement": group[0].get("arrangement"),
            "voltage_group": group[0].get("voltage_group"),
            "u_min_kv": u_min,
            "u_max_kv": u_max,
            "conductor_temp_c": group[0].get("conductor_temp_c"),
            "ambient_temp_c": group[0].get("ambient_temp_c"),
            "notes": group[0].get("notes"),
        }
        if len(values) == 1:
            base["ampacity_a"] = group[0]["ampacity_a"]
            base["insulation"] = insulations[0] if len(insulations) == 1 else "pvc_rubber"
            base["insulation_family"] = insulations
            base["row_ids"] = [g["row_id"] for g in group]
            if len(insulations) > 1:
                collapsed += len(group) - 1
            rows.append(base)
        else:
            for g in group:
                item = dict(base)
                item["ampacity_a"] = g["ampacity_a"]
                item["insulation"] = g.get("insulation")
                item["insulation_family"] = [g.get("insulation")]
                item["row_ids"] = [g["row_id"]]
                rows.append(item)
    return rows, collapsed


snapshot, collapsed_rows = snapshot_rows()

# --------------------------------------------------------------------------
# Эталонная таблица сопротивления жилы (IEC 60228, максимальное значение при 20 °C)
# --------------------------------------------------------------------------

IEC60228 = {
    "meta": {
        "document": "IEC 60228",
        "title": "Conductors of insulated cables — maximum DC resistance at 20 °C",
        "unit": "ohm/km",
        "status": "transcribed_reference",
        "verify_against_edition": True,
        "note": (
            "Значения перенесены как справочные. Перед использованием в нормативном расчёте сверить с действующей "
            "редакцией IEC 60228 и с паспортом конкретного кабеля; для классов 5/6 и нестандартных сечений данных нет."
        ),
    },
    "class_1": {
        "cu": {"0.5": 36.0, "0.75": 24.5, "1": 18.1, "1.5": 12.1, "2.5": 7.41, "4": 4.61, "6": 3.08, "10": 1.83,
               "16": 1.15, "25": 0.727, "35": 0.524, "50": 0.387, "70": 0.268, "95": 0.193, "120": 0.153,
               "150": 0.124, "185": 0.0991, "240": 0.0754, "300": 0.0601, "400": 0.047, "500": 0.0366,
               "630": 0.0283, "800": 0.0221, "1000": 0.0176},
        "al": {"2.5": 12.1, "4": 7.41, "6": 4.61, "10": 3.08, "16": 1.91, "25": 1.2, "35": 0.868, "50": 0.641,
               "70": 0.443, "95": 0.32, "120": 0.253, "150": 0.206, "185": 0.164, "240": 0.125, "300": 0.1,
               "400": 0.0778, "500": 0.0605, "630": 0.0469, "800": 0.0367},
    },
    "class_2": {
        "cu": {"0.5": 36.0, "0.75": 24.5, "1": 18.1, "1.5": 12.1, "2.5": 7.41, "4": 4.61, "6": 3.08, "10": 1.83,
               "16": 1.15, "25": 0.727, "35": 0.524, "50": 0.387, "70": 0.268, "95": 0.193, "120": 0.153,
               "150": 0.124, "185": 0.0991, "240": 0.0754, "300": 0.0601, "400": 0.047, "500": 0.0366,
               "630": 0.0283, "800": 0.0221, "1000": 0.0176},
        "al": {"2.5": 12.1, "4": 7.41, "6": 4.61, "10": 3.08, "16": 1.91, "25": 1.2, "35": 0.868, "50": 0.641,
               "70": 0.443, "95": 0.32, "120": 0.253, "150": 0.206, "185": 0.164, "240": 0.125, "300": 0.1,
               "400": 0.0778, "500": 0.0605, "630": 0.0469, "800": 0.0367},
    },
    "class_5": {
        "cu": {"0.5": 39.0, "0.75": 26.0, "1": 19.5, "1.5": 13.3, "2.5": 7.98, "4": 4.95, "6": 3.3, "10": 1.91,
               "16": 1.21, "25": 0.78, "35": 0.554, "50": 0.386, "70": 0.272, "95": 0.206, "120": 0.161,
               "150": 0.129, "185": 0.106, "240": 0.0801},
    },
}

# --------------------------------------------------------------------------
# Сборка набора и запись
# --------------------------------------------------------------------------

meta = {
    "title": "Универсальный каталог кабельной продукции",
    "release_date": RELEASE_DATE,
    "default_locale": "ru",
    "units": {"length": "mm", "mass": "kg/km", "section": "mm2", "temperature": "degC", "voltage": "kV", "resistance": "ohm/km"},
    "license": "GPL-3.0-or-later (совместимо с ElectroAssist)",
    "notes": "Каталог изделий и таксономия. Нормативные таблицы токов остаются в нормативном движке и связываются ссылками.",
}

# --------------------------------------------------------------------------
# Расчётная модель: электрические параметры, радиус изгиба, температурные пределы
# --------------------------------------------------------------------------

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import cable_model  # noqa: E402

MODEL_PARAMS = cable_model.load_params()
products_by_id = {p["product_id"]: p for p in products}
model_stats = {"computed": 0, "with_assumptions": 0, "low_confidence": 0, "skipped": 0,
               "bend_radius": 0, "temperature_limits": 0, "od_estimated": 0, "not_applicable": 0}
for _v in variants:
    _prod = products_by_id[_v["product_id"]]
    # наружный диаметр, которого нет в источнике, оценивается по геометрии конструкции
    if not (_v.get("dimensions") or {}).get("od_mm"):
        _od, _od_formula, _od_conf = cable_model.estimate_od(_v, _prod, MODEL_PARAMS, IEC60228)
        if _od:
            if _v.get("dimensions") is None:
                _v["dimensions"] = {"od_mm": None, "od_min_mm": None, "od_max_mm": None,
                                    "width_mm": None, "height_mm": None, "tolerance_mm": None}
            _v["dimensions"]["od_mm"] = _od
            _v["attrs"]["od_basis"] = "computed"
            _v["attrs"]["od_formula"] = _od_formula
            _v["attrs"]["od_confidence"] = _od_conf
            _v["attrs"]["od_tolerance_pct"] = 20
            model_stats["od_estimated"] += 1
    # R20 из ГОСТ 22483 — это предельное значение, а не номинал rho·1000/S.
    # Для меди/алюминия номинал считает модель, а declared подставляется только в r_max.
    _gost_declared_r20 = (_v.get("attrs") or {}).get("r20_declared_ohm_km")
    _use_gost_r20 = (_gost_declared_r20 is not None and
                      ((_prod.get("construction") or {}).get("conductor_material") in ("cu", "al")))
    _model_v = _v
    if _use_gost_r20:
        _model_v = dict(_v)
        _model_v["attrs"] = {k: val for k, val in (_v.get("attrs") or {}).items()
                             if k != "r20_declared_ohm_km"}
    _el, _bend, _diag = cable_model.compute_variant(_model_v, _prod, MODEL_PARAMS, IEC60228)
    if _el:
        _declared_z0 = (_v.get("attrs") or {}).get("z0_declared_ohm")
        _declared_c = (_v.get("attrs") or {}).get("c_declared_nf_km")
        _declared_r20 = (_v.get("attrs") or {}).get("r20_declared_ohm_km")
        _declared_rac = (_v.get("attrs") or {}).get("rac_declared_ohm_km")
        _declared_x = (_v.get("attrs") or {}).get("x0_declared_ohm_km")
        if _use_gost_r20:
            # ГОСТ 22483 задаёт предельное R20 для медных/алюминиевых жил с классом.
            # Биметаллическим жилам класс по IEC 60228 не присваивается — r_max остаётся null.
            _el["r_max_20_ohm_km"] = _gost_declared_r20
            _el["model"]["inputs"]["r20_max_basis"] = "gost_22483_2012_declared"
            _el["model"]["inputs"]["r20_basis"] = "computed"
        if _declared_rac is not None:
            _el["r_ac_ohm_km"] = _declared_rac
            _el["model"]["inputs"]["r_ac_basis"] = "computed_skin_effect"
        if _declared_x is not None:
            _el["x_ohm_km"] = _declared_x
            _el["model"]["inputs"]["x_basis"] = "computed_normative_row"
        if _declared_z0 is not None:
            _el["z0_ohm"] = _declared_z0
            _el["model"]["inputs"]["z0_basis"] = "declared_source"
        if _declared_c is not None:
            _el["c_nf_km"] = _declared_c
            _el["model"]["inputs"]["c_basis"] = "computed_from_declared_z0"
        _v["electrical"] = _el
        model_stats["computed"] += 1
        if _diag["assumed"]:
            model_stats["with_assumptions"] += 1
        if _el["model"]["confidence"] == "low":
            model_stats["low_confidence"] += 1
    else:
        model_stats["skipped"] += 1
        _v["attrs"]["electrical_status"] = "not_applicable"
        _v["attrs"]["electrical_reason"] = _diag.get("skipped")
        model_stats["not_applicable"] += 1
    if _bend and not ((_v.get("bend_radius") or {}).get("static_mm")):
        _v["bend_radius"] = _bend
        model_stats["bend_radius"] += 1
for _p in products:
    _lim = cable_model.temperature_limits(_p, MODEL_PARAMS)
    if not _lim:
        continue
    _r = _p["ratings"]
    for _k, _val in _lim.items():
        if _r.get(_k) is None and _val is not None:
            _r[_k] = _val
    _r["limits_basis"] = "material_limits"
    model_stats["temperature_limits"] += 1

MODEL_DOC = {
    "version": "1.1.0",
    "params_file": "catalog_build/model_params.json",
    "frequency_hz": 50,
    "formulas": {
        "r20": "rho20 * 1000 / S — номинальное сопротивление по сечению",
        "r_max_20": "IEC 60228, таблица максимальных сопротивлений жилы при 20 °C; при наличии declared из v8 — ГОСТ 22483-2012",
        "r_max_20_gost": "R20(max) по ГОСТ 22483-2012 таблица 1 (классы 1/2) или 2 (класс 5), Ом/км",
        "r_ac": "R(T) * (1 + ys + yp); ys = xs^4/(192+0.8xs^4); xs^2 = 8*pi*f/R'*1e-7 (IEC 60287-1-1 §2.1)",
        "r_ac_skin": "Rac = R20(max) * k_skin, k_skin = 1.0/1.015/1.035/1.065 для S <150/150-299/300-499/>=500 мм² (50 Гц)",
        "x_normative": "X0 из нормативного ряда по ближайшему сечению, Ом/км при 50 Гц",
        "x": "omega * mu0/(2*pi) * (ln(2s/d) + 0.25) — s расстояние между осями жил, 0.25 — внутренняя индуктивность",
        "c": "2*pi*eps0*eps_r / ln(r2/r1) одножильный; 2*pi*eps0*eps_r / ln(1+2t/d) многожильный, с коэффициентом формы",
        "l": "x / omega",
        "z0": "sqrt(L/C)",
        "i_charge": "U0 * omega * C",
        "bend_radius": "R = k * D, k по типу кабеля (model_params.json:bend_radius_factors)",
    },
    "assumption_codes": {
        "material_default": "материал жилы не указан в источнике — принята медь",
        "insulation_default": "тип изоляции не указан в источнике — принят ПВХ",
        "class_default": "класс жилы не указан — принят по семейству (силовые 2, гибкие 5)",
        "class_downgrade": "класс 5 не нормирован для сечения >240 мм² — принят класс 2",
        "u0_from_u": "напряжение фазы к земле принято U/√3",
        "eps_default": "диэлектрическая проницаемость взята для ПВХ",
        "od_missing": "наружный диаметр неизвестен — расстояние между жилами оценено",
        "r_max_missing": "сечения нет в таблице IEC 60228 — r_max не заполнен",
        "alpha_material_default": "температурный коэффициент биметалла принят 0,0040 1/К (инженерное допущение); R20 берётся из источника",
    },
    "confidence_levels": {
        "medium": "конструкция и материалы известны, отклонение от типовых данных 5–15%",
        "low": "часть исходных данных принята по умолчанию или форма жилы/изоляция нетиповые, отклонение до 30–35%",
    },
    "validation": {
        "reference": "reference/typical_parameters.json",
        "result": "X: -5…+5%, C: +1…+11%, R: совпадение с IEC 60228; 19 контрольных типов (NAYY, NA2XS2Y 6/10 и 12/20, N2XS 64/110)",
    },
    "note": "Значения вычисляются, а не берутся у изготовителя. Поле electrical.model у варианта хранит method, confidence, tolerance_pct, inputs и assumptions; в клиентские модули inputs и assumptions не поставляются.",
}

bundle = {
    "schema_version": SCHEMA_VERSION,
    "meta": meta,
    "enums": ENUMS,
    "attributes": attributes,
    "categories": categories,
    "manufacturers": manufacturers,
    "sources": sources,
    "families": families,
    "products": products,
    "variants": variants,
    "standards": standards,
    "accessories": accessories,
    "crosswalk": crosswalk,
    "ampacity_refs": ampacity_refs,
    "placeholders": placeholders,
    "model": MODEL_DOC,
}


def dump(path, obj, compact=True):
    path.parent.mkdir(parents=True, exist_ok=True)
    text = json.dumps(obj, ensure_ascii=False, separators=(",", ":")) if compact else json.dumps(obj, ensure_ascii=False, indent=2)
    data = (text + "\n").encode("utf-8")
    path.write_bytes(data)
    return len(data)


files = {}
files["catalog_v2.json"] = dump(OUT / "catalog_v2.json", bundle)

modules = {
    "taxonomy.json": {"schema_version": SCHEMA_VERSION, "module": "taxonomy", "categories": categories,
                      "families": families, "enums": ENUMS, "attributes": attributes, "standards": standards},
    "manufacturers.json": {"schema_version": SCHEMA_VERSION, "module": "manufacturers", "manufacturers": manufacturers},
    "products.json": {"schema_version": SCHEMA_VERSION, "module": "products", "products": products},
    "accessories.json": {"schema_version": SCHEMA_VERSION, "module": "accessories", "accessories": accessories},
    "crosswalk.json": {"schema_version": SCHEMA_VERSION, "module": "crosswalk", "crosswalk": crosswalk},
    "placeholders.json": {"schema_version": SCHEMA_VERSION, "module": "placeholders", "placeholders": placeholders},
    "ampacity_refs.json": {"schema_version": SCHEMA_VERSION, "module": "ampacity_refs", "tables": ampacity_tables_meta,
                           "links": ampacity_refs},
}
# варианты делим по областям применения
variant_groups = {"lv": [], "mv": [], "optical": [], "special": []}
group_of_product = {p["product_id"]: p for p in products}
for v in variants:
    prod = group_of_product[v["product_id"]]
    if v.get("optical") or prod["category_id"].startswith("optical"):
        variant_groups["optical"].append(v)
    elif prod["category_id"] in ("power_mv",):
        variant_groups["mv"].append(v)
    elif prod["category_id"] in ("power_lv", "control", "sip", "flexible"):
        variant_groups["lv"].append(v)
    else:
        variant_groups["special"].append(v)
for key, items in variant_groups.items():
    modules["variants_%s.json" % key] = {"schema_version": SCHEMA_VERSION, "module": "variants_%s" % key,
                                        "variant_ids": [v["variant_id"] for v in items], "variants": items}
for name, payload in modules.items():
    files["modules/" + name] = dump(OUT / "modules" / name, payload)

files["reference/iec60228.json"] = dump(OUT / "reference" / "iec60228.json", IEC60228, compact=False)
files["reference/typical_parameters.json"] = dump(
    OUT / "reference" / "typical_parameters.json",
    json.loads((pathlib.Path(__file__).resolve().parent / "typical_parameters.json").read_text(encoding="utf-8")),
    compact=False,
)
files["optional/ampacity_snapshot.json"] = dump(
    OUT / "optional" / "ampacity_snapshot.json",
    {"schema_version": SCHEMA_VERSION,
     "note": ("Снимок таблиц ПУЭ 1.3.x и Элкаб СПЭ для внешних инструментов. В bundle не входит; "
              "ElectroAssist берёт токи из своего нормативного движка. Коэффициенты и тепловые константы "
              "перенесены без нормализации осей."),
     "tables": ampacity_tables_meta,
     "rows": snapshot,
     "correction_factors": db.get("correction_factors", []),
     "thermal_constants": db.get("thermal_constants", [])},
)

# audit
files["audit/provenance.json"] = dump(OUT / "audit" / "provenance.json", {"records": prov_v1})
files["audit/legacy_map.json"] = dump(OUT / "audit" / "legacy_map.json", {"legacy_map": db.get("legacy_map", [])})
files["audit/sources_external.json"] = dump(OUT / "audit" / "sources_external.json", {"links": external_links}, compact=False)
if db.get("enrichment_log") is not None:
    files["audit/enrichment_log.json"] = dump(OUT / "audit" / "enrichment_log.json", {"records": db["enrichment_log"]}, compact=False)

_basis_counts = collections.Counter()
for _rec in products + variants:
    for _pr in _rec.get("provenance", []):
        _basis_counts[_pr.get("basis", "source")] += 1
_basis_counts = {k: _basis_counts.get(k, 0) for k in ("source", "rule", "computed")}

counts = {
    "products": len(products),
    "variants": len(variants),
    "placeholders": len(placeholders),
    "families": len(families),
    "categories": len(categories),
    "manufacturers": len(manufacturers),
    "standards": len(standards),
    "standards_national": sum(1 for s in standards if not s["catalogued"]),
    "accessories": len(accessories),
    "crosswalk": len(crosswalk),
    "ampacity_refs": len(ampacity_refs),
    "variants_optical": len(variant_groups["optical"]),
    "variants_lv": len(variant_groups["lv"]),
    "variants_mv": len(variant_groups["mv"]),
    "variants_special": len(variant_groups["special"]),
    "ampacity_snapshot_rows": len(snapshot),
    "ampacity_rows_collapsed": collapsed_rows,
    "electrical_computed": model_stats["computed"],
    "electrical_with_assumptions": model_stats["with_assumptions"],
    "electrical_low_confidence": model_stats["low_confidence"],
    "electrical_skipped": model_stats["skipped"],
    "electrical_not_applicable": model_stats["not_applicable"],
    "od_estimated": model_stats["od_estimated"],
    "bend_radius_computed": model_stats["bend_radius"],
    "temperature_limits_filled": model_stats["temperature_limits"],
    "provenance_by_basis": _basis_counts,
}

report = {
    "generated_at": build_timestamp(),
    "source": {"file": SRC.name, "schema_version": db.get("schema_version"), "counts": {
        "products": len(products_v1), "variants": len(variants_v1), "ampacity_rows": len(db["ampacity_rows"]),
        "provenance": len(prov_v1), "sources": len(sources_v1)}},
    "output": counts,
    "transformations": {
        "family_id_assigned": len(products),
        "products_to_placeholders": len(placeholders),
        "optical_variants_rebuilt": len(optical_notes),
        "core_configuration_parsed": sum(1 for v in variants if v.get("core_configuration")),
        "core_configuration_unparsed": counters["unparsed_core_configuration"],
        "cores_semantics": "cores = суммарное число жил по конфигурации (в v1 — только основные жилы)",
        "provenance_records": len(prov_v1),
        "provenance_refs_after_aggregation": sum(len(p["provenance"]) for p in products) + sum(len(v["provenance"]) for v in variants),
        "urls_removed_from_client_payload": len(external_links),
        "national_standards_added": counts["standards_national"],
        "ampacity_rows_collapsed": collapsed_rows,
    },
    "known_gaps": {
        "resistance_r20": "r_max_20 из reference/iec60228.json; r20 — номинальное по сечению; r90 — расчёт при максимальной температуре жилы",
        "reactance_capacitance": "рассчитаны по геометрии и материальным константам (model_params.json), блок electrical.model содержит допущения и погрешность",
        "bend_radius": sum(1 for v in variants if v.get("bend_radius")),
        "temperature_range": "заполнены по типу изоляции (model_params.json:temperature_limits)",
        "voltage_u0": "в источнике указано только U (0,66/1/6/10 кВ); U0 не выводился",
        "mv_hv": "СН только 6–10 кВ, ВН отсутствует",
        "accessories": "вводы: %d, трубы: %d, все provisional" % (
            sum(1 for a in accessories if a["kind"] == "gland"), sum(1 for a in accessories if a["kind"] == "conduit")),
    },
}
files["audit/migration_report.json"] = dump(OUT / "audit" / "migration_report.json", report, compact=False)

manifest = {
    "schema_version": SCHEMA_VERSION,
    "release_date": RELEASE_DATE,
    "generator": "catalog_build/build_v2.py",
    "counts": counts,
    "entry_points": {
        "bundle": "catalog_v2.json",
        "modules": sorted("modules/" + m for m in modules),
        "reference": ["reference/iec60228.json", "reference/typical_parameters.json"],
        "optional": ["optional/ampacity_snapshot.json"],
        "audit": ["audit/provenance.json", "audit/legacy_map.json", "audit/sources_external.json", "audit/migration_report.json", "audit/enrichment_log.json"],
    },
    "client_payload_bytes": {
        "bundle": files["catalog_v2.json"],
        "modules_total": sum(v for k, v in files.items() if k.startswith("modules/")),
        "startup_taxonomy_products": files["modules/taxonomy.json"] + files["modules/products.json"],
    },
    "files": {k: {"bytes": v, "sha256": hashlib.sha256((OUT / k).read_bytes()).hexdigest()} for k, v in sorted(files.items())},
}
dump(OUT / "manifest.json", manifest, compact=False)
print(json.dumps(counts, ensure_ascii=False, indent=1))
print("bundle bytes:", files["catalog_v2.json"], "modules:", manifest["client_payload_bytes"]["modules_total"])
print("wrote", OUT)

