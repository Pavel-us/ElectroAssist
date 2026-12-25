# Исходник диагностических кодов

- `diagnostics_db.json` — собственная база программы (schema `1.0.0`): `model_faults`, `generic_faults`, `equipment`, словари.
- Пересборка клиентского модуля: `npm run diagnostics:build`.
- Документация: [`../../docs/DIAGNOSTICS_DATA.md`](../../docs/DIAGNOSTICS_DATA.md).
- Проверки: `node tests/offline-diagnostics.test.js`, `node tests/diagnostics-r86.test.js`, `node tests/protection-devices.test.js`.
