# База аппаратов защиты ElectroAssist

Собственная структурированная база программы для подбора и справочной информации по аппаратам защиты. Исходник — `data/protection-devices/protection_devices_db.json` (schema `1.0.0`), клиентский модуль — `src/protection-devices-data.js` (`EAProtectionDevicesData`), API — `src/protection-devices.js` (`EAProtectionDevices`): выборки реле/MPCB/RCD/УЗИП/MCB, предохранителей, контакторов, таблиц координации, а также `selectivity()` и `coordinationGuidelines()` для справочных таблиц под расчётами.

Внешние ссылки в базу не входят: провенанс хранится в виде `source_key`, даты проверки и статуса записи.

## Состав

| Раздел | Содержимое |
|---|---|
| `catalogs.thermal_relays` | 32 диапазона тока, 271 запись, 244 уникальные модели: РТЛ/КЭАЗ, РТИ/ИЭК, РТТ, Schneider TeSys, CHINT NR2, ABB TF/TA. Статусы: 267 `verified`, 2 `partially_verified`, 2 `not_confirmed`. |
| `catalogs.mpcb` | 227 позиционных строк, 18 серий, 13 семейств АЗД/MPCB: 206 подтверждённых (`verified`) и 21 перенесённая строка КЭАЗ OptiStart MP (`transcribed`, серии MP-32RH/MP-63R/MP-100R). Выведенные семейства сохранены в `removed_families` с причиной. |
| `catalogs.contactors` | 74 базовых модели контакторов: IEK — 24 модели (КМИ 15, 9…95 А; ПМ12 9, 10…63 А), КЭАЗ — 31 модель (OptiStart K-F 9…630 А; OptiStart K-AF 40…400 А, электронная катушка AC/DC), ABB — 19 моделей (AF09…AF370, электронная катушка AC/DC 24…500 В); варианты катушек и артикулы, мощность AC-3. Статус `transcribed`, источники `iek_commutation_catalog_7`, `keaz_optistart_k_catalogue32t`, `abb_af_contactors_catalogue`. |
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

Под результатами `thermal_relay_select`, `motor_starter_select` и `motor_reversing_starter` блок из `src/result-blocks.js` показывает таблицу тепловых реле из каталога (до 7 записей: производитель, модель, диапазон уставки, класс, статус, артикул). Для расчётов пускателя отдельно выводятся предварительный номинал контактора и диапазон/класс реле из результата, а также блок «Контакторы из каталога» (IEK КМИ/ПМ12, КЭАЗ OptiStart K-F/K-AF и ABB AF); совместимость с конкретным реле и координацию проверяйте по таблицам изготовителя. Данные защиты догружаются лениво, если инструмент их ещё не загрузил.

## ЧРП (VFD) из релизов v3.2.0–v3.3.0

В базу добавлен раздел `variable_frequency_drives`, перенесённый из релиза
`ElectroAssist_Protection_Devices_Database_v3.3.0.json` (без замены остальных
разделов нашей базы):

- `voltage_classes`: 4 класса — 1~220, 3~220, 3~380/400, 3~690 В;
- `generic_selection_reference`: 33 расчётные строки мощности 0,18…500 кВт с
  ориентировочным током для 220/380/400/690 В; cos φ и КПД заданы диапазонами
  как `engineering_guideline`, строки — `calculated`;
- `parameter_definitions`: 6 параметров подбора и перегрузочной способности;
- `manufacturer_catalogs`: **324 подтверждённые позиции** (`verified`, `source_key`,
  дата и выдержка) в 8 семействах и 8 источниках — все семейства с позиционными
  таблицами:
  - ABB ACS580-01 — 48 (400 В, LD/HD);
  - Schneider Electric Altivar Machine ATV320 — 19 (220/400 В);
  - Siemens SINAMICS G120C — 42 (400 В, LO/HO);
  - Eaton PowerXL DG1 — 40 (400 В, CT/VT);
  - IEK CONTROL L620/H800/C600 — 85 (380/400 В, HD/ND);
  - EKF PROxima Vector VT100 — 19 (220/400 В);
  - Delta Electronics VFD-C2000 Plus — 67 (220/400/690 В, HD);
  - Dastech D12-S2 — 4 (220 В).
- `selection_rules` (5 правил) и `derating_reference` (4 инженерных правила
  дерейтинга).

API:

```js
pd.vfdVoltageClasses();                       // 4 класса напряжения
pd.vfdReferenceRows({voltageV: 400});         // 33 строки мощность -> ток
pd.vfdFamilies();                             // 8 семейств, все verified
pd.vfdCatalogRows();                          // 324 подтверждённые позиции
pd.selectVfd(7.5, {voltageV: 400});           // ток по таблице × 1,05 и кандидаты с I >= Iтреб
pd.selectVfdCatalog({voltageV: 400, minCurrent: 16}); // выборка по каталогу
pd.vfdResultRows(7.5, {voltageV: 400});       // строки результата
pd.vfdDerating();                             // правила дерейтинга
```

Полный каталог ЧРП доступен инструментом `vfd_catalog` (см. [`VFD_CATALOG.md`](VFD_CATALOG.md)). Под результатами `vfd`, `vfdreactor` и `vfd_filter_select` выводится блок
«ЧРП из каталога: ориентировочный ток и подтверждённые позиции» (превью 7 строк,
окно «Показать ещё» с поиском и фасетом производителя). Класс 3~380/400
сопоставляется с позициями 380 и 400 В, класс 220 — с 220 В (230 В
приравнивается к 220 В). Пробелы G-18, G-19 и G-20 по ЧРП закрыты.

## Данные релиза v3.7.0, перенесённые в нашу базу

Релиз v3.7.0 — источник данных; наша структура `reference` / `catalogs` сохранена
(`data/protection-devices/import_v3_7_0.py`):

- **`vfd_peripherals`** — 167 строк (86 тормозных резисторов + 81 строка дросселей
  и фильтров) из 8 источников; API `vfdPeripherals()`, `vfdAccessories()`
  (201 нормализованная карточка), `selectVfdAccessories()`, `vfdAccessoryKinds()`;
  инструмент `vfd_accessories` и блоки под `vfd_filter_select` /
  `vfd_brake_resistor_select`; подробнее — `docs/VFD_CATALOG.md`;
- **`gap_closure`** — сводные таблицы v3.7.0 (10 закрытых пробелов), API `gapClosure()`;
- **MPCB:** 15 строк Schneider TeSys GV2ME получили `icu_400v_ka` (10 строк с
  квалификатором `>`), источник `schneider_tesys_gv2_catalog`;
- **Координация:** добавлена таблица `catalogs.coordination_tables.tables[2]`
  `abb_umc22_fbp_dol` — 106 комбинаций Type 1/2 (81 Type 2 + 25 Type 1, 400 В 100 кА /
  690 В 75 кА, DOL, normal/heavy);
- **Тепловые реле:** `catalogs.thermal_relays.additional_series` — TF140DU (5 моделей;
  TF140DU-125 помечен `article_exists: false` с заменой на -110/-135), электронные
  ABB EF / Schneider LR9D / КЭАЗ РТЛ-Т / ИЭК РТИЭ, крупные LR9F / CHINT NXR-NR2 /
  КЭАЗ РТТ-31 / ИЭК РТИЭ; API `thermalRelayAdditions()`;
- **Предохранители:** `reference.fuses.nh_gG_aM_reference_rows` (6 размеров),
  `cylindrical_fuse_reference_rows` (3 габарита), `nh_sizes_detailed`,
  `am_table: true`, `nh_am_table_reference`; старые поля сохранены для совместимости;
- **RCBO:** 5 серий в `reference.residual_current.manufacturer_series` (Schneider
  iDPN N/H Vigi, ABB DS201/DS202C, IEK АВДТ-32/63) — всего 17 серий;
- **ACB:** 3 серии в `reference.circuit_breakers.mccb.acb_series` (MasterPact MTZ,
  SACE Emax 2, КЭАЗ ВА50) — 2000–6300 А;
- **УЗИП:** 3 многополюсные сборки в `reference.surge_protective.multipole_assemblies`
  (ABB OVR T1-T2 3N, DEHNguard M TNS 275, IEK ОПС1-B/C/D).

Статусы записей — `verified`/`transcribed` с `source_key` (`gap_closure_doc_v3_6_0`,
`abb_umc22_coordination_2cdc135006`, `schneider_tesys_gv2_catalog`) и датой 18.12.2026.

## Сборка и проверки

```bash
npm run protection:build   # data/protection-devices → src/protection-devices-data.js
node tests/protection-devices.test.js
```

Данные загружаются лениво: в `index.html` подключён только API `protection-devices.js` с `defer`; `protection-devices-data.js` догружается при первом открытии инструмента, которому он нужен (`lazyData` в описании инструмента обрабатывается в `ui.js`).

## Расширение справочных разделов

- `reference.circuit_breakers.mcb.manufacturer_series`: 26 серий: Schneider Acti9 iC60A/N/H/L/LMA, ABB S200/S200M/S200P и 18 серий EKF (AV-6/AV-10/AV-125, ВА 47-63/47-100/47-125/47-29, включая DC и исполнения без теплового расцепителя) по прайс-листу EKF от 18.12.2026.
- `reference.circuit_breakers.mccb.manufacturer_series`: 31 позиция MCCB: 29 сочетаний ABB Tmax XT1–XT5 и ComPacT NSX/NSXm (Iu/Icu по каталогам Tmax XT и ComPacT NSX).
- `reference.residual_current.application_examples`: примеры нагрузок для типов AC/A/F/B по Hager RCD Selection.
- `reference.residual_current.manufacturer_series`: 12 серий УЗО/АВДТ EKF (DVA-6/10, DV, ВД-100/ВД-100N, ВДТ-40, АД-2/4/12/32, АВДТ-63/63N/63M) по XLSX-прайсу от 18.12.2026: тип RCBO/RCCB, полюса, In, IΔn, типы AC/A, кривые, Icn, число артикулов.
- `reference.surge_protective.manufacturer_series`: 81 модель УЗИП: 15 ABB OVR, 12 ABB Furse ESP 415T1/240T1, 6 Phoenix Contact FLT-CP-PLUS, 2 Eaton SPD, 18 Rockwell Bulletin 4983 и 28 EKF (ОПВ, УЗИП Класс 1/I+II, специального назначения) с Uc/Un, Iimp/Imax/In и артикулами.
- `reference.fuses.nh_am_series`: 9 предохранителей Mersen NH aM 690 В (размеры 4 и 4a, 400…1000 А, 120 кА).
Все новые записи имеют статус `transcribed`, `source_key` и дату; блоки `mcb`, `spd_select/check`, `motor_fuse_select`, `rcd_type_select` показывают их в окне «Показать ещё».

## Ex-оболочки в справочнике IP/Ex

- ROSE Systemtechnik IG — 18 размеров (316L, IP66, Ex e/ia/db, PTB 00 ATEX 1101U).
- Eaton Crouse-Hinds Ex-CELL (XLV) — 41 размер (316L/304/окрашенная сталь, IP66, ATEX II 2 GD Ex e II T6, IECEx BKI 08.0001U).
- Eaton CEAG GHG 64 — 11 размеров (литой алюминий, Ex de IIB/IIB+H2 Gb / Ex tb IIIC Db, IP65/IP66, PTB 08 ATEX 1042U).

## Внешние источники

В клиентскую базу и `src/` ссылки не входят; ниже — документы, по которым перенесены справочные данные (проверяйте действующие редакции):

- Schneider Electric. TeSys is IE3/IE4 Ready — Type 2 coordination charts, IND2018T2CV1: <https://download.se.com/files?p_Doc_Ref=TeSys_Selection_Guide&p_enDocType=User+guide> (перенесены таблицы DOL Type 2).
- IEK GROUP. Коммутационное оборудование и устройства управления, каталог 7: <https://www.iek.ru/upload/pictures/katalogi/ru_ru/7_catalog_commutation_sm.pdf> (перенесены контакторы КМИ и ПМ12).
- КЭАЗ. Пускорегулирующая аппаратура (catalogue-32t): <https://files.keaz.ru/f/120/catalogue-32t-1.pdf> (перенесены OptiStart MP, OptiStart K-F и K-AF).
- ABB. AF contactors and overload relays catalog (1SXU100109C0201): <https://library.e.abb.com/public/61814700dfa77cd185257bf00066965f/AF%20contactors_overload%20relays%20catalog_1SXU100109C0201.pdf> (перенесены AF09…AF370).
- ABB. MCB technical details 9AKK107991A8329 (S200/S200M/S200P, selectivity/back-up): <https://library.e.abb.com/public/c874b174d67c4892b7d28f5b94aa48b9/B_ELSB_Cat_2022_01_MCBs.pdf>.
- Schneider Electric. Acti9 iC60 catalogue 2011_12 (зеркало): <https://amazen.com.vn/images/img/files/mcb-schneider-acti9-iC60-catalogue.pdf>.
- ABB. OVR surge protective devices 1TXH000083C0201: <https://library.e.abb.com/public/d614bdefa272767ac125784c005b65e8/1TXH000083C0201_ABB%20OVR%20%20RANGE%20SYSTEM%20proM_2011.pdf>.
- ABB Furse. Surge Protection Devices product catalogue 11/01/24: <https://library.e.abb.com/public/365951879c6a4af8936f0a2c7e463325/ABB_Furse_Surge_Protection_Devices_Product_Catalogue_110124.pdf>.
- Phoenix Contact. Surge protection for power supplies / FLASHTRAB compact PLUS (52005654-01_EN, зеркало): <https://www.soselectronic.com/a_info/resource/Phoenix/52005654-01_EN.pdf>.
- Mersen. NH fuse-links aM 690VAC size 4/4a datasheet DS-LFBCATI64-05-0822_EN: <https://us.mersen.com/sites/default/files/medias/PIM/files/DS-NH-fuse-links-aM-690VAC-top-indicator-live-gripping-lugs-size-4-4a-EN.pdf>.
- Hager. RCD Selection: <https://assets.hager.com/step-content/P/HA_79103159/Document/std.lang.all/RCD%20Selection.pdf>.
- EKF. Прайс-лист 2026-12-18 (XLSX, официальная выгрузка): <https://api.ekfgroup.com/storage/prices/ekf_pricelist_2026-12-18.xlsx> (18 серий MCB, 12 серий УЗО/АВДТ, 28 позиций УЗИП; артикулы, номиналы, кривые, Icn, IΔn, Iimp/In/Uc).
- RUICHI (РУ Электроникс). Прайс-лист 18.12.2026 (XLSX): <https://ruelectronics.com/upload/catalog.xlsx> (35 уникальных сочетаний кабельных вводов RUICHI с резьбой, диапазоном диаметра и материалом).
- ABB. SACE Tmax XT T1–T5 catalog (EN), зеркало: <https://www.elektric.cz/files/uploads/upload/01%20Kompaktni%20a%20vzduchove%20vykonove%20jistice/01%20KATALOGY/01%20KOMPAKTANI%20JISTICE%20TMAX/Katalog_SACE_Tmax%20T1-T5_EN.pdf>.
- Eaton. SPD datasheets SPD160480D3B и SPD250400Y4B (DigiKey CDN): <https://mm.digikey.com/Volume0/opasdata/d220001/medias/docus/8398/PdfFile_109819.pdf>, <https://mm.digikey.com/Volume0/opasdata/d220001/medias/docus/8398/PdfFile_251041.pdf>.
- Rockwell Automation. Bulletin 4983 Surge & Filter Protection brochure (Routeco CDN): <https://che-routeco.mo.cloudinary.net/PRODUCT/DOCUMENT/PictureServer/Default.aspx/4983-br001_-en-p.pdf>.
- Schneider Electric. Compact NSX & NSXm catalogue (RS CDN): <https://docs.rs-online.com/a162/A700000008106498.pdf>.
- КЭАЗ. Пускорегулирующая аппаратура: <https://ru-keaz.com/puskoreguliruyuschaya-apparatura/> — страница просмотрена, структурированные таблицы для переноса не извлечены.
- ABB. Motor protection: <https://new.abb.com/low-voltage/products/motor-protection> — на момент загрузки страница не ответила; данные не переносились.

Присланные справочники проекта: `IP_Ex_ElectroAssist_Reference.docx` (IP/Ex), `Bare_Conductors_VL_AS_AZh_Steel_ElectroAssist.docx` (провода ВЛ), `Coax_Optical_Attenuation_Impedance_ElectroAssist.docx` (коаксиальные и оптические кабели) — перенесены в модули `src/ip-ex-reference.js`, `src/vl-conductors-reference.js`, `src/coax-optical-reference.js`.

## Ограничения

- Каталожные данные относятся к указанным сериям и исполнениям; перед выбором сверяйте диапазон уставки, класс расцепления, Icu/Ics и артикул с паспортом конкретного аппарата.
- Обобщённые разделы MCB/MCCB/RCD/SPD/fuses/selectivity — справочные; они не заменяют нормативные таблицы и таблицы координации изготовителя.
- База не является нормативной сертификацией; сведения о статусах и источниках показываются в строках результата.
