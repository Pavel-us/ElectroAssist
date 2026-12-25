'use strict';
/* Stage 2A regression: approved 11 sections, 62 subsections, 212 calculation IDs,
 * 5 diagnostic workflows, the controlled 32-tag vocabulary and curated Wiki links. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const structure = require('../src/catalog-structure.js');
const tags = require('../src/tool-tags.js');
const relations = require('../src/catalog-relations.js');
const source = name => fs.readFileSync(path.join(__dirname, '..', 'src', name), 'utf8');
const sandbox = { window: {}, console };
vm.createContext(sandbox);
/* motor-catalog.js и cable-catalog-panel.js регистрируют инструменты каталогов до
 * защитных обёрток core2.js, как и в index.html: данные каталога, затем модуль, затем core2. */
vm.runInContext(source('core.js') + '\n' + source('lighting-data.js') + '\n' + source('motor-catalog-data.js') + '\n' + source('motor-catalog.js') + '\n' + source('cable-catalog-panel.js') + '\n' + source('transformer-catalog-panel.js') + '\n' + source('vfd-catalog-panel.js') + '\n' + source('vfd-accessories-panel.js') + '\n' + source('core2.js') + '\n' + source('diagnostics.js') + '\nwindow.__T=T;window.__SEC=SEC;', sandbox);
const T = sandbox.window.__T;
const SEC = sandbox.window.__SEC;

const approved = ['sil', 'mot', 'trafo', 'cab', 'prot', 'kip', 'asu', 'el', 'dg', 'met', 'cv', 'fot'];
const expectedCounts = { sil: 23, mot: 33, trafo: 7, cab: 32, prot: 21, kip: 34, asu: 22, el: 26, dg: 5, met: 11, cv: 30, fot: 16 };
const faultIds = ['fault_vfd', 'fault_plc', 'fault_kip', 'fault_network', 'fault_all'];

assert.deepEqual(structure.SECTIONS.map(section => section.key), approved, 'approved section order is stable');
assert.deepEqual(structure.ALL.map(section => section.key), approved.slice(0, 7).concat('faults', approved.slice(7)), 'menu order puts diagnostics between АСУ ТП и автоматизация and Электроника и электрические цепи');
assert.equal(structure.SECTIONS.length, 12, 'exactly 12 calculation sections');
assert.equal(structure.SECTIONS.reduce((count, section) => count + section.subsections.length, 0), 68, 'exactly 68 subsections');
assert.equal(structure.CALCULATION_COUNT, 260, 'exactly 260 calculation tools');
assert.equal(structure.CALCULATION_IDS.length, 260, 'calculation ID map is complete');
assert.deepEqual(structure.counts(), expectedCounts, 'section distribution matches the approved structure');
assert.deepEqual(structure.FAULT_IDS, faultIds, 'five diagnostic workflows stay outside the 260 calculations');
assert.equal(new Set(structure.CALCULATION_IDS).size, 260, 'no duplicate calculation IDs');
assert.equal(new Set(structure.FAULT_IDS).size, 5, 'no duplicate diagnostic IDs');

const calculations = T.filter(tool => tool.s !== 'faults');
const faults = T.filter(tool => tool.s === 'faults');
assert.equal(calculations.length, 260, 'registry exposes 260 calculation tools');
assert.equal(faults.length, 5, 'registry keeps five diagnostic workflows');
assert.deepEqual(Array.from(faults, tool => tool.id).sort(), faultIds.slice().sort(), 'diagnostic IDs are preserved');
for (const tool of calculations) {
  assert.equal(structure.sectionOf(tool.id), tool.s, `${tool.id}: registry section matches the catalog map`);
  assert.ok(structure.subsectionOf(tool.id), `${tool.id}: tool belongs to a subsection`);
}
for (const id of faultIds) {
  assert.equal(structure.entry(id).section, 'faults', `${id}: diagnostic entry is registered separately`);
  assert.equal(tags.tagsFor(id).length, 0, `${id}: diagnostic workflow is not counted in the 32-tag calculation map`);
}

assert.deepEqual(Object.keys(SEC), approved.concat('faults'), 'SEC exposes 12 calculation sections plus the diagnostic area');
assert.ok(SEC.faults, 'diagnostic area metadata is registered separately');
assert.ok(!SEC.drv, 'the obsolete nested Drives section is removed');
for (const key of approved) {
  assert.equal(SEC[key][0], structure.sectionTitle(key), `${key}: displayed section title matches the approved map`);
  assert.match(SEC[key][1], /^#[0-9a-f]{6}$/i, `${key}: section colour is preserved`);
}

const moves = {
  mov: 'prot', earth: 'prot', loop: 'prot', loop2: 'prot', uzosel: 'prot', uzotest: 'prot', spd_check: 'prot',
  movcode: 'el',
  start: 'mot', vfdreactor: 'mot', vfd: 'mot', accel: 'mot', vfd_brake_resistor_select: 'mot', vfd_filter_select: 'mot',
  enc: 'asu',
  vl_earthing_limit_pue: 'prot', fire_zone_ip_pue: 'prot', earth_electrode_min_pue: 'prot', nec_egc_250_122: 'prot',
  wirelengthr: 'cab', wiresectionr: 'cab', wireRls: 'cab', conductor_heat: 'cab',
  temperature_correction_expansion: 'met'
};
assert.equal(Object.keys(moves).length, 24, 'all 24 approved moves are covered');
for (const [id, section] of Object.entries(moves)) {
  const tool = T.find(item => item.id === id);
  assert.ok(tool, `${id}: moved tool still exists`);
  assert.equal(tool.s, section, `${id}: moved to ${section}`);
  assert.ok(structure.subsectionOf(id), `${id}: has an approved subsection`);
}

assert.equal(tags.TAGS.length, 32, 'exactly 32 approved tags');
assert.equal(new Set(tags.TAGS.map(tag => tag.id)).size, 32, 'tag IDs are unique');
assert.equal(new Set(tags.TAGS.map(tag => tag.label)).size, 32, 'tag labels are unique');
assert.equal(Object.keys(tags.BY_TOOL).length, 260, 'all 260 calculation tools have tag entries');
const used = new Set();
for (const tool of calculations) {
  const list = tags.tagsFor(tool.id);
  assert.ok(list.length > 0, `${tool.id}: at least one controlled tag`);
  for (const tag of list) {
    assert.ok(tags.LABELS[tag], `${tool.id}: tag ${tag} exists in the controlled vocabulary`);
    used.add(tag);
  }
}
assert.equal(used.size, 32, 'every approved tag is used by at least one tool');

const crossSection = [
  ['mov', 'movcode'], ['loop', 'cablelength'], ['wirelengthr', 'microohm4w'],
  ['conductor_heat', 'insul'], ['enc', 'vfd'], ['vl_earthing_limit_pue', 'vl_min_section_pue'],
  ['temperature_correction_expansion', 'rtd'], ['signal_scaling_diagnostics', 'scale']
];
for (const [a, b] of crossSection) {
  assert.ok(relations.related(a).includes(b), `${a} links to ${b}`);
  assert.ok(relations.related(b).includes(a), `${b} links back to ${a}`);
  assert.notEqual(structure.sectionOf(a), structure.sectionOf(b), `${a} ↔ ${b} is a cross-section Wiki link`);
}
assert.equal(structure.sectionOf('spd_check'), structure.sectionOf('spd_select'), 'SPD pair is kept in one protection section');
assert.ok(relations.related('spd_check').includes('spd_select'), 'SPD pair keeps a curated link');
for (const id of Object.keys(relations.BY_ID)) {
  assert.ok(T.some(tool => tool.id === id), `Wiki relation references registered ID ${id}`);
  for (const other of relations.related(id)) assert.ok(T.some(tool => tool.id === other), `${id}: relation ${other} exists`);
}

console.log('Catalog structure: 12 sections, 68 subsections, 260 calculations, 5 diagnostics, 24 moves, 32 tags and cross-section Wiki links PASS');
