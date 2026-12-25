'use strict';
/* Векторные схемы справочников: все основные разделы, включая системы заземления. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const R = require('../src/ref-svg.js');

const ids = ['wires', 'mcbref', 'rcd', 'surge', 'varistor', 'diodes', 'earthing', 'coaxref', 'markings', 'led', 'tempsens', 'lighting_schemes', 'power_quality', 'motor_winding_connections', 'heating_elements', 'weighing'];
assert.deepEqual(R.supportedIds.slice().sort(), ids.slice().sort());
for (const id of ids) {
  const html = R.forRef(id);
  assert.match(html, /^<div class="ea-ref-figure"/, `${id}: wrapper`);
  assert.match(html, /<svg viewBox="0 0 760 \d+" role="img" aria-label="[^"]+">/, `${id}: accessible SVG`);
  assert.match(html, /<title>.+<\/title>/, `${id}: SVG title`);
  assert.match(html, /<p class="ref-figure-note">/, `${id}: explanatory note`);
  assert.equal((html.match(/<svg/g) || []).length, 1, `${id}: exactly one SVG`);
  assert.ok(!/NaN|undefined|Infinity/.test(html), `${id}: no invalid numbers`);
  assert.ok(!/https?:\/\//.test(html), `${id}: offline, no external links`);
  assert.ok(!/<image|<script|<use/i.test(html), `${id}: no raster or embedded scripts`);
}

{
  const h = R.forRef('wires');
  for (const x of ['L1', 'L2', 'L3', 'PE', 'PEN', 'коричневый', 'синий', 'жёлто-зелёный', 'PEN', 'NEC', 'GB']) assert.ok(h.includes(x), `wires: ${x}`);
  assert.match(h, /#8b5a2b/); assert.match(h, /#2563eb/); assert.match(h, /#facc15/); assert.match(h, /#16a34a/);
  assert.match(h, /с синими метками/);
}
{
  const h = R.forRef('mcbref');
  for (const x of ['3–5·Iн', '5–10·Iн', '10–20·Iн', '8–14·Iн', '2–3·Iн', '≈12·Iн', 'B', 'C', 'D', 'K', 'Z', 'MA']) assert.ok(h.includes(x), `mcbref: ${x}`);
  assert.match(h, /1,45·Iн/);
}
{
  const h = R.forRef('rcd');
  for (const x of ['УЗО', 'L', 'N', 'PE', 'IΔ', 'сердечник', 'Нагрузка', 'не защищает от КЗ']) assert.ok(h.includes(x), `rcd: ${x}`);
  assert.match(h, /stroke="#16a34a"/);
}
{
  const h = R.forRef('surge');
  for (const x of ['Реле контроля напряжения', 'УЗИП: ступени защиты', 'РН', 'класс 1 или 1+2', 'класс 2 или 2+3', 'класс 3', 'Iimp 10/350', 'In 8/20', 'Uc ≥ 275 В', 'QF/FU']) assert.ok(h.includes(x), `surge: ${x}`);
}
{
  const h = R.forRef('varistor');
  for (const x of ['RU1', 'F', 'Нагрузка', 'Параллельно защищаемой цепи', 'термопредохранитель']) assert.ok(h.includes(x), `varistor: ${x}`);
}
{
  const h = R.forRef('diodes');
  for (const x of ['Диод', 'Диодный мост', 'Стабилитрон', 'Защита катушки реле', 'A (анод)', 'K (катод)', 'вход ~, выход + / −', 'катод к «+»', 'TVS']) assert.ok(h.includes(x), `diodes: ${x}`);
}
{
  const h = R.forRef('earthing');
  for (const x of ['Схема TN-C', 'Схема TN-S', 'Схема TN-C-S', 'Схема TT', 'Схема IT', 'N и PE раздельны', 'PEN', 'L1', 'L2', 'L3', 'своё заземление', 'контроль изоляции', 'нужно УЗО', 'большое сопротивление', 'не заменяют проект']) assert.ok(h.includes(x), `earthing: ${x}`);
  assert.equal((h.match(/<g transform="translate\(/g) || []).length, 5, 'earthing: five system panels');
  assert.match(h, /TN-S: N и PE раздельны/);
}
{
  const h = R.forRef('coaxref');
  for (const x of ['центральная жила', 'оплётка — экран', 'диэлектрик', 'BNC', 'F — резьбовой', 'N — резьбовой', 'SMA', '50/75 Ом']) assert.ok(h.includes(x), `coaxref: ${x}`);
}
{
  const h = R.forRef('markings');
  for (const x of ['104 = 10·10⁴ пФ = 100 нФ', '103 = 10 кОм', '4R7 = 4,7 Ом', 'полоса — катод', 'полоса — минус', '101 = 100 мкГн']) assert.ok(h.includes(x), `markings: ${x}`);
}
{
  const h = R.forRef('led');
  for (const x of ['анод (+)', 'катод (−)', 'R = (Uпит − Uf) / I', '2,8–3,4 В', '1,2–1,6 В', 'длинная ножка — анод']) assert.ok(h.includes(x), `led: ${x}`);
}
{
  const h = R.forRef('tempsens');
  for (const x of ['RTD', '3-проводная схема', 'Tгор', 'Tхол', 'холодного спая', 'T = Tгор − Tхол', 'тип НСХ']) assert.ok(h.includes(x), `tempsens: ${x}`);
}
{
  const h = R.forRef('lighting_schemes');
  for (const x of ['Одноклавишный', 'Двухклавишный', 'Проходной', 'Импульсное реле', 'Датчик движения', 'Аварийный', 'LED-лента', 'PE', 'L', 'N', 'класс II', 'блок питания']) assert.ok(h.includes(x), `lighting_schemes: ${x}`);
  assert.equal((h.match(/<g transform="translate\(/g) || []).length, 8, 'lighting_schemes: eight panels');
  assert.match(h, /#b45309/); assert.match(h, /#2563eb/); assert.match(h, /#16a34a/);
  assert.ok(!/https?:\/\//.test(h), 'lighting_schemes: offline');
}
{
  const h = R.forRef('power_quality');
  for (const x of ['Несимметрия напряжений', 'Третья гармоника в нейтрали', 'Резонанс батареи', 'K₂U', 'K₀U', 'THDu', 'Pst', 'U₂', 'U₀', 'hрез', 'ГОСТ 32144-2013']) assert.ok(h.includes(x), `power_quality: ${x}`);
  assert.equal((h.match(/<g transform="translate\(/g) || []).length, 4, 'power_quality: four panels');
  assert.match(h, /#dc2626/); assert.match(h, /#7c3aed/);
  assert.ok(!/https?:\/\//.test(h), 'power_quality: offline');
}
{
  const h = R.forRef('motor_winding_connections');
  for (const x of ['клеммных панелях', 'Звезда', 'Треугольник', 'W2', 'U2', 'V2', 'U1', 'V1', 'W1', 'Uф = Uл/√3', 'Uф = Uл', 'Dahlander', 'YYY / YYY', 'Δ/YY + Y', 'Δ/YY + Δ/YY', 'L1', 'L2', 'L3']) assert.ok(h.includes(x), `motor_winding_connections: ${x}`);
  assert.equal((h.match(/<g transform="translate\(/g) || []).length, 0, 'winding connections uses direct panel layout');
  assert.ok(!/https?:\/\//.test(h), 'motor_winding_connections: offline');
}
{
  const h = R.forRef('heating_elements');
  for (const x of ['Как устроен ТЭН', 'U-образных', 'Треугольник (Δ)', 'Звезда (Y)', '380 В', '220 В', 'Uтэна', 'ТЭН-1', 'ТЭН-2', 'ТЭН-3', 'Шины-перемычки', 'a = L1', 'b = L2', 'c = L3', 'N-шина', 'терморегулятор', 'QF 3P+N', 'KM', 'A1', 'A2', 'T1–T2', 'PE', 'PΣ', '220² / R', '380² / R', 'сухого хода', 'мегомметр']) assert.ok(h.includes(x), `heating_elements: ${x}`);
  assert.match(h, /#0f766e/); assert.match(h, /#7c3aed/); assert.match(h, /#d6a11e/);
  assert.match(h, /#b45309/); assert.match(h, /#2563eb/); assert.match(h, /#16a34a/);
  assert.ok(!/https?:\/\//.test(h), 'heating_elements: offline');
}

{
  const h = R.forRef('weighing');
  for (const x of ['Мост Уитстона', 'R1 + ε', 'ΔR/R = K·ε', 'SIG+', 'SIG−', 'EX+', 'EX−', 'SENSE+', 'SENSE−', '4-проводная', '6-проводная', 'Rш', 'mэкв', 'ГОСТ 8.631-2013', 'ГОСТ OIML R 76-1-2011', 'ГОСТ 8.453-82', 'A: n = 50 000…∞', 'MPE', 'deadline anchor', 'T_fast', 'T_dead', 'W на крюке', 'SΣ', 'ЭМС ГОСТ 30804.6.2', 'Ex ГОСТ 31610.0']) assert.ok(h.includes(x), `weighing: ${x}`);
  assert.equal((h.match(/<g transform="translate\(/g) || []).length, 6, 'weighing: six panels');
  assert.match(h, /#2563eb/); assert.match(h, /#b45309/); assert.match(h, /#16a34a/);
  assert.ok(!/https?:\/\//.test(h), 'weighing: offline');
}

assert.equal(R.forRef('unknown'), '');
assert.equal(R.forRef(null), '');

{
  const ref = fs.readFileSync(path.join(__dirname, '../src/ref.js'), 'utf8');
  const html = fs.readFileSync(path.join(__dirname, '../src/index.html'), 'utf8');
  assert.match(ref, /window\.EARefSvg&&typeof window\.EARefSvg\.forRef==='function'/, 'ref.js calls EARefSvg.forRef');
  assert.match(ref, /refBody\.insertAdjacentHTML\('afterbegin',fig\)/, 'reference figure is inserted at the top of the reference body');
  assert.match(html, /<script src="ref-svg\.js" defer><\/script>/, 'index.html loads ref-svg.js');
  assert.ok(html.indexOf('ref-svg.js') < html.indexOf('ref.js'), 'ref-svg.js loads before ref.js');
  assert.match(html, /\.ea-ref-figure\{/, 'index.html styles reference figures');
  assert.match(html, /\.ea-ref-figure \.ref-box\{/, 'reference figure blocks inherit theme');
}
console.log('Схемы справочников: маркировка, автоматы, УЗО, УЗИП, варистор, диоды, заземление, коаксиал, маркировка, LED и датчики — PASS');
