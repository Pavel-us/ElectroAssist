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
  root.EAIPExReference = {version: DATA.schema_version, parseIp, minExIp, data: api, ipFirst: DATA.ip_first, ipSecond: DATA.ip_second, exLevels: DATA.ex_levels, exProtection: DATA.ex_protection, exTemp: DATA.ex_temp_classes, compatibility: DATA.compatibility, ipLetters: DATA.ip_letters, exEnclosures: DATA.ex_enclosures.items, exEnclosureMeta: DATA.ex_enclosures.meta};
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
