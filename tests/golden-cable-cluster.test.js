'use strict';
/* Трёхуровневые золотые тесты кабельного кластера (cable_sizing_full и
 * cablebybreaker): 1) точные числовые/нормативные значения, 2) структура
 * строк kind/code, счётчики и баннер ограничений, 3) снимки презентации. */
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
for (const file of ['iec-ampacity-db', 'iec-installation-catalog', 'pue-normative-data', 'normative-extra-data', 'normative-extra', 'normative-links']) require(path.join(ROOT, 'src', file + '.js'));
require(path.join(ROOT, 'src', 'core.js'));
require(path.join(ROOT, 'src', 'normative.js'));
const core2 = require(path.join(ROOT, 'src', 'core2.js'));
const blocks = require(path.join(ROOT, 'src', 'result-blocks.js'));
const N = global.EANormative;
const sizingTool = core2.T.find(t => t.id === 'cable_sizing_full');
const cbTool = core2.T.find(t => t.id === 'cablebybreaker');
assert.ok(sizingTool && cbTool, 'кабельные инструменты зарегистрированы');

const setProfile = profile => N.save({ profile, mode: 'database', revision: '', ampacityCsv: '', criteriaCsv: '', maxVoltageDrop: '', tripMultiplier: '', region: '', notes: '' });
const sizingBase = {
  I: 32, U: 400, ph: '3', L: 40, du: 3, cos: 0.9, currentType: 'ac', xkm: 0.08,
  mat: 'cu', install: '', normMethod: '', method: 'B2', variant: '', cores: 3, loaded: 3,
  insulation: 'XLPE', ambientC: 30, soilRho: 2.5, group: 1, parallel: 1, kt: 1, kg: 1,
  kother: 1, Ik: 6, t: 0.2, k: 'auto', pueSoilRho: 120, groundSpacing: 100,
  pueGroupLayout: 'multilayer', pueMinUse: 'none', objectType: 'cable'
};
const cbBase = { In: 16, curve: 'C', U: 230, ph: 1, mat: 'cu', L: 30, cos: 0.95, du: 3, temp: 30, insul: 'pvc', condT: 20, xkm: 0, group: 1, install: 'air' };
const caseDefs = {
  pue_air_xlpe_25: { profile: 'pue', tool: sizingTool, base: sizingBase, input: { normMethod: 'pue-air-three-core' } },
  pue_ground_pvc_long: { profile: 'pue', tool: sizingTool, base: sizingBase, input: { normMethod: 'pue-ground-three-core', insulation: 'PVC', L: 400 } },
  pue_wire_table_cable: { profile: 'pue', tool: sizingTool, base: sizingBase, input: { normMethod: 'pue-wire-pipe-1x3c', insulation: 'EPR', xkm: 0.075 } },
  pue_dry_no_method: { profile: 'pue', tool: sizingTool, base: sizingBase, input: { normMethod: '' } },
  iec_air_xlpe: { profile: 'iec', tool: sizingTool, base: sizingBase, input: { install: 'air', method: 'C', normMethod: '', variant: '', insulation: 'XLPE' } },
  cablebybreaker_pue_air_16: { profile: 'pue', tool: cbTool, base: cbBase, input: {} }
};

function runCase(name) {
  const def = caseDefs[name];
  setProfile(def.profile);
  return def.tool.fn(core2.vals(def.tool, Object.assign({}, def.base, def.input)));
}
const row = (rows, re) => rows.find(r => re.test(String(r[0])));
const value = (rows, re) => {
  const r = row(rows, re);
  assert.ok(r, 'строка результата найдена: ' + re);
  return r[1];
};
const close = (actual, expected, message) => assert.ok(Math.abs(Number(actual) - expected) < 1e-9, message + ': ' + actual + ' != ' + expected);

/* Tier 1: точные числовые и нормативные значения. */
{
  const rows = runCase('pue_air_xlpe_25');
  assert.equal(value(rows, /^Минимальное сечение по расчёту$/), 25);
  assert.equal(value(rows, /^Минимальное сечение по термической стойкости КЗ$/), 25);
  assert.equal(value(rows, /^Минимальное сечение по длительно допустимому току$/), 4);
  assert.equal(value(rows, /^Коэффициент k для термической проверки$/), 143);
  assert.equal(value(rows, /^Поправка температуры по ПУЭ табл\. 1\.3\.3$/), 0.94);
  assert.equal(value(rows, /^Итоговый коэффициент$/), 0.94);
  assert.equal(value(rows, /^Базовый допустимый ток цепи\/кабеля по таблице$/), 95);
  close(value(rows, /^Допустимый ток после коэффициентов и параллельных жил$/), 89.3, 'допустимый ток после коэффициентов');
  close(value(rows, /^Расчётное падение напряжения$/), 0.4579538209042114, 'падение напряжения');
  assert.match(String(value(rows, /^Источник таблицы допустимого тока$/)), /ПУЭ.*табл\. 1\.3\.6.*XLPE принят.*консервативно/s);
}
{
  const rows = runCase('pue_ground_pvc_long');
  assert.equal(value(rows, /^Минимальное сечение по расчёту$/), 50);
  assert.equal(value(rows, /^Минимальное сечение по длительно допустимому току$/), 4, '2,5 мм² отклонено: 38 × 0,84 = 31,92 А < 32 А');
  assert.equal(value(rows, /^Минимальное сечение по падению напряжения$/), 50);
  assert.equal(value(rows, /^Коэффициент k для термической проверки$/), 115);
  assert.equal(value(rows, /^Поправка температуры по ПУЭ табл\. 1\.3\.3$/), 0.84);
  assert.equal(value(rows, /^Базовый допустимый ток цепи\/кабеля по таблице$/), 225);
  close(value(rows, /^Допустимый ток после коэффициентов и параллельных жил$/), 189, 'допустимый ток в земле');
  close(value(rows, /^Расчётное падение напряжения$/), 2.2174201272159815, 'падение напряжения в длинной линии');
}
{
  const rows = runCase('pue_wire_table_cable');
  assert.equal(value(rows, /^Минимальное сечение по расчёту$/), 25);
  assert.equal(value(rows, /^Минимальное сечение по длительно допустимому току$/), 10, 'кабельный объект исключает проводовое сечение 8 мм²');
  assert.equal(value(rows, /^Базовый допустимый ток цепи\/кабеля по таблице$/), 85);
  close(value(rows, /^Допустимый ток после коэффициентов и параллельных жил$/), 79.9, 'допустимый ток по проводовой таблице');
  close(value(rows, /^Расчётное падение напряжения$/), 0.456745847394568, 'падение напряжения при X=0,075');
  assert.equal(value(rows, /^Принятое реактивное сопротивление X \(ввод\)$/), '0,075');
  assert.match(String(value(rows, /^Примечание о переносе таблицы \(провод → кабель\)$/)), /табл\. 1\.3\.4.*85 А на 25 мм² < 95 А по табл\. 1\.3\.6\/1\.3\.7/s);
}
{
  const rows = runCase('pue_dry_no_method');
  assert.equal(value(rows, /^Минимальное сечение по расчёту$/), 25);
  close(value(rows, /^Расчётное падение напряжения$/), 0.4579538209042114, 'сухой расчёт по ΔU');
  assert.match(String(value(rows, /^Проверка длительно допустимого тока$/)), /Не выполнялась.*способ прокладки не выбран/);
}
{
  const rows = runCase('iec_air_xlpe');
  assert.equal(value(rows, /^Минимальное сечение по расчёту$/), 25);
  assert.equal(value(rows, /^Минимальное сечение по длительно допустимому току$/), 4);
  assert.equal(value(rows, /^Базовый допустимый ток цепи\/кабеля по таблице$/), 119);
  close(value(rows, /^Допустимый ток после коэффициентов и параллельных жил$/), 119, 'допустимый ток IEC');
  close(value(rows, /^Расчётное падение напряжения$/), 0.4579538209042114, 'падение напряжения IEC');
  assert.match(String(value(rows, /^Источник таблицы допустимого тока$/)), /IEC.*B\.52/s);
}
{
  const rows = runCase('cablebybreaker_pue_air_16');
  assert.equal(value(rows, /^Предварительное сечение$/), 4);
  assert.equal(value(rows, /^Минимальное сечение по длительно допустимому току \(In ≤ Iдоп\)$/), 1.5);
  assert.equal(value(rows, /^Базовый допустимый ток по ПУЭ$/), 38);
  close(value(rows, /^Допустимый ток после оценочных поправок$/), 35.72, 'допустимый ток cablebybreaker');
  assert.equal(value(rows, /^Коэффициент температуры K_t$/), 0.94);
  assert.equal(value(rows, /^Температура жилы для расчёта$/), 65);
  close(value(rows, /^Падение напряжения при 65 °C \(ПВХ\)$/), 2.0112468834782606, 'ΔU при 65 °C');
  close(value(rows, /^Падение напряжения при 20 °C$/), 1.7090086956521737, 'ΔU при 20 °C');
  close(value(rows, /^Максимальная длина по заданному падению$/), 44.74836020347415, 'максимальная длина линии');
}

/* Tier 2: структура kind/code, счётчики и баннер ограничений. */
const structural = {
  pue_air_xlpe_25: { status: 'ok', errors: 0, warnings: 0, notes: 4, kinds: { result: 30, source: 1, note: 4 }, codes: ['cable.source.ampacity_table', 'cable.note.normative_check', 'thermal.adiabatic_note'], limitations: [] },
  pue_ground_pvc_long: { status: 'ok', errors: 0, warnings: 0, notes: 4, kinds: { result: 30, source: 1, note: 4 }, codes: ['cable.source.ampacity_table', 'cable.note.normative_check', 'thermal.adiabatic_note'], limitations: [] },
  pue_wire_table_cable: { status: 'ok', errors: 0, warnings: 0, notes: 5, kinds: { result: 31, source: 1, assumption: 1, note: 4 }, codes: ['cable.source.ampacity_table', 'cable.transfer.wire_to_cable', 'cable.note.normative_check', 'thermal.adiabatic_note'], limitations: [] },
  pue_dry_no_method: { status: 'warn', errors: 0, warnings: 1, notes: 3, kinds: { result: 25, limitation: 1, note: 3 }, codes: ['cable.limitation.ampacity_unchecked', 'thermal.adiabatic_note'], limitations: ['не проверен длительно допустимый ток (не выбран способ прокладки)'] },
  iec_air_xlpe: { status: 'ok', errors: 0, warnings: 0, notes: 3, kinds: { result: 28, source: 1, note: 3 }, codes: ['cable.source.ampacity_table', 'cable.note.normative_check', 'thermal.adiabatic_note'], limitations: [] },
  cablebybreaker_pue_air_16: { status: 'ok', errors: 0, warnings: 0, notes: 4, kinds: { result: 14, note: 4, source: 1 }, codes: ['cable.source.ampacity_table'], limitations: [] }
};
for (const [name, expected] of Object.entries(structural)) {
  const rows = runCase(name);
  const status = blocks.resultStatus(rows);
  assert.equal(status.status, expected.status, name + ': статус');
  assert.equal(status.errors, expected.errors, name + ': ошибки');
  assert.equal(status.warnings, expected.warnings, name + ': замечания');
  assert.equal(status.notes, expected.notes, name + ': примечания');
  const kinds = {};
  const codes = [];
  for (const r of rows) {
    const kind = blocks.rowKind(r);
    kinds[kind] = (kinds[kind] || 0) + 1;
    if (blocks.rowCode(r)) codes.push(blocks.rowCode(r));
  }
  assert.deepEqual(kinds, expected.kinds, name + ': распределение kind');
  assert.deepEqual(codes, expected.codes, name + ': коды строк');
  assert.deepEqual(blocks.limitationRows(rows).map(blocks.limitationText), expected.limitations, name + ': баннер ограничений');
}

/* Tier 3: снимки презентации (подпись, значение, единица, статус). */
{
  const fixture = JSON.parse(fs.readFileSync(path.join(__dirname, 'golden', 'cable-cluster.json'), 'utf8'));
  assert.equal(fixture.schemaVersion, 1);
  assert.deepEqual(Object.keys(fixture.cases).sort(), Object.keys(caseDefs).sort());
  for (const name of Object.keys(caseDefs)) {
    const rows = runCase(name);
    const normalized = rows.map(r => [String(r[0]), r[1], r[2] ?? '', r[3] ?? '']);
    assert.deepEqual(normalized, fixture.cases[name], name + ': снимок презентации');
  }
}

console.log('Золотые тесты кабельного кластера: числовые/нормативные, структурные и презентационные — PASS');
