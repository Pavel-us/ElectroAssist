#!/usr/bin/env python3
"""Импорт пакета Transformer Database (v1.0.0) в базу ElectroAssist.

    python3 data/transformers/import_transformer_package.py <source_dir> data/transformers/transformer_db.json

Источник — transformer_database.json из присланного пакета. Скрипт ничего не
добавляет от себя: сохраняет категории, серии, модели, подтверждённые изделия,
факты, критерии подбора и правила замены, проставляет статусы ElectroAssist и
убирает внешние URL из будущих клиентских данных (URL остаются в sources базы
и документации). Повторный запуск идемпотентен.
"""
from __future__ import annotations

import json
import pathlib
import re
import sys
from collections import Counter, OrderedDict

ROOT = pathlib.Path(__file__).resolve().parents[2]
SRC_DEFAULT = pathlib.Path('/home/user/Рабочий стол/Папка/для проекта/трансформаторы/transformer_database.json')
OUT_DEFAULT = ROOT / 'data/transformers/transformer_db.json'

CHECKED_DATE = '2026-12-18'

SOURCE_META = {
    'meganorm.ru/Data2/1/4293853/4293853140.pdf': {
        'key': 'gost_kpo_typical_p17',
        'title': 'Типовые исполнения трансформаторов (PDF, 4293853140.pdf)',
        'publisher': 'meganorm.ru — зеркало нормативной документации',
        'source_type': 'normative_mirror_pdf',
        'note': 'Обозначения и номиналы из таблиц типоразмеров; зеркало нормативного документа, не карточка производителя.',
    },
    'meganorm.ru/Data2/1/4294838/4294838239.pdf': {
        'key': 'gost_12965_85_p34',
        'title': 'Трансформаторы по ГОСТ 12965-85 (PDF, 4294838239.pdf)',
        'publisher': 'meganorm.ru — зеркало нормативной документации',
        'source_type': 'normative_mirror_pdf',
        'note': 'Обозначения и номиналы из таблиц типоразмеров; зеркало нормативного документа, не карточка производителя.',
    },
    'cztt.nt-rt.ru/images/showcase/katalog_cztt.pdf': {
        'key': 'cztt_catalog_p15',
        'title': 'Каталог трансформаторов (PDF, katalog_cztt.pdf)',
        'publisher': 'ОАО «СЗТТ» (Свердловский завод ТТ)',
        'source_type': 'manufacturer_pdf_catalog',
    },
    'enetech.ru/uploads/Katalog%20KTP.pdf': {
        'key': 'enetech_ktp_p40',
        'title': 'Каталог КТП и трансформаторов (PDF, Katalog KTP.pdf)',
        'publisher': 'ЭНЕТЕХ',
        'source_type': 'manufacturer_pdf_catalog',
    },
    'www.electroshield.ru/upload/iblock/683/Transformatory-silovye-dlya-sayta.pdf': {
        'key': 'electroshield_transformers_p13',
        'title': 'Силовые трансформаторы (PDF, Transformatory-silovye-dlya-sayta.pdf)',
        'publisher': 'Электрощит Самара (СЭЩ)',
        'source_type': 'manufacturer_pdf_catalog',
    },
    'bel.metz.by/files/2020/01/TSL.pdf': {
        'key': 'metz_tsl_p26',
        'title': 'Каталог ТСЛ (PDF, TSL.pdf)',
        'publisher': 'МЭТЗ им. В.И. Козлова',
        'source_type': 'manufacturer_pdf_catalog',
    },
    'enetra.pro/upload/iblock/a51/a517b0227d55d0d553cfe90ebd41a64e.pdf': {
        'key': 'enetra_catalog_p27',
        'title': 'Каталог трансформаторов (PDF)',
        'publisher': 'ЭНЕТРА',
        'source_type': 'manufacturer_pdf_catalog',
    },
    'toltrans.nt-rt.ru/images/manuals/trans6.pdf': {
        'key': 'toltrans_catalog_p31',
        'title': 'Каталог трансформаторов (PDF, trans6.pdf)',
        'publisher': 'Тольяттинский трансформатор',
        'source_type': 'manufacturer_pdf_catalog',
    },
    'alttrans.nt-rt.ru/images/showcase/transformatori-catalog.pdf': {
        'key': 'alttrans_catalog_p16',
        'title': 'Каталог трансформаторов (PDF, transformatori-catalog.pdf)',
        'publisher': 'Алтайский трансформаторный завод',
        'source_type': 'manufacturer_pdf_catalog',
    },
    'uea.nt-rt.ru/images/showcase/catalog2.pdf': {
        'key': 'uea_catalog_p39',
        'title': 'Каталог трансформаторов (PDF, catalog2.pdf)',
        'publisher': 'Уралэлектроаппарат',
        'source_type': 'manufacturer_pdf_catalog',
    },
    'lider-energo.ru/uploads/oil-trans/transformatori-td-tdts.pdf': {
        'key': 'lider_energo_oil_p32',
        'title': 'Трансформаторы ТД/ТДЦ (PDF)',
        'publisher': 'Лидер-Энерго',
        'source_type': 'manufacturer_pdf_catalog',
    },
    'metz.by/wp-content/uploads/2018/12/ktpsp_mod-1.pdf': {
        'key': 'metz_ktpsp_p37',
        'title': 'Каталог КТП и КТПСП (PDF, ktpsp_mod-1.pdf)',
        'publisher': 'МЭТЗ им. В.И. Козлова',
        'source_type': 'manufacturer_pdf_catalog',
    },
    'www.tdtransformator.ru/files/388/tsz_ps.pdf': {
        'key': 'tdtransformator_tsz_p30',
        'title': 'Трансформаторы ТСЗ (PDF, tsz_ps.pdf)',
        'publisher': 'ТД Трансформатор',
        'source_type': 'manufacturer_pdf_catalog',
    },
}

GOST_BRANDS = {
    'ГОСТ / КПО': {'standard': 'ГОСТ / КПО', 'label': 'ГОСТ (стандартное исполнение)'},
    'ГОСТ 12965-85': {'standard': 'ГОСТ 12965-85', 'label': 'ГОСТ (стандартное исполнение)'},
}
MISASSIGNED_BRANDS = {'ВЭМЗ', 'НИИПТ'}


def slug(value: str) -> str:
    value = value.lower().replace('ё', 'е')
    value = re.sub(r'[^a-zа-я0-9]+', '-', value).strip('-')
    return value or 'x'


def url_path(url: str) -> str:
    return re.sub(r'^https?://', '', str(url or '')).lstrip('/')


def main() -> int:
    src_path = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else SRC_DEFAULT
    out_path = pathlib.Path(sys.argv[2]) if len(sys.argv) > 2 else OUT_DEFAULT
    raw = json.loads(src_path.read_text(encoding='utf-8'))

    sources: "OrderedDict[str, dict]" = OrderedDict()

    def add_source(meta: dict) -> str:
        key = meta['key']
        if key not in sources:
            sources[key] = {
                'source_key': key,
                'source_type': meta.get('source_type') or meta.get('type') or 'manufacturer_document',
                'title': meta.get('title'),
                'publisher': meta.get('publisher'),
                'document_id': meta.get('document_id'),
                'checked_date': meta.get('checked_date') or CHECKED_DATE,
                'url': meta.get('url'),
                'status': 'verified',
                'note': meta.get('note'),
            }
        return key

    # 1. Подтверждённые изделия из каталожных PDF/веб-источников.
    verified = []
    source_stats = Counter()
    for product in raw.get('verified_products') or []:
        source = product.get('source') or {}
        url = source.get('url') or ''
        path = url_path(url)
        meta = SOURCE_META.get(path)
        if not meta:
            meta = {
                'key': 'src_' + slug(path or source.get('publisher') or 'unknown'),
                'title': source.get('title') or source.get('document_file') or path or 'Источник',
                'publisher': source.get('publisher') or 'Не указан',
                'source_type': source.get('type') or 'document',
                'url': url,
            }
        key = add_source(meta)
        source_stats[key] += 1
        brand_raw = product.get('brand') or ''
        brand = brand_raw
        standard = None
        designation_origin = 'catalog'
        if brand_raw in GOST_BRANDS:
            brand = GOST_BRANDS[brand_raw]['label']
            standard = GOST_BRANDS[brand_raw]['standard']
            designation_origin = 'gost_standard'
        if brand_raw in MISASSIGNED_BRANDS:
            continue
        params = dict(product.get('parameters') or {})
        verified.append({
            'id': product.get('id'),
            'designation': product.get('designation'),
            'series': product.get('series'),
            'brand': brand,
            'source_brand': brand_raw,
            'manufacturer': None if standard else brand,
            'standard': standard,
            'designation_origin': designation_origin,
            'category': product.get('category'),
            'parameters': params,
            'status': 'verified',
            'source_status': product.get('status') or 'confirmed_from_catalog',
            'source_key': key,
            'source_document': source.get('document_file') or None,
            'checked_date': source.get('checked_date') or CHECKED_DATE,
            'note': product.get('note'),
        })

    # 2. Подтверждённые факты по семействам (уровень серии/диапазонов).
    facts = []
    for fact in (raw.get('verification') or {}).get('facts') or []:
        source = fact.get('source') or {}
        key = 'fact_' + slug(fact.get('id') or fact.get('series') or 'unknown')
        add_source({
            'key': key,
            'source_type': source.get('type') or 'manufacturer_document',
            'title': source.get('title'),
            'publisher': source.get('publisher'),
            'document_id': source.get('document_id'),
            'checked_date': source.get('checked_date') or CHECKED_DATE,
            'url': source.get('url'),
            'note': None,
        })
        facts.append({
            'id': fact.get('id'),
            'brand': fact.get('brand'),
            'series': fact.get('series'),
            'category': fact.get('category'),
            'fact': fact.get('fact'),
            'parameters': fact.get('parameters') or {},
            'source_status': fact.get('verification_status'),
            'scope_note': fact.get('scope_note'),
            'status': 'verified',
            'source_key': key,
            'checked_date': source.get('checked_date') or CHECKED_DATE,
        })

    # 3. Справочные серии и модели (шаблонные обозначения и типовые параметры).
    brands = []
    for brand in raw.get('brands') or []:
        if brand.get('name') in MISASSIGNED_BRANDS:
            continue
        brands.append({
            'id': brand.get('id'),
            'name': brand.get('name'),
            'official_website': brand.get('official_website'),
            'market': brand.get('market') or [],
            'verification_status': brand.get('verification_status'),
            'source_key': 'brand_site_' + slug(str(brand.get('name') or '')),
        })

    categories = []
    for cat in raw.get('categories') or []:
        categories.append({
            'id': cat.get('id'),
            'name': cat.get('name'),
            'parameters': cat.get('parameters') or {},
            'comparison_criteria': cat.get('comparison_criteria'),
        })

    series = []
    series_kept = set()
    for item in raw.get('series') or []:
        if item.get('brand') in MISASSIGNED_BRANDS:
            continue
        series.append({
            'id': item.get('id'),
            'category': item.get('category'),
            'brand': item.get('brand'),
            'series': item.get('series'),
            'status': 'reference_only',
            'source_status': item.get('status') or 'needs_verification',
            'parameter_schema': item.get('parameter_schema') or [],
            'model_count': item.get('model_count', 0),
            'source_key': 'brand_site_' + slug(str(item.get('brand') or '')),
        })
        series_kept.add(item.get('id'))

    models = []
    for item in raw.get('models') or []:
        if item.get('brand') in MISASSIGNED_BRANDS or item.get('series_id') not in series_kept:
            continue
        models.append({
            'id': item.get('id'),
            'series_id': item.get('series_id'),
            'category': item.get('category'),
            'brand': item.get('brand'),
            'series': item.get('series'),
            'model': item.get('model'),
            'parameters': item.get('parameters') or {},
            'status': 'reference_only',
            'source_status': item.get('status') or 'needs_verification',
            'parameter_origin': item.get('parameter_origin') or 'catalog_template_typical',
            'designation_source': item.get('designation_source') or 'series_naming_template',
            'source_key': 'brand_site_' + slug(str(item.get('brand') or '')),
        })

    # 4. Сводка.
    stats = {
        'brands': len(brands),
        'categories': len(categories),
        'series': len(series),
        'series_with_models': sum(1 for s in series if s.get('model_count', 0) > 0),
        'models': len(models),
        'verified_products': len(verified),
        'verified_facts': len(facts),
        'sources': len(sources),
        'model_statuses': dict(Counter(m['status'] for m in models)),
        'verified_by_source': dict(source_stats),
        'verified_by_brand': dict(Counter(x['brand'] for x in verified)),
        'brand_corrections_excluded': sorted(MISASSIGNED_BRANDS),
    }

    db = {
        'schema_version': '1.0.0',
        'module': 'transformer_catalog',
        'meta': {
            'title': 'База трансформаторов ElectroAssist',
            'source_package': 'ElectroAssist Transformer Database v1.0.0 (2026-12-18)',
            'created': CHECKED_DATE,
            'language': 'ru',
            'description': 'Справочник силовых, измерительных и специальных трансформаторов: подтверждённые изделия из каталогов, факты по семействам, серии и модельные обозначения.',
            'data_policy': 'Подтверждённые изделия и факты перенесены из источников со статусом verified. Шаблонные модели и типовые параметры имеют статус reference_only и не являются паспортными данными.',
            'status_values': ['verified', 'reference_only'],
            'url_policy': 'Внешние URL хранятся только в исходной базе и документации; в клиентский модуль не передаются.',
        },
        'categories': categories,
        'brands': brands,
        'sources': list(sources.values()),
        'verified_products': verified,
        'verification_facts': facts,
        'series': series,
        'models': models,
        'selection_criteria': raw.get('selection_criteria') or {},
        'replacement_rules': raw.get('replacement_rules') or {},
        'brand_corrections': (raw.get('verification') or {}).get('brand_corrections') or {},
        'statistics': stats,
    }
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(db, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    print('written %s (%.1f MB)' % (out_path, out_path.stat().st_size / 1024 / 1024))
    print('brands=%d categories=%d series=%d models=%d verified=%d facts=%d sources=%d' % (
        stats['brands'], stats['categories'], stats['series'], stats['models'],
        stats['verified_products'], stats['verified_facts'], stats['sources']))
    print('verified by source:', json.dumps(source_stats, ensure_ascii=False))
    return 0


if __name__ == '__main__':
    sys.exit(main())
