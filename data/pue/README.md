# Исходник и сборка справочника ПУЭ

- `pue_db.json` — нормализованная база: 42 действующие главы 6-го и 7-го изданий
  и 4 приложения, 3633 абзаца/блока, 257 таблиц, 138 изображений и формул.
- `import_pue.py` — разбор HTML-глав и PDF-сверка (LibreOffice/pdftotext не
  обязателен для повторного запуска, если сохранены исходные HTML и PDF).
- `emit_pue.py` — генерация `src/pue-index.js`, `src/pue-data-*.js` (ленивые
  разделы), `src/pue-search-index.js` (поисковый индекс) и компактной
  совместимой заглушки `src/pue-reference.js`.
- Изображения/формулы: `src/pue-assets/` (локальные файлы, без внешних URL).

```bash
python3 data/pue/import_pue.py <source_dir> data/pue   # source_dir: HTML-главы + pue.pdf
python3 data/pue/emit_pue.py data/pue/pue_db.json src
node tests/pue-reference.test.js
```

Источник и ограничения описаны в [`../../docs/PUE_SOURCE.md`](../../docs/PUE_SOURCE.md).
