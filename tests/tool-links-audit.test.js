'use strict';
/* Аудит всех зарегистрированных связей расчётных инструментов:
 * - нет дублирующихся/перекрытых функций-переносчиков;
 * - все ключи prefill существуют в полях целевого инструмента;
 * - у перехода есть метаданные transferred/attention/assumptions/limitations;
 * - ключевые переходы передают корректные значения и предположения. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const store = new Map();
global.localStorage = {
  getItem: k => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: k => store.delete(k)
};
global.window = global;
for (const file of ['iec-ampacity-db', 'iec-installation-catalog', 'pue-normative-data', 'motor-data', 'iec-motor-data', 'normative-extra-data', 'normative-extra', 'normative-links', 'iec-reference', 'iec-reference-view', 'protection-devices-data', 'lighting-data']) {
  try { require(path.join(ROOT, 'src', file + '.js')); } catch (_) {}
}
const core = require(path.join(ROOT, 'src', 'core.js'));
const core2 = require(path.join(ROOT, 'src', 'core2.js'));
require(path.join(ROOT, 'src', 'normative.js'));
const links = require(path.join(ROOT, 'src', 'tool-links.js'));
const byId = id => core2.T.find(t => t.id === id);
const toolLinksSource = fs.readFileSync(path.join(ROOT, 'src', 'tool-links.js'), 'utf8');

/* 1. Нет двух функций с одинаковым именем (JS-объявление ниже молча перекрывает верхнее). */
const declared = [...toolLinksSource.matchAll(/function\s+([A-Za-z0-9_]+)\s*\(/g)].map(m => m[1]);
const duplicates = [...new Set(declared.filter((name, i) => declared.indexOf(name) !== i))];
assert.deepEqual(duplicates, [], 'в tool-links.js нет перекрывающихся функций-переносчиков');

/* 2. Все переходы ссылаются на существующие инструменты. */
const rules = links.rules();
assert.ok(rules.length >= 40, `зарегистрировано переходов: ${rules.length}`);
for (const rule of rules) {
  assert.ok(byId(rule.from), `источник перехода ${rule.from} существует`);
  assert.ok(byId(rule.to), `цель перехода ${rule.to} существует`);
}

/* 3. На представительных значениях по умолчанию каждый ключ prefill есть в полях цели. */
const allowedEmpty = new Set(['phasebalance -> voltage_imbalance']);
const seenEmpty = new Set();
let checked = 0;
for (const rule of rules) {
  const source = byId(rule.from), target = byId(rule.to);
  if (!source || !target) continue;
  const values = core2.vals(source, {});
  let rows = [];
  try { rows = source.fn(values) || []; } catch (_) { rows = []; }
  const payloads = links.forSource(rule.from, values, { resultRows: rows, tool: source });
  const hit = payloads.find(item => item.to === rule.to);
  const key = `${rule.from} -> ${rule.to}`;
  if (!hit) {
    assert.ok(allowedEmpty.has(key), `переход ${key} не сформировал prefill на значениях по умолчанию`);
    seenEmpty.add(key);
    continue;
  }
  const fields = new Set((target.f || []).map(field => field[0]));
  for (const fieldKey of Object.keys(hit.prefill || {})) {
    assert.ok(fields.has(fieldKey), `${key}: ключ prefill «${fieldKey}» отсутствует в полях ${rule.to}`);
  }
  assert.ok(Array.isArray(hit.transferred) && hit.transferred.length === Object.keys(hit.prefill || {}).length, `${key}: transferred соответствует prefill`);
  assert.ok(Array.isArray(hit.attention), `${key}: attention является массивом`);
  assert.ok(Array.isArray(hit.assumptions), `${key}: assumptions является массивом`);
  assert.ok(Array.isArray(hit.limitations), `${key}: limitations является массивом`);
  checked++;
}
assert.ok(checked >= 39, `проверено переходов с prefill: ${checked}`);
assert.deepEqual([...seenEmpty], [...allowedEmpty], 'пустой prefill допустим только для перехода без измеренных напряжений');

/* 4. Регрессия сломанного led_strip → cablebydrop: ток ленты передаётся, w не теряется молча. */
{
  const ledStrip = byId('led_strip');
  const cableDrop = byId('cablebydrop');
  const values = core2.vals(ledStrip, {});
  const link = links.forSource('led_strip', values).find(item => item.to === 'cablebydrop');
  assert.ok(link, 'переход led_strip → cablebydrop сформирован');
  assert.equal(link.prefill.I, 2, 'передан ток ленты I = 48 Вт / 24 В = 2 А');
  assert.equal(link.prefill.U, 24);
  assert.equal(link.prefill.ph, 0);
  assert.equal(link.prefill.cos, 1);
  assert.equal(link.prefill.w, undefined, 'удельная мощность ленты не отправляется в поле, которого нет в цели');
  const fields = new Set((cableDrop.f || []).map(field => field[0]));
  for (const key of Object.keys(link.prefill)) assert.ok(fields.has(key), `led_strip → cablebydrop: поле ${key} существует`);
  const rows = cableDrop.fn(core2.vals(cableDrop, link.prefill));
  assert.ok(Array.isArray(rows) && rows.length > 0, 'целевой расчёт cablebydrop выполняется');
  assert.ok(!rows.some(r => /NaN|Infinity/.test(String(r[1]))), 'cablebydrop не содержит нечисловых значений');
  const apparent = rows.find(r => r[0] === 'Полная мощность при заданном токе');
  assert.ok(apparent && Math.abs(Number(apparent[1]) - 48) < 1e-9, 'cablebydrop использует переданный ток 2 А при 24 В');
}

/* 5. Производные допущения помечаются attention, а фактические перенесённые значения — нет. */
{
  const power = byId('power');
  const phaseLink = links.forSource('power', core2.vals(power, {})).find(item => item.to === 'phasebalance');
  assert.ok(phaseLink.attention.includes('I1') && phaseLink.attention.includes('U1'), 'расчётные стартовые токи/напряжения требуют подтверждения');

  const breaker = byId('cablebybreaker');
  const breakerRow = breaker.fn(core2.vals(breaker, {}));
  const dropLink = links.forSource('cablebybreaker', core2.vals(breaker, {}), { resultRows: breakerRow }).find(item => item.to === 'cablebydrop');
  assert.ok(dropLink && dropLink.attention.includes('I'), 'I = In в cablebydrop помечен как требующий проверки');
  const drop = byId('cablebydrop');
  const breakerLink = links.forSource('cablebydrop', core2.vals(drop, {})).find(item => item.to === 'cablebybreaker');
  assert.ok(breakerLink && breakerLink.attention.includes('In'), 'In = I в cablebybreaker помечен как требующий проверки');
}

/* 5b. Быстрый расчёт передаёт данные в комплексный подбор кабеля. */
{
  const quick = byId('quick');
  const values = core2.vals(quick, {});
  const rows = quick.fn(values);
  const link = links.forSource('quick', values, { resultRows: rows }).find(item => item.to === 'cable_sizing_full');
  assert.ok(link, 'переход quick → cable_sizing_full зарегистрирован');
  assert.ok(link.prefill.I > 11 && link.prefill.I < 12, 'расчётный ток передан');
  assert.equal(link.prefill.U, 380);
  assert.equal(link.prefill.ph, '3');
  assert.equal(link.prefill.insulation, 'PVC');
  assert.equal(link.prefill.install, undefined, 'способ прокладки не подменяется догадкой');
  assert.ok(link.attention.includes('install') && link.attention.includes('du'));
  assert.match(link.note, /одиночный кабель в воздухе/);
  assert.equal(link.prefill.kother, undefined, 'default kt = 1 is not sent as an extra coefficient');

  const corrected = links.forSource('quick', core2.vals(quick, { kt: 0.8 }), { resultRows: rows }).find(item => item.to === 'cable_sizing_full');
  assert.ok(corrected, 'переход quick → cable_sizing_full с ручной поправкой сформирован');
  assert.equal(corrected.prefill.kother, 0.8, 'manual temperature factor is transferred as kother');
  assert.ok(corrected.attention.includes('kother'), 'transferred manual factor requires confirmation');
  assert.match(corrected.note, /Ручная поправка на температуру kт = 0,8 перенесена/);
}

/* 6. Переход mcb → loop переносит номинал и верхнюю границу кривой. */
{
  const mcb = byId('mcb');
  const rows = mcb.fn(core2.vals(mcb, { Iz: 27 }));
  const link = links.forSource('mcb', core2.vals(mcb, { Iz: 27 }), { resultRows: rows }).find(item => item.to === 'loop');
  assert.ok(link, 'переход mcb → loop зарегистрирован и сформирован');
  assert.equal(link.prefill.In, 16, 'перенесён номинал автомата 16 А');
  assert.equal(link.prefill.n, 5, 'перенесена верхняя граница кривой B = 5·In');
  assert.match(link.note, /введите измеренное сопротивление петли Z/);
  assert.match(link.note, /не равен току КЗ у защиты для термической проверки кабеля/);
  assert.deepEqual(link.limitations, [], 'общие ограничения mcb поглощаются границей проверки loop без дублей');
  const mcbScope = rows.find(r => r[0] === 'Граница проверки');
  assert.ok(mcbScope && Array.isArray(mcbScope[4].structuredLimitations) && mcbScope[4].structuredLimitations.length === 4, 'mcb отдаёт структурированные ограничения');
}

/* 7. Ограничения исходного расчёта переносятся в метаданные и результат цели. */
{
  const sizing = byId('cable_sizing_full');
  const values = core2.vals(sizing, {});
  const synthetic = [['Ограничение', 'не проверено отключение при КЗ', '', 'warn', { kind: 'limitation', code: 'demo.limitation', priority: 80, limitationText: 'не проверено отключение при КЗ' }]];
  const link = links.forSource('cable_sizing_full', values, { resultRows: synthetic }).find(item => item.to === 'mcb');
  assert.ok(link && link.limitations.includes('не проверено отключение при КЗ'), 'ограничение источника попало в метаданные перехода');
  const ui = fs.readFileSync(path.join(ROOT, 'src', 'ui.js'), 'utf8');
  assert.match(ui, /transfer-source-limitations/);
  assert.match(ui, /Ограничение исходного расчёта/);
  assert.match(ui, /transfer\.source_limitation_/);
}

/* 8. UI: синяя/красная подсветка полей, легенда и снятие подсветки при редактировании. */
{
  const ui = fs.readFileSync(path.join(ROOT, 'src', 'ui.js'), 'utf8');
  const html = fs.readFileSync(path.join(ROOT, 'src', 'index.html'), 'utf8');
  assert.match(ui, /function transferHighlightFor\(meta,pre\)/);
  assert.match(ui, /function clearTransferHighlightForField\(target\)/);
  assert.match(ui, /classList\.remove\('input-transferred','input-attention'\)/);
  assert.match(ui, /transferClasses\.push\('input-transferred'\)/);
  assert.match(ui, /transferClasses\.push\('input-attention'\)/);
  assert.match(ui, /синяя рамка — значение перенесено/);
  assert.match(ui, /красная рамка — поле требует подтверждения/);
  assert.match(ui, /if\(needsAttention\)transferClasses\.push\('input-attention'\)/);
  assert.match(ui, /addEventListener\('focusin'/);
  assert.match(ui, /id="transferClearHighlight"/);
  assert.match(html, /\.result-advanced\{/);
  assert.match(html, /\.fields label\.input-transferred input,\.fields label\.input-transferred select,\.fields label\.input-transferred textarea\{border-color:var\(--ac\)/);
  assert.match(html, /\.fields label\.input-attention input,\.fields label\.input-attention select,\.fields label\.input-attention textarea\{border-color:var\(--er\)/);
  assert.match(html, /\.transfer-legend\{/);
}

console.log(`Аудит связей расчётов: ${rules.length} переходов, ${checked} с prefill, дублей функций 0, ключи prefill согласованы — PASS`);
