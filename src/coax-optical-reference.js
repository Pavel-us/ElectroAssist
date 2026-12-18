/* Справочник коаксиальных и оптических кабелей: Z0, VF, затухание и радиусы изгиба.
 * Данные перенесены из справочника проекта; внешние ссылки не входят. */
(function(root){
  const DATA = {
  "schema_version": "1.0",
  "source": "Coax_Optical_Attenuation_Impedance_ElectroAssist",
  "coax": [
    {
      "model": "РК 50-2-11 / RG-174",
      "z0_ohm": 50.0,
      "vf": 0.66,
      "c_pf_m": 101.0,
      "attenuation_db_100m": {
        "10": 11.0,
        "100": 28.0,
        "400": 57.0,
        "1000": 98.0,
        "2400": 165.0
      },
      "standard": "ГОСТ 11326.0-78 / MIL-C-17"
    },
    {
      "model": "РК 50-3-11 / RG-58C/U",
      "z0_ohm": 50.0,
      "vf": 0.66,
      "c_pf_m": 101.0,
      "attenuation_db_100m": {
        "10": 4.6,
        "100": 15.7,
        "400": 32.8,
        "1000": 56.0,
        "2400": 95.0
      },
      "standard": "ГОСТ 11326.0-78 / MIL-C-17"
    },
    {
      "model": "LMR-195",
      "z0_ohm": 50.0,
      "vf": 0.8,
      "c_pf_m": 83.3,
      "attenuation_db_100m": {
        "10": 3.2,
        "100": 11.5,
        "400": 23.6,
        "1000": 38.4,
        "2400": 61.0
      },
      "standard": "ГОСТ 11326.0-78 / MIL-C-17"
    },
    {
      "model": "РК 50-7-11 / RG-213",
      "z0_ohm": 50.0,
      "vf": 0.66,
      "c_pf_m": 101.0,
      "attenuation_db_100m": {
        "10": 1.8,
        "100": 6.2,
        "400": 13.5,
        "1000": 24.5,
        "2400": 43.0
      },
      "standard": "ГОСТ 11326.0-78 / MIL-C-17"
    },
    {
      "model": "LMR-400 (вспененный ПЭ)",
      "z0_ohm": 50.0,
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
      "z0_ohm": 75.0,
      "vf": 0.66,
      "c_pf_m": 67.0,
      "attenuation_db_100m": {
        "10": 3.6,
        "100": 11.2,
        "400": 23.0,
        "1000": 39.4,
        "2400": 65.0
      },
      "standard": "ГОСТ 11326.0-78 / MIL-C-17"
    },
    {
      "model": "РК 75-4,8-31ф / RG-6 (FPE)",
      "z0_ohm": 75.0,
      "vf": 0.82,
      "c_pf_m": 53.0,
      "attenuation_db_100m": {
        "10": 1.9,
        "100": 6.6,
        "400": 14.1,
        "1000": 21.5,
        "2400": 34.0
      },
      "standard": "ГОСТ 11326.0-78 / MIL-C-17"
    },
    {
      "model": "РК 75-7-31ф / RG-11 (FPE)",
      "z0_ohm": 75.0,
      "vf": 0.84,
      "c_pf_m": 50.0,
      "attenuation_db_100m": {
        "10": 1.4,
        "100": 4.9,
        "400": 10.5,
        "1000": 16.5,
        "2400": 26.5
      },
      "standard": "ГОСТ 11326.0-78 / MIL-C-17"
    }
  ],
  "single_mode": [
    {
      "class": "ITU-T G.652.B",
      "wavelengths_nm": "1310 / 1550 / 1625",
      "alpha_1310_db_km": 0.4,
      "alpha_1383_db_km": null,
      "alpha_1550_db_km": 0.35,
      "min_bend_mm": 30.0,
      "purpose": "Стандартное SMF (с водяным пиком на 1383 нм).",
      "standard": "ITU-T G.652/G.655/G.657"
    },
    {
      "class": "ITU-T G.652.D (OS2)",
      "wavelengths_nm": "1260 – 1625",
      "alpha_1310_db_km": 0.4,
      "alpha_1383_db_km": 0.4,
      "alpha_1550_db_km": 0.3,
      "min_bend_mm": 30.0,
      "purpose": "Базовое магистральное волокно (LWP, CWDM/DWDM).",
      "standard": "ITU-T G.652/G.655/G.657"
    },
    {
      "class": "ITU-T G.655 (NZDSF)",
      "wavelengths_nm": "1530 – 1625",
      "alpha_1310_db_km": null,
      "alpha_1383_db_km": null,
      "alpha_1550_db_km": 0.35,
      "min_bend_mm": 30.0,
      "purpose": "С ненулевой смещённой дисперсией для систем DWDM.",
      "standard": "ITU-T G.652/G.655/G.657"
    },
    {
      "class": "ITU-T G.657.A1",
      "wavelengths_nm": "1260 – 1625",
      "alpha_1310_db_km": 0.4,
      "alpha_1383_db_km": 0.4,
      "alpha_1550_db_km": 0.3,
      "min_bend_mm": 10.0,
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
      "min_bend_mm": 5.0,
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
      "alpha_850_db_km": 3.0,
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
      "alpha_850_db_km": 3.0,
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
      "alpha_850_db_km": 3.0,
      "alpha_1300_db_km": 1.5,
      "ofl_850_1300_mhz_km": "3500 / 500",
      "emb_850_mhz_km": "4700 (2470@953)",
      "reach_10g_sr": "400 м (550*)",
      "reach_100g_sr4": "100 м (150*)",
      "standard": "ISO/IEC 11801 / ITU-T G.651.1"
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
  root.EACoaxOpticalReference = {version: DATA.schema_version, coax: () => DATA.coax, singleMode: () => DATA.single_mode, multiMode: () => DATA.multi_mode, attenuationAt, data: () => DATA};
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
