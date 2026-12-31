'use strict';
/* IEC 60364-4-43:2008 / ГОСТ Р 50571.4.43-2012 §433.1 overload protection
 * branch of cable_overload_pue: Ib ≤ In ≤ Iz and I2 ≤ 1.45·Iz. */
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
const run = input => tool.fn(core2.vals(tool, { normProfile: 'iec', ...input }));

/* Profile registry and rule data. */
assert.deepEqual(TP.configFor(tool).supported, ['pue', 'iec']);
assert.equal(TP.statusFor(tool, { normProfile: 'iec' }).available, true);
assert.ok(N.applicableStandardsFor({ id: 'cable_overload_pue' }, 'iec').some(r => /IEC 60364-4-43/.test(r.standard) && /433\.1/.test(r.clauses)));
assert.equal(N.standardRule('iec', 'overload-protection').rules.conditions.i2Factor, 1.45, 'IEC 433.1 factor 1.45 is read from the IEC standard');

/* Default IEC calculation: 16 ≤ 20 ≤ 25, I2 = 1.45·20 = 29 ≤ 1.45·25 = 36.25. */
{
  const rows = run({});
  assert.ok(!rows.some(r => r[3] === 'bad'), 'default IEC input passes');
  assert.equal(row(rows, 'Ток нагрузки Ib')?.[1], 16);
  assert.equal(row(rows, 'Номинальный ток защитного аппарата In')?.[1], 20);
  assert.equal(row(rows, 'Длительно допустимый ток кабеля Iz')?.[1], 25);
  assert.ok(Math.abs(row(rows, 'Ток отключения защитного аппарата I2')?.[1] - 29) < 1e-9, 'I2 = 1.45·In for IEC 60898-1 breaker');
  assert.equal(row(rows, 'Условие Ib ≤ In')?.[3], 'ok');
  assert.equal(row(rows, 'Условие In ≤ Iz')?.[3], 'ok');
  assert.equal(row(rows, 'Условие I2 ≤ 1,45·Iz')?.[3], 'ok');
  assert.equal(row(rows, 'Итог')?.[3], 'ok');
  assert.match(String(row(rows, 'Основание')?.[1]), /IEC 60364-4-43:2008.*433\.1/);
  assert.match(String(row(rows, 'Область применения')?.[1]), /ПУЭ 1\.3\.1 и 1\.3\.2 в IEC не переносятся/);
  assert.ok(!rows.some(r => r[0] === 'Допустимая перегрузка (отношение к номинальному)'), 'IEC branch does not return the PUE overload ratio');
}

/* Each 433.1 condition is checked independently. */
{
  const ibFail = run({ iecIb: 26 });
  assert.equal(row(ibFail, 'Условие Ib ≤ In')?.[3], 'bad');
  assert.equal(row(ibFail, 'Условие In ≤ Iz')?.[3], 'ok');
  assert.equal(row(ibFail, 'Итог')?.[3], 'bad');
  const izFail = run({ iecIn: 30 });
  assert.equal(row(izFail, 'Условие In ≤ Iz')?.[3], 'bad');
  assert.equal(row(izFail, 'Условие I2 ≤ 1,45·Iz')?.[3], 'bad');
  assert.equal(row(izFail, 'Итог')?.[3], 'bad');
  const customPass = run({ iecDevice: 'custom', iecI2: 36.25 });
  assert.equal(row(customPass, 'Условие I2 ≤ 1,45·Iz')?.[3], 'ok');
  assert.equal(row(customPass, 'Тип защитного аппарата')?.[1], 'Аппарат с заданным I2');
  const customFail = run({ iecDevice: 'custom', iecI2: 40 });
  assert.equal(row(customFail, 'Условие I2 ≤ 1,45·Iz')?.[3], 'bad');
  assert.equal(row(customFail, 'Итог')?.[3], 'bad');
}

/* Invalid input, field visibility and PUE branch preservation. */
{
  for (const bad of [{ iecIb: 0 }, { iecIn: -1 }, { iecIz: 'abc' }, { iecDevice: 'custom', iecI2: 0 }]) {
    const rows = run(bad);
    assert.equal(rows[0]?.[3], 'bad', 'invalid IEC input is rejected: ' + JSON.stringify(bad));
    assert.ok(!/NaN|Infinity/.test(JSON.stringify(rows)));
  }
  const base = core2.vals(tool, { normProfile: 'iec' });
  for (const key of ['iecIb', 'iecIn', 'iecIz', 'iecDevice']) assert.equal(core2.fieldActive(tool, base, key), true, key + ' visible in IEC');
  assert.equal(core2.fieldActive(tool, base, 'iecI2'), false, 'I2 is hidden for IEC 60898-1 preset');
  assert.equal(core2.fieldActive(tool, core2.vals(tool, { normProfile: 'iec', iecDevice: 'custom' }), 'iecI2'), true, 'I2 is visible for custom device');
  const pue = tool.fn(core2.vals(tool, { normProfile: 'pue', kind: 'short', place: 'ground', base: '0.6', t: '0.5' }));
  assert.equal(row(pue, 'Допустимая перегрузка (отношение к номинальному)')?.[1], 1.35, 'PUE table branch is unchanged');
}

console.log('IEC 60364-4-43 §433.1: проверка защиты от перегрузки Ib ≤ In ≤ Iz, I2 ≤ 1,45·Iz — PASS');
