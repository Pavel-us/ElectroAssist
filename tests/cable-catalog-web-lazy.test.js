'use strict';
// Веб-путь (GitHub Pages, без Tauri): index.html больше не подключает
// cable-catalog-data-core.js статически — панель догружает сначала ядро
// данных, затем типоразмеры, и только после этого собирает реестр.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SRC = path.join(__dirname, '..', 'src');
const read = name => fs.readFileSync(path.join(SRC, name), 'utf8');
const html = read('index.html');
assert.ok(!/<script src="cable-catalog-data-core\.js"/.test(html),
  'ядро данных каталога не подключается статически в index.html');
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

for (const file of ['cable-catalog.js', 'cable-catalog-reference.js', 'cable-catalog-panel.js']) run(file);
const panel = sandbox.EACableCatalogPanel;
assert.equal(panel.items().length, 0, 'без загруженных модулей реестр пуст');
assert.equal(appended.length, 1, 'сначала запрошено ядро данных');
assert.equal(appended[0].src, 'cable-catalog-data-core.js');
assert.equal(appended[0].async, true, 'ядро данных грузится асинхронно');
assert.equal(panel.summary({})[0][0], 'Каталог загружается', 'во время загрузки сводка сообщает об ожидании');

run('cable-catalog-data-core.js');
appended[0].onload();
assert.equal(appended.length, 2, 'после ядра данных запрошены типоразмеры');
assert.equal(appended[1].src, 'cable-catalog-data-variants.js');
assert.equal(appended[1].async, true, 'типоразмеры грузятся асинхронно');
assert.equal(panel.items().length, 0, 'пока типоразмеры не загружены, реестр пуст');

run('cable-catalog-data-variants.js');
appended[1].onload();
assert.equal(panel.items().length, 32230, 'после загрузки обоих модулей реестр собран полностью');
assert.equal(sandbox.EACableCatalog.info().variants, 32230, 'API каталога использует загруженные типоразмеры');

console.log('Веб-загрузка каталога: ядро + типоразмеры по требованию — PASS');
