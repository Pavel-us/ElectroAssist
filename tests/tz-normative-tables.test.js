'use strict';
/* The normative tables that were added to close the profile gaps.
 *
 * The test checks the values of the tables against the primary sources and
 * the behaviour of the profile: the field set and the values follow the
 * selected normative, the tables of another standard are never substituted,
 * and a profile without a verified table refuses the calculation.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const { T, vals, fieldOptions, toolProfile, fieldActive } = require('../src/core2.js');
global.window=global;
require('../src/normative-extra-data.js');
require('../src/normative.js');
const registry = fs.readFileSync(path.join(ROOT, 'docs/NORMATIVE_SOURCES_R106.md'), 'utf8');

const tool = id => T.find(t => t.id === id);
const rows = (id, input) => tool(id).fn(vals(tool(id), input));
const rowValue = (list, label) => {
  const row = list.find(r => r[0] === label);
  return row ? row[1] : undefined;
};

/* ПУЭ 6/7, table 1.3.29, printed p. 36: construction ratios and both
 * current columns for every ACSR option. A dash remains unavailable. */
const PUE_AS_CONSTRUCTION_TABLE = {
  '10': [['10/1,8', 84, 53]],
  '16': [['16/2,7', 111, 79]],
  '25': [['25/4,2', 142, 109]],
  '35': [['35/6,2', 175, 135]],
  '50': [['50/8', 210, 165]],
  '70': [['70/11', 265, 210]],
  '95': [['95/16', 330, 260]],
  '120': [['120/19', 390, 313], ['120/27', 375, null]],
  '150': [['150/19', 450, 365], ['150/24', 450, 365], ['150/34', 450, null]],
  '185': [['185/24', 520, 430], ['185/29', 510, 425], ['185/43', 515, null]],
  '240': [['240/32', 605, 505], ['240/39', 610, 505], ['240/56', 610, null]],
  '300': [['300/39', 710, 600], ['300/48', 690, 585], ['300/66', 680, null]],
  '330': [['330/27', 730, null]],
  '400': [['400/22', 830, 713], ['400/51', 825, 705], ['400/64', 860, null]],
  '500': [['500/27', 960, 830], ['500/64', 945, 815]],
  '600': [['600/72', 1050, 920]],
  '700': [['700/86', 1180, 1040]]
};

{
  const current = tool('bare_wire_ampacity_pue');
  for (const [section, constructions] of Object.entries(PUE_AS_CONSTRUCTION_TABLE)) {
    const options = fieldOptions(current, { normProfile: 'pue', kind: 'AS', S: section }, 'construction', []);
    assert.deepEqual(options.map(option => option[0]), constructions.map(([construction]) => construction),
      `available ACSR constructions at ${section} mm²`);
    for (const [construction, outside, inside] of constructions) {
      for (const [place, expected] of [['out', outside], ['in', inside]]) {
        const result = rows('bare_wire_ampacity_pue', { normProfile: 'pue', kind: 'AS', S: section, construction, place, ta: 25 });
        assert.equal(rowValue(result, 'Конструкция провода АС'), `${construction} мм² (алюминий/сталь)`,
          `the result identifies ACSR construction ${construction}`);
        if (expected === null) {
          assert.equal(rowValue(result, 'Ток по таблице 1.3.29 (воздух +25 °C, провод +70 °C)'), undefined,
            `a dash for ACSR ${construction} ${place} remains unavailable`);
          assert.ok(result.some(row => row[0] === 'Нет значения' && row[3] === 'bad'),
            `a dash for ACSR ${construction} ${place} is rejected`);
        } else {
          assert.equal(rowValue(result, 'Ток по таблице 1.3.29 (воздух +25 °C, провод +70 °C)'), expected,
            `PUE 1.3.29 ACSR ${construction} ${place}`);
        }
      }
    }
  }

  assert.equal(fieldActive(current, { normProfile: 'pue', kind: 'AS' }, 'construction'), true);
  assert.equal(fieldActive(current, { normProfile: 'pue', kind: 'M' }, 'construction'), false);
  assert.equal(fieldActive(current, { normProfile: 'iec', kind: 'AS' }, 'construction'), false);

  const invalid = rows('bare_wire_ampacity_pue', { normProfile: 'pue', kind: 'AS', S: 70, construction: '120/19', place: 'out', ta: 25 });
  assert.ok(invalid.some(row => row[0] === 'Нет значения' && row[3] === 'bad'),
    'a construction that does not match the nominal section is rejected');

  const copper = rows('bare_wire_ampacity_pue', { normProfile: 'pue', kind: 'M', S: 16, construction: '120/27', place: 'out', ta: 25 });
  assert.equal(rowValue(copper, 'Ток по таблице 1.3.29 (воздух +25 °C, провод +70 °C)'), 133,
    'the hidden ACSR construction does not affect copper values');
}

/* --------------------------------- 4. ПУЭ: the minimum sections of ВЛ */

/* ПУЭ, таблица 2.4.2 «Минимально допустимые сечения неизолированных и
 * изолированных проводов»: при нормативной толщине стенки гололеда 10 мм —
 * А, АН: 25 мм²; АС, АЖ: 25 мм²; М: 16 мм²; при 15 мм и более — А, АН:
 * 35 мм²; АС, АЖ: 25 мм²; М: 16 мм². */
const PUE_2_4_2 = { '10': { A: 25, AC: 25, AJ: 25, M: 16 }, '15': { A: 35, AC: 25, AJ: 25, M: 16 } };

{
  const current = tool('vl_min_section_pue');
  assert.ok(current, 'the overhead line tool is in the registry');
  assert.ok(current.kindOptions && current.kindOptions['vli-1kv'], 'the mode has its own field options');

  /* Every value of the table is reproduced. */
  for (const [ice, row] of Object.entries(PUE_2_4_2)){
    for (const [wire, section] of Object.entries(row)){
      const result = rows('vl_min_section_pue', { normProfile: 'pue', kind: 'vli-1kv', ice, wire });
      assert.equal(rowValue(result, 'Наименьшее допустимое сечение'), section + ' мм²', 'the section of table 2.4.2 for ' + ice + ' мм and ' + wire);
      assert.equal(rowValue(result, 'Расчётное минимальное значение сечения провода'), section, 'the minimum value of table 2.4.2 for ' + ice + ' мм and ' + wire);
      assert.match(String(rowValue(result, 'Основание')), /2\.4\.2/, 'the source of the calculation');
    }
  }

  /* The check of the accepted section works in this mode as well. */
  {
    const result = rows('vl_min_section_pue', { normProfile: 'pue', kind: 'vli-1kv', ice: '15', wire: 'A', S: 35 });
    assert.match(String(rowValue(result, 'Проверка принятого сечения')), /Выполняется/);
    const failed = rows('vl_min_section_pue', { normProfile: 'pue', kind: 'vli-1kv', ice: '15', wire: 'A', S: 25 });
    assert.match(String(rowValue(failed, 'Проверка принятого сечения')), /Не выполняется/);
  }

  /* The tables of the other modes of the same standard are not affected. */
  {
    const main = rows('vl_min_section_pue', { normProfile: 'pue', kind: 'vli-main', ice: '10' });
    assert.match(String(rowValue(main, 'Наименьшее допустимое сечение')), /^35 мм² /);
    const branch = rows('vl_min_section_pue', { normProfile: 'pue', kind: 'vli-branch', ice: '10' });
    assert.equal(rowValue(branch, 'Наименьшее допустимое сечение'), '16 мм²');
    const above = rows('vl_min_section_pue', { normProfile: 'pue', kind: 'above', ice: 'III', wire: 'A', cross: 'none' });
    assert.equal(rowValue(above, 'Наименьшее допустимое сечение'), '95 мм²');
  }

  /* The set of the materials follows the mode: the table 2.4.2 includes
   * copper, the table 2.5.5 does not. */
  {
    const options = fieldOptions(current, { normProfile: 'pue', kind: 'vli-1kv' }, 'wire', current.f.find(f => f[0] === 'wire')[4]);
    assert.deepEqual(options.map(o => o[0]), ['A', 'AC', 'AJ', 'M'], 'the materials of table 2.4.2');
    const aboveOptions = fieldOptions(current, { normProfile: 'pue', kind: 'above' }, 'wire', current.f.find(f => f[0] === 'wire')[4]);
    assert.deepEqual(aboveOptions.map(o => o[0]), ['A', 'AJ', 'AC', 'steel'], 'the materials of table 2.5.5');
  }
}

/* ------------------------------- 4. ПУЭ: таблица 2.4.3 (механическое напряжение) */

/* ПУЭ, таблица 2.4.3 «Допустимое механическое напряжение в проводах ВЛ до 1 кВ»:
 * допустимое напряжение (% предела прочности при растяжении) при наибольшей
 * нагрузке и при среднегодовой температуре tг = tсрг:
 *   СИП 25–120 мм² — 40 %, 30 °С;
 *   алюминий 25–95 — 35 %, 120 — 40 %, 30 °С;
 *   АЖ/АН 25–95 — 40 %, 120 — 45 %, 30 °С;
 *   АС 25 — 35 %, 35–95 — 40 %, 30 °С.
 */
const PUE_2_4_3 = { SIP: 40, Al25: 35, Al120: 40, Alloy25: 40, Alloy120: 45, ACSR25: 35, ACSR35: 40 };

{
  const current = tool('vl_min_section_pue');
  assert.ok(current.kindOptions && current.kindOptions['vli-1kv-stress'], 'the mode has its own field options');

  /* SIP: fixed range 25–120, no section input needed. */
  {
    const result = rows('vl_min_section_pue', { normProfile: 'pue', kind: 'vli-1kv-stress', wire: 'SIP' });
    assert.equal(rowValue(result, 'Допустимое напряжение (при наибольшей нагрузке)'), PUE_2_4_3.SIP, 'SIP max load');
    assert.equal(rowValue(result, 'Температура (среднегодовая)'), 30, 'SIP temperature');
    assert.match(String(rowValue(result, 'Сечение провода')), /25–120/, 'SIP size range');
  }

  /* Aluminium: size-dependent ranges. */
  {
    const result = rows('vl_min_section_pue', { normProfile: 'pue', kind: 'vli-1kv-stress', wire: 'Al', S: '25-95' });
    assert.equal(rowValue(result, 'Допустимое напряжение (при наибольшей нагрузке)'), PUE_2_4_3.Al25, 'Al 25–95 max load');
    const result120 = rows('vl_min_section_pue', { normProfile: 'pue', kind: 'vli-1kv-stress', wire: 'Al', S: '120' });
    assert.equal(rowValue(result120, 'Допустимое напряжение (при наибольшей нагрузке)'), PUE_2_4_3.Al120, 'Al 120 max load');
  }

  /* Al alloy and ACSR. */
  {
    const result = rows('vl_min_section_pue', { normProfile: 'pue', kind: 'vli-1kv-stress', wire: 'AlAlloy', S: '120' });
    assert.equal(rowValue(result, 'Допустимое напряжение (при наибольшей нагрузке)'), PUE_2_4_3.Alloy120, 'Al alloy 120 max load');
    const result2 = rows('vl_min_section_pue', { normProfile: 'pue', kind: 'vli-1kv-stress', wire: 'ACSR', S: '35-95' });
    assert.equal(rowValue(result2, 'Допустимое напряжение (при наибольшей нагрузке)'), PUE_2_4_3.ACSR35, 'ACSR 35–95 max load');
    const result3 = rows('vl_min_section_pue', { normProfile: 'pue', kind: 'vli-1kv-stress', wire: 'ACSR', S: '25' });
    assert.equal(rowValue(result3, 'Допустимое напряжение (при наибольшей нагрузке)'), PUE_2_4_3.ACSR25, 'ACSR 25 max load');
  }

  /* Missing section for sized entries is reported. */
  {
    const result = rows('vl_min_section_pue', { normProfile: 'pue', kind: 'vli-1kv-stress', wire: 'Al' });
    assert.ok(result.some(r => /Проверка исходных данных/.test(String(r[0]))), 'missing section is reported');
  }

  /* The source is named. */
  {
    const result = rows('vl_min_section_pue', { normProfile: 'pue', kind: 'vli-1kv-stress', wire: 'SIP' });
    assert.match(String(rowValue(result, 'Основание')), /2\.4\.3/, 'the source of the calculation');
  }

  /* Other profiles refuse: the mode is not part of their field set. */
  for (const profile of ['vde','bs7671','aszns','is']){
    const result = rows('vl_min_section_pue', { normProfile: profile, kind: 'vli-1kv-stress', wire: 'SIP' });
    assert.ok(result.some(r => r[3] === 'bad'), 'the profile ' + profile + ' refuses the calculation');
  }
}

/* --------------------------- 5. ПУЭ: таблица 1.3.31 (прямоугольные шины) */

/* ПУЭ 6/7, таблица 1.3.31, стр. 38. Each pair is [AC, DC]; a dash in the
 * source stays absent. A scalar source value is equal for both current types. */
{
  const current = tool('bare_round_misc_ampacity_pue');
  assert.ok(current, 'the busbar tool is in the registry');
  assert.equal(current.show.currentType.equals, 'bus-rect', 'current type is only shown for rectangular busbars');
  assert.equal(current.show.position.equals, 'bus-rect', 'orientation is only shown for rectangular busbars');

  const bus = input => rows('bare_round_misc_ampacity_pue', Object.assign({
    normProfile: 'pue', grp: 'bus-rect', mat: 'cu', ta: 25, currentType: 'ac', position: 'flat'
  }, input));
  const busAl = input => bus(Object.assign({ mat: 'al' }, input));
  const pueBusbars = {
    '15x3': { cu: { 1: [210, 210] }, al: { 1: [165, 165] } },
    '20x3': { cu: { 1: [275, 275] }, al: { 1: [215, 215] } },
    '25x3': { cu: { 1: [340, 340] }, al: { 1: [265, 265] } },
    '30x4': { cu: { 1: [475, 475] }, al: { 1: [365, 370] } },
    '40x4': { cu: { 1: [625, 625], 2: [null, 1090] }, al: { 1: [480, 480], 2: [null, 855] } },
    '40x5': { cu: { 1: [700, 705], 2: [null, 1250] }, al: { 1: [540, 545], 2: [null, 965] } },
    '50x5': { cu: { 1: [860, 870], 2: [null, 1525], 3: [null, 1895] }, al: { 1: [665, 670], 2: [null, 1180], 3: [null, 1470] } },
    '50x6': { cu: { 1: [955, 960], 2: [null, 1700], 3: [null, 2145] }, al: { 1: [740, 745], 2: [null, 1315], 3: [null, 1655] } },
    '60x6': { cu: { 1: [1125, 1145], 2: [1740, 1990], 3: [2240, 2495] }, al: { 1: [870, 880], 2: [1350, 1555], 3: [1720, 1940] } },
    '80x6': { cu: { 1: [1480, 1510], 2: [2110, 2630], 3: [2720, 3220] }, al: { 1: [1150, 1170], 2: [1630, 2055], 3: [2100, 2460] } },
    '100x6': { cu: { 1: [1810, 1875], 2: [2470, 3245], 3: [3170, 3940] }, al: { 1: [1425, 1455], 2: [1935, 2515], 3: [2500, 3040] } },
    '60x8': { cu: { 1: [1320, 1345], 2: [2160, 2485], 3: [2790, 3020] }, al: { 1: [1025, 1040], 2: [1680, 1840], 3: [2180, 2330] } },
    '80x8': { cu: { 1: [1690, 1755], 2: [2620, 3095], 3: [3370, 3850] }, al: { 1: [1320, 1355], 2: [2040, 2400], 3: [2620, 2975] } },
    '100x8': { cu: { 1: [2080, 2180], 2: [3060, 3810], 3: [3930, 4690] }, al: { 1: [1625, 1690], 2: [2390, 2945], 3: [3050, 3620] } },
    '120x8': { cu: { 1: [2400, 2600], 2: [3400, 4400], 3: [4340, 5600] }, al: { 1: [1900, 2040], 2: [2650, 3350], 3: [3380, 4250] } },
    '60x10': { cu: { 1: [1475, 1525], 2: [2560, 2725], 3: [3300, 3530] }, al: { 1: [1155, 1180], 2: [2010, 2110], 3: [2650, 2720] } },
    '80x10': { cu: { 1: [1900, 1990], 2: [3100, 3510], 3: [3990, 4450] }, al: { 1: [1480, 1540], 2: [2410, 2735], 3: [3100, 3440] } },
    '100x10': { cu: { 1: [2310, 2470], 2: [3610, 4325], 3: [4650, 5385], 4: [5300, 6060] }, al: { 1: [1820, 1910], 2: [2860, 3350], 3: [3650, 4160], 4: [4150, 4400] } },
    '120x10': { cu: { 1: [2650, 2950], 2: [4100, 5000], 3: [5200, 6250], 4: [5900, 6800] }, al: { 1: [2070, 2300], 2: [3200, 3900], 3: [4100, 4860], 4: [4650, 5200] } }
  };

  /* Verify every copper/aluminum table cell, both current types, and every dash. */
  for (const [size, materials] of Object.entries(pueBusbars)) {
    for (const mat of ['cu', 'al']) {
      for (let strips = 1; strips <= 4; strips++) {
        const values = materials[mat][strips] || [null, null];
        for (const [index, currentType] of ['ac', 'dc'].entries()) {
          const result = bus({ size, strips: String(strips), mat, currentType, position: 'edge' });
          const tableValue = rowValue(result, 'Ток по таблице 1.3.31 (воздух +25 °C)');
          const label = `${size} ${mat} ${strips} полос, ${currentType}`;
          if (values[index] === null) {
            assert.ok(result.some(r => r[3] === 'bad' && r[0] === 'Нет значения'), `${label} remains unavailable`);
          } else {
            assert.equal(tableValue, values[index], `${label} matches the primary source`);
          }
        }
      }
    }
  }

  /* By default the tool uses AC and flat orientation; the wide side controls PUE 1.3.23. */
  {
    const result = bus({ size: '15x3', strips: '1' });
    assert.equal(rowValue(result, 'Ток по таблице 1.3.31 (воздух +25 °C)'), 210, '15×3 Cu 1 busbar table value');
    assert.equal(rowValue(result, 'Сечение шины'), 45, '15×3 area');
    assert.equal(rowValue(result, 'Допустимый длительный ток'), 199.5, '15×3 Cu with 5% derating applied');
    assert.match(String(rowValue(result, 'Примечание')), /5 %/, '5% derating for width ≤ 60 mm');
  }

  /* 100×10 mm is 8% derated flat because its width is 100 mm, not its thickness. */
  {
    const result = bus({ size: '100x10', strips: '3' });
    assert.equal(rowValue(result, 'Ток по таблице 1.3.31 (воздух +25 °C)'), 4650, '100×10 Cu 3 busbars AC table value');
    assert.equal(rowValue(result, 'Поправка на размещение плашмя (п. 1.3.23)'), 0.92, '100×10 Cu k1=0.92 (width 100 mm > 60 mm)');
    assert.equal(rowValue(result, 'Допустимый длительный ток'), 4278, '100×10 Cu with 8% derating: 4650 × 0.92');
    const dc = bus({ size: '100x10', strips: '3', currentType: 'dc' });
    assert.equal(rowValue(dc, 'Ток по таблице 1.3.31 (воздух +25 °C)'), 5385, '100×10 Cu 3 busbars DC table value');
    const edge = bus({ size: '100x10', strips: '3', currentType: 'dc', position: 'edge' });
    assert.equal(rowValue(edge, 'Поправка на размещение плашмя (п. 1.3.23)'), 1, 'no flat-position correction when placed on edge');
    assert.equal(rowValue(edge, 'Допустимый длительный ток'), 5385, 'on-edge DC value is not derated');
  }

  /* Aluminum values are usable, but a dash remains unavailable and is never interpolated. */
  {
    const available = busAl({ size: '20x3', strips: '1', position: 'edge' });
    assert.equal(rowValue(available, 'Ток по таблице 1.3.31 (воздух +25 °C)'), 215, 'Al 20×3×1 is transcribed from the source');
    const missing = busAl({ size: '20x3', strips: '2' });
    assert.ok(missing.some(r => r[3] === 'bad' && /значения нет/.test(String(r[1]))), 'Al 20×3×2 is refused because the source has a dash');
  }

  /* Поправка на температуру воздуха. */
  {
    const result = bus({ size: '100x10', strips: '1', ta: 40 });
    assert.equal(rowValue(result, 'Поправка на температуру воздуха (табл. 1.3.3, 70 °C)'), 0.81, 'temperature correction 40°C per ПУЭ 1.3.3');
  }

  /* Отсутствующее значение. */
  {
    const result = bus({ size: '999x99', strips: '1' });
    assert.ok(result.some(r => /Нет значения/.test(String(r[0]))), 'missing size is reported');
  }

  /* Источник named. */
  {
    const result = bus({ size: '15x3', strips: '1' });
    assert.match(String(rowValue(result, 'Основание')), /1\.3\.31/, 'the source of the calculation');
  }

  /* Other profiles refuse. */
  for (const profile of ['iec','vde']){
    const result = rows('bare_round_misc_ampacity_pue', { normProfile: profile, grp: 'bus-rect', size: '15x3', strips: '1', mat: 'cu' });
    assert.ok(result.some(r => r[3] === 'bad'), 'the profile ' + profile + ' refuses the calculation');
  }
}

/* ------------------------------------- 6. the source is registered -------- */

assert.ok(registry.includes('pue-2-4-2-min-sections'), 'the source of the ПУЭ table 2.4.2 is registered');
assert.ok(registry.includes('pue-2-4-3-mechanical-stress'), 'the source of the ПУЭ table 2.4.3 is registered');
assert.ok(registry.includes('pue-1-3-31-rectangular-busbars'), 'the source of the ПУЭ table 1.3.31 is registered');

console.log('ТЗ нормативные таблицы: ПУЭ 1.3.29 — неизолированные провода АС; ПУЭ 2.4.2 — наименьшие сечения проводов ВЛ до 1 кВ; ПУЭ 2.4.3 — допустимое механическое напряжение; ПУЭ 1.3.31 — прямоугольные шины — PASS');
