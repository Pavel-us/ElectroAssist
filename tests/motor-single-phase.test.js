'use strict';
/* Трёхфазный двигатель в однофазной сети: восемь конденсаторных топологий.
 * Проверяются формулы, предупреждения о недопустимых сочетаниях напряжения,
 * пусковой конденсатор и схемы подключения. */
const assert = require('node:assert/strict');
const { T, vals } = require('../src/core2.js');
const schemes = require('../src/motor-schemes.js');

const tool = T.find(t => t.id === 'cap1');
assert.ok(tool, 'cap1 is registered');
const run = (over = {}) => tool.fn(vals(tool, over));
const row = (rows, re) => rows.find(r => re.test(String(r[0])));
const num = (rows, re) => {
  const r = row(rows, re);
  assert.ok(r, 'row not found: ' + re);
  assert.equal(typeof r[1], 'number', 'row must be numeric: ' + r[0]);
  assert.ok(Number.isFinite(r[1]), 'row must be finite: ' + r[0]);
  return r[1];
};

/* 1. Все режимы из методики присутствуют, селектор предлагает ровно их. */
const modes = ['delta', 'star', 'delta_sym', 'star_sym', 'open_star', 'half_delta', 'star_delta', 'smith'];
const selector = tool.f.find(f => f[0] === 'topology')[4].map(o => o[0]);
assert.deepEqual(selector, modes, 'topology selector exposes all eight documented modes');
assert.deepEqual(schemes.TOPOLOGIES.map(x => x.id), modes, 'scheme module and calculator share the mode list');

/* 2. Треугольник: 220/380 В, 1,1 кВт, сеть 230 В.
 * I = 1100/(√3·220·0,8·0,82); Cр = 4800·I/230. */
const delta = run();
assert.equal(delta[0][0], 'Схема подключения');
assert.equal(delta[0][1], 'Треугольник (Δ)');
assert.equal(num(delta, /Рабочее напряжение/), 220);
assert.ok(Math.abs(num(delta, /Расчётный ток/) - 1100 / (Math.sqrt(3) * 220 * .8 * .82)) < 1e-9, 'delta design current');
assert.ok(Math.abs(num(delta, /^Рабочий конденсатор/) - 4800 * (1100 / (Math.sqrt(3) * 220 * .8 * .82)) / 230) < 1e-9, 'delta working capacitor');
assert.ok(Math.abs(num(delta, /^Рабочий конденсатор/) - 91.8373) < 1e-3, 'delta reference value');

/* 3. Звезда в сети 400 В: Uраб = 380 В, K = 2800. */
const star = run({ topology: 'star', U: 400 });
assert.equal(num(star, /Рабочее напряжение/), 380);
assert.ok(Math.abs(num(star, /^Рабочий конденсатор/) - 17.8337) < 1e-3, 'star reference value');
assert.ok(Math.abs(num(star, /Напряжение на обмотке/) - 400 / Math.sqrt(3)) < 1e-9, 'star winding voltage');
assert.equal(row(star, /пониженное напряжение/), undefined, 'correct star connection has no undervoltage warning');

/* 4. Симметрирующие схемы: Cр2 = 0,4·Cр. */
for (const topology of ['delta_sym', 'star_sym']) {
  const rows = run({ topology });
  const cr = num(rows, /^Рабочий конденсатор/);
  assert.ok(Math.abs(num(rows, /^Симметрирующий конденсатор/) - .4 * cr) < 1e-9, topology + ' balancing capacitor');
}

/* 5. Пусковой конденсатор: 0 / 2·Cр / 2,5·Cр и ограничение 1,5…2,0 для V-схемы. */
const light = run({ load: 'light' });
assert.equal(num(light, /^Рабочий конденсатор/), num(delta, /^Рабочий конденсатор/), 'light load keeps the working capacitor');
assert.ok(row(light, /^Пусковой конденсатор$/) && String(row(light, /^Пусковой конденсатор$/)[1]).includes('не требуется'), 'light load has no start capacitor');
const normalCr = num(delta, /^Рабочий конденсатор/);
assert.ok(Math.abs(num(run({ topology: 'delta_sym', load: 'normal' }), /^Пусковой конденсатор/) - 2 * normalCr) < 1e-9, 'normal start = 2·Cр');
assert.ok(Math.abs(num(run({ topology: 'delta_sym', load: 'heavy' }), /^Пусковой конденсатор/) - 2.5 * normalCr) < 1e-9, 'heavy start = 2,5·Cр');
const open = run({ topology: 'open_star', load: 'heavy' });
const openCr = num(open, /^Рабочий конденсатор/);
assert.ok(Math.abs(num(open, /^Пусковой конденсатор/) - 2 * openCr) < 1e-9, 'open star start factor is clamped to 2,0');
assert.ok(row(open, /нагрев/), 'open star warns about heating');

/* 6. Критические сочетания напряжения двигателя и сети. */
assert.equal(row(run({ motor_rating: '380_660', U: 230 }), /Критично: двигатель 380\/660/)[3], 'bad');
assert.equal(row(run({ motor_rating: '127_220', U: 230 }), /Критично: 127\/220/)[3], 'bad');
const wrongDelta = run({ motor_rating: '220_380', topology: 'delta', U: 400 });
assert.equal(row(wrongDelta, /перенапряжение на обмотке/)[3], 'bad', '220 V winding in delta at 400 V is critical');
const rightStar = run({ motor_rating: '220_380', topology: 'star', U: 400 });
assert.equal(row(rightStar, /перенапряжение на обмотке/), undefined, '220 V winding in star at 400 V is allowed');
const weakStar = run({ topology: 'star', U: 230 });
assert.equal(row(weakStar, /пониженное напряжение на обмотке/)[3], 'warn', 'star at 230 V undervolts a 220 V winding');

/* 7. Предупреждение по сети для мощного двигателя в 230 В. */
const powerful = run({ P: 4, U: 230 });
assert.equal(row(powerful, /Предупреждение по сети/)[3], 'warn');

/* 8. Заданный ток имеет приоритет над расчётом по мощности. */
const byCurrent = run({ I: 10 });
assert.ok(Math.abs(num(byCurrent, /^Рабочий конденсатор/) - 4800 * 10 / 230) < 1e-9, 'design current from nameplate');

/* 9. Напряжение конденсаторов и разрядный резистор. */
assert.equal(num(delta, /UC_min/), 414);
assert.equal(String(row(delta, /Рекомендуемый класс/)[1]), '≥ 450 В AC (CBB60 / CBB65 / МБГЧ)');
assert.ok(Math.abs(num(delta, /^Разрядный резистор/) - 1.5e6 / num(delta, /^Пусковой конденсатор/) / 1000) < 1e-9, 'discharge resistor formula');
const at400 = run({ topology: 'star', U: 400 });
assert.equal(num(at400, /UC_min/), 720);
assert.equal(String(row(at400, /Рекомендуемый класс/)[1]).includes('630 В'), true);
assert.ok(row(at400, /Проверка класса конденсаторов/), '1,8·U and the 630 V class are surfaced as a conflict');

/* 10. Неверный ввод не даёт частичный результат. */
for (const bad of [{ P: 0 }, { P: 9 }, { U: 0 }, { U: 500 }, { cos: 0 }, { cos: 1.2 }, { eta: 0 }, { I: -1 }]) {
  const rows = run(bad);
  assert.equal(rows[0][0], 'Ошибка ввода', 'invalid input ' + JSON.stringify(bad));
  assert.equal(rows[0][3], 'bad');
}
assert.equal(run({ topology: 'bogus' })[0][0], 'Ошибка ввода', 'unknown topology is rejected by the registry guard');

/* 11. Все режимы дают конечные числа и собственную схему. */
for (const topology of modes) {
  const rows = run({ topology });
  assert.ok(!JSON.stringify(rows).includes('NaN'), topology + ' result has no NaN');
  assert.equal(rows[0][1], schemes.info(topology).title, topology + ' title');
  const svg = tool.visual(vals(tool, { topology }));
  assert.ok(svg.includes('<svg') && svg.includes('role="img"'), topology + ' visual svg');
  assert.ok(svg.includes('stroke="var(--er,#c0392b)"'), topology + ' shows capacitor plates');
  assert.ok(svg.includes('stroke="var(--tx,#1f2937)"'), topology + ' wires follow the theme color');
  assert.ok(svg.includes('stroke="var(--ac,#2b7fa8)"'), topology + ' windings follow the theme accent');
  assert.ok(svg.includes('fill="var(--mu,#64748b)"'), topology + ' notes follow the theme muted color');
  assert.ok(svg.includes(' A'), topology + ' draws windings as coil arcs');
}
assert.ok(tool.visual(vals(tool, { topology: 'unknown' })).includes('<svg'), 'unknown topology falls back to delta schematic');

/* 12. Электрическая структура схем: все обмотки на месте, Cр включён постоянно,
 * Cп — только через ключ SA, Cр2 — отдельная ветвь, узлы выводов подписаны. */
const svgOf = id => tool.visual(vals(tool, { topology: id }));
const occurrences = (s, re) => (s.match(re) || []).length;
const capGroups = (svg, name) => [...svg.matchAll(new RegExp(`<g data-cap="${name}"[^>]*>(.*?)</g>`, 'g'))];
const expectedWindings = {
  delta: [1, 1, 1], star: [1, 1, 1], delta_sym: [1, 1, 1], star_sym: [1, 1, 1],
  open_star: [1, 1, 1], half_delta: [1, 1, 1], star_delta: [2, 2, 2], smith: [1, 1, 2]
};
const expectedCaps = {
  delta: { 'Cр': 1, 'Cп': 1 }, star: { 'Cр': 1, 'Cп': 1 },
  delta_sym: { 'Cр1': 1, 'Cр2': 1, 'Cп': 1 }, star_sym: { 'Cр1': 1, 'Cр2': 1, 'Cп': 1 },
  open_star: { 'Cр': 1, 'Cп': 1 }, half_delta: { 'Cр': 1, 'Cп': 1 },
  star_delta: { 'Cр': 2, 'Cп': 2 }, smith: { 'Cр': 1, 'Cп': 1 }
};
const nodeLabels = {
  delta: ['U1 (C1)', 'W2 (C6)', 'W1 (C3) + V2 (C5)', 'V1 (C2) + U2 (C4)'],
  star: ['U1 (C1)', 'W1 (C3)', 'V1 (C2)', 'U2+V2+W2', '(C4+C5+C6)'],
  delta_sym: ['U1 (C1)', 'W2 (C6)', 'W1 (C3) + V2 (C5)', 'V1 (C2) + U2 (C4)', 'Cр1', 'Cр2', 'Cр2 = 0,4·Cр1'],
  star_sym: ['U1 (C1)', 'W1 (C3)', 'V1 (C2)', 'U2+V2+W2', '(C4+C5+C6)', 'Cр1', 'Cр2', 'Cр2 = 0,4·Cр1'],
  open_star: ['U1 (C1)', 'U2 (C4)', 'W1 (C3)', 'V1 (C2)', 'V2 (C5) + W2 (C6)'],
  half_delta: ['U1 (C1)', 'U2 (C4)', 'W1 (C3)', 'V1 (C2)', 'V2 (C5) + W2 (C6)'],
  star_delta: ['Пуск: звезда (Y)', 'Работа: треугольник (Δ)', 'KM1→KM2', 'U1+W2', 'W1+V2', 'V1+U2', 'U2+V2+W2'],
  smith: ['U1 (C1) + W2 (C6)', 'W1 (C3) + V2 (C5)', 'V1 (C2) + U2 (C4)', 'T — отвод W']
};
for (const topology of modes) {
  const svg = svgOf(topology);
  const [u, v, w] = expectedWindings[topology];
  assert.equal(occurrences(svg, /data-winding="U"/g), u, topology + ' has U winding(s)');
  assert.equal(occurrences(svg, /data-winding="V"/g), v, topology + ' has V winding(s)');
  assert.equal(occurrences(svg, /data-winding="W"/g), w, topology + ' has W winding(s)');
  assert.ok(!svg.includes('stroke-dasharray="5 4"'), topology + ' has no disconnected winding');
  assert.ok(!svg.includes('свободна'), topology + ' has no free-winding label');
  assert.ok(svg.includes('~U'), topology + ' has AC supply label');
  assert.ok(occurrences(svg, /<circle[^>]+fill="none"/g) >= 2, topology + ' has source terminals on the left');

  for (const [name, n] of Object.entries(expectedCaps[topology])) {
    assert.equal(occurrences(svg, new RegExp(`data-cap="${name}"`, 'g')), n, topology + ' cap count ' + name);
    const groups = capGroups(svg, name);
    assert.equal(groups.length, n, topology + ' cap groups ' + name);
    for (const g of groups) {
      assert.ok(occurrences(g[1], /stroke="var\(--er,#c0392b\)" stroke-width="3"/g) >= 2, topology + ' draws capacitor plates ' + name);
      if (name === 'Cп') assert.ok(g[1].includes('>SA</text>'), topology + ' start capacitor is switched by SA');
      else assert.ok(!g[1].includes('>SA</text>'), topology + ' ' + name + ' is not in series with SA');
    }
  }
  for (const label of [...nodeLabels[topology], 'Cр', 'SA']) {
    assert.ok(svg.includes(label), topology + ' labels ' + label);
  }
}

/* 13. Принципиальные отличия «неполной звезды» и «полутреугольника» от звезды. */
assert.ok(schemes.info('open_star').connection.includes('U1 — L'), 'open star U1 is on L');
assert.ok(schemes.info('open_star').connection.includes('U2–V1 — N'), 'open star U2+V1 is on N');
assert.ok(schemes.info('open_star').connection.includes('V2–W2 — нейтраль'), 'open star neutral is V2+W2');
assert.ok(schemes.info('half_delta').connection.includes('U1–W1 — L'), 'half delta U1+W1 are on L');
assert.ok(schemes.info('half_delta').connection.includes('V1 — N'), 'half delta V1 is on N');
assert.ok(schemes.info('half_delta').connection.includes('V2–W2 — нейтраль'), 'half delta neutral is V2+W2');
assert.ok(svgOf('star_delta').includes('Пуск: звезда (Y)') && svgOf('star_delta').includes('Работа: треугольник (Δ)'), 'star-delta has both panels');
assert.ok(svgOf('star_delta').includes('Cр') && svgOf('star_delta').includes('Cп'), 'star-delta shows working and start capacitors');

console.log('Трёхфазный двигатель в однофазную сеть: 8 схем, формулы, предупреждения и SVG — PASS');
