'use strict';
/* Центр справочников: темы, поиск, карточки, статья с оглавлением,
 * связи «расчёт ↔ справочник» и возврат с сохранением состояния. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const store = new Map();
global.localStorage = {getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k)};
global.window = global;
for (const f of ['iec-ampacity-db.js', 'iec-installation-catalog.js', 'pue-normative-data.js', 'normative-extra-data.js', 'protection-devices-data.js']) {
  try { require('../src/' + f); } catch (_) {}
}
const core = require('../src/core.js');
require('../src/core2.js');
const T = core.T;

const listeners = {click: [], input: []};
const panel = {innerHTML: '', querySelector() { return null; }};
const app = {classList: {classes: new Set(), add(c) { this.classes.add(c); }, remove(c) { this.classes.delete(c); }}};
const head = {appendChild() {}};
const document = {
  head,
  createElement() { return {textContent: ''}; },
  querySelector(sel) { return sel === '#panel' ? panel : sel === '#app' ? app : null; },
  addEventListener(type, fn) { if (listeners[type]) listeners[type].push(fn); }
};
const ctx = {
  window: null, document, console, Math, Array, Number, String, Object, Set, JSON, RegExp, Error,
  scrollTo() {}, T
};
ctx.window = ctx;
const scrollCalls = [];
ctx.scrollTo = (x, y) => { scrollCalls.push([x, y]); ctx.scrollY = y; };
let restored = [], closed = 0, currentSnapshot = null, openedTools = [];
ctx.openTool = function(id, pre, meta) { openedTools.push({id, pre, meta}); };
ctx.EAUi = {
  currentToolSnapshot() { return currentSnapshot; },
  restoreToolSnapshot(snapshot) { restored.push(snapshot); currentSnapshot = null; ctx.EARefHub.reset(); },
  closeReference() { closed++; ctx.EARefHub.reset(); }
};

const files = ['pinout-data.js', 'pinout-svg.js', 'pinout-hub.js', 'ref-svg.js', 'ref.js', 'ref_temp.js', 'ref_light.js', 'ref_quality.js', 'ref_motor_diag.js', 'ref_ten.js', 'ref_weighing.js', 'ref-hub.js'];
for (const name of files) {
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'src', name), 'utf8'), ctx, {filename: name});
}
const H = ctx.EARefHub;
const REF = ctx.REF;
assert.ok(H, 'EARefHub is registered');
assert.ok(REF.length >= 23, 'all reference cards are loaded before the hub');
assert.equal(ctx.refList(''), H.leftListHtml(''), 'refList delegates to the hub when it is available');
assert.equal(ctx.refCount(''), REF.length, 'refCount counts reference cards only: full normative texts are not shipped');

/* Metadata, categories and tool links are complete and refer to live calculators. */
const catIds = Array.from(H.CATEGORIES, c => c.id);
assert.equal(catIds.join(','), 'cables,protection,motors,lighting,electronics,quality');
const toolIds = new Set(T.map(t => t.id));
for (const r of REF) {
  const m = H.meta(r.id);
  assert.ok(catIds.includes(m.group), `${r.id}: category ${m.group} exists`);
  assert.ok(m.summary && m.summary.length > 25, `${r.id}: summary is present`);
  assert.ok(m.tools.length > 0, `${r.id}: related tools are declared`);
  for (const id of m.tools) assert.ok(toolIds.has(id), `${r.id}: related tool ${id} exists in the registry`);
  const tools = H.toolsForRef(r.id);
  assert.ok(tools.length > 0, `${r.id}: toolsForRef resolves live calculators`);
  assert.ok(tools.every(t => t.name && t.name !== t.id), `${r.id}: related tools have display names`);
}
for (const cat of catIds) assert.ok(H.countCategory(cat) > 0, `${cat}: category has materials`);
assert.equal(H.count(''), REF.length, 'all materials are reference articles without full normative texts');
assert.ok(H.refsForTool('cablebybreaker').some(r => r.id === 'mcbref'), 'cablebybreaker links to breaker reference');
assert.ok(H.refsForTool('mcb').some(r => r.id === 'mcbref'), 'mcb links to breaker reference');
assert.ok(H.refsForTool('heater').some(r => r.id === 'heating_elements'), 'heater links to heating elements reference');
assert.ok(H.refsForTool('rtd').some(r => r.id === 'tempsens'), 'rtd links to temperature sensors reference');
assert.ok(H.refsForTool('load_cell_calibration').some(r => r.id === 'weighing'), 'load_cell_calibration links to weighing reference');
assert.ok(H.refsForTool('hook_load_indicator').some(r => r.id === 'weighing'), 'hook_load_indicator links to weighing reference');
{const art=H.articleHtml('weighing',{backLabel:'← К расчёту'}); assert.match(art,/data-ref-figure="weighing"/); assert.match(art,/Мост Уитстона/); assert.match(art,/deadline anchor/); assert.ok(!/https?:\/\/|NaN|undefined|Infinity/.test(art));}
assert.ok(H.refsForTool('comp').some(r => r.id === 'power_quality_compensation'), 'comp links to compensation reference');
assert.ok(H.refsForTool('lighting_flux').length >= 3, 'lighting_flux links to several lighting references');
assert.equal(H.refsForTool('unknown_calculator').length, 0, 'unknown calculator has no reference links');

/* Left column is compact: one hub entry and six category buttons instead of a flat list. */
{
  const list = H.leftListHtml('');
  const catLinks = [...list.matchAll(/class="ref-cat-link"/g)];
  assert.equal(catLinks.length, 6, 'left column shows six category buttons');
  assert.match(list, /data-ref-hub/, 'left column opens the hub');
  assert.ok(!/data-pue-reader|data-pteep-reader|data-std-reader/.test(list), 'left column has no full-text normative readers');
  assert.match(list, /Все справочники/);
  assert.ok(!/data-ref-open=/.test(list), 'no flat list of all articles in the left column');
}
for (const q of ['rj12', 'автомат', 'тэн', 'освещённость', 'заземление']) {
  const list = H.leftListHtml(q);
  assert.match(list, /data-ref-open="[^"]+"/, `search ${q} lists matching reference cards`);
  assert.ok(!/https?:\/\//.test(list), 'left search results stay offline');
}
assert.match(H.leftListHtml('rj12'), /data-ref-open="pinout"/, 'pinout search finds the pinout hub');
assert.ok(!/data-pue-reader/.test(H.leftListHtml('пуэ')), 'public build does not expose PUE full text');
assert.equal(H.leftListHtml('совершеннонеизвестныйзапрос'), '', 'empty search result renders nothing');

/* Hub screen: categories, cards and search; no full normative texts. */
{
  const all = H.hubHtml({category: 'all', query: '', relatedToolId: '', scrollY: 0});
  assert.match(all, /id="refHubSearch"/, 'hub has search input');
  assert.match(all, /data-ref-cat="cables"/);
  assert.ok(!/data-ref-cat="normative"/.test(all), 'no normative full-text category in the public hub');
  assert.match(all, /data-ref-open="mcbref"/, 'hub shows breaker card');
  assert.match(all, /data-ref-open="heating_elements"/, 'hub shows heating elements card');
  assert.ok(!/data-pue-reader|data-pteep-reader|data-std-reader/.test(all), 'hub has no full-text normative readers');
  assert.match(all, /data-ref-group="lighting"/, 'hub groups cards by topic');
  assert.ok(!/https?:\/\/|NaN|undefined|Infinity/.test(all), 'hub HTML is clean and offline');

  const lighting = H.hubHtml({category: 'lighting', query: '', relatedToolId: '', scrollY: 0});
  assert.match(lighting, /data-ref-open="lighting_norms"/);
  assert.ok(!/data-ref-open="mcbref"/.test(lighting), 'category filter hides other topics');

  const search = H.hubHtml({category: 'all', query: 'автомат', relatedToolId: '', scrollY: 0});
  assert.match(search, /data-ref-open="mcbref"/);
  assert.ok(!/data-ref-open="lighting_norms"/.test(search), 'search filters unrelated cards');
  assert.match(H.hubHtml({category: 'all', query: 'неттакого', relatedToolId: '', scrollY: 0}), /Ничего не найдено/);

  const related = H.hubHtml({category: 'all', query: '', relatedToolId: 'mcb', scrollY: 0});
  assert.match(related, /Справочники по теме расчёта/);
  assert.match(related, /data-ref-open="mcbref"/);
  assert.ok(!/data-ref-open="lighting_norms"/.test(related), 'related hub view shows only related references');
  assert.match(related, /data-ref-show-all/);
}

/* Article: back label, table of contents, related calculations and neighboring references. */
{
  const article = H.articleHtml('mcbref', {backLabel: '← К расчёту «Кабель по автомату»'});
  assert.match(article, /← К расчёту «Кабель по автомату»/, 'article back button names the calculation');
  assert.match(article, /data-ref-back/);
  assert.match(article, /data-ref-all/, 'article can return to all references');
  assert.match(article, /data-ref-figure="mcbref"/, 'article includes the vector figure');
  assert.match(article, /id="ref-sec-1"/, 'article headings receive anchors');
  assert.match(article, /Содержание \(2\)/, 'article builds a table of contents');
  assert.match(article, /data-ref-toc="ref-sec-2"/);
  assert.match(article, /Связанные расчёты/, 'article lists related calculations');
  assert.match(article, /data-ref-tool="mcb"/);
  assert.match(article, /data-ref-tool="cablebybreaker"/);
  assert.match(article, /data-ref-open="rcd"/, 'article links neighboring references of the same topic');
  assert.ok(!/https?:\/\/|NaN|undefined|Infinity/.test(article), 'article HTML is clean and offline');

  const pinout = H.articleHtml('pinout', {backLabel: '← К справочникам'});
  assert.match(pinout, /pinoutSelect/);
  assert.match(pinout, /← К справочникам/);
  const nested = H.articleHtml('mcbref', {backLabel: '← К справочникам', toolBackLabel: '← К расчёту «Подбор автомата»'});
  assert.match(nested, /data-ref-back-tool/);
  assert.match(nested, /← К расчёту «Подбор автомата»/);
  assert.match(nested, /class="back ref-back-btn" data-ref-back/);
  assert.match(H.articleHtml('mcbref', {}), /class="back ref-back-btn" data-ref-back/);
  assert.match(H.articleHtml('missing', {}), /Справочник не найден/);
}

/* Navigation: calculation → article/hub → back without losing the snapshot or hub filters. */
function click(dataset) {
  const event = {target: {closest(sel) { return sel === 'button' ? {dataset} : null; }}};
  listeners.click.forEach(fn => fn(event));
}
function input(value) {
  const event = {target: {id: 'refHubSearch', value}};
  listeners.input.forEach(fn => fn(event));
}
{
  currentSnapshot = {id: 'cablebybreaker', title: 'Кабель по автомату', v: {In: 16}, scrollY: 340};
  restored = []; closed = 0;
  H.reset();
  H.openArticle('mcbref');
  assert.match(panel.innerHTML, /← К расчёту «Кабель по автомату»/);
  assert.equal(app.classList.classes.has('open'), true, 'reference opens the panel');
  click({refBack: ''});
  assert.equal(restored.length, 1, 'back restores the calculation snapshot');
  assert.equal(restored[0].id, 'cablebybreaker');
  assert.equal(restored[0].v.In, 16);
  assert.equal(restored[0].scrollY, 340);

  currentSnapshot = {id: 'mcb', title: 'Подбор автомата', v: {In: 16}, scrollY: 120};
  restored = []; closed = 0;
  H.reset();
  H.openHub({category: 'lighting'});
  assert.match(panel.innerHTML, /← К расчёту «Подбор автомата»/);
  assert.match(panel.innerHTML, /data-ref-open="lighting_norms"/);
  input('автомат');
  assert.equal(H.currentView().hubState.query, 'автомат');
  assert.equal(H.currentView().hubState.category, 'all', 'typing search resets category filter');
  H.openArticle('mcbref');
  assert.match(panel.innerHTML, /← К справочникам/);
  assert.match(panel.innerHTML, /data-ref-back-tool/, 'article from calculator reaches direct return button');
  assert.match(panel.innerHTML, /← К расчёту «Подбор автомата»/);
  assert.equal(H.currentView().articleParent.type, 'hub');
  /* Прямой возврат из статьи к расчёту не теряет снимок. */
  restored = [];
  click({refBackTool: ''});
  assert.equal(restored.length, 1, 'direct article return restores the calculation');
  assert.equal(restored[0].id, 'mcb');
  /* Обычный возврат из статьи по-прежнему сохраняет фильтр хаба. */
  currentSnapshot = {id: 'mcb', title: 'Подбор автомата', v: {In: 16}, scrollY: 120};
  restored = []; closed = 0;
  H.reset();
  H.openHub({category: 'lighting'});
  input('автомат');
  H.openArticle('mcbref');
  click({refBack: ''});
  assert.equal(H.currentView().view, 'hub', 'back from article returns to the hub');
  assert.equal(H.currentView().hubState.query, 'автомат', 'hub search query is preserved');
  click({refHubBack: ''});
  assert.equal(restored.length, 1, 'hub back restores the calculation snapshot');
  assert.equal(restored[0].title, 'Подбор автомата');

  /* Старый снимок не теряется: если состояние справочника устарело, возврат берёт текущий расчёт. */
  currentSnapshot = {id: 'cable_protect', title: 'Проверка защиты кабеля', v: {Ib: 25}, scrollY: 0};
  restored = []; closed = 0;
  H.reset();
  H.openArticle('mcbref');
  assert.equal(H.currentView().articleParent.type, 'tool');
  restored = [];
  click({refBackTool: ''});
  assert.equal(restored.length, 1);
  assert.equal(restored[0].id, 'cable_protect');

  /* Direct references from the calculator header/result. */
  currentSnapshot = {id: 'mcb', title: 'Подбор автомата', v: {}, scrollY: 0};
  restored = [];
  H.reset();
  click({toolRefs: 'mcb'});
  assert.equal(H.currentView().view, 'article', 'single related reference opens directly');
  assert.equal(H.currentView().articleId, 'mcbref');
  click({refBack: ''});
  assert.equal(restored.length, 1);

  currentSnapshot = {id: 'lighting_flux', title: 'Освещённость помещения', v: {}, scrollY: 0};
  restored = [];
  H.reset();
  click({toolRefs: 'lighting_flux'});
  assert.equal(H.currentView().view, 'hub', 'several related references open the filtered hub');
  assert.equal(H.currentView().hubState.relatedToolId, 'lighting_flux');
  assert.match(panel.innerHTML, /Справочники по теме расчёта «Освещённость помещения/);
  click({refShowAll: ''});
  assert.equal(H.currentView().hubState.relatedToolId, '', 'show-all clears the related-tool filter');

  /* Hub opened without a calculation returns to the catalog. */
  currentSnapshot = null;
  closed = 0;
  H.reset();
  H.openHub({});
  click({refHubBack: ''});
  assert.equal(closed, 1, 'hub back without a calculation closes the reference view');
  assert.equal(H.currentView().view, 'none');

  /* Если статья открыта без снимка, но расчёт уже активен, «Назад» вернёт к нему, а не закроет всё. */
  currentSnapshot = null;
  restored = []; closed = 0;
  H.reset();
  H.openArticle('mcbref');
  assert.equal(H.currentView().articleParent.type, 'none');
  currentSnapshot = {id: 'mcb', title: 'Подбор автомата', v: {I: 21}, scrollY: 0};
  click({refBack: ''});
  assert.equal(restored.length, 1, 'fallback restores active calculation');
  assert.equal(restored[0].v.I, 21);

  /* Переход из статьи в связанный расчёт сохраняет расчёт-источник для возврата. */
  currentSnapshot = {id: 'mcb', title: 'Подбор автомата', v: {I: 32}, scrollY: 0};
  restored = []; openedTools = [];
  H.reset();
  H.openArticle('mcbref');
  click({refTool: 'cablebybreaker'});
  assert.equal(openedTools.length, 1);
  assert.equal(openedTools[0].id, 'cablebybreaker');
  assert.equal(openedTools[0].meta.returnSnapshot.id, 'mcb', 'related calculation receives origin snapshot');
  assert.equal(openedTools[0].meta.returnSnapshot.v.I, 32);
}

/* Page wiring: hub loads after all reference data; the calculator panel renders entry points. */
{
  const html = fs.readFileSync(path.join(__dirname, '..', 'src', 'index.html'), 'utf8');
  const ui = fs.readFileSync(path.join(__dirname, '..', 'src', 'ui.js'), 'utf8');
  const ref = fs.readFileSync(path.join(__dirname, '..', 'src', 'ref.js'), 'utf8');
  assert.ok(html.indexOf('ref_ten.js') < html.indexOf('ref-hub.js'), 'hub loads after all reference data');
  assert.ok(ui.includes('function toolRefButton') && ui.includes('data-tool-refs='), 'calculator header has a topic reference button');
  assert.ok(ui.includes('result-refs') && ui.includes('По теме в справочнике:'), 'results show a topic reference line');
  assert.ok(ui.includes('window.EAUi=') && ui.includes('restoreToolSnapshot'), 'calculator exposes snapshot restore for references');
  assert.match(ui, /returnSnapshot\)toolReturnStack=\[returnSnapshot\]/, 'openTool keeps the originating calculation when opened from a reference');
  assert.match(ui, /const returnSnapshot=meta&&meta\.returnSnapshot/, 'openTool accepts returnSnapshot metadata');
  const hubSource = fs.readFileSync(path.join(__dirname, '..', 'src', 'ref-hub.js'), 'utf8');
  assert.match(hubSource, /data-ref-back-tool/);
  assert.match(hubSource, /\.ref-back-btn\{display:inline-flex/, 'reference back button is visible on desktop (global .back hides buttons)');
  const refStyle = fs.readFileSync(path.join(__dirname, '..', 'src', 'ref.js'), 'utf8');
  assert.match(refStyle, /\.ref-head \.back\{display:inline-block\}/, 'fallback reference back button is visible on desktop');
  assert.ok(ref.includes("window.EARefHub.openArticle") && ref.includes('renderRefFallback'), 'reference renderer delegates to the hub with a fallback');
  for (const removed of ['pue-reader.js', 'pteep-reader.js', 'standards-reader.js', 'pue-index.js', 'pteep-index.js', 'standards-index.js']) assert.ok(!html.includes(removed), 'public index.html does not load ' + removed);
}

console.log(`Справочники: ${REF.length} статей в ${catIds.length} темах, поиск, оглавление и переходы «расчёт ↔ справочник» — PASS`);
