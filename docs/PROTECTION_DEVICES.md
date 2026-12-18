# База аппаратов защиты ElectroAssist

Собственная структурированная база программы для подбора и справочной информации по аппаратам защиты. Исходник — `data/protection-devices/protection_devices_db.json` (schema `1.0.0`), клиентский модуль — `src/protection-devices-data.js` (`EAProtectionDevicesData`), API — `src/protection-devices.js` (`EAProtectionDevices`): выборки реле/MPCB/RCD/УЗИП/MCB, предохранителей, контакторов, таблиц координации, а также `selectivity()` и `coordinationGuidelines()` для справочных таблиц под расчётами.

Внешние ссылки в базу не входят: провенанс хранится в виде `source_key`, даты проверки и статуса записи.

## Состав

| Раздел | Содержимое |
|---|---|
| `catalogs.thermal_relays` | 32 диапазона тока, 271 запись, 244 уникальные модели: РТЛ/КЭАЗ, РТИ/ИЭК, РТТ, Schneider TeSys, CHINT NR2, ABB TF/TA. Статусы: 267 `verified`, 2 `partially_verified`, 2 `not_confirmed`. |
| `catalogs.mpcb` | 227 позиционных строк, 18 серий, 13 семейств АЗД/MPCB: 206 подтверждённых (`verified`) и 21 перенесённая строка КЭАЗ OptiStart MP (`transcribed`, серии MP-32RH/MP-63R/MP-100R). Выведенные семейства сохранены в `removed_families` с причиной. |
| `catalogs.contactors` | 55 базовых моделей контакторов: IEK — 24 модели (КМИ 15, 9…95 А; ПМ12 9, 10…63 А), КЭАЗ — 31 модель (OptiStart K-F 9…630 А; OptiStart K-AF 40…400 А, электронная катушка AC/DC); варианты катушек и артикулы, мощность AC-3. Статус `transcribed`, источники `iek_commutation_catalog_7` и `keaz_optistart_k_catalogue32t`. |
| `catalogs.coordination_tables` | 2 таблицы Type 2 координации Schneider Electric TeSys (DOL: встроенная защита автомата и отдельное тепловое реле; 400/415 В, 50/60 Гц, Iq=50 кА; 63 строки). Статус `transcribed`, источник `schneider_tesys_type2_ind2018t2cv1`. |
| `reference.circuit_breakers` | Обобщённые ряды MCB/MCCB, кривые B/C/D/K/Z, Icn/Icu — справочный слой (`requires_verification`). |
| `reference.residual_current` | Типы УЗО/дифавтоматов, уставки IΔn, правила выбора, подтверждение типов по каталогам. |
| `reference.surge_protective` | Типы УЗИП, параметры Uc/Up/In/Imax/Iimp, справочные диапазоны и правила. |
| `reference.fuses` | Классы gG/aM, форма-факторы, NH-ряд, структура IEC 60269. |
| `reference.selectivity` | Методы и критерии селективности/резервирования. |
| `reference.motor_starter_guidelines` | Шаблоны защиты пускателя и определение SCPD. |
| `normative_references` | 21 стандарт и правила монтажа с пометкой о проверке редакций. |

Коды ошибок аппаратов защиты (16 инженерных карточек из присланного примера) перенесены в диагностическую базу `data/diagnostics/diagnostics_db.json`, чтобы не дублировать раздел ошибок в двух файлах.

Правило статусов: `verified` допустим только при наличии `source_key` и `verification_date`; статус `transcribed` означает перенос из указанного источника без независимой повторной сверки. Обобщённые типоряды — `reference_only` / `classification_only` / `engineering_guideline` / `requires_verification`; они не подтверждают пригодность конкретной модели.

## Инструменты

- `thermal_relay_select` — подбор теплового реле по току двигателя (по каталогу, с фильтрами производителя и статуса).
- `rcd_type_select` — тип УЗО по форме дифференциального тока и уставка по назначению.
- `motor_mpcb_select` — дополнен выборкой из каталога MPCB (227 строк, включая КЭАЗ OptiStart MP) поверх базовой проверки диапазона и Icu.

Под результатами `thermal_relay_select`, `motor_starter_select` и `motor_reversing_starter` блок из `src/result-blocks.js` показывает таблицу тепловых реле из каталога (до 7 записей: производитель, модель, диапазон уставки, класс, статус, артикул). Для расчётов пускателя отдельно выводятся предварительный номинал контактора и диапазон/класс реле из результата, а также блок «Контакторы из каталога» (IEK КМИ/ПМ12 и КЭАЗ OptiStart K-F/K-AF); совместимость с конкретным реле и координацию проверяйте по таблицам изготовителя. Данные защиты догружаются лениво, если инструмент их ещё не загрузил.

## Сборка и проверки

```bash
npm run protection:build   # data/protection-devices → src/protection-devices-data.js
node tests/protection-devices.test.js
```

Данные загружаются лениво: в `index.html` подключён только API `protection-devices.js` с `defer`; `protection-devices-data.js` догружается при первом открытии инструмента, которому он нужен (`lazyData` в описании инструмента обрабатывается в `ui.js`).

## Внешние источники

В клиентскую базу и `src/` ссылки не входят; ниже — документы, по которым перенесены справочные данные (проверяйте действующие редакции):

- Schneider Electric. TeSys is IE3/IE4 Ready — Type 2 coordination charts, IND2018T2CV1: <https://download.se.com/files?p_Doc_Ref=TeSys_Selection_Guide&p_enDocType=User+guide> (перенесены таблицы DOL Type 2).
- IEK GROUP. Коммутационное оборудование и устройства управления, каталог 7: <https://www.iek.ru/upload/pictures/katalogi/ru_ru/7_catalog_commutation_sm.pdf> (перенесены контакторы КМИ и ПМ12).
- КЭАЗ. Пускорегулирующая аппаратура (catalogue-32t): <https://files.keaz.ru/f/120/catalogue-32t-1.pdf> (перенесены OptiStart MP, OptiStart K-F и K-AF).
- КЭАЗ. Пускорегулирующая аппаратура: <https://ru-keaz.com/puskoreguliruyuschaya-apparatura/> — страница просмотрена, структурированные таблицы для переноса не извлечены.
- ABB. Motor protection: <https://new.abb.com/low-voltage/products/motor-protection> — на момент загрузки страница не ответила; данные не переносились.

Присланные справочники проекта: `IP_Ex_ElectroAssist_Reference.docx` (IP/Ex), `Bare_Conductors_VL_AS_AZh_Steel_ElectroAssist.docx` (провода ВЛ), `Coax_Optical_Attenuation_Impedance_ElectroAssist.docx` (коаксиальные и оптические кабели) — перенесены в модули `src/ip-ex-reference.js`, `src/vl-conductors-reference.js`, `src/coax-optical-reference.js`.

## Ограничения

- Каталожные данные относятся к указанным сериям и исполнениям; перед выбором сверяйте диапазон уставки, класс расцепления, Icu/Ics и артикул с паспортом конкретного аппарата.
- Обобщённые разделы MCB/MCCB/RCD/SPD/fuses/selectivity — справочные; они не заменяют нормативные таблицы и таблицы координации изготовителя.
- База не является нормативной сертификацией; сведения о статусах и источниках показываются в строках результата.
