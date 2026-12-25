'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const clickHandlers = [];
const inputHandlers = [];
const document = {
  head: { appendChild() {} },
  createElement() { return { textContent: '' }; },
  addEventListener(type, handler) {
    if (type === 'click') clickHandlers.push(handler);
    if (type === 'input') inputHandlers.push(handler);
  }
};
const window = {};
const context = {
  window, document, console,
  Event: class { constructor(type, init) { this.type = type; this.bubbles = !!(init && init.bubbles); } }
};
vm.runInNewContext(
  fs.readFileSync(path.join(__dirname, '../src/demand-factor-reference.js'), 'utf8'),
  context
);
const R = window.EADemandFactorReference;
assert.ok(R, 'demand factor reference API must be registered');
assert.equal(typeof R.panel, 'function');
assert.equal(typeof R.apply, 'function');

// --- Структура базы -----------------------------------------------------
assert.ok(Array.isArray(R.groups));
assert.equal(R.groups.length, 16, 'base must keep 16 industry categories');
const allRows = R.groups.flatMap(category => category.groups.flatMap(group => group.rows));
assert.equal(allRows.length, 171, 'base must keep all 171 positions');
const titles = R.groups.map(category => category.title);
for (const expected of ['Жилой сектор', 'Промышленность', 'ЦОД и Телекоммуникации', 'ВИЭ, СНЭЭ и ДГУ (Дизель-генераторы)', 'Слаботочные системы и АСУ ТП']) {
  assert.ok(titles.includes(expected), `missing category: ${expected}`);
}
for (const category of R.groups) {
  assert.ok(category.title, 'category must have a title');
  assert.ok(category.groups.length > 0, `category ${category.title} must have subgroups`);
  for (const group of category.groups) {
    assert.ok(group.title, 'subgroup must have a title');
    assert.ok(group.rows.length > 0, `subgroup ${group.title} must have rows`);
  }
}

// --- Значения -----------------------------------------------------------
for (const row of allRows) {
  assert.ok(row.name && row.name.trim(), 'row must have a name');
  assert.ok(Number.isFinite(row.avg) && row.avg > 0 && row.avg <= 1.5, `${row.name}: invalid average Ks`);
  assert.ok(row.min === null || Number.isFinite(row.min), `${row.name}: invalid min`);
  assert.ok(row.max === null || Number.isFinite(row.max), `${row.name}: invalid max`);
  if (row.min !== null && row.min > 0) assert.ok(row.min <= row.avg + 1e-9, `${row.name}: min > average`);
  if (row.max !== null) assert.ok(row.avg <= row.max + 1e-9, `${row.name}: average > max`);
  if (row.cos !== null && row.cos !== undefined && row.cos !== '') {
    assert.ok(Number(row.cos) > 0 && Number(row.cos) <= 1, `${row.name}: invalid cosφ`);
  }
  assert.equal(typeof row.note, 'string');
  assert.equal(typeof row.src, 'string');
}

// Пожарные нагрузки: нулевой Кс нормального режима заменён на 1,0 с оговоркой.
const fire = allRows.find(row => row.name.includes('Пожарные насосы'));
assert.ok(fire, 'fire pumps must be present');
assert.equal(fire.avg, 1);
assert.match(fire.note, /нормальном режиме не учитывается/);

// --- Панель -------------------------------------------------------------
const html = R.panel();
assert.ok(html.includes('Справочник Кс: 171 позиций в 16 категориях'), 'panel must show the size of the base');
assert.ok(html.includes('id="ksFilter"'), 'panel must have a search field');
assert.ok(html.includes('data-ks-insert="0.8"'), 'cottage 14 kW value must be insertable');
assert.ok(html.includes('data-ks-insert="0.15"') && html.includes('data-ks-insert="0.25"'), 'office socket range must be insertable');
assert.ok(html.includes('Розеточная сеть офисов'), 'office socket row must be present');
assert.ok(html.includes('СП 256'), 'source column must be present');
assert.ok(html.includes('ks-pick-name'), 'row name must insert the average value');
assert.ok(html.includes('Одиночный приёмник на линии'), 'notes must explain single-receiver Ks');
assert.equal(clickHandlers.length, 1, 'panel must listen for value clicks');
assert.equal(inputHandlers.length, 1, 'panel must listen for the search field');

// --- Подстановка в активную строку --------------------------------------
let dispatched = null;
const input = {
  value: '',
  dispatchEvent(event) { dispatched = event.type; }
};
const notice = { textContent: '', className: '' };
const row = {
  dataset: { lineNumber: '3' },
  querySelector(selector) { return selector.includes('Ks') ? input : null; }
};
const panelElement = {
  querySelector(selector) {
    if (selector.includes('data-phase-line')) return row;
    if (selector === '#ksInsertNotice') return notice;
    return null;
  }
};
document.getElementById = id => id === 'panel' ? panelElement : null;
const button = {
  getAttribute(name) {
    return {
      'data-ks-insert': '0.65',
      'data-ks-display': '0,65',
      'data-ks-label': 'Коттедж 15–30 кВт',
      'data-ks-kind': 'среднее'
    }[name] || null;
  }
};
assert.equal(R.apply(button), true);
assert.equal(input.value, '0,65');
assert.equal(dispatched, 'input');
assert.match(notice.textContent, /Коттедж 15–30 кВт/);
assert.match(notice.textContent, /Кс = 0,65/);
assert.equal(notice.className, 'row ok');

// Без строки таблицы подстановка не выполняется.
panelElement.querySelector = selector => selector === '#ksInsertNotice' ? notice : null;
assert.equal(R.apply(button), false);
assert.match(notice.textContent, /добавьте хотя бы одну/);

console.log(`Справочник Кс: ${R.groups.length} категорий, ${allRows.length} позиций, подстановка в строку — PASS`);
