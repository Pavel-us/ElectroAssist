'use strict';
/* Пустые числовые поля: активное поле даёт понятную ошибку «не заполнено»,
 * скрытое не участвует в расчёте и не показывает NaN в отчётах. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const core = require('../src/core.js');
const core2 = require('../src/core2.js');
const ROOT = path.resolve(__dirname, '..');
const byId = id => core2.T.find(tool => tool.id === id);

/* rtd: в режиме «Температура → сопротивление» поле R скрыто и может быть пустым. */
{
  const rtd = byId('rtd');
  const base = core.vals(rtd);
  assert.equal(core2.fieldActive(rtd, {...base, m: 'tr'}, 'R'), false, 'Rtd R is hidden in temperature-to-resistance mode');
  assert.equal(core2.fieldActive(rtd, {...base, m: 'tr'}, 'T'), true);
  assert.equal(core2.fieldActive(rtd, {...base, m: 'rt'}, 'T'), false, 'Rtd T is hidden in resistance-to-temperature mode');
  const normal = rtd.fn({...base, m: 'tr', T: 100});
  const blankHidden = rtd.fn({...base, m: 'tr', T: 100, R: null});
  assert.ok(!blankHidden.some(row => row[0] === 'Ошибка ввода'), 'hidden empty R does not block the calculation');
  assert.deepEqual(blankHidden.map(row => [row[0], row[1], row[2], row[3]]), normal.map(row => [row[0], row[1], row[2], row[3]]));
  assert.ok(!JSON.stringify(blankHidden).includes('NaN'));

  const missing = rtd.fn({...base, m: 'tr', T: null, R: 138.51});
  assert.equal(missing[0][0], 'Ошибка ввода');
  assert.match(String(missing[0][1]), /Температура/);
  assert.match(String(missing[0][1]), /не заполнено/);
  assert.equal(missing[0][4].code, 'input.error.required');
  assert.equal(missing[0][4].kind, 'error');

  const invalid = rtd.fn({...base, m: 'tr', T: 'abc'});
  assert.ok(/^Ошибка ввода$|^Расчёт не выполнен$/.test(String(invalid[0][0])), 'non-numeric active input is rejected');
  assert.ok(!JSON.stringify(invalid).includes('NaN'));
}

/* tc, ntc, lvlrange, hydro: скрытые альтернативные поля можно оставлять пустыми. */
for (const [id, input] of [
  ['tc', {m: 'tm', E: null, T: 100}],
  ['tc', {m: 'mt', E: 4.096, T: null}],
  ['ntc', {m: 'tr', R: null, T: 50}],
  ['ntc', {m: 'rt', R: 10000, T: null}],
  ['lvlrange', {m: 'lm', L: 1.5, I: null}],
  ['lvlrange', {m: 'ml', L: null, I: 13.6}],
  ['hydro', {m: 'ph', h: 2, p: null}],
  ['hydro', {m: 'hp', h: null, p: 19.613}]
]) {
  const tool = byId(id);
  const rows = tool.fn(core.vals(tool, input));
  assert.ok(!rows.some(row => row[0] === 'Ошибка ввода'), `${id} ${JSON.stringify(input)} ignores its hidden empty field`);
  assert.ok(!JSON.stringify(rows).includes('NaN'), `${id} returns no NaN`);
}

/* Отображение ввода никогда не показывает null/NaN/Infinity. */
{
  const rtd = byId('rtd');
  assert.equal(core2.fieldDisplayValue(rtd, {R: null}, 'R'), '—');
  assert.equal(core2.fieldDisplayValue(rtd, {R: NaN}, 'R'), '—');
  assert.equal(core2.fieldDisplayValue(rtd, {R: Infinity}, 'R'), '—');
  assert.equal(core2.fieldDisplayValue(rtd, {T: 100}, 'T'), 100);
}

/* Явно необязательные поля со строковым значением по умолчанию не ломаются. */
{
  const mcb = byId('mcb');
  const rows = mcb.fn(core.vals(mcb, {Iz: null}));
  assert.ok(Array.isArray(rows) && rows.length > 0);
  assert.ok(!rows.some(row => row[4] && row[4].code === 'input.error.required'), 'optional Iz stays optional');
}

/* UI разбирает пустое числовое поле как null, журнал не сохраняет NaN. */
{
  const ui = fs.readFileSync(path.join(ROOT, 'src', 'ui.js'), 'utf8');
  assert.ok(ui.includes('function parseNumericField(raw)') && ui.includes('if(!text)return null;'), 'UI parses blank numeric input as null');
  assert.ok(ui.includes('parseNumericField(e.value)'), 'calculator uses the empty-aware parser');
  const journal = fs.readFileSync(path.join(ROOT, 'src', 'journal.js'), 'utf8');
  assert.ok(journal.includes("typeof v[k]==='number'&&!Number.isFinite(v[k])"), 'journal skips non-finite input values');
}

console.log('Пустые поля: скрытые не блокируют расчёт, активные дают понятную ошибку, NaN не попадает в ввод/журнал — PASS');
