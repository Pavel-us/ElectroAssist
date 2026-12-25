/* Справочник коаксиальных и оптических кабелей: Z0, VF, затухание и радиусы изгиба.
 * Данные перенесены из справочника проекта; внешние ссылки не входят. */
(function(root){
  const DATA = {
    "schema_version": "1.0",
    "source": "Coax_Optical_Attenuation_Impedance_ElectroAssist",
    "coax": [
      {
        "model": "РК 50-2-11 / RG-174",
        "z0_ohm": 50,
        "vf": 0.66,
        "c_pf_m": 101,
        "attenuation_db_100m": {
          "10": 11,
          "100": 28,
          "400": 57,
          "1000": 98,
          "2400": 165
        },
        "standard": "ГОСТ 11326.0-78 / MIL-C-17"
      },
      {
        "model": "РК 50-3-11 / RG-58C/U",
        "z0_ohm": 50,
        "vf": 0.66,
        "c_pf_m": 101,
        "attenuation_db_100m": {
          "10": 4.6,
          "100": 15.7,
          "400": 32.8,
          "1000": 56,
          "2400": 95
        },
        "standard": "ГОСТ 11326.0-78 / MIL-C-17"
      },
      {
        "model": "LMR-195",
        "z0_ohm": 50,
        "vf": 0.8,
        "c_pf_m": 83.3,
        "attenuation_db_100m": {
          "10": 3.2,
          "100": 11.5,
          "400": 23.6,
          "1000": 38.4,
          "2400": 61
        },
        "standard": "ГОСТ 11326.0-78 / MIL-C-17"
      },
      {
        "model": "РК 50-7-11 / RG-213",
        "z0_ohm": 50,
        "vf": 0.66,
        "c_pf_m": 101,
        "attenuation_db_100m": {
          "10": 1.8,
          "100": 6.2,
          "400": 13.5,
          "1000": 24.5,
          "2400": 43
        },
        "standard": "ГОСТ 11326.0-78 / MIL-C-17"
      },
      {
        "model": "LMR-400 (вспененный ПЭ)",
        "z0_ohm": 50,
        "vf": 0.85,
        "c_pf_m": 78.4,
        "attenuation_db_100m": {
          "10": 1.2,
          "100": 3.9,
          "400": 8.2,
          "1000": 13.5,
          "2400": 21.8
        },
        "standard": "ГОСТ 11326.0-78 / MIL-C-17"
      },
      {
        "model": "РК 75-3,7-11 / RG-59B/U",
        "z0_ohm": 75,
        "vf": 0.66,
        "c_pf_m": 67,
        "attenuation_db_100m": {
          "10": 3.6,
          "100": 11.2,
          "400": 23,
          "1000": 39.4,
          "2400": 65
        },
        "standard": "ГОСТ 11326.0-78 / MIL-C-17"
      },
      {
        "model": "РК 75-4,8-31ф / RG-6 (FPE)",
        "z0_ohm": 75,
        "vf": 0.82,
        "c_pf_m": 53,
        "attenuation_db_100m": {
          "10": 1.9,
          "100": 6.6,
          "400": 14.1,
          "1000": 21.5,
          "2400": 34
        },
        "standard": "ГОСТ 11326.0-78 / MIL-C-17"
      },
      {
        "model": "РК 75-7-31ф / RG-11 (FPE)",
        "z0_ohm": 75,
        "vf": 0.84,
        "c_pf_m": 50,
        "attenuation_db_100m": {
          "10": 1.4,
          "100": 4.9,
          "400": 10.5,
          "1000": 16.5,
          "2400": 26.5
        },
        "standard": "ГОСТ 11326.0-78 / MIL-C-17"
      },
      {
        "model": "LMR-300-75 (75 Ом)",
        "z0_ohm": 75,
        "vf": 0.85,
        "c_pf_m": 52.3,
        "attenuation_db_100m": {
          "30": 3.2,
          "50": 4.1,
          "150": 7.2,
          "220": 8.8,
          "450": 12.7,
          "900": 18.2,
          "1500": 23.9,
          "1800": 26.4,
          "2000": 27.9,
          "2500": 31.5
        },
        "max_frequency_mhz": 2500,
        "bend_radius_install_mm": 22.2,
        "bend_radius_repeated_mm": 76.2,
        "operating_temp_c": "-40…+85",
        "construction": "внутренний проводник 1,12 мм; вспененный ПЭ 4,83 мм; алюминиевая лента 4,98 мм; оплётка 5,72 мм; оболочка PE 7,62 мм",
        "standard": "Times Microwave LMR-300-75 datasheet"
      }
    ],
    "single_mode": [
      {
        "class": "ITU-T G.652.B",
        "wavelengths_nm": "1310 / 1550 / 1625",
        "alpha_1310_db_km": 0.4,
        "alpha_1383_db_km": null,
        "alpha_1550_db_km": 0.35,
        "min_bend_mm": 30,
        "purpose": "Стандартное SMF (с водяным пиком на 1383 нм).",
        "standard": "ITU-T G.652/G.655/G.657"
      },
      {
        "class": "ITU-T G.652.D (OS2)",
        "wavelengths_nm": "1260 – 1625",
        "alpha_1310_db_km": 0.4,
        "alpha_1383_db_km": 0.4,
        "alpha_1550_db_km": 0.3,
        "min_bend_mm": 30,
        "purpose": "Базовое магистральное волокно (LWP, CWDM/DWDM).",
        "standard": "ITU-T G.652/G.655/G.657"
      },
      {
        "class": "ITU-T G.655 (NZDSF)",
        "wavelengths_nm": "1530 – 1625",
        "alpha_1310_db_km": null,
        "alpha_1383_db_km": null,
        "alpha_1550_db_km": 0.35,
        "min_bend_mm": 30,
        "purpose": "С ненулевой смещённой дисперсией для систем DWDM.",
        "standard": "ITU-T G.652/G.655/G.657"
      },
      {
        "class": "ITU-T G.657.A1",
        "wavelengths_nm": "1260 – 1625",
        "alpha_1310_db_km": 0.4,
        "alpha_1383_db_km": 0.4,
        "alpha_1550_db_km": 0.3,
        "min_bend_mm": 10,
        "purpose": "Стойкое к изгибам (полностью совместимо с G.652.D).",
        "standard": "ITU-T G.652/G.655/G.657"
      },
      {
        "class": "ITU-T G.657.A2",
        "wavelengths_nm": "1260 – 1625",
        "alpha_1310_db_km": 0.4,
        "alpha_1383_db_km": 0.4,
        "alpha_1550_db_km": 0.3,
        "min_bend_mm": 7.5,
        "purpose": "Внутренняя прокладка FTTH/FTTx и кроссы высокой плотности.",
        "standard": "ITU-T G.652/G.655/G.657"
      },
      {
        "class": "ITU-T G.657.B3",
        "wavelengths_nm": "1310 / 1550 / 1625",
        "alpha_1310_db_km": 0.4,
        "alpha_1383_db_km": null,
        "alpha_1550_db_km": 0.3,
        "min_bend_mm": 5,
        "purpose": "Экстремально малые изгибы в стеснённых коробах/муфтах.",
        "standard": "ITU-T G.652/G.655/G.657"
      }
    ],
    "multi_mode": [
      {
        "class": "OM1",
        "core_cladding_um": "62,5 / 125",
        "alpha_850_db_km": 3.5,
        "alpha_1300_db_km": 1.5,
        "ofl_850_1300_mhz_km": "200 / 500",
        "emb_850_mhz_km": "Не норм.",
        "reach_10g_sr": "33 м",
        "reach_100g_sr4": "—",
        "standard": "ISO/IEC 11801 / ITU-T G.651.1"
      },
      {
        "class": "OM2",
        "core_cladding_um": "50 / 125",
        "alpha_850_db_km": 3.5,
        "alpha_1300_db_km": 1.5,
        "ofl_850_1300_mhz_km": "500 / 500",
        "emb_850_mhz_km": "Не норм.",
        "reach_10g_sr": "82 м",
        "reach_100g_sr4": "—",
        "standard": "ISO/IEC 11801 / ITU-T G.651.1"
      },
      {
        "class": "OM3",
        "core_cladding_um": "50 / 125",
        "alpha_850_db_km": 3,
        "alpha_1300_db_km": 1.5,
        "ofl_850_1300_mhz_km": "1500 / 500",
        "emb_850_mhz_km": "2000",
        "reach_10g_sr": "300 м",
        "reach_100g_sr4": "70 м",
        "standard": "ISO/IEC 11801 / ITU-T G.651.1"
      },
      {
        "class": "OM4",
        "core_cladding_um": "50 / 125",
        "alpha_850_db_km": 3,
        "alpha_1300_db_km": 1.5,
        "ofl_850_1300_mhz_km": "3500 / 500",
        "emb_850_mhz_km": "4700",
        "reach_10g_sr": "400 м (550*)",
        "reach_100g_sr4": "100 м (150*)",
        "standard": "ISO/IEC 11801 / ITU-T G.651.1"
      },
      {
        "class": "OM5",
        "core_cladding_um": "50 / 125",
        "alpha_850_db_km": 3,
        "alpha_1300_db_km": 1.5,
        "ofl_850_1300_mhz_km": "3500 / 500",
        "emb_850_mhz_km": "4700 (2470@953)",
        "reach_10g_sr": "400 м (550*)",
        "reach_100g_sr4": "100 м (150*)",
        "standard": "ISO/IEC 11801 / ITU-T G.651.1"
      }
    ],
    "vendor_fibers": [
      {
        "manufacturer": "Corning",
        "product": "ClearCurve OM4",
        "fiber_class": "OM4 (ISO/IEC 11801 Type OM4; IEC 60793-2-10 A1a.3)",
        "alpha_850_db_km": 2.3,
        "alpha_1300_db_km": 0.6,
        "emb_850_mhz_km": 4700,
        "ofl_850_1300_mhz_km": "3500 / 500",
        "macrobend_15mm_2turn_db": "850 нм ≤ 0,1; 1300 нм ≤ 0,3",
        "macrobend_7_5mm_2turn_db": "850 нм ≤ 0,2; 1300 нм ≤ 0,5",
        "operating_temp_c": "-60…+85",
        "core_cladding_um": "50 / 125",
        "standard": "Corning PI-1468 (07.2014)",
        "purpose": "Многомодовое laser-optimized волокно с повышенной стойкостью к макроизгибам"
      },
      {
        "manufacturer": "Corning",
        "product": "ClearCurve OM3",
        "fiber_class": "OM3 (ISO/IEC 11801 Type OM3; IEC 60793-2-10 A1a.2)",
        "alpha_850_db_km": 2.3,
        "alpha_1300_db_km": 0.6,
        "emb_850_mhz_km": 2000,
        "ofl_850_1300_mhz_km": "1500 / 500",
        "macrobend_15mm_2turn_db": "850 нм ≤ 0,1; 1300 нм ≤ 0,3",
        "macrobend_7_5mm_2turn_db": "850 нм ≤ 0,2; 1300 нм ≤ 0,5",
        "operating_temp_c": "-60…+85",
        "core_cladding_um": "50 / 125",
        "standard": "Corning PI-1468 (07.2014)",
        "purpose": "Многомодовое laser-optimized волокно с повышенной стойкостью к макроизгибам"
      },
      {
        "manufacturer": "Corning",
        "product": "ClearCurve OM2",
        "fiber_class": "OM2 (ISO/IEC 11801 Type OM2; IEC 60793-2-10 A1a.1)",
        "alpha_850_db_km": 2.3,
        "alpha_1300_db_km": 0.6,
        "emb_850_mhz_km": 950,
        "ofl_850_1300_mhz_km": "700 / 500",
        "macrobend_15mm_2turn_db": "850 нм ≤ 0,1; 1300 нм ≤ 0,3",
        "macrobend_7_5mm_2turn_db": "850 нм ≤ 0,2; 1300 нм ≤ 0,5",
        "operating_temp_c": "-60…+85",
        "core_cladding_um": "50 / 125",
        "standard": "Corning PI-1468 (07.2014)",
        "purpose": "Многомодовое волокно с повышенной стойкостью к макроизгибам"
      }
    ],
    "loss_norms": {
      "status": "engineering_guideline",
      "source": "ElectroAssist_RF_Analogs_and_Losses.docx (ориентиры по РД 45.120-2000, ГОСТ Р 54417-2011, ГОСТ 33810-2016)",
      "values": [
        {
          "type": "Сварка оптических волокон",
          "norm_db": "0.03–0.05",
          "max_db": 0.08,
          "calculator_reserve_db": 0.05,
          "note": "Закладывать 0,05 дБ на одну сварку для запаса"
        },
        {
          "type": "Механическое соединение",
          "norm_db": "0.10–0.15",
          "max_db": 0.2,
          "calculator_reserve_db": 0.15,
          "note": "Используется при аварийном восстановлении"
        },
        {
          "type": "Разъёмное соединение (пара)",
          "norm_db": "0.25–0.30",
          "max_db": 0.5,
          "calculator_reserve_db": 0.3,
          "note": "Например, пара LC-LC в кроссе"
        },
        {
          "type": "Пигтейл (заводская сварка)",
          "norm_db": "0.05",
          "max_db": 0.1,
          "calculator_reserve_db": 0.05,
          "note": "Сварка волокна кабеля с пигтейлом в муфте"
        },
        {
          "type": "Макроизгиб (1 точка)",
          "norm_db": "0.10–0.50",
          "max_db": 1,
          "calculator_reserve_db": 0.1,
          "note": "Закладывается как резерв (0,1 дБ на точку)"
        }
      ]
    },
    "coax_analogues": [
      {
        "foreign": "LMR-100 / RG-174",
        "gost": "РК 50-1,5-11 / РК 50-2-11",
        "z_ohm": 50,
        "source": "Каталог Кольчугцветмет / Radioscanner"
      },
      {
        "foreign": "LMR-200 / RG-58",
        "gost": "РК 50-4-11 / РК 50-4-12",
        "z_ohm": 50,
        "source": "Справочник по РК кабелям (Radioscanner)"
      },
      {
        "foreign": "LMR-400 / RG-213",
        "gost": "РК 50-7-22 / РК 50-7-315",
        "z_ohm": 50,
        "source": "Завод «Элитан» / Кабели радиочастотные"
      },
      {
        "foreign": "RG-6 / SAT 50",
        "gost": "РК 75-4-16 / РК 75-5-12",
        "z_ohm": 75,
        "source": "Каталог ГК «Связьстройдеталь»"
      }
    ]
  };
  function attenuationAt(row, fMhz){
    const att = row && row.attenuation_db_100m || {};
    const keys = Object.keys(att).map(Number).filter(x => Number.isFinite(x) && att[String(x)] != null).sort((a,b)=>a-b);
    if (!keys.length || !(fMhz > 0)) return null;
    const lower = [...keys].reverse().find(x => x <= fMhz) || keys[0];
    const base = att[String(lower)];
    return base * Math.pow(fMhz / lower, 0.55);
  }
  root.EACoaxOpticalReference = {version: DATA.schema_version, coax: () => DATA.coax, singleMode: () => DATA.single_mode, multiMode: () => DATA.multi_mode, vendorFibers: () => DATA.vendor_fibers || [], lossNorms: () => DATA.loss_norms || {values: []}, coaxAnalogues: () => DATA.coax_analogues || [], attenuationAt, data: () => DATA};
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
