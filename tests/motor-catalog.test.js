'use strict';
/* Справочник обмотчика: единый каталог двигателей и 7 калькуляторов.
 *
 * Проверяются: эталонные примеры ТЗ, целостность каталога, согласованность
 * обмоточных полей и контролируемые ошибки ввода (без исключений и NaN).
 */
const assert = require('node:assert/strict');
const { T, vals } = require('../src/core2.js');
const catalog = require('../src/motor-catalog.js');
const data = require('../src/motor-catalog-data.js');

const get = id => T.find(tool => tool.id === id);
const value = (rows, index) => (Array.isArray(rows) && rows[index] ? rows[index][1] : undefined);
const close = (actual, expected, tol, message) => {
  assert.ok(typeof actual === 'number' && Number.isFinite(actual), `${message}: результат должен быть числом, получено ${actual}`);
  assert.ok(Math.abs(actual - expected) <= tol, `${message}: ожидалось ${expected}, получено ${actual}`);
};
const text = (rows, index) => String(value(rows, index));

const WINDING_IDS = ['motor_catalog', 'winding_wire_parallel', 'winding_slot_fill', 'winding_recalc_voltage',
  'winding_recalc_poles', 'winding_pitch_layout', 'winding_length_copper_r20', 'winding_from_stator_geometry'];

/* ---------------- Регистрация ---------------- */
assert.equal(T.length, 242, 'реестр содержит 242 расчётных инструмента, включая справочник обмотчика, кабельный каталог, аппараты защиты и справочник трансформаторов');
for (const id of WINDING_IDS) {
  const tool = get(id);
  assert.ok(tool, `${id} зарегистрирован`);
  assert.equal(tool.s, 'mot', `${id} относится к разделу двигателей`);
  assert.ok(tool.__finiteGuard, `${id} получает общую защиту от NaN/Infinity`);
  assert.ok(tool.__tableLinks, `${id} получает общую обёртку нормативных строк`);
  assert.ok(tool.th && tool.t && tool.t.length, `${id} имеет пояснение и эталонные примеры`);
  assert.equal(tool.m, undefined, `${id} не объявляет источники методики`);
}
assert.deepEqual(catalog.tools.slice().sort(), WINDING_IDS.slice().sort(), 'модуль перечисляет все свои инструменты');

/* ---------------- 3.1. Замена провода на параллельные жилы ---------------- */
{
  const tool = get('winding_wire_parallel');
  const run = over => tool.fn(vals(tool, { d1: 1.12, n1: 1, n2: 2, ...over }));
  const base = run({});
  close(value(base, 0), 0.985, 0.002, '3.1: сечение исходного провода d=1,12');
  close(value(base, 1), 0.792, 0.003, '3.1: теоретический диаметр при двух жилах');
  assert.equal(value(base, 2), 0.8, '3.1: ближайший стандартный диаметр — 0,80 мм');
  close(value(base, 3), 1.005, 0.003, '3.1: суммарное сечение двух жил 0,80 мм');
  close(value(base, 4), 2.04, 0.2, '3.1: отклонение суммарного сечения');
  assert.equal(text(base, 6), 'сечение в допуске ±5 %', '3.1: отклонение 2 % укладывается в допуск');
  const wide = run({ d1: 0.67, n1: 1, n2: 3 });
  assert.equal(text(wide, 6), 'сечение выходит за допуск ±5 %: проверьте раскладку и заполнение паза', '3.1: большое отклонение помечается');
  for (const bad of [{ d1: 0 }, { n1: 0 }, { n2: 0 }, { n1: 1.5 }, { d1: -1 }]) {
    assert.equal(tool.fn(vals(tool, { d1: 1.12, n1: 1, n2: 2, ...bad }))[0][3], 'bad', `3.1: отклонён ввод ${JSON.stringify(bad)}`);
  }
}

/* ---------------- 3.2. Заполнение паза ---------------- */
{
  const tool = get('winding_slot_fill');
  const input = { b1: 5.5, b2: 7.5, h: 14, t: 0.3, hk: 1.5, diz: 0.78, u: 68 };
  const run = over => tool.fn(vals(tool, { ...input, ...over }));
  const base = run({});
  close(value(base, 0), 70.21, 0.01, '3.2: площадь паза в свету');
  close(value(base, 1), 0.589, 0.001, '3.2: коэффициент заполнения');
  assert.equal(text(base, 2), 'Свободная укладка', '3.2: kз ≤ 0,72 — свободная укладка');
  assert.equal(text(run({ u: 84 }), 2), 'Плотная укладка', '3.2: kз 0,72…0,76 — плотная укладка');
  assert.equal(text(run({ u: 100 }), 2), 'Критично: укладка невыполнима', '3.2: kз > 0,76 — критично');
  assert.equal(run({ t: 7 })[0][3], 'bad', '3.2: изоляция не оставляет площади паза');
  assert.equal(run({ u: 0 })[0][3], 'bad', '3.2: нулевое число проводов отклонено');
}

/* ---------------- 3.3. Пересчёт на другое напряжение и частоту ------------- */
{
  const tool = get('winding_recalc_voltage');
  const input = { U1: 380, c1: 'Y', f1: 50, w1: 68, d1: 0.71, n1: 1, U2: 220, c2: 'Y', f2: 50 };
  const run = over => tool.fn(vals(tool, { ...input, ...over }));
  const base = run({});
  assert.equal(value(base, 2), 39, '3.3: 380 → 220 В даёт 39 витков');
  close(value(base, 4), 0.684, 0.002, '3.3: требуемое сечение');
  close(value(base, 5), 0.933, 0.002, '3.3: теоретический диаметр');
  assert.equal(value(base, 6), 0.95, '3.3: выбран стандартный провод 0,95 мм');
  const high = run({ U2: 440, f2: 60 });
  assert.equal(value(high, 2), 66, '3.3: 380 В/50 Гц → 440 В/60 Гц даёт 66 витков');
  close(value(high, 4), 0.410, 0.002, '3.3: сечение для 440 В/60 Гц');
  close(value(high, 5), 0.723, 0.002, '3.3: теоретический диаметр для 440 В/60 Гц');
  assert.equal(value(high, 6), 0.71, '3.3: ближайший стандартный диаметр 0,71 мм');
  assert.equal(value(high, 7), 0.75, '3.3: соседний стандартный диаметр 0,75 мм');
  assert.equal(run({ U2: 12, w1: 1 })[0][3], 'bad', '3.3: расчёт, дающий меньше одного витка, отклоняется');
  assert.equal(run({ U2: 0 })[0][3], 'bad', '3.3: нулевое напряжение отклонено');
  assert.equal(run({ c1: '__INVALID_ENUM_VALUE__' })[0][3], 'bad', '3.3: неизвестная схема отклонена');
}

/* ---------------- 3.4. Смена числа полюсов ---------------- */
{
  const tool = get('winding_recalc_poles');
  const input = { w1: 176, p1: '4', p2: '6', kw1: 0.96, kw2: 0.96, f: 50 };
  const run = over => tool.fn(vals(tool, { ...input, ...over }));
  const base = run({});
  assert.equal(value(base, 0), 264, '3.4: 4 → 6 полюсов даёт 264 витка');
  assert.equal(value(base, 1), 1000, '3.4: синхронная частота при 6 полюсах');
  close(value(base, 2), 2 / 3, 0.002, '3.4: поток на полюс снижается пропорционально виткам');
  assert.equal(text(base, 3), 'нет', '3.4: при снижении потока предупреждения нет');
  const saturated = run({ p1: '6', p2: '4' });
  assert.match(text(saturated, 3), /^да/, '3.4: рост потока более 5 % даёт предупреждение о насыщении');
  assert.equal(run({ p1: '5' })[0][3], 'bad', '3.4: нечётное число полюсов отклонено');
  assert.equal(run({ kw2: 0 })[0][3], 'bad', '3.4: нулевой обмоточный коэффициент отклонён');
}

/* ---------------- 3.5. Шаг и раскладка зон ---------------- */
{
  const tool = get('winding_pitch_layout');
  const base = tool.fn(vals(tool, { Z: 36, p: '4', layers: '2' }));
  assert.equal(value(base, 0), 3, '3.5: q = Z/(3·2p) = 3');
  assert.equal(value(base, 1), 9, '3.5: диаметральный шаг y₀ = 9');
  assert.equal(text(base, 2), '1–10', '3.5: диаметральный шаг в пазах');
  assert.equal(value(base, 3), 7, '3.5: рекомендуемый шаг round(0,82·9) = 7');
  assert.equal(text(base, 4), '1–8', '3.5: шаг в пазах');
  assert.equal(text(base, 5), 'A(1–3), Z(4–6), B(7–9), X(10–12), C(13–15), Y(16–18)', '3.5: раскладка зон 60°');
  assert.equal(text(base, 7), 'целое', '3.5: q целое');
  const fractional = tool.fn(vals(tool, { Z: 36, p: '10', layers: '2' }));
  close(value(fractional, 0), 1.2, 1e-9, '3.5: дробное q');
  assert.match(text(fractional, 5), /q дробное/, '3.5: для дробного q границы зон не строятся');
  assert.equal(tool.fn(vals(tool, { Z: 35, p: '4', layers: '2' }))[0][3], 'bad', '3.5: Z не делится на три фазы');
  assert.equal(tool.fn(vals(tool, { Z: 36, p: '4', layers: '3' }))[0][3], 'bad', '3.5: неизвестное число слоёв отклонено');
}

/* ---------------- 3.6. Длина провода, масса меди и R₂₀ ---------------- */
{
  const tool = get('winding_length_copper_r20');
  const input = { lst: 105, Di: 87, hs: 14, Z: 24, y: 5, wf: 272, d: 0.71, ns: 1, a: 1, reserve: 5 };
  const base = tool.fn(vals(tool, input));
  close(value(base, 0), 66.10, 0.01, '3.6: полюсное деление по средней линии паза');
  close(value(base, 1), 408.65, 0.02, '3.6: средняя длина витка');
  close(value(base, 2), 333.46, 0.02, '3.6: общая длина провода');
  close(value(base, 3), 1.234, 0.002, '3.6: масса меди с запасом 5 %');
  close(value(base, 4), 4.913, 0.002, '3.6: сопротивление фазы при 20 °C');
  close(value(base, 5), 9.827, 0.005, '3.6: сопротивление линии');
  close(value(base, 6), 0.396, 0.001, '3.6: сечение провода');
  const twoBranches = tool.fn(vals(tool, { ...input, a: 2 }));
  close(value(twoBranches, 4), 4.913 / 2, 0.002, '3.6: две параллельные ветви делят сопротивление');
  assert.equal(tool.fn(vals(tool, { ...input, y: 0 }))[0][3], 'bad', '3.6: нулевой шаг отклонён');
  assert.equal(tool.fn(vals(tool, { ...input, a: 0 }))[0][3], 'bad', '3.6: нулевое число ветвей отклонено');
}

/* ---------------- 3.7. Расчёт по размерам железа статора ---------------- */
{
  const tool = get('winding_from_stator_geometry');
  const input = { Di: 87, lst: 105, p: '4', U: 380, conn: 'Y', f: 50, Bd: 0.75, kw: 0.92 };
  const base = tool.fn(vals(tool, input));
  close(value(base, 0), 68.33, 0.01, '3.7: полюсное деление');
  close(value(base, 1), 0.003426, 1e-6, '3.7: магнитный поток на полюс');
  close(value(base, 2), 219.39, 0.01, '3.7: фазное напряжение звезды');
  assert.equal(value(base, 3), 314, '3.7: витков в фазе');
  const delta = tool.fn(vals(tool, { ...input, conn: 'D' }));
  close(value(delta, 2), 380, 1e-9, '3.7: фазное напряжение треугольника равно линейному');
  assert.ok(value(delta, 3) > value(base, 3), '3.7: треугольник при том же линейном напряжении требует больше витков');
  assert.equal(tool.fn(vals(tool, { ...input, Bd: 0 }))[0][3], 'bad', '3.7: нулевая индукция отклонена');
  assert.equal(tool.fn(vals(tool, { ...input, conn: '__INVALID_ENUM_VALUE__' }))[0][3], 'bad', '3.7: неизвестная схема отклонена');
}

/* ---------------- Каталог ---------------- */
{
  assert.ok(Array.isArray(data.items) && data.items.length === 754, 'каталог содержит 754 строки');
  assert.equal(new Set(data.items.map(item => item.m)).size, data.items.length, 'модели в каталоге уникальны');
  assert.equal(data.series.length, 11, 'каталог содержит все 11 серий');
  assert.equal(data.wires.length, 43, 'ряд проводов содержит 43 значения');
  for (let i = 1; i < data.wires.length; i++) assert.ok(data.wires[i] > data.wires[i - 1], 'ряд проводов возрастает');
  assert.ok(data.wires[0] >= 0.1 && data.wires[data.wires.length - 1] <= 2.5, 'ряд проводов укладывается в 0,1…2,5 мм');
  for (const item of data.items) {
    assert.ok(item.m && item.s && Number.isFinite(item.P) && item.P > 0, `${item.m}: модель, серия и мощность обязательны`);
    assert.ok(data.series.some(series => series.id === item.s), `${item.m}: серия ${item.s} объявлена в каталоге`);
    if (item.d != null) assert.ok(item.d >= 0.1 && item.d <= 2.5, `${item.m}: диаметр ${item.d} вне диапазона 0,1…2,5 мм`);
    if (item.w != null) assert.ok(Number.isFinite(item.w) && item.w > 0, `${item.m}: витки фазы положительны`);
  }
  /* Часть источников записывает диаметры, которых нет в ряду ГОСТ Р 51097
   * (0,47 и 0,53 мм). Такие значения сохраняются как в источнике; расчётные
   * диаметры округляются до ряда. Проверяем, что исключения единичны. */
  const outside = data.items.filter(item => item.d != null && !data.wires.includes(item.d));
  assert.ok(outside.length <= 20, `диаметры вне ряда проводов должны быть единичными, получено ${outside.length}`);
  const air = catalog.filterItems({ series: 'air' }).length;
  assert.equal(air, 111, 'фильтр по серии АИР возвращает 111 двигателей');
  assert.equal(catalog.filterItems({ query: 'аир80в4' }).length, 1, 'поиск не зависит от регистра и кириллицы');
  assert.equal(catalog.filterItems({ query: 'АИР80В4' }).length, 1, 'поиск по точному написанию модели');
  assert.equal(catalog.filterItems({ query: 'нет такой модели' }).length, 0, 'заведомо отсутствующая модель не находится');

  /* Класс скорости: отбор по паспортным оборотам с допуском на скольжение,
   * а при их отсутствии — по числу полюсов. */
  const SPEED_CLASSES = [3000, 1500, 1000, 750, 600, 500];
  const covered = new Set();
  for (const sync of SPEED_CLASSES){
    const found = catalog.filterItems({ speed: String(sync) });
    assert.ok(found.length > 0, `класс ${sync} об/мин находит двигатели`);
    for (const item of found){
      covered.add(item.m);
      const speed = Number(item.n);
      const syncFromPoles = item.k ? 6000 / Number(item.k) : null;
      const value = Number.isFinite(speed) && speed > 0 ? speed : syncFromPoles;
      assert.ok(value !== null, `${item.m}: в классе ${sync} есть либо обороты, либо 2p`);
      assert.ok(Math.abs(value - sync) / sync <= 0.10, `${item.m}: ${value} об/мин не относится к классу ${sync}`);
    }
  }
  assert.ok(covered.size >= 700, `классы скорости покрывают каталог, получено ${covered.size} из ${data.items.length}`);
  /* Строки без оборотов отбираются по числу полюсов, а не теряются. */
  const noSpeed4 = data.items.filter(item => !(Number(item.n) > 0) && item.k === 4);
  assert.ok(noSpeed4.length > 50, 'в каталоге есть записи 2p=4 без паспортных оборотов');
  const class1500 = catalog.filterItems({ speed: '1500' });
  for (const item of noSpeed4) assert.ok(class1500.includes(item), `${item.m}: запись без n попадает в класс 1500 по 2p=4`);
  /* Обороты важнее полюсов: двухскоростные 6/18 относятся к классу 1000, а не 250. */
  const twoSpeed = data.items.find(item => /6\/18/.test(item.m) && item.n);
  assert.ok(twoSpeed, 'двухскоростная запись 6/18 присутствует');
  assert.ok(catalog.filterItems({ speed: '1000' }).includes(twoSpeed), `${twoSpeed.m}: класс определяется оборотами, а не наибольшим 2p`);
  assert.equal(catalog.filterItems({ speed: '250' }).includes(twoSpeed), false, `${twoSpeed.m}: в класс 250 по ошибочному 2p не попадает`);
  assert.equal(catalog.filterItems({ speed: '' }).length, 754, 'пустой класс не ограничивает выборку');
  assert.equal(catalog.filterItems({ speed: 'abc' }).length, 0, 'недопустимый класс не показывает весь каталог');

  const tool = get('motor_catalog');
  assert.equal(value(tool.fn(vals(tool, {})), 0), 754, 'каталог сообщает полное число записей');
  const speedField = tool.f.find(([key]) => key === 'speed');
  assert.ok(speedField, 'в карточке каталога есть класс скорости');
  assert.deepEqual(speedField[4].map(option => option[0]), ['', '3000', '1500', '1000', '750', '600', '500'], 'список классов скорости полный');
  assert.equal(value(tool.fn(vals(tool, { speed: '1500' })), 1), 234, 'класс 1500 отбирает 234 двигателя');
  assert.equal(value(tool.fn(vals(tool, { speed: '750' })), 1), 98, 'класс 750 отбирает 98 двигателей');
  const split = tool.fn(vals(tool, { speed: '1500' })).find(row => /Отобрано по оборотам/.test(row[0]));
  assert.ok(split && /^\d+ \/ \d+$/.test(String(split[1])), 'результат показывает, сколько строк отобрано по оборотам и сколько по полюсам');
  assert.equal(value(tool.fn(vals(tool, { query: 'АИР80В4' })), 1), 1, 'каталог находит одну модель по запросу');
  const none = tool.fn(vals(tool, { query: 'нет такой модели' }));
  assert.equal(text(none, 2), 'Ничего не найдено', 'отсутствие совпадений явно сообщается');
  assert.equal(none[2][3], 'warn', 'отсутствие совпадений помечено предупреждением');
  assert.equal(tool.fn(vals(tool, { Pmin: -1 }))[0][3], 'bad', 'отрицательная мощность отклонена');
  assert.equal(tool.fn(vals(tool, { Pmin: 10, Pmax: 1 }))[0][3], 'bad', 'перевёрнутый диапазон мощности отклонён');
  assert.equal(tool.fn(vals(tool, { series: '__INVALID_ENUM_VALUE__' }))[0][3], 'bad', 'неизвестная серия отклонена');
}

/* ---------------- Фильтр по числу полюсов ---------------- */
{
  const tool = get('motor_catalog');
  const field = tool.f.find(([key]) => key === 'poles');
  assert.ok(field, 'в карточке каталога есть фильтр по числу полюсов');
  /* Список должен покрывать все значения, которые встречаются в каталоге,
   * иначе часть строк нельзя отобрать фильтром. */
  const present = [...new Set(data.items.map(item => item.k).filter(k => k !== null && k !== undefined))]
    .map(Number).sort((a, b) => a - b);
  const options = field[4].map(option => option[0]).filter(Boolean).map(Number);
  assert.deepEqual(options, present, 'список полюсов совпадает со значениями в каталоге');
  assert.equal(options[0], 2, 'список начинается с 2p = 2');
  assert.equal(options[options.length - 1], 24, 'список доходит до 2p = 24');

  /* Каждая запись с числом полюсов отбирается своим значением фильтра. */
  let sum = 0;
  for (const poles of present){
    const found = catalog.filterItems({ poles: String(poles) });
    const expected = data.items.filter(item => Number(item.k) === poles).length;
    assert.equal(found.length, expected, `2p = ${poles}: найдено ${found.length} из ${expected}`);
    sum += found.length;
  }
  const withPoles = data.items.filter(item => item.k !== null && item.k !== undefined).length;
  assert.equal(sum, withPoles, 'сумма по всем полюсам равна числу записей с числом полюсов');
  assert.equal(catalog.filterItems({ poles: '' }).length, 754, 'пустой фильтр не ограничивает выборку');
  assert.equal(catalog.filterItems({ poles: '15' }).length, 0, 'несуществующее число полюсов ничего не находит');

  /* Калькуляторы принимают те же значения: иначе паспортное 2p из каталога
   * молча подменялось бы первым пунктом списка. */
  for (const id of ['winding_recalc_poles', 'winding_pitch_layout', 'winding_from_stator_geometry']){
    const calc = get(id);
    for (const [key] of calc.f.filter(field => ['p', 'p1', 'p2'].includes(field[0]))){
      const list = calc.f.find(field => field[0] === key)[4].map(option => option[0]).map(Number);
      assert.deepEqual(list, present, `${id}: список 2p в поле «${key}» совпадает с каталогом`);
    }
  }
  const pitch = get('winding_pitch_layout');
  const twoPole14 = data.items.find(item => Number(item.k) === 14 && item.Z);
  assert.ok(twoPole14, 'в каталоге есть запись с 2p = 14');
  const rows = pitch.fn(vals(pitch, { model: twoPole14.m, Z: twoPole14.Z, p: '14', layers: '2' }));
  assert.equal(rows[0][3], undefined, `${twoPole14.m}: расчёт с 2p = 14 проходит без ошибки`);
  close(value(rows, 0), twoPole14.Z / (3 * 14), 0.01, `${twoPole14.m}: q посчитан по 14 полюсам, а не по подставленным 4`);
  close(value(rows, 1), twoPole14.Z / 14, 0.01, `${twoPole14.m}: диаметральный шаг посчитан по 14 полюсам`);
}

/* ---------------- Общая устойчивость ввода ---------------- */
for (const id of WINDING_IDS) {
  const tool = get(id);
  const base = vals(tool);
  for (const field of tool.f) {
    const [key, , defaultValue] = field;
    if (typeof defaultValue !== 'number') continue;
    for (const value of [NaN, Infinity, -Infinity, 1e300, -1e300, '', null, 0, -1, 'abc']) {
      const rows = tool.fn({ ...base, [key]: value });
      assert.ok(Array.isArray(rows) && rows.length, `${id}.${key}: результат обязателен для ${String(value)}`);
      for (const row of rows) {
        assert.ok(Array.isArray(row) && row.length >= 2, `${id}.${key}: строка результата корректна`);
        if (typeof row[1] === 'number') assert.ok(Number.isFinite(row[1]) && Math.abs(row[1]) <= 1e100, `${id}.${key}: недопустимое число ${row[1]}`);
        if (typeof row[1] === 'string') assert.ok(!/(?:^|[^\w])(?:NaN|Infinity|-Infinity)(?:$|[^\w])/.test(row[1]), `${id}.${key}: нечисловое значение в тексте`);
      }
    }
  }
}

/* ---------------- Модель двигателя доходит до журнала ---------------- */
for (const id of WINDING_IDS.filter(x => x !== 'motor_catalog')) {
  const tool = get(id);
  assert.equal(tool.f[0][0], 'model', `${id}: модель — первое поле карточки`);
  assert.equal(tool.f[0][4], 't', `${id}: модель вводится текстом`);
  const base = vals(tool);
  const without = tool.fn(base);
  const withModel = tool.fn({ ...base, model: 'АИР80В4' });
  assert.deepEqual(withModel, without, `${id}: модель не влияет на расчёт`);
}

/* ---------------- Разметка таблицы каталога ---------------- */
{
  const fs = require('node:fs');
  const path = require('node:path');
  const source = fs.readFileSync(path.join(__dirname, '..', 'src', 'motor-catalog.js'), 'utf8');
  /* Числовые заголовки должны нести тот же класс, что и значения, иначе
   * подпись стоит слева, а число прижато вправо и «уезжает». Шапка собирается
   * одной функцией, потому что её используют и панель, и окно «Показать всё». */
  const head = source.match(/function headHtml\(\)\{\s*return '<thead>[\s\S]*?<\/thead>';/);
  assert.ok(head, 'заголовок таблицы каталога собирается в одном месте');
  const numericColumns = ['P, кВт', 'n, об/мин', 'I, А', 'U, В', 'Z', 'w', 'd, мм'];
  for (const label of numericColumns) {
    assert.ok(head[0].includes(`<th class="mc-num">${label}</th>`), `заголовок «${label}» выровнен как числовой столбец`);
  }
  for (const label of ['Модель', 'Серия', 'y', 'В калькуляторы']) {
    assert.ok(head[0].includes(`<th>${label}</th>`), `заголовок «${label}» остаётся текстовым`);
  }
  assert.ok(source.includes('td.mc-num{text-align:right'), 'числовые ячейки выровнены вправо');
  assert.ok(source.includes('position:sticky;left:0'), 'колонка модели закреплена при горизонтальной прокрутке');
  assert.ok(source.includes('background:var(--sf,#fff)'), 'закреплённые ячейки используют фон панели, а не страницы');
  /* Окно «Показать всё» обязано использовать ту же шапку и те же строки, иначе
   * таблица в окне разойдётся с таблицей панели. */
  assert.ok(source.includes('function allBodyHtml()') && source.includes('${headHtml()}<tbody>'),
    'окно «Показать всё» собирает таблицу из общих функций шапки и строки');
}

/* ---------------- Карточный вид для узкой панели ---------------- */
{
  const fs = require('node:fs');
  const path = require('node:path');
  const source = fs.readFileSync(path.join(__dirname, '..', 'src', 'motor-catalog.js'), 'utf8');
  assert.ok(source.includes('function cardHtml(item)'), 'карточка двигателя собирается отдельной функцией');
  assert.ok(source.includes('function autoCards()') && source.includes('const CARD_WIDTH = 560'),
    'карточки включаются по фактической ширине панели, а не окна');
  assert.ok(source.includes('let layout = \'auto\''), 'по умолчанию вид выбирается по ширине панели');
  assert.ok(source.includes("data-mc-layout="), 'есть переключатель «таблица / карточки»');
  assert.ok(source.includes('data-mc-model-card='), 'карточка несёт модель, как и строка таблицы');
  assert.ok(source.includes('data-mc-open="${id}"'), 'кнопки калькуляторов работают и в карточке');
  /* Карточка показывает те же десять полей, что и таблица, плюс паспортные
   * подробности, которые в таблицу не помещаются. */
  for (const label of ['Мощность', 'Обороты', 'Ток', 'Напряжение', 'Пазы Z', 'Шаг y', 'Витки w', 'Провод d'])
    assert.ok(source.includes(`['${label}'`), `карточка показывает поле «${label}»`);
}

/* ---------------- Окно «Показать всё» ---------------- */
{
  const fs = require('node:fs');
  const path = require('node:path');
  const source = fs.readFileSync(path.join(__dirname, '..', 'src', 'motor-catalog.js'), 'utf8');
  assert.ok(source.includes('function openAll()') && source.includes("allDialog.id = 'mcAllDialog'"),
    'окно каталога создаётся отдельным диалогом');
  assert.ok(source.includes('showModal()'), 'окно открывается модально, как справка Wiki');
  assert.ok(source.includes("'<input type=\"search\" id=\"mcAllSearch\""), 'в окне есть собственный поиск по модели');
  assert.ok(source.includes('fold(allState.search)') && source.includes('fold(item.m).includes(query)'),
    'поиск в окне идёт по тому же правилу свёртки регистра, что и в панели');
  assert.ok(source.includes('function allFound()') && source.includes('filterItems(readFilters())'),
    'окно показывает найденное по фильтрам расчёта, а не всегда весь каталог');
  /* Предел 200 строк и кнопка «Показать ещё» действуют и в окне. */
  assert.ok(source.includes('const ALL_LIMIT = 200'), 'в окне тот же предел в 200 строк');
  assert.ok(source.includes('allState.limit += ALL_LIMIT') && source.includes('data-mc-more'),
    'кнопка «Показать ещё» увеличивает выборку на 200 строк');
  assert.ok(source.includes('allState.limit = ALL_LIMIT;'), 'новый поиск и смена фильтра сбрасывают предел');
  /* Возврат в каталог после перехода в калькулятор. */
  assert.ok(source.includes('function showReturn()') && source.includes('function hideReturn()'),
    'есть переход вперёд в калькулятор и возврат назад в каталог');
  assert.ok(source.includes("button.textContent = '← Вернуться в каталог'"), 'кнопка возврата подписана');
  assert.ok(source.includes('allState.scroll') && source.includes('body.scrollTop = allState.scroll'),
    'позиция прокрутки окна восстанавливается при возврате');
  assert.ok(source.includes('data-mc-return') && source.includes('data-mc-close'), 'закрытие и возврат — разные действия');
  assert.ok(source.includes('.mc-dialog-head') && source.includes('position:sticky'),
    'шапка окна закреплена: стили таблицы каталога действуют и внутри диалога');
}

/* ---------------- Научная запись каталога в журнал ---------------- */
{
  const fs = require('node:fs');
  const path = require('node:path');
  const journal = fs.readFileSync(path.join(__dirname, '..', 'src', 'journal.js'), 'utf8');
  assert.ok(journal.includes('function buildWindingPassport('), 'журнал умеет строить паспорт перемотки ЭД');
  assert.ok(journal.includes('ПАСПОРТ ПЕРЕМОТКИ ЭД'), 'заголовок формы присутствует в шаблоне');
  assert.ok(journal.includes('WINDING_TOOL_IDS') && journal.includes('list.every(isWindingRecord)'), 'форма выбирается по типу записей журнала');
  assert.ok(journal.includes('ПРОТОКОЛ ИЗМЕРЕНИЙ И ИСПЫТАНИЙ'), 'протокол измерений сохранён как отдельная форма');
  assert.ok(journal.includes("'Паспорт перемотки: печать или PDF'"), 'кнопка печати называет форму паспорта перемотки');
  assert.ok(journal.includes('list.every(isWindingRecord)?'), 'название кнопки зависит от состава выборки журнала');
  assert.ok(journal.includes('passportModel'), 'модель из записи переносится в шапку паспорта');
}

console.log('Справочник обмотчика: 754 двигателя, 7 калькуляторов, эталонные примеры ТЗ, контролируемые ошибки ввода и паспорт перемотки — PASS');
