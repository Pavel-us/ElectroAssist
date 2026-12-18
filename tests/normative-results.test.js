'use strict';
/* Единый блок нормативной справки под результатом: видимая строка статуса,
 * один сворачиваемый блок, ссылки на числовые таблицы ПУЭ и сохранение
 * нормативной основы в журнале/протоколе. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const src = path.join(__dirname, '..', 'src');
const store = new Map();
global.localStorage = {
  getItem: k => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: k => store.delete(k)
};
global.window = global;
for (const f of ['iec-ampacity-db', 'iec-installation-catalog', 'pue-normative-data', 'motor-data', 'iec-motor-data',
  'normative-extra-data', 'normative-extra', 'normative-links', 'pue-index', 'pue-reader', 'pue-reference-view',
  'iec-reference', 'iec-reference-view']) require(path.join(src, f + '.js'));
const { T } = require(path.join(src, 'core2.js'));
global.T = T;
require(path.join(src, 'normative.js'));
require(path.join(src, 'normative-tool-profiles.js'));
const blocks = require(path.join(src, 'result-blocks.js'));
const N = global.EANormative;
N.save({profile: 'pue', mode: 'database', revision: '', ampacityCsv: '', criteriaCsv: '', maxVoltageDrop: '', tripMultiplier: '', region: '', notes: ''});

const cable = T.find(t => t.id === 'cable_sizing_full');
const data = blocks.normativeFor(cable, cable.v || {});
assert.ok(data, 'нормативная сводка строится для расчёта');
assert.equal(data.profileId, 'pue');
assert.match(data.profile, /ПУЭ/);
assert.ok(Array.isArray(data.standards) && data.standards.length > 0, 'документы нормативной основы');
assert.ok(data.revision, 'редакция встроенных данных');
assert.ok(data.pue && data.pue.paragraphs > 0, 'учтены требования ПУЭ');
assert.ok(data.tables.length > 0, 'учтены числовые таблицы расчёта');
assert.ok(data.tables.some(x => /ПУЭ/.test(x.standard) && /^\d+\.\d+\.\d+$/.test(x.table)), 'таблицы ПУЭ перечислены с номерами');

const drop = T.find(t => t.id === 'cablebydrop');
const compact = blocks.normativeForJournal(drop, drop.v || {});
assert.ok(compact && compact.version === 2, 'компактная сводка для журнала');
assert.deepEqual(compact.puePoints, ['3.3.59', '3.4.5', '7.2.26', '7.7.14', '7.7.38'], 'в журнал попадают только пункты ПУЭ');
assert.equal(compact.standards.length, 0, 'для профиля ПУЭ пространные документы не дублируются');
assert.ok(!('tables' in compact), 'перечень числовых таблиц не попадает в журнал');

const block = blocks.normativeBlock(cable, cable.v || {});
assert.ok(block && block.html.includes('Нормативная основа:'), 'видимая строка статуса');
assert.ok(block.html.includes('Нормативная справка'), 'один сворачиваемый блок справки');
assert.equal((block.html.match(/<details class="rb-block rb-normative"/g) || []).length, 1, 'блок нормативной справки ровно один');
assert.ok(block.html.includes('Нормативные документы'), 'список документов один раз внутри справки');
assert.ok(block.html.includes('Числовые таблицы, используемые в расчёте'), 'числовые таблицы внутри справки');
assert.ok(/data-pue-chapter="1\.3"[^>]*data-pue-anchor="1\.3\.4"/.test(block.html), 'ссылка на таблицу ПУЭ 1.3.4');
assert.ok(/class="rb-pue-table-link"/.test(block.html), 'кнопка перехода к таблице ПУЭ');
assert.ok(block.html.includes('data-pue-tool="cable_sizing_full"'), 'кнопка открытия требований ПУЭ');
assert.ok(!/https?:\/\//.test(block.html), 'в блоке нет внешних URL');
assert.ok(!/О статусе нормативных данных/.test(block.html), 'старый дублирующий блок не выводится');

const emptyTablesTool = T.find(t => {
  if (!t || t.s === 'faults') return false;
  const d = blocks.normativeFor(t, t.v || {});
  return d && d.tableCount === 0;
});
if (emptyTablesTool) {
  const html = blocks.normativeBlock(emptyTablesTool, emptyTablesTool.v || {}).html;
  assert.ok(!html.includes('Числовые таблицы, используемые в расчёте'), 'без числовых таблиц подраздел не выводится');
}
assert.equal(blocks.normativeFor({id: 'fault_vfd', s: 'faults'}, {}), null);

const ui = fs.readFileSync(path.join(src, 'ui.js'), 'utf8');
assert.ok(ui.includes('norm-context norm-context-compact'), 'в полях компактная строка норм');
assert.ok(!/norm-result-warning|О статусе нормативных данных|numericLinksHtml|tableBindingHtml/.test(ui), 'в результатах нет старых дублирующих блоков');

const journal = fs.readFileSync(path.join(src, 'journal.js'), 'utf8');
assert.ok(journal.includes('normativeForJournal'), 'журнал сохраняет компактную нормативную сводку');
assert.ok(/outputsDetailed,normative\}/.test(journal), 'нормативная сводка сохраняется в записи журнала');
assert.ok(journal.includes('puePoints') && journal.includes('Пункты ПУЭ'), 'в протоколе выводятся пункты ПУЭ');
assert.ok(!/Числовые таблицы/.test(journal.slice(journal.indexOf('function renderNormative('), journal.indexOf('function tabs('))), 'таблицы не раздувают протокол');
assert.ok(journal.includes('function renderNormative(') && journal.includes('report-normative'), 'протокол печатает нормативную основу');
assert.ok(journal.includes('renderNormative(x)'), 'карточка результата использует renderNormative');
assert.ok(journal.includes('Нормативная основа') && journal.includes('normativeSummaryText(x.normative)'), 'нормативная основа есть в списке/таблице журнала');
assert.ok(journal.includes("'Нормативная основа']"), 'колонка нормативной основы в CSV/TSV');

console.log(`Нормативная справка: один блок, ${data.tables.length} числовых таблиц, ссылки ПУЭ и сохранение в журнал/протокол — PASS`);
