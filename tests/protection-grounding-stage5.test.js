'use strict';
/* Этап 5: КЗ, защита, заземление и термическая стойкость.
 * Проверяем IEC 543.1.3 (минимальное сечение PE вне кабеля), полное покрытие
 * таблиц 54.1/1.7.4 и формализацию остальных этапов как принятых границ. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'src');
const store = new Map();
global.localStorage = {
  getItem: k => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: k => store.delete(k)
};
global.window = global;
for (const f of ['iec-ampacity-db', 'iec-installation-catalog', 'pue-normative-data', 'motor-data', 'iec-motor-data', 'normative-extra-data', 'normative-extra', 'normative-links']) require(path.join(SRC, f + '.js'));
require(path.join(SRC, 'core.js'));
require(path.join(SRC, 'normative.js'));
const core2 = require(path.join(SRC, 'core2.js'));
global.T = core2.T;
require(path.join(SRC, 'normative-tool-profiles.js'));

const tool = id => core2.T.find(t => t.id === id);
const row = (rows, label) => rows.find(r => r[0] === label);
const vals = (id, input) => core2.vals(tool(id), input);

/* IEC 60364-5-54:2011, 543.1.3 — minimum separately laid protective conductor. */
{
  const t = tool('nec_egc_250_122');
  const required = rows => row(rows, 'Требуемое сечение PE (не менее)')?.[1];
  const noMech = t.fn(vals('nec_egc_250_122', { normProfile: 'iec', Sph: 1.5, place: 'out', mat: 'cu', mech: 'no' }));
  assert.equal(required(noMech), 4, 'Cu outside cable without mechanical protection: at least 4 mm²');
  assert.equal(row(noMech, 'Минимальное сечение отдельно проложенного PE по IEC 60364-5-54, 543.1.3')?.[1], 4);
  assert.match(String(row(noMech, 'Основание IEC 543.1.3')?.[1]), /2,5 мм² Cu.*4 мм² Cu.*16 мм² Al/);
  const withMech = t.fn(vals('nec_egc_250_122', { normProfile: 'iec', Sph: 1.5, place: 'out', mat: 'cu', mech: 'yes' }));
  assert.equal(required(withMech), 2.5, 'Cu outside cable with mechanical protection: at least 2.5 mm²');
  const al = t.fn(vals('nec_egc_250_122', { normProfile: 'iec', Sph: 1.5, place: 'out', mat: 'al', mech: 'no' }));
  assert.equal(required(al), 16, 'Al outside cable: at least 16 mm²');
  const inside = t.fn(vals('nec_egc_250_122', { normProfile: 'iec', Sph: 10, place: 'in', mat: 'cu' }));
  assert.equal(required(inside), 10, 'inside cable 543.1.3 does not set a separate mechanical minimum');
  assert.equal(row(inside, 'Минимальное сечение отдельно проложенного PE по IEC 60364-5-54, 543.1.3'), undefined);
  assert.match(String(row(noMech, 'Источник')?.[1]), /543\.1\.3/);
}

/* Registry/backlog: both fixed grounding tools are mapped, all stage-5 residuals
 * have explicit accepted-boundary reasons, and no actionable stage-5 debt remains. */
{
  const registry = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/normative/registry.json'), 'utf8'));
  for (const id of ['earth_electrode_min_pue', 'nec_egc_250_122']) {
    const refs = registry.tools[id].references;
    assert.ok(refs, id + ' has tool-specific references');
    for (const p of ['iec', 'pue']) {
      assert.ok(refs[p] && /^Реализован/.test(refs[p].embedded), `${id}/${p} begins with a completed scope statement`);
    }
    assert.equal(registry.tools[id].acceptedBoundaries, undefined, id + ' has no accepted boundary');
  }
  execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'normative-backlog.js')], { stdio: 'pipe' });
  const report = JSON.parse(fs.readFileSync(path.join(ROOT, '.local-reports', 'normative-backlog.json'), 'utf8'));
  const stage5 = report.tools.filter(t => t.stages.includes(5));
  assert.equal(stage5.filter(t => t.open.length).length, 0, 'stage 5 has no actionable open tools');
  assert.equal(report.counts.openStages[5] || 0, 0, 'openStages[5] is empty');
  for (const id of ['earth_electrode_min_pue', 'nec_egc_250_122']) {
    const t = report.tools.find(item => item.id === id);
    assert.equal(t.status, 'mapped', id + ' is mapped in the backlog');
  }
  const accepted5 = stage5.filter(t => t.accepted.length);
  assert.ok(accepted5.length >= 30, `stage 5 residuals are recorded as accepted boundaries (${accepted5.length})`);
  for (const t of accepted5) {
    for (const entry of t.accepted) {
      assert.ok(['accepted-boundary', 'accepted-refusal'].includes(entry.kind), t.id + ': accepted kind');
      assert.ok(entry.reason.trim().length >= 60, t.id + ': accepted reason is specific');
    }
  }
  for (const [id, profiles] of Object.entries({
    mcb: ['iec', 'pue'],
    cable_sizing_full: ['iec', 'pue'],
    cable_protect: ['iec', 'pue'],
    spd_check: ['iec', 'pue'],
    spd_select: ['iec', 'pue'],
    selectivity_check: ['iec'],
    busbar: ['pue'],
    conductor_heat: ['pue'],
    mccb_calibration_csa_5_16: ['iec', 'pue'],
    contactor_test_iec_60947_4: ['iec', 'pue'],
    overload_relay_iec_60947_4_1: ['iec', 'pue']
  })) {
    const rec = registry.tools[id] && registry.tools[id].acceptedBoundaries;
    assert.ok(rec, id + ' has acceptedBoundaries');
    for (const p of profiles) assert.equal(rec[p]?.kind, 'accepted-boundary', `${id}/${p} is an accepted boundary`);
  }
}

console.log('Этап 5: КЗ, защита, заземление и термическая стойкость (IEC 543.1.3, покрытие PE/электродов, принятые границы) — PASS');
