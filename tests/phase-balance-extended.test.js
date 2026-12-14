'use strict';
const assert = require('node:assert/strict');
const {T, vals} = require('../src/core2.js');
const tool = T.find(x => x.id === 'phasebalance');
assert.ok(tool, 'phasebalance calculator must exist');
const result = overrides => tool.fn(vals(tool, overrides));
const row = (rows, label) => rows.find(r => r[0] === label);
const close = (a, b, tol = 1e-3) => assert.ok(Math.abs(a - b) <= tol, `${a} differs from ${b}`);

// Defaults stay as before: three phase currents, extended values off.
assert.deepEqual(tool.f.slice(0, 3).map(f => f[0]), ['I1', 'I2', 'I3']);
assert.equal(vals(tool).board, 'vru');
assert.equal(vals(tool).lim, 15);
assert.equal(vals(tool).Uph, 230);
assert.equal(vals(tool).In, 0);
assert.equal(vals(tool).Kp, 1);
assert.equal(vals(tool).Pvyd, 0);
assert.deepEqual(tool.adv, ['board','lim','Uph','cos1','cos2','cos3','In','curve','Kp','Pvyd','mode']);
assert.deepEqual(tool.show.lim, {field:'board', equals:'custom'});

// First rows keep their order and formulas: average, absolute deviation, percent.
const base = result({I1: 20, I2: 18, I3: 22});
assert.equal(base[0][0], 'Средний ток фаз');
close(base[0][1], 20);
assert.equal(base[1][0], 'Максимальное отклонение от среднего');
close(base[1][1], 2);
assert.equal(base[2][0], 'Максимальный перекос относительно среднего');
close(base[2][1], 10);
assert.equal(base[2][1], 10);
assert.equal(base[3][3], 'ok');
assert.equal(result({I1: 10, I2: 10, I3: 10})[2][1], 0);
assert.ok(!base.some(r => r[0] === 'Ток в нейтрали (векторная сумма)'), 'extended rows must stay hidden until expanded');

// Thresholds: ВРУ/ГРЩ 15 %, РЩ 30 %, custom limit is user-defined.
const twenty = {I1: 24, I2: 20, I3: 16};
assert.equal(result(twenty)[2][1], 20);
assert.equal(result(twenty)[3][3], 'bad');
assert.match(result(twenty)[3][1], /превышает предельный порог 15 %/);
assert.doesNotMatch(result(twenty)[3][1], /критическ/);
assert.equal(result({...twenty, board: 'rsh'})[3][3], 'ok');
assert.equal(result({I1: 35, I2: 20, I3: 5, board: 'rsh'})[3][3], 'bad');
const custom = result({...twenty, board: 'custom', lim: 25, advOpen: true});
assert.equal(custom[3][3], 'ok');
assert.match(row(custom, 'Принятый порог перекоса')[1], /25 %.*пользовательский порог/);

// Extended engineering values.
const ext = result({I1: 20, I2: 18, I3: 22, advOpen: true});
close(row(ext, 'Ток в нейтрали (векторная сумма)')[1], 3.4641);
close(row(ext, 'Ток нейтрали к максимальному фазному')[1], 3.4641 / 22 * 100);
close(row(ext, 'Перекос по крайним фазам (Imax−Imin)/Imax')[1], 4 / 22 * 100);
assert.match(row(ext, 'Активная мощность фаз P1 / P2 / P3')[1], /4,6 \/ 4,14 \/ 5,06 кВт/);
assert.match(row(ext, 'cosφ по фазам')[1], /1 \/ 1 \/ 1/);
close(row(ext, 'Суммарная активная мощность')[1], 13.8);
close(row(ext, 'Суммарная полная мощность')[1], 13.8);

// P, Q and S use the phase power factor.
const mixed = result({I1: 20, I2: 18, I3: 22, cos1: .8, cos2: 1, cos3: .9, advOpen: true});
close(row(mixed, 'Суммарная активная мощность')[1], 12.374);
close(row(mixed, 'Суммарная реактивная мощность')[1], 230 * (20 * .6 + 22 * Math.sqrt(1 - .81)) / 1000);
close(row(mixed, 'Суммарная полная мощность')[1], 13.8);
assert.ok(row(mixed, 'Ток в нейтрали (векторная сумма)')[1] > 0, 'different power factors must change the vector neutral current');

// Breaker loading and starting current at the B/C/D magnetic-trip boundaries.
const loaded = result({I1: 20, I2: 18, I3: 22, In: 32, Kp: 3, curve: 'c', advOpen: true});
close(row(loaded, 'Загрузка вводного автомата по Imax')[1], 22 / 32 * 100);
assert.equal(row(loaded, 'Загрузка вводного автомата по Imax')[3], 'ok');
close(row(loaded, 'Пусковой ток нагрузки (Kp·Imax)')[1], 66);
assert.equal(row(loaded, 'Проверка пуска на ложное срабатывание')[3], 'ok');
const falseTrip = result({I1: 20, I2: 18, I3: 22, In: 20, Kp: 10, curve: 'c', advOpen: true});
assert.equal(row(falseTrip, 'Проверка пуска на ложное срабатывание')[3], 'bad');
assert.match(row(falseTrip, 'Проверка пуска на ложное срабатывание')[1], /выше верхней границы/);
const borderline = result({I1: 20, I2: 18, I3: 22, In: 20, Kp: 6, curve: 'c', advOpen: true});
assert.equal(row(borderline, 'Проверка пуска на ложное срабатывание')[3], 'warn');

// Allocated power control.
const overLimit = result({I1: 20, I2: 18, I3: 22, Pvyd: 10, advOpen: true});
close(row(overLimit, 'Использование выделенной мощности')[1], 13.8 / 10 * 100);
assert.equal(row(overLimit, 'Использование выделенной мощности')[3], 'bad');

// Recommendations appear only for detected deviations.
const advice = tool.advice(vals(tool, {...twenty, advOpen: true}));
assert.match(advice, /Что проверить по результату/);
assert.match(advice, /Перераспределите однофазные линии/);
assert.match(advice, /<table class="norm-link-table">/);
const balancedAdvice = tool.advice(vals(tool, {I1: 10, I2: 10, I3: 10, advOpen: true}));
assert.equal(balancedAdvice, '', 'balanced load without deviations must not show a recommendations table');

// Both engineering diagrams are rendered from the current values.
const svg = tool.visual(vals(tool, {...twenty, In: 32, advOpen: true}));
assert.match(svg, /Загрузка фаз/);
assert.match(svg, /Векторная диаграмма токов/);
assert.match(svg, /L1/);
assert.match(svg, /L2/);
assert.match(svg, /L3/);
assert.match(svg, /ΣI = IN/);
assert.match(svg, /role="img"/);
// Both SVGs keep their own aspect ratio instead of stretching to the container,
// and the section heading is the only visible title.
assert.equal((svg.match(/preserveAspectRatio="xMidYMid meet"/g) || []).length, 2);
assert.doesNotMatch(svg, /<text[^>]*>Загрузка фаз<\/text>/);
assert.doesNotMatch(svg, /<text[^>]*>Векторная диаграмма токов<\/text>/);

// Invalid inputs are rejected at the boundary.
assert.equal(result({I1: -1, I2: 10, I3: 10})[0][0], 'Ошибка ввода');
assert.equal(result({I1: 10, I2: 10, I3: 10, cos1: 0})[0][0], 'Ошибка ввода');
assert.equal(result({I1: 10, I2: 10, I3: 10, Uph: 0})[0][0], 'Ошибка ввода');

console.log('Phase-balance extended calculator: thresholds, vector neutral current, P/Q/S, breaker/start checks, advice and diagrams PASS');
