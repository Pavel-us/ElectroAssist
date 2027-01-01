'use strict';
/* Оценочный режим без нормативных таблиц: quick, cablebybreaker, cablebydrop.
 * Проверяем независимость от профиля IEC/ПУЭ, отсутствие обращений к
 * EANormative и явную маркировку результата. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.resolve(__dirname, '..');
const store = new Map();
global.localStorage = {
  getItem: k => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: k => store.delete(k)
};
global.window = global;
for (const file of ['iec-ampacity-db', 'iec-installation-catalog', 'pue-normative-data', 'normative-extra-data', 'normative-extra', 'normative-links']) {
  try { require(path.join(ROOT, 'src', file + '.js')); } catch (_) {}
}
const core = require(path.join(ROOT, 'src', 'core.js'));
const core2 = require(path.join(ROOT, 'src', 'core2.js'));
const blocks = require(path.join(ROOT, 'src', 'result-blocks.js'));
require(path.join(ROOT, 'src', 'normative.js'));
const N = global.EANormative;
const setProfile = profile => N.save({
  profile, mode: 'database', revision: '', ampacityCsv: '', criteriaCsv: '',
  maxVoltageDrop: '', tripMultiplier: '', region: '', notes: ''
});
const byId = id => core.T.find(tool => tool.id === id);
const IDS = ['quick', 'cablebybreaker', 'cablebydrop', 'cable_sizing_full', 'cablebywire', 'cablemulti', 'cable_protect', 'cable_ampacity_correct', 'cablesc', 'mcb', 'loop', 'conduitfill', 'harmonics_thd', 'voltage_imbalance', 'current_imbalance', 'power_quality_check', 'emergency_lighting', 'insnorm', 'kip_channel_error', 'metrology_error_budget_full', 'motor_nec_430', 'motor_select', 'motor_losses_iec_60034_2_2'];
const marker = 'Оценочный расчёт — нормативные таблицы IEC/ПУЭ не применены';
const rowsSnapshot = rows => JSON.stringify(rows.map(r => [r[0], typeof r[1] === 'number' ? +r[1].toFixed(9) : r[1], r[2], r[3], r[4] && r[4].code]));

const STAGE1 = ['cable_sizing_full', 'cablebywire', 'cablemulti', 'cable_protect', 'cable_ampacity_correct', 'cablesc'];
const STAGE2 = ['mcb', 'loop', 'conduitfill'];
const STAGE3 = ['harmonics_thd', 'voltage_imbalance', 'current_imbalance', 'power_quality_check', 'emergency_lighting', 'insnorm', 'kip_channel_error', 'metrology_error_budget_full'];
const STAGE4 = ['motor_nec_430', 'motor_select', 'motor_losses_iec_60034_2_2'];
for (const id of IDS) {
  const tool = byId(id);
  assert.equal(tool.estimate, true, id + ': инструмент поддерживает оценочный режим');
}
const expectedMain = {
  cable_sizing_full: ['I', 'U', 'ph', 'L', 'du', 'mat'],
  cablebywire: ['S', 'mat', 'U', 'ph', 'L', 'du'],
  cablemulti: ['I', 'U', 'ph', 'cos', 'L', 'mat', 'drop'],
  cable_protect: ['Ib', 'In', 'S', 'mat'],
  cable_ampacity_correct: ['Ib', 'In', 'S', 'mat'],
  cablesc: ['U', 'Zs', 'L', 'S', 'Sn', 'mat', 'ph'],
  mcb: ['I', 'S', 'mat'],
  loop: ['U', 'Z', 'In', 'n'],
  conduitfill: ['n1', 'd1', 'D', 'limit'],
  harmonics_thd: ['H', 'mode', 'kind'],
  voltage_imbalance: ['utype', 'Uab', 'Ubc', 'Uca', 'mode'],
  current_imbalance: ['Ia', 'Ib', 'Ic'],
  power_quality_check: ['Unom', 'U1', 'U2', 'U3', 'fnom', 'f'],
  emergency_lighting: ['n', 'P', 't'],
  insnorm: ['U', 'R', 'Rm'],
  kip_channel_error: ['span', 'eSensor', 'eTx', 'eAI', 'eDisplay'],
  metrology_error_budget_full: ['x', 'ref', 'cls', 'res'],
  motor_nec_430: ['phase', 'hp', 'V', 'Ifl'],
  motor_select: ['Pload', 'poles', 'U', 'ph'],
  motor_losses_iec_60034_2_2: ['P2', 'Ps', 'Pr', 'Pfw', 'PFe', 'PLL']
};
for (const id of [...STAGE1, ...STAGE2, ...STAGE3, ...STAGE4]) {
  const tool = byId(id);
  const active = core2.applicableFields(tool, { ...core.vals(tool), calcMode: 'estimate' }).map(field => field[0]);
  assert.deepEqual(active, expectedMain[id], id + ': минимальные поля оценочного режима');
  for (const key of tool.estimateAdvanced || []) {
    const state = { ...core.vals(tool), calcMode: 'estimate', advOpen: true };
    if (key === 'condT') state.insul = 'custom';
    assert.equal(core2.fieldApplicable(tool, state, key), true, id + ': расширенное поле оценки доступно: ' + key);
    assert.equal(core2.fieldApplicable(tool, { ...core.vals(tool), calcMode: 'estimate' }, key), false, id + ': расширенное поле оценки скрыто по умолчанию: ' + key);
  }
}

/* Результат не зависит от выбранного профиля IEC/ПУЭ: таблицы не используются. */
for (const id of IDS) {
  const tool = byId(id);
  setProfile('pue');
  const pue = tool.fn(core.vals(tool, { calcMode: 'estimate' }));
  setProfile('iec');
  const iec = tool.fn(core.vals(tool, { calcMode: 'estimate' }));
  assert.equal(rowsSnapshot(pue), rowsSnapshot(iec), id + ': оценка одинакова при профилях ПУЭ и IEC');
  assert.ok(pue.some(r => r[1] === marker), id + ': результат явно сообщает, что нормативные таблицы не применены');
  assert.ok(!pue.some(r => r[4] && r[4].code === 'cable.source.ampacity_table'), id + ': нет строки источника табличного тока');
  assert.ok(!pue.some(r => /^Источник допустимого тока$/i.test(String(r[0]))), id + ': нет нормативного источника тока');
  for (const row of pue) {
    assert.ok(Array.isArray(row) && row[4] && row[4].kind && row[4].code, id + ': все строки оценки типизированы');
  }
  const normal = tool.fn(core.vals(tool));
  assert.ok(!normal.some(r => r[1] === marker), id + ': обычный расчёт остаётся нормативным');
}

/* Во время оценочной ветки нормативный API вообще не должен вызываться. */
{
  const saved = global.EANormative;
  let touched = 0;
  global.EANormative = new Proxy({}, { get() { touched += 1; throw new Error('EANormative accessed'); } });
  try {
    for (const id of IDS) {
      const tool = byId(id);
      const values = core.vals(tool, { calcMode: 'estimate' });
      const rows = tool.fn(values);
      assert.ok(rows.some(r => r[1] === marker), id + ': оценка работает без EANormative');
      if (typeof tool.chart === 'function') {
        const chart = tool.chart(values);
        assert.ok(chart && Array.isArray(chart.series), id + ': график оценки строится без EANormative');
      }
    }
    assert.equal(touched, 0, 'оценочная ветка не обращалась к EANormative');
  } finally {
    global.EANormative = saved;
  }
}

/* Оценочные числа: быстрый расчёт по умолчанию выбирает сечение по плотности 6 А/мм². */
{
  const quick = byId('quick');
  const rows = quick.fn(core.vals(quick, { P: 7.5, U: 380, ph: 3, cos: 1, L: 30, mat: 'cu', insul: 'pvc', calcMode: 'estimate' }));
  const value = label => {
    const row = rows.find(r => r[0] === label);
    assert.ok(row, 'строка «' + label + '» есть');
    return row[1];
  };
  assert.equal(value('Сечение (оценка)'), 4);
  assert.equal(value('Автомат (предварительно)'), 16);
  assert.equal(value('Оценочный допустимый ток сечения'), 24);
  assert.ok(Math.abs(value('Ток') - 7.5 * 1000 / (Math.sqrt(3) * 380)) < 1e-9);
}

/* UI: оценочный профиль выбирается в общем списке «Какие нормы использовать?». */
{
  const ui = fs.readFileSync(path.join(ROOT, 'src', 'ui.js'), 'utf8');
  const html = fs.readFileSync(path.join(ROOT, 'src', 'index.html'), 'utf8');
  assert.match(ui, /function estimateModeActive/);
  assert.match(ui, /value="estimate"/);
  assert.match(ui, /Оценочный расчёт \(без таблиц\)/);
  assert.match(ui, /ea\.estimateMode\.v1/);
  assert.match(ui, /setEstimateModeEnabled/);
  assert.match(ui, /estimateModeEnabled\(\)/);
  assert.ok(!/id="estimateToggle"/.test(ui), 'переключателя в панели инструмента нет');
  assert.ok(!/estimateToggleHtml/.test(ui), 'старого переключателя в панели нет');
  assert.ok(!/estimateBannerHtml/.test(ui), 'лишний баннер над результатом удалён');
  assert.ok(!/\.estimate-banner/.test(html), 'стиль баннера удалён');
  assert.ok(!/id="normEstimateMode"/.test(ui), 'отдельного чекбокса в настройках нет');
  assert.ok(!/\.norm-estimate-option/.test(html), 'стиль чекбокса удалён');
  assert.match(ui, /estimateUnavailableHtml/);
  assert.match(ui, /Расчёт недоступен в оценочном профиле/);
  assert.match(ui, /toolAvailableInCurrentProfile/);
  assert.match(ui, /menuTreeForCurrentProfile/);
  assert.match(ui, /profileVisible/);
  assert.match(ui, /estimateFields\.includes\(k\)/);
  assert.match(ui, /estimateAdvanced\.includes\(k\)/);
  assert.match(ui, /isTableTool\(t\.id\)/);
  assert.match(ui, /advFieldsAvailable/);
  assert.match(html, /\.estimate-unavailable/);

  const estTool = { id: 'quick', s: 'sil', v: { calcMode: 'estimate' } };
  assert.equal(blocks.resultSource(estTool, null).text, 'Оценка без таблиц');
  const block = blocks.normativeBlock(estTool, { calcMode: 'estimate' });
  assert.equal(block.cls, 'estimate');
  assert.match(block.html, /нормативные таблицы IEC\/ПУЭ не применены/i);
  assert.equal(blocks.normativeForJournal(estTool, { calcMode: 'estimate' }).profileId, 'estimate');
  assert.equal(blocks.normativeFor(estTool, { calcMode: 'estimate' }).profileId, 'estimate');
}

/* Явный отказ: 29 нормативных инструментов скрываются в оценочном профиле и доступны в IEC/ПУЭ. */
{
  const refused = core.T.filter(t => t.estimateRefusal);
  assert.equal(refused.length, 29, '29 инструментов имеют явный отказ в оценочном профиле');
  assert.ok(global.EAEstimate && typeof global.EAEstimate.isAvailable === 'function');
  localStorage.removeItem('ea.estimateMode.v1');
  window.EAEstimateProfileActive = false;
  assert.equal(global.EAEstimate.isAvailable('rtd'), true, 'в IEC/ПУЭ инструмент доступен');
  localStorage.setItem('ea.estimateMode.v1', '1');
  window.EAEstimateProfileActive = true;
  assert.equal(global.EAEstimate.isAvailable('rtd'), false, 'в оценочном профиле отказ скрыт');
  assert.equal(global.EAEstimate.isAvailable('quick'), true, 'поддерживаемая оценка остаётся доступной');
  assert.equal(global.EAEstimate.isAvailable('motor_select'), true, 'инструмент оценочной ветки не скрывается');
  assert.match(global.EAEstimate.refusalReason('rtd'), /паспортные данные/);
  const rtd = core.T.find(t => t.id === 'rtd');
  const refusalRows = rtd.fn(core.vals(rtd, { calcMode: 'estimate' }));
  assert.ok(refusalRows.some(r => /недоступен в оценочном профиле/i.test(String(r[1]))), 'прямое открытие отказа объясняет причину');
  assert.match(refusalRows.map(r => String(r[1])).join(' '), /Переключитесь на IEC или ПУЭ\/ГОСТ/);
  assert.equal(core2.applicableFields(rtd, { ...core.vals(rtd), calcMode: 'estimate' }).length, 0, 'поля отказа скрыты');
  localStorage.removeItem('ea.estimateMode.v1');
  window.EAEstimateProfileActive = false;
}

/* Формульные инструменты под глобальным оценочным профилем тоже не показывают норму. */
{
  localStorage.setItem('ea.estimateMode.v1', '1');
  window.EAEstimateProfileActive = true;
  const formulaTool = core.T.find(t => t.id === 'motor_measurements');
  const formulaBlock = blocks.normativeBlock(formulaTool, core.vals(formulaTool));
  assert.equal(formulaBlock.cls, 'estimate', 'формульный расчёт под оценочным профилем не показывает нормативный блок');
  assert.equal(blocks.resultSource(formulaTool, { relevant: true, available: true, profile: { short: 'IEC' }, profileId: 'iec' }).text, 'Оценка без таблиц');
  assert.equal(blocks.normativeForJournal(formulaTool, core.vals(formulaTool)).profileId, 'estimate');
  localStorage.removeItem('ea.estimateMode.v1');
  window.EAEstimateProfileActive = false;
  assert.equal(blocks.normativeBlock(formulaTool, core.vals(formulaTool)).cls === 'estimate', false, 'в IEC/ПУЭ нормативный блок возвращается');
}

/* В оценочном профиле у поддерживаемых инструментов скрыты лишние поля. */
{
  const quick = byId('quick');
  assert.deepEqual(quick.estimateFields, ['P', 'U', 'ph', 'cos', 'L', 'mat', 'insul', 'kt']);
  for (const key of quick.estimateFields) {
    assert.equal(core2.fieldApplicable(quick, { ...core.vals(quick), calcMode: 'estimate' }, key), true, 'quick estimate field visible: ' + key);
  }
  const cb = byId('cablebybreaker');
  assert.ok(cb.estimateFields.includes('install') && !cb.estimateFields.includes('std'), 'cablebybreaker keeps estimate fields and drops std');
  const cbEstimate = { ...core.vals(cb), calcMode: 'estimate', advOpen: true };
  assert.equal(core2.fieldApplicable(cb, cbEstimate, 'std'), false, 'std hidden in estimate mode even with advanced open');
  assert.equal(core2.fieldApplicable(cb, { ...core.vals(cb), advOpen: true }, 'std'), true, 'std still available in normative mode');
  for (const key of cb.estimateFields) {
    const state = { ...core.vals(cb), calcMode: 'estimate', advOpen: true };
    if (key === 'condT') state.insul = 'custom';
    assert.equal(core2.fieldApplicable(cb, state, key), true, 'cablebybreaker estimate field visible: ' + key);
  }
  assert.deepEqual(cb.estimateAdvanced, ['curve', 'cos', 'temp', 'insul', 'condT', 'xkm', 'group', 'install']);
  assert.deepEqual(cb.f.map(field => field[0]).filter(key => core2.fieldApplicable(cb, { ...core.vals(cb), calcMode: 'estimate' }, key)), ['In', 'U', 'ph', 'mat', 'L', 'du'], 'cablebybreaker estimate main fields are minimal');
  for (const key of cb.estimateAdvanced) {
    assert.equal(core2.fieldApplicable(cb, { ...core.vals(cb), calcMode: 'estimate' }, key), false, 'estimate advanced field hidden by default: ' + key);
    const openState = { ...core.vals(cb), calcMode: 'estimate', advOpen: true };
    if (key === 'condT') openState.insul = 'custom';
    assert.equal(core2.fieldApplicable(cb, openState, key), true, 'estimate advanced field opens: ' + key);
    const normState = { ...core.vals(cb) };
    if (key === 'condT') normState.insul = 'custom';
    assert.equal(core2.fieldApplicable(cb, normState, key), true, 'normative mode still shows field: ' + key);
  }
  assert.equal(core2.advancedFieldsChanged(cb, { ...core.vals(cb), calcMode: 'estimate' }), false, 'estimate defaults do not mark advanced fields');
  assert.equal(core2.advancedFieldsChanged(cb, { ...core.vals(cb), calcMode: 'estimate', xkm: 0.08 }), true, 'changed estimate advanced field is marked');
  const drop = byId('cablebydrop');
  for (const field of drop.f) {
    const state = { ...core.vals(drop), calcMode: 'estimate', advOpen: true };
    if (field[0] === 'T') state.insul = 'custom';
    assert.equal(core2.fieldApplicable(drop, state, field[0]), drop.estimateFields.includes(field[0]), 'cablebydrop field visibility in estimate: ' + field[0]);
  }
  const tableTools = core.T.filter(t => global.EAEstimate.isTableTool(t.id));
  assert.equal(tableTools.length, 52, 'все табличные инструменты учтены');
  assert.equal(tableTools.filter(t => t.estimate).length, 23, '23 инструмента имеют оценочную ветку');
  assert.equal(tableTools.filter(t => t.estimateRefusal).length, 29, '29 инструментов имеют явный отказ');
  assert.equal(tableTools.filter(t => !t.estimate && !t.estimateRefusal).length, 0, 'не осталось табличных инструментов без статуса');
  const motor = byId('motor');
  assert.equal(core2.applicableFields(motor, { ...core.vals(motor), calcMode: 'estimate' }).length, core2.applicableFields(motor, core.vals(motor)).length, 'formula tool fields do not change');
  assert.equal(global.EAEstimate.isTableTool('cable_sizing_full'), true);
  assert.equal(global.EAEstimate.isTableTool('motor'), false, 'формульный motor не входит в табличные расчёты');
}

console.log('Оценочный режим без нормативных таблиц: ' + IDS.length + ' инструментов, профили не влияют, маркировка и UI — PASS');
