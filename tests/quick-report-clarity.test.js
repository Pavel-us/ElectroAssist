'use strict';
/* Отчёт быстрого расчёта: конкретная графа/условия таблицы ПУЭ, явное
 * согласование Iнагр ≤ Iном ≤ Iдоп, предел ΔU и границы предварительной оценки. */
const assert = require('node:assert/strict');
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
require(path.join(ROOT, 'src', 'core.js'));
require(path.join(ROOT, 'src', 'normative.js'));
const core2 = require(path.join(ROOT, 'src', 'core2.js'));
const blocks = require(path.join(ROOT, 'src', 'result-blocks.js'));
const N = global.EANormative;
const quick = core2.T.find(tool => tool.id === 'quick');
const setProfile = (profile, extra) => N.save(Object.assign({
  profile, mode: 'database', revision: '', ampacityCsv: '', criteriaCsv: '',
  maxVoltageDrop: '', tripMultiplier: '', region: '', notes: ''
}, extra || {}));
const row = (rows, label) => {
  const found = rows.find(r => r[0] === label);
  assert.ok(found, `строка «${label}» существует`);
  return found;
};

/* ПУЭ, 3 фазы, ПВХ, кабель в воздухе: графа 4, 3 нагруженные жилы, 19 А. */
{
  setProfile('pue');
  const rows = quick.fn(core2.vals(quick, { P: 7.5, U: 380, ph: 3, cos: 1, L: 30, mat: 'cu', insul: 'pvc' }));
  assert.equal(row(rows, 'Ток')[1], 7.5 * 1000 / (Math.sqrt(3) * 380));
  assert.equal(row(rows, 'Сечение')[1], 1.5);
  assert.equal(row(rows, 'Автомат')[1], 16);
  assert.equal(row(rows, 'Минимальное сечение по длительно допустимому току и току автомата')[1], 1.5);
  assert.equal(row(rows, 'Согласование Iнагр ≤ Iном ≤ Iдоп')[1], '11,4 ≤ 16 ≤ 19 А — выполняется');
  assert.equal(row(rows, 'Согласование Iнагр ≤ Iном ≤ Iдоп')[3], 'ok');

  const source = String(row(rows, 'Источник допустимого тока')[1]);
  assert.match(source, /ПУЭ, гл\. 1\.3, п\. 1\.3\.10, табл\. 1\.3\.6 — «трёхжильный кабель в воздухе» \(токовая графа 4\) — медь/);
  assert.match(source, /ПВХ — прямое соответствие таблице/);
  assert.match(source, /65 °C/);

  const conditions = String(row(rows, 'Принятые условия допустимого тока')[1]);
  assert.match(conditions, /одиночной линии в воздухе/);
  assert.match(conditions, /многожильный кабель, 3 нагруженных жилы/);
  assert.match(conditions, /изоляция ПВХ/);
  assert.match(conditions, /группировка и поправки на температуру среды не применялись/);
  assert.match(conditions, /3 фазы → трёхжильный кабель/);
  assert.equal(row(rows, 'Принятые условия допустимого тока')[4].code, 'cable.quick.ampacity_conditions');

  const limit = String(row(rows, 'Принятый предел падения напряжения')[1]);
  assert.match(limit, /^5 % — значение по умолчанию/);
  assert.match(limit, /не универсальная норма/);
  assert.match(String(row(rows, 'Модель падения напряжения')[1]), /активная составляющая/);
  assert.match(String(row(rows, 'Модель падения напряжения')[1]), /реактивное сопротивление не учитывается/);
  const scope = String(row(rows, 'Границы быстрого расчёта')[1]);
  assert.match(scope, /предварительная оценка, а не проверка существующей линии/i);
  assert.match(scope, /Не учтены способ прокладки \(труба\/лоток\/земля\)/);

  const status = blocks.resultStatus(rows);
  assert.equal(status.status, 'ok', 'пояснения по условиям и границам не являются ошибкой расчёта');
  assert.equal(status.warnings, 0);
  assert.equal(blocks.limitationRows(rows).length, 0);
}

/* Ручной коэффициент на температуру среды умножает только табличный Iдоп. */
{
  setProfile('pue');
  const rows = quick.fn(core2.vals(quick, { P: 7.5, U: 380, ph: 3, cos: 1, L: 30, mat: 'cu', insul: 'pvc', kt: 0.8 }));
  assert.equal(row(rows, 'Сечение')[1], 2.5, 'понижающий коэффициент увеличивает сечение');
  assert.equal(row(rows, 'Автомат')[1], 16);
  assert.equal(row(rows, 'Минимальное сечение по длительно допустимому току и току автомата')[1], 2.5);
  assert.equal(row(rows, 'Согласование Iнагр ≤ Iном ≤ Iдоп')[1], '11,4 ≤ 16 ≤ 20 А — выполняется');
  assert.match(String(row(rows, 'Принятые условия допустимого тока')[1]), /поправка на температуру среды задана вручную: kт = 0,8/);
  assert.match(String(row(rows, 'Принятые условия допустимого тока')[1]), /Iдоп = табличный × kт; на ΔU не влияет/);
  assert.match(String(row(rows, 'Причина выбора сечения')[1]), /ручной коэффициент на температуру среды kт = 0,8/);
  assert.match(String(row(rows, 'Причина выбора сечения')[1]), /1,5 мм²: Iдоп = 19 × 0,8 = 15,2 А < Iном = 16 А \(автомат\)/, 'reason explains why the smaller section was rejected');
  assert.ok(!/температура среды/.test(String(row(rows, 'Границы быстрого расчёта')[1])), 'applied temperature correction is not listed as unaccounted');
  assert.match(String(row(rows, 'Границы быстрого расчёта')[1]), /Поправка на температуру среды учтена вручную и только для длительно допустимого тока/);
  const note = row(rows, 'Поправка на температуру среды');
  assert.equal(note[4].code, 'cable.quick.temperature_correction');
  assert.match(String(note[1]), /kт = 0,8 — задана пользователем/);
  assert.equal(note[3], '');
  const dropBase = { P: 7.5, U: 380, ph: 3, cos: 1, L: 80, mat: 'cu', insul: 'pvc' };
  const dropWithoutKt = quick.fn(core2.vals(quick, dropBase));
  const dropWithKt = quick.fn(core2.vals(quick, { ...dropBase, kt: 0.8 }));
  assert.equal(row(dropWithoutKt, 'Сечение')[1], 2.5);
  assert.equal(row(dropWithKt, 'Сечение')[1], 2.5);
  assert.equal(row(dropWithKt, 'Падение напряжения при 65 °C (ПВХ)')[1], row(dropWithoutKt, 'Падение напряжения при 65 °C (ПВХ)')[1], 'ΔU does not change with kt for the same section');

  const high = quick.fn(core2.vals(quick, { P: 7.5, U: 380, ph: 3, cos: 1, L: 30, mat: 'cu', insul: 'pvc', kt: 1.2 }));
  assert.equal(row(high, 'Согласование Iнагр ≤ Iном ≤ Iдоп')[1], '11,4 ≤ 16 ≤ 22,8 А — выполняется');
  assert.equal(blocks.rowKind(row(high, 'Поправка на температуру среды')), 'limitation', 'kt > 1 is shown as a limitation');
  assert.equal(blocks.resultStatus(high).warnings, 1);
  assert.match(String(blocks.limitationText(row(high, 'Поправка на температуру среды'))), /больше 1 увеличивает табличный допустимый ток/);

  const invalid = quick.fn(core2.vals(quick, { kt: 0.05 }));
  assert.equal(invalid[0][0], 'Ошибка ввода');
  assert.match(String(invalid[0][1]), /от 0,1 до 2/);
  assert.equal(blocks.resultStatus(invalid).status, 'bad');
}

/* 1 фаза: та же логика выбирает графу 2 (двухжильный кабель, 2 жилы). */
{
  setProfile('pue');
  const rows = quick.fn(core2.vals(quick, { P: 3.5, U: 220, ph: 1, cos: 1, L: 60, mat: 'cu', insul: 'pvc' }));
  assert.equal(row(rows, 'Сечение')[1], 4);
  assert.match(String(row(rows, 'Источник допустимого тока')[1]), /табл\. 1\.3\.6 — «двухжильный кабель в воздухе» \(токовая графа 2\)/);
  assert.match(String(row(rows, 'Принятые условия допустимого тока')[1]), /многожильный кабель, 2 нагруженные жилы/);
  assert.match(String(row(rows, 'Принятые условия допустимого тока')[1]), /1 фаза\/DC → двухжильный/);
}

/* XLPE в ПУЭ показывается как консервативное применение таблицы резиновой изоляции. */
{
  setProfile('pue');
  const rows = quick.fn(core2.vals(quick, { P: 5, U: 380, ph: 3, cos: 1, L: 30, mat: 'cu', insul: 'xlpe' }));
  assert.match(String(row(rows, 'Источник допустимого тока')[1]), /XLPE принят по таблице для кабелей с резиновой изоляцией консервативно/);
  assert.equal(row(rows, 'Принятые условия допустимого тока')[3], '');
}

/* Пользовательский предел ΔU из профиля показывается как заданный, а не как 5 %. */
{
  setProfile('pue', { mode: 'mixed', maxVoltageDrop: '3' });
  const rows = quick.fn(core2.vals(quick, { P: 7.5, U: 380, ph: 3, cos: 1, L: 30, mat: 'cu', insul: 'pvc' }));
  const limit = String(row(rows, 'Принятый предел падения напряжения')[1]);
  assert.match(limit, /^3 % — пользовательский предел выбранного профиля/);
  assert.doesNotMatch(limit, /значение по умолчанию/);
}

console.log('Быстрый расчёт: графа ПУЭ, условия Iдоп, согласование и предел ΔU — PASS');
