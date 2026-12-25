'use strict';
/* IEC 60909-3:2009 regimes in network_sc, checked against Annex A, section 7 and
 * Annexes C/D examples. */
const assert = require('node:assert/strict');
const { T, vals } = require('../src/core2.js');

const tool = T.find(t => t.id === 'network_sc');
assert.ok(tool, 'network_sc exists');
const row = (rows, label) => {
  const found = rows.find(r => r[0] === label);
  assert.ok(found, 'missing row: ' + label);
  return found;
};
const near = (actual, expected, tol, message) => {
  assert.ok(Math.abs(actual - expected) <= tol, `${message}: got ${actual}, expected ${expected} ± ${tol}`);
};

/* Annex A: 66 kV radial line, two simultaneous line-to-earth faults. */
{
  const rows = tool.fn(vals(tool, {
    mode: 'double-earth', U: 66000, c: 1.1,
    R1d: 2.35, X1d: 17, R1f: 1.7, X1f: 4, R0f: 3.2, X0f: 14
  }));
  const ikRow = row(rows, 'Начальный ток двух одновременных замыканий на землю I″kEE (модуль)');
  near(ikRow[1], 1.732, 0.002, 'Annex A I_kEE magnitude');
  assert.equal(ikRow[2], 'кА', 'large fault current stays in kA');
  const comp = row(rows, 'Составляющие I″kEE: Re + j·Im');
  assert.equal(comp[1], '0.285265 − j1.708831', 'complex components carry value without duplicate unit');
  assert.equal(comp[2], 'кА', 'complex components unit is displayed once');
  near(row(rows, '|6Z(1)d + 2Z(1)f + Z(0)f|')[1], Math.hypot(20.7, 124), 0.001, 'denominator magnitude');

  const peak = tool.fn(vals(tool, {
    mode: 'double-earth', U: 66000, c: 1.1,
    R1d: 2.35, X1d: 17, R1f: 1.7, X1f: 4, R0f: 3.2, X0f: 14, kappa: 1.8
  }));
  near(row(peak, 'Пиковый ток ipEE = κ·√2·I″kEE')[1], 1.8 * Math.SQRT2 * 1.7324776, 0.002, 'ipEE = κ√2·I″kEE');
  assert.equal(row(peak, 'Пиковый ток ipEE = κ·√2·I″kEE')[2], 'кА');
}

/* Отчёт 0.4 кВ: малый ток двух замыканий на землю показывается в амперах,
 * чтобы не терять значащие цифры при округлении до сотых кА. */
{
  const rows = tool.fn(vals(tool, {
    mode: 'double-earth', U: 400, c: 1.1,
    R1d: 2.35, X1d: 17, R1f: 1.7, X1f: 4, R0f: 3.2, X0f: 14, kappa: 0
  }));
  const ikRow = row(rows, 'Начальный ток двух одновременных замыканий на землю I″kEE (модуль)');
  near(ikRow[1], 10.499864, 0.001, '0.4 kV small fault current is shown in amperes');
  assert.equal(ikRow[2], 'А');
  const comp = row(rows, 'Составляющие I″kEE: Re + j·Im');
  assert.equal(comp[1], '1.729 − j10.357', 'small-current components are shown in amperes with meaningful precision');
  assert.equal(comp[2], 'А');
  assert.ok(!/кА кА/.test(String(comp[1])), 'unit is not duplicated');
  const peak = tool.fn(vals(tool, {
    mode: 'double-earth', U: 400, c: 1.1,
    R1d: 2.35, X1d: 17, R1f: 1.7, X1f: 4, R0f: 3.2, X0f: 14, kappa: 1.8
  }));
  near(row(peak, 'Пиковый ток ipEE = κ·√2·I″kEE')[1], 1.8 * Math.SQRT2 * 10.499864, 0.002, 'peak small current also shown in amperes');
  assert.equal(row(peak, 'Пиковый ток ipEE = κ·√2·I″kEE')[2], 'А');
}

/* Section 7 example: steel earth wire, rho = 1000 ohm*m, d_QL = 6 m, 50 Hz. */
{
  const rows = tool.fn(vals(tool, {
    mode: 'earth-wire', nw: 1, RQ: 2.92, rQ: 4.5, mu: 75, dQL: 6, rhoSoil: 1000, f: 50
  }));
  near(row(rows, 'Эквивалентная глубина проникновения δ')[1], 2946, 3, 'earth penetration depth');
  near(row(rows, 'R′Q с возвратом через землю')[1], 2.969, 0.002, 'R′Q with earth return');
  near(row(rows, 'X′Q с возвратом через землю')[1], 2.020, 0.002, 'X′Q with earth return');
  near(row(rows, 'R′QL взаимное')[1], 0.0493, 0.001, 'R′QL mutual');
  near(row(rows, 'X′QL взаимное')[1], 0.389, 0.002, 'X′QL mutual');
  near(row(rows, 'Модуль коэффициента снижения |r|')[1], 0.931, 0.002, 'earth-wire reduction factor |r|');
  assert.equal(row(rows, 'Коэффициент снижения r (комплексно)')[1], '0.927665 − j0.081920');

  const twoWires = tool.fn(vals(tool, {
    mode: 'earth-wire', nw: 2, RQ: 2.92, rQ: 4.5, mu: 75, dQL: 6, dQ12: 5, rhoSoil: 1000, f: 50
  }));
  near(row(twoWires, 'Эквивалентный радиус троса rQQ')[1], Math.sqrt(4.5 * 5000), 0.01, 'rQQ = sqrt(rQ*dQ12) in mm');
  assert.ok(row(twoWires, 'Модуль коэффициента снижения |r|')[1] > 0 && row(twoWires, 'Модуль коэффициента снижения |r|')[1] < 1);
}

/* Annex C example: three-core cable with copper shield, rho = 100 ohm*m. */
{
  const rows = tool.fn(vals(tool, {
    mode: 'cable-r1', Rs: 0.714, rs: 23.6, rhoSoil: 100, f: 50
  }));
  near(row(rows, 'Эквивалентная глубина проникновения δ')[1], 931, 1, 'cable δ');
  near(row(rows, 'Модуль коэффициента снижения |r1|')[1], 0.7053, 0.0005, 'Annex C |r1|');
  assert.equal(row(rows, 'Коэффициент снижения r1 (комплексно)')[1], '0.531793 − j0.463261');
}

/* Annex D example: three single-core cables, triangular configuration. */
{
  const rows = tool.fn(vals(tool, {
    mode: 'cable-r3', Rs: 0.379, rs: 39.8, d12: 90.1, d13: 90.1, rhoSoil: 100, f: 50
  }));
  near(row(rows, 'Эквивалентный радиус ∛(rS·d12·d13)')[1], 68.62, 0.05, 'equivalent radius');
  near(row(rows, 'Модуль коэффициента снижения |r3|')[1], 0.2027, 0.0005, 'Annex D |r3|');
  assert.equal(row(rows, 'Коэффициент снижения r3 (комплексно)')[1], '0.057148 − j0.194499');
}

/* The three-phase regime keeps the previous scalar approximation. */
{
  const rows = tool.fn(vals(tool, { mode: 'three', U: 400, Ssc: 100, S: 630, uk: 5.5, L: 0, Scond: 25, rho: 0.021, loop: 1 }));
  near(row(rows, 'Оценка тока КЗ в конце линии')[1], (400 / Math.sqrt(3)) / (400 * 400 / 100e6 + 0.055 * 400 * 400 / 630000), 0.01, 'three-phase Ik');
}

console.log('IEC 60909-3: двойные замыкания на землю, r ВЛ, r1/r3 кабелей — PASS');
