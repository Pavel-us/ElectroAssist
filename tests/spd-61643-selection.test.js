'use strict';
const assert = require('node:assert/strict');
const store = new Map();
global.localStorage = { getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
global.window = global;
require('../src/iec-ampacity-db.js');
const { T, vals } = require('../src/core2.js');
require('../src/normative.js');
require('../src/normative-tool-profiles.js');

const select = T.find(t => t.id === 'spd_select');
const check = T.find(t => t.id === 'spd_check');
assert.ok(select && check, 'SPD selection and check calculators exist');
const row = (rows, label) => rows.find(r => r[0] === label);

/* GOST IEC 61643-12-2022, table 4: Uc minimum depends on system and SPD connection. */
{
  const base = vals(select, { phases: '1P', U: 230, system: 'TN-S', mode: 'L-N', Uc: 275 });
  const rows = select.fn(base);
  assert.equal(row(rows, 'Минимальное рекомендуемое Uc по таблице 4 ГОСТ IEC 61643-12-2022')[1], 253);
  assert.equal(row(rows, 'Uc против номинального напряжения')[3], 'ok');
  assert.equal(row(select.fn({ ...base, Uc: 250 }), 'Uc против номинального напряжения')[3], 'bad');

  const threePhaseLine = select.fn({ ...base, phases: '3P', U: 400, mode: 'L-PE' });
  assert.equal(row(threePhaseLine, 'Минимальное рекомендуемое Uc по таблице 4 ГОСТ IEC 61643-12-2022')[1], 254.03);
  const phaseToPhase = select.fn({ ...base, phases: '3P', U: 400, mode: 'L-L' });
  assert.equal(row(phaseToPhase, 'Минимальное рекомендуемое Uc по таблице 4 ГОСТ IEC 61643-12-2022')[1], 440);
  const itPhasePe = select.fn({ ...base, phases: '3P', U: 400, system: 'IT', mode: 'L-PE' });
  assert.equal(row(itPhasePe, 'Минимальное рекомендуемое Uc по таблице 4 ГОСТ IEC 61643-12-2022')[1], 440);
  assert.equal(row(select.fn({ ...base, Uc: 275, phases: '3P', U: 400, system: 'IT', mode: 'L-PE' }), 'Uc против номинального напряжения')[3], 'bad');

  const penInTt = select.fn({ ...base, system: 'TT', mode: 'L-PEN' });
  assert.equal(row(penInTt, 'Вид подключения УЗИП')[3], 'bad');
  assert.equal(row(penInTt, 'Минимальное рекомендуемое Uc по таблице 4 ГОСТ IEC 61643-12-2022')[1], 'не применяется');
}

/* GOST IEC 61643-12-2022, 7.5.2.3: In and Iimp requirements. */
{
  const base = vals(select, { position: 'incoming', exposure: 'indirect', type: '2', In: 20, Iimp: 12.5 });
  assert.equal(row(select.fn({ ...base, In: 3 }), 'In ≥ требуемого по 7.5.2.3')[3], 'bad');
  assert.equal(row(select.fn({ ...base, In: 3 }), 'Требуемый In по ГОСТ IEC 61643-12-2022')[1], 5);
  assert.equal(row(select.fn({ ...base, In: 5 }), 'In ≥ требуемого по 7.5.2.3')[3], 'ok');

  const directType2 = select.fn({ ...base, exposure: 'direct', type: '2', In: 30 });
  assert.equal(row(directType2, 'Класс испытаний УЗИП')[3], 'bad', 'direct lightning at the incoming requires class I');
  const directType1 = select.fn({ ...base, exposure: 'direct', type: '1', Iimp: 10 });
  assert.equal(row(directType1, 'Требуемый Iimp по ГОСТ IEC 61643-12-2022')[1], 12.5);
  assert.equal(row(directType1, 'Iimp ≥ требуемого по 7.5.2.3')[3], 'bad');
  assert.equal(row(select.fn({ ...base, exposure: 'direct', type: '1', Iimp: 12.5 }), 'Iimp ≥ требуемого по 7.5.2.3')[3], 'ok');

  const ct2Single = select.fn({ ...base, ct: 'CT2', mode: 'N-PE', phases: '1P', In: 8 });
  assert.equal(row(ct2Single, 'Требуемый In по ГОСТ IEC 61643-12-2022')[1], 10);
  assert.equal(row(ct2Single, 'In ≥ требуемого по 7.5.2.3')[3], 'bad');
  assert.equal(row(select.fn({ ...base, ct: 'CT2', mode: 'N-PE', phases: '1P', In: 10 }), 'In ≥ требуемого по 7.5.2.3')[3], 'ok');

  const ct2ThreeDirect = select.fn({ ...base, ct: 'CT2', mode: 'N-PE', phases: '3P', exposure: 'direct', type: '1', In: 20, Iimp: 40 });
  assert.equal(row(ct2ThreeDirect, 'Требуемый In по ГОСТ IEC 61643-12-2022')[1], 20);
  assert.equal(row(ct2ThreeDirect, 'Требуемый Iimp по ГОСТ IEC 61643-12-2022')[1], 50);
  assert.equal(row(ct2ThreeDirect, 'Iimp ≥ требуемого по 7.5.2.3')[3], 'bad');
  assert.equal(row(select.fn({ ...base, ct: 'CT2', mode: 'N-PE', phases: '3P', exposure: 'direct', type: '1', In: 20, Iimp: 50 }), 'Iimp ≥ требуемого по 7.5.2.3')[3], 'ok');
}

/* GOST IEC 61643-12-2022, 7.4.4–7.4.5 and GOST R IEC 62305-4-2016, annex C:
 * effective Up/F includes connecting-lead drop, 20 % margin and 10 m oscillation. */
{
  const base = vals(select, { Up: 1.5, Uw: 2.5, In: 20, wire: 0.5, dist: 5 });
  const upfLabel = 'Расчётное Up/F (Up + 0,1·I·L при L > 0,5 м; при L ≤ 0,5 м — Up с запасом 20 % по Uw; при расстоянии ≥10 м ×2)';
  let rows = select.fn(base);
  assert.equal(row(rows, upfLabel)[1], 1.5);
  assert.equal(row(rows, 'Допустимый Up по Uw (запас 20 % при L ≤ 0,5 м)')[1], 2);
  assert.equal(row(rows, 'ΔU на соединительных проводниках (0,1·I·L)')[1], 1);
  assert.match(String(row(rows, 'Учёт ΔU')[1]), /ΔU отдельно не добавляется.*Up \+ ΔU = 2,5 кВ/);
  assert.equal(row(rows, 'Up против импульсной стойкости')[3], 'ok');

  rows = select.fn({ ...base, wire: 1, In: 5 });
  assert.equal(row(rows, 'ΔU на соединительных проводниках (0,1·I·L)')[1], 0.5);
  assert.equal(row(rows, upfLabel)[1], 2);
  assert.equal(row(rows, 'Допустимый Up/F по Uw')[1], 2.5);
  assert.equal(row(rows, 'Учёт ΔU')[1], 'Добавлено к Up в Up/F');
  assert.equal(row(rows, 'Up против импульсной стойкости')[3], 'ok');

  rows = select.fn({ ...base, wire: 1, In: 20 });
  assert.equal(row(rows, 'ΔU на соединительных проводниках (0,1·I·L)')[1], 2);
  assert.equal(row(rows, 'Up против импульсной стойкости')[3], 'bad');

  rows = select.fn({ ...base, Up: 1.2, dist: 12 });
  assert.equal(row(rows, upfLabel)[1], 2.4);
  assert.equal(row(rows, 'Up против импульсной стойкости')[3], 'bad');
  rows = select.fn({ ...base, Up: 1, dist: 12 });
  assert.equal(row(rows, 'Up против импульсной стойкости')[3], 'ok');

  /* Reproduce report 0.12.2: TN-S 1P 230 V, L-N, CT1, 0.5 m, 5 m, In 20 kA, Up 1.5, Uw 2.5. */
  rows = select.fn(vals(select, { system: 'TN-S', phases: '1P', U: 230, mode: 'L-N', ct: 'CT1', position: 'incoming', exposure: 'indirect', Uc: 275, Up: 1.5, Uw: 2.5, type: '2', In: 20, Iimp: 12.5, Imax: 0, Ik: 6, Isccr: 25, Ifi: 0, UT: 0, Utov: 0, wire: 0.5, dist: 5, backup: true }));
  assert.equal(row(rows, 'ΔU на соединительных проводниках (0,1·I·L)')[1], 1);
  assert.equal(row(rows, upfLabel)[1], 1.5);
  assert.equal(row(rows, 'Допустимый Up по Uw (запас 20 % при L ≤ 0,5 м)')[1], 2);
  assert.equal(row(rows, 'Up против импульсной стойкости')[3], 'ok');
  assert.match(String(row(rows, 'Учёт ΔU')[1]), /справочно Up \+ ΔU = 2,5 кВ/);
}

/* GOST IEC 61643-12-2022, 7.5.2.2 and 7.5.2.4: TOV, Isccr, Ifi, back-up protection. */
{
  const base = vals(select, { UT: 335, Utov: 300, Ik: 6, Isccr: 25, backup: true });
  let rows = select.fn(base);
  assert.equal(row(rows, 'UT ≥ U_TOV (7.5.2.2)')[3], 'ok');
  assert.equal(row(rows, 'Isccr ≥ ожидаемого тока КЗ (7.5.2.4)')[3], 'ok');
  assert.equal(row(rows, 'Резервная защита')[3], 'warn');
  assert.equal(row(select.fn({ ...base, UT: 250 }), 'UT ≥ U_TOV (7.5.2.2)')[3], 'bad');
  assert.equal(row(select.fn({ ...base, Isccr: 10, Ik: 15 }), 'Isccr ≥ ожидаемого тока КЗ (7.5.2.4)')[3], 'bad');
  assert.equal(row(select.fn({ ...base, backup: false }), 'Резервная защита')[3], 'bad');

  const npe = select.fn({ ...base, mode: 'N-PE', Ik: 0.05, Ifi: 50 });
  assert.equal(row(npe, 'Ifi ≥ ожидаемого тока КЗ и минимума N-PE')[3], 'bad');
  assert.equal(row(select.fn({ ...base, mode: 'N-PE', Ik: 0.05, Ifi: 100 }), 'Ifi ≥ ожидаемого тока КЗ и минимума N-PE')[3], 'ok');
}

/* spd_check uses the same table 4 and Up/F rules for both normative profiles. */
{
  const base = vals(check, { Uc: 275, Umax: 253, Up: 1.5, Uw: 2.5, In: 20, Ireq: 10, system: 'TN-S', mode: 'L-N', wire: 0.5, dist: 5 });
  let rows = check.fn({ ...base, normProfile: 'pue' });
  const ucLabel = 'Uc ≥ Uc,min по таблице 4 (ГОСТ IEC 61643-12-2022)';
  assert.equal(row(rows, ucLabel)[3], 'ok');
  assert.equal(row(rows, 'Up/F с учётом длины выводов и расстояния')[3], 'ok');

  rows = check.fn({ ...base, normProfile: 'pue', Uc: 250 });
  assert.equal(row(rows, ucLabel)[3], 'bad');

  rows = check.fn({ ...base, normProfile: 'iec', system: 'IT', mode: 'L-PE', Uc: 275 });
  assert.equal(row(rows, 'Uc ≥ Uc,min по таблице 4 (IEC 61643-12:2020)')[3], 'bad', 'IT phase-PE requires at least 440 V for 230/400 V');
  assert.equal(row(rows, 'IEC 61643-12:2020, таблица 4: минимальное рекомендуемое Uc для L-PE в системе IT')[1], 440);

  rows = check.fn({ ...base, normProfile: 'pue', wire: 1, In: 20 });
  assert.equal(row(rows, 'Up/F с учётом длины выводов и расстояния')[3], 'bad');
}

/* Signal-line SPD check per GOST IEC 61643-22-2022: Uc, Up (common/differential),
 * LPZ table 4 category and insertion loss. */
{
  const base = vals(check, { kind: 'signal' });
  let rows = check.fn(base);
  assert.equal(row(rows, 'Вид защищаемой линии')[1], 'Сигнальная / телекоммуникационная');
  assert.equal(row(rows, 'Uc ≥ максимального длительного напряжения сигнальной линии')[3], 'ok');
  assert.equal(row(rows, 'Up синфазный < импульсной стойкости ОИТ')[3], 'ok');
  assert.equal(row(rows, 'Up дифференциальный < импульсной стойкости ОИТ')[3], 'ok');
  assert.equal(row(rows, 'Требуемая категория по таблице 4 ГОСТ IEC 61643-22-2022')[1], 'C2');
  assert.equal(row(rows, 'Категория УЗИП не ниже требуемой')[3], 'ok');
  assert.equal(row(rows, 'Вносимые потери')[3], 'warn');

  rows = check.fn({ ...base, sigUc: 20 });
  assert.equal(row(rows, 'Uc ≥ максимального длительного напряжения сигнальной линии')[3], 'bad');
  rows = check.fn({ ...base, sigUpCM: 1000 });
  assert.equal(row(rows, 'Up синфазный < импульсной стойкости ОИТ')[3], 'bad');
  rows = check.fn({ ...base, sigUpDM: 100 });
  assert.equal(row(rows, 'Up дифференциальный < импульсной стойкости ОИТ')[3], 'bad');

  rows = check.fn({ ...base, sigLpz: '0/1', sigCat: 'C2' });
  assert.equal(row(rows, 'Требуемая категория по таблице 4 ГОСТ IEC 61643-22-2022')[1], 'D1');
  assert.equal(row(rows, 'Категория УЗИП не ниже требуемой')[3], 'bad');
  rows = check.fn({ ...base, sigLpz: '0/1', sigCat: 'D1' });
  assert.equal(row(rows, 'Категория УЗИП не ниже требуемой')[3], 'ok');
  rows = check.fn({ ...base, sigLpz: '2/3', sigCat: 'C2' });
  assert.equal(row(rows, 'Требуемая категория по таблице 4 ГОСТ IEC 61643-22-2022')[1], 'C1');
  assert.equal(row(rows, 'Категория УЗИП не ниже требуемой')[3], 'ok');

  rows = check.fn({ ...base, sigIL: 2, sigILmax: 3 });
  assert.equal(row(rows, 'Вносимые потери УЗИП ≤ допустимых')[3], 'ok');
  rows = check.fn({ ...base, sigIL: 5, sigILmax: 3 });
  assert.equal(row(rows, 'Вносимые потери УЗИП ≤ допустимых')[3], 'bad');
}

console.log('УЗИП: выбор и проверка по ГОСТ IEC 61643-12-2022, таблице 4, ГОСТ IEC 61643-22-2022 и ГОСТ Р МЭК 62305-4-2016 — PASS');
