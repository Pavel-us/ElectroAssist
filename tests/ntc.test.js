'use strict';
// NTC thermistor: both directions, transparency of R/R0, the physically expected
// result when R = R0, B-model validity warning and invalid input handling.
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

const tool = T.find(t => t.id === 'ntc');
assert.ok(tool, 'NTC calculator exists');
const run = patch => tool.fn({ ...vals(tool), ...patch });
const row = (rows, prefix) => rows.find(r => String(r[0]).startsWith(prefix));
const close = (actual, expected, tolerance, label) => assert.ok(Math.abs(actual - expected) <= tolerance, `${label}: ${actual} != ${expected}`);

// Default direction: 10 kOhm at 25 C.
close(run({})[0][1], 25, 1e-9, 'default NTC point');

// Reported case: R = R0 at T0 = 10 C must return exactly T0 and explain why.
const reported = run({ m: 'rt', R0: 10000, T0: 10, B: 3950, R: 10000, T: 50 });
close(reported[0][1], 10, 1e-9, 'R = R0 returns T0');
assert.equal(reported[0][3], 'ok');
close(row(reported, 'Отношение R/R0')[1], 1, 1e-12, 'R/R0 ratio');
assert.ok(row(reported, 'Пояснение'), 'R = R0 is explained instead of looking like an echo');
assert.equal(row(reported, 'Температурный коэффициент')[1] < 0, true, 'NTC coefficient is negative');

// The temperature field must not affect resistance -> temperature mode.
const reportedDifferentT = run({ m: 'rt', R0: 10000, T0: 10, B: 3950, R: 10000, T: 120 });
close(reportedDifferentT[0][1], 10, 1e-9, 'temperature input is ignored in rt mode');

// A real resistance change must produce a different temperature.
const half = run({ m: 'rt', R0: 10000, T0: 10, B: 3950, R: 5000 });
close(half[0][1], 24.804540749786042, 1e-9, 'R = R0/2 at 25 C nominal');
assert.deepEqual(half[0][3], 'ok');

// Reverse direction: 50 C at T0 = 10 C.
const reverse = run({ m: 'tr', R0: 10000, T0: 10, B: 3950, T: 50 });
close(reverse[0][1], 1778.5664490825347, 1e-6, 'resistance at 50 C');
close(row(reverse, 'Отношение R/R0')[1], 0.17785664490825347, 1e-9, 'reverse ratio');

// Round trip: tr result fed back into rt.
const back = run({ m: 'rt', R0: 10000, T0: 10, B: 3950, R: reverse[0][1] });
close(back[0][1], 50, 1e-9, 'tr -> rt round trip');

// B-model validity warning far from the nominal temperature.
const far = run({ m: 'rt', R0: 10000, T0: 10, B: 3950, R: 500 });
assert.equal(far[0][3], 'warn', 'far from T0 is warned');
assert.ok(row(far, 'Внимание'), 'validity warning row is present');
const farReverse = run({ m: 'tr', R0: 10000, T0: 10, B: 3950, T: 120 });
assert.equal(farReverse[0][3], 'warn', 'reverse far from T0 is warned');

// The field that does not belong to the selected direction is ignored.
close(run({ m: 'rt', T: 80 })[0][1], 25, 1e-9, 'temperature is ignored in rt mode');
close(run({ m: 'tr', R: 50 })[0][1], 3588.1825819290834, 1e-6, 'resistance is ignored in tr mode');

// Invalid data must not throw and must not return NaN as a result.
const invalid = [
  { m: 'unknown' },
  { R0: 0 },
  { R0: -1 },
  { B: 0 },
  { B: -3950 },
  { T0: -273.15 },
  { T0: -300 },
  { T0: NaN },
  { R: 0 },
  { R: -5 },
  { R: NaN },
  { R: Infinity },
  { m: 'tr', T: -273.15 },
  { m: 'tr', T: -400 },
  { m: 'tr', T: NaN },
  { m: 'tr', T: Infinity }
];
for (const patch of invalid) {
  const rows = run(patch);
  assert.ok(Array.isArray(rows) && rows.length, `invalid input ${JSON.stringify(patch)} returns rows`);
  assert.equal(rows[0][0], 'Ошибка ввода', `invalid input ${JSON.stringify(patch)} is rejected`);
  assert.equal(rows[0][3], 'bad');
  assert.equal(typeof rows[0][1], 'string', 'rejection row carries a message, not a numeric result');
}

console.log('NTC thermistor: both directions, R/R0 transparency, T0 at R=R0, validity warning and invalid input handling — PASS');
