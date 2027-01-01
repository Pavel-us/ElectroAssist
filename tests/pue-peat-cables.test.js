'use strict';
/* PUE 1.3.9: portable hose cables with copper conductors and rubber insulation
 * for peat enterprises (0.5/3/6 kV). The table is checked against the printed
 * source (p. 27) and exposed through cable_sizing_full under the PUE profile. */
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
const { T, vals } = core2;
const N = require(path.join(SRC, 'normative.js'));
require(path.join(SRC, 'normative-tool-profiles.js'));
N.save({ profile: 'pue', mode: 'database' });

const tool = T.find(t => t.id === 'cable_sizing_full');
assert.ok(tool, 'cable_sizing_full exists');

/* Printed PUE 1.3.9 (p. 27): rows by section, columns 0.5/3/6 kV; a dash stays unavailable. */
const SOURCE_1_3_9 = {
  6: [44, 45, 47],
  10: [60, 60, 65],
  16: [80, 80, 85],
  25: [100, 105, 105],
  35: [125, 125, 130],
  50: [155, 155, 160],
  70: [190, 195, '—']
};
{
  const table = N.tableById('PUE-1.3.9');
  assert.ok(table, 'PUE-1.3.9 is loaded');
  assert.equal(table.table, '1.3.9');
  assert.equal(table.status, 'transcribed');
  assert.deepEqual(table.columns, ['Кабель напряжением, кВ', '0,5', '3', '6']);
  assert.deepEqual(table.rows.map(r => r[0]), [6, 10, 16, 25, 35, 50, 70]);
  for (const row of table.rows) assert.deepEqual(row.slice(1), SOURCE_1_3_9[row[0]], `PUE 1.3.9 row ${row[0]}`);
}

/* Three selectable copper-only methods in cable_sizing_full. */
{
  const choices = N.installationChoices('pue').choices.filter(c => c.id.startsWith('pue-peat-'));
  assert.deepEqual(choices.map(c => c.id), ['pue-peat-0_5kv', 'pue-peat-3kv', 'pue-peat-6kv']);
  for (const choice of choices) {
    assert.ok(choice.supported && choice.extra, `${choice.id} is a supported extra method`);
    assert.match(choice.label, /торфопредприят/, `${choice.id} labels the peat-enterprise scope`);
    assert.match(choice.label, /табл\. 1\.3\.9/, `${choice.id} cites table 1.3.9`);
  }
}

/* Ampacity lookups by voltage column, copper only, source label names 1.3.9. */
{
  const baseCtx = { coreCount: 3, loadedConductors: 3 };
  assert.equal(N.ampacityTable('cu', { ...baseCtx, installMethod: 'pue-peat-0_5kv' })['70'], 190);
  assert.equal(N.ampacityTable('cu', { ...baseCtx, installMethod: 'pue-peat-3kv' })['70'], 195);
  const six = N.ampacityTable('cu', { ...baseCtx, installMethod: 'pue-peat-6kv' });
  assert.equal(six['6'], 47);
  assert.equal(six['50'], 160);
  assert.equal(six['70'], undefined, 'the source dash for 70 mm² / 6 kV is not substituted');
  for (const id of ['pue-peat-0_5kv', 'pue-peat-3kv', 'pue-peat-6kv']) {
    assert.equal(N.ampacityOrigin('cu', { ...baseCtx, installMethod: id }), 'extra-table');
    assert.equal(N.ampacityOrigin('al', { ...baseCtx, installMethod: id }), 'unsupported', `${id}: copper-only table refuses aluminium`);
    const source = N.ampacitySourceLabel({ material: 'cu', installMethod: id, ...baseCtx });
    assert.match(source, /табл\. 1\.3\.9/);
    assert.match(source, /резиновая изоляция/);
    assert.match(source, /торфопредприятий/);
  }
}

/* End-to-end PUE sizing: 6 kV peat cable, I = 150 A selects 50 mm² (35 mm² gives 130 A). */
{
  const rows = tool.fn(vals(tool, {
    normProfile: 'pue', mode: 'database', I: 150, U: 6000, ph: '3', L: 10, du: 10, cos: 0.9,
    xkm: 0.08, mat: 'cu', normMethod: 'pue-peat-6kv', cores: 3, loaded: 3, insulation: 'XLPE',
    ambientC: 25, group: 1, parallel: 1, kt: 1, kg: 1, kother: 1, Ik: 6, t: 0.2, k: 'auto'
  }));
  const row = re => rows.find(r => re.test(String(r[0])));
  const source = row(/^Источник таблицы допустимого тока$/);
  assert.ok(source && source[3] === 'ok');
  assert.match(String(source[1]), /табл\. 1\.3\.9/);
  assert.equal(row(/^Статус данных$/)?.[3], 'ok');
  assert.equal(row(/^Минимальное сечение по расчёту$/)?.[1], 50);
  assert.equal(row(/^Допустимый ток после коэффициентов и параллельных жил$/)?.[1], 160);
  assert.ok(!rows.some(r => /^Справочный k по ПУЭ/.test(String(r[0]))), 'LV protective-conductor references are not substituted into 6 kV peat calculation');
  const al = tool.fn(vals(tool, {
    normProfile: 'pue', mode: 'database', I: 150, U: 6000, ph: '3', L: 10, du: 10, cos: 0.9,
    xkm: 0.08, mat: 'al', normMethod: 'pue-peat-6kv', cores: 3, loaded: 3, insulation: 'XLPE',
    ambientC: 25, group: 1, parallel: 1, kt: 1, kg: 1, kother: 1, Ik: 6, t: 0.2, k: 'auto'
  }));
  assert.ok(al.some(r => r[3] === 'bad'), 'aluminium is refused for PUE 1.3.9');
}

console.log('ПУЭ 1.3.9: переносные шланговые кабели для торфопредприятий (0,5/3/6 кВ) и интеграция в cable_sizing_full — PASS');
