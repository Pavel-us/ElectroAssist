'use strict';
/* Разделение методик ПУЭ и IEC в «Кабеле по автомату» и синхронных кабельных расчётах:
 * K_t по профильным таблицам, температура жилы 65/70 °C, ближайшая табличная температура,
 * проверка перегрузки IEC 60898-1 vs ПУЭ гл. 3.1 п. 3.1.11. */
const assert = require('node:assert/strict');
const store = new Map();
global.localStorage = {getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k)};
global.window = global;
for (const f of ['iec-ampacity-db.js', 'iec-installation-catalog.js', 'pue-normative-data.js', 'normative-extra-data.js', 'protection-devices-data.js']) {
  try { require('../src/' + f); } catch (_) {}
}
const core = require('../src/core.js');
require('../src/core2.js');
require('../src/normative.js');
const N = global.EANormative;
const byId = id => core.T.find(t => t.id === id);
const row = (rows, label) => rows.find(r => r[0] === label);
const setProfile = profile => N.save({profile, mode: 'database', revision: '', ampacityCsv: '', criteriaCsv: '', maxVoltageDrop: '', tripMultiplier: '', region: '', notes: ''});
const breakerValues = over => ({...core.vals(byId('cablebybreaker')), In: 16, curve: 'C', U: 230, ph: 1, mat: 'cu', L: 30, cos: 0.95, du: 3, temp: 30, insul: 'pvc', condT: 20, xkm: 0, group: 1, install: 'air', ...over});

/* Кейс 1: IEC, 16 А, медь, ПВХ, 30 °C, воздух. */
setProfile('iec');
{
  const rows = byId('cablebybreaker').fn(breakerValues());
  assert.equal(row(rows, 'Коэффициент температуры K_t')[1], 1, 'IEC: K_t at 30 °C air is 1.00');
  assert.equal(row(rows, 'Температура жилы для расчёта')[1], 70, 'IEC: PVC conductor temperature is 70 °C');
  assert.ok(row(rows, 'Падение напряжения при 70 °C (ПВХ)'), 'IEC: voltage drop is labelled with 70 °C PVC');
  const overload = row(rows, 'Примечание по защите от перегрузки');
  assert.match(String(overload[1]), /ГОСТ IEC 60898-1/);
  assert.match(String(overload[1]), /I2 = 1,45·In = 23,2 А/);
  assert.match(String(overload[1]), /I2 ≤ 1,45·Iдоп/);
  assert.ok(!/3\.1\.11/.test(String(overload[1])), 'IEC overload note does not cite PUE 3.1.11');
}

/* Кейс 2: ПУЭ, 16 А, медь, ПВХ, 30 °C, воздух. */
setProfile('pue');
{
  const rows = byId('cablebybreaker').fn(breakerValues());
  assert.equal(row(rows, 'Коэффициент температуры K_t')[1], 0.94, 'PUE: K_t at 30 °C for 65 °C PVC is 0.94');
  assert.equal(row(rows, 'Температура жилы для расчёта')[1], 65, 'PUE: PVC conductor temperature is 65 °C');
  assert.ok(row(rows, 'Падение напряжения при 65 °C (ПВХ)'), 'PUE: voltage drop is labelled with 65 °C PVC');
  assert.equal(row(rows, 'Минимальное сечение по длительно допустимому току (In ≤ Iдоп)')[1], 1.5);
  const overload = row(rows, 'Примечание по защите от перегрузки');
  assert.equal(overload[3], 'warn', 'PUE: 1.25·In > Iдоп warning is shown');
  assert.match(String(overload[1]), /ПУЭ гл\. 3\.1, п\. 3\.1\.11/);
  assert.match(String(overload[1]), /Iдоп = 17,86 А ≥ In = 16 А/);
  assert.match(String(overload[1]), /1,25·In = 20 А > Iдоп = 17,86 А/);
  assert.match(String(overload[1]), /НЕ выполняется/);
  assert.ok(!/60898|I2 = 1,45/.test(String(overload[1])), 'PUE overload note does not carry the IEC 60898-1 formula');
}

/* Нет точной температуры в таблице — берётся ближайшая, в выводе есть примечание. */
setProfile('iec');
{
  const rows = byId('cablebybreaker').fn(breakerValues({temp: 33}));
  assert.equal(row(rows, 'Коэффициент температуры K_t')[1], 0.94, 'IEC: 33 °C uses nearest tabulated 35 °C (PVC 0.94)');
  assert.match(String(row(rows, 'Примечание по температуре окружающей среды')[1]), /33 °C отсутствует.*ближайшее.*35 °C/);
}
setProfile('pue');
{
  const rows = byId('cablebybreaker').fn(breakerValues({temp: 33}));
  assert.equal(row(rows, 'Коэффициент температуры K_t')[1], 0.87, 'PUE: 33 °C uses nearest tabulated 35 °C for 65 °C PVC (0.87)');
  assert.match(String(row(rows, 'Примечание по температуре окружающей среды')[1]), /33 °C отсутствует.*ближайшее.*35 °C/);
}

/* Синхронные кабельные калькуляторы используют ту же температуру жилы и K_t. */
{
  setProfile('iec');
  const wireIec = byId('cablebywire').fn(core.vals(byId('cablebywire'), {temp: 30, insul: 'pvc'}));
  assert.equal(row(wireIec, 'Температура жилы для расчёта R')[1], 70, 'cablebywire IEC uses 70 °C PVC');
  assert.equal(row(wireIec, 'Коэффициент температуры (по нормативной таблице)')[1], 1, 'cablebywire IEC K_t at 30 °C is 1.00');
  const dropIec = byId('cablebydrop').fn(core.vals(byId('cablebydrop'), {insul: 'pvc'}));
  assert.ok(row(dropIec, 'Падение напряжения при 70 °C (ПВХ)'), 'cablebydrop IEC labels PVC drop at 70 °C');
  const protectIec = byId('cable_protect').fn(core.vals(byId('cable_protect')));
  assert.match(String(row(protectIec, 'Проверка перегрузки I2 ≤ 1,45·Iz')[1]), /ГОСТ IEC 60898-1/);

  setProfile('pue');
  const wirePue = byId('cablebywire').fn(core.vals(byId('cablebywire'), {temp: 30, insul: 'pvc'}));
  assert.equal(row(wirePue, 'Температура жилы для расчёта R')[1], 65, 'cablebywire PUE uses 65 °C PVC');
  assert.equal(row(wirePue, 'Коэффициент температуры (по нормативной таблице)')[1], 0.94, 'cablebywire PUE K_t at 30 °C is 0.94');
  const dropPue = byId('cablebydrop').fn(core.vals(byId('cablebydrop'), {insul: 'pvc'}));
  assert.ok(row(dropPue, 'Падение напряжения при 65 °C (ПВХ)'), 'cablebydrop PUE labels PVC drop at 65 °C');
  const protectPue = byId('cable_protect').fn(core.vals(byId('cable_protect'), {Ib: 16, In: 16, Iz: 18, S: 1.5}));
  const protectOverload = row(protectPue, 'Проверка перегрузки по ПУЭ гл. 3.1, п. 3.1.11');
  assert.ok(protectOverload, 'cable_protect PUE exposes the PUE 3.1.11 overload row');
  assert.match(String(protectOverload[1]), /1,25·In = 20 А > Iдоп = /);
  assert.equal(protectOverload[3], 'warn');
  const mcbPue = byId('mcb').fn(core.vals(byId('mcb'), {I: 14, Iz: 18, In: 16}));
  assert.match(String(row(mcbPue, 'Примечание по защите от перегрузки')[1]), /ПУЭ гл\. 3\.1, п\. 3\.1\.11/);

  setProfile('iec');
}
console.log('Кабель по автомату: K_t, 65/70 °C, ближайшая температура и проверка перегрузки ПУЭ/IEC — PASS');
