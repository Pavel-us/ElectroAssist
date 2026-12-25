'use strict';
// Кабельный каталог как расчётный инструмент: связь данных каталога с
// кабельными расчётами и нормативным движком допустимых токов.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const store = new Map();
global.localStorage = {
  getItem: key => (store.has(key) ? store.get(key) : null),
  setItem: (key, value) => store.set(key, String(value)),
  removeItem: key => store.delete(key)
};
global.window = global;
global.document = {
  createElement: () => ({style: {}}),
  querySelector: () => null,
  getElementById: () => null,
  addEventListener: () => {}
};
for (const file of ['iec-ampacity-db', 'iec-installation-catalog', 'pue-normative-data', 'normative-extra-data', 'normative-extra', 'normative']) {
  require('../src/' + file + '.js');
}
const panel = require('../src/cable-catalog-panel.js');
const { T, vals } = require('../src/core2.js');
const N = global.EANormative;

/* 1. Инструмент зарегистрирован один раз и попадает в раздел кабелей. */
const tools = T.filter(tool => tool.id === 'cable_catalog');
assert.equal(tools.length, 1, 'кабельный каталог зарегистрирован ровно один раз');
assert.equal(tools[0].s, 'cab', 'кабельный каталог относится к разделу кабелей');
const structure = require('../src/catalog-structure.js');
assert.ok(structure.CALCULATION_IDS.includes('cable_catalog'), 'инструмент включён в структуру каталога');
assert.equal(structure.CALCULATION_IDS.filter(id => id === 'cable_catalog').length, 1, 'инструмент указан в структуре один раз');

/* 2. Данные каталога читаются целиком. */
const items = panel.items();
assert.equal(items.length, 32280, 'реестр исполнений собран из всех вариантов каталога');
assert.equal(new Set(items.map(item => item.pid)).size, 1593, 'реестр покрывает все изделия каталога');
assert.ok(items.every(item => typeof item.m === 'string' && item.m), 'у каждого исполнения есть марка');

/* 3. Фильтры: сечение, число жил, материал и вложенные категории. */
const threeCore = panel.filterItems({cores: '3'});
assert.ok(threeCore.length > 0, 'фильтр по числу жил находит исполнения');
assert.ok(threeCore.every(item => item.cores === 3), 'фильтр по числу жил не пропускает другие исполнения');
const fivePlus = panel.filterItems({cores: '5'});
assert.ok(fivePlus.every(item => item.cores >= 5), 'вариант «5 и более» включает многожильные исполнения');
const range = panel.filterItems({secMin: 2.5, secMax: 6});
assert.ok(range.length > 0);
assert.ok(range.every(item => item.sec >= 2.5 && item.sec <= 6), 'диапазон сечения соблюдается на обеих границах');
const lowVoltage = panel.filterItems({cat: 'power'});
assert.ok(lowVoltage.length > 0);
assert.ok(lowVoltage.every(item => item.catPath.includes('power')), 'фильтр по категории учитывает вложенность');
assert.ok(lowVoltage.length > panel.items().filter(item => item.catId === 'power').length,
  'родительская категория включает исполнения подкатегорий');
assert.ok(panel.filterItems({cat: 'power_lv'}).every(item => item.catPath.includes('power_lv')),
  'подкатегория отбирает только свои исполнения');
assert.equal(panel.filterItems({query: 'марка-которой-нет'}).length, 0, 'поиск по несуществующей марке ничего не находит');
const vvg = panel.filterItems({query: 'ввг'});
assert.ok(vvg.length > 0 && vvg.every(item => /ввг/i.test(item.m)), 'поиск по марке возвращает только совпадения');

/* 4. Допустимый ток берётся из нормативного движка, а не из каталога. */
const record = items.find(item => item.m === 'ВВГ-П' && item.cores === 3 && item.sec === 2.5 && item.ins === 'pvc');
assert.ok(record, 'исполнение 3×2,5 ВВГ-П с ПВХ-изоляцией найдено');
const context = panel.contextFor(record, 'C');
assert.equal(panel.izFor(record, 'C').value, 24, 'метод C: 24 А по таблице B.52.4');
assert.equal(panel.izFor(record, 'B2').value, 20, 'метод B2: 20 А по таблице B.52.4');
assert.equal(panel.izFor(record, 'D1').value, 24, 'метод D1: 24 А по таблице B.52.4');
const direct = N.ampacityTable('cu', context);
assert.equal(panel.izFor(record, 'C').value, direct[String(record.sec)],
  'значение совпадает с прямым вызовом нормативного движка');
assert.equal(panel.izFor(record, 'C').origin, 'iec-table', 'источник значения — таблица IEC');

/* 5. Неподдерживаемые сочетания дают прочерк, а не ноль и не подмену. */
for (const method of ['F', 'G']) {
  assert.equal(panel.izFor(record, method).value, null, 'метод ' + method + ' не подменяется ближайшим');
}
const single = items.find(item => item.cores === 1 && item.ins === 'pvc' && item.mat === 'cu');
assert.ok(single);
assert.equal(panel.izFor(single, 'C').value, null, 'одножильный кабель не получает ток многожильной таблицы');
for (const insulation of ['paper', 'ptfe', 'silicone', 'tpe', 'pe', 'pp']) {
  const item = items.find(entry => entry.ins === insulation && entry.mat === 'cu' && entry.cores >= 2);
  if (!item) continue;
  assert.equal(panel.izFor(item, 'C').value, null,
    'изоляция ' + insulation + ' не подменяется изоляцией с другой рабочей температурой');
}
assert.equal(panel.izFor(record, 'pue-air').value, null, 'в профиле IEC метод ПУЭ не подставляется');

/* 6. Профиль ПУЭ: свои методы, без подмены методом IEC. */
N.save({profile: 'pue'});
try {
  assert.equal(N.state.profile, 'pue');
  assert.equal(panel.izFor(record, '').value, 25, 'пустое поле означает воздух по ПУЭ');
  assert.equal(panel.izFor(record, 'pue-air').origin, 'pue-table', 'источник значения — таблица ПУЭ');
  assert.equal(panel.izFor(record, 'C').value, null, 'метод IEC не выдаёт себя за метод ПУЭ');
  assert.equal(panel.izFor(record, 'pue-ground').value, 38, 'земля по ПУЭ считается отдельно');
  assert.ok(panel.summary({method: 'C'}).some(row => row[0] === 'Ошибка ввода'),
    'чужой для профиля способ прокладки отклоняется с пояснением');
} finally {
  N.save({profile: 'iec'});
}
assert.equal(N.state.profile, 'iec');

/* 7. Подстановка в расчёты: поля существуют, значения принимаются расчётом. */
const prefillTools = panel.prefillTools;
assert.ok(prefillTools.length >= 8, 'каталог передаёт данные в кабельные расчёты');
for (const id of prefillTools) {
  const tool = T.find(entry => entry.id === id);
  assert.ok(tool, 'расчёт ' + id + ' существует в реестре');
  const keys = new Set(tool.f.map(field => field[0]));
  const values = panel.prefillFor(id, record, 'C');
  assert.ok(values, 'исполнение 3×2,5 передаётся в расчёт ' + id);
  for (const key of Object.keys(values)) {
    assert.ok(keys.has(key), id + ' принимает поле ' + key);
  }
  const rows = tool.fn(vals(tool, values));
  assert.ok(Array.isArray(rows) && rows.length, id + ': расчёт вернул результат');
  /* Строка «bad» — это законный отрицательный результат проверки (например,
   * термическая стойкость не выполняется). Отклоняются только ошибки ввода. */
  assert.ok(!rows.some(row => row[0] === 'Ошибка ввода'), id + ': подставленные значения не вызывают ошибку ввода');
}

/* 8. Кнопка не показывается, если расчёт не может принять исполнение. */
const bimetal = items.find(item => item.mat === 'bimetal');
assert.ok(bimetal, 'в каталоге есть биметаллическое исполнение');
assert.equal(panel.prefillFor('cableparams', bimetal, 'C'), null, 'биметалл не подставляется как медь или алюминий');
const optic = items.find(item => item.catId === 'optical_outdoor');
assert.ok(optic, 'в каталоге есть оптическое исполнение');
assert.equal(panel.prefillFor('cablethermal', optic, 'C'), null, 'оптический кабель не подставляется в электрический расчёт');

/* 9. Разметка панели: монтируется только под своим инструментом и читает
 *    значения фильтров из полей формы расчёта. */
const registry = new Map();
const formValues = {};
function registerAll(html) {
  for (const match of String(html).matchAll(/id="([^"]+)"/g)) {
    if (!registry.has(match[1])) registry.set(match[1], makeEl('div', match[1]));
  }
}
function makeEl(tag, id) {
  return {
    tagName: tag, id: id || '', className: '', innerHTML: '', hidden: false, style: {}, open: false,
    children: [],
    insertAdjacentHTML(position, html) { this.innerHTML += html; registerAll(html); },
    appendChild(element) { this.children.push(element); if (element.id) registry.set(element.id, element); },
    remove() { if (this.id) registry.delete(this.id); },
    querySelector() { return null; },
    setAttribute() {},
    addEventListener() {},
    showModal() { this.open = true; },
    close() { this.open = false; }
  };
}
const resultsHost = makeEl('div', 'res');
const documentStub = {
  head: makeEl('head'),
  body: makeEl('body'),
  createElement: tag => makeEl(tag),
  getElementById: id => registry.get(id) || null,
  querySelector: selector => {
    if (selector === '#res') return resultsHost;
    const field = /\[data-k="([^"]+)"\]/.exec(selector);
    if (field) return Object.prototype.hasOwnProperty.call(formValues, field[1]) ? {value: formValues[field[1]]} : null;
    return null;
  },
  addEventListener: () => {}
};
global.document = documentStub;

panel.mount({id: 'motor_catalog'});
assert.equal(registry.has('cableCatalogPanel'), false, 'панель не монтируется под другим инструментом');
formValues.query = 'ввг';
panel.mount({id: 'cable_catalog'});
const panelHost = registry.get('cableCatalogPanel');
const tableHost = registry.get('cableCatalogTable');
assert.ok(panelHost, 'панель каталога вставлена в страницу');
assert.ok(tableHost, 'контейнер таблицы каталога создан');
assert.match(tableHost.innerHTML, /<table>/, 'таблица каталога построена');
assert.match(tableHost.innerHTML, /Марка/, 'шапка таблицы содержит марку');
assert.match(tableHost.innerHTML, /ВВГ/, 'в таблицу попадают исполнения каталога');
assert.match(tableHost.innerHTML, /data-cc-open="cableparams"/, 'строка предлагает передачу данных в расчёт');
assert.match(tableHost.innerHTML, /Показать всё/, 'есть переход к полному списку');

const filtered = tableHost.innerHTML;
assert.match(filtered, /Найдено: \d+/, 'панель показывает число найденных исполнений');
assert.ok(!/ААБл/.test(filtered), 'фильтр из поля формы скрывает несовпадающие марки');
formValues.query = '';
formValues.mat = 'al';
panel.mount({id: 'cable_catalog'});
assert.ok(!/ВВГ-П/.test(registry.get('cableCatalogTable').innerHTML), 'фильтр по материалу действует и в панели');
formValues.mat = '';

/* 10. Порядок загрузки: панель подключается до защитных обёрток core2.js. */
const src = path.join(__dirname, '..', 'src');
const html = fs.readFileSync(path.join(src, 'index.html'), 'utf8');
const at = name => html.indexOf('<script src="' + name + '"');
assert.ok(at('cable-catalog-panel.js') > 0, 'панель каталога подключена в index.html');
assert.ok(at('cable-catalog-panel.js') < at('core2.js'), 'панель подключена до core2.js');
const core2 = fs.readFileSync(path.join(src, 'core2.js'), 'utf8');
assert.ok(core2.includes("require('./cable-catalog-panel.js')"), 'core2.js подключает панель каталога');
const ui = fs.readFileSync(path.join(src, 'ui.js'), 'utf8');
assert.ok(ui.includes('EACableCatalogPanel.mount(t)'), 'панель монтируется при открытии расчёта');
const panelSource = fs.readFileSync(path.join(src, 'cable-catalog-panel.js'), 'utf8');
assert.ok(!/https?:\/\//.test(panelSource), 'модуль панели не содержит внешних ссылок');

console.log('Кабельный каталог: фильтры, подстановка в расчёты и допустимый ток из нормативного движка — PASS');

// mobile-layout-check: мобильные карточки кабелей без наездов
const srcPanel = require('node:fs').readFileSync(require('node:path').join(__dirname,'..','src','cable-catalog-panel.js'),'utf8');
assert.ok(srcPanel.includes('.cc-card-grid{grid-template-columns:minmax(0,1fr)'), 'мобильные карточки кабелей без наездов');
