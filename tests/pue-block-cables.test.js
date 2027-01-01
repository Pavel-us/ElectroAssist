'use strict';
/* PUE 1.3.20/1.3.27/1.3.28: cables in blocks.
 * Table 1.3.27 is checked against the printed source (p. 35) across all
 * 27 group/channel rows; formula I = a·b·c·I0 uses table 1.3.28 for a,
 * voltage coefficient b and block daily-load coefficient c; the method is
 * wired into cable_sizing_full under the PUE profile. */
const assert = require('node:assert/strict');
const path = require('node:path');
const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'src');
const store = new Map();
global.localStorage = {
  getItem: k => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: k => store.delete(k)
};
global.window = global;
for (const f of ['iec-ampacity-db', 'iec-installation-catalog', 'pue-normative-data', 'motor-data', 'iec-motor-data', 'normative-extra-data', 'normative-extra', 'normative-links']) require(path.join(SRC, f + '.js'));
require(path.join(SRC, 'core.js'));
const core2 = require(path.join(SRC, 'core2.js'));
const { T, vals, fieldApplicable, fieldOptions } = core2;
const N = require(path.join(SRC, 'normative.js'));
require(path.join(SRC, 'normative-tool-profiles.js'));
const near = (actual, expected, tol, message) => assert.ok(Math.abs(actual - expected) <= tol, `${message}: ${actual} != ${expected} ± ${tol}`);
N.save({ profile: 'pue', mode: 'database' });

const tool = T.find(t => t.id === 'cable_sizing_full');
assert.ok(tool, 'cable_sizing_full exists');

/* Printed PUE 1.3.27 (p. 35): all 27 rows by group and channel. */
const SOURCE_1_3_27 = [
  ['I', 1, 191, 147],
  ['II', 2, 173, 133], ['II', 3, 167, 129],
  ['III', 2, 154, 119],
  ['IV', 2, 147, 113], ['IV', 3, 138, 106],
  ['V', 2, 143, 110], ['V', 3, 135, 104], ['V', 4, 131, 101],
  ['VI', 2, 140, 103], ['VI', 3, 132, 102], ['VI', 4, 118, 91],
  ['VII', 2, 136, 105], ['VII', 3, 132, 102], ['VII', 4, 119, 92],
  ['VIII', 2, 135, 104], ['VIII', 3, 124, 96], ['VIII', 4, 104, 80],
  ['IX', 2, 135, 104], ['IX', 3, 118, 91], ['IX', 4, 100, 77],
  ['X', 2, 133, 102], ['X', 3, 116, 90], ['X', 4, 81, 62],
  ['XI', 2, 129, 99], ['XI', 3, 114, 88], ['XI', 4, 79, 55]
];
{
  const table = N.tableById('PUE-1.3.27');
  assert.ok(table, 'PUE-1.3.27 is loaded');
  assert.equal(table.table, '1.3.27');
  assert.equal(table.status, 'transcribed');
  assert.equal(table.rows.length, 27, 'all 27 source rows are present');
  assert.deepEqual(table.rows, SOURCE_1_3_27, 'PUE-1.3.27 matches printed source row by row');
  assert.deepEqual(table.columns, ['Группа', '№ канала', 'Медь, А', 'Алюминий, А']);
}

/* PUE 1.3.28 table a by section and channel. */
{
  const table = N.tableById('PUE-1.3.28');
  assert.ok(table, 'PUE-1.3.28 is loaded');
  assert.deepEqual(table.rows.map(r => r[0]), [25, 35, 50, 70, 95, 120, 150, 185, 240]);
  assert.deepEqual(table.rows.find(r => r[0] === 95), [95, 1, 1, 1, 1], '95 mm² is the base section (a = 1)');
  assert.deepEqual(table.rows.find(r => r[0] === 240), [240, 1.78, 1.7, 1.68, 1.55]);
}

/* Rules and selectable method. */
{
  const rules = N.standardRule('pue', 'block-cables');
  assert.ok(rules, 'block-cables rule document is loaded');
  assert.equal(rules.rules.formula, 'I = a * b * c * I0');
  assert.deepEqual(rules.rules.bByVoltageKv, { 3: 1.09, 6: 1.05, 10: 1 });
  assert.deepEqual(rules.rules.cByDailyLoadRatio, { 1: 1, 0.85: 1.07, 0.7: 1.16 });
  const choice = N.installationChoices('pue').choices.find(c => c.id === 'pue-block-10kv');
  assert.ok(choice && choice.supported && choice.extra, 'PUE block method is exposed as supported extra method');
  assert.match(choice.label, /п\. 1\.3\.20/, 'choice cites PUE 1.3.20');
  assert.match(choice.label, /1\.3\.27/, 'choice cites table 1.3.27');
  assert.match(choice.label, /1\.3\.28/, 'choice cites table 1.3.28');
}

/* Ampacity map: I = a·b·c·I0 for all sections, both materials and coefficients. */
{
  const ctx = { installMethod: 'pue-block-10kv', coreCount: 3, loadedConductors: 3, blockGroup: 'V', blockChannel: 4, blockVoltageKv: 10, blockDailyLoad: 1 };
  const cu = N.ampacityTable('cu', ctx);
  assert.equal(N.ampacityOrigin('cu', ctx), 'extra-table');
  assert.deepEqual(Object.keys(cu).map(Number), [25, 35, 50, 70, 95, 120, 150, 185, 240]);
  assert.equal(cu['95'], 131, 'group V channel 4 copper: I0 = 131 A, a = 1, b = 1, c = 1');
  near(cu['25'], 0.51 * 131, 1e-9, 'group V channel 4 copper 25 mm²');
  near(cu['240'], 1.55 * 131, 1e-9, 'group V channel 4 copper 240 mm²');
  const al = N.ampacityTable('al', { ...ctx, blockGroup: 'II', blockChannel: 2 });
  assert.equal(al['95'], 133, 'group II channel 2 aluminium: I0 = 133 A');
  near(al['120'], 1.13 * 133, 1e-9, 'aluminium uses its own I0 column and table a');

  const lowVoltage = N.ampacityTable('cu', { ...ctx, blockVoltageKv: 3, blockDailyLoad: 0.85 });
  near(lowVoltage['95'], 131 * 1.09 * 1.07, 1e-3, 'coefficients b = 1.09 and c = 1.07 are applied');
  const sixKv = N.ampacityTable('cu', { ...ctx, blockVoltageKv: 6, blockDailyLoad: 0.7 });
  near(sixKv['95'], 131 * 1.05 * 1.16, 1e-3, 'coefficients b = 1.05 and c = 1.16 are applied');

  /* PUE 1.3.21: two parallel blocks of identical configuration reduce the current by distance. */
  const parallel = N.ampacityTable('cu', { ...ctx, blockParallelDistance: '500' });
  near(parallel['95'], 131 * 0.85, 1e-3, 'two parallel blocks 500 mm apart use k = 0.85');
  near(parallel['25'], 0.51 * 131 * 0.85, 1e-3, 'parallel-block factor applies to all sections');
  for (const [distance, factor] of [['1000', 0.89], ['1500', 0.91], ['2000', 0.93], ['2500', 0.95], ['3000', 0.96]]) {
    near(N.ampacityTable('cu', { ...ctx, blockParallelDistance: distance })['95'], 131 * factor, 1e-3, `parallel blocks distance ${distance} mm`);
  }
  assert.match(N.ampacitySourceLabel({ material: 'cu', ...ctx, blockParallelDistance: '1000' }), /п\. 1\.3\.21.*1000 мм.*0,89/, 'source label records parallel-block factor');

  /* Invalid group/channel, voltage, load, parallel distance and core count refuse instead of substituting. */
  for (const bad of [
    { ...ctx, blockGroup: 'I', blockChannel: 2 },
    { ...ctx, blockGroup: 'XII' },
    { ...ctx, blockChannel: 5 },
    { ...ctx, blockVoltageKv: 20 },
    { ...ctx, blockDailyLoad: 0.5 },
    { ...ctx, blockParallelDistance: '750' },
    { ...ctx, coreCount: 4 }
  ]) {
    assert.equal(N.ampacityOrigin('cu', bad), 'unsupported', `invalid block context ${JSON.stringify(bad)} is refused`);
    assert.deepEqual(N.ampacityTable('cu', bad), {});
  }
  const reason = N.ampacitySourceLabel({ material: 'cu', ...ctx, blockGroup: 'I', blockChannel: 2 });
  assert.match(reason, /Для группы I и канала 2 строка в табл\. 1\.3\.27 отсутствует/);
  const validate = N.validateCableContext({ installMethod: 'pue-block-10kv', coreCount: 4, loadedConductors: 3 }, 'pue');
  assert.equal(validate.valid, false, 'core-count mismatch is rejected by context validation');
}

/* Corrections: formula already includes a/b/c; no double temperature/soil/group correction. */
{
  const c = N.pueCorrectionFactors({ installMethod: 'pue-block-10kv', coreCount: 3, loadedConductors: 3, ambientC: 30, groupCount: 3, pueSoilRhoCm: 200 });
  assert.equal(c.valid, true);
  assert.equal(c.temperature, 1);
  assert.equal(c.grouping, 1);
  assert.equal(c.soil, 1);
  assert.equal(c.total, 1);
  assert.match(c.source, /п\. 1\.3\.20/);
  assert.match(c.source, /1\.3\.27/);
  assert.match(c.source, /1\.3\.28/);
}

/* End-to-end cable_sizing_full under PUE. */
{
  const base = vals(tool, {
    normProfile: 'pue', mode: 'database', I: 100, U: 10000, ph: '3', L: 10, du: 10, cos: 0.9,
    xkm: 0.08, mat: 'cu', normMethod: 'pue-block-10kv', cores: 3, loaded: 3, insulation: 'XLPE',
    ambientC: 30, group: 1, parallel: 1, kt: 1, kg: 1, kother: 1, Ik: 6, t: 0.2, k: 'auto',
    blockGroup: 'III', blockChannel: '2', blockVoltageKv: '10', blockDailyLoad: '1'
  });
  assert.equal(fieldApplicable(tool, base, 'blockGroup'), true, 'block group is visible for block method');
  assert.equal(fieldApplicable(tool, base, 'blockChannel'), true, 'block channel is visible for block method');
  assert.equal(fieldApplicable(tool, base, 'blockVoltageKv'), true, 'block voltage is visible for block method');
  assert.equal(fieldApplicable(tool, base, 'blockDailyLoad'), true, 'block daily load is visible for block method');
  assert.equal(fieldApplicable(tool, base, 'blockParallelDistance'), true, 'parallel-block distance is visible for block method');
  const channelField = tool.f.find(f => f[0] === 'blockChannel');
  assert.deepEqual(fieldOptions(tool, base, 'blockChannel', channelField[4]).map(x => String(x[0])), ['1', '2', '3', '4']);
  const rows = tool.fn(base);
  const row = re => rows.find(r => re.test(String(r[0])));
  const source = row(/^Источник таблицы допустимого тока$/);
  assert.ok(source && source[3] === 'ok', 'block table source resolved');
  assert.match(String(source[1]), /п\. 1\.3\.20/);
  assert.match(String(source[1]), /группа III, канал 2, медь, I0 = 154 А/);
  assert.equal(row(/^Статус данных$/)?.[3], 'ok');
  /* I0 = 154 A; a(50, channel 2) = 0.69 -> 106.26 A; 35 mm² gives 87.78 A < 100 A. */
  assert.equal(row(/^Минимальное сечение по расчёту$/)?.[1], 50, 'cable_sizing_full selects 50 mm² from block ampacity');
  assert.equal(row(/^Допустимый ток после коэффициентов и параллельных жил$/)?.[1], 106.26);
  assert.match(String(row(/^Температурные базы проверок$/)?.[1]), /п\. 1\.3\.20/);
  const parallelRows = tool.fn(vals(tool, { ...base, blockParallelDistance: '500' }));
  const parallelSource = parallelRows.find(r => /^Источник таблицы допустимого тока$/.test(String(r[0])));
  assert.match(String(parallelSource[1]), /п\. 1\.3\.21.*500 мм.*0,85/);
  assert.equal(parallelRows.find(r => /^Минимальное сечение по расчёту$/.test(String(r[0])))?.[1], 70, 'parallel-block derating moves the selected section to 70 mm²');
  near(parallelRows.find(r => /^Допустимый ток после коэффициентов и параллельных жил$/.test(String(r[0])))?.[1], 0.84 * 154 * 0.85, 1e-3, 'parallel-block derating applies to the selected 70 mm² row');
  assert.ok(!rows.some(r => /^Справочный k по ПУЭ/.test(String(r[0]))), 'LV protective-conductor references are not substituted into block calculation');
  const noBlock = vals(tool, { normProfile: 'pue', normMethod: 'pue-air-three-core' });
  for (const key of ['blockGroup', 'blockChannel', 'blockVoltageKv', 'blockDailyLoad', 'blockParallelDistance']) {
    assert.equal(fieldApplicable(tool, noBlock, key), false, `${key} is hidden outside block method`);
  }
  const badCores = tool.fn(vals(tool, { ...base, cores: 4 }));
  assert.ok(badCores.some(r => r[3] === 'bad'), 'block method refuses non-three-core cable');
  const invalidCombo = tool.fn(vals(tool, { ...base, blockGroup: 'I', blockChannel: '2' }));
  assert.ok(invalidCombo.some(r => r[3] === 'bad'), 'missing group/channel row is an explicit refusal');
}

console.log('ПУЭ 1.3.20/1.3.27/1.3.28: кабели в блоках, формула I = a·b·c·I0 и интеграция в cable_sizing_full — PASS');
