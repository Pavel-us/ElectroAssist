'use strict';
// Loop voltage budget: Rtx is the transmitter's maximum permissible load, not a
// series resistor. The voltage-limited length and the load-limited length are
// separate constraints; the allowable length is the smaller of the two.
const assert = require('node:assert/strict');
const { T, vals } = require('../src/core2.js');

const tool = T.find(t => t.id === 'loop_voltage_budget');
assert.ok(tool, 'loop voltage budget calculator exists');
const row = (rows, label) => rows.find(r => r[0] === label);
const run = overrides => tool.fn(vals(tool, overrides));

// Reported case: the voltage budget allows a long line, but the transmitter's
// 250 Ω load limit is already exceeded by the receiver and barrier alone.
const reported = run({ Vs: 24, I: 20, Rtx: 250, Rin: 250, Rbar: 50, L: 500, S: .75, mat: 'cu', Vmin: 12, margin: 2 });
assert.ok(Math.abs(row(reported, 'Сопротивление пары жил')[1] - 22.986666666666665) < 1e-9);
assert.ok(Math.abs(row(reported, 'Фактическая нагрузка петли, включая кабель')[1] - 322.9866666666667) < 1e-9, 'Rtx is not added as a series resistor');
assert.ok(Math.abs(row(reported, 'Напряжение, остающееся передатчику (упрощённо)')[1] - 17.540266666666668) < 1e-9);
assert.ok(Math.abs(row(reported, 'Максимальная длина линии по напряжению')[1] - 4350.348027842228) < 1e-6, 'voltage-limited length is calculated even when the load limit is exceeded');
assert.equal(row(reported, 'Максимальная длина по допустимой нагрузке передатчика')[1], 0, 'receiver and barrier already exceed the 250 Ω load limit');
assert.equal(row(reported, 'Допустимая длина линии с учётом обоих ограничений')[1], 0);
assert.equal(row(reported, 'Проверка нагрузки относительно предела передатчика')[3], 'bad');
assert.ok(String(row(reported, 'Проверка нагрузки относительно предела передатчика')[1]).includes('уже без кабеля'));

// A feasible load limit: the voltage limit is lower than the load limit.
const feasible = run({ Vs: 24, I: 20, Rtx: 600, Rin: 250, Rbar: 50, L: 500, S: .75, mat: 'cu', Vmin: 12, margin: 2 });
assert.ok(Math.abs(row(feasible, 'Максимальная длина линии по напряжению')[1] - 4350.348027842228) < 1e-6);
assert.ok(Math.abs(row(feasible, 'Максимальная длина по допустимой нагрузке передатчика')[1] - 6525.522041763341) < 1e-6);
assert.ok(Math.abs(row(feasible, 'Допустимая длина линии с учётом обоих ограничений')[1] - 4350.348027842228) < 1e-6);
assert.equal(row(feasible, 'Проверка нагрузки относительно предела передатчика')[3], 'ok');

// A zero load limit means "not specified": only the voltage budget is applied.
const unlimited = run({ Vs: 24, I: 20, Rtx: 0, Rin: 250, Rbar: 50, L: 500, S: .75, mat: 'cu', Vmin: 12, margin: 2 });
assert.equal(row(unlimited, 'Максимальная длина по допустимой нагрузке передатчика')[1], 'не ограничена: предел нагрузки не задан (0)');
assert.ok(Math.abs(row(unlimited, 'Допустимая длина линии с учётом обоих ограничений')[1] - 4350.348027842228) < 1e-6);
assert.equal(row(unlimited, 'Проверка нагрузки относительно предела передатчика')[3], 'warn');

// Aluminium conductor uses its own resistivity and is not mixed with copper.
const aluminium = run({ Vs: 24, I: 20, Rtx: 600, Rin: 250, Rbar: 50, L: 500, S: .75, mat: 'al', Vmin: 12, margin: 2 });
assert.ok(Math.abs(row(aluminium, 'Сопротивление пары жил')[1] - 37.6) < 1e-9);
assert.ok(Math.abs(row(aluminium, 'Максимальная длина линии по напряжению')[1] - 2659.5744680851065) < 1e-6);

console.log('Loop voltage budget: Rtx as a load limit, separate voltage/load length limits, aluminium resistivity — PASS');
