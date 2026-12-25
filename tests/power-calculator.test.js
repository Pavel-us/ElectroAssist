'use strict';
const assert = require('node:assert/strict');
const { T, vals } = require('../src/core2.js');
const tool = T.find(x => x.id === 'power');
assert.ok(tool, 'power calculator must exist');
const result = overrides => tool.fn(vals(tool, overrides));
const row = (rows, label) => rows.find(r => r[0] === label);
const close = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol, `${a} differs from ${b}`);

// Default 3-phase line-voltage calculation stays unchanged.
const base = result({});
close(row(base, 'Полная S')[1], Math.sqrt(3) * 400 * 20 / 1000);
close(row(base, 'Активная P')[1], Math.sqrt(3) * 400 * 20 * 0.8 / 1000);
close(row(base, 'Реактивная Q')[1], Math.sqrt(3) * 400 * 20 * 0.6 / 1000);
assert.equal(row(base, 'Вид напряжения')[1], 'Линейное Uл (задано)');
close(row(base, 'Фазное напряжение Uф')[1], 400 / Math.sqrt(3));
close(row(base, 'Полная мощность на фазу Sф')[1], Math.sqrt(3) * 400 * 20 / 1000 / 3);

// 1-phase and 3-phase phase-voltage modes.
const single = result({ ph: 1, U: 230, I: 10, cos: 0.8 });
close(row(single, 'Полная S')[1], 2.3);
close(row(single, 'Активная P')[1], 1.84);
close(row(single, 'Реактивная Q')[1], 1.38);
const phaseVoltage = result({ U: 230, I: 20, Ukind: 'phase', cos: 0.8 });
close(row(phaseVoltage, 'Полная S')[1], 3 * 230 * 20 / 1000);
close(row(phaseVoltage, 'Линейное напряжение Uл')[1], 230 * Math.sqrt(3));

// Inverse mode: active power and cosphi give S, Q and current.
const inverse = result({ mode: 'p', P: 10, U: 400, cos: 0.8 });
close(row(inverse, 'Полная S')[1], 12.5);
close(row(inverse, 'Активная P')[1], 10);
close(row(inverse, 'Реактивная Q')[1], 7.5);
close(row(inverse, 'Ток по заданной мощности I')[1], 12.5 * 1000 / (Math.sqrt(3) * 400));
const inversePhase = result({ mode: 'p', P: 10, U: 230, Ukind: 'phase', cos: 0.8 });
close(row(inversePhase, 'Ток по заданной мощности I')[1], 12.5 * 1000 / (3 * 230));
const inverseSingle = result({ ph: 1, mode: 'p', P: 2.3, U: 230, cos: 0.8 });
close(row(inverseSingle, 'Полная S')[1], 2.3 / 0.8);
close(row(inverseSingle, 'Ток по заданной мощности I')[1], 2.3 * 1000 / 0.8 / 230);

// DC ignores cosphi and works in both modes.
const dc = result({ ph: 0, U: 24, I: 10, cos: 0 });
close(row(dc, 'Мощность P = U·I')[1], 0.24);
const dcInverse = result({ ph: 0, mode: 'p', P: 0.24, U: 24, cos: 0 });
close(row(dcInverse, 'Ток по заданной мощности I = P/U')[1], 10);
assert.ok(!dc.some(r => /Реактивная Q/.test(r[0])), 'DC result has no reactive power');

// Identical consumers N multiply total power and current while showing per-unit data.
const many = result({ N: 3 });
close(row(many, 'Полная S')[1], Math.sqrt(3) * 400 * 20 * 3 / 1000);
close(row(many, 'Ток нагрузки I')[1], 60);
assert.equal(row(many, 'Количество одинаковых потребителей')[1], 3);
assert.match(row(many, 'Мощность одного потребителя S / P / Q')[1], /13,856 \/ 11,085 \/ 8,314/);

// Validation at the input boundary.
assert.equal(result({ U: 0 })[0][0], 'Ошибка ввода');
assert.equal(result({ I: -1 })[0][0], 'Ошибка ввода');
assert.equal(result({ cos: 1.2 })[0][0], 'Ошибка ввода');
assert.equal(result({ mode: 'p', P: -1 })[0][0], 'Ошибка ввода');
assert.equal(result({ N: 0 })[0][0], 'Ошибка ввода');

// Advanced fields are declared for the automatic "Расширенные поля" button.
assert.deepEqual(tool.adv, ['Ukind', 'N']);
assert.equal(tool.show.I.field, 'mode');
assert.equal(tool.show.P.field, 'mode');
assert.equal(tool.show.Ukind.field, 'ph');
assert.ok(tool.advice(vals(tool, { cos: 0.8 })).includes('Коэффициент мощности'));
assert.equal(tool.advice(vals(tool, { cos: 0.95 })), '');

console.log('Мощность 1ф/3ф/DC: прямой и обратный расчёт, вид напряжения, N и проверки — PASS');
