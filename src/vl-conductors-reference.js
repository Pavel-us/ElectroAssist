/* Справочник неизолированных проводов ВЛ АС / АЖ / АН / ПС (ГОСТ 839-2019, ПУЭ, ТУ 14-4-661-91).
 * Данные перенесены из справочника проекта; внешние ссылки не входят. */
(function(root){
  const DATA = {
  "schema_version": "1.0",
  "source": "Bare_Conductors_VL_AS_AZh_Steel_ElectroAssist",
  "standards": [
    "ГОСТ 839-2019",
    "ПУЭ 7-е изд. гл. 1.3, 2.5",
    "ТУ 14-4-661-91"
  ],
  "classification": [
    {
      "mark": "А",
      "construction": "Однородный провод из алюминиевых проволок (марки АЕ)",
      "application": "ВЛ на суше в районах с атмосферой типов I и II (содержание SO₂ ≤ 150 мг/м²·сут)."
    },
    {
      "mark": "АС",
      "construction": "Сталеалюминиевый: стальной оцинкованный сердечник + повивы алюминиевых проволок",
      "application": "Магистральные и распределительные ВЛ всех классов напряжения; повышенная механическая прочность."
    },
    {
      "mark": "АСКС / АСКП / АСК",
      "construction": "Сталеалюминиевый коррозионностойкий: сердечник заполнен нейтральной смазкой (С) или покрыт полиэтиленом (П)",
      "application": "Побережья морей, солёных озёр, промышленные районы (атмосфера типов II и III)."
    },
    {
      "mark": "АН / АЖ",
      "construction": "Однородный провод из термообработанного алюминиевого сплава: АН — нормальной прочности, АЖ — повышенной прочности (жёсткий)",
      "application": "ВЛ в районах с повышенными гололёдно-ветровыми нагрузками и большими пролётами (где важна прочность без стального сердечника)."
    },
    {
      "mark": "ПС",
      "construction": "Стальной многопроволочный витой провод из оцинкованной проволоки (ТУ 14-4-661-91)",
      "application": "Маломощные ответвления ВЛ, заземление опор и кабельных магистралей, растяжки, грозозащитные тросы."
    }
  ],
  "ac": [
    {
      "model": "АС 10/1,8",
      "type": "AS",
      "aluminum_section_mm2": 10.0,
      "steel_section_mm2": 1.8,
      "construction": "6×1,50 / 1×1,50",
      "diameter_mm": 4.5,
      "r20_ohm_km": 2.7064,
      "breaking_force_n": 4089.0,
      "mass_kg_km": 42.7,
      "ampacity_outdoor_a": 84.0,
      "ampacity_indoor_a": 53.0,
      "standard": "ГОСТ 839-2019"
    },
    {
      "model": "АС 16/2,7",
      "type": "AS",
      "aluminum_section_mm2": 16.0,
      "steel_section_mm2": 2.7,
      "construction": "6×1,85 / 1×1,85",
      "diameter_mm": 5.6,
      "r20_ohm_km": 1.7818,
      "breaking_force_n": 6220.0,
      "mass_kg_km": 64.9,
      "ampacity_outdoor_a": 111.0,
      "ampacity_indoor_a": 79.0,
      "standard": "ГОСТ 839-2019"
    },
    {
      "model": "АС 25/4,2",
      "type": "AS",
      "aluminum_section_mm2": 25.0,
      "steel_section_mm2": 4.2,
      "construction": "6×2,30 / 1×2,30",
      "diameter_mm": 6.9,
      "r20_ohm_km": 1.1521,
      "breaking_force_n": 9296.0,
      "mass_kg_km": 100.3,
      "ampacity_outdoor_a": 142.0,
      "ampacity_indoor_a": 109.0,
      "standard": "ГОСТ 839-2019"
    },
    {
      "model": "АС 35/6,2",
      "type": "AS",
      "aluminum_section_mm2": 35.0,
      "steel_section_mm2": 6.2,
      "construction": "6×2,80 / 1×2,80",
      "diameter_mm": 8.4,
      "r20_ohm_km": 0.7774,
      "breaking_force_n": 13524.0,
      "mass_kg_km": 148.0,
      "ampacity_outdoor_a": 175.0,
      "ampacity_indoor_a": 135.0,
      "standard": "ГОСТ 839-2019"
    },
    {
      "model": "АС 50/8,0",
      "type": "AS",
      "aluminum_section_mm2": 50.0,
      "steel_section_mm2": 8.0,
      "construction": "6×3,20 / 1×3,20",
      "diameter_mm": 9.6,
      "r20_ohm_km": 0.5951,
      "breaking_force_n": 17112.0,
      "mass_kg_km": 195.0,
      "ampacity_outdoor_a": 210.0,
      "ampacity_indoor_a": 165.0,
      "standard": "ГОСТ 839-2019"
    },
    {
      "model": "АС 70/11",
      "type": "AS",
      "aluminum_section_mm2": 70.0,
      "steel_section_mm2": 11.0,
      "construction": "6×3,80 / 1×3,80",
      "diameter_mm": 11.4,
      "r20_ohm_km": 0.4218,
      "breaking_force_n": 24130.0,
      "mass_kg_km": 276.0,
      "ampacity_outdoor_a": 265.0,
      "ampacity_indoor_a": 210.0,
      "standard": "ГОСТ 839-2019"
    },
    {
      "model": "АС 95/16",
      "type": "AS",
      "aluminum_section_mm2": 95.0,
      "steel_section_mm2": 16.0,
      "construction": "6×4,50 / 1×4,50",
      "diameter_mm": 13.5,
      "r20_ohm_km": 0.3007,
      "breaking_force_n": 33369.0,
      "mass_kg_km": 385.0,
      "ampacity_outdoor_a": 330.0,
      "ampacity_indoor_a": 260.0,
      "standard": "ГОСТ 839-2019"
    },
    {
      "model": "АС 120/19",
      "type": "AS",
      "aluminum_section_mm2": 120.0,
      "steel_section_mm2": 19.0,
      "construction": "26×2,40 / 7×1,85",
      "diameter_mm": 15.2,
      "r20_ohm_km": 0.244,
      "breaking_force_n": 41521.0,
      "mass_kg_km": 471.0,
      "ampacity_outdoor_a": 390.0,
      "ampacity_indoor_a": 313.0,
      "standard": "ГОСТ 839-2019"
    },
    {
      "model": "АС 120/27",
      "type": "AS",
      "aluminum_section_mm2": 120.0,
      "steel_section_mm2": 27.0,
      "construction": "30×2,20 / 7×2,20",
      "diameter_mm": 15.4,
      "r20_ohm_km": 0.2531,
      "breaking_force_n": 49465.0,
      "mass_kg_km": 528.0,
      "ampacity_outdoor_a": 375.0,
      "ampacity_indoor_a": null,
      "standard": "ГОСТ 839-2019"
    },
    {
      "model": "АС 150/19",
      "type": "AS",
      "aluminum_section_mm2": 150.0,
      "steel_section_mm2": 19.0,
      "construction": "24×2,80 / 7×1,85",
      "diameter_mm": 16.8,
      "r20_ohm_km": 0.1957,
      "breaking_force_n": 46146.0,
      "mass_kg_km": 548.0,
      "ampacity_outdoor_a": 450.0,
      "ampacity_indoor_a": 365.0,
      "standard": "ГОСТ 839-2019"
    },
    {
      "model": "АС 150/24",
      "type": "AS",
      "aluminum_section_mm2": 150.0,
      "steel_section_mm2": 24.0,
      "construction": "26×2,70 / 7×2,10",
      "diameter_mm": 17.1,
      "r20_ohm_km": 0.1928,
      "breaking_force_n": 52199.0,
      "mass_kg_km": 601.0,
      "ampacity_outdoor_a": 450.0,
      "ampacity_indoor_a": 365.0,
      "standard": "ГОСТ 839-2019"
    },
    {
      "model": "АС 150/34",
      "type": "AS",
      "aluminum_section_mm2": 150.0,
      "steel_section_mm2": 34.0,
      "construction": "30×2,50 / 7×2,50",
      "diameter_mm": 17.5,
      "r20_ohm_km": 0.1959,
      "breaking_force_n": 62965.0,
      "mass_kg_km": 676.0,
      "ampacity_outdoor_a": 450.0,
      "ampacity_indoor_a": null,
      "standard": "ГОСТ 839-2019"
    },
    {
      "model": "АС 185/24",
      "type": "AS",
      "aluminum_section_mm2": 185.0,
      "steel_section_mm2": 24.0,
      "construction": "24×3,15 / 7×2,10",
      "diameter_mm": 18.9,
      "r20_ohm_km": 0.1546,
      "breaking_force_n": 58478.0,
      "mass_kg_km": 692.0,
      "ampacity_outdoor_a": 520.0,
      "ampacity_indoor_a": 430.0,
      "standard": "ГОСТ 839-2019"
    },
    {
      "model": "АС 185/29",
      "type": "AS",
      "aluminum_section_mm2": 185.0,
      "steel_section_mm2": 29.0,
      "construction": "26×3,00 / 7×2,30",
      "diameter_mm": 19.0,
      "r20_ohm_km": 0.1562,
      "breaking_force_n": 63941.0,
      "mass_kg_km": 736.0,
      "ampacity_outdoor_a": 510.0,
      "ampacity_indoor_a": 425.0,
      "standard": "ГОСТ 839-2019"
    },
    {
      "model": "АС 240/32",
      "type": "AS",
      "aluminum_section_mm2": 240.0,
      "steel_section_mm2": 32.0,
      "construction": "24×3,60 / 7×2,40",
      "diameter_mm": 21.6,
      "r20_ohm_km": 0.1182,
      "breaking_force_n": 75050.0,
      "mass_kg_km": 921.0,
      "ampacity_outdoor_a": 605.0,
      "ampacity_indoor_a": 505.0,
      "standard": "ГОСТ 839-2019"
    },
    {
      "model": "АС 240/39",
      "type": "AS",
      "aluminum_section_mm2": 240.0,
      "steel_section_mm2": 39.0,
      "construction": "26×3,40 / 7×2,65",
      "diameter_mm": 21.6,
      "r20_ohm_km": 0.1216,
      "breaking_force_n": 80895.0,
      "mass_kg_km": 952.0,
      "ampacity_outdoor_a": 610.0,
      "ampacity_indoor_a": 510.0,
      "standard": "ГОСТ 839-2019"
    },
    {
      "model": "АС 300/39",
      "type": "AS",
      "aluminum_section_mm2": 300.0,
      "steel_section_mm2": 39.0,
      "construction": "24×4,00 / 7×2,65",
      "diameter_mm": 24.0,
      "r20_ohm_km": 0.0958,
      "breaking_force_n": 91810.0,
      "mass_kg_km": 1132.0,
      "ampacity_outdoor_a": 710.0,
      "ampacity_indoor_a": 590.0,
      "standard": "ГОСТ 839-2019"
    },
    {
      "model": "АС 400/51",
      "type": "AS",
      "aluminum_section_mm2": 400.0,
      "steel_section_mm2": 51.0,
      "construction": "54×3,05 / 7×3,05",
      "diameter_mm": 27.5,
      "r20_ohm_km": 0.0736,
      "breaking_force_n": 120481.0,
      "mass_kg_km": 1490.0,
      "ampacity_outdoor_a": 835.0,
      "ampacity_indoor_a": 695.0,
      "standard": "ГОСТ 839-2019"
    },
    {
      "model": "АС 500/64",
      "type": "AS",
      "aluminum_section_mm2": 500.0,
      "steel_section_mm2": 64.0,
      "construction": "54×3,40 / 7×3,40",
      "diameter_mm": 30.6,
      "r20_ohm_km": 0.0593,
      "breaking_force_n": 147800.0,
      "mass_kg_km": 1852.0,
      "ampacity_outdoor_a": 960.0,
      "ampacity_indoor_a": 800.0,
      "standard": "ГОСТ 839-2019"
    }
  ],
  "azh_an": [
    {
      "section_mm2": 16.0,
      "construction": "7 × 1,70",
      "diameter_mm": 5.1,
      "r20_azh_ohm_km": 2.07,
      "r20_an_ohm_km": 1.91,
      "breaking_azh_n": 4440.0,
      "breaking_an_n": 3255.0,
      "mass_kg_km": 44.1,
      "standard": "ГОСТ 839-2019"
    },
    {
      "section_mm2": 25.0,
      "construction": "7 × 2,12",
      "diameter_mm": 6.4,
      "r20_azh_ohm_km": 1.33,
      "r20_an_ohm_km": 1.29,
      "breaking_azh_n": 6904.0,
      "breaking_an_n": 5060.0,
      "mass_kg_km": 68.6,
      "standard": "ГОСТ 839-2019"
    },
    {
      "section_mm2": 35.0,
      "construction": "7 × 2,50",
      "diameter_mm": 7.5,
      "r20_azh_ohm_km": 0.96,
      "r20_an_ohm_km": 0.884,
      "breaking_azh_n": 9610.0,
      "breaking_an_n": 7051.0,
      "mass_kg_km": 95.5,
      "standard": "ГОСТ 839-2019"
    },
    {
      "section_mm2": 50.0,
      "construction": "7 × 3,00",
      "diameter_mm": 9.0,
      "r20_azh_ohm_km": 0.665,
      "r20_an_ohm_km": 0.614,
      "breaking_azh_n": 13837.0,
      "breaking_an_n": 10150.0,
      "mass_kg_km": 137.5,
      "standard": "ГОСТ 839-2019"
    },
    {
      "section_mm2": 70.0,
      "construction": "7 × 3,55",
      "diameter_mm": 10.7,
      "r20_azh_ohm_km": 0.475,
      "r20_an_ohm_km": 0.434,
      "breaking_azh_n": 19368.0,
      "breaking_an_n": 14200.0,
      "mass_kg_km": 192.8,
      "standard": "ГОСТ 839-2019"
    },
    {
      "section_mm2": 95.0,
      "construction": "7 × 4,12",
      "diameter_mm": 12.4,
      "r20_azh_ohm_km": 0.353,
      "r20_an_ohm_km": 0.326,
      "breaking_azh_n": 26076.0,
      "breaking_an_n": 19123.0,
      "mass_kg_km": 259.3,
      "standard": "ГОСТ 839-2019"
    },
    {
      "section_mm2": 120.0,
      "construction": "19 × 2,80",
      "diameter_mm": 14.0,
      "r20_azh_ohm_km": 0.283,
      "r20_an_ohm_km": 0.26,
      "breaking_azh_n": 32705.0,
      "breaking_an_n": 23977.0,
      "mass_kg_km": 326.0,
      "standard": "ГОСТ 839-2019"
    },
    {
      "section_mm2": 150.0,
      "construction": "19 × 3,15",
      "diameter_mm": 15.8,
      "r20_azh_ohm_km": 0.223,
      "r20_an_ohm_km": 0.206,
      "breaking_azh_n": 41365.0,
      "breaking_an_n": 30390.0,
      "mass_kg_km": 412.6,
      "standard": "ГОСТ 839-2019"
    },
    {
      "section_mm2": 185.0,
      "construction": "19 × 3,55",
      "diameter_mm": 17.8,
      "r20_azh_ohm_km": 0.176,
      "r20_an_ohm_km": 0.162,
      "breaking_azh_n": 52535.0,
      "breaking_an_n": 38525.0,
      "mass_kg_km": 524.0,
      "standard": "ГОСТ 839-2019"
    },
    {
      "section_mm2": 240.0,
      "construction": "19 × 4,00",
      "diameter_mm": 20.0,
      "r20_azh_ohm_km": 0.138,
      "r20_an_ohm_km": 0.127,
      "breaking_azh_n": 66697.0,
      "breaking_an_n": 48910.0,
      "mass_kg_km": 665.3,
      "standard": "ГОСТ 839-2019"
    }
  ],
  "ps": [
    {
      "model": "ПС-25",
      "type": "steel",
      "section_mm2": 24.6,
      "construction": "5 проволок",
      "diameter_mm": 6.8,
      "breaking_force_n": 14994.0,
      "mass_kg_km": 194.3,
      "ampacity_a": 60.0,
      "standard": "ТУ 14-4-661-91 / ПУЭ табл. 1.3.33"
    },
    {
      "model": "ПС-35",
      "type": "steel",
      "section_mm2": 34.4,
      "construction": "1 + 6 проволок",
      "diameter_mm": 7.5,
      "breaking_force_n": 20960.0,
      "mass_kg_km": 272.0,
      "ampacity_a": 75.0,
      "standard": "ТУ 14-4-661-91 / ПУЭ табл. 1.3.33"
    },
    {
      "model": "ПС-50",
      "type": "steel",
      "section_mm2": 49.4,
      "construction": "3 + 9 проволок",
      "diameter_mm": 9.2,
      "breaking_force_n": 30100.0,
      "mass_kg_km": 389.4,
      "ampacity_a": 90.0,
      "standard": "ТУ 14-4-661-91 / ПУЭ табл. 1.3.33"
    },
    {
      "model": "ПС-70",
      "type": "steel",
      "section_mm2": 76.4,
      "construction": "1 + 6 + 12 пров.",
      "diameter_mm": 11.5,
      "breaking_force_n": 46158.0,
      "mass_kg_km": 616.6,
      "ampacity_a": 125.0,
      "standard": "ТУ 14-4-661-91 / ПУЭ табл. 1.3.33"
    },
    {
      "model": "ПС-95",
      "type": "steel",
      "section_mm2": 95.0,
      "construction": "19 проволок",
      "diameter_mm": 13.0,
      "breaking_force_n": 57500.0,
      "mass_kg_km": 755.0,
      "ampacity_a": 135.0,
      "standard": "ТУ 14-4-661-91 / ПУЭ табл. 1.3.33"
    }
  ],
  "temperature_factors": [
    {
      "air_temp_c": "≤ −5",
      "factor": 1.29
    },
    {
      "air_temp_c": "0",
      "factor": 1.24
    },
    {
      "air_temp_c": "+5",
      "factor": 1.2
    },
    {
      "air_temp_c": "+10",
      "factor": 1.15
    },
    {
      "air_temp_c": "+15",
      "factor": 1.11
    },
    {
      "air_temp_c": "+20",
      "factor": 1.05
    },
    {
      "air_temp_c": "+25",
      "factor": 1.0
    },
    {
      "air_temp_c": "+30",
      "factor": 0.94
    },
    {
      "air_temp_c": "+35",
      "factor": 0.88
    },
    {
      "air_temp_c": "+40",
      "factor": 0.81
    },
    {
      "air_temp_c": "+45",
      "factor": 0.74
    },
    {
      "air_temp_c": "+50",
      "factor": 0.67
    }
  ],
  "formulas_note": "R_T = R20·[1+α·(T−20)], α=0,00403 1/°C (Al, АЖ/АН), 0,0045 1/°C (сталь); ПУЭ Iдоп приняты при воздухе +25 °C и проводе +70 °C."
};
  function items(){
    const out = [];
    for (const x of DATA.ac) out.push(Object.assign({brand:'АС', kind:'AS', section_mm2:x.aluminum_section_mm2}, x));
    for (const x of DATA.azh_an) {
      out.push({brand:'АЖ', kind:'AJ', model:'АЖ ' + x.section_mm2, section_mm2:x.section_mm2, construction:x.construction, diameter_mm:x.diameter_mm, r20_ohm_km:x.r20_azh_ohm_km, breaking_force_n:x.breaking_azh_n, mass_kg_km:x.mass_kg_km, ampacity_outdoor_a:null, ampacity_indoor_a:null, standard:x.standard});
      out.push({brand:'АН', kind:'AN', model:'АН ' + x.section_mm2, section_mm2:x.section_mm2, construction:x.construction, diameter_mm:x.diameter_mm, r20_ohm_km:x.r20_an_ohm_km, breaking_force_n:x.breaking_an_n, mass_kg_km:x.mass_kg_km, ampacity_outdoor_a:null, ampacity_indoor_a:null, standard:x.standard});
    }
    for (const x of DATA.ps) out.push(Object.assign({brand:'ПС', kind:'steel', model:x.model, ampacity_outdoor_a:x.ampacity_a, ampacity_indoor_a:null, r20_ohm_km:null}, x));
    return out;
  }
  function filter(opts){
    const o = opts || {};
    return items().filter(x => {
      if (o.brands && o.brands.length && !o.brands.includes(x.brand)) return false;
      if (o.minSection != null && !(x.section_mm2 >= o.minSection)) return false;
      if (o.minDiameter != null && !(x.diameter_mm >= o.minDiameter)) return false;
      return true;
    });
  }
  root.EAVlConductorsReference = {version: DATA.schema_version, items, filter, data: () => DATA, classification: DATA.classification, temperatureFactors: DATA.temperature_factors};
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
