'use strict';
/* Регрессии связей расчётов: явно введённый или переданный допустимый ток
 * имеет приоритет над табличной оценкой профиля; пустое поле использует
 * консервативную таблицу; в результате виден фактический источник. */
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
  require(path.join(ROOT, 'src', file + '.js'));
}
const core = require(path.join(ROOT, 'src', 'core.js'));
require(path.join(ROOT, 'src', 'normative.js'));
const core2 = require(path.join(ROOT, 'src', 'core2.js'));
const blocks = require(path.join(ROOT, 'src', 'result-blocks.js'));
const links = require(path.join(ROOT, 'src', 'tool-links.js'));
const N = global.EANormative;
const tool = id => {
  const found = core2.T.find(item => item.id === id);
  assert.ok(found, `инструмент ${id} зарегистрирован`);
  return found;
};
const mcb = tool('mcb');
const protect = tool('cable_protect');
const ampacityCorrect = tool('cable_ampacity_correct');
const sizing = tool('cable_sizing_full');

const setProfile = profile => N.save({
  profile, mode: 'database', revision: '', ampacityCsv: '', criteriaCsv: '',
  maxVoltageDrop: '', tripMultiplier: '', region: '', notes: ''
});
const row = (rows, label) => {
  const found = rows.find(r => r[0] === label);
  assert.ok(found, `строка результата «${label}» существует`);
  return found;
};
const assertUniqueCodes = (rows, label) => {
  const codes = rows.map(r => r[4] && r[4].code).filter(Boolean);
  assert.equal(new Set(codes).size, codes.length, `${label}: коды строк уникальны`);
};

const sizingBase = {
  I: 32, U: 400, ph: '3', L: 40, du: 3, cos: 0.9, currentType: 'ac', xkm: 0.08,
  mat: 'cu', install: '', normMethod: 'pue-ground-three-core', variant: '', cores: 3, loaded: 3,
  insulation: 'XLPE', ambientC: 30, soilRho: 2.5, group: 1, parallel: 1, kt: 1, kg: 1,
  kother: 1, Ik: 6, t: 0.2, k: 'auto', pueSoilRho: 120, groundSpacing: 100,
  pueGroupLayout: 'multilayer', pueMinUse: 'none', objectType: 'cable'
};

/* Поля допустимого тока по умолчанию пустые: fallback на таблицу. */
assert.equal(mcb.f[2][2], '', 'mcb.Iz по умолчанию пустой');
assert.equal(protect.f[2][2], '', 'cable_protect.Iz по умолчанию пустой');
assert.equal(ampacityCorrect.f[0][2], '', 'cable_ampacity_correct.Iz0 по умолчанию пустой');
assert.ok(Number.isNaN(core.vals(mcb).Iz));
assert.ok(Number.isNaN(core.vals(protect).Iz));
assert.ok(Number.isNaN(core.vals(ampacityCorrect).Iz0));

/* Связанный расчёт: кабель в земле, 25 мм², Iдоп = 126 А. */
{
  setProfile('pue');
  const sizingValues = core2.vals(sizing, sizingBase);
  const sizingRows = sizing.fn(sizingValues);
  assert.equal(row(sizingRows, 'Допустимый ток после коэффициентов и параллельных жил')[1], 126);
  assert.equal(row(sizingRows, 'Минимальное сечение по расчёту')[1], 25);

  const targets = links.forSource('cable_sizing_full', sizingValues, { resultRows: sizingRows });
  const toMcb = targets.find(link => link.to === 'mcb');
  const toProtect = targets.find(link => link.to === 'cable_protect');
  assert.ok(toMcb && toProtect, 'переходы cable_sizing_full → mcb / cable_protect зарегистрированы');
  assert.equal(toMcb.prefill.Iz, 126, 'в mcb передан допустимый ток 126 А');
  assert.match(toMcb.note, /Iz = 126 А/);
  assert.match(toMcb.prefill.izConditions, /прокладка pue-ground-three-core/);
  assert.match(toMcb.prefill.izConditions, /нагруженных жил 3/);
  assert.match(toMcb.prefill.izConditions, /изоляция XLPE/);
  assert.match(toMcb.prefill.izConditions, /температура 30 °C/);
  assert.match(toMcb.prefill.izConditions, /грунт 120 см·К/);
  assert.match(toMcb.note, /приоритет/);
  assert.equal(toProtect.prefill.Iz, 126, 'в cable_protect передан допустимый ток 126 А');
  assert.equal(toProtect.prefill.install, 'ground', 'способ прокладки из normMethod перенесён в cable_protect');
  assert.match(toProtect.note, /Iz = 126 А/);
  assert.match(toProtect.note, /приоритетный/);

  const mcbResult = mcb.fn(core2.vals(mcb, toMcb.prefill));
  assert.equal(blocks.resultStatus(mcbResult).status, 'ok');
  assert.equal(blocks.resultStatus(mcbResult).label, '✓ Подбор выполнен');
  assert.equal(blocks.resultStatus(mcbResult).warnings, 0);
  assert.match(String(row(mcbResult, 'Граница проверки')[1]), /Отдельно не проверены: 1\) отключение при КЗ/);
  assert.match(String(row(mcbResult, 'Граница проверки')[1]), /2\) отключающая способность Icu/);
  assertUniqueCodes(mcbResult, 'mcb переданный Iz');
  assert.equal(row(mcbResult, 'Номинал автомата')[1], 32);
  assert.equal(row(mcbResult, 'Защита кабеля')[3], 'ok');
  const mcbSource = row(mcbResult, 'Источник допустимого тока');
  assert.equal(mcbSource[3], 'ok');
  assert.equal(mcbSource[4].code, 'protection.mcb.input_current');
  assert.match(String(mcbSource[1]), /Iдоп = 126 А/);
  assert.match(String(mcbSource[1]), /приоритет/);
  const mcbConditions = row(mcbResult, 'Условия допустимого тока');
  assert.equal(mcbConditions[3], 'ok');
  assert.match(String(mcbConditions[1]), /прокладка pue-ground-three-core/);
  const mcbReason = String(row(mcbResult, 'Причина выбора номинала и кривой')[1]);
  assert.match(mcbReason, /32 ≤ 32 ≤ 126 А/);
  assert.match(mcbReason, /Принята кривая B: .*1,2·Iпуск = 1,2·1·32 = 38,4 А \(Iпуск = 32 А\)/);
  assert.doesNotMatch(mcbReason, /95 А/, 'табличные 95 А не перезаписывают переданные 126 А');
  const mcbOverload = String(row(mcbResult, 'Примечание по защите от перегрузки')[1]);
  assert.match(mcbOverload, /Iдоп = 126 А/);
  assert.doesNotMatch(mcbOverload, /95 А/);
  assert.equal(row(mcbResult, 'Максимальный номинал из ряда по допустимому току кабеля')[1], 63);

  const protectResult = protect.fn(core2.vals(protect, toProtect.prefill));
  assert.equal(blocks.resultStatus(protectResult).status, 'warn');
  assert.equal(blocks.resultStatus(protectResult).warnings, 1);
  assert.match(String(row(protectResult, 'Граница проверки')[1]), /Не проверены минимальный ток КЗ/);
  assertUniqueCodes(protectResult, 'cable_protect переданный Iz');
  assert.equal(row(protectResult, 'Условие нагрузки: Ib ≤ In ≤ Iz')[3], 'ok');
  const protectSource = row(protectResult, 'Источник допустимого тока');
  assert.equal(protectSource[3], 'ok');
  assert.equal(protectSource[4].code, 'cable.protect.input_current');
  assert.match(String(protectSource[1]), /Iдоп = 126 А/);
  assert.match(String(protectSource[1]), /приоритет/);
  assert.doesNotMatch(String(protectSource[1]), /табл\. 1\.3\.6/, 'табличный источник не подменяет переданный Iz');
  const protectOverload = String(row(protectResult, 'Проверка перегрузки по ПУЭ гл. 3.1, п. 3.1.11')[1]);
  assert.match(protectOverload, /Iдоп = 126 А/);
  assert.match(protectOverload, /запас 293,8 %/);
  assert.match(protectOverload, /1,25·In = 40 А ≤ Iдоп = 126 А/);
  assert.doesNotMatch(protectOverload, /95 А/, 'табличные 95 А не перезаписывают переданные 126 А');
}

/* Пустое поле Iz в cable_protect: консервативная таблица профиля. */
{
  setProfile('pue');
  const values = core2.vals(protect, {
    Ib: 32, In: 32, S: 10, mat: 'cu', insul: 'pvc', install: 'air', cores: 3,
    Isc: 6000, Icu: 10, Ik: 6000, t: 0.1, k: 115
  });
  const result = protect.fn(values);
  assert.match(String(row(result, 'Источник допустимого тока')[1]), /ПУЭ.*табл\. 1\.3\.6/);
  assert.match(String(row(result, 'Проверка перегрузки по ПУЭ гл. 3.1, п. 3.1.11')[1]), /Iдоп = 55 А/);
  const chart = protect.chart(values);
  assert.equal(chart.series.length, 2, 'график cable_protect работает с fallback-таблицей');
  assert.ok(chart.refs.some(ref => /^Iz = 55 А$/.test(String(ref.label))), 'график использует фактический табличный Iz');
}

/* Нет ни введённого Iz, ни строки таблицы — явная ошибка ввода. */
{
  setProfile('iec');
  const missing = protect.fn(core2.vals(protect, {
    Ib: 32, In: 32, S: 9999, mat: 'cu', Isc: 6000, Icu: 10, Ik: 6000, t: 0.1, k: 115
  }));
  assert.equal(missing[0][0], 'Ошибка');
  assert.equal(missing[0][3], 'bad');
  assert.equal(missing[0][4].code, 'cable.protect.missing_current');
}

/* Некорректный введённый Iz отклоняется, а не подменяется таблицей. */
for (const bad of [-5, 0, Infinity, 'abc']) {
  setProfile('iec');
  const result = protect.fn(core2.vals(protect, {
    Ib: 32, In: 32, S: 10, mat: 'cu', Iz: bad, Isc: 6000, Icu: 10, Ik: 6000, t: 0.1, k: 115
  }));
  assert.equal(result[0][0], 'Ошибка');
  assert.equal(result[0][3], 'bad');
  assert.equal(result[0][4].code, 'cable.protect.invalid_current');
}

/* cable_ampacity_correct: явный Iz0 приоритетнее таблицы, пусто — таблица. */
{
  setProfile('iec');
  const explicit = ampacityCorrect.fn(core2.vals(ampacityCorrect, {
    Iz0: 10, S: 10, mat: 'cu', insul: 'xlpe', install: 'tray', cores: 3,
    kt: 1, kg: 1, ki: 1, Ib: 25, In: 25
  }));
  assertUniqueCodes(explicit, 'cable_ampacity_correct введённый Iz0');
  assert.equal(row(explicit, 'Базовый допустимый ток')[1], 10);
  assert.equal(row(explicit, 'Допустимый ток после поправок')[1], 10);
  assert.equal(row(explicit, 'Условие Ib ≤ In ≤ Iz')[3], 'bad');
  const source = row(explicit, 'Источник базового тока');
  assert.equal(source[3], 'ok');
  assert.equal(source[4].code, 'cable.ampacity.input_current');
  assert.match(String(source[1]), /Iz0 = 10 А/);
  assert.match(String(source[1]), /приоритет/);
  assert.doesNotMatch(String(source[1]), /IEC 60364-5-52/);

  const fallback = ampacityCorrect.fn(core2.vals(ampacityCorrect, {
    S: 10, mat: 'cu', insul: 'xlpe', install: 'tray', cores: 3,
    kt: 1, kg: 1, ki: 1, Ib: 25, In: 25
  }));
  assert.equal(row(fallback, 'Базовый допустимый ток')[1], 75);
  assert.match(String(row(fallback, 'Источник базового тока')[1]), /IEC 60364-5-52.*метод E.*XLPE/);
  assert.equal(row(fallback, 'Допустимый ток после поправок')[1], 75);

  const missing = ampacityCorrect.fn(core2.vals(ampacityCorrect, {
    S: 9999, mat: 'cu', insul: 'xlpe', install: 'tray', cores: 3,
    kt: 1, kg: 1, ki: 1, Ib: 25, In: 25
  }));
  assert.equal(missing[0][0], 'Ошибка');
  assert.equal(missing[0][3], 'bad');
  assert.equal(missing[0][4].code, 'cable.ampacity.missing_base_current');

  for (const bad of [-5, 0, Infinity, 'abc']) {
    const result = ampacityCorrect.fn(core2.vals(ampacityCorrect, {
      Iz0: bad, S: 10, mat: 'cu', insul: 'xlpe', install: 'tray', cores: 3,
      kt: 1, kg: 1, ki: 1, Ib: 25, In: 25
    }));
    assert.equal(result[0][0], 'Ошибка');
    assert.equal(result[0][3], 'bad');
    assert.equal(result[0][4].code, 'cable.ampacity.error_input');
  }
}

/* mcb: fallback на таблицу при пустом Iz и приоритет явного ввода. */
{
  setProfile('pue');
  const fallback = mcb.fn(core2.vals(mcb, { I: 32, kp: 1, S: 25, mat: 'cu' }));
  assert.match(String(row(fallback, 'Причина выбора номинала и кривой')[1]), /32 ≤ 32 ≤ 95 А/);
  assert.match(String(row(fallback, 'Источник допустимого тока')[1]), /ПУЭ.*табл\. 1\.3\.6/);
  assert.match(String(row(fallback, 'Примечание по защите от перегрузки')[1]), /Iдоп = 95 А/);

  setProfile('iec');
  const explicit = mcb.fn(core2.vals(mcb, { I: 16, kp: 1, S: 2.5, mat: 'cu', Iz: 50 }));
  assert.match(String(row(explicit, 'Причина выбора номинала и кривой')[1]), /16 ≤ 16 ≤ 50 А/);
  const source = row(explicit, 'Источник допустимого тока');
  assert.match(String(source[1]), /Iдоп = 50 А/);
  assert.equal(source[4].code, 'protection.mcb.input_current');
  for (const bad of [-5, 0, Infinity, 'abc']) {
    const result = mcb.fn(core2.vals(mcb, { I: 16, S: 2.5, mat: 'cu', Iz: bad }));
    assert.equal(result[0][0], 'Ошибка ввода');
    assert.equal(result[0][3], 'bad');
    assert.equal(result[0][4].code, 'protection.mcb.invalid_current');
  }
}

/* Интерфейс: пустые поля допустимого тока не считаются забытыми обязательными. */
{
  const ui = fs.readFileSync(path.join(ROOT, 'src', 'ui.js'), 'utf8');
  assert.match(ui, /\(t\.id==='mcb'\|\|t\.id==='cable_protect'\)&&k==='Iz'/);
  assert.match(ui, /t\.id==='cable_ampacity_correct'&&k==='Iz0'/);
  assert.match(ui, /Пусто — по таблице профиля/);
}

/* Все зарегистрированные переходы ссылаются на существующие инструменты. */
{
  const rules = links.rules();
  assert.ok(rules.length >= 40, `зарегистрировано достаточно переходов: ${rules.length}`);
  for (const rule of rules) {
    assert.ok(core2.T.some(item => item.id === rule.from), `источник перехода ${rule.from} существует`);
    assert.ok(core2.T.some(item => item.id === rule.to), `цель перехода ${rule.to} существует`);
  }
}

console.log('Связи расчётов: приоритет введённого/переданного Iz и fallback на таблицу профиля — PASS');
