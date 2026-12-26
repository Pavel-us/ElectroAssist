'use strict';
/* Этап 7 — качественные гейты нормативного рефакторинга:
 *  - все 260 инструментов в обоих профилях и на всех встроенных контрольных
 *    примерах возвращают типизированные строки с уникальными кодами;
 *  - сохранены числовой shadow-эталон и пустые baseline-долги;
 *  - публичная сборка не содержит удалённых нормативных корпусов и читалок. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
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
for (const file of ['iec-ampacity-db', 'iec-installation-catalog', 'pue-normative-data', 'motor-data', 'iec-motor-data', 'normative-extra-data', 'normative-extra', 'normative-links', 'iec-reference', 'iec-reference-view']) require(path.join(SRC, file + '.js'));
require(path.join(SRC, 'core.js'));
const core2 = require(path.join(SRC, 'core2.js'));
require(path.join(SRC, 'normative.js'));
const blocks = require(path.join(SRC, 'result-blocks.js'));
const N = global.EANormative;
const KINDS = new Set(['result', 'note', 'assumption', 'limitation', 'error', 'source']);
const PROFILES = ['pue', 'iec'];

assert.equal(core2.T.length, 260, 'реестр содержит 260 расчётных инструментов');
assert.deepEqual(Object.keys(core2.SEC).sort(), ['asu', 'cab', 'cv', 'dg', 'el', 'fot', 'kip', 'met', 'mot', 'prot', 'sil', 'trafo'], 'все 12 тематических разделов на месте');

const tools = core2.T.filter(tool => tool.s !== 'faults');
let checkedCases = 0;
for (const profile of PROFILES) {
  N.save({ profile, mode: 'database', revision: '', ampacityCsv: '', criteriaCsv: '', maxVoltageDrop: '', tripMultiplier: '', region: '', notes: '' });
  for (const tool of tools) {
    const id = String(tool.id || '');
    assert.ok(id && tool.n && typeof tool.fn === 'function', 'метаданные инструмента заполнены: ' + id);
    const inputs = [{}, ...(tool.t || []).map(item => item[0] || {})];
    for (const input of inputs) {
      checkedCases += 1;
      const label = profile + '/' + id + '/' + JSON.stringify(input);
      let rows;
      try {
        rows = tool.fn(core2.vals(tool, input));
      } catch (error) {
        assert.fail(label + ': расчёт завершился исключением: ' + (error && error.message ? error.message : error));
      }
      assert.ok(Array.isArray(rows) && rows.length > 0, label + ': результат — непустой массив строк');
      const codes = new Set();
      for (const row of rows) {
        assert.ok(Array.isArray(row) && row.length >= 2, label + ': корректная строка результата');
        const meta = blocks.rowMeta(row);
        assert.ok(meta && KINDS.has(meta.kind), label + ': допустимый kind у строки ' + String(row[0]));
        assert.ok(typeof meta.code === 'string' && meta.code.length > 0, label + ': непустой code у строки ' + String(row[0]));
        assert.ok(!codes.has(meta.code), label + ': код строки уникален: ' + meta.code);
        codes.add(meta.code);
        assert.ok(Number.isFinite(Number(meta.priority)) && Number(meta.priority) > 0, label + ': priority > 0 у строки ' + String(row[0]));
        if (typeof row[1] === 'number') assert.ok(Number.isFinite(row[1]), label + ': конечное число в строке ' + String(row[0]));
        if (typeof row[1] === 'string') assert.ok(!/\b(?:undefined|NaN|Infinity)\b/.test(row[1]), label + ': нет сырых undefined/NaN/Infinity в строке ' + String(row[0]));
      }
    }
  }
}
assert.equal(checkedCases, (260 + 654) * 2, 'проверены все 260 инструментов и 654 контрольных примера в двух профилях');

const examples = core2.runTests();
assert.equal(examples.length, 654, 'встроенный набор контрольных примеров не уменьшился');
assert.equal(examples.filter(item => !item[3]).length, 0, 'все 654 контрольных примера проходят');

/* Долги этапа 5–7 должны оставаться закрытыми. */
const hardcode = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/normative/hardcode-baseline.json'), 'utf8'));
const structural = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/normative/structural-baseline.json'), 'utf8'));
const shadow = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/normative/shadow-baseline.json'), 'utf8'));
assert.deepEqual(hardcode.entries, [], 'baseline хардкод-ссылок пуст');
assert.deepEqual(structural.entries, {}, 'baseline структурных долгов пуст');
assert.equal(shadow.examples.length, 654, 'shadow-эталон содержит 654 примера');
for (const profile of PROFILES) {
  assert.equal(Object.keys(shadow.profiles[profile]).length, 260, 'shadow-эталон покрывает 260 инструментов: ' + profile);
}

/* Публичная сборка: нормативные корпуса и читалки не вернулись. */
for (const rel of ['data/pue', 'data/pteep', 'data/standards', 'src/pue-assets', 'src/pteep-assets']) {
  assert.ok(!fs.existsSync(path.join(ROOT, rel)), 'публичная сборка не содержит ' + rel);
}
const html = fs.readFileSync(path.join(SRC, 'index.html'), 'utf8');
assert.ok(!/pue-reader|pteep-reader|standards-reader|pue-index|pteep-index|standards-index/.test(html), 'index.html не подключает удалённые читалки');
const standards = global.EANormativeStandards && global.EANormativeStandards.standards ? Object.keys(global.EANormativeStandards.standards) : [];
assert.equal(standards.length, 47, 'модульный реестр содержит 47 стандартов');
assert.ok(standards.some(id => id.startsWith('gost-')) && standards.some(id => id.startsWith('iec-')), 'реестр содержит ГОСТ и IEC стандарты');

console.log(`Этап 7: ${checkedCases} проверенных запусков (260 инструментов × 2 профиля + 654 примера), 0 структурных долгов, shadow 654, публичная сборка чиста — PASS`);
