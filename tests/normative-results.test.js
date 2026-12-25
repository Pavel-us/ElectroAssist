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
  'normative-extra-data', 'normative-extra', 'normative-links', 'iec-reference', 'iec-reference-view']) require(path.join(src, f + '.js'));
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
assert.ok(!Object.prototype.hasOwnProperty.call(data, 'pue'), 'в публичной версии нет данных читалки ПУЭ');
assert.ok(data.tables.length > 0, 'учтены числовые таблицы расчёта');
assert.ok(data.tables.some(x => /ПУЭ/.test(x.standard) && /^\d+\.\d+\.\d+$/.test(x.table)), 'таблицы ПУЭ перечислены с номерами');

const drop = T.find(t => t.id === 'cablebydrop');
const compact = blocks.normativeForJournal(drop, drop.v || {});
assert.ok(compact && compact.version === 2, 'компактная сводка для журнала');
assert.ok(!Object.prototype.hasOwnProperty.call(compact, 'puePoints'), 'в публичной версии пункты ПУЭ из читалки не подставляются');
assert.equal(compact.standards.length, 0, 'для профиля ПУЭ пространные документы не дублируются');
assert.ok(!('tables' in compact), 'перечень числовых таблиц не попадает в журнал');

const block = blocks.normativeBlock(cable, cable.v || {});
assert.ok(block && block.html.includes('Нормативная основа:'), 'видимая строка статуса');
assert.ok(block.html.includes('Нормативная справка'), 'один сворачиваемый блок справки');
assert.equal((block.html.match(/<details class="rb-block rb-normative"/g) || []).length, 1, 'блок нормативной справки ровно один');
assert.ok(block.html.includes('Нормативные документы'), 'список документов один раз внутри справки');
assert.ok(block.html.includes('Числовые таблицы, используемые в расчёте'), 'числовые таблицы внутри справки');
assert.ok(!/data-pue-chapter|data-pue-anchor|rb-pue-table-link|data-pue-tool/.test(block.html), 'в публичной версии нет кнопок удалённой читалки ПУЭ');
assert.ok(block.html.includes('табл. 1.3.4'), 'номер используемой таблицы остаётся в числовой справке');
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
const colorTool = T.find(t => t.id === 'color');
const capMarkingTool = T.find(t => t.id === 'cap_marking');
for (const markingTool of [colorTool, capMarkingTool]) {
  assert.equal(markingTool.thInNormative, true, markingTool.id + ' keeps its long method note in the normative block');
  const markingBlock = blocks.normativeBlock(markingTool, markingTool.v || {});
  assert.ok(markingBlock && markingBlock.html.includes('Нормативная справка') && markingBlock.html.includes('Методика и нормативная основа'), markingTool.id + ' method note is inside the collapsible normative help');
}
assert.ok(blocks.normativeBlock(colorTool, colorTool.v || {}).html.includes('Цветовой код постоянных резисторов'), 'colour code GOST explanation is inside the normative block');
for (const id of ['resistance_temperature_correction', 'resistance_tcr_two_point', 'winding_temperature_resistance', 'temperature_correction_expansion']) {
  const tool = T.find(item => item.id === id);
  assert.equal(N.normativeClass(tool), 'linked', id + ' is linked to temperature-correction normative references');
  const html = blocks.normativeBlock(tool, tool.v || {}).html;
  assert.match(html, /Нормативные ориентиры/, id + ' shows temperature-correction normative guidance');
  assert.ok(html.includes('ГОСТ 183-74') && html.includes('ПУЭ') && html.includes('ГОСТ 6651-2009'), id + ' lists Russian standards and PUE');
  assert.ok(!html.includes('IEC 60364-5-52:2009'), id + ' does not show unrelated cable-table revision');
}
for (const markingTool of [colorTool, capMarkingTool]) {
  const html = blocks.normativeBlock(markingTool, markingTool.v || {}).html;
  assert.ok(!html.includes('профиль не выбран'), markingTool.id + ' norm-free status does not claim a missing profile');
  assert.ok(!html.includes('нормативно не нормируется'), markingTool.id + ' norm-free status uses clear wording');
  assert.ok(html.includes('норматив не применяется · кодировка/маркировка'), markingTool.id + ' status names the reference coding category');
  assert.ok(html.includes('Нормативный предел для этого расчёта не применяется'), markingTool.id + ' footer explains norm-free status');
}

// Полные тексты стандартов не поставляются, поэтому норм-свободный расчёт
// не показывает ссылки на документы из удалённой читалки.
{
  const point = T.find(t => t.id === 'lighting_point');
  const html = blocks.normativeBlock(point, point.v || {}).html;
  assert.ok(!/документы по теме привязаны справочно/.test(html), 'нет ссылок на удалённый справочник документов');
  assert.ok(html.includes('норматив не применяется'), 'норм-свободный статус остаётся понятным');
}
// Предупреждение «результат не подтверждён: стандарт отсутствует в базе» не выводится в расчётах.
for (const id of ['cable_sizing_full', 'cable_ampacity_correct', 'rcd_type_select', 'spd_check', 'insnorm']) {
  const tool = T.find(t => t.id === id);
  if (!tool) continue;
  for (const profile of ['iec', 'pue']) {
    N.save({profile, mode: 'database', revision: '', ampacityCsv: '', criteriaCsv: '', maxVoltageDrop: '', tripMultiplier: '', region: '', notes: ''});
    const html = (blocks.normativeBlock(tool, tool.v || {}) || {}).html || '';
    assert.ok(!html.includes('результат не подтверждён: стандарт отсутствует в базе'), id + ': убрано предупреждение об отсутствии стандарта');
    assert.ok(!html.includes('в базе отсутствует, результат не подтверждён'), id + ': убрана пометка отсутствующего стандарта');
  }
}
N.save({profile: 'pue', mode: 'database', revision: '', ampacityCsv: '', criteriaCsv: '', maxVoltageDrop: '', tripMultiplier: '', region: '', notes: ''});

const ui = fs.readFileSync(path.join(src, 'ui.js'), 'utf8');
assert.ok(ui.includes('norm-context norm-context-compact'), 'в полях компактная строка норм');
assert.ok(!/norm-result-warning|О статусе нормативных данных|numericLinksHtml|tableBindingHtml/.test(ui), 'в результатах нет старых дублирующих блоков');

const journal = fs.readFileSync(path.join(src, 'journal.js'), 'utf8');
assert.ok(journal.includes('normativeForJournal'), 'журнал сохраняет компактную нормативную сводку');
assert.ok(/outputsDetailed,normative\}/.test(journal), 'нормативная сводка сохраняется в записи журнала');
assert.ok(!journal.includes('puePoints') && !journal.includes('Пункты ПУЭ'), 'в публичной версии журнал не выводит пункты удалённой читалки ПУЭ');
assert.ok(!/Числовые таблицы/.test(journal.slice(journal.indexOf('function renderNormative('), journal.indexOf('function tabs('))), 'таблицы не раздувают протокол');
assert.ok(journal.includes('function renderNormative(') && journal.includes('report-normative'), 'протокол печатает нормативную основу');
assert.ok(journal.includes('renderNormative(x)'), 'карточка результата использует renderNormative');
assert.ok(journal.includes('Нормативная основа') && journal.includes('normativeSummaryText(x.normative)'), 'нормативная основа есть в списке/таблице журнала');
assert.ok(journal.includes("'Нормативная основа']"), 'колонка нормативной основы в CSV/TSV');

// Профиль ПУЭ не подставляет стандарты IEC и кабельные главы другим расчётам.
N.save({profile: 'pue', mode: 'database', revision: '', ampacityCsv: '', criteriaCsv: '', maxVoltageDrop: '', tripMultiplier: '', region: '', notes: ''});
{
  const parallel = T.find(t => t.id === 'transformer_parallel_compat');
  const result = parallel.fn({ g1: 'Dyn11', g2: 'Dyn11', U1: 10000, U2: 10000, V1: 400, V2: 400, uk1: 6, uk2: 6, S1: 630, S2: 400, tol: 10, tolRatio: 0.5 });
  const sourceRow = result.find(r => r[0] === 'Источники');
  assert.ok(sourceRow && /ПУЭ/.test(sourceRow[1]) && !/IEC|60076/.test(sourceRow[1]), 'источники трансформаторов в профиле ПУЭ ссылаются на ПУЭ, а не на IEC 60076');
  const parallelData = blocks.normativeFor(parallel, parallel.v || {});
  assert.ok(parallelData.standards.length > 0 && parallelData.standards.every(q => !q.missing && /ПУЭ|ГОСТ|Применимые/.test(q.standard)), 'документы профиля ПУЭ без IEC и без ложного «не реализован»');
  assert.ok(parallelData.standards.some(q => /ПУЭ, гл\. 1\.8/.test(q.standard)), 'для параллельной работы указана ПУЭ гл. 1.8');
  assert.ok(!parallelData.standards.some(q => /IEC 60076|гл\. 1\.3/.test(q.standard)), 'кабельная глава и IEC 60076 не подставляются');
  assert.equal(parallelData.tables.length, 0, 'IEC-таблицы не подставляются в профиль ПУЭ');
  assert.ok(!parallelData.pue, 'нерелевантные пункты ПУЭ не выводятся');
  const parallelHtml = blocks.normativeBlock(parallel, parallel.v || {}).html;
  assert.ok(!/IEC 60076|IEC 60909|гл\. 1\.3|Для подбора кабеля|Норматив не реализован/.test(parallelHtml), 'в блоке нет чужого стандарта и кабельной справки');
}
for (const tool of T) {
  if (!tool || tool.s === 'faults') continue;
  const summary = blocks.normativeFor(tool, tool.v || {});
  if (!summary) continue;
  assert.ok((summary.tables || []).every(x => /ПУЭ/i.test(x.standard)), tool.id + ': в профиле ПУЭ только таблицы ПУЭ');
  for (const q of summary.standards || []) {
    if (q.missing) continue;
    const standard = String(q.standard || '').replace(/ГОСТ\s+(IEC|ISO|Р МЭК)/g, '');
    assert.ok(!/\b(IEC|ISO|EN)\s*\d/.test(standard), tool.id + ': в профиле ПУЭ не должно быть стандарта другого профиля: ' + q.standard);
  }
}
N.save({profile: 'iec', mode: 'database', revision: '', ampacityCsv: '', criteriaCsv: '', maxVoltageDrop: '', tripMultiplier: '', region: '', notes: ''});
console.log(`Нормативная справка: один блок, ${data.tables.length} числовых таблиц, без читалок ПУЭ и сохранение в журнал/протокол — PASS`);
