# Данные диагностических кодов

Локальная база кодов ошибок и диагностических карт вынесена из кода в отдельный исходник и загружается лениво.

## Файлы

| Файл | Назначение |
|---|---|
| `data/diagnostics/diagnostics_db.json` | Исходник (schema `1.0.0`, module `diagnostics`) |
| `data/diagnostics/emit_app_module.py` | Генератор клиентского модуля |
| `src/diagnostics-data.js` | Сгенерированный `EADiagnosticsData`; грузится лениво |
| `src/diagnostics.js` | Логика поиска, API `EADiagnostics` и регистрация 5 диагностических сценариев |

## Состав

- `model_faults` — 3871 запись по производителям и моделям: коды, причины, проверки, измерения, безопасность, источник, признак проверки; строки хранятся компактно в массивах, общие строки — в словарях `dictionaries`.
- `generic_faults` — 30 записей: 14 обобщённых инженерных карт и 16 инженерных карточек аппаратов защиты (`origin: protection_devices_guideline`, коды `CB-ERR-*`, `RCD-ERR-*`, `SPD-ERR-*`, `COORD-ERR-*`, `OLR-ERR-*`).
- `equipment` — справочник производителей и моделей для выпадающих списков.
- Всего записей: 3901; внешних URL нет.

Карточки аппаратов защиты имеют статус `engineering_guideline` и не являются заводскими кодами; в результатах они помечаются источником.

## Ленивая загрузка

В `index.html` подключается только `diagnostics.js` с `defer`; 5 инструментов (`fault_vfd`, `fault_plc`, `fault_kip`, `fault_network`, `fault_all`) регистрируются сразу, но данные `diagnostics-data.js` (~3,9 МБ) догружаются при первом открытии раздела диагностики. Загрузчик `ensureLazyData` в `src/ui.js` использует свойство `lazyData` инструмента. В Node-тестах API сам подключает `diagnostics-data.js` через `require`.

## Сборка и проверки

```bash
npm run diagnostics:build   # data/diagnostics → src/diagnostics-data.js
node tests/offline-diagnostics.test.js
node tests/diagnostics-r86.test.js
node tests/protection-devices.test.js
```

При добавлении кодов правьте JSON и пересобирайте модуль; проверяйте отсутствие дублей по ключу «производитель + модель + код» и сохраняйте источник/уровень проверки.
