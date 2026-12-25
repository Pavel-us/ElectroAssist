'use strict';
/* Температурные испытания → протокол по ГОСТ: новый шаблон, адаптер
 * сохранённых температурных записей и автозаполнение таблиц/полей. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const rootDir = path.join(__dirname, '..');
const src = path.join(rootDir, 'src');
const store = new Map();
global.localStorage = {
  getItem: key => (store.has(key) ? store.get(key) : null),
  setItem: (key, value) => store.set(key, String(value)),
  removeItem: key => store.delete(key)
};
global.window = global;
require(path.join(src, 'fflate-vendor.js'));
globalThis.fflate = require(path.join(src, 'fflate-vendor.js'));
require(path.join(src, 'protocol-templates-index.js'));
require(path.join(src, 'protocol-templates-data.js'));
const D = require(path.join(src, 'protocol-docx.js'));
const P = require(path.join(src, 'protocol-profiles.js'));
const Protocols = require(path.join(src, 'protocols.js'));
const M = global.EAProtocolTemplates;

const tpl = M.templates.find(t => t.id === 'temperaturnye_ispytaniya');
assert.ok(tpl, 'температурный протокол присутствует в манифесте');
assert.equal(tpl.kind, 'protocol');
assert.equal(tpl.orientation, 'landscape');
assert.ok(tpl.placeholders.includes('winding_average_temp_c') && tpl.placeholders.includes('tcr_result') && tpl.placeholders.includes('correction_result'));
assert.ok(tpl.standards.some(s => s.includes('183-74')) && tpl.standards.some(s => s.includes('6651-2009')));
assert.deepEqual(tpl.tables.map(t => t.key), ['instruments', 'phases', 'cooling', 'temperature_points', 'tcr_points']);
assert.ok(tpl.tables.find(t => t.key === 'phases').columns.includes('r_cold_ohm'));
assert.ok(tpl.tables.find(t => t.key === 'cooling').columns.includes('cooling_time_s'));
assert.ok(tpl.tables.find(t => t.key === 'tcr_points').columns.includes('tcr_temperature_c'));
assert.ok(tpl.tables.find(t => t.key === 'temperature_points').columns.includes('temp_point_temperature_c'));
assert.ok(tpl.placeholders.includes('correction_point'));

const windingRecord = {
  id: 'tr-w1', type: 'winding-test',
  createdAt: '2026-12-19T10:00:00Z', updatedAt: '2026-12-19T10:00:00Z',
  data: {
    name: 'Испытание обмотки',
    protocol: {object: 'ЭД-1', equipment: 'АИР80', location: 'Цех 1', instrument: 'Мультиметр', conditions: 'после останова', conclusion: 'Требует проверки'},
    phaseData: [
      {phase: 'U', material: 'Медь', coldResistance: '0.1', coldResistanceUnit: 'кОм', coldTemperature: '20', coldTemperatureUnit: '°C', materialConstantCelsius: '235', hotResistance: '130', hotResistanceUnit: 'Ом', constantSource: 'IEC 60034-1'},
      {phase: 'V', material: 'Медь', coldResistance: '100', coldTemperature: '20', materialConstantCelsius: '235', hotResistance: '130'}
    ],
    phaseResults: [
      {phase: 'U', windingTemperatureCelsius: 96.5, uncertainty: {expandedUncertaintyCelsius: 1.2}},
      {phase: 'V', windingTemperatureCelsius: 96.5}
    ],
    coolingPoints: [
      {phase: 'U', timeSeconds: '0', resistance: '130', temperature: '', comment: ''},
      {phase: 'U', timeSeconds: '30', resistance: '120', temperature: '80'}
    ],
    fits: {U: {phase: 'U', model: 'fixed', rSquared: 0.99, qualityLabel: 'хорошее', extrapolatedTemperatureCelsius: 97.1}}
  }
};
const experimentRecord = {
  id: 'tr-e1', type: 'experiment',
  createdAt: '2026-12-19T10:05:00Z', updatedAt: '2026-12-19T10:05:00Z',
  data: {
    name: 'TCR меди', protocol: {object: 'Образец Cu', instrument: 'Миллиомметр'}, metadata: {referenceTemperature: '20'},
    points: [
      {temperature: '20', temperatureUnit: '°C', resistance: '100', resistanceUnit: 'мОм'},
      {temperature: '50', temperatureUnit: '°C', resistance: '111.79', resistanceUnit: 'мОм'}
    ],
    result: {coefficientPpmPerCelsius: 3930, alphaPerCelsius: 0.00393, referenceResistanceOhm: 0.1, referenceTemperatureCelsius: 20}
  }
};
const correctionRecord = {
  id: 'tr-c1', type: 'correction',
  createdAt: '2026-12-19T10:10:00Z', updatedAt: '2026-12-19T10:10:00Z',
  data: {
    name: 'Коррекция', protocol: {
      object: 'Обмотка', location: 'Цех 1', conclusion: 'Ок', operator: 'Иванов И.И.', instrument: 'Мультиметр',
      connection: '4-wire', measurementCurrentA: '49',
      temperaturePoints: [{id: 'tp-1', category: 'winding', name: 'hhh', temperature: '20', unit: '°C', location: 'jjj', method: 'yu', instrument: 'fff', uncertainty: '111', comment: '555'}],
      selectedTemperaturePointId: 'tp-1'
    },
    values: {material: 'Медь', tcr: 3930, tcrUnit: 'ppm/°C', source: 'Паспорт', sourceStatus: 'manufacturer'},
    calculation: {resultOhm: 0.089453, deltaResistanceOhm: -0.010547, relativeChangePercent: -10.547, uncertainty: {standardUncertaintyOhm: 0.0001, expandedUncertaintyOhm: 0.0002}}
  }
};
const records = [windingRecord, experimentRecord, correctionRecord];
globalThis.EATemperatureData = {list: () => records};

const windingEntry = Protocols.temperatureEntry(windingRecord);
const experimentEntry = Protocols.temperatureEntry(experimentRecord);
const correctionEntry = Protocols.temperatureEntry(correctionRecord);
assert.equal(windingEntry.entryType, 'temperature');
assert.equal(windingEntry.jid, 'temp:tr-w1');
assert.match(windingEntry.r, /R²=0\.99/);
assert.equal(Protocols.suggestTemplate([windingEntry]), 'temperaturnye_ispytaniya');
assert.equal(Protocols.suggestTemplate([experimentEntry]), 'temperaturnye_ispytaniya');

const profile = P.active();
const windingFields = Protocols.recordFields([windingEntry], profile);
assert.equal(windingFields.test_type, 'Испытание обмотки по сопротивлению: Испытание обмотки');
assert.equal(windingFields.object_name, 'ЭД-1');
assert.equal(windingFields.record_id, 'tr-w1');
assert.match(windingFields.method_text, /IEC 60034-1/);
assert.match(windingFields.normative_basis, /ГОСТ 183-74/);
assert.equal(windingFields.winding_average_temp_c, '96.5');
assert.match(windingFields.cooling_model, /fixed/);
assert.equal(windingFields.cooling_r2, 'U: 0.99');
assert.equal(windingFields.cooling_shutdown_temp_c, 'U: 97.1');
const experimentFields = Protocols.recordFields([experimentEntry], profile);
assert.match(experimentFields.tcr_result, /3930/);
assert.match(experimentFields.tcr_result, /0\.1 Ом/);
assert.equal(experimentFields.tcr_r2, 'не оценивается (две точки)');
assert.equal(experimentFields.tcr_reference_temp_c, '20');
const correctionFields = Protocols.recordFields([correctionEntry], profile);
assert.equal(correctionFields.engineer_name, 'Иванов И.И.');
assert.match(correctionFields.notes, /Измерительный ток: 49 А/);
assert.equal(correctionFields.correction_point, 'hhh — 20 °C');
assert.equal(correctionFields.correction_material, 'Медь');
assert.match(correctionFields.correction_status, /Паспорт/);
assert.match(correctionFields.correction_result, /0\.089453/);
assert.match(correctionFields.correction_uncertainty, /0\.0002/);

const phaseSpec = tpl.tables.find(t => t.key === 'phases');
const phaseRows = Protocols.autoRowsFor(tpl, phaseSpec, [windingEntry]);
assert.equal(phaseRows.length, 2);
assert.equal(phaseRows[0].phase_code, 'U');
assert.equal(phaseRows[0].r_cold_ohm, '100', '0,1 кОм converted to Ом');
assert.equal(phaseRows[0].t_hot_c, '96.5');
assert.equal(phaseRows[0].temp_uncertainty_c, '1.2');
const coolingRows = Protocols.autoRowsFor(tpl, tpl.tables.find(t => t.key === 'cooling'), [windingEntry]);
assert.equal(coolingRows.length, 2);
assert.equal(coolingRows[1].cooling_temperature_c, '80');
const tcrRows = Protocols.autoRowsFor(tpl, tpl.tables.find(t => t.key === 'tcr_points'), [experimentEntry]);
assert.equal(tcrRows.length, 2);
assert.equal(tcrRows[1].tcr_temperature_c, '50');
assert.equal(tcrRows[1].tcr_resistance_ohm, '0.11179');
const instrumentRows = Protocols.autoRowsFor(tpl, tpl.tables.find(t => t.key === 'instruments'), [correctionEntry, windingEntry]);
assert.equal(instrumentRows.length, 2);
assert.equal(instrumentRows[0].instrument_name, 'Мультиметр');
const pointRows = Protocols.autoRowsFor(tpl, tpl.tables.find(t => t.key === 'temperature_points'), [correctionEntry]);
assert.equal(pointRows.length, 1);
assert.equal(pointRows[0].temp_point_name, 'hhh');
assert.equal(pointRows[0].temp_point_temperature_c, '20');
assert.equal(pointRows[0].temp_point_selected, 'да');
assert.equal(pointRows[0].temp_point_comment, '555');

const allTables = {phases: phaseRows, cooling: coolingRows, tcr_points: tcrRows, instruments: instrumentRows, temperature_points: pointRows};
const fieldsAll = Object.assign({}, windingFields, {engineer_name: correctionFields.engineer_name, correction_point: correctionFields.correction_point, correction_material: correctionFields.correction_material, correction_tcr: correctionFields.correction_tcr, correction_source: correctionFields.correction_source, correction_status: correctionFields.correction_status, correction_result: correctionFields.correction_result, correction_uncertainty: correctionFields.correction_uncertainty});
const result = D.renderDocx('temperaturnye_ispytaniya', {fields: fieldsAll, tables: allTables, images: {}});
const files = globalThis.fflate.unzipSync(result.bytes);
const xml = globalThis.fflate.strFromU8(files['word/document.xml']);
assert.ok(!/\{\{[^}]+\}\}/.test(xml), 'температурный DOCX не содержит нераскрытых плейсхолдеров');
assert.ok(xml.includes('ЭД-1') && xml.includes('96.5') && xml.includes('0.99'));
assert.ok(xml.includes('Мультиметр') && xml.includes('hhh') && xml.includes('555'));
assert.ok(xml.includes('Иванов И.И.') && xml.includes('20 °C'));
assert.ok(xml.includes('температурных испытаний обмоток и определения TCR'));

const ui = fs.readFileSync(path.join(src, 'ui.js'), 'utf8');
for (const id of ['temperatureWindingProtocol','temperatureTcrProtocol','temperatureThermalProtocol','temperatureCorrectionProtocol']) {
  assert.ok(ui.includes('id="' + id + '"'), id + ' button exists');
}
assert.ok(ui.includes('data-temp-protocol=') && ui.includes('temperatureOpenProtocol'), 'saved temperature records open the GOST protocol');
assert.ok(ui.includes('window.EAProtocols.openTemperatureRecord(record)'), 'protocol entry point is connected');
const protocolSource = fs.readFileSync(path.join(src, 'protocols.js'), 'utf8');
assert.ok(protocolSource.includes('renderProtocolForm(true)') && protocolSource.includes('body.scrollTop = keepScroll ? previousScroll : 0'), 'adding/deleting a protocol row preserves scroll position');
assert.ok(ui.includes("button.id==='temperatureThermalProtocol'){temperatureOpenProtocol(temperatureSaveRecord('winding-test'))"), 'protocol button in cooling section works without cooling points when phase data exists');

console.log('Температурный протокол: шаблон, адаптер записей и автозаполнение таблиц/полей — PASS');
