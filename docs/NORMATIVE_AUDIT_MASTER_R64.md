# ElectroAssist — нормативный аудит данных r64

Сгенерировано: 2026-12-10T02:09:29.475Z
Версия приложения: 0.2.0

## Итог

**Полная нормативная база НЕ подтверждена.** Этот аудит фиксирует фактическое покрытие встроенных данных и блокирует ложное заявление о полноте. Для выпуска полной базы нужны официальные редакции и разрешённые для распространения данные таблиц.

| Профиль | Встроенное покрытие | Статус | Основные пробелы |
|---|---|---|---|
| IEC | Embedded normalized lookup data for B.52.2–B.52.13, correction/grouping tables B.52.14–B.52.21, Annex E Table E.52.1 | IMPLEMENTED_SUBSET_REVIEW_PENDING | independent cell-by-cell review of every normalized B.52.2–B.52.21 cell and all footnotes; manual GUI/Tauri verification; harmonic applicability outside the implemented Annex E subset; parallel-cable current-sharing/geometry outside tabulated configurations; AMD1:2024 impact analysis against the selected 2009 profile |
| PUE | Tables 1.3.6/1.3.7 selected ampacity columns; table 1.3.3 selected temperature rows; table 1.3.12 supported grouping conditions; 208-table index and chapter crosswalk | PARTIAL | complete transcription and review of all ampacity tables 1.3.4–1.3.11 and 1.3.13+; all cable constructions and laying methods; all conductor/material/core-count combinations and footnotes; short-circuit/grounding/protection numerical criteria and product/device coordination; edition-specific legal applicability review |

## Каталог способов прокладки IEC

Записей каталога: 57. Справочные обозначения: A1, A2, B1, B1/B2†, B2, B2/B1†, C, C*, D1, D2, E/F, E/F/G†, E/F†, E†, G, не определён, †. Наличие способа в каталоге не означает наличие таблицы допустимого тока.

| ID | Метод | Описание | Статус таблицы |
|---:|---|---|---|
| 1 | A1 | Изолированные проводники или одножильные кабели в трубе в теплоизолированной стене | requires-normative-table-check |
| 2 | A2 | Многожильный кабель в трубе в теплоизолированной стене | requires-normative-table-check |
| 3 | A1 | Многожильный кабель непосредственно в теплоизолированной стене | requires-normative-table-check |
| 4 | B1 | Изолированные проводники или одножильный кабель в трубе на деревянной/кирпичной стене или рядом с ней | requires-normative-table-check |
| 5 | B2 | Многожильный кабель в трубе на деревянной/кирпичной стене или рядом с ней | requires-normative-table-check |
| 6 | B1 | Изолированные проводники или одножильный кабель в кабельном коробе на стене, горизонтально | requires-normative-table-check |
| 7 | B1 | Изолированные проводники или одножильный кабель в кабельном коробе на стене, вертикально | requires-normative-table-check |
| 8 | B2 | Многожильный кабель в кабельном коробе на стене | requires-normative-table-check |
| 9 | B1 | Изолированные проводники или одножильный кабель в коробе на стене с крышкой | requires-normative-table-check |
| 10 | B1 | Изолированные проводники или одножильный кабель в подвесном кабельном коробе | requires-normative-table-check |
| 11 | B2 | Многожильный кабель в подвесном кабельном коробе | requires-normative-table-check |
| 12 | A1 | Изолированные проводники или одножильный кабель в молдинге | requires-normative-table-check |
| 13 | B1 | Изолированные проводники или одножильный кабель в плинтусном коробе | requires-normative-table-check |
| 14 | B2 | Многожильный кабель в плинтусном коробе | requires-normative-table-check |
| 15 | A1 | Проводники/кабель в трубе или кабель в дверном косяке | requires-normative-table-check |
| 16 | A1 | Проводники/кабель в трубе или кабель в оконной раме | requires-normative-table-check |
| 20 | C | Кабель закреплён на стене или на расстоянии менее 0,3 диаметра от неё | requires-normative-table-check |
| 21 | C* | Кабель закреплён непосредственно под деревянным потолком | requires-normative-table-check |
| 22 | E† | Кабель расположен на расстоянии от потолка | requires-normative-table-check |
| 23 | C* | Подвесное токопроводящее оборудование | requires-normative-table-check |
| 24 | B2/B1† | Изолированные проводники в кабельном коробе в строительной пустоте | requires-normative-table-check |
| 25 | † | Многожильный кабель в кабельном коробе в строительной пустоте | requires-normative-table-check |
| 26 | B2/B1† | Проводники в трубе в строительной пустоте | requires-normative-table-check |
| 27 | † | Кабель в трубе в строительной пустоте | requires-normative-table-check |
| 28 | B2/B1† | Проводники в кабельном канале в кладке | requires-normative-table-check |
| 29 | † | Кабель в кабельном канале в кладке | requires-normative-table-check |
| 30 | C* | Одножильный или многожильный кабель на неперфорированном лотке | requires-normative-table-check |
| 31 | E/F† | Одножильный или многожильный кабель на перфорированном лотке | requires-normative-table-check |
| 32 | E/F | Кабель на кронштейнах или сетчатом лотке | requires-normative-table-check |
| 33 | E/F/G† | Одножильный кабель на расстоянии от стены; выбор зависит от конфигурации | requires-normative-table-check |
| 34 | E/F | Одножильный или многожильный кабель на лестничном лотке | requires-normative-table-check |
| 35 | E/F | Кабель подвешен на несущем тросе или включает несущий трос | requires-normative-table-check |
| 36 | G | Голые или изолированные проводники на изоляторах | available-subset-IEC-B.52.12/13-XLPE-EPR-90C |
| 40 | B1/B2† | Кабель в строительной пустоте: расстояние/глубина по условиям стандарта | requires-normative-table-check |
| 41 | B1/B2† | Изолированные проводники в трубе в строительной пустоте | requires-normative-table-check |
| 42 | † | Многожильный кабель в трубе в строительной пустоте | requires-normative-table-check |
| 43 | B1/B2† | Проводники в кабельном канале в строительной пустоте | requires-normative-table-check |
| 44 | † | Кабель в кабельном канале в строительной пустоте | requires-normative-table-check |
| 45 | B1/B2† | Изолированные проводники в трубе в кладке | requires-normative-table-check |
| 46 | † | Кабель в трубе в кладке | requires-normative-table-check |
| 47 | † | Кабель в кабельном канале в кладке | requires-normative-table-check |
| 50 | B1 | Изолированные проводники или одножильный кабель в замоноличенном коробе | requires-normative-table-check |
| 51 | B2 | Многожильный кабель в замоноличенном коробе | requires-normative-table-check |
| 52 | B1/B2† | Проводники в трубе в невентилируемом кабельном канале | requires-normative-table-check |
| 53 | † | Кабель в невентилируемом кабельном канале | requires-normative-table-check |
| 54 | B1 | Проводники в трубе в открытом/вентилируемом канале пола | requires-normative-table-check |
| 55 | B1/B2† | Кабель в открытом/вентилируемом канале пола | requires-normative-table-check |
| 56 | B1 | Кабель в открытом или вентилируемом кабельном канале | requires-normative-table-check |
| 57 | C | Кабель непосредственно в кладке без дополнительной механической защиты | requires-normative-table-check |
| 58 | C | Кабель непосредственно в кладке с дополнительной механической защитой | requires-normative-table-check |
| 59 | B1 | Изолированные проводники или одножильный кабель в трубе в кладке | requires-normative-table-check |
| 60 | B2 | Многожильный кабель в трубе в кладке | requires-normative-table-check |
| 70 | D1 | Многожильный кабель в трубе или кабельном канале в земле | requires-normative-table-check |
| 71 | D1 | Одножильный кабель в трубе или кабельном канале в земле | requires-normative-table-check |
| 72 | D2 | Кабель непосредственно в земле без дополнительной механической защиты | requires-normative-table-check |
| 73 | D2 | Кабель непосредственно в земле с дополнительной механической защитой | requires-normative-table-check |
| 80 | не определён | Кабель, погружённый в воду | requires-normative-table-check |

## Правило источников владельца проекта

- Все файлы из предоставленного norm.zip зарегистрированы как первичные входные источники аудита. Их содержание не считается полностью реализованным только потому, что PDF присутствует в архиве.
- Более поздняя редакция или поправка фиксируется как конфликт/задача; исходный профиль не заменяется молча.

## Критерии допуска нормативного расчёта

- Табличное значение допустимого тока должно иметь источник, редакцию, таблицу, материал, тип изоляции, число нагруженных проводников и метод прокладки.
- Поправки должны ссылаться на соответствующую таблицу/условие выбранного профиля.
- Отсутствующие значения не интерполируются и не заимствуются из другого норматива.
- До закрытия пробелов профиль помечается PARTIAL или BLOCKED, а не COMPLETE.
