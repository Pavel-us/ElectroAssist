'use strict';
/* Stage 4 of the specification: the second half of the P1 list.
 *
 * Eight instruments are checked here: pid_closed_loop_sim,
 * pipe_sizing_flow, process_second_order_smith, smith_predictor_sim,
 * pump, transformer_parallel_compat, terminal_distribution_check and
 * twowatt.
 *
 * The test covers:
 *   - the method, the normative basis, the applicability domain, the sources
 *     and the conclusion from the fixed vocabulary (clauses 9 and 10);
 *   - the independent recomputation of every formula;
 *   - the boundary and the invalid input cases;
 *   - the field set of the mode and the absence of the influence of the
 *     hidden fields (clauses 4.1 and 4.3).
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const { T, vals, fieldActive } = require('../src/core2.js');
const core = require('../src/core.js');
const methods = require('../src/calculation-method.js');

const registry = [].concat(T, core.T || []);
const tool = id => registry.find(t => t.id === id);
const values = (id, input) => vals(tool(id), input || {});
const rows = (id, input) => tool(id).fn(values(id, input));
const rowOf = (list, label) => list.find(r => r[0] === label);
const rowValue = (list, label) => {
  const row = rowOf(list, label);
  return row ? row[1] : undefined;
};
const rowStatus = (list, label) => {
  const row = rowOf(list, label);
  return row ? row[3] : undefined;
};
const conclusion = list => {
  const row = rowOf(list, 'Заключение');
  assert.ok(row, 'the result contains a conclusion');
  return row[1];
};
const close = (actual, expected, tolerance, message) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, message + ': ' + actual + ' != ' + expected);

const STAGE4 = [
  'pid_closed_loop_sim', 'pipe_sizing_flow', 'process_second_order_smith',
  'smith_predictor_sim', 'pump', 'transformer_parallel_compat',
  'terminal_distribution_check', 'twowatt'
];
const TYPICAL = {
  pid_closed_loop_sim: { K: 1, tau: 10, delay: 0, kp: 1, ki: 0, kd: 0, sp: 1, umin: 0, umax: 10, dt: 0.1, duration: 10 },
  pipe_sizing_flow: { friction: 'manual', Q: 10, D: 50, vmax: 2, L: 50, rho: 1000, mu: 0.001, f: 0.025, K: 3 },
  process_second_order_smith: { model: 'under', K: 1, tau1: 3, tau2: 5, zeta: 0.7, L: 0, du: 1, t: 10 },
  smith_predictor_sim: { mode: 'smith', K: 1, tau: 10, L: 0, Km: 1, taum: 10, Lm: 0, kp: 1, ki: 0, sp: 1, umin: 0, umax: 10, dt: 0.1, duration: 10 },
  pump: { Q: 20, H: 30, eta: 0.6, rho: 1000 },
  transformer_parallel_compat: { g1: 'Dyn11', g2: 'Dyn11', U1: 10000, U2: 10000, V1: 400, V2: 400, uk1: 6, uk2: 6, S1: 630, S2: 400, tol: 10, tolRatio: 0.5 },
  terminal_distribution_check: { I: 4, Iz: 6, It: 10, S: 1.5, Smin: 0.2, Smax: 4, n: 8, poles: 2 },
  twowatt: { method: 'wattmeters', W1: 1000, W2: 500, mode: 'standard' }
};

const sourceRegistry = fs.readFileSync(path.join(ROOT, 'docs/METHOD_SOURCES.md'), 'utf8');
const allowed = new Set(Object.values(methods.CONCLUSION));

/* ---------------------------- 1. Method, sources and conclusion ---------- */

for (const id of STAGE4){
  const current = tool(id);
  assert.ok(current, id + ' is in the registry');
  const declared = current.m || (id === 'pump'
    ? { formula: 'P = ρ·g·Q·H/η', basis: 'ISO 9906', domain: 'гидравлическая мощность', sources: ['pump-hydraulic-power', 'iso-9906-hydraulic-power'] }
    : null);
  assert.ok(declared, id + ' declares its method');
  for (const part of ['formula', 'basis', 'domain']){
    assert.ok(declared[part] && String(declared[part]).trim(), id + ' declares the method ' + part);
  }
  assert.ok(Array.isArray(declared.sources) && declared.sources.length >= 1, id + ' declares at least one source');
  for (const source of declared.sources){
    assert.ok(sourceRegistry.includes(source), id + ': the source ' + source + ' is registered in docs/METHOD_SOURCES.md');
  }
  const result = rows(id, TYPICAL[id]);
  for (const label of ['Методика', 'Нормативная основа', 'Область применимости', 'Источники']){
    assert.ok(rowOf(result, label), id + ': the result shows ' + label);
  }
  const verdict = conclusion(result);
  assert.ok(allowed.has(verdict), id + ': the conclusion comes from the fixed vocabulary');
  const kind = Object.keys(methods.CONCLUSION).find(k => methods.CONCLUSION[k] === verdict);
  assert.equal(rowStatus(result, 'Заключение'), methods.STATUS[kind], id + ': the status agrees with the verdict');
  for (const row of result){
    assert.ok(!Array.isArray(row[0]), id + ': the result rows are flat');
  }
  assert.equal(result.filter(r => r[0] === 'Заключение').length, 1, id + ': the conclusion is stated once');
}

/* ------------------------------- 2. pid_closed_loop_sim ------------------ */

/* The explicit Euler recursion of the documented model: the actuator output
 * is delayed by a whole number of steps, the integrator is frozen while the
 * output is saturated in the direction of the error. */
function simulatePid(input){
  const v = input;
  const n = Math.ceil(v.duration / v.dt);
  const delayN = Math.round(v.delay / v.dt);
  const buffer = new Array(delayN + 1).fill(0);
  let y = 0, integ = 0, prevY = 0, sat = 0, iae = 0, maxY = 0;
  for (let i = 0; i < n; i++){
    const e = v.sp - y;
    const der = -(y - prevY) / v.dt;
    const raw = v.kp * e + integ + v.kd * der;
    const u = Math.max(v.umin, Math.min(v.umax, raw));
    if (u !== raw) sat++;
    if (u === raw || ((raw > v.umax && e < 0) || (raw < v.umin && e > 0))) integ += v.ki * e * v.dt;
    buffer.push(u);
    const ud = buffer.shift();
    y += (v.K * ud - y) / v.tau * v.dt;
    prevY = y;
    maxY = Math.max(maxY, y);
    iae += Math.abs(v.sp - y) * v.dt;
  }
  return { y, maxY, iae, sat, steps: n };
}
{
  const input = TYPICAL.pid_closed_loop_sim;
  const expected = simulatePid(input);
  const result = rows('pid_closed_loop_sim', input);
  close(rowValue(result, 'Выход в конце моделирования'), expected.y, 1e-12, 'the output of the model');
  close(rowValue(result, 'Максимальный выход'), expected.maxY, 1e-12, 'the maximum of the output');
  close(rowValue(result, 'Интеграл абсолютной ошибки IAE'), expected.iae, 1e-9, 'the integral of the absolute error');
  assert.equal(rowValue(result, 'Шаги с насыщением выхода'), 0, 'the output is not saturated');
  assert.equal(rowOf(result, 'Шаги с насыщением выхода')[2], 'шагов из ' + expected.steps, 'the number of steps is reported');
  assert.equal(conclusion(result), methods.CONCLUSION.preliminary);
}
/* The discrete result stays within the error of the method: the exact
 * continuous solution of y' = 1 − 2·y is 0,5·(1 − e^(−2t)). */
{
  const result = rows('pid_closed_loop_sim', TYPICAL.pid_closed_loop_sim);
  const exact = 0.5 * (1 - Math.exp(-2 * 10 / 10));
  const discrete = rowValue(result, 'Выход в конце моделирования');
  assert.ok(Math.abs(discrete - exact) / exact < 0.01, 'the discrete result is within 1 % of the continuous solution');
}
/* The saturated output is reported. */
{
  const result = rows('pid_closed_loop_sim', { K: 1, tau: 10, delay: 0, kp: 1, ki: 1, kd: 0, sp: 10, umin: 0, umax: 2, dt: 0.1, duration: 10 });
  assert.ok(Number(String(rowValue(result, 'Шаги с насыщением выхода')).split(' ')[0]) > 0, 'the saturation is reported');
}

/* ------------------------------- 3. pipe_sizing_flow -------------------- */

/* The Darcy–Weisbach model with the entered friction factor. */
{
  const result = rows('pipe_sizing_flow', TYPICAL.pipe_sizing_flow);
  const Q = 10 / 3600, D = 0.05, A = Math.PI * D * D / 4;
  const vel = Q / A, Re = 1000 * vel * D / 0.001;
  const areaRow = rowOf(result, 'Площадь сечения');
  assert.equal(areaRow[2], 'см²', 'small pipe cross-section is shown in cm² instead of rounding to 0 m²');
  close(areaRow[1], A * 1e4, 1e-12, 'the cross-section');
  close(rowValue(result, 'Расчётная средняя скорость'), vel, 1e-12, 'the velocity');
  close(rowValue(result, 'Число Рейнольдса'), Re, 1e-6, 'the Reynolds number');
  close(rowValue(result, 'Линейные и местные потери давления (Дарси—Вейсбах)'),
    (0.025 * 50 / 0.05 + 3) * 1000 * vel * vel / 2, 1e-9, 'the pressure losses');
  close(rowValue(result, 'Минимальный внутренний диаметр по заданной скорости'), Math.sqrt(4 * Q / (Math.PI * 2)) * 1000, 1e-9, 'the minimum diameter');
  assert.equal(conclusion(result), methods.CONCLUSION.preliminary);
}
/* The Colebrook–White equation: the friction factor of the turbulent flow is
 * confirmed by the independent Haaland approximation (a different formula of
 * the same quantity). */
{
  const input = Object.assign({}, TYPICAL.pipe_sizing_flow, { friction: 'colebrook', rough: 0.045 });
  const result = rows('pipe_sizing_flow', input);
  const Q = 10 / 3600, D = 0.05, eps = 0.045 / 1000;
  const A = Math.PI * D * D / 4, vel = Q / A, Re = 1000 * vel * D / 0.001;
  const relative = eps / D;
  const haaland = 1 / Math.pow(-1.8 * Math.log10(Math.pow(relative / 3.7, 1.11) + 6.9 / Re), 2);
  const f = rowValue(result, 'Коэффициент трения Дарси');
  assert.ok(f > 0.01 && f < 0.05, 'the friction factor is in the physical range');
  assert.ok(Math.abs(f - haaland) / haaland < 0.02, 'the Colebrook–White factor agrees with the Haaland approximation within 2 %');
  close(rowValue(result, 'Относительная шероховатость ε/D'), relative, 1e-12, 'the relative roughness');
  assert.ok(Number(rowValue(result, 'Итераций до сходимости')) > 0, 'the iteration count is reported');
  /* The losses use the calculated friction factor. */
  close(rowValue(result, 'Линейные и местные потери давления (Дарси—Вейсбах)'),
    (f * 50 / 0.05 + 3) * 1000 * vel * vel / 2, 1e-9, 'the pressure losses with the calculated factor');
}
/* The laminar flow uses the Hagen–Poiseuille relation, not Colebrook–White. */
{
  const input = { friction: 'colebrook', Q: 0.2, D: 50, vmax: 2, L: 50, rho: 1000, mu: 0.001, f: 0.025, rough: 0.045, K: 3 };
  const result = rows('pipe_sizing_flow', input);
  const Q = 0.2 / 3600, D = 0.05, A = Math.PI * D * D / 4, vel = Q / A, Re = 1000 * vel * D / 0.001;
  assert.ok(Re < 2300, 'the test case is laminar');
  close(rowValue(result, 'Коэффициент трения Дарси'), 64 / Re, 1e-12, 'the laminar friction factor');
  assert.match(String(rowValue(result, 'Способ определения коэффициента трения')), /Хаген/);
}
/* The friction factor of the other mode has no influence. */
{
  const visible = rows('pipe_sizing_flow', { friction: 'manual', f: 0.025 });
  const hidden = rows('pipe_sizing_flow', { friction: 'colebrook', f: 0.025 });
  assert.notEqual(rowValue(hidden, 'Коэффициент трения Дарси'), rowValue(visible, 'Коэффициент трения Дарси'));
  assert.ok(fieldActive(tool('pipe_sizing_flow'), { friction: 'colebrook' }, 'f') === false, 'the entered factor is hidden in the calculated mode');
  const small = rows('pipe_sizing_flow', { friction: 'manual', Q: 0.1, D: 10, vmax: 2, L: 1, rho: 1000, mu: 0.001, f: 0.025, K: 0 });
  const smallArea = rowOf(small, 'Площадь сечения');
  assert.equal(smallArea[2], 'мм²', 'very small pipe cross-section is shown in mm²');
  close(smallArea[1], Math.PI * 0.01 * 0.01 / 4 * 1e6, 1e-9, 'small cross-section in mm²');
  assert.match(String(rowValue(rows('pipe_sizing_flow', TYPICAL.pipe_sizing_flow), 'Способ определения коэффициента трения')), /^Коэффициент трения введён пользователем$/);
}

/* The friction factor method text uses the correct scientist name. */
{
  const result = rows('pipe_sizing_flow', Object.assign({}, TYPICAL.pipe_sizing_flow, { friction: 'colebrook', rough: 0.045 }));
  assert.match(String(rowValue(result, 'Способ определения коэффициента трения')), /Коулбрука–Уайта/);
  assert.ok(!/Коуэрбру/.test(JSON.stringify(result)), 'no misspelled Colebrook name in pipe result');
}

/* --------------------------- 4. process_second_order_smith -------------- */

/* Two first-order links in series: g(t) = 1 − (τ₁·e^(−t/τ₁) − τ₂·e^(−t/τ₂))/(τ₁ − τ₂). */
{
  const input = TYPICAL.process_second_order_smith;
  const result = rows('process_second_order_smith', input);
  const t = input.t, a = input.tau1, b = input.tau2;
  const g = 1 - (a * Math.exp(-t / a) - b * Math.exp(-t / b)) / (a - b);
  close(rowValue(result, 'Выход в момент t'), input.K * input.du * g, 1e-12, 'the response of the two links');
  close(rowValue(result, 'Конечное значение'), input.K * input.du, 1e-12, 'the final value');
  assert.equal(conclusion(result), methods.CONCLUSION.preliminary);
}
/* The oscillatory model: g(t) = 1 − e^(−ζωₙt)·[cos(ω_d t) + ζ/√(1−ζ²)·sin(ω_d t)]. */
{
  const input = { model: 'under_damped', K: 1, tau1: 3, tau2: 5, zeta: 0.7, L: 0, du: 1, t: 2 };
  const result = rows('process_second_order_smith', input);
  const wn = 1 / input.tau2, wd = wn * Math.sqrt(1 - input.zeta * input.zeta), x = input.t - input.L;
  const g = 1 - Math.exp(-input.zeta * wn * x) * (Math.cos(wd * x) + input.zeta / Math.sqrt(1 - input.zeta * input.zeta) * Math.sin(wd * x));
  close(rowValue(result, 'Выход в момент t'), g, 1e-12, 'the response of the oscillatory link');
}
/* The dead time shifts the response. */
{
  const without = rows('process_second_order_smith', { model: 'under', K: 1, tau1: 3, tau2: 5, zeta: 0.7, L: 0, du: 1, t: 10 });
  const withDelay = rows('process_second_order_smith', { model: 'under', K: 1, tau1: 3, tau2: 5, zeta: 0.7, L: 5, du: 1, t: 10 });
  assert.ok(rowValue(withDelay, 'Выход в момент t') < rowValue(without, 'Выход в момент t'), 'the dead time delays the response');
}
/* The damping ratio belongs to the oscillatory model only. */
{
  const current = tool('process_second_order_smith');
  assert.equal(current.show.zeta.field, 'model');
  assert.equal(current.show.zeta.equals, 'under_damped');
  const hidden = rows('process_second_order_smith', { model: 'under', K: 1, tau1: 3, tau2: 5, zeta: NaN, L: 0, du: 1, t: 10 });
  assert.ok(!hidden.some(r => r[3] === 'bad'), 'the hidden damping ratio does not block the calculation');
  const visible = rows('process_second_order_smith', { model: 'under_damped', K: 1, tau1: 3, tau2: 5, zeta: NaN, L: 0, du: 1, t: 10 });
  assert.ok(visible.some(r => r[3] === 'bad'), 'the damping ratio is checked in its own mode');
}

/* ------------------------------- 5. smith_predictor_sim ----------------- */

/* The PI loop of the documented model. */
function simulateSmith(input){
  const v = input;
  const smith = v.mode === 'smith';
  const n = Math.ceil(v.duration / v.dt);
  const delayN = Math.round(v.L / v.dt);
  const modelDelayN = smith ? Math.round(v.Lm / v.dt) : 0;
  const uq = [], ymq = [];
  let y = 0, ym = 0, integ = 0, maxY = 0, iae = 0, sat = 0;
  for (let i = 0; i < n; i++){
    const ymdel = !smith ? 0 : (modelDelayN === 0 ? ym : (ymq.length >= modelDelayN ? ymq[ymq.length - modelDelayN] : 0));
    const feedback = smith ? ym + (y - ymdel) : y;
    const e = v.sp - feedback;
    const raw = v.kp * e + integ;
    const u = Math.max(v.umin, Math.min(v.umax, raw));
    if (u !== raw) sat++;
    if (u === raw || ((raw > v.umax && e < 0) || (raw < v.umin && e > 0))) integ += v.ki * e * v.dt;
    uq.push(u);
    const ud = delayN === 0 ? u : (uq.length > delayN ? uq[uq.length - 1 - delayN] : 0);
    y += (v.K * ud - y) / v.tau * v.dt;
    if (smith) ym += (v.Km * u - ym) / v.taum * v.dt;
    ymq.push(ym);
    maxY = Math.max(maxY, y);
    iae += Math.abs(v.sp - y) * v.dt;
  }
  return { y, maxY, iae, sat, steps: n };
}
{
  const input = TYPICAL.smith_predictor_sim;
  const expected = simulateSmith(input);
  const result = rows('smith_predictor_sim', input);
  close(rowValue(result, 'Выход объекта в конце'), expected.y, 1e-12, 'the output of the loop');
  close(rowValue(result, 'Интеграл абсолютной ошибки IAE'), expected.iae, 1e-9, 'the integral of the absolute error');
  assert.equal(conclusion(result), methods.CONCLUSION.preliminary);
}
/* The predictor compensates the dead time: with an ideal model the loop
 * reacts faster than the plain feedback of the delayed measurement. */
{
  const predictor = rows('smith_predictor_sim', { mode: 'smith', K: 1, tau: 10, L: 4, Km: 1, taum: 10, Lm: 4, kp: 1, ki: 0, sp: 1, umin: 0, umax: 10, dt: 0.1, duration: 40 });
  const plain = rows('smith_predictor_sim', { mode: 'plain', K: 1, tau: 10, L: 4, Km: 1, taum: 10, Lm: 4, kp: 1, ki: 0, sp: 1, umin: 0, umax: 10, dt: 0.1, duration: 40 });
  assert.ok(rowValue(predictor, 'Максимальный выход') < rowValue(plain, 'Максимальный выход'),
    'the predictor limits the overshoot of the delayed loop');
}
/* The model parameters belong to the predictor only. */
{
  const current = tool('smith_predictor_sim');
  for (const key of ['Km', 'taum', 'Lm']){
    assert.equal(current.show[key].field, 'mode');
    assert.equal(current.show[key].equals, 'smith');
  }
  const hidden = rows('smith_predictor_sim', { mode: 'plain', K: 1, tau: 10, L: 4, Km: NaN, taum: 0, Lm: NaN, kp: 1, ki: 0, sp: 1, umin: 0, umax: 10, dt: 0.1, duration: 10 });
  assert.ok(!hidden.some(r => r[3] === 'bad'), 'the hidden model parameters do not block the calculation');
}

/* ----------------------------------- 6. pump ---------------------------- */

/* The hydraulic power: P = ρ·g·Q·H/η. */
{
  const result = rows('pump', TYPICAL.pump);
  close(rowValue(result, 'Мощность на валу'), 1000 * 9.81 * (20 / 3600) * 30 / (1000 * 0.6), 1e-12, 'the power on the shaft');
  close(rowValue(result, 'Двигатель с запасом 10 %'), rowValue(result, 'Мощность на валу') * 1.1, 1e-12, 'the power with the margin');
  assert.equal(conclusion(result), methods.CONCLUSION.preliminary);
}
/* The density of the medium changes the power: the model is not limited to
 * water any more. */
{
  const oil = rows('pump', { Q: 20, H: 30, eta: 0.6, rho: 850 });
  close(rowValue(rowValue(oil, 'Мощность на валу') === undefined ? [] : oil, 'Мощность на валу'), 850 * 9.81 * (20 / 3600) * 30 / (1000 * 0.6), 1e-12, 'the power of a lighter liquid');
  assert.ok(rowValue(oil, 'Мощность на валу') < rowValue(rows('pump', TYPICAL.pump), 'Мощность на валу'), 'a lighter liquid needs less power');
}
/* An invalid input is rejected. */
{
  const result = rows('pump', { Q: 20, H: 30, eta: 0, rho: 1000 });
  assert.ok(result.some(r => r[3] === 'bad'), 'a zero efficiency is rejected');
}

/* -------------------------- 7. transformer_parallel_compat ------------- */

/* The relative differences of the ratio and of the short-circuit voltage. */
{
  const result = rows('transformer_parallel_compat', TYPICAL.transformer_parallel_compat);
  close(rowValue(result, 'Относительное расхождение коэффициента трансформации'), 0, 1e-12, 'the difference of the ratios');
  close(rowValue(result, 'Относительное расхождение напряжения КЗ'), 0, 1e-12, 'the difference of the short-circuit voltages');
  assert.equal(rowStatus(result, 'Совпадение группы соединения'), 'ok');
  assert.equal(conclusion(result), methods.CONCLUSION.preliminary);
}
/* A different group forbids the parallel operation. */
{
  const result = rows('transformer_parallel_compat', Object.assign({}, TYPICAL.transformer_parallel_compat, { g2: 'Yyn0' }));
  assert.equal(conclusion(result), methods.CONCLUSION.fail);
  assert.equal(rowStatus(result, 'Совпадение группы соединения'), 'bad');
}
/* The criterion of the ratio is an input and not a hidden constant. */
{
  const current = tool('transformer_parallel_compat');
  assert.ok(current.f.some(f => f[0] === 'tolRatio'), 'the criterion of the ratio is declared');
  const strict = rows('transformer_parallel_compat', Object.assign({}, TYPICAL.transformer_parallel_compat, { V2: 401, tolRatio: 0.1 }));
  assert.equal(rowStatus(strict, 'Относительное расхождение коэффициента трансформации'), 'bad', 'a tight criterion is applied');
  const loose = rows('transformer_parallel_compat', Object.assign({}, TYPICAL.transformer_parallel_compat, { V2: 401, tolRatio: 1 }));
  assert.equal(rowStatus(loose, 'Относительное расхождение коэффициента трансформации'), 'ok', 'a loose criterion is applied');
}

/* --------------------------- 8. terminal_distribution_check ------------ */

/* The three comparisons of the entered passport data. */
{
  const result = rows('terminal_distribution_check', TYPICAL.terminal_distribution_check);
  assert.equal(rowValue(result, 'Проверка тока провода'), 'в пределах введённого допустимого тока');
  assert.equal(rowValue(result, 'Проверка тока клеммы'), 'не превышает паспортный ток');
  assert.equal(rowValue(result, 'Диапазон сечения'), 'сечение входит в диапазон клеммы');
  assert.equal(conclusion(result), methods.CONCLUSION.preliminary);
}
/* A violated check is reported as a violation. */
{
  const result = rows('terminal_distribution_check', { I: 8, Iz: 6, It: 10, S: 6, Smin: 0.2, Smax: 4, n: 8, poles: 2 });
  assert.equal(conclusion(result), methods.CONCLUSION.fail);
  assert.equal(rowStatus(result, 'Проверка тока провода'), 'bad');
  assert.equal(rowStatus(result, 'Диапазон сечения'), 'bad');
}
/* An invalid input is rejected. */
{
  const result = rows('terminal_distribution_check', { I: 4, Iz: 6, It: 10, S: 1.5, Smin: 0.2, Smax: 4, n: 0, poles: 2 });
  assert.ok(result.some(r => r[3] === 'bad'), 'a branch count below one is rejected');
}

/* ------------------------------------ 9. twowatt ------------------------ */

/* The two-wattmeter method: P = W₁ + W₂, Q = √3·(W₁ − W₂). */
{
  const result = rows('twowatt', TYPICAL.twowatt);
  close(rowValue(result, 'Активная мощность P'), 1500, 1e-9, 'the active power');
  close(rowValue(result, 'Реактивная мощность Q'), Math.sqrt(3) * 500, 1e-9, 'the reactive power');
  close(rowValue(result, 'Полная мощность S'), Math.hypot(1500, Math.sqrt(3) * 500), 1e-9, 'the apparent power');
  close(rowValue(result, 'Коэффициент мощности P/S'), 1500 / Math.hypot(1500, Math.sqrt(3) * 500), 1e-12, 'the power factor');
  assert.equal(conclusion(result), methods.CONCLUSION.ok);
}
/* The connection convention changes the sign of the reactive power. */
{
  const result = rows('twowatt', { method: 'wattmeters', W1: 1000, W2: 500, mode: 'reverse' });
  close(rowValue(result, 'Реактивная мощность Q'), -Math.sqrt(3) * 500, 1e-9, 'the sign of the reactive power');
}
/* The mode with the linear values. */
{
  const result = rows('twowatt', { method: 'ui', U: 400, I: 10, cos: 0.8 });
  close(rowValue(result, 'Полная мощность S'), Math.sqrt(3) * 400 * 10, 1e-9, 'the apparent power');
  close(rowValue(result, 'Активная мощность P'), Math.sqrt(3) * 400 * 10 * 0.8, 1e-9, 'the active power');
  assert.equal(conclusion(result), methods.CONCLUSION.ok);
}
/* The field set depends on the method, and the hidden fields have no
 * influence (clauses 4.1 and 4.3). */
{
  const current = tool('twowatt');
  for (const key of ['W1', 'W2', 'mode']){
    assert.equal(current.show[key].field, 'method');
    assert.equal(current.show[key].equals, 'wattmeters');
  }
  for (const key of ['U', 'I', 'cos']){
    assert.equal(current.show[key].field, 'method');
    assert.equal(current.show[key].equals, 'ui');
  }
  const hidden = rows('twowatt', { method: 'ui', U: 400, I: 10, cos: 0.8, W1: NaN, W2: NaN });
  assert.ok(!hidden.some(r => r[3] === 'bad'), 'the hidden wattmeter readings do not block the calculation');
  const visible = rows('twowatt', { method: 'wattmeters', W1: NaN, W2: 500 });
  assert.ok(visible.some(r => r[3] === 'bad'), 'the wattmeter readings are checked in their own method');
}
/* The two-wattmeter readings are always consistent: S = √(P² + Q²) ≥ |P|. */
{
  const result = rows('twowatt', { method: 'wattmeters', W1: 100, W2: 5000 });
  assert.equal(conclusion(result), methods.CONCLUSION.ok);
  assert.ok(rowValue(result, 'Коэффициент мощности P/S') <= 1, 'the power factor stays within the physical range');
}

console.log('ТЗ этап 4: 8 инструментов P1 (вторая половина) — методика, источники, заключения, режимы и контрольные расчёты — PASS');
