# Источники, которые не удалось скачать (нужны для переноса)

> Обновление 18.12.2026: по `ElectroAssist_Docs_Mirrors.docx` часть ссылок закрыта рабочими зеркалами и уже обработана: КЭАЗ OptiStart MP / OptiStart K, Hawke 501/423, Semco C2K, ГОСТ 839-2019 (таблицы А.3–А.8), LMR-300-75, Corning ClearCurve PI-1468, РК/коаксиальные аналоги. Список ниже сохраняется для позиций, которые всё ещё требуют документа или сверки.

Проверка ссылок из `ElectroAssist_data_sources.docx` выполнена 18.12.2026. Ниже — документы, которые не открылись (403/404/503, таймаут, платный просмотр или вместо PDF отдалась HTML-заглушка). Для каждого указано, что именно нужно найти. Доступные PDF разбираются отдельно; если документ найден в другом месте, достаточно прислать PDF/DOCX/XLSX или прямую ссылку.

## Релиз v3.5.0 (18.12.2026): чего не хватает

Проверена папка `чрп/release` — в ней релиз базы аппаратов защиты и периферии ЧРП v3.5.0. Ниже два списка: что есть в релизе, но ещё не перенесено в наш проект, и чего не хватает в самом релизе (нужны источники или визуальная сверка).

### A. Есть в релизе v3.5.0, но пока нет в нашем проекте

1. **Раздел `vfd_peripherals` целиком** — 167 проверенных строк периферии ЧРП (готов к переносу из `ElectroAssist_Protection_Devices_Database_v3.5.0.json`):
   - тормозные резисторы — 86: KEB BR (RU) 24, KEB OHM-A/B (EN) 26, INSTART LCI (2 режима) 24, ОВЕН ПЧВ табл. 7.6 — 12;
   - дроссели/фильтры — 81: INSTART LCI (ISF/IMF/IEF) 13, индуктивности INSTART 7, реакторы ОВЕН ПЧВ табл. 7.7 — 15, синус-фильтры Schaffner FN5040/5045 — 36, ЭМС-фильтры TDK B84143A — 10;
   - `selection_schema` — 5 модулей связки (ядро ЧРП, входная цепь/ЭМС, выходная цепь, тормозной контур, защита и коммутация);
   - `source_registry` — 22 загруженных источника, 5 недоступных;
   - 6 использованных `source_key`: `keb_brake_resistors_catalog`, `keb_ohm_ab_braking_resistors_catalog`, `instart_lci_catalog`, `owen_pchv1_manual`, `schaffner_sine_filters_datasheet`, `tdk_b84143a_emc_filter_datasheet`.
2. **MPCB Schneider TeSys GV2ME — Icu при 400 В:** в релизе у всех 15 строк заполнен `icu_400v_ka` (и `icu_400v_ka_qualifier`: `>` для GV2ME01–GV2ME10), у нас эти 15 строк без Icu (остальные 191 строка совпадают; наши 21 строка КЭАЗ OptiStart MP в релизе отсутствуют — это наше дополнение, его сохраняем).
3. **Координация Type 1 / Type 2 ABB UMC22-FBP:** в релизе `coordination_status.verified_combinations` — 106 проверенных комбинаций (Type 2 — 81, Type 1 — 25, 400 В 100 кА / 690 В 75 кА, `source_key: abb_umc22_coordination_2cdc135006`); в нашей базе этих строк нет, есть только 2 таблицы Schneider TeSys (63 строки).

### B. Чего не хватает в самом релизе v3.5.0

1. **Открытый пробел G-21 — периферия ЧРП без визуальной сверки.** Каталоги загружены (22 источника из 27), но таблицы в них в виде изображений или с неоднозначной вёрсткой; нужны таблицы/выгрузки либо визуальная сверка:
   - VEDA (`veda_catalog`, `veda_vf101`), INSTART FCI (`instart_fci`), ОВЕН ПЧВ4 (`owen_pchv4`), Ридан, Веспер, Systeme Electric, IEK/ONI (`oni_l630`), ЭРАСИБ (`esto_ein`), ЭСТО (`esto_ein` / `owen_pchv_prog`).
2. **5 недоступных PDF периферии:**
   - `schaffner_main` — URL вернул HTML-заглушку (212 Б);
   - `schaffner_short` — 403 (TTI Europe);
   - `schaffner_fn3359` — 403 (Rockwell Literature);
   - `oni_m680` — 404;
   - `eraton` — 404.
3. **G-07 (P2):** ABB TF140DU-125 (90–125 А) — не подтверждена, нужен каталог ABB Overload Relays (таблица TF140DU); соседняя TF140DU-142 подтверждена.
4. **G-08 (P2, частично):** электронные реле перегрузки — каталоги ABB EF (EF19/45/65/96/146/205), Schneider TeSys LR9D (0,1–110 А), КЭАЗ РТЛ-Т/Э, ИЭК РТИЭ (100–630 А).
5. **G-09 (P2):** пустые клетки матрицы тепловых реле 20 из 192 (RTT 8, RTI 7, RTL 3, Schneider 1, CHINT 1); нужны крупные серии 160–630 А: РТТ-31, NR2-630, РТИЭ, LR9F, E-серия.
6. **G-12 (P2):** предохранители NH gG — детальный ряд есть только для NH000; нужны Mersen NH gG 500/690 В (номиналы, артикулы, потери) или Eaton Bussmann NH gG (NH00/NH0/NH1/NH2/NH3/NH4).
7. **G-13 (P2):** цилиндрические вставки — нужны каталоги ETI/Mersen/IEK по 10×38 (1–32 А), 14×51 (1–63 А), 22×58 (6–125 А) для gG и aM.
8. **G-14 (P2):** нет таблицы «габарит — номиналы aM» (400/500/690 В) по Mersen/Eaton/ETI; есть только выдержка Table 17 TeSys GV2 (400/415, 440, 500, 690 В).
9. **G-15 (P3):** дифавтоматы RCBO — нужны таблицы «In — IΔn — кривая — Icn»: Schneider Acti9 iDPN Vigi, ABB DS201/DS202C, IEK АВДТ-32/АВДТ-63.
10. **G-16 (P3):** MCCB/ACB выше 1600 А — нужны Masterpact MTZ, ABB Emax 2, КЭАЗ ВА50-41…45 (ряды 2000–6300 А).
11. **G-17 (P3):** многополюсные УЗИП — нужны таблицы сборок 3P/3P+N/4P с Uc/Up/Iimp по схемам TN-C/TN-S/TT: ABB OVR T1-T2 3N 15-275, DEHNguard M TNS 275, IEK ОПС1-B/C/D.

## Двигатели, пускатели, координация

- **ABB — каталог контакторов AF (раздел 2, US):** `https://electrification.us.abb.com/catalog/controlcatalog/02_CC.pdf` — таймаут. Нужен каталог AF/AFC/AFS (3- и 4-полюсные, номиналы AC-3, катушки, артикулы).
- **ABB — Contactor and Overload Relay Guide 2022:** `https://library.e.abb.com/public/1543b8e463a746f695a95bd331e7781f/1SAC200017M0002_B_contactor%20and%20Overload%20realy_guide_2022.pdf` — HTTP 403. Нужен краткий гид по AF и тепловым реле, желательно зеркало.
- **ABB — SOC coordination table Id=5902 (DOL, 400 В, 50 кА, Type 2, MS132–MS165 + AF):** `https://www.lowvoltage-tools.abb.com/soc/Page/CoordinationTable.aspx?Id=5902` — открывается HTML-приложением с динамической таблицей; для переноса нужен PDF-экспорт этой таблицы или сохранённая таблица.
- **ABB — SOC coordination table Id=5295 (звезда-треугольник, 400 В, 50 кА, Type 1):** `https://www.lowvoltage-tools.abb.com/soc/Page/CoordinationTable.aspx?Id=5295` — также нужен PDF-экспорт.
- **ABB — Addendum short-form catalog MS165:** `https://library.e.abb.com/public/4d0864d833034753a1e7f1e20bf49e47/1SBC100202L0201_Addendum%20to%20short-form%20catalog%201SBC100195C0201_EN.pdf` — доступен, но нужны именно таблицы выбора DOL/реверса с MS165 (разберём после скачивания).
- **ABB — MSP brochure (SOC tables):** доступна; нужны страницы с описанием таблиц SOC и совместимостью IE4.
- **КЭАЗ — таблицы координации Type 1/2:** в найденных документах КЭАЗ не обнаружены; нужны отдельные таблицы «контактор + тепловое реле + SPC/MPCB» или подтверждение от производителя.
- **Schneider — глава A5 «Coordination and standards»:** `https://www.se.com/in/en/download/document/A5-Complementary_tec_info_P_EN` — HTTP 403. Нужен официальный PDF главы A5 или зеркало.
- **Schneider — Motor control and protection (998-20127863):** `https://download.schneider-electric.com/doc/998-20127863_GMA-US/998-20127863_GMA-US.pdf` — HTTP 403. Нужны LRD/LR9D/LR9F и совместимость с контакторами.
- **Schneider — Multi9 catalogue:** `https://iportal2.schneider-electric.com/Contents/docs/MULTI%209%20_CATALOGUE.PDF` — HTTP 403. Нужен каталог Multi9 (C60N/H/L, кривые B/C/D/Z, артикулы M9F…).
- **Schneider — Acti9 iC60 catalogue (копия на Scribd):** `https://www.scribd.com/doc/168768549/Acti9-ic60-Catalogue-pdf` — платный просмотр/HTML вместо PDF. Нужен официальный каталог Acti9 iC60 (iC60N/H/L, кривые B/C/D/K/Z, 0,5–63 А).

## Кабельные вводы и Ex-оборудование

- **Hawke — Cable Gland Catalogue:** `https://hubbellcdn.com/ohwassets/HCE/Hawke/Literature/Product%20Brochures/gland_catalogue.pdf` — таймаут/ошибка соединения. Нужен официальный каталог Hawke Group II/Exd/Exe (латунь, никелированная латунь, 316, алюминий; метрическая резьба и NPT; ATEX/IECEx).
- **Hawke — карточки 501/423, 321, 711 (DirectIndustry):** `https://pdf.directindustry.com/pdf/hawke-international-uk/501-423-cable-glands/14024-302485.html`, `.../321/14024-625127.html`, `.../711/14024-625115.html` — HTTP 403. Нужны сертификаты/даташиты Baseefa06ATEX0056X, IECEx BAS 06.0013X, Baseefa06ATEX0059X, IECEx BAS 06.0016X и серии 711 (IP66/67/68).
- **Amphenol — Cable Glands and Cord Grips:** `https://www.mouser.com/datasheet/2/18/Cable%20Glands%20and%20Cord%20Grips-806485.pdf` — таймаут. Нужны серии EX-20…EX-75 (Exd/Exe, IP66/IP68, броня, барьерные вводы).
- **Eaton Crouse-Hinds CEAG — Main Power and Connectivity catalog:** `https://www.eaton.com/content/dam/eaton/support/crouse-hinds/ceag-general-documents-for-technical-support/crouse-hinds-ceag-main-power-and-connectivity-catalog.pdf` — HTTP 403. Нужны раздел Principles of Explosion-Protection и Ex-junction boxes.
- **Eaton — оболочки AboX Ex e, GboX Ex e, EJB Ex d, GHG7 Ex e:** страницы Eaton `abox-...`, `gbox-...`, `ejb-...`, `ceag-ghg7-...` — HTTP 403. Нужны даташиты/сертификаты (BVS 21 ATEX E 020 X, IECEx BVS 18.0065X, IECEx ETL 13.0040U, ITS08ATEX15797U; GHG791…).
- **Eaton Crouse-Hinds — нержавеющие оболочки Ex-Cell/N-TB/S-TB:** `https://www.eaton.com/content/dam/eaton/products/enclosures/crouse-hinds/literature/crouse-hinds-stainless-steel-enclosures-solutions-brochure.pdf` — HTTP 403.
- **ROSE Systemtechnik — Ex equipment:** PDF по ссылке `https://docs.rs-online.com/0cc9/A700000006607969.pdf` доступен, будет разобран отдельно.
- **Pflitsch — Ex cable glands:** HTML-страницы доступны, но это каталог без полных таблиц диаметров/артикулов; нужны PDF-каталоги LevelEx / blueglobe Ex eb/tb (IP66/68, −60…+130 °C, метрическая и NPT).
- **RUICHI, EKF, Fortisflex, DKC (кабельные вводы), Hermann:** каталоги не найдены в исходном списке; нужны официальные PDF с моделями, резьбой, диапазоном Ø кабеля, IP, Ex-маркировкой, температурой и сертификатами.

## Трубы, лотки, каналы

- **Официальный каталог ДКС:** в списке только техописание гибких двустенных труб (`om-ek.ru`) и две карточки товара на `xcom-shop.ru`; нужен официальный каталог `dkc.ru` с толщиной стенки, IP, температурой, стандартом и допустимой нагрузкой лотков/каналов.
- **DKC 70532 (X-Com 31/23,4 мм, IP55, −40…+90 °C):** `https://xcom-shop.ru/dkc_70532_338002.html` — это карточка дистрибьютора, не официальный паспорт; нужен официальный лист/паспорт.
- **DKC PA602329F2 (X-Com PA6, 28,5/22,6 мм, −40…+105 °C):** `https://xcom-shop.ru/dkc_pa602329f2_843005.html` — также карточка дистрибьютора.

## ГОСТ 839-2019 (неизолированные провода ВЛ)

- Таблицы А.1–А.2 (М и А) уже перенесены из полного текста на meganorm.ru.
- Для остальных марок нужны полные таблицы **А.3–А.8** (АН/АЖ/А1/А2; АС/АСца/АСКС/АСКП/АСК; термостойкие АТ1С/АТ2С/АТ3С/АТ4С; АСП/АТ1СП/АТ3СП; АСвп/А2Свп) — желательно официальный PDF ГОСТ 839-2019 с Изменением № 1 или выгрузка таблиц.
- **Точные допустимые токи для АЖ/АН:** в ГОСТ 839-2019 их нет; данные из `ElectroAssist_data_sources.docx` не подтверждают, что они есть в ПУЭ в явном виде. Нужны подтверждённые значения ПУЭ (таблица/пункт) или официальное указание изготовителя.

## Коаксиальные и оптические кабели

- **Таблица затухания RG/LMR (qsl.net, py5arp):** `https://www.qsl.net/py5arp/tecnica/coaxiais_caracteristicas.html` — HTTP 404. Нужна сводная таблица для RG-174, RG-58A/U, LMR-100A, LMR-200 и др. на 30…2400 МГц, дБ/100 футов (или аналогичная таблица с указанием источника).
- **Times Microwave LMR-300-75:** `https://www.mouser.com/datasheet/2/18/LMR-300-75-1842383.pdf` — Mouser вернул HTML-заглушку. Нужен datasheet с формулой расчёта затухания и графиком по частоте.
- **Pasternack PE3W08161:** `https://www.pasternack.com/images/productpdf/PE3W08161_KitBOM.pdf` — вместо PDF HTML. Нужны данные затухания на 30…5800 МГц (дБ/100 фт и дБ/100 м) и мощность.
- **Corning — PI-1468 ClearCurve OM2/OM3/OM4:** `https://www.corning.com/content/dam/corning/media/worldwide/coc/documents/Fiber/PI-1468-AEN.pdf` — HTTP 403. Нужны затухание 850/1300 нм ≤2,3/≤0,6 дБ/км и полоса пропускания.
- **Corning — 0097 OS2:** `https://www.corning.com/catalog/coc/documents/product-family-specifications/0097_NAFTA_AEN.pdf` — HTTP 403. Нужны 1310/1383/1550 нм: 0,4/0,4/0,3 дБ/км, радиус изгиба, растяжение.
- **Corning — 0034 OM1–OM4:** `https://www.corning.com/catalog/coc/documents/product-family-specifications/0034_NAFTA_AEN.pdf` — HTTP 403. Нужны 850/1300 нм, 12–48 волокон, радиусы изгиба, растяжение 1320/400 Н.
- **Belden — Fiber Properties 2022-11-24:** `https://catalog.belden.com//prodimgs/AllAssets-approved/std.lang.all/1-/24/Fiber%20Properties%202022-11-24.pdf` — таймаут. Нужны затухание и потери от изгиба для OS2 и MM.
- **CommScope O-CN (outside plant):** `https://www.commscope.com/product-type/cables/fiber-cables/outside-plant-cables/item760252025/` — HTTP 403. Нужны затухание, радиус изгиба 60 мм, растяжение 300/1000 Н.
- **Российские коаксиальные кабели РК 50/75 (ГОСТ/ТУ):** в списке не найдены; нужны каталоги производителей (Кабель Связь, Севкабель и др.) с Z₀, VF, C, затуханием.
- **Таблицы потерь соединителей и сварок Grade A/B/C и типовых бюджетов:** не найдены; нужны официальные таблицы (IEC 61300 / TIA-568 / даташиты производителей).

## MCB/MCCB, УЗО, УЗИП, предохранители

- **ABB — Coordination tables (SACE, общие; копия на Scribd):** `https://www.scribd.com/document/155084628/Coordination-Table` — платный/HTML. Нужны официальные таблицы селективности и back-up ABB SACE (или актуальный PDF).
- **ABB — S200 MCB (копия на Scribd):** `https://www.scribd.com/document/94547154/ABB-S200-Miniature-Circuit-Breakers` — платный/HTML. Нужны официальные данные S200 (Icn/Icu, кривые B/C/D/K/Z, артикулы).
- **ABB Furse ESP 240XXX:** `https://library.e.abb.com/public/5eff9a1077964aa0a42817be0aa414a6/ABB-Furse-ESP-240XXX-Series-Datasheet-FINAL-WEB-071021.pdf` — HTTP 403. Нужны Type 1: Iimp 25/50 кА, Up, Imax.
- **Phoenix Contact — Surge protection for power supplies / брошюра:** `https://www.phoenixcontact.com/en-fr/products/surge-protection/surge-protection-for-power-supplies` и `https://assets.phoenixcontact.com/file/20a4764b-fd68-4cbf-9132-57b3fc2ec503/media/original` — HTTP 503. Нужны Type 1+2/2/3, FLT-SEC и VAL-SPP, трёхступенчатая защита.
- **Eaton — Surge Protection catalog CA010001EN:** `https://www.eaton.com/content/dam/eaton/products/electrical-circuit-protection/circuit-breakers/spd-surge-protection/eaton-surge-protection-catalog-ca010001en-en-us.pdf` — HTTP 403. Нужны T1/T2/T3, Uc, схемы 3+1, артикулы.
- **Rockwell — Bulletin 4983 SPD:** `https://literature.rockwellautomation.com/idc/groups/literature/documents/pp/4983-pp001_-en-p.pdf` — HTTP 403. Нужны Uc, Imax, In, Up, UL 1449 VPR.
- **Mersen — NH aM 690 В (DS-LFBCA6-07):** `https://www.mouser.com/datasheet/2/1449/DS_NH_fuse_links_aM_690VAC_double_indicator_live_g-3597305.pdf` — HTML-заглушка. Нужен datasheet/зеркало (NH000–NH3 aM).
- **Mersen — International fuses (gG/aM цилиндрические, 8×31…22×58, 400/500/690 В, FR…):** `https://onlinecomponents.com/productfiles/mf-fz/45022995762567128advisor111-f-international-web.pdf` — HTTP 403. Нужен каталог/зеркало.
- **Siemens — Fuse Systems Configuration Manual 03/2021, Fuse systems LV 10 (04/2019), Fuse systems 10/2015:** ссылки `assets.new.siemens.com` доступны как PDF, но файлы большие/без Content-Length; будут проверены после скачивания.
- **MCCB (Tmax XT, Compact NSX и др.) и российские MCCB/УЗО/УЗИП:** в найденных ссылках практически отсутствуют; нужны официальные каталоги.

## Как присылать

Лучше всего — PDF/DOCX/XLSX или прямую ссылку на скачивание. Если документ платный/закрыт, подойдёт сохранённая таблица (CSV/XLSX) с указанием названия, редакции и страницы. После получения значения переносятся со статусом `transcribed` или `verified` и провенансом.
