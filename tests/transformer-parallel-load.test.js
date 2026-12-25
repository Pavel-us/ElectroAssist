'use strict';
/* Load sharing estimate for parallel transformers: S_i loaded in proportion to S_i/uk_i.
 * This is an engineering estimate for equal ratio/vector group and close uk. */
const assert = require('node:assert/strict');
const { T, vals } = require('../src/core2.js');

const tool = T.find(t => t.id === 'transformer_parallel_compat');
assert.ok(tool, 'transformer_parallel_compat exists');
const row = (rows, label) => {
  const found = rows.find(r => r[0] === label);
  assert.ok(found, 'missing row: ' + label);
  return found;
};
const near = (actual, expected, tol, message) => {
  assert.ok(Math.abs(actual - expected) <= tol, `${message}: got ${actual}, expected ${expected} ± ${tol}`);
};

/* Default Sload = 0 keeps the compatibility check unchanged and adds no load rows. */
{
  const rows = tool.fn(vals(tool, {}));
  assert.ok(!rows.some(r => r[0] === 'Нагрузка трансформатора 1'), 'load sharing is calculated only when Sload > 0');
}

/* Equal uk: load is shared in proportion to rated power. */
{
  const rows = tool.fn(vals(tool, { Sload: 500, uk1: 6, uk2: 6, S1: 630, S2: 400 }));
  near(row(rows, 'Коэффициент распределения нагрузки трансформатора 1')[1], 630 / (630 + 400), 1e-12, 'share 1 for equal uk');
  near(row(rows, 'Нагрузка трансформатора 1')[1], 500 * 630 / 1030, 1e-9, 'load 1 for equal uk');
  near(row(rows, 'Нагрузка трансформатора 2')[1], 500 * 400 / 1030, 1e-9, 'load 2 for equal uk');
  near(row(rows, 'Загрузка трансформатора 1')[1], 500 * 630 / 1030 / 630 * 100, 1e-9, 'percent load 1');
  assert.equal(row(rows, 'Проверка перегрузки при параллельной работе')[3], 'ok');
}

/* Unequal uk: the transformer with lower uk takes a larger share. */
{
  const rows = tool.fn(vals(tool, { Sload: 500, uk1: 6, uk2: 7.5, S1: 630, S2: 400 }));
  const w1 = 630 / 6, w2 = 400 / 7.5;
  near(row(rows, 'Коэффициент распределения нагрузки трансформатора 1')[1], w1 / (w1 + w2), 1e-12, 'share by S/uk');
  near(row(rows, 'Нагрузка трансформатора 1')[1], 500 * w1 / (w1 + w2), 1e-9, 'load by S/uk');
  near(row(rows, 'Загрузка трансформатора 1')[1], 500 * w1 / (w1 + w2) / 630 * 100, 1e-9, 'percent load by S/uk');
}

/* Total rated load is the boundary; above it one/both transformers are overloaded. */
{
  const full = tool.fn(vals(tool, { Sload: 1030, uk1: 6, uk2: 6, S1: 630, S2: 400 }));
  assert.equal(row(full, 'Проверка перегрузки при параллельной работе')[3], 'ok');
  const over = tool.fn(vals(tool, { Sload: 1100, uk1: 6, uk2: 6, S1: 630, S2: 400 }));
  assert.equal(row(over, 'Проверка перегрузки при параллельной работе')[3], 'bad');
  assert.equal(row(over, 'Загрузка трансформатора 1')[3], 'bad');
  assert.equal(row(over, 'Загрузка трансформатора 2')[3], 'bad');
}

/* If group or ratio does not pass, load sharing is refused rather than shown as valid. */
{
  const badGroup = tool.fn(vals(tool, { Sload: 500, g1: 'Dyn11', g2: 'Yyn0' }));
  assert.equal(row(badGroup, 'Распределение нагрузки')[3], 'bad');
  assert.ok(!badGroup.some(r => r[0] === 'Нагрузка трансформатора 1'));
  const badRatio = tool.fn(vals(tool, { Sload: 500, V2: 401, tolRatio: 0.1 }));
  assert.equal(row(badRatio, 'Распределение нагрузки')[3], 'bad');
}

/* Negative total load is rejected. */
{
  const rows = tool.fn(vals(tool, { Sload: -1 }));
  assert.equal(rows[0][0], 'Ошибка');
}

console.log('Трансформаторы: проверка совместимости и распределение нагрузки S/uk — PASS');
