#!/usr/bin/env python3
"""Слой наполнения v5: стандарты для трёх брендированных изделий.

Правило заказчика: родовые изделия по ГОСТ/ТУ остаются без manufacturer_id,
mpn, gtin и euroclass; брендированные изделия обязаны иметь manufacturer_id
и непустой standard_refs. Три брендированные карточки не имели стандарта —
ссылки найдены в источниках и вносятся с basis=source.

    python3 enrich_v5.py <db/cable_db.json>
"""
from __future__ import annotations

import datetime
import json
import pathlib
import sys

CHECKED_AT = datetime.date.today().isoformat()
SRC = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "db/cable_db.json")
db = json.loads(SRC.read_text(encoding="utf-8"))

SOURCES = [
    {
        "source_id": "src_sip5_gost_r_52373_2005",
        "source_class": "reference",
        "source_kind": "webpage",
        "title": "ГОСТ Р 52373-2005 — провода самонесущие изолированные и защищённые для ВЛ",
        "publisher": None,
        "document_number": "ГОСТ Р 52373-2005",
        "edition": None,
        "year": 2005,
        "url": "http://www.qzcablegroup.com/sip-self-supporting-insulated-aerial-cable",
        "accessed_at": CHECKED_AT,
        "status": "used",
        "notes": "СИП-5 указан в перечне марок по ГОСТ Р 52373-2005; "
                 "вторичное подтверждение — статья «СИП-1, СИП-2, СИП-3, СИП-4» сайта «Фактор света» (URL — в audit/sources_external.json).",
    },
]

# product_id -> (standard, [доп. стандарты], source_id, точная цитата из источника)
FACTS = {
    "prd_sip_5_kamkabel": (
        "ГОСТ Р 52373-2005",
        [],
        "src_sip5_gost_r_52373_2005",
        "«Self supporting insulated wires (Aerial Bundled Conductor) SIP per GOST R 52373-2005»; "
        "СИП-5 — в перечне марок без несущей нейтрали",
    ),
    "prd_olflex_heat_180_sihf_lapp": (
        "EN 50525-2-83",
        [],
        "src_lapp_sihf",
        "Раздел «Стандарты / Сертификаты соответствия»: «На основе EN 50525-2-83»; "
        "маркировка жил VDE 0293-308, цифровая — VDE 0250",
    ),
    "prd_silikonovyy_kabel_so_steklovolokonnoy_opletkoy_tebaoflex": (
        "DIN VDE 0250-1",
        ["EN 50525-2-83", "JB/T 8734"],
        "src_tebaoflex_srgk",
        "Раздел «Нормативные стандарты»: «DIN VDE 0250-1 / EN 50525-2-83 / JB/T 8734»",
    ),
}

added = {"sources": 0, "fields": 0, "provenance": 0}
prod_by_id = {p["product_id"]: p for p in db["products"]}
src_ids = {s["source_id"] for s in db["sources"]}

for s in SOURCES:
    if s["source_id"] not in src_ids:
        db["sources"].append(dict(s))
        src_ids.add(s["source_id"])
        added["sources"] += 1

prov = db["provenance"]
max_id = max(int(r["provenance_id"].split("_")[1]) for r in prov)
seen = {(r["entity_type"], r["entity_id"], r["field_group"], r["source_id"], r.get("locator")) for r in prov}
log = db.get("enrichment_log") or []


def add_prov(entity_type, entity_id, entry):
    global max_id
    key = (entity_type, entity_id, entry["field_group"], entry["source_id"], entry.get("locator"))
    if key in seen:
        return False
    max_id += 1
    prov.append({
        "provenance_id": "prv_%06d" % max_id,
        "entity_type": entity_type,
        "entity_id": entity_id,
        "field_group": entry["field_group"],
        "source_id": entry["source_id"],
        "locator": entry.get("locator"),
        "status": "provisional",
        "checked_date": CHECKED_AT,
        "notes": None,
        "basis": "source",
    })
    seen.add(key)
    added["provenance"] += 1
    return True


for pid, (standard, extra, sid, locator) in FACTS.items():
    p = prod_by_id.get(pid)
    if p is None:
        print("WARN: нет изделия", pid, file=sys.stderr)
        continue
    if not p.get("standard"):
        p["standard"] = standard
        log.append({"entity": "product", "id": pid, "field": "standard",
                    "value": standard, "basis": "source", "locator": locator})
        added["fields"] += 1
    for doc in extra:
        vals = p.setdefault("standards", [])
        if doc not in vals:
            vals.append(doc)
            log.append({"entity": "product", "id": pid, "field": "standards",
                        "value": doc, "basis": "source", "locator": locator})
            added["fields"] += 1
    add_prov("product", pid, {"field_group": "standards", "source_id": sid, "locator": locator})

if log:
    db["enrichment_log"] = log
db["updated_at"] = CHECKED_AT

SRC.write_text(json.dumps(db, ensure_ascii=False, indent=1), encoding="utf-8")
print("v5: sources +%d, fields +%d, provenance +%d" % (
    added["sources"], added["fields"], added["provenance"]))
