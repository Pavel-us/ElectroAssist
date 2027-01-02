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

/* 11. Число нагруженных жил из расчёта и кнопка «Рассчитать» из блока
 *     «Близкие типоразмеры»: совместимость, ограничения и перенос данных. */
const wireTool = T.find(tool => tool.id === 'cablebywire');
const sizingTool = T.find(tool => tool.id === 'cable_sizing_full');
assert.ok(wireTool && sizingTool, 'целевые расчёты этапа 1 существуют');
assert.equal(panel.izFor(record, 'C').value, 24, 'без числа нагруженных жил сохраняется прежняя графа 3');
assert.equal(panel.izFor(record, 'C', 3).value, 24, 'явно заданные 3 нагруженных жилы дают 24 А');
assert.equal(panel.izFor(record, 'C', 2).value, 27, '2 нагруженных жилы дают ток графы 2');
assert.match(panel.izFor(record, 'C', 2).label, /2 нагруженных проводника/);
assert.match(panel.izFor(record, 'C', 3).label, /3 нагруженных проводника/);
const twoCore = items.find(item => item.cores === 2 && item.sec === 2.5 && item.ins === 'pvc' && item.mat === 'cu');
assert.ok(twoCore, 'в каталоге есть двухжильное исполнение 2×2,5');
assert.equal(panel.izFor(twoCore, 'C', 3).value, null, 'двухжильный кабель не получает ток графы трёх нагруженных жил');
assert.equal(panel.izFor(twoCore, 'C', 2).value, 27, 'двухжильный кабель получает ток графы двух жил');
N.save({profile: 'pue'});
try {
  assert.equal(panel.contextFor(record, 'pue-air', 2).loadedConductors, 2);
  assert.match(panel.izFor(record, 'pue-air', 2).label, /двухжильный/);
  assert.match(panel.izFor(record, 'pue-air', 3).label, /трёхжильный/);
} finally {
  N.save({profile: 'iec'});
}

const wire3 = vals(wireTool, {ph: 3});
const wire1 = vals(wireTool, {ph: 1});
const wireDc = vals(wireTool, {ph: 0});
const wireAction3 = panel.cableActionFor('cablebywire', record, wire3);
assert.equal(wireAction3.ok, true, 'трёхжильный кабель подходит для трёхфазной сети');
assert.deepEqual(Object.keys(wireAction3.prefill).sort(), ['S', 'insul', 'mat', 'xkm']);
assert.deepEqual(wireAction3.prefill, {S: 2.5, mat: 'cu', insul: 'pvc', xkm: record.x});
assert.equal(wireAction3.required, 3);
const wireAction2 = panel.cableActionFor('cablebywire', twoCore, wire3);
assert.equal(wireAction2.ok, false, 'двухжильный кабель не подходит для трёх нагруженных жил');
assert.match(wireAction2.reason, /меньше требуемых нагруженных жил/);
assert.equal(panel.cableActionFor('cablebywire', twoCore, wire1).ok, true, 'для однофазной сети двух жил достаточно');
assert.equal(panel.cableActionFor('cablebywire', twoCore, wireDc).ok, true, 'для DC двух жил достаточно');
const wireThreeForOne = panel.cableActionFor('cablebywire', record, wire1);
assert.equal(wireThreeForOne.ok, true, 'лишние жилы допустимы как PE/резерв');
assert.equal(wireThreeForOne.notes.length, 1);
assert.match(wireThreeForOne.notes[0], /PE\/резервом/);
const wireLarge = panel.cableActionFor('cablebywire', Object.assign({}, record, {sec: 120}), wire3);
assert.equal(wireLarge.ok, false, 'сечение вне списка расчёта не подставляется');
assert.match(wireLarge.reason, /отсутствует в списке сечений/);
assert.equal(panel.cableActionFor('cablebywire', Object.assign({}, record, {x: null}), wire3).ok, false, 'без X исполнение не подставляется');
const wireLshz = panel.cableActionFor('cablebywire', Object.assign({}, record, {ins: 'lshz'}), wire3);
assert.equal(wireLshz.ok, true, 'lshz передаётся как ПВХ');
assert.equal(wireLshz.prefill.insul, 'pvc');
assert.ok(wireLshz.limitations.some(text => /lshz/.test(text)), 'подмена lshz на pvc указана явно');
assert.equal(panel.cableActionFor('cablebywire', Object.assign({}, record, {ins: 'rubber'}), wire3).ok, false, 'резиновая изоляция не подменяется');
assert.equal(panel.cableActionFor('cablebywire', Object.assign({}, record, {mat: 'bimetal'}), wire3).ok, false, 'биметалл не подменяется медью');
assert.equal(panel.cableActionFor('cablebywire', Object.assign({}, record, {cores: null}), wire3).ok, false, 'без числа жил исполнение не подставляется');
assert.equal(panel.cableActionFor('cablebywire', record, Object.assign({}, wire3, {ph: 2})).ok, false, 'неизвестная сеть не подставляется');

const sizing3 = vals(sizingTool, {ph: '3', currentType: 'ac', loaded: 3, cores: 4, insulation: 'PVC', install: 'air', U: 400, L: 40, du: 3, cos: 0.9, ambientC: 27, group: 2});
const sizingAction = panel.cableActionFor('cable_sizing_full', record, sizing3);
assert.equal(sizingAction.ok, true, 'комплексный подбор переносит совместимое исполнение в cablebywire');
assert.equal(sizingAction.target, 'cablebywire');
assert.deepEqual(sizingAction.prefill, {
  S: 2.5, mat: 'cu', insul: 'pvc', xkm: record.x,
  U: 400, ph: 3, L: 40, du: 3, cos: 0.9, temp: 27, group: 2, install: 'air'
});
assert.ok(sizingAction.transferred.includes('S') && sizingAction.transferred.includes('install'));
assert.ok(sizingAction.limitations.some(text => /ток КЗ/.test(text) && /термическая стойкость/.test(text)), 'ограничения переноса I/КЗ/термостойкости указаны');
assert.ok(sizingAction.attention.includes('xkm'), 'X из каталога требует подтверждения');
const wireRows = wireTool.fn(vals(wireTool, sizingAction.prefill));
assert.ok(Array.isArray(wireRows) && wireRows.length && !wireRows.some(row => row[0] === 'Ошибка ввода'), 'переносимые поля принимаются целевым расчётом');

assert.equal(panel.cableActionFor('cable_sizing_full', record, Object.assign({}, sizing3, {loaded: 4})).ok, false, '4 нагруженных жилы блокируют перенос');
assert.match(panel.cableActionFor('cable_sizing_full', record, Object.assign({}, sizing3, {loaded: 4})).reason, /4 нагруженных/);
assert.equal(panel.cableActionFor('cable_sizing_full', record, Object.assign({}, sizing3, {loaded: 2})).ok, false, 'несовпадение loaded и сети блокирует перенос');
const sizingDc = panel.cableActionFor('cable_sizing_full', record, Object.assign({}, sizing3, {ph: '1', currentType: 'dc', loaded: 2}));
assert.equal(sizingDc.ok, true, 'однофазный DC переносится как ph=0');
assert.equal(sizingDc.prefill.ph, 0);
assert.equal(sizingDc.required, 2);
const sizingAc = panel.cableActionFor('cable_sizing_full', record, Object.assign({}, sizing3, {ph: '1', currentType: 'ac', loaded: 2}));
assert.equal(sizingAc.ok, true, 'однофазный AC переносится как ph=1');
assert.equal(sizingAc.prefill.ph, 1);
assert.equal(panel.cableActionFor('cable_sizing_full', twoCore, sizing3).ok, false, '2-жильное исполнение не подходит для трёх нагруженных жил');
assert.equal(panel.cableActionFor('cable_sizing_full', Object.assign({}, record, {sec: 120}), sizing3).ok, false, 'сечение вне списка блокирует перенос');
assert.equal(panel.cableActionFor('cable_sizing_full', record, Object.assign({}, sizing3, {install: ''})).ok, true, 'скрытый install определяется по методу исходного расчёта');
const derivedInstall = panel.cableActionFor('cable_sizing_full', record, Object.assign({}, sizing3, {install: '', method: 'B2'}));
assert.equal(derivedInstall.prefill.install, 'pipe');
assert.ok(derivedInstall.limitations.some(text => /B2/.test(text)) && derivedInstall.attention.includes('install'), 'производный способ прокладки показан явно');
assert.equal(panel.cableActionFor('cable_sizing_full', record, Object.assign({}, sizing3, {parallel: 2})).ok, false, 'параллельные проводники не переносятся молча');
const estimateSizing = panel.cableActionFor('cable_sizing_full', record, Object.assign({}, sizing3, {calcMode: 'estimate'}));
assert.equal(estimateSizing.ok, true, 'в оценочном режиме перенос доступен');
assert.ok(estimateSizing.limitations.some(text => /оценочный режим/i.test(text)), 'оценочный режим отмечен в ограничениях переноса');

/* Каталожная кнопка cablebywire не показывается для несовместимых исполнений. */
assert.ok(panel.prefillFor('cablebywire', record, 'C'), 'совместимое исполнение передаётся в cablebywire из каталога');
assert.equal(panel.prefillFor('cablebywire', Object.assign({}, record, {sec: 120}), 'C'), null, 'сечение вне списка не передаётся из каталога');
assert.equal(panel.prefillFor('cablebywire', Object.assign({}, record, {cores: 1}), 'C'), null, 'одножильное исполнение не передаётся в двухжильный расчёт по умолчанию');
assert.equal(panel.prefillFor('cablebywire', Object.assign({}, record, {ins: 'rubber'}), 'C'), null, 'неподдерживаемая изоляция не передаётся из каталога');
assert.ok(panel.prefillFor('cablebywire', Object.assign({}, record, {ins: 'lshz'}), 'C'), 'lshz передаётся как ПВХ');

/* 12. Этап 2: остальные кабельные расчёты из «Близких типоразмеров». */
const dropTool = T.find(tool => tool.id === 'cablebydrop');
const lengthTool = T.find(tool => tool.id === 'cablelength');
const quickTool = T.find(tool => tool.id === 'quick');
const multiTool = T.find(tool => tool.id === 'cablemulti');
const breakerTool = T.find(tool => tool.id === 'cablebybreaker');
assert.ok(dropTool && lengthTool && quickTool && multiTool && breakerTool, 'расчёты этапа 2 существуют');
for (const id of panel.cableActionTools) assert.ok(CABLE_ACTION_TOOLS_CHECK(id), 'действие поддерживает ' + id);
function CABLE_ACTION_TOOLS_CHECK(id) { return ['quick', 'cable_sizing_full', 'cablemulti', 'cablebybreaker', 'cablebywire', 'cablebydrop', 'cablelength', 'cableparams', 'cable_protect', 'cablethermal', 'instrument_cable_check', 'loop_voltage_budget', 'wireRls', 'wirelengthr', 'wiresectionr', 'conduitfill', 'cable_gland_select', 'vl_min_section_pue', 'cable_ampacity_correct', 'cablesc', 'network_sc', 'cable_max_length_ik', 'distributed', 'open', 'trafo', 'trafoinrush', 'trafo_perf', 'transformer_parallel_compat', 'vfd', 'vfdreactor', 'vfd_filter_select', 'vfd_brake_resistor_select', 'motor', 'motor_select', 'motor_current_power', 'motor_starter_select', 'thermal_relay_select', 'motor_mpcb_select', 'motor_star_delta_check', 'motor_coordination_check', 'motor_fuse_select'].includes(id); }

const drop3 = vals(dropTool, {ph: 3});
const dropAction = panel.cableActionFor('cablebydrop', record, drop3);
assert.equal(dropAction.ok, true);
assert.equal(dropAction.local, true, 'cablebydrop подставляет исполнение локально');
assert.deepEqual(dropAction.prefill, {S: 2.5, mat: 'cu', insul: 'pvc', xkm: record.x});
assert.equal(panel.cableActionFor('cablebydrop', twoCore, drop3).ok, false, 'cablebydrop: 2 жилы не подходят для трёхфазной сети');
assert.equal(panel.cableActionFor('cablebydrop', Object.assign({}, record, {ins: 'rubber'}), drop3).ok, false, 'cablebydrop: резиновая изоляция не подменяется');
assert.equal(panel.cableActionFor('cablebydrop', Object.assign({}, record, {x: null}), drop3).ok, false, 'cablebydrop: без X не подставляется');
assert.equal(panel.cableActionFor('cablebydrop', Object.assign({}, record, {sec: 120}), drop3).ok, true, 'cablebydrop принимает сечение вне списка cablebywire: поле S не ограничено списком');
const dropEstimate = panel.cableActionFor('cablebydrop', record, Object.assign({}, drop3, {calcMode: 'estimate'}));
assert.ok(dropEstimate.ok && dropEstimate.limitations.some(text => /оценочный режим/i.test(text)), 'cablebydrop: оценочный режим отмечен');

const length3 = vals(lengthTool, {ph: 3});
const lengthAction = panel.cableActionFor('cablelength', record, length3);
assert.equal(lengthAction.ok, true);
assert.equal(lengthAction.local, true, 'cablelength подставляет S и материал локально');
assert.deepEqual(lengthAction.prefill, {S: 2.5, mat: 'cu'}, 'cablelength получает только свои поля S и mat');
assert.equal(panel.cableActionFor('cablelength', twoCore, length3).ok, false, 'cablelength: 2 жилы не подходят для трёхфазной сети');
assert.equal(panel.cableActionFor('cablelength', Object.assign({}, record, {x: null}), length3).ok, true, 'cablelength не требует X: поле не переносится');
assert.equal(panel.cableActionFor('cablelength', Object.assign({}, record, {ins: 'rubber'}), length3).ok, true, 'cablelength не переносит изоляцию и не блокирует её');
assert.equal(panel.cableActionFor('cablelength', record, vals(lengthTool, {ph: 1})).ok, true, 'cablelength: для однофазной сети 3 жилы допустимы');

const quick3 = vals(quickTool, {ph: 3, U: 380, L: 30, cos: 1, mat: 'cu', insul: 'pvc'});
const quickAction = panel.cableActionFor('quick', record, quick3);
assert.equal(quickAction.ok, true, 'quick открывает cablebywire с выбранным исполнением');
assert.equal(quickAction.target, 'cablebywire');
assert.equal(quickAction.local, false);
assert.deepEqual(quickAction.prefill, {S: 2.5, mat: 'cu', insul: 'pvc', xkm: record.x, U: 380, ph: 3, L: 30, du: 5, cos: 1, temp: 30, group: 1, install: 'air'});
assert.ok(quickAction.limitations.some(text => /kt/.test(text)) && quickAction.limitations.some(text => /предел падения/.test(text)), 'quick: перенос kt и предела ΔU пояснён');
assert.ok(quickAction.attention.includes('temp') && quickAction.attention.includes('group') && quickAction.attention.includes('install'), 'quick: поля по умолчанию требуют подтверждения');
assert.equal(panel.cableActionFor('quick', twoCore, quick3).ok, false, 'quick: 2 жилы не подходят для трёхфазной сети');
assert.equal(panel.cableActionFor('quick', Object.assign({}, record, {sec: 120}), quick3).ok, false, 'quick: сечение вне списка cablebywire блокируется');
assert.equal(panel.cableActionFor('quick', record, Object.assign({}, quick3, {ph: 0})).prefill.ph, 0, 'quick: DC переносится как ph = 0');
const quickRows = wireTool.fn(vals(wireTool, quickAction.prefill));
assert.ok(!quickRows.some(row => row[0] === 'Ошибка ввода'), 'quick: переносимые поля принимаются cablebywire');

const multi3 = vals(multiTool, {ph: 3, U: 400, L: 50, cos: 0.9, install: 'air', drop: 4, Smax: 240, mat: 'cu', insul: 'pvc'});
const multiAction = panel.cableActionFor('cablemulti', record, multi3);
assert.equal(multiAction.ok, true, 'cablemulti переносит данные в cablebywire');
assert.deepEqual(multiAction.prefill, {S: 2.5, mat: 'cu', insul: 'pvc', xkm: record.x, U: 400, ph: 3, L: 50, du: 4, cos: 0.9, temp: 30, group: 1, install: 'air'});
assert.ok(multiAction.limitations.some(text => /Ik/.test(text) && /Smax/.test(text)), 'cablemulti: непереносимые проверки КЗ и Smax указаны');
const multiConduit = panel.cableActionFor('cablemulti', record, Object.assign({}, multi3, {install: 'conduit'}));
assert.ok(multiConduit.ok && multiConduit.prefill.install === 'pipe' && multiConduit.limitations.some(text => /pipe/.test(text)), 'cablemulti: conduit передан как pipe с пояснением');
assert.match(panel.cableActionFor('cablemulti', Object.assign({}, record, {sec: 25}), Object.assign({}, multi3, {Smax: 16})).reason, /Smax/, 'cablemulti блокирует сечение больше Smax');
assert.equal(panel.cableActionFor('cablemulti', Object.assign({}, record, {sec: 120}), multi3).ok, false, 'cablemulti: сечение вне списка cablebywire блокируется');
assert.ok(!wireTool.fn(vals(wireTool, multiAction.prefill)).some(row => row[0] === 'Ошибка ввода'), 'cablemulti: переносимые поля принимаются cablebywire');

const breaker3 = vals(breakerTool, {ph: 3, U: 400, L: 30, cos: 0.95, du: 3, temp: 30, group: 1, install: 'air', mat: 'cu', insul: 'pvc'});
const breakerAction = panel.cableActionFor('cablebybreaker', record, breaker3);
assert.equal(breakerAction.ok, true, 'cablebybreaker переносит данные в cablebywire');
assert.deepEqual(breakerAction.prefill, {S: 2.5, mat: 'cu', insul: 'pvc', xkm: record.x, U: 400, ph: 3, L: 30, du: 3, cos: 0.95, temp: 30, group: 1, install: 'air'});
assert.ok(breakerAction.limitations.some(text => /автомат/.test(text)) && breakerAction.limitations.some(text => /xkm/.test(text)), 'cablebybreaker: ограничения по автомату и X указаны');
assert.ok(breakerAction.attention.includes('xkm'));
assert.equal(panel.cableActionFor('cablebybreaker', twoCore, breaker3).ok, false, 'cablebybreaker: 2 жилы не подходят для трёхфазной сети');
assert.equal(panel.cableActionFor('cablebybreaker', record, Object.assign({}, breaker3, {group: 0})).ok, false, 'cablebybreaker: group < 1 блокируется');
assert.equal(panel.cableActionFor('cablebybreaker', record, Object.assign({}, breaker3, {install: ''})).ok, false, 'cablebybreaker: пустой способ прокладки блокируется');
assert.ok(!wireTool.fn(vals(wireTool, breakerAction.prefill)).some(row => row[0] === 'Ошибка ввода'), 'cablebybreaker: переносимые поля принимаются cablebywire');

/* 13. Этап 3A: локальная подстановка в cableparams, cable_protect,
 * cablethermal, instrument_cable_check и loop_voltage_budget. */
const paramsTool = T.find(tool => tool.id === 'cableparams');
const protectTool = T.find(tool => tool.id === 'cable_protect');
const thermalTool = T.find(tool => tool.id === 'cablethermal');
const instrumentTool = T.find(tool => tool.id === 'instrument_cable_check');
const loopTool = T.find(tool => tool.id === 'loop_voltage_budget');
assert.ok(paramsTool && protectTool && thermalTool && instrumentTool && loopTool, 'расчёты этапа 3A существуют');

const params3 = vals(paramsTool, {ph: 3});
const paramsAction = panel.cableActionFor('cableparams', record, params3);
assert.equal(paramsAction.ok, true, 'cableparams получает исполнение');
assert.equal(paramsAction.local, true);
assert.deepEqual(paramsAction.prefill, {S: 2.5, mat: 'cu', X: record.x});
assert.ok(paramsAction.limitations.some(text => /R₂₀/.test(text) && /rho/.test(text)), 'cableparams: R₂₀ не подменяет rho-модель');
assert.equal(panel.cableActionFor('cableparams', twoCore, params3).ok, false, 'cableparams: 2 жилы не подходят для трёхфазной сети');
assert.equal(panel.cableActionFor('cableparams', Object.assign({}, record, {x: null}), params3).ok, false, 'cableparams: без X не подставляется');
assert.equal(panel.cableActionFor('cableparams', Object.assign({}, record, {mat: 'bimetal'}), params3).ok, false, 'cableparams: биметалл не подменяется');
assert.equal(panel.cableActionFor('cableparams', Object.assign({}, record, {ins: 'rubber'}), params3).ok, true, 'cableparams не переносит изоляцию и не блокирует её');
assert.ok(!paramsTool.fn(vals(paramsTool, paramsAction.prefill)).some(row => row[0] === 'Ошибка ввода'), 'cableparams: переносимые поля принимаются расчётом');

const protectBase = vals(protectTool, {cores: 3});
const protectAction = panel.cableActionFor('cable_protect', record, protectBase);
assert.equal(protectAction.ok, true, 'cable_protect получает исполнение');
assert.deepEqual(protectAction.prefill, {S: 2.5, mat: 'cu', insul: 'pvc', k: record.k});
assert.ok(protectAction.attention.includes('k'), 'cable_protect: k из каталога требует подтверждения');
const protectLshz = panel.cableActionFor('cable_protect', Object.assign({}, record, {ins: 'lshz'}), protectBase);
assert.ok(protectLshz.ok && protectLshz.prefill.insul === 'pvc' && protectLshz.limitations.some(text => /lshz/.test(text)), 'cable_protect: lshz передаётся как ПВХ с пояснением');
assert.equal(panel.cableActionFor('cable_protect', Object.assign({}, record, {ins: 'rubber'}), protectBase).ok, false, 'cable_protect: резиновая изоляция не подменяется');
assert.equal(panel.cableActionFor('cable_protect', record, vals(protectTool, {cores: 4})).ok, false, 'cable_protect: 3-жильное исполнение не подходит для 4 нагруженных жил');
const protect4Record = items.find(item => item.cores >= 4 && item.ins === 'pvc' && item.mat === 'cu' && item.k > 0 && item.sec > 0);
assert.ok(protect4Record, 'есть 4-жильное исполнение с k');
assert.equal(panel.cableActionFor('cable_protect', protect4Record, vals(protectTool, {cores: 4})).ok, true, 'cable_protect: 4 нагруженных жилы допустимы при 4 жилах исполнения');
assert.equal(panel.cableActionFor('cable_protect', Object.assign({}, record, {k: null}), protectBase).ok, false, 'cable_protect: без k исполнение не подставляется');
assert.equal(panel.cableActionFor('cable_protect', record, Object.assign({}, protectBase, {cores: 0})).ok, false, 'cable_protect: некорректное число нагруженных жил блокируется');
assert.ok(!protectTool.fn(vals(protectTool, protectAction.prefill)).some(row => row[0] === 'Ошибка ввода'), 'cable_protect: переносимые поля принимаются расчётом');
assert.equal(panel.requiredLoadedFor('cable_protect', {cores: 4}), 4, 'cable_protect: требуемое число жил берётся из поля cores');

const thermalAction = panel.cableActionFor('cablethermal', record, vals(thermalTool, {}));
assert.equal(thermalAction.ok, true, 'cablethermal получает исполнение');
assert.deepEqual(thermalAction.prefill, {S: 2.5, K: record.k});
assert.equal(panel.cableActionFor('cablethermal', Object.assign({}, record, {cores: null}), vals(thermalTool, {})).ok, true, 'cablethermal не требует числа жил: поле не переносится');
assert.equal(panel.cableActionFor('cablethermal', Object.assign({}, record, {k: 0}), vals(thermalTool, {})).ok, false, 'cablethermal: без k исполнение не подставляется');
assert.equal(panel.cableActionFor('cablethermal', Object.assign({}, record, {sec: 0}), vals(thermalTool, {})).ok, false, 'cablethermal: нулевое сечение блокируется');
assert.ok(!thermalTool.fn(vals(thermalTool, thermalAction.prefill)).some(row => row[0] === 'Ошибка ввода'), 'cablethermal: переносимые поля принимаются расчётом');

const instRecord = items.find(item => ['instrumentation', 'control', 'signal'].includes(item.catId) && item.cores >= 2 && item.sec > 0 && item.mat === 'cu');
assert.ok(instRecord, 'есть исполнение КИПиА/сигнальное');
const instBase = vals(instrumentTool, {kind: '4-20mA'});
const instAction = panel.cableActionFor('instrument_cable_check', instRecord, instBase);
assert.equal(instAction.ok, true, 'instrument_cable_check получает исполнение КИПиА');
assert.deepEqual(instAction.prefill, {S: instRecord.sec});
assert.equal(panel.cableActionFor('instrument_cable_check', instRecord, Object.assign({}, instBase, {kind: 'TC'})).ok, true, 'instrument_cable_check: ТП-исполнение допускается для TC');
assert.equal(panel.cableActionFor('instrument_cable_check', record, instBase).ok, false, 'instrument_cable_check: силовой кабель не подходит для КИПиА');
assert.equal(panel.cableActionFor('instrument_cable_check', Object.assign({}, instRecord, {cores: 1}), instBase).ok, false, 'instrument_cable_check: одножильное сигнальное исполнение не подходит');
assert.equal(panel.cableActionFor('instrument_cable_check', Object.assign({}, instRecord, {sec: 0}), instBase).ok, false, 'instrument_cable_check: нулевое сечение блокируется');
assert.ok(!instrumentTool.fn(vals(instrumentTool, instAction.prefill)).some(row => row[0] === 'Ошибка ввода'), 'instrument_cable_check: переносимые поля принимаются расчётом');

const loopBase = vals(loopTool, {});
const loopAction = panel.cableActionFor('loop_voltage_budget', instRecord, loopBase);
assert.equal(loopAction.ok, true, 'loop_voltage_budget получает сигнальное исполнение');
assert.deepEqual(loopAction.prefill, {S: instRecord.sec, mat: instRecord.mat});
assert.equal(panel.cableActionFor('loop_voltage_budget', record, loopBase).ok, false, 'loop_voltage_budget: силовой кабель не подходит для токовой петли');
assert.equal(panel.cableActionFor('loop_voltage_budget', Object.assign({}, instRecord, {cores: 1}), loopBase).ok, false, 'loop_voltage_budget: одножильное исполнение не подходит для петли');
assert.equal(panel.cableActionFor('loop_voltage_budget', Object.assign({}, instRecord, {mat: 'bimetal'}), loopBase).ok, false, 'loop_voltage_budget: биметалл не подменяется');
assert.ok(!loopTool.fn(vals(loopTool, loopAction.prefill)).some(row => row[0] === 'Ошибка ввода'), 'loop_voltage_budget: переносимые поля принимаются расчётом');
assert.equal(panel.requiredLoadedFor('instrument_cable_check', {}), 2, 'КИПиА требует минимум 2 жилы');
assert.equal(panel.requiredLoadedFor('loop_voltage_budget', {}), 2, 'токовая петля требует минимум 2 жилы');

/* 14. Этап 3B/3C/3D: проводниковый справочник IEC 60228, трубы, вводы и СИП. */
const wireRlsTool = T.find(tool => tool.id === 'wireRls');
const wireLengthTool = T.find(tool => tool.id === 'wirelengthr');
const wireSectionTool = T.find(tool => tool.id === 'wiresectionr');
const conduitTool = T.find(tool => tool.id === 'conduitfill');
const glandTool = T.find(tool => tool.id === 'cable_gland_select');
const vlTool = T.find(tool => tool.id === 'vl_min_section_pue');
assert.ok(wireRlsTool && wireLengthTool && wireSectionTool && conduitTool && glandTool && vlTool, 'расчёты этапов 3B–3D существуют');

const stdRecord = {pid: '', m: 'IEC 60228 / ГОСТ 22483 (класс 2)', display: '2,5 мм²', sec: 2.5, mat: 'cu', ins: null, x: null, cores: null};
for (const id of ['wireRls', 'wirelengthr']) {
  const action = panel.cableActionFor(id, stdRecord, vals(T.find(tool => tool.id === id), {}));
  assert.equal(action.ok, true, id + ': стандартное сечение подставляется');
  assert.equal(action.local, true);
  assert.deepEqual(action.prefill, {S: 2.5, mat: 'cu'});
  assert.ok(action.limitations.some(text => /R₂₀max/.test(text)), id + ': R₂₀max не подменяет rho-модель');
  assert.equal(panel.cableActionFor(id, Object.assign({}, stdRecord, {mat: 'bimetal'}), vals(T.find(tool => tool.id === id), {})).ok, false, id + ': неподдерживаемый материал блокируется');
  assert.equal(panel.cableActionFor(id, Object.assign({}, stdRecord, {sec: 0}), vals(T.find(tool => tool.id === id), {})).ok, false, id + ': нулевое сечение блокируется');
  const tool = T.find(entry => entry.id === id);
  assert.ok(!tool.fn(vals(tool, action.prefill)).some(row => row[0] === 'Ошибка ввода'), id + ': prefill принимается расчётом');
}
const wsVals = vals(wireSectionTool, {mat: 'cu', R: 0.172, L: 25, T: 20, Rc: 0, rho: 0.01724, alpha: 0.00393, parallel: 1, path: 'one'});
const wsAction = panel.cableActionFor('wiresectionr', stdRecord, wsVals);
assert.equal(wsAction.ok, true, 'wiresectionr переходит в wireRls');
assert.equal(wsAction.target, 'wireRls');
assert.equal(wsAction.local, false);
assert.deepEqual(wsAction.prefill, {S: 2.5, mat: 'cu', L: 25, T: 20, parallel: 1, path: 'one', rho: 0.01724, alpha: 0.00393});
assert.ok(wsAction.limitations.some(text => /измеренное сопротивление R/.test(text)), 'wiresectionr: R не переносится как результат');
const wsRc = panel.cableActionFor('wiresectionr', stdRecord, Object.assign({}, wsVals, {Rc: 0.01}));
assert.ok(wsRc.limitations.some(text => /Rc = 0,01/.test(text)), 'wiresectionr: ненулевое Rc отражается в ограничениях');
assert.equal(panel.cableActionFor('wiresectionr', Object.assign({}, stdRecord, {mat: 'al'}), wsVals).ok, false, 'wiresectionr: материал сечения должен совпадать с исходным расчётом');
assert.equal(panel.cableActionFor('wiresectionr', stdRecord, Object.assign({}, wsVals, {L: -1})).ok, false, 'wiresectionr: отрицательная длина блокируется');
assert.ok(!wireRlsTool.fn(vals(wireRlsTool, wsAction.prefill)).some(row => row[0] === 'Ошибка ввода'), 'wiresectionr: переносимые поля принимаются wireRls');

const conduitVals = vals(conduitTool, {});
const conduitAction = panel.cableActionFor('conduitfill', {m: 'Труба ПВХ', inner: 25}, conduitVals);
assert.equal(conduitAction.ok, true, 'conduitfill получает трубу из каталога');
assert.equal(conduitAction.local, true);
assert.deepEqual(conduitAction.prefill, {D: 25});
assert.ok(conduitAction.details && /25/.test(conduitAction.details), 'conduitfill: выбранная труба описана в уведомлении');
assert.equal(panel.cableActionFor('conduitfill', {m: 'Труба', inner: null}, conduitVals).ok, false, 'conduitfill: без внутреннего диаметра труба не подставляется');
assert.ok(!conduitTool.fn(vals(conduitTool, conduitAction.prefill)).some(row => row[0] === 'Ошибка ввода'), 'conduitfill: prefill принимается расчётом');

const glandVals = vals(glandTool, {});
const glandAction = panel.cableActionFor('cable_gland_select', {m: 'Ввод', odMin: 10, odMax: 14}, glandVals);
assert.equal(glandAction.ok, true, 'cable_gland_select получает диапазон ввода');
assert.equal(glandAction.local, true);
assert.deepEqual(glandAction.prefill, {dmin: 10, dmax: 14});
assert.ok(glandAction.details && /10/.test(glandAction.details) && /14/.test(glandAction.details), 'cable_gland_select: диапазон описан в уведомлении');
assert.equal(panel.cableActionFor('cable_gland_select', {m: 'Ввод', odMin: 14, odMax: 10}, glandVals).ok, false, 'cable_gland_select: некорректный диапазон блокируется');
assert.ok(!glandTool.fn(vals(glandTool, glandAction.prefill)).some(row => row[0] === 'Ошибка ввода'), 'cable_gland_select: prefill принимается расчётом');

const sipRecord = items.find(item => item.catId === 'sip' && item.mat === 'al' && item.sec > 0);
assert.ok(sipRecord, 'есть исполнение СИП в каталоге');
const vlVals = vals(vlTool, {kind: 'above'});
const vlAction = panel.cableActionFor('vl_min_section_pue', sipRecord, vlVals);
assert.equal(vlAction.ok, true, 'vl_min_section_pue получает сечение СИП');
assert.equal(vlAction.local, true);
assert.deepEqual(vlAction.prefill, {S: sipRecord.sec});
assert.equal(panel.cableActionFor('vl_min_section_pue', record, vlVals).ok, false, 'vl_min_section_pue: силовой кабель не подставляется как СИП');
assert.ok(!vlTool.fn(vals(vlTool, vlAction.prefill)).some(row => row[0] === 'Ошибка ввода'), 'vl_min_section_pue: prefill принимается расчётом');

/* 15. Этап 4A: остальные кабельные блоки (Iz, КЗ, длина, распределённая нагрузка, ёмкость). */
const ampacityTool = T.find(tool => tool.id === 'cable_ampacity_correct');
const scTool = T.find(tool => tool.id === 'cablesc');
const netScTool = T.find(tool => tool.id === 'network_sc');
const maxLenTool = T.find(tool => tool.id === 'cable_max_length_ik');
const distributedTool = T.find(tool => tool.id === 'distributed');
const openTool = T.find(tool => tool.id === 'open');
assert.ok(ampacityTool && scTool && netScTool && maxLenTool && distributedTool && openTool, 'расчёты этапа 4A существуют');

const ampBase = vals(ampacityTool, {cores: 3});
const ampAction = panel.cableActionFor('cable_ampacity_correct', record, ampBase);
assert.equal(ampAction.ok, true, 'cable_ampacity_correct получает исполнение');
assert.equal(ampAction.local, true);
assert.deepEqual(ampAction.prefill, {S: 2.5, mat: 'cu', insul: 'pvc'});
assert.ok(ampAction.limitations.some(text => /Iz₀/.test(text)), 'cable_ampacity_correct: Iz₀ не подменяется');
const ampLshz = panel.cableActionFor('cable_ampacity_correct', Object.assign({}, record, {ins: 'lshz'}), ampBase);
assert.ok(ampLshz.ok && ampLshz.prefill.insul === 'pvc' && ampLshz.limitations.some(text => /lshz/.test(text)), 'cable_ampacity_correct: lshz → ПВХ с пояснением');
assert.equal(panel.cableActionFor('cable_ampacity_correct', Object.assign({}, record, {ins: 'rubber'}), ampBase).ok, false, 'cable_ampacity_correct: резиновая изоляция блокируется');
assert.equal(panel.cableActionFor('cable_ampacity_correct', record, vals(ampacityTool, {cores: 4})).ok, false, 'cable_ampacity_correct: 3 жилы не подходят для 4 нагруженных жил');
assert.equal(panel.cableActionFor('cable_ampacity_correct', protect4Record, vals(ampacityTool, {cores: 4})).ok, true, 'cable_ampacity_correct: 4 жилы допустимы при 4 жилах исполнения');
assert.equal(panel.cableActionFor('cable_ampacity_correct', record, Object.assign({}, ampBase, {cores: 0})).ok, false, 'cable_ampacity_correct: cores < 1 блокируется');
assert.ok(!ampacityTool.fn(vals(ampacityTool, ampAction.prefill)).some(row => row[0] === 'Ошибка ввода'), 'cable_ampacity_correct: prefill принимается расчётом');

const scBase = vals(scTool, {ph: 1});
const scAction = panel.cableActionFor('cablesc', record, scBase);
assert.equal(scAction.ok, true, 'cablesc получает исполнение');
assert.deepEqual(scAction.prefill, {S: 2.5, mat: 'cu'});
assert.ok(scAction.limitations.some(text => /X и R₂₀max/.test(text)), 'cablesc: X/R20 не подменяются');
assert.equal(panel.cableActionFor('cablesc', Object.assign({}, record, {cores: 1}), scBase).ok, false, 'cablesc: 1 жила не подходит для однофазной петли');
assert.equal(panel.cableActionFor('cablesc', twoCore, vals(scTool, {ph: 3})).ok, false, 'cablesc: 2 жилы не подходят для трёхфазной петли');
assert.ok(!scTool.fn(vals(scTool, scAction.prefill)).some(row => row[0] === 'Ошибка ввода'), 'cablesc: prefill принимается расчётом');

const netScAction = panel.cableActionFor('network_sc', record, vals(netScTool, {}));
assert.equal(netScAction.ok, true, 'network_sc получает сечение кабеля');
assert.deepEqual(netScAction.prefill, {Scond: 2.5});
assert.ok(netScAction.limitations.some(text => /R₂₀\/X/.test(text)), 'network_sc: R20/X не подменяются');
assert.equal(panel.cableActionFor('network_sc', Object.assign({}, record, {sec: 0}), vals(netScTool, {})).ok, false, 'network_sc: нулевое сечение блокируется');
assert.equal(panel.cableActionFor('network_sc', Object.assign({}, record, {cores: null, mat: 'bimetal'}), vals(netScTool, {})).ok, true, 'network_sc: переносит только Scond и не требует непереносимых полей');
assert.ok(!netScTool.fn(vals(netScTool, netScAction.prefill)).some(row => row[0] === 'Ошибка ввода'), 'network_sc: prefill принимается расчётом');

const maxLenAction = panel.cableActionFor('cable_max_length_ik', record, vals(maxLenTool, {}));
assert.equal(maxLenAction.ok, true, 'cable_max_length_ik получает сечение');
assert.deepEqual(maxLenAction.prefill, {S: 2.5});
assert.ok(maxLenAction.limitations.some(text => /R₂₀\/X/.test(text)), 'cable_max_length_ik: R20/X не подменяются');
assert.ok(!maxLenTool.fn(vals(maxLenTool, maxLenAction.prefill)).some(row => row[0] === 'Ошибка ввода'), 'cable_max_length_ik: prefill принимается расчётом');

const distBase = vals(distributedTool, {ph: 1});
const distAction = panel.cableActionFor('distributed', record, distBase);
assert.equal(distAction.ok, true, 'distributed получает исполнение');
assert.deepEqual(distAction.prefill, {S: 2.5, mat: 'cu'});
assert.equal(panel.cableActionFor('distributed', twoCore, vals(distributedTool, {ph: 3})).ok, false, 'distributed: 2 жилы не подходят для трёхфазной сети');
assert.equal(panel.cableActionFor('distributed', Object.assign({}, record, {mat: 'bimetal'}), distBase).ok, false, 'distributed: биметалл блокируется');
assert.ok(!distributedTool.fn(vals(distributedTool, distAction.prefill)).some(row => row[0] === 'Ошибка ввода'), 'distributed: prefill принимается расчётом');

const capRecord = Object.assign({}, record, {c: 304.7, m: 'ВВГ', display: '1×1,5'});
assert.ok(Number.isFinite(capRecord.c) && capRecord.c > 0, 'есть исполнение с погонной ёмкостью');
const openAction = panel.cableActionFor('open', capRecord, vals(openTool, {}));
assert.equal(openAction.ok, true, 'open получает погонную ёмкость');
assert.deepEqual(openAction.prefill, {c: capRecord.c / 1000});
assert.ok(openAction.limitations.some(text => /нФ\/км/.test(text) && /CA\/CB/.test(text)), 'open: перевод нФ/км → нФ/м и непереносимые поля указаны');
assert.equal(panel.cableActionFor('open', Object.assign({}, capRecord, {c: null}), vals(openTool, {})).ok, false, 'open: без ёмкости исполнение не подставляется');
assert.ok(!openTool.fn(vals(openTool, openAction.prefill)).some(row => row[0] === 'Ошибка ввода'), 'open: prefill принимается расчётом');

/* 16. Этап 4B: трансформаторы из каталога. */
const trafoTool = T.find(tool => tool.id === 'trafo');
const inrushTool = T.find(tool => tool.id === 'trafoinrush');
const perfTool = T.find(tool => tool.id === 'trafo_perf');
const parallelTool = T.find(tool => tool.id === 'transformer_parallel_compat');
assert.ok(trafoTool && inrushTool && perfTool && parallelTool, 'трансформаторные расчёты существуют');
const txModel = {pid: 'tx-1', m: 'ТМ-100/10/0.4', display: 'Волга · ТМ', category: 'Силовые и распределительные трансформаторы', reference_only: true, power_kva: 100, hv_kv: 10, lv_kv: 0.4, uk_percent: 6, no_load_loss_w: 49.9, load_loss_w: 495.8, frequency_hz: 50, vector_group: 'Yd11'};
const txTrafo = panel.cableActionFor('trafo', txModel, vals(trafoTool, {}));
assert.equal(txTrafo.ok, true, 'trafo получает параметры трансформатора');
assert.deepEqual(txTrafo.prefill, {S: 100, U1: 10, U2: 0.4, uk: 6});
assert.ok(txTrafo.limitations.some(text => /reference_only/.test(text) && /типовой ориентир/.test(text)), 'trafo: справочная запись помечена как ориентир');
assert.ok(txTrafo.details && /P 100 кВА/.test(txTrafo.details), 'trafo: описание содержит мощность');
assert.ok(!trafoTool.fn(vals(trafoTool, txTrafo.prefill)).some(row => row[0] === 'Ошибка ввода'), 'trafo: prefill принимается расчётом');
const txPerf = panel.cableActionFor('trafo_perf', txModel, vals(perfTool, {}));
assert.equal(txPerf.ok, true, 'trafo_perf получает параметры потерь и uk');
assert.ok(Math.abs(txPerf.prefill.P0 - 0.0499) < 1e-9 && Math.abs(txPerf.prefill.Pk - 0.4958) < 1e-9, 'trafo_perf: Вт → кВт');
assert.equal(txPerf.prefill.S, 100);
assert.equal(txPerf.prefill.uk, 6);
assert.ok(!perfTool.fn(vals(perfTool, txPerf.prefill)).some(row => row[0] === 'Ошибка ввода'), 'trafo_perf: prefill принимается расчётом');
const txInrush = panel.cableActionFor('trafoinrush', txModel, vals(inrushTool, {}));
assert.equal(txInrush.ok, true, 'trafoinrush получает S, U и частоту');
assert.deepEqual(txInrush.prefill, {S: 100, U: 10, fr: 50});
assert.ok(!inrushTool.fn(vals(inrushTool, txInrush.prefill)).some(row => row[0] === 'Ошибка ввода'), 'trafoinrush: prefill принимается расчётом');
const txPar2 = panel.cableActionFor('transformer_parallel_compat', txModel, vals(parallelTool, {S1: 630, S2: 0}));
assert.equal(txPar2.ok, true, 'transformer_parallel_compat получает параметры в свободный слот');
assert.deepEqual(txPar2.prefill, {S2: 100, U2: 10000, V2: 400, uk2: 6, g2: 'Yd11'});
assert.match(txPar2.note, /слот 2/);
const txPar1 = panel.cableActionFor('transformer_parallel_compat', txModel, vals(parallelTool, {S1: 0, S2: 0}));
assert.equal(txPar1.ok, true);
assert.deepEqual(txPar1.prefill, {S1: 100, U1: 10000, V1: 400, uk1: 6, g1: 'Yd11'});
assert.ok(!parallelTool.fn(vals(parallelTool, txPar2.prefill)).some(row => row[0] === 'Ошибка ввода'), 'transformer_parallel_compat: prefill принимается расчётом');
const txVerified = {m: 'ТМГ-100/10', display: 'ТМГ', category: 'Силовые и распределительные трансформаторы', reference_only: false, power_kva: 100, hv_kv: 10, lv_kv: null, uk_percent: null};
const txPartial = panel.cableActionFor('trafo', txVerified, vals(trafoTool, {}));
assert.equal(txPartial.ok, true, 'подтверждённое изделие с неполной карточкой подставляет доступные поля');
assert.deepEqual(txPartial.prefill, {S: 100, U1: 10});
assert.ok(txPartial.limitations.some(text => /отсутствуют/.test(text) && /Uнн/.test(text) && /uк/.test(text)), 'trafo: отсутствующие параметры перечислены явно');
assert.ok(!txPartial.limitations.some(text => /reference_only/.test(text)), 'trafo: подтверждённая карточка не помечена как справочная');
const txCt = {m: 'ТОЛ-10', category: 'Трансформаторы тока (CT)', power_kva: 10};
assert.equal(panel.cableActionFor('trafo', txCt, vals(trafoTool, {})).ok, false, 'trafo: измерительный трансформатор тока не переносится');
assert.equal(panel.cableActionFor('trafo', {m: 'Пусто', category: 'Силовые и распределительные трансформаторы'}, vals(trafoTool, {})).ok, false, 'trafo: запись без параметров блокируется');

/* 17. Этап 4C: ЧРП и периферия. */
const vfdTool = T.find(tool => tool.id === 'vfd');
const reactorTool = T.find(tool => tool.id === 'vfdreactor');
const filterTool = T.find(tool => tool.id === 'vfd_filter_select');
const brakeTool = T.find(tool => tool.id === 'vfd_brake_resistor_select');
assert.ok(vfdTool && reactorTool && filterTool && brakeTool, 'расчёты ЧРП и периферии существуют');
const vfdRec = {pid:'vfd-1', m:'CONTROL H800 15-18', display:'IEK · CONTROL H800', manufacturer:'IEK', series:'CONTROL H800', rated_power_kw:15, rated_output_current_a:31, supply_voltage_v:380, overload_mode:'HD / тяжёлый режим', article:'CNT-H800D33FV15-18TE', status:'verified'};
const vfdToReactor = panel.cableActionFor('vfd', vfdRec, vals(vfdTool, {}));
assert.equal(vfdToReactor.ok, true, 'vfd открывает расчёт дросселя/фильтра по выбранному ЧРП');
assert.equal(vfdToReactor.target, 'vfdreactor');
assert.equal(vfdToReactor.local, false);
assert.deepEqual(vfdToReactor.prefill, {I: 31, U: 380});
assert.ok(vfdToReactor.limitations.some(text => /Pn/.test(text) && /не переносится/.test(text)), 'vfd: параметры двигателя не переносятся');
assert.ok(vfdToReactor.details && /31/.test(vfdToReactor.details), 'vfd: описание содержит выходной ток');
assert.ok(!reactorTool.fn(vals(reactorTool, vfdToReactor.prefill)).some(row => row[0] === 'Ошибка ввода'), 'vfd → vfdreactor: prefill принимается расчётом');
const reactorAction = panel.cableActionFor('vfdreactor', vfdRec, vals(reactorTool, {}));
assert.equal(reactorAction.ok, true, 'vfdreactor получает I и U ЧРП');
assert.equal(reactorAction.local, true);
assert.deepEqual(reactorAction.prefill, {I: 31, U: 380});
assert.equal(panel.cableActionFor('vfdreactor', Object.assign({}, vfdRec, {rated_output_current_a: null}), vals(reactorTool, {})).ok, false, 'vfdreactor: без выходного тока карточка блокируется');
assert.ok(!reactorTool.fn(vals(reactorTool, reactorAction.prefill)).some(row => row[0] === 'Ошибка ввода'), 'vfdreactor: prefill принимается расчётом');
const filterFromVfd = panel.cableActionFor('vfd_filter_select', vfdRec, vals(filterTool, {}));
assert.equal(filterFromVfd.ok, true, 'vfd_filter_select получает ток ЧРП');
assert.deepEqual(filterFromVfd.prefill, {I: 31});
assert.ok(filterFromVfd.limitations.some(text => /Idev/.test(text)), 'vfd_filter_select: Idev не подменяется током ЧРП');
const filterRec = {m:'FN 5040-10-83', display:'Schaffner · FN 5040', kind:'sine_filter', kindLabel:'Синус-фильтр', rated_current_a:10, manufacturer:'Schaffner', series:'FN 5040'};
const filterAcc = panel.cableActionFor('vfd_filter_select', filterRec, vals(filterTool, {}));
assert.equal(filterAcc.ok, true, 'vfd_filter_select получает фильтр из каталога периферии');
assert.deepEqual(filterAcc.prefill, {Idev: 10, kind: 'sine'});
assert.equal(panel.cableActionFor('vfd_filter_select', Object.assign({}, filterRec, {rated_current_a: null}), vals(filterTool, {})).ok, false, 'vfd_filter_select: без номинального тока фильтр блокируется');
const motorReactor = panel.cableActionFor('vfd_filter_select', Object.assign({}, filterRec, {kind:'motor_reactor', kindLabel:'Моторный реактор'}), vals(filterTool, {}));
assert.ok(motorReactor.ok && !Object.prototype.hasOwnProperty.call(motorReactor.prefill, 'kind') && motorReactor.limitations.some(text => /не сопоставлен/.test(text)), 'vfd_filter_select: неизвестный тип устройства не подменяется, а поясняется');
assert.ok(!filterTool.fn(vals(filterTool, filterAcc.prefill)).some(row => row[0] === 'Ошибка ввода'), 'vfd_filter_select: prefill фильтра принимается расчётом');
const brakeRec = {m:'16.BR.120-0412RK', display:'KEB · BR 120', kind:'brake_resistor', kindLabel:'Тормозной резистор', resistance_ohm:35, continuous_power_w:120, manufacturer:'KEB', series:'BR 120'};
const brakeAction = panel.cableActionFor('vfd_brake_resistor_select', brakeRec, vals(brakeTool, {}));
assert.equal(brakeAction.ok, true, 'vfd_brake_resistor_select получает длительную мощность резистора');
assert.deepEqual(brakeAction.prefill, {Pres: 120});
assert.ok(brakeAction.limitations.some(text => /Rmin/.test(text)) && brakeAction.limitations.some(text => /35/.test(text)), 'vfd_brake_resistor_select: Rmin и сопротивление резистора пояснены');
assert.equal(panel.cableActionFor('vfd_brake_resistor_select', Object.assign({}, brakeRec, {continuous_power_w: null}), vals(brakeTool, {})).ok, false, 'vfd_brake_resistor_select: без длительной мощности резистор блокируется');
assert.ok(!brakeTool.fn(vals(brakeTool, brakeAction.prefill)).some(row => row[0] === 'Ошибка ввода'), 'vfd_brake_resistor_select: prefill принимается расчётом');

/* 18. Этап 4D: двигатели из справочника обмотчика. */
const motorTool = T.find(tool => tool.id === 'motor');
const motorSelectTool = T.find(tool => tool.id === 'motor_select');
const motorCurrentTool = T.find(tool => tool.id === 'motor_current_power');
const starterTool = T.find(tool => tool.id === 'motor_starter_select');
const relayTool = T.find(tool => tool.id === 'thermal_relay_select');
const mpcbTool = T.find(tool => tool.id === 'motor_mpcb_select');
const starDeltaTool = T.find(tool => tool.id === 'motor_star_delta_check');
const coordTool = T.find(tool => tool.id === 'motor_coordination_check');
const fuseTool = T.find(tool => tool.id === 'motor_fuse_select');
assert.ok(motorTool && motorSelectTool && motorCurrentTool && starterTool && relayTool && mpcbTool && starDeltaTool && coordTool && fuseTool, 'моторные расчёты существуют');
const motorRec = {m:'АИР100L4', display:'АИР · серия АИР', s:'air', series:'АИР', P:4, n:1500, I:8.6, U:400};
const motorLocal = panel.cableActionFor('motor', motorRec, vals(motorTool, {}));
assert.equal(motorLocal.ok, true, 'motor получает P, n и U двигателя');
assert.deepEqual(motorLocal.prefill, {P: 4, n: 1500, U: 400});
assert.ok(motorLocal.limitations.some(text => /cosφ, КПД/.test(text) && /не переносятся/.test(text)), 'motor: cosφ/КПД не подменяются');
assert.ok(!motorTool.fn(vals(motorTool, motorLocal.prefill)).some(row => row[0] === 'Ошибка ввода'), 'motor: prefill принимается расчётом');
const motorSelectAct = panel.cableActionFor('motor_select', motorRec, vals(motorSelectTool, {}));
assert.equal(motorSelectAct.ok, true, 'motor_select переходит в расчёт по шильдику');
assert.equal(motorSelectAct.target, 'motor');
assert.equal(motorSelectAct.local, false);
assert.deepEqual(motorSelectAct.prefill, {P: 4, n: 1500, U: 400});
assert.ok(motorSelectAct.limitations.some(text => /Pload/.test(text) && /не переносятся/.test(text)), 'motor_select: параметры нагрузки не переносятся');
assert.ok(!motorTool.fn(vals(motorTool, motorSelectAct.prefill)).some(row => row[0] === 'Ошибка ввода'), 'motor_select → motor: prefill принимается');
const motorCurrentAct = panel.cableActionFor('motor_current_power', motorRec, vals(motorCurrentTool, {}));
assert.equal(motorCurrentAct.ok, true, 'motor_current_power получает P, I и U');
assert.deepEqual(motorCurrentAct.prefill, {P: 4, I: 8.6, U: 400});
assert.ok(!motorCurrentTool.fn(vals(motorCurrentTool, motorCurrentAct.prefill)).some(row => row[0] === 'Ошибка ввода'), 'motor_current_power: prefill принимается');
const motorStarterAct = panel.cableActionFor('motor_starter_select', motorRec, vals(starterTool, {}));
assert.equal(motorStarterAct.ok, true, 'motor_starter_select получает P, I и U');
assert.deepEqual(motorStarterAct.prefill, {P: 4, I: 8.6, U: 400});
assert.ok(!starterTool.fn(vals(starterTool, motorStarterAct.prefill)).some(row => row[0] === 'Ошибка ввода'), 'motor_starter_select: prefill принимается');
const relayAct = panel.cableActionFor('thermal_relay_select', motorRec, vals(relayTool, {}));
assert.equal(relayAct.ok, true, 'thermal_relay_select получает ток двигателя');
assert.deepEqual(relayAct.prefill, {I: 8.6});
assert.ok(relayAct.limitations.some(text => /номинальный ток/.test(text)), 'thermal_relay_select: перенесён только ток');
assert.ok(!relayTool.fn(vals(relayTool, relayAct.prefill)).some(row => row[0] === 'Ошибка ввода'), 'thermal_relay_select: prefill принимается');
const mpcbAct = panel.cableActionFor('motor_mpcb_select', motorRec, vals(mpcbTool, {}));
assert.equal(mpcbAct.ok, true); assert.deepEqual(mpcbAct.prefill, {I: 8.6});
assert.ok(!mpcbTool.fn(vals(mpcbTool, mpcbAct.prefill)).some(row => row[0] === 'Ошибка ввода'), 'motor_mpcb_select: prefill принимается');
const starAct = panel.cableActionFor('motor_star_delta_check', motorRec, vals(starDeltaTool, {}));
assert.equal(starAct.ok, true); assert.deepEqual(starAct.prefill, {I: 8.6});
assert.ok(!starDeltaTool.fn(vals(starDeltaTool, starAct.prefill)).some(row => row[0] === 'Ошибка ввода'), 'motor_star_delta_check: prefill принимается');
const coordAct = panel.cableActionFor('motor_coordination_check', motorRec, vals(coordTool, {}));
assert.equal(coordAct.ok, true); assert.deepEqual(coordAct.prefill, {Ib: 8.6});
assert.ok(coordAct.limitations.some(text => /Ib/.test(text)), 'motor_coordination_check: перенесён только Ib');
assert.ok(!coordTool.fn(vals(coordTool, coordAct.prefill)).some(row => row[0] === 'Ошибка ввода'), 'motor_coordination_check: prefill принимается');
const fuseAct = panel.cableActionFor('motor_fuse_select', motorRec, vals(fuseTool, {}));
assert.equal(fuseAct.ok, true); assert.deepEqual(fuseAct.prefill, {I: 8.6});
assert.ok(!fuseTool.fn(vals(fuseTool, fuseAct.prefill)).some(row => row[0] === 'Ошибка ввода'), 'motor_fuse_select: prefill принимается');
assert.equal(panel.cableActionFor('motor', Object.assign({}, motorRec, {P: null}), vals(motorTool, {})).ok, false, 'motor: без мощности двигатель не подставляется');
assert.equal(panel.cableActionFor('thermal_relay_select', Object.assign({}, motorRec, {I: null}), vals(relayTool, {})).ok, false, 'thermal_relay_select: без тока двигатель не подставляется');
const motorPartial = panel.cableActionFor('motor', Object.assign({}, motorRec, {n: null, U: null}), vals(motorTool, {}));
assert.ok(motorPartial.ok && motorPartial.prefill.P === 4 && motorPartial.limitations.some(text => /n, U/.test(text)), 'motor: отсутствующие n/U перечислены явно');

/* Подпись выбранного изделия в отчёте зависит от типа каталога. */
assert.equal(motorLocal.kind, 'motor');
assert.equal(txTrafo.kind, 'transformer');
assert.equal(vfdToReactor.kind, 'vfd');
assert.equal(panel.cableActionFor('vfd_filter_select', filterRec, vals(filterTool, {})).kind, 'accessory');
const wireKindAction = panel.cableActionFor('wireRls', stdRecord, vals(wireRlsTool, {}));
assert.equal(wireKindAction.kind, 'wire');
assert.equal(vlAction.kind, 'sip');
assert.equal(panel.cableActionFor('conduitfill', {m: 'Труба', inner: 25}, vals(conduitTool, {})).kind, 'accessory');

/* UI: локальная подстановка, уведомление о выбранном кабеле, сброс и переход. */






const uiSource = fs.readFileSync(path.join(__dirname, '..', 'src', 'ui.js'), 'utf8');
for (const needle of ['function cableSelectionNotice(t)', 'data-cable-selection-reset', 'function applyCatalogCable(record)', 'function resetCatalogCable()', 'function runCatalogCableAction(toolId,record)', 'window.runCatalogCableAction=runCatalogCableAction', "openTool(action.target,action.prefill,{from:cur.n,fromId:cur.id", "if(action.local){applyCatalogCable(record);return;}", 'const action=window.EACableCatalogPanel.cableActionFor(cur.id,record,cur.v||{})']) {
  assert.ok(uiSource.includes(needle), 'UI механизма «Рассчитать» содержит: ' + needle);
}
assert.ok(uiSource.includes("cur.selectedCatalogCable&&['S','mat','insul','xkm','X','K','k'].includes(e.target.dataset.k)"), 'ручная правка полей снимает отметку выбранного кабеля');
assert.ok(uiSource.includes('selectedCatalogCable:cloneSelectedCatalogCable(t.selectedCatalogCable)'), 'выбранный кабель сохраняется в снимке возврата');
assert.ok(uiSource.includes('let details=String(sel.details||\'\');') && uiSource.includes("if(sel.mat)parts.push(sel.mat==='al'?'алюминий':'медь')"), 'уведомление показывает только перенесённые поля или сохранённое описание выбранного элемента');

console.log('Кабельный каталог: фильтры, подстановка в расчёты и допустимый ток из нормативного движка — PASS');

// mobile-layout-check: мобильные карточки кабелей без наездов
const srcPanel = require('node:fs').readFileSync(require('node:path').join(__dirname,'..','src','cable-catalog-panel.js'),'utf8');
assert.ok(srcPanel.includes('.cc-card-grid{grid-template-columns:minmax(0,1fr)'), 'мобильные карточки кабелей без наездов');
