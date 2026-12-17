#!/usr/bin/env python3
"""Собирает клиентский модуль базы аппаратов защиты.

    python3 emit_app_module.py [protection_devices_db.json] [app_dir]

Пишет <app_dir>/protection-devices-data.js с глобальным объектом
EAProtectionDevicesData. Внешние URL в базу не входят; провенанс
(source_key, дата, статус) сохраняется для вывода в результатах.
"""
import json
import pathlib
import sys

src = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else 'data/protection-devices/protection_devices_db.json')
app = pathlib.Path(sys.argv[2] if len(sys.argv) > 2 else 'src')

db = json.loads(src.read_text(encoding='utf-8'))
text = (
    "/* Данные базы аппаратов защиты ElectroAssist (schema %s).\n"
    " * Сгенерировано data/protection-devices/emit_app_module.py; правки вносятся в JSON.\n"
    " * Загружается лениво перед открытием расчётов защиты. */\n"
    "(function(root){\n  root.EAProtectionDevicesData = %s;\n})(typeof globalThis !== 'undefined' ? globalThis : "
    "(typeof window !== 'undefined' ? window : this));\n"
    % (db.get('schema_version'), json.dumps(db, ensure_ascii=False, separators=(',', ':')))
)
target = app / 'protection-devices-data.js'
target.write_text(text, encoding='utf-8')
print('written %s (%.1f KB)' % (target, len(text.encode('utf-8')) / 1024.0))
