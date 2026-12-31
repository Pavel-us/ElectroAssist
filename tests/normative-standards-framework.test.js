'use strict';
/* Этап 1: каркас модульных нормативов. Схемы, профили, манифесты стандартов
 * и автосборка согласованы; совместимый фасад старых таблиц не изменился. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'src');
const DATA = path.join(ROOT, 'data', 'normative');

execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'normative', 'build.js'), '--check'], { stdio: 'pipe' });

for (const rel of [
  'schema/profile.schema.json',
  'schema/standard.schema.json',
  'schema/table.schema.json',
  'schema/template.schema.json',
  'schema/rule.schema.json',
  'profiles/pue.json',
  'profiles/iec.json',
  'standards/pue-7/standard.json',
  'standards/iec-60364-5-52/standard.json'
]) {
  assert.ok(fs.existsSync(path.join(DATA, rel)), rel + ' существует');
  JSON.parse(fs.readFileSync(path.join(DATA, rel), 'utf8'));
}
assert.ok(fs.existsSync(path.join(SRC, 'normative-standards.js')), 'сгенерированный модуль стандартов существует');
assert.ok(!/https?:\/\//.test(fs.readFileSync(path.join(SRC, 'normative-standards.js'), 'utf8')), 'в сгенерированных стандартах нет внешних URL');

const standardSchema = JSON.parse(fs.readFileSync(path.join(DATA, 'schema', 'standard.schema.json'), 'utf8'));
assert.ok(standardSchema.required.includes('profile') && standardSchema.required.includes('tables'), 'манифест стандарта требует профиль и список таблиц');
const tableSchema = JSON.parse(fs.readFileSync(path.join(DATA, 'schema', 'table.schema.json'), 'utf8'));
assert.ok(tableSchema.properties.status && tableSchema.properties.sourceKey && tableSchema.properties.revision, 'контракт таблицы поддерживает статус, источник и редакцию');

require(path.join(SRC, 'normative-tables.js'));
require(path.join(SRC, 'normative-standards.js'));
const legacy = JSON.parse(fs.readFileSync(path.join(DATA, 'tables.json'), 'utf8'));
assert.deepEqual(global.EANormativeTables.tables, legacy.tables, 'совместимый фасад EANormativeTables.tables совпадает с tables.json');
const mod = global.EANormativeStandards;
assert.ok(mod && mod.schemaVersion === 1, 'EANormativeStandards загружается');
assert.deepEqual(Object.keys(mod.profiles).sort(), ['aszns', 'bs7671', 'hd60364', 'iec', 'iec60204', 'iec61439', 'is', 'nf', 'pue', 'vde'], 'профили обнаружены автосборкой');
assert.deepEqual(Object.keys(mod.standards).sort(), ['as-nzs-3008-1-1', 'bs-7671', 'gost-183-74', 'gost-21616-91', 'gost-28836-90', 'gost-29322-2014', 'gost-29329-92', 'gost-3062-80', 'gost-3063-80', 'gost-3064-80', 'gost-32144', 'gost-34819-2021', 'gost-6651', 'gost-8-453-82', 'gost-8-631', 'gost-iec-60034-1', 'gost-iec-60034-2-2', 'gost-iec-60034-25', 'gost-iec-60062', 'gost-iec-60898-1', 'gost-iec-60947-2', 'gost-iec-60947-4-1', 'gost-iec-61643', 'gost-iec-61800-3', 'gost-oiml-r76-1', 'gost-r-50571-4-44', 'gost-r-50571-5-54', 'gost-r-53245-2008', 'gost-r-59789', 'gost-r-8-585-2001', 'gost-r-iec-60949', 'gost-r-iec-62305-4', 'hd-60364-5-52', 'iec-60034-1', 'iec-60034-2-2', 'iec-60204-1', 'iec-60364-4-41', 'iec-60364-4-43', 'iec-60364-5-52', 'iec-60364-5-54', 'iec-60584-1', 'iec-60751', 'iec-60853-1', 'iec-60853-2', 'iec-60909-0', 'iec-60947-2', 'iec-60947-4-1', 'iec-60947-7-1', 'iec-61439-1', 'is-3961', 'nf-c-15-100', 'pue-7', 'vde-0100-430'], 'стандарты обнаружены автосборкой');
for (const standard of Object.values(mod.standards)) {
  assert.ok(mod.profiles[standard.profile], standard.id + ': профиль существует');
  assert.ok(standard.tablesData && typeof standard.tablesData === 'object', standard.id + ': таблицы представлены объектом');
}
assert.ok(mod.tableIndex && typeof mod.tableIndex === 'object', 'индекс таблиц сформирован');

/* Этап 2: таблицы ПУЭ перенесены в стандарт pue-7; legacy-файл хранит только IEC. */
const pue = mod.standards['pue-7'];
assert.equal(Object.keys(pue.tablesData).length, 58, 'pue-7 содержит 58 числовых таблиц ПУЭ после объединения дублей и удаления пустых заглушек');
assert.equal(mod.tableIndex['PUE-1.3.6'], 'pue-7', 'PUE-1.3.6 принадлежит pue-7');
assert.equal(pue.tablesData['PUE-1.3.6'].status, 'transcribed', 'рабочая таблица имеет статус transcribed');
assert.equal(pue.tablesData['PUE-1.3.6'].sourceKey, 'pue-7', 'рабочая таблица ссылается на стандарт-источник');
assert.equal(pue.tablesData['PUE-1.3.6'].verificationDate, '2026-12-26', 'рабочая таблица имеет дату сверки');
assert.equal(pue.tablesData['2.5.12'], undefined, 'пустые справочные заглушки 2.5.12–2.5.40 удалены из числового реестра');
assert.ok(pue.tablesData['PUE-1.3.6'].applicability && pue.tablesData['PUE-1.3.6'].applicability.objectScope.includes('cable'), 'область применения сохранена');
assert.equal(pue.templatesData['ampacity-source'].kind, 'sourceLabelTemplates', 'шаблоны перенесены в стандарт');
assert.equal(global.EANormativeTables.sourceLabelTemplates.ampacity.byInsulation.PVC, 'ПВХ — прямое соответствие таблице, консервативно по температурной базе {tableTempC} °C вместо номинальных {nominalTempC} °C', 'совместимый фасад получает шаблоны из стандарта');
const legacySource = JSON.parse(fs.readFileSync(path.join(DATA, 'legacy-tables.json'), 'utf8'));
assert.ok(Object.keys(legacySource.tables).every(id => id.startsWith('IEC')), 'legacy-tables.json хранит только IEC-таблицы');
assert.deepEqual(Object.keys(legacySource.tables), [], 'после этапа 5 все таблицы перенесены в стандарты');
assert.ok(!Object.keys(legacySource.tables).some(id => id.startsWith('PUE-') || /^2\.5\./.test(id)), 'в legacy-файле не осталось таблиц ПУЭ');
assert.ok(!legacySource.sourceLabelTemplates, 'шаблоны ПУЭ удалены из legacy-файла');

/* Этап 3: таблицы ПУЭ объединены в основном реестре pue-7; extra-фасад хранит только не-ПУЭ профили. */
assert.equal(Object.keys(pue.extraTablesData).length, 0, 'в pue-7 не осталось дублирующего extra-слоя');
assert.equal(mod.tableIndex['PUE-1.3.4'], 'pue-7', 'таблица PUE-1.3.4 принадлежит pue-7');
assert.equal(pue.tablesData['PUE-1.3.4'].sourceKey, 'pue-7');
assert.equal(pue.tablesData['PUE-1.3.4'].rows.find(row => String(row[0]) === '2.5')[1], 30, 'значения PUE-1.3.4 сохранены в каноническом реестре');
require(path.join(SRC, 'normative-extra-data.js'));
const extraTables = global.EAExtraTablesData;
assert.equal(Object.keys(extraTables.tables).length, 37, 'совместимый EAExtraTablesData содержит 37 таблиц стандартов вне legacy-слоя');
assert.equal(extraTables.tables['PUE-1.3.4'], undefined, 'дублирующая таблица ПУЭ удалена из extra-фасада');
assert.equal(extraTables.anomalies.length, 0, 'контроль аномалий сохранён');
const legacyExtra = JSON.parse(fs.readFileSync(path.join(DATA, 'legacy-extra-tables.json'), 'utf8'));
assert.ok(Object.keys(legacyExtra.tables).every(id => !id.startsWith('PUE-')), 'legacy-extra-tables.json не содержит таблиц ПУЭ');
assert.equal(Object.keys(legacyExtra.tables).length, 0, 'все дополнительные таблицы перенесены в стандарты');
assert.equal(mod.tableIndex['IEC60909-T1'], 'iec-60909-0', 'таблица IEC 60909 перенесена в стандарт');
assert.equal(mod.extraTableIndex['BS-7671-4D1A'], 'bs-7671', 'таблицы BS 7671 принадлежат стандарту bs-7671');
assert.equal(mod.extraTableIndex['VDE-0100-12-1'], 'vde-0100-430');
assert.equal(mod.extraTableIndex['IEC-60204-1-Conductors'], 'iec-60204-1');
assert.equal(mod.extraTableIndex['IEC-61439-1-Busbars-Cu'], 'iec-61439-1');
assert.equal(extraTables.tables['IEC-61439-1-Busbars-Cu'].rows['20x5'][3], 178, 'IEC 61439-1 K.1: 20x5 одна шина = 178 А');
assert.equal(extraTables.tables['IEC-61439-1-K2'].rows['60'][2], 1.48, 'IEC 61439-1 K.2: k4 при 60 °C / 90 °C');
assert.equal(extraTables.tables['IEC-61439-1-Cables-Cu'].rows['4'][2], 14, 'IEC 61439-1 H.1: 4 мм² в желобе = 14 А');
assert.equal(extraTables.tables['IEC-61439-1-H2'].rows['55'][1], 0.61, 'IEC 61439-1 H.2: k1 при 55 °C');
assert.equal(mod.extraTableIndex['HD-60364-5-52-B52-2'], 'hd-60364-5-52');
assert.equal(mod.extraTableIndex['IS-3961-CU'], 'is-3961');
assert.equal(mod.extraTableIndex['ASNZS-3008-T13'], 'as-nzs-3008-1-1');
assert.equal(mod.extraTableIndex['NF-52G'], 'nf-c-15-100', 'таблицы NF принадлежат стандарту nf-c-15-100');
assert.equal(extraTables.tables['NF-52H'].rows.cu['4']['1'], 28, 'значения NF-52H сохранены в совместимом фасаде');
assert.equal(mod.standards['nf-c-15-100'].rulesData.corrections.rules.grouping52R.touching['2'], 0.76);
assert.equal(mod.standards['nf-c-15-100'].rulesData.corrections.rules.ground52L[0][1], 1.1);

/* Этап 3b: правила перегрузки, минимальных сечений и группировки перенесены в pue-7. */
assert.equal(pue.rulesData.overload.rules.pue.conductorFactor, 1.25, 'коэффициент перегрузки ПУЭ читается из rules');
assert.equal(mod.standards['gost-iec-60898-1'].rulesData['modular-breaker'].rules.tripFactor, 1.45, 'коэффициент модульного автомата читается из rules ГОСТ IEC 60898-1');
assert.equal(mod.standards['gost-iec-60898-1'].rulesData['modular-breaker'].rules.standard, 'ГОСТ IEC 60898-1');
assert.equal(pue.rulesData['minimum-sections'].rules.uses.pipes[2], 'табл. 2.1.1 (п. 2.1.14)', 'ссылка минимального сечения хранится в rules');
assert.equal(pue.rulesData['minimum-sections'].rules.uses['res-group'][2], 'табл. 7.1.1');
assert.equal(pue.rulesData['ampacity-selection'].rules.cableTables.cu, 'PUE-1.3.6', 'правило выбора таблицы ПУЭ хранится в rules');
assert.equal(pue.metadata.objectScope.includes('cable'), true, 'метаданные pue-7 заполнены');
assert.ok(pue.metadata.methods.includes('pue-ground-three-core'));
assert.deepEqual(pue.rulesData.grouping.rules.multilayer.singleCore[0], [2, 2, 0.85], 'таблица 1.3.12 хранится в rules');
assert.ok(!legacySource.profileMap.pueMinUses, 'pueMinUses удалён из legacy-tables.json');
assert.equal(global.EANormativeTables.profileMap.pueMinUses.pipes[2], 'табл. 2.1.1 (п. 2.1.14)', 'совместимый фасад собирает pueMinUses из rules');

/* Этап 4: IEC B.52.x и каталог A.52.3 перенесены в стандарт iec-60364-5-52. */
const iec = mod.standards['iec-60364-5-52'];
assert.equal(iec.status, 'transcribed');
assert.equal(iec.verificationDate, '2026-12-26');
assert.equal(mod.datasetIndex['iec-ampacity-db'], 'iec-60364-5-52', 'БД B.52.x принадлежит IEC-стандарту');
assert.equal(mod.datasetIndex['installation-catalog'], 'iec-60364-5-52', 'каталог A.52.3 принадлежит IEC-стандарту');
assert.equal(iec.metadata.sectionSeries, 'cable');
assert.deepEqual(iec.metadata.methods, ['A1', 'A2', 'B1', 'B2', 'C', 'D1', 'D2', 'E', 'F', 'G']);
assert.ok(iec.metadata.insulationScope.includes('pvc') && iec.metadata.insulationScope.includes('xlpe'), 'метаданные IEC содержат области изоляции');
assert.equal(iec.metadata.temperatureBases.ambientAirBaseC, 30);
assert.equal(iec.metadata.temperatureBases.conductorXlpeC, 90);
const iecDbJson = JSON.parse(fs.readFileSync(path.join(SRC, 'iec-ampacity-db.json'), 'utf8'));
const iecCatalogJson = JSON.parse(fs.readFileSync(path.join(SRC, 'iec-installation-catalog.json'), 'utf8'));
assert.deepEqual(iecDbJson, iec.datasetsData['iec-ampacity-db'].data, 'сгенерированный JSON БД совпадает с dataset стандарта');
assert.deepEqual(iecCatalogJson, iec.datasetsData['installation-catalog'].data, 'сгенерированный JSON каталога совпадает с dataset стандарта');
assert.equal(Object.keys(iecDbJson.iec2009Complete.tables).length, 12, 'B.52.2–B.52.13 сохранены');
assert.equal(Object.keys(iecDbJson.iec2009Complete.correctionTables).length, 8, 'B.52.14–B.52.21 сохранены');
assert.equal(iecCatalogJson.items.length, 57, 'каталог A.52.3 содержит 57 позиций');

/* Этап 5: защитные/PE-таблицы и правила вынесены в самостоятельные стандарты. */
for (const id of ['iec-60364-4-41', 'iec-60364-4-43', 'iec-60364-5-54']) {
  assert.equal(mod.standards[id].status, 'transcribed', id + ': статус transcribed');
  assert.equal(mod.standards[id].verificationDate, '2026-12-26', id + ': дата сверки');
}
assert.equal(mod.tableIndex['IEC-TN-TIME'], 'iec-60364-4-41');
assert.equal(mod.tableIndex['IEC-K-PHASE'], 'iec-60364-4-43');
assert.equal(mod.tableIndex['IEC-K-PE-OUT'], 'iec-60364-5-54');
assert.equal(mod.tableIndex['IEC-K-PE-IN'], 'iec-60364-5-54');
assert.equal(mod.tableIndex['IEC-PE-SECTION'], 'iec-60364-5-54');
assert.equal(mod.tableIndex['IEC-NEUTRAL'], 'iec-60364-5-52');
assert.equal(mod.tableIndex['IEC-C.52.2'], 'iec-60364-5-52', 'приложение C IEC 60364-5-52 перенесено в стандарт');
assert.equal(mod.tableIndex['IEC-G.52.1'], 'iec-60364-5-52', 'приложение G IEC 60364-5-52 перенесено в стандарт');
assert.equal(mod.tableIndex['IEC-60947-7-1-T1'], 'iec-60947-7-1', 'таблицы IEC 60947-7-1 перенесены в отдельный стандарт');
assert.equal(mod.standards['iec-60947-7-1'].profile, 'iec');
assert.ok(pue.rulesData['protective-conductor'], 'правила PE/заземлителей ПУЭ хранятся в pue-7');
assert.equal(pue.rulesData['protective-conductor'].rules.tableIds.out, 'PUE-1.7.6');
assert.equal(pue.rulesData['protective-conductor'].rules.earthElectrode.materials.copper.items.rope[1], 'сечение 35 мм², диаметр проволоки 1,8 мм');
assert.ok(mod.standards['iec-60364-5-54'].rulesData['protective-conductor'], 'правила PE/заземлителей IEC хранятся в iec-60364-5-54');
assert.equal(mod.standards['iec-60364-5-54'].rulesData['protective-conductor'].rules.kByPlace.out.cu['каучук'], 159);
/* Этап 5b: поправки/группировка/гармоники IEC и правила моторов/ВЛ вынесены в rules. */
assert.equal(mod.standards['iec-60364-5-52'].rulesData.corrections.rules.air.PVC[0], 1.22, 'поправки IEC читаются из rules');
assert.equal(mod.standards['iec-60364-5-52'].rulesData['special-grouping'].rules.B52_18.rows[0][4], 0.9);
assert.equal(mod.standards['iec-60364-5-52'].rulesData['harmonic-factors'].rules.rows[3].max, null, 'верхняя граница гармоники в JSON задаётся null');
assert.equal(pue.rulesData['motor-branch'].rules.zoneFactors.hazardous, 125, 'правила двигателей ПУЭ хранятся в pue-7');
assert.equal(pue.rulesData['motor-branch'].rules.protectionRatios.fuse, 300);
assert.equal(pue.rulesData['overhead-lines'].rules.asConstructions['120'][1].value, '120/27', 'конструкции АС и таблицы ВЛ хранятся в pue-7');
assert.equal(pue.rulesData['overhead-lines'].rules.earthingResistance.bands[3].value, 30);
assert.equal(mod.standards['iec-60947-2'].rulesData['mccb-calibration'].rules.nonTrippingFactor, 1.05, 'калибровка MCCB IEC хранится в rules');
assert.equal(mod.standards['iec-60947-2'].rulesData['mccb-calibration'].rules.conventionalTime.maxCurrentA, 63);
assert.equal(pue.rulesData['fire-zones'].rules.entries['machine-spark'].values[1], 'IP54*');
assert.equal(pue.rulesData['conduit-fill'].rules.boxLimits['box-open'], 40);
assert.equal(pue.rulesData['cable-overload-1.3'].rules.polymer.peRatio, 1.1);
assert.equal(pue.rulesData.citations.rules.tables.cableCu.tableId, 'PUE-1.3.6', 'ссылки ПУЭ централизованы в rules/citations.json');
assert.equal(mod.standards['iec-60364-5-52'].rulesData.citations.rules.tables.b52_14.number, 'B.52.14', 'ссылки IEC централизованы в rules/citations.json');
assert.equal(mod.standards['gost-32144'].rulesData['power-quality'].rules.voltageClasses['0.38'].thd95, 8, 'ГОСТ 32144 выделен в отдельный стандарт профиля pue');
assert.equal(mod.standards['gost-32144'].rulesData['power-quality'].rules.frequencyHz.sync.limit95, 0.2);
assert.equal(mod.standards['gost-32144'].rulesData['power-quality'].rules.voltageUnbalanceGost.limit, 2);
assert.equal(mod.standards['gost-iec-60947-2'].rulesData['mccb-calibration'].rules.trippingFactor, 1.3, 'ГОСТ IEC 60947-2 выделен в отдельный стандарт');
assert.equal(mod.standards['gost-iec-60034-1'].rulesData['motor-temp-rise'].rules.items['1b'][1]['155'][1], 105, 'ГОСТ IEC 60034-1 выделен в отдельный стандарт');
assert.equal(mod.standards['gost-iec-60947-4-1'].rulesData['contactor-test'].rules.classes['10'].normal[1], 10);
assert.equal(mod.standards['gost-iec-60947-4-1'].rulesData['motor-annex-g'].rules.threePhase.columns['460'][8], 14);
assert.match(mod.standards['iec-60947-4-1'].rulesData['motor-annex-g'].rules.tripClasses['10'].D, /4 < Tp ≤ 10/);
assert.equal(mod.standards['gost-r-50571-5-54'].rulesData['pe-gost'].rules.table, '54.2');
assert.equal(mod.standards['gost-8-631'].rulesData['load-cell'].rules.classes.C.maxN, 10000, 'ГОСТ 8.631 выделен в отдельный стандарт');
assert.equal(mod.standards['gost-oiml-r76-1'].rulesData['weighing-scales'].rules.mpeFactors.III[1].factor, 1, 'ГОСТ OIML R 76-1 выделен в отдельный стандарт');
assert.deepEqual(mod.standards['gost-oiml-r76-1'].rulesData['weighing-scales'].rules.loadCellClassMap.III, ['B', 'C']);
assert.equal(mod.standards['gost-iec-60034-2-2'].rulesData['machine-losses'].rules.heatTransfer.natural, 15);
assert.equal(mod.standards['gost-r-50571-4-44'].rulesData.overvoltage.rules.uwTable['230/400'].II, 2.5);
assert.equal(mod.standards['gost-iec-61643'].rulesData.spd.rules.minUcFactor, 1.1);
assert.equal(mod.standards['gost-r-59789'].rulesData.lightning.rules.ki.III, 0.04);
assert.equal(mod.standards['gost-r-59789'].rulesData.lightning.rules.sphereRadii.III, 45);
assert.equal(mod.standards['gost-6651'].rulesData.rtd.rules.sensors.pt100.R0, 100);
assert.equal(mod.standards['gost-6651'].rulesData.rtd.rules.sensors.cu100.type, 'm');
assert.equal(mod.standards['gost-6651'].rulesData.rtd.rules.sensors.ni100.type, 'n');
assert.equal(mod.standards['gost-6651'].rulesData.rtd.rules.accuracyClasses.C.nickel[1], 180);
assert.equal(mod.standards['gost-183-74'].rulesData['winding-temperature'].rules.materials[0].value, 234.5);
assert.equal(mod.standards['gost-iec-61800-3'].rulesData['vfd-filter'].rules.currentMarginMin, 1.1);
assert.equal(mod.standards['gost-iec-60062'].rulesData.marking.rules.rcColors.length, 12);
assert.equal(mod.standards['gost-iec-60062'].rulesData.marking.rules.capVoltLetters.K, 63);
assert.equal(mod.standards['gost-8-453-82'].rulesData['scale-verification'].rules.mpeSource, 'ГОСТ OIML R 76-1-2011, таблица 6');
assert.equal(mod.standards['iec-60751'].rulesData['iec60751-accuracy'].rules.AA.a, 0.1);
assert.equal(mod.standards['iec-60034-1'].rulesData['motor-temp-rise'].rules.items['1b'][1]['155'][1], 105);
assert.equal(mod.standards['gost-r-53245-2008'].rulesData['optical-losses'].rules.fibers['sm-outdoor'].coeff, 0.5);
assert.equal(mod.standards['gost-r-iec-60949'].rulesData.nonadiabatic.rules.defaultEpsilon, 1);
assert.equal(mod.standards['gost-34819-2021'].rulesData['luminaire-requirements'].rules.note.includes('ГОСТ 34819-2021'), true);
assert.equal(mod.standards['gost-29322-2014'].rulesData['nominal-voltage'].rules.lowVoltage, '230/400');
assert.equal(mod.standards['gost-r-8-585-2001'].rulesData.thermocouples.rules.tcd.K.r[1], 1372);
assert.equal(mod.standards['iec-60584-1'].rulesData.thermocouples.rules.tcr.B[0], 600);
/* Этап 6: каждый ГОСТ-стандарт профиля pue имеет проверяемые метаданные и содержимое. */
const gostStandards = Object.values(mod.standards).filter(s => s.id.startsWith('gost-'));
assert.ok(gostStandards.length >= 27, 'пакет GOST-стандартов сформирован');
for (const s of gostStandards) {
  assert.equal(s.profile, 'pue', s.id + ': профиль pue');
  assert.ok(s.verificationDate, s.id + ': дата сверки');
  assert.ok(Object.keys(s.tablesData).length + Object.keys(s.extraTablesData).length + Object.keys(s.rulesData).length + Object.keys(s.datasetsData).length > 0, s.id + ': есть данные, правила или таблицы');
}

console.log('Каркас модульных нормативов: схемы, профили, автосборка стандартов, ПУЭ, extra-таблицы, rules, IEC B.52.x, защитные стандарты, моторы, ВЛ, зоны, перегрузка, citations, ГОСТ и этап 6 — PASS');
