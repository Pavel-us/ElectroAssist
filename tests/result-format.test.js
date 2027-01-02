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
const blocksMeta = r => r && r[4] && typeof r[4] === 'object' ? r[4] : {};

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

/* X выводится с точностью ввода (до 3 знаков) и не округляется до 0,1;
 * вердикт cablebywire содержит ΔU при номинале автомата, предельный ток по ΔU
 * и определяющий критерий; источник ПУЭ ссылается на п. 1.3.10. */
{
  const N = global.EANormative;
  const pue = {profile: 'pue', mode: 'database', revision: '', ampacityCsv: '', criteriaCsv: '', maxVoltageDrop: '', tripMultiplier: '', region: '', notes: ''};
  const iec = Object.assign({}, pue, {profile: 'iec'});
  N.save(pue);
  try {
    const wire = byId('cablebywire');
    const base = {S: 2.5, mat: 'cu', ph: 3, L: 30, cos: 0.95, du: 3, temp: 30, insul: 'pvc', xkm: 0.098, group: 1, install: 'air'};
    const rows380 = wire.fn(core.vals(wire, Object.assign({}, base, {U: 380})));
    const reactance = row(rows380, /^Учтённое реактивное сопротивление$/);
    assert.equal(reactance[1], 0.098, 'в расчёт передано введённое X = 0,098');
    assert.equal(blocksMeta(reactance).digits, 3, 'строка X помечена точностью до 3 знаков');
    assert.equal(format.number(reactance[1], blocksMeta(reactance).digits), '0,098', 'X показан как 0,098, а не 0,1');
    const atBreaker380 = row(rows380, /^Падение напряжения при номинале автомата 20 А$/);
    assert.ok(atBreaker380 && Math.abs(atBreaker380[1] - 2.1168523885189687) < 1e-9, 'ΔU при автомате 20 А для 380 В');
    assert.equal(atBreaker380[3], 'ok');
    const maxCurrent380 = row(rows380, /^Максимальный ток при заданном падении$/);
    assert.ok(maxCurrent380 && Math.abs(maxCurrent380[1] - 28.343969719106532) < 1e-9, 'предельный ток по ΔU для 380 В');
    const criterion380 = String(row(rows380, /^Определяющий критерий$/)[1]);
    assert.match(criterion380, /^нагрев:/);
    assert.match(criterion380, /28,34 А/);
    assert.match(criterion380, /36,18 м/);
    assert.match(String(row(rows380, /^Источник допустимого тока$/)[1]), /п\. 1\.3\.10, табл\. 1\.3\.6/, 'источник ПУЭ ссылается на п. 1.3.10');

    const rows230 = wire.fn(core.vals(wire, Object.assign({}, base, {U: 230})));
    const atBreaker230 = row(rows230, /^Падение напряжения при номинале автомата 20 А$/);
    assert.ok(atBreaker230 && Math.abs(atBreaker230[1] - 3.4974082940748183) < 1e-9, 'ΔU при автомате 20 А для 230 В');
    assert.equal(atBreaker230[3], 'warn', 'при 230 В ΔU при номинале автомата выше 3 %');
    const maxCurrent230 = row(rows230, /^Максимальный ток при заданном падении$/);
    assert.ok(maxCurrent230 && Math.abs(maxCurrent230[1] - 17.155560619459216) < 1e-9, 'предельный ток по ΔU для 230 В');
    const criterion230 = String(row(rows230, /^Определяющий критерий$/)[1]);
    assert.match(criterion230, /^падение напряжения:/);
    assert.match(criterion230, /17,16 А/);
    assert.match(String(row(rows230, /^Оценка выбранного сечения$/)[1]), /при номинале автомата 20 А ΔU = 3,5 % выше предела 3 %/);

    /* Производные диагностики считаются из неокруглённых внутренних величин
     * и взаимно согласованы; округление выполняется только при печати. */
    const rows400 = wire.fn(core.vals(wire, Object.assign({}, base, {U: 400})));
    const du400 = row(rows400, /^Падение напряжения при Iдоп/)[1];
    const allowed400 = row(rows400, /^Допустимый ток после поправок/)[1];
    const lmax400 = row(rows400, /^Максимальная длина по заданному падению$/)[1];
    const imax400 = row(rows400, /^Максимальный ток при заданном падении$/)[1];
    const atBreaker400 = row(rows400, /^Падение напряжения при номинале автомата 20 А$/)[1];
    assert.ok(Math.abs(imax400 - allowed400 * 3 / du400) < 1e-9, 'Iпред по ΔU вычислен из неокруглённого ΔU');
    assert.ok(Math.abs(imax400 - allowed400 * lmax400 / 30) < 1e-9, 'Iпред и Lmax взаимно обратны без цепочки округлений');
    assert.ok(Math.abs(atBreaker400 - du400 * 20 / allowed400) < 1e-9, 'ΔU при номинале автомата вычислено из неокруглённого ΔU');
    assert.equal(format.number(imax400, 2), '29,84');
    assert.equal(format.number(lmax400, 2), '38,09');
    assert.ok(!row(rows400, /^Чувствительность вердикта$/), 'при запасе 27 % примечание о чувствительности не выводится');

    /* Пограничный случай: малый запас между нагревом и ΔU даёт примечание. */
    const near = wire.fn(core.vals(wire, {S: 2.5, mat: 'cu', U: 230, ph: 1, L: 17, cos: 0.95, du: 3, temp: 30, insul: 'pvc', xkm: 0, group: 1, install: 'air'}));
    const sensitivity = row(near, /^Чувствительность вердикта$/);
    assert.ok(sensitivity, 'при малом запасе выводится примечание о чувствительности вердикта');
    assert.match(String(sensitivity[1]), /3,7 % \(запас\)/);
    assert.match(String(sensitivity[1]), /чувствителен к исходным данным и округлению/);
    const farFromBoundary = wire.fn(core.vals(wire, {S: 2.5, mat: 'cu', U: 230, ph: 1, L: 14, cos: 0.95, du: 3, temp: 30, insul: 'pvc', xkm: 0, group: 1, install: 'air'}));
    assert.ok(!row(farFromBoundary, /^Чувствительность вердикта$/), 'при большом запасе примечания нет');

    const estimateRows = wire.fn(core.vals(wire, Object.assign({}, base, {U: 230, calcMode: 'estimate'})));
    assert.ok(row(estimateRows, /^Определяющий критерий$/) && row(estimateRows, /^Максимальный ток при заданном падении$/), 'оценочная ветка содержит те же критерии');
    assert.equal(blocksMeta(row(estimateRows, /^Учтённое реактивное сопротивление$/)).digits, 3, 'X в оценке также показывается с 3 знаками');
    const drop = byId('cablebydrop');
    const dropRows = drop.fn(core.vals(drop, {xkm: 0.098}));
    assert.equal(blocksMeta(row(dropRows, /^Учтённое реактивное сопротивление$/)).digits, 3, 'X в cablebydrop показывается с 3 знаками');
  } finally {
    N.save(iec);
  }
  const uiSource = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'src', 'ui.js'), 'utf8');
  assert.ok(uiSource.includes('digits=meta&&Number.isInteger(meta.digits)?meta.digits:2') && uiSource.includes('${fm(shown,digits)}'), 'UI учитывает точность строки результата');
  assert.ok(uiSource.includes("if(t.id==='cablebywire'&&k==='U')l=Number(t.v.ph)===3?'Напряжение сети (линейное междуфазное)':'Напряжение сети (фазное L–N)';"), 'подпись напряжения переключается между 3ф линейным и 1ф фазным');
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
