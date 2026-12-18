'use strict';
/* База аппаратов защиты и диагностические коды: целостность собственной базы,
 * провенанс, API подбора и ленивая загрузка данных. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const src = path.join(root, 'src');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');

/* 1. Исходники и сгенерированные модули без внешних ссылок. */
const protectionJson = read('data/protection-devices/protection_devices_db.json');
const protectionDataJs = read('src/protection-devices-data.js');
const diagnosticsJson = read('data/diagnostics/diagnostics_db.json');
const diagnosticsDataJs = read('src/diagnostics-data.js');
for (const [name, text] of [['protection json', protectionJson], ['protection data js', protectionDataJs], ['diagnostics json', diagnosticsJson], ['diagnostics data js', diagnosticsDataJs]]) {
  assert.ok(!/https?:\/\//.test(text), name + ': внешние URL в базе не допускаются');
}

require(path.join(src, 'protection-devices-data.js'));
const data = globalThis.EAProtectionDevicesData;
const catalog = require(path.join(src, 'protection-devices.js'));
assert.ok(data, 'модуль данных защиты загружен');
assert.equal(data.schema_version, '1.0.0');
assert.equal(data.module, 'protection_devices');

/* 2. Тепловые реле: счётчики, статусы и провенанс. */
const thermal = data.catalogs.thermal_relays;
const ranges = thermal.ranges;
const entries = [];
for (const range of ranges) for (const entry of range.models) entries.push({range, entry});
assert.equal(ranges.length, 32);
assert.equal(entries.length, 271);
assert.equal(thermal.summary.unique_models_count, 244);
const byStatus = {verified: 0, partially_verified: 0, not_confirmed: 0};
for (const {entry} of entries) byStatus[entry.status] += 1;
assert.deepEqual(byStatus, thermal.summary.statuses);
assert.deepEqual(byStatus, {verified: 267, partially_verified: 2, not_confirmed: 2});
for (const {range, entry} of entries) {
  if (entry.status === 'verified') {
    assert.ok(entry.source_key, entry.model + ': verified требует source_key');
    assert.ok(entry.verification_date, entry.model + ': verified требует дату проверки');
  }
  if (entry.range_a) {
    assert.ok(entry.range_a[0] <= entry.range_a[1], entry.model + ': границы диапазона');
  }
  assert.ok(range.id && typeof range.min_a === 'number' && typeof range.max_a === 'number');
}
assert.equal(thermal.summary.row_fit_summary.contained + thermal.summary.row_fit_summary.partial_overlap + thermal.summary.row_fit_summary.outside, 269);
assert.ok(!entries.some(({entry}) => entry.model === 'РТЛ-3200'), 'удалённая позиция РТЛ-3200 отсутствует');
assert.ok(thermal.removed_entries.length >= 3, 'удалённые записи сохранены с причиной');

/* 3. MPCB: каталожные строки и семейства. */
const mpcb = data.catalogs.mpcb;
assert.equal(mpcb.ranges.length, 227);
assert.equal(mpcb.families.length, 13);
assert.equal(mpcb.summary.series_count, 18);
assert.equal(mpcb.summary.statuses.verified, 206);
assert.equal(mpcb.summary.statuses.transcribed, 21);
assert.ok(mpcb.families.every(f => (f.status === 'verified' || f.status === 'transcribed') && f.source_key), 'все семейства MPCB имеют источник');
assert.ok(mpcb.families.some(f => f.manufacturer === 'КЭАЗ' && f.model_family === 'OptiStart MP' && f.status === 'transcribed'), 'добавлено семейство КЭАЗ OptiStart MP');
assert.equal(mpcb.ranges.filter(r => r.manufacturer === 'КЭАЗ' && r.series === 'OptiStart MP-32RH').length, 16);
assert.ok(mpcb.ranges.some(r => r.model === 'OptiStart MP-100R-100-T2' && r.setting_range_a === '80-100' && r.icu_400v_ka === 50 && r.article === '348538' && r.status === 'transcribed'));
const contactors = data.catalogs.contactors;
assert.equal(contactors.summary.models, 74, 'каталог контакторов: 15 КМИ + 9 ПМ12 + 31 КЭАЗ OptiStart K + 19 ABB AF');
assert.equal(contactors.summary.kmi_models, 15);
assert.equal(contactors.summary.pm12_models, 9);
assert.equal(contactors.summary.keaz_models, 31);
assert.equal(contactors.summary.abb_models, 19);
assert.ok(contactors.items.every(c => c.status === 'transcribed' && c.source_key && c.verification_date));
assert.ok(contactors.items.filter(c => c.source_key === 'iek_commutation_catalog_7').length === 24);
assert.ok(contactors.items.filter(c => c.source_key === 'keaz_optistart_k_catalogue32t').length === 31);
assert.ok(contactors.items.filter(c => c.source_key === 'abb_af_contactors_catalogue').length === 19);
assert.ok(contactors.items.some(c => c.model === 'КМИ 11810' && c.rated_current_ac3_a === 18 && c.rated_power_ac3_kw['400'] === 7.5));
assert.ok(contactors.items.some(c => c.model === 'ПМ12-063150' && c.rated_current_ac3_a === 63));
assert.ok(contactors.items.some(c => c.model === 'OptiStart K-F-09' && c.rated_current_ac3_a === 9 && c.rated_power_ac3_kw['400'] === 4.2 && c.coil_voltages_v.includes(230)), 'КЭАЗ OptiStart K-F-09');
assert.ok(contactors.items.some(c => c.model === 'OptiStart K-AF-400' && c.rated_current_ac3_a === 400 && c.rated_power_ac3_kw['400'] === 200 && c.coil_voltages_v.includes(230)), 'КЭАЗ OptiStart K-AF-400');
assert.ok(contactors.items.some(c => c.model === 'AF09' && c.rated_current_ac3_a === 9 && c.rated_power_ac3_kw['400'] === 4 && c.coil_voltages_v.includes(230)), 'ABB AF09');
assert.ok(contactors.items.some(c => c.model === 'AF370' && c.rated_current_ac3_a === 370 && c.rated_power_ac3_kw['400'] === 200), 'ABB AF370');
const coordination = data.catalogs.coordination_tables;
assert.equal(coordination.tables.length, 2);
assert.equal(coordination.summary.rows, 63);
assert.ok(coordination.tables.every(t => t.status === 'transcribed' && t.rows.length >= 30));
assert.ok(coordination.tables[1].rows.some(r => r.motor_kw === 7.5 && r.overload_relay === 'LRD21'));
const pkzm0 = mpcb.ranges.find(r => r.model === 'PKZM0-10');
assert.equal(pkzm0.setting_range_a, '6.3-10');
assert.equal(pkzm0.icu_400v_ka, 150);
assert.equal(pkzm0.article, '072739');
assert.equal(pkzm0.source_key, 'eaton_xstart_cat');
const pkzm4 = mpcb.ranges.filter(r => r.series === 'PKZM4');
assert.equal(pkzm4.length, 7);
assert.equal(mpcb.ranges.filter(r => r.series === 'АПД-32').length, 15);
assert.equal(mpcb.ranges.filter(r => r.series === 'АПД-80').length, 5);
assert.equal(mpcb.ranges.filter(r => r.series === 'ARMAT GV2P').length, 15);
assert.ok(!mpcb.families.some(f => f.model_family === 'MO325'), 'MO325 выведен из семейств MPCB');
assert.ok(mpcb.removed_families.some(f => f.model_family === 'MO325'), 'MO325 зафиксирован в removed_families');

/* 4. Обобщённые справочные разделы присутствуют как справочные. */
assert.ok(data.reference.circuit_breakers.mcb.rated_currents_in_a.length >= 10);
assert.ok(data.reference.circuit_breakers.mccb.rated_currents_in_a.length >= 10);
assert.equal(data.reference.circuit_breakers.mcb.data_status, 'requires_verification');
assert.ok(data.reference.residual_current.types.some(t => t.code === 'AC'));
assert.ok(data.reference.residual_current.types.some(t => t.code === 'B'));
assert.ok(data.reference.surge_protective.types.length >= 3);
assert.ok(data.reference.fuses.classes.some(c => c.class === 'gG'));
assert.ok(data.reference.fuses.classes.some(c => c.class === 'aM'));
assert.ok(data.reference.selectivity.methods.length > 0);
assert.equal(data.reference.circuit_breakers.mcb.manufacturer_series.length, 26, 'серии MCB Schneider iC60, ABB S200 и EKF');
assert.equal(data.reference.circuit_breakers.mccb.manufacturer_series.length, 31, 'серии MCCB ABB Tmax XT1–T5 и Schneider ComPacT NSX/NSXm');
assert.ok(data.reference.circuit_breakers.mccb.manufacturer_series.some(x => x.model === 'T4H 320' && x.icu_415v_ka === 70));
assert.ok(data.reference.circuit_breakers.mccb.manufacturer_series.some(x => x.manufacturer === 'Schneider Electric' && x.series === 'ComPacT NSX'));
assert.ok(data.reference.circuit_breakers.mcb.manufacturer_series.some(x => x.series === 'Acti9 iC60N' && x.icn_ka === 6 && x.curves.includes('D')));
assert.ok(data.reference.circuit_breakers.mcb.manufacturer_series.some(x => x.series === 'S200P' && String(x.icu_415v_ka).includes('25')));
assert.ok(data.reference.circuit_breakers.mcb.manufacturer_series.some(x => x.manufacturer === 'EKF' && /AV-6/.test(x.series) && x.icn_ka === 6 && x.curves.includes('B')));
assert.ok(data.reference.circuit_breakers.mcb.manufacturer_series.some(x => x.manufacturer === 'EKF' && x.no_thermal_release));
assert.equal(data.reference.residual_current.application_examples.length, 4);
assert.equal(data.reference.residual_current.manufacturer_series.length, 12, 'серии УЗО/АВДТ EKF из XLSX-прайса');
assert.ok(data.reference.residual_current.manufacturer_series.some(x => x.manufacturer === 'EKF' && /DVA-6/.test(x.series) && x.poles.includes('1P+N')));
assert.equal(data.reference.surge_protective.manufacturer_series.length, 81);
assert.ok(data.reference.surge_protective.manufacturer_series.some(x => x.model === 'OVR T2 40 275 P' && x.imax_ka === '40' && x.article === '2CTB803851R2300'));
assert.ok(data.reference.surge_protective.manufacturer_series.some(x => x.manufacturer === 'ABB Furse' && x.model === 'ESP 415T1/25/TNS' && x.iimp_ka === '25'));
assert.ok(data.reference.surge_protective.manufacturer_series.some(x => x.manufacturer === 'Phoenix Contact' && x.model === 'FLT-CP-PLUS-3S-350' && x.iimp_ka === '100'));
assert.ok(data.reference.surge_protective.manufacturer_series.some(x => x.manufacturer === 'Eaton' && x.model === 'SPD160480D3B' && x.imax_ka === '160 на фазу'));
assert.ok(data.reference.surge_protective.manufacturer_series.some(x => x.manufacturer === 'EKF' && x.article === 'spd-t1-1p' && x.type === 'Type 1'));
assert.ok(data.reference.surge_protective.manufacturer_series.some(x => x.manufacturer === 'Rockwell Automation' && x.model === '4983-DH300-50' && x.iimp_ka === '50'));
assert.equal(data.reference.fuses.nh_am_series.length, 9);
assert.ok(data.reference.fuses.nh_am_series.some(x => x.article === 'NH4AAM69V1000-8' && x.rated_current_a === 1000 && x.uac_v === 690));
assert.ok(data.normative_references.standards.length >= 21);

/* 5. API выборок и подбора. */
const info = catalog.info();
assert.equal(info.ranges, 32);
assert.equal(info.entries, 271);
assert.equal(info.uniqueModels, 244);
assert.deepEqual(info.mpcb, {families: 13, ranges: 227});

const selected = catalog.selectRelays(18, {status: 'verified'});
assert.equal(selected.ok, true);
assert.equal(selected.setting, 18.9);
assert.ok(selected.candidates.length > 0);
assert.ok(selected.candidates.every(c => c.status === 'verified' && c.range[0] <= 18.9 && c.range[1] >= 18.9));
assert.ok(selected.candidates.some(c => c.manufacturer === 'ABB'));
const loose = catalog.selectRelays(18, {status: 'all'});
assert.ok(loose.total >= selected.total);
assert.equal(selected.candidates.length, 5, 'по умолчанию API оставляет прежний предел 5 записей');
const allLoose = catalog.selectRelays(18, {status: 'all', limit: 0});
assert.equal(allLoose.candidates.length, allLoose.total, 'limit: 0 возвращает все найденные записи для окна «Показать ещё»');
assert.ok(allLoose.total > 5);
assert.equal(catalog.selectRelays(0).ok, false);
assert.equal(catalog.selectRelays(18, {factor: 2}).ok, false);

const mpcbPick = catalog.selectMpcb(18, {icu: 6});
assert.equal(mpcbPick.ok, true);
assert.ok(mpcbPick.candidates.some(c => c.manufacturer === 'ABB' && c.series === 'MS116'));
assert.ok(catalog.selectMpcb(70).candidates.some(c => c.series === 'АПД-80'));
assert.ok(catalog.selectMpcb(40).candidates.some(c => c.model === 'AR-MPCB-B6C45'));
assert.equal(catalog.selectMpcb(0).ok, false);
const rows = catalog.mpcbResultRows(18, {icu: 6});
assert.ok(rows.some(r => /MS116/.test(String(r[1]))));

const pickedContactors = catalog.selectContactors(18, {limit: 0});
assert.ok(pickedContactors.ok && pickedContactors.total >= 10);
assert.ok(pickedContactors.candidates.every(c => c.rated_current_ac3_a >= 18));
assert.equal(catalog.selectContactors(18).candidates.length, 5, 'по умолчанию сохраняется предел 5');
const coilContactors = catalog.selectContactors(18, {coilVoltage: 230, limit: 0});
assert.ok(coilContactors.candidates.length > 0 && coilContactors.candidates.every(c => c.coil_voltages_v.includes(230)));
assert.equal(catalog.selectContactors(0).ok, false);
assert.ok(catalog.coordinationTables({starterType: 'DOL'}).length === 2);

const rcdB = catalog.rcdSelect({purpose: 'people', currentType: 'smooth'});
assert.equal(rcdB.type, 'B');
assert.equal(rcdB.confirmed, false);
assert.equal(rcdB.sensitivity, 30);
const rcdA = catalog.rcdSelect({purpose: 'people', currentType: 'pulsating'});
assert.equal(rcdA.type, 'A');
assert.equal(rcdA.confirmed, true);
assert.ok(catalog.rcdResultRows({purpose: 'people'}).some(r => String(r[1]).includes('30')));

assert.ok(catalog.mcb().curves.some(c => c.curve === 'C' && c.min === 5 && c.max === 10));
assert.ok(catalog.mcbCurvesFor(7).some(c => c.curve === 'C'));
assert.equal(catalog.spdTypeFor('direct'), 'Type 1');
assert.equal(catalog.spdTypeFor('distribution'), 'Type 2');
assert.equal(catalog.fuseCableCheck(18, 20, 25).passed, true);
assert.equal(catalog.fuseCableCheck(18, 32, 25).passed, false);
assert.ok(catalog.search('РТЛ-1001').length > 0);

/* 6. Инструменты, теги, структура и ленивая загрузка. */
const core = require(path.join(src, 'core2.js'));
const T = core.T;
assert.equal(T.length, 241, 'реестр расчётных инструментов: 239 + 2 новых');
for (const id of ['thermal_relay_select', 'rcd_type_select', 'motor_mpcb_select']) {
  const tool = T.find(t => t.id === id);
  assert.ok(tool, id + ' зарегистрирован');
  assert.ok(tool.lazyData && tool.lazyData.script === 'protection-devices-data.js', id + ' данные загружаются лениво');
  assert.ok(Array.isArray(tool.fn(core.vals(tool))) && tool.fn(core.vals(tool)).length > 0, id + ' считает на значениях по умолчанию');
}
const thermalTool = T.find(t => t.id === 'thermal_relay_select');
assert.equal(thermalTool.fn({I: 0, k: 1.05, mfr: 'all', st: 'verified'})[0][3], 'bad');
const mpcbTool = T.find(t => t.id === 'motor_mpcb_select');
assert.ok(mpcbTool.fn({I: 18, start: 7, starts: 6, Isc: 6, Icu: 10, trip: true}).some(r => /Каталог/.test(String(r[0]))), 'MPCB использует каталог');
const structure = require(path.join(src, 'catalog-structure.js'));
const tags = require(path.join(src, 'tool-tags.js'));
assert.ok(structure.CALCULATION_IDS.includes('thermal_relay_select'));
assert.ok(structure.CALCULATION_IDS.includes('rcd_type_select'));
assert.ok(tags.tagsFor('thermal_relay_select').length > 0);
assert.ok(tags.tagsFor('rcd_type_select').length > 0);

const html = read('src/index.html');
assert.ok(/<script src="protection-devices\.js" defer><\/script>/.test(html), 'API защиты подключён с defer');
assert.ok(!/protection-devices-data\.js/.test(html), 'данные защиты не загружаются статически');
assert.ok(!/diagnostics-data\.js/.test(html), 'данные диагностики не загружаются статически');
assert.ok(/<script src="diagnostics\.js" defer><\/script>/.test(html), 'логика диагностики подключена с defer');
const ui = read('src/ui.js');
assert.ok(ui.includes('function ensureLazyData(') && ui.includes('tool.lazyData'), 'UI умеет лениво догружать данные инструмента');

/* 7. Диагностическая база: свои данные + 16 инженерных карточек защиты. */
const diag = JSON.parse(diagnosticsJson);
assert.equal(diag.schema_version, '1.0.0');
assert.equal(diag.module, 'diagnostics');
assert.equal(diag.model_faults.length, 3871);
assert.equal(diag.generic_faults.length, 30);
const protectionCards = diag.generic_faults.filter(r => r.origin === 'protection_devices_guideline');
assert.equal(protectionCards.length, 16);
assert.ok(protectionCards.every(r => r.code && r.title && r.cause && Array.isArray(r.checks) && r.checks.length));
assert.ok(protectionCards.some(r => r.code === 'CB-ERR-01'));
assert.ok(diag.dictionaries && diag.dictionaries.areas.length >= 4);
globalThis.window=globalThis;globalThis.T=core.T;globalThis.SEC=core.SEC;
require(path.join(src, 'diagnostics.js'));
const diagApi = globalThis.EADiagnostics;
assert.ok(diagApi.ready(), 'API диагностики загружает данные в Node');
assert.equal(diagApi.records.length, 3901);
const protSearch = diagApi.search({searchMode: 'code', code: 'CB-ERR-01', maker: '', model: '', symptom: ''}, 'all');
assert.ok(protSearch.some(r => String(r[0]).includes('Найдено локальных диагностических карт')));
const diagTool = core.T.find(t => t.id === 'fault_vfd');
assert.ok(diagTool && diagTool.lazyData && diagTool.lazyData.script === 'diagnostics-data.js', 'диагностика грузит данные лениво');

console.log('База аппаратов защиты и диагностические коды: 32 диапазона / 271 реле, 206 MPCB, 16 карточек защиты, API и ленивая загрузка — PASS');
