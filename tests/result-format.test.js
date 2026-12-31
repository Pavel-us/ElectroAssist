'use strict';
/* Result formatting: unified margins and no raw long numeric strings. */
const assert = require('node:assert/strict');
const store = new Map();
global.localStorage = {getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k)};
global.window = global;
for (const f of ['iec-ampacity-db.js', 'iec-installation-catalog.js', 'pue-normative-data.js', 'normative-extra-data.js', 'protection-devices-data.js']) {
  try { require('../src/' + f); } catch (_) {}
}
const format = require('../src/format.js');
const core = require('../src/core.js');
require('../src/core2.js');
require('../src/normative.js');
require('../src/normative-tool-profiles.js');
global.EANormative.save({profile: 'iec', mode: 'database'});

assert.equal(core.marginText(17.86, 16, 'min'), 'запас 11,6 %');
assert.equal(core.marginText(2.04, 3, 'max'), 'запас 32 %');
assert.equal(core.marginText(4.68, 3, 'max'), 'превышение 56 %');
assert.equal(core.marginText(8, 10, 'min'), 'дефицит 20 %');
assert.equal(core.marginText(NaN, 10, 'min'), '');

/* Small nonzero values must keep significant digits instead of rounding to "0". */
assert.equal(format.number(0, 2), '0');
assert.equal(format.number(0.001, 2), '0,001');
assert.equal(format.number(0.000001, 2), '0,000001');
assert.equal(format.number(0.004, 2), '0,004');
assert.equal(format.number(-0.001, 2), '-0,001');
assert.equal(format.number(0.0001234, 2), '0,000123');
assert.equal(format.number(123.456, 2), '123,46');
assert.equal(core.fm(0.001), '0,001');
assert.equal(core.fm(4 / 1000), '0,004');

const byId = id => core.T.find(t => t.id === id);
const row = (rows, re) => rows.find(r => re.test(String(r[0])));

{
  const tool = byId('cablebybreaker');
  const rows = tool.fn(core.vals(tool));
  const note = String(row(rows, /^Примечание по защите/)[1]);
  assert.match(note, /23,2 А/);
  assert.match(note, /28,3 А/);
  assert.match(note, /запас 21,9 %/);
  assert.doesNotMatch(note, /\b\d+\.\d+\b/, 'note uses Russian decimal comma, not raw dots');
  const reason = String(row(rows, /^Причина выбора сечения/)[1]);
  assert.match(reason, /1,5 мм² — 5,45 % > 3 %/);
  assert.match(reason, /2,5 мм² — 3,27 % > 3 %/);
  assert.match(reason, /запас 21,9 %/);
}

{
  const wire = byId('cablebywire');
  const wireEval = String(row(wire.fn(core.vals(wire)), /^Оценка выбранного сечения/)[1]);
  assert.match(wireEval, /ΔU при 70 °C \(ПВХ\) = 5,52 %/);
  assert.match(wireEval, /превышение/);
  assert.doesNotMatch(wireEval, /\b\d+\.\d+\b/);

  const drop = byId('cablebydrop');
  const dropReason = String(row(drop.fn(core.vals(drop)), /^Причина превышения падения/)[1]);
  assert.match(dropReason, /ΔU = 3,27 % > 3 % \(превышение 9,1 %\)/);
  assert.doesNotMatch(dropReason, /\b\d+\.\d+\b/);
}

/* No visible string result may leak a raw number with 6+ fractional digits. */
{
  const ui = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'src', 'ui.js'), 'utf8');
  assert.ok(ui.includes('const dryValue=row=>') && ui.includes('dryText=String(badRows[0][0])+\': \'+dryValue(badRows[0])'), 'result summary formats numeric error values with fm instead of String(raw number)');
}
{
  const leaks = [];
  for (const tool of core.T) {
    if (tool.s === 'faults') continue;
    let rows = [];
    try { rows = tool.fn(core.vals(tool)); } catch (_) { continue; }
    for (const r of rows) {
      if (!Array.isArray(r)) continue;
      for (const value of [r[1], r[2]]) {
        if (typeof value === 'string' && /\d+\.\d{6,}/.test(value)) leaks.push(`${tool.id}: ${r[0]} = ${value}`);
      }
    }
  }
  assert.deepEqual(leaks, [], 'visible result strings contain no raw 6+ decimal numbers: ' + leaks.join('; '));
}

/* Unit converter and result unit switch: W -> kW must not show 0 for nonzero power. */
{
  const pow = byId('cv_pow');
  const rows = pow.fn(core.vals(pow));
  const kw = rows.find(r => r[0] === 'кВт');
  const mw = rows.find(r => r[0] === 'МВт');
  assert.equal(kw[1], 0.001);
  assert.equal(mw[1], 0.000001);
  assert.equal(format.number(kw[1], 2), '0,001');
  assert.equal(format.number(mw[1], 2), '0,000001');
  // Result unit switch uses shown = (value - offset) / factor for W -> kW.
  const shownFromWatts = value => format.number(value / 1000, 2);
  assert.equal(shownFromWatts(4), '0,004');
  assert.equal(shownFromWatts(5), '0,005');
}

console.log('Форматирование результата: единые запасы и отсутствие сырых длинных чисел — PASS');
