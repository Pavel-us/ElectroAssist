'use strict';
/* Пилот нормативного слоя: структурированные метаданные tables.json,
 * узкий resolveAmpacityContext и перевод cable_sizing_full/cablebybreaker. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const store = new Map();
global.localStorage = { getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
global.window = global;
require(path.join(ROOT, 'src', 'core.js'));
for (const file of ['iec-ampacity-db', 'iec-installation-catalog', 'pue-normative-data', 'normative-extra-data', 'normative-extra', 'normative-links', 'normative']) require(path.join(ROOT, 'src', file + '.js'));
const core = require(path.join(ROOT, 'src', 'core.js'));
const blocks = require(path.join(ROOT, 'src', 'result-blocks.js'));
const core2 = require(path.join(ROOT, 'src', 'core2.js'));
const N = global.EANormative;
const tables = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/normative/tables.json'), 'utf8'));
const schema = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/normative/tables.schema.json'), 'utf8'));
const setPue = () => N.save({ profile: 'pue', mode: 'database', revision: '', ampacityCsv: '', criteriaCsv: '', maxVoltageDrop: '', tripMultiplier: '', region: '', notes: '' });
const setIec = () => N.save({ profile: 'iec', mode: 'database', revision: '', ampacityCsv: '', criteriaCsv: '', maxVoltageDrop: '', tripMultiplier: '', region: '', notes: '' });

/* Schema and metadata: single source of truth. */
assert.ok(schema.properties.sectionSeries, 'schema declares sectionSeries');
assert.ok(schema.properties.temperatureBases, 'schema declares separate temperatureBases');
const appSchema = schema.properties.tables.additionalProperties.properties.applicability;
assert.ok(appSchema && appSchema.properties.transferNote && appSchema.properties.verificationDate, 'schema declares applicability, transferNote and verificationDate');
assert.deepEqual(tables.sectionSeries.cable, [1.5, 2.5, 4, 6, 10, 16, 25, 35, 50, 70, 95, 120, 150, 185, 240, 300, 400]);
assert.ok(tables.sectionSeries.wire.includes(8));
assert.ok(!tables.sectionSeries.cable.includes(8));
for (const id of ['PUE-1.3.4', 'PUE-1.3.5', 'PUE-1.3.6', 'PUE-1.3.7']) {
  const app = tables.tables[id].applicability;
  assert.ok(app, id + ' has applicability');
  assert.equal(app.conductorTempC, 65);
  assert.deepEqual(app.ambientBaseC, { air: 25, ground: 15 });
  assert.ok(app.verificationDate, id + ' has verification date');
  assert.ok(Array.isArray(tables.sectionSeries[app.sectionSeries]), id + ' section series is declared');
}
assert.match(tables.tables['PUE-1.3.4'].applicability.transferNote, /перенос области применения/i);
assert.ok(tables.tables['PUE-1.3.6'].applicability.insulationScope.includes('pvc'), 'PUE-1.3.6 includes PVC insulation directly');
assert.match(tables.tables['PUE-1.3.6'].title, /резиновой и поливинилхлоридной изоляцией/, 'PUE-1.3.6 title names rubber and PVC insulation');
assert.ok(tables.tables['PUE-1.3.7'].applicability.insulationScope.includes('pvc'), 'PUE-1.3.7 includes PVC insulation directly');
assert.equal(tables.sourceLabelTemplates.ampacity.byInsulation.PVC, 'ПВХ — прямое соответствие таблице, консервативно по температурной базе {tableTempC} °C вместо номинальных {nominalTempC} °C');
assert.equal(tables.temperatureBases.ampacity.PUE.conductorTempC, 65);
assert.equal(tables.temperatureBases.deltaU.PVC.pue, 65);
assert.equal(tables.temperatureBases.deltaU.XLPE, 90);

/* Resolver: cable object + wire table is a documented transfer; series comes from data. */
setPue();
assert.equal(N.pueTableIdFor('cu', { installMethod: 'pue-wire-pipe-1x3c' }), 'PUE-1.3.4', 'PUE selection rule maps wire copper to table 1.3.4');
assert.equal(N.pueTableIdFor('al', { installMethod: 'pue-ground-three-core' }), 'PUE-1.3.7', 'PUE selection rule maps cable aluminium to table 1.3.7');
{
  const info = N.resolveAmpacityContext({ material: 'cu', installMethod: 'pue-wire-pipe-1x3c', coreCount: 3, loadedConductors: 3, objectType: 'cable', insulation: 'EPR', ambientC: 30, selectedSection: 25, baseCurrent: 85, airCurrent: 95 });
  assert.equal(info.tableId, 'PUE-1.3.4');
  assert.equal(info.tableRef, 'табл. 1.3.4');
  assert.equal(info.airTableRef, 'табл. 1.3.6/1.3.7');
  assert.equal(info.temperatureTableRef, 'табл. 1.3.3', 'temperature correction table reference comes from tables.json');
  assert.equal(info.transferToCable, true);
  assert.equal(info.isWireTable, true);
  assert.deepEqual(info.objectScope, ['wire', 'cord']);
  assert.ok(info.insulationScope.includes('rubber'));
  assert.deepEqual(info.temperatureBasis, { conductorTempC: 65, ambientBaseC: { air: 25, ground: 15 } });
  assert.equal(info.deltaUTempBasis.conductorC, 90, 'ΔU and ampacity temperature bases stay separate');
  assert.ok(!info.sectionSeries.includes(8), 'cable series is returned for a cable object');
  assert.match(info.sourceLabel, /табл\. 1\.3\.4/);
  assert.equal(info.assumptionRows.length, 1, 'resolver returns a ready typed transfer row');
  assert.equal(info.assumptionRows[0][4].kind, 'assumption');
  assert.equal(info.assumptionRows[0][4].code, 'cable.transfer.wire_to_cable');
}
{
  const info = N.resolveAmpacityContext({ material: 'cu', installMethod: 'pue-wire-pipe-1x3c', coreCount: 3, loadedConductors: 3, objectType: 'wire', insulation: 'EPR', ambientC: 30 });
  assert.equal(info.transferToCable, false);
  assert.ok(info.sectionSeries.includes(8), 'wire series is returned for a wire object');
  assert.equal(info.assumptionRows.length, 0);
}
{
  const info = N.resolveAmpacityContext({ material: 'cu', installMethod: 'pue-air-three-core', install: 'air', coreCount: 3, loadedConductors: 3, objectType: 'cable', insulation: 'PVC', ambientC: 30 });
  assert.equal(info.tableId, 'PUE-1.3.6');
  assert.ok(info.insulationScope.includes('pvc'), 'PVC is in the table applicability scope');
  assert.match(info.sourceLabel, /ПВХ — прямое соответствие таблице, консервативно по температурной базе 65 °C вместо номинальных 70 °C/);
  assert.doesNotMatch(info.sourceLabel, /принят по таблице для кабелей с резиновой изоляцией/);
  assert.equal(info.standardId, 'pue-7', 'resolver context names the active PUE standard');
  assert.equal(info.standardStatus, 'transcribed');
  assert.equal(info.verificationDate, '2026-12-26');
  assert.ok(info.standardMetadata.insulationScope.includes('pvc'), 'resolver exposes PUE standard metadata');
  assert.equal(info.standardMetadata.temperatureBases.ambient.ground, 15);
  assert.ok(info.ampacityMap && Object.keys(info.ampacityMap).length > 0, 'resolver returns ampacity map for the selected table');
}
{
  const info = N.resolveAmpacityContext({ material: 'cu', installMethod: 'pue-air-three-core', install: 'air', coreCount: 3, loadedConductors: 3, objectType: 'cable', insulation: 'XLPE', ambientC: 40 });
  assert.equal(info.tableId, 'PUE-1.3.6');
  assert.equal(info.tableRef, 'табл. 1.3.6/1.3.7');
  assert.equal(info.transferToCable, false);
  assert.equal(info.deltaUTempBasis.conductorC, 90);
  assert.match(info.sourceLabel, /XLPE принят по таблице для кабелей с резиновой изоляцией консервативно/);
}
{
  setIec();
  const info = N.resolveAmpacityContext({ material: 'cu', installMethod: 'C', install: 'air', coreCount: 3, loadedConductors: 3, objectType: 'cable', insulation: 'PVC', ambientC: 30 });
  assert.equal(info.tableId, null);
  assert.equal(info.tableRef, 'активная токовая таблица');
  assert.equal(info.deltaUTempBasis.conductorC, 70);
  assert.ok(info.sectionSeries.includes(25));
  assert.ok(!info.sectionSeries.includes(8));
  assert.equal(info.standardId, 'iec-60364-5-52', 'resolver context names the active IEC standard');
  assert.equal(info.standardStatus, 'transcribed');
  assert.equal(info.verificationDate, '2026-12-26');
  assert.ok(info.standardMetadata.methods.includes('A1'), 'IEC standard metadata lists reference methods');
  assert.ok(info.objectScope.includes('cable'), 'IEC object scope falls back to standard metadata');
  assert.ok(info.insulationScope.includes('pvc'), 'IEC insulation scope falls back to standard metadata');
  assert.ok(info.ampacityMap && Object.keys(info.ampacityMap).length > 0, 'resolver returns IEC ampacity map');
  setPue();
}

/* Pilot migration: cable_sizing_full consumes metadata and emits target typed rows. */
{
  const tool = core2.T.find(t => t.id === 'cable_sizing_full');
  const base = {
    I: 32, U: 400, ph: '3', L: 40, du: 3, cos: 0.9, currentType: 'ac', xkm: 0.08,
    mat: 'cu', install: '', normMethod: 'pue-wire-pipe-1x3c', method: 'B2', variant: '', cores: 3, loaded: 3,
    insulation: 'EPR', ambientC: 30, soilRho: 2.5, group: 1, parallel: 1, kt: 1, kg: 1, kother: 1, Ik: 6, t: 0.2,
    k: 'auto', pueSoilRho: 120, groundSpacing: 100, pueGroupLayout: 'multilayer', pueMinUse: 'none', objectType: 'cable'
  };
  const rows = tool.fn(core2.vals(tool, base));
  const row = re => rows.find(r => re.test(String(r[0])));
  assert.match(String(row(/^Температурные базы проверок$/)[1]), /табл\. 1\.3\.4/);
  assert.match(String(row(/^Пояснение к температурной поправке ПУЭ$/)[1]), /рассчитана табл\. 1\.3\.4/);
  const transfer = row(/^Примечание о переносе таблицы/);
  assert.match(String(transfer[1]), /табл\. 1\.3\.4.*< 95 А по табл\. 1\.3\.6\/1\.3\.7/s);
  assert.equal(blocks.rowKind(transfer), 'assumption');
  assert.equal(blocks.rowCode(transfer), 'cable.transfer.wire_to_cable');
  assert.equal(row(/^Минимальное сечение по длительно допустимому току$/)[1], 10);
  assert.equal(row(/^Источник таблицы допустимого тока$/)[4].kind, 'source');
}

/* Adjacent pilot: cablebybreaker uses resolver section series and source. */
{
  const tool = core2.T.find(t => t.id === 'cablebybreaker');
  const rows = tool.fn(core2.vals(tool, { In: 16, curve: 'C', U: 230, ph: 1, mat: 'cu', L: 30, cos: 0.95, du: 3, temp: 30, insul: 'pvc', condT: 20, xkm: 0, group: 1, install: 'air' }));
  const source = rows.find(r => r[0] === 'Источник допустимого тока');
  assert.ok(source && /ПУЭ.*табл\. 1\.3\.6/.test(String(source[1])));
  assert.equal(blocks.rowKind(source), 'source');
  assert.equal(rows.find(r => r[0] === 'Предварительное сечение')[1], 4);
}

/* Semantic queries to standards: rules, PE coefficients, minimum sections, earth electrodes. */
assert.equal(N.standardFor('pue').id, 'pue-7');
assert.equal(N.standardFor('iec').id, 'iec-60364-5-52', 'основной стандарт IEC по-прежнему 60364-5-52');
assert.equal(N.standardsForProfile('iec').length, 14, 'IEC-профиль видит все подключённые стандарты');
assert.equal(N.standardRule('iec', 'iec60751-accuracy').standardId, 'iec-60751');
assert.equal(N.standardRule('iec', 'motor-temp-rise').standardId, 'iec-60034-1');
assert.equal(N.standardRule('pue', 'protective-conductor').rules.tableIds.out, 'PUE-1.7.6');
assert.equal(N.standardRule('iec', 'protective-conductor').standardId, 'iec-60364-5-54');
assert.equal(N.protectiveConductorK({ profile: 'pue', material: 'cu', place: 'out', insulation: 'PVC' }).value, 143);
assert.equal(N.protectiveConductorK({ profile: 'pue', material: 'cu', place: 'out', insulation: 'каучук' }).value, 166);
assert.equal(N.protectiveConductorK({ profile: 'iec', material: 'cu', place: 'out', insulation: 'каучук' }).value, 159);
assert.equal(N.protectiveConductorK({ profile: 'pue', material: 'cu', place: 'in', insulation: 'минеральная ПВХ' }), null);
assert.match(N.protectiveConductorK({ profile: 'pue', material: 'cu', place: 'out', insulation: 'PVC' }).source, /ПУЭ 1\.7\.6\/1\.7\.7, табл\. 1\.7\.6/);
assert.equal(N.protectiveConductorMinSection({ profile: 'pue', phaseSection: 50 }).value, 25);
assert.match(N.protectiveConductorMinSection({ profile: 'pue', phaseSection: 10 }).source, /ПУЭ, гл\. 1\.7, табл\. 1\.7\.5/);
assert.equal(N.protectiveConductorMinSection({ profile: 'iec', phaseSection: 10 }).value, 10);
assert.equal(N.protectiveConductorMechanicalMinimum({ profile: 'pue', material: 'cu', place: 'out', mechanicalProtection: 'no' }).value, 4);
assert.equal(N.protectiveConductorMechanicalMinimum({ profile: 'pue', material: 'cu', place: 'out', mechanicalProtection: 'yes' }).value, 2.5);
assert.equal(N.earthElectrodeMinimum({ profile: 'pue', material: 'steel-galv', profileType: 'round-v' }).text, 'диаметр 12 мм');
assert.equal(N.earthElectrodeMinimum({ profile: 'iec', material: 'steel-galv', profileType: 'round-v' }).text, 'диаметр 16 мм');
assert.equal(N.earthElectrodeMinimum({ profile: 'iec', material: 'steel-black', profileType: 'round-v' }).status, 'uncovered');
assert.equal(N.tableById('IEC-K-PE-OUT').standard, 'IEC 60364-5-54');
assert.equal(N.extraTableById('PUE-1.3.29').table, '1.3.29');
assert.equal(N.standardRule('iec', 'corrections').rules.soilResistivity.duct['1.5'], 1.10);
assert.equal(N.standardRule('iec', 'special-grouping').rules.B52_19_multicore.rows[0][0], 0.85);
assert.equal(N.standardRule('pue', 'motor-branch').rules.startRatios.light, 2.5);
assert.equal(N.standardRule('pue', 'overhead-lines').rules.vliMain['15'][0], 50);
assert.equal(N.iecHarmonicFactors({ thirdHarmonicPct: 20, coreCount: 4, loadedConductors: 4 }).factor, 0.86);
assert.equal(N.iecCorrectionFactors({ installMethod: 'C', insulation: 'PVC', ambientC: 30 }).temperature, 1);
assert.equal(N.standardRule('iec', 'mccb-calibration').rules.trippingFactor, 1.3);
assert.equal(N.standardRule('pue', 'mccb-calibration').standardId, 'gost-iec-60947-2');
assert.equal(N.standardRule('pue', 'power-quality').standardId, 'gost-32144');
assert.equal(N.standardRule('pue', 'power-quality').rules.unbalancePct.limit100, 4);
assert.equal(N.standardsForProfile('pue').length, 31, 'профиль pue видит ПУЭ и ГОСТ-стандарты');
assert.equal(N.standardRule('pue', 'scale-verification').standardId, 'gost-8-453-82');
assert.equal(N.standardRule('pue', 'modular-breaker').standardId, 'gost-iec-60898-1');
assert.equal(N.standardRule('pue', 'optical-losses').standardId, 'gost-r-53245-2008');
assert.equal(N.standardRule('pue', 'nonadiabatic').standardId, 'gost-r-iec-60949');
assert.equal(N.standardRule('pue', 'luminaire-requirements').standardId, 'gost-34819-2021');
assert.equal(N.standardRule('pue', 'thermocouples').standardId, 'gost-r-8-585-2001');
assert.equal(N.standardRule('iec', 'thermocouples').standardId, 'iec-60584-1');
assert.equal(N.standardRule('pue', 'marking').standardId, 'gost-iec-60062');
assert.equal(N.standardRule('pue', 'marking').rules.capTolerances.K.label, '±10 %');
assert.equal(N.standardRule('pue', 'vfd-filter').standardId, 'gost-iec-61800-3');
assert.equal(N.standardRule('pue', 'winding-temperature').standardId, 'gost-183-74');
assert.equal(N.standardRule('pue', 'rtd').standardId, 'gost-6651');
assert.equal(N.standardRule('pue', 'rtd').rules.sensors.pt1000.R0, 1000);
assert.equal(N.standardRule('pue', 'lightning').standardId, 'gost-r-59789');
assert.equal(N.standardRule('pue', 'machine-losses').standardId, 'gost-iec-60034-2-2');
assert.equal(N.standardRule('pue', 'overvoltage').standardId, 'gost-r-50571-4-44');
assert.equal(N.standardRule('pue', 'spd').standardId, 'gost-iec-61643');
assert.equal(N.standardRule('pue', 'load-cell').standardId, 'gost-8-631');
assert.equal(N.standardRule('pue', 'weighing-scales').standardId, 'gost-oiml-r76-1');
assert.equal(N.standardRule('pue', 'weighing-scales').rules.operationMultiplier, 2);
assert.equal(N.standardRule('iec', 'motor-annex-g').standardId, 'iec-60947-4-1');
assert.equal(N.standardRule('pue', 'motor-annex-g').standardId, 'gost-iec-60947-4-1');
assert.equal(N.standardRule('pue', 'pe-gost').standardId, 'gost-r-50571-5-54');
assert.equal(N.standardRule('pue', 'motor-temp-rise').standardId, 'gost-iec-60034-1');
assert.equal(N.standardRule('pue', 'contactor-test').standardId, 'gost-iec-60947-4-1');
assert.equal(N.standardRule('pue', 'contactor-test').rules.multiples.D, 7.2);
assert.equal(N.standardRule('pue', 'fire-zones').rules.entries['lamp-drl'].source, 'ПУЭ, таблица 7.4.3');
assert.equal(N.standardRule('pue', 'conduit-fill').rules.boxLimits['box-blind'], 35);
assert.equal(N.standardRule('pue', 'cable-overload-1.3').rules.polymer.maxHours, 6);
assert.equal(N.standardRule('nf', 'corrections').rules.grouping52R.touching['3'], 0.64);
assert.equal(N.extraTableById('NF-52J').table, '52J');
assert.equal(N.extraTableById('BS-7671-4D1A').table, '4D1A');
assert.equal(N.extraTableById('VDE-0100-12-1').table, '12-1');
assert.equal(N.extraTableById('IS-3961-CU').table, 'IS 3961');
assert.equal(N.extraTableById('ASNZS-3008-T13').table, '13');
assert.equal(N.tableById('IEC60909-T1').standard, 'IEC 60909-0:2016');
const CIT = global.EACitations;
assert.ok(CIT && typeof CIT.resolveString === 'function', 'резолвер нормативных ссылок доступен');
assert.equal(CIT.citation('pue', 'cableCu', 'number'), '1.3.6');
assert.equal(CIT.citation('iec', 'b52_14', 'number'), 'B.52.14');
assert.equal(CIT.citation('pue', 'earthElectrode', 'number'), '1.7.4');
assert.equal(CIT.citation('pue', 'boxes', 'number'), '1.3.11');
assert.equal(CIT.resolveString('табл. {{pue.cableCu.number}}/{{pue.cableAl.number}}'), 'табл. 1.3.6/1.3.7');
assert.equal(CIT.resolveString('{{iec.b52_14.number}}–{{iec.b52_15.number}}'), 'B.52.14–B.52.15');
assert.equal(CIT.resolveString('неизвестно {{pue.missing.number}}'), 'неизвестно {{pue.missing.number}}');
assert.equal(CIT.tableByAlias('pue', 'bareWires').table, '1.3.29');
assert.equal(CIT.tableByAlias('pue', 'transportWires').table, '1.3.11');
assert.equal(CIT.citation('pue', 'transportWires', 'number'), '1.3.11');
assert.ok(!String(core2.T.find(t => t.id === 'cable_sizing_full').th || '').includes('{{'), 'статические подсказки раскрываются при загрузке');
const sizingRows = core2.T.find(t => t.id === 'cable_sizing_full').fn(core2.vals(core2.T.find(t => t.id === 'cable_sizing_full'), { I: 32, U: 400, ph: '3', L: 40, du: 3, cos: 0.9, mat: 'cu', normMethod: 'pue-air-three-core', cores: 3, loaded: 3, insulation: 'PVC', ambientC: 30 }));
assert.ok(!JSON.stringify(sizingRows).includes('{{'), 'строки результата не содержат нераскрытых ссылок');
assert.ok(JSON.stringify(sizingRows).includes('табл. 1.3.6/1.3.7'), 'ссылки в результатах подставляются из стандарта');

console.log('Единый нормативный слой: metadata, узкий резолвер, семантические запросы, citations и пилот cable_sizing_full/cablebybreaker — PASS');
