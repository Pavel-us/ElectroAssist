// IEC 60751:2022 accuracy classes for platinum resistance thermometers.
// Source: IEC 60751:2022, Table 2 (thermometers), clause 5.2.3.3 (special
// class 2/3B), clause 4.2 (Callendar-Van Dusen).
const assert = require('node:assert/strict');
const store = new Map();
global.localStorage = {
  getItem: k => store.has(k) ? store.get(k) : null,
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: k => store.delete(k)
};
global.window = global;
for (const f of ['iec-ampacity-db', 'iec-installation-catalog', 'pue-normative-data', 'motor-data', 'normative-extra-data', 'normative-extra', 'normative-links']) require('../src/' + f + '.js');
const { T } = require('../src/core2.js');
require('../src/normative.js');
require('../src/normative-tool-profiles.js');
const N = global.EANormative;
const rtd = T.find(t => t.id === 'rtd');
const row = (rows, prefix) => rows.find(r => String(r[0]).startsWith(prefix));
const A = 3.9083e-3, B = -5.775e-7, C = -4.183e-12;
const r100 = t => t >= 0 ? 100 * (1 + A * t + B * t * t) : 100 * (1 + A * t + B * t * t + C * (t - 100) * t ** 3);

assert.ok(rtd, 'RTD calculator exists');
assert.deepEqual(rtd.f.find(f => f[0] === 'acc')[4].map(x => x[0]), ['none', 'AA', 'A', 'B', 'C', '2/3B'], 'IEC 60751 Table 2 classes are selectable');
assert.deepEqual(rtd.f.find(f => f[0] === 'accType')[4].map(x => x[0]), ['wire', 'film'], 'wire-wound and film element ranges are selectable');

// --- Table 2, wire-wound element -------------------------------------------
N.save({ profile: 'iec' });
const a = rtd.fn({ s: 'pt100', m: 'tr', T: 100, R: 138.51, Rl: 0, acc: 'A', accType: 'wire' });
assert.equal(row(a, 'Класс точности IEC 60751')[1], 'A');
assert.equal(row(a, 'Допуск класса')[1], '±0.350', 'class A at 100 °C: 0.15 + 0.002·100');
assert.equal(row(a, 'Допустимый диапазон класса')[1], '-100…450 °C');
assert.match(row(a, 'Основание')[1], /IEC 60751:2022, Table 2/);
const expected = [r100(100 - 0.35), r100(100 + 0.35)].map(x => x.toFixed(4));
assert.equal(row(a, 'Допустимое сопротивление при этой температуре')[1], `${expected[0]}…${expected[1]}`);

const aa = rtd.fn({ s: 'pt100', m: 'tr', T: 100, R: 138.51, Rl: 0, acc: 'AA', accType: 'wire' });
assert.equal(row(aa, 'Допуск класса')[1], '±0.270', 'class AA at 100 °C: 0.1 + 0.0017·100');

const b = rtd.fn({ s: 'pt100', m: 'tr', T: -100, R: 60.25, Rl: 0, acc: 'B', accType: 'wire' });
assert.equal(row(b, 'Допуск класса')[1], '±0.800', 'class B uses |t|: 0.3 + 0.005·100');
assert.equal(row(b, 'Допустимый диапазон класса')[1], '-196…600 °C');

const c = rtd.fn({ s: 'pt100', m: 'tr', T: 500, R: 280.9, Rl: 0, acc: 'C', accType: 'wire' });
assert.equal(row(c, 'Допуск класса')[1], '±5.600', 'class C at 500 °C: 0.6 + 0.01·500');

// --- Film element has a narrower valid range --------------------------------
const filmOk = rtd.fn({ s: 'pt100', m: 'tr', T: 100, R: 138.51, Rl: 0, acc: 'AA', accType: 'film' });
assert.equal(row(filmOk, 'Допустимый диапазон класса')[1], '0…150 °C');
assert.equal(row(filmOk, 'Допустимый диапазон класса')[3], 'ok');
const filmOut = rtd.fn({ s: 'pt100', m: 'tr', T: 200, R: 175.86, Rl: 0, acc: 'AA', accType: 'film' });
assert.equal(row(filmOut, 'Допустимый диапазон класса')[3], 'bad', '200 °C is outside film class AA');
assert.ok(filmOut.some(r => /вне диапазона действия класса/.test(String(r[1]))), 'outside-range warning is explicit');
const wireOk = rtd.fn({ s: 'pt100', m: 'tr', T: 200, R: 175.86, Rl: 0, acc: 'AA', accType: 'wire' });
assert.equal(row(wireOk, 'Допустимый диапазон класса')[3], 'ok', '200 °C is inside wire-wound class AA');

// --- Special class 2/3B ------------------------------------------------------
const special = rtd.fn({ s: 'pt100', m: 'tr', T: 100, R: 138.51, Rl: 0, acc: '2/3B', accType: 'wire' });
assert.equal(row(special, 'Допуск класса')[1], '±0.530', '2/3B: 0.2 + 0.0033·100');
assert.match(row(special, 'Допустимый диапазон класса')[1], /диапазон назначает изготовитель/);
assert.equal(row(special, 'Допустимый диапазон класса')[3], 'warn');

// --- No substitution for copper, old graduations or another profile ---------
const copper = rtd.fn({ s: 'cu100', m: 'tr', T: 100, R: 142.8, Rl: 0, acc: 'A', accType: 'wire' });
assert.ok(!row(copper, 'Допуск класса'), 'IEC 60751 class is not applied to copper');
assert.match(row(copper, 'Класс точности IEC 60751')[1], /таблица IEC не подставляется/);
const old = rtd.fn({ s: 'pt100o', m: 'tr', T: 100, R: 139.106, Rl: 0, acc: 'A', accType: 'wire' });
assert.ok(!row(old, 'Допуск класса'), 'IEC 60751 class is not applied to the old α=0.00391 graduation');
assert.match(row(old, 'Класс точности IEC 60751')[1], /α = 0,00385/);

N.save({ profile: 'pue' });
const pue = rtd.fn({ s: 'pt100', m: 'tr', T: 100, R: 138.51, Rl: 0, acc: 'A', accType: 'wire' });
assert.ok(!row(pue, 'Класс точности IEC 60751'), 'PUE profile does not show IEC 60751 class rows');
assert.equal(row(pue, 'Класс точности ГОСТ 6651-2009')[1], 'A');
assert.equal(row(pue, 'Допуск класса при температуре 100.00 °C')[1], '±0.350');
assert.equal(row(pue, 'Допустимый диапазон класса')[1], '-100…450 °C');
assert.ok(row(pue, 'Сопротивление датчика'), 'the physical RTD conversion still works under PUE');
assert.ok(Math.abs(row(pue, 'Сопротивление датчика')[1] - 138.5055) < 0.001, 'PUE does not change the resistance-temperature result');

N.save({ profile: 'iec' });
const none = rtd.fn({ s: 'pt100', m: 'tr', T: 100, R: 138.51, Rl: 0, acc: 'none', accType: 'wire' });
assert.ok(!row(none, 'Класс точности IEC 60751'), 'no accuracy rows when the check is disabled');

console.log('IEC 60751:2022 accuracy classes: Table 2 AA/A/B/C, special 2/3B, wire/film ranges, no IEC/PUE substitution — PASS');
