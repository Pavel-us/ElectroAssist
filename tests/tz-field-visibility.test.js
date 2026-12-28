'use strict';
/* The field set follows the selected normative or mode (clauses 4.1 and 4.3).
 *
 * For every instrument with a normative or mode selector the test checks:
 *   - the fields that the selected method does not use are hidden;
 *   - a hidden field neither changes the result nor blocks the calculation;
 *   - the method of the calculation follows the selected normative.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const { T, vals, fieldActive } = require('../src/core2.js');
const core = require('../src/core.js');
const registry = [].concat(T, core.T || []);
const tool = id => registry.find(t => t.id === id);
const signature = rows => (Array.isArray(rows) ? rows : []).map(r => (Array.isArray(r[0]) ? r[0] : r)).map(r => JSON.stringify(r)).join('|');

/* The instrument, the selector, the mode and the fields that the method of
 * this mode does not use. */
const CASES = [
  /* the normative is selected in the calculation itself */
  { id: 'mccb_calibration_csa_5_16', selector: 'normProfile', mode: 'pue', hidden: ['tripType'] },
  { id: 'voltage_imbalance', selector: 'norm', mode: 'iec', hidden: ['limit'] },
  { id: 'voltage_imbalance', selector: 'norm', mode: 'nema', hidden: ['limit'] },
  { id: 'motor_nec_430', selector: 'normProfile', mode: 'iec', hidden: ['pueZone', 'pueStart', 'pueTrip', 'pueProtI', 'LRC'] },
  { id: 'motor_nec_430', selector: 'normProfile', mode: 'pue', hidden: ['hp', 'V', 'tripClass', 'coord'] },
  /* the mode inside the calculation */
  { id: 'cv_battery', selector: 'mode', mode: 'ah2wh', hidden: ['Wh'] },
  { id: 'cv_battery', selector: 'mode', mode: 'wh2ah', hidden: ['Ah'] },
  { id: 'capacitor_kvar', selector: 'mode', mode: 'q2c', hidden: ['C'] },
  { id: 'capacitor_kvar', selector: 'mode', mode: 'c2q', hidden: ['Q'] },
  { id: 'joule_heat', selector: 'mode', mode: 'irt', hidden: ['P', 'V'] },
  { id: 'joule_heat', selector: 'mode', mode: 'vpt', hidden: ['I', 'R'] },
  { id: 'signal_scaling_diagnostics', selector: 'type', mode: '4_20', hidden: ['slo', 'shi'] },
  { id: 'signal_scaling_diagnostics', selector: 'type', mode: 'custom', hidden: ['under', 'over'] },
  { id: 'ammeter_burden_resistance', selector: 'mode', mode: 'burden', hidden: ['U'] },
  { id: 'ammeter_burden_resistance', selector: 'mode', mode: 'series', hidden: ['Usrc'] },
  { id: 'ammeter_burden_resistance', selector: 'mode', mode: 'shunt', hidden: ['Usrc', 'Rin'] },
  { id: 'temperature_correction_expansion', selector: 'mode', mode: 'resistance', hidden: ['L0', 'lambda', 'x', 'k'] },
  { id: 'temperature_correction_expansion', selector: 'mode', mode: 'expansion', hidden: ['R0', 'alpha', 'x', 'k'] },
  { id: 'temperature_correction_expansion', selector: 'mode', mode: 'sensor', hidden: ['R0', 'alpha', 'L0', 'lambda'] },
  { id: 'selectivity_check', selector: 'method', mode: 'energy', hidden: ['Ik', 'td', 'tu', 'margin'] },
  { id: 'selectivity_check', selector: 'method', mode: 'point', hidden: ['It2down', 'It2up'] },
  { id: 'rs485_modbus_timing', selector: 'mode', mode: 'physical', hidden: ['framing', 'registers', 'respTime', 'timeout'] },
  { id: 'rs485_modbus_timing', selector: 'mode', mode: 'timing', hidden: ['length', 'ul', 'ulFail'] },
  { id: 'measurement_circuit_design', selector: 'mode', mode: 'shunt', hidden: ['U', 'Rin', 'Rtop', 'Rbot', 'L', 'S', 'mat', 'Vmin'] },
  { id: 'measurement_circuit_design', selector: 'mode', mode: 'divider', hidden: ['I', 'target', 'L', 'S', 'mat', 'Vmin'] },
  { id: 'measurement_circuit_design', selector: 'mode', mode: 'loading', hidden: ['I', 'target', 'Rbot', 'L', 'S', 'mat', 'Vmin'] },
  { id: 'measurement_circuit_design', selector: 'mode', mode: 'loop', hidden: ['target', 'Rin', 'Rtop', 'Rbot'] },
  { id: 'cable_routing_planner', selector: 'kind', mode: 'vfd', hidden: ['nearPower', 'parallel', 'cross'] },
  { id: 'cable_routing_planner', selector: 'kind', mode: 'analog', hidden: ['shield'] },
  { id: 'cable_routing_planner', selector: 'kind', mode: 'power', hidden: ['nearPower', 'parallel', 'cross', 'shield'] },
  /* селекторы моделей и методов в электронных расчётах */
  { id: 'lc', selector: 'solve', mode: 'f', hidden: ['f'] },
  { id: 'lc', selector: 'solve', mode: 'L', hidden: ['L'] },
  { id: 'lc', selector: 'solve', mode: 'C', hidden: ['C'] },
  { id: 'indmeas', selector: 'method', mode: 'half', hidden: ['R1', 'VR1', 'VL1', 'RL'] },
  { id: 'indmeas', selector: 'method', mode: 'shunt', hidden: ['R', 'Rs', 'k'] },
  { id: 'cv_freq', selector: 'mode', mode: 'freq', hidden: ['pu'] },
  { id: 'cv_freq', selector: 'mode', mode: 'p2f', hidden: ['u'] },
  { id: 'cv_freq', selector: 'mode', mode: 'f2p', hidden: ['pu'] },
  { id: 'network_sc', selector: 'mode', mode: 'three', hidden: ['R1d', 'RQ', 'Rs', 'd12'] },
  { id: 'network_sc', selector: 'mode', mode: 'double-earth', hidden: ['Ssc', 'L', 'nw', 'RQ', 'Rs'] },
  { id: 'network_sc', selector: 'mode', mode: 'earth-wire', hidden: ['U', 'Ssc', 'R1d', 'Rs', 'd12'] },
  { id: 'network_sc', selector: 'mode', mode: 'cable-r1', hidden: ['U', 'Ssc', 'R1d', 'nw', 'd12'] },
  { id: 'network_sc', selector: 'mode', mode: 'cable-r3', hidden: ['U', 'Ssc', 'R1d', 'nw', 'RQ'] },
  { id: 'spd_check', selector: 'kind', mode: 'power', hidden: ['sigUmax', 'sigUc', 'sigLpz', 'sigCat'] },
  { id: 'spd_check', selector: 'kind', mode: 'signal', hidden: ['Uc', 'Umax', 'Up', 'Uw', 'sysVoltage', 'ovCat'] },
  { id: 'lightning_protection_screen', selector: 'method', mode: 'separation', hidden: ['h', 'offset', 'areaL', 'areaW', 'downStep'] },
  { id: 'lvlvol', selector: 'sh', mode: 'vc', hidden: ['a', 'b'] },
  { id: 'lvlvol', selector: 'sh', mode: 'hc', hidden: ['b'] },
  { id: 'lvlvol', selector: 'sh', mode: 'rc', hidden: ['D'] },
  { id: 'lvlvol', selector: 'sh', mode: 'sp', hidden: ['a', 'b'] },
  { id: 'rtd', selector: 'm', mode: 'rt', hidden: ['T'] },
  { id: 'rtd', selector: 'm', mode: 'tr', hidden: ['R'] },
  { id: 'tc', selector: 'm', mode: 'mt', hidden: ['T'] },
  { id: 'tc', selector: 'm', mode: 'tm', hidden: ['E'] },
  { id: 'ntc', selector: 'm', mode: 'rt', hidden: ['T'] },
  { id: 'ntc', selector: 'm', mode: 'tr', hidden: ['R'] },
  { id: 'lvlrange', selector: 'm', mode: 'lm', hidden: ['I'] },
  { id: 'lvlrange', selector: 'm', mode: 'ml', hidden: ['L'] },
  { id: 'hydro', selector: 'm', mode: 'ph', hidden: ['p'] },
  { id: 'hydro', selector: 'm', mode: 'hp', hidden: ['h'] }
];

for (const testCase of CASES){
  const current = tool(testCase.id);
  assert.ok(current, testCase.id + ' is in the registry');
  const label = testCase.id + ' [' + testCase.selector + '=' + testCase.mode + ']';
  const input = Object.assign({}, vals(current, {}), testCase.input || {}, { [testCase.selector]: testCase.mode });
  for (const key of testCase.hidden){
    assert.ok(current.f.some(f => f[0] === key), label + ': the field ' + key + ' exists');
    assert.ok(current.show && current.show[key], label + ': the field ' + key + ' has a visibility rule');
    assert.equal(fieldActive(current, input, key), false, label + ': the field ' + key + ' is hidden');
  }
  /* A hidden field does not change the result and does not block it. */
  const base = current.fn(vals(current, input));
  const baseSignature = signature(base);
  assert.ok(base.length, label + ': the calculation returns a result');
  for (const key of testCase.hidden){
    const broken = current.fn(vals(current, Object.assign({}, input, { [key]: NaN })));
    assert.equal(signature(broken), baseSignature, label + ': the hidden field ' + key + ' does not change the result');
    assert.ok(!broken.some(r => /^(Ошибка|Ошибка ввода|Ошибка расчёта|Проверка исходных данных|Расчёт не выполнен|Расчёт остановлен)$/.test(String(r[0]))),
      label + ': the hidden field ' + key + ' does not block the calculation');
  }
}

/* The SPD voltage/category fields are active for both IEC and PUE/GOST: GOST R 50571.4.44-2019 has table 443.2. */
{
  const spd = tool('spd_check');
  const iecInput = vals(spd, { normProfile: 'iec' });
  assert.equal(fieldActive(spd, iecInput, 'sysVoltage'), true, 'IEC profile shows the system-voltage field');
  assert.equal(fieldActive(spd, iecInput, 'ovCat'), true, 'IEC profile shows the overvoltage-category field');
  const pueInput = vals(spd, { normProfile: 'pue' });
  assert.equal(fieldActive(spd, pueInput, 'sysVoltage'), true, 'PUE/GOST profile shows the system-voltage field for GOST R 50571.4.44-2019 table 443.2');
  assert.equal(fieldActive(spd, pueInput, 'ovCat'), true, 'PUE/GOST profile shows the overvoltage-category field');
}

/* The method of the calculation follows the selected normative: the duplicate
 * selector of the instrument itself is gone. */
{
  const mccb = tool('mccb_calibration_csa_5_16');
  assert.ok(!mccb.f.some(f => f[0] === 'norm'), 'the automatic breaker has no second normative selector');
  const pue = mccb.fn(vals(mccb, { normProfile: 'pue', In: 100 }));
  const iec = mccb.fn(vals(mccb, { normProfile: 'iec', In: 100 }));
  assert.ok(pue.some(r => /ГОСТ IEC 60947-2-2021/.test(String(r[1]))), 'PUE/GOST profile uses ГОСТ IEC 60947-2-2021 calibration table');
  assert.ok(!pue.some(r => /Норматив не реализован/.test(String(r[0]))), 'PUE/GOST profile is calculated instead of refusing');
  assert.ok(iec.some(r => /1,05/.test(String(r[1]))), 'the IEC method reports the conventional current');
  const egc = tool('nec_egc_250_122');
  assert.ok(!egc.f.some(f => f[0] === 'norm'), 'the grounding conductor has no second normative selector');
  const iecEgc = egc.fn(vals(egc, { normProfile: 'iec', Ik: 1000, t: 0.2, mat: 'cu', place: 'out', ins: 'PVC' }));
  assert.ok(iecEgc.some(r => /Коэффициент k/.test(String(r[0]))), 'the IEC method calculates the section by Ik and t');
}

/* The interface applies the same rules as the calculation core. */
{
  const ui = fs.readFileSync(path.join(ROOT, 'src', 'ui.js'), 'utf8');
  assert.ok(ui.includes('function fieldVisible'), 'the interface applies the declarative visibility');
  assert.ok(/spec\.in!==undefined/.test(ui), 'the interface supports the list form of the rule');
  assert.ok(!/t\.id==='kty84'\?t\.v\.mod/.test(ui), 'the special case of the interface is replaced by the declarative rule');
}

console.log('ТЗ видимость полей: набор полей следует за нормативом и режимом, скрытые поля не влияют на результат — PASS');
