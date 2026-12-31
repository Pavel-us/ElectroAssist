'use strict';
/* PUE 2.5.79 lightning-protection ropes: minimum cross-section by voltage,
 * crossings and multi-circuit supports, and selection/check by GOST 3062-80,
 * GOST 3063-80, GOST 3064-80 assortment tables. */
const assert = require('node:assert/strict');
const path = require('node:path');
const SRC = path.join(__dirname, '..', 'src');
const store = new Map();
global.localStorage = {
  getItem: k => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: k => store.delete(k)
};
global.window = global;
for (const f of ['iec-ampacity-db', 'iec-installation-catalog', 'pue-normative-data', 'motor-data', 'iec-motor-data', 'normative-extra-data', 'normative-extra', 'normative-links']) require(path.join(SRC, f + '.js'));
require(path.join(SRC, 'core.js'));
require(path.join(SRC, 'normative.js'));
const core2 = require(path.join(SRC, 'core2.js'));
require(path.join(SRC, 'normative-tool-profiles.js'));
const T = core2.T;
const N = global.EANormative;
const tool = T.find(t => t.id === 'vl_min_section_pue');
assert.ok(tool, 'overhead-line tool exists');
const row = (rows, label) => rows.find(r => r[0] === label);
const run = input => tool.fn(core2.vals(tool, { normProfile: 'pue', kind: 'lightning-rope', ...input }));
const text = rows => JSON.stringify(rows);

/* Registry and profile wiring. */
const pueRef = N.applicableStandardsFor({ id: 'vl_min_section_pue' }, 'pue');
assert.ok(pueRef.some(r => /2\.5\.79/.test(r.clauses) && /ГОСТ 3062-80/.test(r.clauses)), 'PUE reference includes 2.5.79 and GOST 3062/3063/3064');
assert.ok(tool.f.some(f => f[0] === 'ropeGost'), 'rope assortment field exists');

/* GOST 3062-80 / 3063-80 / 3064-80 tables are loaded. */
for (const [id, count, sample] of [
  ['GOST-3062-80-ROPE', 33, { d: 8.0, a: 38.01, m: 330.5 }],
  ['GOST-3063-80-ROPE', 33, { d: 10.0, a: 60.35, m: 519.0 }],
  ['GOST-3064-80-ROPE', 32, { d: 9.9, a: 57.18, m: 488.0 }]
]) {
  const table = N.extraTableById(id);
  assert.ok(table, id + ' is loaded');
  assert.equal(Object.keys(table.rows).length, count, id + ' row count');
  const hit = Object.values(table.rows).find(r => Math.abs(r[0] - sample.d) < 1e-9);
  assert.ok(hit, id + ' has diameter ' + sample.d);
  assert.ok(Math.abs(hit[1] - sample.a) < 1e-9 && Math.abs(hit[2] - sample.m) < 1e-9, id + ' row values for ' + sample.d);
}

/* PUE 2.5.79 minimum cross-section conditions. */
for (const [label, input, expected, condition] of [
  ['35 kV no crossings', { ropeVoltage: '35', ropeCross: 'none', ropeMulti: 'no' }, 35, /без пересечений/],
  ['35 kV special railway crossing', { ropeVoltage: '35', ropeCross: 'rail-ice', ropeMulti: 'no' }, 35, /железными дорогами/],
  ['35 kV other crossing', { ropeVoltage: '35', ropeCross: 'other', ropeMulti: 'no' }, 50, /остальные условия/],
  ['35 kV multi-circuit', { ropeVoltage: '35', ropeCross: 'none', ropeMulti: 'yes' }, 50, /двухцепных/],
  ['110–150 kV', { ropeVoltage: '110-150', ropeCross: 'none', ropeMulti: 'no' }, 50, /110–150/],
  ['220 kV and above', { ropeVoltage: '220+', ropeCross: 'none', ropeMulti: 'no' }, 70, /220 кВ/]
]) {
  const rows = run(input);
  assert.equal(row(rows, 'Наименьшее допустимое сечение грозозащитного троса')?.[1], expected, label + ': minimum area');
  assert.match(String(row(rows, 'Условие по ПУЭ 2.5.79')?.[1]), condition, label + ': condition text');
  assert.match(String(row(rows, 'Требование к тросу')?.[1]), /ОЖ.*нераскручивающийся/, label + ': ОЖ and Н requirement');
}

/* Minimum suitable standard sizes for all three GOST rope types. */
const expected = {
  35: { gost3062: [8.0, 38.01], gost3063: [8.1, 38.46], gost3064: [7.8, 35.34] },
  50: { gost3062: [9.2, 50.45], gost3063: [10.0, 60.35], gost3064: [9.9, 57.18] },
  70: { gost3062: [11.5, 80.61], gost3063: [11.0, 72.95], gost3064: [11.5, 74.65] }
};
const voltageFor = { 35: { ropeVoltage: '35', ropeCross: 'none' }, 50: { ropeVoltage: '110-150' }, 70: { ropeVoltage: '220+' } };
for (const [need, byGost] of Object.entries(expected)) {
  for (const [ropeGost, [diameter, area]] of Object.entries(byGost)) {
    const rows = run({ ...voltageFor[need], ropeGost });
    assert.equal(row(rows, 'Минимальный диаметр по сортаменту')?.[1], diameter, `${need} mm² ${ropeGost}: minimum diameter`);
    assert.equal(row(rows, 'Расчётная площадь сечения')?.[1], area, `${need} mm² ${ropeGost}: area`);
  }
}

/* Accepted diameter check. */
{
  const rows = run({ ropeVoltage: '220+', ropeGost: 'gost3063', ropeDia: 11 });
  assert.equal(row(rows, 'Принятый диаметр каната')?.[1], 11);
  assert.equal(row(rows, 'Проверка по ПУЭ 2.5.79')?.[3], 'ok');
  assert.equal(row(rows, 'Фактическая расчётная площадь')?.[1], 72.95);
}
{
  const rows = run({ ropeVoltage: '220+', ropeGost: 'gost3063', ropeDia: 10 });
  assert.equal(row(rows, 'Проверка по ПУЭ 2.5.79')?.[3], 'bad', 'diameter 10 mm has only 60.35 mm² and fails 70 mm²');
  assert.equal(row(rows, 'Фактическая расчётная площадь')?.[1], 60.35);
}
{
  const rows = run({ ropeVoltage: '35', ropeGost: 'gost3064', ropeDia: 7.0 });
  assert.equal(row(rows, 'Проверка по ПУЭ 2.5.79')?.[3], 'bad', 'diameter 7.0 mm has 29.22 mm² and fails 35 mm²');
}
{
  const rows = run({ ropeVoltage: '35', ropeGost: 'gost3063', ropeDia: 10.5 });
  assert.equal(row(rows, 'Нет значения')?.[3], 'bad', 'diameter outside the assortment is rejected');
  assert.match(String(row(rows, 'Нет значения')?.[1]), /нет в сортаменте/);
}
{
  const rows = run({ ropeVoltage: '35', ropeGost: 'gost3064' });
  assert.match(String(row(rows, 'Принятый диаметр каната')?.[1]), /не задан/);
  assert.ok(!rows.some(r => r[3] === 'bad'), 'no accepted diameter still shows the minimum standard size without an error');
}

/* Fields follow the mode; IEC branch is not affected. */
{
  const base = core2.vals(tool, { normProfile: 'pue', kind: 'lightning-rope' });
  for (const key of ['ice', 'wire', 'cross', 'S']) assert.equal(core2.fieldActive(tool, base, key), false, key + ' is hidden in rope mode');
  for (const key of ['ropeVoltage', 'ropeCross', 'ropeMulti', 'ropeGost', 'ropeDia']) assert.equal(core2.fieldActive(tool, base, key), true, key + ' is visible in rope mode');
  const above = core2.vals(tool, { normProfile: 'pue', kind: 'above' });
  for (const key of ['ice', 'wire', 'cross', 'S']) assert.equal(core2.fieldActive(tool, above, key), true, key + ' is visible in the conductor mode');
  for (const key of ['ropeVoltage', 'ropeCross', 'ropeMulti', 'ropeGost', 'ropeDia']) assert.equal(core2.fieldActive(tool, above, key), false, key + ' is hidden outside rope mode');
  const iec = tool.fn(core2.vals(tool, { normProfile: 'iec', kind: 'lightning-rope', ropeVoltage: 'invalid' }));
  assert.ok(!/Норматив не реализован/.test(text(iec)), 'IEC branch still calculates with its own inputs');
  assert.ok(iec.some(r => r[0] === 'Наименьшее допустимое сечение'), 'IEC branch returns its minimum section');
}
{
  const bad = run({ ropeVoltage: '999' });
  assert.equal(bad[0][3], 'bad');
  assert.ok(!/NaN|Infinity/.test(text(bad)));
}

console.log('ПУЭ 2.5.79: грозозащитные тросы и сортамент ГОСТ 3062-80/3063-80/3064-80 — PASS');
