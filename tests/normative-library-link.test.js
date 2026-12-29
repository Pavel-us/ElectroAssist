'use strict';
/* Связь нормативной справки расчёта с читалкой: без плагина кнопок нет,
 * с установленным плагином появляются ссылки на документ и конкретную таблицу. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const store = new Map();
global.localStorage = {
  getItem: key => store.has(key) ? store.get(key) : null,
  setItem: (key, value) => store.set(key, String(value)),
  removeItem: key => store.delete(key)
};
global.window = global;
global.APP_CONFIG = {version: '1.2.5'};
for (const file of ['iec-ampacity-db', 'iec-installation-catalog', 'pue-normative-data', 'motor-data', 'iec-motor-data', 'normative-extra-data', 'normative-extra', 'normative-links', 'iec-reference', 'iec-reference-view']) {
  require(path.join(ROOT, 'src', file + '.js'));
}
const plugins = require(path.join(ROOT, 'src', 'plugins.js'));
const reader = require(path.join(ROOT, 'src', 'library-reader.js'));
const core = require(path.join(ROOT, 'src', 'core.js'));
const N = require(path.join(ROOT, 'src', 'normative.js'));
require(path.join(ROOT, 'src', 'core2.js'));
const blocks = require(path.join(ROOT, 'src', 'result-blocks.js'));
const links = require(path.join(ROOT, 'src', 'normative-links.js'));
const fixture = fs.readFileSync(path.join(__dirname, 'fixtures', 'demo-library.eaplug.json'), 'utf8');

N.save({profile: 'pue', mode: 'database', revision: '', ampacityCsv: '', criteriaCsv: '', maxVoltageDrop: '', tripMultiplier: '', region: '', notes: ''});
const loop = core.T.find(tool => tool.id === 'loop');
const loopValues = core.vals(loop, {});
const tableTool = core.T.find(tool => tool.id === 'cable_sizing_full');

/* 1. Без плагина разметка не меняется: кнопок библиотеки нет. */
{
  const block = blocks.normativeBlock(loop, loopValues);
  assert.ok(block && block.html.includes('Нормативная справка'));
  assert.ok(!block.html.includes('ea-lib-open-link'), 'без плагина ссылка в библиотеку не показывается');
  assert.ok(!links.renderBody(tableTool).includes('ea-lib-open-link'), 'без плагина у таблиц нет ссылки в библиотеку');
}

/* 2. С включённым плагином появляются ссылки на документ и таблицу. */
{
  const installed = plugins.installJson(fixture);
  assert.equal(installed.ok, true, JSON.stringify(installed.errors));
  const block = blocks.normativeBlock(loop, loopValues);
  assert.match(block.html, /ea-lib-open-link/, 'в нормативной справке есть кнопка открытия документа');
  assert.match(block.html, /data-lib-plugin="demo-library"/);
  assert.match(block.html, /data-lib-document="demo-panel"/);
  assert.match(block.html, /Открыть в библиотеке/);
  const resolved = plugins.resolveReference({aliases: ['ПУЭ'], table: '1.3.6'});
  assert.ok(resolved && resolved.sectionId === 'spec');
  const tableLink = reader.linkHtml({aliases: ['ПУЭ'], table: '1.3.6'}, 'Открыть таблицу в библиотеке');
  assert.match(tableLink, /data-lib-section="spec"/);
  const body = links.renderBody(tableTool);
  assert.match(body, /ea-lib-open-link/, 'у числовой таблицы ПУЭ есть кнопка библиотеки');
  assert.match(body, /data-lib-plugin="demo-library"/);
}

/* 3. Отключение плагина снова убирает кнопки. */
{
  plugins.setEnabled('demo-library', false);
  const block = blocks.normativeBlock(loop, loopValues);
  assert.ok(!block.html.includes('ea-lib-open-link'), 'отключённый плагин не добавляет ссылки');
  plugins.remove('demo-library');
}

console.log('Связь расчётов с библиотекой: ссылки на документ и таблицу появляются только с плагином — PASS');
