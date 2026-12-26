# Кабельный каталог — исходная база и сборка

Исходная база кабельной продукции (v1, 25 МБ) и конвейер, который собирает из неё
клиентские модули для `src/`. В git хранится только вход и код сборки; результат
сборки — генерируется.

## Структура

| Путь | Что это | В git |
|---|---|---|
| `db/cable_db.json` | исходная база: 1644 изделия (114 семейств), 32 280 исполнений, 109 источников, 41 449 записей провенанса, 24 таблицы токов ПУЭ | да (57 МБ) |
| `sources/*.json` | нормализованные выгрузки источников для идемпотентного импорта: Спецкабель (~28 файлов, 1390 изделий / 26 400+ исполнений), holdcable.com (серии КПБП/КПБК, КПБПнг-HF, КГН, КМТВ, КМТГВ, ТППэпБ, ПТФ, МГШВ, ПГВА, ПТЛ-200, КГ-ХЛ, КПпБП-130, СБПБ, ГПВ, КГ, ВВГ, ВБШв, НРГ, КПГ1У/КПГЭ2У, КНАПпБП-125), HELUKABEL (24 изделия / 185 исполнений), TEBAOFLEX (28 изделий / 179 исполнений), GL-Fiber GYDTA, ТД «Энергокабель» (ППГнг-FRHF, АСБл-1), документ «Буровые кабели» (расширенный v3: 63 строки — ГПВ, КГ геофизические, КГРЭБ, КПГНУТ1, КГЭШ, КГЭ, КРБК-90, КПБП-90, КПпБП-120/130, КПБК-160/230, BFOU/RFOU, Type W и Type G-GC), трубы ДКС (гибкие двустенные гофрированные, 9 типоразмеров по ТУ 2248-015-47022248-2006), кабельные вводы Hawke 501/423 (12), Semco C2K (13), Amphenol EX-20 (18), Fortisflex MGM/PGM (42), PFLITSCH blueglobe/LevelEx (25), RUICHI по XLSX-прайсу (35 сочетаний), горно-шахтные кабели (GE Group, ЕТИ, holdcable) | да |
| `catalog_build/import_source.mjs` | идемпотентный импорт `sources/<source>.json` в `db/cable_db.json` (upsert по ID, `replace_variants`, провенанс) | да |
| `catalog_build/build_v2.py` | ETL: `db/cable_db.json` → `cable_catalog_v2/` (бандл, модули, аудит, манифест) | да |
| `catalog_build/finalize_db.mjs` | завершающий шаг: дедупликация, чистка устаревших полей, броня КГ1К, таблицы токов, сечение нейтрали, чистка провенанса, счётчики `validation` | да |
| `catalog_build/enrich_v3.py`, `enrich_v6.py` … `enrich_v8.mjs` | история наполнения; **не входит** в конвейер — повторный прогон меняет данные (см. ниже); результаты удалённых `enrich_v4.py`/`enrich_v5.py` уже внесены в базу | да |
| `catalog_build/emit_app_modules.py` | `cable_catalog_v2/` → модули данных для `src/`: `data-core`, `data-variants`, `reference`, `cable-catalog-index.js` | да |
| `catalog_build/build_sqlite.py` | `cable_catalog_v2/` → `cable_catalog.sqlite` (нормализованный read-model для Tauri, FTS5, без провенанса и URL) | да |
| `catalog_build/*.json` | `model_params.json`, `typical_parameters.json` — параметры расчётной модели | да |
| `catalog_build/cable_model.py` | электрическая модель: R20, Rac, X0, радиус изгиба, оценка диаметра | да |
| `validate_cable_db.py` | проверки исходной базы (структура, целостность, интеграция с приложением) | да |
| `validate_catalog_v2.py` | проверки готового комплекта (схема, инварианты, провенанс, контрольные суммы) | да |
| `validate_catalog_sqlite.py` | проверки SQLite: счётчики, FK, FTS5, индексы, паритет реестра панели со всеми 32 280 исполнениями | да |
| `cable_catalog_v2.schema.json` | JSON Schema бандла | да |
| `cable_catalog_v2/` | выход сборки: бандл 18 МБ, модули, аудит, манифест | **нет** (`.gitignore`) |
| `cable_catalog.sqlite` | выход сборки: read-model 18 МБ (gzip ~2,1 МБ), встраивается в Tauri-бинарник | **нет** (`.gitignore`) |
| `src/cable-catalog-index.js` | компактный индекс для кабельных блоков под расчётами: изделия, исполнения (R₂₀/Rmax₂₀/R₉₀/X/C/L/изгиб/пары/признаки), 186 аксессуаров (153 кабельных ввода и 33 трубы), ~3 МБ (ленивая загрузка в вебе) | да (генерируется `cable:app`) |
| `CHANGELOG.md`, `cable_db_findings*.csv` | история версий и перечень находок аудита базы | да |

Модули в `src/` (`cable-catalog.js`, `cable-catalog-data-core.js`,
`cable-catalog-data-variants.js`, `cable-catalog-reference.js`) — генерируемые
(кроме `cable-catalog.js`, это API). Правки вносятся в базу, потом пересобираются.

## Команды

```bash
npm run cable:finalize   # db/cable_db.json: дедуп, таблицы токов, счётчики validation (на месте)
npm run cable:build      # db/cable_db.json → data/cable/cable_catalog_v2/
npm run cable:app        # cable_catalog_v2/ → src/cable-catalog-data-*.js
npm run cable:sqlite     # cable_catalog_v2/ → data/cable/cable_catalog.sqlite (Tauri)
npm run cable:xlsx       # cable_catalog_v2/ → cable_catalog_v2.xlsx
npm run cable:validate   # проверки исходной базы, комплекта и SQLite
npm run cable:test       # контракт и API каталога (node tests/cable-catalog.test.js)
npm run cable:rebuild    # finalize → build → app → sqlite
npm run app:prepare      # dist/desktop без 37 МБ JSON-модулей (для Tauri)
```

Рабочий конвейер: `db/cable_db.json → finalize_db.mjs → build_v2.py → emit_app_modules.py + build_sqlite.py`.
`finalize_db.mjs` идемпотентен: повторный запуск не меняет ни байта.
Сборка детерминирована: `generated_at` в `audit/migration_report.json` берётся из
`SOURCE_DATE_EPOCH` (по умолчанию — дата `RELEASE_DATE`), поэтому повторный
`cable:build` даёт байт в байт тот же `manifest.json`, а `cable:sqlite` — тот же
`cable_catalog.sqlite` (SHA-256 проверяется в CI).

### SQLite в приложении

- Tauri-приложение читает кабельный каталог из встроенной SQLite-базы: байты
  подключаются `include_bytes!` и открываются read-only zero-copy через
  `rusqlite::Connection::deserialize_bytes`. Копировать файл из APK, давать права
  на запись или загружать что-то отдельно не нужно — одинаково на десктопе и Android.
- Команды Rust: `cable_catalog_info` (счётчики, версия схемы) и `cable_catalog_records`
  (компактный снимок реестра исполнений для панели; кешируется в памяти).
- `src/cable-catalog-panel.js` при наличии `window.__TAURI__` берёт данные из
  SQLite, иначе (веб GitHub Pages, Node-тесты) — из JSON-модулей `src/`, которые
  грузятся лениво (`cable-catalog-data-core.js`, затем `cable-catalog-data-variants.js`).
- `npm run app:prepare` собирает `dist/desktop` без `cable-catalog-data-core.js` и
  `cable-catalog-data-variants.js` — в APK/exe не попадают 37 МБ JSON.
- Провенанс, заметки и внешние ссылки в SQLite не входят; источник истины —
  по-прежнему `db/cable_db.json` + `sources/*.json`.

### Слои enrich_v3…v8

Это история наполнения, а не воспроизводимый конвейер. База в `db/` уже содержит
результат всех слоёв, и повторный прогон на ней меняет данные. Одноразовые
`enrich_v4.py` и `enrich_v5.py` после применения удалены; необязательный генератор
отчёта `enrichment_report.py` также удалён:

- `enrich_v3.py` дозаполняет 164 значения (`conductor_class`, `low_toxicity`,
  пожарные флаги у 81 карточки) и добавляет 150 записей провенанса;
- ему нужен собранный `cable_catalog_v2/catalog_v2.json`, то есть запускать его
  можно только после `npm run cable:build`.

Поэтому слои не входят в `cable:rebuild`. Если понадобится переналить данные —
запускать осознанно и смотреть дифф. Потеря журнала при повторном прогоне исправлена:
`enrichment_log` дополняется, а не перезаписывается (было 621 → 168, теперь
старые 621 запись сохраняются, новые добавляются).

## Текущее состояние (2026-12-18)

| Проверка | Результат |
|---|---|
| `validate_cable_db.py` (исходная база) | **PASS 27, WARN 14, FAIL 0** |
| `validate_catalog_v2.py` (собранный комплект) | **PASS 15, WARN 3, FAIL 0** (WARN — полнота атрибутов 64%, 51 заготовка) |
| `validate_catalog_sqlite.py` (SQLite read-model) | **PASS 8, WARN 0, FAIL 0** (паритет 32 280 из 32 280 исполнений, FTS5, FK, индексы) |
| `tests/cable-catalog.test.js`, `tests/cable-catalog-lazy.test.js`, `tests/cable-catalog-web-lazy.test.js`, `tests/cable-catalog-panel.test.js`, `tests/cable-catalog-sql.test.js` | **PASS** (1593 изделия, 32 280 исполнений, 114 семейств; ленивая загрузка JSON в вебе и SQL-снимок Tauri) |

FAIL нет. Оставшиеся WARN — это неполнота и ограничения данных, а не дефекты сборки:

- `C01`/`C02` — 1593 изделия из 1644 с типоразмерами (96,9%); 26 заготовок без изготовителя
  и без типоразмеров (родовые марки ГОСТ/ТУ идут без изготовителя — правило `V01`);
- `C06` — страна изготовителя есть у 14 из 20, подтверждена источником у 7;
  без страны `RUICHI`, `EKF`, `ДКС`, `Hawke`, `Semco Maritime` и `Amphenol`;
- `C07` — `resistance_dc_20c_ohm_km` заполнено у 15,7% (у кабелей Спецкабеля
  сопротивление берётся из электрических таблиц не всегда, а модель считает его
  по классу жилы); `C08` — радиус изгиба 84,4% (у горных/буровых без данных);
- `C16` — 5 марок с одинаковым обозначением (различаются изготовителем/конструкцией);
- `C17`/`C18` — 68 стандартов изделий отсутствуют в `standards_catalog`, система
  обозначений `HAR/CENELEC` не связана с изделиями;
- `C19` — покрытие приоритетных семейств типоразмерами: **97 из 97 (100%)**;
  все 114 семейств каталога имеют изделия с типоразмерами (P02 — 114 из 114);
- `N01`/`N02`/`N03`/`N05` — 2 пустые таблицы поправок, строки только ПУЭ 1.3.x
  (IEC 60364-5-52 не заполнен), 351 строка `rubber` дублирует `pvc`;
- `G02` — база 57,1 МБ (основной вес — варианты и провенанс);
- `V01`/`V02`/`V05` — провенанс на 98% черновой (`provisional`: 40 478,
  `verified`: 839, `needs_source`: 132), задействовано 40 из 109 источников,
  4 стандарта без `source_id`.

Статусы источников сверяются со словарём из 8 значений (`SOURCE_STATUSES` в
`validate_cable_db.py`); 18 формулировок статуса стандартов оставлены как есть:
это разные виды evidence, сворачивание в 3 enum-значения теряет смысл.

## Что важно при правках

- **Провенанс обязателен.** Значение либо из источника (`basis: source` + `locator`),
  либо по правилу (`rule`), либо расчёт (`computed`, псевдо-источник `src_calc_model`).
- **Ссылки на источники — только в `sources[*].url`.** Это аудит-раздел: он не попадает
  ни в бандл, ни в `src/`. Проверку `src/` делает `tests/no-external-references.test.js`.
- **Родовые марки по ГОСТ/ТУ не получают изготовителя, `mpn`, `gtin`, `euroclass`.**
  Инвариант проверяется проверкой `V01` в `validate_catalog_v2.py`.
- **Завершающий шаг — `finalize_db.mjs`.** Он же пересчитывает счётчики
  `db.validation` по фактическим массивам; ручная правка без него оставит счётчики
  устаревшими, это ловит проверка `S03`.
- **`db.validation` — только счётчики.** Вердикт PASS/WARN/FAIL даёт
  `validate_cable_db.py`; поля `status`/`errors`/`warnings` удалены, их возврат
  ловит проверка `V04`.
- **Собранный комплект отличается от поставки 2.8.0** шестью карточками КГ1К: в базе
  уже заполнено `sheath_material`, а поставка собрана до этой правки. Это ожидаемо.

## Чего здесь нет

Провенанс в клиентские модули не попадает (он в `cable_catalog_v2/audit/`), нормативных
таблиц токов в модулях нет — `ampacityRefs()` возвращает только идентификаторы, сами
токи считает `src/normative.js`.
