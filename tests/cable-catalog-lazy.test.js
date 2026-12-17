'use strict';
// Ленивая загрузка типоразмеров кабельного каталога в браузере:
// 5,8 МБ cable-catalog-data-variants.js не должны подключаться тегом <script>
// при старте приложения, а панель обязана догрузить их при первом обращении.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SRC = path.join(__dirname, '..', 'src');
const read = name => fs.readFileSync(path.join(SRC, name), 'utf8');
const html = read('index.html');
assert.ok(!/<script src="cable-catalog-data-variants\.js"/.test(html),
  'типоразмеры каталога не подключаются статически в index.html');

const appended = [];
const sandbox = {
  console, Date, JSON, Math, Number, String, Object, Array, Error, TypeError,
  parseFloat, parseInt, isNaN, Intl, Map, Set, Promise, RegExp, Boolean, Symbol,
  document: {
    head: {appendChild(element) { appended.push(element); return element; }},
    body: {appendChild() {}},
    documentElement: {},
    createElement(tag) { return {tagName: tag, style: {}}; },
    querySelector() { return null; },
    getElementById() { return null; },
    addEventListener() {}
  },
  navigator: {userAgent: 'node'},
  location: {href: 'file:///index.html', search: ''}
};
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
const run = name => vm.runInContext(read(name), sandbox, {filename: name});

for (const file of ['cable-catalog.js', 'cable-catalog-data-core.js', 'cable-catalog-reference.js', 'cable-catalog-panel.js']) {
  run(file);
}
assert.equal(typeof sandbox.module, 'undefined', 'браузерный контекст без module');
const panel = sandbox.EACableCatalogPanel;
assert.ok(panel && typeof panel.items === 'function', 'панель каталога загружена');
assert.equal(panel.items().length, 0, 'без типоразмеров реестр исполнений пуст');
assert.equal(appended.length, 1, 'скрипт типоразмеров запрошен один раз');
assert.equal(appended[0].src, 'cable-catalog-data-variants.js');
assert.equal(appended[0].async, true, 'скрипт типоразмеров грузится асинхронно');
assert.equal(panel.summary({})[0][0], 'Каталог загружается', 'во время загрузки сводка сообщает об ожидании');

run('cable-catalog-data-variants.js');
appended[0].onload();
assert.equal(panel.items().length, 31581, 'после загрузки типоразмеров реестр собран полностью');
assert.equal(panel.items().filter(item => item.m === 'ВВГ-П').length > 0, true, 'исполнения доступны панели');
assert.equal(sandbox.EACableCatalog.info().variants, 31581, 'API каталога использует загруженные типоразмеры');

console.log('Ленивая загрузка типоразмеров кабельного каталога — PASS');
