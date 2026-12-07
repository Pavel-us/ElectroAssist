'use strict';
/* Regression: selecting IEC must not show PUE 1.7.4 values as IEC.
 * IEC 60364-5-54:2011 Table 54.1 is used for covered materials/profiles and
 * uncovered combinations are refused explicitly. */
const assert = require('node:assert/strict');
const store = new Map();
global.localStorage = { getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
global.window = global;
require('../src/iec-ampacity-db.js');
const { T } = require('../src/core2.js');
require('../src/normative.js');
require('../src/normative-tool-profiles.js');

const TP = global.EANormativeToolProfiles;
const tool = T.find(t => t.id === 'earth_electrode_min_pue');
assert.ok(tool, 'earth electrode minimum-size tool exists');
const row = (rows, label) => rows.find(r => r[0] === label);

/* The default material is covered by both PUE and IEC. */
assert.equal(tool.f.find(([k]) => k === 'mat')[2], 'steel-galv', 'default earth electrode material is covered by both standards');

/* PUE branch keeps its own table. */
const pue = tool.fn({ mat: 'steel-galv', prof: 'round-v', dia: 14, normProfile: 'pue' });
assert.equal(row(pue, 'Наименьшие размеры (ПУЭ 1.7.4)')[1], 'диаметр 12 мм', 'PUE branch keeps the PUE 1.7.4 minimum');
assert.equal(row(pue, 'Проверка диаметра')[1], 'Выполняется', 'PUE 12 mm minimum accepts 14 mm');

/* A 14 mm galvanized rod passes PUE (12 mm) but fails IEC (16 mm). */
const iec = tool.fn({ mat: 'steel-galv', prof: 'round-v', dia: 14, normProfile: 'iec' });
assert.equal(row(iec, 'Наименьшие размеры (IEC 60364-5-54, табл. 54.1)')[1], 'диаметр 16 мм');
assert.equal(row(iec, 'Проверка диаметра')[1], 'Не выполняется: диаметр меньше наименьшего', 'IEC branch does not reuse the PUE 12 mm minimum');
assert.match(row(iec, 'Покрытие')[1], /45 мкм/);

/* Strip values differ as well. */
const iecStrip = tool.fn({ mat: 'steel-galv', prof: 'rect', normProfile: 'iec' });
assert.equal(row(iecStrip, 'Наименьшие размеры (IEC 60364-5-54, табл. 54.1)')[1], 'сечение 90 мм², толщина 3 мм');
const pueStrip = tool.fn({ mat: 'steel-galv', prof: 'rect', normProfile: 'pue' });
assert.equal(row(pueStrip, 'Наименьшие размеры (ПУЭ 1.7.4)')[1], 'сечение 75 мм², толщина 3 мм');

/* Copper: 12 mm vertical rod / 25 mm² horizontal wire; higher values with LPS. */
const iecCopper = tool.fn({ mat: 'copper', prof: 'round', dia: 12, area: 25, normProfile: 'iec' });
const copperMin = row(iecCopper, 'Наименьшие размеры (IEC 60364-5-54, табл. 54.1)')[1];
assert.match(copperMin, /12 мм/);
assert.match(copperMin, /25 мм²/);
assert.equal(row(iecCopper, 'Проверка диаметра')[1], 'Выполняется');
assert.equal(row(iecCopper, 'Проверка сечения')[1], 'Выполняется');
assert.match(row(iecCopper, 'Молниезащита')[1], /15 мм/);
assert.match(row(iecCopper, 'Молниезащита')[1], /50 мм²/);

/* Copper rope: 25 mm² and 1.7 mm strand (PUE uses 35 mm² / 1.8 mm). */
const iecRope = tool.fn({ mat: 'copper', prof: 'rope', area: 25, normProfile: 'iec' });
assert.equal(row(iecRope, 'Наименьшие размеры (IEC 60364-5-54, табл. 54.1)')[1], 'сечение 25 мм², диаметр проволоки 1,7 мм');
assert.equal(row(iecRope, 'Диаметр проволоки каната')[1], '1,7 мм');

/* Table 54.1 does not cover bare black steel in soil: refuse, do not use PUE. */
const black = tool.fn({ mat: 'steel-black', prof: 'round-v', dia: 16, normProfile: 'iec' });
assert.ok(black.some(r => r[3] === 'warn'), 'uncovered IEC combination is flagged');
assert.ok(!black.some(r => String(r[1]).includes('диаметр 16 мм')), 'PUE value is not presented as the IEC minimum');
assert.match(row(black, 'Статус')[1], /не устанавливает/);
assert.match(row(black, 'Что учесть')[1], /бетон/);

/* The per-calculation status points at the implemented IEC table. */
const status = TP.statusFor(tool, { normProfile: 'iec' });
assert.equal(status.available, true, 'IEC is advertised as available for this calculation');
assert.match(status.message, /IEC 60364-5-54/);
assert.match(status.message, /таблица 54\.1/);

/* Global IEC selection reaches the base calculation through the wrapper. */
global.EANormative.save({ profile: 'iec' });
const globalIec = tool.fn({ mat: 'steel-galv', prof: 'round-v', dia: 14 });
assert.equal(row(globalIec, 'Наименьшие размеры (IEC 60364-5-54, табл. 54.1)')[1], 'диаметр 16 мм', 'global IEC selection uses the IEC branch');

console.log('Earth electrode IEC 60364-5-54 Table 54.1: profile-specific values and explicit refusal — PASS');
