'use strict';
/* Полный справочник трансформаторов как инструмент: фильтры, таблица,
 * передача параметров в расчёты, аналоги и подключение панели. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const SRC = path.join(__dirname, '..', 'src');
const read = name => fs.readFileSync(path.join(SRC, name), 'utf8');
const panel = require(path.join(SRC, 'transformer-catalog-panel.js'));
const catalog = require(path.join(SRC, 'transformer-catalog.js'));

/* 1. Инструмент зарегистрирован и описан. */
const core = require(path.join(SRC, 'core2.js'));
const tool = core.T.find(t => t.id === 'transformer_catalog');
assert.ok(tool, 'инструмент transformer_catalog зарегистрирован');
assert.equal(tool.s, 'trafo');
assert.ok(tool.lazyData && tool.lazyData.script === 'transformer-catalog-data.js', 'данные подключаются лениво');
assert.ok(panel.tools.includes('transformer_catalog'));
assert.equal(panel.tool.id, 'transformer_catalog');
assert.equal(panel.tool.t.length >= 2, true, 'есть контрольные примеры');
assert.equal(panel.summary({}).find(r => r[0] === 'Найдено')[1], 385);
assert.equal(panel.summary({layer: 'reference'}).find(r => r[0] === 'Найдено')[1], 17140);
assert.equal(panel.summary({layer: 'bad'})[0][0], 'Ошибка ввода');
assert.equal(panel.summary({powerMin: 800, powerMax: 100})[0][0], 'Ошибка ввода');
assert.equal(panel.summary({query: 'ТМГ-630/10'}).find(r => r[0] === 'Найдено')[1] > 0, true);

/* 2. Фильтры по слоям, категории, бренду, мощности и напряжению. */
assert.equal(panel.filterItems({layer: 'verified'}).length, 385);
assert.equal(panel.filterItems({layer: 'reference'}).length, 17140);
const power = panel.filterItems({layer: 'verified', cat: 'Силовые и распределительные трансформаторы', powerMin: 600, powerMax: 700, volt: 10});
assert.ok(power.length > 0 && power.every(p => p.category === 'Силовые и распределительные трансформаторы'));
assert.ok(power.some(p => p.designation === 'ТМГ-630/10'));
const byBrand = panel.filterItems({layer: 'verified', brand: 'электрощит'});
assert.ok(byBrand.length > 0 && byBrand.every(p => /Электрощит/.test(p.brand)));
const byQuery = panel.filterItems({layer: 'reference', query: 'ТМГ-630/10', cat: 'Силовые и распределительные трансформаторы'});
assert.ok(byQuery.length > 0 && byQuery.every(m => /ТМГ-630/.test(m.model)));
const noVolt = panel.filterItems({layer: 'verified', volt: 999});
assert.equal(noVolt.length, 0);

/* 3. Передача параметров в расчёты: подтверждённые и шаблонные. */
const verified = panel.filterItems({layer: 'verified', query: 'ТМГ-630/10'})[0];
const prefillVerified = panel.prefillFor('trafo', verified, 'verified');
assert.deepEqual(prefillVerified, {S: 630, U1: 10});
assert.equal(panel.prefillFor('trafo_perf', verified, 'verified'), null);
const parallelVerified = panel.prefillFor('transformer_parallel_compat', verified, 'verified');
assert.equal(parallelVerified.S1, 630);
assert.equal(parallelVerified.U1, 10000);
const model = panel.filterItems({layer: 'reference', query: 'ТМГ-630/10/0.4', cat: 'Силовые и распределительные трансформаторы'})[0];
assert.ok(model && model.parameters && model.parameters.power_kva === 630);
const pTrafo = panel.prefillFor('trafo', model, 'reference');
assert.equal(pTrafo.S, 630);
assert.equal(pTrafo.U1, 10);
assert.equal(pTrafo.U2, 0.4);
assert.ok(pTrafo.uk > 0);
const pPerf = panel.prefillFor('trafo_perf', model, 'reference');
assert.equal(pPerf.S, 630);
assert.ok(pPerf.uk > 0);
const pPar = panel.prefillFor('transformer_parallel_compat', model, 'reference');
assert.equal(pPar.S1, 630);
assert.equal(pPar.U1, 10000);
assert.equal(pPar.V1, 400);
assert.ok(pPar.uk1 > 0);
const ct = panel.filterItems({layer: 'reference', cat: 'Трансформаторы тока (CT)'})[0];
assert.equal(panel.prefillFor('trafo', ct, 'reference'), null, 'ТТ не передаётся в расчёт силового трансформатора');

/* 4. Аналоги по клику используют конкретную запись, а не первую с тем же обозначением. */
const analog = catalog.analogues(model.model, {item: model, limit: 5});
assert.ok(analog.ok && analog.items.length > 0);
assert.equal(analog.base.brand, model.brand);
assert.match(analog.note, /не является подтверждением прямой замены/);

/* 5. Подключение и порядок загрузки. */
const html = read('index.html');
const at = name => html.indexOf('<script src="' + name + '"');
assert.ok(at('transformer-catalog-panel.js') > 0, 'панель подключена в index.html');
assert.ok(at('transformer-catalog-panel.js') < at('core2.js'), 'панель подключена до core2.js');
assert.ok(at('transformer-catalog.js') > 0, 'API справочника подключён');
assert.ok(read('core2.js').includes("require('./transformer-catalog-panel.js')"), 'core2.js подключает панель');
assert.ok(read('ui.js').includes('EATransformerCatalogPanel.mount(t)'), 'панель монтируется в UI');
assert.ok(!/https?:\/\//.test(read('transformer-catalog-panel.js')), 'панель не содержит внешних ссылок');

/* 6. Монтирование панели и отрисовка таблицы на минимальном DOM-стенде. */
const host = {innerHTML: ''};
const results = {insertAdjacentHTML(pos, markup) {
  assert.equal(pos, 'afterend');
  assert.match(markup, /transformerCatalogPanel/);
  assert.match(markup, /transformerCatalogTable/);
}};
const fields = {layer: 'verified', query: 'ТМГ-630/10', cat: '', brand: '', series: '', powerMin: '0', powerMax: '0', volt: '0'};
const stored = new Map();
class El {
  constructor(tag){ this.tagName = tag; this.style = {}; this.children = []; this._html = ''; }
  set innerHTML(v){ this._html = String(v); if (this.tagName === 'div' && this._id) stored.set(this._id, this); }
  get innerHTML(){ return this._html; }
  appendChild(c){ this.children.push(c); if (c.id) stored.set(c.id, c); return c; }
  addEventListener(){}
  querySelector(){ return null; }
  setAttribute(){}
  remove(){}
}
global.document = {
  head: new El('head'), body: new El('body'), documentElement: new El('html'),
  getElementById(id){ return stored.get(id) || null; },
  createElement(tag){ const el = new El(tag); if (tag === 'style') el.id = 'transformerCatalogStyle'; return el; },
  querySelector(sel){ const m = /\[data-k="([^"]+)"\]/.exec(sel); return m ? {value: fields[m[1]] == null ? '' : String(fields[m[1]])} : null; },
  querySelectorAll(){ return []; },
  addEventListener(){}
};
const tableHost = new El('div'); tableHost._id = 'transformerCatalogTable';
const origInsert = results.insertAdjacentHTML.bind(results);
results.insertAdjacentHTML = (pos, markup) => { origInsert(pos, markup); stored.set('transformerCatalogTable', tableHost); };
global.document.querySelector = sel => {
  if (sel === '#res') return results;
  const m = /\[data-k="([^"]+)"\]/.exec(sel);
  return m ? {value: fields[m[1]] == null ? '' : String(fields[m[1]])} : null;
};
panel.mount(panel.tool);
assert.match(tableHost.innerHTML, /<table>/, 'таблица каталога построена');
assert.match(tableHost.innerHTML, /ТМГ-630\/10/, 'поиск из поля показывает совпадение');
assert.match(tableHost.innerHTML, /Показать всё/, 'есть переход к полному списку');
assert.match(tableHost.innerHTML, /data-tr-detail="1"/, 'есть карточка подробностей');
assert.match(tableHost.innerHTML, /data-tr-analog="1"/, 'есть поиск аналогов');
assert.match(tableHost.innerHTML, /data-tr-open="trafo"/, 'есть передача в расчёт');
assert.ok(!/p17\.pdf/.test(tableHost.innerHTML), 'имя PDF-файла не выводится');

console.log('Справочник трансформаторов: полный каталог, фильтры, «Показать всё», аналоги и передача в расчёты — PASS');

// mobile-layout-check: мобильная таблица трансформаторов со скроллом
const srcPanel = require('node:fs').readFileSync(require('node:path').join(__dirname,'..','src','transformer-catalog-panel.js'),'utf8');
assert.ok(srcPanel.includes('.transformer-catalog table{min-width:880px'), 'мобильная таблица трансформаторов со скроллом');
