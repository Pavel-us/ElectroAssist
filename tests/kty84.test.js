'use strict';
// KTY84 silicon PTC sensor: typical table, quadratic approximation, inverse,
// line-resistance correction and explicit validity-range warnings.
const assert = require('node:assert/strict');
const store = new Map();
global.localStorage = {
  getItem: k => store.has(k) ? store.get(k) : null,
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: k => store.delete(k)
};
global.window = global;
for (const f of ['iec-ampacity-db', 'iec-installation-catalog', 'pue-normative-data', 'motor-data', 'normative-extra-data', 'normative-extra', 'normative-links', 'pue-reference']) require('../src/' + f + '.js');
const { T, vals } = require('../src/core2.js');
require('../src/normative.js');
require('../src/normative-tool-profiles.js');

const tool = T.find(t => t.id === 'kty84');
assert.ok(tool, 'KTY84 calculator exists');
const run = patch => tool.fn({ ...vals(tool), ...patch });
const find = (rows, prefix) => rows.find(r => String(r[0]).startsWith(prefix));
const close = (actual, expected, tolerance, label) => assert.ok(Math.abs(actual - expected) <= tolerance, `${label}: ${actual} != ${expected}`);

// Registry and normative classification.
assert.ok(T.some(t => t.id === 'kty84'), 'KTY84 is registered');
const N = global.EANormative;
assert.equal(N.normativeClass(tool), 'norm-free', 'KTY84 is a sensor characteristic, not an IEC 60751 class check');

// Typical table: resistance -> temperature.
assert.equal(run({}).length > 0, true);
assert.equal(run({})[0][0], 'Температура');
assert.equal(run({})[0][3], 'ok');
close(run({})[0][1], 25, 1e-9, 'default R25 = 603 ohm');
for (const [R, expected] of [[359, -40], [498, 0], [1000, 100], [1334, 150], [2624, 300]]) {
  const rows = run({ m: 'rt', R });
  close(rows[0][1], expected, 1e-9, `table R=${R}`);
  assert.equal(rows[0][3], 'ok', `table R=${R} is in range`);
}

// Typical table: temperature -> resistance.
for (const [temp, expected] of [[-40, 359], [0, 498], [25, 603], [100, 1000], [150, 1334], [300, 2624]]) {
  const rows = run({ m: 'tr', T: temp });
  close(rows[0][1], expected, 1e-9, `table T=${temp}`);
  assert.equal(rows[0][3], 'ok', `table T=${temp} is in range`);
}

// Datasheet tolerance windows for both models.
const k130 = run({ mdl: 'k130', m: 'tr', T: 100 });
assert.equal(find(k130, 'Допуск сопротивления по таблице')[1], '970.0…1030.0 Ом');
assert.equal(find(k130, 'Предел температуры по таблице')[1], '±4.90 K');
const k150 = run({ mdl: 'k150', m: 'tr', T: 25 });
assert.equal(find(k150, 'Допуск сопротивления по таблице')[1], '565.0…641.0 Ом');
assert.ok(find(k150, 'Предел температуры по таблице')[1].includes('8.54'), 'KTY84/150 temperature error at 25 C');

// Quadratic model: forward, inverse and deviation from the table.
const quadForward = run({ mod: 'quad', m: 'tr', T: 100 });
close(quadForward[0][1], 1025.07361875, 0.01, 'quadratic formula at 100 C');
const quadInverse = run({ mod: 'quad', m: 'rt', R: 1000 });
close(quadInverse[0][1], 96.11761911752332, 0.01, 'quadratic inverse for 1000 ohm');
assert.equal(quadInverse[0][3], 'ok', 'quadratic inverse is inside formula range');
close(find(quadForward, 'Отклонение формулы от таблицы')[1], 2.507361875, 0.01, 'formula deviation at 100 C');
assert.equal(find(quadForward, 'Отклонение формулы от таблицы')[3], '', 'small deviation has no warning status');

// Quadratic validity range and explicit warning.
const quadOut = run({ mod: 'quad', m: 'tr', T: 200 });
assert.equal(quadOut[0][3], 'warn', 'quadratic formula outside -30...130 C is warned');
assert.ok(quadOut.some(r => /квадратичной формулы/.test(String(r[1]))), 'out-of-range formula warning is present');
const quadInverseOut = run({ mod: 'quad', m: 'rt', R: 603 });
assert.equal(quadInverseOut[0][3], 'ok');

// Table validity range and explicit warning.
const tableOut = run({ m: 'tr', T: 350 });
assert.equal(tableOut[0][3], 'bad', 'temperature outside the table is rejected as a status');
close(tableOut[0][1], 2624, 1e-9, 'table boundary value is shown');
assert.ok(tableOut.some(r => /вне табличного диапазона/.test(String(r[1]))), 'out-of-range table warning is present');
const tableLow = run({ m: 'rt', R: 100 });
assert.equal(tableLow[0][3], 'bad', 'resistance below the table is warned');
close(tableLow[0][1], -40, 1e-9, 'table lower boundary is shown');
assert.ok(tableLow.some(r => /ниже табличного минимума/.test(String(r[1]))), 'low-resistance warning is present');

// Two-wire line correction.
const corrected = run({ m: 'rt', R: 1001, Rl: 1 });
close(corrected[0][1], 100, 1e-9, 'line resistance is subtracted');
assert.ok(corrected.some(r => r[0] === 'Ошибка, если линию не учесть'), 'line-resistance error row is shown');
const uncorrected = run({ m: 'rt', R: 1001, Rl: 0 });
assert.ok(uncorrected[0][1] > corrected[0][1], 'uncompensated reading is higher');

// Sensitivity is positive at 25 C for both models.
assert.ok(find(run({ m: 'tr', T: 25 }), 'Чувствительность')[1] > 0);
assert.ok(find(run({ mod: 'quad', m: 'tr', T: 25 }), 'Чувствительность')[1] > 0);

// Invalid and custom inputs must not throw.
for (const patch of [{ R: NaN }, { R: Infinity }, { Rl: 1e300 }, { mdl: 'unknown' }, { mod: 'unknown' }, { m: 'unknown' }]) {
  const rows = tool.fn({ ...vals(tool), ...patch });
  assert.ok(Array.isArray(rows) && rows.length, 'invalid input returns rows');
  assert.equal(rows[0][0], 'Ошибка ввода', `invalid input ${JSON.stringify(patch)} is rejected`);
  assert.equal(rows[0][3], 'bad');
}
// The parameters of the quadratic formula and the temperature of the inverse
// direction are hidden in the default mode: their value must not block the
// calculation (clause 4.1 of the specification).
for (const patch of [{ T: -Infinity }, { R25: 0 }, { a: 1e300 }, { b: -1e300 }]) {
  const rows = tool.fn({ ...vals(tool), ...patch });
  assert.ok(Array.isArray(rows) && rows.length, 'the hidden input returns rows');
  assert.ok(!rows.some(r => r[3] === 'bad'), `the hidden input ${JSON.stringify(patch)} does not block the calculation`);
}
// In its own mode the same input is checked.
for (const patch of [{ T: -Infinity }, { R25: 0 }, { a: 1e300 }, { b: -1e300 }]) {
  const rows = tool.fn({ ...vals(tool), ...patch, mod: 'quad', m: 'tr' });
  assert.ok(rows.some(r => r[3] === 'bad'), `the input ${JSON.stringify(patch)} is rejected in its own mode`);
}
const noRoot = run({ mod: 'quad', m: 'rt', R: 1 });
assert.equal(noRoot[0][0], 'Ошибка ввода', 'quadratic formula without a real root is rejected');
assert.ok(find(run({ m: 'rt', R: 603, Rl: 603 }), 'Ошибка ввода'), 'line resistance equal to the reading is rejected');

console.log('KTY84 silicon sensor: table, tolerance windows, quadratic formula, inverse, line correction and validity warnings — PASS');
