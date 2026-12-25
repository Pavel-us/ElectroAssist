'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const src = path.join(__dirname, '..', 'src');
const html = fs.readFileSync(path.join(src, 'index.html'), 'utf8');
const ten = fs.readFileSync(path.join(src, 'ref_ten.js'), 'utf8');

assert.ok(html.includes('<script src="ref_ten.js" defer></script>'), 'heating element reference is loaded by the page');
assert.ok(html.indexOf('ref.js') < html.indexOf('ref_ten.js'), 'heating element reference loads after the base references');
assert.ok(!/https?:\/\//.test(ten), 'heating element reference does not add external URLs');
for (const text of ['Схемы соединения ТЭНов', 'Звезда (Y)', 'Треугольник (Δ)', 'Три ТЭНа и шесть выводов', '1–2', '3–4', '5–6', 'шинами', 'выводы 2 всех трёх ТЭНов', 'N-шине', 'A1–A2', 'T1–T2', 'Терморегулятор, контактор и защита', 'сухого хода', 'R = Uном² / Pном', 'P = Pном · (U / Uном)²']) {
  assert.ok(ten.includes(text), `heating reference includes ${text}`);
}
const ctx = { window: { REF: [] } };
vm.runInNewContext(ten, ctx);
const entry = ctx.window.REF.find(r => r.id === 'heating_elements');
assert.ok(entry, 'heating_elements card is registered');
assert.match(entry.t, /ТЭНов/);
assert.match(entry.y, /тэн/);
assert.match(entry.b, /звездой/);
assert.match(entry.b, /треугольником/);
assert.ok(!/https?:\/\//.test(entry.b), 'heating reference body has no external links');

const R = require('../src/ref-svg.js');
assert.ok(R.supportedIds.includes('heating_elements'), 'heating_elements has a vector figure');
const figure = R.forRef('heating_elements');
assert.match(figure, /data-ref-figure="heating_elements"/);
assert.match(figure, /U-образных/);
assert.match(figure, /Звезда \(Y\)/);
assert.match(figure, /Треугольник \(Δ\)/);
assert.match(figure, /N-шина/);
assert.match(figure, /QF 3P\+N/);
assert.match(figure, /A1/);
assert.match(figure, /T1–T2/);
assert.ok(!/https?:\/\//.test(figure), 'heating figure has no external links');

console.log('Справочник ТЭНов: звезда, треугольник, 380/220 В, терморегулятор и проверка — PASS');
