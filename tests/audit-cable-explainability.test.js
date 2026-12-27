'use strict';
/* Audit regressions: cable selection trace, explicit temperature labels,
 * report sanitization and PUE table titles. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const core = require('../src/core.js');
require('../src/core2.js');
const T = core.T;
const get = id => {
  const tool = T.find(t => t.id === id);
  assert.ok(tool, `calculator ${id} exists`);
  return tool;
};
const row = (rows, label) => {
  const found = rows.find(r => r[0] === label);
  assert.ok(found, `row "${label}" exists`);
  return found;
};

/* ---------- cablebybreaker: audit example C16, 2.5 mm², 30 m, 230 V, PVC, 30 °C ---------- */
{
  const tool = get('cablebybreaker');
  const result = tool.fn(core.vals(tool, {
    In: 16, curve: 'C', U: 230, ph: 1, mat: 'cu', L: 30, cos: 0.95, du: 3,
    temp: 30, insul: 'pvc', condT: 20, xkm: 0, group: 1, install: 'air'
  }));
  assert.equal(row(result, 'Предварительное сечение')[1], 4, 'accepted section is 4 mm²');
  assert.ok(Math.abs(row(result, 'Падение напряжения при 70 °C (ПВХ)')[1] - 2.0448289) < 0.001,
    'voltage drop is labelled with PVC conductor temperature');
  assert.ok(Math.abs(row(result, 'Падение напряжения при 20 °C')[1] - 1.7090087) < 0.001,
    '20 °C reference remains available');
  assert.equal(row(result, 'Минимальное сечение по длительно допустимому току (In ≤ Iдоп)')[1], 1.5,
    'minimum continuous-current section is 1.5 mm²');
  const reason = String(row(result, 'Причина выбора сечения')[1]);
  assert.match(reason, /По длительно допустимому току \(In ≤ Iдоп\) минимально проходит 1,5 мм²/);
  assert.match(reason, /проверка охватывает только это условие/);
  assert.match(reason, /Принято 4 мм²/);
  assert.match(reason, /1,5 мм² — 5,45 % > 3 %/);
  assert.match(reason, /2,5 мм² — 3,27 % > 3 %/);
  assert.match(reason, /70 °C \(ПВХ\)/);
  assert.equal(row(result, 'Причина выбора сечения')[3], 'warn');
  const overload = row(result, 'Примечание по защите от перегрузки');
  assert.equal(overload[3], 'warn', 'tight overload margin on 1.5 mm² is flagged');
  assert.match(String(overload[1]), /ГОСТ IEC 60898-1/);
  assert.match(String(overload[1]), /I2 = 1,45·In = 23,2 А/);
  assert.match(String(overload[1]), /I2 ≤ 1,45·Iдоп выполняется \(23,2 А ≤ 25,9 А\), запас 11,6 %/);
  assert.match(String(overload[1]), /не менее 2,5 мм²/);
  assert.match(String(overload[1]), /IEC 60947-2/);
}

/* ---------- manual 20 °C has an explicit label and no duplicate 20 °C row ---------- */
{
  for (const [id, field, main] of [
    ['cablebybreaker', 'condT', 'Падение напряжения при 20 °C (вручную)'],
    ['cablebywire', 'condT', 'Падение напряжения при Iдоп, 20 °C (вручную)'],
    ['cablebydrop', 'T', 'Падение напряжения при 20 °C (вручную)']
  ]) {
    const tool = get(id);
    const result = tool.fn(core.vals(tool, { insul: 'custom', [field]: 20 }));
    assert.ok(result.some(r => r[0] === main), `${id}: manual 20 °C label is explicit`);
    assert.ok(!result.some(r => r[0].startsWith('Падение напряжения при 20 °C') && !r[0].includes('вручную')),
      `${id}: duplicate 20 °C row is not shown when calculated at 20 °C`);
  }
}

/* ---------- quick and cablemulti carry the same decision trace ---------- */
{
  const quick = get('quick');
  const result = quick.fn(core.vals(quick, { P: 3.5, U: 220, ph: 1, cos: 1, L: 60, mat: 'cu', insul: 'pvc' }));
  assert.equal(row(result, 'Сечение')[1], 4, 'quick increases section to 4 mm² for voltage drop');
  const reason = String(row(result, 'Причина выбора сечения')[1]);
  assert.match(reason, /1,5 мм² — .* > 5 %/);
  assert.match(reason, /2,5 мм² — .* > 5 %/);
  assert.match(reason, /Принято 4 мм²/);

  const multi = get('cablemulti');
  const table = {};
  for (const s of [1.5, 2.5, 4, 6, 10, 16, 25, 35, 50, 70, 95, 120, 150, 185, 240]) table[s] = 1000;
  const previousWindow = global.window;
  global.window = { EANormative: { ampacityTable: () => table } };
  try {
    const out = multi.fn(core.vals(multi));
    assert.equal(row(out, 'Минимальное найденное сечение')[1], 25, 'cablemulti selects 25 mm² by short-circuit criterion');
    assert.equal(row(out, 'Минимальное сечение по длительно допустимому току')[1], 1.5, 'trace reports continuous-current minimum');
    assert.equal(row(out, 'Минимальное сечение по падению напряжения')[1], 4, 'trace reports voltage-drop minimum');
    assert.equal(row(out, 'Минимальное сечение по термической стойкости КЗ')[1], 25, 'trace reports short-circuit minimum');
    const reason = String(row(out, 'Причина выбора сечения')[1]);
    assert.match(reason, /Принято 25 мм²/);
    assert.match(reason, /по длительно допустимому току — 1,5 мм², по ΔU — 4 мм², по термической стойкости КЗ — 25 мм²/);
  } finally {
    global.window = previousWindow;
  }
}

/* ---------- cable_sizing_full trace and check-only tools explain their outcome ---------- */
{
  const full = get('cable_sizing_full');
  const result = full.fn(core.vals(full));
  const reason = String(row(result, 'Причина выбора сечения')[1]);
  assert.match(reason, /Принято 25 мм²/);
  assert.match(reason, /по ΔU — 4 мм²/);
  assert.match(reason, /по термической стойкости — 25 мм²/);
  assert.ok(row(result, 'Минимальное сечение по термической стойкости КЗ').length > 0);

  const drop = get('cablebydrop');
  const dropResult = drop.fn(core.vals(drop));
  assert.match(String(row(dropResult, 'Причина превышения падения напряжения')[1]), /увеличьте сечение или сократите длину/);
  assert.ok(row(dropResult, 'Оценка выбранного сечения'));

  const wire = get('cablebywire');
  const wireResult = wire.fn(core.vals(wire));
  assert.ok(row(wireResult, 'Оценка выбранного сечения'));
  assert.ok(row(wireResult, 'Причина выбора автомата'));
}

/* ---------- batch 1: mcb and cable_protect trace + overload checks ---------- */
{
  const mcb = get('mcb');
  const defaults = mcb.fn(core.vals(mcb, { Iz: 27 }));
  assert.equal(row(defaults, 'Номинал автомата')[1], 16);
  assert.equal(row(defaults, 'Минимальный номинал по току нагрузки')[1], 16);
  assert.equal(row(defaults, 'Максимальный номинал из ряда по допустимому току кабеля')[1], 25);
  assert.match(String(row(defaults, 'Отклонённые меньшие номиналы')[1]), /6 А < 14 А; 10 А < 14 А/);
  const reason = String(row(defaults, 'Причина выбора номинала и кривой')[1]);
  assert.match(reason, /Номинал 16 А — ближайший в ряду 6–63 А не ниже тока нагрузки 14 А/);
  assert.match(reason, /Условие Iнагр ≤ Iном ≤ Iдоп выполняется: 14 ≤ 16 ≤ 27 А/);
  assert.match(reason, /Принята кривая B: нижняя граница мгновенного расцепления 3·Iном = 48 А/);
  assert.match(reason, /1,2·Iпуск = 1,2·1·14 = 16,8 А \(Iпуск = 14 А\)/);
  assert.match(reason, /Не прошли кривые: C \(пуск в зоне расцепления\), K \(пуск в зоне расцепления\), D \(пуск в зоне расцепления\)/);
  const note = row(defaults, 'Примечание по защите от перегрузки');
  assert.equal(note[3], 'ok');
  assert.match(String(note[1]), /I2 = 1,45·In = 23,2 А/);
  assert.match(String(note[1]), /23,2 А ≤ 39,2 А/);
  assert.match(String(note[1]), /запас 68,8 %/);
  assert.match(String(note[1]), /IEC 60947-2/);

  const motor = mcb.fn(core.vals(mcb, { I: 14, kp: 7, Iz: 27, S: 2.5, mat: 'cu' }));
  assert.equal(row(motor, 'Кривая')[1], 'K');
  const curveReason = String(row(motor, 'Причина выбора номинала и кривой')[1]);
  assert.match(curveReason, /Принята кривая K: нижняя граница мгновенного расцепления 8·Iном = 128 А/);
  assert.match(curveReason, /1,2·Iпуск = 1,2·7·14 = 117,6 А \(Iпуск = 98 А\)/);
  assert.match(curveReason, /Не прошли кривые: B \(пуск выше верхней границы\), C \(пуск в зоне расцепления\), D \(пуск в зоне расцепления\)/);

  const tight = mcb.fn(core.vals(mcb, { I: 14, kp: 1, Iz: 16, S: 2.5, mat: 'cu' }));
  assert.equal(row(tight, 'Примечание по защите от перегрузки')[3], 'warn',
    'small overload margin is flagged in mcb');

  const protect = get('cable_protect');
  const good = protect.fn(core.vals(protect, {
    Ib: 32, In: 32, Iz: 40, Isc: 6000, Icu: 10, Ik: 6000, t: 0.1, k: 115, S: 25
  }));
  assert.equal(row(good, 'Условие нагрузки: Ib ≤ In ≤ Iz')[3], 'ok');
  assert.equal(row(good, 'Отключающая способность ≥ ток КЗ')[3], 'ok');
  assert.equal(row(good, 'Термическая стойкость I√t ≤ kS')[3], 'ok');
  const goodOverload = row(good, 'Проверка перегрузки I2 ≤ 1,45·Iz');
  assert.equal(goodOverload[3], 'ok');
  assert.match(String(goodOverload[1]), /I2 = 1,45·In = 46,4 А/);
  assert.match(String(goodOverload[1]), /46,4 А ≤ 58 А/);
  assert.match(String(goodOverload[1]), /запас 25 %/);
  assert.match(String(row(good, 'Итог')[1]), /Проверенные условия выполняются/);

  const bad = protect.fn(core.vals(protect, { Ib: 32, In: 32, Iz: 20, Isc: 6000, Icu: 10, Ik: 6000, t: 0.1, k: 115, S: 10 }));
  const badOverload = row(bad, 'Проверка перегрузки I2 ≤ 1,45·Iz');
  assert.equal(badOverload[3], 'bad');
  assert.match(String(badOverload[1]), /НЕ выполняется \(46,4 А > 29 А\), дефицит 37,5 %/);
  const summary = String(row(bad, 'Итог')[1]);
  assert.match(summary, /Не выполняются условия: Ib ≤ In ≤ Iz; I2 ≤ 1,45·Iz; I·√t ≤ k·S/);
  assert.equal(row(bad, 'Итог')[3], 'bad');

  const smallMargin = protect.fn(core.vals(protect, {
    Ib: 32, In: 32, Iz: 35, Isc: 6000, Icu: 10, Ik: 6000, t: 0.1, k: 115, S: 25
  }));
  const marginRow = row(smallMargin, 'Проверка перегрузки I2 ≤ 1,45·Iz');
  assert.equal(marginRow[3], 'warn');
  assert.match(String(marginRow[1]), /Малый запас: увеличьте сечение или уменьшите номинал/);
}

/* ---------- batch 2: motor protection and starter selection trace ---------- */
{
  const mpcb = get('motor_mpcb_select');
  const mpcbRows = mpcb.fn(core.vals(mpcb));
  assert.equal(row(mpcbRows, 'Предварительный диапазон регулировки MPCB')[1], '13…18 А');
  assert.equal(row(mpcbRows, 'Минимальный диапазон по току двигателя')[1], '13…18 А');
  assert.match(String(row(mpcbRows, 'Отклонённые меньшие диапазоны')[1]), /9…14 А \(верх 14 А < 18 А\); меньших диапазонов: 11/);
  const mpcbReason = String(row(mpcbRows, 'Причина выбора диапазона MPCB')[1]);
  assert.match(mpcbReason, /Принят ориентировочный диапазон 13…18 А — первый в ряду, включающий ток двигателя 18 А/);
  assert.match(mpcbReason, /Уставка теплового расцепителя выставляется на ток шильдика 18 А/);
  assert.match(mpcbReason, /Пусковой режим 7×In, 6 пуск\/ч/);

  const fuse = get('motor_fuse_select');
  const fuseRows = fuse.fn(core.vals(fuse));
  assert.equal(row(fuseRows, 'Расчётный ток выбора вставки')[1], 28.8);
  assert.equal(row(fuseRows, 'Минимальный номинал по расчётному току')[1], 32);
  assert.match(String(row(fuseRows, 'Отклонённые меньшие номиналы')[1]), /2, 4, 6, 10, 16, 20, 25 А < 28,8 А/);
  const fuseReason = String(row(fuseRows, 'Причина выбора номинала')[1]);
  assert.match(fuseReason, /Принят номинал 32 А/);
  assert.match(fuseReason, /aM: 1,6·Iном = 1,6·18 = 28,8 А/);
  assert.match(fuseReason, /проверка плавления при пуске/);
  const fuseGg = fuse.fn(core.vals(fuse, { kind: 'gG' }));
  assert.match(String(row(fuseGg, 'Причина выбора номинала')[1]), /gG: 1,25·Iном = 1,25·18 = 22,5 А/);
  assert.equal(row(fuseGg, 'Минимальный номинал по расчётному току')[1], 25);

  const starter = get('motor_starter_select');
  const starterRows = starter.fn(core.vals(starter));
  assert.equal(row(starterRows, 'Минимальный номинал контактора по току')[1], 18);
  assert.equal(row(starterRows, 'Отклонённые меньшие номиналы контактора')[1], '6, 9, 12 А < 14,48 А');
  const starterReason = String(row(starterRows, 'Причина выбора контактора')[1]);
  assert.match(starterReason, /Принят номинал 18 А — ближайший в ряду 6–630 А не ниже требуемого рабочего тока Ie = 14,48 А/);
  assert.match(starterReason, /меньшие номиналы 6, 9, 12 А ниже требуемого тока/);
  const relayReason = String(row(starterRows, 'Причина выбора диапазона теплового реле')[1]);
  assert.match(relayReason, /Требуемая уставка 14,48 А входит в первый подходящий диапазон 12…18 А/);
  assert.match(relayReason, /меньшие диапазоны .* имеют верхнюю границу ниже уставки/);
  const coordination = row(starterRows, 'Проверка координации');
  assert.equal(coordination[3], 'ok');
  assert.match(String(coordination[1]), /Icu = 15 кА ≥ расчётный Iкз = 10 кА/);
  const badStarter = starter.fn(core.vals(starter, {
    mode: 'current', I: 18, control: '24dc', relayConn: 'line', Isc: 16, Icu: 10
  }));
  assert.equal(row(badStarter, 'Проверка координации')[3], 'bad');
  assert.match(String(row(badStarter, 'Проверка координации')[1]), /НЕ выполняется: Icu = 10 кА < расчётный Iкз = 16 кА/);
  const deltaStarter = starter.fn(core.vals(starter, {
    mode: 'current', I: 18, control: '230ac', relayConn: 'delta', Isc: 8, Icu: 10
  }));
  const deltaText = String(row(deltaStarter, 'Причина выбора диапазона теплового реле')[1]);
  assert.match(deltaText, /линейный ток 18 А \/ √3, реле внутри треугольника/);
  assert.match(deltaText, /диапазон 9…13 А/);

  const relay = get('thermal_relay_select');
  const relayRows = relay.fn(core.vals(relay));
  assert.equal(row(relayRows, 'Требуемая уставка 1,05·Iном')[1], 18.9);
  assert.match(String(row(relayRows, 'Минимальная ширина диапазона уставки')[1]), /16…20 А \(4 А, TF42-20/);
  const rejected = String(row(relayRows, 'Отклонённые меньшие диапазоны')[1]);
  assert.match(rejected, /моделей с верхней границей диапазона ниже уставки 18,9 А/);
  assert.match(rejected, /РТТ-11/);
  const thermalReason = String(row(relayRows, 'Причина выбора диапазона и модели')[1]);
  assert.match(thermalReason, /Требуемая уставка 1,05·Iном = 18,9 А\./);
  assert.match(thermalReason, /8 с диапазоном, включающим уставку, и 5 только с диапазоном, включающим Iном/);
  assert.match(thermalReason, /Принята первая по сортировке модель TF42-20/);
  assert.match(thermalReason, /Сортировка: статус подтверждения → не снято с производства → покрытие уставки → минимальная ширина диапазона/);
  assert.equal(row(relayRows, 'Причина выбора диапазона и модели')[3], 'ok');
}

/* ---------- batch 3: SSR, PSU and control transformer selection trace ---------- */
{
  const ssr = get('ssr_select');
  const ssrRows = ssr.fn(core.vals(ssr));
  assert.ok(Math.abs(row(ssrRows, 'Требуемый паспортный ток после учёта дерейтинга')[1] - 26.6666667) < 0.001);
  assert.equal(row(ssrRows, 'Минимальный номинал SSR по расчётному току')[1], 30);
  assert.equal(row(ssrRows, 'Отклонённые меньшие номиналы SSR')[1], '5, 10, 15, 20, 25 А < 26,67 А');
  const ssrReason = String(row(ssrRows, 'Причина выбора номинала SSR')[1]);
  assert.match(ssrReason, /Iнагр·inrush\/derate = 8·2\/0,6 = 26,67 А/);
  assert.match(ssrReason, /Принят номинал 30 А — ближайший в ряду SSR не ниже расчётного тока/);
  assert.match(ssrReason, /Выбор предварительный: проверить импульсный ток, охлаждение\/радиатор, ток утечки, dv\/dt и защиту от КЗ/);
  const ssrDc = ssr.fn(core.vals(ssr, { load: 'dc-ind', U: 24, I: 2, inrush: 5, amb: 50, derate: 0.5, leak: 1 }));
  assert.equal(row(ssrDc, 'Минимальный номинал SSR по расчётному току')[1], 20);
  assert.match(String(row(ssrDc, 'Причина выбора номинала SSR')[1]), /Принят номинал 20 А/);

  const psu = get('asu_psu_select');
  const psuRows = psu.fn(core.vals(psu));
  assert.equal(row(psuRows, 'Предварительный номинал блока из типового ряда')[1], 240);
  assert.equal(row(psuRows, 'Минимальный номинал блока из типового ряда')[1], 240);
  assert.equal(row(psuRows, 'Отклонённые меньшие номиналы блока')[1], '18 меньших номиналов; ближайшие: 100, 120, 150 Вт < 200 Вт');
  const psuReason = String(row(psuRows, 'Причина выбора номинала блока')[1]);
  assert.match(psuReason, /Суммарный длительный ток 5 А; расчётный ток 5·1,2·\(1\+25\/100\) = 7,5 А/);
  assert.match(psuReason, /с учётом снижения доступной мощности 10% требуется номинальная мощность 200 Вт/);
  assert.match(psuReason, /Принят блок 240 Вт — ближайший в типовом ряду не ниже требуемой мощности/);
  const psuHuge = psu.fn(core.vals(psu, { Iplc: 30, Isens: 0, Irelay: 0, Iother: 0, reserve: 0, derate: 0, startup: 1 }));
  assert.match(String(row(psuHuge, 'Причина выбора номинала блока')[1]), /выше встроенного ряда до 480 Вт/);

  const transformer = get('control_transformer_select');
  const trRows = transformer.fn(core.vals(transformer));
  assert.equal(row(trRows, 'Предварительный номинал трансформатора')[1], 250);
  assert.equal(row(trRows, 'Минимальный номинал трансформатора из типового ряда')[1], 250);
  assert.equal(row(trRows, 'Отклонённые меньшие номиналы трансформатора')[1], '25, 40, 63, 100, 160 ВА < 206,25 ВА');
  const trReason = String(row(trRows, 'Причина выбора номинала трансформатора')[1]);
  assert.match(trReason, /S = Sдлит \+ kодн·\(Sпуск \+ Sпроч\.пуск\) = 60 \+ 0,5·\(180 \+ 30\) = 165 ВА/);
  assert.match(trReason, /с запасом 25% требуется 206,25 ВА/);
  assert.match(trReason, /Принят номинал 250 ВА — ближайший в ряду не ниже требуемой мощности/);
  assert.match(trReason, /токи вторичной цепи \(8,59 А\)/);
}

/* ---------- batch 4: SPD, RCD, overhead-line minimum, cable gland and VFD reactor ---------- */
{
  const spdSelect = get('spd_select');
  const spdDefault = spdSelect.fn(core.vals(spdSelect));
  const spdSummary = row(spdDefault, 'Причина выбора параметров УЗИП');
  assert.equal(spdSummary[3], 'bad');
  assert.match(String(spdSummary[1]), /Тип УЗИП 2, Uc=275 В, Up=1,5 кВ, In=20 кА/);
  assert.match(String(spdSummary[1]), /Не выполнены проверки: Резервная защита/);
  assert.match(String(spdSummary[1]), /Требуют подтверждения: Ifi/);
  const spdGood = spdSelect.fn(core.vals(spdSelect, { backup: true, UT: 335, Utov: 300, Ifi: 6000 }));
  const spdGoodSummary = row(spdGood, 'Причина выбора параметров УЗИП');
  assert.equal(spdGoodSummary[3], 'warn');
  assert.match(String(spdGoodSummary[1]), /Требуют подтверждения: Резервная защита/);
  assert.match(String(spdGoodSummary[1]), /Обязательные проверенные условия выполняются/);

  const spdCheck = get('spd_check');
  const spdCheckRows = spdCheck.fn(core.vals(spdCheck));
  const spdCheckSummary = row(spdCheckRows, 'Причина результата проверки УЗИП');
  assert.equal(spdCheckSummary[3], 'ok');
  assert.match(String(spdCheckSummary[1]), /Силовая линия, профиль IEC: Uc=275 В/);
  assert.match(String(spdCheckSummary[1]), /требуется I ≥ 10 кА/);
  assert.match(String(spdCheckSummary[1]), /Проверенные обязательные условия выполняются/);
  const spdCheckBad = spdCheck.fn(core.vals(spdCheck, { Uc: 250, Umax: 253 }));
  const spdCheckBadSummary = row(spdCheckBad, 'Причина результата проверки УЗИП');
  assert.equal(spdCheckBadSummary[3], 'bad');
  assert.match(String(spdCheckBadSummary[1]), /Не выполнены условия: .*Uc ≥ Uc,min/);
  const spdSignal = spdCheck.fn(core.vals(spdCheck, { kind: 'signal' }));
  const spdSignalSummary = row(spdSignal, 'Причина результата проверки УЗИП');
  assert.equal(spdSignalSummary[3], 'warn');
  assert.match(String(spdSignalSummary[1]), /Сигнальная линия: Uc=30 В/);
  assert.match(String(spdSignalSummary[1]), /Требуют подтверждения: Вносимые потери/);

  const rcd = get('rcd_type_select');
  const rcdRows = rcd.fn(core.vals(rcd));
  assert.equal(row(rcdRows, 'Отклонённые типы по форме тока')[1], 'типы A, F, B не требуются для синусоидального переменного тока');
  const rcdReason = row(rcdRows, 'Причина выбора типа и уставки');
  assert.equal(rcdReason[3], 'ok');
  assert.match(String(rcdReason[1]), /синусоидальный переменный \(AC\) → тип AC/);
  assert.match(String(rcdReason[1]), /защита людей \(уставка 30 мА; для особых помещений — 10 мА\)/);
  assert.match(String(rcdReason[1]), /подтверждён каталогами/);
  const rcdB = rcd.fn(core.vals(rcd, { currentType: 'smooth' }));
  assert.equal(row(rcdB, 'Тип УЗО')[1], 'B');
  assert.equal(row(rcdB, 'Отклонённые типы по форме тока')[1], 'типы AC и A не подходят для сглаженного постоянного тока');
  assert.equal(row(rcdB, 'Причина выбора типа и уставки')[3], 'warn');

  const vl = get('vl_min_section_pue');
  const vlRows = vl.fn(core.vals(vl, { normProfile: 'pue', kind: 'vli-1kv', ice: '15', wire: 'A', S: 25 }));
  const vlReason = row(vlRows, 'Причина выбора наименьшего сечения');
  assert.equal(vlReason[3], 'bad');
  assert.match(String(vlReason[1]), /Определяющее ограничение — механическая прочность: ВЛ до 1 кВ, провод A, гололёд bэ=15 мм/);
  assert.match(String(vlReason[1]), /Принятое сечение 25 мм² не проходит \(< 35 мм²\); требуется увеличить до 35 мм²/);
  assert.match(String(row(vlRows, 'Отклонённые меньшие сечения')[1]), /Сечения ниже нормативного минимума \(35 мм²\)/);
  const vlIec = vl.fn(core.vals(vl, { normProfile: 'iec', iecVoltage: '55', iecMaterial: 'al-steel' }));
  assert.match(String(row(vlIec, 'Причина выбора наименьшего сечения')[1]), /BS EN 50341-2-18:2016.*62 мм²/);

  const gland = get('cable_gland_select');
  const glandRows = gland.fn(core.vals(gland));
  const glandReason = row(glandRows, 'Причина выбора/проверки ввода');
  assert.equal(glandReason[3], 'ok');
  assert.match(String(glandReason[1]), /Кабель d = 12 мм входит в диапазон зажима 10…14 мм/);
  assert.match(String(glandReason[1]), /IP68 не ниже требуемого IP66/);
  assert.match(String(glandReason[1]), /Ex-исполнение не требуется по вводу/);
  assert.match(String(glandReason[1]), /Не подходят вводы с диапазоном, не включающим 12 мм/);
  const glandBad = gland.fn(core.vals(gland, { d: 16 }));
  assert.equal(row(glandBad, 'Причина выбора/проверки ввода')[3], 'bad');
  assert.match(String(row(glandBad, 'Причина выбора/проверки ввода')[1]), /не входит в диапазон зажима 10…14 мм.*нужен зажим с максимальным диаметром ≥ 16 мм/);

  const reactor = get('vfdreactor');
  const reactorRows = reactor.fn(core.vals(reactor));
  assert.ok(row(reactorRows, 'Минимальная индуктивность на фазу по заданному падению')[1] > 0);
  assert.match(String(row(reactorRows, 'Отклонённые меньшие индуктивности')[1]), /Меньше .* мГн при токе 32 А/);
  const reactorReason = String(row(reactorRows, 'Причина выбора дросселя')[1]);
  assert.match(reactorReason, /L = ΔU·U\/\(2π·f·√3·I\) = .* мГн/);
  assert.match(reactorReason, /Дроссель с меньшей индуктивностью не обеспечит заданное падение напряжения/);
  const filterRows = reactor.fn(core.vals(reactor, { type: 'dudt', cable: 80, insul: 'old' }));
  const filterReason = row(filterRows, 'Причина выбора типа и определяющее ограничение');
  assert.equal(filterReason[3], 'warn');
  assert.match(String(filterReason[1]), /Тип «Фильтр du\/dt» выбран пользователем/);
  assert.match(String(filterReason[1]), /длина кабеля 50 м или более/);
  assert.ok(row(filterRows, 'Граница применимости'));
}

/* ---------- batch 5: remaining selection tools and standard-series choices ---------- */
{
  const e24 = get('e24');
  const e24Rows = e24.fn(core.vals(e24));
  assert.equal(row(e24Rows, 'Ближайший')[1], 4700);
  assert.match(String(row(e24Rows, 'Причина выбора номинала')[1]), /Расчётное 4[\s\u00a0]?560 Ом\. Ближайший по модулю отклонения номинал ряда E24: 4[\s\u00a0]?700 Ом \(отклонение 3,07 %\)/);
  assert.match(String(row(e24Rows, 'Отклонённые меньшие номиналы ряда')[1]), /3600, 3900, 4300 Ом/);

  const led = get('led');
  const ledRows = led.fn(core.vals(led));
  assert.equal(row(ledRows, 'Отклонённые меньшие номиналы E24')[1], '110, 120, 130 Ом < 150 Ом');
  const ledReason = String(row(ledRows, 'Причина выбора номинала E24')[1]);
  assert.match(ledReason, /\(5 − 2\) В \/ 20 мА = 150 Ом/);
  assert.match(ledReason, /Выбран ближайший больший номинал E24 150 Ом/);
  assert.match(ledReason, /меньшие номиналы 100 Ом, 110 Ом, 120 Ом, 130 Ом ниже расчётного/);
  assert.match(String(row(ledRows, 'Причина выбора мощности резистора')[1]), /Выбран ближайший стандартный номинал 0,125 Вт/);

  const mov = get('mov');
  const movRows = mov.fn(core.vals(mov));
  assert.equal(row(movRows, 'Отклонённые меньшие номиналы MOV')[1], '175, 230, 250 В AC < 253 В');
  const movReason = String(row(movRows, 'Причина выбора варистора')[1]);
  assert.match(movReason, /U·\(1\+tol\/100\) = 230·\(1\+10\/100\) = 253 В/);
  assert.match(movReason, /первый номинал Vac из ряда MOV ≥ этого значения: 275 В AC/);

  const zener = get('zener');
  const zenerRows = zener.fn(core.vals(zener));
  assert.equal(row(zenerRows, 'Рекомендуемый стандартный номинал мощности резистора')[1], 0.5);
  assert.equal(row(zenerRows, 'Отклонённые меньшие стандартные мощности')[1], '0,125 Вт, 0,25 Вт < 0,345 Вт');
  assert.match(String(row(zenerRows, 'Причина выбора/проверки')[1]), /с запасом ×2 требуется 0,345 Вт, рекомендуется ближайший стандартный номинал 0,5 Вт/);

  const bridge = get('bridge');
  const bridgeRows = bridge.fn(core.vals(bridge));
  assert.match(String(row(bridgeRows, 'Отклонённые меньшие ёмкости')[1]), /Меньше .*дадут пульсацию больше 1 В/);
  assert.match(String(row(bridgeRows, 'Причина выбора ёмкости фильтра')[1]), /C = I\/\(2·f·ΔU\) = 1\/\(2·50·1\) = .* мкФ/);
  assert.match(String(row(bridgeRows, 'Причина выбора диодов')[1]), /с запасом ×2 требуется ток диода не менее 1 А; обратное напряжение не менее 1,5·√2·U = 25,46 В/);

  const motor = get('motor_select');
  const motorRows = motor.fn(core.vals(motor));
  assert.equal(row(motorRows, 'Отклонённые меньшие стандартные мощности')[1], 'ближайшие: 5,5, 7,5, 11 кВт < 13,92 кВт');
  const motorReason = String(row(motorRows, 'Причина выбора мощности двигателя')[1]);
  assert.match(motorReason, /Pрасч = Pнагр·sf·\(1\+запас\/100\) = 11·1,15·\(1\+10\/100\) = 13,92 кВт/);
  assert.match(motorReason, /Принята ближайшая стандартная мощность 15 кВт из ряда IEC/);
  assert.match(motorReason, /ближайший меньший номинал 11 кВт < 13,92 кВт отклонён/);

  const rev = get('motor_reversing_starter');
  const revRows = rev.fn(core.vals(rev));
  assert.equal(row(revRows, 'Отклонённые меньшие номиналы контакторов')[1], '6 А < 12 А; 9 А < 12 А');
  assert.match(String(row(revRows, 'Причина выбора номинала контактора')[1]), /Принят номинал 12 А — ближайший в ряду контакторов не ниже тока двигателя 12 А; меньшие номиналы 6, 9 А ниже тока двигателя/);

  const brake = get('vfd_brake_resistor_select');
  const brakeRows = brake.fn(core.vals(brake));
  assert.match(String(row(brakeRows, 'Отклонённые меньшие сопротивления')[1]), /Меньше 35 Ом недопустимы/);
  assert.match(String(row(brakeRows, 'Причина выбора минимального сопротивления')[1]), /Rmin,расч = max\(Rmin привода 30 Ом; Ubrake\/IbrakeMax = 700\/20 = 35 Ом\) = 35 Ом/);

  const filter = get('vfd_filter_select');
  const filterRows = filter.fn(core.vals(filter));
  const filterReason = row(filterRows, 'Причина выбора/проверки фильтра');
  assert.equal(filterReason[3], 'warn');
  assert.match(String(filterReason[1]), /Тип «Сетевой ЭМС-фильтр», категория C2: I_ЧРП=16 А, I_ф=16 А/);
  assert.match(String(filterReason[1]), /L_экв=50 м при L_макс=30 м/);

  const passive = get('passive_component_network_select');
  const passiveRows = passive.fn(core.vals(passive));
  assert.match(String(row(passiveRows, 'Отклонённые меньшие номиналы ряда')[1]), /75 Ом, 82 Ом, 91 Ом < 100 Ом/);
  assert.match(String(row(passiveRows, 'Причина выбора номинала')[1]), /Идеальный номинал одного элемента 100 Ом; в ряду E24 выбран ближайший стандартный номинал 100 Ом/);

  const pipe = get('pipe_sizing_flow');
  const pipeRows = pipe.fn(core.vals(pipe));
  assert.match(String(row(pipeRows, 'Отклонённые меньшие диаметры')[1]), /Меньше .* мм при расходе 10 м³\/ч дадут скорость выше 2 м\/с/);
  const pipeReason = row(pipeRows, 'Причина выбора/проверки диаметра');
  assert.equal(pipeReason[3], 'ok');
  assert.match(String(pipeReason[1]), /Dmin = √\(4Q\/\(π·vmax\)\) = 42,05 мм\. Принят D=50 мм → скорость 1,415 м\/с ≤ 2 м\/с/);

  const ups = get('asu_dc_ups_select');
  const upsRows = ups.fn(core.vals(ups));
  const upsReason = String(row(upsRows, 'Причина выбора аккумулятора')[1]);
  assert.match(upsReason, /= 264,7 Вт·ч → ёмкость 11,03 А·ч при 24 В/);
  assert.match(upsReason, /ближайшую стандартную ёмкость не ниже 11,03 А·ч/);

  const phase = core.T.find(x => x.id === 'emergency_lighting');
  const phaseRows = phase.fn(core.vals(phase));
  assert.match(String(row(phaseRows, 'Причина выбора батареи')[1]), /ёмкость 8,27 А·ч при 24 В/);

  const redundant = get('asu_redundant_psu');
  const redundantRows = redundant.fn(core.vals(redundant));
  assert.match(String(row(redundantRows, 'Причина выбора/проверки резервирования')[1]), /Для нагрузки 6 А резерв недостаточен: требуется 3 БП \(сейчас 2\)/);

  const branch = get('asu_branch_protection');
  const branchRows = branch.fn(core.vals(branch));
  const branchReason = row(branchRows, 'Причина выбора/проверки канала');
  assert.equal(branchReason[3], 'ok');
  assert.match(String(branchReason[1]), /Канал 3 А: нагрузка 2,2 А ≤ 3 А — выполняется/);
  assert.match(String(branchReason[1]), /пик 4,4 А ≤ 1,5·3 = 4,5 А — допустим/);

  const inter = get('asu_interposing_relay');
  const interRows = inter.fn(core.vals(inter));
  const interReason = String(row(interRows, 'Причина выбора/проверки реле')[1]);
  assert.match(interReason, /Ток катушки 0,4 Вт \/ 24 В = 0,017 А ≤ допустимого 0,5 А выхода ПЛК/);
  assert.match(interReason, /функция безопасности не требуется по вводу/);

  const terminal = get('terminal_distribution_check');
  const terminalRows = terminal.fn(core.vals(terminal));
  const terminalReason = row(terminalRows, 'Причина выбора/проверки клеммника');
  assert.equal(terminalReason[3], 'ok');
  assert.match(String(terminalReason[1]), /Ток провода: 4 А ≤ 6 А — выполняется\. Ток клеммы: 4 А ≤ 10 А — выполняется\. Сечение 1,5 мм² входит в диапазон 0,2…4 мм²/);

  const isolator = get('signal_isolator_select');
  const isolatorRows = isolator.fn(core.vals(isolator));
  const isolatorReason = row(isolatorRows, 'Причина выбора/проверки изолятора');
  assert.equal(isolatorReason[3], 'warn');
  assert.match(String(isolatorReason[1]), /Вход 4-20mA → выход 4-20mA: погрешность устройства 0,2 % ≤ допустимой 0,5 %/);

  const coil = get('coil_suppressor_select');
  const coilRows = coil.fn(core.vals(coil, { L: 0.1 }));
  const coilReason = String(row(coilRows, 'Причина выбора подавителя')[1]);
  assert.match(coilReason, /Катушка DC, U=24 В, I=0,1 А, L=0,1 Гн; запасённая энергия ½LI²/);
  assert.match(coilReason, /Для DC рекомендуется обратный диод или TVS/);
}

/* ---------- error report: hidden fields are omitted and select options are not dumped ---------- */
{
  const sandbox = {
    console, Date, JSON, Math, Number, String, Object, Array, Error, Promise, setTimeout,
    navigator: { userAgent: 'node' },
    document: {
      addEventListener() {},
      querySelector() { return null; },
      querySelectorAll() { return []; }
    }
  };
  sandbox.window = sandbox;
  sandbox.APP_CONFIG = { repo: 'test', version: '1.0.0' };
  sandbox.fieldVisible = (tool, key) => key !== 'condT';
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../src/pilot.js'), 'utf8'), sandbox, { filename: 'pilot.js' });
  const api = sandbox.EAErrorReport;
  assert.ok(api && typeof api.inputLines === 'function' && typeof api.resultLines === 'function');

  const cur = {
    f: [
      ['In', 'Номинал автомата', 16, 'А'],
      ['condT', 'Температура жилы (вручную)', 20, '°C'],
      ['insul', 'Изоляция жилы', 'pvc', '', [['pvc', 'ПВХ, 70 °C'], ['xlpe', 'СПЭ, 90 °C']]]
    ],
    v: { In: 16, condT: 20, insul: 'pvc' }
  };
  const inputs = api.inputLines(cur);
  assert.match(inputs, /Номинал автомата \(А\): 16/);
  assert.match(inputs, /Изоляция жилы: ПВХ, 70 °C/);
  assert.ok(!inputs.includes('Температура жилы'), 'hidden condT field is not included in the report');
  assert.ok(!inputs.includes('xlpe'), 'select options are rendered as the selected label');

  const textNode = value => ({ nodeType: 3, nodeValue: String(value), textContent: String(value) });
  const element = (tag, childNodes) => ({ nodeType: 1, tagName: tag, childNodes });
  const select = {
    nodeType: 1, tagName: 'SELECT', selectedIndex: 0,
    options: [{ textContent: '%', value: '%' }, { textContent: '‰', value: '‰' }, { textContent: 'ppm', value: 'ppm' }],
    childNodes: [element('OPTION', [textNode('%')]), element('OPTION', [textNode('‰')]), element('OPTION', [textNode('ppm')])]
  };
  const resultRow = element('DIV', [
    element('SPAN', [textNode('Падение напряжения при 70 °C (ПВХ)')]),
    element('DIV', [element('STRONG', [textNode('2.04 ')]), select])
  ]);
  const root = { querySelectorAll(selector) { return selector === '#res .row' ? [resultRow] : []; } };
  const outputs = api.resultLines(root);
  assert.equal(outputs, '- Падение напряжения при 70 °C (ПВХ) 2.04 %');
  assert.ok(!outputs.includes('‰') && !outputs.includes('ppm'), 'other unit options are not copied');

  const html = fs.readFileSync(path.join(__dirname, '../src/index.html'), 'utf8');
  assert.ok(html.includes('.unit-select{font-size:12px;padding:3px 5px;max-width:100%;height:34px!important;user-select:none;-webkit-user-select:none}'),
    'result unit selector is excluded from accidental text selection');
}

/* ---------- PUE table titles are full and match the table scope ---------- */
{
  const tables = require('../data/normative/tables.json').tables;
  assert.match(tables['PUE-1.3.6'].title, /кабелей с резиновой и поливинилхлоридной изоляцией/);
  assert.match(tables['PUE-1.3.6'].title, /свинцовой, поливинилхлоридной, найритовой или резиновой оболочке/);
  assert.doesNotMatch(tables['PUE-1.3.6'].title, /одножильных/);
  assert.match(tables['PUE-1.3.7'].title, /кабелей с алюминиевыми жилами/);
  assert.doesNotMatch(tables['PUE-1.3.7'].title, /одножильных/);
}

console.log('Аудит cablebybreaker: причина выбора сечения, подписи температуры, чистый отчёт и заголовки ПУЭ — PASS');
