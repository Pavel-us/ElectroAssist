'use strict';
/* ПУЭ 1.3.6/1.3.7: единый источник числовых данных (tables.json), отсутствие
 * повреждённых строк и согласованность с расчётным движком. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const source = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/normative/tables.json'), 'utf8'));
const store = new Map();
global.localStorage = { getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
global.window = global;
require(path.join(ROOT, 'src/iec-ampacity-db.js'));
require(path.join(ROOT, 'src/normative-tables.js'));
require(path.join(ROOT, 'src/normative.js'));
const N = global.EANormative;
const generated = global.EANormativeTables.tables;

const table = id => source.tables[id];
const cu = table('PUE-1.3.6');
const al = table('PUE-1.3.7');
assert.ok(cu && al, 'tables.json contains PUE-1.3.6 and PUE-1.3.7');

for (const [id, t] of [['PUE-1.3.6', cu], ['PUE-1.3.7', al]]) {
  assert.equal(t.columns.length, 5, id + ': five current columns');
  assert.ok(t.rows.length >= 14, id + ': rows cover the official section range');
  const sections = t.rows.map(row => Number(row[0]));
  assert.ok(sections.every(Number.isFinite), id + ': every row has a numeric section');
  assert.deepEqual(sections.slice().sort((a, b) => a - b), sections, id + ': sections are sorted');
  assert.equal(new Set(sections).size, sections.length, id + ': sections are unique');
  for (const row of t.rows) {
    assert.equal(row.length, t.columns.length + 1, `${id}: row ${row[0]} has section plus one value per column`);
    for (const value of row.slice(1)) assert.ok(value === null || (typeof value === 'number' && Number.isFinite(value) && value > 0), `${id}: row ${row[0]} has numeric or null currents`);
    assert.ok(row.slice(1).some(value => value !== null), `${id}: row ${row[0]} is not empty`);
  }
}

const bySection = t => Object.fromEntries(t.rows.map(row => [String(row[0]), row.slice(1)]));
const cuMap = bySection(cu), alMap = bySection(al);
assert.deepEqual(cuMap['1.5'], [23, 19, 33, 19, 27], 'copper 1.5 mm² reference row');
assert.deepEqual(cuMap['10'], [80, 70, 105, 55, 90], 'copper 10 mm² reference row');
assert.deepEqual(cuMap['50'], [215, 175, 265, 145, 225], 'copper 50 mm² reference row');
assert.deepEqual(cuMap['240'], [605, null, null, null, null], 'copper 240 mm² row');
assert.deepEqual(alMap['2.5'], [23, 21, 34, 19, 29], 'aluminium 2.5 mm² reference row');
assert.deepEqual(alMap['120'], [295, 230, 340, 200, 295], 'aluminium 120 mm² reference row');
assert.deepEqual(alMap['185'], [390, 310, 440, 270, 385], 'aluminium 185 mm² reference row');
assert.deepEqual(alMap['240'], [465, null, null, null, null], 'aluminium 240 mm² row');

assert.deepEqual(generated['PUE-1.3.6'].rows, cu.rows, 'generated client table PUE-1.3.6 matches the JSON source');
assert.deepEqual(generated['PUE-1.3.7'].rows, al.rows, 'generated client table PUE-1.3.7 matches the JSON source');

const normativeSource = fs.readFileSync(path.join(ROOT, 'src/normative.js'), 'utf8');
assert.ok(!/const PUE_AMPACITY=\{/.test(normativeSource), 'normative.js does not keep a second hard-coded copy of the PUE ampacity tables');
assert.match(normativeSource, /root\.EANormativeTables/, 'normative.js reads the generated numeric tables');
assert.ok(!/частичный набор/.test(normativeSource), 'the status no longer labels 1.3.6/1.3.7 as a partial set');

N.save({ profile: 'pue', mode: 'database', revision: '', ampacityCsv: '', criteriaCsv: '', maxVoltageDrop: '', tripMultiplier: '', region: '', notes: '' });
const methods = [
  ['pue-air-single-core', 0],
  ['pue-air-two-core', 1],
  ['pue-ground-two-core', 2],
  ['pue-air-three-core', 3],
  ['pue-ground-three-core', 4]
];
for (const [method, col] of methods) {
  for (const [mat, expected] of [['cu', cuMap], ['al', alMap]]) {
    const actual = N.ampacityTable(mat, { installMethod: method, coreCount: col === 0 ? 1 : col === 2 || col === 4 ? 3 : 2, loadedConductors: col === 0 ? 1 : col === 2 || col === 4 ? 3 : 2 });
    const expectedSeries = {};
    for (const [section, values] of Object.entries(expected)) if (values[col] != null) expectedSeries[section] = values[col];
    assert.deepEqual(actual, expectedSeries, `${method}/${mat}: runtime lookup matches tables.json`);
  }
}

/* Четырёхжильный кабель с тремя нагруженными жилами: медь — по примечанию
 * к табл. 1.3.6 без понижения, алюминий — 0,92 по примечанию к табл. 1.3.7. */
const cu4GroundCtx = N.validateCableContext({ material: 'cu', installMethod: 'pue-ground-three-core', install: 'ground', coreCount: 4, loadedConductors: 3, insulation: 'XLPE', ambientC: 30 }, 'pue');
assert.equal(cu4GroundCtx.valid, true, 'copper four-core with three loaded conductors is valid for ground table 1.3.6');
assert.deepEqual(cu4GroundCtx.errors, []);
const cu4GroundTable = N.ampacityTable('cu', { installMethod: 'pue-ground-three-core', coreCount: 4, loadedConductors: 3 });
assert.equal(cu4GroundTable['16'], 115, 'copper four-core uses table 1.3.6 three-core ground column without derating');
const al4GroundTable = N.ampacityTable('al', { installMethod: 'pue-ground-three-core', coreCount: 4, loadedConductors: 3 });
assert.equal(al4GroundTable['16'], 82.8, 'aluminium four-core ground cable gets 0.92 factor from table 1.3.7 note');
const al4AirTable = N.ampacityTable('al', { installMethod: 'pue-air-three-core', coreCount: 4, loadedConductors: 3 });
assert.equal(al4AirTable['16'], 55.2, 'aluminium four-core air cable keeps 0.92 factor (60 × 0,92)');
const al4GroundCtx = N.validateCableContext({ material: 'al', installMethod: 'pue-ground-three-core', install: 'ground', coreCount: 4, loadedConductors: 3, insulation: 'PVC', ambientC: 30 }, 'pue');
assert.equal(al4GroundCtx.valid, true, 'aluminium four-core with three loaded conductors is valid for ground table 1.3.7');
const cu4TrayCtx = N.validateCableContext({ material: 'cu', installMethod: 'pue-tray-air', install: 'tray', coreCount: 4, loadedConductors: 3, insulation: 'PVC', ambientC: 30 }, 'pue');
assert.equal(cu4TrayCtx.valid, true, 'copper four-core with three loaded conductors is valid for tray/air table');
const cu5GroundCtx = N.validateCableContext({ material: 'cu', installMethod: 'pue-ground-three-core', install: 'ground', coreCount: 5, loadedConductors: 3, insulation: 'XLPE', ambientC: 30 }, 'pue');
assert.equal(cu5GroundCtx.valid, true, 'copper five-or-more-core with three loaded conductors is valid for ground table 1.3.6');
const cu5GroundTable = N.ampacityTable('cu', { installMethod: 'pue-ground-three-core', coreCount: 5, loadedConductors: 3 });
assert.equal(cu5GroundTable['16'], 115, 'copper five-core uses table 1.3.6 three-core ground column');
const al5GroundTable = N.ampacityTable('al', { installMethod: 'pue-ground-three-core', coreCount: 5, loadedConductors: 3 });
assert.equal(al5GroundTable['16'], 82.8, 'aluminium five-core ground cable gets 0.92 factor from table 1.3.7 note');
const cu5InvalidCtx = N.validateCableContext({ material: 'cu', installMethod: 'pue-ground-three-core', install: 'ground', coreCount: 5, loadedConductors: 4, insulation: 'XLPE', ambientC: 30 }, 'pue');
assert.equal(cu5InvalidCtx.valid, false, 'four loaded conductors in multi-core cable require a separate table check');
const cu5TrayCtx = N.validateCableContext({ material: 'cu', installMethod: 'pue-tray-air', install: 'tray', coreCount: 5, loadedConductors: 3, insulation: 'XLPE', ambientC: 30 }, 'pue');
assert.equal(cu5TrayCtx.valid, true, 'copper five-or-more-core with three loaded conductors is valid for tray/air table');
const cu5TrayTable = N.ampacityTable('cu', { installMethod: 'pue-tray-air', install: 'tray', coreCount: 5, loadedConductors: 3 });
assert.equal(cu5TrayTable['16'], 75, 'copper five-core tray cable uses air three-core column (table 1.3.6)');
const al5TrayTable = N.ampacityTable('al', { installMethod: 'pue-tray-air', install: 'tray', coreCount: 5, loadedConductors: 3 });
assert.equal(al5TrayTable['16'], 55.2, 'aluminium five-core tray cable uses air three-core column with 0.92 (table 1.3.7 note)');

const status = N.status({ id: 'quick', s: 'sil', n: 'Cable sizing', y: 'cable' });
assert.equal(status.revision, 'ПУЭ, гл. 1.3, табл. 1.3.6/1.3.7', 'revision names the supported tables without a partial-set label');
assert.match(status.message, /встроены таблицы ПУЭ 1\.3\.6\/1\.3\.7/, 'message names the embedded tables');
assert.match(status.message, /Остальные таблицы и случаи главы 1\.3/, 'message keeps the limitation of the wider profile explicit');
assert.match(N.profiles.pue.docs, /таблицы 1\.3\.6\/1\.3\.7/, 'profile description names the supported tables');
assert.ok(!/частичн/i.test(N.profiles.pue.docs), 'profile description does not call the supported tables partial');
assert.equal(N.ampacityOrigin('cu', { install: 'pipe', ph: 1 }), 'unsupported', 'unsupported installation still refuses to substitute another table');

console.log('ПУЭ 1.3.6/1.3.7: единый источник tables.json, контрольные значения и точный статус — PASS');
