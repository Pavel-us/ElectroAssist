# Единый реестр нормативных привязок

Нормативные привязки ElectroAssist сведены в `data/normative/registry.json`,
чтобы изменение связи «расчёт → документ/глава/таблица» не требовало правок в
нескольких текстовых модулях, генераторах и клиентских файлах.

## Состав

| Файл | Назначение |
|---|---|
| `data/normative/registry.json` | единственный источник правды: темы, профильные ссылки `iec`/`pue`, `methodByProfile`, `normFree`, `gap`, названия документов, главы/пункты/таблицы ПУЭ и ПТЭЭП, числовые группы |
| `data/normative/schema.json` | JSON-схема реестра |
| `data/normative/tables.json` | числовые таблицы ПУЭ/IEC и карта соответствий таблиц между профилями |
| `data/normative/tables.schema.json` | JSON-схема таблиц |
| `data/normative/standards-map.json` | таблица этапа 9: `standardsDocs` → одноимённая карточка, алиас или `missing-card`, подтверждённые ГОСТ-аналоги IEC/ISO |
| `data/normative/schema/standards-map.schema.json` | JSON-схема таблицы соответствий `standardsDocs` |
| `scripts/normative/build.js` | валидатор схем и перекрёстных ссылок; генератор клиентских модулей; режим `--check` |
| `src/normative-registry.js` | сгенерированный клиентский модуль `EANormativeRegistry` |
| `src/normative-tables.js` | сгенерированный клиентский модуль `EANormativeTables` |

Публичная сборка не содержит полных текстов нормативов и их читалок:
локальные материалы `data/standards`, `data/pue`, `data/pteep` и сгенерированные модули
`pue-data-*`, `pteep-data-*`, `standards-data-*` в неё не входят. Реестр хранит
только ссылки/якоря, метаданные привязок и числовые таблицы.

## Кто читает реестр

- `src/normative.js` — темы, профильные ссылки, `normFree`, `gap`, причины;
- `src/normative-links.js` — числовые группы и таблицы из `tables.json`;
- `src/calculation-method.js` — `methodByProfile` для блока методики результата;
- `src/wiki.js` — нормативные документы разделов и статей Wiki;
- `src/result-blocks.js` — через `EANormative` и числовые таблицы.

## Публичная сборка и локальные материалы

В публичной сборке нет полных текстов нормативов и читалок. `scripts/normative/build.js`
при наличии локальных каталогов `data/standards`, `data/pue`, `data/pteep`
дополнительно сверяет по ним ссылки реестра, а без них проверяет схемы, инструменты
и числовые таблицы. Сами каталоги и сгенерированные текстовые модули в публичный
репозиторий не добавляются.

## Порядок изменения

1. Измените `data/normative/registry.json` (или `tables.json`).
2. Выполните `npm run normative:build` — валидатор проверит схемы, допустимые
   профили, существование инструментов, документов, пунктов, таблиц, покрытие
   `standardsDocs` таблицей `standards-map.json`, существование карточек-целей
   алиасов и отсутствие внешних URL, затем пересоберёт
   `src/normative-registry.js` и `src/normative-tables.js`.
3. Выполните `npm test`; `tests/normative-registry-build.test.js` проверяет
   актуальность сгенерированных модулей и отсутствие полных текстов в публичной
   сборке. Полные локальные материалы и их читалки в публичную ветку не возвращаются.

## Сводка этапов перехода

1. Реестр, схемы, валидатор и генератор.
2. Нормативные стандарты результатов и `methodByProfile` читаются из реестра;
   дубли `byProfile` удалены из `src/core.js` и `src/core2.js`.
3. Числовые таблицы вынесены из `src/normative-links.js` в
   `data/normative/tables.json`; regex-правила подбора таблиц заменены явными
   `numericGroups` в реестре.
4. `tools`/`chapterTools`/`impl` перенесены из текстовых модулей в реестр; эмиттеры
   строят индексы из реестра.
5. Wiki берёт нормативные строки из реестра; статические списки `standards`
   в `src/wiki.js` удалены.
6. Этап 9: добавлена таблица `data/normative/standards-map.json` по 97
   `standardsDocs` (12 exact-card, 19 alias, 66 missing-card, 7 подтверждённых
   ГОСТ-аналогов IEC/ISO); валидация встроена в `scripts/normative/build.js`,
   отчёт — в `scripts/normative-backlog.js`, тест —
   `tests/gost-first-stage9.test.js`.
7. Этап 10: `busbar_package_box_pue` — профиль ПУЭ переведён в `mapped`
   (таблицы 1.3.34/1.3.35 реализованы полностью), для IEC добавлены
   `references.iec` и `acceptedBoundaries.iec` (`accepted-refusal`); тест —
   `tests/profile-symmetry-stage10.test.js`. Actionable-открытых инструментов
   этапа 10 нет (PUE-only остаются `busbar_package_box_pue` и
   `vl_earthing_limit_pue`, оба закрыты принятыми границами IEC).
8. Этап 11: в `schema.json` добавлено явное `reference.implemented`
   (fallback на текст `embedded` сохранён); решение по AMD1:2024 зафиксировано
   как принятая граница без блокировки приёмки (редакция 2009/COR1:2011
   актуальна). 12 инструментов переведены в `accepted-boundary`, два
   инструмента по неизолированным проводам/шинам — в `mapped`; добавлены
   citation aliases для таблиц, используемых через группы/правила, и подключены
   таблицы IEC 60204-1 Al/PE, IEC 61439-1 K.2/H.2, IS 3961 Table 31/32; подключены
   ПУЭ 1.3.20–1.3.21/1.3.27–1.3.28 (блочные кабели, поправка двух блоков) и
   ПУЭ 1.3.9 (кабели торфопредприятий). Actionable-открытых инструментов 0; тест —
   `tests/normative-acceptance-stage11.test.js`.
