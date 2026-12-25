"""Расчётная модель параметров кабеля без привязки к изготовителю.

Идея: параметры кабеля определяются конструкцией (сечение, материал жилы, тип
изоляции, число жил, номинальное напряжение, форма жилы) и физическими
константами материалов, а не конкретным изготовителем. Поэтому их можно
вычислить, а не искать в паспорте.

Модель даёт:
  * r20        — номинальное сопротивление жилы по ρ и сечению;
  * r_max_20   — максимальное сопротивление по IEC 60228 (если сечение/класс есть в таблице);
  * r90/r70    — сопротивление переменному току при максимальной температуре жилы
                 (скин-эффект и эффект близости по IEC 60287-1-1, §2.1);
  * x          — индуктивное сопротивление по формуле GMD с внутренней индуктивностью;
  * c          — ёмкость (коаксиальная формула; для секторных жил — с коэффициентом формы);
  * l, z0      — индуктивность и волновое сопротивление;
  * i_charge   — ёмкостный ток на км;
  * bend_radius— радиус изгиба по правилу R = k·D.

Все исходные числа лежат в model_params.json и помечены как инженерные
допущения. Результат всегда сопровождается блоком model: method, confidence,
tolerance_pct, inputs, assumptions.
"""
from __future__ import annotations

import json
import math
from pathlib import Path

HERE = Path(__file__).resolve().parent
PARAMS_PATH = HERE / "model_params.json"


def load_params(path=None):
    return json.loads(Path(path or PARAMS_PATH).read_text(encoding="utf-8"))


def _key(section):
    return "%g" % float(section)


def _family_prefix(family_id):
    for prefix in ("pwr_lv", "pwr_mv", "pwr_hv", "pwr_aerial", "sp_geophysical", "sp_appliance",
                   "sp_thermostable", "sp_ship", "sp_mining", "opt_", "ctl_", "sig_", "data_"):
        if family_id.startswith(prefix):
            return prefix
    return family_id[:3]


def conductor_class(product, params):
    declared = (product.get("construction") or {}).get("conductor_class")
    if declared:
        return str(declared), "declared"
    # биметаллическая жила (сталь-медь): IEC 60228 классы для неё не нормирует,
    # сопротивление берётся из источника, а не считается по меди
    if (product.get("construction") or {}).get("conductor_material") == "bimetal":
        return None, "not_applicable"
    family_id = product["family_id"]
    for key, value in params["constants"]["default_class_by_family_prefix"].items():
        if family_id.startswith(key):
            if value:
                return value, "family_default"
            return None, "unknown"
    return None, "unknown"


def conductor_diameter(section, cls, params, diameter=None):
    if diameter:
        return float(diameter), None
    k = params["constants"]["k_fill_by_class"].get(str(cls) or "2", 0.78)
    return math.sqrt(4.0 * section / (math.pi * k)), k


def thickness_by_section(section, voltage_kv, insulation, params):
    table = params["insulation_thickness_mm"]
    key = "lv"
    if voltage_kv and voltage_kv >= 3:
        if insulation == "paper":
            key = "mv_paper"
        elif voltage_kv >= 60:
            key = "hv_xlpe"
        elif voltage_kv >= 12:
            key = "mv_xlpe_12_20"
        else:
            key = "mv_xlpe_6_10"
        return table[key][0][1], key
    for limit, value in table["lv"]:
        if section <= limit:
            return value, key
    return table["lv"][-1][1], key


def iec60228_lookup(section, material, cls, reference):
    if material not in ("cu", "al") or not cls:
        return None
    table = reference.get("class_%s" % cls)
    if not table:
        return None
    values = table.get(material) or {}
    return values.get(_key(section))


def compute_variant(variant, product, params, reference, f_hz=50.0):
    """Возвращает (electrical, bend_radius, diagnostics) для одного типоразмера."""
    construction = product.get("construction") or {}
    section = variant.get("cross_section_mm2")
    prefix = _family_prefix(product["family_id"])
    is_optical = prefix == "opt_" or (product.get("ratings") or {}).get("voltage_system") == "optical"
    if is_optical:
        # электрических параметров у оптического кабеля нет, но радиус изгиба считается
        return None, bend_radius(variant, product, params), {"skipped": "optical", "assumed": False}
    if not section:
        return None, None, {"skipped": "no_section", "assumed": False}

    attrs = variant.get("attrs") or {}
    assumptions = []
    material = construction.get("conductor_material")
    if not material:
        material = params["constants"]["default_conductor_material"]
        assumptions.append("material_default")
    insulation = construction.get("insulation")
    if not insulation:
        insulation = params["constants"]["default_insulation"]
        assumptions.append("insulation_default")
    cls, cls_basis = conductor_class(product, params)
    if cls_basis not in ("declared", "not_applicable"):
        assumptions.append("class_default")
    if cls == "5" and section > 240:
        cls = "2"
        assumptions.append("class_downgrade")

    voltage = variant.get("voltage") or {}
    u_kv = voltage.get("u_kv")
    u0_kv = voltage.get("u0_kv")
    if u0_kv is None and u_kv:
        u0_kv = u_kv if u_kv >= 3 else u_kv / math.sqrt(3.0)
        if u_kv < 3:
            assumptions.append("u0_from_u")

    dc, k_fill = conductor_diameter(section, cls, params, attrs.get("conductor_diameter_mm"))
    if attrs.get("insulation_thickness_mm"):
        ti, t_key = float(attrs["insulation_thickness_mm"]), "declared_source"
    else:
        ti, t_key = thickness_by_section(section, u_kv, insulation, params)
    shape = variant.get("shape") or "round"
    cfg = variant.get("core_configuration") or {}
    cores = cfg.get("main_cores") or variant.get("cores") or 1
    od = (variant.get("dimensions") or {}).get("od_mm")

    eps = params["dielectric"].get(insulation) or params["dielectric"]["pvc"]
    eps_r = eps["eps_r"]
    if insulation not in params["dielectric"]:
        assumptions.append("eps_default")

    eps0 = params["constants"]["eps0_f_per_m"]
    mu0 = params["constants"]["mu0_h_per_m"]
    omega = 2.0 * math.pi * f_hz
    r_c = dc / 2.0

    # --- ёмкость ---
    if cores == 1:
        if u_kv and u_kv >= 3:
            r1 = r_c + params["screens_mm"]["mv_conductor_screen"]
        else:
            r1 = r_c
        r2 = r1 + ti
        c_f_m = 2.0 * math.pi * eps0 * eps_r / math.log(r2 / r1)
    else:
        c_f_m = 2.0 * math.pi * eps0 * eps_r / math.log(1.0 + 2.0 * ti / dc)
        c_f_m *= params["shape_factors"]["capacitance"].get(shape, 1.0)
    c_nf_km = c_f_m * 1e12

    # --- индуктивное сопротивление ---
    if cores == 1:
        s = od if od else (2.0 * (r_c + ti) + 6.0)
        if not od:
            assumptions.append("od_missing")
    else:
        s = (dc + 2.0 * ti) * params["shape_factors"]["spacing"].get(shape, 1.0)
    x_ohm_km = omega * (mu0 / (2.0 * math.pi)) * (math.log(2.0 * s / dc) + params["internal_inductance_term"]) * 1000.0

    # --- сопротивления ---
    rho = params["constants"]["rho20_ohm_mm2_per_m"].get(material)
    alpha = params["constants"]["alpha_per_k"].get(material)
    declared_r20 = attrs.get("r20_declared_ohm_km")
    if declared_r20:
        r20_nominal = float(declared_r20)
    else:
        r20_nominal = rho * 1000.0 / section if rho else None
    r_max_20 = iec60228_lookup(section, material, cls, reference)
    if r_max_20 is None and r20_nominal is not None and not declared_r20 and material in ("cu", "al"):
        assumptions.append("r_max_missing")
    if material == "bimetal":
        assumptions.append("alpha_material_default")

    temp = params["temperature_limits"].get(insulation) or {}
    t_max = (product.get("ratings") or {}).get("conductor_max_c") or temp.get("conductor_max_c")
    r_ac = None
    if r20_nominal and alpha and t_max:
        base = r_max_20 if r_max_20 else r20_nominal
        r_dc_t = base * (1.0 + alpha * (t_max - 20.0))
        r_prime = r_dc_t / 1000.0  # Ом/м
        xs2 = 8.0 * math.pi * f_hz / r_prime * 1e-7
        ys = xs2 ** 2 / (192.0 + 0.8 * xs2 ** 2)
        xp2 = xs2  # kp = ks = 1
        yp = 0.0
        if cores > 1:
            yp = (xp2 ** 2 / (192.0 + 0.8 * xp2 ** 2)) * (dc / s) ** 2 * (0.312 * (dc / s) ** 2 + 0.27)
        r_ac = r_dc_t * (1.0 + ys + yp)

    l_mh_km = x_ohm_km / (omega / 1000.0) if x_ohm_km else None
    z0 = None
    if l_mh_km and c_nf_km:
        z0 = math.sqrt((l_mh_km * 1e-3 / 1000.0) / (c_nf_km * 1e-9 / 1000.0))
    i_charge = None
    if c_nf_km and u0_kv:
        i_charge = u0_kv * 1000.0 * omega * (c_nf_km * 1e-9)

    confidence = "medium"
    tolerance = 15
    if "material_default" in assumptions or "insulation_default" in assumptions:
        confidence = "low"
        tolerance = 30
    elif shape != "round" or not od:
        confidence = "low"
        tolerance = 30
    if insulation in ("paper", "silicone", "rubber"):
        confidence = "low"
        tolerance = 35

    electrical = {
        "r20_ohm_km": round(r20_nominal, 4) if r20_nominal else None,
        "r_max_20_ohm_km": r_max_20,
        "r90_ohm_km": round(r_ac, 4) if r_ac else None,
        "x_ohm_km": round(x_ohm_km, 4),
        "c_nf_km": round(c_nf_km, 1),
        "l_mh_km": round(l_mh_km, 4) if l_mh_km else None,
        "z0_ohm": round(z0, 1) if z0 else None,
        "charging_current_a_km": round(i_charge, 3) if i_charge else None,
        "model": {
            "method": "computed",
            "confidence": confidence,
            "tolerance_pct": tolerance,
            "formulas": "model.formulas",
            "inputs": {
                "section_mm2": section,
                "cores": cores,
                "shape": shape,
                "conductor_material": material,
                "conductor_class": cls,
                "insulation": insulation,
                "eps_r": eps_r,
                "conductor_diameter_mm": round(dc, 2),
                "insulation_thickness_mm": ti,
                "insulation_thickness_table": t_key,
                "spacing_mm": round(s, 2),
                "od_mm": od,
                "conductor_max_c": t_max,
                "k_fill": k_fill,
                "r20_basis": "declared_source" if declared_r20 else "computed",
                "insulation_thickness_source": t_key,
            },
            "assumptions": assumptions,
        },
    }

    # --- радиус изгиба ---
    bend = bend_radius(variant, product, params)

    diagnostics = {
        "insulation": insulation,
        "material": material,
        "class": cls,
        "class_basis": cls_basis,
        "assumed": bool(assumptions),
        "shape": shape,
    }
    return electrical, bend, diagnostics


def bend_radius(variant, product, params):
    """R = k·D по типу кабеля (model_params.json:bend_radius_factors)."""
    od = (variant.get("dimensions") or {}).get("od_mm")
    if not od:
        return None
    prefix = _family_prefix(product["family_id"])
    cfg = variant.get("core_configuration") or {}
    cores = cfg.get("main_cores") or variant.get("cores") or 1
    group = params["bend_group_by_family_prefix"].get(prefix)
    if group == "power_multi" and cores == 1:
        group = "power_single"
    if group is None:
        group = "control"
    factors = params["bend_radius_factors"][group]
    return {
        "static_mm": round(factors["static"] * od, 1),
        "dynamic_mm": round(factors["dynamic"] * od, 1),
        "factor_static": factors["static"],
        "factor_dynamic": factors["dynamic"],
        "source": "model_params.json:bend_radius_factors[%s]" % group,
        "basis": "rule",
        "confidence": "medium",
    }


def estimate_od(variant, product, params, reference=None):
    """Оценка наружного диаметра по конструкции (когда OD нет в источнике).

    Плоский кабель: приведённый диаметр d_экв = 2·sqrt(W·H/π).
    Круглый многожильный: D = d_изол·k_укладки(n) + 2·t_оболочки,
    где d_изол = d_жилы + 2·t_изоляции; d_жилы — по сечению и коэффициенту
    заполнения класса, t_изоляции — по таблице model_params.

    Возвращает (od_mm, formula, confidence) либо (None, None, None).
    """
    dims = variant.get("dimensions") or {}
    w, h = dims.get("width_mm"), dims.get("height_mm")
    if w and h:
        return round(2.0 * math.sqrt(w * h / math.pi), 2), "d_экв = 2·sqrt(W·H/π) — приведённый диаметр плоского кабеля", "low"
    section = variant.get("cross_section_mm2")
    if not section:
        return None, None, None
    construction = product.get("construction") or {}
    cls, _ = conductor_class(product, params)
    _attrs = variant.get("attrs") or {}
    dc, _ = conductor_diameter(section, cls, params, _attrs.get("conductor_diameter_mm"))
    voltage = variant.get("voltage") or {}
    insulation = construction.get("insulation") or params["constants"]["default_insulation"]
    if _attrs.get("insulation_thickness_mm"):
        ti = float(_attrs["insulation_thickness_mm"])
    else:
        ti, _ = thickness_by_section(section, voltage.get("u_kv"), insulation, params)
    cfg = variant.get("core_configuration") or {}
    cores = cfg.get("main_cores") or variant.get("cores") or 1
    lay = params["core_lay_factors"].get(str(int(cores)), round(math.sqrt(cores) * 1.05, 3))
    d_core = (dc + 2.0 * ti) * lay
    sheath = construction.get("sheath")
    t_sh = 0.0
    if sheath not in (None, "none"):
        for limit, value in params["sheath_thickness_mm"]:
            if d_core <= limit:
                t_sh = value
                break
        else:
            t_sh = params["sheath_thickness_mm"][-1][1]
    od = d_core + 2.0 * t_sh
    formula = ("D = (d_жилы + 2·t_изол)·k_укладки(%d) + 2·t_оболочки = (%.2f + 2·%.2f)·%.3f + 2·%.1f"
               % (cores, dc, ti, lay, t_sh))
    return round(od, 2), formula, "low"


def temperature_limits(product, params):
    insulation = (product.get("construction") or {}).get("insulation")
    if not insulation:
        return None
    limits = params["temperature_limits"].get(insulation)
    if not limits:
        return None
    material = (product.get("construction") or {}).get("conductor_material")
    k = (params["short_circuit_k"].get(material) or {}).get(insulation) if material else None
    return {
        "temp_min_c": limits["temp_min_c"],
        "temp_max_c": limits["temp_max_c"],
        "temp_install_min_c": limits["temp_install_min_c"],
        "conductor_max_c": limits["conductor_max_c"],
        "short_circuit_max_c": limits["short_circuit_max_c"],
        "k_a_sqrt_s_mm2": k,
    }


# --------------------------------------------------------------------------
# Проверка модели на независимых типовых данных
# --------------------------------------------------------------------------

def validate(reference_path, params=None, f_hz=50.0):
    """Сверяет расчёт с независимым набором типовых параметров (pandapower std_types).

    Для сверки синтезируется запись изделия/варианта: NA2XS2Y — одножильный
    алюминиевый с XLPE; NAYY — четырёхжильный секторный с ПВХ.
    Наружный диаметр для X оценивается как d + 2t + 12 (МЭК 60502-2, экран+оболочка).
    """
    params = params or load_params()
    reference = json.loads(Path(HERE.parent / "cable_catalog_v2" / "reference" / "iec60228.json").read_text(encoding="utf-8"))
    rows = []
    payload = json.loads(Path(reference_path).read_text(encoding="utf-8"))
    for item in payload.get("types", payload):
        name = item["name"]
        section = item["section_mm2"]
        lv = item["voltage"] == "LV"
        hv = item["voltage"] == "HV"
        product = {
            "family_id": "pwr_lv_xlpe" if lv else "pwr_mv_xlpe",
            "construction": {"conductor_material": "al" if not hv else "cu",
                             "insulation": "pvc" if lv else "xlpe",
                             "conductor_class": "2"},
            "ratings": {"voltage_system": "lv" if lv else "mv"},
        }
        u_kv = 1.0 if lv else (10.0 if "6/10" in name else (20.0 if "12/20" in name else 110.0))
        variant = {
            "cross_section_mm2": section,
            "cores": 4 if lv else 1,
            "shape": "sector" if lv else "round",
            "core_configuration": {"main_cores": 4 if lv else 1},
            "voltage": {"u_kv": u_kv},
            "dimensions": {"od_mm": None},
        }
        # для сверки X задаём диаметр по геометрии: d + 2t + оболочка/экран
        el, _, diag = compute_variant(variant, product, params, reference, f_hz)
        dc = el["model"]["inputs"]["conductor_diameter_mm"]
        ti = el["model"]["inputs"]["insulation_thickness_mm"]
        if hv:
            variant["dimensions"]["od_mm"] = dc + 2 * (16.0 + 3.2) + 15.0
            el, _, _ = compute_variant(variant, product, params, reference, f_hz)
        elif lv:
            variant["dimensions"]["od_mm"] = dc + 2 * ti + 6.0
            el, _, _ = compute_variant(variant, product, params, reference, f_hz)
        else:
            # экраны по жиле и изоляции + медный экран + оболочка
            variant["dimensions"]["od_mm"] = dc + 2 * (ti + 3.2) + 6.5
            el, _, _ = compute_variant(variant, product, params, reference, f_hz)
        rows.append({
            "name": name,
            "section_mm2": section,
            "ref_r": item["r_ohm_km"], "calc_r_max": el["r_max_20_ohm_km"],
            "ref_x": item["x_ohm_km"], "calc_x": el["x_ohm_km"],
            "ref_c": item["c_nf_km"], "calc_c": el["c_nf_km"],
        })
    return rows


def _dev(calc, ref):
    if calc is None or not ref:
        return None
    return round((calc - ref) / ref * 100.0, 1)


if __name__ == "__main__":
    import sys
    ref = sys.argv[1] if len(sys.argv) > 1 else str(HERE / "typical_parameters.json")
    rows = validate(ref)
    print(f"{'тип':40} {'S':>5} {'R расч':>7} {'R IEC':>7} {'X расч':>7} {'X тип':>7} {'ΔX%':>6} {'C расч':>7} {'C тип':>6} {'ΔC%':>6}")
    for r in rows:
        print(f"{r['name']:40} {r['section_mm2']:5.0f} {r['calc_r_max'] or 0:7.3f} {r['ref_r']:7.3f} "
              f"{r['calc_x']:7.3f} {r['ref_x']:7.3f} {_dev(r['calc_x'], r['ref_x']):6.1f} "
              f"{r['calc_c']:7.0f} {r['ref_c']:6.0f} {_dev(r['calc_c'], r['ref_c']):6.1f}")
