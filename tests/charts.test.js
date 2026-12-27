'use strict';
/* Графики кабельного кластера и расширенный рендерер SVG:
 * пороговые линии, зоны, подписи текущей точки, лог-оси и примечание. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const store = new Map();
global.localStorage = {getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k)};
global.window = global;
for (const f of ['iec-ampacity-db.js', 'iec-installation-catalog.js', 'pue-normative-data.js', 'normative-extra-data.js', 'protection-devices-data.js']) {
  try { require('../src/' + f); } catch (_) {}
}
const core = require('../src/core.js');
require('../src/core2.js');
require('../src/normative.js');
const N = global.EANormative;

const byId = id => core.T.find(tool => tool.id === id);
const row = (rows, re) => (rows || []).find(item => re.test(String(item[0] || '')));
const rowNumber = (rows, re) => {
  const hit = row(rows, re);
  const value = hit ? Number(String(hit[1]).replace(',', '.')) : NaN;
  return Number.isFinite(value) ? value : null;
};
const finiteDeep = (value, pathName = 'chart') => {
  if (typeof value === 'number') assert.ok(Number.isFinite(value), pathName + ' is finite');
  else if (Array.isArray(value)) value.forEach((item, i) => finiteDeep(item, pathName + '[' + i + ']'));
  else if (value && typeof value === 'object') Object.entries(value).forEach(([k, v]) => finiteDeep(v, pathName + '.' + k));
};
const currentOf = chart => chart.series.flatMap(s => s.points || []).find(p => p.current);

const ids = ['cablebydrop', 'cablebywire', 'cablebybreaker', 'cablemulti', 'cable_sizing_full'];
for (const profile of ['pue', 'iec']) {
  N.save({profile, mode: 'database', revision: '', ampacityCsv: '', criteriaCsv: '', maxVoltageDrop: '', tripMultiplier: '', region: '', notes: ''});
  for (const id of ids) {
    const tool = byId(id);
    assert.equal(typeof tool.chart, 'function', id + ': has chart');
    const values = core.vals(tool);
    const rows = tool.fn(values);
    const chart = tool.chart(values);
    assert.ok(chart && Array.isArray(chart.series) && chart.series.length > 0, profile + ' ' + id + ': chart has series');
    finiteDeep(chart, profile + ' ' + id);
    assert.ok(chart.series.every(s => Array.isArray(s.points) && s.points.length >= 2), id + ': series have points');
    assert.ok(currentOf(chart), id + ': current point is marked');
    assert.ok(Array.isArray(chart.refs) && chart.refs.some(r => r.type === 'hline'), id + ': limit line exists');
    assert.equal(chart.trend, false, id + ': raw curve is not obscured by regression trend');
  }
}

N.save({profile: 'pue', mode: 'database', revision: '', ampacityCsv: '', criteriaCsv: '', maxVoltageDrop: '', tripMultiplier: '', region: '', notes: ''});

/* Every chart with a marked current point carries a readable label for it. */
for (const id of ['pid_closed_loop_sim', 'smith_predictor_sim', 'calibration_curve_points', 'ntc', 'lvlvol', 'loop_voltage_budget', 'process_second_order_smith', 'rtd', 'tc', 'cablebydrop', 'cablebywire', 'cablebybreaker', 'cablemulti', 'cable_sizing_full', 'cable_protect', 'cablethermal', 'battery_runtime', 'asu_dc_ups_select', 'emergency_lighting']) {
  const tool = byId(id);
  assert.equal(typeof tool.chart, 'function', id + ': has chart');
  const chart = tool.chart(core.vals(tool));
  const marks = chart.series.flatMap(s => (s.current ? [s.current] : []).concat((s.points || []).filter(p => p.current)));
  assert.ok(marks.length > 0, id + ': current point is marked');
  assert.ok(marks.every(p => p.label && String(p.label).trim()), id + ': marked point has a label');
}

{
  const tool = byId('cablebydrop'), values = core.vals(tool), rows = tool.fn(values), chart = tool.chart(values);
  const du = rowNumber(rows, /^Падение напряжения при (?!20)/), maxL = rowNumber(rows, /^Максимальная длина по заданному падению/);
  assert.ok(Math.abs(currentOf(chart).y - du) < 1e-9, 'cablebydrop current point matches calculation');
  assert.ok(chart.series.length === 2 && /20 °C/.test(chart.series[1].name), 'cablebydrop shows hot and 20 °C curves');
  assert.equal(chart.refs.find(r => r.type === 'hline').value, 3);
  assert.ok(Math.abs(chart.refs.find(r => r.type === 'vline').value - maxL) < 1e-9, 'cablebydrop marks maximum length');
  const bad = tool.chart({...values, U: 0});
  assert.deepEqual(bad.series, [], 'invalid cablebydrop input does not build a chart');
}

{
  const tool = byId('cablebywire'), values = core.vals(tool), rows = tool.fn(values), chart = tool.chart(values);
  const du = rowNumber(rows, /^Падение напряжения при Iдоп/), maxL = rowNumber(rows, /^Максимальная длина по заданному падению/);
  assert.ok(Math.abs(currentOf(chart).y - du) < 1e-9, 'cablebywire current point matches calculation');
  assert.ok(Math.abs(chart.refs.find(r => r.type === 'vline').value - maxL) < 1e-9, 'cablebywire marks maximum length');
  assert.ok(/Iдоп =/.test(chart.series[0].name), 'cablebywire series names the allowable current');
  assert.deepEqual(tool.chart({...values, S: 0}).series, [], 'invalid cablebywire input does not build a chart');
}

{
  const tool = byId('cablebybreaker'), values = core.vals(tool), rows = tool.fn(values), chart = tool.chart(values);
  const chosen = rowNumber(rows, /^Предварительное сечение/), du = rowNumber(rows, /^Падение напряжения при (?!20)/);
  const current = currentOf(chart);
  assert.equal(current.x, chosen, 'cablebybreaker marks the selected section');
  assert.ok(Math.abs(current.y - du) < 1e-9, 'cablebybreaker current ΔU matches calculation');
  const xs = chart.series[0].points.map(p => p.x);
  assert.equal(new Set(xs).size, xs.length, 'section chart has one point per section');
  assert.ok(xs.includes(2.5) && xs.includes(chosen), 'section chart covers standard sections and the selected one');
  assert.ok(chart.series[0].points.some(p => p.x === 2.5 && p.y > du), 'smaller section has higher ΔU');
}

{
  const tool = byId('cablemulti'), values = core.vals(tool), rows = tool.fn(values), chart = tool.chart(values);
  const chosen = rowNumber(rows, /^Минимальное найденное сечение/), du = rowNumber(rows, /^Падение напряжения при (?!20)/);
  const current = currentOf(chart);
  assert.equal(current.x, chosen, 'cablemulti marks the selected section');
  assert.ok(Math.abs(current.y - du) < 1e-9, 'cablemulti current ΔU matches calculation');
  assert.equal(chart.refs.find(r => r.type === 'hline').value, values.drop);
}

{
  const tool = byId('cable_sizing_full'), values = core.vals(tool), rows = tool.fn(values), chart = tool.chart(values);
  const chosen = rowNumber(rows, /^Минимальное сечение по расчёту/), du = rowNumber(rows, /^Расчётное падение напряжения/);
  const current = currentOf(chart);
  assert.equal(current.x, chosen, 'cable_sizing_full marks the selected section');
  assert.ok(Math.abs(current.y - du) < 1e-9, 'cable_sizing_full current ΔU matches calculation');
  assert.equal(chart.refs.find(r => r.type === 'hline').value, values.du);
}

/* Time-current checks: cable protection and cable thermal withstand. */
{
  const tool = byId('cable_protect'), values = core.vals(tool, { Iz: 55 }), rows = tool.fn(values), chart = tool.chart(values);
  assert.equal(chart.xScale, 'log');
  assert.equal(chart.yScale, 'log');
  finiteDeep(chart, 'cable_protect');
  assert.equal(chart.series.length, 2, 'cable_protect has thermal limit curve and operating point');
  const point = currentOf(chart);
  assert.equal(point.x, values.Ik);
  assert.equal(point.y, values.t);
  const allowedAtIk = Math.pow(values.k * values.S / values.Ik, 2);
  const limitRow = chart.series[0].points[chart.series[0].points.length - 1];
  assert.ok(Math.abs(limitRow.y - allowedAtIk) / allowedAtIk < 20, 'thermal curve follows (k*S/I)^2 near Ik');
  assert.ok(chart.refs.some(r => r.type === 'vline' && r.value === values.In), 'In threshold is marked');
  assert.ok(chart.refs.some(r => r.type === 'vline' && r.value === values.Iz), 'Iz threshold is marked');
  assert.ok(chart.refs.some(r => r.type === 'hline' && r.value === values.t), 'operating time is marked');
  assert.match(chart.note, /Точная время-токовая характеристика аппарата не строится/);
  assert.deepEqual(tool.chart({...values, Ik: 0}).series, [], 'cable_protect chart needs positive Ik');

  const thermal = byId('cablethermal'), tValues = core.vals(thermal), tChart = thermal.chart(tValues);
  finiteDeep(tChart, 'cablethermal');
  assert.equal(tChart.xScale, 'log');
  assert.equal(currentOf(tChart).x, tValues.Ik * 1000);
  assert.equal(currentOf(tChart).y, tValues.t);
  assert.ok(tChart.series[0].points.length > 10);
  assert.match(tChart.note, /I²t ≤ \(ε·K·S\)²/);
  assert.deepEqual(thermal.chart({...tValues, epsilon: 0.5}).series, [], 'cablethermal rejects epsilon < 1');
}

/* Battery runtime and required capacity charts (linear energy model). */
{
  const runtime = byId('battery_runtime'), rValues = core.vals(runtime), rRows = runtime.fn(rValues), rChart = runtime.chart(rValues);
  finiteDeep(rChart, 'battery_runtime');
  const expectedHours = rowNumber(rRows, /^Оценка времени работы/);
  assert.ok(Math.abs(currentOf(rChart).y - expectedHours) < 1e-9, 'battery_runtime point matches the calculation');
  assert.equal(currentOf(rChart).x, rValues.P);
  assert.match(rChart.note, /Не учитывает кривую разряда/);
  assert.deepEqual(runtime.chart({...rValues, Ah: 0}).series, [], 'invalid battery capacity does not build a chart');

  const ups = byId('asu_dc_ups_select'), uValues = core.vals(ups), uRows = ups.fn(uValues), uChart = ups.chart(uValues);
  finiteDeep(uChart, 'asu_dc_ups_select');
  assert.ok(Math.abs(currentOf(uChart).y - rowNumber(uRows, /^Требуемая ёмкость при заданном напряжении/)) < 1e-9);
  assert.equal(currentOf(uChart).x, uValues.time);
  assert.deepEqual(ups.chart({...uValues, I: 0}).series, [], 'zero load current does not build a capacity curve');

  const light = byId('emergency_lighting'), lValues = core.vals(light), lRows = light.fn(lValues), lChart = light.chart(lValues);
  finiteDeep(lChart, 'emergency_lighting');
  assert.ok(Math.abs(currentOf(lChart).y - rowNumber(lRows, /^Расчётная ёмкость батареи/)) < 1e-9);
  assert.equal(currentOf(lChart).x, lValues.t);
  assert.match(lChart.note, /не учитывает пусковые токи драйверов/);
  assert.deepEqual(light.chart({...lValues, n: 0}).series, [], 'invalid lamp count does not build a chart');
}

/* Renderer: use the real function from ui.js without executing the whole UI. */
const ui = fs.readFileSync(path.join(__dirname, '../src/ui.js'), 'utf8');
const start = ui.indexOf('function toolChartSvg(chart){');
const end = ui.indexOf('function inputGuidance(', start);
assert.ok(start >= 0 && end > start, 'toolChartSvg found in ui.js');
const html = fs.readFileSync(path.join(__dirname, '../src/index.html'), 'utf8');
assert.match(html, /\.tool-chart\{margin-top:14px;border:1px solid var\(--bd\)/, 'chart container is styled');
assert.match(html, /\.tool-chart svg\{display:block;width:100%;height:auto;max-width:760px/, 'chart SVG scales responsively');
assert.match(html, /\.tool-chart \.chart-point-label\{paint-order:stroke;stroke:var\(--sf,#fff\);stroke-width:3\.4px/, 'chart point labels have a background halo');
assert.match(ui, /Array\.isArray\(chart\.refs\)/, 'renderer reads threshold lines');
assert.match(ui, /Array\.isArray\(chart\.zones\)/, 'renderer reads plot zones');
assert.match(ui, /chart\.xScale/, 'renderer supports logarithmic axes and explicit scale configuration');
assert.match(ui, /chart-note/, 'renderer supports a chart note');
assert.match(ui, /plotTop\+12\+\(ri%4\)\*12/, 'vertical threshold labels are staggered to avoid overlap');

const sandbox = {
  normEsc: value => String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
  fm: (value, digits = 2) => typeof value === 'number' && Number.isFinite(value)
    ? value.toLocaleString('ru-RU', {maximumFractionDigits: digits})
    : String(value)
};
vm.createContext(sandbox);
vm.runInContext(ui.slice(start, end) + '\nthis.renderChart = toolChartSvg;', sandbox, {filename: 'tool-chart-svg.js'});

const sample = sandbox.renderChart({
  title: 'Падение напряжения от длины линии',
  xLabel: 'Длина линии, м',
  yLabel: 'ΔU, %',
  xMin: 0,
  yMin: 0,
  trend: false,
  note: 'Кривая построена по той же модели, что и расчёт.',
  series: [
    {name: 'ΔU при 70 °C', points: [{x: 0, y: 0}, {x: 30, y: 3.27}, {x: 44, y: 4.8, current: true, label: '30 м: 3,27 %'}]},
    {name: 'ΔU при 20 °C', points: [{x: 0, y: 0}, {x: 44, y: 4.0}]}
  ],
  refs: [
    {type: 'hline', value: 3, label: 'Предел 3 %', tone: 'warn'},
    {type: 'vline', value: 27.5, label: 'Lмакс 27,5 м', tone: 'ok'}
  ],
  zones: [{from: 3, to: 6, axis: 'y', tone: 'bad', label: 'Выше предела', include: true}]
});
assert.match(sample, /<div class="tool-chart"><svg /);
assert.match(sample, /Падение напряжения от длины линии/);
assert.match(sample, /Предел 3 %/);
assert.match(sample, /Lмакс 27,5 м/);
assert.match(sample, /Выше предела/);
assert.match(sample, /30 м: 3,27 %/);
assert.match(sample, /<text [^>]*fill="#2f7de1"[^>]*class="chart-point-label"[^>]*style="paint-order:stroke;stroke:var\(--sf,#fff\);stroke-width:3\.4px;stroke-linejoin:round">30 м: 3,27 %<\/text>/, 'current point label has a background halo and does not inherit the series stroke');
assert.match(sample, /class="chart-note"/);

{
  const seriesCurrent = sandbox.renderChart({
    title: 'ПИД',
    xLabel: 'Время, с',
    yLabel: 'Выход, ед.',
    trend: false,
    series: [{name: 'Выход', points: [{x: 0, y: 0}, {x: 10, y: 1}], current: {x: 10, y: 1, label: 't = 10 с: y = 1'}}]
  });
  assert.match(seriesCurrent, /<circle [^>]*r="6"[^>]*stroke="#2f7de1"/, 'series-level current point gets a marker ring');
  assert.match(seriesCurrent, /<text [^>]*fill="#2f7de1"[^>]*style="paint-order:stroke[^>]*>t = 10 с: y = 1<\/text>/, 'series-level current point gets a visible label');

  const autoLabel = sandbox.renderChart({
    title: 'Автоподпись',
    xLabel: 'X',
    yLabel: 'Y',
    xMin: 0,
    xMax: 10,
    yMin: 0,
    yMax: 10,
    trend: false,
    series: [{name: 'Линия', points: [{x: 0, y: 0}, {x: 5, y: 2, current: true}, {x: 10, y: 10}]}]
  });
  assert.match(autoLabel, /<text [^>]*style="paint-order:stroke[^>]*>5: 2<\/text>/, 'marked point without explicit label gets a coordinate label');

  const multiLabels = sandbox.renderChart({
    title: 'Несколько меток',
    xLabel: 'X',
    yLabel: 'Y',
    xMin: 0,
    xMax: 10,
    yMin: 0,
    yMax: 10,
    trend: false,
    series: [{name: 'Точки', points: [{x: 2, y: 2, label: 'A'}, {x: 2.2, y: 2.1, label: 'B'}, {x: 8, y: 8, current: true, label: 'C'}]}]
  });
  for (const label of ['A', 'B', 'C']) assert.match(multiLabels, new RegExp('>' + label + '<\\/text>'), 'explicit point label ' + label + ' is rendered');
  const labelPositions = [...multiLabels.matchAll(/<text x="([^"]+)" y="([^"]+)"[^>]*>(A|B)<\/text>/g)].map(m => m[1] + ',' + m[2]);
  assert.equal(new Set(labelPositions).size, labelPositions.length, 'overlapping labels are placed at different positions');

  const lineAvoid = sandbox.renderChart({
    title: 'Метка не на линии',
    xLabel: 'X',
    yLabel: 'Y',
    xMin: 0,
    xMax: 10,
    yMin: 0,
    yMax: 10,
    trend: false,
    series: [{name: 'Линия', points: [{x: 0, y: 0}, {x: 10, y: 10}], current: {x: 5, y: 5, label: 'Точка на линии'}}]
  });
  const marker = lineAvoid.match(/<circle cx="([^"]+)" cy="([^"]+)" r="6"/);
  const placed = lineAvoid.match(/<text x="([^"]+)" y="([^"]+)"[^>]*class="chart-point-label"[^>]*>Точка на линии<\/text>/);
  assert.ok(marker && placed, 'line avoidance chart renders marker and label');
  assert.ok(Number(placed[2]) > Number(marker[2]), 'label is moved off the rising curve');
}
assert.ok(!/NaN|undefined/.test(sample), 'rendered SVG contains no NaN or undefined');
assert.match(sample, /<rect [^>]*fill="#d0342c"/, 'zone is rendered as a coloured band');

const logChart = sandbox.renderChart({
  title: 'Время-токовая характеристика',
  xLabel: 'Ток, А',
  yLabel: 'Время, с',
  xScale: 'log',
  yScale: 'log',
  series: [{name: 'Кривая', points: [{x: 10, y: 100}, {x: 100, y: 1}, {x: 1000, y: 0.01}]}],
  refs: [{type: 'vline', value: 100, label: '100 А', tone: 'bad'}]
});
assert.match(logChart, /<svg /);
assert.ok(!/NaN|undefined/.test(logChart), 'log chart contains no invalid coordinates');
assert.match(logChart, /100 А/);

assert.equal(sandbox.renderChart({title: 'Пусто', series: []}), '', 'empty chart is not rendered');
assert.equal(sandbox.renderChart({title: 'Ошибка', series: [{name: 'x', points: [{x: NaN, y: 1}]}]}), '', 'non-finite points are ignored');

console.log('Графики кабельного кластера и расширенный SVG-рендерер — PASS');
