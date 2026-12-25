const assert = require('node:assert/strict');
const fs = require('node:fs');
const normative = fs.readFileSync('src/normative.js', 'utf8');
const registry = JSON.parse(fs.readFileSync('data/normative/registry.json', 'utf8'));
const ui = fs.readFileSync('src/ui.js', 'utf8');
const css = fs.readFileSync('src/index.html', 'utf8');
const core = require('../src/core.js');
const core2 = require('../src/core2.js');

// Normative dependency is an explicit registry, not a display-name heuristic.
assert.match(normative, /function relevant\(t\)\{return requirementsFor\(t\)\.length>0\}/);
assert.match(normative, /Explicit dependency registry/);

// Pure mathematical conversion: no standard profile required.
const meter = core.T.find(t => t.id === 'meter');
assert.ok(meter, 'pulse-counter power tool exists');
assert.equal(meter.fn({ N: 100, t: 60, A: 1000 })[0][1], 6);
assert.doesNotMatch(JSON.stringify(registry.topics), /"meter"/,
  'pulse-counter power must not be registered as normative-dependent');

// The comprehensive cable selector/tool must remain present and explicitly norm-dependent.
const full = core2.T.find(t => t.id === 'cable_sizing_full');
assert.ok(full, 'comprehensive cable sizing tool must not be removed');
assert.match(full.n, /Комплексный подбор кабеля/);
const topics = JSON.stringify(registry.topics);
for (const id of ['cable_sizing_full','cablemulti','cablebybreaker','cablebywire','cablebydrop',
  'cable_ampacity_correct','cable_protect','cablethermal','cable_max_length_ik',
  'network_sc','selectivity_check','motor_coordination_check','motor_mpcb_select',
  'lightning_protection_screen','dpflow_iso5167_equation','rtd','tc','pcal',
  'metrology_error_budget_full']) {
  assert.ok(Object.values(registry.topics).some(t => t.ids.includes(id)), `normative dependency missing for ${id}`);
}
for (const id of ['cable_sizing_full','cablemulti','cablebybreaker','cablebywire','cablebydrop']) {
  assert.ok(JSON.stringify(registry).includes(id), `${id} must have a normative profile selector`);
}

// Output units remain visually separated from result values.
assert.match(ui, /class="result-value"/);
assert.match(ui, /class="unit-select result-unit" data-out-unit=/);
assert.match(css, /\.result-value\{display:flex;flex-direction:column/);
assert.match(css, /\.result-unit\{margin:0;max-width:100%/);
console.log('Normative selector registry + cable-tool preservation + meter 6 kW + result-unit layout: PASS');
