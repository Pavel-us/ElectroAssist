'use strict';
/* Упрощение ввода температурных инструментов: сворачиваемые группы полей,
 * пресеты, копирование фаз, объединённые единицы, вставка строк и черновик. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const src = path.join(ROOT, 'src');
const ui = fs.readFileSync(path.join(src, 'ui.js'), 'utf8');
const html = fs.readFileSync(path.join(src, 'index.html'), 'utf8');

const store = new Map();
global.localStorage = {
  getItem: key => (store.has(key) ? store.get(key) : null),
  setItem: (key, value) => store.set(key, String(value)),
  removeItem: key => store.delete(key)
};
const helpers = require(path.join(src, 'temperature-ui-helpers.js'));
const materials = require(path.join(src, 'temperature-materials.js'));
const referenceTcr = materials.referenceTcr();

/* Пресеты явно предварительные: не выдают себя за паспортное значение.
 * Медь и алюминий берутся из встроенной таблицы referenceTcr(), а не из дубля. */
assert.deepEqual(helpers.TCR_PRESETS.map(item => item.id), ['copper', 'aluminum', 'pt100', 'pt1000']);
for (const id of ['copper', 'aluminum']) {
  const definition = helpers.TCR_PRESETS.find(item => item.id === id);
  assert.equal(definition.referenceId, id, id + ' preset references the built-in table');
  assert.equal(Object.prototype.hasOwnProperty.call(definition, 'tcr'), false, id + ' preset does not hardcode a duplicate TCR');
}
const tcrPresets = helpers.buildTcrPresets(referenceTcr);
assert.deepEqual(tcrPresets.map(item => item.id), ['copper', 'aluminum', 'pt100', 'pt1000']);
assert.equal(tcrPresets.find(item => item.id === 'copper').tcr, referenceTcr.find(item => item.id === 'copper').coefficient);
assert.equal(tcrPresets.find(item => item.id === 'copper').tcr, 3930);
assert.equal(tcrPresets.find(item => item.id === 'aluminum').tcr, referenceTcr.find(item => item.id === 'aluminum').coefficient);
assert.equal(tcrPresets.find(item => item.id === 'aluminum').tcr, 3800);
for (const preset of tcrPresets) {
  assert.equal(preset.sourceStatus, 'preliminary', preset.id + ' preset is preliminary');
  assert.match(preset.source, /требует подтверждения|проверьте паспорт/i, preset.id + ' has an explicit source caveat');
  assert.ok(String(preset.material).trim() && Number.isFinite(preset.tcr), preset.id + ' fills material and TCR');
}
assert.ok(tcrPresets.find(item => item.id === 'copper').source.includes(referenceTcr.find(item => item.id === 'copper').source), 'copper preset keeps the table source');
assert.equal(tcrPresets.find(item => item.id === 'pt100').tcrUnit, '1/°C');
assert.equal(tcrPresets.find(item => item.id === 'pt1000').tcr, 0.00385);
assert.equal(helpers.buildTcrPresets([]).some(item => item.id === 'copper'), false, 'missing table does not invent copper values');
assert.deepEqual(helpers.WINDING_PRESETS.map(item => [item.label, item.constantCelsius]), [['Медь 235 °C', 235], ['Алюминий 225 °C', 225]]);

/* Вставка строк из буфера: точка и запятая, пропуск пустых строк и комментариев. */
assert.deepEqual(helpers.parseTcrRows('20; 100,5\n# комментарий\n50\t111.79'), [
  { temperature: '20', resistance: '100.5' },
  { temperature: '50', resistance: '111.79' }
]);
assert.throws(() => helpers.parseTcrRows('20; abc'), /Строка 1/);
assert.throws(() => helpers.parseTcrRows('20; -1'), /положительное сопротивление/);
assert.throws(() => helpers.parseTcrRows('\n# пусто'), /нет строк/);
assert.deepEqual(helpers.parseCoolingRows('0; 1,25\n30; 1,18; 65'), [
  { timeSeconds: '0', resistance: '1.25', temperature: '' },
  { timeSeconds: '30', resistance: '1.18', temperature: '65' }
]);
assert.throws(() => helpers.parseCoolingRows('0; 1; abc'), /температура/);

/* Черновик на устройстве: сохранение, чтение и сброс без порчи при битом JSON. */
assert.equal(helpers.loadDraft('winding_temperature_resistance'), null);
assert.equal(helpers.saveDraft('winding_temperature_resistance', { fields: { K: 235 }, phaseUnits: { U: { coldResistanceUnit: 'Ом' } } }), true);
assert.deepEqual(helpers.loadDraft('winding_temperature_resistance'), { fields: { K: 235 }, phaseUnits: { U: { coldResistanceUnit: 'Ом' } } });
assert.equal(helpers.clearDraft('winding_temperature_resistance'), true);
assert.equal(helpers.loadDraft('winding_temperature_resistance'), null);
store.set('ea_temperature_input_memory_v1', '{bad json');
assert.equal(helpers.loadDraft('resistance_temperature_correction'), null);
assert.equal(helpers.saveDraft('resistance_temperature_correction', { fields: { material: 'Медь' } }), true);
assert.deepEqual(helpers.loadDraft('resistance_temperature_correction'), { fields: { material: 'Медь' } });

/* Статическая структура UI: основные поля отдельно, дополнительное свёрнуто. */
assert.ok(ui.includes("['mode','R','T','Tref','tcr']"), 'temperature correction keeps only five main fields visible');
assert.ok(ui.includes('temperatureCorrectionSecondaryPanel') && ui.includes('<b>Материал и источник TCR</b>'), 'material, source, status and point are in a collapsible group');
assert.ok(ui.includes("if(t.id==='resistance_temperature_correction'&&k==='tcrUnit')return ''"), 'TCR unit is not rendered as a separate top-level field');
assert.ok(ui.includes('data-k="tcrUnit"') && ui.includes('temperature-inline-unit'), 'TCR value and unit share one control');
assert.ok(ui.includes('temperatureTcrPresetRow') && ui.includes('data-tcr-preset'), 'quick TCR preset chips are rendered');
assert.ok(ui.includes('temperatureTcrPresetList') && ui.includes('helpers.buildTcrPresets(reference)'), 'preset chips use the built-in TCR table');
assert.ok(ui.includes('temperatureReferenceTcrTableHtml') && ui.includes('Справочная таблица TCR (${items.length} материалов, предварительно)'), 'built-in TCR table is shown in a collapsible block near the selector');
assert.ok(ui.includes('${items}</div>${temperatureReferenceTcrTableHtml()}'), 'TCR table is placed in the material/source block');
assert.ok(ui.includes('temperatureWindingPresetButtons') && ui.includes('data-winding-phase'), 'phase cards have quick K preset buttons');
assert.ok(ui.includes("['R1','R2','T1','K']") && ui.includes('<b>Материал и основание K</b>'), 'winding main fields and source group are separated');
assert.ok(ui.includes('class="temperature-preset-row"'), 'preset rows use a dedicated layout row');
assert.ok(ui.includes('class="temperature-advanced"') && ui.includes('Дополнительно для фазы'), 'phase cards hide identifiers, uncertainties and timestamps');
assert.ok(ui.includes('temperaturePhaseTable') && ui.includes("field('R холодной обмотки'") && ui.includes("field('T холодной обмотки'") && ui.includes("field('K (константа материала)'") && ui.includes("field('R горячей обмотки'"), 'phase card main fields are R cold, T cold, K and R hot');
assert.ok(!ui.includes("field('Идентификатор'") || ui.indexOf("field('R холодной обмотки'") < ui.indexOf("field('Идентификатор'"), 'phase main fields precede advanced details');
assert.ok(ui.includes('temperatureTcrTable') && ui.includes('<summary>Дополнительно</summary>'), 'TCR cards hide optional measurement metadata');
assert.ok(ui.includes('temperatureInlineUnitSelect'), 'TCR and phase cards use combined value/unit controls');
assert.ok(ui.includes('temperatureCopyWindingPhase') && ui.includes('temperatureWindingCopyU') && ui.includes('temperatureWindingFillShared'), 'phase copy and shared K/T actions exist');
assert.ok(ui.includes('temperatureApplyTcrPaste') && ui.includes('temperatureApplyCoolingPaste') && ui.includes('temperatureTcrPasteApply') && ui.includes('temperatureCoolingPasteApply'), 'clipboard row insertion is available for TCR and cooling');

/* Стартовое состояние: 2 точки TCR и 0 точек охлаждения; охлаждение свёрнуто. */
assert.match(ui, /tcrPoints:\[\{id:'p1'\},\{id:'p2'\}\]/);
assert.match(ui, /coolingPoints:\[\]/);
assert.ok(ui.includes('<b>Охлаждение (необязательно)</b>') && ui.includes('temperature-cooling-panel'));
assert.ok(ui.includes('<b>Бюджет неопределённости (необязательно)</b>') && ui.includes('temperatureUncertaintySummary'));
assert.ok(ui.includes('<b>Библиотека материалов и TCR</b> <span class="temperature-summary-status">необязательно</span>'));
assert.ok(ui.includes('<b>Данные протокола и испытания</b> <span class="temperature-summary-status">необязательно</span>'));
assert.ok(ui.includes('Точки охлаждения не добавлены'), 'empty cooling table shows a hint instead of five blank cards');

/* Черновик: восстановление при открытии, уведомление и кнопка сброса. */
assert.ok(ui.includes('temperatureRestoreDraft(cur,pre||{})'), 'draft is restored when a tool is opened');
assert.ok(ui.includes('temperaturePersistDraft') && ui.includes('temperatureRememberedTarget'), 'changes to remembered fields are persisted');
assert.ok(ui.includes('Восстановлены последние введённые материал, TCR/K, источник, статус и единицы'), 'draft notice is explicit');
assert.ok(ui.includes('id="temperatureDraftReset"') && ui.includes('Черновик последних введённых данных сброшен.'), 'draft can be reset with feedback');
assert.ok(helpers.parseTcrRows && ui.includes('temperatureApplyTcrPreset'), 'preset click applies material, TCR/unit, source and status');

/* Стили новых элементов и подключение модуля. */
assert.ok(html.includes('.temperature-inline-unit{') && html.includes('.temperature-preset-row{') && html.includes('.temperature-advanced{'));
assert.ok(html.includes('<script src="temperature-ui-helpers.js" defer></script>'));

console.log('Температурный UI: пресеты, сворачиваемые поля, единицы, копирование фаз, вставка строк и черновик — PASS');
