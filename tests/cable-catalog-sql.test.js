'use strict';
// Tauri-путь панели: реестр исполнений приходит компактным снимком из
// встроенной SQLite-базы командой cable_catalog_records, а не из 37 МБ
// JSON-модулей. Проверяем загрузку, сортировку, иерархию категорий, фильтры
// и переход к расчётам на том же контракте полей, что отдаёт Rust.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SRC = path.join(__dirname, '..', 'src');
const read = name => fs.readFileSync(path.join(SRC, name), 'utf8');

const snapshot = {
  schema_version: '2.8.0',
  counts: {products: 2, variants: 3, families: 1, categories: 2},
  categories: [
    {category_id: 'power', parent_id: null, name_ru: 'Силовые кабели и провода'},
    {category_id: 'power_lv', parent_id: 'power', name_ru: 'Силовые НН'}
  ],
  records: [
    {
      vid: 'var_vvg_na_3_2_5_0_66', pid: 'prd_vvg_na', m: 'ВВГ', fam: 'Силовые НН с ПВХ-изоляцией',
      catId: 'power_lv', cat: 'Силовые НН', mat: 'cu', ins: 'pvc', cls: '2',
      cores: 3, sec: 2.5, ukv: 0.66, od: 12.4, mass: 420, r20: 6.9, x: 0.08, k: 115, tmax: 70, display: '3×2.5'
    },
    {
      vid: 'var_vvg_na_1_2_5_0_66', pid: 'prd_vvg_na', m: 'ВВГ', fam: 'Силовые НН с ПВХ-изоляцией',
      catId: 'power_lv', cat: 'Силовые НН', mat: 'cu', ins: 'pvc', cls: '2',
      cores: 1, sec: 2.5, ukv: 0.66, od: 7.2, mass: 180, r20: 6.9, x: 0.09, k: 115, tmax: 70, display: '1×2.5'
    },
    {
      vid: 'var_aab_1_3_2_5', pid: 'prd_aab', m: 'ААБл', fam: 'Силовые НН с бумажной изоляцией',
      catId: 'power_lv', cat: 'Силовые НН', mat: 'al', ins: 'paper', cls: '2',
      cores: 3, sec: 2.5, ukv: 1, od: 14.1, mass: 510, r20: 12.1, x: 0.09, k: 90, tmax: 80, display: '3×2.5'
    }
  ]
};

const invocations = [];
const sandbox = {
  console, Date, JSON, Math, Number, String, Object, Array, Error, TypeError,
  parseFloat, parseInt, isNaN, Intl, Map, Set, Promise, RegExp, Boolean, Symbol,
  __TAURI__: {
    core: {
      invoke: name => {
        invocations.push(name);
        return name === 'cable_catalog_records'
          ? Promise.resolve(JSON.stringify(snapshot))
          : Promise.reject(new Error('неизвестная команда: ' + name));
      }
    }
  },
  document: {
    head: {appendChild() { throw new Error('JSON-модули не должны подключаться в Tauri'); }},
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
vm.runInContext(read('cable-catalog-panel.js'), sandbox, {filename: 'cable-catalog-panel.js'});
const panel = sandbox.EACableCatalogPanel;

(async () => {
  assert.equal(panel.items().length, 0, 'до ответа SQLite реестр пуст');
  assert.equal(panel.summary({})[0][0], 'Каталог загружается', 'во время загрузки сводка сообщает об ожидании');
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepEqual(invocations, ['cable_catalog_records'], 'Tauri-команда запрошена один раз');
  const items = panel.items();
  assert.equal(items.length, 3, 'реестр собран из снимка SQLite');
  assert.deepEqual(items.map(item => item.vid), ['var_aab_1_3_2_5', 'var_vvg_na_1_2_5_0_66', 'var_vvg_na_3_2_5_0_66'],
    'сортировка как в JSON-реестре: марка, сечение, жилы');
  assert.deepEqual(Array.from(items[2].catPath), ['power_lv', 'power'], 'иерархия категорий восстановлена из categories');
  assert.equal(items[0].catPath.includes('power'), true, 'родительская категория находится в цепочке предков');

  const three = panel.filterItems({cores: '3'});
  assert.equal(three.length, 2, 'фильтр по числу жил работает по снимку SQLite');
  assert.equal(panel.filterItems({mat: 'al'}).length, 1, 'фильтр по материалу жилы работает');
  assert.equal(panel.filterItems({query: 'ввг'}).length, 2, 'поиск по марке работает');
  assert.equal(panel.filterItems({query: 'марка-которой-нет'}).length, 0, 'поиск по несуществующей марке ничего не находит');

  const rows = panel.summary({mat: 'cu'});
  assert.ok(rows.some(row => row[0] === 'Исполнений в каталоге'), 'сводка строится после загрузки снимка');
  assert.ok(rows.some(row => row[0] === 'Найдено по фильтру' && row[1] === 2), 'сводка применяет фильтр');
  assert.ok(!rows.some(row => row[0] === 'Каталог загружается'), 'после загрузки состояния ожидания нет');

  const record = items.find(item => item.vid === 'var_vvg_na_3_2_5_0_66');
  const prefill = panel.prefillFor('cableparams', record, 'C');
  assert.equal(prefill.S, 2.5, 'сечение передаётся в расчёт');
  assert.equal(prefill.mat, 'cu', 'материал жилы передаётся в расчёт');
  assert.equal(prefill.X, 0.08, 'реактивное сопротивление передаётся в расчёт');
  assert.ok(panel.prefillFor('cablethermal', record, 'C'), 'коэффициент K и T жилы доступны для термической стойкости');
  assert.ok(panel.prefillFor('cable_gland_select', record, 'C'), 'наружный диаметр доступен для подбора ввода');

  console.log('Кабельный каталог: SQLite-снимок в Tauri — PASS');
})().catch(error => {
  console.error(error);
  process.exit(1);
});
