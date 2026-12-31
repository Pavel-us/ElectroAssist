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
const run = (input, profile) => { if (profile === 'iec') setIec(); else setPue(); return rtd.fn(Object.assign({ s: 'pt100', m: 'tr', T: 100, R: 138.51, Rl: 0, U: 0.2, wires: '3', insR: 100, selfRise: 0, I: 0, Rint: 0, acc: 'none', accType: 'wire' }, input)); };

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

/* Appendix V: acceptance/rejection with expanded uncertainty. */
{
  const ptR = t => 100 * (1 + 3.9083e-3 * t - 5.775e-7 * t * t + (t < 0 ? -4.183e-12 * (t - 100) * t ** 3 : 0));
  const verdictRow = rows => row(rows, 'Вердикт по ГОСТ 6651-2009, приложение В');
  const accepted = run({ m: 'verify', s: 'pt100', T: 100, R: ptR(100.2), U: 0.1, acc: 'A', accType: 'wire' });
  close(row(accepted, 'Отклонение от НСХ ΔT')[1], 0.2, 1e-4, 'ΔT of measured Pt100 at 100.2 °C');
  assert.match(verdictRow(accepted)[1], /Годен/);
  assert.equal(verdictRow(accepted)[3], 'ok');
  assert.match(row(accepted, 'Основание вердикта')[1], /приложение В \(справочное\)/);
  assert.match(row(accepted, 'Интервал отклонения ΔT − U … ΔT + U')[1], /^0\.100…0\.300$/);
  const uSide = row(accepted, 'Примечание к неопределённости U');
  assert.ok(uSide, 'single U field is explained as the deciding party uncertainty');
  assert.match(uSide[1], /приёмка — неопределённость изготовителя\/поверителя/);
  assert.match(uSide[1], /браковка — неопределённость потребителя/);
  assert.equal(uSide[4].kind, 'note');
  const blocks = require('../src/result-blocks.js');
  const acceptedStatus = blocks.resultStatus(accepted);
  assert.equal(acceptedStatus.status, 'ok', 'side-of-decision note does not turn the verdict into a warning');
  assert.equal(acceptedStatus.warnings, 0);

  const rejected = run({ m: 'verify', s: 'pt100', T: 100, R: ptR(100.5), U: 0.1, acc: 'A', accType: 'wire' });
  assert.match(verdictRow(rejected)[1], /Брак/);
  assert.equal(verdictRow(rejected)[3], 'bad');

  const grey = run({ m: 'verify', s: 'pt100', T: 100, R: ptR(100.3), U: 0.1, acc: 'A', accType: 'wire' });
  assert.match(verdictRow(grey)[1], /Неопределённость/);
  assert.equal(verdictRow(grey)[3], 'warn');

  const noClass = run({ m: 'verify', s: 'pt100', T: 100, R: ptR(100.2), U: 0.1, acc: 'none' });
  assert.match(verdictRow(noClass)[1], /Выберите класс точности/);
  assert.equal(verdictRow(noClass)[3], 'warn');

  const badClass = run({ m: 'verify', s: 'cu100', T: 100, R: 142.8, U: 0.1, acc: 'AA' });
  assert.match(verdictRow(badClass)[1], /не применим/);
  assert.equal(verdictRow(badClass)[3], 'warn');

  const outRange = run({ m: 'verify', s: 'pt100', T: 200, R: ptR(200.2), U: 0.1, acc: 'AA', accType: 'film' });
  assert.match(verdictRow(outRange)[1], /вне диапазона действия класса/);

  const badU = run({ m: 'verify', s: 'pt100', T: 100, R: ptR(100.2), U: -0.1, acc: 'A' });
  assert.equal(badU[0][0], 'Ошибка ввода');
  assert.match(String(badU[0][1]), /Расширенная неопределённость/);

  /* Figure V.1 example: class AA at 0 °C, tolerance ±0.10 °C, U = 0.03 °C. */
  const figCase = delta => run({ m: 'verify', s: 'pt100', T: 0, R: ptR(delta), U: 0.03, acc: 'AA', accType: 'wire' });
  assert.equal(verdictRow(figCase(-0.04))[3], 'ok', 'figure V.1: −0.04 °C accepted');
  assert.equal(verdictRow(figCase(0.09))[3], 'warn', 'figure V.1: 0.09 °C indeterminate');
  assert.equal(verdictRow(figCase(0.12))[3], 'warn', 'figure V.1: 0.12 °C indeterminate');
  assert.equal(verdictRow(figCase(0.15))[3], 'bad', 'figure V.1: 0.15 °C rejected');
  /* Exact boundary convention: acceptance inclusive, rejection strictly outside. */
  assert.equal(verdictRow(figCase(0.07))[3], 'ok', 'acceptance boundary |ΔT| + U = tolerance is inclusive');
  assert.equal(verdictRow(figCase(-0.07))[3], 'ok', 'negative acceptance boundary is inclusive');
  assert.equal(verdictRow(figCase(0.13))[3], 'warn', 'rejection boundary |ΔT| − U = tolerance is not a rejection');
  assert.equal(verdictRow(figCase(0.14))[3], 'bad', 'deviation fully outside tolerance is rejected');

  /* Negative branch of the Callendar–Van Dusen curve and inverse. */
  close(R100('pt100', ptR(-50)), -50, 1e-6, 'Pt100 inverse at −50 °C uses the quartic branch');
  close(R100('pt100', 80.3063), -50, 0.001, 'rounded Pt100 value at −50 °C is not shifted by the quadratic approximation');
  close(R100('pt100', ptR(-200)), -200, 1e-6, 'Pt100 inverse at −200 °C');
  const negVerify = run({ m: 'verify', s: 'pt100', T: -50, R: ptR(-50), U: 0.1, acc: 'AA', accType: 'wire' });
  close(row(negVerify, 'Температура по НСХ (из измеренного сопротивления)')[1], -50, 1e-6, 'negative verification temperature');
  assert.equal(row(negVerify, 'Допуск класса при температуре -50.00 °C')[1], '±0.185');
  assert.equal(verdictRow(negVerify)[3], 'ok');

  /* Nonzero line resistance shifts the result into the indeterminate zone. */
  const withLine = run({ m: 'verify', s: 'pt100', T: 100, R: 138.51, Rl: 0.1, U: 0.2, acc: 'AA', accType: 'wire' });
  close(row(withLine, 'Отклонение от НСХ ΔT')[1], -0.25178, 1e-4, 'line drop ΔT');
  assert.equal(verdictRow(withLine)[3], 'warn');
  assert.match(verdictRow(withLine)[1], /Неопределённость/);

  /* Resistance without line outside the standard range is an input error, not a verdict. */
  const below = run({ m: 'verify', s: 'pt100', T: 100, R: 10, Rl: 0, U: 0.2, acc: 'AA' });
  assert.equal(below[0][0], 'Ошибка ввода');
  assert.equal(below[0][4].code, 'rtd.error.resistance_range');
  assert.match(String(below[0][1]), /вне диапазона НСХ/);
  const belowByLine = run({ m: 'verify', s: 'pt100', T: 100, R: ptR(-200) + 0.05, Rl: 0.1, U: 0.2, acc: 'AA' });
  assert.equal(belowByLine[0][0], 'Ошибка ввода');
  const above = run({ m: 'verify', s: 'pt100', T: 100, R: ptR(850) + 1, Rl: 0, U: 0.2, acc: 'AA' });
  assert.equal(above[0][0], 'Ошибка ввода');
  const belowRt = run({ m: 'rt', s: 'pt100', R: 10, Rl: 0, U: 0.2, acc: 'none' });
  assert.equal(belowRt[0][0], 'Ошибка ввода');
  assert.equal(belowRt[0][4].code, 'rtd.error.resistance_range');
  const atMin = run({ m: 'rt', s: 'pt100', R: ptR(-200), Rl: 0, U: 0.2, acc: 'none' });
  assert.ok(!atMin.some(r => r[0] === 'Ошибка ввода'), 'the exact lower standard boundary remains valid');
  close(row(atMin, 'Температура')[1], -200, 1e-6, 'Pt100 inverse at the lower standard boundary');

  setIec();
  const iecVerify = rtd.fn({ s: 'pt100', m: 'verify', T: 100, R: ptR(100.2), Rl: 0, U: 0.1, acc: 'A', accType: 'wire' });
  assert.match(row(iecVerify, 'Вердикт по допуску с учётом расширенной неопределённости')[1], /Годен/);
  setPue();
}

/* Insulation resistance, self-heating, measuring current and wiring checks. */
{
  const ins25 = run({ m: 'req', s: 'pt100', T: 25, insR: 50, acc: 'none' });
  assert.equal(row(ins25, 'Минимальное сопротивление изоляции по ГОСТ 6651-2009, таблица 4')[1], '100 МОм (15…35 °C)');
  assert.equal(row(ins25, 'Проверка сопротивления изоляции')[1], 'Не выполняется');
  assert.equal(row(ins25, 'Проверка сопротивления изоляции')[3], 'bad');
  assert.match(row(ins25, 'Напряжение измерения сопротивления изоляции')[1], /100 В DC/);

  const ins200 = run({ m: 'req', s: 'pt100', T: 200, insR: 20, acc: 'none' });
  assert.equal(row(ins200, 'Минимальное сопротивление изоляции по ГОСТ 6651-2009, таблица 4')[1], '20 МОм (100…250 °C)');
  assert.equal(row(ins200, 'Проверка сопротивления изоляции')[3], 'ok');
  assert.match(row(ins200, 'Напряжение измерения сопротивления изоляции')[1], /10…50 В DC/);
  const skippedNote = row(ins200, 'Примечание по объёму проверки');
  assert.ok(skippedNote, 'explicit note about skipped checks when accuracy class is not checked');
  assert.match(skippedNote[1], /Класс допуска не проверялся/);
  assert.match(skippedNote[1], /самонагрева по п\. 6\.1 пропущена/);
  assert.match(skippedNote[1], /критерий 20 % требует класс/);
  const blocks = require('../src/result-blocks.js');
  const insStatus = blocks.resultStatus(ins200);
  assert.equal(insStatus.status, 'ok', 'skipped-check note does not turn the result into a warning');
  assert.equal(insStatus.warnings, 0);
  assert.equal(insStatus.notes, 1);
  const invalidClass = run({ m: 'req', s: 'cu100', T: 50, insR: 100, acc: 'AA' });
  assert.match(row(invalidClass, 'Примечание по объёму проверки')[1], /Класс допуска не применён/);
  assert.match(row(invalidClass, 'Примечание по объёму проверки')[1], /самонагрева по п\. 6\.1 пропущена/);

  const ins300 = run({ m: 'req', s: 'pt100', T: 300, insR: 1.9, acc: 'none' });
  assert.equal(row(ins300, 'Минимальное сопротивление изоляции по ГОСТ 6651-2009, таблица 4')[1], '2 МОм (251…450 °C)');
  assert.equal(row(ins300, 'Проверка сопротивления изоляции')[3], 'bad');

  const ins500 = run({ m: 'req', s: 'pt100', T: 500, insR: 0.4, acc: 'none' });
  assert.equal(row(ins500, 'Минимальное сопротивление изоляции по ГОСТ 6651-2009, таблица 4')[1], '0.5 МОм (451…650 °C)');
  assert.equal(row(ins500, 'Проверка сопротивления изоляции')[3], 'bad');

  const ins700 = run({ m: 'req', s: 'pt100', T: 700, insR: 0.2, acc: 'none' });
  assert.equal(row(ins700, 'Минимальное сопротивление изоляции по ГОСТ 6651-2009, таблица 4')[1], '0.2 МОм (651…850 °C)');
  assert.equal(row(ins700, 'Проверка сопротивления изоляции')[3], 'ok');

  const insGap = run({ m: 'req', s: 'pt100', T: 50, insR: 100, acc: 'none' });
  assert.match(row(insGap, 'Минимальное сопротивление изоляции по ГОСТ 6651-2009, таблица 4')[1], /100 МОм .*норму не задаёт.*консервативно/);
  assert.equal(row(insGap, 'Минимальное сопротивление изоляции по ГОСТ 6651-2009, таблица 4')[3], 'warn');
  assert.match(row(insGap, 'Оговорка по таблице 4 ГОСТ 6651-2009')[1], /35 < t < 100/);
  assert.equal(row(insGap, 'Проверка сопротивления изоляции')[3], 'ok');
  const insGapFail = run({ m: 'req', s: 'pt100', T: 50, insR: 50, acc: 'none' });
  assert.equal(row(insGapFail, 'Проверка сопротивления изоляции')[3], 'bad');

  const selfOk = run({ m: 'req', s: 'pt100', T: 100, acc: 'A', selfRise: 0.02, wires: '3' });
  close(row(selfOk, 'Допустимый прирост сопротивления от самонагрева (20 % допуска класса)')[1], 0.0265496, 1e-5, '20 % of class A tolerance at 100 °C');
  assert.equal(row(selfOk, 'Проверка самонагрева по ГОСТ 6651-2009, 6.1')[1], 'Выполняется');
  assert.ok(row(selfOk, 'Прирост температуры от самонагрева')[1] > 0);
  assert.ok(!row(selfOk, 'Примечание по объёму проверки'), 'no skipped-check note when class and self-heating are checked');

  const selfFail = run({ m: 'req', s: 'pt100', T: 100, acc: 'A', selfRise: 0.05, wires: '3' });
  assert.equal(row(selfFail, 'Проверка самонагрева по ГОСТ 6651-2009, 6.1')[1], 'Не выполняется');
  assert.equal(row(selfFail, 'Проверка самонагрева по ГОСТ 6651-2009, 6.1')[3], 'bad');
  assert.match(row(selfFail, 'Примечание к проверке самонагрева')[1], /3\.17/);
  assert.match(row(selfFail, 'Примечание к проверке самонагрева')[1], /20 % допуска/);

  const selfNoClass = run({ m: 'req', s: 'pt100', T: 100, acc: 'none', selfRise: 0.05 });
  assert.match(row(selfNoClass, 'Проверка самонагрева по ГОСТ 6651-2009, 6.1')[1], /Выберите класс точности/);

  const cur2 = run({ m: 'req', s: 'pt100', T: 25, acc: 'none', I: 2 });
  assert.equal(row(cur2, 'Измерительный ток датчика')[3], 'warn');
  assert.ok(row(cur2, 'Рекомендация по измерительному току'), 'current recommendation is shown when accuracy class is not checked');
  assert.match(row(cur2, 'Рекомендация по измерительному току')[1], /4–20 мА/);
  assert.match(row(cur2, 'Рекомендация по измерительному току')[1], /через чувствительный элемент/);
  const cur2Class = run({ m: 'req', s: 'pt100', T: 25, acc: 'A', I: 2 });
  assert.ok(row(cur2Class, 'Рекомендация по измерительному току'), 'current recommendation does not depend on accuracy class');
  const cur1 = run({ m: 'req', s: 'pt100', T: 25, acc: 'none', I: 1 });
  assert.ok(!row(cur1, 'Рекомендация по измерительному току'));
  const cur1000 = run({ m: 'req', s: 'pt1000', T: 25, acc: 'none', I: 2 });
  assert.ok(!row(cur1000, 'Рекомендация по измерительному току'), '1 mA recommendation is specific to 100 Ω sensors');

  const wire2 = run({ m: 'req', s: 'pt100', T: 25, acc: 'A', wires: '2' });
  assert.equal(row(wire2, 'Двухпроводная схема для классов AA/A')[1], 'Не допускается по ГОСТ 6651-2009, п. 6.2.');
  assert.equal(row(wire2, 'Двухпроводная схема для классов AA/A')[3], 'bad');
  const wire3 = run({ m: 'req', s: 'pt100', T: 25, acc: 'A', wires: '3' });
  assert.ok(!row(wire3, 'Двухпроводная схема для классов AA/A'));

  const rintBad = run({ m: 'req', s: 'pt100', T: 25, acc: 'B', wires: '2', Rint: 0.15 });
  assert.equal(row(rintBad, 'Допустимое сопротивление внутренних проводов (0,1 % R0)')[1], 0.1);
  assert.equal(row(rintBad, 'Проверка сопротивления внутренних проводов')[3], 'bad');
  const rintOk = run({ m: 'req', s: 'pt100', T: 25, acc: 'B', wires: '2', Rint: 0.05 });
  assert.equal(row(rintOk, 'Проверка сопротивления внутренних проводов')[3], 'ok');
  assert.match(row(rintOk, 'Электрическая прочность изоляции по ГОСТ 6651-2009, 6.9')[1], /наземного и водного транспорта/);
}

/* Reference and help no longer claim 100П is only an old graduation. */
const refSrc = fs.readFileSync(path.join(src, 'ref_temp.js'), 'utf8');
const helpSrc = fs.readFileSync(path.join(src, 'help.js'), 'utf8');
assert.ok(!/старых датчиках 50П\/100П/.test(refSrc), 'reference corrects 100П attribution');
assert.ok(/ГОСТ 6651-2009/.test(refSrc) && /никел/i.test(refSrc), 'reference covers GOST 6651-2009 and nickel RTD');
assert.ok(!/старые градуировки/.test(helpSrc), 'help no longer calls 100П an old graduation');
console.log('ГОСТ 6651-2009: Pt/П/М/Н, НСХ меди и никеля, классы AA/A/B/C и диапазоны — PASS');
