'use strict';
/* IEC 60853-1:1985 Part 1 cyclic rating branch of cable_overload_pue:
 * 3.1.4 loss-load factor and 3.1.1 known 24-hour load cycle, single isolated
 * circuit, thermal capacitance neglected. Reference example 7.1 gives M = 1.16
 * and the temperature maximum at 17.5 h. */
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
const TP = global.EANormativeToolProfiles;
const tool = T.find(t => t.id === 'cable_overload_pue');
assert.ok(tool, 'cable overload tool exists');
const row = (rows, label) => rows.find(r => r[0] === label);
const near = (actual, expected, tol, msg) => {
  assert.equal(typeof actual, 'number', msg + ': numeric');
  assert.ok(Math.abs(actual - expected) <= tol, `${msg}: ${actual} != ${expected} ± ${tol}`);
};
const run = input => tool.fn(core2.vals(tool, { normProfile: 'iec', iecTask: 'cyclic', ...input }));

/* Registry and standard rules. */
assert.equal(TP.statusFor(tool, { normProfile: 'iec' }).available, true);
const rule = N.standardRule('iec', 'cyclic-rating');
assert.ok(rule && rule.standardId === 'iec-60853-1', 'IEC 60853-1 cyclic-rating rule is registered');
assert.equal(rule.rules.defaultSoilDiffusivity, 0.5e-6);
assert.match(rule.rules.scope, /18\/30 \(36\) кВ/);
assert.match(rule.rules.limitations, /Part 2/);
assert.ok(N.applicableStandardsFor({ id: 'cable_overload_pue' }, 'iec').some(r => /IEC 60364-4-43/.test(r.standard) && /IEC 60853-1/.test(r.embedded)));

/* 3.1.4: only loss-load factor μ is known. Defaults: W=48.13, T4=0.8,
 * theta=55 -> k ≈ 0.7; De=0.06, L=1, delta=0.5e-6 -> 1-beta(6) ≈ 0.60536. */
{
  const rows = run({ cycleCase: 'lossFactor', mu: 0.504 });
  near(row(rows, 'Коэффициент k = W·T4/θ(∞)')?.[1], 48.13 * 0.8 / 55, 1e-9, 'k = W·T4/θ∞');
  near(row(rows, '1 − β(6)')?.[1], 0.6053638754, 1e-8, '1 − β(6) for De=0.06 m, L=1 m, delta=0.5e-6');
  const expectedM = 1 / Math.sqrt(1 - (48.13 * 0.8 / 55) * (1 - 0.504) * 0.6053638754010133);
  near(row(rows, 'Циклический фактор M')?.[1], expectedM, 1e-9, 'loss-factor cyclic rating factor');
  near(row(rows, 'Допустимый пиковый ток цикла M·Iz')?.[1], expectedM * 25, 1e-8, 'allowable cyclic peak current');
  assert.ok(!rows.some(r => r[3] === 'bad'), 'default loss-factor calculation passes');
  assert.match(String(row(rows, 'Основание')?.[1]), /IEC 60853-1:1985/);
  assert.match(String(row(rows, 'Область применения')?.[1]), /теплоёмкость кабеля не учитывается/);
  assert.match(String(row(rows, 'Область применения')?.[1]), /18\/30 \(36\) кВ/);
  assert.match(String(row(rows, 'Ограничения')?.[1]), /п\. 6/);
  assert.equal(row(rows, 'Класс напряжения кабеля')?.[1], 'До 18/30 (36) кВ включительно');
}

/* Voltage scope: higher than 18/30 (36) kV is rejected explicitly. */
{
  const rows = run({ cycleVoltage: 'hv' });
  assert.equal(rows[0]?.[3], 'bad', 'above 18/30 (36) kV is not supported');
  assert.match(String(rows[0]?.[0]), /Не поддерживается/);
  assert.match(String(rows[0]?.[1]), /18\/30 \(36\) кВ/);
  assert.match(String(rows[0]?.[1]), /Part 2/);
}

/* 3.1.1: reference example 7.1 of IEC 60853-1: 24 currents, expected M ≈ 1.16
 * and maximum temperature at 17.5 h. */
{
  const rows = run({ cycleCase: 'knownCycle' });
  near(row(rows, 'Циклический фактор M')?.[1], 1.1617, 0.002, 'example 7.1 cyclic rating factor');
  assert.equal(row(rows, 'Расчётный час максимума температуры')?.[1], 17.5, 'example 7.1 temperature maximum hour');
  near(row(rows, 'Коэффициент загрузки потерь μ')?.[1], 0.5045336667, 1e-6, 'loss-load factor from cycle currents');
  near(row(rows, 'B = Σ Yi·θi для расчётного часа')?.[1], 0.32797, 0.0005, 'B from example 7.1');
  assert.equal(row(rows, 'Пиковый ток цикла')?.[1], 500);
  assert.equal(row(rows, 'Проверка пикового тока цикла')?.[3], 'bad', 'default Iz=25 A is below the example peak 500 A');
  const higherIz = run({ cycleCase: 'knownCycle', iecIz: 500 });
  // M·500 is larger than 500, so the example cycle is acceptable at its own peak rating.
  assert.equal(row(higherIz, 'Проверка пикового тока цикла')?.[3], 'ok');
}

/* Physical input checks and validation. */
{
  for (const bad of [
    { cycleCase: 'lossFactor', mu: 0 },
    { cycleCase: 'lossFactor', mu: 1.2 },
    { cycleVoltage: 'invalid' },
    { cycleCase: 'knownCycle', cycleCurrents: '1 2 3' },
    { cycleCase: 'knownCycle', cycleCurrents: '0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0' },
    { Wloss: 0 },
    { T4: -1 },
    { thetaInf: 0 },
    { De: 0 },
    { L: 0 },
    { delta: 0 },
    { Wloss: 100, thetaInf: 10 }, // k = 8 > 1
    { iecIz: 0 }
  ]) {
    const rows = run(bad);
    assert.equal(rows[0]?.[3], 'bad', 'invalid cyclic input rejected: ' + JSON.stringify(bad));
    assert.ok(!/NaN|Infinity/.test(JSON.stringify(rows)));
  }
}

/* Field visibility and preservation of protection/PUE branches. */
{
  const cyc = core2.vals(tool, { normProfile: 'iec', iecTask: 'cyclic' });
  for (const key of ['cycleVoltage', 'cycleCase', 'Wloss', 'T4', 'thetaInf', 'De', 'L', 'delta']) assert.equal(core2.fieldActive(tool, cyc, key), true, key + ' visible for cyclic task');
  assert.equal(core2.fieldActive(tool, cyc, 'iecIb'), false, 'Ib hidden for cyclic task');
  assert.equal(core2.fieldActive(tool, cyc, 'iecIz'), true, 'Iz visible for cyclic task');
  const prot = core2.vals(tool, { normProfile: 'iec', iecTask: 'protection' });
  for (const key of ['cycleVoltage', 'cycleCase', 'Wloss', 'T4', 'thetaInf', 'De', 'L', 'delta']) assert.equal(core2.fieldActive(tool, prot, key), false, key + ' hidden for protection task');
  assert.equal(core2.fieldActive(tool, prot, 'iecIb'), true, 'Ib visible for protection task');
  assert.equal(core2.fieldActive(tool, core2.vals(tool, { normProfile: 'iec', iecTask: 'cyclic', cycleCase: 'knownCycle' }), 'cycleCurrents'), true, 'hourly currents visible in known-cycle mode');
  assert.equal(core2.fieldActive(tool, cyc, 'cycleCurrents'), false, 'hourly currents hidden in loss-factor mode');
  const protRows = tool.fn(core2.vals(tool, { normProfile: 'iec', iecTask: 'protection' }));
  assert.ok(protRows.some(r => r[0] === 'Условие Ib ≤ In' && r[3] === 'ok'), 'protection task still works');
  const pue = tool.fn(core2.vals(tool, { normProfile: 'pue', kind: 'short', place: 'ground', base: '0.6', t: '0.5' }));
  assert.equal(row(pue, 'Допустимая перегрузка (отношение к номинальному)')?.[1], 1.35, 'PUE branch unchanged');
}

console.log('IEC 60853-1 Part 1: циклический фактор нагрузки M (пример 7.1: M = 1,16, 17,5 ч) — PASS');
