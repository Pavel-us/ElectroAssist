'use strict';
/* Регрессии логики защиты автомата:
 * - кривая Z не выбирается безусловно по признаку sens;
 * - пусковой ток Iпуск = kp·I сравнивается с границами в амперах;
 * - статус пусковой проверки и граница проверки согласованы;
 * - I2/условие перегрузки зависит от типа аппарата, 1,25 не универсален. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const store = new Map();
global.localStorage = {
  getItem: k => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: k => store.delete(k)
};
global.window = global;
for (const file of ['iec-ampacity-db', 'iec-installation-catalog', 'pue-normative-data', 'normative-extra-data', 'normative-extra', 'normative-links']) {
  require(path.join(ROOT, 'src', file + '.js'));
}
const core = require(path.join(ROOT, 'src', 'core.js'));
require(path.join(ROOT, 'src', 'normative.js'));
const core2 = require(path.join(ROOT, 'src', 'core2.js'));
const blocks = require(path.join(ROOT, 'src', 'result-blocks.js'));
const N = global.EANormative;
const mcb = core2.T.find(tool => tool.id === 'mcb');
const protect = core2.T.find(tool => tool.id === 'cable_protect');
const setProfile = profile => N.save({
  profile, mode: 'database', revision: '', ampacityCsv: '', criteriaCsv: '',
  maxVoltageDrop: '', tripMultiplier: '', region: '', notes: ''
});
const row = (rows, label) => {
  const found = rows.find(r => r[0] === label);
  assert.ok(found, `строка «${label}» существует`);
  return found;
};

/* 1. Z32 + kp=6 + I=32: Iпуск = 192 А > верхней границы Z32 3·32 = 96 А. */
{
  setProfile('pue');
  const rows = mcb.fn(core2.vals(mcb, { I: 32, kp: 6, Iz: 126, sens: 1, S: 25, mat: 'cu' }));
  const status = blocks.resultStatus(rows);
  assert.equal(status.status, 'bad', 'конфликт Z32 с пуском даёт ошибку');
  assert.equal(status.errors, 1, 'ошибка одна — в проверке пуска');
  assert.match(String(row(rows, 'Кривая')[1]), /Z — несовместима с пусковым током/);
  assert.equal(row(rows, 'Кривая')[3], 'warn');
  assert.equal(row(rows, 'Пусковой ток')[1], 192);
  const start = row(rows, 'Проверка пуска');
  assert.equal(start[3], 'bad');
  assert.match(String(start[1]), /Iпуск = kp·I = 6·32 = 192 А/);
  assert.match(String(start[1]), /выше верхней границы 3·Iном = 96 А/);
  assert.doesNotMatch(String(start[1]), /ложное срабатывание при пуске не ожидается/);
  const reason = String(row(rows, 'Причина выбора номинала и кривой')[1]);
  assert.match(reason, /Кривая Z .*несовместима с пусковым током/);
  const scope = String(row(rows, 'Граница проверки')[1]);
  assert.match(scope, /пусковая совместимость кривой НЕ выполнена или не подтверждена/);
  assert.doesNotMatch(scope, /отсутствие ложного срабатывания при пуске/);
  assert.match(scope, /1\) отключение при КЗ по петле фаза–ноль/);
  assert.match(scope, /2\) отключающая способность Icu/);
  assert.match(scope, /3\) селективность/);
  assert.match(scope, /4\) термическая стойкость/);
}

/* 2. Z32 + kp=1: Iпуск = 32 А, 1,2·Iпуск = 38,4 А ≤ 64 А — пуск совместим. */
{
  setProfile('pue');
  const rows = mcb.fn(core2.vals(mcb, { I: 32, kp: 1, Iz: 126, sens: 1, S: 25, mat: 'cu' }));
  assert.equal(row(rows, 'Кривая')[1], 'Z');
  assert.equal(row(rows, 'Кривая')[3], '');
  const start = row(rows, 'Проверка пуска');
  assert.equal(start[3], 'ok');
  assert.match(String(start[1]), /1,2·Iпуск = 38,4 А ≤ нижней границы 2·Iном = 64 А/);
  assert.match(String(start[1]), /ложное срабатывание при пуске не ожидается/);
  const scope = String(row(rows, 'Граница проверки')[1]);
  assert.match(scope, /Проверены номинал, согласование по перегрузке и отсутствие ложного срабатывания при пуске/);
}

/* 3. Пуск внутри зоны мгновенного расцепления: без кривой/длительности — не подтверждено. */
{
  setProfile('pue');
  const rows = mcb.fn(core2.vals(mcb, { I: 18, kp: 3, Iz: 50, sens: 1, S: 6, mat: 'cu' }));
  const start = row(rows, 'Проверка пуска');
  assert.equal(start[3], 'warn');
  assert.match(String(start[1]), /пуск попадает в зону мгновенного расцепления/);
  assert.match(String(start[1]), /отсутствие ложного срабатывания не подтверждено/);
  assert.match(String(row(rows, 'Граница проверки')[1]), /пусковая совместимость кривой не подтверждена/);
  assert.equal(blocks.resultStatus(rows).status, 'warn');
}

/* 4. Проверка перегрузки: явный стандарт/тип аппарата определяет I2/условие. */
{
  setProfile('pue');
  const iec = mcb.fn(core2.vals(mcb, { I: 32, kp: 1, Iz: 126, S: 25, mat: 'cu', std: 'iec60898' }));
  assert.match(String(row(iec, 'Примечание по защите от перегрузки')[1]), /ГОСТ IEC 60898-1 I2 = 1,45·In = 46,4 А/);

  const mfr = mcb.fn(core2.vals(mcb, { I: 32, kp: 1, Iz: 126, S: 25, mat: 'cu', std: 'iec60947-2' }));
  const mfrOverload = row(mfr, 'Примечание по защите от перегрузки');
  assert.equal(mfrOverload[3], 'warn');
  assert.match(String(mfrOverload[1]), /I2 задаётся документацией изготовителя/);
  assert.match(String(mfrOverload[1]), /проверка защиты от перегрузки не считается выполненной/);

  const pue = mcb.fn(core2.vals(mcb, { I: 32, kp: 1, Iz: 126, S: 25, mat: 'cu', std: 'pue-thermal' }));
  const pueText = String(row(pue, 'Примечание по защите от перегрузки')[1]);
  assert.match(pueText, /Проверка по п\. 3\.1\.11 для аппарата с обратнозависимой от тока характеристикой/);
  assert.match(pueText, /не универсальный I2 для всех автоматических выключателей/);

  const bad = mcb.fn(core2.vals(mcb, { I: 32, S: 25, mat: 'cu', std: 'unknown' }));
  assert.equal(bad[0][0], 'Ошибка ввода');
  assert.match(String(bad[0][4].code), /invalid_standard|invalid_option/);
}

/* 5. cable_protect и cablebybreaker используют тот же выбор стандарта. */
{
  setProfile('pue');
  const protectRows = protect.fn(core2.vals(protect, {
    Ib: 32, In: 32, Iz: 126, S: 25, mat: 'cu', insul: 'pvc', install: 'air', cores: 3,
    Isc: 6000, Icu: 10, Ik: 6000, t: 0.1, k: 115, std: 'iec60947-2'
  }));
  const overload = row(protectRows, 'Проверка перегрузки по IEC 60947-2 (I2 по паспорту)');
  assert.equal(overload[3], 'warn');
  assert.match(String(overload[1]), /I2 задаётся документацией изготовителя/);
  assert.equal(blocks.resultStatus(protectRows).status, 'warn', 'неподтверждённый I2 не делает результат аварийным');
}

/* 6. Компактная основная форма: стандарт аппарата вынесен в расширенные поля. */
{
  const previous = mcb.advOpen;
  mcb.advOpen = false;
  assert.equal(core2.fieldStaticActive(mcb, core2.vals(mcb), 'std'), false, 'скрытое расширенное поле неактивно до раскрытия');
  mcb.advOpen = true;
  assert.equal(core2.fieldStaticActive(mcb, core2.vals(mcb), 'std'), true, 'после нажатия «Расширенные поля» adv-поля становятся активными');
  assert.equal(core2.fieldStaticActive(mcb, core2.vals(mcb), 'deviceMaker'), true);
  mcb.advOpen = previous;
  assert.deepEqual(mcb.adv, ['std','installedCurve','izConditions','deviceMaker','deviceModel','deviceNote','breakType','Icu','IkMax','loopCheck','loopCheckNote','selectivityCheck','selectivityCheckNote','i2tCheck','i2tCheckNote']);
  assert.deepEqual(protect.adv, ['std']);
  assert.deepEqual(core2.T.find(tool => tool.id === 'cablebybreaker').adv, ['std']);
}

/* 7. Петля различает L–PE / L–N / L–PEN; L–N не выдаёт себя за защитную петлю. */
{
  setProfile('pue');
  const loop = core2.T.find(tool => tool.id === 'loop');
  const pe = loop.fn(core2.vals(loop, { U: 230, Z: 0.5, In: 32, n: 3, kz: 1, loopType: 'L-PE' }));
  assert.equal(row(pe, 'Тип проверяемой петли')[1], 'L-PE');
  assert.equal(row(pe, 'Ток КЗ в рассматриваемой точке (по введённому Z)')[1], 460);
  assert.equal(row(pe, 'Порог мгновенного расцепления с запасом')[1], 96);
  assert.match(String(row(pe, 'Граница проверки')[1]), /Проверено: условие мгновенного отключения по введённому Z/);

  const ln = loop.fn(core2.vals(loop, { U: 230, Z: 0.5, In: 32, n: 3, kz: 1, loopType: 'L-N' }));
  const lnType = row(ln, 'Тип проверяемой петли');
  assert.equal(lnType[1], 'L-N');
  const lnScopeRow = row(ln, 'Граница проверки');
  assert.match(String(lnScopeRow[1]), /не заменяет проверку петли L–PE\/L–PEN/);
  assert.match(String(lnScopeRow[4].limitationText), /L–PE\/L–PEN/);

  const bad = loop.fn(core2.vals(loop, { loopType: 'bad' }));
  assert.equal(bad[0][0], 'Ошибка ввода');

  /* Время отключения: без подтверждения — warn/limitation; с подтверждением — сравнение. */
  const noTime = loop.fn(core2.vals(loop, { U: 230, Z: 0.5, In: 32, n: 3, kz: 1, loopType: 'L-PE' }));
  assert.equal(noTime.find(r => r[0] === 'Проверка времени отключения')[3], 'warn');
  assert.match(String(noTime.find(r => r[0] === 'Проверка времени отключения')[1]), /Время отключения не подтверждено/);
  assert.match(String(noTime.find(r => r[0] === 'Граница проверки')[1]), /время отключения по паспортной кривой/);
  const okTime = loop.fn(core2.vals(loop, { U: 230, Z: 0.5, In: 32, n: 3, kz: 1, loopType: 'L-PE', tReq: 0.4, tTrip: 0.1 }));
  assert.equal(okTime.find(r => r[0] === 'Проверка времени отключения')[3], 'ok');
  assert.match(String(okTime.find(r => r[0] === 'Проверка времени отключения')[1]), /0,1 с ≤ нормативного 0,4 с/);
  assert.doesNotMatch(String(okTime.find(r => r[0] === 'Граница проверки')[1]), /время отключения по паспортной кривой/);
  const badTime = loop.fn(core2.vals(loop, { U: 230, Z: 0.5, In: 32, n: 3, kz: 1, loopType: 'L-PE', tReq: 0.4, tTrip: 0.8 }));
  assert.equal(badTime.find(r => r[0] === 'Проверка времени отключения')[3], 'bad');
  const badTrip = loop.fn(core2.vals(loop, { tTrip: -1 }));
  assert.equal(badTrip[0][0], 'Ошибка ввода');

  /* Происхождение Z: без источника — предупреждение, с измерением и примечанием — ok. */
  const noSource = loop.fn(core2.vals(loop, { Z: 0.5, In: 32, n: 3, kz: 1, loopType: 'L-PE', zSource: 'unspecified' }));
  assert.equal(noSource.find(r => r[0] === 'Происхождение сопротивления петли')[3], 'warn');
  const measured = loop.fn(core2.vals(loop, { Z: 0.5, In: 32, n: 3, kz: 1, loopType: 'L-PE', zSource: 'measurement', zNote: 'Прибор MZC-304, розетка у щита, 27.12.2026' }));
  assert.equal(measured.find(r => r[0] === 'Происхождение сопротивления петли')[3], 'ok');
  assert.match(String(measured.find(r => r[0] === 'Происхождение сопротивления петли')[1]), /измерение — Прибор MZC-304/);

  const calcShort = loop.fn(core2.vals(loop, { Z: 0.5, In: 32, n: 3, kz: 1, loopType: 'L-PE', zSource: 'calculation', zNote: '1' }));
  const calcShortProv = calcShort.find(r => r[0] === 'Происхождение сопротивления петли');
  assert.equal(calcShortProv[3], 'warn');
  assert.match(String(calcShortProv[1]), /укажите исходные данные: длины и сечения/);
  assert.match(String(calcShort.find(r => r[0] === 'Граница проверки')[1]), /происхождение Z/);
  const calcFull = loop.fn(core2.vals(loop, { Z: 0.5, In: 32, n: 3, kz: 1, loopType: 'L-PE', zSource: 'calculation', zNote: 'Расчёт по проекту', zCalcBasis: 'L=40 м, S=25 мм², медь, соединения 3, TN-C-S' }));
  assert.equal(calcFull.find(r => r[0] === 'Происхождение сопротивления петли')[3], 'ok');
  assert.match(String(calcFull.find(r => r[0] === 'Происхождение сопротивления петли')[1]), /исходные данные: L=40 м, S=25 мм²/);

  /* Icu/Icn: 35 < 45 — несоответствие, общий статус bad. */
  const icuFail = loop.fn(core2.vals(loop, { U: 230, Z: 0.5, In: 16, n: 10, kz: 1.1, loopType: 'L-PEN', tReq: 0.3, tTrip: 0.2, zSource: 'calculation', zCalcBasis: 'L=40 м, S=25 мм², медь, TN-C-S', deviceNote: '123', breakType: 'icu', Icu: 35, IkMax: 45 }));
  assert.equal(blocks.resultStatus(icuFail).status, 'bad');
  const icuRow = icuFail.find(r => r[0] === 'Отключающая способность Icu');
  assert.equal(icuRow[3], 'bad');
  assert.match(String(icuRow[1]), /Icu \(IEC 60947-2\) = 35 кА < максимального ожидаемого Iкз = 45 кА/);
  assert.match(String(icuRow[1]), /не соответствует ожидаемому току КЗ/);
  assert.match(String(icuRow[1]), /подтверждённой изготовителем координации/);
  const icuScope = icuFail.find(r => r[0] === 'Граница проверки');
  assert.match(String(icuScope[1]), /Несоответствие:/);
  assert.match(String(icuScope[4].limitationText), /отключающая способность не соответствует/);
  const icn = loop.fn(core2.vals(loop, { U: 230, Z: 0.5, In: 16, n: 10, kz: 1.1, loopType: 'L-PE', breakType: 'icn', Icu: 6, IkMax: 6 }));
  assert.ok(icn.some(r => r[0] === 'Отключающая способность Icn' && /ГОСТ IEC 60898-1/.test(String(r[1]))));
  const icuPass = loop.fn(core2.vals(loop, { U: 230, Z: 0.5, In: 16, n: 10, kz: 1.1, loopType: 'L-PE', Icu: 10, IkMax: 6 }));
  assert.equal(icuPass.find(r => r[0] === 'Отключающая способность Icu')[3], 'ok');
  assert.ok(!icuPass.find(r => r[0] === 'Граница проверки')[4].limitationText.includes('отключающая способность'));
  assert.ok(!/не проверены.*отключающая способность/i.test(String(icuPass.find(r => r[0] === 'Граница проверки')[1])));
}

/* 7b. Пустые необязательные текстовые поля не превращаются в NaN. */
{
  setProfile('pue');
  const loop = core2.T.find(tool => tool.id === 'loop');
  const rows = loop.fn(core2.vals(loop, {}));
  assert.ok(!/NaN/.test(JSON.stringify(rows)), 'в результате loop нет NaN');
  const emptyText = core2.vals(loop, {});
  assert.equal(emptyText.deviceMaker, '');
  assert.equal(emptyText.zNote, '');
}

/* 7c. Коэффициент запаса kz: допустим только 1…5, направление коэффициента видно из формулы. */
{
  setProfile('pue');
  const loop = core2.T.find(tool => tool.id === 'loop');
  const kzField = loop.f.find(x => x[0] === 'kz');
  assert.equal(kzField[1], 'Коэффициент запаса к верхней границе (≥ 1)');
  const def = loop.fn(core2.vals(loop, {}));
  assert.equal(row(def, 'Порог мгновенного расцепления с запасом')[1], 176);
  assert.ok(Math.abs(row(def, 'Максимально допустимое сопротивление петли')[1] - 230 / 176) < 1e-9);
  const formula = row(def, 'Формула порога мгновенного расцепления');
  assert.equal(formula[3], '', 'пояснение формулы не повышает статус');
  assert.equal(formula[4].kind, 'result');
  assert.equal(formula[4].code, 'protection.loop.threshold_formula');
  assert.match(String(formula[1]), /^Iпор = kz · n · Iн = 1,1 · 10 · 16 = 176 А;/);
  assert.match(String(formula[1]), /kz ≥ 1 повышает верхнюю границу/);

  const weak = loop.fn(core2.vals(loop, { U: 230, Z: 0.08, In: 16, n: 10, kz: 0.9, loopType: 'L-PEN' }));
  assert.equal(weak[0][0], 'Ошибка ввода');
  assert.match(String(weak[0][1]), /Коэффициент запаса должен быть в диапазоне 1…5/);
  assert.match(String(weak[0][1]), /значение меньше 1 ослабляет проверку/);
  for (const badKz of [0.5, 0, -1, 6, Infinity, NaN]) {
    const rows = loop.fn(core2.vals(loop, { U: 230, Z: 0.08, In: 16, n: 10, kz: badKz, loopType: 'L-PEN' }));
    assert.equal(rows[0][0], 'Ошибка ввода', `kz=${badKz} отклоняется`);
  }
  const good = loop.fn(core2.vals(loop, { U: 230, Z: 0.08, In: 16, n: 10, kz: 1.1, loopType: 'L-PEN' }));
  assert.equal(row(good, 'Порог мгновенного расцепления с запасом')[1], 176);
  assert.equal(row(good, 'Условие Iкз ≥ порога')[1], 'выполняется');
  assert.ok(Math.abs(row(good, 'Максимально допустимое сопротивление петли')[1] - 230 / 176) < 1e-9);
  const edge = loop.fn(core2.vals(loop, { U: 230, Z: 0.08, In: 16, n: 10, kz: 1, loopType: 'L-PEN' }));
  assert.equal(row(edge, 'Порог мгновенного расцепления с запасом')[1], 160);
  for (const [field, value, re] of [
    ['U', -230, /Фазное напряжение должно быть положительным/],
    ['Z', -0.08, /Сопротивление петли должно быть положительным/],
    ['In', -16, /Номинал автомата должен быть положительным/]
  ]) {
    const rows = loop.fn(core2.vals(loop, { U: 230, Z: 0.08, In: 16, n: 10, kz: 1.1, loopType: 'L-PEN', [field]: value }));
    assert.equal(rows[0][0], 'Ошибка ввода', `${field}=${value} отклоняется`);
    assert.match(String(rows[0][1]), re);
  }
  const blocksSource = fs.readFileSync(path.join(ROOT, 'src', 'result-blocks.js'), 'utf8');
  assert.match(blocksSource, /kz >= 1 && kz <= 5/, 'блок кривых MCB скрывает пороги при kz вне диапазона');
  assert.match(blocksSource, /kz \(≥ 1\) верхняя граница дополнительно умножается/);
}

/* 8. Происхождение Iк/t/k в cable_sizing_full и разделение точек КЗ. */
{
  setProfile('pue');
  const sizing = core2.T.find(tool => tool.id === 'cable_sizing_full');
  const base = core2.vals(sizing, { I: 32, U: 400, ph: '3', L: 40, du: 3, cos: 0.9, xkm: 0.075, mat: 'cu', install: '', normMethod: 'pue-ground-three-core', cores: 3, loaded: 3, insulation: 'PVC', ambientC: 30, soilRho: 2.5, group: 1, parallel: 1, kt: 1, kg: 1, kother: 1, Ik: 6, t: 0.2, k: 'auto', pueSoilRho: 120, groundSpacing: 100, pueGroupLayout: 'multilayer', pueMinUse: 'none', objectType: 'cable' });
  const defaultRows = sizing.fn(base);
  const prov = row(defaultRows, 'Происхождение исходных данных');
  assert.equal(prov[3], 'warn', 'без источника происхождение Iк/t/k предупреждает');
  assert.match(String(prov[1]), /Iк = 6 кА — не указано — принято как допущение/);
  assert.match(String(prov[1]), /t = 0,2 с — не указано — принято как допущение/);
  assert.match(String(prov[1]), /k = 115 А·√с\/мм² — авто по материалу\/изоляции/);
  assert.match(String(prov[1]), /не к току КЗ в удалённой точке петли/);

  const confirmed = sizing.fn(Object.assign({}, base, {
    ikSource: 'measurement', ikSourceNote: 'Прибор MZC-304, щит ВРУ, 27.12.2026',
    tSource: 'manufacturer_curve', tSourceNote: 'Кривая B32, производитель',
    kSource: 'confirmed', kSourceNote: 'Подтверждено для кабеля ВВГнг-LS'
  }));
  const confirmedProv = row(confirmed, 'Происхождение исходных данных');
  assert.equal(confirmedProv[3], 'ok');
  assert.match(String(confirmedProv[1]), /измерение \(Прибор MZC-304, щит ВРУ, 27\.12\.2026\)/);
  assert.match(String(confirmedProv[1]), /кривая изготовителя \(Кривая B32, производитель\)/);
  assert.match(String(confirmedProv[1]), /подтверждён для типа кабеля\/изоляции/);

  const badProv = sizing.fn(Object.assign({}, base, { ikSource: 'unknown' }));
  assert.equal(badProv[0][0], 'Ошибка ввода');
}

/* 9. Расширенная проверка существующего аппарата: фиксированная кривая, паспорт и Icu. */
{
  setProfile('pue');
  const fixedB = mcb.fn(core2.vals(mcb, { I: 32, kp: 1, Iz: 126, sens: 1, S: 25, mat: 'cu', installedCurve: 'B' }));
  assert.equal(row(fixedB, 'Кривая')[1], 'B', 'заданная кривая B не подменяется Z по признаку sens');
  const fixedReason = String(row(fixedB, 'Причина выбора номинала и кривой')[1]);
  assert.match(fixedReason, /Проверяется заданная кривая B/);
  assert.doesNotMatch(fixedReason, /Принята кривая Z/);

  const fixedZConflict = mcb.fn(core2.vals(mcb, { I: 32, kp: 6, Iz: 126, sens: 0, S: 25, mat: 'cu', installedCurve: 'Z' }));
  assert.equal(blocks.resultStatus(fixedZConflict).status, 'bad');
  assert.match(String(row(fixedZConflict, 'Кривая')[1]), /Z — несовместима с пусковым током/);

  const passport = mcb.fn(core2.vals(mcb, {
    I: 32, kp: 1, Iz: 126, S: 25, mat: 'cu', installedCurve: 'Z',
    deviceMaker: 'ABB', deviceModel: 'S200', deviceNote: 'Паспорт, маркировка Z32',
    Icu: 10, IkMax: 6
  }));
  const deviceRow = row(passport, 'Проверяемый аппарат');
  assert.equal(deviceRow[3], 'ok');
  assert.match(String(deviceRow[1]), /ABB S200/);
  assert.match(String(deviceRow[1]), /проверяемая кривая Z/);
  const icuOk = row(passport, 'Отключающая способность Icu');
  assert.equal(icuOk[3], 'ok');
  assert.match(String(icuOk[1]), /10 кА ≥ максимального ожидаемого Iкз = 6 кА/);
  const passportScope = row(passport, 'Граница проверки');
  assert.ok(!passportScope[4].structuredLimitations.some(item => item.code === 'protection.mcb.icu_check'), 'проверенный Icu исключён из непроверенных критериев');

  const icuBad = mcb.fn(core2.vals(mcb, { I: 32, kp: 1, Iz: 126, S: 25, mat: 'cu', Icu: 3, IkMax: 6 }));
  assert.equal(row(icuBad, 'Отключающая способность Icu')[3], 'bad');
  const partial = mcb.fn(core2.vals(mcb, { I: 32, kp: 1, Iz: 126, S: 25, mat: 'cu', Icu: 10 }));
  assert.equal(row(partial, 'Отключающая способность Icu')[3], 'warn');
  assert.match(String(row(partial, 'Отключающая способность Icu')[1]), /не указан максимальный ожидаемый ток КЗ/);

  assert.equal(mcb.fn(core2.vals(mcb, { installedCurve: 'bad' }))[0][0], 'Ошибка ввода');
  assert.equal(mcb.fn(core2.vals(mcb, { Icu: -1 }))[0][0], 'Ошибка ввода');
}

/* 10. Сводное заключение по цепочке кабель → автомат → петля. */
{
  setProfile('pue');
  const sizing = core2.T.find(tool => tool.id === 'cable_sizing_full');
  const loop = core2.T.find(tool => tool.id === 'loop');
  const cableValues = core2.vals(sizing, { I: 32, U: 400, ph: '3', L: 40, du: 3, cos: 0.9, xkm: 0.075, mat: 'cu', install: '', normMethod: 'pue-ground-three-core', cores: 3, loaded: 3, insulation: 'PVC', ambientC: 30, soilRho: 2.5, group: 1, parallel: 1, kt: 1, kg: 1, kother: 1, Ik: 6, t: 0.2, k: 'auto', pueSoilRho: 120, groundSpacing: 100, pueGroupLayout: 'multilayer', pueMinUse: 'none', objectType: 'cable' });
  const cableRows = sizing.fn(cableValues);
  const mcbValues = core2.vals(mcb, { I: 32, kp: 1, Iz: 126, sens: 1, S: 25, mat: 'cu' });
  const mcbRows = mcb.fn(mcbValues);
  const loopValues = core2.vals(loop, { U: 230, Z: 0.5, In: 32, n: 3, kz: 1, loopType: 'L-PE' });
  const loopRows = loop.fn(loopValues);
  const summary = blocks.chainSummary([
    { id: 'cable_sizing_full', title: 'Кабель', rows: cableRows, values: cableValues },
    { id: 'mcb', title: 'Автомат', rows: mcbRows, values: mcbValues },
    { id: 'loop', title: 'Петля', rows: loopRows, values: loopValues }
  ]);
  assert.ok(summary, 'сводка по цепочке сформирована');
  assert.equal(summary.status, 'warn');
  assert.match(summary.label, /Цепь требует подтверждения/);
  const item = key => summary.items.find(x => x.key === key);
  assert.equal(item('cable_ampacity').status, 'ok');
  assert.equal(item('cable_thermal').status, 'ok');
  assert.equal(item('cable_provenance').status, 'unverified');
  assert.equal(item('mcb_coordination').status, 'ok');
  assert.equal(item('mcb_passport').status, 'unverified');
  assert.equal(item('mcb_icu').status, 'unverified');
  assert.equal(item('loop_condition').status, 'ok');
  assert.equal(item('loop_time').status, 'unverified');
  assert.equal(item('selectivity').status, 'unverified');

  const badSummary = blocks.chainSummary([
    { id: 'cable_sizing_full', title: 'Кабель', rows: cableRows, values: cableValues },
    { id: 'mcb', title: 'Автомат', rows: mcbRows, values: mcbValues },
    { id: 'loop', title: 'Петля', rows: loop.fn(core2.vals(loop, { U: 230, Z: 5, In: 32, n: 3, kz: 1, loopType: 'L-PE' })), values: { loopType: 'L-PE' } }
  ]);
  assert.equal(badSummary.status, 'bad');
  assert.equal(badSummary.items.find(x => x.key === 'loop_condition').status, 'bad');
}

/* 11. UI показывает сводку по цепочке и сохраняет её в истории переходов. */
{
  const ui = fs.readFileSync(path.join(ROOT, 'src', 'ui.js'), 'utf8');
  const html = fs.readFileSync(path.join(ROOT, 'src', 'index.html'), 'utf8');
  assert.match(ui, /chainSummary\(entries\)/);
  assert.match(ui, /Сводное заключение по цепочке/);
  assert.match(ui, /cloneTransferChain\(cur\.transferChain\)/);
  assert.match(html, /\.chain-summary\{/);
  assert.match(html, /\.chain-item\.bad em\{color:var\(--er\)\}/);
  assert.match(ui, /advancedRows=renderedRows\.filter\(r=>r\.advanced\)/);
  assert.match(ui, /Дополнительные проверки и границы/);
  assert.match(ui, /mainRowsHtml=renderedRows\.filter\(r=>!r\.detail&&!r\.advanced\)/);
}

/* 12. Паспортные данные аппарата передаются из mcb в loop. */
{
  setProfile('pue');
  const links = require(path.join(ROOT, 'src', 'tool-links.js'));
  const mcbValues = core2.vals(mcb, { I: 32, kp: 1, Iz: 126, S: 25, mat: 'cu', installedCurve: 'Z', deviceMaker: 'ABB', deviceModel: 'S200', Icu: 10, IkMax: 6 });
  const rows = mcb.fn(mcbValues);
  const link = links.forSource('mcb', mcbValues, { resultRows: rows }).find(x => x.to === 'loop');
  assert.ok(link);
  assert.equal(link.prefill.deviceMaker, 'ABB');
  assert.equal(link.prefill.deviceModel, 'S200');
  assert.equal(link.prefill.Icu, 10);
  assert.equal(link.prefill.IkMax, 6);
  assert.match(link.note, /Перенесены паспортные данные проверяемого аппарата/);
}

/* 13. Проверка установленной C16 при sens=1: Z не влияет на заключение, Icn не путается с Icu, нет NaN. */
{
  setProfile('pue');
  const values = core2.vals(mcb, { I: 14, kp: 2, Iz: 28, sens: 1, S: 2.5, mat: 'cu', installedCurve: 'C', std: 'iec60898', breakType: 'icn' });
  assert.equal(values.Icu, '', 'пустое Icu не превращается в NaN');
  assert.equal(values.IkMax, '', 'пустой IkMax не превращается в NaN');
  const rows = mcb.fn(values);
  const baseStatus = blocks.resultStatus(rows);
  assert.equal(baseStatus.status, 'ok');
  assert.equal(baseStatus.label, '✓ Подбор выполнен');
  assert.equal(baseStatus.warnings, 0, 'непроверенные дополнительные критерии не считаются замечаниями базового подбора');
  assert.equal(row(rows, 'Кривая')[1], 'C');
  const reason = String(row(rows, 'Причина выбора номинала и кривой')[1]);
  assert.match(reason, /Проверяется заданная кривая C/);
  assert.doesNotMatch(reason, /Z|Не прошли кривые|Требуют внимания другие кривые/);
  assert.equal(rows.some(r => /NaN/.test(JSON.stringify(r))), false, 'в результате mcb нет NaN');
  const noConditions = row(rows, 'Условия допустимого тока');
  assert.equal(noConditions[3], 'warn');
  assert.match(String(noConditions[1]), /не указаны — подтвердите способ прокладки/);
  const withConditions = mcb.fn(core2.vals(mcb, { I: 14, kp: 2, Iz: 28, sens: 1, S: 2.5, mat: 'cu', installedCurve: 'C', std: 'iec60898', breakType: 'icn', izConditions: 'прокладка открыто, 2 нагруженных жилы, 25 °C, изоляция ПВХ' }));
  assert.equal(row(withConditions, 'Условия допустимого тока')[3], 'ok');
  assert.match(String(row(withConditions, 'Условия допустимого тока')[1]), /изоляция ПВХ/);
  const scope = row(rows, 'Граница проверки');
  assert.match(String(scope[1]), /отключающая способность Icn относительно максимального ожидаемого КЗ/);
  assert.match(String(scope[4].limitationText), /Icn/);
  assert.doesNotMatch(String(scope[1]), /отключающая способность Icu/);
  assert.equal(scope[4].advanced, true, 'граница проверки вынесена в дополнительные проверки');
  assert.equal(row(rows, 'Условия допустимого тока')[4].advanced, true, 'условия Iдоп вынесены в дополнительные проверки');
  assert.equal(row(rows, 'Петля фаза–ноль')[1], 'не проверялось');
  assert.equal(row(rows, 'Селективность с вышестоящей защитой')[1], 'не проверялось');
  assert.equal(row(rows, 'Термическая стойкость I²t')[1], 'не проверялось');
  assert.deepEqual(blocks.limitationRows(rows).map(blocks.limitationText), [], 'расширенные непроверенные критерии не дают баннер ограничений базового подбора');

  const loop = core2.T.find(tool => tool.id === 'loop');
  const loopValues = core2.vals(loop, { U: 230, Z: 0.5, In: 16, n: 10, kz: 1.1, loopType: 'L-PEN', tReq: 0.3, tTrip: 0.2, zSource: 'calculation', zNote: '1', deviceNote: '123', breakType: 'icu', Icu: 35, IkMax: 45 });
  assert.equal(loopValues.deviceMaker, '', 'пустой производитель — пустая строка, не NaN');
  const loopRows = loop.fn(loopValues);
  assert.equal(blocks.resultStatus(loopRows).status, 'bad');
  assert.equal(loopRows.some(r => /NaN/.test(JSON.stringify(r))), false, 'в результате loop нет NaN');
  assert.match(String(row(loopRows, 'Отключающая способность Icu')[1]), /35 кА < максимального ожидаемого Iкз = 45 кА/);
  assert.equal(row(loopRows, 'Граница проверки')[4].limitationText.includes('селективность'), true);
}

/* 14. Расширенные отметки о проверках: выпадающие списки, основание и влияние на границу. */
{
  setProfile('pue');
  const baseInput = { I: 14, kp: 1, Iz: 28, S: 2.5, mat: 'cu', installedCurve: 'C', std: 'iec60898', breakType: 'icn' };
  const partial = mcb.fn(core2.vals(mcb, Object.assign({}, baseInput, {
    loopCheck: 'checked', loopCheckNote: 'Протокол замера петли №12 от 27.12.2026',
    selectivityCheck: 'checked', selectivityCheckNote: 'Координационная таблица изготовителя'
  })));
  assert.equal(blocks.resultStatus(partial).status, 'ok');
  assert.equal(blocks.resultStatus(partial).label, '✓ Подбор выполнен');
  const loopRow = row(partial, 'Петля фаза–ноль');
  assert.equal(loopRow[3], 'ok');
  assert.match(String(loopRow[1]), /отмечено пользователем: Протокол замера петли/);
  const selectivityRow = row(partial, 'Селективность с вышестоящей защитой');
  assert.equal(selectivityRow[3], 'ok');
  assert.match(String(selectivityRow[1]), /Координационная таблица изготовителя/);
  const i2tRow = row(partial, 'Термическая стойкость I²t');
  assert.equal(i2tRow[3], '');
  assert.match(String(i2tRow[1]), /не проверялось/);
  const partialScope = row(partial, 'Граница проверки');
  assert.match(String(partialScope[1]), /Дополнительно отмечено пользователем как проверенное: петля фаза–ноль, селективность/);
  assert.doesNotMatch(String(partialScope[1]), /1\) отключение при КЗ по петле/);
  assert.doesNotMatch(String(partialScope[1]), /селективность с вышестоящей защитой/);
  const partialCodes = partialScope[4].structuredLimitations.map(item => item.code);
  assert.ok(!partialCodes.includes('protection.mcb.loop_check'));
  assert.ok(!partialCodes.includes('protection.mcb.selectivity_check'));
  assert.ok(partialCodes.includes('protection.mcb.icu_check'));
  assert.ok(partialCodes.includes('protection.mcb.i2t_check'));

  const allChecked = mcb.fn(core2.vals(mcb, Object.assign({}, baseInput, {
    loopCheck: 'checked', selectivityCheck: 'checked', i2tCheck: 'checked'
  })));
  assert.equal(blocks.resultStatus(allChecked).label, '✓ Подбор выполнен');
  assert.equal(row(allChecked, 'Селективность с вышестоящей защитой')[1], 'проверено — отмечено пользователем; основание не указано');
  assert.equal(row(allChecked, 'Граница проверки')[4].structuredLimitations.some(item => item.code === 'protection.mcb.loop_check' || item.code === 'protection.mcb.selectivity_check' || item.code === 'protection.mcb.i2t_check'), false);

  const badCheck = mcb.fn(core2.vals(mcb, Object.assign({}, baseInput, { loopCheck: 'bad' })));
  assert.equal(badCheck[0][0], 'Ошибка ввода');
  assert.match(String(badCheck[0][4].code), /invalid_option|invalid_loopCheck/);
}

console.log('Логика mcb, loop, паспорт аппарата, происхождение Iк/t/k и сводка цепи: PASS');
