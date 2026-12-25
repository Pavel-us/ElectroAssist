'use strict';
/* Каталог ЧРП как инструмент: 324 подтверждённые позиции, фильтры,
 * передача параметров в фильтр/дроссель/ЧРП, аналоги и монтирование панели. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const SRC = path.join(__dirname, '..', 'src');
const read = name => fs.readFileSync(path.join(SRC, name), 'utf8');
require(path.join(SRC, 'protection-devices-data.js'));
const pd = require(path.join(SRC, 'protection-devices.js'));
const panel = require(path.join(SRC, 'vfd-catalog-panel.js'));

/* 1. Инструмент зарегистрирован. */
const core = require(path.join(SRC, 'core2.js'));
const tool = core.T.find(t => t.id === 'vfd_catalog');
assert.ok(tool, 'инструмент vfd_catalog зарегистрирован');
assert.equal(tool.s, 'mot');
assert.ok(tool.lazyData && tool.lazyData.script === 'protection-devices-data.js');
assert.ok(panel.tools.includes('vfd_catalog'));
assert.equal(panel.tool.t.length >= 2, true);
assert.equal(panel.summary({}).find(r => r[0] === 'Найдено')[1], 324);
assert.equal(panel.summary({mfr: 'ABB'}).find(r => r[0] === 'Найдено')[1], 48);
assert.equal(panel.summary({mfr: 'bad'})[0][0], 'Ошибка ввода');
assert.equal(panel.summary({powerMin: 10, powerMax: 1})[0][0], 'Ошибка ввода');

/* 2. Фильтры каталога. */
assert.equal(panel.filterItems({}).length, 324);
assert.equal(panel.filterItems({mfr: 'Siemens'}).length, 42);
assert.equal(panel.filterItems({mfr: 'IEK'}).length, 85);
assert.equal(panel.filterItems({volt: '690'}).length, 20);
assert.equal(panel.filterItems({volt: '3~380/400'}).length, 273);
assert.equal(panel.filterItems({volt: '220'}).length, 31);
assert.equal(panel.filterItems({query: 'ATV320'}).length, 19);
assert.equal(panel.filterItems({series: 'ACS580'}).length, 48);
const highCurrent = panel.filterItems({currentMin: 16});
assert.ok(highCurrent.length > 0 && highCurrent.every(r => r.rated_output_current_a >= 16));
const band = panel.filterItems({powerMin: 7.5, powerMax: 9});
assert.ok(band.length > 0 && band.every(r => r.rated_power_kw >= 7.5 && r.rated_power_kw <= 9));
const ie380 = panel.filterItems({mfr: 'IEK', volt: '3~380/400'});
assert.ok(ie380.some(r => r.supply_voltage_v === 380));
const none = panel.filterItems({mfr: 'ABB', volt: '690'});
assert.equal(none.length, 0);

/* 3. Передача параметров в расчёты. */
const abb = panel.filterItems({mfr: 'ABB', query: 'ACS580-01-02A1-4'})[0];
assert.ok(abb && abb.rated_power_kw > 0 && abb.rated_output_current_a > 0 && abb.supply_voltage_v === 400);
assert.deepEqual(panel.prefillFor('vfd_filter_select', abb), {I: abb.rated_output_current_a, Idev: abb.rated_output_current_a});
const reactor = panel.prefillFor('vfdreactor', abb);
assert.equal(reactor.U, 400);
assert.equal(reactor.motorU, 400);
assert.equal(reactor.motorP, abb.rated_power_kw);
assert.equal(reactor.motorI, abb.rated_output_current_a);
assert.deepEqual(panel.prefillFor('vfd', abb), {Pn: abb.rated_power_kw});

/* 4. Аналоги: та же группа напряжения, без исходной строки, с похожими параметрами. */
const analogs = panel.analoguesFor(abb, 10);
assert.ok(analogs.length > 0);
assert.ok(analogs.every(x => x.row !== abb && [380, 400].includes(x.row.supply_voltage_v)));
assert.ok(analogs.every((x, i) => i === 0 || x.similarity <= analogs[i - 1].similarity + 1e-12));
const ie380Row = panel.filterItems({mfr: 'IEK', query: 'L620'})[0];
assert.ok(panel.analoguesFor(ie380Row, 5).every(x => [380, 400].includes(x.row.supply_voltage_v)));

/* 5. Подключение панели. */
const html = read('index.html');
const at = name => html.indexOf('<script src="' + name + '"');
assert.ok(at('vfd-catalog-panel.js') > 0 && at('vfd-catalog-panel.js') < at('core2.js'));
assert.ok(read('core2.js').includes("require('./vfd-catalog-panel.js')"));
assert.ok(read('ui.js').includes('EAVfdCatalogPanel.mount(t)'));
assert.ok(!/https?:\/\//.test(read('vfd-catalog-panel.js')));

/* 6. Отрисовка на минимальном DOM-стенде. */
const stored = new Map();
const fields = {query: 'ACS580', mfr: '', series: '', volt: '', powerMin: '0', powerMax: '0', currentMin: '0'};
class El {
  constructor(tag){ this.tagName = tag; this.style = {}; this.children = []; this._html = ''; }
  set innerHTML(v){ this._html = String(v); }
  get innerHTML(){ return this._html; }
  appendChild(c){ this.children.push(c); return c; }
  addEventListener(){}
  querySelector(){ return null; }
  remove(){}
}
const tableHost = new El('div');
const results = {insertAdjacentHTML(pos, markup) {
  assert.equal(pos, 'afterend');
  assert.match(markup, /vfdCatalogPanel/);
  stored.set('vfdCatalogTable', tableHost);
}};
global.document = {
  head: new El('head'), body: new El('body'), documentElement: new El('html'),
  getElementById(id){ return stored.get(id) || null; },
  createElement(tag){ const el = new El(tag); if (tag === 'style') el.id = 'vfdCatalogStyle'; return el; },
  querySelector(sel){
    if (sel === '#res') return results;
    const m = /\[data-k="([^"]+)"\]/.exec(sel);
    return m ? {value: fields[m[1]] == null ? '' : String(fields[m[1]])} : null;
  },
  querySelectorAll(){ return []; },
  addEventListener(){}
};
panel.mount(panel.tool);
assert.match(tableHost.innerHTML, /<table>/, 'таблица ЧРП построена');
assert.match(tableHost.innerHTML, /ACS580-01/, 'поиск показывает AC580');
assert.match(tableHost.innerHTML, /Показать всё/, 'есть полный список');
assert.match(tableHost.innerHTML, /data-vfd-detail="1"/, 'есть подробности');
assert.match(tableHost.innerHTML, /data-vfd-analog="1"/, 'есть аналоги');
assert.match(tableHost.innerHTML, /data-vfd-open="vfd_filter_select"/, 'есть передача в фильтр');
assert.match(tableHost.innerHTML, /data-vfd-open="vfdreactor"/, 'есть передача в дроссель');
assert.match(tableHost.innerHTML, /colgroup/, 'колонки фиксированы');

console.log('Каталог ЧРП: 324 позиции, фильтры, «Показать всё», аналоги и передача в расчёты — PASS');
