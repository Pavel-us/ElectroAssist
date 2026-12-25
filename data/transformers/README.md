# Исходник базы трансформаторов

- `transformer_db.json` — нормализованная база (schema `1.0.0`, 98 брендов,
  4 категории, 617 серий, 17 140 справочных моделей, 385 подтверждённых изделий,
  8 фактов, 21 источник).
- `import_transformer_package.py` — импорт присланного пакета
  `ElectroAssist Transformer Database v1.0.0` (JSON) в `transformer_db.json`.
- `emit_app_module.py` — сборка компактного клиентского модуля
  `src/transformer-catalog-data.js` без внешних URL.
- Документация: [`../../docs/TRANSFORMERS.md`](../../docs/TRANSFORMERS.md).
- Проверки: `node tests/transformer-catalog.test.js`.

```bash
python3 data/transformers/import_transformer_package.py <transformer_database.json> data/transformers/transformer_db.json
npm run transformer:build
```
