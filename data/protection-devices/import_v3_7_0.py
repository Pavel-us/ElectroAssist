#!/usr/bin/env python3
"""Перенос данных релиза v3.7.0 в нашу базу аппаратов защиты.

    python3 data/protection-devices/import_v3_7_0.py <release_json> data/protection-devices/protection_devices_db.json

Релиз — источник данных; структура нашей базы сохраняется. Скрипт идемпотентно:
- добавляет vfd_peripherals (167 строк) и gap_closure (сводные таблицы v3.7.0);
- дополняет MPCB Schneider GV2ME полем Icu 400 В;
- добавляет в coordination_tables таблицу ABB UMC22-FBP (106 комбинаций);
- дополняет справочники: тепловые реле (TF140DU/EF/LR9D/РТЛ-Т/РТИЭ/LR9F/NXR/РТТ-31),
  предохранители (NH gG/aM, цилиндрические), RCBO (5 серий), ACB (3 серии),
  многополюсные УЗИП (3 сборки).
Внешние URL не переносятся.
"""
from __future__ import annotations

import json
import pathlib
import re
import sys
from collections import OrderedDict

ROOT = pathlib.Path(__file__).resolve().parents[2]
RELEASE_DEFAULT = pathlib.Path('/home/user/Рабочий стол/Папка/для проекта/чрп/release/ElectroAssist_Protection_Devices_Database_v3.7.0.json')
DB_DEFAULT = ROOT / 'data/protection-devices/protection_devices_db.json'
DATE = '2026-12-18'
GAP_SOURCE = 'gap_closure_doc_v3_6_0'


def num_list_from_text(value):
    return [int(x) for x in re.findall(r'\d+', str(value))]


def normalize_brand(value):
    v = str(value or '').strip()
    if v.startswith('Schneider'):
        return 'Schneider Electric'
    if v.startswith('IEK'):
        return 'IEK'
    return v


def main():
    rel_path = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else RELEASE_DEFAULT
    db_path = pathlib.Path(sys.argv[2]) if len(sys.argv) > 2 else DB_DEFAULT
    rel = json.loads(rel_path.read_text(encoding='utf-8'))
    db = json.loads(db_path.read_text(encoding='utf-8'))

    gap = rel['gap_closure_v3_6_0']
    gaps = gap['gaps']
    ref = db['reference']
    catalogs = db['catalogs']

    # 1. Периферия ЧРП и сводные таблицы релиза — как отдельные разделы.
    db['vfd_peripherals'] = rel['vfd_peripherals']
    db['gap_closure'] = gap

    # 2. MPCB Schneider GV2ME: Icu 400 В из релиза.
    rel_mpcb = {(x.get('manufacturer'), x.get('model')): x
                for x in rel['motor_protection_circuit_breakers']['catalog_ranges']}
    for row in catalogs['mpcb']['ranges']:
        src = rel_mpcb.get((row.get('manufacturer'), row.get('model')))
        if not src or row.get('series') != 'TeSys GV2ME':
            continue
        row['icu_400v_ka'] = src.get('icu_400v_ka')
        for key in ('icu_400v_ka_qualifier', 'icu_400v_ka_source_key', 'icu_400v_ka_note'):
            if src.get(key) is not None:
                row[key] = src[key]
        row['icu_400v_ka_verification_date'] = ((src.get('verification') or {}).get('icu_supplement') or {}).get('verification_date', DATE)

    # 3. Координация Type 1/2 ABB UMC22-FBP — в нашу таблицу координации.
    combo = rel['coordination_status']['verified_combinations']
    umc_rows = []
    for i, r in enumerate(combo.get('rows') or [], 1):
        umc_rows.append({
            'no': i,
            'motor_kw': r.get('motor_power_kw'),
            'current_a': r.get('motor_current_a'),
            'circuit_breaker': r.get('short_circuit_protective_device'),
            'contactor': r.get('contactor_model'),
            'contactor_series_and_model': r.get('contactor_series_and_model'),
            'overload_relay': r.get('overload_relay_model'),
            'relay_range_a': r.get('overload_setting_range_a'),
            'connecting_link': r.get('connecting_link'),
            'magnetic_tripping_current_a': r.get('magnetic_tripping_current_a'),
            'coordination_type': r.get('coordination_type'),
            'rated_voltage_v': r.get('rated_voltage_v'),
            'prospective_short_circuit_current_ka': r.get('prospective_short_circuit_current_ka'),
            'duty': r.get('duty'),
            'start': r.get('start'),
            'current_transformer': r.get('current_transformer'),
            'manufacturer_table_or_test_report': r.get('manufacturer_table_or_test_report'),
            'document_revision': r.get('document_revision'),
            'source_key': r.get('source_key'),
            'status': r.get('data_status') or 'verified',
            'evidence': (r.get('verification') or {}).get('evidence'),
        })
    tables = catalogs['coordination_tables']['tables']
    tables[:] = [t for t in tables if t.get('id') != 'abb_umc22_fbp_dol']
    tables.append(OrderedDict([
        ('id', 'abb_umc22_fbp_dol'),
        ('title', 'ABB UMC22-FBP: координация Type 1/2, DOL'),
        ('manufacturer', 'ABB'),
        ('series', 'UMC22-FBP'),
        ('voltage_v', '400/690'),
        ('frequency_hz', '50/60'),
        ('iq_ka', '100/75'),
        ('starter_type', 'DOL'),
        ('overload_protection', 'electronic_umc22'),
        ('status', 'verified'),
        ('source_key', 'abb_umc22_coordination_2cdc135006'),
        ('verification', {
            'status': 'verified',
            'source_key': 'abb_umc22_coordination_2cdc135006',
            'verification_date': DATE,
            'evidence': 'ABB manual 2CDC135006D0201, UMC22-FBP coordination tables, DOL 400 В 100 кА / 690 В 75 кА',
        }),
        ('rows', umc_rows),
    ]))
    catalogs['coordination_tables']['summary'] = {
        'tables': len(tables),
        'rows': sum(len(t.get('rows') or []) for t in tables),
    }

    # 4. Тепловые реле: справочные серии из сводных таблиц + пометка TF140DU-125.
    th = catalogs['thermal_relays']
    tf_rows = gaps['G-07']['rows']
    th['additional_series'] = {
        'data_status': 'verified',
        'source_key': GAP_SOURCE,
        'verification_date': DATE,
        'tf140du': {
            'title': gaps['G-07'].get('title'),
            'critical_correction': gaps['G-07'].get('critical_correction'),
            'discontinued_note': gaps['G-07'].get('discontinued_note'),
            'rows': tf_rows,
        },
        'electronic': {
            'title': gaps['G-08'].get('title'),
            'rows': gaps['G-08']['rows'],
        },
        'large': {
            'title': gaps['G-09'].get('title'),
            'rows': gaps['G-09']['rows'],
        },
    }
    for rg in th['ranges']:
        for m in rg.get('models') or []:
            if m.get('base_model') == 'TF140DU-125' or 'TF140DU-125' in str(m.get('model')):
                m['article_exists'] = False
                m['article_note'] = gaps['G-07'].get('critical_correction')
                m['replacement_models'] = ['TF140DU-110', 'TF140DU-135']
                m['note'] = ('Артикул TF140DU-125 не существует; заменять на TF140DU-110 (80…110 А) '
                             'или TF140DU-135 (100…135 А). См. additional_series.tf140du.')
                m['source_key'] = m.get('source_key') or GAP_SOURCE
                m['verification_date'] = m.get('verification_date') or DATE
        rg['models_by_manufacturer'] = rg.get('models_by_manufacturer') or {}
        abb_models = rg.get('models_by_manufacturer', {}).get('ABB')
        if abb_models and any('TF140DU-125' in str(x) for x in abb_models):
            rg['models_by_manufacturer']['ABB'] = [
                'TF140DU-110 / TF140DU-135 (80…135 A)' if 'TF140DU-125' in str(x) else x for x in abb_models
            ]

    # 5. Предохранители: NH gG/aM и цилиндрические из сводных таблиц.
    f = ref['fuses']
    rel_f = rel['fuses']
    f['nh_gG_aM_reference_rows'] = rel_f.get('nh_gG_aM_reference_rows') or gaps['G-12']['rows']
    f['cylindrical_fuse_reference_rows'] = rel_f.get('cylindrical_fuse_reference_rows') or gaps['G-13']['rows']
    f['nh_sizes_detailed'] = list(rel_f.get('nh_sizes_detailed') or ['NH000', 'NH00', 'NH1', 'NH2', 'NH3', 'NH4'])
    f['am_table'] = True
    f['nh_am_table_reference'] = rel_f.get('nh_am_table_reference') or {
        'rows_source': 'nh_gG_aM_reference_rows',
        'note': 'G-14 использует ту же таблицу NH, что и G-12; дублирование устранено — данные хранятся один раз.',
        'status': 'verified', 'source_key': GAP_SOURCE,
    }

    # 6. RCBO: 5 верифицированных серий в общий список серий УЗО/АВДТ.
    rc = ref['residual_current']
    series = [s for s in (rc.get('manufacturer_series') or [])
              if s.get('source_key') != GAP_SOURCE]
    for row in gaps['G-15']['rows']:
        in_a = row.get('in_a') or []
        idn = [num_list_from_text(x)[0] for x in (row.get('idn_ma') or []) if num_list_from_text(x)]
        icn = row.get('icn_kn')
        icn_vals = list(icn.values()) if isinstance(icn, dict) else (icn if isinstance(icn, list) else [])
        icn_nums = [x for x in icn_vals if isinstance(x, (int, float))]
        poles = []
        for p in re.findall(r'\dP\+N|\dP', str(row.get('poles') or '')):
            if p not in poles:
                poles.append(p)
        series.append({
            'manufacturer': normalize_brand(row.get('brand')),
            'series': row.get('series'),
            'type': 'Дифференциальный автомат (RCBO)',
            'poles': poles,
            'rated_current_a': (f'{min(in_a)}–{max(in_a)}' if in_a else None),
            'sensitivity_ma': idn,
            'types': row.get('rcd_types') or [],
            'curves': row.get('curves') or [],
            'icn_ka': (max(icn_nums) if icn_nums else None),
            'icn_kn': icn,
            'source_key': GAP_SOURCE,
            'verification_date': DATE,
            'status': 'verified',
            'note': row.get('evidence'),
        })
    rc['manufacturer_series'] = series

    # 7. MCCB/ACB: 3 серии выключателей 2000–6300 А.
    mccb = ref['circuit_breakers']['mccb']
    mccb['acb_series'] = [{
        'manufacturer': normalize_brand(r.get('brand')),
        'series': r.get('series'),
        'type': 'ACB',
        'frames': r.get('frames') or [],
        'rated_currents_in_a': r.get('in_a') or [],
        'icu_kn': r.get('icu_kn'),
        'trip_units': r.get('trip_units') or [],
        'poles': r.get('poles') or [],
        'mounting': r.get('mounting'),
        'source_key': GAP_SOURCE,
        'verification_date': DATE,
        'status': 'verified',
        'note': r.get('evidence'),
    } for r in gaps['G-16']['rows']]

    # 8. УЗИП: многополюсные сборки.
    ref['surge_protective']['multipole_assemblies'] = [dict(r) for r in gaps['G-17']['rows']]

    db_path.write_text(json.dumps(db, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    print('updated %s' % db_path)
    print('vfd_peripherals rows:', len(db['vfd_peripherals']['brake_resistors']) and
          db['vfd_peripherals']['brake_resistors']['total_rows'] + db['vfd_peripherals']['chokes_and_filters']['total_rows'])
    print('coordination tables:', len(tables), 'rows:', catalogs['coordination_tables']['summary']['rows'])
    print('rcbo series:', len(rc['manufacturer_series']), 'acb:', len(mccb['acb_series']),
          'spd multipole:', len(ref['surge_protective']['multipole_assemblies']),
          'fuses nh:', len(f['nh_gG_aM_reference_rows']), 'cyl:', len(f['cylindrical_fuse_reference_rows']))
    return 0


if __name__ == '__main__':
    sys.exit(main())
