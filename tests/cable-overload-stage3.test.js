'use strict';
/* Этап 3: перегрузка и тепловой режим кабеля.
 * - ПУЭ: ограничения п. 1.3.6 (20–35 кВ, срок эксплуатации > 15 лет,
 *   не более 5 суток, нагрузка в остальные периоды суток);
 * - IEC 60853-1: группа кабелей по п. 3.2.2 (контрольный пример 7.2);
 * - IEC 60853-2: послеаварийный ток по п. 8.1, формула (8-1) (пример F6). */
const assert = require('node:assert/strict');
const path = require('node:path');
const SRC = path.join(__dirname, '..', 'src');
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
const N = global.EANormative;
const TP = global.EANormativeToolProfiles;
const tool = core2.T.find(t => t.id === 'cable_overload_pue');
assert.ok(tool, 'cable overload tool exists');
const rowsOf = input => tool.fn(core2.vals(tool, input));
const row = (rows, label) => rows.find(r => r[0] === label);
const near = (actual, expected, tol, msg) => {
  assert.equal(typeof actual, 'number', msg + ': numeric');
  assert.ok(Math.abs(actual - expected) <= tol, `${msg}: ${actual} != ${expected} ± ${tol}`);
};
const active = (input, key) => core2.fieldActive(tool, core2.vals(tool, input), key);

/* ---------- IEC 60853-1, group §3.2.2: example 7.2 ---------- */
{
  const rows = rowsOf({
    normProfile: 'iec', iecTask: 'cyclic', cycleGroup: 'groupNotTouching',
    cycleCase: 'lossFactor', groupN: 3, groupSpacing: 0.2, rhoT: 1.2,
    Wloss: 27.5, T4: 0.837, thetaInf: 55, De: 0.05, L: 1, delta: 0.5,
    mu: 0.6, iecIz: 100
  });
  assert.ok(!rows.some(r => r[3] === 'bad'), 'group example 7.2 passes');
  near(row(rows, 'Коэффициент группы F')?.[1], 101, 0.01, 'example 7.2 F = d\'^2/d^2 = 101');
  near(row(rows, 'Приведённое расстояние df')?.[1], 0.398, 0.002, 'example 7.2 df = 0.398 m');
  near(row(rows, 'Функция γ(6)')?.[1], 0.232, 0.001, 'example 7.2 γ(6) = 0.232');
  near(row(rows, 'Приращение внешнего сопротивления ΔT4')?.[1], 0.881, 0.001, 'example 7.2 ΔT4 = 0.881 K·m/W');
  near(row(rows, 'Коэффициент k1 = W·(T4 + ΔT4)/θ(∞)')?.[1], 0.86, 0.005, 'example 7.2 k1 = 0.86');
  near(row(rows, 'Отношение θR(6)/θR(∞)')?.[1], 0.34, 0.005, 'example 7.2 θR(6)/θR(∞) = 0.3395');
  near(row(rows, 'Циклический фактор M')?.[1], 1.17, 0.01, 'example 7.2 M = 1.17');
  assert.match(String(row(rows, 'Основание')?.[1]), /IEC 60853-1:1985.*3\.2\.2/);
}

/* §3.3: the same three touching cables per circuit multiply ΔT4 by 3. */
{
  const base = {
    normProfile: 'iec', iecTask: 'cyclic', cycleCase: 'lossFactor',
    cycleVoltage: 'lv', mu: 0.6, Wloss: 10, T4: 0.837, thetaInf: 70,
    De: 0.05, L: 1, delta: 0.5, iecIz: 100, groupN: 2, groupSpacing: 0.2, rhoT: 1.2
  };
  const notTouching = rowsOf({ ...base, cycleGroup: 'groupNotTouching' });
  const touching = rowsOf({ ...base, cycleGroup: 'groupTouching3' });
  const d1 = row(notTouching, 'Приращение внешнего сопротивления ΔT4')?.[1];
  const d3 = row(touching, 'Приращение внешнего сопротивления ΔT4')?.[1];
  near(d3, 3 * d1, 1e-9, '§3.3 multiplies ΔT4 by 3');
  assert.match(String(row(touching, 'Основание')?.[1]), /п\. 3\.3/);
}

/* Group validation and explicit refusal of the non-implemented §3.2.1 cycle. */
{
  const bad = [
    { cycleGroup: 'groupNotTouching', cycleCase: 'knownCycle' },
    { cycleGroup: 'groupNotTouching', groupN: 1 },
    { cycleGroup: 'groupNotTouching', groupSpacing: 0 },
    { cycleGroup: 'groupNotTouching', rhoT: -1 }
  ];
  for (const input of bad) {
    const rows = rowsOf({ normProfile: 'iec', iecTask: 'cyclic', cycleCase: 'lossFactor', cycleVoltage: 'lv', ...input });
    assert.equal(rows[0]?.[3], 'bad', 'invalid group input rejected: ' + JSON.stringify(input));
    assert.ok(!/NaN|Infinity/.test(JSON.stringify(rows)));
  }
  const refused = rowsOf({ normProfile: 'iec', iecTask: 'cyclic', cycleGroup: 'groupNotTouching', cycleCase: 'knownCycle', cycleVoltage: 'lv' });
  assert.match(String(refused[0]?.[1]), /п\. 3\.2\.1 не реализован/);
  assert.equal(active({ normProfile: 'iec', iecTask: 'cyclic', cycleGroup: 'single' }, 'groupN'), false, 'group fields hidden for single circuit');
  assert.equal(active({ normProfile: 'iec', iecTask: 'cyclic', cycleGroup: 'groupNotTouching' }, 'groupN'), true, 'group fields visible for group');
}

/* ---------- IEC 60853-2 §8.1 emergency rating ---------- */
{
  const rows = rowsOf({
    normProfile: 'iec', iecTask: 'emergency',
    emIr: 1580, emI1: 1195, emR1: 11.625, emRR: 12.612, emRmax: 12.612,
    emThetaRt: 16.9, emThetaInf: 55.7, emR: 1
  });
  assert.ok(!rows.some(r => r[3] === 'bad'), 'example F6 calculation is within §8.1 scope');
  const IR = 1580, I1 = 1195, R1 = 11.625, RR = 12.612, Rmax = 12.612;
  const h1 = I1 / IR, thetaRatio = 16.9 / 55.7;
  const expected = IR * Math.sqrt(h1 * h1 * (R1 / Rmax) + (RR / Rmax) * (1 - h1 * h1 * (R1 / RR)) / thetaRatio);
  near(row(rows, 'h1 = I1/IR')?.[1], h1, 1e-12, 'h1 is defined as I1/IR');
  near(row(rows, 'Послеаварийный ток I2')?.[1], expected, 1e-9, 'formula (8-1) independent recomputation');
  assert.ok(Math.abs(expected - 2247) / 2247 < 0.02, 'F6 order of magnitude (the source prints 2247 A using h1=1195/1550)');
  assert.match(String(row(rows, 'Основание')?.[1]), /IEC 60853-2:1989.*8\.1.*8-1/);
  assert.match(String(row(rows, 'Диэлектрические потери')?.[1]), /8-2/);
  assert.match(String(row(rows, 'Ограничения')?.[1]), /раздел 4/);
  assert.ok(N.applicableStandardsFor({ id: 'cable_overload_pue' }, 'iec').some(r => /IEC 60853-2/.test(r.embedded)));
  assert.equal(N.standardRule('iec', 'emergency-rating').rules.maxOverloadFactor, 2.5);
}

/* Exceeding I2 ≤ 2.5·IR is explicitly outside the §8.1 validity range. */
{
  const rows = rowsOf({
    normProfile: 'iec', iecTask: 'emergency',
    emIr: 1000, emI1: 0.001, emR1: 1, emRR: 1, emRmax: 1,
    emThetaRt: 10, emThetaInf: 100, emR: 2
  });
  const i2 = row(rows, 'Послеаварийный ток I2')?.[1];
  assert.ok(i2 > 2.5 * 1000, 'computed I2 exceeds 2.5·IR');
  assert.equal(row(rows, 'Проверка области применимости')?.[3], 'bad');
}

/* Invalid emergency inputs are rejected, and fields are scoped to the task. */
{
  for (const input of [
    { emI1: 2000 },
    { emThetaRt: 60 },
    { emThetaInf: 0 },
    { emR: 0.1, emI1: 1000, emRR: 1, emR1: 1, emRmax: 1 }
  ]) {
    const rows = rowsOf({ normProfile: 'iec', iecTask: 'emergency', ...input });
    assert.equal(rows[0]?.[3], 'bad', 'invalid emergency input rejected: ' + JSON.stringify(input));
    assert.ok(!/NaN|Infinity/.test(JSON.stringify(rows)));
  }
  assert.equal(active({ normProfile: 'iec', iecTask: 'emergency' }, 'emIr'), true, 'emergency fields visible in emergency task');
  assert.equal(active({ normProfile: 'iec', iecTask: 'protection' }, 'emIr'), false, 'emergency fields hidden in protection task');
  assert.equal(active({ normProfile: 'iec', iecTask: 'cyclic' }, 'emIr'), false, 'emergency fields hidden in cyclic task');
  assert.equal(active({ normProfile: 'iec', iecTask: 'emergency' }, 'iecIb'), false, 'protection fields hidden in emergency task');
  assert.equal(active({ normProfile: 'iec', iecTask: 'emergency' }, 'cycleGroup'), false, 'cyclic fields hidden in emergency task');
}

/* ---------- ПУЭ §1.3.6 conditions ---------- */
{
  const overPaper = rowsOf({ normProfile: 'pue', kind: 'short', place: 'ground', base: '0.6', t: '0.5', serviceLife: 'over15' });
  near(row(overPaper, 'Допустимая перегрузка (отношение к номинальному)')?.[1], 1.35 * 0.9, 1e-12, 'paper table ratio reduced by 10 % after 15 years');
  assert.equal(row(overPaper, 'Снижение за срок эксплуатации более 15 лет')?.[3], 'warn');
  const overPe = rowsOf({ normProfile: 'pue', kind: 'emergency', insulation: 'pe', place: 'ground', base: '0.6', t: '1', serviceLife: 'over15' });
  near(row(overPe, 'Допустимая перегрузка (отношение к номинальному)')?.[1], 1.09, 1e-12, 'PE 10 % overload becomes 9 % after 15 years');
  const normalPe = rowsOf({ normProfile: 'pue', kind: 'emergency', insulation: 'pe', place: 'ground', base: '0.6', t: '1' });
  near(row(normalPe, 'Допустимая перегрузка (отношение к номинальному)')?.[1], 1.1, 1e-12, 'default service life keeps 10 %');

  const voltage = rowsOf({ normProfile: 'pue', kind: 'short', voltageClass: '20-35' });
  assert.equal(voltage[0]?.[3], 'bad');
  assert.match(String(voltage[0]?.[1]), /20–35 кВ.*не допускается/);

  const restLoad = rowsOf({ normProfile: 'pue', kind: 'emergency', insulation: 'pvc', place: 'ground', base: '0.6', t: '1', restLoad: 'above' });
  assert.equal(restLoad[0]?.[3], 'bad');
  assert.match(String(restLoad[0]?.[1]), /остальные периоды суток/);

  const days6 = rowsOf({ normProfile: 'pue', kind: 'emergency', place: 'ground', base: '0.6', t: '1', regimeDays: 6 });
  assert.equal(days6[0]?.[3], 'bad');
  assert.match(String(days6[0]?.[1]), /от 1 до 5/);
  const days5 = rowsOf({ normProfile: 'pue', kind: 'emergency', place: 'ground', base: '0.6', t: '1', regimeDays: 5 });
  near(row(days5, 'Допустимая перегрузка (отношение к номинальному)')?.[1], 1.5, 1e-12, 'emergency table 1.3.2 works for 5 days');
  assert.equal(row(days5, 'Число суток режима перегрузки')?.[1], 5);

  assert.equal(active({ normProfile: 'pue', kind: 'short' }, 'regimeDays'), false, 'regime days hidden for short-term table');
  assert.equal(active({ normProfile: 'pue', kind: 'emergency' }, 'regimeDays'), true, 'regime days visible for emergency mode');
  assert.equal(active({ normProfile: 'pue', insulation: 'paper' }, 'restLoad'), false, 'rest-load condition hidden for paper insulation');
  assert.equal(active({ normProfile: 'pue', insulation: 'pe' }, 'restLoad'), true, 'rest-load condition visible for polymer insulation');
  assert.equal(active({ normProfile: 'iec', iecTask: 'emergency' }, 'voltageClass'), false, 'PUE fields hidden in IEC');
}

/* Profile registry: ПУЭ branch is complete for its declared scope; IEC still
 * discloses the non-implemented full thermal model. */
{
  const pueRefs = N.applicableStandardsFor({ id: 'cable_overload_pue' }, 'pue');
  assert.equal(pueRefs[0]?.implemented, true, 'PUE overload scope is fully implemented now');
  const iecRefs = N.applicableStandardsFor({ id: 'cable_overload_pue' }, 'iec');
  assert.equal(iecRefs[0]?.implemented, false, 'IEC branch still discloses unimplemented Part 2 thermal model');
  assert.deepEqual(TP.configFor(tool).supported, ['pue', 'iec']);
}

console.log('Этап 3: перегрузка и тепловой режим кабеля (ПУЭ 1.3.6, IEC 60853-1 группы, IEC 60853-2 п. 8.1) — PASS');
