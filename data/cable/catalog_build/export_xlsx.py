#!/usr/bin/env python3
"""Выгрузка каталога v2 в XLSX из одного источника (bundle).

    python3 export_xlsx.py <catalog_dir> <out.xlsx>
"""
import json
import pathlib
import sys

from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter

cat = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "cable_catalog_v2")
out = pathlib.Path(sys.argv[2] if len(sys.argv) > 2 else "cable_catalog_v2.xlsx")
bundle = json.loads((cat / "catalog_v2.json").read_text(encoding="utf-8"))

HEADER = PatternFill("solid", fgColor="1F4E6D")
HEADER_FONT = Font(color="FFFFFF", bold=True, size=10)


def sheet(wb, title, columns, rows):
    ws = wb.create_sheet(title)
    ws.append(columns)
    for cell in ws[1]:
        cell.fill = HEADER
        cell.font = HEADER_FONT
        cell.alignment = Alignment(wrap_text=True, vertical="center")
    for row in rows:
        ws.append(row)
    ws.freeze_panes = "A2"
    ws.auto_filter.ref = ws.dimensions
    for idx, name in enumerate(columns, start=1):
        width = max(len(str(name)) + 2, 12)
        for cell in ws[get_column_letter(idx)][1:60]:
            if cell.value is not None:
                width = max(width, min(46, len(str(cell.value)) + 2))
        ws.column_dimensions[get_column_letter(idx)].width = width
    return ws


wb = Workbook()
wb.remove(wb.active)

sheet(wb, "categories", ["category_id", "parent_id", "name_ru", "name_en", "sort_order", "status"],
      [[c["category_id"], c["parent_id"], c["names"]["ru"], c["names"].get("en"), c["sort_order"], c["status"]]
       for c in bundle["categories"]])

sheet(wb, "families", ["family_id", "category_id", "name_ru", "name_en", "profile_group", "ampacity_policy",
                       "required_attributes", "optional_attributes", "standards_direct", "status"],
      [[f["family_id"], f["category_id"], f["names"]["ru"], f["names"].get("en"), f["profile_group"], f["ampacity_policy"],
        "; ".join(f["required_attributes"]), "; ".join(f["optional_attributes"]),
        "; ".join(f["standards"]["direct"]), f["status"]] for f in bundle["families"]])

sheet(wb, "manufacturers", ["manufacturer_id", "name", "country", "status"],
      [[m["manufacturer_id"], m["name"], m["country"], m["status"]] for m in bundle["manufacturers"]])

sheet(wb, "standards", ["standard_id", "document", "system", "title", "catalogued", "verification_status"],
      [[s["standard_id"], s["document"], s["system"], s["title"], s["catalogued"], s["verification_status"]]
       for s in bundle["standards"]])

sheet(wb, "products", ["product_id", "marking", "family_id", "category_id", "manufacturer_id", "brand",
                       "conductor", "class", "insulation", "sheath", "armor", "screen", "voltage_system",
                       "fire", "standard_refs", "status", "notes"],
      [[p["product_id"], p["marking"], p["family_id"], p.get("category_id"), p["manufacturer_id"], p.get("brand"),
        p["construction"]["conductor_material"], p["construction"]["conductor_class"], p["construction"]["insulation"],
        p["construction"]["sheath"], p["construction"]["armor"], p["construction"]["screen"],
        p["ratings"]["voltage_system"], p["attrs"].get("fire_performance"), "; ".join(p["standard_refs"]),
        p["status"], p.get("notes")] for p in bundle["products"]])

product_marking = {p["product_id"]: p["marking"] for p in bundle["products"]}
var_rows = []
for v in bundle["variants"]:
    cfg = v.get("core_configuration") or {}
    dims = v.get("dimensions") or {}
    opt = v.get("optical") or {}
    var_rows.append([
        v["variant_id"], v["product_id"], product_marking.get(v["product_id"]), v.get("designation"),
        v.get("cores"), cfg.get("main_cores"), cfg.get("main_section_mm2"), cfg.get("neutral_section_mm2"),
        cfg.get("pe_section_mm2"), v.get("cross_section_mm2"), (v.get("voltage") or {}).get("u_kv"),
        v.get("shape"), dims.get("od_mm"), dims.get("width_mm"), dims.get("height_mm"), v.get("mass_kg_km"),
        opt.get("fibre_count") or v.get("attrs", {}).get("fibre_count_max"),
        (v.get("electrical") or {}).get("r20_ohm_km"), (v.get("electrical") or {}).get("r_max_20_ohm_km"),
        (v.get("electrical") or {}).get("r90_ohm_km"), (v.get("electrical") or {}).get("x_ohm_km"),
        (v.get("electrical") or {}).get("c_nf_km"), (v.get("electrical") or {}).get("z0_ohm"),
        (v.get("electrical") or {}).get("charging_current_a_km"),
        (v.get("bend_radius") or {}).get("static_mm"), (v.get("bend_radius") or {}).get("dynamic_mm"),
        ((v.get("electrical") or {}).get("model") or {}).get("confidence"),
        v.get("status"), v.get("notes"),
    ])
sheet(wb, "variants", ["variant_id", "product_id", "marking", "designation", "cores", "main_cores", "main_section_mm2",
                       "neutral_section_mm2", "pe_section_mm2", "cross_section_mm2", "u_kv", "shape", "od_mm",
                       "width_mm", "height_mm", "mass_kg_km", "fibre_count",
                       "r20_ohm_km", "r_max_20_ohm_km", "r90_ohm_km", "x_ohm_km", "c_nf_km", "z0_ohm",
                       "i_charge_a_km", "bend_static_mm", "bend_dynamic_mm", "model_confidence", "status", "notes"], var_rows)

sheet(wb, "accessories", ["accessory_id", "kind", "manufacturer_id", "series", "type", "thread", "thread_system",
                          "material", "ip_rating", "armor_type", "cable_od_min_mm", "cable_od_max_mm",
                          "outer_diameter_mm", "inner_diameter_mm", "status"],
      [[a["accessory_id"], a["kind"], a["manufacturer_id"], a.get("series"), a.get("type"), a.get("thread"),
        a.get("thread_system"), a.get("material"), a.get("ip_rating"), a.get("armor_type"), a.get("cable_od_min_mm"),
        a.get("cable_od_max_mm"), a.get("outer_diameter_mm"), a.get("inner_diameter_mm"), a["status"]]
       for a in bundle["accessories"]])

sheet(wb, "crosswalk", ["crosswalk_id", "system", "har_reference", "designations", "description", "standard",
                        "family_id", "match_basis", "product_ids", "placeholder_ids", "status"],
      [[e["crosswalk_id"], e["system"], e.get("har_reference"), ", ".join(e["designations"]), e.get("description"),
        e.get("standard"), e.get("family_id"), e["match_basis"], "; ".join(e["product_ids"]),
        "; ".join(e.get("placeholder_ids", [])), e["status"]] for e in bundle["crosswalk"]])

sheet(wb, "placeholders", ["placeholder_id", "marking", "category_id", "suggested_family_id",
                           "suggested_confidence", "status", "reason"],
      [[p["placeholder_id"], p["marking"], p["category_id"], p["suggested_family_id"], p.get("suggested_confidence"),
        p["status"], p.get("reason")] for p in bundle["placeholders"]])

sheet(wb, "ampacity_refs", ["variant_id", "table_ids"],
      [[r["variant_id"], "; ".join(r["table_ids"])] for r in bundle["ampacity_refs"]])

sheet(wb, "sources", ["source_id", "source_type", "title", "document_number", "year", "status", "notes"],
      [[s["source_id"], s["source_type"], s["title"], s.get("document_number"), s.get("year"), s["status"],
        s.get("notes")] for s in bundle["sources"]])

wb.save(out)
print("wrote", out, "sheets:", len(wb.sheetnames))
