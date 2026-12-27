'use strict';
/* Шаблоны исходных данных: локальное хранение, алиасы инструментов,
 * переименование/удаление, устойчивость к повреждённому хранилищу и
 * размещение единственной кнопки «Шаблоны» сразу после поиска. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const store = new Map();
global.localStorage = {
  getItem: k => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => { store.set(k, String(v)); },
  removeItem: k => { store.delete(k); }
};
global.EAToolAliases = { resolveId: id => (String(id) === 'old_tool' ? 'mcb' : String(id)) };
const T = require('../src/templates.js');

/* Создание, алиас инструмента, клонирование значений, единицы и профиль. */
{
  const created = T.create({
    name: 'Автомат C16 — розетки',
    toolId: 'old_tool',
    toolTitle: 'Подбор автомата',
    values: { I: 14, S: 2.5, nested: { ok: true } },
    units: { L: 'мм' },
    outUnits: { 0: 'мм' },
    advOpen: true,
    normProfile: 'pue'
  });
  assert.equal(created.ok, true);
  assert.equal(created.item.toolId, 'mcb', 'старый идентификатор инструмента мигрирует');
  assert.equal(created.item.advOpen, true);
  assert.equal(created.item.normProfile, 'pue');
  assert.deepEqual(created.item.units, { L: 'мм' });
  assert.deepEqual(created.item.values.nested, { ok: true });
  assert.equal(T.list().length, 1);
}

/* Обновление не меняет id/createdAt, меняет updatedAt и значения. */
{
  const before = T.list()[0];
  const updated = T.update(before.id, { name: 'Автомат C16 — кухня', values: { I: 20 } });
  assert.equal(updated.ok, true);
  assert.equal(updated.item.id, before.id);
  assert.equal(updated.item.createdAt, before.createdAt);
  assert.equal(updated.item.name, 'Автомат C16 — кухня');
  assert.deepEqual(updated.item.values, { I: 20 });
  assert.ok(updated.item.updatedAt >= before.updatedAt);
}

/* Поиск/получение и удаление. */
{
  const id = T.list()[0].id;
  assert.equal(T.get(id).name, 'Автомат C16 — кухня');
  assert.equal(T.get('missing'), null);
  assert.equal(T.remove(id).ok, true);
  assert.equal(T.list().length, 0);
  assert.equal(T.remove(id).ok, false, 'повторное удаление сообщает об ошибке');
}

/* Повреждённый JSON и не-массив не ломают загрузку. */
{
  localStorage.setItem(T.KEY, '{bad json');
  assert.deepEqual(T.list(), []);
  localStorage.setItem(T.KEY, '{"not":"array"}');
  assert.deepEqual(T.list(), []);
  localStorage.setItem(T.KEY, JSON.stringify([
    null,
    { id: 'x', name: '', toolId: '' },
    { id: 'ok', name: 'Корректный', toolId: 'mcb', values: { I: 10 } }
  ]));
  const list = T.list();
  assert.equal(list.length, 1, 'некорректные записи пропускаются');
  assert.equal(list[0].name, 'Корректный');
}

/* Переполнение/недоступность хранилища возвращает ошибку, не теряя данные. */
{
  localStorage.removeItem(T.KEY);
  const original = localStorage.setItem;
  localStorage.setItem = () => { throw new Error('QuotaExceeded'); };
  const failed = T.create({ name: 'Не сохранится', toolId: 'mcb', values: { I: 14 } });
  localStorage.setItem = original;
  assert.equal(failed.ok, false);
  assert.match(failed.error, /хранилище/i);
  assert.equal(T.list().length, 0);
}

/* UI: одна кнопка «Шаблоны» сразу после поиска; диалог и сохранение только в расчёте. */
{
  const html = fs.readFileSync(path.join(ROOT, 'src', 'index.html'), 'utf8');
  const ui = fs.readFileSync(path.join(ROOT, 'src', 'ui.js'), 'utf8');
  const header = html.slice(html.indexOf('<header>'), html.indexOf('</header>'));
  const qAt = header.indexOf('id="q"');
  const tplAt = header.indexOf('id="tpl"');
  const protoAt = header.indexOf('id="proto"');
  assert.ok(qAt > 0 && tplAt > qAt && protoAt > tplAt, 'кнопка «Шаблоны» стоит после строки поиска и перед «Протоколы»');
  assert.ok(html.indexOf('<script src="templates.js"') < html.indexOf('<script src="ui.js"'), 'модуль шаблонов загружается до ui.js');
  assert.match(html, /\.templates-dialog\{width:min\(760px,95vw\)/);
  assert.match(ui, /function templateScreenContext\(\)/);
  assert.match(ui, /panel\.querySelector\('\.fields \[data-k\]'\)/, 'сохранение проверяет, что на экране открыт расчёт');
  assert.match(ui, /currentView\(\)/, 'в справочнике сохранение отключается даже при сохранённом cur');
  assert.match(ui, /Сохранение недоступно/);
  assert.match(ui, /id="tplSave"[^>]*disabled/, 'вне расчёта кнопка сохранения заблокирована');
  assert.match(ui, /function openTemplatesDialog\(\)/);
  assert.match(ui, /function loadTemplate\(tpl,d\)/);
  assert.match(ui, /openTool\(tool\.id,snap\.v,\{restore:true,snapshot:snap,returnSnapshot:currentSnap,clearReturnStack:!currentSnap,templateNotice:notice\}\)/);
  assert.match(ui, /Загружен шаблон/);
  assert.match(ui, /clearReturnStack/, 'при открытии шаблона из другого окна стек возврата не тянет старый расчёт');
}

console.log('Шаблоны исходных данных: создание, обновление, удаление, алиасы и кнопка в шапке — PASS');
