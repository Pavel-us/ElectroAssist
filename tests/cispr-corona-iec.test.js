'use strict';
/* IEC corona branch of vl_corona_diameter_pue: CISPR TR 18-1:2017 Annex A
 * surface-gradient calculation and CISPR TR 18-3:2017 §5.3 CIGRÉ prediction.
 * The Annex C example (1050 kV, 8 x 30 mm, bundle gap 450 mm, phase gap 15 m,
 * mean height 25 m) is the reference vector: outer phases 16.5 kV/cm, centre
 * phase 18.2 kV/cm (Section C.2 of CISPR TR 18-3:2017). */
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
const TP = global.EANormativeToolProfiles;
const N = global.EANormative;
const tool = T.find(t => t.id === 'vl_corona_diameter_pue');
assert.ok(tool, 'corona tool exists');
const row = (rows, label) => rows.find(r => r[0] === label);
const near = (actual, expected, tolerance, message) => {
  assert.equal(typeof actual, 'number', message + ': numeric row');
  assert.ok(Math.abs(actual - expected) <= tolerance, `${message}: ${actual} != ${expected} ± ${tolerance}`);
};
const save = profile => N.save({ profile, mode: 'database', revision: '', ampacityCsv: '', criteriaCsv: '', maxVoltageDrop: '', tripMultiplier: '', region: '', notes: '' });
const run = input => tool.fn(core2.vals(tool, input));
const hasBad = rows => rows.some(r => Array.isArray(r) && r[3] === 'bad');
const text = rows => JSON.stringify(rows);

/* Profile wiring: PUE remains the native table branch, IEC is enabled and
 * never substitutes table 2.5.6. */
save('iec');
assert.deepEqual(TP.configFor(tool).supported, ['pue', 'iec']);
const statusIec = TP.statusFor(tool, { normProfile: 'iec' });
assert.equal(statusIec.available, true, 'IEC profile is available');
assert.match(statusIec.message, /CISPR TR 18-1:2017/);
assert.match(statusIec.message, /CISPR TR 18-3:2017/);
assert.equal(core2.fieldActive(tool, { ...core2.vals(tool), normProfile: 'pue', layout: 'flat' }, 'height'), false, 'IEC geometry is hidden in PUE');
assert.equal(core2.fieldActive(tool, { ...core2.vals(tool), normProfile: 'iec', n: '1' }, 'height'), true, 'IEC geometry is visible in IEC');
assert.equal(core2.fieldActive(tool, { ...core2.vals(tool), normProfile: 'iec', n: '1' }, 'bundleGap'), false, 'bundle gap is hidden for a single conductor');
assert.equal(core2.fieldActive(tool, { ...core2.vals(tool), normProfile: 'iec', n: '3' }, 'bundleGap'), true, 'bundle gap is visible for a bundle');

save('iec');
const iecDefault = run({ normProfile: 'iec' });
assert.ok(!hasBad(iecDefault), 'IEC default calculation runs without a refusal');
assert.ok(!/таблица 2\.5\.6|ПУЭ/.test(text(iecDefault)), 'IEC branch does not cite or substitute the PUE table');
assert.ok(/CISPR TR 18-1:2017/.test(String(row(iecDefault, 'Основание')?.[1])), 'IEC branch cites CISPR TR 18-1');

/* CISPR TR 18-3 Annex C reference example. */
const example = run({ normProfile: 'iec', U: '1050', n: '8', d: 30, bundleGap: 450, phaseGap: 15, height: 25, layout: 'flat' });
assert.ok(!hasBad(example), 'reference example is calculated');
const gmax = row(example, 'Максимальная напряжённость поля на поверхности провода g_max (RMS)')?.[1];
near(gmax, 18.2, 0.2, 'Annex C centre-phase g_max');
assert.match(String(row(example, 'Напряжённость поля по фазам (RMS)')?.[1]), /16,29 \/ 18,13 \/ 16,29/, 'outer and centre phase gradients');
near(row(example, 'Начальная напряжённость короны по Пику g_c')?.[1], 31 * (1 + 0.308 / 1.5), 0.02, 'Peek critical gradient for r = 1.5 cm');
near(row(example, 'Прогноз радиопомех на 20 м (CIGRÉ, 500 кГц)')?.[1], 51.46, 0.25, 'CIGRÉ prediction for reference example');
assert.equal(row(example, 'Прогноз радиопомех на 20 м (CIGRÉ, 500 кГц)')?.[3], 'warn', 'U = 1050 kV is outside the CIGRÉ validity range');
assert.match(String(row(example, 'Область применимости CIGRÉ')?.[1]), /200–765 кВ/);

/* Accepted diameter checks. */
const fails = run({ normProfile: 'iec', U: '500', n: '3', d: 10, bundleGap: 400, phaseGap: 12, height: 20 });
assert.equal(row(fails, 'Проверка принятого диаметра по Пику')?.[3], 'bad', 'small accepted diameter fails the Peek check');
const passes = run({ normProfile: 'iec', U: '500', n: '3', d: 30, bundleGap: 400, phaseGap: 12, height: 20 });
assert.equal(row(passes, 'Проверка принятого диаметра по Пику')?.[3], 'ok', 'sufficient accepted diameter passes');
near(row(passes, 'Максимальная напряжённость поля на поверхности провода g_max (RMS)')?.[1], 16.6355, 0.01, '500 kV three-conductor bundle gradient');
near(row(passes, 'Прогноз радиопомех на 20 м (CIGRÉ, 500 кГц)')?.[1], 3.5 * 16.6355 + 12 * 1.5 - 30, 0.02, 'CIGRÉ formula result');
assert.equal(row(passes, 'Прогноз радиопомех на 20 м (CIGRÉ, 500 кГц)')?.[3], 'ok', '200–765 kV and g_max 12–20 kV/cm is inside the CIGRÉ range');

/* User limit: CISPR 18-2 does not set a universal numeric limit, so it is a
 * project input; passing and failing checks plus minimum diameter are shown. */
const limited = run({ normProfile: 'iec', U: '500', n: '3', d: 30, bundleGap: 400, phaseGap: 12, height: 20, riLimit: 50 });
assert.equal(row(limited, 'Проверка по пределу радиопомех')?.[3], 'ok');
assert.equal(typeof row(limited, 'Минимальный диаметр по пределу радиопомех')?.[1], 'number');
const overLimit = run({ normProfile: 'iec', U: '500', n: '3', d: 30, bundleGap: 400, phaseGap: 12, height: 20, riLimit: 45 });
assert.equal(row(overLimit, 'Проверка по пределу радиопомех')?.[3], 'bad');
assert.ok(row(overLimit, 'Минимальный диаметр по пределу радиопомех'), 'minimum diameter is reported for a failing limit');

/* Invalid geometry is refused without exceptions or NaN. */
for (const bad of [
  { normProfile: 'iec', n: '3', d: 500, bundleGap: 400 },
  { normProfile: 'iec', phaseGap: 0 },
  { normProfile: 'iec', height: -1 },
  { normProfile: 'iec', U: 'abc' },
  { normProfile: 'iec', riLimit: -1 }
]) {
  const rows = run(bad);
  assert.ok(hasBad(rows), 'invalid input is rejected: ' + JSON.stringify(bad));
  assert.ok(!/NaN|Infinity/.test(text(rows)), 'invalid input produces no NaN/Infinity');
}

/* PUE branch is preserved. */
save('pue');
const pue = run({ normProfile: 'pue', U: '110', n: '1', d: 12 });
assert.equal(row(pue, 'Наименьший диаметр провода')?.[1], 11.4);
assert.equal(row(pue, 'Проверка принятого диаметра')?.[3], 'ok');
assert.ok(!/CISPR/.test(text(pue)), 'PUE branch does not cite CISPR calculations');

console.log('CISPR TR 18-1/18-3 IEC corona: Annex A gradients, Peek check, CIGRÉ prediction and limits — PASS');
