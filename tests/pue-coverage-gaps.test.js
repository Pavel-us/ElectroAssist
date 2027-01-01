'use strict';
/* Закрытие пробелов профиля ПУЭ/ГОСТ: PE, автоматы, режимы/нагрев двигателей,
 * контакторы, тепловые реле и потери крупных машин. */
const assert = require('node:assert/strict');
const store = new Map();
global.localStorage = {getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k)};
global.window = global;
for (const f of ['iec-ampacity-db.js', 'iec-installation-catalog.js', 'pue-normative-data.js', 'normative-extra-data.js', 'protection-devices-data.js']) {
  try { require('../src/' + f); } catch (_) {}
}
const {T, vals} = require('../src/core2.js');
require('../src/normative.js');
require('../src/normative-tool-profiles.js');
const TP = global.EANormativeToolProfiles;
const tool = id => T.find(t => t.id === id);
const sourceText = rows => (rows || []).map(r => String(r[1] ?? '')).join(' | ');

const gapIds = ['nec_egc_250_122', 'mccb_calibration_csa_5_16', 'motor_duty_cycle_iec_60034_1', 'motor_temp_rise_iec_60034_1', 'contactor_test_iec_60947_4', 'overload_relay_iec_60947_4_1', 'motor_losses_iec_60034_2_2'];
for (const id of gapIds) {
  const t = tool(id);
  assert.ok(t, `${id}: tool exists`);
  assert.ok(TP.configFor(t).supported.includes('pue'), `${id}: PUE/GOST profile is supported`);
  const status = TP.statusFor(t, {normProfile: 'pue'});
  assert.equal(status.available, true, `${id}: PUE/GOST status is available`);
}

/* PE minimum cross-section: PUE 1.7.126/1.7.5, k tables 1.7.6/1.7.7, 1.7.127. */
{
  const t = tool('nec_egc_250_122');
  const run = extra => t.fn(vals(t, {normProfile: 'pue', ...extra}));
  let rows = run({Sph: 10});
  assert.ok(rows.some(r => r[0] === 'Минимальное сечение PE по табл. 1.7.5 ПУЭ' && r[1] === 10), 'PE: PUE table 1.7.5 for S=10');
  assert.ok(rows.some(r => /1\.7\.127/.test(String(r[0])) && r[1] === 2.5), 'PE: PUE 1.7.127 minimum for copper with mechanical protection');
  assert.match(sourceText(rows), /ГОСТ Р 50571\.5\.54-2024/);
  rows = run({Sph: 50});
  assert.ok(rows.some(r => r[0] === 'Требуемое сечение PE (не менее)' && r[1] === 25), 'PE: S=50 gives 25 mm²');
  rows = run({Sph: 1.5, mat: 'cu', place: 'out', mech: 'no'});
  assert.ok(rows.some(r => r[0] === 'Требуемое сечение PE (не менее)' && r[1] === 4), 'PE: copper outside cable without mechanical protection is at least 4 mm²');
  rows = run({Sph: 1.5, mat: 'cu', place: 'out', mech: 'yes'});
  assert.ok(rows.some(r => r[0] === 'Требуемое сечение PE (не менее)' && r[1] === 2.5), 'PE: copper outside cable with mechanical protection is at least 2.5 mm²');
  rows = run({Sph: 1.5, mat: 'cu', place: 'in'});
  assert.ok(rows.some(r => r[0] === 'Требуемое сечение PE (не менее)' && r[1] === 1.5), 'PE: inside cable 1.7.127 does not apply');
  rows = run({Ik: 1000, t: 0.2, mat: 'cu', place: 'out', ins: 'PVC', mech: 'no'});
  assert.ok(rows.some(r => /Коэффициент k/.test(String(r[0])) && r[1] === 143), 'PE: PUE 1.7.6 k=143 for copper PVC outside cable');
  assert.ok(rows.some(r => r[0] === 'Требуемое сечение PE (не менее)' && r[1] === 4), 'PE: adiabatic 3.13 mm² is raised to 4 mm² by 1.7.127');
  rows = run({Ik: 1000, t: 0.2, mat: 'cu', place: 'out', ins: 'каучук'});
  assert.ok(rows.some(r => /Коэффициент k/.test(String(r[0])) && r[1] === 166), 'PE: PUE 1.7.6 butyl rubber copper k=166');
  rows = run({Ik: 1000, t: 0.2, mat: 'al', place: 'out', ins: 'PVC'});
  assert.ok(rows.some(r => /1\.7\.127/.test(String(r[0])) && r[1] === 16), 'PE: separately laid aluminium PE is at least 16 mm²');
  rows = run({Ik: 1000, t: 0.2, mat: 'cu', place: 'in', ins: 'минеральная ПВХ'});
  assert.ok(rows.some(r => r[3] === 'bad' && /минеральной изоляции/.test(String(r[1]))), 'PE: PUE has no k for mineral insulation — explicit refusal');
  // IEC branch keeps its own k table (каучук = 159, not PUE butyl 166).
  rows = t.fn(vals(t, {normProfile: 'iec', Ik: 1000, t: 0.2, mat: 'cu', place: 'out', ins: 'каучук'}));
  assert.ok(rows.some(r => /Коэффициент k/.test(String(r[0])) && r[1] === 159), 'PE: IEC branch retains IEC k for rubber');
}

/* MCCB calibration: ГОСТ IEC 60947-2-2021 table 6. */
{
  const t = tool('mccb_calibration_csa_5_16');
  const rows = t.fn(vals(t, {normProfile: 'pue', In: 100}));
  assert.ok(!rows.some(r => r[3] === 'bad'), 'MCCB: PUE/GOST calculation passes');
  assert.match(sourceText(rows), /ГОСТ IEC 60947-2-2021/);
  assert.ok(rows.some(r => /1,05/.test(String(r[1]))), 'MCCB: 1.05·In calibration current');
  assert.ok(!rows.some(r => /Тип срабатывания/.test(String(r[0]))), 'MCCB: IEC 60898-1 type row is not mixed into PUE/GOST branch');
}

/* Motor duty and temperature rise: ГОСТ IEC 60034-1-2024. */
{
  const duty = tool('motor_duty_cycle_iec_60034_1');
  const s1 = duty.fn(vals(duty, {normProfile: 'pue', duty: 'S1'}));
  assert.match(sourceText(s1), /ГОСТ IEC 60034-1-2024/);
  const s3 = duty.fn(vals(duty, {normProfile: 'pue', duty: 'S3', tP: 5, tR: 15}));
  assert.ok(s3.some(r => /Коэффициент продолжительности включения/.test(String(r[0])) && Math.abs(r[1] - 25) < 1e-9), 'Duty: S3 still computes 25 %');
  assert.match(sourceText(s3), /ГОСТ IEC 60034-1-2024/);

  const temp = tool('motor_temp_rise_iec_60034_1');
  const rows = temp.fn(vals(temp, {normProfile: 'pue'}));
  assert.ok(!rows.some(r => r[3] === 'bad'), 'Temperature rise: PUE/GOST calculation passes');
  assert.ok(rows.some(r => /ГОСТ IEC 60034-1-2024/.test(String(r[0])) && r[1] === 105), 'Temperature rise: table 8 gives 105 K for class 155/1b/R');
  assert.match(sourceText(rows), /ГОСТ IEC 60034-1-2024: таблица 8/);
}

/* Contactor test: ГОСТ IEC 60947-4-1-2021 and auxiliary IEC 60947-4-3 for semiconductor categories. */
{
  const t = tool('contactor_test_iec_60947_4');
  const ac3 = t.fn(vals(t, {normProfile: 'pue', cat: 'AC-3', Ie: 63, Ue: 400}));
  assert.ok(!ac3.some(r => r[3] === 'bad'), 'Contactor: AC-3 PUE/GOST calculation passes');
  assert.match(sourceText(ac3), /ГОСТ IEC 60947-4-1-2021/);
  assert.ok(ac3.some(r => /Отключаемый ток/.test(String(r[0])) && r[1] === 504), 'Contactor: AC-3 Ic = 8·Ie');
  const ac51 = t.fn(vals(t, {normProfile: 'pue', cat: 'AC-51', Ie: 63, Ue: 400}));
  assert.match(sourceText(ac51), /IEC 60947-4-3:2014/);
  assert.match(sourceText(ac51), /ГОСТ-аналог не указан в справочных данных/);
}

/* Overload relay: ГОСТ IEC 60947-4-1-2021 tables 2 and 3. */
{
  const t = tool('overload_relay_iec_60947_4_1');
  const rows = t.fn(vals(t, {normProfile: 'pue'}));
  assert.ok(!rows.some(r => r[3] === 'bad'), 'Overload relay: PUE/GOST calculation passes');
  assert.ok(rows.some(r => /ГОСТ IEC 60947-4-1-2021/.test(String(r[1]))), 'Overload relay: basis cites ГОСТ IEC 60947-4-1-2021');
  assert.ok(rows.some(r => /Время отключения при 7,2·Ir/.test(String(r[0]))), 'Overload relay: Table 2 trip time band is calculated');
}

/* Large-machine losses: no GOST analogue in the corpus, IEC 60034-2-2 used explicitly as auxiliary. */
{
  const t = tool('motor_losses_iec_60034_2_2');
  const rows = t.fn(vals(t, {normProfile: 'pue'}));
  assert.ok(!rows.some(r => r[3] === 'bad'), 'Motor losses: PUE/GOST branch passes');
  assert.match(sourceText(rows), /ГОСТ IEC 60034-2-2/);
  assert.match(sourceText(rows), /IEC 60034-2-2:2010/);
  assert.ok(rows.some(r => r[0] === 'Источник' && /ГОСТ IEC 60034-2-2/.test(String(r[1]))), 'Motor losses: PUE source cites the GOST card');
  const iecRows = t.fn(vals(t, {normProfile: 'iec'}));
  assert.match(sourceText(iecRows), /IEC 60034-2-2:2010/);
  assert.ok(!iecRows.some(r => r[0] === 'Источник' && /ГОСТ/.test(String(r[1]))), 'Motor losses: IEC source does not cite GOST');
}

console.log('Пробелы ПУЭ/ГОСТ: PE, автоматы, режимы и нагрев двигателей, контакторы, реле и потери — PASS');
