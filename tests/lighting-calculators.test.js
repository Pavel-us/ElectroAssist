'use strict';
const assert = require('node:assert/strict');
const { T, vals } = require('../src/core2.js');
const links = require('../src/tool-links.js');
const structure = require('../src/catalog-structure.js');
const LD = require('../src/lighting-data.js');

const get = id => T.find(tool => tool.id === id);
const row = (rows, label) => rows.find(r => r[0] === label);
const close = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol, `${a} differs from ${b}`);

// Catalog placement: existing "Освещение и резервное питание" subsection.
assert.deepEqual(structure.subsectionIds('sil', 'Освещение и резервное питание'), ['emergency_lighting', 'lighting_load', 'lighting_flux', 'lighting_norm', 'lighting_point', 'luminaire_check', 'led_strip', 'led_strip_drop', 'lighting_protect']);

// 1. Lighting circuit load.
const load = get('lighting_load');
assert.ok(load);
const base = load.fn(vals(load, {}));
close(row(base, 'Суммарная активная мощность')[1], 12 * 20 / 1000);
close(row(base, 'Суммарная полная мощность')[1], 0.24 / 0.95);
close(row(base, 'Расчётный ток нагрузки')[1], 0.24 / 0.95 * 1000 / 230);
close(row(base, 'Ток с учётом запаса')[1], 0.24 / 0.95 * 1000 / 230 * 1.1);
const threephase = load.fn(vals(load, { n: 3, P: 1000, U: 400, ph: 3, cos: 1, reserve: 0 }));
close(row(threephase, 'Суммарная активная мощность')[1], 3);
close(row(threephase, 'Расчётный ток нагрузки')[1], 3000 / (Math.sqrt(3) * 400));
assert.equal(load.fn(vals(load, { n: 0 }))[0][0], 'Ошибка ввода');
assert.equal(load.fn(vals(load, { ph: 2 }))[0][0], 'Ошибка ввода');
assert.equal(load.fn(vals(load, { cos: 0 }))[0][0], 'Ошибка ввода');

// 2. Luminous flux method (manual defaults, room norm, dimensions and tabular eta).
const flux = get('lighting_flux');
assert.ok(flux);
const fluxBase = flux.fn(vals(flux, {}));
close(row(fluxBase, 'Требуемый суммарный световой поток')[1], 300 * 20 * 1.15 / (0.8 * 0.5));
close(row(fluxBase, 'Расчётное количество светильников')[1], 5.75);
assert.equal(row(fluxBase, 'Рекомендуемое количество светильников')[1], 6);
close(row(fluxBase, 'Фактическая средняя освещённость')[1], 6 * 3000 * 0.5 * 0.8 / (20 * 1.15));
assert.equal(row(fluxBase, 'Проверка нормируемой освещённости')[3], 'ok');
const fluxSet = flux.fn(vals(flux, { Nset: 4 }));
close(row(fluxSet, 'Фактическая средняя освещённость')[1], 4 * 3000 * 0.5 * 0.8 / (20 * 1.15));
assert.equal(row(fluxSet, 'Проверка нормируемой освещённости')[3], 'bad');
assert.equal(flux.fn(vals(flux, { Nset: 1.5 }))[0][0], 'Ошибка ввода');
assert.equal(flux.fn(vals(flux, { eta: 0 }))[0][0], 'Ошибка ввода');
const fluxOffice = flux.fn(vals(flux, { room: 'office', S: 20, Nset: 0 }));
close(row(fluxOffice, 'Требуемый суммарный световой поток')[1], 300 * 20 * 1.15 / (0.8 * 0.5));
assert.equal(row(fluxOffice, 'Норма освещённости по типу помещения')[1], 300);
// Hidden custom E must not override the selected room norm.
const fluxHiddenE = flux.fn(vals(flux, { room: 'classroom', E: 50, S: 20 }));
close(row(fluxHiddenE, 'Требуемый суммарный световой поток')[1], 500 * 20 * 1.15 / (0.8 * 0.5));
assert.equal(fluxHiddenE[0][0], 'Требуемый суммарный световой поток');
// Dimensions and index.
const fluxDims = flux.fn(vals(flux, { E: 300, sizing: 'room', L: 5, W: 4, H: 3, hp: 0.8, MF: .8, z: 1.15, F: 3000, eta: .5, Pl: 30, Nset: 0 }));
close(row(fluxDims, 'Площадь по размерам')[1], 20);
close(row(fluxDims, 'Расчётная высота h = H − hр')[1], 2.2);
close(row(fluxDims, 'Индекс помещения i = S/(h·(L+W))')[1], 20 / (2.2 * 9));
// Tabular eta via KD and reflectance presets.
const etaDirect = LD.utilization('direct', '80/50/30', 20 / (2.2 * 9));
assert.ok(etaDirect > 0.48 && etaDirect < 0.54, 'utilization factor is in the expected range');
assert.ok(LD.utilization('direct', '30/10/10', 1) < LD.utilization('direct', '80/50/30', 1), 'lower reflectance reduces eta');
const fluxTable = flux.fn(vals(flux, { E: 300, sizing: 'room', L: 5, W: 4, H: 3, hp: 0.8, etaMode: 'table', lumType: 'direct', refl: '80/50/30', MF: .8, z: 1.15, F: 3000, Pl: 30, Nset: 0 }));
assert.equal(row(fluxTable, 'η по индексу помещения и отражению')[1], etaDirect);
assert.equal(row(fluxTable, 'Проверка нормируемой освещённости')[3], 'ok');
assert.equal(flux.fn(vals(flux, { etaMode: 'table', sizing: 'area' }))[0][0], 'Ошибка ввода');
assert.equal(flux.fn(vals(flux, { room: 'unknown-room' }))[0][0], 'Ошибка ввода');
// Lamp preset overrides hidden F/Pl.
const fluxPreset = flux.fn(vals(flux, { lamp: 'led_panel_36', F: 1, Pl: 1, Nset: 0 }));
close(row(fluxPreset, 'Удельная мощность освещения')[1], 5 * 36 / 20);

// 3. Room norm selection.
const norm = get('lighting_norm');
assert.ok(norm);
const normOffice = norm.fn(vals(norm, {}));
assert.equal(row(normOffice, 'Нормируемая освещённость Eн')[1], 300);
assert.equal(row(normOffice, 'Объединённый показатель ослеплённости UGR (не более)')[1], 19);
assert.equal(row(normOffice, 'Индекс цветопередачи Ra (не менее)')[1], 80);
assert.equal(norm.fn(vals(norm, { room: 'classroom' })).find(r => r[0].includes('Eн'))[1], 500);
assert.equal(norm.fn(vals(norm, { room: 'bad-room' }))[0][0], 'Ошибка ввода');
assert.ok(LD.ROOMS.length >= 12 && LD.ROOMS.every(r => r.E > 0 && r.label && r.source));

// 4. Point method.
const point = get('lighting_point');
assert.ok(point);
const pointBase = point.fn(vals(point, {}));
close(row(pointBase, 'Освещённость от одного светильника')[1], 1000 / (2.5 * 2.5 * 0.8));
close(row(pointBase, 'Суммарная освещённость в точке')[1], 200);
assert.equal(row(pointBase, 'Проверка требуемой освещённости')[3], 'bad');
const pointAngle = point.fn(vals(point, { r: 2.5, Ereq: 50 }));
const cos45 = Math.cos(Math.PI / 4);
close(row(pointAngle, 'Угол падения луча α')[1], 45, 1e-9);
close(row(pointAngle, 'Освещённость от одного светильника')[1], 1000 * cos45 ** 3 / (2.5 * 2.5 * 0.8));
const pointTwo = point.fn(vals(point, { n: 2, Ereq: 300 }));
assert.equal(row(pointTwo, 'Проверка требуемой освещённости')[3], 'ok');
assert.equal(point.fn(vals(point, { h: 0 }))[0][0], 'Ошибка ввода');
assert.ok(typeof point.advice === 'function');
const pointAdvice = point.advice(vals(point, {}));
assert.ok(pointAdvice.includes('Недостаток освещённости'), 'point advice renders the shortage block without a state helper error');
assert.ok(!/not defined|не определено/i.test(pointAdvice));
assert.equal(point.advice(vals(point, { n: 10 })), '', 'passing point has no shortage advice');
assert.equal(point.fn(vals(point, { n: 1.5 }))[0][0], 'Ошибка ввода');

// 5. Luminaire check against room requirements and IP environment.
const check = get('luminaire_check');
assert.ok(check);
const checkBase = check.fn(vals(check, {}));
close(row(checkBase, 'Световая отдача светильника')[1], 100);
assert.equal(row(checkBase, 'Проверка Ra')[3], 'ok');
assert.equal(row(checkBase, 'Проверка UGR')[3], 'ok');
assert.equal(row(checkBase, 'Проверка коэффициента пульсации')[3], 'ok');
assert.equal(row(checkBase, 'Проверка IP для условий среды')[3], 'ok');
assert.equal(check.fn(vals(check, { Ra: 70 })).find(r => r[0] === 'Проверка Ra')[3], 'bad');
assert.equal(check.fn(vals(check, { UGR: 22 })).find(r => r[0] === 'Проверка UGR')[3], 'bad');
assert.equal(check.fn(vals(check, { env: 'wet', IP: 20 })).find(r => r[0] === 'Проверка IP для условий среды')[3], 'bad');
assert.equal(check.fn(vals(check, { env: 'wet', IP: 65 })).find(r => r[0] === 'Проверка IP для условий среды')[3], 'ok');
assert.equal(check.fn(vals(check, { IP: 7 }))[0][0], 'Ошибка ввода');
assert.equal(check.fn(vals(check, { room: 'bad-room' }))[0][0], 'Ошибка ввода');

// 6. LED strip and power supply.
const strip = get('led_strip');
assert.ok(strip);
const stripBase = strip.fn(vals(strip, {}));
close(row(stripBase, 'Мощность ленты')[1], 5 * 9.6);
close(row(stripBase, 'Требуемая мощность блока питания с запасом')[1], 5 * 9.6 * 1.25);
close(row(stripBase, 'Ток ленты по стороне DC')[1], 5 * 9.6 / 24);
assert.equal(row(stripBase, 'Количество параллельных отрезков/точек питания')[1], 1);
const longStrip = strip.fn(vals(strip, { L: 12.5, Lseg: 5 }));
assert.equal(row(longStrip, 'Количество параллельных отрезков/точек питания')[1], 3);
close(row(longStrip, 'Максимальная мощность одного отрезка')[1], 5 * 9.6);
assert.equal(strip.fn(vals(strip, { U: 0 }))[0][0], 'Ошибка ввода');
assert.equal(strip.fn(vals(strip, { reserve: 150 }))[0][0], 'Ошибка ввода');

// 7. LED strip voltage drop.
const dropTool = get('led_strip_drop');
assert.ok(dropTool);
const dropBase = dropTool.fn(vals(dropTool, {}));
close(row(dropBase, 'Мощность отрезка ленты')[1], 48);
close(row(dropBase, 'Ток отрезка')[1], 2);
close(row(dropBase, 'Падение напряжения на токоведущих дорожках ленты')[1], 0.875);
close(row(dropBase, 'Падение напряжения на подводящем кабеле')[1], 2 * 0.0175 * 2 * 2 / 0.75);
close(row(dropBase, 'Суммарное падение напряжения')[1], 0.875 + 2 * 0.0175 * 2 * 2 / 0.75);
assert.equal(row(dropBase, 'Проверка допустимого падения')[3], 'ok');
const dropBoth = dropTool.fn(vals(dropTool, { feed: 'both' }));
assert.ok(row(dropBoth, 'Падение напряжения на токоведущих дорожках ленты')[1] < row(dropBase, 'Падение напряжения на токоведущих дорожках ленты')[1]);
const dropBad = dropTool.fn(vals(dropTool, { L: 20, dUmax: 3 }));
assert.equal(row(dropBad, 'Проверка допустимого падения')[3], 'bad');
assert.equal(dropTool.fn(vals(dropTool, { feed: 'bad' }))[0][0], 'Ошибка ввода');

// 8. Lighting protection: MCB and RCD leakage.
const protect = get('lighting_protect');
assert.ok(protect);
const protectBase = protect.fn(vals(protect, {}));
close(row(protectBase, 'Расчётный ток нагрузки')[1], 0.24 / 0.95 * 1000 / 230);
close(row(protectBase, 'Ток с учётом запаса')[1], 0.24 / 0.95 * 1000 / 230 * 1.1);
assert.equal(row(protectBase, 'Рекомендуемый номинал автомата')[1], 6);
close(row(protectBase, 'Суммарный ток утечки на PE')[1], 12 * 0.5);
close(row(protectBase, 'Загрузка УЗО по току утечки')[1], 20);
assert.equal(row(protectBase, 'Максимум светильников на одно УЗО (30 % от IΔn)')[1], 18);
assert.equal(row(protectBase, 'Требуемое количество групп УЗО')[1], 1);
const protectMany = protect.fn(vals(protect, { n: 10, leak: 2, rcd: 30 }));
assert.equal(row(protectMany, 'Максимум светильников на одно УЗО (30 % от IΔn)')[1], 4);
assert.equal(row(protectMany, 'Требуемое количество групп УЗО')[1], 3);
assert.equal(row(protectMany, 'Загрузка УЗО по току утечки')[3], 'ok');
const protectOver = protect.fn(vals(protect, { n: 40, leak: 1, rcd: 30 }));
assert.equal(row(protectOver, 'Загрузка УЗО по току утечки')[3], 'bad');
assert.equal(protect.fn(vals(protect, { rcd: 17 }))[0][0], 'Ошибка ввода');
assert.equal(protect.fn(vals(protect, { loadType: 'bad' }))[0][0], 'Ошибка ввода');

// 9. Related calculations and transfers.
const power = get('power'), cable = get('cable_sizing_full'), mcb = get('mcb'), drop = get('cablebydrop');
const loadLinks = links.forSource('lighting_load', vals(load, {}));
assert.deepEqual(loadLinks.map(x => x.to).sort(), ['cable_sizing_full', 'mcb', 'power']);
for (const l of loadLinks) {
  const target = { power, cable_sizing_full: cable, mcb }[l.to];
  assert.ok(Array.isArray(target.fn(vals(target, l.prefill))), `lighting_load → ${l.to}`);
}
const fluxLinks = links.forSource('lighting_flux', vals(flux, {}));
assert.equal(fluxLinks[0].to, 'lighting_load');
assert.equal(fluxLinks[0].prefill.n, 6);
assert.equal(fluxLinks[0].prefill.P, 30);
assert.ok(Array.isArray(load.fn(vals(load, fluxLinks[0].prefill))));
const fluxProtect = fluxLinks.find(x => x.to === 'lighting_protect');
assert.ok(fluxProtect && fluxProtect.prefill.n === 6 && fluxProtect.prefill.P === 30);
assert.ok(Array.isArray(protect.fn(vals(protect, fluxProtect.prefill))));
// Room-based flux transfer uses the selected norm.
const fluxOfficeLinks = links.forSource('lighting_flux', vals(flux, { room: 'office', S: 20 }));
assert.equal(fluxOfficeLinks.find(x => x.to === 'lighting_load').prefill.n, 6);
const normLinks = links.forSource('lighting_norm', vals(norm, {}));
assert.deepEqual(normLinks.map(x => x.to).sort(), ['lighting_flux', 'lighting_point']);
assert.equal(normLinks.find(x => x.to === 'lighting_flux').prefill.room, 'office');
assert.equal(normLinks.find(x => x.to === 'lighting_point').prefill.Ereq, 300);
assert.ok(Array.isArray(flux.fn(vals(flux, normLinks.find(x => x.to === 'lighting_flux').prefill))));
assert.ok(Array.isArray(point.fn(vals(point, normLinks.find(x => x.to === 'lighting_point').prefill))));
const checkLinks = links.forSource('luminaire_check', vals(check, {}));
assert.equal(checkLinks[0].to, 'lighting_flux');
assert.equal(checkLinks[0].prefill.F, 3000);
assert.equal(checkLinks[0].prefill.Pl, 30);
assert.ok(Array.isArray(flux.fn(vals(flux, checkLinks[0].prefill))));
const stripLinks = links.forSource('led_strip', vals(strip, {}));
assert.deepEqual(stripLinks.map(x => x.to).sort(), ['cablebydrop', 'led_strip_drop', 'power']);
for (const l of stripLinks) {
  const target = l.to === 'power' ? power : l.to === 'led_strip_drop' ? dropTool : drop;
  assert.ok(Array.isArray(target.fn(vals(target, l.prefill))), `led_strip → ${l.to}`);
}
const dropToolLinks = links.forSource('led_strip_drop', vals(dropTool, {}));
assert.deepEqual(dropToolLinks.map(x => x.to), ['led_strip']);
assert.ok(Array.isArray(strip.fn(vals(strip, dropToolLinks[0].prefill))));
const protectLinks = links.forSource('lighting_protect', vals(protect, {}));
assert.deepEqual(protectLinks.map(x => x.to).sort(), ['cable_sizing_full', 'mcb', 'power']);
for (const l of protectLinks) {
  const target = { power, cable_sizing_full: cable, mcb }[l.to];
  assert.ok(Array.isArray(target.fn(vals(target, l.prefill))), `lighting_protect → ${l.to}`);
}

console.log('Освещение: нагрузка сети, метод светового потока, нормы, точечный метод, проверка светильника, LED-лента, падение напряжения, защита и связи — PASS');
