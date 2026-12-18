'use strict';
// Полный офлайн-справочник ПУЭ (главы 1–7 и приложения): данные, оглавление,
// поиск, привязки к расчётам и панель требований.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const src = path.join(root, 'src');
global.window = global;
require('../src/pue-reference.js');
require(path.join(src, 'pue-index.js'));
require(path.join(src, 'pue-reader.js'));
const V = require(path.join(src, 'pue-reference-view.js'));
const { T } = require(path.join(src, 'core2.js'));
global.T = T;
const I = global.EAPueIndex;
const R = global.EAPueReader;
assert.ok(I && I.chapters.length === 46, '42 главы + 4 приложения');
assert.equal(I.chapters.filter(c => c.type === 'chapter').length, 42);
assert.equal(I.chapters.filter(c => c.type === 'appendix').length, 4);
assert.ok(I.chapters.some(c => c.id === '1.3' && c.edition === '6' && c.tables > 30));
assert.ok(I.chapters.some(c => c.id === '7.1' && c.edition === '7'));
assert.ok(I.chapters.some(c => c.id === '5.3' && c.paragraphs > 50), 'HTML-дыра 5.3 добита из PDF');
assert.ok(I.stats.paragraphs > 3500 && I.stats.tables > 250);
assert.ok(I.meta.statusNote.includes('добровольном порядке'));
// No external URLs in generated client files
for (const f of ['pue-index.js', 'pue-reader.js', 'pue-reference-view.js', 'pue-data-1.js', 'pue-data-2.js', 'pue-data-3.js', 'pue-data-4.js', 'pue-data-5.js', 'pue-data-6.js', 'pue-data-7.js', 'pue-data-app.js', 'pue-search-index.js']) {
  const text = fs.readFileSync(path.join(src, f), 'utf8');
  assert.ok(!/https?:\/\//.test(text), f + ': внешние URL в клиентском модуле');
}
// lazy sections load on demand
R.ensureSection('2', ok => {
  assert.ok(ok, 'раздел 2 загружается');
  const ch = global.EAPueData['2'].find(c => c.id === '2.3');
  assert.ok(ch && ch.id === '2.3' && ch.blocks.length > 50);
  assert.ok(ch.blocks.some(b => b.type === 'p' && b.n === '2.3.40' && b.html.length > 10));
  assert.ok(ch.blocks.some(b => b.type === 't' && b.id && b.html.includes('<table')));
});
R.ensureSection('1', ok => {
  assert.ok(ok);
  const ch = global.EAPueData['1'].find(c => c.id === '1.3');
  assert.ok(ch && ch.blocks.some(b => b.type === 't' && b.id === '1.3.6'));
  assert.ok(ch.blocks.some(b => b.type === 'p' && b.n === '1.3.1'));
});
R.ensureSearch(ok => {
  assert.ok(ok);
  assert.ok(R.searchSync('2.3.40').some(e => e.k === 'p' && e.c === '2.3' && e.id === '2.3.40'));
  assert.ok(R.searchSync('сечение заземл').length > 10);
  assert.ok(R.searchSync('1.3.3').some(e => e.k === 't' && e.c === '1.3' && e.id === '1.3.3'));
  assert.equal(R.searchSync('', {chapter: '3.1', onlyParagraphs: true}).length > 10, true);
  assert.ok(V.search('2.3.40').some(p => p.n === '2.3.40'));
  assert.ok(V.search('заземл', null, false, false).length > 100);
  const ch31 = R.searchSync('', {chapter: '3.1', onlyParagraphs: true}).length;
  assert.equal(V.search('', '3.1').length, ch31, 'фильтр по главе');
});
// table-to-tool bindings and implementation flags
const t211 = V.tablesFor('cable_sizing_full').find(x => x.id === '2.1.1');
assert.ok(t211 && t211.impl === 'cable_sizing_full', 'таблица 2.1.1 привязана к cable_sizing_full');
for (const id of ['cable_sizing_full', 'rcd_type_select', 'uzosel', 'uzotest', 'vl_min_section_pue', 'fire_zone_ip_pue', 'motor_starter_select']) {
  assert.ok(T.some(t => t.id === id), id + ' существует');
  const html = V.panelHtml(T.find(t => t.id === id), 'pue');
  assert.match(html, /Требования ПУЭ, применимые к этому расчёту/, id + ': панель ПУЭ');
  assert.match(html, /data-pue-tool/, id + ': кнопка открытия полного ПУЭ');
}
const cableHtml = V.panelHtml(T.find(t => t.id === 'cable_sizing_full'), 'pue');
assert.match(cableHtml, /Таблица 2\.1\.1/);
assert.match(cableHtml, /реализована в расчёте/);
assert.equal(V.panelHtml(T.find(t => t.id === 'cable_sizing_full'), 'iec'), '', 'ПУЭ скрыт при IEC');
assert.equal(V.panelHtml(T.find(t => t.id === 'cable_sizing_full'), 'vde'), '', 'ПУЭ скрыт при VDE');
assert.equal(V.panelHtml(T.find(t => t.id === 'indmeas'), 'pue'), '', 'нет привязок — нет панели');
const ui = fs.readFileSync(path.join(src, 'ui.js'), 'utf8');
assert.match(ui, /const selectedNormative=toolProfile\|\|\(window\.EANormative&&window\.EANormative\.state&&window\.EANormative\.state\.profile\)/);
assert.match(ui, /selectedNormative==='pue'&&window\.EAPueReferenceView/);
console.log(`ПУЭ: ${I.chapters.length} глав/приложений, ${I.stats.paragraphs} абзацев, ${I.stats.tables} таблиц, ${I.stats.images} изображений, ${Object.keys(I.links).length} инструментов с привязками — PASS`);
