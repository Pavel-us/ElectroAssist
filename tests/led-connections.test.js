const assert = require('node:assert/strict');
const core = require('../src/core.js');
require('../src/core2.js');

const T = core.T;
const tool = T.find(t => t.id === 'led');
assert.ok(tool, 'LED resistor calculator exists');
const run = overrides => tool.fn({ ...core.vals(tool), ...overrides });
const row = (rows, label) => {
  const found = rows.find(r => r[0] === label);
  assert.ok(found, `row "${label}" exists`);
  return found;
};
const close = (actual, expected, tolerance, message) => {
  assert.ok(Number.isFinite(actual) && Math.abs(actual - expected) <= tolerance,
    `${message}: expected ${expected}, got ${actual}`);
};

/* One LED keeps the historical behaviour. */
{
  const rows = run({});
  close(row(rows, 'Резистор')[1], 150, 1e-9, 'single LED resistor is (5−2)/0.02');
  close(row(rows, 'Ближайший номинал E24')[1], 150, 1e-9, '150 Ω already belongs to E24');
  close(row(rows, 'Фактический ток одного LED при E24')[1], 20, 1e-9, 'E24 value keeps the rated current');
  close(row(rows, 'Мощность резистора (расчётная)')[1], 0.06, 1e-12, 'single LED resistor power');
  close(row(rows, 'Рекомендуемая мощность с запасом ×2')[1], 0.12, 1e-12, 'power margin is applied');
  close(row(rows, 'Ближайший стандартный номинал мощности')[1], 0.125, 1e-12, '0.125 W is the next standard rating');
  assert.equal(row(rows, 'Всего светодиодов')[1], 1, 'single mode has one LED');
  assert.equal(row(rows, 'Количество резисторов')[1], 1, 'single mode has one resistor');
  assert.equal(row(rows, 'Схема соединения')[1], 'Один светодиод', 'single mode is named in the result');
}

/* Series connection sums LED forward voltage. */
{
  const rows = run({ mode: 'series', n: 3, U: 12 });
  close(row(rows, 'Резистор')[1], 300, 1e-9, 'three LEDs in series: (12−3·2)/0.02');
  close(row(rows, 'Напряжение на светодиодной цепочке')[1], 6, 1e-9, 'series voltage is N·Uled');
  assert.equal(row(rows, 'Всего светодиодов')[1], 3, 'series mode counts all LEDs');
  assert.equal(row(rows, 'Светодиодов в ветке')[1], 3, 'series mode has three LEDs in the branch');
  assert.equal(row(rows, 'Параллельных веток')[1], 1, 'series mode has one branch');
  assert.equal(row(rows, 'Количество резисторов')[1], 1, 'series mode uses one resistor');
  close(row(rows, 'Общий ток нагрузки')[1], 20, 1e-9, 'series current equals the LED current');
  assert.match(row(rows, 'Схема соединения')[1], /LED в цепочке — 3/, 'series topology is described');
}

/* The chain voltage must stay below the supply voltage. */
{
  const rows = run({ mode: 'series', n: 3 });
  assert.equal(rows[0][0], 'Ошибка ввода', 'series chain above the supply is rejected');
  assert.match(rows[0][1], /больше напряжения светодиодной цепочки/, 'error explains the chain voltage');
}

/* Parallel branches with an individual resistor per branch. */
{
  const rows = run({ mode: 'parallel', m: 3 });
  close(row(rows, 'Резистор')[1], 150, 1e-9, 'each parallel LED keeps its own 150 Ω resistor');
  assert.equal(row(rows, 'Всего светодиодов')[1], 3, 'three parallel LEDs are counted');
  assert.equal(row(rows, 'Параллельных веток')[1], 3, 'three branches are reported');
  assert.equal(row(rows, 'Количество резисторов')[1], 3, 'branch wiring uses one resistor per branch');
  close(row(rows, 'Общий ток нагрузки')[1], 60, 1e-9, 'parallel branch currents add up');
  close(row(rows, 'Суммарная мощность резисторов')[1], 0.18, 1e-12, 'three resistors dissipate 3×0.06 W');
  assert.ok(!rows.some(r => r[0] === 'Общий резистор'), 'branch wiring has no common-resistor warning');
}

/* A common resistor is supported but explicitly flagged. */
{
  const rows = run({ mode: 'parallel', m: 3, wiring: 'common' });
  close(row(rows, 'Резистор')[1], 50, 1e-9, 'common resistor carries the total current: 3/0.06');
  close(row(rows, 'Ближайший номинал E24')[1], 51, 1e-9, '50 Ω is rounded up to the E24 value 51 Ω');
  assert.equal(row(rows, 'Количество резисторов')[1], 1, 'common wiring uses one resistor');
  close(row(rows, 'Общий ток нагрузки')[1], 60, 1e-9, 'total current is still the sum of branches');
  assert.ok(row(rows, 'Общий резистор')[3] === 'warn', 'common resistor is flagged as a bad practice');
}

/* Series-parallel: N LEDs per branch and M branches. */
{
  const rows = run({ mode: 'series_parallel', n: 2, m: 3, U: 12 });
  close(row(rows, 'Резистор')[1], 400, 1e-9, 'series-parallel branch resistor: (12−2·2)/0.02');
  close(row(rows, 'Напряжение на светодиодной цепочке')[1], 4, 1e-9, 'two LEDs in series need 4 V');
  assert.equal(row(rows, 'Всего светодиодов')[1], 6, '2×3 topology contains six LEDs');
  assert.equal(row(rows, 'Светодиодов в ветке')[1], 2, 'two LEDs per branch');
  assert.equal(row(rows, 'Параллельных веток')[1], 3, 'three parallel branches');
  assert.equal(row(rows, 'Количество резисторов')[1], 3, 'one resistor per branch');
  close(row(rows, 'Общий ток нагрузки')[1], 60, 1e-9, 'total current is M·I');
  close(row(rows, 'Суммарная мощность резисторов')[1], 0.48, 1e-12, 'three branches dissipate 3×0.16 W');

  const commonRows = run({ mode: 'series_parallel', n: 2, m: 3, U: 12, wiring: 'common' });
  close(row(commonRows, 'Резистор')[1], 8 / 0.06, 1e-9, 'common resistor for three branches carries 60 mA');
  assert.equal(row(commonRows, 'Количество резисторов')[1], 1, 'common series-parallel uses one resistor');
  assert.ok(commonRows.some(r => r[0] === 'Общий резистор'), 'common series-parallel keeps the warning');
}

/* E24 rounding and the power margin are independent knobs. */
{
  const rows = run({ U: 5.06 });
  close(row(rows, 'Резистор')[1], 153, 1e-9, 'exact resistor is 153 Ω');
  close(row(rows, 'Ближайший номинал E24')[1], 160, 1e-9, 'E24 is rounded upwards to 160 Ω');
  close(row(rows, 'Фактический ток одного LED при E24')[1], 19.125, 1e-9, 'rounded E24 value lowers the current');
  assert.equal(row(rows, 'Фактический ток одного LED при E24')[3], 'ok', 'rounded current stays within 5 %');

  const margin = run({ km: 3 });
  close(row(margin, 'Рекомендуемая мощность с запасом ×3')[1], 0.18, 1e-12, 'margin multiplies the exact power');
  close(row(margin, 'Ближайший стандартный номинал мощности')[1], 0.25, 1e-12, '0.18 W requires a 0.25 W resistor');
}

/* Invalid inputs and hidden fields. */
{
  const invalid = [
    { mode: 'series', n: 0 },
    { mode: 'series', n: 1.5 },
    { mode: 'parallel', m: 0 },
    { mode: 'parallel', m: 101 },
    { mode: 'parallel', m: 2, wiring: 'unknown' },
    { km: 0 },
    { km: 11 },
    { I: 0 }
  ];
  for (const overrides of invalid) {
    assert.equal(run(overrides)[0][0], 'Ошибка ввода', `invalid input ${JSON.stringify(overrides)} is rejected`);
  }

  const baseline = run({});
  assert.deepEqual(run({ n: -5, m: 0, wiring: 'unknown' }), baseline,
    'hidden topology fields do not change the single-LED result');
}

/* Field visibility follows the selected topology. */
{
  const active = (key, mode) => {
    const spec = tool.show && tool.show[key];
    if (!spec) return true;
    const actual = String(mode ?? 'single');
    return spec.in ? spec.in.map(String).includes(actual) : true;
  };
  assert.ok(active('n', 'series') && active('n', 'series_parallel'), 'n is visible for series topologies');
  assert.ok(!active('n', 'single') && !active('n', 'parallel'), 'n is hidden for single and parallel topologies');
  assert.ok(active('m', 'parallel') && active('m', 'series_parallel'), 'm is visible for parallel topologies');
  assert.ok(!active('m', 'single') && !active('m', 'series'), 'm is hidden for single and series topologies');
  assert.ok(active('wiring', 'parallel') && active('wiring', 'series_parallel'), 'wiring is visible for branch topologies');
  assert.ok(!active('wiring', 'single') && !active('wiring', 'series'), 'wiring is hidden for one-path topologies');
}

/* The embedded SVG changes with the selected topology. */
{
  const single = tool.visual(core.vals(tool));
  assert.match(single, /<svg[^>]+role="img"/, 'single LED diagram is an accessible SVG');
  assert.match(single, /R = 150/, 'diagram shows the calculated resistor');
  assert.match(single, /один светодиод/i, 'diagram caption names the single-LED topology');

  const series = tool.visual({ ...core.vals(tool), mode: 'series', n: 3, U: 12 });
  assert.match(series, /n = 3/, 'series diagram shows the LED count');
  assert.match(series, /R = 300/, 'series diagram shows the branch resistor');
  for (const label of ['HL1', 'HL2', 'HL3']) assert.match(series, new RegExp(`>${label}<`), `series diagram numbers ${label}`);

  const parallel = tool.visual({ ...core.vals(tool), mode: 'parallel', m: 3 });
  assert.match(parallel, /m = 3/, 'parallel diagram shows the branch count');
  for (const label of ['R1', 'R2', 'R3', 'HL1', 'HL2', 'HL3']) {
    assert.match(parallel, new RegExp(`>${label}<`), `parallel diagram numbers ${label}`);
  }

  const seriesParallel = tool.visual({ ...core.vals(tool), mode: 'series_parallel', n: 2, m: 3, U: 12 });
  for (const label of ['HL1', 'HL2', 'HL3', 'HL4', 'HL5', 'HL6']) {
    assert.match(seriesParallel, new RegExp(`>${label}<`), `series-parallel diagram numbers ${label} in sequence`);
  }

  const common = tool.visual({ ...core.vals(tool), mode: 'parallel', m: 3, wiring: 'common' });
  assert.match(common, /Один общий резистор/, 'common-resistor diagram is labelled');

  const invalid = tool.visual({ ...core.vals(tool), mode: 'series', n: 3 });
  assert.match(invalid, /Схема подключения/, 'invalid topology still renders a diagram placeholder');
  assert.match(invalid, /больше напряжения светодиодной цепочки/, 'invalid diagram explains the problem');
}

console.log('LED resistor: single, series, parallel, series-parallel, E24, power margin and SVG diagrams — PASS');
