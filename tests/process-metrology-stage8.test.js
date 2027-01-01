'use strict';
/* Этап 8: процесс, метрология, освещение, весы, оптика.
 * Проверяем закрытие actionable-остатков измерительных/процессных расчётов:
 * РТД и термопары, метрология/GUM, пожароопасные зоны и явные принятые границы. */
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
const setProfile = p => N.save({ profile: p });

const tool = id => {
  const t = T.find(x => x.id === id);
  assert.ok(t, id + ' exists');
  return t;
};
const row = (rows, label) => rows.find(r => r[0] === label);
const value = (rows, label) => row(rows, label)?.[1];
const near = (actual, expected, tol, message) => assert.ok(Math.abs(actual - expected) <= tol, `${message}: ${actual} != ${expected} ± ${tol}`);

const mapped = ['rtd', 'tc', 'kip_channel_error', 'metrology_error_budget_full', 'fire_zone_ip_pue'];
const accepted = ['insul', 'pcal', 'sieres', 'plc_sensor_compat', 'signal_isolator_select',
  'instrument_cable_check', 'pipe_sizing_flow', 'emc_coupling_estimate', 'calibration_curve_points',
  'gas_standard_conditions_full', 'dpflow_iso5167_equation', 'loop_voltage_budget',
  'emc_cable_guidance', 'measurement_circuit_design'];

/* Mapped tools: tool-specific references, no partial flags, configs registered. */
for (const id of mapped) {
  const t = tool(id);
  const reg = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/normative/registry.json'), 'utf8')).tools[id];
  assert.equal(reg.acceptedBoundaries, undefined, id + ' has no accepted boundary');
  assert.ok(reg.references && reg.references.iec && reg.references.pue, id + ' has both references');
  for (const p of ['iec', 'pue']) {
    const ref = N.applicableStandardsFor(t, p)[0];
    assert.ok(ref && !ref.missing, `${id}/${p} resolves`);
    assert.equal(ref.implemented, true, `${id}/${p} is complete`);
    assert.equal(/частично|не реализован|не включ|только|не полн|ограничен|выборочн/i.test(ref.embedded), false, `${id}/${p} has no partial flag`);
    assert.equal(TP.statusFor(t, { normProfile: p }).available, true, `${id}/${p} is supported`);
  }
  assert.ok(TP.configFor(t), id + ' is registered in per-tool profiles');
}

/* RTD: GOST 6651-2009 in PUE, IEC 60751:2022 in IEC. */
{
  const t = tool('rtd');
  assert.equal(N.applicableStandardsFor(t, 'pue')[0].standard, 'ГОСТ 6651-2009');
  assert.equal(N.applicableStandardsFor(t, 'iec')[0].standard, 'IEC 60751:2022');
  setProfile('pue');
  const pt100 = t.fn(vals(t, { s: 'pt100', m: 'tr', T: 100 }));
  near(value(pt100, 'Сопротивление датчика'), 138.5055, 0.01, 'Pt100 at 100 °C');
  const cls = t.fn(vals(t, { s: 'pt100', m: 'verify', R: 138.51, T: 100, U: 0.2, acc: 'B', accType: 'wire' }));
  assert.ok(cls.some(r => r[0] === 'Класс точности ГОСТ 6651-2009'));
  assert.ok(cls.some(r => /^Вердикт по ГОСТ 6651-2009/.test(r[0])));
  setProfile('iec');
  const clsIec = t.fn(vals(t, { s: 'pt100', m: 'verify', R: 138.51, T: 100, U: 0.2, acc: 'B', accType: 'wire' }));
  assert.ok(clsIec.some(r => r[0] === 'Класс точности IEC 60751'));
}

/* Thermocouple: GOST R 8.585-2001 in PUE, IEC 60584-1:2013 in IEC. */
{
  const t = tool('tc');
  assert.equal(N.applicableStandardsFor(t, 'pue')[0].standard, 'ГОСТ Р 8.585-2001');
  assert.equal(N.applicableStandardsFor(t, 'iec')[0].standard, 'IEC 60584-1:2013');
  const k = t.fn(vals(t, { ty: 'K', m: 'tm', T: 100, Tc: 0 }));
  near(value(k, 'ЭДС относительно 0 °C'), 4.096, 0.005, 'K thermocouple at 100 °C');
  const cold = t.fn(vals(t, { ty: 'K', m: 'tm', T: 100, Tc: 25 }));
  near(value(cold, 'ЭДС на клеммах'), 3.096, 0.01, 'K thermocouple with cold junction 25 °C');
}

/* Metrology: GUM references and implemented calculations. */
{
  const kip = tool('kip_channel_error');
  assert.match(N.applicableStandardsFor(kip, 'iec')[0].standard, /JCGM 100/);
  assert.match(N.applicableStandardsFor(kip, 'pue')[0].standard, /ГОСТ 34100\.3-2017/);
  const rss = kip.fn(vals(kip, { span: 100, lo: 0, eSensor: 0.5, eTx: 0.2, eAI: 0.1, eDisplay: 0.1 }));
  near(value(rss, 'Суммарная погрешность по RSS (независимые составляющие)'), Math.sqrt(0.31), 1e-12, 'RSS error');
  const budget = tool('metrology_error_budget_full');
  assert.match(N.applicableStandardsFor(budget, 'iec')[0].standard, /JCGM 100/);
  assert.match(N.applicableStandardsFor(budget, 'pue')[0].standard, /ГОСТ 34100\.3-2017/);
  const out = budget.fn(vals(budget, { x: 48.2, ref: 48, lo: 0, hi: 100, cls: 0.5, res: 0.1, uA: 0.05, uB: 0.1, k: 2 }));
  near(value(out, 'Абсолютная погрешность x − эталон'), 0.2, 1e-12, 'absolute error');
  near(value(out, 'Расширенная неопределённость U = k·uc'), 2 * value(out, 'Комбинированная стандартная неопределённость (RSS)'), 1e-12, 'expanded uncertainty');
}

/* Fire zones: PUE tables 7.4.1–7.4.3 and IEC 60364-4-482 section 482. */
{
  const t = tool('fire_zone_ip_pue');
  assert.match(N.applicableStandardsFor(t, 'pue')[0].standard, /ПУЭ, гл\. 7\.3 и 7\.4/);
  assert.match(N.applicableStandardsFor(t, 'iec')[0].standard, /ГОСТ Р 50571\.17-2000/);
  setProfile('pue');
  const pue = t.fn(vals(t, { zone: 'P-I', what: 'machine-spark', vent: 'no' }));
  assert.equal(value(pue, 'Наименьшая степень защиты оболочки'), 'IP44');
  setProfile('iec');
  const iec = t.fn(vals(t, { iecCondition: 'BE2', iecItem: 'device' }));
  assert.ok(iec.some(r => /IP4X/.test(String(r[1])) && r[3] === 'ok'));
}

/* Accepted boundaries: both profiles have a specific reason; no actionable open. */
{
  const registry = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/normative/registry.json'), 'utf8'));
  for (const id of accepted) {
    const rec = registry.tools[id] && registry.tools[id].acceptedBoundaries;
    assert.ok(rec && rec.iec && rec.pue, id + ' has both accepted boundaries');
    for (const p of ['iec', 'pue']) {
      assert.equal(rec[p].kind, 'accepted-boundary', `${id}/${p} kind`);
      assert.ok(rec[p].reason.trim().length >= 80, `${id}/${p} reason is substantive`);
    }
  }
  execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'normative-backlog.js')], { stdio: 'pipe' });
  const report = JSON.parse(fs.readFileSync(path.join(ROOT, '.local-reports', 'normative-backlog.json'), 'utf8'));
  const stage8 = report.tools.filter(t => t.stages.includes(8));
  assert.equal(stage8.filter(t => t.open.length).length, 0, 'stage 8 has no actionable open tools');
  assert.equal(report.counts.openStages[8] || 0, 0, 'openStages[8] is empty');
  for (const id of mapped) {
    const item = report.tools.find(t => t.id === id);
    assert.equal(item.status, 'mapped', id + ' is mapped');
    assert.equal(item.profiles.iec.status, 'mapped');
    assert.equal(item.profiles.pue.status, 'mapped');
  }
  for (const id of accepted) {
    const item = report.tools.find(t => t.id === id);
    assert.equal(item.status, 'accepted-boundary', id + ' is accepted boundary');
    assert.equal(item.open.length, 0, id + ' has no actionable open entries');
  }
}

console.log('Этап 8: процесс, метрология, датчики и пожарные зоны — PASS');
