# Документация ElectroAssist

Краткий индекс пользовательских инструкций и актуальных инженерных справок.
Полный каталог инструментов можно сформировать локально командой `npm run docs`
(файл `docs/TOOLS.md` не хранится в репозитории).

## Запуск и сопровождение

- [`../README.md`](../README.md) — краткое описание и возможности приложения.
- [`BUILD.md`](BUILD.md) — сборка, тестирование, базы данных и релизы.
- [`MANUAL_CHECKS.md`](MANUAL_CHECKS.md) — ручная проверка расчётных инструментов: `проверено` / `требует проверки`.
- [`../data/cable/README.md`](../data/cable/README.md) — кабельный каталог: база, источники, сборка и проверки.
- [`PROJECT_AUDIT.md`](PROJECT_AUDIT.md) — сводка реестра инструментов и эталонных примеров.
- [`PROTECTION_DEVICES.md`](PROTECTION_DEVICES.md) — база аппаратов защиты: состав, API и ограничения.
- [`TRANSFORMERS.md`](TRANSFORMERS.md) — база трансформаторов: состав, API и ограничения.
- [`VFD_CATALOG.md`](VFD_CATALOG.md) — каталог ЧРП: состав, API и ограничения.
- [`NORMATIVE_REGISTRY.md`](NORMATIVE_REGISTRY.md) — реестр нормативных привязок и числовых таблиц.
- [`../NOTICE.md`](../NOTICE.md) — нормативные материалы и авторские права.
- [`PUBLIC_DATA_AUDIT.md`](PUBLIC_DATA_AUDIT.md) — аудит данных публичной сборки 1.2.12.
- [`METHOD_SOURCES.md`](METHOD_SOURCES.md) — краткий реестр источников методик расчётов.
- [`NORMATIVE_COVERAGE_PLAN.md`](NORMATIVE_COVERAGE_PLAN.md) — покрытие нормативной базы и границы области.
- [`NORMATIVE_BACKLOG.md`](NORMATIVE_BACKLOG.md) — этап 0: реестр остатков нормативного блока и блокеры.
- [`DIAGNOSTICS_DATA.md`](DIAGNOSTICS_DATA.md) — диагностические коды: источник, схема и проверки.
- [`PROTOCOLS.md`](PROTOCOLS.md) — протоколы, шаблоны DOCX и печатные документы.
- [`RESULT_BLOCKS.md`](RESULT_BLOCKS.md) — блоки под результатами расчётов.
- [`MARKING.md`](MARKING.md) — маркировка резисторов, конденсаторов и индуктивностей.
- [`TEST_PLAN.md`](TEST_PLAN.md) — автоматические и ручные проверки.
- [`MAINTAINER.md`](MAINTAINER.md), [`PUBLICATION_CHECKLIST.md`](PUBLICATION_CHECKLIST.md)
  и [`../CONTRIBUTING.md`](../CONTRIBUTING.md) — сопровождение, релизы и правила изменений.
- [`ROADMAP.md`](ROADMAP.md) — ближайшие приоритеты проекта.

## Инженерная и нормативная справка

- [`ENGINEERING_VALIDATION.md`](ENGINEERING_VALIDATION.md) — контрольные формулы и ограничения.
- [`TEMPERATURE_RESISTANCE.md`](TEMPERATURE_RESISTANCE.md) и [`UNIT_SYSTEM.md`](UNIT_SYSTEM.md) — температурные поправки и единицы.
- [`NORMATIVE_STATUS.md`](NORMATIVE_STATUS.md) — текущее состояние нормативной базы, покрытие и границы области.
- [`NORMATIVE_APPLICABILITY_MATRIX.md`](NORMATIVE_APPLICABILITY_MATRIX.md) — карта нормативных связей с инструментами.

Приложение работает на русском языке. Источником фактического поведения служат
код и актуальный прогон `npm test`; автоматические тесты не заменяют ручную
проверку интерфейса и профессиональную проверку инженерных решений.
