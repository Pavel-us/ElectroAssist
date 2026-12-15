'use strict';
const assert = require('node:assert/strict');
const {
  T, vals, PHASE_KEYS,
  phaseLineMetrics, phaseLinesMetrics, phaseBalanceEffective, balancePhaseLines
} = require('../src/core2.js');

const close = (a, b, tol = 1e-3) => assert.ok(Math.abs(a - b) <= tol, `${a} differs from ${b}`);

// --- Одна линия ---------------------------------------------------------
const single = phaseLineMetrics({ P: 3, Ks: 0.8, cos: 0.95, ph: 'L1' }, 230);
assert.equal(single.error, undefined);
close(single.Pcalc, 2.4);
close(single.Qcalc, 2.4 * Math.tan(Math.acos(0.95)));
close(single.I, 2.4 * 1000 / (230 * 0.95));

const three = phaseLineMetrics({ P: 7.5, Ks: 1, cos: 0.85, ph: '3' }, 230);
assert.equal(three.error, undefined);
close(three.I, 7.5 * 1000 / (3 * 230 * 0.85));

// Пустые Кс и cosφ означают 1, пустая мощность — ноль.
const blank = phaseLineMetrics({ P: '', Ks: '', cos: '', ph: 'L2' }, 230);
assert.equal(blank.error, undefined);
assert.equal(blank.P, 0);
assert.equal(blank.Ks, 1);
assert.equal(blank.cos, 1);
assert.equal(blank.I, 0);

// Некорректные данные дают ошибку, а не NaN.
assert.match(phaseLineMetrics({ P: 3, Ks: 0, cos: 1, ph: 'L1' }, 230).error, /Кс/);
assert.match(phaseLineMetrics({ P: 3, Ks: 1, cos: 1.2, ph: 'L1' }, 230).error, /cos/);
assert.match(phaseLineMetrics({ P: 3, Ks: 1, cos: 1, ph: 'L4' }, 230).error, /Фаза/);
assert.match(phaseLineMetrics({ P: -1, Ks: 1, cos: 1, ph: 'L1' }, 230).error, /мощность/);

// --- Суммирование по фазам ---------------------------------------------
const lines = [
  { id: 'a', name: 'Освещение', P: 3, Ks: 0.8, cos: 0.95, ph: 'L1' },
  { id: 'b', name: 'Розетки', P: 5, Ks: 0.6, cos: 0.9, ph: 'L2' },
  { id: 'c', name: 'Насос', P: 7.5, Ks: 1, cos: 0.85, ph: '3' },
  { id: 'd', name: 'Кухня', P: 6, Ks: 0.7, cos: 0.95, ph: 'L1' }
];
const metrics = phaseLinesMetrics(lines, 230);
assert.equal(metrics.error, undefined);
assert.equal(metrics.count, 4);
close(metrics.Pinst, 21.5);
close(metrics.P, 3 * 0.8 + 5 * 0.6 + 7.5 + 6 * 0.7);
assert.deepEqual(metrics.I.map(value => Math.round(value * 100) / 100), [42.74, 27.24, 12.79]);
for (let index = 0; index < 3; index++) {
  close(metrics.I[index], metrics.phases[index].S * 1000 / 230);
  close(metrics.cos[index], metrics.phases[index].P / metrics.phases[index].S);
}
// Трёхфазная линия делится по 1/3, поэтому её мощность есть во всех фазах.
assert.ok(metrics.phases.every(phase => phase.P > 0));
assert.deepEqual(PHASE_KEYS, ['L1', 'L2', 'L3']);

assert.match(phaseLinesMetrics(lines, 0).error, /напряжение/);
assert.match(phaseLinesMetrics('нет', 230).error, /массивом/);
assert.match(phaseLinesMetrics([{ P: 1, Ks: 2, cos: 1, ph: 'L1' }], 230).error, /Линия 1/);

// --- Режим расчёта ------------------------------------------------------
const manual = { I1: 10, I2: 12, I3: 11, cos1: 1, cos2: 1, cos3: 1, Uph: 230 };
assert.equal(phaseBalanceEffective(manual), manual, 'manual mode must pass the values through');
const effective = phaseBalanceEffective({ ...manual, src: 'lines', lines });
assert.equal(effective.error, undefined);
assert.deepEqual(effective.I1, metrics.I[0]);
assert.deepEqual(effective.I2, metrics.I[1]);
assert.deepEqual(effective.I3, metrics.I[2]);
assert.equal(effective.lineMetrics.count, 4);
const broken = phaseBalanceEffective({ src: 'lines', Uph: 230, lines: [{ P: 1, Ks: 0, cos: 1, ph: 'L1' }] });
assert.match(broken.error, /Кс/);

// --- Автобалансировка ---------------------------------------------------
const uneven = [
  { id: 'k', name: 'Кухня', P: 9, Ks: 0.7, cos: 0.95, ph: 'L1' },
  { id: 's', name: 'Спальня', P: 2, Ks: 0.5, cos: 0.95, ph: 'L1' },
  { id: 'v', name: 'Ванная', P: 3, Ks: 0.6, cos: 0.9, ph: 'L1' },
  { id: 'g', name: 'Гараж', P: 4, Ks: 0.8, cos: 0.9, ph: 'L2' }
];
const plan = balancePhaseLines(uneven, { Uph: 230 });
assert.equal(plan.ok, true);
assert.equal(plan.exact, true);
assert.equal(plan.improved, true);
assert.ok(plan.after.pct < plan.before.pct, 'balancing must reduce the phase imbalance');
assert.ok(plan.transfers.length > 0);
assert.equal(plan.movableCount, 4);
for (const transfer of plan.transfers) {
  assert.equal(plan.assignment[transfer.id], transfer.to);
  assert.notEqual(transfer.from, transfer.to);
}
// Итоговые токи после переноса соответствуют назначению.
const applied = uneven.map(line => ({ ...line, ph: plan.assignment[line.id] || line.ph }));
const appliedMetrics = phaseLinesMetrics(applied, 230);
assert.deepEqual(appliedMetrics.I.map(value => Math.round(value * 100) / 100), plan.after.I.map(value => Math.round(value * 100) / 100));

// Заблокированная и трёхфазная линии не переносятся.
const fixed = [
  { id: 'a', name: 'A', P: 9, Ks: 1, cos: 0.9, ph: 'L1', locked: true },
  { id: 'b', name: 'B', P: 2, Ks: 1, cos: 0.9, ph: 'L1' },
  { id: 'c', name: 'C', P: 2, Ks: 1, cos: 0.9, ph: 'L2' },
  { id: 'd', name: 'D', P: 6, Ks: 1, cos: 0.9, ph: '3' }
];
const fixedPlan = balancePhaseLines(fixed, { Uph: 230 });
assert.equal(fixedPlan.assignment.a, undefined, 'locked line must not be reassigned');
assert.equal(fixedPlan.assignment.d, undefined, 'three-phase line must not be reassigned');
assert.ok(fixedPlan.transfers.every(item => item.id !== 'a' && item.id !== 'd'));
assert.equal(fixedPlan.movableCount, 2);

// Уже сбалансированная схема: переносы не предлагаются.
const balanced = [
  { id: 'a', name: 'A', P: 3, Ks: 1, cos: 1, ph: 'L1' },
  { id: 'b', name: 'B', P: 3, Ks: 1, cos: 1, ph: 'L2' },
  { id: 'c', name: 'C', P: 3, Ks: 1, cos: 1, ph: 'L3' }
];
const balancedPlan = balancePhaseLines(balanced, { Uph: 230 });
assert.equal(balancedPlan.improved, false);
assert.deepEqual(balancedPlan.transfers, []);
assert.equal(balancedPlan.before.pct, balancedPlan.after.pct);

assert.match(balancePhaseLines([{ id: 'x', P: 3, Ks: 1, cos: 1, ph: 'L1', locked: true }], { Uph: 230 }).error, /нечего/);

// Более 12 переносимых линий: эвристика помечается в note.
const many = Array.from({ length: 14 }, (_, index) => ({
  id: `m${index}`, name: `M${index}`, P: 1 + index * 0.2, Ks: 0.8, cos: 0.9, ph: 'L1'
}));
const manyPlan = balancePhaseLines(many, { Uph: 230 });
assert.equal(manyPlan.ok, true);
assert.equal(manyPlan.exact, false);
assert.match(manyPlan.note, /12/);
assert.ok(manyPlan.after.pct <= manyPlan.before.pct);

// --- Инструмент ---------------------------------------------------------
const tool = T.find(item => item.id === 'phasebalance');
assert.ok(tool, 'phasebalance calculator must exist');
const rows = tool.fn(vals(tool, { src: 'lines', Uph: 230, lines }));
assert.equal(rows[0][0], 'Средний ток фаз');
assert.ok(rows.some(row => row[0] === 'Источник токов фаз'));
assert.ok(rows.some(row => row[0] === 'Фазы по таблице'));
assert.ok(rows.some(row => String(row[0]).startsWith('Линия 1')));

console.log(`Отходящие линии и балансировка фаз: ${lines.length} линии, перекос ${plan.before.pct.toFixed(1)} → ${plan.after.pct.toFixed(1)} % — PASS`);
