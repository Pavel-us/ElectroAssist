# База аппаратов защиты ElectroAssist

Собственная структурированная база программы для подбора и справочной информации по аппаратам защиты. Исходник — `data/protection-devices/protection_devices_db.json` (schema `1.0.0`), клиентский модуль — `src/protection-devices-data.js` (`EAProtectionDevicesData`), API — `src/protection-devices.js` (`EAProtectionDevices`).

Внешние ссылки в базу не входят: провенанс хранится в виде `source_key`, даты проверки и статуса записи.

## Состав

| Раздел | Содержимое |
|---|---|
| `catalogs.thermal_relays` | 32 диапазона тока, 271 запись, 244 уникальные модели: РТЛ/КЭАЗ, РТИ/ИЭК, РТТ, Schneider TeSys, CHINT NR2, ABB TF/TA. Статусы: 267 `verified`, 2 `partially_verified`, 2 `not_confirmed`. |
| `catalogs.mpcb` | 206 позиционных строк, 15 серий, 12 семейств АЗД/MPCB; все строки и семейства подтверждены. Выведенные семейства сохранены в `removed_families` с причиной. |
| `reference.circuit_breakers` | Обобщённые ряды MCB/MCCB, кривые B/C/D/K/Z, Icn/Icu — справочный слой (`requires_verification`). |
| `reference.residual_current` | Типы УЗО/дифавтоматов, уставки IΔn, правила выбора, подтверждение типов по каталогам. |
| `reference.surge_protective` | Типы УЗИП, параметры Uc/Up/In/Imax/Iimp, справочные диапазоны и правила. |
| `reference.fuses` | Классы gG/aM, форма-факторы, NH-ряд, структура IEC 60269. |
| `reference.selectivity` | Методы и критерии селективности/резервирования. |
| `reference.motor_starter_guidelines` | Шаблоны защиты пускателя и определение SCPD. |
| `normative_references` | 21 стандарт и правила монтажа с пометкой о проверке редакций. |

Коды ошибок аппаратов защиты (16 инженерных карточек из присланного примера) перенесены в диагностическую базу `data/diagnostics/diagnostics_db.json`, чтобы не дублировать раздел ошибок в двух файлах.

Правило статусов: `verified` допустим только при наличии `source_key` и `verification_date`. Обобщённые типоряды — `reference_only` / `classification_only` / `engineering_guideline` / `requires_verification`; они не подтверждают пригодность конкретной модели.

## Инструменты

- `thermal_relay_select` — подбор теплового реле по току двигателя (по каталогу, с фильтрами производителя и статуса).
- `rcd_type_select` — тип УЗО по форме дифференциального тока и уставка по назначению.
- `motor_mpcb_select` — дополнен выборкой из каталога MPCB (206 строк) поверх базовой проверки диапазона и Icu.

## Сборка и проверки

```bash
npm run protection:build   # data/protection-devices → src/protection-devices-data.js
node tests/protection-devices.test.js
```

Данные загружаются лениво: в `index.html` подключён только API `protection-devices.js` с `defer`; `protection-devices-data.js` догружается при первом открытии инструмента, которому он нужен (`lazyData` в описании инструмента обрабатывается в `ui.js`).

## Ограничения

- Каталожные данные относятся к указанным сериям и исполнениям; перед выбором сверяйте диапазон уставки, класс расцепления, Icu/Ics и артикул с паспортом конкретного аппарата.
- Обобщённые разделы MCB/MCCB/RCD/SPD/fuses/selectivity — справочные; они не заменяют нормативные таблицы и таблицы координации изготовителя.
- База не является нормативной сертификацией; сведения о статусах и источниках показываются в строках результата.
