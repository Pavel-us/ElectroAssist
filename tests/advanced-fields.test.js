'use strict';
/* Advanced fields: selected overloaded calculators keep core inputs visible and
 * place secondary/coefficient/reference inputs under the shared «Расширенные поля»
 * mechanism (tool.adv + advOpen), without changing calculation results. */
const assert = require('node:assert/strict');
const path = require('node:path');
const ROOT = path.resolve(__dirname, '..');
const store = new Map();
global.localStorage = {
  getItem: k => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: k => store.delete(k)
};
global.window = global;
require(path.join(ROOT, 'src', 'iec-ampacity-db.js'));
const core = require(path.join(ROOT, 'src', 'core2.js'));
const { T, vals, applicableFields, fieldApplicable, fieldStaticActive, advancedFieldsChanged } = core;

const expected = {
  cable_sizing_full: ['xkm', 'kt', 'kg', 'kother', 'ikSource', 'ikSourceNote'],
  spd_select: ['UT', 'Utov', 'Imax', 'Ik', 'Isccr', 'Ifi', 'wire', 'dist', 'backup'],
  spd_check: ['wire', 'dist', 'sysVoltage', 'ovCat'],
  cable_overload_pue: ['voltageClass', 'serviceLife', 'iecIb', 'iecIn', 'iecIz', 'cycleVoltage', 'emIr'],
  motor_losses_iec_60034_2_2: ['Q', 'dth', 'J', 'nN', 'dndt'],
  load_cell_select: ['IZSR', 'pLC', 'candCls', 'Emax', 'nmax', 'vmin', 'Emin'],
  motor_starter_select: ['cos', 'eta', 'relayConn', 'tripClass', 'Isc', 'Icu'],
  power_quality_check: ['K2U', 'K0U', 'THDu', 'THDi', 'THDiLim', 'Pst', 'Plt', 'un'],
  cablemulti: ['k', 'Ik', 't', 'K', 'Smax'],
  motor_select: ['mount', 'frame', 'shaft', 'mass'],
  smith_predictor_sim: ['Km', 'taum', 'Lm', 'umin', 'umax', 'dt', 'duration'],
  distributed: ['rho', 'temp', 'L3', 'I3'],
  intrinsic_safety_loop_check: ['Co', 'Ci', 'Lo', 'Li', 'Lc', 'Ckm', 'Lkm'],
  transformer_parallel_compat: ['tol', 'tolRatio'],
  lighting_flux: ['hp', 'MF', 'z', 'etaMode', 'lumType', 'refl', 'eta', 'lamp', 'Nset'],
  bare_round_misc_ampacity_pue: ['windSpeed', 'solarRadiation', 'maxTempC', 'emissivity', 'absorption'],
  cablebywire: ['condT', 'xkm', 'group'],
  vfdreactor: ['drop', 'pwm', 'cable', 'motorU', 'motorI', 'motorP', 'motorF', 'insul'],
  cableparams: ['rho', 'temp', 'X', 'hours'],
  cable_ampacity_correct: ['kt', 'kg', 'ki'],
  motor_nec_430: ['LRC', 'tripClass', 'pueZone', 'pueStart', 'pueTrip', 'pueProtI'],
  bare_wire_ampacity_pue: ['windSpeed', 'solarRadiation', 'maxTempC', 'emissivity', 'absorption'],
  calibration_curve_points: ['x4', 'y4', 'x5', 'y5'],
  conduitfill: ['n2', 'd2', 'n3', 'd3'],
  cablebydrop: ['insul', 'T', 'xkm'],
  pipe_sizing_flow: ['friction', 'f', 'rough', 'K'],
  network_sc: ['rho', 'loop'],
  lightning_protection_screen: ['sepC3Case', 'sepC4Pos', 'sepC4L', 'sepC5Paths'],
  passive_component_network_select: ['series', 'tol', 'Ptotal', 'margin', 'V', 'I'],
  pid_closed_loop_sim: ['umin', 'umax', 'dt', 'duration'],
  winding_length_copper_r20: ['hs', 'y', 'ns', 'a', 'reserve'],
  winding_recalc_voltage: ['w1', 'd1', 'n1'],
  winding_from_stator_geometry: ['Bd', 'kw'],
  vfd_brake_resistor_select: ['eta', 'Ubrake', 'IbrakeMax', 'Rmin', 'Pres'],
  loop_voltage_budget: ['Rtx', 'Rbar', 'margin'],
  scale_verification_check: ['Imin', 'Imax'],
  wirelengthr: ['Rc', 'rho', 'alpha', 'parallel', 'path'],
  wiresectionr: ['Rc', 'rho', 'alpha', 'parallel', 'path'],
  asu_interposing_relay: ['plcMax', 'contactB', 'safety'],
  metrology_error_budget_full: ['lo', 'hi', 'uA', 'uB', 'k'],
  load_cell_calibration: ['Rc', 'Imax']
};

for (const [id, keys] of Object.entries(expected)) {
  const tool = T.find(t => t.id === id);
  assert.ok(tool, id + ' exists');
  assert.ok(Array.isArray(tool.adv) && tool.adv.length, id + ' has advanced fields');
  const fieldKeys = new Set(tool.f.map(f => f[0]));
  for (const key of tool.adv) assert.ok(fieldKeys.has(key), `${id}: advanced key ${key} exists in fields`);
  for (const key of keys) assert.ok(tool.adv.includes(key), `${id}: ${key} is in tool.adv`);
  const closed = vals(tool);
  const open = { ...closed, advOpen: true };
  for (const key of keys) {
    assert.equal(fieldApplicable(tool, closed, key), false, `${id}: ${key} hidden when advanced is closed`);
    assert.equal(fieldStaticActive(tool, closed, key), false, `${id}: ${key} is statically hidden while advanced is closed`);
    assert.equal(fieldStaticActive(tool, open, key), true, `${id}: ${key} becomes statically available when advanced is opened`);
  }
  /* Hidden secondary inputs do not change the default calculation result. */
  const before = tool.fn(vals(tool));
  const after = tool.fn(vals(tool, { advOpen: true }));
  assert.deepEqual(after.map(r => r[1]), before.map(r => r[1]), `${id}: opening advanced fields alone does not change results`);
}

/* The toggle marks hidden advanced fields that differ from their defaults. */
{
  const spd = T.find(t => t.id === 'spd_select');
  const defaults = vals(spd);
  assert.equal(advancedFieldsChanged(spd, defaults), false, 'default advanced values are not marked as changed');
  assert.equal(advancedFieldsChanged(spd, { ...defaults, UT: 5 }), true, 'changed advanced numeric value is detected');
  assert.equal(advancedFieldsChanged(spd, { ...defaults, backup: !defaults.backup }), true, 'changed advanced boolean value is detected');
  assert.equal(advancedFieldsChanged(spd, { ...defaults, UT: 0, backup: defaults.backup }), false, 'restoring defaults clears the marker');
  const scale = T.find(t => t.id === 'scale_verification_check');
  const scaleDefaults = vals(scale);
  assert.equal(advancedFieldsChanged(scale, scaleDefaults), false, 'empty optional advanced fields match defaults');
  assert.equal(advancedFieldsChanged(scale, { ...scaleDefaults, Imin: 999 }), true, 'filled optional advanced field is detected');
  const cable = T.find(t => t.id === 'cable_sizing_full');
  const cableDefaults = vals(cable);
  assert.equal(advancedFieldsChanged(cable, { ...cableDefaults, kt: cableDefaults.kt + 0.1 }), true, 'changed cable coefficient is detected');
  assert.equal(advancedFieldsChanged(T.find(t => t.id === 'power'), vals(T.find(t => t.id === 'power'))), false, 'tools without adv are never marked');
}

/* The shared UI renders the toggle for any tool declaring adv. */
const fs = require('node:fs');
const ui = fs.readFileSync(path.join(ROOT, 'src', 'ui.js'), 'utf8');
assert.match(ui, /advFieldsAvailable\(t\)/, 'UI exposes the advanced-fields toggle when tool.adv or estimateAdvanced is present');
assert.match(ui, /Array\.isArray\(t\.adv\)/, 'advanced-fields availability uses tool.adv');
assert.match(ui, /Расширенные поля/, 'UI uses the expected advanced-fields label');
assert.match(ui, /advToggleHtml/, 'UI renders advanced-fields toggle via helper');
assert.match(ui, /· изменены/, 'collapsed toggle shows that advanced fields are changed');
assert.match(ui, /syncAdvToggle\(t\)/, 'UI updates the advanced-fields marker after recalculation');
const html = fs.readFileSync(path.join(ROOT, 'src', 'index.html'), 'utf8');
assert.match(html, /\.adv-toggle\.has-changes/, 'advanced-fields marker has a visible style');

console.log(`Расширенные поля: ${Object.keys(expected).length} инструментов, второстепенные поля скрыты по умолчанию — PASS`);
