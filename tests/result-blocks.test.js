'use strict';
/* Дополнительные блоки под результатами: нормативная основа, близкие кабели
 * и близкие электродвигатели. Проверяются чистые функции подбора и подключение
 * в UI; расчётные функции T.fn() не изменяются. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const src = path.join(__dirname, '..', 'src');
const blocks = require(path.join(src, 'result-blocks.js'));

/* 1. Извлечение требований из кабельных расчётов. */
const sizing = blocks.cableCriteria(
  {id: 'cable_sizing_full'},
  {mat: 'cu', insulation: 'XLPE', cores: 4, method: 'B2'},
  [['Минимальное сечение по расчёту', 25, 'мм²'], ['Другое', 10]]
);
assert.deepEqual(sizing && [sizing.section, sizing.mat, sizing.ins, sizing.cores, sizing.method], [25, 'cu', 'xlpe', 4, 'B2']);
const multi = blocks.cableCriteria({id: 'cablemulti'}, {mat: 'al', insul: 'pvc'}, [['Минимальное найденное сечение', 16, 'мм²']]);
assert.deepEqual(multi && [multi.section, multi.mat, multi.ins, multi.cores], [16, 'al', 'pvc', null]);
const breaker = blocks.cableCriteria({id: 'cablebybreaker'}, {mat: 'cu', insul: 'pvc'}, [['Предварительное сечение', 4, 'мм²']]);
assert.equal(breaker && breaker.section, 4);
const drop = blocks.cableCriteria({id: 'cablebydrop'}, {mat: 'cu', insul: 'xlpe', S: 10}, []);
assert.deepEqual(drop && [drop.section, drop.ins], [10, 'xlpe']);
const length = blocks.cableCriteria({id: 'cablelength'}, {mat: 'cu', S: 6}, []);
assert.equal(length && length.section, 6);
assert.equal(blocks.cableCriteria({id: 'motor'}, {P: 15}, []), null, 'некабельный расчёт не получает блок кабелей');
assert.equal(blocks.cableCriteria({id: 'cablebydrop'}, {mat: 'cu', S: 0}, []), null, 'нулевое сечение не даёт блок');

/* 2. Ранжирование близких кабелей: сначала ближайшее сечение не ниже целевого. */
const ranked = blocks.rankRelatedCables([
  {pid: 'a', m: 'А', sec: 50, cores: 4, mat: 'cu', ins: 'pvc', display: '4×50'},
  {pid: 'b', m: 'Б', sec: 16, cores: 4, mat: 'cu', ins: 'pvc', display: '4×16'},
  {pid: 'c', m: 'В', sec: 35, cores: 4, mat: 'cu', ins: 'pvc', display: '4×35'},
  {pid: 'd', m: 'Г', sec: 25, cores: 4, mat: 'cu', ins: 'pvc', display: '4×25'},
  {pid: 'e', m: 'Д', sec: 25, cores: 4, mat: 'cu', ins: 'xlpe', display: '4×25'},
  {pid: 'f', m: 'Е', sec: 25, cores: 4, mat: 'al', ins: 'pvc', display: '4×25'}
], {section: 25, mat: 'cu', ins: 'pvc', cores: 4}, 4);
assert.deepEqual(ranked.map(c => c.sec), [25, 35, 50, 16]);
assert.ok(ranked.every(c => c.mat === 'cu' && c.ins === 'pvc' && c.cores === 4));

/* 3. Компактный веб-индекс каталога. */
require(path.join(src, 'cable-catalog-index.js'));
const index = globalThis.EACableCatalogIndex;
assert.ok(index && index.schema_version === '2.8.0');
assert.ok(index.products.length >= 1500 && index.variants.length >= 30000);
assert.ok(index.variants.every(v => typeof v[2] === 'number' && v[2] > 0));
assert.ok(index.product_fields.includes('screen') && index.product_fields.includes('fire'), 'индекс содержит признаки экрана/брони и пожарные признаки');
assert.ok(index.variant_fields.includes('rmax20') && index.variant_fields.includes('c') && index.variant_fields.includes('pairs'), 'индекс содержит Rmax20, C и число пар');
assert.equal(index.accessories.length, 186, 'в индексе есть кабельные вводы и трубы');
const indexed = blocks.fromIndex(index, {section: 2.5, mat: 'cu', ins: 'pvc', cores: null}, 6);
assert.ok(indexed.length > 0 && indexed.length <= 6);
assert.ok(indexed.every(c => c.mat === 'cu' && c.ins === 'pvc' && c.sec > 0));
assert.ok(indexed.every((c, i) => i === 0 || c.sec >= 2.5 || indexed[i - 1].sec >= 2.5));
assert.ok(indexed.some(c => c.m && c.display));

/* 3b. Расширенный индекс, справочник IEC 60228, вводы, трубы и новые блоки. */
const records = blocks.recordsFromIndex(index);
assert.ok(records.length >= 30000);
const vvg = records.find(c => c.m === 'ВВГ' && c.sec === 2.5 && c.r20 > 0);
assert.ok(vvg && vvg.rmax20 > 0 && vvg.x > 0 && vvg.fire === 0 && vvg.armor === 'none', 'полная запись индекса');
assert.deepEqual(blocks.fireList(3), ['нг', 'FR']);
assert.equal(blocks.armorLabel('steel_tape'), 'стальная лента');
const glands = blocks.selectGlands(index, 12);
assert.ok(glands.length > 0 && glands.every(g => g.odMin <= 12 && g.odMax >= 12));
assert.ok(blocks.selectGlands(index, 999).length === 0);
const conduits = blocks.selectConduits(index, 3 * Math.PI * 100 / 4, 40);
assert.ok(conduits.requiredInner > 27 && conduits.list.length > 0 && conduits.list.every(c => c.inner >= conduits.requiredInner - 1e-9));
assert.equal(blocks.selectConduits(index, 0, 0).list.length, 0);

const wireIndex = blocks.cableCriteria({id: 'cablebywire'}, {S: 2.5, mat: 'cu', insul: 'pvc'}, []);
assert.deepEqual(wireIndex && [wireIndex.section, wireIndex.mat, wireIndex.ins], [2.5, 'cu', 'pvc']);
const quickCable = blocks.cableCriteria({id: 'quick'}, {mat: 'cu', insul: 'xlpe'}, [['Сечение', 6, 'мм²']]);
assert.deepEqual(quickCable && [quickCable.section, quickCable.ins], [6, 'xlpe']);
assert.equal(blocks.cableCriteria({id: 'cablebywire'}, {S: 0, mat: 'cu', insul: 'pvc'}, []), null);

const instr = blocks.instrumentCriteria({id: 'instrument_cable_check'}, {kind: '4-20mA', L: 100, S: 0.5, I: 0.02, U: 24, shield: true});
assert.ok(instr && instr.categories.includes('instrumentation') && instr.L === 100);
const loopInstr = blocks.instrumentCriteria({id: 'loop_voltage_budget'}, {L: 500, S: 0.75, I: 0.02, Vs: 24, mat: 'cu'});
assert.ok(loopInstr && loopInstr.kind === '4-20mA' && loopInstr.U === 24);
const pickedInstr = blocks.pickRecords(records, {mat: 'cu', categories: instr.categories, section: instr.S, limit: 7, hasR20: true, categoryRank: instr.categories});
assert.ok(pickedInstr.length > 0 && pickedInstr.length <= 7 && pickedInstr.every(c => c.catId && c.r20 > 0));
const routing = blocks.routingCriteria({id: 'cable_routing_planner'}, {kind: 'analog', route: 'tray', environment: 'normal', shield: 'appropriate'});
assert.ok(routing && routing.categories.includes('instrumentation'));
const routed = blocks.pickRecords(records, {categories: routing.categories, limit: 7, categoryRank: routing.categories, screenPrefer: true});
assert.ok(routed.length > 0 && routed.every(c => routing.categories.includes(c.catId)));

let wireReference = null;
blocks.ensureCableReference(ref => { wireReference = ref; });
assert.ok(wireReference && wireReference.class_2 && wireReference.class_2.cu['2.5'] === 7.41, 'IEC 60228 класс 2 загружается лениво');
const wireRlsCriteria = blocks.wireRefCriteria({id: 'wireRls'}, {mat: 'cu', S: 2.5, L: 25, T: 20, parallel: 1, path: 'one'}, [['Сопротивление проводника', 0.1724, 'Ом']]);
assert.equal(wireRlsCriteria && wireRlsCriteria.mat, 'cu');
const wireLenCriteria = blocks.wireRefCriteria({id: 'wirelengthr'}, {mat: 'al', S: 4, R: 0.3, Rc: 0, T: 20, parallel: 1, path: 'one'}, []);
assert.ok(wireLenCriteria && wireLenCriteria.S === 4);
const wireSecCriteria = blocks.wireRefCriteria({id: 'wiresectionr'}, {mat: 'cu', R: 0.172, Rc: 0, L: 25, T: 20, parallel: 1, path: 'one'}, [['Расчётное сечение', 2.5, 'мм²']]);
assert.ok(wireSecCriteria && wireSecCriteria.tool === 'wiresectionr');
assert.equal(blocks.wireRefCriteria({id: 'wireRls'}, {mat: 'steel', S: 2.5, L: 25, T: 20, parallel: 1, path: 'one'}, []), null);
assert.ok(!/https?:\/\//.test(fs.readFileSync(path.join(src, 'result-blocks.js'), 'utf8')), 'блоки результата не содержат внешних ссылок');

/* 3c. Полные списки и «близкие» значения для окна «Показать ещё». */
const fullCables = blocks.rankIndexCables(index, {section: 2.5, mat: 'cu', ins: 'pvc', cores: null});
assert.ok(fullCables.length > 100, 'ранжирование возвращает полный список, а не только верхушку');
assert.ok(fullCables.some(c => c.close) && fullCables.some(c => !c.close), 'есть близкие и остальные значения');
assert.equal(blocks.isCloseSection(2.5, 2.5), true);
assert.equal(blocks.isCloseSection(4, 2.5), true);
assert.equal(blocks.isCloseSection(1.5, 2.5), true);
assert.equal(blocks.isCloseSection(6, 2.5), false);
assert.equal(blocks.isCloseSection(2.5, 0), false);
const rankedAll = blocks.rankRecords(records, {mat: 'cu', section: 1.5, hasR20: true});
assert.ok(rankedAll.length > 100 && rankedAll[0].sec > 0);
assert.equal(blocks.pickRecords(records, {mat: 'cu', section: 1.5, limit: 7}).length, 7);

/* 3d. Мультивыбор семейств/серий в окне «Показать ещё». */
const familyFacet = {label: 'Семейство', valueOf: c => c.fam || 'Не указано'};
const families = blocks.uniqueFacets(records, familyFacet);
assert.ok(families.length > 5, 'список семейств строится по полной выборке');
assert.ok(families.every((x, i) => i === 0 || families[i - 1].value.localeCompare(x.value, 'ru') <= 0), 'семейства отсортированы');
assert.ok(families.some(x => x.count > 1) && families.every(x => x.value && x.count > 0));
const chosenFamily = families[0].value;
const filteredFamily = blocks.filterByFacets(records, familyFacet, new Set([chosenFamily]));
assert.ok(filteredFamily.length === families[0].count && filteredFamily.every(c => (c.fam || 'Не указано') === chosenFamily));
assert.equal(blocks.filterByFacets(records, familyFacet, new Set()).length, records.length, 'пустой набор — без фильтра');
const multiFamily = blocks.filterByFacets(records, familyFacet, new Set(families.slice(0, 2).map(x => x.value)));
assert.equal(multiFamily.length, families[0].count + families[1].count, 'мультивыбор объединяет выбранные семейства');

/* 4. Извлечение требований и подбор электродвигателей. */
const msel = blocks.motorCriteria({id: 'motor_select'}, {Pload: 11, sf: 1.15, margin: 10, poles: 4}, [
  ['Ближайшая стандартная мощность не ниже расчётной', 15, 'кВт'],
  ['Оценочный номинальный ток', 28.6, 'А'],
  ['Синхронная скорость', 1500, 'об/мин']
]);
assert.deepEqual(msel && [msel.powerKw, msel.currentA, msel.speed], [15, 28.6, 1500]);
const relay = blocks.motorCriteria({id: 'thermal_relay_select'}, {I: 18}, [['Ток двигателя', 18, 'А']]);
assert.equal(relay && relay.currentA, 18);
assert.equal(blocks.motorCriteria({id: 'spd_select'}, {U: 230}, []), null);
const motorData = require(path.join(src, 'motor-catalog-data.js'));
const motors = blocks.rankRelatedMotors(motorData.items, {powerKw: 15, speed: 1500}, 5);
assert.ok(motors.length > 0 && motors.length <= 5);
assert.ok(motors.every(item => item.m && item.P > 0));
assert.ok(Math.abs(motors[0].P - 15) <= Math.min(2, motors[motors.length - 1]?.P || 15));
const byCurrent = blocks.rankRelatedMotors(motorData.items, {currentA: 18}, 5);
assert.ok(byCurrent.length > 0 && byCurrent[0].I > 0);
const allMotors = blocks.rankRelatedMotorsAll(motorData.items, {powerKw: 15, speed: 1500});
assert.ok(allMotors.length === motorData.items.length, 'полный список двигателей доступен для окна «Показать ещё»');
assert.ok(allMotors.some(x => x.close) && allMotors.some(x => !x.close));
assert.ok(allMotors[0].item && allMotors[0].close);

/* 4b. Тепловые реле и пускатели: критерии из строк результата, каталог и
 * ленивая загрузка базы защиты. Строки T.fn() не меняются. */
const thermalCriteria = blocks.protectionCriteria(
  {id: 'thermal_relay_select'},
  {I: 18, k: 1.05, mfr: 'ABB', st: 'verified'},
  [['Ток двигателя', 18, 'А'], ['Требуемая уставка 1,05·Iном', 18.9, 'А']]
);
assert.deepEqual(thermalCriteria && [thermalCriteria.kind, thermalCriteria.current, thermalCriteria.factor, thermalCriteria.setting, thermalCriteria.manufacturer, thermalCriteria.status],
  ['thermal', 18, 1.05, 18.9, 'ABB', 'verified']);
assert.equal(blocks.protectionCriteria({id: 'thermal_relay_select'}, {I: 0}, [['Ошибка ввода', 'Ток > 0', '', 'bad']]), null);
const starterCriteria = blocks.protectionCriteria(
  {id: 'motor_starter_select'},
  {P: 7.5},
  [
    ['Ток для выбора теплового реле', 14.48, 'А', 'ok'],
    ['Расчётная уставка теплового реле', 14.48, 'А'],
    ['Предварительно выбранный номинал контактора', 18, 'А', 'ok'],
    ['Подходящий диапазон регулировки теплового реле', '12…18 А', '', 'ok'],
    ['Класс срабатывания реле', '10A', ''],
    ['Категория применения', 'AC-3', '']
  ]
);
assert.deepEqual(starterCriteria && [starterCriteria.kind, starterCriteria.current, starterCriteria.factor, starterCriteria.contactor, starterCriteria.relayRange, starterCriteria.tripClass],
  ['starter', 14.48, 1, 18, '12…18 А', '10A']);
const reversingCriteria = blocks.protectionCriteria(
  {id: 'motor_reversing_starter'},
  {I: 12}, [['Номинал каждого контактора по току', 12, 'А', 'warn']]
);
assert.equal(reversingCriteria && reversingCriteria.kind, 'reversing');
assert.equal(blocks.protectionCriteria({id: 'motor_mpcb_select'}, {I: 18}, []), null);

let loadedProtection = null;
blocks.ensureProtectionData(api => { loadedProtection = api; });
assert.ok(loadedProtection && loadedProtection.ready(), 'база защиты лениво загружается для блока');
const relayResult = blocks.relayCandidates(loadedProtection, thermalCriteria);
assert.ok(relayResult && relayResult.candidates.length > 0);
assert.ok(relayResult.candidates.every(c => String(c.manufacturer).toUpperCase().includes('ABB')));
const allRelays = blocks.relayCandidates(loadedProtection, {kind: 'thermal', current: 18, factor: 1.05, setting: 18.9, manufacturer: 'all', status: 'verified'});
assert.ok(allRelays.candidates.length === allRelays.total && allRelays.total > 5, 'relayCandidates с limit:0 возвращает все записи для «Показать ещё»');
assert.ok(allRelays.candidates.some(c => c.covers === 'setting') && allRelays.candidates.some(c => c.covers === 'current'));
const relayHtml = blocks.relayTableHtml(relayResult, loadedProtection, thermalCriteria);
assert.ok(relayHtml.includes('Диапазон') && relayHtml.includes('ABB') && relayHtml.includes('18,9'));
assert.ok(!/https?:\/\//.test(relayHtml), 'блок реле без внешних ссылок');
const starterResult = blocks.relayCandidates(loadedProtection, starterCriteria);
assert.ok(starterResult && starterResult.candidates.length > 0);
assert.ok(starterResult.candidates.every(c => c.status === 'verified' && c.range[0] <= starterCriteria.setting && c.range[1] >= starterCriteria.setting));
const starterBody = blocks.protectionBodyHtml(loadedProtection, starterCriteria);
assert.ok(starterBody.includes('Каталожные контакторы IEK'), 'пускатель ссылается на каталог контакторов IEK');
assert.ok(starterBody.includes('Тепловое реле') && /TF42|РТТ|РТЛ|NR2|LRD/.test(starterBody));
assert.ok(!/https?:\/\//.test(starterBody));
const thermalBody = blocks.protectionBodyHtml(loadedProtection, thermalCriteria);
assert.ok(thermalBody.includes('Тепловые реле из каталога') && /TF42|TA25DU|РТТ|NR2/.test(thermalBody));
assert.ok(blocks.protectionSummary(thermalCriteria).includes('18,9'));
assert.ok(blocks.protectionSummary(starterCriteria).includes('контактор'));
const mpcbCrit = blocks.mpcbCriteria({id: 'motor_mpcb_select'}, {I: 18, Isc: 6}, [['Ток двигателя', 18, 'А']]);
assert.deepEqual(mpcbCrit && [mpcbCrit.current, mpcbCrit.Isc], [18, 6]);
const mpcbResult = blocks.mpcbCandidates(loadedProtection, mpcbCrit);
assert.ok(mpcbResult && mpcbResult.candidates.length === mpcbResult.total && mpcbResult.total > 5, 'MPCB для окна «Показать ещё» возвращает все найденные записи');
assert.ok(mpcbResult.candidates.every(c => c.range[0] <= 18 && c.range[1] >= 18));
/* Координация двигатель—защита—контактор—кабель: теперь тоже с таблицами. */
const coordCrit = blocks.protectionCriteria({id: 'motor_coordination_check'}, {Ib: 18}, []);
assert.deepEqual(coordCrit && [coordCrit.kind, coordCrit.current, coordCrit.factor, coordCrit.setting], ['coordination', 18, 1.05, 18.9]);
const coordRelays = blocks.relayCandidates(loadedProtection, coordCrit);
assert.ok(coordRelays && coordRelays.total > 5 && coordRelays.candidates.length === coordRelays.total);
const coordMpcbCrit = blocks.mpcbCriteria({id: 'motor_coordination_check'}, {Ib: 18, Isc: 8}, []);
assert.deepEqual(coordMpcbCrit && [coordMpcbCrit.current, coordMpcbCrit.Isc], [18, 8]);
const coordMpcb = blocks.mpcbCandidates(loadedProtection, coordMpcbCrit);
assert.ok(coordMpcb && coordMpcb.total > 5 && coordMpcb.candidates.every(c => c.range[0] <= 18 && c.range[1] >= 18));
const overloadCrit = blocks.protectionCriteria({id: 'overload_relay_iec_60947_4_1'}, {Ir: 25}, []);
assert.deepEqual(overloadCrit && [overloadCrit.kind, overloadCrit.current, overloadCrit.factor], ['overload', 25, 1]);
const overloadRelays = blocks.relayCandidates(loadedProtection, overloadCrit);
assert.ok(overloadRelays && overloadRelays.candidates.length === overloadRelays.total && overloadRelays.total > 0);
const emcCriteria = blocks.routingCriteria({id: 'emc_cable_guidance'}, {signal: 'analog', shield: 'both', route: 'separate'});
assert.ok(emcCriteria && emcCriteria.emc === true && emcCriteria.categories.includes('instrumentation'));
const motorExtra = [
  [{id: 'motor_star_delta_check'}, {I: 18}, 18],
  [{id: 'motor_fuse_select'}, {I: 18}, 18],
  [{id: 'motor_coordination_check'}, {Ib: 18}, 18]
];
for (const [tool, values, current] of motorExtra) {
  const c = blocks.motorCriteria(tool, values, []);
  assert.ok(c && c.currentA === current, tool + ': блок близких двигателей по току');
}
assert.ok(loadedProtection.coordinationGuidelines().templates.length >= 2, 'правила координации пускателя доступны');
assert.ok(loadedProtection.selectivity().methods.length >= 3 && loadedProtection.selectivity().criteria.length >= 2, 'методы и критерии селективности доступны');
assert.equal(loadedProtection.fuses().dataStatus, 'reference_only');
assert.ok(loadedProtection.fuses().classes.some(c => c.class === 'aM') && loadedProtection.fuses().rules.length >= 2);
assert.ok(loadedProtection.mcb().rules.length >= 3 && loadedProtection.mcb().dataStatus, 'правила и статус MCB доступны');
assert.ok(loadedProtection.rcd().types.length >= 4 && loadedProtection.spd().types.length >= 3);
/* Каталог контакторов IEK и таблицы Type 2 Schneider TeSys. */
assert.equal(loadedProtection.contactors().summary.models, 74, 'каталог контакторов IEK + КЭАЗ + ABB: 74 модели');
const pickedContactors = loadedProtection.selectContactors(18, {limit: 0});
assert.ok(pickedContactors.total >= 10 && pickedContactors.candidates.every(c => c.rated_current_ac3_a >= 18));
assert.ok(pickedContactors.candidates.some(c => c.model === 'КМИ 11810' && c.coil_voltages_v.includes(230)));
assert.equal(loadedProtection.selectContactors(18).candidates.length, 5, 'по умолчанию API контакторов сохраняет предел 5');
const coordTables = loadedProtection.coordinationTables();
assert.equal(coordTables.length, 3);
const coordRows = coordTables.flatMap(t => t.rows);
assert.ok(coordRows.length >= 169);
assert.ok(coordRows.some(r => r.motor_kw === 7.5 && r.contactor === 'LC1D25' && r.overload_relay === 'LRD21'));

/* Интеграция с реальными результатами T.fn(): блок строится на штатных
 * значениях, а строки результата остаются прежними. */
const core = require(path.join(src, 'core2.js'));
for (const id of ['motor_starter_select', 'thermal_relay_select', 'motor_reversing_starter']) {
  const tool = core.T.find(t => t.id === id);
  const values = core.vals(tool);
  const rows = tool.fn(values);
  const criteria = blocks.protectionCriteria(tool, values, rows);
  assert.ok(criteria, id + ': критерии блока защиты определены');
  const body = blocks.protectionBodyHtml(loadedProtection, criteria);
  assert.ok(/<table class="rb-table">/.test(body), id + ': таблица тепловых реле построена');
  assert.ok(!/https?:\/\//.test(body));
}

/* 5. Нормативный блок строится по данным движка и не содержит ссылок. */
const savedN = globalThis.EANormative;
const savedTP = globalThis.EANormativeToolProfiles;
globalThis.EANormativeToolProfiles = {statusFor: () => ({
  profile: {label: 'IEC 60364-5-52:2009'}, message: 'Таблица B.52.4', revision: '2009',
  standards: [{standard: 'IEC 60364-5-52:2009', scope: 'Допустимые токи', clauses: 'Приложение B', embedded: 'таблица B.52.4'}],
  requirements: [{label: 'Допустимый ток'}]
})};
globalThis.EANormative = {normativeClass: () => 'linked'};
const norm = blocks.normativeBlock({id: 'cable_sizing_full', s: 'cab'}, {});
assert.ok(norm && norm.html.includes('Нормативная основа') && norm.html.includes('B.52.4'));
assert.ok(!/https?:\/\//.test(norm.html));
assert.equal(blocks.normativeBlock({id: 'fault_vfd', s: 'faults'}, {}), null);
globalThis.EANormativeToolProfiles = savedTP;
globalThis.EANormative = savedN;

/* 5b. Этап 1 «Рассчитать» из блока «Близкие типоразмеры»: число нагруженных
 * жил, оценочный режим и кнопки строки. */
const blocksSourceStage1 = fs.readFileSync(path.join(src, 'result-blocks.js'), 'utf8');
const wireCriteria3 = blocks.cableCriteria({id: 'cablebywire'}, {S: 2.5, mat: 'cu', insul: 'pvc', ph: 3}, []);
assert.equal(wireCriteria3.loaded, 3, 'cablebywire, трёхфазная сеть: 3 нагруженных жилы');
assert.equal(wireCriteria3.estimate, false);
const wireCriteria1 = blocks.cableCriteria({id: 'cablebywire'}, {S: 2.5, mat: 'cu', insul: 'pvc', ph: 1}, []);
assert.equal(wireCriteria1.loaded, 2, 'cablebywire, однофазная сеть: 2 нагруженных жилы');
const wireCriteriaDc = blocks.cableCriteria({id: 'cablebywire'}, {S: 2.5, mat: 'cu', insul: 'pvc', ph: 0}, []);
assert.equal(wireCriteriaDc.loaded, 2, 'cablebywire, DC: 2 нагруженных жилы');
const wireEstimateCriteria = blocks.cableCriteria({id: 'cablebywire'}, {S: 2.5, mat: 'cu', insul: 'pvc', ph: 3, calcMode: 'estimate'}, []);
assert.equal(wireEstimateCriteria.estimate, true, 'оценочный режим отмечается в критериях блока');
const sizing3Criteria = blocks.cableCriteria({id: 'cable_sizing_full'}, {mat: 'cu', insulation: 'PVC', cores: 4, ph: '3', loaded: 3, install: 'air'}, [['Минимальное сечение по расчёту', 10, 'мм²']]);
assert.equal(sizing3Criteria.loaded, 3, 'cable_sizing_full, трёхфазная сеть: 3 нагруженных жилы');
assert.equal(sizing3Criteria.values.ph, '3', 'критерии несут значения формы для проверки совместимости');
const sizingDcCriteria = blocks.cableCriteria({id: 'cable_sizing_full'}, {mat: 'cu', insulation: 'PVC', cores: 4, ph: '1', currentType: 'dc', loaded: 2}, [['Минимальное сечение по расчёту', 10, 'мм²']]);
assert.equal(sizingDcCriteria.loaded, 2, 'cable_sizing_full, однофазный DC: 2 нагруженных жилы');
const sizingAcCriteria = blocks.cableCriteria({id: 'cable_sizing_full'}, {mat: 'cu', insulation: 'PVC', cores: 4, ph: '1', currentType: 'ac', loaded: 2}, [['Минимальное сечение по расчёту', 10, 'мм²']]);
assert.equal(sizingAcCriteria.loaded, 2, 'cable_sizing_full, однофазный AC: 2 нагруженных жилы');
const sizingEstCriteria = blocks.cableCriteria({id: 'cable_sizing_full'}, {mat: 'cu', insulation: 'PVC', cores: 4, ph: '3', loaded: 3, method: 'B2', calcMode: 'estimate'}, [['Минимальное сечение по расчёту', 10, 'мм²']]);
assert.equal(sizingEstCriteria.estimate, true, 'cable_sizing_full в оценочном режиме: блок строится без Iz');
assert.match(sizingEstCriteria.method, /B2/, 'метод прокладки сохраняется для нормативного Iz');
assert.equal(blocks.cableRowAction({}, {toolId: 'mcb', values: {}}), null, 'кнопка «Рассчитать» не относится к расчётам без каталожного действия');
const quickCriteria = blocks.cableCriteria({id: 'quick'}, {P: 7.5, U: 380, ph: 3, cos: 1, L: 30, mat: 'cu', insul: 'pvc'}, [['Сечение', 4, 'мм²']]);
assert.equal(quickCriteria.loaded, 3, 'quick: для трёхфазной сети 3 нагруженных жилы');
const multiCriteria = blocks.cableCriteria({id: 'cablemulti'}, {ph: 1, mat: 'cu', insul: 'pvc'}, [['Минимальное найденное сечение', 16, 'мм²']]);
assert.equal(multiCriteria.loaded, 2, 'cablemulti: для однофазной сети 2 нагруженных жилы');
const breakerCriteria = blocks.cableCriteria({id: 'cablebybreaker'}, {ph: 3, mat: 'cu', insul: 'pvc'}, [['Предварительное сечение', 4, 'мм²']]);
assert.equal(breakerCriteria.loaded, 3, 'cablebybreaker: для трёхфазной сети 3 нагруженных жилы');
const dropCriteria = blocks.cableCriteria({id: 'cablebydrop'}, {ph: 0, S: 10, mat: 'cu', insul: 'pvc'}, []);
assert.equal(dropCriteria.loaded, 2, 'cablebydrop: для DC 2 нагруженных жилы');
const lengthCriteria = blocks.cableCriteria({id: 'cablelength'}, {ph: 3, S: 6, mat: 'cu'}, []);
assert.equal(lengthCriteria.loaded, 3, 'cablelength: для трёхфазной сети 3 нагруженных жилы');
assert.ok(blocksSourceStage1.includes('CABLE_ACTION_TOOLS = new Set([') && blocksSourceStage1.includes("'quick'") && blocksSourceStage1.includes("'cablelength'"), 'механизм «Рассчитать» распространён на все кабельные расчёты блока');
assert.ok(blocksSourceStage1.includes("'cableparams'") && blocksSourceStage1.includes("'cable_protect'") && blocksSourceStage1.includes("'cablethermal'") && blocksSourceStage1.includes("'instrument_cable_check'") && blocksSourceStage1.includes("'loop_voltage_budget'"), 'механизм «Рассчитать» подключён к справочным кабельным блокам этапа 3A');
for (const marker of ["toolId: 'cableparams'", "toolId: 'cable_protect'", "toolId: 'cablethermal'", "{toolId: t.id, values: v}"]) assert.ok(blocksSourceStage1.includes(marker), 'строка кабельного блока использует кнопку действия: ' + marker);
assert.ok(blocksSourceStage1.includes('data-rb-cable-k=') && blocksSourceStage1.includes('data-rb-cable-cat='), 'кнопка передаёт k и категорию исполнения для проверки совместимости');
assert.ok(blocksSourceStage1.includes("'wireRls'") && blocksSourceStage1.includes("'wiresectionr'") && blocksSourceStage1.includes("'conduitfill'") && blocksSourceStage1.includes("'cable_gland_select'") && blocksSourceStage1.includes("'vl_min_section_pue'"), 'механизм «Рассчитать» подключён к справочнику проводников, трубам, вводам и СИП');
for (const marker of ['{toolId: cr.tool, values: v}', "{toolId: 'conduitfill', values: v}", "{toolId: 'cable_gland_select', values: v}", "{toolId: 'vl_min_section_pue', values: v}"]) assert.ok(blocksSourceStage1.includes(marker), 'строка справочного блока использует кнопку действия: ' + marker);
assert.ok(blocksSourceStage1.includes('data-rb-cable-inner=') && blocksSourceStage1.includes('data-rb-cable-odmin=') && blocksSourceStage1.includes('data-rb-cable-odmax='), 'кнопка передаёт диаметры трубы и ввода');
assert.ok(blocksSourceStage1.includes('data-rb-cable-c='), 'кнопка передаёт погонную ёмкость кабеля');
for (const marker of ["{toolId: 'cable_ampacity_correct', values: v}", "{toolId: 'cablesc', values: v}", "{toolId: 'network_sc', values: v}", "{toolId: 'cable_max_length_ik', values: v}", "{toolId: 'distributed', values: v}", "{toolId: 'open', values: v}"]) assert.ok(blocksSourceStage1.includes(marker), 'остальные кабельные блоки используют кнопку действия: ' + marker);
assert.ok(blocksSourceStage1.includes('function transformerActionRecord(') && blocksSourceStage1.includes("source === 'verified'") && blocksSourceStage1.includes("source !== 'verified'"), 'трансформаторный каталог формирует запись с признаком справочного/подтверждённого изделия');
for (const marker of ['data-rb-cable-pkva=', 'data-rb-cable-hvkv=', 'data-rb-cable-lvkv=', 'data-rb-cable-uk=', 'data-rb-cable-p0=', 'data-rb-cable-pk=', 'data-rb-cable-vg=', 'data-rb-cable-txcat=', 'data-rb-cable-reference=']) assert.ok(blocksSourceStage1.includes(marker), 'кнопка трансформатора передаёт параметр: ' + marker);
assert.ok(blocksSourceStage1.includes("transformerActionRecord(p, 'verified')") && blocksSourceStage1.includes("transformerActionRecord(m, 'reference')"), 'обе таблицы трансформаторов используют кнопку «Рассчитать»');
assert.ok(blocksSourceStage1.includes('cableActionButton(..., undefined, `<button') || blocksSourceStage1.includes("data-rb-layer=\"verified\""), 'переход в каталог трансформаторов сохранён вторичной кнопкой');
for (const marker of ['data-rb-cable-iout=', 'data-rb-cable-iacc=', 'data-rb-cable-volt=', 'data-rb-cable-res=', 'data-rb-cable-power=', 'data-rb-cable-kind=', 'data-rb-cable-overload=']) assert.ok(blocksSourceStage1.includes(marker), 'кнопка ЧРП/периферии передаёт параметр: ' + marker);
assert.ok(blocksSourceStage1.includes("data-rb-open-tool=\"vfd_catalog\"") && blocksSourceStage1.includes("data-rb-open-tool=\"vfd_accessories\""), 'переход в каталоги ЧРП и периферии сохранён вторичной кнопкой');
assert.ok(blocksSourceStage1.includes("toolId: t.id, values: v}, undefined, `<button type=\"button\" class=\"rb-calc-secondary\" data-rb-open-tool=\"vfd_catalog\""), 'таблица ЧРП использует кнопку «Рассчитать»');
assert.ok(blocksSourceStage1.includes("rated_output_current_a: c.rated_output_current_a") && blocksSourceStage1.includes("continuous_power_w: x.continuous_power_w"), 'строки ЧРП и периферии передают параметры в действие');
for (const marker of ['data-rb-cable-pkw=', 'data-rb-cable-rpm=', 'data-rb-cable-ia=', 'data-rb-cable-uv=', 'data-rb-cable-mseries=']) assert.ok(blocksSourceStage1.includes(marker), 'кнопка двигателя передаёт параметр: ' + marker);
assert.ok(blocksSourceStage1.includes('data-rb-open-tool="motor_catalog"') && blocksSourceStage1.includes("P:item.P, n:item.n, I:item.I, U:item.U"), 'таблица двигателей использует кнопку «Рассчитать» и сохраняет переход в каталог');
assert.ok(blocksSourceStage1.includes('data-rb-calc-cable'), 'в строке блока есть кнопка «Рассчитать»');
assert.ok(blocksSourceStage1.includes('disabled title="${esc(action.reason'), 'несовместимая строка показывает недоступную кнопку с пояснением');
assert.ok(blocksSourceStage1.includes("cableOpenButton(candidate, true)") && blocksSourceStage1.includes('В каталог'), 'переход в каталог сохранён второстепенной кнопкой');
assert.ok(blocksSourceStage1.includes('Оценочный режим:</b> нормативные таблицы IEC/ПУЭ не применены; столбец Iz не рассчитывается'), 'в оценке блок не использует нормативные таблицы');
assert.ok(blocksSourceStage1.includes('CABLE_ESTIMATE_ACTION_TOOLS') && blocksSourceStage1.includes("'cablebydrop'") && blocksSourceStage1.includes("'quick'"), 'в оценочном режиме блок показывается для поддерживаемых кабельных расчётов');
assert.ok(blocksSourceStage1.includes('panel.izFor(candidate, criteria.method || \'\', criteria.loaded'), 'Iz синхронизирован с числом нагруженных жил расчёта');

/* 6. UI и index.html подключают блоки автоматически. */
const ui = fs.readFileSync(path.join(src, 'ui.js'), 'utf8');
const html = fs.readFileSync(path.join(src, 'index.html'), 'utf8');
assert.ok(ui.includes('EAResultBlocks.render(t,v,r,'), 'калькулятор вызывает блоки под результатами');
const blocksSource = fs.readFileSync(path.join(src, 'result-blocks.js'), 'utf8');
assert.ok(blocksSource.includes('data-rb-more') && blocksSource.includes('Показать ещё'), 'в блоках есть кнопка «Показать ещё»');
assert.ok(blocksSource.includes('.rb-norm-badge{display:inline-block;white-space:normal') && blocksSource.includes('.rb-scroll .rb-table{min-width:680px}'), 'мобильные правила таблиц и бейджей результатов');
assert.ok(blocksSource.includes('data-rb-dialog-more') && blocksSource.includes('rbResultDialog'), 'есть общее окно со списком и догрузкой');
assert.ok(blocksSource.includes('rb-mobile-cards') && blocksSource.includes('mobileCardHtml') && blocksSource.includes('rb-dialog-note-fold') && blocksSource.includes('isMobileDialogViewport'), 'на мобильном окно показывает карточки, компактную шапку и сворачиваемое пояснение');
assert.ok(blocksSource.includes('box-sizing:border-box;padding:8px 10px;font-size:13px'), 'мобильное поле поиска не создаёт горизонтального переполнения окна');
assert.ok(blocksSource.includes('Только близкие') && blocksSource.includes('Все подходящие'), 'в окне есть фильтр близких и всех подходящих');
assert.ok(blocksSource.includes('rbDialogFacets') && blocksSource.includes('data-rb-facet value=') && blocksSource.includes('data-rb-facet-reset'), 'в окне есть мультивыбор сброса и чекбоксы фильтра');
assert.ok((blocksSource.match(/\{label: 'Семейство'\}/g) || []).length >= 6, 'семейство выводится колонкой в кабельных блоках');
assert.ok(blocksSource.includes("label: 'Серия'") && blocksSource.includes("label: 'Производитель'"), 'аналогичные фильтры есть для двигателей, реле и арматуры');
for (const fn of ['appendCoordinationGuidelinesBlock','appendFuseReferenceBlock','appendMcbReferenceBlock','appendSelectivityReferenceBlock','appendSpdReferenceBlock','appendRcdReferenceBlock','appendCableThermalCatalogBlock','appendLoopReferenceBlock','appendAmpacityReferenceBlock','appendCablescCatalogBlock','appendNetworkScCatalogBlock','appendMaxLengthCatalogBlock','appendDistributedCatalogBlock','appendOpenCapacitanceBlock']) {
  assert.ok(blocksSource.includes('function ' + fn + '(') && blocksSource.includes(fn + '(wrap'), 'новый табличный блок подключён: ' + fn);
}
for (const fn of ['appendContactorCatalogBlock','appendCoordinationTableBlock','appendVlConductorsBlock','appendGlandIpExBlock','appendCoaxReferenceBlock','appendOpticalFiberBlock']) {
  assert.ok(blocksSource.includes('function ' + fn + '(') && blocksSource.includes(fn + '(wrap'), 'новый справочный блок подключён: ' + fn);
}
/* Справочники IP/Ex, проводов ВЛ и коаксиальных/оптических кабелей. */
require(path.join(src, 'ip-ex-reference.js'));
require(path.join(src, 'vl-conductors-reference.js'));
require(path.join(src, 'coax-optical-reference.js'));
assert.equal(globalThis.EAIPExReference.parseIp(66).code, 'IP66');
assert.match(globalThis.EAIPExReference.parseIp('IP66').second.condition, /струи/i);
assert.equal(globalThis.EAIPExReference.minExIp(21), 'IP6X');
assert.equal(globalThis.EAIPExReference.minExIp(22), 'IP5X');
assert.ok(globalThis.EAIPExReference.compatibility.length >= 4 && globalThis.EAIPExReference.exProtection.length >= 10);
assert.equal(globalThis.EAIPExReference.exEnclosures.length, 18, '18 размеров нержавеющих Ex-оболочек ROSE IG');
assert.equal(globalThis.EAIPExReference.exEnclosureMeta.ingress_protection, 'IP66 по EN 60529');
assert.equal(globalThis.EAIPExReference.exEnclosures[0].product_exe, 'IGExe 35010');
assert.equal(globalThis.EAIPExReference.exEnclosuresEatonExcell.length, 41, 'Eaton Ex-CELL: 41 размер XLV');
assert.equal(globalThis.EAIPExReference.exEnclosuresEatonGhg64.length, 11, 'Eaton GHG 64: 11 размеров');
assert.equal(globalThis.EAIPExReference.exEnclosureMetaExcell.ingress_protection, 'IP66 (UL Type 3S, 4, 4X)');
assert.equal(globalThis.EAVlConductorsReference.items().length, 245, 'провода ВЛ: АС + АЖ/АН/А1/А2 + А + М + ПС + термостойкие и плакированные по ГОСТ 839-2019');
assert.ok(globalThis.EAVlConductorsReference.filter({brands: ['А']}).length === 21 && globalThis.EAVlConductorsReference.filter({brands: ['М']}).length === 13, 'марки А и М добавлены по ГОСТ 839-2019, таблицы А.1–А.2');
assert.equal(globalThis.EAVlConductorsReference.filter({brands: ['А']}).find(x => x.model === 'А 35').r20_ohm_km, 0.8347, 'R20 провода А 35 по ГОСТ 839-2019');
assert.equal(globalThis.EAVlConductorsReference.filter({brands: ['М']}).find(x => x.model === 'М 25').breaking_force_n, 9463, 'разрывное усилие М 25 по ГОСТ 839-2019');
assert.ok(globalThis.EAVlConductorsReference.filter({minSection: 35, brands: ['АС']}).some(x => x.model === 'АС 35/6,2'));
assert.ok(globalThis.EAVlConductorsReference.filter({minSection: 35, brands: ['АС']}).every(x => x.section_mm2 >= 35));
assert.ok(globalThis.EAVlConductorsReference.filter({minDiameter: 11.4}).some(x => x.model === 'АС 70/11'));
assert.equal(globalThis.EAVlConductorsReference.filter({brands: ['АН']}).find(x => x.model === 'АН 16').breaking_force_n, 3734, 'АН 16: данные заменены на таблицу А.3 ГОСТ 839-2019');
assert.equal(globalThis.EAVlConductorsReference.filter({brands: ['АС']}).length, 47, 'АС: все 47 позиций таблицы А.4 ГОСТ 839-2019');
assert.equal(globalThis.EAVlConductorsReference.filter({brands: ['АТ2С']}).length, 11, 'АТ2С: таблица А.6 ГОСТ 839-2019');
assert.equal(globalThis.EAVlConductorsReference.filter({brands: ['АСвп']}).length, 6, 'АСвп: таблица А.8 ГОСТ 839-2019');
assert.equal(globalThis.EACoaxOpticalReference.coax().length, 9);
assert.equal(globalThis.EACoaxOpticalReference.singleMode().length, 6);
assert.equal(globalThis.EACoaxOpticalReference.multiMode().length, 5);
assert.equal(globalThis.EACoaxOpticalReference.vendorFibers().length, 3, 'Corning ClearCurve OM2/OM3/OM4');
assert.equal(globalThis.EACoaxOpticalReference.lossNorms().values.length, 5, 'ориентиры потерь на сварках/соединителях');
assert.equal(globalThis.EACoaxOpticalReference.coaxAnalogues().length, 4, 'российские аналоги RG/LMR');
const lmr300 = globalThis.EACoaxOpticalReference.coax().find(x => x.model === 'LMR-300-75 (75 Ом)');
assert.ok(lmr300 && lmr300.z0_ohm === 75 && lmr300.attenuation_db_100m['450'] === 12.7, 'LMR-300-75: паспортные данные Times Microwave');
assert.equal(globalThis.EACoaxOpticalReference.attenuationAt(globalThis.EACoaxOpticalReference.coax()[0], 100), 28);
const ampacityTool = core.T.find(t => t.id === 'cable_ampacity_correct');
for (const key of ['insul', 'install', 'cores']) assert.ok(ampacityTool.f.some(f => f[0] === key), 'cable_ampacity_correct: поле ' + key);
assert.ok(blocksSource.includes('Наименование') && blocksSource.includes('tableHtml('), 'таблицы выводят полное наименование без обрезки');
for (const fn of ['appendParamBlock','appendCableProtectCatalogBlock','appendInstrumentCatalogBlock','appendRoutingBlock','appendGlandBlock','appendConduitBlock','appendWireReferenceBlock','appendVlSipBlock']) {
  assert.ok(ui.length && fs.readFileSync(path.join(src, 'result-blocks.js'), 'utf8').includes(fn + '('), 'блок подключён в рендере: ' + fn);
}
assert.ok(/<script src="result-blocks\.js" defer><\/script>/.test(html), 'result-blocks.js подключён с defer');
assert.ok(/<script src="cable-catalog-index\.js" defer><\/script>/.test(html) === false, 'индекс кабелей не загружается статически');
assert.ok(/<script src="cable-catalog-reference\.js" defer><\/script>/.test(html), 'справочник IEC 60228 подключён с defer');

console.log('Блоки под результатами: нормативная основа, кабели/аксессуары, двигатели, тепловые реле, пускатели и окно «Показать ещё» — PASS');
