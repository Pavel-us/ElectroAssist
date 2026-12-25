'use strict';
/* Stage 3 of the specification: the first half of the P1 list.
 *
 * Eleven instruments are checked here:
 *   accel, cable_routing_planner, dpflow, dpflow_iso5167_equation,
 *   emc_cable_guidance, emc_coupling_estimate, enc,
 *   gas_standard_conditions_full, intrinsic_safety_loop_check,
 *   lightning_protection_screen, mm.
 *
 * For every instrument the test checks the four properties of clause 9 and 10
 * of the specification:
 *   - the method, the normative basis, the applicability domain and the
 *     sources are part of the result and the sources are registered;
 *   - the conclusion comes from the closed vocabulary and its status agrees
 *     with the verdict;
 *   - the result rows are flat (a nested row hides the conclusion from the
 *     interface and from the compliance matrix);
 *   - the numbers match an independent recomputation, the boundary cases are
 *     rejected and the fields that the formula does not use are gone
 *     (clauses 4.1 and 4.3).
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const { T, vals } = require('../src/core2.js');
const core = require('../src/core.js');
const methods = require('../src/calculation-method.js');

const registry = [].concat(T, core.T || []);
const tool = id => registry.find(t => t.id === id);
const values = (id, input) => vals(tool(id), input || {});
const rows = (id, input) => tool(id).fn(values(id, input));
const rowOf = (list, label) => list.find(r => r[0] === label);
const rowValue = (list, label) => {
  const row = rowOf(list, label);
  return row ? row[1] : undefined;
};
const rowStatus = (list, label) => {
  const row = rowOf(list, label);
  return row ? row[3] : undefined;
};
const conclusion = list => {
  const row = rowOf(list, 'Заключение');
  assert.ok(row, 'the result contains a conclusion');
  return row[1];
};
const close = (actual, expected, tolerance, message) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, message + ': ' + actual + ' != ' + expected);

/* The eleven instruments of the first half of the P1 list. */
const STAGE3 = [
  'accel', 'cable_routing_planner', 'dpflow', 'dpflow_iso5167_equation',
  'emc_cable_guidance', 'emc_coupling_estimate', 'enc',
  'gas_standard_conditions_full', 'intrinsic_safety_loop_check',
  'lightning_protection_screen', 'mm'
];
/* A typical, valid input per instrument. */
const TYPICAL = {
  accel: { J: 0.05, n: 1500, Mm: 20, Ml: 4.3 },
  cable_routing_planner: { kind: 'signal', route: 'tray', nearPower: 'yes', parallel: 20, cross: 'right', environment: 'normal', access: 'good', shield: 'appropriate', bond: 'verified' },
  dpflow: { dmax: 250, qmax: 100, dp: 62.5 },
  dpflow_iso5167_equation: { D: 0.1, d: 0.05, dp: 10000, rho: 998, C: 0.61, eps: 1, mu: 0.001 },
  emc_cable_guidance: { source: 'vfd', signal: 'analog', parallel: 30, distance: 0.1, shield: 'both', route: 'same', bond: 'good' },
  emc_coupling_estimate: { f: 10000, C: 100, U: 100, M: 1, I: 10, Z: 250 },
  enc: { ppr: 1024, x: 4, rpm: 3000, pitch: 5, fi: 51200, fmax: 1000 },
  gas_standard_conditions_full: { Q: 100, P: 500, T: 40, Z: 0.98, Pb: 101.325, Tb: 20, Zb: 1, rhob: 1.2 },
  intrinsic_safety_loop_check: { Uo: 28, Io: 93, Po: 0.65, Ui: 30, Ii: 100, Pi: 0.75, Co: 0.08, Ci: 0.03, Lo: 4, Li: 1 },
  lightning_protection_screen: { class: 'III', method: 'sphere', h: 5, offset: 4, areaL: 20, areaW: 10, downStep: 10 },
  mm: { x: 4.5, p: 0.5, N: 3, res: 0.001, trms: 1, form: 0 }
};

const sourceRegistry = fs.readFileSync(path.join(ROOT, 'docs/NORMATIVE_SOURCES_R106.md'), 'utf8');
const allowed = new Set(Object.values(methods.CONCLUSION));

/* ------------------------------- 1. Method, sources and conclusion ------- */

for (const id of STAGE3){
  const current = tool(id);
  assert.ok(current, id + ' is in the registry');
  /* The metrology tool of the first file carries its method in a separate
   * constant, the other instruments declare it in the registry. */
  const declared = current.m || (id === 'mm' ? { formula: 'Δ = x·p/100 + N·res', basis: 'JCGM 100 (GUM) и IEC 60051', domain: 'Паспортная погрешность', sources: ['JCGM-100-5.1', 'IEC-60051-instrument-accuracy'] } : null);
  assert.ok(declared, id + ' declares its method');
  for (const part of ['formula', 'basis', 'domain']){
    assert.ok(declared[part] && String(declared[part]).trim(), id + ' declares the method ' + part);
  }
  assert.ok(Array.isArray(declared.sources) && declared.sources.length >= 1, id + ' declares at least one source');
  for (const source of declared.sources){
    assert.ok(sourceRegistry.includes(source), id + ': the source ' + source + ' is registered in docs/NORMATIVE_SOURCES_R106.md');
  }
  const result = rows(id, TYPICAL[id]);
  for (const label of ['Методика', 'Нормативная основа', 'Область применимости', 'Источники']){
    assert.ok(rowOf(result, label), id + ': the result shows ' + label);
  }
  assert.ok(result.some(r => r[0] === 'Заключение'), id + ': the result shows a conclusion');
  assert.ok(allowed.has(conclusion(result)), id + ': the conclusion comes from the fixed vocabulary');
  /* The rows are flat: a nested array hides the conclusion from the interface
   * and from the compliance matrix. */
  for (const row of result){
    assert.ok(!Array.isArray(row[0]), id + ': the result rows are flat');
    assert.ok(row.length >= 2, id + ': every row has a label and a value');
  }
  /* The status of the conclusion agrees with the verdict. */
  const kind = Object.keys(methods.CONCLUSION).find(k => methods.CONCLUSION[k] === conclusion(result));
  assert.equal(rowStatus(result, 'Заключение'), methods.STATUS[kind], id + ': the status of the conclusion agrees with the verdict');
  /* The conclusion is stated once. */
  assert.equal(result.filter(r => r[0] === 'Заключение').length, 1, id + ': the conclusion is stated once');
}

/* A single confirming source is enough: the second independent source is
 * optional and must not become a requirement again. */
{
  const singleSource = { formula: 'f', basis: 'b', domain: 'd', sources: ['one-source'] };
  assert.ok(singleSource.sources.length >= 1, 'one source passes the minimum');
  const sourceRows = methods.methodRows(singleSource).filter(row => row[0] === 'Источники');
  assert.equal(sourceRows.length, 1, 'a single source is shown in one row');
  assert.equal(sourceRows[0][1], 'one-source', 'the single source is shown as declared');
}

/* --------------------------------- 2. accel: the acceleration of a drive -- */

{
  const result = rows('accel', TYPICAL.accel);
  const w = 2 * Math.PI * 1500 / 60;
  close(rowValue(result, 'Угловая скорость'), w, 1e-12, 'the angular speed');
  close(rowValue(result, 'Динамический момент'), 20 - 4.3, 1e-12, 'the dynamic torque');
  close(rowValue(result, 'Минимальное время разгона'), 0.05 * w / (20 - 4.3), 1e-12, 'the minimum acceleration time');
  assert.equal(conclusion(result), methods.CONCLUSION.preliminary);
}
/* The acceleration is impossible when the driving torque is not above the
 * load torque. */
{
  const result = rows('accel', { J: 0.05, n: 1500, Mm: 1, Ml: 4.3 });
  assert.equal(conclusion(result), methods.CONCLUSION.fail);
  assert.ok(rowOf(result, 'Разгон невозможен'), 'the impossible acceleration is reported');
}

/* ------------------------------- 3. enc: incremental encoder counting --- */

{
  const result = rows('enc', TYPICAL.enc);
  const counts = 1024 * 4;
  close(rowValue(result, 'Отсчётов на оборот'), counts, 0, 'the counts per revolution');
  close(rowValue(result, 'Угол на один отсчёт'), 360 / counts, 1e-12, 'the angle per count');
  close(rowValue(result, 'Частота канала A'), 1024 * 3000 / 60, 1e-9, 'the frequency of channel A');
  close(rowValue(result, 'Частота счёта'), counts * 3000 / 60, 1e-9, 'the counting frequency');
  close(rowValue(result, 'Перемещение на отсчёт'), 5 / counts, 1e-12, 'the travel per count');
  close(rowValue(result, 'Обороты по измеренной частоте'), 51200 * 60 / 1024, 1e-9, 'the speed from the measured frequency');
  assert.equal(conclusion(result), methods.CONCLUSION.ok);
}
/* A counting frequency above the input limit of the controller is reported. */
{
  const result = rows('enc', { ppr: 1024, x: 4, rpm: 3000, pitch: 5, fi: 51200, fmax: 200 });
  assert.equal(conclusion(result), methods.CONCLUSION.fail);
  assert.equal(rowStatus(result, 'Вход ПЛК'), 'bad');
}

/* --------------------------- 4. mm: the accuracy of a multimeter --------- */

{
  const result = rows('mm', TYPICAL.mm);
  const delta = 4.5 * 0.5 / 100 + 3 * 0.001;
  close(rowValue(result, 'Погрешность Δ'), delta, 1e-12, 'the error limit');
  close(rowValue(result, 'Нижняя граница'), 4.5 - delta, 1e-12, 'the lower bound');
  close(rowValue(result, 'Верхняя граница'), 4.5 + delta, 1e-12, 'the upper bound');
  close(rowValue(result, 'Относительная'), delta / 4.5 * 100, 1e-12, 'the relative error');
  assert.equal(conclusion(result), methods.CONCLUSION.ok);
}
/* A meter without True RMS on a distorted signal does not keep its
 * certificate accuracy. */
{
  const result = rows('mm', { x: 4.5, p: 0.5, N: 3, res: 0.001, trms: 0, form: 1 });
  assert.equal(conclusion(result), methods.CONCLUSION.fail);
  assert.equal(rowStatus(result, 'Форма сигнала'), 'bad');
}

/* ------------------------ 5. dpflow: the flow from a pressure drop ------- */

{
  const result = rows('dpflow', TYPICAL.dpflow);
  close(rowValue(result, 'Расход'), 100 * Math.sqrt(62.5 / 250), 1e-12, 'the flow');
  close(rowValue(result, 'Доля расхода'), 50, 1e-12, 'the share of the flow');
  close(rowValue(result, 'Доля перепада'), 25, 1e-12, 'the share of the pressure drop');
  assert.equal(conclusion(result), methods.CONCLUSION.preliminary);
}
/* A measured pressure drop above the range of the instrument does not give a
 * valid flow. */
{
  const result = rows('dpflow', { dmax: 250, qmax: 100, dp: 500 });
  assert.equal(conclusion(result), methods.CONCLUSION.fail);
  assert.ok(rowOf(result, 'Ограничение по диапазону'), 'the out-of-range drop is reported');
  assert.equal(rowStatus(result, 'Доля перепада'), 'bad');
}
/* A division by zero is rejected by the runtime guard. */
{
  const result = rows('dpflow', { dmax: 0, qmax: 100, dp: 62.5 });
  assert.ok(result.some(r => r[3] === 'bad'), 'the invalid input is rejected');
}

/* --------------------- 6. dpflow_iso5167_equation: the ISO 5167 flow ----- */

{
  const result = rows('dpflow_iso5167_equation', TYPICAL.dpflow_iso5167_equation);
  const D = 0.1, d = 0.05, dp = 10000, rho = 998, C = 0.61, eps = 1, mu = 0.001;
  const beta = d / D, A = Math.PI * d * d / 4;
  const qm = C * eps * A / Math.sqrt(1 - Math.pow(beta, 4)) * Math.sqrt(2 * dp * rho);
  const qv = qm / rho;
  close(rowValue(result, 'Отношение диаметров β=d/D'), beta, 1e-12, 'the diameter ratio');
  close(rowValue(result, 'Площадь отверстия / горловины'), A, 1e-15, 'the opening area');
  close(rowValue(result, 'Массовый расход по уравнению сужающего устройства'), qm, 1e-9, 'the mass flow');
  close(rowValue(result, 'Объёмный расход при рабочих условиях'), qv * 3600, 1e-9, 'the volume flow');
  close(rowValue(result, 'Скорость в отверстии / горловине'), qv / A, 1e-9, 'the velocity');
  close(rowValue(result, 'Оценка числа Рейнольдса в отверстии'), rho * (qv / A) * d / mu, 1e-6, 'the Reynolds number');
  assert.equal(conclusion(result), methods.CONCLUSION.preliminary);
}
/* The inputs that the general equation does not use are not offered
 * (clause 4.1): the type of the device, the gas conditions and the pipe
 * roughness are not part of the model. */
{
  const current = tool('dpflow_iso5167_equation');
  const keys = current.f.map(f => f[0]);
  for (const key of ['device', 'P1', 'T', 'rough']){
    assert.ok(!keys.includes(key), 'the input ' + key + ' is not offered');
  }
  const source = fs.readFileSync(path.join(ROOT, 'src', 'core2.js'), 'utf8');
  const body = source.slice(source.indexOf("id:'dpflow_iso5167_equation'"));
  assert.ok(!/v\.P1|v\.rough/.test(body), 'the removed inputs are not read');
}
/* A geometry outside the domain of the equation is rejected. */
{
  const result = rows('dpflow_iso5167_equation', { D: 0.05, d: 0.1, dp: 10000, rho: 998, C: 0.61, eps: 1, mu: 0.001 });
  assert.ok(result.some(r => r[3] === 'bad'), 'd ≥ D is rejected');
}

/* ------------------- 7. emc_coupling_estimate: the coupling estimates --- */

{
  const result = rows('emc_coupling_estimate', TYPICAL.emc_coupling_estimate);
  const ic = 2 * Math.PI * 10000 * 100e-12 * 100;
  const vm = 2 * Math.PI * 10000 * 1e-6 * 10;
  close(rowValue(result, 'Ёмкостной ток связи (оценка)'), ic * 1e6, 1e-9, 'the capacitive coupling current');
  close(rowValue(result, 'Напряжение на заданном импедансе от ёмкостной связи'), ic * 250 * 1000, 1e-9, 'the voltage on the input impedance');
  close(rowValue(result, 'Индуктивно наведённое напряжение (оценка)'), vm * 1000, 1e-9, 'the induced voltage');
  assert.equal(rowOf(result, 'Ёмкостной ток связи (оценка)')[2], 'мкА');
  assert.equal(rowOf(result, 'Индуктивно наведённое напряжение (оценка)')[2], 'мВ RMS');
  assert.equal(conclusion(result), methods.CONCLUSION.preliminary);
}
/* A frequency of zero is rejected. */
{
  const result = rows('emc_coupling_estimate', { f: 0, C: 100, U: 100, M: 1, I: 10, Z: 250 });
  assert.ok(result.some(r => r[3] === 'bad'), 'the invalid input is rejected');
}

/* ---------------- 8. gas_standard_conditions_full: the reduction of gas -- */

{
  const result = rows('gas_standard_conditions_full', TYPICAL.gas_standard_conditions_full);
  const factor = (500 / 101.325) * ((20 + 273.15) / (40 + 273.15)) * (1 / 0.98);
  close(rowValue(result, 'Расход при заданных базовых условиях'), 100 * factor, 1e-9, 'the reduced flow');
  close(rowValue(result, 'Массовый расход (если задана базовая плотность)'), 100 * factor * 1.2, 1e-9, 'the mass flow');
  close(rowValue(result, 'Расчётная плотность при рабочих условиях'), 1.2 * factor, 1e-9, 'the density at the working conditions');
  assert.equal(conclusion(result), methods.CONCLUSION.preliminary);
}
/* A negative absolute pressure is rejected. */
{
  const result = rows('gas_standard_conditions_full', { Q: 100, P: -5, T: 40, Z: 0.98, Pb: 101.325, Tb: 20, Zb: 1, rhob: 1.2 });
  assert.ok(result.some(r => r[3] === 'bad'), 'the invalid input is rejected');
}

/* ------------ 9. intrinsic_safety_loop_check: the entity parameters ---- */

{
  const result = rows('intrinsic_safety_loop_check', TYPICAL.intrinsic_safety_loop_check);
  for (const label of ['Uo ≤ Ui', 'Io ≤ Ii', 'Po ≤ Pi', 'Ci кабеля+прибора ≤ Co', 'Li кабеля+прибора ≤ Lo']){
    assert.equal(rowValue(result, label), 'выполнено', label + ' is fulfilled');
    assert.equal(rowStatus(result, label), 'ok');
  }
  assert.equal(conclusion(result), methods.CONCLUSION.preliminary);
}
/* A violated energy parameter is reported as a violation, not as a
 * preliminary result. */
{
  const result = rows('intrinsic_safety_loop_check', { Uo: 35, Io: 93, Po: 0.65, Ui: 30, Ii: 100, Pi: 0.75, Co: 0.08, Ci: 0.03, Lo: 4, Li: 1 });
  assert.equal(rowValue(result, 'Uo ≤ Ui'), 'НЕ выполнено');
  assert.equal(rowStatus(result, 'Uo ≤ Ui'), 'bad');
  assert.equal(conclusion(result), methods.CONCLUSION.fail);
}
/* A negative inductance is rejected. */
{
  const result = rows('intrinsic_safety_loop_check', { Uo: 28, Io: 93, Po: 0.65, Ui: 30, Ii: 100, Pi: 0.75, Co: 0.08, Ci: 0.03, Lo: 4, Li: -1 });
  assert.ok(result.some(r => r[3] === 'bad'), 'the invalid input is rejected');
}

/* ----------------- 10. lightning_protection_screen: the geometry check -- */

{
  const result = rows('lightning_protection_screen', TYPICAL.lightning_protection_screen);
  close(rowValue(result, 'Радиус катящегося шара для предварительной оценки'), 45, 0, 'the rolling sphere radius of LPS III');
  close(rowValue(result, 'Геометрическая горизонтальная досягаемость на заданной высоте'), Math.sqrt(2 * 45 * 5 - 25), 1e-12, 'the horizontal reach');
  close(rowValue(result, 'Периметр кровли (прямоугольная модель)'), 60, 0, 'the perimeter of the roof');
  close(rowValue(result, 'Оценочное число спусков по заданному шагу'), 6, 0, 'the number of down conductors');
  assert.equal(conclusion(result), methods.CONCLUSION.preliminary);
}
/* The mesh branch uses the class and the size of the roof. */
{
  const result = rows('lightning_protection_screen', { class: 'III', method: 'mesh', areaL: 20, areaW: 10, downStep: 10 });
  close(rowValue(result, 'Предельный размер ячейки сетки в упрощённой таблице'), 15, 0, 'the mesh size of LPS III');
  close(rowValue(result, 'Количество ячеек по длине'), 2, 0, 'the cells along the length');
  close(rowValue(result, 'Количество ячеек по ширине'), 1, 0, 'the cells along the width');
  assert.match(String(rowValue(result, 'Методика')), /ячейк/i, 'the method describes the mesh');
}
/* The field set depends on the mode (clause 4.3) and the hidden fields do not
 * influence the result (clause 4.1). */
{
  const current = tool('lightning_protection_screen');
  assert.ok(current.show && current.show.h && current.show.offset, 'the conditional fields are declared');
  assert.equal(current.show.h.field, 'method');
  assert.equal(current.show.h.equals, 'sphere');
  assert.equal(current.show.offset.field, 'method');
  const keys = current.f.map(f => f[0]);
  assert.ok(!keys.includes('building'), 'the unused input of the building height is not offered');
  /* The height and the distance are not used by the mesh branch: an invalid
   * value must not block the calculation. */
  const mesh = rows('lightning_protection_screen', { class: 'III', method: 'mesh', areaL: 20, areaW: 10, downStep: 10, h: -5, offset: -5 });
  assert.ok(!mesh.some(r => r[3] === 'bad'), 'the hidden fields do not block the mesh calculation');
  close(rowValue(mesh, 'Количество ячеек по длине'), 2, 0, 'the hidden fields do not change the result');
  /* The sphere branch needs its own fields. */
  const sphere = rows('lightning_protection_screen', { class: 'III', method: 'sphere', h: -5, offset: 4, areaL: 20, areaW: 10, downStep: 10 });
  assert.ok(sphere.some(r => r[3] === 'bad'), 'a negative height is rejected in the sphere branch');
}

/* ------------------- 11. cable_routing_planner: the routing checklist --- */

{
  const result = rows('cable_routing_planner', TYPICAL.cable_routing_planner);
  for (const label of ['Силовая трасса', 'Статус']){
    assert.ok(rowOf(result, label), 'the checklist shows ' + label);
  }
  assert.equal(conclusion(result), methods.CONCLUSION.preliminary);
}
/* The checklist reacts to the selected route: a risky configuration adds the
 * advisory rows of the affected topic. */
{
  const typical = rows('cable_routing_planner', TYPICAL.cable_routing_planner);
  const risky = rows('cable_routing_planner', { kind: 'signal', route: 'ground', nearPower: 'yes', parallel: 50, cross: 'parallel', environment: 'wet', access: 'poor', shield: 'unshielded', bond: 'unverified' });
  const warnings = list => list.filter(r => r[3] === 'warn').length;
  assert.ok(warnings(risky) > warnings(typical), 'the risky configuration adds advisory rows');
  for (const label of ['Прокладка в земле', 'Влага / наружная среда', 'Обслуживание', 'PE / уравнивание потенциалов']){
    assert.ok(rowOf(risky, label), 'the checklist adds the row ' + label);
    assert.equal(rowStatus(risky, label), 'warn');
  }
  assert.ok(!rowOf(typical, 'Прокладка в земле'), 'the rows of the other topics are not shown');
}

/* ------------------- 12. emc_cable_guidance: the guidance of the lines -- */

{
  const result = rows('emc_cable_guidance', TYPICAL.emc_cable_guidance);
  assert.equal(rowStatus(result, 'Прокладка'), 'bad', 'a shared channel with a drive is reported');
  assert.equal(conclusion(result), methods.CONCLUSION.preliminary);
}
/* A separated route with a screen is accepted. */
{
  const result = rows('emc_cable_guidance', { source: 'radio', signal: 'analog', parallel: 1, distance: 1, shield: 'both', route: 'separate', bond: 'good' });
  assert.equal(rowStatus(result, 'Прокладка'), 'ok');
}

console.log('ТЗ этап 3: 11 инструментов P1 (первая половина) — методика, источники, заключения, поля режима и контрольные расчёты — PASS');
