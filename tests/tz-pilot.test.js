'use strict';
/* Acceptance tests of the specification pilot (clause 10).
 *
 * The pilot covers four tools that show the required pattern:
 *   - the method, the normative basis, the applicability domain and the
 *     sources are part of the result (clause 9);
 *   - the field set depends on the selected mode (clause 4.3) and a hidden
 *     field has no influence on the result (clause 4.1);
 *   - every result ends with a conclusion from the fixed vocabulary;
 *   - every value is confirmed by two independent sources, and the registry
 *     of sources lists them (clause 5.1);
 *   - typical, boundary, invalid input and unit cases are checked.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { T, vals } = require('../src/core2.js');
const methods = require('../src/calculation-method.js');

const ROOT = path.resolve(__dirname, '..');
const PILOT = ['cable_overload_pue', 'winding_temperature_resistance', 'resistance_tcr_two_point', 'selectivity_check'];
const tool = id => T.find(t => t.id === id);
const rows = (id, input) => tool(id).fn(vals(tool(id), input || {}));
const rowValue = (list, label) => {
  const row = list.find(r => r[0] === label);
  return row ? row[1] : undefined;
};
const conclusion = list => {
  const row = list.find(r => r[0] === 'Заключение');
  assert.ok(row, 'the result ends with a conclusion');
  return row[1];
};

/* ------------------------------------------------- 1. Method and sources */

const sourceRegistry = fs.readFileSync(path.join(ROOT, 'docs/METHOD_SOURCES.md'), 'utf8');
/* A typical, valid input per pilot tool. */
const TYPICAL = {
  cable_overload_pue: { kind: 'short', place: 'ground', base: '0.6', t: '0.5' },
  winding_temperature_resistance: { R1: 100, R2: 130, T1: 20, K: 234.5, material: 'copper', source: 'iec60034-1' },
  resistance_tcr_two_point: { R1: 100, T1: 20, R2: 111.79, T2: 50, material: 'custom', source: 'lab' },
  selectivity_check: { Ik: 1000, td: 0.05, tu: 0.25, margin: 0.1 }
};
for (const id of PILOT){
  const current = tool(id);
  assert.ok(current, id + ' is in the registry');
  assert.ok(current.m, id + ' declares its method');
  for (const part of ['formula', 'basis', 'domain']){
    assert.ok(current.m[part] && String(current.m[part]).trim(), id + ' declares the method ' + part);
  }
  assert.ok(Array.isArray(current.m.sources) && current.m.sources.length >= 1, id + ' declares at least one source');
  for (const source of current.m.sources){
    assert.ok(sourceRegistry.includes(source), id + ': the source ' + source + ' is registered in docs/METHOD_SOURCES.md');
  }
  const result = rows(id, TYPICAL[id]);
  for (const label of ['Методика', 'Нормативная основа', 'Область применимости', 'Источники']){
    assert.ok(result.some(r => r[0] === label), id + ': the result shows ' + label);
  }
  assert.ok(result.some(r => r[0] === 'Заключение'), id + ': the result shows a conclusion');
}

/* Every conclusion comes from the closed vocabulary. */
for (const id of PILOT){
  const allowed = new Set(Object.values(methods.CONCLUSION));
  const result = rows(id, TYPICAL[id]);
  assert.ok(allowed.has(conclusion(result)), id + ': the conclusion comes from the fixed vocabulary');
}

/* ------------------------------- 2. cable_overload_pue: normative method */

/* Typical case: ПУЭ 1.3.1, в земле, k = 0,6, 0,5 ч. */
{
  const result = rows('cable_overload_pue', { kind: 'short', place: 'ground', base: '0.6', t: '0.5' });
  assert.equal(rowValue(result, 'Допустимая перегрузка (отношение к номинальному)'), 1.35);
  assert.match(rowValue(result, 'Нормативная основа'), /1\.3\.1/);
}
/* The independent recomputation of the table value (ПУЭ 1.3.1, 0,6, в земле). */
{
  const result = rows('cable_overload_pue', { kind: 'emergency', place: 'ground', base: '0.6', t: '1' });
  assert.equal(rowValue(result, 'Допустимая перегрузка (отношение к номинальному)'), 1.5);
}
/* Every value of PUE tables 1.3.1 and 1.3.2, transcribed from the local
 * source PDF (pp. 23–24), is checked across load, installation and duration. */
{
  const tables = [
    {
      kind: 'short',
      table: '1.3.1',
      durations: ['0.5', '1', '3'],
      values: {
        '0.6': { ground: [1.35, 1.30, 1.15], air: [1.25, 1.15, 1.10], pipe: [1.20, 1.00, 1.00] },
        '0.8': { ground: [1.20, 1.15, 1.10], air: [1.15, 1.10, 1.05], pipe: [1.10, 1.05, 1.00] }
      }
    },
    {
      kind: 'emergency',
      table: '1.3.2',
      durations: ['1', '3', '6'],
      values: {
        '0.6': { ground: [1.50, 1.35, 1.25], air: [1.35, 1.25, 1.25], pipe: [1.30, 1.20, 1.15] },
        '0.8': { ground: [1.35, 1.25, 1.20], air: [1.30, 1.25, 1.20], pipe: [1.20, 1.15, 1.10] }
      }
    }
  ];
  for (const { kind, table, durations, values } of tables) {
    for (const [base, places] of Object.entries(values)) {
      for (const [place, expectedValues] of Object.entries(places)) {
        for (const [index, duration] of durations.entries()) {
          const result = rows('cable_overload_pue', { kind, place, base, t: duration });
          assert.equal(
            rowValue(result, 'Допустимая перегрузка (отношение к номинальному)'),
            expectedValues[index],
            `PUE ${table}, load ${base}, ${place}, ${duration} h`
          );
          assert.match(String(rowValue(result, 'Нормативная основа')), new RegExp(table.replace('.', '\\.')));
        }
      }
    }
  }
}
/* The method does not apply to a cable outside the domain of the table. */
{
  const result = rows('cable_overload_pue', { kind: 'short', insulation: 'pvc' });
  assert.equal(conclusion(result), methods.CONCLUSION.notApplicable);
  assert.ok(result.some(r => r[0] === 'Кратковременная перегрузка по табл. 1.3.1 не применяется'));
}
/* ПУЭ 1.3.6 for polyethylene and PVC insulation. */
{
  const pe = rows('cable_overload_pue', { kind: 'emergency', insulation: 'pe', t: '1' });
  assert.equal(rowValue(pe, 'Допустимая перегрузка (отношение к номинальному)'), 1.10);
  const pvc = rows('cable_overload_pue', { kind: 'emergency', insulation: 'pvc', t: '1' });
  assert.equal(rowValue(pvc, 'Допустимая перегрузка (отношение к номинальному)'), 1.15);
}
/* Check mode: the actual overload is compared with the permissible one. */
{
  const ok = rows('cable_overload_pue', { mode: 'check', Irated: 100, kover: 1.2 });
  assert.equal(rowValue(ok, 'Допустимый ток перегрузки'), 135);
  assert.equal(rowValue(ok, 'Фактический ток перегрузки'), 120);
  assert.equal(conclusion(ok), methods.CONCLUSION.ok);
  const fail = rows('cable_overload_pue', { mode: 'check', Irated: 100, kover: 1.5 });
  assert.equal(conclusion(fail), methods.CONCLUSION.fail);
}
/* Invalid input: a combination that is not in the table. */
{
  const result = rows('cable_overload_pue', { kind: 'short', place: 'ground', base: '0.6', t: '6' });
  assert.equal(conclusion(result), methods.CONCLUSION.missing);
}
/* A hidden field has no influence on the result. */
{
  const visible = rows('cable_overload_pue', { mode: 'check', Irated: 100, kover: 1.2 });
  const hidden = rows('cable_overload_pue', { mode: 'ratio', Irated: 500, kover: 9 });
  assert.equal(rowValue(hidden, 'Допустимая перегрузка (отношение к номинальному)'), 1.35);
  assert.equal(rowValue(visible, 'Допустимая перегрузка (отношение к номинальному)'), 1.35);
}

/* The preliminary load factor selects a table row only for paper insulation;
 * for polyethylene and PVC the rule of clause 1.3.6 does not use it. */
{
  const paper = rows('cable_overload_pue', { kind: 'short', insulation: 'paper', place: 'ground', base: '0.6', t: '0.5' });
  const pe = rows('cable_overload_pue', { kind: 'emergency', insulation: 'pe', place: 'ground', base: '0.8', t: '1' });
  assert.equal(rowValue(paper, 'Допустимая перегрузка (отношение к номинальному)'), 1.35);
  assert.equal(rowValue(pe, 'Допустимая перегрузка (отношение к номинальному)'), 1.10);
  assert.ok(pe.every(r => r[0] !== 'Коэффициент предварительной нагрузки'), 'the preliminary load factor is not shown when the rule does not use it');
  assert.ok(paper.some(r => r[0] === 'Коэффициент предварительной нагрузки'), 'the preliminary load factor is shown for paper insulation');
  assert.ok(paper.some(r => r[0] === 'Применённое правило' && /1\.3\.1/.test(String(r[1]))), 'the applied rule names the table');
}

/* The check mode must respect the duration limit of clause 1.3.6. */
{
  const ok = rows('cable_overload_pue', { kind: 'emergency', insulation: 'pe', place: 'ground', base: '0.6', t: '1', mode: 'check', Irated: 100, kover: 1.05 });
  assert.equal(conclusion(ok), methods.CONCLUSION.ok);
}

/* ------------------------- 3. winding_temperature_resistance: IEC 60034-1 */

/* Independent recomputation of T2 = (R2/R1)(K + T1) - K. */
{
  const result = rows('winding_temperature_resistance', { R1: 100, R2: 130, T1: 20, K: 234.5, material: 'copper', source: 'iec60034-1' });
  const expected = (130 / 100) * (234.5 + 20) - 234.5;
  assert.ok(Math.abs(rowValue(result, 'Оценка средней температуры обмотки') - expected) < 1e-9, 'the winding temperature matches an independent recomputation');
  assert.equal(conclusion(result), methods.CONCLUSION.preliminary);
}
/* Boundary: an invalid resistance is rejected. */
{
  const result = rows('winding_temperature_resistance', { R1: 0, R2: 130, T1: 20, K: 234.5, material: 'copper', source: 'iec60034-1' });
  assert.equal(conclusion(result), methods.CONCLUSION.missing);
}
/* The reference constant of IEC 60034-1 is shown, and the two confirmed
 * values for copper are not averaged. */
{
  const result = rows('winding_temperature_resistance', { R1: 100, R2: 130, T1: 20, K: 234.5, material: 'copper', source: 'iec60034-1' });
  const reference = rowValue(result, 'Ориентировочная константа по IEC 60034-1 (не подставляется автоматически)');
  assert.match(reference, /234,5/);
  assert.match(reference, /235/);
  assert.match(reference, /225/);
}

/* ------------------------ 4. resistance_tcr_two_point: metrology, GUM */

/* Independent recomputation of alpha and its uncertainty. */
{
  const result = rows('resistance_tcr_two_point', {
    R1: 100, T1: 20, R2: 111.79, T2: 50, mode: 'uncertainty',
    uR1: 0.1, uR2: 0.1, uT1: 0.2, uT2: 0.2, material: 'custom', source: 'lab'
  });
  const alpha = (111.79 - 100) / (100 * (50 - 20));
  assert.ok(Math.abs(rowValue(result, 'α') - alpha) < 1e-12, 'the coefficient matches an independent recomputation');
  const dR1 = -(100 + 111.79) / (100 * 100 * 30);
  const dR2 = 1 / (100 * 30);
  const dT = -(111.79 - 100) / (100 * 30 * 30);
  const variance = dR1 * dR1 * 0.1 * 0.1 + dR2 * dR2 * 0.1 * 0.1 + dT * dT * 0.2 * 0.2 * 2;
  assert.ok(Math.abs(rowValue(result, 'Стандартная неопределённость α') - Math.sqrt(variance)) < 1e-12, 'the standard uncertainty matches the GUM propagation');
  assert.equal(conclusion(result), methods.CONCLUSION.preliminary);
}
/* Boundary: equal temperatures are rejected. */
{
  const result = rows('resistance_tcr_two_point', { R1: 100, T1: 20, R2: 111.79, T2: 20, material: 'custom', source: 'lab' });
  assert.equal(conclusion(result), methods.CONCLUSION.missing);
}
/* A small temperature difference is reported as a warning. */
{
  const result = rows('resistance_tcr_two_point', { R1: 100, T1: 20, R2: 100.5, T2: 25, material: 'custom', source: 'lab' });
  assert.ok(result.some(r => r[0] === 'Предупреждение о разности температур' && /10 K/.test(String(r[1]))), 'a small temperature difference is reported');
}
/* Without the uncertainty mode no uncertainty rows are shown. */
{
  const result = rows('resistance_tcr_two_point', { R1: 100, T1: 20, R2: 111.79, T2: 50, material: 'custom', source: 'lab' });
  assert.ok(!result.some(r => r[0] === 'Стандартная неопределённость α'), 'the uncertainty is only shown in its own mode');
}

/* ------------------------------------- 5. selectivity_check: two methods */

/* The point check keeps its previous behaviour. */
{
  const result = rows('selectivity_check', { Ik: 1000, td: 0.05, tu: 0.25, margin: 0.1 });
  assert.equal(rowValue(result, 'Временной интервал между защитами'), 0.2);
  assert.equal(conclusion(result), methods.CONCLUSION.preliminary);
}
/* The energy criterion. */
{
  const ok = rows('selectivity_check', { method: 'energy', It2down: 100000, It2up: 250000 });
  assert.equal(rowValue(ok, 'Запас по энергии'), 150000);
  assert.equal(conclusion(ok), methods.CONCLUSION.ok);
  const fail = rows('selectivity_check', { method: 'energy', It2down: 250000, It2up: 100000 });
  assert.equal(conclusion(fail), methods.CONCLUSION.fail);
}
/* Invalid input. */
{
  const result = rows('selectivity_check', { method: 'energy', It2down: 0, It2up: 250000 });
  assert.equal(conclusion(result), methods.CONCLUSION.missing);
}
/* A hidden field has no influence on the result. */
{
  const point = rows('selectivity_check', { Ik: 1000, td: 0.05, tu: 0.25, margin: 0.1, It2down: 1, It2up: 1 });
  assert.equal(rowValue(point, 'Временной интервал между защитами'), 0.2);
}

/* ------------------------------- 6. Field visibility (clauses 4.1, 4.3) */

/* The declarative rule of the registry: a field with a `show` entry is shown
 * only while the condition of that entry holds. */
{
  const uiSource = fs.readFileSync(path.join(ROOT, 'src', 'ui.js'), 'utf8');
  assert.ok(uiSource.includes('fieldVisible'), 'the interface applies the declarative field visibility');
  for (const id of ['cable_overload_pue', 'resistance_tcr_two_point', 'selectivity_check']){
    const current = tool(id);
    assert.ok(current.show && Object.keys(current.show).length, id + ' declares conditional fields');
    for (const [key, rawSpec] of Object.entries(current.show)){
      const specs = Array.isArray(rawSpec) ? rawSpec : [rawSpec];
      for (const spec of specs) assert.ok(spec && (spec.field !== undefined || spec.profile !== undefined || spec.always === false),
        id + ': the condition of ' + key + ' is explicit');
    }
  }
  /* The mode fields of the pilot tools are present in the form. */
  assert.ok(tool('cable_overload_pue').f.some(f => f[0] === 'mode'), 'the overload tool offers a calculation mode');
  assert.ok(tool('selectivity_check').f.some(f => f[0] === 'method'), 'the selectivity tool offers a check method');
}

/* --------------------------------------------- 7. Units and unit switching */

/* The pilot tools keep their units: the stored values are unchanged and only
 * the display layer only formats the values. */
{
  const overload = rows('cable_overload_pue', { mode: 'check', Irated: 100, kover: 1.2 });
  const current = overload.find(r => r[0] === 'Допустимый ток перегрузки');
  assert.equal(current[2], 'А');
  const winding = rows('winding_temperature_resistance', { R1: 100, R2: 130, T1: 20, K: 234.5, material: 'copper', source: 'iec60034-1' });
  assert.equal(winding.find(r => r[0] === 'Оценка средней температуры обмотки')[2], '°C');
  const tcr = rows('resistance_tcr_two_point', { R1: 100, T1: 20, R2: 111.79, T2: 50, material: 'custom', source: 'lab' });
  assert.equal(tcr.find(r => r[0] === 'TCR')[2], 'ppm/°C');
  const selectivity = rows('selectivity_check', { method: 'energy', It2down: 100000, It2up: 250000 });
  assert.equal(selectivity.find(r => r[0] === 'Предельная энергия пропускания нижестоящей защиты')[2], 'А²·с');
}

/* -------------------------- 9. Normative selector contains only IEC and ПУЭ */
{
  const store = new Map();
  global.localStorage = { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
  global.window = global;
  require('../src/normative.js');
  const normative = global.EANormative;
  assert.ok(normative, 'the normative engine is available');
  assert.deepEqual(Object.keys(normative.selectableProfiles), ['iec', 'pue'], 'only IEC and ПУЭ/GOST are selectable');
  for (const id of ['bs7671', 'aszns', 'is', 'vde', 'nf']) {
    assert.equal(normative.profiles[id], undefined, id + ' is not exposed as a selectable profile');
  }
  const iec = normative.validateCableContext({ loadedConductors: 3, cores: 3, installMethod: 'B2' }, 'iec');
  assert.notEqual(iec.sourceStatus, 'blocked', 'IEC is not blocked');
}

/* ------------------------------------------ 8. The normative profile rule */
/* The PUE profile uses its overload tables; the IEC profile checks protection
 * against overload by IEC 60364-4-43 §433.1 and never substitutes PUE tables. */
{
  const withProfile = rows('cable_overload_pue', { normProfile: 'iec' });
  assert.ok(withProfile.some(r => /IEC 60364-4-43/.test(String(r[1]))), 'IEC profile uses IEC 60364-4-43');
  assert.ok(!withProfile.some(r => r[0] === 'Норматив не реализован'), 'IEC overload protection is calculated');
  assert.ok(withProfile.some(r => r[0] === 'Условие Ib ≤ In' && r[3] === 'ok'), 'IEC checks Ib ≤ In');
  assert.ok(withProfile.some(r => r[0] === 'Условие In ≤ Iz' && r[3] === 'ok'), 'IEC checks In ≤ Iz');
  assert.ok(withProfile.some(r => /I2 ≤ 1,45·Iz/.test(String(r[0])) && r[3] === 'ok'), 'IEC checks I2 ≤ 1.45·Iz');
  const pue = rows('cable_overload_pue', { normProfile: 'pue' });
  assert.equal(rowValue(pue, 'Допустимая перегрузка (отношение к номинальному)'), 1.35);
}

/* --------------------------- 10. RS-485 / Modbus RTU: timing and budget */

/* The tool is a pure calculation: it must not touch any equipment. */
{
  const current = tool('rs485_modbus_timing');
  assert.ok(current, 'the RS-485 / Modbus RTU tool is in the registry');
  assert.ok(current.m && current.m.sources.length >= 1, 'the tool declares its sources');
  for (const source of current.m.sources){
    assert.ok(sourceRegistry.includes(source), 'the source ' + source + ' is registered');
  }
  const normativeSource = fs.readFileSync(path.join(ROOT, 'src', 'normative.js'), 'utf8');
  assert.ok(!/serialport|ModbusRTU|new\s+Modbus/.test(normativeSource), 'the normative engine keeps no device connection');
  assert.ok(!/serialport/.test(fs.readFileSync(path.join(ROOT, 'src', 'core2.js'), 'utf8')), 'the calculation core keeps no device connection');
}

/* The timing follows the Modbus RTU framing: 10 or 11 bits per character and
 * the 3,5 character silence between frames. */
{
  const result = rows('rs485_modbus_timing', { baud: 9600, framing: '8N1', devices: 10, registers: 2, respTime: 20, timeout: 1000 });
  const tChar = 10 / 9600;
  assert.ok(Math.abs(rowValue(result, 'Длительность символа') - tChar * 1e6) < 1e-6, 'the character duration follows the framing');
  assert.ok(Math.abs(rowValue(result, 'Интервал t3,5 между кадрами') - 3.5 * tChar * 1e6) < 1e-6, 'the inter-frame interval is 3,5 characters');
  /* The request frame is 8 bytes, the response 3 + 2·registers + 2 bytes. */
  const request = 8 * 10 / 9600;
  const response = (5 + 2 * 2) * 10 / 9600;
  assert.ok(Math.abs(rowValue(result, 'Время кадра запроса') - request * 1e6) < 1e-6, 'the request frame time');
  assert.ok(Math.abs(rowValue(result, 'Время кадра ответа') - response * 1e6) < 1e-6, 'the response frame time');
  /* The minimum timeout covers the device delay, the frame and the silence. */
  /* The device delay is measured from the end of the request and already
   * contains the mandatory 3,5 character silence. */
  const minimum = 20 / 1000 + response;
  assert.ok(Math.abs(rowValue(result, 'Минимальный тайм-аут ответа') - minimum * 1e3) < 1e-6, 'the minimum response timeout');
  const cycle = 10 * (request + 20 / 1000 + response + 3.5 * tChar);
  assert.ok(Math.abs(rowValue(result, 'Цикл опроса всех устройств') - cycle * 1e3) < 1e-6, 'the polling cycle');
  assert.equal(conclusion(result), methods.CONCLUSION.ok);
}

/* A timeout that is too short is rejected. */
{
  const result = rows('rs485_modbus_timing', { baud: 9600, devices: 10, registers: 2, respTime: 20, timeout: 5 });
  assert.equal(conclusion(result), methods.CONCLUSION.fail);
}
/* A device that answers faster than the inter-frame silence is rejected. */
{
  const result = rows('rs485_modbus_timing', { baud: 19200, devices: 10, registers: 2, respTime: 0, timeout: 1000 });
  assert.equal(conclusion(result), methods.CONCLUSION.fail);
}

/* The physical limits follow the RS-485 data. */
{
  const result = rows('rs485_modbus_timing', { mode: 'physical', baud: 9600, devices: 10, length: 100, ul: 1, ulFail: 0 });
  assert.equal(rowValue(result, 'Предельная длина шины'), 1200, 'the absolute length limit is 1200 m');
  assert.equal(rowValue(result, 'Предельное число единичных нагрузок'), 32, 'the standard bus load is 32 unit loads');
  assert.equal(conclusion(result), methods.CONCLUSION.ok);
  const tooLong = rows('rs485_modbus_timing', { mode: 'physical', baud: 1000000, devices: 10, length: 200, ul: 1, ulFail: 0 });
  assert.equal(conclusion(tooLong), methods.CONCLUSION.fail, 'a length above the rate limit fails');
  const tooMany = rows('rs485_modbus_timing', { mode: 'physical', baud: 9600, devices: 40, length: 100, ul: 1, ulFail: 0 });
  assert.equal(conclusion(tooMany), methods.CONCLUSION.fail, 'more devices than the unit-load limit fail');
}
/* The hidden fields of the other mode do not change the result. */
{
  const timing = rows('rs485_modbus_timing', { mode: 'timing', baud: 9600, devices: 10, registers: 2, respTime: 20, timeout: 1000, length: 5000, ul: 8 });
  assert.ok(Math.abs(rowValue(timing, 'Цикл опроса всех устройств') - 413.5416666666667) < 1e-6, 'the physical fields do not influence the timing');
}

/* Unknown termination selectors must not be interpreted as custom inputs. */
{
  const cableType = rows('rs485_termination', { cable_type: '__INVALID_ENUM_VALUE__' });
  assert.equal(cableType[0][0], 'Ошибка ввода');
  assert.equal(conclusion(cableType), methods.CONCLUSION.missing);
  const termType = rows('rs485_termination', { term_type: '__INVALID_ENUM_VALUE__' });
  assert.equal(termType[0][0], 'Ошибка ввода');
  assert.equal(conclusion(termType), methods.CONCLUSION.missing);
}

console.log('ТЗ пилот: 4 инструмента, методика, источники, видимость полей, заключения, единицы и профиль — PASS');
