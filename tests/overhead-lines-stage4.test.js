'use strict';
/* Этап 4: воздушные линии.
 * - ПУЭ 2.5.129 / табл. 2.5.19: все случаи 1–4, высота >50 м, многоцепные,
 *   горные ВЛ >700 м, ВЛ 3–20 кВ в населённой/ненаселённой местности, 35 кВ,
 *   ограничение 30 Ом для п. 3 на 3–35 кВ, п. 4, деревянные опоры;
 * - ПУЭ 2.5.6/2.5.81: отметка трассы до/выше 1000 м;
 * - BS EN 50341-2-18:2016: общие минимумы 31/25/16 мм² и таблицы 9.1–9.3/SE.1,
 *   примечание 2 для разделительной структуры. */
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
const tool = id => core2.T.find(t => t.id === id);
const run = (id, input) => tool(id).fn(core2.vals(tool(id), { normProfile: 'pue', ...input }));
const row = (rows, label) => rows.find(r => r[0] === label);
const near = (actual, expected, tol, msg) => {
  assert.equal(typeof actual, 'number', msg + ': numeric');
  assert.ok(Math.abs(actual - expected) <= tol, `${msg}: ${actual} != ${expected} ± ${tol}`);
};

/* ---------- ПУЭ 2.5.129: сопротивление заземления опор ВЛ ---------- */
{
  const current = tool('vl_earthing_limit_pue');
  const runE = input => current.fn(core2.vals(current, { normProfile: 'pue', ...input }));
  const limitOf = rows => row(rows, 'Наибольшее сопротивление заземляющего устройства опоры')?.[1];

  /* Base table 2.5.19 (case 1 default). */
  for (const [rho, expected] of [[100, 10], [101, 15], [800, 20], [6000, 36]]) {
    near(limitOf(runE({ rho })), expected, 1e-9, `base table 2.5.19 rho=${rho}`);
  }

  /* p.1: height > 50 m halves the limit; mountain > 700 m may double it. */
  near(limitOf(runE({ rho: 100, height: 60 })), 5, 1e-9, 'p.1 height > 50 m: table / 2');
  const high = runE({ rho: 100, height: 60, R: 6 });
  assert.equal(row(high, 'Проверка')?.[3], 'bad', 'R exceeds the reduced limit for a >50 m support');
  near(limitOf(runE({ rho: 100, mountain: 'yes' })), 20, 1e-9, 'mountain allowance doubles the table value');
  near(limitOf(runE({ rho: 100, height: 60, mountain: 'yes' })), 10, 1e-9, 'height halving and mountain doubling combine');

  /* p.1: multi-circuit recommendation is shown separately and does not replace the mandatory limit. */
  const multi = runE({ rho: 100, multiCircuit: 'yes', R: 6 });
  near(limitOf(multi), 10, 1e-9, 'multi-circuit discount is a recommendation, base limit stays 10 Ohm');
  near(row(multi, 'Рекомендуемое сопротивление для двухцепных/многоцепных опор')?.[1], 5, 1e-9, 'multi-circuit recommended limit is table / 2');
  assert.equal(row(multi, 'Проверка')?.[3], 'ok', 'R=6 passes the mandatory limit');
  assert.ok(row(multi, 'Рекомендация по двухцепным/многоцепным опорам'), 'warning is shown when R is above the recommendation');
  assert.equal(row(multi, 'Проверка')?.[3], 'ok');

  /* p.2: 3–20 kV populated uses the table; unpopulated uses the special rule. */
  near(limitOf(runE({ supportCase: 'p2', voltageKv: '3-20', populated: 'populated', rho: 600 })), 20, 1e-9, 'p.2 populated 3–20 kV uses table 2.5.19');
  near(limitOf(runE({ supportCase: 'p2', voltageKv: '3-20', populated: 'unpopulated', rho: 50 })), 30, 1e-9, 'p.2 unpopulated rho<=100: 30 Ohm');
  near(limitOf(runE({ supportCase: 'p2', voltageKv: '3-20', populated: 'unpopulated', rho: 100 })), 30, 1e-9, 'p.2 unpopulated rho=100 boundary: 30 Ohm');
  near(limitOf(runE({ supportCase: 'p2', voltageKv: '3-20', populated: 'unpopulated', rho: 200 })), 60, 1e-9, 'p.2 unpopulated rho>100: 0.3*rho');
  near(limitOf(runE({ supportCase: 'p2', voltageKv: '3-20', populated: 'unpopulated', rho: 200, mountain: 'yes' })), 60, 1e-9, 'mountain allowance does not increase the special 0.3*rho limit');
  near(limitOf(runE({ supportCase: 'p2', voltageKv: '35', rho: 6000 })), 36, 1e-9, 'p.2 35 kV uses table 2.5.19');

  /* p.3: 110+ uses the table; 3–35 kV is capped by 30 Ohm. */
  near(limitOf(runE({ supportCase: 'p3', voltageKv: '110-500', rho: 6000 })), 36, 1e-9, 'p.3 110 kV+ uses table 2.5.19');
  near(limitOf(runE({ supportCase: 'p3', voltageKv: '35', rho: 6000 })), 30, 1e-9, 'p.3 3–35 kV capped at 30 Ohm');
  near(limitOf(runE({ supportCase: 'p3', voltageKv: '35', rho: 100 })), 10, 1e-9, 'p.3 3–35 kV keeps stricter table value below 30 Ohm');

  /* p.4, wooden supports, invalid inputs and IEC refusal. */
  const p4 = runE({ supportCase: 'p4', voltageKv: '110-500', R: 10 });
  assert.match(String(row(p4, 'Наибольшее сопротивление заземляющего устройства опоры')?.[1]), /не нормируется/);
  assert.equal(row(p4, 'Проверка')?.[3], 'warn');
  const wooden = runE({ supportCase: 'wooden' });
  assert.match(String(row(wooden, 'Требование к заземлению')?.[1]), /Не требуется/);
  for (const bad of [
    { supportCase: 'p2', voltageKv: '110-500' },
    { supportCase: 'p4', voltageKv: '35' },
    { rho: 0 }, { height: 0 }, { R: -1 }, { supportCase: 'bad' }, { multiCircuit: 'bad' }
  ]) {
    const rows = runE(bad);
    assert.ok(rows.some(r => r[3] === 'bad'), 'invalid earthing input rejected: ' + JSON.stringify(bad));
    assert.ok(!/NaN|Infinity/.test(JSON.stringify(rows)));
  }
  const iec = current.fn(core2.vals(current, { normProfile: 'iec' }));
  assert.ok(iec.some(r => r[3] === 'bad' && /не реализована|не подставить данные другого стандарта/.test(String(r[1]))), 'IEC branch remains an explicit refusal');
}

/* ---------- ПУЭ 2.5.6 / 2.5.81: корона и высота над уровнем моря ---------- */
{
  const current = tool('vl_corona_diameter_pue');
  const runC = input => current.fn(core2.vals(current, { normProfile: 'pue', ...input }));
  const base = runC({ U: '110', n: '1', d: 12, altitude: 0 });
  assert.equal(row(base, 'Наименьший диаметр провода')?.[1], 11.4);
  assert.match(String(row(base, 'Условия по высоте')?.[1]), /до 1000 м/);
  assert.equal(row(base, 'Отметка трассы над уровнем моря'), undefined, 'altitude numeric row is not added at sea level');

  const high110 = runC({ U: '110', n: '1', d: 12, altitude: 1500 });
  assert.equal(row(high110, 'Наименьший диаметр провода')?.[1], 11.4);
  assert.match(String(row(high110, 'Ограничение по высоте')?.[1]), /более 1000 м.*отдельная проверка/);
  assert.equal(row(high110, 'Ограничение по высоте')?.[3], 'warn');
  assert.equal(row(high110, 'Отметка трассы над уровнем моря')?.[1], 1500);

  const high750 = runC({ U: '750', n: '4', d: 30, altitude: 1500 });
  assert.match(String(row(high750, 'Ограничение по высоте')?.[1]), /500 кВ и выше.*средней фазы/);
  const pueRefs = N.applicableStandardsFor({ id: 'vl_corona_diameter_pue' }, 'pue');
  assert.ok(pueRefs[0]?.clauses.includes('2.5.81'), 'PUE reference includes clause 2.5.81');

  for (const bad of [{ altitude: 10000 }, { altitude: -600 }, { altitude: 'abc' }]) {
    const rows = runC(bad);
    assert.ok(rows.some(r => r[3] === 'bad'), 'invalid altitude rejected: ' + JSON.stringify(bad));
  }
}

/* ---------- BS EN 50341-2-18:2016: общие минимумы и примечание 2 ---------- */
{
  const current = tool('vl_min_section_pue');
  const runM = input => current.fn(core2.vals(current, { normProfile: 'iec', ...input }));
  const areaOf = rows => row(rows, 'Наименьшее допустимое сечение')?.[1];
  for (const [material, expected, section] of [
    ['al-steel', 31, '§9.2.1'],
    ['al-alloy', 31, '§9.2.1'],
    ['al', 31, '§9.2.1'],
    ['steel', 25, '§9.3.1'],
    ['copper', 16, '§9.4']
  ]) {
    const rows = runM({ iecLineType: 'general', iecMaterial: material });
    assert.equal(areaOf(rows), expected, `EN 50341 general minimum for ${material}`);
    assert.ok(String(row(rows, 'Основание')?.[1]).includes(section), `general minimum cites ${section}`);
  }
  assert.equal(areaOf(runM({ iecLineType: 'reinforced', iecVoltage: 'above84', iecMaterial: 'steel' })), 52, 'steel >84 kV reinforced line: 52 mm²');
  assert.equal(areaOf(runM({ iecLineType: 'reinforced', iecVoltage: 'above84', iecMaterial: 'steel', iecSeparation: 'yes' })), 33, 'steel >84 kV separation structure: 33 mm² (table 9.2 note 2)');
  assert.match(String(row(runM({ iecVoltage: 'above84', iecMaterial: 'al' }), 'Ограничение')?.[1]), /радиопомех/);
  assert.match(String(row(runM({ iecVoltage: 'above84', iecMaterial: 'al' }), 'Основание')?.[1]), /9\.1\/SE\.1/);
  for (const bad of [{ iecLineType: 'bad' }, { iecMaterial: 'steel', iecSeparation: 'bad' }, { iecMaterial: 'bad' }, { iecVoltage: 'bad' }]) {
    const rows = runM(bad);
    assert.ok(rows.some(r => r[3] === 'bad'), 'invalid EN 50341 input rejected: ' + JSON.stringify(bad));
  }
}

/* ---------- ПУЭ: таблицы главы 2.5 сверены с изданием 6/7 ---------- */
{
  const T = global.EANormativeTables && global.EANormativeTables.tables;
  assert.ok(T, 'numeric tables are loaded');
  const rows = id => T[id].rows;
  assert.deepEqual(rows('PUE-2.5.1')[0], ['I', 400, 25], '2.5.1: wind district I = 400 Pa (25 m/s)');
  assert.deepEqual(rows('PUE-2.5.1')[7], ['Особый', '>1500', '>49'], '2.5.1: special wind district');
  assert.deepEqual(T['PUE-2.5.2'].columns.slice(1), ['Тип А', 'Тип В', 'Тип С'], '2.5.2: terrain types A/B/C');
  assert.deepEqual(rows('PUE-2.5.2')[0], ['До 15', 1, 0.65, 0.4], '2.5.2: first row');
  assert.deepEqual(rows('PUE-2.5.3')[0], ['I', 10], '2.5.3: ice district I = 10 mm');
  assert.deepEqual(rows('PUE-2.5.3')[7], ['Особый', '>40'], '2.5.3: special ice district');
  assert.deepEqual(rows('PUE-2.5.4')[0], [25, 1, 10, 1], '2.5.4: Ki(25 m)=1.0, Kd(10 mm)=1.0');
  assert.deepEqual(rows('PUE-2.5.4')[4], [100, 2, 70, 0.6], '2.5.4: Ki(100 m)=2.0, Kd(70 mm)=0.6');
  const minSections = rows('PUE-2.5.5');
  assert.equal(minSections.length, 8, '2.5.5: eight rows of minimum sections');
  assert.deepEqual(minSections[0].slice(1), ['70', '50', '35/6,2', '35'], '2.5.5: no crossing, ice up to II');
  assert.deepEqual(minSections[6].slice(1), ['—', '—', '70/11', '—'], '2.5.5: multi-circuit up to 20 kV');
  const O = global.EANormativeStandards.standards['pue-7'].rulesData['overhead-lines'].rules;
  assert.equal(Number(minSections[0][3].split('/')[0]), O.mechanicalMin2_5_5.none.II.AC.split('/').map(Number)[0], '2.5.5 table agrees with calculation rule');
  assert.deepEqual(rows('PUE-2.5.6')[0], [110, '11,4 (АС 70/11)', '—'], '2.5.6: 110 kV single conductor');
  assert.deepEqual(rows('PUE-2.5.6')[5], [750, '—', '4 × 29,1 (4 × АС 400/93); 5 × 21,6 (5 × АС 240/32)'], '2.5.6: 750 kV split phase');
  assert.equal(rows('PUE-2.5.7').length, 23, '2.5.7: all mechanical stress rows');
  assert.deepEqual(rows('PUE-2.5.7')[0], ['Алюминиевые, 70–95 мм²', 35, 30, 56, 48], '2.5.7: aluminium 70–95 mm²');
  assert.deepEqual(rows('PUE-2.5.7')[20], ['Стальные провода', 50, 35, 310, 216], '2.5.7: steel wires');
  assert.equal(rows('PUE-2.5.8').length, 18, '2.5.8: all physical-mechanical rows');
  assert.deepEqual(rows('PUE-2.5.8')[0], ['Алюминиевые', 6.3, 23, 16], '2.5.8: aluminium');
  assert.deepEqual(rows('PUE-2.5.9')[0], ['Сталеалюминиевые, из термообработанного алюминиевого сплава со стальным сердечником и без него', '35–95', 80, 95], '2.5.9: vibration span');
  assert.deepEqual(rows('PUE-2.5.10')[0], ['Сталеалюминиевые марок АС при А/С 0,65–0,95', 'Более 70', 'Более 85'], '2.5.10: single conductor stress');
  assert.deepEqual(rows('PUE-2.5.11')[7], ['Стальные всех марок', 'Более 195', 'Более 215'], '2.5.11: split conductor steel stress');
}

/* ---------- Profile registry statuses and documented boundaries ---------- */
{
  const statusOf = id => {
    const t = tool(id);
    return { pue: N.applicableStandardsFor(t, 'pue')[0], iec: N.applicableStandardsFor(t, 'iec')[0], cfg: global.EANormativeToolProfiles.configFor(t) };
  };
  const minStatus = statusOf('vl_min_section_pue');
  assert.equal(minStatus.pue?.implemented, true, 'PUE minimum sections are fully covered for their declared scope');
  assert.equal(minStatus.iec?.implemented, true, 'IEC minimum sections (general + reinforced tables) are fully covered for their declared scope');
  const earthStatus = statusOf('vl_earthing_limit_pue');
  assert.equal(earthStatus.pue?.implemented, true, 'PUE earthing limits are fully covered for their declared scope');
  assert.equal(earthStatus.iec?.implemented, false, 'IEC earthing reference is an explicit refusal');
  assert.deepEqual(earthStatus.cfg.supported, ['pue'], 'IEC earthing profile remains unsupported');
  const coronaStatus = statusOf('vl_corona_diameter_pue');
  assert.equal(coronaStatus.pue?.implemented, true, 'PUE corona table + altitude handling are fully covered');
  assert.equal(coronaStatus.iec?.implemented, true, 'IEC corona in-scope CISPR method is implemented');
  assert.match(String(coronaStatus.iec?.embedded || ''), /Вне области \(принятая граница\)/, 'IEC corona discloses the accepted boundary');
}

console.log('Этап 4: воздушные линии (ПУЭ 2.5.129, 2.5.6/2.5.81, EN 50341-2-18) — PASS');
