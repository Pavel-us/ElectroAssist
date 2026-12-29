'use strict';
/* Сравнение закреплённых расчётов: чистые функции снимка/различий и
 * подключение к интерфейсу результата и шапке. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const CMP = require('../src/compare.js');

assert.equal(CMP.PIN_KEY, 'ea.pinnedCalculations.v1');
assert.equal(CMP.MAX_PINS, 20);
assert.equal(CMP.parseNumeric('16'), 16);
assert.equal(CMP.parseNumeric('3 680'), 3680);
assert.equal(CMP.parseNumeric('2,04'), 2.04);
assert.equal(CMP.parseNumeric('−5'), null, 'Unicode minus is not a raw numeric field');
assert.equal(CMP.parseNumeric('C (5–10 × In)'), null);
assert.equal(CMP.formatDelta(0.4), '+0,4');
assert.equal(CMP.formatDelta(-0.1), '−0,1');
assert.equal(CMP.formatDelta(0), '0');
assert.equal(CMP.formatDelta(NaN), '');

const base = CMP.makeSnapshot({
  id: 'pin-a',
  ts: '2026-12-23T10:00:00.000Z',
  t: '23.12.2026, 10:00',
  toolId: 'cablebybreaker',
  n: 'Кабель по автомату',
  status: 'ok',
  statusLabel: '✓ Проходит',
  source: 'Норматив: ПУЭ/ГОСТ',
  summary: 'Итог расчёта: 4 мм²',
  inputs: [
    {key: 'In', label: 'Номинал автомата', value: 16, display: '16', unit: 'А'},
    {key: 'L', label: 'Длина линии', value: 30, display: '30', unit: 'м'},
    {key: 'onlyA', label: 'Только в A', value: 'x', display: 'x', unit: ''}
  ],
  outputs: [
    {label: 'Итог расчёта', value: 'Итог расчёта: 4 мм²', unit: '', status: 'ok'},
    {label: 'Сечение', value: '4', unit: 'мм²', status: 'ok'},
    {label: 'Падение напряжения', value: '2,04', unit: '%', status: 'ok'},
    {label: 'Проверка', value: 'выполняется', unit: '', status: 'ok'},
    {label: 'Только в A', value: '1', unit: 'шт', status: 'ok'}
  ]
});
const variant = CMP.makeSnapshot({
  id: 'pin-b',
  ts: '2026-12-23T10:05:00.000Z',
  t: '23.12.2026, 10:05',
  toolId: 'cablebybreaker',
  n: 'Кабель по автомату',
  status: 'bad',
  statusLabel: '✕ Не проходит',
  source: 'Норматив: ПУЭ/ГОСТ',
  summary: 'Итог расчёта: 6 мм²',
  inputs: [
    {key: 'In', label: 'Номинал автомата', value: 25, display: '25', unit: 'А'},
    {key: 'L', label: 'Длина линии', value: 30, display: '30', unit: 'м'},
    {key: 'onlyB', label: 'Только в B', value: 'y', display: 'y', unit: ''}
  ],
  outputs: [
    {label: 'Итог расчёта', value: 'Итог расчёта: 6 мм²', unit: '', status: 'bad'},
    {label: 'Сечение', value: '6', unit: 'мм²', status: 'ok'},
    {label: 'Падение напряжения', value: '3,27', unit: '%', status: 'warn'},
    {label: 'Проверка', value: 'не выполняется', unit: '', status: 'bad'},
    {label: 'Только в B', value: '2', unit: 'шт', status: 'ok'}
  ]
});

assert.ok(base && variant);
assert.equal(CMP.signature(base), CMP.signature(Object.assign({}, base, {id: 'other', ts: '2026-12-24T10:00:00.000Z'})), 'signature ignores pin id and timestamp');
assert.equal(CMP.findDuplicateIndex([base], Object.assign({}, variant, {id: 'copy'})), -1);
assert.equal(CMP.findDuplicateIndex([base], Object.assign({}, base, {id: 'copy'})), 0);
assert.deepEqual(CMP.normalizePinnedList([null, {toolId: ''}, base]).map(x => x.id), ['pin-a']);

const diff = CMP.compareSnapshots(base, variant);
assert.ok(diff && diff.sameTool);
assert.equal(diff.statusChanged, true);
assert.equal(diff.statusChangeText, '✓ Проходит → ✕ Не проходит');
const inNom = diff.inputs.find(row => row.label === 'Номинал автомата');
assert.equal(inNom.changed, true);
assert.equal(inNom.aText, '16 А');
assert.equal(inNom.bText, '25 А');
assert.equal(inNom.delta, 9);
assert.equal(inNom.deltaText, '+9');
const inLen = diff.inputs.find(row => row.label === 'Длина линии');
assert.equal(inLen.changed, false);
assert.equal(inLen.deltaText, '—');
assert.equal(diff.inputs.find(row => row.label === 'Только в A').deltaText, 'только в A');
assert.equal(diff.inputs.find(row => row.label === 'Только в B').deltaText, 'только в B');
const outSection = diff.outputs.find(row => row.label === 'Сечение');
assert.equal(outSection.changed, true);
assert.equal(outSection.deltaText, '+2');
const outDrop = diff.outputs.find(row => row.label === 'Падение напряжения');
assert.equal(outDrop.deltaText, '+1,23');
assert.equal(outDrop.statusChanged, true);
assert.equal(outDrop.statusChangeText, '✓ Проходит → ! Есть замечания');
assert.equal(diff.outputs.find(row => row.label === 'Проверка').deltaText, 'изменено');
assert.equal(diff.changedInputs, 3, 'only-in-one-side rows are counted as differences');
assert.equal(diff.changedOutputs, 6);

const unitDiff = CMP.compareSnapshots(
  Object.assign({}, base, {outputs: [{label: 'Длина', value: '10', unit: 'м', status: ''}]}),
  Object.assign({}, variant, {outputs: [{label: 'Длина', value: '1000', unit: 'мм', status: ''}]})
);
assert.equal(unitDiff.outputs[0].deltaText, 'ед.: м → мм');

const src = path.join(__dirname, '..', 'src');
const ui = fs.readFileSync(path.join(src, 'ui.js'), 'utf8');
const html = fs.readFileSync(path.join(src, 'index.html'), 'utf8');
assert.match(ui, /id="resPin" class="result-copy" aria-label="Закрепить расчёт для сравнения"/, 'result header has a pin action');
assert.match(ui, /id="resCompare" class="result-copy" aria-label="Сравнить закреплённые расчёты" hidden/, 'result header has a compare action');
assert.match(ui, /else if\(b\.id==='resPin'\)\{toggleCurrentPin\(b\)\}/, 'pin action is wired');
assert.match(ui, /else if\(b\.id==='resCompare'\|\|b\.id==='cmp'\)\{openCompareDialog\(\)\}/, 'compare action is wired');
assert.match(ui, /function buildCurrentPin\(\)/, 'snapshot builder exists');
assert.match(ui, /function syncResultPinButton\(\)/, 'pin button reflects whether the current result is pinned');
assert.match(ui, /function toggleCurrentPin\(\)/, 'pin toggle exists');
assert.match(ui, /function openCompareDialog\(\)/, 'comparison dialog exists');
assert.match(ui, /function renderCompareContent\(a,b,onlyDiff\)/, 'comparison content is built from pure diff data');
assert.match(ui, /window\.EACompare/, 'UI uses the pure compare module');
assert.match(html, /<script src="compare\.js" defer><\/script>/, 'compare module is loaded before UI');
assert.match(html, /<button id="cmp" title="Сравнение закреплённых расчётов">Сравнить<\/button>/, 'header has a global compare entry');
assert.match(html, /\.compare-dialog\{width:min\(1100px,97vw\)/, 'comparison dialog styles exist');
assert.match(html, /\.compare-table tr\.changed\{/, 'changed rows are highlighted');
assert.match(html, /@media\(max-width:700px\)\{\.compare-dialog\{/, 'comparison dialog adapts to mobile');
assert.ok(ui.includes('class="wiki-help compare-help" data-wiki-guide="compare"'), 'compare dialog has a Wiki help button');
assert.ok(ui.includes('compare-head-actions') && html.includes('.compare-head-actions .wiki-help{'), 'compare help button is integrated into the dialog header');
const wiki = fs.readFileSync(path.join(src, 'wiki.js'), 'utf8');
assert.ok(wiki.includes('function compareGuidePage()') && wiki.includes("id==='compare'?compareGuidePage()"), 'compare help button opens the comparison Wiki guide');

console.log('Сравнение закреплённых расчётов: снимок, различия A/B и интерфейс — PASS');
