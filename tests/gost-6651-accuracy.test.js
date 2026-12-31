'use strict';
/* ГОСТ 6651-2009: типы Pt/П/М/Н, НСХ (платина, медь, никель) и классы
 * допусков AA/A/B/C с диапазонами для проволочных/плёночных ЧЭ, меди и никеля. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const src = path.join(root, 'src');
const store = new Map();
global.localStorage = {
  getItem: k => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: k => store.delete(k)
};
global.window = global;
for (const f of ['iec-ampacity-db', 'iec-installation-catalog', 'pue-normative-data', 'motor-data', 'iec-motor-data', 'normative-extra-data', 'normative-extra', 'normative-links']) require(path.join(src, f + '.js'));
const { T } = require(path.join(src, 'core2.js'));
require(path.join(src, 'normative.js'));
const N = global.EANormative;
const rtd = T.find(t => t.id === 'rtd');
const row = (rows, prefix) => rows.find(r => String(r[0]).startsWith(prefix));
const close = (actual, expected, eps, message) => assert.ok(Math.abs(Number(actual) - expected) <= eps, `${message}: ${actual} != ${expected}`);
const setPue = () => N.save({ profile: 'pue' });
const setIec = () => N.save({ profile: 'iec' });
const run = (input, profile) => { if (profile === 'iec') setIec(); else setPue(); return rtd.fn(Object.assign({ s: 'pt100', m: 'tr', T: 100, R: 138.51, Rl: 0, acc: 'none', accType: 'wire' }, input)); };

/* Rules loaded from data/normative/standards/gost-6651/rules/rtd.json. */
const rules = N.standardRule('pue', 'rtd').rules;
assert.equal(rules.nickel.A, 0.0054963);
assert.equal(rules.nickel.B, 6.7556e-6);
assert.equal(rules.nickel.C, 9.2004e-9);
assert.equal(rules.copper.nonlinear428.A, 0.00428);
assert.equal(rules.copper.nonlinear428.B, -6.2032e-7);
assert.equal(rules.copper.nonlinear428.C, 8.5154e-10);
assert.equal(rules.copper.nonlinear428.offsetC, 6.7);
assert.deepEqual(rules.nominalResistances, [10, 50, 100, 500, 1000]);
assert.deepEqual(rules.accuracyClasses.A.platinum, { wire: [-100, 450], film: [-30, 300] });
assert.deepEqual(rules.accuracyClasses.A.copper, [-50, 120]);
assert.deepEqual(rules.accuracyClasses.B.copper, [-50, 200]);
assert.deepEqual(rules.accuracyClasses.C.copper, [-180, 200]);
assert.deepEqual(rules.accuracyClasses.C.nickel, [-60, 180]);
assert.equal(rules.accuracyClasses.AA.platinum.wire[0], -50);
assert.equal(rules.elementGrades['W0.1'], 'AA');
assert.equal(rules.elementGrades['F0.6'], 'C');

/* Sensor labels separate Pt and П and include nickel. */
const sensors = rtd.f.find(f => f[0] === 's')[4];
const labelOf = key => (sensors.find(x => x[0] === key) || [])[1];
assert.match(labelOf('pt100'), /^Pt100 /);
assert.ok(!/100П/.test(labelOf('pt100')), 'Pt100 label does not conflate 100П');
assert.match(labelOf('pt100o'), /^100П .*0,00391/);
assert.ok(!/старая/i.test(labelOf('pt100o')), '100П is a current GOST 6651-2009 type, not an old graduation');
assert.match(labelOf('pt1000o'), /^1000П /);
assert.match(labelOf('pt50o'), /^50П /);
assert.match(labelOf('pt500o'), /^500П /);
assert.match(labelOf('cu100o'), /старая гр\. 23/);
assert.match(labelOf('ni100'), /^100Н /);
assert.match(labelOf('ni1000'), /^1000Н /);
assert.match(labelOf('cu100'), /^100М /);
assert.ok(sensors.some(x => x[0] === 'pt10o') && sensors.some(x => x[0] === 'ni10'), 'GOST nominal 10 Ω sensors exist');

/* НСХ values against GOST 6651-2009 Appendix A tables (for R0 = 100 Ω). */
const T100 = (key, t) => row(run({ s: key, m: 'tr', T: t }), 'Сопротивление датчика')[1];
const R100 = (key, r) => row(run({ s: key, m: 'rt', R: r }), 'Температура')[1];

close(T100('pt100', -100), 60.26, 0.01, 'Pt100 table A.1 at −100 °C');
close(T100('pt100o', 100), 139.11, 0.01, '100П table A.2 at 100 °C');
close(T100('pt100o', -100), 59.64, 0.01, '100П table A.2 at −100 °C');
close(T100('cu100', 100), 142.80, 0.005, '100М table A.3 at 100 °C');
close(T100('cu100', 200), 185.60, 0.005, '100М table A.3 at 200 °C');
close(T100('cu100', -50), 78.46, 0.01, '100М table A.3 at −50 °C');
close(T100('cu100', -100), 56.54, 0.01, '100М table A.3 at −100 °C');
close(T100('cu100', -180), 20.53, 0.01, '100М table A.3 at −180 °C');
close(T100('ni100', -60), 69.45, 0.01, '100Н table A.5 at −60 °C');
close(T100('ni100', 100), 161.72, 0.01, '100Н table A.5 at 100 °C');
close(T100('ni100', 180), 223.21, 0.01, '100Н table A.5 at 180 °C');
close(T100('cu100o', -50), 78.7, 0.001, 'old copper 0.00426 at −50 °C');
close(T100('cu100o', 200), 185.2, 0.001, 'old copper 0.00426 at 200 °C');
close(R100('cu100', 56.53608744), -100, 0.001, 'inverse copper at −100 °C');
close(R100('ni100', 161.7186), 100, 0.001, 'inverse nickel at 100 °C');
close(R100('ni100', 223.20628768), 180, 0.001, 'inverse nickel at 180 °C');
close(R100('pt100o', 139.1059), 100, 0.001, 'inverse 100П at 100 °C');

/* Accuracy classes under the PUE/GOST profile. */
{
  const ptAA = run({ s: 'pt100', T: 100, acc: 'AA', accType: 'wire' });
  assert.equal(row(ptAA, 'Класс точности ГОСТ 6651-2009')[1], 'AA');
  assert.equal(row(ptAA, 'Допуск класса при температуре 100.00 °C')[1], '±0.270');
  assert.equal(row(ptAA, 'Допустимый диапазон класса')[1], '-50…250 °C');
  assert.equal(row(ptAA, 'Допустимый диапазон класса')[3], 'ok');
  assert.match(row(ptAA, 'Основание')[1], /ГОСТ 6651-2009, таблица 2/);
  assert.match(row(ptAA, 'Допустимое сопротивление при этой температуре')[1], /^138\.4031…138\.6079$/);

  const ptFilmBad = run({ s: 'pt100', T: 200, acc: 'AA', accType: 'film' });
  assert.equal(row(ptFilmBad, 'Допустимый диапазон класса')[1], '0…150 °C');
  assert.equal(row(ptFilmBad, 'Допустимый диапазон класса')[3], 'bad');
  assert.ok(ptFilmBad.some(r => /вне диапазона действия класса/.test(String(r[1]))));

  const ptC = run({ s: 'pt100', T: 500, acc: 'C', accType: 'wire' });
  assert.equal(row(ptC, 'Допуск класса при температуре 500.00 °C')[1], '±5.600');
  assert.equal(row(ptC, 'Допустимый диапазон класса')[1], '-196…660 °C');

  const cuA = run({ s: 'cu100', T: 100, acc: 'A' });
  assert.equal(row(cuA, 'Допуск класса при температуре 100.00 °C')[1], '±0.350');
  assert.equal(row(cuA, 'Допустимый диапазон класса')[1], '-50…120 °C');
  const cuB = run({ s: 'cu100', T: 100, acc: 'B' });
  assert.equal(row(cuB, 'Допуск класса при температуре 100.00 °C')[1], '±0.800');
  const cuC = run({ s: 'cu100', T: -100, acc: 'C' });
  assert.equal(row(cuC, 'Допустимый диапазон класса')[1], '-180…200 °C');
  assert.equal(row(cuC, 'Допустимый диапазон класса')[3], 'ok');
  const cuAA = run({ s: 'cu100', T: 50, acc: 'AA' });
  assert.match(row(cuAA, 'Класс точности ГОСТ 6651-2009')[1], /не предусмотрен; доступны: A, B, C/);
  assert.ok(!row(cuAA, 'Допуск класса при температуре'));

  const niC = run({ s: 'ni100', T: 100, acc: 'C' });
  assert.equal(row(niC, 'Класс точности ГОСТ 6651-2009')[1], 'C');
  assert.equal(row(niC, 'Допуск класса при температуре 100.00 °C')[1], '±1.600');
  assert.equal(row(niC, 'Допустимый диапазон класса')[1], '-60…180 °C');
  const niA = run({ s: 'ni100', T: 50, acc: 'A' });
  assert.match(row(niA, 'Класс точности ГОСТ 6651-2009')[1], /не предусмотрен; доступны: C/);

  const oldCu = run({ s: 'cu100o', T: 100, acc: 'A' });
  assert.match(row(oldCu, 'Класс точности ГОСТ 6651-2009')[1], /не входит в таблицу 1 ГОСТ 6651-2009/);
  const special = run({ s: 'pt100', T: 100, acc: '2/3B' });
  assert.match(row(special, 'Класс точности ГОСТ 6651-2009')[1], /не входит в ГОСТ 6651-2009/);

  const aaFilmOk = run({ s: 'pt100', T: 100, acc: 'AA', accType: 'film' });
  assert.equal(row(aaFilmOk, 'Исполнение чувствительного элемента')[1], 'плёночный (F)');
  assert.equal(row(aaFilmOk, 'Допустимый диапазон класса')[1], '0…150 °C');
  assert.equal(row(aaFilmOk, 'Допустимый диапазон класса')[3], 'ok');
}

/* IEC profile still uses IEC 60751:2022 and does not show GOST rows. */
{
  const iecA = run({ s: 'pt100', T: 100, acc: 'A', accType: 'wire' }, 'iec');
  assert.equal(row(iecA, 'Класс точности IEC 60751')[1], 'A');
  assert.equal(row(iecA, 'Допуск класса при температуре 100.00 °C')[1], '±0.350');
  assert.ok(!row(iecA, 'Класс точности ГОСТ 6651-2009'));
  const iecCu = run({ s: 'cu100', T: 100, acc: 'A' }, 'iec');
  assert.ok(!row(iecCu, 'Допуск класса при температуре'));
}

/* Reference and help no longer claim 100П is only an old graduation. */
const refSrc = fs.readFileSync(path.join(src, 'ref_temp.js'), 'utf8');
const helpSrc = fs.readFileSync(path.join(src, 'help.js'), 'utf8');
assert.ok(!/старых датчиках 50П\/100П/.test(refSrc), 'reference corrects 100П attribution');
assert.ok(/ГОСТ 6651-2009/.test(refSrc) && /никел/i.test(refSrc), 'reference covers GOST 6651-2009 and nickel RTD');
assert.ok(!/старые градуировки/.test(helpSrc), 'help no longer calls 100П an old graduation');
console.log('ГОСТ 6651-2009: Pt/П/М/Н, НСХ меди и никеля, классы AA/A/B/C и диапазоны — PASS');
