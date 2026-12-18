'use strict';
/* Каталог периферии ЧРП: 86 тормозных резисторов + 81 строка дросселей/фильтров
 * (201 нормализованная карточка), фильтры, передача в расчёты и панель. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const SRC = path.join(__dirname, '..', 'src');
const read = name => fs.readFileSync(path.join(SRC, name), 'utf8');
require(path.join(SRC, 'protection-devices-data.js'));
const pd = require(path.join(SRC, 'protection-devices.js'));
const panel = require(path.join(SRC, 'vfd-accessories-panel.js'));
const core = require(path.join(SRC, 'core2.js'));
const tool = core.T.find(t => t.id === 'vfd_accessories');
assert.ok(tool && tool.s === 'mot');
assert.ok(tool.lazyData && tool.lazyData.script === 'protection-devices-data.js');
assert.equal(panel.summary({}).find(r => r[0] === 'Найдено')[1], 86);
assert.equal(panel.summary({layer: 'filters'}).find(r => r[0] === 'Найдено')[1], 115);
assert.equal(panel.summary({layer: 'bad'})[0][0], 'Ошибка ввода');
assert.equal(panel.filterItems({}).length, 86);
assert.equal(panel.filterItems({layer: 'filters'}).length, 115);
assert.equal(panel.filterItems({layer: 'brakes', mfr: 'KEB'}).length, 50);
assert.equal(panel.filterItems({layer: 'filters', mfr: 'Schaffner'}).length, 36);
assert.equal(panel.filterItems({layer: 'filters', mfr: 'TDK/EPCOS'}).length, 10);
assert.ok(panel.filterItems({layer: 'brakes', powerMin: 1}).every(x => x.continuous_power_w >= 1000));
assert.ok(panel.filterItems({layer: 'filters', currentMin: 16}).every(x => x.rated_current_a >= 16));
assert.ok(panel.filterItems({layer: 'brakes', kind: 'brake_resistor'}).every(x => x.kind === 'brake_resistor'));
assert.ok(panel.filterItems({layer: 'filters', kind: 'sine_filter'}).every(x => x.kind === 'sine_filter'));
assert.ok(panel.filterItems({query: 'ACS580'}).length === 0);
// Передача параметров
const filter = panel.filterItems({layer: 'filters', kind: 'sine_filter', currentMin: 4})[0];
const fp = panel.prefillFor(filter);
assert.equal(fp.target, 'vfd_filter_select');
assert.equal(fp.values.I, filter.rated_current_a);
const brake = panel.filterItems({layer: 'brakes', kind: 'brake_resistor', resistanceMin: 10})[0];
const bp = panel.prefillFor(brake);
assert.equal(bp.target, 'vfd_brake_resistor_select');
assert.equal(bp.values.Pres, brake.continuous_power_w);
// Подключение
const html = read('index.html');
const at = n => html.indexOf('<script src="' + n + '"');
assert.ok(at('vfd-accessories-panel.js') > 0 && at('vfd-accessories-panel.js') < at('core2.js'));
assert.ok(read('core2.js').includes("require('./vfd-accessories-panel.js')"));
assert.ok(read('ui.js').includes('EAVfdAccessoriesPanel.mount(t)'));
assert.ok(!/https?:\/\//.test(read('vfd-accessories-panel.js')));
// Монтирование на минимальном DOM-стенде
const stored = new Map();
const fields = {layer: 'brakes', query: 'KEB', mfr: '', kind: '', currentMin: '0', powerMin: '0', resistanceMin: '0'};
class El {
  constructor(tag){ this.tagName = tag; this.style = {}; this.children = []; this._html = ''; }
  set innerHTML(v){ this._html = String(v); }
  get innerHTML(){ return this._html; }
  appendChild(c){ this.children.push(c); if (c.id) stored.set(c.id, c); return c; }
  addEventListener(){}
  querySelector(){ return null; }
  setAttribute(){}
  remove(){}
}
const tableHost = new El('div');
const results = {insertAdjacentHTML(pos, markup) { assert.equal(pos, 'afterend'); assert.match(markup, /vfdAccessoriesPanel/); stored.set('vfdAccessoriesTable', tableHost); }};
global.document = {
  head: new El('head'), body: new El('body'), documentElement: new El('html'),
  getElementById(id){ return stored.get(id) || null; },
  createElement(tag){ const e = new El(tag); if (tag === 'style') e.id = 'vfdAccessoriesStyle'; return e; },
  querySelector(sel){
    if (sel === '#res') return results;
    const m = /\[data-k="([^"]+)"\]/.exec(sel);
    return m ? {value: fields[m[1]] == null ? '' : String(fields[m[1]])} : null;
  },
  querySelectorAll(){ return []; }, addEventListener(){}
};
panel.mount(panel.tool);
assert.match(tableHost.innerHTML, /<table>/);
assert.match(tableHost.innerHTML, /KEB/);
assert.match(tableHost.innerHTML, /BR 120/);
assert.match(tableHost.innerHTML, /Показать всё/);
assert.match(tableHost.innerHTML, /data-va-detail="1"/);
assert.match(tableHost.innerHTML, /data-va-open="vfd_brake_resistor_select"/);
assert.match(tableHost.innerHTML, /colgroup/);
console.log('Каталог периферии ЧРП: 167 строк (201 карточка), фильтры, передача в расчёты и панель — PASS');
