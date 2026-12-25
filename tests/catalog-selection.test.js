'use strict';
/* Выбор строк в каталогах для журнала, протокола и печати. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const src = path.join(root, 'src');
const read = name => fs.readFileSync(path.join(src, name), 'utf8');

const pick = require('../src/catalog-pick.js');
const picker = pick.create('test_catalog');
picker.remember('row-1', {name: 'Первая строка'});
picker.remember('row-2', {name: 'Вторая строка'});
assert.match(picker.input('row-1'), /data-catalog-pick="test_catalog"/, 'checkbox links to its catalog');
assert.match(picker.input('row-1'), /data-catalog-pick-key="row-1"/, 'checkbox keeps the row key');
picker.set('row-1', true);
picker.set('row-2', true);
assert.equal(picker.size(), 2);
assert.deepEqual(picker.entries().map(entry => entry.payload.name), ['Первая строка', 'Вторая строка'], 'selected payloads preserve selection order');
picker.set('row-1', false);
assert.equal(picker.keys().length, 1, 'unchecking removes only that row');
picker.clear();
assert.equal(picker.size(), 0, 'clear removes the selection');

const html = read('index.html');
assert.ok(html.indexOf('catalog-pick.js') > 0 && html.indexOf('catalog-pick.js') < html.indexOf('motor-catalog.js'), 'shared catalog picker loads before catalog panels');

const panels = [
  ['cable-catalog-panel.js', 'cable_catalog'],
  ['motor-catalog.js', 'motor_catalog'],
  ['transformer-catalog-panel.js', 'transformer_catalog'],
  ['vfd-catalog-panel.js', 'vfd_catalog'],
  ['vfd-accessories-panel.js', 'vfd_accessories']
];
for (const [file, id] of panels) {
  const source = read(file);
  assert.ok(source.includes(`pickApi.create('${id}'`), `${file}: uses shared selection state`);
  assert.ok(source.includes('picker.input(') && source.includes('picker.label('), `${file}: renders checkboxes in tables and cards`);
  assert.ok(source.includes('data-catalog-pick-all') && source.includes('data-catalog-pick-clear'), `${file}: offers select-visible and clear controls`);
  assert.ok(source.includes('function selectedCatalog()'), `${file}: exposes selected rows for journal and print`);
  assert.ok(source.includes('selectedCatalog'), `${file}: exports selectedCatalog`);
}
const motor = require('../src/motor-catalog.js');
const sample = motor.items.find(item => item.m === 'АИР80В4') || motor.items[0];
assert.ok(sample && motor.selection, 'motor catalog exposes its selection state');
motor.selection.remember(sample.m, sample);
motor.selection.set(sample.m, true);
const groups = motor.selectedCatalog();
assert.equal(groups.length, 1, 'selected motor rows form one catalog group');
assert.equal(groups[0].rows.length, 1, 'selected motor row is included');
assert.equal(groups[0].columns.length, 10, 'selected motor row has table columns without action buttons');
motor.selection.clear();

const blocks = read('result-blocks.js');
assert.ok(blocks.includes('api.selectedCatalog()') && blocks.includes('root.EACableCatalogPanel') && blocks.includes('root.EAVfdAccessoriesPanel'), 'catalogSelection collects rows from standalone catalog panels');
const ui = read('ui.js');
assert.ok(ui.includes('selectedCatalog=rb.catalogSelection(res)') && ui.includes('print-catalog-block'), 'print sheet includes selected catalog rows as a separate block');
const journal = read('journal.js');
assert.ok(journal.includes('C.catalogSelection(document.querySelector(\'#res\'))') && journal.includes('if(catalog.length)entry.catalog=catalog'), 'journal stores selected catalog rows separately');

console.log('Каталоги: чекбоксы выбора строк и перенос в журнал/печать — PASS');
