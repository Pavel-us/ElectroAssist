'use strict';
/* Трёхуровневые золотые тесты многокластерного набора: силовая электрика,
 * двигатели, трансформаторы, диагностика, метрология, электроника, АСУ ТП,
 * КИПиА, защита, ВОЛС и прикладные пересчёты. Проверяются точные значения,
 * структура строк kind/code/priority и снимки презентации. */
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
for (const file of ['iec-ampacity-db', 'iec-installation-catalog', 'pue-normative-data', 'motor-data', 'iec-motor-data', 'normative-extra-data', 'normative-extra', 'normative-links']) require(path.join(ROOT, 'src', file + '.js'));
require(path.join(ROOT, 'src', 'core.js'));
require(path.join(ROOT, 'src', 'normative.js'));
const core2 = require(path.join(ROOT, 'src', 'core2.js'));
const blocks = require(path.join(ROOT, 'src', 'result-blocks.js'));
const N = global.EANormative;

const tool = id => {
  const item = core2.T.find(t => t.id === id);
  assert.ok(item, 'инструмент зарегистрирован: ' + id);
  return item;
};
const setProfile = profile => N.save({ profile, mode: 'database', revision: '', ampacityCsv: '', criteriaCsv: '', maxVoltageDrop: '', tripMultiplier: '', region: '', notes: '' });

const caseDefs = {
  power_3ph: { section: 'sil', profile: 'pue', id: 'power', input: {} },
  harmonic_thd: { section: 'sil', profile: 'pue', id: 'harmonics_thd', input: { H: '3;4', H1: 100, mode: 'percent' } },
  lighting_flux: { section: 'sil', profile: 'pue', id: 'lighting_flux', input: { E: 300, S: 20, MF: 0.8, z: 1.15, F: 3000, eta: 0.5, Pl: 30, Nset: 0 } },
  motor_nameplate: { section: 'mot', profile: 'pue', id: 'motor', input: {} },
  motor_temp_rise: { section: 'mot', profile: 'pue', id: 'motor_temp_rise_iec_60034_1', input: { cls: '155', item: '1b', method: 'R', tc: 40, alt: '1000' } },
  motor_losses: { section: 'mot', profile: 'pue', id: 'motor_losses_iec_60034_2_2', input: {} },
  transformer: { section: 'trafo', profile: 'pue', id: 'trafo', input: {} },
  short_measurement: { section: 'dg', profile: 'pue', id: 'short', input: {} },
  multimeter_error: { section: 'met', profile: 'pue', id: 'mm', input: {} },
  resistor_color: { section: 'el', profile: 'pue', id: 'color', input: { bands: 5, a: 1, b: 0, c: 0, m: 100, tol: 1 } },
  analog_scale: { section: 'asu', profile: 'pue', id: 'scale', input: {} },
  rtd_pt100: { section: 'kip', profile: 'pue', id: 'rtd', input: {} },
  thermocouple_k: { section: 'kip', profile: 'pue', id: 'tc', input: { Tc: 25 } },
  weighing_r76: { section: 'kip', profile: 'pue', id: 'weighing_scales_r76', input: { cls: 'III', Max: 3000, e: 1, d: 1, m: 1000 } },
  scale_verification_ok: { section: 'kip', profile: 'pue', id: 'scale_verification_check', input: { cls: 'III', Max: 3000, e: 1, d: 1, m: 1000, L: 1000, I: 1000, kind: 'initial', Imin: '', Imax: '' } },
  scale_verification_fail: { section: 'kip', profile: 'pue', id: 'scale_verification_check', input: { cls: 'III', Max: 3000, e: 1, d: 1, m: 1000, L: 1000, I: 1002, kind: 'initial', Imin: 999, Imax: 1001 } },
  load_cell_class: { section: 'kip', profile: 'pue', id: 'load_cell_verify', input: { cls: 'C', Emax: 1000, v: 1, vmin: 0.5, m: 500, pLC: 0.7, ratedOutput: 2, Uex: 10 } },
  spd_select: { section: 'prot', profile: 'pue', id: 'spd_select', input: { system: 'TN-S', phases: '1P', U: 230, mode: 'L-N', ct: 'CT1', position: 'incoming', exposure: 'indirect', Uc: 275, Up: 1.5, Uw: 2.5, type: '2', In: 20, Iimp: 12.5, Ik: 6, Isccr: 25, wire: 0.5, dist: 5, backup: true } },
  earth_electrode: { section: 'prot', profile: 'pue', id: 'earth', input: {} },
  optical_link: { section: 'fot', profile: 'pue', id: 'opt_att', input: {} },
  optical_horizontal: { section: 'fot', profile: 'pue', id: 'opt_att', input: { subsystem: 'horizontal', fiber: 'sm-outdoor', a: 0.5, L: 0.09, connectors: 1, splices: 0, P: 3 } },
  battery_runtime: { section: 'cv', profile: 'pue', id: 'battery_runtime', input: { Ah: 100, U: 12, P: 120, eta: 0.9, dod: 0.8, k: 0.9 } },
  motor_invalid: { section: 'mot', profile: 'pue', id: 'motor', input: { P: 0 } }
};

function runCase(name) {
  const def = caseDefs[name];
  setProfile(def.profile);
  const t = tool(def.id);
  return t.fn(core2.vals(t, def.input));
}
const row = (rows, re) => {
  const found = rows.find(r => re.test(String(r[0])));
  assert.ok(found, 'строка результата найдена: ' + re);
  return found;
};
const value = (rows, re) => row(rows, re)[1];
const close = (actual, expected, message) => assert.ok(Math.abs(Number(actual) - expected) < 1e-6, message + ': ' + actual + ' != ' + expected);
const equal = (actual, expected, message) => assert.equal(actual, expected, message);
const match = (actual, re, message) => assert.match(String(actual), re, message);

/* Tier 1: точные числовые и нормативные значения. */
{
  const rows = runCase('power_3ph');
  close(value(rows, /^Полная S$/), 13.856406460551018, 'S 3 фазы');
  close(value(rows, /^Активная P$/), 11.085125168440815, 'P 3 фазы');
  close(value(rows, /^Реактивная Q$/), 8.313843876330608, 'Q 3 фазы');
  equal(value(rows, /^Ток нагрузки I$/), 20, 'ток трёхфазной нагрузки');
}
{
  const rows = runCase('harmonic_thd');
  equal(value(rows, /^THD$/), 5, 'THD по спектру');
  equal(value(rows, /^Предел THDu.*95/), 8, 'предел THDu 95 %');
  equal(value(rows, /^Предел THDu.*100/), 12, 'предел THDu 100 %');
  equal(blocks.resultStatus(rows).status, 'ok');
}
{
  const rows = runCase('lighting_flux');
  close(value(rows, /^Требуемый суммарный световой поток$/), 17250, 'суммарный световой поток');
  equal(value(rows, /^Рекомендуемое количество светильников$/), 6, 'количество светильников');
  close(value(rows, /^Фактическая средняя освещённость$/), 313.04347826086956, 'фактическая освещённость');
  equal(value(rows, /^Удельная мощность освещения$/), 9, 'удельная мощность');
  equal(value(rows, /^Проверка нормируемой освещённости$/), 'выполняется');
}
{
  const rows = runCase('motor_nameplate');
  close(value(rows, /^Номинальный ток$/), 27.036257610653053, 'номинальный ток двигателя');
  close(value(rows, /^Момент на валу$/), 97.44897959183673, 'момент на валу');
  equal(value(rows, /^Скольжение$/), 2, 'скольжение');
}
{
  const rows = runCase('motor_temp_rise');
  equal(value(rows, /^Предел превышения температуры/), 105, 'предел превышения температуры');
  equal(value(rows, /^Скорректированный предел превышения температуры$/), 105, 'скорректированный предел');
  equal(value(rows, /^Допустимая температура обмотки/), 145, 'допустимая температура обмотки');
}
{
  const rows = runCase('motor_losses');
  equal(value(rows, /^Постоянные потери/), 48, 'постоянные потери');
  equal(value(rows, /^Суммарные потери/), 127, 'суммарные потери');
  close(value(rows, /^КПД η/), 97.52291788570314, 'КПД двигателя');
}
{
  const rows = runCase('transformer');
  close(value(rows, /^Ток ВН$/), 36.373066958946424, 'ток ВН');
  close(value(rows, /^Ток НН$/), 909.3266739736606, 'ток НН');
  equal(value(rows, /^Коэффициент трансформации$/), 25, 'коэффициент трансформации');
  close(value(rows, /^Ток КЗ на шинах НН$/), 16.533212254066555, 'ток КЗ НН');
}
{
  const rows = runCase('short_measurement');
  equal(value(rows, /^От конца A$/), 200, 'расстояние от конца A');
  equal(value(rows, /^От конца B$/), 300, 'расстояние от конца B');
  equal(value(rows, /^Переходное сопротивление$/), 0.5, 'переходное сопротивление');
}
{
  const rows = runCase('multimeter_error');
  equal(value(rows, /^Погрешность Δ$/), 0.0255, 'погрешность мультиметра');
  close(value(rows, /^Относительная$/), 0.5666666666666667, 'относительная погрешность');
}
{
  const rows = runCase('resistor_color');
  equal(value(rows, /^Сопротивление$/), 10000, 'номинал резистора');
  equal(value(rows, /^В кратных единицах$/), '10 кОм');
  equal(value(rows, /^Допуск$/), '±1 %');
  match(value(rows, /^Цветовая маркировка$/), /коричневый – чёрный – чёрный – красный – коричневый/);
}
{
  const rows = runCase('analog_scale');
  equal(value(rows, /^Значение$/), 50, 'масштабированное значение');
  equal(value(rows, /^Ток модуля 4–20 мА$/), 12, 'ток контура');
}
{
  const rows = runCase('rtd_pt100');
  close(value(rows, /^Температура$/), 100.01186460696424, 'температура Pt100');
  equal(value(rows, /^Сопротивление датчика/), 138.51, 'сопротивление датчика без линии');
  match(value(rows, /^Градуировка$/), /Pt100/);
}
{
  const rows = runCase('thermocouple_k');
  close(value(rows, /^Температура рабочего спая$/), 124.30994798843582, 'температура термопары');
  close(value(rows, /^ЭДС с поправкой холодного спая$/), 5.096242354567563, 'ЭДС с поправкой');
  close(value(rows, /^Поправка холодного спая$/), 1.0002423545675625, 'поправка холодного спая');
}
{
  const rows = runCase('weighing_r76');
  equal(value(rows, /^Число поверочных интервалов n = Max\/e$/), 3000, 'n весов');
  equal(value(rows, /^Минимальная нагрузка Min/), 20, 'Min весов');
  equal(value(rows, /^Предел допускаемой погрешности ±mpe при первичной поверке/), 1, 'mpe при поверке');
  equal(value(rows, /^Предел допускаемой погрешности в эксплуатации/), 2, 'mpe в эксплуатации');
}
{
  const rows = runCase('scale_verification_ok');
  equal(value(rows, /^Погрешность показания E = I − L$/), 0, 'погрешность показания');
  equal(value(rows, /^Предел допускаемой погрешности ±MPE$/), 1, 'MPE весов');
  match(value(rows, /^Проверка \|E\| ≤ MPE$/), /выполняется/);
  equal(blocks.resultStatus(rows).status, 'ok');
}
{
  const rows = runCase('scale_verification_fail');
  equal(value(rows, /^Погрешность показания E = I − L$/), 2, 'погрешность вне допуска');
  equal(value(rows, /^Размах повторных показаний/), 2, 'размах повторных показаний');
  match(value(rows, /^Проверка \|E\| ≤ MPE$/), /НЕ выполняется/);
  match(value(rows, /^Проверка повторяемости/), /НЕ выполняется/);
  const status = blocks.resultStatus(rows);
  assert.deepEqual([status.status, status.errors, status.warnings], ['bad', 4, 0]);
}
{
  const rows = runCase('load_cell_class');
  equal(value(rows, /^Число поверочных интервалов n = Emax\/v$/), 1000, 'n датчика');
  equal(value(rows, /^Предел допускаемой погрешности ±mpe/), 0.35, 'mpe датчика');
  equal(value(rows, /^Выходной сигнал при нагрузке m/), 1, 'выход датчика мВ/В');
  equal(value(rows, /^Напряжение на выходе при нагрузке m$/), 10, 'напряжение на выходе датчика');
}
{
  const rows = runCase('spd_select');
  equal(value(rows, /^Минимальное рекомендуемое Uc/), 253, 'минимальное Uc УЗИП');
  equal(value(rows, /^Расчётное Up\/F/), 1.5, 'Up/F УЗИП');
  equal(value(rows, /^Допустимый Up по Uw/), 2, 'допустимый Up');
  equal(value(rows, /^Требуемый In/), 5, 'требуемый In');
  match(value(rows, /^In ≥ требуемого/), /Выполняется/);
  match(value(rows, /^Isccr ≥ ожидаемого/), /Выполняется/);
  const status = blocks.resultStatus(rows);
  assert.deepEqual([status.status, status.errors, status.warnings, status.notes], ['warn', 0, 1, 3]);
}
{
  const rows = runCase('earth_electrode');
  close(value(rows, /^Один электрод$/), 35.12057914831733, 'сопротивление одного электрода');
  const status = blocks.resultStatus(rows);
  assert.deepEqual([status.status, status.errors, status.warnings], ['warn', 0, 1]);
  assert.equal(blocks.limitationRows(rows).length, 1);
}
{
  const rows = runCase('optical_link');
  equal(value(rows, /^Затухание линии$/), 11.5, 'затухание линии ВОЛС');
  equal(value(rows, /^С запасом P$/), 14.5, 'запас ВОЛС');
  equal(value(rows, /^Нормативный коэффициент затухания$/), 0.5, 'коэффициент затухания ВОЛС');
  equal(value(rows, /^Потери коннекторов/), 1.5, 'потери коннекторов ВОЛС');
  equal(value(rows, /^Нормативный предел вносимых потерь$/), 11.5, 'предел вносимых потерь');
  equal(value(rows, /^Проверка вносимых потерь/), 'выполняется');
}
{
  const rows = runCase('optical_horizontal');
  equal(value(rows, /^Затухание линии$/), 0.795, 'затухание горизонтальной ВОЛС');
  equal(value(rows, /^Нормативный предел вносимых потерь$/), 2, 'горизонтальный предел ВОЛС');
  equal(value(rows, /^Проверка вносимых потерь/), 'выполняется');
}
{
  const rows = runCase('battery_runtime');
  equal(value(rows, /^Доступная энергия на выходе$/), 777.6, 'доступная энергия батареи');
  equal(value(rows, /^Оценка времени работы$/), 6.48, 'время работы батареи');
  close(value(rows, /^Средний ток батареи$/), 11.11111111111111, 'средний ток батареи');
}
{
  const rows = runCase('motor_invalid');
  const status = blocks.resultStatus(rows);
  assert.deepEqual([status.status, status.errors, status.warnings], ['bad', 1, 0]);
  equal(blocks.rowKind(rows[0]), 'error');
  match(value(rows, /^Ошибка$/), /Мощность, напряжение/);
}

/* Tier 2: структура kind/code/priority, статусы, ограничения и уникальность кодов. */
{
  const fixture = JSON.parse(fs.readFileSync(path.join(__dirname, 'golden', 'multicluster.json'), 'utf8'));
  assert.equal(fixture.schemaVersion, 1);
  assert.deepEqual(Object.keys(fixture.cases).sort(), Object.keys(caseDefs).sort());
  const sections = new Set(Object.values(caseDefs).map(def => def.section));
  sections.add('cab'); /* кабельный кластер проверяется отдельным golden-набором */
  assert.deepEqual([...sections].sort(), Object.keys(core2.SEC).sort(), 'золотые тесты покрывают все 12 разделов');
  for (const name of Object.keys(caseDefs)) {
    const rows = runCase(name);
    const status = blocks.resultStatus(rows);
    const kinds = {};
    const codes = [];
    for (const r of rows) {
      const kind = blocks.rowKind(r);
      kinds[kind] = (kinds[kind] || 0) + 1;
      const meta = blocks.rowMeta(r);
      assert.ok(meta && ['result', 'note', 'assumption', 'limitation', 'error', 'source'].includes(meta.kind), name + ': допустимый kind');
      assert.ok(typeof meta.code === 'string' && meta.code.length > 0, name + ': непустой code');
      assert.ok(Number.isFinite(meta.priority) && meta.priority > 0, name + ': priority > 0');
      codes.push(meta.code);
    }
    assert.equal(new Set(codes).size, codes.length, name + ': коды строк уникальны');
    const structural = {
      status: status.status,
      errors: status.errors,
      warnings: status.warnings,
      notes: status.notes,
      kinds,
      codes,
      limitations: blocks.limitationRows(rows).map(blocks.limitationText)
    };
    assert.deepEqual(structural, fixture.cases[name].structural, name + ': структура результата');
    const snapshot = rows.map(r => [String(r[0]), r[1], r[2] ?? '', r[3] ?? '']);
    assert.deepEqual(snapshot, fixture.cases[name].rows, name + ': снимок презентации');
  }
}

console.log('Золотые тесты многокластерного набора: 12 разделов, числовые/нормативные, структурные и презентационные — PASS');
