'use strict';
/* Regression: the SPD check must not cite IEC 62305 when the PUE/GOST profile
 * is selected, and it must show only the normative table that belongs to the
 * selected profile. IEC 60364-4-44 Table 44.B is embedded for IEC; PUE/GOST has
 * no numeric Uc/Up table in the corpus, so the IEC table is not substituted. */
const assert = require('node:assert/strict');
const store = new Map();
global.localStorage = { getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
global.window = global;
require('../src/iec-ampacity-db.js');
const { T } = require('../src/core2.js');
require('../src/normative.js');
require('../src/normative-tool-profiles.js');

const TP = global.EANormativeToolProfiles;
const tool = T.find(t => t.id === 'spd_check');
assert.ok(tool, 'SPD check tool exists');
const row = (rows, label) => rows.find(r => r[0] === label);
const input = { Uc: 275, Umax: 253, Up: 1.5, Uw: 2.5, In: 20, Ireq: 10 };

/* PUE branch: its own references, no IEC 62305 limitation line. */
const pue = tool.fn({ ...input, normProfile: 'pue' });
assert.equal(row(pue, 'Норматив для расчёта')[1], 'ПУЭ / ГОСТ');
assert.ok(row(pue, 'ПУЭ 7.1.22'), 'PUE branch cites ПУЭ 7.1.22');
assert.ok(row(pue, 'ГОСТ Р 59789-2021 (МЭК 62305-3:2010, MOD), 6.2.4–6.2.5'), 'PUE branch cites the adopted GOST R 59789-2021');
assert.equal(row(pue, 'ГОСТ Р 50571.4.44-2019, таблица 443.2: Uw для 230/400 В (линия — нейтраль 300 В) по категориям IV / III / II / I')[1], '6 / 4 / 2.5 / 1.5', 'PUE branch uses GOST R 50571.4.44-2019 table 443.2');
assert.equal(row(pue, 'Требуемое Uw для категории II')[1], 2.5);
assert.equal(row(pue, 'Uw оборудования ≥ Uw,треб')[1], 'Выполняется');
assert.ok(!pue.some(r => String(r[1]).includes('Table 44.B')), 'PUE branch does not show the IEC Table 44.B');
assert.ok(!row(pue, 'Ограничение')[1].includes('по IEC 62305'), 'PUE limitation does not claim an IEC 62305 risk calculation');
assert.ok(!row(pue, 'Нормативная таблица Uc/Up'), 'PUE branch does not add a separate table-absence row');
const pueCatIV = tool.fn({ ...input, normProfile: 'pue', sysVoltage: '230/400', ovCat: 'IV' });
assert.equal(row(pueCatIV, 'Требуемое Uw для категории IV')[1], 6);
assert.equal(row(pueCatIV, 'Uw оборудования ≥ Uw,треб')[1], 'Не выполняется: принятое Uw ниже требуемого по ГОСТ Р 50571.4.44-2019, таблица 443.2');

/* IEC branch: Table 44.B is shown and 230/400 V category II requires 2.5 kV. */
const iec = tool.fn({ ...input, normProfile: 'iec', sysVoltage: '230/400', ovCat: 'II' });
assert.equal(row(iec, 'Норматив для расчёта')[1], 'IEC');
assert.equal(row(iec, 'IEC 60364-4-44, Table 44.B: Uw для 230/400 В (линия — нейтраль 300 В) по категориям IV / III / II / I')[1], '6 / 4 / 2.5 / 1.5');
assert.equal(row(iec, 'Требуемое Uw для категории II')[1], 2.5);
assert.equal(row(iec, 'Uw оборудования ≥ Uw,треб')[1], 'Выполняется');
assert.match(row(iec, 'Ограничение')[1], /по IEC 62305/);

/* A 2.5 kV equipment rating is insufficient in category IV (6 kV required). */
const iecCatIV = tool.fn({ ...input, normProfile: 'iec', sysVoltage: '230/400', ovCat: 'IV' });
assert.equal(row(iecCatIV, 'Требуемое Uw для категории IV')[1], 6);
assert.equal(row(iecCatIV, 'Uw оборудования ≥ Uw,треб')[1], 'Не выполняется: принятое Uw ниже требуемого по Table 44.B');

/* Explicit 120/208 V row and its 4 kV category IV value. */
const iec120 = tool.fn({ ...input, Uw: 4, normProfile: 'iec', sysVoltage: '120/208', ovCat: 'IV' });
assert.equal(row(iec120, 'Требуемое Uw для категории IV')[1], 4);
assert.equal(row(iec120, 'Uw оборудования ≥ Uw,треб')[1], 'Выполняется');

/* Invalid select values never reach the formula: the shared input guard refuses
 * them, so no default row can be shown as if it were the selected one. */
const iecInvalid = tool.fn({ ...input, normProfile: 'iec', sysVoltage: 'bad', ovCat: 'bad' });
assert.equal(iecInvalid.length, 1);
assert.equal(iecInvalid[0][0], 'Ошибка ввода');
assert.match(iecInvalid[0][1], /Недопустимое значение поля/);
assert.ok(!iecInvalid.some(r => String(r[0]).includes('Table 44.B')), 'no table row is substituted for an invalid choice');

/* Status metadata is profile-specific and never silently inherits the other standard. */
const pueStatus = TP.statusFor(tool, { normProfile: 'pue' });
assert.equal(pueStatus.available, true);
assert.ok(pueStatus.standards.some(s => s.standard.includes('ГОСТ Р 59789-2021')));
assert.ok(pueStatus.standards.some(s => s.standard.includes('ГОСТ Р 50571.4.44-2019')));
assert.ok(!pueStatus.standards.some(s => s.standard.includes('IEC 60364-4-44')));
const iecStatus = TP.statusFor(tool, { normProfile: 'iec' });
assert.equal(iecStatus.available, true);
assert.ok(iecStatus.standards.some(s => s.standard.includes('IEC 60364-4-44')));
assert.ok(!iecStatus.standards.some(s => s.standard.includes('ГОСТ Р 59789-2021')));

console.log('SPD check profile scoping and IEC 60364-4-44 Table 44.B — PASS');
