#!/usr/bin/env python3
"""Собирает клиентский модуль данных диагностических кодов.

    python3 emit_app_module.py [diagnostics_db.json] [app_dir]

Пишет <app_dir>/diagnostics-data.js с глобальным объектом EADiagnosticsData.
Модуль грузится лениво при первом открытии раздела диагностики.
"""
import json
import pathlib
import sys

src = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else 'data/diagnostics/diagnostics_db.json')
app = pathlib.Path(sys.argv[2] if len(sys.argv) > 2 else 'src')

db = json.loads(src.read_text(encoding='utf-8'))
text = (
    "/* Данные диагностических кодов ElectroAssist (schema %s).\n"
    " * Сгенерировано data/diagnostics/emit_app_module.py; правки вносятся в JSON.\n"
    " * Загружается лениво при первом открытии раздела диагностики. */\n"
    "(function(root){\n  root.EADiagnosticsData = %s;\n})(typeof globalThis !== 'undefined' ? globalThis : "
    "(typeof window !== 'undefined' ? window : this));\n"
    % (db.get('schema_version'), json.dumps(db, ensure_ascii=False, separators=(',', ':')))
)
target = app / 'diagnostics-data.js'
target.write_text(text, encoding='utf-8')
print('written %s (%.1f KB)' % (target, len(text.encode('utf-8')) / 1024.0))
