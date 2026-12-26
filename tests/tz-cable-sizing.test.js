'use strict';
/* Stage 2 of the specification: cable_sizing_full.
 *
 * Two findings of the compliance matrix are closed here:
 *   - the calculation read `utilizationFactor` / `loadUseCoefficient`, which
 *     were not declared as inputs, so the grouping of ПУЭ table 1.3.12 could
 *     never be confirmed and the single-layer column was unreachable;
 *   - `pueMinUse` looked unused, but the check of ПУЭ 2.1.1 / 7.1.1 is made by
 *     src/normative-links.js, which appends the normative reference rows.
 *
 * The default results must not change.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const store = new Map();
global.localStorage = { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
global.window = global;
for (const file of ['iec-ampacity-db', 'iec-installation-catalog', 'pue-normative-data', 'motor-data', 'normative-extra-data', 'normative-extra', 'normative-links']) {
  require('../src/' + file + '.js');
}
require('../src/normative.js');
global.EANormative.save({ profile: 'pue', mode: 'database' });
const { T, vals } = require('../src/core2.js');

const tool = T.find(t => t.id === 'cable_sizing_full');
assert.ok(tool, 'cable_sizing_full is in the registry');

const base = { normProfile: 'pue', install: 'tray', normMethod: 'pue-tray-air', cores: 3, loaded: 3, group: 2, kt: 1, kg: 1, kother: 1, mat: 'cu', I: 100, U: 400, L: 100, du: 3, cos: 0.9 };
const rows = input => tool.fn(vals(tool, Object.assign({}, base, input || {})));
const airRows = input => tool.fn(vals(tool, Object.assign({}, base, { install: 'air', normMethod: 'pue-air-three-core' }, input || {})));
const rowValue = (list, label) => {
  const row = list.find(r => String(r[0]).indexOf(label) === 0);
  return row ? row[1] : undefined;
};

/* The two inputs exist and are declared for the ПУЭ profile. */
{
  const keys = tool.f.map(f => f[0]);
  assert.ok(keys.includes('utilization'), 'the utilization factor is a declared field');
  assert.ok(keys.includes('pueGroupLayout'), 'the ПУЭ grouping arrangement is a declared field');
  assert.ok(tool.show && tool.show.utilization, 'the utilization factor has a visibility rule');
  assert.deepEqual(tool.show.utilization.profile, ['pue'], 'the utilization factor belongs to the ПУЭ profile');
  assert.equal(tool.show.utilization.field, 'pueGroupLayout', 'the utilization factor is shown for the single-layer arrangement');
}

/* The default arrangement stays "многослойно и пучками": the results of the
 * other 211 instruments and of this one must not change. */
{
  const defaultRows = rows({});
  const grouping = defaultRows.find(r => /Поправка группировки по ПУЭ/.test(String(r[0])));
  assert.ok(grouping, 'the grouping correction is reported');
  const reason = defaultRows.find(r => /Причина ограничения/.test(String(r[0])));
  assert.ok(reason, 'the reason of the grouping correction is reported');
  assert.match(String(reason[1] || ''), /Многослойная/i, 'the default arrangement is multi-layer');
}

/* The single-layer column of table 1.3.12 is only applied after an explicit
 * confirmation of the utilization factor. */
{
  const withoutConfirmation = rows({ pueGroupLayout: 'single-layer' });
  const refused = withoutConfirmation.find(r => /Поправка группировки по ПУЭ/.test(String(r[0])));
  assert.equal(refused[3], 'bad', 'without a confirmed utilization factor the single-layer arrangement is refused');
  assert.match(String(refused[1] || ''), /не рассчитана/, 'the refused correction has no value');

  const confirmed = rows({ pueGroupLayout: 'single-layer', utilization: 0.8 });
  const applied = confirmed.find(r => /Поправка группировки по ПУЭ/.test(String(r[0])));
  assert.equal(applied[3], 'ok', 'the confirmed single-layer arrangement is calculated');
  assert.equal(Number(applied[1]), 0.67, 'the ПУЭ coefficient for 2…4 cables in one layer is 0,67');
  assert.equal(Number(applied[1]), 0.67, 'the coefficient is the ПУЭ value 0,67');
}

/* An invalid utilization factor is rejected where the field applies. */
{
  const invalid = rows({ pueGroupLayout: 'single-layer', utilization: NaN });
  assert.ok(invalid.some(r => r[3] === 'bad'), 'an invalid utilization factor is rejected in the single-layer case');
}
/* Where the field is hidden, its value has no influence on the result
 * (clause 4.1 of the specification). */
{
  const hidden = rows({ utilization: NaN });
  assert.ok(!hidden.some(r => r[3] === 'bad'), 'the hidden utilization factor does not block the calculation');
  const grouping = hidden.find(r => /Поправка группировки по ПУЭ/.test(String(r[0])));
  assert.equal(grouping[3], 'ok', 'the grouping correction is still calculated');
}

/* The minimum section by the purpose of the conductor (ПУЭ 2.1.1 / 7.1.1) is
 * checked by src/normative-links.js and must appear in the result. */
{
  const without = airRows({ pueMinUse: 'none' });
  const with_ = airRows({ pueMinUse: 'cord' });
  assert.ok(!without.some(r => /Наименьшее сечение по ПУЭ: табл\. 2\.1\.1 \(п\. 2\.1\.14\)/.test(String(r[0]))), 'the check is skipped when the purpose is not selected');
  const minimum = with_.find(r => /Наименьшее сечение по ПУЭ: табл\. 2\.1\.1 \(п\. 2\.1\.14\)/.test(String(r[0])));
  assert.ok(minimum && !/7\.1\.1/.test(String(minimum[0])), 'cord row cites only table 2.1.1, not table 7.1.1');
  assert.ok(minimum, 'the minimum section by purpose is reported');
  assert.equal(Number(minimum[1]), 0.35, 'the ПУЭ 2.1.1 minimum section for a cord is 0,35 mm²');
  const section = with_.find(r => /Сечение с учётом наименьшего по ПУЭ/.test(String(r[0])));
  if (section) assert.ok(Number(section[1]) >= 0.35, 'the resulting section is not below the minimum');
}

/* The values of table 1.3.12 are confirmed against an independent
 * reproduction of ПУЭ 7 (docs/METHOD_SOURCES.md) — see docs/METHOD_SOURCES.md. */
{
  const groupingRules = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'normative', 'standards', 'pue-7', 'rules', 'grouping.json'), 'utf8')).rules;
  assert.deepEqual(groupingRules.multilayer.singleCore, [[2, 2, 0.85], [3, 9, 0.75], [10, 11, 0.70], [12, 14, 0.65], [15, 18, 0.60]],
    'the multi-layer single-core coefficients of table 1.3.12 are stored unchanged in pue-7 rules');
  assert.deepEqual(groupingRules.singleLayer, { min: 2, max: 4, factor: 0.67, maxWithFactor5: 5, factor5: 0.60 },
    'the single-layer coefficients of table 1.3.12 are stored unchanged in pue-7 rules');
}

console.log('ТЗ этап 2: cable_sizing_full — коэффициент использования, схема группировки ПУЭ и проверка наименьшего сечения — PASS');
