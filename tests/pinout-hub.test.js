'use strict';
/* Единый справочник распиновок: выбор раздела, схемы и текстовые интерфейсы. */
const assert = require('node:assert/strict');

require('../src/pinout-data.js');
globalThis.EAPinoutSvg = require('../src/pinout-svg.js');
const H = require('../src/pinout-hub.js');
const data = globalThis.EAPinoutData.pinouts;
const byId = id => data.find(x => x.id === id);
const fold = v => String(v == null ? '' : v).toLowerCase().replace(/ё/g, 'е').replace(/,/g, '.').replace(/[-_/]+/g, '').replace(/\s+/g, ' ').trim();

const entry = H.entry();
assert.equal(entry.id, 'pinout');
assert.match(entry.t, /Распиновки разъёмов и интерфейсов/);
assert.match(entry.t, /RJ45/);
assert.match(entry.t, /RS-232\/485/);
assert.match(entry.t, /3,5 мм/);
assert.match(entry.b, /class="pinout-hub-lead"/, 'hub has an explanatory lead');
assert.match(entry.b, /<select id="pinoutSelect"/, 'hub has a selector');
assert.match(entry.b, /<div id="pinoutView"/, 'hub has a view container');
assert.match(entry.b, />RJ45 8P8C — T568B</, 'default view is rendered without JS');
assert.ok(!/NaN|undefined|Infinity|https?:\/\//.test(entry.b), 'hub HTML is clean and offline');

const options = [...entry.b.matchAll(/<option value="([^"]+)"/g)].map(m => m[1]);
assert.equal(options.length, data.length + 6, 'all connector entries plus six text sections are selectable');
for (const x of data) assert.ok(options.includes(x.id), `option for ${x.id}`);
for (const id of ['usb-c-micro', 'rs485', 'uart-i2c-spi', 'swd-jtag', 'jack35', 'rj50-apps']) assert.ok(options.includes(id), `option for text section ${id}`);
assert.equal(new Set(options).size, options.length, 'option ids are unique');
assert.ok((entry.b.match(/<optgroup /g) || []).length >= 6, 'options are grouped');
assert.ok(entry.b.indexOf('Ethernet и витая пара') < entry.b.indexOf('USB и питание'), 'groups keep logical order');
assert.ok(!/data-r="rj45-t568b"/.test(entry.b), 'hub does not duplicate old individual reference cards');

/* Search keywords for the catalog cover both old and new names. */
for (const term of ['распиновка', 'rj45', 'rj11', 'rj12', 'rj14', 'rj25', 'rj45s', 'rj48', 'rj61', 't568a', 't568b', 'витая пара', 'usb', 'usb-c', 'rs-232', 'rs-485', 'uart', 'i2c', 'i²c', 'spi', 'swd', 'jtag', '3,5', '3.5', 'jack', 'trrs', 'hdmi', 'sata', 'm12', 'xlr', 'dmx', 'rpi', 'obd']) {
  assert.ok(entry.y.includes(fold(term)), `hub search keywords include ${term}`);
}

/* Every selectable view renders cleanly. */
for (const id of options) {
  const html = H.render(id);
  assert.match(html, /^<div class="pinout-view-card"/, `${id}: view wrapper`);
  assert.ok(!/NaN|undefined|Infinity|https?:\/\//.test(html), `${id}: clean view HTML`);
  if (byId(id)) assert.match(html, /class="ea-pinout"/, `${id}: illustrated connector includes SVG`);
  else assert.match(html, /<table>/, `${id}: text section includes a table`);
}
assert.ok(H.render('device-in-english').includes('RJ45 8P8C — T568B'), 'unknown id falls back to the first view');
assert.match(H.render('hdmi-a'), /Вид на сопрягаемую сторону/, 'HDMI description is localized');
assert.match(H.render('xlr3-audio'), /phantom power/i, 'XLR phantom power warning is shown');
assert.match(H.render('rpi-40pin'), /Никогда не подавайте 5 В на GPIO/, 'Raspberry Pi warning is shown');
assert.match(H.render('db9-rs232-dte'), /Нуль-модем/, 'DB9 includes null-modem note');
assert.match(H.render('rs485'), /120 Ом/, 'RS-485 section includes termination');
assert.match(H.render('usb-c-micro'), /5,1 кОм/, 'USB-C section includes CC pull-down');
assert.match(H.render('uart-i2c-spi'), /MOSI/, 'UART/I2C/SPI section includes SPI lines');
assert.match(H.render('swd-jtag'), /Cortex Debug 10-pin/, 'SWD/JTAG section includes debug header');
assert.match(H.render('jack35'), /TRRS CTIA/, '3.5 mm section includes CTIA/OMTP');
assert.match(H.render('rj50-10p10c'), /Единой распиновки RJ50 нет/, 'RJ50 explains vendor-specific pinout');
assert.match(H.render('rj50-10p10c'), /RJ48C — отдельный стандарт 8P8C/, 'RJ50 distinguishes RJ48C');
assert.match(H.render('rj50-apps'), /Moxa \/ Korenix/, 'RJ50 application notes mention Moxa/Korenix');
assert.match(H.render('rj50-apps'), /УПС/, 'RJ50 application notes mention UPS');
assert.match(H.render('rj50-apps'), /Консольный порт/, 'RJ50 application notes mention console port');

/* Query-driven selection: catalog search opens the matching pinout. */
const picks = [
  ['', 'rj45-t568b'], ['распиновка', 'rj45-t568b'], ['rj45', 'rj45-t568b'], ['t568a', 'rj45-t568a'],
  ['rj12', 'rj12-6p6c'], ['rj45s', 'rj45s-keyed'], ['rs-485', 'rs485'], ['RS485', 'rs485'],
  ['3.5', 'jack35'], ['3,5 мм', 'jack35'], ['usb-c', 'usb-c-micro'], ['micro-usb', 'usb-c-micro'],
  ['swd', 'swd-jtag'], ['jtag', 'swd-jtag'], ['uart', 'uart-i2c-spi'], ['i2c', 'uart-i2c-spi'],
  ['spi', 'uart-i2c-spi'], ['hdmi', 'hdmi-a'], ['can-h', 'obd2-j1962'], ['rpi gpio', 'rpi-40pin'],
  ['rj50', 'rj50-10p10c'], ['10p10c', 'rj50-10p10c'], ['mod 10', 'rj50-10p10c'], ['mod10', 'rj50-10p10c'],
  ['moxa', 'rj50-apps'], ['korenix', 'rj50-apps'], ['упс', 'rj50-apps'], ['консоль', 'rj50-apps']
];
for (const [q, expected] of picks) assert.equal(H.pick(q), expected, `pick(${JSON.stringify(q)})`);
assert.equal(H.pick('совершенно неизвестный запрос'), 'rj45-t568b', 'unknown query uses default');
assert.equal(H.pick('', 'rs485'), 'rs485', 'explicit fallback is respected');

/* Mount updates the view when selector changes; before JS the default is in HTML. */
{
  const listeners = {};
  const select = {value: '', addEventListener(type, fn) { listeners[type] = fn; }};
  const view = {innerHTML: ''};
  const panel = {querySelector(sel) { return sel === '#pinoutSelect' ? select : sel === '#pinoutView' ? view : null; }};
  const initial = H.mount(panel, 'rs-485');
  assert.equal(initial, 'rs485');
  assert.equal(select.value, 'rs485');
  assert.match(view.innerHTML, /RS-485 — дифференциальная линия/);
  assert.match(view.innerHTML, /Терминатор/);
  select.value = 'rj12-6p6c';
  listeners.change();
  assert.match(view.innerHTML, /RJ12 — 6P6C/);
  assert.match(view.innerHTML, /class="ea-pinout"/);
  select.value = 'swd-jtag';
  listeners.change();
  assert.match(view.innerHTML, /Cortex Debug 10-pin/);
  assert.match(view.innerHTML, /SWDIO \/ TMS/);
  assert.equal(H.mount(null, 'rj12'), '');
  assert.equal(H.mount({querySelector() { return null; }}, 'rj12'), '');
}

console.log(`Единый справочник распиновок: выбор, ${data.length} позиций, 6 текстовых разделов и автоподбор — PASS`);
