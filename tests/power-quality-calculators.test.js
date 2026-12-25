'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { T, vals } = require('../src/core2.js');
const links = require('../src/tool-links.js');
const structure = require('../src/catalog-structure.js');

const get = id => T.find(tool => tool.id === id);
const row = (rows, label) => rows.find(r => r[0] === label);
const close = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol, `${a} differs from ${b}`);

// Section layout: quality tools are gathered in one subsection, compensation is separate.
assert.deepEqual(structure.subsectionIds('sil', 'Качество электроэнергии и распределение нагрузки'), ['phasebalance', 'voltage_imbalance', 'current_imbalance', 'harmonics_thd', 'neutral', 'power_quality_check']);
assert.deepEqual(structure.subsectionIds('sil', 'Компенсация реактивной мощности'), ['comp', 'capacitor_kvar']);
for (const id of ['phasebalance', 'voltage_imbalance', 'current_imbalance', 'harmonics_thd', 'neutral', 'power_quality_check']) assert.equal(get(id).s, 'sil', `${id} lives in the quality subsection`);

// 1. Harmonics THD with GOST 32144 limits and individual harmonic checks.
const thdTool = get('harmonics_thd');
const thdBase = thdTool.fn(vals(thdTool, { H: '3;4', H1: 100, mode: 'percent' }));
close(row(thdBase, 'THD')[1], 5);
assert.equal(row(thdBase, 'Проверка THDu по ГОСТ 32144-2013')[3], 'ok');
const thdHigh = thdTool.fn(vals(thdTool, { H: '7;8;9', orders: '5,7,11', un: '0.38' }));
close(row(thdHigh, 'THD')[1], Math.sqrt(49 + 64 + 81));
assert.equal(row(thdHigh, 'Проверка THDu по ГОСТ 32144-2013')[3], 'bad');
const thdOrders = thdTool.fn(vals(thdTool, { H: '3,4', orders: '5,7', un: '0.38' }));
assert.equal(row(thdOrders, 'Гармоника 5')[3], 'ok');
assert.equal(row(thdOrders, 'Гармоника 7')[3], 'ok');
const thdOrderBad = thdTool.fn(vals(thdTool, { H: '7,6', orders: '5,7', un: '0.38' }));
assert.equal(row(thdOrderBad, 'Гармоника 5')[3], 'bad');
assert.equal(row(thdOrderBad, 'Общая проверка отдельных гармоник напряжения')[3], 'bad');
const thdCurrent = thdTool.fn(vals(thdTool, { H: '20,15', kind: 'current' }));
assert.ok(String(row(thdCurrent, 'Примечание')[1]).includes('универсального предела THDi'));
assert.equal(thdTool.fn(vals(thdTool, { H: '3;4', orders: '5' }))[0][0], 'Ошибка ввода');
assert.equal(thdTool.fn(vals(thdTool, { H: '3;4', un: 'bad' }))[0][0], 'Ошибка ввода');
const thdNoLimit = thdTool.fn(vals(thdTool, { H: '5;7', orders: '5,7', un: '6-25' }));
assert.equal(row(thdNoLimit, 'Предел THDu по ГОСТ 32144-2013 (95 % времени)')[1], 5);

// 2. Voltage unbalance: line and phase modes, K2U and K0U.
const vi = get('voltage_imbalance');
const viLine = vi.fn(vals(vi, { utype: 'line', Uab: 400, Ubc: 395, Uca: 405, mode: 'mag', norm: 'iec' }));
close(row(viLine, 'Коэффициент обратной последовательности U₂/U₁')[1], (405 - 395) / (Math.sqrt(3) * 400) * 100);
assert.equal(row(viLine, 'Сравнение с выбранным критерием')[3], 'ok');
const viPhase = vi.fn(vals(vi, { utype: 'phase', Ua: 230, Ub: 230, Uc: 230, mode: 'phasor', a1: 0, a2: -120, a3: 120, norm: 'gost' }));
close(row(viPhase, 'Коэффициент несимметрии по нулевой последовательности K₀U')[1], 0, 1e-9);
assert.equal(row(viPhase, 'Сравнение K₀U с выбранным критерием')[3], 'ok');
const viPhaseBad = vi.fn(vals(vi, { utype: 'phase', Ua: 260, Ub: 220, Uc: 230, mode: 'phasor', a1: 0, a2: -120, a3: 120, norm: 'gost' }));
assert.equal(row(viPhaseBad, 'Сравнение с выбранным критерием')[3], 'bad');
assert.ok(row(viPhaseBad, 'Коэффициент несимметрии по нулевой последовательности K₀U')[1] > 0);
assert.equal(vi.fn(vals(vi, { utype: 'phase', Ua: 0 }))[0][0], 'Ошибка ввода');
assert.equal(vi.fn(vals(vi, { utype: 'bad' }))[0][0], 'Ошибка ввода');

// 3. Power quality summary.
const pq = get('power_quality_check');
const pqBase = pq.fn(vals(pq, {}));
assert.equal(row(pqBase, 'Общая оценка')[3], 'ok');
assert.equal(row(pqBase, 'Отклонение частоты')[1], 0);
assert.equal(row(pqBase, 'Проверка THDu')[3], 'ok');
const pqFreq = pq.fn(vals(pq, { f: 50.3 }));
assert.equal(row(pqFreq, 'Проверка частоты')[3], 'warn');
const pqFreqBad = pq.fn(vals(pq, { f: 50.6 }));
assert.equal(row(pqFreqBad, 'Проверка частоты')[3], 'bad');
const pqFreqIso = pq.fn(vals(pq, { system: 'isolated', f: 50.8 }));
assert.equal(row(pqFreqIso, 'Проверка частоты')[3], 'ok');
const pqVolt = pq.fn(vals(pq, { U1: 260 }));
close(row(pqVolt, 'Наибольшее положительное отклонение напряжения')[1], (260 - 230) / 230 * 100);
assert.equal(row(pqVolt, 'Проверка медленных отклонений напряжения')[3], 'bad');
const pqK2 = pq.fn(vals(pq, { K2U: 3 }));
assert.equal(row(pqK2, 'Проверка K₂U')[3], 'warn');
assert.equal(row(pq.fn(vals(pq, { K2U: 5 })), 'Проверка K₂U')[3], 'bad');
const pqThd = pq.fn(vals(pq, { THDu: 9 }));
assert.equal(row(pqThd, 'Проверка THDu')[3], 'warn');
assert.equal(row(pq.fn(vals(pq, { THDu: 13 })), 'Проверка THDu')[3], 'bad');
assert.equal(row(pq.fn(vals(pq, { un: '6-25', THDu: 6 })), 'Проверка THDu')[3], 'warn');
const pqFlicker = pq.fn(vals(pq, { Pst: 1.5 }));
assert.equal(row(pqFlicker, 'Проверка Pst')[3], 'bad');
assert.equal(pq.fn(vals(pq, { Unom: 0 }))[0][0], 'Ошибка ввода');
assert.equal(pq.fn(vals(pq, { un: 'bad' }))[0][0], 'Ошибка ввода');

// 4. Reactive power compensation: overcompensation and resonance.
const comp = get('comp');
const compBase = comp.fn(vals(comp, {}));
close(row(compBase, 'Мощность батареи Qc')[1], 100 * (Math.tan(Math.acos(0.7)) - Math.tan(Math.acos(0.95))));
close(row(compBase, 'Оценка резонансной гармоники hрез = √(Sk/Qc)')[1], Math.sqrt(10 * 1000 / row(compBase, 'Мощность батареи Qc')[1]));
assert.equal(row(compBase, 'Проверка перекомпенсации')[3], 'ok');
const compOver = comp.fn(vals(comp, { Pmin: 30 }));
assert.equal(row(compOver, 'Проверка перекомпенсации')[3], 'warn');
assert.ok(row(compOver, 'Реактивная мощность при минимальной нагрузке Pmin')[1] < 0);
const compRes = comp.fn(vals(comp, { Sk: 6 }));
assert.ok(row(compRes, 'Оценка резонансной гармоники hрез = √(Sk/Qc)')[1] < 10);
assert.equal(comp.fn(vals(comp, { Pmin: 0 }))[0][0], 'Ошибка ввода');

// 5. Linked calculations.
const phase = get('phasebalance');
const phaseWithVoltage = vals(phase, { U1: 230, U2: 225, U3: 235 });
const phaseLinks = links.forSource('phasebalance', phaseWithVoltage);
assert.deepEqual(phaseLinks.map(x => x.to).sort(), ['current_imbalance', 'neutral', 'voltage_imbalance']);
for (const l of phaseLinks) {
  const target = get(l.to);
  assert.ok(Array.isArray(target.fn(vals(target, l.prefill))), `phasebalance → ${l.to}`);
}
const viLink = phaseLinks.find(x => x.to === 'voltage_imbalance');
assert.equal(viLink.prefill.utype, 'phase');
assert.equal(viLink.prefill.Ua, 230);
const currentLink = links.forSource('current_imbalance', vals(get('current_imbalance'), {}));
assert.equal(currentLink[0].to, 'phasebalance');
assert.ok(Array.isArray(phase.fn(vals(phase, currentLink[0].prefill))));

// 6. Reference and normative attachments.
const refSrc = fs.readFileSync(path.join(__dirname, '..', 'src', 'ref_quality.js'), 'utf8');
assert.ok(refSrc.includes("id:'power_quality'") && refSrc.includes('ГОСТ 32144-2013') && refSrc.includes('IEC 61000-4-30'));
assert.ok(!/https?:\/\//.test(refSrc), 'quality reference has no external links');
assert.ok(!fs.existsSync(path.join(__dirname, '..', 'data', 'standards')), 'полные тексты стандартов не поставляются в публичной версии');

console.log('Качество электроэнергии: гармоники по ГОСТ 32144, несимметрия, сводная проверка, компенсация и связи — PASS');
