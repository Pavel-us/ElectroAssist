'use strict';
// NAMUR NE43 loop diagnostics: 4–20 mA working range, 3.6–21 mA technically
// usable range, configurable thresholds, explicit zones and no fault-cause claim
// from a single current value.
const assert = require('node:assert/strict');
const core = require('../src/core.js');
const { T } = require('../src/core2.js');
const NE43 = core.NE43;

assert.ok(NE43, 'NE43 profile is exported by the core');
assert.equal(NE43.nominalLow, 4);
assert.equal(NE43.nominalHigh, 20);
assert.equal(NE43.usableLow, 3.6);
assert.equal(NE43.usableHigh, 21);

const zone = (mA, opt) => NE43.classify(mA, opt);
assert.equal(zone(3.5).key, 'low_fault');
assert.equal(zone(3.6).key, 'low_undefined', '3.6 mA is the lower edge of the undefined zone, not a fault');
assert.equal(zone(4).key, 'working');
assert.equal(zone(12).key, 'working');
assert.equal(zone(20).key, 'working');
assert.equal(zone(20.5).key, 'high_undefined');
assert.equal(zone(21).key, 'high_undefined', '21 mA is the upper edge of the undefined zone, not a fault');
assert.equal(zone(21.5).key, 'high_fault');

// Editable thresholds are part of the profile; they are not fixed universal values.
assert.equal(zone(3.7, { lowFault: 3.8, lowWork: 4, highWork: 20, highFault: 20.5 }).key, 'low_fault');
assert.equal(zone(20.3, { lowFault: 3.8, lowWork: 4, highWork: 20, highFault: 20.5 }).key, 'high_undefined');
assert.equal(zone(20.6, { lowFault: 3.8, lowWork: 4, highWork: 20, highFault: 20.5 }).key, 'high_fault');
assert.ok(zone(12, { lowFault: 5, lowWork: 4, highWork: 20, highFault: 21 }).error, 'invalid threshold order is rejected');
assert.ok(zone(NaN).error, 'non-finite current is rejected');

const byId = id => T.find(t => t.id === id);
const row = (rows, label) => rows.find(r => r[0] === label);

const ma = byId('signal_scaling_diagnostics');
assert.ok(ma, '4–20 mA loop calculator exists');
const maAt = (I, under = 3.6, over = 21) => ma.fn({ mode: 'signal_to_eng', type: '4_20', slo: 4, shi: 20, elo: 0, ehi: 100, x: I, under, over });
assert.equal(row(maAt(12), 'Результат преобразования')[1], 50);
assert.equal(row(maAt(12), 'Зона сигнала')[1], 'рабочая зона');
assert.equal(row(maAt(3.5), 'Зона сигнала')[1], 'низкий аварийный уровень');
assert.equal(row(maAt(3.6), 'Зона сигнала')[1], 'ниже рабочего диапазона (неопределённая зона)');
assert.equal(row(maAt(4), 'Зона сигнала')[1], 'рабочая зона');
assert.equal(row(maAt(20), 'Зона сигнала')[1], 'рабочая зона');
assert.equal(row(maAt(20.5), 'Зона сигнала')[1], 'выше рабочего диапазона (неопределённая зона)');
assert.equal(row(maAt(21), 'Зона сигнала')[1], 'выше рабочего диапазона (неопределённая зона)');
assert.equal(row(maAt(21.5), 'Зона сигнала')[1], 'высокий аварийный уровень');
assert.equal(row(maAt(3.7, 3.8, 20.5), 'Зона сигнала')[1], 'низкий аварийный уровень');
assert.equal(row(maAt(20.3, 3.8, 20.5), 'Зона сигнала')[1], 'выше рабочего диапазона (неопределённая зона)');
assert.equal(row(maAt(20.6, 3.8, 20.5), 'Зона сигнала')[1], 'высокий аварийный уровень');
assert.equal(maAt(12, 5, 21)[0][0], 'Ошибка порогов', 'invalid thresholds stop the loop calculation');
const maLow = JSON.stringify(maAt(3.5));
assert.ok(!/обрыв/.test(maLow), 'a low current does not assert an open circuit as a proven cause');
assert.ok(/нельзя установить причину/.test(maLow), 'the limitation explicitly refuses a single-value fault diagnosis');

const sig = byId('signal_scaling_diagnostics');
assert.ok(sig, 'signal scaling diagnostics calculator exists');
const sigAt = (x, under = 3.6, over = 21) => sig.fn({ mode: 'signal_to_eng', type: '4_20', slo: 4, shi: 20, elo: 0, ehi: 100, x, under, over });
assert.equal(row(sigAt(12), 'Результат преобразования')[1], 50);
assert.equal(row(sigAt(12), 'Зона сигнала')[1], 'рабочая зона');
assert.equal(row(sigAt(3.5), 'Зона сигнала')[1], 'низкий аварийный уровень');
assert.equal(row(sigAt(3.6), 'Зона сигнала')[1], 'ниже рабочего диапазона (неопределённая зона)');
assert.equal(row(sigAt(20.5), 'Зона сигнала')[1], 'выше рабочего диапазона (неопределённая зона)');
assert.equal(row(sigAt(21.5), 'Зона сигнала')[1], 'высокий аварийный уровень');
assert.equal(row(sigAt(3.7, 3.8, 20.5), 'Зона сигнала')[1], 'низкий аварийный уровень');
assert.ok(row(sigAt(12), 'Пороги NE43'), 'the active NE43 thresholds are shown');
assert.equal(sigAt(12, 5, 21)[0][0], 'Ошибка порогов', 'invalid thresholds stop the signal calculation');
const reverse = sig.fn({ mode: 'eng_to_signal', type: '4_20', slo: 4, shi: 20, elo: 0, ehi: 100, x: 50, under: 3.6, over: 21 });
assert.equal(row(reverse, 'Результат преобразования')[1], 12, 'reverse scaling still returns the loop current');
assert.equal(row(reverse, 'Зона сигнала')[1], 'рабочая зона');

console.log('NAMUR NE43 loop diagnostics: 4–20 mA working range, 3.6–21 mA usable range, configurable zones, no single-value fault claim — PASS');

// Browser boot: core2.js receives its dependencies through a plain object when
// `module` is absent. A missing NE43 entry there used to make the signal tool
// stop with an internal calculation error only in the browser, while Node tests
// passed. Load both scripts the same way a browser does and run the tool.
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '../src/core.js'), 'utf8') + '\n' +
  fs.readFileSync(path.join(__dirname, '../src/lighting-data.js'), 'utf8') + '\n' +
  fs.readFileSync(path.join(__dirname, '../src/core2.js'), 'utf8') +
  '\n;globalThis.__EA_T=T;globalThis.__EA_NE43=NE43;';
const context = vm.createContext({ console });
vm.runInContext(source, context);
assert.ok(context.__EA_NE43, 'NE43 is available to core2.js in browser-style loading');
const browserSig = context.__EA_T.find(t => t.id === 'signal_scaling_diagnostics');
assert.ok(browserSig, 'signal diagnostics is registered in browser-style loading');
const browserRows = browserSig.fn({ mode: 'signal_to_eng', type: '4_20', slo: 4, shi: 20, elo: 0, ehi: 100, x: 12, under: 3.6, over: 21 });
assert.equal(browserRows[0][0], 'Результат преобразования', 'browser-style loading does not throw an internal error');
assert.equal(browserRows.find(r => r[0] === 'Зона сигнала')[1], 'рабочая зона');
console.log('NAMUR NE43 browser-style boot: core2.js receives NE43, signal tool calculates — PASS');
