/* Справочник IP и Ex (ГОСТ 14254-2015 / IEC 60529, ГОСТ 31610.0-2019 / IEC 60079-0, ТР ТС 012/2011).
 * Данные перенесены из справочника проекта; внешние ссылки не входят. */
(function(root){
  const DATA = {
  "schema_version": "1.0",
  "source": "IP_Ex_ElectroAssist_Reference",
  "standards": [
    "ГОСТ 14254-2015 (IEC 60529)",
    "ГОСТ 31610.0-2019 (IEC 60079-0)",
    "ТР ТС 012/2011"
  ],
  "ip_first": [
    {
      "code": 0,
      "people": "Нет специальной защиты",
      "solids": "Нет специальной защиты"
    },
    {
      "code": 1,
      "people": "Тыльной стороной руки (сфера Ø 50 мм)",
      "solids": "Внешние твёрдые предметы Ø ≥ 50 мм"
    },
    {
      "code": 2,
      "people": "Пальцем (испытательный палец Ø 12 мм, L = 80 мм)",
      "solids": "Внешние твёрдые предметы Ø ≥ 12,5 мм"
    },
    {
      "code": 3,
      "people": "Инструментом (испытательный стержень Ø 2,5 мм)",
      "solids": "Внешние твёрдые предметы Ø ≥ 2,5 мм"
    },
    {
      "code": 4,
      "people": "Проволокой (испытательная проволока Ø 1,0 мм)",
      "solids": "Внешние твёрдые предметы Ø ≥ 1,0 мм"
    },
    {
      "code": 5,
      "people": "Проволокой (испытательная проволока Ø 1,0 мм)",
      "solids": "Пылезащищённое (пыль не нарушает нормальную работу)"
    },
    {
      "code": 6,
      "people": "Проволокой (испытательная проволока Ø 1,0 мм)",
      "solids": "Пыленепроницаемое (полная защита от проникновения пыли)"
    }
  ],
  "ip_second": [
    {
      "code": "0",
      "condition": "Нет защиты",
      "test": "Испытания не проводятся"
    },
    {
      "code": "1",
      "condition": "Вертикально падающие капли",
      "test": "Интенсивность 1 мм/мин, длительность 10 мин"
    },
    {
      "code": "2",
      "condition": "Капли при наклоне оболочки до 15°",
      "test": "Интенсивность 3 мм/мин, 4 положения по 2,5 мин"
    },
    {
      "code": "3",
      "condition": "Дождь под углом до 60° от вертикали",
      "test": "Расход 0,07 л/мин на форсунку, не менее 5–10 мин"
    },
    {
      "code": "4",
      "condition": "Сплошное обрызгивание со всех направлений",
      "test": "Расход 10 л/мин, длительность не менее 5 мин"
    },
    {
      "code": "5",
      "condition": "Водяные струи с любого направления",
      "test": "Сопло Ø 6,3 мм, расход 12,5 л/мин, дистанция 2,5–3 м"
    },
    {
      "code": "6",
      "condition": "Сильные водяные струи / морские волны",
      "test": "Сопло Ø 12,5 мм, расход 100 л/мин, дистанция 2,5–3 м"
    },
    {
      "code": "7",
      "condition": "Кратковременное погружение в воду",
      "test": "Глубина до 1 м (по нижней точке), длительность 30 мин"
    },
    {
      "code": "8",
      "condition": "Длительное погружение в воду",
      "test": "Глубина > 1 м и время по согласованию с изготовителем"
    },
    {
      "code": "9 / 9K",
      "condition": "Мойка под высоким давлением и температурой",
      "test": "Температура 80 ± 5 °C, давление 8–10 МПа, 14–16 л/мин"
    }
  ],
  "ex_levels": [
    {
      "level": "Особовзрывобезопасный",
      "epl": "Ma / Ga / Da",
      "code_ru": "РО / 0Ex",
      "media": "Шахты / Газ / Пыль",
      "zones": "Зона 0 (газ), Зона 20 (пыль)"
    },
    {
      "level": "Взрывобезопасный",
      "epl": "Mb / Gb / Db",
      "code_ru": "РВ / 1Ex",
      "media": "Шахты / Газ / Пыль",
      "zones": "Зоны 1, 2 (газ); Зоны 21, 22 (пыль)"
    },
    {
      "level": "Повышенной надёжности",
      "epl": "Mc / Gc / Dc",
      "code_ru": "РП / 2Ex",
      "media": "Шахты / Газ / Пыль",
      "zones": "Зона 2 (газ), Зона 22 (пыль)"
    }
  ],
  "ex_protection": [
    {
      "code": "d (da, db, dc)",
      "name": "Взрывонепроницаемая оболочка",
      "principle": "Выдерживает внутренний взрыв и исключает передачу пламени наружу (газ, зоны 1, 2)."
    },
    {
      "code": "e (eb, ec)",
      "name": "Повышенная защита вида «e»",
      "principle": "Дополнительные меры против дуг, искр и опасного нагрева (клеммники, двигатели)."
    },
    {
      "code": "i (ia, ib, ic)",
      "name": "Искробезопасная цепь",
      "principle": "Ограничение энергии искры и нагрева до безопасного уровня (КИПиА, зоны 0, 1, 2)."
    },
    {
      "code": "p (pxb, pyb, pzc)",
      "name": "Заполнение / продувка под давлением",
      "principle": "Избыточное давление защитного газа препятствует проникновению взрывоопасной смеси."
    },
    {
      "code": "m (ma, mb, mc)",
      "name": "Герметизация компаундом",
      "principle": "Заливка токоведущих частей компаундом, исключающая контакт со средой."
    },
    {
      "code": "o (ob, oc)",
      "name": "Масляное заполнение оболочки",
      "principle": "Погружение элементов в защитную жидкость (масло) ниже уровня возможного искрения."
    },
    {
      "code": "q (qb)",
      "name": "Кварцевое заполнение оболочки",
      "principle": "Засыпка порошкообразным наполнителем (кварцем) для гашения дуги и пламени."
    },
    {
      "code": "n (nA, nC, nR)",
      "name": "Защита вида «n» (неискрящее)",
      "principle": "Применяется только в Зоне 2 (в новых редакциях IEC 60079 заменяется на ec, dc, mc)."
    },
    {
      "code": "t (ta, tb, tc)",
      "name": "Защита оболочкой от пыли",
      "principle": "Исключение проникновения горючей пыли и ограничение температуры поверхности."
    },
    {
      "code": "op (is, pr, sh)",
      "name": "Оптическое излучение",
      "principle": "Ограничение или блокировка энергии оптического (лазерного/ИК) излучения."
    },
    {
      "code": "s (sa, sb, sc)",
      "name": "Специальный вид взрывозащиты",
      "principle": "Нестандартные технические решения, подтверждённые специальными испытаниями."
    }
  ],
  "ex_temp_classes": [
    {
      "class": "T1",
      "max_temp": "≤ 450 °C",
      "substances": "Метан, водород, аммиак, ацетон, окись углерода"
    },
    {
      "class": "T2",
      "max_temp": "≤ 300 °C",
      "substances": "Этилен, ацетилен, бутан, этан, этиловый спирт"
    },
    {
      "class": "T3",
      "max_temp": "≤ 200 °C",
      "substances": "Бензин, дизельное топливо, керосин, сероводород"
    },
    {
      "class": "T4",
      "max_temp": "≤ 135 °C",
      "substances": "Диэтиловый эфир, ацетальдегид"
    },
    {
      "class": "T5",
      "max_temp": "≤ 100 °C",
      "substances": "Сероуглерод (гранично по температуре самовоспламенения)"
    },
    {
      "class": "T6",
      "max_temp": "≤ 85 °C",
      "substances": "Сероуглерод, этилнитрит"
    }
  ],
  "ex_enclosures": {
    "source": "ROSE Systemtechnik. EX-EQUIPMENT (каталог Ex-оборудования)",
    "series": "Stainless steel Ex enclosures IG",
    "meta": {
      "material": "Нержавеющая сталь 1.25 или 1.5 мм; 1.4404/316L",
      "ingress_protection": "IP66 по EN 60529",
      "explosion_protection": "II 2 G Ex eb IIC T6/T5/T4 Gb; Ex ia; Ex db eb ia [ia] mb IIC T6/T5/T4 Gb; II 3 G Ex eb db mb ia [ia Ga] nA nC [op is] IIC T6/T5/T4 Gc; II 2 D Ex tb IIIC T85/T100/T135 °C Db IP66",
      "certificates": "PTB 00 ATEX 1101U; IECEx PTB 07.0059U; EAC RU C-DE.AA87.B.00637",
      "temperature_c": "-55…+135",
      "impact_j": "7 Дж по EN 60079-0",
      "status": "transcribed",
      "verification_date": "2026-12-18"
    },
    "items": [
      {
        "order_no_exe": "35.10 10 06",
        "product_exe": "IGExe 35010",
        "order_no_empty": "34.10 10 06",
        "product_empty": "IGExB 34010",
        "order_no_exi": "36.10 10 06",
        "product_exi": "IGExi 36010",
        "height_mm": 100,
        "width_mm": 100,
        "depth_mm": 61,
        "weight_g": 581
      },
      {
        "order_no_exe": "35.15 10 06",
        "product_exe": "IGExe 35015",
        "order_no_empty": "34.15 10 06",
        "product_empty": "IGExB 34015",
        "order_no_exi": "36.15 10 06",
        "product_exi": "IGExi 36015",
        "height_mm": 100,
        "width_mm": 150,
        "depth_mm": 61,
        "weight_g": 737
      },
      {
        "order_no_exe": "35.15 15 08",
        "product_exe": "IGExe 35020",
        "order_no_empty": "34.15 15 08",
        "product_empty": "IGExB 34020",
        "order_no_exi": "36.15 15 08",
        "product_exi": "IGExi 36020",
        "height_mm": 150,
        "width_mm": 150,
        "depth_mm": 81,
        "weight_g": 1195
      },
      {
        "order_no_exe": "35.20 10 06",
        "product_exe": "IGExe 35025",
        "order_no_empty": "34.20 10 06",
        "product_empty": "IGExB 34025",
        "order_no_exi": "36.20 10 06",
        "product_exi": "IGExi 36025",
        "height_mm": 100,
        "width_mm": 200,
        "depth_mm": 61,
        "weight_g": 934
      },
      {
        "order_no_exe": "35.20 20 08",
        "product_exe": "IGExe 35030",
        "order_no_empty": "34.20 20 08",
        "product_empty": "IGExB 34030",
        "order_no_exi": "36.20 20 08",
        "product_exi": "IGExi 36030",
        "height_mm": 200,
        "width_mm": 200,
        "depth_mm": 81,
        "weight_g": 1812
      },
      {
        "order_no_exe": "35.20 20 12",
        "product_exe": "IGExe 35035",
        "order_no_empty": "34.20 20 12",
        "product_empty": "IGExB 34035",
        "order_no_exi": "36.20 20 12",
        "product_exi": "IGExi 36035",
        "height_mm": 200,
        "width_mm": 200,
        "depth_mm": 121,
        "weight_g": 2126
      },
      {
        "order_no_exe": "35.30 15 08",
        "product_exe": "IGExe 35040",
        "order_no_empty": "34.30 15 08",
        "product_empty": "IGExB 34040",
        "order_no_exi": "36.30 15 08",
        "product_exi": "IGExi 36040",
        "height_mm": 150,
        "width_mm": 300,
        "depth_mm": 81,
        "weight_g": 1913
      },
      {
        "order_no_exe": "35.30 20 08",
        "product_exe": "IGExe 35045",
        "order_no_empty": "34.30 20 08",
        "product_empty": "IGExB 34045",
        "order_no_exi": "36.30 20 08",
        "product_exi": "IGExi 36045",
        "height_mm": 200,
        "width_mm": 300,
        "depth_mm": 81,
        "weight_g": 2387
      },
      {
        "order_no_exe": "35.30 20 12",
        "product_exe": "IGExe 35050",
        "order_no_empty": "34.30 20 12",
        "product_empty": "IGExB 34050",
        "order_no_exi": "36.30 20 12",
        "product_exi": "IGExi 36050",
        "height_mm": 200,
        "width_mm": 300,
        "depth_mm": 121,
        "weight_g": 2790
      },
      {
        "order_no_exe": "35.30 30 12",
        "product_exe": "IGExe 35055",
        "order_no_empty": "34.30 30 12",
        "product_empty": "IGExB 34055",
        "order_no_exi": "36.30 30 12",
        "product_exi": "IGExi 36055",
        "height_mm": 300,
        "width_mm": 300,
        "depth_mm": 121,
        "weight_g": 3812
      },
      {
        "order_no_exe": "35.30 30 16",
        "product_exe": "IGExe 35060",
        "order_no_empty": "34.30 30 16",
        "product_empty": "IGExB 34060",
        "order_no_exi": "36.30 30 16",
        "product_exi": "IGExi 36060",
        "height_mm": 300,
        "width_mm": 300,
        "depth_mm": 161,
        "weight_g": 4121
      },
      {
        "order_no_exe": "35.38 38 16",
        "product_exe": "IGExe 35065",
        "order_no_empty": "34.38 38 16",
        "product_empty": "IGExB 34065",
        "order_no_exi": "36.38 38 16",
        "product_exi": "IGExi 36065",
        "height_mm": 380,
        "width_mm": 380,
        "depth_mm": 161,
        "weight_g": 5858
      },
      {
        "order_no_exe": "35.40 15 08",
        "product_exe": "IGExe 35070",
        "order_no_empty": "34.40 15 08",
        "product_empty": "IGExB 34070",
        "order_no_exi": "36.40 15 08",
        "product_exi": "IGExi 36070",
        "height_mm": 150,
        "width_mm": 400,
        "depth_mm": 81,
        "weight_g": 2390
      },
      {
        "order_no_exe": "35.40 20 12",
        "product_exe": "IGExe 35075",
        "order_no_empty": "34.40 20 12",
        "product_empty": "IGExB 34075",
        "order_no_exi": "36.40 20 12",
        "product_exi": "IGExi 36075",
        "height_mm": 200,
        "width_mm": 400,
        "depth_mm": 121,
        "weight_g": 3403
      },
      {
        "order_no_exe": "35.40 30 16",
        "product_exe": "IGExe 35080",
        "order_no_empty": "34.40 30 16",
        "product_empty": "IGExB 34080",
        "order_no_exi": "36.40 30 16",
        "product_exi": "IGExi 36080",
        "height_mm": 300,
        "width_mm": 400,
        "depth_mm": 161,
        "weight_g": 5288
      },
      {
        "order_no_exe": "35.50 30 16",
        "product_exe": "IGExe 35085",
        "order_no_empty": "34.50 30 16",
        "product_empty": "IGExB 34085",
        "order_no_exi": "36.50 30 16",
        "product_exi": "IGExi 36085",
        "height_mm": 300,
        "width_mm": 500,
        "depth_mm": 161,
        "weight_g": 6257
      },
      {
        "order_no_exe": "35.50 40 16",
        "product_exe": "IGExe 35090",
        "order_no_empty": "34.50 40 16",
        "product_empty": "IGExB 34090",
        "order_no_exi": "36.50 40 16",
        "product_exi": "IGExi 36090",
        "height_mm": 400,
        "width_mm": 500,
        "depth_mm": 161,
        "weight_g": 7353
      },
      {
        "order_no_exe": "35.60 20 12",
        "product_exe": "IGExe 35095",
        "order_no_empty": "34.60 20 12",
        "product_empty": "IGExB 34095",
        "order_no_exi": "36.60 20 12",
        "product_exi": "IGExi 36095",
        "height_mm": 200,
        "width_mm": 600,
        "depth_mm": 121,
        "weight_g": 5818
      }
    ]
  },
  "ex_enclosures_eaton_excell": {
    "manufacturer": "Eaton Crouse-Hinds",
    "series": "Ex-CELL (XLV)",
    "source": "Eaton Crouse-Hinds Ex-CELL Stainless Steel and Painted Steel Enclosures datasheet (стр. 762–764)",
    "meta": {
      "ingress_protection": "IP66 (UL Type 3S, 4, 4X)",
      "explosion_protection": "ATEX II 2 GD Ex e II T6 (PTB02ATEX1014); IECEx Ex e (IECEx BKI 08.0001U); Class I Div. 2 (при установке сертифицированных клемм/устройств)",
      "temperature_c": "-20…+60 (опция силиконового уплотнения −55…+55)",
      "impact_j": "7 Дж по EN 60079-0",
      "status": "transcribed",
      "verification_date": "2026-12-18"
    },
    "items": [
      {
        "catalog_number": "XLVS10906051",
        "dimensions_in": "9x6x5",
        "dimensions_mm": "229×152×127",
        "fixing_vertical_in": "10.24",
        "fixing_horizontal_in": "3.50",
        "mounting_plate": "XLHZTMP2315",
        "material": "Нерж. сталь 316L (стандарт); 304 или окрашенная сталь RAL 7032 — опции",
        "order_note": "XLV — вертикальные лапы; XLH — горизонтальные лапы; число кабельных пластин 0–4 задаётся в заказе."
      },
      {
        "catalog_number": "XLVS11008041",
        "dimensions_in": "10x8x4",
        "dimensions_mm": "254×203×102",
        "fixing_vertical_in": "11.41",
        "fixing_horizontal_in": "5.50",
        "mounting_plate": "XLHZTMP2620",
        "material": "Нерж. сталь 316L (стандарт); 304 или окрашенная сталь RAL 7032 — опции",
        "order_note": "XLV — вертикальные лапы; XLH — горизонтальные лапы; число кабельных пластин 0–4 задаётся в заказе."
      },
      {
        "catalog_number": "XLVS11008061",
        "dimensions_in": "10x8x6",
        "dimensions_mm": "254×203×152",
        "fixing_vertical_in": "11.41",
        "fixing_horizontal_in": "5.50",
        "mounting_plate": "XLHZTMP2620",
        "material": "Нерж. сталь 316L (стандарт); 304 или окрашенная сталь RAL 7032 — опции",
        "order_note": "XLV — вертикальные лапы; XLH — горизонтальные лапы; число кабельных пластин 0–4 задаётся в заказе."
      },
      {
        "catalog_number": "XLVS11010061",
        "dimensions_in": "10x10x6",
        "dimensions_mm": "254×254×152",
        "fixing_vertical_in": "11.41",
        "fixing_horizontal_in": "7.67",
        "mounting_plate": "XLHZTMP2626",
        "material": "Нерж. сталь 316L (стандарт); 304 или окрашенная сталь RAL 7032 — опции",
        "order_note": "XLV — вертикальные лапы; XLH — горизонтальные лапы; число кабельных пластин 0–4 задаётся в заказе."
      },
      {
        "catalog_number": "XLVS11210051",
        "dimensions_in": "12x10x5",
        "dimensions_mm": "305×254×127",
        "fixing_vertical_in": "13.23",
        "fixing_horizontal_in": "7.67",
        "mounting_plate": "XLHZTMP3026",
        "material": "Нерж. сталь 316L (стандарт); 304 или окрашенная сталь RAL 7032 — опции",
        "order_note": "XLV — вертикальные лапы; XLH — горизонтальные лапы; число кабельных пластин 0–4 задаётся в заказе."
      },
      {
        "catalog_number": "XLVS11208061",
        "dimensions_in": "12x8x6",
        "dimensions_mm": "305×203×152",
        "fixing_vertical_in": "13.23",
        "fixing_horizontal_in": "5.50",
        "mounting_plate": "XLHZTMP3020",
        "material": "Нерж. сталь 316L (стандарт); 304 или окрашенная сталь RAL 7032 — опции",
        "order_note": "XLV — вертикальные лапы; XLH — горизонтальные лапы; число кабельных пластин 0–4 задаётся в заказе."
      },
      {
        "catalog_number": "XLVS11210061",
        "dimensions_in": "12x10x6",
        "dimensions_mm": "305×254×152",
        "fixing_vertical_in": "13.23",
        "fixing_horizontal_in": "7.67",
        "mounting_plate": "XLHZTMP3026",
        "material": "Нерж. сталь 316L (стандарт); 304 или окрашенная сталь RAL 7032 — опции",
        "order_note": "XLV — вертикальные лапы; XLH — горизонтальные лапы; число кабельных пластин 0–4 задаётся в заказе."
      },
      {
        "catalog_number": "XLVS11212061",
        "dimensions_in": "12x12x6",
        "dimensions_mm": "305×305×152",
        "fixing_vertical_in": "13.23",
        "fixing_horizontal_in": "9.49",
        "mounting_plate": "XLHZTMP3030",
        "material": "Нерж. сталь 316L (стандарт); 304 или окрашенная сталь RAL 7032 — опции",
        "order_note": "XLV — вертикальные лапы; XLH — горизонтальные лапы; число кабельных пластин 0–4 задаётся в заказе."
      },
      {
        "catalog_number": "XLVS11212081",
        "dimensions_in": "12x12x8",
        "dimensions_mm": "305×305×203",
        "fixing_vertical_in": "13.23",
        "fixing_horizontal_in": "9.49",
        "mounting_plate": "XLHZTMP3030",
        "material": "Нерж. сталь 316L (стандарт); 304 или окрашенная сталь RAL 7032 — опции",
        "order_note": "XLV — вертикальные лапы; XLH — горизонтальные лапы; число кабельных пластин 0–4 задаётся в заказе."
      },
      {
        "catalog_number": "XLVS11212101",
        "dimensions_in": "12x12x10",
        "dimensions_mm": "305×305×254",
        "fixing_vertical_in": "13.23",
        "fixing_horizontal_in": "9.49",
        "mounting_plate": "XLHZTMP3030",
        "material": "Нерж. сталь 316L (стандарт); 304 или окрашенная сталь RAL 7032 — опции",
        "order_note": "XLV — вертикальные лапы; XLH — горизонтальные лапы; число кабельных пластин 0–4 задаётся в заказе."
      },
      {
        "catalog_number": "XLVS11612061",
        "dimensions_in": "16x12x6",
        "dimensions_mm": "406×305×152",
        "fixing_vertical_in": "17.25",
        "fixing_horizontal_in": "9.49",
        "mounting_plate": "XLHZTMP4030",
        "material": "Нерж. сталь 316L (стандарт); 304 или окрашенная сталь RAL 7032 — опции",
        "order_note": "XLV — вертикальные лапы; XLH — горизонтальные лапы; число кабельных пластин 0–4 задаётся в заказе."
      },
      {
        "catalog_number": "XLVS11612081",
        "dimensions_in": "16x12x8",
        "dimensions_mm": "406×305×203",
        "fixing_vertical_in": "17.25",
        "fixing_horizontal_in": "9.49",
        "mounting_plate": "XLHZTMP4030",
        "material": "Нерж. сталь 316L (стандарт); 304 или окрашенная сталь RAL 7032 — опции",
        "order_note": "XLV — вертикальные лапы; XLH — горизонтальные лапы; число кабельных пластин 0–4 задаётся в заказе."
      },
      {
        "catalog_number": "XLVS11612101",
        "dimensions_in": "16x12x10",
        "dimensions_mm": "406×305×254",
        "fixing_vertical_in": "17.25",
        "fixing_horizontal_in": "9.49",
        "mounting_plate": "XLHZTMP4030",
        "material": "Нерж. сталь 316L (стандарт); 304 или окрашенная сталь RAL 7032 — опции",
        "order_note": "XLV — вертикальные лапы; XLH — горизонтальные лапы; число кабельных пластин 0–4 задаётся в заказе."
      },
      {
        "catalog_number": "XLVS11614081",
        "dimensions_in": "16x14x8",
        "dimensions_mm": "406×356×203",
        "fixing_vertical_in": "17.25",
        "fixing_horizontal_in": "9.49",
        "mounting_plate": "XLHZTMP4035",
        "material": "Нерж. сталь 316L (стандарт); 304 или окрашенная сталь RAL 7032 — опции",
        "order_note": "XLV — вертикальные лапы; XLH — горизонтальные лапы; число кабельных пластин 0–4 задаётся в заказе."
      },
      {
        "catalog_number": "XLVS11616061",
        "dimensions_in": "16x16x6",
        "dimensions_mm": "406×406×152",
        "fixing_vertical_in": "17.25",
        "fixing_horizontal_in": "10.00",
        "mounting_plate": "XLHZTMP4040",
        "material": "Нерж. сталь 316L (стандарт); 304 или окрашенная сталь RAL 7032 — опции",
        "order_note": "XLV — вертикальные лапы; XLH — горизонтальные лапы; число кабельных пластин 0–4 задаётся в заказе."
      },
      {
        "catalog_number": "XLVS11616081",
        "dimensions_in": "16x16x8",
        "dimensions_mm": "406×406×203",
        "fixing_vertical_in": "17.25",
        "fixing_horizontal_in": "10.00",
        "mounting_plate": "XLHZTMP4040",
        "material": "Нерж. сталь 316L (стандарт); 304 или окрашенная сталь RAL 7032 — опции",
        "order_note": "XLV — вертикальные лапы; XLH — горизонтальные лапы; число кабельных пластин 0–4 задаётся в заказе."
      },
      {
        "catalog_number": "XLVS11616101",
        "dimensions_in": "16x16x10",
        "dimensions_mm": "406×406×254",
        "fixing_vertical_in": "17.25",
        "fixing_horizontal_in": "10.00",
        "mounting_plate": "XLHZTMP4040",
        "material": "Нерж. сталь 316L (стандарт); 304 или окрашенная сталь RAL 7032 — опции",
        "order_note": "XLV — вертикальные лапы; XLH — горизонтальные лапы; число кабельных пластин 0–4 задаётся в заказе."
      },
      {
        "catalog_number": "XLVS11616121",
        "dimensions_in": "16x16x12",
        "dimensions_mm": "406×406×305",
        "fixing_vertical_in": "17.25",
        "fixing_horizontal_in": "10.00",
        "mounting_plate": "XLHZTMP4040",
        "material": "Нерж. сталь 316L (стандарт); 304 или окрашенная сталь RAL 7032 — опции",
        "order_note": "XLV — вертикальные лапы; XLH — горизонтальные лапы; число кабельных пластин 0–4 задаётся в заказе."
      },
      {
        "catalog_number": "XLVS11620061",
        "dimensions_in": "16x20x6",
        "dimensions_mm": "406×508×152",
        "fixing_vertical_in": "17.25",
        "fixing_horizontal_in": "14.00",
        "mounting_plate": "XLHZTMP4050",
        "material": "Нерж. сталь 316L (стандарт); 304 или окрашенная сталь RAL 7032 — опции",
        "order_note": "XLV — вертикальные лапы; XLH — горизонтальные лапы; число кабельных пластин 0–4 задаётся в заказе."
      },
      {
        "catalog_number": "XLVS11620081",
        "dimensions_in": "16x20x8",
        "dimensions_mm": "406×508×203",
        "fixing_vertical_in": "17.25",
        "fixing_horizontal_in": "14.00",
        "mounting_plate": "XLHZTMP4050",
        "material": "Нерж. сталь 316L (стандарт); 304 или окрашенная сталь RAL 7032 — опции",
        "order_note": "XLV — вертикальные лапы; XLH — горизонтальные лапы; число кабельных пластин 0–4 задаётся в заказе."
      },
      {
        "catalog_number": "XLVS11620101",
        "dimensions_in": "16x20x10",
        "dimensions_mm": "406×508×254",
        "fixing_vertical_in": "17.25",
        "fixing_horizontal_in": "14.00",
        "mounting_plate": "XLHZTMP4050",
        "material": "Нерж. сталь 316L (стандарт); 304 или окрашенная сталь RAL 7032 — опции",
        "order_note": "XLV — вертикальные лапы; XLH — горизонтальные лапы; число кабельных пластин 0–4 задаётся в заказе."
      },
      {
        "catalog_number": "XLVS11620121",
        "dimensions_in": "16x20x12",
        "dimensions_mm": "406×508×305",
        "fixing_vertical_in": "17.25",
        "fixing_horizontal_in": "14.00",
        "mounting_plate": "XLHZTMP4050",
        "material": "Нерж. сталь 316L (стандарт); 304 или окрашенная сталь RAL 7032 — опции",
        "order_note": "XLV — вертикальные лапы; XLH — горизонтальные лапы; число кабельных пластин 0–4 задаётся в заказе."
      },
      {
        "catalog_number": "XLVS12016061",
        "dimensions_in": "20x16x6",
        "dimensions_mm": "508×406×152",
        "fixing_vertical_in": "21.26",
        "fixing_horizontal_in": "10.00",
        "mounting_plate": "XLHZTMP5040",
        "material": "Нерж. сталь 316L (стандарт); 304 или окрашенная сталь RAL 7032 — опции",
        "order_note": "XLV — вертикальные лапы; XLH — горизонтальные лапы; число кабельных пластин 0–4 задаётся в заказе."
      },
      {
        "catalog_number": "XLVS12016081",
        "dimensions_in": "20x16x8",
        "dimensions_mm": "508×406×203",
        "fixing_vertical_in": "21.26",
        "fixing_horizontal_in": "10.00",
        "mounting_plate": "XLHZTMP5040",
        "material": "Нерж. сталь 316L (стандарт); 304 или окрашенная сталь RAL 7032 — опции",
        "order_note": "XLV — вертикальные лапы; XLH — горизонтальные лапы; число кабельных пластин 0–4 задаётся в заказе."
      },
      {
        "catalog_number": "XLVS12016101",
        "dimensions_in": "20x16x10",
        "dimensions_mm": "508×406×254",
        "fixing_vertical_in": "21.26",
        "fixing_horizontal_in": "10.00",
        "mounting_plate": "XLHZTMP5040",
        "material": "Нерж. сталь 316L (стандарт); 304 или окрашенная сталь RAL 7032 — опции",
        "order_note": "XLV — вертикальные лапы; XLH — горизонтальные лапы; число кабельных пластин 0–4 задаётся в заказе."
      },
      {
        "catalog_number": "XLVS12016121",
        "dimensions_in": "20x16x12",
        "dimensions_mm": "508×406×305",
        "fixing_vertical_in": "21.26",
        "fixing_horizontal_in": "10.00",
        "mounting_plate": "XLHZTMP5040",
        "material": "Нерж. сталь 316L (стандарт); 304 или окрашенная сталь RAL 7032 — опции",
        "order_note": "XLV — вертикальные лапы; XLH — горизонтальные лапы; число кабельных пластин 0–4 задаётся в заказе."
      },
      {
        "catalog_number": "XLVS12020061",
        "dimensions_in": "20x20x6",
        "dimensions_mm": "508×508×152",
        "fixing_vertical_in": "21.26",
        "fixing_horizontal_in": "14.00",
        "mounting_plate": "XLHZTMP5050",
        "material": "Нерж. сталь 316L (стандарт); 304 или окрашенная сталь RAL 7032 — опции",
        "order_note": "XLV — вертикальные лапы; XLH — горизонтальные лапы; число кабельных пластин 0–4 задаётся в заказе."
      },
      {
        "catalog_number": "XLVS12020081",
        "dimensions_in": "20x20x8",
        "dimensions_mm": "508×508×203",
        "fixing_vertical_in": "21.26",
        "fixing_horizontal_in": "14.00",
        "mounting_plate": "XLHZTMP5050",
        "material": "Нерж. сталь 316L (стандарт); 304 или окрашенная сталь RAL 7032 — опции",
        "order_note": "XLV — вертикальные лапы; XLH — горизонтальные лапы; число кабельных пластин 0–4 задаётся в заказе."
      },
      {
        "catalog_number": "XLVS12020101",
        "dimensions_in": "20x20x10",
        "dimensions_mm": "508×508×254",
        "fixing_vertical_in": "21.26",
        "fixing_horizontal_in": "14.00",
        "mounting_plate": "XLHZTMP5050",
        "material": "Нерж. сталь 316L (стандарт); 304 или окрашенная сталь RAL 7032 — опции",
        "order_note": "XLV — вертикальные лапы; XLH — горизонтальные лапы; число кабельных пластин 0–4 задаётся в заказе."
      },
      {
        "catalog_number": "XLVS12020121",
        "dimensions_in": "20x20x12",
        "dimensions_mm": "508×508×305",
        "fixing_vertical_in": "21.26",
        "fixing_horizontal_in": "14.00",
        "mounting_plate": "XLHZTMP5050",
        "material": "Нерж. сталь 316L (стандарт); 304 или окрашенная сталь RAL 7032 — опции",
        "order_note": "XLV — вертикальные лапы; XLH — горизонтальные лапы; число кабельных пластин 0–4 задаётся в заказе."
      },
      {
        "catalog_number": "XLVS12024081",
        "dimensions_in": "20x24x8",
        "dimensions_mm": "508×610×203",
        "fixing_vertical_in": "21.26",
        "fixing_horizontal_in": "18.00",
        "mounting_plate": "XLHZTMP5060",
        "material": "Нерж. сталь 316L (стандарт); 304 или окрашенная сталь RAL 7032 — опции",
        "order_note": "XLV — вертикальные лапы; XLH — горизонтальные лапы; число кабельных пластин 0–4 задаётся в заказе."
      },
      {
        "catalog_number": "XLVS12024101",
        "dimensions_in": "20x24x10",
        "dimensions_mm": "508×610×254",
        "fixing_vertical_in": "21.26",
        "fixing_horizontal_in": "18.00",
        "mounting_plate": "XLHZTMP5060",
        "material": "Нерж. сталь 316L (стандарт); 304 или окрашенная сталь RAL 7032 — опции",
        "order_note": "XLV — вертикальные лапы; XLH — горизонтальные лапы; число кабельных пластин 0–4 задаётся в заказе."
      },
      {
        "catalog_number": "XLVS12024121",
        "dimensions_in": "20x24x12",
        "dimensions_mm": "508×610×305",
        "fixing_vertical_in": "21.26",
        "fixing_horizontal_in": "18.00",
        "mounting_plate": "XLHZTMP5060",
        "material": "Нерж. сталь 316L (стандарт); 304 или окрашенная сталь RAL 7032 — опции",
        "order_note": "XLV — вертикальные лапы; XLH — горизонтальные лапы; число кабельных пластин 0–4 задаётся в заказе."
      },
      {
        "catalog_number": "XLVS12416061",
        "dimensions_in": "24x16x6",
        "dimensions_mm": "610×406×152",
        "fixing_vertical_in": "25.24",
        "fixing_horizontal_in": "10.00",
        "mounting_plate": "XLHZTMP6040",
        "material": "Нерж. сталь 316L (стандарт); 304 или окрашенная сталь RAL 7032 — опции",
        "order_note": "XLV — вертикальные лапы; XLH — горизонтальные лапы; число кабельных пластин 0–4 задаётся в заказе."
      },
      {
        "catalog_number": "XLVS12416081",
        "dimensions_in": "24x16x8",
        "dimensions_mm": "610×406×203",
        "fixing_vertical_in": "25.24",
        "fixing_horizontal_in": "10.00",
        "mounting_plate": "XLHZTMP6040",
        "material": "Нерж. сталь 316L (стандарт); 304 или окрашенная сталь RAL 7032 — опции",
        "order_note": "XLV — вертикальные лапы; XLH — горизонтальные лапы; число кабельных пластин 0–4 задаётся в заказе."
      },
      {
        "catalog_number": "XLVS12416101",
        "dimensions_in": "24x16x10",
        "dimensions_mm": "610×406×254",
        "fixing_vertical_in": "25.24",
        "fixing_horizontal_in": "10.00",
        "mounting_plate": "XLHZTMP6040",
        "material": "Нерж. сталь 316L (стандарт); 304 или окрашенная сталь RAL 7032 — опции",
        "order_note": "XLV — вертикальные лапы; XLH — горизонтальные лапы; число кабельных пластин 0–4 задаётся в заказе."
      },
      {
        "catalog_number": "XLVS12416121",
        "dimensions_in": "24x16x12",
        "dimensions_mm": "610×406×305",
        "fixing_vertical_in": "25.24",
        "fixing_horizontal_in": "10.00",
        "mounting_plate": "XLHZTMP6040",
        "material": "Нерж. сталь 316L (стандарт); 304 или окрашенная сталь RAL 7032 — опции",
        "order_note": "XLV — вертикальные лапы; XLH — горизонтальные лапы; число кабельных пластин 0–4 задаётся в заказе."
      },
      {
        "catalog_number": "XLVS12420061",
        "dimensions_in": "24x20x6",
        "dimensions_mm": "610×508×152",
        "fixing_vertical_in": "25.24",
        "fixing_horizontal_in": "14.00",
        "mounting_plate": "XLHZTMP6050",
        "material": "Нерж. сталь 316L (стандарт); 304 или окрашенная сталь RAL 7032 — опции",
        "order_note": "XLV — вертикальные лапы; XLH — горизонтальные лапы; число кабельных пластин 0–4 задаётся в заказе."
      },
      {
        "catalog_number": "XLVS12420081",
        "dimensions_in": "24x20x8",
        "dimensions_mm": "610×508×203",
        "fixing_vertical_in": "25.24",
        "fixing_horizontal_in": "14.00",
        "mounting_plate": "XLHZTMP6050",
        "material": "Нерж. сталь 316L (стандарт); 304 или окрашенная сталь RAL 7032 — опции",
        "order_note": "XLV — вертикальные лапы; XLH — горизонтальные лапы; число кабельных пластин 0–4 задаётся в заказе."
      },
      {
        "catalog_number": "XLVS12420101",
        "dimensions_in": "24x20x10",
        "dimensions_mm": "610×508×254",
        "fixing_vertical_in": "25.24",
        "fixing_horizontal_in": "14.00",
        "mounting_plate": "XLHZTMP6050",
        "material": "Нерж. сталь 316L (стандарт); 304 или окрашенная сталь RAL 7032 — опции",
        "order_note": "XLV — вертикальные лапы; XLH — горизонтальные лапы; число кабельных пластин 0–4 задаётся в заказе."
      },
      {
        "catalog_number": "XLVS12420121",
        "dimensions_in": "24x20x12",
        "dimensions_mm": "610×508×305",
        "fixing_vertical_in": "25.24",
        "fixing_horizontal_in": "14.00",
        "mounting_plate": "XLHZTMP6050",
        "material": "Нерж. сталь 316L (стандарт); 304 или окрашенная сталь RAL 7032 — опции",
        "order_note": "XLV — вертикальные лапы; XLH — горизонтальные лапы; число кабельных пластин 0–4 задаётся в заказе."
      }
    ]
  },
  "ex_enclosures_eaton_ghg64": {
    "manufacturer": "Eaton CEAG",
    "series": "GHG 64",
    "source": "Eaton CEAG GHG 64 Ex-d enclosures datasheet",
    "meta": {
      "ingress_protection": "IP65 (IP66 опционально)",
      "explosion_protection": "II 2 G Ex de IIB / IIB + H2 Gb / II D Ex tb IIIC Db",
      "certificate": "PTB 08 ATEX 1042U",
      "temperature_c": "-20…+40 (опция −55…+60)",
      "status": "transcribed",
      "verification_date": "2026-12-18"
    },
    "items": [
      {
        "size": 1,
        "dissipation_t6_w": 94,
        "dissipation_t5_w": 134,
        "weight_kg": 10.5,
        "dimensions_mm": "210x210x191",
        "order_no": "GHG 640 1901 R02XX",
        "marking": "II 2 G Ex de IIB / IIB + H2 Gb / II D Ex tb IIIC Db",
        "ip": "IP65 (IP66 опционально)",
        "material": "алюминиевый литой сплав, порошковая окраска RAL 7032/7046"
      },
      {
        "size": 2,
        "dissipation_t6_w": 112,
        "dissipation_t5_w": 158,
        "weight_kg": 14.0,
        "dimensions_mm": "320x210x191",
        "order_no": "GHG 640 1902 R02XX",
        "marking": "II 2 G Ex de IIB / IIB + H2 Gb / II D Ex tb IIIC Db",
        "ip": "IP65 (IP66 опционально)",
        "material": "алюминиевый литой сплав, порошковая окраска RAL 7032/7046"
      },
      {
        "size": 3,
        "dissipation_t6_w": 140,
        "dissipation_t5_w": 195,
        "weight_kg": 17.0,
        "dimensions_mm": "320x210x284",
        "order_no": "GHG 640 1903 R02XX",
        "marking": "II 2 G Ex de IIB / IIB + H2 Gb / II D Ex tb IIIC Db",
        "ip": "IP65 (IP66 опционально)",
        "material": "алюминиевый литой сплав, порошковая окраска RAL 7032/7046"
      },
      {
        "size": 4,
        "dissipation_t6_w": 152,
        "dissipation_t5_w": 214,
        "weight_kg": 18.0,
        "dimensions_mm": "320x320x191",
        "order_no": "GHG 640 1904 R02XX",
        "marking": "II 2 G Ex de IIB / IIB + H2 Gb / II D Ex tb IIIC Db",
        "ip": "IP65 (IP66 опционально)",
        "material": "алюминиевый литой сплав, порошковая окраска RAL 7032/7046"
      },
      {
        "size": 5,
        "dissipation_t6_w": 197,
        "dissipation_t5_w": 280,
        "weight_kg": 21.0,
        "dimensions_mm": "320x320x284",
        "order_no": "GHG 640 1905 R02XX",
        "marking": "II 2 G Ex de IIB / IIB + H2 Gb / II D Ex tb IIIC Db",
        "ip": "IP65 (IP66 опционально)",
        "material": "алюминиевый литой сплав, порошковая окраска RAL 7032/7046"
      },
      {
        "size": 6,
        "dissipation_t6_w": 240,
        "dissipation_t5_w": 335,
        "weight_kg": 22.0,
        "dimensions_mm": "430x320x191",
        "order_no": "GHG 640 1906 R02XX",
        "marking": "II 2 G Ex de IIB / IIB + H2 Gb / II D Ex tb IIIC Db",
        "ip": "IP65 (IP66 опционально)",
        "material": "алюминиевый литой сплав, порошковая окраска RAL 7032/7046"
      },
      {
        "size": 7,
        "dissipation_t6_w": 270,
        "dissipation_t5_w": 390,
        "weight_kg": 27.0,
        "dimensions_mm": "430x320x284",
        "order_no": "GHG 640 1907 R02XX",
        "marking": "II 2 G Ex de IIB / IIB + H2 Gb / II D Ex tb IIIC Db",
        "ip": "IP65 (IP66 опционально)",
        "material": "алюминиевый литой сплав, порошковая окраска RAL 7032/7046"
      },
      {
        "size": 8,
        "dissipation_t6_w": 270,
        "dissipation_t5_w": 390,
        "weight_kg": 35.0,
        "dimensions_mm": "430x430x284",
        "order_no": "GHG 640 1908 R02XX",
        "marking": "II 2 G Ex de IIB / IIB + H2 Gb / II D Ex tb IIIC Db",
        "ip": "IP65 (IP66 опционально)",
        "material": "алюминиевый литой сплав, порошковая окраска RAL 7032/7046"
      },
      {
        "size": 9,
        "dissipation_t6_w": 390,
        "dissipation_t5_w": 430,
        "weight_kg": 53.0,
        "dimensions_mm": "650x430x284",
        "order_no": "GHG 640 1909 R02XX",
        "marking": "II 2 G Ex de IIB / IIB + H2 Gb / II D Ex tb IIIC Db",
        "ip": "IP65 (IP66 опционально)",
        "material": "алюминиевый литой сплав, порошковая окраска RAL 7032/7046"
      },
      {
        "size": 10,
        "dissipation_t6_w": 470,
        "dissipation_t5_w": 640,
        "weight_kg": 73.0,
        "dimensions_mm": "650x430x440",
        "order_no": "GHG 640 1910 R02XX",
        "marking": "II 2 G Ex de IIB / IIB + H2 Gb / II D Ex tb IIIC Db",
        "ip": "IP65 (IP66 опционально)",
        "material": "алюминиевый литой сплав, порошковая окраска RAL 7032/7046"
      },
      {
        "size": 11,
        "dissipation_t6_w": 470,
        "dissipation_t5_w": 640,
        "weight_kg": 105.0,
        "dimensions_mm": "650x650x442",
        "order_no": "GHG 640 1911 R02XX",
        "marking": "II 2 G Ex de IIB / IIB + H2 Gb / II D Ex tb IIIC Db",
        "ip": "IP65 (IP66 опционально)",
        "material": "алюминиевый литой сплав, порошковая окраска RAL 7032/7046"
      }
    ]
  },
  "compatibility": [
    {
      "id": "ip-ex-independent",
      "text": "Высокая степень защиты IP (например, IP67/IP68) не заменяет взрывозащиту Ex: обычный герметичный корпус не рассчитан на внутренний взрыв, перегрев и электростатику."
    },
    {
      "id": "epl-hierarchy",
      "text": "EPL: Ga ⊃ Gb ⊃ Gc и Da ⊃ Db ⊃ Dc; группы: IIC ⊃ IIB ⊃ IIA и IIIC ⊃ IIIB ⊃ IIIA; температурные классы: T6 ⊃ T5 ⊃ T4 ⊃ T3 ⊃ T2 ⊃ T1."
    },
    {
      "id": "ex-t-min-ip",
      "text": "Для пылевых сред Ex t: для зон 20 и 21 (а также подгруппы IIIC) степень защиты оболочки не ниже IP6X; для зоны 22 (IIIA/IIIB) — не ниже IP5X."
    },
    {
      "id": "ex-e-min-ip",
      "text": "Для повышенной защиты Ex e: для неизолированных токоведущих частей — не ниже IP54; для изолированных — не ниже IP44 (на открытом воздухе обычно не ниже IP54/IP65)."
    },
    {
      "id": "gland-ex-cert",
      "text": "Кабельный ввод должен иметь собственный сертификат Ex, соответствующий виду взрывозащиты оболочки (например, Ex db), и обеспечивать степень защиты не ниже IP всей оболочки."
    }
  ],
  "ip_letters": {
    "A": {
      "people": "тыльная сторона руки Ø 50 мм",
      "min_code": "1X"
    },
    "B": {
      "people": "палец Ø 12 мм",
      "min_code": "2X"
    },
    "C": {
      "people": "инструмент Ø 2,5 мм",
      "min_code": "3X"
    },
    "D": {
      "people": "проволока Ø 1,0 мм",
      "min_code": "4X"
    },
    "H": "высоковольтная аппаратура (свыше 1 кВ)",
    "M": "испытание при движущихся частях",
    "S": "испытание при неподвижных частях",
    "W": "погодные условия"
  }
};
  function parseIp(value){
    let raw = String(value == null ? '' : value).trim().toUpperCase();
    if (/^\d{1,2}$/.test(raw)) raw = 'IP' + raw;
    const m = raw.match(/^IP\s*([0-9X])\s*([0-9X])\s*([A-Z]?)\s*([A-Z]?)$/);
    if (!m) return null;
    const firstCode = m[1], secondCode = m[2];
    const first = firstCode === 'X' ? null : DATA.ip_first.find(x => String(x.code) === firstCode) || null;
    const second = secondCode === 'X' ? null : DATA.ip_second.find(x => String(x.code) === secondCode) || null;
    return {code: 'IP' + firstCode + secondCode, firstCode, secondCode, first, second, letters: [m[3], m[4]].filter(Boolean)};
  }
  function minExIp(zone){
    const z = Number(zone);
    if (z === 20 || z === 21) return 'IP6X';
    if (z === 22) return 'IP5X';
    return null;
  }
  function api(){ return DATA; }
  root.EAIPExReference = {version: DATA.schema_version, parseIp, minExIp, data: api, ipFirst: DATA.ip_first, ipSecond: DATA.ip_second, exLevels: DATA.ex_levels, exProtection: DATA.ex_protection, exTemp: DATA.ex_temp_classes, compatibility: DATA.compatibility, ipLetters: DATA.ip_letters, exEnclosures: DATA.ex_enclosures.items, exEnclosureMeta: DATA.ex_enclosures.meta, exEnclosuresEatonExcell: DATA.ex_enclosures_eaton_excell.items, exEnclosureMetaExcell: DATA.ex_enclosures_eaton_excell.meta, exEnclosuresEatonGhg64: DATA.ex_enclosures_eaton_ghg64.items, exEnclosureMetaGhg64: DATA.ex_enclosures_eaton_ghg64.meta};
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
