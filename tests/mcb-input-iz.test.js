'use strict';
/* Регрессия mcb: введённый/переданный Iдоп имеет приоритет над табличной
 * оценкой профиля; пустое поле использует консервативную таблицу. */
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
const mcb = core2.T.find(tool => tool.id === 'mcb');
const sizing = core2.T.find(tool => tool.id === 'cable_sizing_full');

const setProfile = profile => N.save({
  profile, mode: 'database', revision: '', ampacityCsv: '', criteriaCsv: '',
  maxVoltageDrop: '', tripMultiplier: '', region: '', notes: ''
});
const row = (rows, label) => {
  const found = rows.find(r => r[0] === label);
  assert.ok(found, `строка результата «${label}» существует`);
  return found;
};

assert.equal(mcb.f[2][2], '', 'поле Iz по умолчанию пустое: fallback на таблицу');
assert.ok(Number.isNaN(core.vals(mcb).Iz), 'пустой Iz не подменяется числом по умолчанию');

/* Связанный расчёт: кабель в земле, 25 мм², Iдоп = 126 А. */
{
  setProfile('pue');
  const sizingValues = core2.vals(sizing, {
    I: 32, U: 400, ph: '3', L: 40, du: 3, cos: 0.9, currentType: 'ac', xkm: 0.08,
    mat: 'cu', install: '', normMethod: 'pue-ground-three-core', variant: '', cores: 3, loaded: 3,
    insulation: 'XLPE', ambientC: 30, soilRho: 2.5, group: 1, parallel: 1, kt: 1, kg: 1,
    kother: 1, Ik: 6, t: 0.2, k: 'auto', pueSoilRho: 120, groundSpacing: 100,
    pueGroupLayout: 'multilayer', pueMinUse: 'none', objectType: 'cable'
  });
  const sizingRows = sizing.fn(sizingValues);
  assert.equal(row(sizingRows, 'Допустимый ток после коэффициентов и параллельных жил')[1], 126);
  assert.equal(row(sizingRows, 'Минимальное сечение по расчёту')[1], 25);

  const toMcb = links.forSource('cable_sizing_full', sizingValues, { resultRows: sizingRows })
    .find(link => link.to === 'mcb');
  assert.ok(toMcb, 'переход cable_sizing_full → mcb зарегистрирован');
  assert.equal(toMcb.prefill.Iz, 126, 'в mcb передан допустимый ток 126 А');
  assert.match(toMcb.note, /Iz = 126 А/);
  assert.match(toMcb.note, /приоритет/);

  const result = mcb.fn(core2.vals(mcb, toMcb.prefill));
  assert.equal(blocks.resultStatus(result).status, 'ok');
  assert.equal(row(result, 'Номинал автомата')[1], 32);
  assert.equal(row(result, 'Защита кабеля')[3], 'ok');
  const source = row(result, 'Источник допустимого тока');
  assert.equal(source[3], 'ok');
  assert.equal(source[4].code, 'protection.mcb.input_current');
  assert.match(String(source[1]), /Iдоп = 126 А/);
  assert.match(String(source[1]), /приоритет/);
  const reason = String(row(result, 'Причина выбора номинала и кривой')[1]);
  assert.match(reason, /32 ≤ 32 ≤ 126 А/);
  assert.doesNotMatch(reason, /95 А/, 'табличные 95 А не перезаписывают переданные 126 А');
  const overload = String(row(result, 'Примечание по защите от перегрузки')[1]);
  assert.match(overload, /Iдоп = 126 А/);
  assert.doesNotMatch(overload, /95 А/);
  assert.equal(row(result, 'Максимальный номинал из ряда по допустимому току кабеля')[1], 63);
}

/* Пустое поле Iz: консервативная таблица профиля для воздуха. */
{
  setProfile('pue');
  const fallback = mcb.fn(core2.vals(mcb, { I: 32, kp: 1, S: 25, mat: 'cu' }));
  const reason = String(row(fallback, 'Причина выбора номинала и кривой')[1]);
  assert.match(reason, /32 ≤ 32 ≤ 95 А/);
  assert.match(String(row(fallback, 'Источник допустимого тока')[1]), /ПУЭ.*табл\. 1\.3\.6/);
  assert.match(String(row(fallback, 'Примечание по защите от перегрузки')[1]), /Iдоп = 95 А/);
  const emptyString = mcb.fn(core2.vals(mcb, { I: 32, kp: 1, S: 25, mat: 'cu', Iz: '' }));
  assert.match(String(row(emptyString, 'Причина выбора номинала и кривой')[1]), /32 ≤ 32 ≤ 95 А/);
  const nanValue = mcb.fn(core2.vals(mcb, { I: 32, kp: 1, S: 25, mat: 'cu', Iz: NaN }));
  assert.match(String(row(nanValue, 'Причина выбора номинала и кривой')[1]), /32 ≤ 32 ≤ 95 А/);
}

/* Явный ввод пользователя также имеет приоритет над таблицей. */
{
  setProfile('iec');
  const explicit = mcb.fn(core2.vals(mcb, { I: 16, kp: 1, S: 2.5, mat: 'cu', Iz: 50 }));
  assert.match(String(row(explicit, 'Причина выбора номинала и кривой')[1]), /16 ≤ 16 ≤ 50 А/);
  const source = row(explicit, 'Источник допустимого тока');
  assert.match(String(source[1]), /Iдоп = 50 А/);
  assert.equal(source[4].code, 'protection.mcb.input_current');
}

/* Нет ни введённого Iz, ни строки таблицы — явная ошибка ввода. */
{
  setProfile('iec');
  const missing = mcb.fn(core2.vals(mcb, { I: 16, S: 9999, mat: 'cu' }));
  assert.equal(missing[0][0], 'Ошибка ввода');
  assert.equal(missing[0][3], 'bad');
  assert.equal(missing[0][4].code, 'protection.mcb.ampacity_missing');
}

/* Некорректный введённый Iz отклоняется, а не подменяется таблицей. */
{
  setProfile('iec');
  for (const bad of [-5, 0, Infinity, 'abc']) {
    const result = mcb.fn(core2.vals(mcb, { I: 16, S: 2.5, mat: 'cu', Iz: bad }));
    assert.equal(result[0][0], 'Ошибка ввода');
    assert.equal(result[0][3], 'bad');
    assert.equal(result[0][4].code, 'protection.mcb.invalid_current');
  }
}

/* Интерфейс: пустое значение Iz не считается незаполненным обязательным полем. */
{
  const ui = fs.readFileSync(path.join(ROOT, 'src', 'ui.js'), 'utf8');
  assert.match(ui, /t\.id==='mcb'&&k==='Iz'\)continue/);
  assert.match(ui, /Пусто — по таблице профиля/);
  const html = fs.readFileSync(path.join(ROOT, 'src', 'index.html'), 'utf8');
  assert.ok(html.length > 0);
}

console.log('mcb: приоритет введённого/переданного Iz и fallback на таблицу профиля — PASS');
