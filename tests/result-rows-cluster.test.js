'use strict';
/* Аудит-гейт кабельного кластера: в выдаче мигрированных инструментов не
 * осталось строк без kind/code/priority; коды уникальны в пределах результата.
 * Проверяются оба нормативных профиля, граничные режимы и ошибки ввода. */
const assert = require('node:assert/strict');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const store = new Map();
global.localStorage = {
  getItem: k => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: k => store.delete(k)
};
global.window = global;
for (const file of ['iec-ampacity-db', 'iec-installation-catalog', 'pue-normative-data', 'normative-extra-data', 'normative-extra', 'normative-links']) require(path.join(ROOT, 'src', file + '.js'));
require(path.join(ROOT, 'src', 'core.js'));
require(path.join(ROOT, 'src', 'normative.js'));
const core2 = require(path.join(ROOT, 'src', 'core2.js'));
const blocks = require(path.join(ROOT, 'src', 'result-blocks.js'));
const N = global.EANormative;
const KINDS = new Set(['result', 'note', 'assumption', 'limitation', 'error', 'source']);
const TOOLS = ['quick', 'cable_sizing_full', 'cablemulti', 'cablebybreaker', 'cablebywire', 'cablebydrop', 'cable_protect', 'mcb', 'cable_ampacity_correct', 'cablethermal'];
const CASES = [
  ['cable_sizing_full', { pueMinUse: 'cord', cores: 3 }],
  ['cable_sizing_full', { group: 5, pueGroupLayout: 'multilayer', normMethod: 'pue-tray-air' }],
  ['cable_sizing_full', { parallel: 2 }],
  ['cable_sizing_full', { thirdHarmonicPct: 20, normMethod: 'pue-air-three-core' }],
  ['cable_sizing_full', { Ik: 0, normMethod: 'pue-air-three-core' }],
  ['cable_sizing_full', { I: -1 }],
  ['cable_sizing_full', { normMethod: 'pue-wire-pipe-1x3c', objectType: 'wire' }],
  ['cablebybreaker', { In: 0 }],
  ['cablebybreaker', { insul: 'bad' }],
  ['cablebybreaker', { temp: 37, group: 3 }],
  ['cablebywire', { insul: 'bad' }],
  ['cablebywire', { temp: 37, group: 3 }],
  ['cablebydrop', { S: 0 }],
  ['cablebydrop', { insul: 'custom', T: 20 }],
  ['cable_protect', { In: 0 }],
  ['cable_protect', { Ib: 50, In: 25, Iz: 40 }],
  ['quick', { insul: 'bad' }],
  ['quick', { mat: 'al', P: 100 }],
  ['quick', { kt: 0.8 }],
  ['quick', { kt: 1.2 }],
  ['quick', { kt: 0.05 }],
  ['cablemulti', { I: 0 }],
  ['cablemulti', { Ik: 1000, Smax: 240 }],
  ['mcb', { I: 100 }],
  ['mcb', { I: 30, kp: 7, Iz: 42 }],
  ['mcb', { sens: 1, I: 14 }],
  ['cable_ampacity_correct', { Iz0: 0 }],
  ['cable_ampacity_correct', { insul: 'xlpe', install: 'tray', cores: 4 }],
  ['cablethermal', { Ik: 0 }],
  ['cablethermal', { epsilon: 1.2 }]
];
const setProfile = profile => N.save({ profile, mode: 'database', revision: '', ampacityCsv: '', criteriaCsv: '', maxVoltageDrop: '', tripMultiplier: '', region: '', notes: '' });
const byId = id => core2.T.find(t => t.id === id);

function assertTyped(id, rows, label) {
  for (const row of rows) {
    const meta = blocks.rowMeta(row);
    assert.ok(meta && KINDS.has(meta.kind), label + ': строка без допустимого kind: ' + row[0]);
    assert.ok(typeof meta.code === 'string' && meta.code.length > 0, label + ': пустой code у строки: ' + row[0]);
    assert.ok(Number.isFinite(meta.priority) && meta.priority > 0, label + ': нет priority у строки: ' + row[0]);
  }
  const codes = rows.map(blocks.rowCode);
  assert.equal(new Set(codes).size, codes.length, label + ': коды строк дублируются');
}

for (const profile of ['pue', 'iec']) {
  setProfile(profile);
  for (const id of TOOLS) {
    const tool = byId(id);
    assert.ok(tool, id + ' зарегистрирован');
    assertTyped(id, tool.fn(core2.vals(tool, {})), profile + '/' + id + '/default');
  }
  for (const [id, overrides] of CASES) {
    const tool = byId(id);
    assertTyped(id, tool.fn(core2.vals(tool, overrides)), profile + '/' + id + '/' + JSON.stringify(overrides));
  }
}

console.log('Аудит строк кабельного кластера: kind/code/priority и уникальность кодов — PASS');
