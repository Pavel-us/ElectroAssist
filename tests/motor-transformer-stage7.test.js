'use strict';
/* Этап 7: трансформаторы, двигатели, аппараты.
 * Закрываем actionable-остатки: подбор двигателя, режимы S1–S10,
 * превышение температуры обмоток, потери крупных машин и фильтры ЧРП. */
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
const { T, vals } = require(path.join(SRC, 'core2.js'));
const N = require(path.join(SRC, 'normative.js'));
require(path.join(SRC, 'normative-tool-profiles.js'));
const TP = global.EANormativeToolProfiles;

const tool = id => {
  const t = T.find(x => x.id === id);
  assert.ok(t, id + ' exists');
  return t;
};
const row = (rows, label) => rows.find(r => r[0] === label);
const value = (rows, label) => row(rows, label)?.[1];
const sourceText = rows => (rows || []).map(r => String(r[1] ?? '')).join(' | ');

/* Motor selection: explicit IEC/PUE references, no accidental ampacity topic. */
{
  const t = tool('motor_select');
  const iec = N.applicableStandardsFor(t, 'iec');
  const pue = N.applicableStandardsFor(t, 'pue');
  assert.equal(iec.length, 1, 'motor_select has one IEC tool reference');
  assert.match(iec[0].standard, /IEC 60034-1/);
  assert.equal(pue.length, 1, 'motor_select has one PUE tool reference');
  assert.match(pue[0].standard, /ГОСТ IEC 60034-1-2024/);
  assert.ok(!N.requirementsFor(t).some(x => x.key === 'ampacity'), 'motor_select is not linked to cable ampacity');
  assert.equal(TP.statusFor(t, { normProfile: 'iec' }).available, true);
  assert.equal(TP.statusFor(t, { normProfile: 'pue' }).available, true);
  const rows = t.fn(vals(t, { Pload: 11, sf: 1.15, margin: 10, f: 50, poles: 4, U: 400, ph: 3, cos: 0.84, eta: 0.9, duty: 'S1', mount: 'любое', frame: 0, shaft: 0, mass: 0 }));
  assert.equal(value(rows, 'Ближайшая стандартная мощность не ниже расчётной'), 15);
  assert.ok(!rows.some(r => r[3] === 'bad'));
}

/* Motor duty S1–S10: definitions and duty-cycle calculation. */
{
  const t = tool('motor_duty_cycle_iec_60034_1');
  for (const p of ['iec', 'pue']) {
    const refs = N.applicableStandardsFor(t, p);
    assert.match(refs[0].standard, p === 'pue' ? /ГОСТ IEC 60034-1-2024/ : /IEC 60034-1/);
    assert.equal(refs[0].implemented, true, p + ' duty reference is complete');
    assert.ok(!/только/i.test(refs[0].embedded));
  }
  const s3 = t.fn(vals(t, { normProfile: 'pue', duty: 'S3', tP: 5, tR: 15 }));
  assert.equal(value(s3, 'Коэффициент продолжительности включения'), 25);
  assert.match(sourceText(s3), /ГОСТ IEC 60034-1-2024/);
  const s4 = t.fn(vals(t, { normProfile: 'iec', duty: 'S4', tD: 60, tP: 4, tR: 20, JM: 0.15, Jext: 0.7 }));
  assert.match(String(value(s4, 'Обозначение режима')), /^S4 20 % J_M = 0,15 кг·м² J_ext = 0,7 кг·м²$/);
  const s8 = t.fn(vals(t, { normProfile: 'iec', duty: 'S8' }));
  assert.match(sourceText(s8), /S8/);
  assert.match(sourceText(s8), /IEC 60034-1, п\. 4\.2/);
}

/* Motor temperature rise: tables 8, 10, 11 for both profiles. */
{
  const t = tool('motor_temp_rise_iec_60034_1');
  for (const p of ['iec', 'pue']) {
    const refs = N.applicableStandardsFor(t, p);
    assert.equal(refs[0].implemented, true, p + ' temperature reference is complete');
    assert.ok(!/частично|только/i.test(refs[0].embedded));
  }
  const pue = t.fn(vals(t, { normProfile: 'pue', cls: '155', item: '1b', method: 'R', tc: 40, alt: '1000' }));
  assert.equal(value(pue, 'Предел превышения температуры по таблице 8 ГОСТ IEC 60034-1-2024 (40 °C, до 1000 м)'), 105);
  const iec = t.fn(vals(t, { normProfile: 'iec', cls: '155', item: '1b', method: 'R', tc: 40, alt: '1000' }));
  assert.equal(value(iec, 'Предел превышения температуры по Table 8 (40 °C, до 1000 м)'), 105);
  const altitude = t.fn(vals(t, { normProfile: 'pue', cls: '155', item: '1b', method: 'R', tc: 30, alt: '3000' }));
  assert.equal(value(altitude, 'Принимаемая максимальная температура окружающего воздуха на выбранной высоте (таблица 11)'), 19);
  const missing = t.fn(vals(t, { normProfile: 'iec', cls: '155', item: '2', method: 'ETD', tc: 40, alt: '1000' }));
  assert.ok(missing.some(r => r[3] === 'bad'), 'missing table 8 combination is an explicit refusal');
}

/* Large-machine losses: GOST IEC 60034-2-2 for PUE, IEC 60034-2-2 for IEC. */
{
  const t = tool('motor_losses_iec_60034_2_2');
  const pue = t.fn(vals(t, { normProfile: 'pue' }));
  const iec = t.fn(vals(t, { normProfile: 'iec' }));
  assert.match(sourceText(pue), /ГОСТ IEC 60034-2-2/);
  assert.ok(!/вспомогательный международный источник/.test(sourceText(pue)), 'PUE source no longer claims a missing GOST');
  assert.match(sourceText(iec), /IEC 60034-2-2:2010/);
  assert.ok(!/ГОСТ IEC 60034-2-2/.test(sourceText(iec)));
  const forced = t.fn(vals(t, { normProfile: 'pue', hmode: 'ext', vair: 2 }));
  assert.equal(value(forced, 'Коэффициент теплоотдачи h (п. 7.3.4.3)'), 17);
  for (const p of ['iec', 'pue']) assert.equal(N.applicableStandardsFor(t, p)[0].implemented, true, p + ' losses reference is complete');
}

/* VFD filter: preliminary checks stay, empirical thresholds are an explicit boundary. */
{
  const t = tool('vfd_filter_select');
  for (const p of ['iec', 'pue']) {
    const refs = N.applicableStandardsFor(t, p);
    assert.equal(refs[0].implemented, true, p + ' filter reference remains traceable');
    assert.match(refs[0].embedded, /инженерными допущениями/);
  }
  const rows = t.fn(vals(t, { kind: 'emc', cat: 'C2', I: 16, Idev: 12, L: 20, limit: 50, carrier: 4, shield: true }));
  assert.equal(value(rows, 'Итог'), 'Не подходит');
}

/* Registry/backlog: no actionable stage-7 debt; mapped and accepted profiles are explicit. */
{
  const registry = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/normative/registry.json'), 'utf8'));
  for (const id of ['motor_select', 'motor_duty_cycle_iec_60034_1', 'motor_temp_rise_iec_60034_1', 'motor_losses_iec_60034_2_2']) {
    assert.equal(registry.tools[id].acceptedBoundaries, undefined, id + ' has no accepted boundary');
    assert.ok(registry.tools[id].references.iec && registry.tools[id].references.pue, id + ' has both references');
    assert.ok(TP.configFor(tool(id)), id + ' is registered in per-tool profiles');
  }
  const vfd = registry.tools.vfd_filter_select;
  assert.equal(vfd.acceptedBoundaries.iec.kind, 'accepted-boundary');
  assert.equal(vfd.acceptedBoundaries.pue.kind, 'accepted-boundary');
  assert.match(vfd.acceptedBoundaries.iec.reason, /derating/);
  assert.match(vfd.acceptedBoundaries.pue.reason, /инженерными допущениями/);
  assert.ok(registry.tools.motor_losses_iec_60034_2_2.standardsDocs.includes('gost-iec-60034-2-2'));
  assert.ok(!registry.topics.ampacity.ids.includes('motor_select'));

  execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'normative-backlog.js')], { stdio: 'pipe' });
  const report = JSON.parse(fs.readFileSync(path.join(ROOT, '.local-reports', 'normative-backlog.json'), 'utf8'));
  const stage7 = report.tools.filter(t => t.stages.includes(7));
  assert.equal(stage7.filter(t => t.open.length).length, 0, 'stage 7 has no actionable open tools');
  assert.equal(report.counts.openStages[7] || 0, 0, 'openStages[7] is empty');
  for (const id of ['motor_select', 'motor_duty_cycle_iec_60034_1', 'motor_temp_rise_iec_60034_1', 'motor_losses_iec_60034_2_2']) {
    const item = report.tools.find(t => t.id === id);
    assert.equal(item.status, 'mapped', id + ' is mapped');
    assert.equal(item.profiles.iec.status, 'mapped');
    assert.equal(item.profiles.pue.status, 'mapped');
  }
  const filter = report.tools.find(t => t.id === 'vfd_filter_select');
  assert.equal(filter.status, 'accepted-boundary');
  assert.equal(filter.open.length, 0);
  assert.equal(filter.accepted.length, 2);
}

console.log('Этап 7: трансформаторы, двигатели, аппараты (двигатели, 60034, ЧРП-фильтры) — PASS');
