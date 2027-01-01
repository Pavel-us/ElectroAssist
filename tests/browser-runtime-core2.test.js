'use strict';
/* Браузерный путь загрузки core2.js.
 *
 * В Node core2.js подключается через require('./core.js') и получает полный
 * экспорт ядра. В браузере каждый файл — отдельный classic script, поэтому
 * IIFE core2.js получает объект-заглушку {T,N,fm,eng,NE43,...} в конце файла.
 * Если в заглушке не хватает имени, которое IIFE деструктурирует из C, оно
 * затеняется undefined и расчёт падает только в браузере: require-тесты этого
 * не видят. Здесь скрипты грузятся как теги <script> из index.html и все
 * инструменты должны считать так же, как в Node.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SRC = path.join(__dirname, '..', 'src');
const read = name => fs.readFileSync(path.join(SRC, name), 'utf8');
const html = read('index.html');
const order = [...html.matchAll(/<script src="([^"]+)"[^>]*><\/script>/g)]
  .map(match => match[1])
  /* ui.js, journal.js и pilot.js при загрузке трогают разметку страницы;
   * расчётный реестр от них не зависит. */
  .filter(name => !['ui.js', 'journal.js', 'pilot.js'].includes(name));

function browserSandbox() {
  const timers = [];
  const element = tag => ({
    tagName: tag, style: {}, hidden: false, innerHTML: '', textContent: '',
    classList: {add() {}, remove() {}, contains() { return false; }},
    dataset: {}, children: [], type: '',
    addEventListener() {}, appendChild(child) { this.children.push(child); },
    insertAdjacentHTML() {}, querySelector() { return null; }, querySelectorAll() { return []; },
    setAttribute() {}, remove() {}
  });
  const store = new Map();
  const sandbox = {
    console, Date, JSON, Math, Number, String, Object, Array, Error, TypeError,
    parseFloat, parseInt, isNaN, Intl, Map, Set, Promise, RegExp, Boolean, Symbol,
    setTimeout: (fn) => { timers.push(fn); return timers.length; },
    clearTimeout() {},
    requestAnimationFrame: (fn) => { timers.push(fn); return timers.length; },
    document: {
      head: element('head'), body: element('body'), documentElement: element('html'),
      createElement: element, createElementNS: (ns, tag) => element(tag),
      getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
      addEventListener() {}, removeEventListener() {}
    },
    localStorage: {
      getItem: key => (store.has(key) ? store.get(key) : null),
      setItem: (key, value) => { store.set(key, String(value)); },
      removeItem: key => { store.delete(key); }
    },
    navigator: {userAgent: 'node', language: 'ru'},
    matchMedia: () => ({matches: false, addEventListener() {}, addListener() {}}),
    location: {href: 'file:///index.html', search: ''}
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.self = sandbox;
  return sandbox;
}

const sandbox = browserSandbox();
vm.createContext(sandbox);
/* Общая глобальная лексическая область classic script'ов — как в браузере:
 * const/function из core.js видны в core2.js, но module не определён. */
let bundle = '';
for (const name of order) bundle += '\n;// ' + name + '\n' + read(name) + '\n';
vm.runInContext(bundle, sandbox, {filename: 'browser-bundle.js'});

assert.equal(typeof sandbox.module, 'undefined', 'браузерный bundle не должен видеть module');
const browserT = vm.runInContext('T', sandbox);
const nodeT = require('../src/core2.js').T;
/* В браузерном bundle загружен diagnostics.js с пятью диагностическими
 * инструментами (s === 'faults'); расчётный реестр от них не зависит. */
const calculations = list => list.filter(tool => tool.s !== 'faults');
assert.equal(calculations(browserT).length, calculations(nodeT).length,
  'набор расчётных инструментов в браузерном пути совпадает');

/* 1. Ввод из отчёта об ошибке: «Кабель по автомату» должен считать, а не
 *    останавливаться с внутренней ошибкой. */
const reported = vm.runInContext(`T.find(t => t.id === 'cablebybreaker').fn({
  In: 16, curve: 'C', U: 230, ph: 1, mat: 'cu', L: 30, cos: 0.95, du: 3,
  temp: 30, insul: 'pvc', condT: 20, xkm: 0, group: 1, install: 'tray'
})`, sandbox);
assert.ok(Array.isArray(reported) && reported.length > 0, 'расчёт вернул строки');
assert.notEqual(reported[0][0], 'Расчёт остановлен',
  'в браузере cablebybreaker не должен падать с внутренней ошибкой: ' + JSON.stringify(reported[0]));
assert.equal(reported.find(row => row[0] === 'Предварительное сечение')[1], 4, 'сечение 4 мм²');

/* 2. Все инструменты, которые падали из-за потерянного глобального имени
 *    (earho), считают в браузерном пути без внутренней ошибки. */
for (const id of ['cablebybreaker', 'cablebywire', 'cablebydrop', 'cable_sizing_full']) {
  const rows = vm.runInContext(`(() => {
    const tool = T.find(t => t.id === ${JSON.stringify(id)});
    const v = {};
    for (const [key, , def, , options] of tool.f) {
      v[key] = typeof def === 'boolean' ? def
        : options === 't' ? def
        : (Array.isArray(options) && typeof options[0][0] === 'string') ? def
        : parseFloat(def);
    }
    return tool.fn(v);
  })()`, sandbox);
  assert.ok(Array.isArray(rows) && rows.length > 0, id + ': результат есть');
  assert.notEqual(rows[0][0], 'Расчёт остановлен',
    id + ': в браузере не должно быть внутренней ошибки: ' + JSON.stringify(rows[0]));
}

/* 3. Ни один инструмент реестра не падает в браузерном пути на значениях по
 *    умолчанию. Расхождение с Node по тексту допускается (в браузере
 *    подключены нормативные ссылки), запрещена только внутренняя ошибка. */
const crashed = vm.runInContext(`T.filter(tool => tool.s !== 'faults').filter(tool => {
  try {
    const v = {};
    for (const [key, , def, , options] of tool.f) {
      v[key] = typeof def === 'boolean' ? def
        : options === 't' ? def
        : (Array.isArray(options) && typeof options[0][0] === 'string') ? def
        : parseFloat(def);
    }
    const rows = tool.fn(v);
    return !Array.isArray(rows) || (rows[0] && rows[0][0] === 'Расчёт остановлен');
  } catch (_) { return true; }
}).map(tool => tool.id)`, sandbox);
assert.equal(JSON.stringify(crashed), '[]', 'в браузерном пути ни один инструмент не падает с внутренней ошибкой: ' + JSON.stringify(crashed));

/* 4. Заглушка в конце core2.js повторяет все имена, которые IIFE берёт из C. */
const core2 = read('core2.js');
const destructured = /const\s*\{([^}]+)\}\s*=\s*C;/.exec(core2);
assert.ok(destructured, 'core2.js деструктурирует C');
const fallback = /\}\)\(typeof module!=='undefined'\?require\('\.\/core\.js'\):(\{[^}]+\})\);/.exec(core2);
assert.ok(fallback, 'в core2.js есть браузерная заглушка C');
for (const name of destructured[1].split(',').map(item => item.trim()).filter(Boolean)) {
  assert.ok(new RegExp('\\b' + name + '\\b').test(fallback[1]),
    'браузерная заглушка core2.js содержит ' + name);
}

/* 5. Признак изменённых расширенных полей доступен в браузерном пути. */
const advMarker = vm.runInContext(`(() => {
  const tool = T.find(t => t.id === 'spd_select');
  const v = vals(tool);
  return {
    defaults: EAAdvancedFields.changed(tool, v),
    changed: EAAdvancedFields.changed(tool, Object.assign({}, v, { UT: 5 }))
  };
})()`, sandbox);
assert.equal(advMarker.defaults, false, 'в браузере исходные расширенные поля не помечаются');
assert.equal(advMarker.changed, true, 'в браузере изменённое расширенное поле помечается');

console.log('Браузерная загрузка core2.js: ' + browserT.length + ' инструментов, заглушка C полная — PASS');
