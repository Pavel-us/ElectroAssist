#!/usr/bin/env python3
"""Собирает клиентский модуль базы трансформаторов.

    python3 data/transformers/emit_app_module.py [transformer_db.json] [app_dir]

Пишет <app_dir>/transformer-catalog-data.js с глобальным объектом
EATransformerCatalogData. Внешние URL и официальные сайты брендов в модуль
не попадают; статусы и source_key сохраняются.
"""
from __future__ import annotations

import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parents[2]
src = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / 'data/transformers/transformer_db.json'
app = pathlib.Path(sys.argv[2]) if len(sys.argv) > 2 else ROOT / 'src'

db = json.loads(src.read_text(encoding='utf-8'))
categories = db.get('categories') or []
cat_names = [c['name'] for c in categories]
cat_idx = {name: i for i, name in enumerate(cat_names)}
brands = db.get('brands') or []
brand_names = []
brand_idx = {}
for b in brands:
    name = b.get('name')
    if name not in brand_idx:
        brand_idx[name] = len(brand_names)
        brand_names.append(name)
brand_out = [{
    'name': b.get('name'),
    'market': b.get('market') or [],
    'verification_status': b.get('verification_status'),
    'source_key': b.get('source_key'),
} for b in brands]

series_list = db.get('series') or []
series_names = []
series_idx = {}
series_brand = []
series_cat = []
for s in series_list:
    name = s.get('brand')
    if name not in brand_idx:
        brand_idx[name] = len(brand_names)
        brand_names.append(name)
        brand_out.append({'name': name, 'market': [], 'verification_status': None, 'source_key': 'brand_site'})
    series_names.append(s.get('series'))
    series_idx.setdefault((s.get('brand'), s.get('series'), s.get('category')), len(series_names) - 1)
    series_brand.append(brand_idx[s.get('brand')])
    series_cat.append(cat_idx.get(s.get('category'), -1))
series_out = [[
    s.get('id'), cat_idx.get(s.get('category'), -1), brand_idx.get(s.get('brand'), -1),
    s.get('series'), s.get('model_count', 0), s.get('parameter_schema') or []
] for s in series_list]

param_orders = []
for c in categories:
    params = c.get('parameters') or {}
    order = list(params.get('required') or [])
    for key in params.get('optional') or []:
        if key not in order:
            order.append(key)
    param_orders.append(order)

model_rows = []
model_series = []
for m in db.get('models') or []:
    key = (m.get('brand'), m.get('series'), m.get('category'))
    sidx = series_idx.get(key)
    if sidx is None:
        continue
    cidx = cat_idx.get(m.get('category'), -1)
    order = param_orders[cidx] if 0 <= cidx < len(param_orders) else []
    params = m.get('parameters') or {}
    values = [params.get(k) for k in order]
    while values and values[-1] is None:
        values.pop()
    model_rows.append([m.get('model'), sidx, values])
    model_series.append(sidx)

sources = [{
    'source_key': s.get('source_key'),
    'source_type': s.get('source_type'),
    'title': s.get('title'),
    'publisher': s.get('publisher'),
    'document_id': s.get('document_id'),
    'checked_date': s.get('checked_date'),
    'status': s.get('status'),
    'note': s.get('note'),
} for s in db.get('sources') or []]

verified = [{
    'id': p.get('id'),
    'designation': p.get('designation'),
    'series': p.get('series'),
    'brand': p.get('brand'),
    'manufacturer': p.get('manufacturer'),
    'standard': p.get('standard'),
    'designation_origin': p.get('designation_origin'),
    'category': p.get('category'),
    'parameters': p.get('parameters') or {},
    'status': p.get('status'),
    'source_status': p.get('source_status'),
    'source_key': p.get('source_key'),
    'source_document': p.get('source_document'),
    'checked_date': p.get('checked_date'),
    'note': p.get('note'),
} for p in db.get('verified_products') or []]

facts = db.get('verification_facts') or []

payload = {
    'schema_version': db.get('schema_version'),
    'module': db.get('module'),
    'meta': db.get('meta') or {},
    'categories': categories,
    'brands': brand_out,
    'sources': sources,
    'verifiedProducts': verified,
    'verificationFacts': facts,
    'seriesFields': ['id', 'categoryIdx', 'brandIdx', 'series', 'modelCount', 'parameterSchema'],
    'series': series_out,
    'modelFields': ['model', 'seriesIdx', 'paramValues'],
    'models': model_rows,
    'paramOrders': param_orders,
    'selectionCriteria': db.get('selection_criteria') or {},
    'replacementRules': db.get('replacement_rules') or {},
    'brandCorrections': db.get('brand_corrections') or {},
    'statistics': db.get('statistics') or {},
}

text = (
    "/* Данные базы трансформаторов ElectroAssist (schema %s).\n"
    " * Сгенерировано data/transformers/emit_app_module.py; правки вносятся в JSON.\n"
    " * Загружается лениво перед показом справочника трансформаторов. */\n"
    "(function(root){\n  root.EATransformerCatalogData = %s;\n})(typeof globalThis !== 'undefined' ? globalThis : "
    "(typeof window !== 'undefined' ? window : this));\n"
    % (db.get('schema_version'), json.dumps(payload, ensure_ascii=False, separators=(',', ':')))
)
target = app / 'transformer-catalog-data.js'
target.write_text(text, encoding='utf-8')
print('written %s (%.1f KB), series=%d models=%d verified=%d facts=%d sources=%d' % (
    target, len(text.encode('utf-8')) / 1024.0, len(series_out), len(model_rows),
    len(verified), len(facts), len(sources)))
