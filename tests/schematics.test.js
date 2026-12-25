'use strict';
/* Векторные принципиальные схемы: кабельная линия/защита и пускатели. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const store = new Map();
global.localStorage = {getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k)};
global.window = global;
for (const f of ['iec-ampacity-db.js', 'iec-installation-catalog.js', 'pue-normative-data.js', 'normative-extra-data.js', 'protection-devices-data.js']) {
  try { require('../src/' + f); } catch (_) {}
}
const core = require('../src/core.js');
require('../src/core2.js');
require('../src/normative.js');
global.EANormative.save({profile: 'pue', mode: 'database', revision: '', ampacityCsv: '', criteriaCsv: '', maxVoltageDrop: '', tripMultiplier: '', region: '', notes: ''});
const S = require('../src/schematics.js');

const expectedIds = ['cablebybreaker', 'cablebywire', 'cablebydrop', 'cable_sizing_full', 'cablemulti', 'cable_protect', 'mcb', 'motor_starter_select', 'motor_reversing_starter', 'motor_star_delta_check', 'rcd_type_select', 'uzosel', 'uzotest', 'spd_select', 'spd_check', 'transformer_parallel_compat', 'conduitfill', 'cable_gland_select', 'earth', 'lightning_protection_screen'];
assert.deepEqual(S.supportedToolIds.slice().sort(), expectedIds.slice().sort());

const byId = id => core.T.find(tool => tool.id === id);
const clean = (html, id) => {
  assert.match(html, /<div class="ea-schematic"><h3>.+<\/h3><svg viewBox="0 0 \d+ \d+" role="img" aria-label="[^"]+">/s, id + ': valid schematic shell');
  assert.match(html, /<p class="schematic-note">/, id + ': schematic has a caption/note');
  assert.ok(!/NaN|undefined|Infinity/.test(html), id + ': schematic has no invalid numeric text');
  assert.ok(!/https?:\/\//.test(html), id + ': schematic has no external links');
  assert.ok((html.match(/<svg/g) || []).length === 1, id + ': exactly one SVG');
};
for (const id of expectedIds) {
  const tool = byId(id);
  assert.ok(tool, id + ': tool exists');
  const values = core.vals(tool);
  const html = S.forTool(id, values);
  clean(html, id);
}

/* Cable line/protection. */
{
  const breaker = S.forTool('cablebybreaker', core.vals(byId('cablebybreaker')));
  assert.match(breaker, /In = 16 А, C/);
  assert.match(breaker, /Кабель: сечение по расчёту · 30 м · медь · ПВХ/);
  assert.match(breaker, /1~ 230 В/);
  assert.match(breaker, /петля «фаза–PE» \/ Zs/);
  assert.match(breaker, /class="[^"]*schematic-fault/);
  assert.match(breaker, /<title>Кабель: /, 'cable caption keeps full accessible text while wrapped visually');
  assert.match(breaker, /class="schematic-label"/, 'labels over wires use an outline for readability');

  const drop = S.forTool('cablebydrop', core.vals(byId('cablebydrop')));
  assert.match(drop, /Кабель: 2,5 мм² · 30 м · медь · ПВХ/);
  assert.match(drop, /I = 16 А/);
  assert.match(drop, /1~ 230 В/);

  const full = S.forTool('cable_sizing_full', core.vals(byId('cable_sizing_full')));
  assert.match(full, /3~ 400 В/);
  assert.match(full, /Кабель: сечение по расчёту · 40 м/);
  assert.match(full, /cosφ = 0,9/);

  const protect = S.forTool('cable_protect', core.vals(byId('cable_protect')));
  assert.match(protect, /In = 32 А/);
  assert.match(protect, /Кабель: 10 мм²/);
  assert.match(protect, /I = 32 А/);

  const mcb = S.forTool('mcb', core.vals(byId('mcb')));
  assert.match(mcb, /выбор по I = 14 А/);
  assert.match(mcb, /Кабель: 2,5 мм²/);
}

/* Motor starter and reversing starter. */
{
  const starter = S.forTool('motor_starter_select', core.vals(byId('motor_starter_select')));
  assert.match(starter, /Главная цепь · 3~ 400 В/);
  assert.match(starter, /QF/);
  assert.match(starter, /KM/);
  assert.match(starter, /I ≈ 14,5 А/);
  assert.match(starter, /F/);
  assert.match(starter, /M/);
  assert.match(starter, /P = 7,5 кВт/);
  assert.match(starter, /24 В DC/);

  const single = S.forTool('motor_starter_select', {mode: 'power', P: 2.2, I: 0, U: 230, ph: 1, cos: .85, eta: .85, cat: 'AC-3', starts: 6, control: '230ac', relayConn: 'line', Isc: 6, Icu: 10});
  assert.match(single, /Главная цепь · 1~ 230 В/);
  assert.match(single, />L</);
  assert.match(single, />N</);
  assert.match(single, /1~/);

  const reversing = S.forTool('motor_reversing_starter', core.vals(byId('motor_reversing_starter')));
  assert.match(reversing, /KM1/);
  assert.match(reversing, /KM2/);
  assert.match(reversing, /«Вперёд»/);
  assert.match(reversing, /«Реверс»/);
  assert.match(reversing, /механическая \+/);
  assert.match(reversing, /электрическая блокировка/);
  assert.match(reversing, /реверс переключением двух фаз/);
  const noInterlock = S.forTool('motor_reversing_starter', {...core.vals(byId('motor_reversing_starter')), interlock: false});
  assert.match(noInterlock, /блокировка<\/text><text[^>]*>НЕ предусмотрена/);
}

/* Star-delta motor scheme with Y and Δ winding diagrams. */
{
  const sd = S.forTool('motor_star_delta_check', core.vals(byId('motor_star_delta_check')));
  assert.match(sd, /Пуск «звезда–треугольник»/);
  assert.match(sd, /KM1/);
  assert.match(sd, /QF/);
  assert.match(sd, /F/);
  assert.match(sd, /M/);
  assert.match(sd, /Пуск: звезда \(KM2\)/);
  assert.match(sd, /Работа: треугольник \(KM3\)/);
  assert.match(sd, /общая точка Y/);
  assert.match(sd, /U1\/W2/);
  assert.match(sd, /V1\/U2/);
  assert.match(sd, /W1\/V2/);
  assert.match(sd, /tY = 5 с/);
  assert.match(sd, /Клеммная коробка: положение перемычек/, 'star-delta schematic shows terminal box connections');
  assert.match(sd, /Uф = Uл \/ √3/);
  assert.match(sd, /Uф = Uл/);
  assert.match(sd, /W2–U2–V2/);
  assert.match(sd, /W2–U1 · U2–V1 · V2–W1/);
}

/* RCD / residual current device. */
{
  const rcd = S.forTool('rcd_type_select', core.vals(byId('rcd_type_select')));
  assert.match(rcd, /Схема включения УЗО/);
  assert.match(rcd, /УЗО/);
  assert.match(rcd, /IΔ/);
  assert.match(rcd, /PE — мимо сердечника/);
  assert.match(rcd, /цепь «Тест»/);
  assert.match(rcd, /AC — синусоидальный/);
  assert.match(rcd, /защита людей/);
  const test = S.forTool('uzotest', core.vals(byId('uzotest')));
  assert.match(test, /Схема проверки УЗО контрольным резистором/);
  assert.match(test, /IΔn = 30 мА/);
  assert.match(test, /Rт/);
  const smooth = S.forTool('rcd_type_select', {...core.vals(byId('rcd_type_select')), currentType: 'smooth'});
  assert.match(smooth, /B — сглаженный DC/);
}

/* SPD / surge protection: power CT1, CT2, 3P and signal. */
{
  const spd = S.forTool('spd_select', core.vals(byId('spd_select')));
  assert.match(spd, /Схема подключения УЗИП/);
  assert.match(spd, /TN-S · 1P · 230 В/);
  assert.match(spd, /QF\/FU/);
  assert.match(spd, /УЗИП тип 2/);
  assert.match(spd, /Uc 275 В · Up 1,5 кВ/);
  assert.match(spd, /CT1/);
  assert.match(spd, /Оборудование/);
  assert.match(spd, /Uw = 2,5 кВ/);
  assert.match(spd, /PE/);

  const ct2 = S.forTool('spd_select', {...core.vals(byId('spd_select')), ct: 'CT2', phases: '3P', system: 'TN-C-S', type: '1', backup: true});
  assert.match(ct2, /CT2 · 3\+1 \(N-PE\)/);
  assert.match(ct2, /N-PE/);
  assert.match(ct2, /резерв/);
  assert.match(ct2, /Iimp = 12,5 кА/);

  const sig = S.forTool('spd_check', {...core.vals(byId('spd_check')), kind: 'signal'});
  assert.match(sig, /Схема включения сигнального УЗИП/);
  assert.match(sig, /LPZ 1\/2 · категория C2/);
  assert.match(sig, /Up CM 500 В/);
  assert.match(sig, /Up DM 40 В/);
  assert.match(sig, /Экран \/ PE/);
}

/* Transformer vector group and parallel operation. */
{
  const tr = S.forTool('transformer_parallel_compat', core.vals(byId('transformer_parallel_compat')));
  assert.match(tr, /Параллельная работа трансформаторов/);
  assert.match(tr, /T1: Dyn11 · T2: Dyn11/);
  assert.match(tr, /Группы соединения совпадают/);
  assert.match(tr, /T1 · Dyn11/);
  assert.match(tr, /T2 · Dyn11/);
  assert.match(tr, /час 11/);
  assert.match(tr, /630 кВА/);
  assert.match(tr, /10\/0,4 кВ/);
  assert.match(tr, /uк 6 %/);
  const mismatch = S.forTool('transformer_parallel_compat', {...core.vals(byId('transformer_parallel_compat')), g2: 'Yy0'});
  assert.match(mismatch, /Группы соединения различаются/);
  assert.match(mismatch, /T2 · Yy0/);
}

/* Conduit fill cross-section. */
{
  const fill = S.forTool('conduitfill', core.vals(byId('conduitfill')));
  assert.match(fill, /Схема заполнения трубы \/ канала/);
  assert.match(fill, /Труба \/ закрытый канал/);
  assert.match(fill, /Заполнение: /);
  assert.match(fill, /предел 40 %/);
  assert.match(fill, /Тип 1: 3 × Ø10 мм/);
  assert.match(fill, /Площадь кабелей:/);
  const box = S.forTool('conduitfill', {...core.vals(byId('conduitfill')), channel: 'box-blind', type: 'diameter'});
  assert.match(box, /Кабельный короб \/ канал/);
  assert.match(box, /глухой короб/);
  const bad = S.forTool('conduitfill', {...core.vals(byId('conduitfill')), n1: 10, d1: 20, D: 32});
  assert.match(bad, /Заполнение превышает заданный предел/);
  assert.ok(!/NaN|undefined|Infinity/.test(bad), 'conduitfill invalid sample stays clean');
}

/* Cable gland. */
{
  const gland = S.forTool('cable_gland_select', core.vals(byId('cable_gland_select')));
  assert.match(gland, /Схема кабельного ввода/);
  assert.match(gland, /Кабельный ввод/);
  assert.match(gland, /Кабель d = 12(?:,0)? мм/);
  assert.match(gland, /зажим 10(?:,0)?…14(?:,0)? мм/);
  assert.match(gland, /IP68 ✓/);
  assert.match(gland, /Ex не треб\./);
  assert.match(gland, /кабель входит в диапазон зажима/);
  const bad = S.forTool('cable_gland_select', {...core.vals(byId('cable_gland_select')), d: 18, ex: true, exRated: false});
  assert.match(bad, /НЕ входит в диапазон зажима/);
  assert.match(bad, /Ex ✕/);
}

/* Earthing electrode(s). */
{
  const earth = S.forTool('earth', core.vals(byId('earth')));
  assert.match(earth, /Заземлитель: вертикальные электроды в грунте/);
  assert.match(earth, /Поверхность грунта/);
  assert.match(earth, /ρ = 100 Ом·м/);
  assert.match(earth, /L = 3 м/);
  assert.match(earth, /Ø16 мм/);
  assert.match(earth, /R одного электрода: 35,12 Ом/);
  assert.match(earth, /Одиночный электрод: 35,12 Ом/);
  assert.match(earth, /R₁ = ρ\/\(2πL\)·ln\(4L\/d\)/);
  assert.match(earth, /Rₙ = R₁ \/ \(n·η\)/);
  const group = S.forTool('earth', {...core.vals(byId('earth')), N: 4, rho: 200, tg: 4});
  assert.match(group, /Группа из 4 вертикальных электродов/);
  assert.match(group, /Расчётное число электродов:/);
  assert.match(group, /Требуется больше электродов или снижение ρ/);
}

/* Lightning protection: rolling sphere, mesh and separation distance. */
{
  const sphere = S.forTool('lightning_protection_screen', core.vals(byId('lightning_protection_screen')));
  assert.match(sphere, /Метод катящегося шара · класс III/);
  assert.match(sphere, /шар R = 45 м/);
  assert.match(sphere, /Точка проходит предварительную проверку/);
  assert.match(sphere, /Горизонтальная досягаемость x/);
  assert.match(sphere, /Геометрическая оценка, не проект молниезащиты/);
  const outside = S.forTool('lightning_protection_screen', {...core.vals(byId('lightning_protection_screen')), h: 5, offset: 30});
  assert.match(outside, /Точка вне предварительной зоны/);

  const mesh = S.forTool('lightning_protection_screen', {...core.vals(byId('lightning_protection_screen')), method: 'mesh', areaL: 20, areaW: 10, downStep: 10});
  assert.match(mesh, /Сетчатый молниеприёмник · класс III/);
  assert.match(mesh, /Максимальная ячейка: 15 × 15 м/);
  assert.match(mesh, /Ячеек: 2 × 1/);
  assert.match(mesh, /Периметр кровли: 60 м/);
  assert.match(mesh, /Оценочно спусков: 6 шт\./);
  assert.match(mesh, /Заземляющий контур/);

  const sep = S.forTool('lightning_protection_screen', {...core.vals(byId('lightning_protection_screen')), method: 'separation', sepL: 10, sepKm: 'air', sepDowns: 2});
  assert.match(sep, /Разделительное расстояние · класс III/);
  assert.match(sep, /s = ki · kc · l \/ km/);
  assert.match(sep, /Класс III: ki = 0,04/);
  assert.match(sep, /n = 2 токоотвода: kc = 0,66/);
  assert.match(sep, /km = 1 \(воздух\)/);
  assert.match(sep, /s = 0,264 м/);
  const solid = S.forTool('lightning_protection_screen', {...core.vals(byId('lightning_protection_screen')), method: 'separation', sepL: 10, sepKm: 'solid', sepDowns: 3});
  assert.match(solid, /km = 0,5 \(бетон\/кирпич\/дерево\)/);
  assert.match(solid, /n = 3 токоотвода: kc = 0,44/);
  assert.match(solid, /s = 0,352 м/);
}

assert.equal(S.forTool('unknown_tool', {}), '', 'unknown tool has no schematic');
assert.equal(S.forTool('', {}), '', 'empty id has no schematic');
assert.equal(S.forTool('cablebybreaker', null), '', 'missing values do not crash');
const bad = S.forTool('cablebydrop', {ph: 1, U: 0, S: 'x', L: NaN});
assert.match(bad, /<svg/);
assert.ok(!/NaN|undefined|Infinity/.test(bad), 'invalid input values are replaced with dashes');

const ui = fs.readFileSync(path.join(__dirname, '../src/ui.js'), 'utf8');
const html = fs.readFileSync(path.join(__dirname, '../src/index.html'), 'utf8');
assert.match(ui, /window\.EASchematics&&typeof window\.EASchematics\.forTool==='function'/, 'componentVisual calls the schematic module');
assert.match(ui, /const html=window\.EASchematics\.forTool\(t\.id,t\.v\);if\(html\)return `<div class="component-visual">\$\{html\}<\/div>`/, 'schematic is rendered under the result in componentVisual');
assert.match(html, /<script src="schematics\.js" defer><\/script>/, 'schematics module is loaded by index.html');
assert.match(html, /\.ea-schematic \.schematic-block\{fill:var\(--sf\);stroke:currentColor/, 'schematic blocks inherit theme colours');
assert.match(html, /\.print-result-sheet \.ea-schematic \.schematic-block,\.print-result-sheet \.ea-schematic \.schematic-block-accent\{fill:#fff!important;stroke:#000!important\}/, 'schematic blocks print in black-and-white');
assert.match(html, /\.ea-schematic svg\{[^}]*font-family:[^}]*background:var\(--bg\)/, 'schematic SVGs use application typography and a framed background');
assert.match(html, /\.ea-schematic \.schematic-label\{paint-order:stroke/, 'wire labels have a background halo for contrast');
const journal = fs.readFileSync(path.join(__dirname, '../src/journal.js'), 'utf8');
assert.match(journal, /const chartBox=document\.querySelector\('#res \.tool-chart'\),visualBox=document\.querySelector\('#res \.component-visual'\)/, 'journal collects both chart and schematic when requested');
assert.match(journal, /if\(visualBox\)parts\.push\(visualBox\.outerHTML\);if\(chartBox\)parts\.push\(chartBox\.outerHTML\)/, 'schematic is stored before the chart in the journal entry');
assert.match(ui, /id="chartInJournal">график\/схема в протокол/, 'journal checkbox mentions both chart and schematic');

console.log('Принципиальные схемы: кабельная линия, пускатели, УЗО, УЗИП, трансформаторы, трубы, вводы, заземление и молниезащита — PASS');
