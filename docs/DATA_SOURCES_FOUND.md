# Найденные источники данных (список пользователя, 18.12.2026)

Ссылки из документа `ElectroAssist_data_sources.docx` сохранены для последующей сверки и переноса значений в базу. В `src/` и клиентские данные URL не попадают; при переносе каждой таблице присваивается статус `transcribed` (перенесено из источника) или `verified` только после сверки с первоисточником.

Что уже использовано из этого списка (обновлено 18.12.2026):
- По зеркалам `ElectroAssist_Docs_Mirrors.docx`: КЭАЗ OptiStart MP и OptiStart K-F/K-AF (каталог catalogue-32t); Hawke 501/423 (12 размеров) и Semco C2K (13 размеров); Times Microwave LMR-300-75; Corning ClearCurve PI-1468 (OM2/OM3/OM4); ГОСТ 839-2019 таблицы А.3–А.8 (АН/АЖ/А1/А2, АС, АТ1С–АТ4С, АСП/АТ1СП/АТ3СП, АСвп/А2Свп); ГОСТ 11326 / таблица РК и таблица затухания QSL (для сверки и справочных аналогов).
- Дополнительно перенесены: ABB AF09…AF370 (19 контакторов), серии MCB Schneider Acti9 iC60 и ABB S200/S200M/S200P, 15 моделей УЗИП ABB OVR, Mersen NH aM 690 В (размеры 4/4a), примеры нагрузок УЗО Hager, вводы Amphenol EX-20 (18 размеров).
- Дополнительно перенесены: вводы Fortisflex MGM/PGM (42 исполнения), Ex-вводы PFLITSCH blueglobe (11 размеров) и LevelEx (14 размеров), Ex-оболочки ROSE IG (18 размеров), MCCB ABB Tmax XT1–T5 (29 сочетаний), УЗИП Phoenix Contact FLT-CP-PLUS (6 моделей).
- Дополнительно перенесены по `ElectroAssist_Catalogs_and_Mirrors.docx`: Eaton Ex-CELL (41 размер) и CEAG GHG 64 (11 размеров), Eaton SPD (2 модели), Rockwell Bulletin 4983 (18 моделей), Schneider ComPacT NSX/NSXm (серии в MCCB).
- EKF: использован XLSX прайс-лист от 18.12.2026 (18 серий MCB, 12 серий УЗО/АВДТ, 28 позиций УЗИП); CSV/XML-API и ETIM-атрибуты требуют отдельного разбора.
- RUICHI: использован XLSX прайс-лист 18.12.2026 (раздел «Кабельные вводы», 35 уникальных сочетаний резьба/диаметр/материал); PDF не дал текстового слоя, HTML-каталог доступен.
- Rockwell configurator API `/api/Product/4983-DD24/cutsheet` отдаёт HTML cut sheet, не JSON; использована брошюра 4983-br001.
- RUICHI PDF не дал текстового слоя, зеркало Calameo требует отдельной загрузки. Eaton SPD manual (Crescent) и Tekdok NSX отдали 403; использованы DigiKey CDN и RS CDN.
- ГОСТ 839-2019, Приложение А, таблицы А.1–А.2 — провода М (13 сечений) и А (21 сечение) добавлены в `src/vl-conductors-reference.js` (всего 78 записей с АС, АЖ/АН и ПС).
- Техническое описание ДКС «Гибкие двустенные гофрированные трубы» — 9 типоразмеров (D 50–200 мм) добавлены в `data/cable/db/cable_db.json` (`src_dkc_flex_double_wall_doc`).
- Остальные ссылки пока не переносились: значения нужно извлекать из полного документа и проверять по первоисточнику; копии у дистрибьюторов отмечены в списке как копии.

ElectroAssist: источники данных для пополнения базы
Репозиторий: https://github.com/Pavel-us/ElectroAssist
Ниже по каждому пункту запроса собраны найденные ссылки на каталоги, руководства и таблицы (поиск от 18.12.2026). Описание у каждой ссылки отражает только то, что видно в найденном фрагменте документа. Перед переносом в базу значения нужно сверить с самим документом и выставить статус transcribed или verified.
Часть ссылок ведёт на копии у дистрибьюторов (RS, Farnell, Mouser и др.); где найден производитель, он указан первым.

## Сводка
Пункт запроса
Статус
Комментарий

## ABB: координация, AF/AX
Найдено
Таблицы SOC (онлайн), каталоги MS116/MS132/MS165, AF, AX

## КЭАЗ: OptiStart K, TF, ПМ12, ПМЛ
Найдено частично
РЭ и каталоги есть; отдельных таблиц координации Type 1/2 не найдено
Schneider TeSys: LC1D/G, LRD/LR9
Найдено частично
Каталоги и digest; официальная глава A5 по координации

## Кабельные вводы Ex
Найдено частично
Hawke, Pflitsch, Amphenol; RUICHI, EKF, Fortisflex, Hermann не найдены

## Трубы и каналы
Найдено частично
ДКС: техописание гофротруб; официальный каталог dkc.ru не найден

## Ex-оболочки и маркировка
Найдено
Eaton Crouse-Hinds/CEAG, ROSE, общий каталог с разделом по принципам Ex
ГОСТ 839-2019
Найдено текст
Текст с Приложением А; точные Iдоп АЖ/АН не подтверждены

## Коаксиальные кабели
Найдено частично
Таблицы RG/LMR; РК 50/75 российских производителей не найдены

## Оптические кабели
Найдено частично
OS2/OM3–OM5 даташиты; таблиц Grade A/B/C нет

## MCB/MCCB, УЗО, УЗИП, предохранители
Найдено
Каталоги ABB, Schneider, Siemens, Mersen и др.

## 1. Двигатели, пускатели, координация

## ABB: координация и защита двигателя
- [ABB Low Voltage Tools: таблица координации ID 5902 — прямой пуск, 400 В AC, 50 кА, IEC Type 2, MS132–MS165, контакторы AF; выгрузка в PDF](https://www.lowvoltage-tools.abb.com/soc/Page/CoordinationTable.aspx?Id=5902)
- [ABB Low Voltage Tools: таблица координации ID 5295 — звезда-треугольник, 400 В, 50 кА, IEC Type 1](https://www.lowvoltage-tools.abb.com/soc/Page/CoordinationTable.aspx?Id=5295)
- [ABB: каталог Motor protection and control 2022 (стр. 49 в копии) — MS116/MS132/MS165, UL/CSA; ссылка на онлайн-инструмент SOC https://applications.it.abb.com/SOC/Motor](https://resources.ipd.com.au/Flipbook/Contactor/files/basic-html/page49.html)
- [ABB: техданные MS116/MS132 (2CDC131061B0201) — мощность при 400 В, диапазон уставки, артикулы 1SAM…, Icu](https://library.e.abb.com/public/327daa4744d343f08f66769fcb2dc719/2CDC131061B0201.pdf)
- [ABB: брошюра MS132 (2CDC131045B0203) — сравнение MS116/MS132/MS450/MS495/MS325](https://library.e.abb.com/public/463544f317704c96c1257bf100321571/2CDC131045B0203.pdf)
- [ABB: Addendum к short-form catalog (MS165) — таблицы выбора для DOL и реверсивных пускателей с MS165](https://library.e.abb.com/public/4d0864d833034753a1e7f1e20bf49e47/1SBC100202L0201_Addendum%20to%20short-form%20catalog%201SBC100195C0201_EN.pdf)
- [ABB: каталог контакторов AF (раздел 2, ABB US) — AF, AFC, AFS, 3- и 4-полюсные; версия для США](https://electrification.us.abb.com/catalog/controlcatalog/02_CC.pdf)
- [ABB: каталог контакторов AX — серия AX, Type 2 координация с защитой (издание для Бразилии)](https://library.e.abb.com/public/c213b3f7257541ca9942a47c154cde27/9AKK108468A1159_Catalog_AX_Brasil.pdf)
- [ABB: Contactor and overload relay guide 2022 — краткий гид по AF и тепловым реле](https://library.e.abb.com/public/1543b8e463a746f695a95bd331e7781f/1SAC200017M0002_B_contactor%20and%20Overload%20realy_guide_2022.pdf)
- [ABB: брошюра MSP (SOC tables) — описание таблиц SOC, совместимость с IE4](https://library.e.abb.com/public/ef05a28a516848568d1d31807bfe2903/2CDC003079B0201_C_MSP_brochure_singles.pdf)
- [ABB: IE3 FAQ по MMS — замечания по координации для двигателей IE3](https://library.e.abb.com/public/1bf80874553842bda424f992846597f6/1SFC133001L0201%20IE3%20FAQ_High_res%20MMS%20version.pdf)
Замечание. Страница new.abb.com/low-voltage/products/motor-protection не нужна: таблицы SOC доступны на lowvoltage-tools.abb.com. Для 500/690 В нужно отдельно искать таблицы с соответствующим напряжением в том же инструменте.

## КЭАЗ: пускатели и тепловые реле
- [КЭАЗ: РЭ контакторов OptiStart K (ГЖИК.641200.282РЭ) — структура обозначения, исполнения F, FD, FK, FLA и др.](https://files.keaz.ru/f/37428/re-kontaktori-optistart-k-gjik-641200.282re.pdf?1711344877)
- [КЭАЗ: каталог OptiStart (catalogue-32t) — OptiStart MP, K до 1600 А, TF до 420 А; Ie AC-3 от 6 до 630 А, катушки AC/DC/AC-DC](https://files.keaz.ru/f/120/catalogue-32t-1.pdf?1727420363)
- [КЭАЗ: каталог Optima (англ.) — OptiStart K, TF, а также OptiStart E LC1E до 630 А и LRE до 93 А](https://files.keaz.ru/f/13118/catalog-optima-en.pdf)
- [КЭАЗ: РЭ мини-контакторов OptiStart K (ГЖИК.641200.284РЭ) — серии M, MC, MCR, MCP](https://files.keaz.ru/f/37260/re-mini-kontaktori-optistart-k-gjik-641200.284re.pdf?1679990012)
- [КЭАЗ: РЭ реле перегрузки OptiStart TF (ГЖИК.641200.286РЭ) — исполнения U/E/M, сброс, чувствительность к обрыву фазы, применение с контакторами K](https://files.keaz.ru/f/37263/re-rele-peregruzki-optistart-tf-gjik-641200.286re.pdf)
- [КЭАЗ: РЭ тепловых реле OptiStart TU — типоисполнения 12/16, 3/32, 3/42, 3/74, 85, 180, 320, 800](https://files.keaz.ru/f/8430/rukovodstvo-po-ekspluatacii-teplovih-rele-peregruzki-optistart-tu-gjik641200.145re.pdf?1629805736)
- [КЭАЗ: РЭ тепловых реле OptiStart E LRE — реле на токи 32 и 93 А с диапазонами уставки](https://files.keaz.ru/f/35126/re-optistart-e-lre-gjik-647316.003re.pdf)
- [КЭАЗ: каталог пускателей ПМ12 — токи 10, 25, 40, 63, 100 А; мощность AC-3 при 380 В 5,5–45 кВт; обозначение серии](https://files.keaz.ru/f/9421/katalog-pm12-puskateli.pdf?1612859462)
- [КЭАЗ: РЭ контакторов ПМ12 на 10, 16, 25 А — типоисполнения, реверсивные варианты, степень защиты IP00/IP20](https://files.keaz.ru/f/20894/re-kontaktori-pm12-gjik-644136.002re.pdf)
- [КЭАЗ: РЭ контакторов ПМЛ — величины 1–7, токи от 12 до 330 А](https://files.keaz.ru/f/20893/re-kontaktori-pml-gjik-644136.001re.pdf?1711371542)
- [КЭАЗ: паспорт контакторов ПМЛ на 10–32 А — Ie по категории AC-3 при 220, 380, 660 В](https://files.keaz.ru/f/11500/pasport-kontaktorov-elektromagnitnih-serii-pml-na-nominalnie-toki-10-16-25-i-32a-gjik-644136.001ps.pdf)
- [КЭАЗ: РЭ пускателей ПМЛ в оболочке — исполнение в оболочке](https://files.keaz.ru/f/8489/rukovodstvo-po-ekspluatacii-puskateley-elektromagnitnih-serii-pml-gjik-645111.001re.pdf)
- [КЭАЗ: РЭ автоматов защиты двигателя OptiStart P — обозначение моделей и допустимых аксессуаров](https://files.keaz.ru/f/69452/optistart-p-re.pdf)
Не найдено. Отдельных таблиц координации Type 1/2 «контактор + реле + MPCB» у КЭАЗ в найденных документах нет. Стоит открыть каталог catalogue-32t целиком (раздел OptiStart MP) и запросить таблицы у производителя.

## Schneider Electric TeSys
- [Schneider: глава A5 «Coordination and standards» (Digicat, 06.2022) — таблицы координации автомат + контактор, принципы проектирования](https://www.se.com/in/en/download/document/A5-Complementary_tec_info_P_EN)
- [Schneider: TeSys Catalogue 2015/2016 (RS) — контакторы, тепловые реле, автоматы защиты двигателя](https://docs.rs-online.com/db39/0900766b814a39b2.pdf)
- [Schneider: TeSys Digest (RS) — LC1D, LC1G (Giga), реле LRD/LR9, версия для Северной Америки](https://assets.rs-online.com/image/upload/v1678571022/MKT/LP/Suppliers/schneider/tesys-deca/TeSys-Digest.pdf)
- [Schneider: Motor control and protection (998-20127863) — LRD, LR9D, LR9F, совместимость с контакторами](https://download.schneider-electric.com/doc/998-20127863_GMA-US/998-20127863_GMA-US.pdf)
- [Schneider: тепловые реле model d и LR9-D (RS) — LR9-D для LC1-D115 и D150, классы расцепления](https://nonprod.docs.rs-online.com/88be/0900766b8140b5e3.pdf)
- [Schneider: TeSys для силового управления и защиты (Farnell) — стартеры до 65 А, LC1D 40/50/65, LRD3](https://www.farnell.com/datasheets/43713.pdf)
Замечание. Ваш PDF IND2018T2CV1 разбирать не требуется, если хватит главы A5 и главы B11 каталога 2022 (Overload relays); прямой ссылки на B11 в поиске не получено.

## 2. IP/Ex и кабельные вводы

## Кабельные вводы (cable_gland_select)
- [Hawke: Cable Gland Catalogue — Group II, Exd/Exe, материалы (латунь, никелированная латунь, 316, алюминий), резьба метрическая и NPT, ATEX/IECEx](https://hubbellcdn.com/ohwassets/HCE/Hawke/Literature/Product Brochures/gland_catalogue.pdf)
- [Hawke 501/423 (DirectIndustry) — Exd/Exe, сертификаты Baseefa06ATEX0056X и IECEx BAS 06.0013X](https://pdf.directindustry.com/pdf/hawke-international-uk/501-423-cable-glands/14024-302485.html)
- [Hawke 321 (DirectIndustry) — Exe IIC Gb, Ext IIIC Db, сертификаты Baseefa06ATEX0059X и IECEx BAS 06.0016X](https://pdf.directindustry.com/pdf/hawke-international-uk/321/14024-625127.html)
- [Hawke: North American series 711 (DirectIndustry) — IP66/67/68, температура -60…+80 °C (ATEX/IECEx)](https://pdf.directindustry.com/pdf/hawke-international-uk/711/14024-625115.html)
- [Pflitsch: Ex cable glands — LevelEx (Ex db/eb/ta), blueglobe Ex eb/tb; IP66/IP68; температура до -60…+130 °C; метрическая и NPT](https://www.pflitsch.de/en/cable-gland/ex-cable-gland/)
- [Pflitsch: Ex cable glands, стр. 2 — blueglobe Ex eb/tb, PC HT Ex e; IP66/IP68 до 15 бар](https://www.pflitsch.de/en/cable-gland/ex-cable-gland/page/2/)
- [Amphenol: Cable Glands and Cord Grips (Mouser) — серии EX-20…EX-75, Exd/Exe, IP66/IP68, броня, барьерные вводы](https://www.mouser.com/datasheet/2/18/Cable Glands and Cord Grips-806485.pdf)
- [Cable glands and accessories 2026 (Semco Maritime) — сводный каталог, включая серию C2K Ex eb с сертификатами CML и IECEx](https://components.semcomaritime.com/wp-content/uploads/Cable_glands-_and_accessories_2026.pdf)
Не найдено. Каталоги RUICHI, EKF, Fortisflex, DKC и Hermann по запросам не получены; их нужно искать на сайтах производителей отдельно. Для каждой модели из базы (38 штук, статус provisional) требуется поиск по артикулу.

## Трубы и каналы (conduitfill)
- [ДКС: гибкие двустенные гофрированные трубы (PDF) — ПНД/ПВД, IP44/55/67, монтаж от -25 до +90 °C, эксплуатация от -55 до +90 °C; пары диаметров, например 50/41,5 и 63/51,5 мм; ТУ 2248-015-47022248-2006](https://om-ek.ru/_files/etm/TechDesc/9440e7e9df6178d27b355be9072e4b5b.pdf)
- [DKC 70532 (X-Com) — тяжёлая гофротруба ПНД: 31/23,4 мм, IP55, -40…+90 °C (страница магазина)](https://xcom-shop.ru/dkc_70532_338002.html)
- [DKC PA602329F2 (X-Com) — полиамид PA6: 28,5/22,6 мм, -40…+105 °C (страница магазина)](https://xcom-shop.ru/dkc_pa602329f2_843005.html)
Замечание. Это данные дистрибьютора. Для статуса verified нужен официальный каталог dkc.ru с толщиной стенки и стандартом; лотки и кабельные каналы с допустимой нагрузкой в поиске не найдены.

## Ex-оболочки и справочник по маркировке
- [Eaton Crouse-Hinds CEAG: Main Power and Connectivity catalog — есть вводный раздел Principles of Explosion-Protection и раздел Ex-junction boxes](https://www.eaton.com/content/dam/eaton/support/crouse-hinds/ceag-general-documents-for-technical-support/crouse-hinds-ceag-main-power-and-connectivity-catalog.pdf)
- [Eaton: AboX Ex e (алюминий) — Ex eb IIC T6/T5/T4 Gb; Ex tb IIIC; IP66; сертификат BVS 21 ATEX E 020 X](https://www.eaton.com/ph/en-us/catalog/enclosures/abox-iec-ex-e-explosion-protected-aluminum-terminal-enclosures.html)
- [Eaton: GboX Ex e (GRP) — Ex eb IIC Gb; Ex tb IIIC Db; IP66; сертификаты IECEx BVS 18.0065X](https://www.eaton.com/ph/en-us/catalog/enclosures/gbox-iec-ex-e-explosion-protected-nonmetallic-terminal-enclosure.html)
- [Eaton: EJB Ex d — Ex d IIB+H2 T6, IP66; сертификаты IECEx ETL 13.0040U и ITS08ATEX15797U](https://www.eaton.com/se/sv-se/catalog/enclosures/ejb-explosionproof-enclosures.html)
- [Eaton: GHG7 Ex e — модели 721/745/746, T4/T5/T6, IP66/IP54, артикулы GHG791…](https://images.eaton.com/es/es-es/catalog/enclosures/ceag-ghg7-ex-e-non-metallic-junction-and-terminal-boxes.html)
- [Eaton Crouse-Hinds: нержавеющие оболочки — Ex-Cell/N-TB/S-TB, 2G Ex eb IIC Gb, IP66](https://www.eaton.com/content/dam/eaton/products/enclosures/crouse-hinds/literature/crouse-hinds-stainless-steel-enclosures-solutions-brochure.pdf)
- [ROSE Systemtechnik: Ex equipment — коробки Ex eb/ia, оболочки Ex db IIB/IIC, материалы](https://docs.rs-online.com/0cc9/A700000006607969.pdf)

## 3. Неизолированные провода ВЛ
- [ГОСТ 839-2019 (текст, изм. 1, с поправками) — prg.kz — оглавление включает Приложение А (обязательное) «Расчётные параметры проводов» и Приложения Б–Д](https://prg.kz/m/amp/document/37640388)
- [ГОСТ 839-2019 — meganorm.ru — текст с отметкой о введении в действие с 01.05.2020 (приказ Росстандарта № 1285-ст)](https://meganorm.ru/mega_doc/norm/gost_gosudarstvennyj-standart/0/gost_839-2019_mezhgosudarstvennyy_standart_provoda.html)
- [ГОСТ 839-2019 — страница документа и приложения — изменение № 1 и поправки; данные актуализированы 01.06.2026](https://meganorm.ru/Index/73/73055.htm)
- [ГОСТ 839-2019 — Stroyinf (с поправками) — поправки, вводимые с 15.03.2021, 15.05.2024 и 13.05.2025](https://files.stroyinf.ru/Index/73/73055.htm)
- [Изменение № 1 к ГОСТ 839-2019 — принято протоколом МГС № 166-П от 19.10.2023](https://meganorm.ru/mega_doc/norm/prikaz/13/izmenenie_N_1_gost_839-2019_provoda_neizolirovannye_dlya.html)
- [NormaCS: ГОСТ 839-2019 — статус и сведения о регистрации](https://www.normacs.info/ntds/11409)
Не подтверждено. Конкретные таблицы А.1–А.8 по маркам А, М, АС и т. п. в найденных фрагментах не просматривались: их нужно взять из полного текста по ссылкам выше. Точные значения Iдоп для АЖ/АН в самом ГОСТ не заявлены (в оглавлении нет раздела токовых нагрузок); их источником обычно служит ПУЭ, но это нужно проверить по самому документу.

## 4. Коаксиальные и оптические кабели

## Коаксиальные (RG, LMR, РК)
- [Таблица затухания RG/LMR на 30…2400 МГц (qsl.net, py5arp) — RG-174, RG-58A/U, LMR-100A, LMR-200 и др.; сводная таблица дБ/100 футов](https://www.qsl.net/py5arp/tecnica/coaxiais_caracteristicas.html)
- [Таблица flexible coax RG (sharif.ir) — Z₀, затухание на 1/10/100/1000 МГц, VF, ёмкость, напряжение](https://sharif.ir/~aborji/25762/files/coaxial%20cable%20data.pdf)
- [Electronics Notes: RG/UR coax data — Z₀, диаметр, VF, затухание на 100 и 1000 МГц](https://www.electronics-notes.com/articles/antennas-propagation/rf-feeders-transmission-lines/coaxial-cable-data-parameters-rg-ur-types.php)
- [Belden и RG: Coax Data (qsl.net) — Belden 9880, 8240, 8267: Z₀, 100/400/1000 МГц, диаметр, VF](https://www.qsl.net/n3sme/coax.html)
- [Times Microwave LMR-300-75 (Mouser) — формула расчёта затухания и график по частоте](https://www.mouser.com/datasheet/2/18/LMR-300-75-1842383.pdf)
- [Prysmian/General Cable CAROL: Coax catalog — RG-6, RG-8 и др.: ёмкость, VF, затухание, артикулы](https://na.prysmian.com/sites/na.prysmian.com/files/2024-09/ELE-0001-H-0924_CAROL_Coax_web.pdf)
- [Inverto RG-6 CCS — 75 Ом: затухание на 5…3000 МГц (включая 2400 МГц), артикулы](https://www.inverto.tv/download/file/5cc0507a5ee2f-1556107386.pdf)
- [Pasternack PE3W08161 — затухание на 30…5800 МГц (дБ/100 фт и дБ/100 м), мощность](https://www.pasternack.com/images/productpdf/PE3W08161_KitBOM.pdf)
Не найдено. Российские марки РК 50/75 (ГОСТ/ТУ) в поиске не встретились; нужен отдельный запрос по производителям (например, Кабель Связь, Севкабель и др.).

## Оптические кабели
- [Corning: PI-1468 ClearCurve OM2/OM3/OM4 — затухание на 850 и 1300 нм ≤2,3 и ≤0,6 дБ/км; полоса пропускания](https://www.corning.com/content/dam/corning/media/worldwide/coc/documents/Fiber/PI-1468-AEN.pdf)
- [Corning: семейство кабелей 0097 (OS2) — 1310/1383/1550 нм: 0,4/0,4/0,3 дБ/км макс.; растяжение и радиус изгиба](https://www.corning.com/catalog/coc/documents/product-family-specifications/0097_NAFTA_AEN.pdf)
- [Corning: семейство кабелей 0034 (OM1–OM4) — 850/1300 нм, число волокон 12–48, радиусы изгиба, растяжение 1320/400 Н](https://www.corning.com/catalog/coc/documents/product-family-specifications/0034_NAFTA_AEN.pdf)
- [Prysmian: BendBright OM5 — затухание на 850/953/1300 нм, макроизгиб](https://www.prysmian.com/sites/www.prysmian.com/files/media/products/Prysmian-BendBright-OM5-Datasheet.pdf)
- [Prysmian: 50 µm BendBright MMF — затухание и потери при изгибе](https://www.prysmian.com/sites/www.prysmian.com/files/media/products/Prysmian-50um-BendBright-MMF-500-um-Datasheet.pdf)
- [Molex AFOIZ006OM4 — OM1–OM4 и OS2: затухание на 850/1300/1310/1550 нм, полоса](https://cdn.shopify.com/s/files/1/0733/3622/6098/files/Molex_AFOIZ006OM4_Datasheet.pdf)
- [Belden: Fiber Properties 2022-11-24 — затухание и потери от изгиба для OS2 и MM](https://catalog.belden.com//prodimgs/AllAssets-approved/std.lang.all/1-/24/Fiber Properties 2022-11-24.pdf)
- [Leviton: ADVENTUM 12–96F — OS2, OM3–OM5: затухание, статический и динамический радиус изгиба](https://devpreview.leviton.com/content/dam/leviton/network-solutions/product_documents/product_specification/Leviton-Spec-ADVENTUM-12-96F-B2ca-Cable.pdf)
- [CommScope O-CN — OSP-кабель: затухание, радиус изгиба 60 мм, растяжение 300/1000 Н](https://www.commscope.com/product-type/cables/fiber-cables/outside-plant-cables/item760252025/)
- [FS: Fiber patch cables datasheet — OS2/OM1–OM5, дальности для Ethernet; вносимые потери коннекторов](https://resource.fs.com/mall/resource/fiber-patch-cables-datasheets.pdf)
Не найдено. Таблиц потерь коннекторов и сварок по Grade A/B/C и типовых бюджетов в результатах нет. Значения вносимых потерь (например, ≤0,3–0,35 дБ) есть только в патч-корд даташитах FS.

## 5. Аппараты защиты

## MCB/MCCB
- [ABB: System pro M compact, каталог 2014 — весь модульный ряд ABB](https://library.e.abb.com/public/6db6e1dfafef4787ab043d79c4c79e10/Catalogo%20System%20ProM%20(2014).pdf)
- [ABB: S200, коротко (Modular DIN components) — S200 M-B 10 кА и др., S800, F200, DDA200 (с артикулами)](https://library.e.abb.com/public/e1feaf53e4b99c8ac1257e36003719a4/Modular%20DIN%20Comps%20MCB%20RCB%20Meters%20Surge%209AKK106354A1400.pdf)
- [ABB: Coordination tables (compact) — каскадирование MCCB и MCB; S200, S200M, S200P, S280, S290, S500](https://library.e.abb.com/public/507f908158d750d5c1257ce7002d54b2/CoordinationTablescompacten.pdf)
- [ABB: S800 high performance MCB — S800S/N/C/B/U, кривые B, C, D, K, Z (копия у Vertiv)](https://www.vertiv.com/4a0ecb/globalassets/documents/documentos_bzab34815_029ri-ns732lbr/1301-nfsb-abb-80a-reva_275141_0.pdf)
- [ABB: Coordination tables (SACE, общие) — ABB SACE: селективность и back-up (копия на Scribd, 2008)](https://www.scribd.com/document/155084628/Coordination-Table)
- [Schneider: Multi9 catalogue (C60N/H/L) — кривые B, C, D, Z, артикулы M9F…, ширина в модулях по 9 мм](https://iportal2.schneider-electric.com/Contents/docs/MULTI%209%20_CATALOGUE.PDF)
- [Schneider: Acti9 iC60 (Scribd) — iC60N/H/L, кривые B/C/D/K/Z, номиналы 0,5–63 А](https://www.scribd.com/doc/168768549/Acti9-ic60-Catalogue-pdf)
- [ABB: S200 MCB (Scribd) — отдельные значения I/Ie для кривых B, C, D, K, Z](https://www.scribd.com/document/94547154/ABB-S200-Miniature-Circuit-Breakers)
Замечание. MCCB в найденном практически отсутствуют, кроме общих таблиц координации ABB; нужен отдельный поиск (Tmax XT, Compact NSX и т. п.).

## УЗО
- [ABB: Residual current devices catalog 2024 — типы AC/A/F/B, F200](https://library.e.abb.com/public/73619413f12243308aab73cb115d5690/B_ELSB_Cat_2024_02_Residual%20current%20devices.pdf)
- [ABB: B02 RCDs (Electrical installation solutions) — чувствительность IΔn, области применения](https://library.e.abb.com/public/d7be3947eede4bfe9ee7b0d6bf0b9d4d/9AKK108468A3912_en_9AKK108468A3912_B02_E_B02%20Electrical%20installation%20solutions%20for%20buildings%20part%20B02%20RCDs%20_EN_%20%28PDF%29.pdf)
- [ABB: FAQ RCCB — отличия типов AC, A, A-APR, F, B; селективность](https://library.e.abb.com/public/8d7aeb25c10b4a839c43878fa9718de4/FAQ_RCCBs.pdf)
- [ABB: схемы форм тока для типов AC/A/F/B/B+ (2CDC423006B0101) — токи срабатывания и времена отключения по типам (немецкий)](https://library.e.abb.com/public/aaf06975d9a7d2f3c1257d9e00422af6/2CDC423006B0101.pdf)
- [Hager: RCD Selection — выбор типа УЗО по нагрузке](https://assets.hager.com/step-content/P/HA_79103159/Document/std.lang.all/RCD%20Selection.pdf)

## УЗИП
- [ABB: OVR main catalogue (System pro M compact, 2011) — Type 1, 1+2, 2; определения Uc, In, Imax, Iimp; OVR PLUS, PV](https://library.e.abb.com/public/d614bdefa272767ac125784c005b65e8/1TXH000083C0201_ABB%20OVR%20%20RANGE%20SYSTEM%20proM_2011.pdf)
- [ABB: серия QS (Type 1+2, 2, 2+3) — 275/350/440/600 В, Up от 1100 В](https://library.e.abb.com/public/1335bf2239c34608a2d464035305ec56/1TXH000351E0202_New%20Surge%20Protective%20Devices%20QS%20technology.pdf)
- [ABB Furse ESP 240XXX — Type 1: Iimp 25/50 кА, Up, Imax](https://library.e.abb.com/public/5eff9a1077964aa0a42817be0aa414a6/ABB-Furse-ESP-240XXX-Series-Datasheet-FINAL-WEB-071021.pdf)
- [Phoenix Contact: Surge protection for power supplies — Type 1+2, 2, 3; FLT-SEC и VAL-SPP](https://www.phoenixcontact.com/en-fr/products/surge-protection/surge-protection-for-power-supplies)
- [Phoenix Contact: брошюра Surge protection — принцип трёхступенчатой защиты](https://assets.phoenixcontact.com/file/20a4764b-fd68-4cbf-9132-57b3fc2ec503/media/original)
- [Eaton: Surge Protection catalog CA010001EN — T1/T2/T3, Uc, схемы 3+1, артикулы](https://www.eaton.com/content/dam/eaton/products/electrical-circuit-protection/circuit-breakers/spd-surge-protection/eaton-surge-protection-catalog-ca010001en-en-us.pdf)
- [Rockwell: Bulletin 4983 SPD — Uc, Imax, In, Up, UL 1449 VPR, УЗИП для линий передачи данных](https://literature.rockwellautomation.com/idc/groups/literature/documents/pp/4983-pp001_-en-p.pdf)

## Предохранители
- [Siemens SENTRON: Fuse Systems Configuration Manual 03/2021 — цилиндрические, Class CC, 3NA LV HRC](https://assets.new.siemens.com/siemens/assets/api/uuid:1ea0ccd9-f82f-424f-b839-06e06bbc39e0/manual-de-operacao-em-ingles-versao-03-2021-.pdf)
- [Siemens: Fuse systems LV 10 (04/2019) — NEOZED, DIAZED, цилиндрические, 3NA/3ND](https://assets.new.siemens.com/siemens/assets/api/uuid:8d001e22-a937-4776-a6a6-65edb81da21e/sulakeluettelo.pdf)
- [Siemens: Fuse systems 10/2015 — цилиндрические 10×38, 14×51, 22×58; LV HRC от 2 до 1250 А](https://assets.new.siemens.com/siemens/assets/api/uuid:3b51307e-e74a-4426-945e-3363e98d8d46/manual-de-operacao-fusiveis-2015-10-en.pdf)
- [Mersen: NH gG 500 В, двойной индикатор (типоразмеры 000–3) — даташиты, сертификаты CB, DNV, VDE](https://us.mersen.com/en/products/nh-fuse-links-gg-500VAC-double-indicator-live-gripping-lugs-size-000-00-0-1-2-3)
- [Mersen: NH aM 690 В (DS-LFBCA6-07) — NH000–NH3 aM](https://www.mouser.com/datasheet/2/1449/DS_NH_fuse_links_aM_690VAC_double_indicator_live_g-3597305.pdf)
- [Mersen: International fuses (gl-gG, aM цилиндрические) — 8×31…22×58, 400/500/690 В, артикулы FR…](https://onlinecomponents.com/productfiles/mf-fz/45022995762567128advisor111-f-international-web.pdf)
- [Socomec: Industrial fuses 2018 (RS) — gG и aM от 0,16 до 1250 А, NFC и DIN](https://docs.rs-online.com/d6b2/A700000007852676.pdf)
- [SIBA: NH fuses (Farnell) — NH000–NH4, класс aM для защиты двигателей](https://www.farnell.com/datasheets/310922.pdf)

## Что остаётся неподтверждённым
Таблицы координации Type 1/2 КЭАЗ для связок с контактором и MPCB.
Каталоги RUICHI, EKF, Fortisflex, Hermann по кабельным вводам и официальный каталог ДКС по трубам и лоткам.
Точные значения таблиц А.1–А.8 ГОСТ 839-2019 и допустимых токов АЖ/АН по ПУЭ.
Российские коаксиальные кабели РК 50/75 и таблицы потерь соединителей и сварок Grade A/B/C.
MCCB, УЗО и УЗИП российских производителей, а также ABB/КЭАЗ для 500/690 В.



## 6. Трансформаторы (пакет `для проекта/трансформаторы`)

Пакет `ElectroAssist Transformer Database v1.0.0` (2026-12-18) перенесён в `data/transformers/transformer_db.json`:
- 385 подтверждённых изделий из 13 PDF-каталогов (meganorm.ru — зеркало нормативки, СЗТТ, ЭНЕТЕХ, Электрощит Самара, МЭТЗ им. В.И. Козлова, ЭНЕТРА, Тольяттинский трансформатор, Алтайский трансформаторный завод, Уралэлектроаппарат, Лидер-Энерго, ТД Трансформатор);
- 8 фактов по семействам (Siemens Energy GEAFOL, Schneider Electric Trihal/Trihal Connected, Hitachi Energy RESIBLOC и портфели, ABB UMC CT);
- 617 серий / 17 140 моделей-кандидатов с типовыми параметрами (`reference_only`) у 98 брендов;
- 21 источник. Ссылки на источники хранятся в JSON и документации, в `src/` не передаются.
Ошибочно привязанные ВЭМЗ и НИИПТ исключены согласно `brand_corrections` исходного пакета. Следующий пакет — `для проекта/чрп` (319 брендов, 26 категорий, 2 597 серий, 9 215 обозначений) — ждёт таблицу с параметрами ЧРП.


## 7. Релиз базы аппаратов защиты v3.2.0 (`для проекта/чрп/release`)

Из релиза `ElectroAssist_Protection_Devices_Database_v3.2.0.json` перенесён раздел `variable_frequency_drives`:
- 33 расчётные строки тока/мощности/напряжения (220/380/400/690 В), cos φ и КПД — инженерные допущения;
- 113 подтверждённых позиций каталога ЧРП (Siemens G120C 42, Delta C2000 Plus 67, Dastech D12-S2 4) с `source_key`, датой и выдержкой; 8 семейств (5 без позиционных таблиц — `requires_verification`), 3 источника, 5 правил выбора и 4 правила дерейтинга.
Остальные разделы релиза не заменяли нашу базу: в ней сохранены 227 строк MPCB, 74 модели контакторов, серии MCB/RCD/УЗИП EKF и другие ранее перенесённые данные. Открытые пробелы G-20 (ABB, Schneider, Eaton, IEK, EKF по ЧРП) остаются.


## 8. Полный архив v3.3.0 (`для проекта/чрп/ElectroAssist_full_archive/full`)

Релиз v3.3.0 закрывает G-20: каталог ЧРП заполнен полностью — **324 подтверждённые позиции из 8 источников и 8 семейств** (ABB ACS580-01 48, Schneider ATV320 19, Siemens G120C 42, Eaton PowerXL DG1 40, IEK CONTROL 85, EKF PROxima Vector VT100 19, Delta C2000 Plus 67, Dastech D12-S2 4). У всех строк `verified`, `source_key`, дата 18.12.2026 и выдержка; 205 новых строк по пяти семействам (ABB, Schneider, Eaton, IEK, EKF). Раздел `variable_frequency_drives` в нашей базе заменён на версию v3.3.0; остальные разделы нашей базы сохранены без изменений. В архиве также есть история баз v2.6.0…v3.3.0, патчи, реестры пробелов и исходники проекта (без .git).


## 9. Релиз v3.7.0 (`release`) — перенос в нашу базу

Релиз v3.7.0 использован как источник данных, наша схема сохранена (скрипт `data/protection-devices/import_v3_7_0.py`):
- `vfd_peripherals`: 167 строк (86 тормозных резисторов + 81 дроссель/фильтр), 8 источников, 5 недоступных PDF; API даёт 201 карточку;
- `gap_closure`: 10 закрытых пробелов (43 уникальные строки сводных таблиц);
- MPCB: 15 GV2ME с Icu 400 В; координация: 106 комбинаций ABB UMC22-FBP;
- справочники: NH gG/aM и цилиндрические вставки, 5 серий RCBO, 3 серии ACB, 3 многополюсных УЗИП, дополнительные серии тепловых реле (TF140DU-125 помечен как несуществующий).
Открытые пробелы релиза: 0. G-21 закрыт на уровне доступности источников (данные периферии по VEDA/INSTART FCI/ОВЕН ПЧВ4/Ридан/Веспер/Systeme/IEK/ЭРАСИБ/ЭСТО не вводились).
