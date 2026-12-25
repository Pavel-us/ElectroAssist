# Документация ElectroAssist

Краткий индекс пользовательских инструкций и актуальных инженерных справок.
Полный каталог инструментов можно сформировать локально командой `npm run docs`;
подробный отчёт полей генерируется при `npm test`, но не хранится в документации.

## Запуск и сопровождение

- [`../README.md`](../README.md) — краткое описание и возможности приложения.
- [`BUILD.md`](BUILD.md) — сборка из исходников, Android, проверки, базы данных и релизы.
- [`../data/cable/README.md`](../data/cable/README.md) — кабельный каталог: база, источники, сборка JSON-модулей и SQLite, проверки.
- [`PROJECT_AUDIT.md`](PROJECT_AUDIT.md) — актуальная сводка реестра инструментов (253 расчётных + 5 диагностических = 258).
- [`PROTECTION_DEVICES.md`](PROTECTION_DEVICES.md) — база аппаратов защиты: состав, API, инструменты и ограничения.
- [`TRANSFORMERS.md`](TRANSFORMERS.md) — база трансформаторов: 385 подтверждённых изделий, 8 фактов, 617 серий и 17 140 справочных моделей, API, аналоги и блоки под результатами.
- [`VFD_CATALOG.md`](VFD_CATALOG.md) — каталог ЧРП: 324 подтверждённые позиции, 8 семейств, API, инструмент `vfd_catalog` и предлагаемая структура каталогов фильтров и тормозных резисторов.
- [`NORMATIVE_REGISTRY.md`](NORMATIVE_REGISTRY.md) — единый реестр нормативных привязок: `data/normative/registry.json`, генерация, проверка и отсутствие полных текстов в публичной сборке.
- [`../NOTICE.md`](../NOTICE.md) — нормативные материалы и авторские права.
- [`PUBLIC_DATA_AUDIT.md`](PUBLIC_DATA_AUDIT.md) — аудит данных публичной сборки 1.0.0: что удалено и что осталось.
- [`NORMATIVE_COVERAGE_PLAN.md`](NORMATIVE_COVERAGE_PLAN.md) — покрытие нормативной базы (100 % для ежедневных расчётов), границы области и принцип «ГОСТ основной, IEC вспомогательный».
- [`DIAGNOSTICS_DATA.md`](DIAGNOSTICS_DATA.md) — диагностические коды: исходник, схема, ленивая загрузка и проверки.
- [`PROTOCOLS.md`](PROTOCOLS.md) — протоколы и универсальные документы: A4-шаблоны DOCX, профили реквизитов, подписи/печать, ГОСТ-предупреждения.
- [`RESULT_BLOCKS.md`](RESULT_BLOCKS.md) — блоки под результатами: нормативная основа, близкие кабели и электродвигатели.
- [`MARKING.md`](MARKING.md) — маркировка резисторов и конденсаторов: ГОСТ IEC 60062-2014, ГОСТ 28883-90, цветовые коды, допуски, напряжение и ограничения.
- [`DATA_SOURCES_FOUND.md`](DATA_SOURCES_FOUND.md) — найденные пользователем источники и ссылки для пополнения базы (что уже перенесено, что ждёт сверки).
- [`NEEDED_SOURCES.md`](NEEDED_SOURCES.md) — документы, которые не удалось скачать (403/404/503, таймаут, платный просмотр), и что именно нужно найти.
- [`TEST_PLAN.md`](TEST_PLAN.md) — автоматические и ручные проверки.
- [`MAINTAINER.md`](MAINTAINER.md), [`PUBLICATION_CHECKLIST.md`](PUBLICATION_CHECKLIST.md)
  и [`../CONTRIBUTING.md`](../CONTRIBUTING.md) — GitHub, релизы и правила изменений.
- [`ROADMAP.md`](ROADMAP.md) — ближайшие приоритеты проекта.

## Инженерная и нормативная справка

- [`ENGINEERING_VALIDATION.md`](ENGINEERING_VALIDATION.md) — контрольные формулы
  и инженерные ограничения.
- [`TEMPERATURE_RESISTANCE.md`](TEMPERATURE_RESISTANCE.md) и
  [`UNIT_SYSTEM.md`](UNIT_SYSTEM.md) — температурные поправки и единицы.
- [`NORMATIVE_AUDIT_0.2.0.md`](NORMATIVE_AUDIT_0.2.0.md) — аудит нормативной
  классификации и прослеживаемости для версии 0.2.0.
- [`NORMATIVE_STATUS.md`](NORMATIVE_STATUS.md) — текущее состояние нормативной базы, покрытие и границы области.
- [`NORMATIVE_STATUS_R104.md`](NORMATIVE_STATUS_R104.md) — исторический срез 0.2.0.
- [`NORMATIVE_APPLICABILITY_MATRIX.md`](NORMATIVE_APPLICABILITY_MATRIX.md) —
  карта нормативных связей с инструментами.
- [`NORMATIVE_SOURCES_R106.md`](NORMATIVE_SOURCES_R106.md) — нормативные источники,
  использованные для сверки расчётных данных.
- [`NORMATIVE_AUDIT_MASTER_R64.md`](NORMATIVE_AUDIT_MASTER_R64.md) и
  [`NORMATIVE_AUDIT_MASTER_R64.json`](NORMATIVE_AUDIT_MASTER_R64.json) —
  машинно-формируемый аудит нормативных связей.
- [`PUE_NORMATIVE_AUDIT.md`](PUE_NORMATIVE_AUDIT.md) — проверка данных ПУЭ.

## Отчёты и генераторы

- [`ADVANCED_MODE_AUDIT.md`](ADVANCED_MODE_AUDIT.md) — входные данные для
  генераторов классификации требований ТЗ.
- [`NORMATIVE_CALCULATION_INTEGRATION_AUDIT_R64.md`](NORMATIVE_CALCULATION_INTEGRATION_AUDIT_R64.md)
  и [`PROJECT_AUDIT.md`](PROJECT_AUDIT.md) —
  результаты генераторов аудита.
- `ADVANCED_MODE_AUDIT.md` оставлен как исходный документ, который используют
  генераторы требований и матрицы ТЗ.

Приложение работает на русском языке. Источником фактического поведения служат
код и актуальный прогон `npm test`; автоматические тесты не заменяют ручную
проверку интерфейса и профессиональную проверку инженерных решений.
