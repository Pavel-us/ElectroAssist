'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const core = require('../src/core.js');
require('../src/core2.js');
const byId = id => core.T.find(t => t.id === id);
const src = path.join(__dirname, '..', 'src');
const ui = fs.readFileSync(path.join(src, 'ui.js'), 'utf8');
const html = fs.readFileSync(path.join(src, 'index.html'), 'utf8');
const help = fs.readFileSync(path.join(src, 'help.js'), 'utf8');

/* ---------- Резисторы: цвет ↔ номинал ---------- */
const color = byId('color');
assert.ok(color, 'color calculator exists');
assert.ok(color.f.some(f => f[0] === 'mode') && color.f.some(f => f[0] === 'value'), 'color has decode/encode controls');

const decode4 = color.fn({bands: 4, a: 1, b: 0, c: 0, m: 100, tol: 5});
assert.equal(decode4.find(r => r[0] === 'Сопротивление')[1], 1000);
assert.equal(color.fn({bands: 3, a: 10, b: 0, m: 100, tol: 5})[0][0], 'Ошибка ввода', 'first digit cannot be zero');
assert.equal(color.fn({bands: 3, a: 4, b: 7, m: 100, tol: 5}).find(r => r[0] === 'Сопротивление')[1], 4700);
assert.equal(color.fn({bands: 3, a: 4, b: 7, m: 100, tol: 5}).find(r => r[0] === 'Допуск')[1], '±20 % (без полосы допуска)');
assert.equal(color.fn({bands: 5, a: 1, b: 0, c: 0, m: 100, tol: 1}).find(r => r[0] === 'Сопротивление')[1], 10000);
const decode6 = color.fn({bands: 6, a: 1, b: 0, c: 0, m: 100, tol: 1, tcr: 50});
assert.equal(decode6.find(r => r[0] === 'ТКС (6-я полоса)')[1], 50);
assert.equal(decode6.find(r => r[0] === 'Цвет 6-й полосы')[1], 'красный');
assert.match(String(decode6.find(r => r[0] === 'Нормативная основа')[1]), /ГОСТ IEC 60062-2014/);
// Расширенная палитра по ГОСТ: белый множитель и оранжевый допуск ±0,05 %.
const whiteGiga = color.fn({bands: 4, a: 1, b: 0, m: 1e9, tol: 0.05});
assert.equal(whiteGiga.find(r => r[0] === 'Сопротивление')[1], 1e10);
assert.equal(whiteGiga.find(r => r[0] === 'Допуск')[1], '±0,05 %');
// Недопустимые значения отклоняются, а не превращаются в NaN.
assert.equal(color.fn({mode: 'bad'})[0][0], 'Ошибка ввода');
assert.equal(color.fn({bands: 4, a: 1, b: 0, m: 100, tol: 3})[0][0], 'Ошибка ввода');
assert.equal(color.fn({bands: 6, a: 1, b: 0, c: 0, m: 100, tol: 1, tcr: 33})[0][0], 'Ошибка ввода');
assert.equal(color.fn({mode: 'encode', bands: 4, value: 'abc', unit: 'Ом', tol: 5})[0][0], 'Ошибка ввода');

// Парсинг записи номинала: 10 кОм, 10k, 4K7, 1R0, число с единицей.
for (const value of ['10 кОм', '10k', '10kΩ', '10']) {
  const unit = value === '10' ? 'кОм' : 'Ом';
  const rows = color.fn({mode: 'encode', bands: 4, value, unit, series: 'auto', tol: 5});
  assert.equal(rows.find(r => r[0] === 'Ближайший стандартный номинал №1')[1], 10000, `parsed ${value}`);
}
assert.equal(color.fn({mode: 'encode', bands: 4, value: '4K7', unit: 'Ом', series: 'E24', tol: 5}).find(r => r[0] === 'Ближайший стандартный номинал №1')[1], 4700);
assert.equal(color.fn({mode: 'encode', bands: 4, value: '1R0', unit: 'Ом', series: 'E24', tol: 5}).find(r => r[0] === 'Ближайший стандартный номинал №1')[1], 1);

// Два ближайших стандартных номинала по относительной ошибке |R−Rвх|/Rвх.
const nearest = color.fn({mode: 'encode', bands: 4, value: '4.6 кОм', unit: 'кОм', series: 'E24', tol: 5});
const firstNearest = nearest.find(r => r[0] === 'Ближайший стандартный номинал №1');
const secondNearest = nearest.find(r => r[0] === 'Ближайший стандартный номинал №2');
assert.equal(firstNearest[1], 4700);
assert.equal(secondNearest[1], 4300);
const errors = nearest.filter(r => /^Отклонение от введённого значения №/.test(r[0])).map(r => r[1]);
assert.ok(Math.abs(errors[0] - Math.abs(4700 - 4600) / 4600 * 100) < 1e-9);
assert.ok(errors[0] < errors[1], 'nearest candidate has the smaller relative error');
assert.equal(nearest.find(r => r[0] === 'Ближайший стандартный номинал №1')[3], 'warn', 'non-exact match is flagged');

// Автовыбор ряда E по допуску и ручной выбор.
const auto = {
  20: 'E6', 10: 'E12', 5: 'E24', 2: 'E48', 1: 'E96'
};
for (const [tol, series] of Object.entries(auto)) {
  const rows = color.fn({mode: 'encode', bands: 5, value: '4.7k', unit: 'Ом', series: 'auto', tol: Number(tol)});
  assert.match(String(rows.find(r => r[0] === 'Ряд E')[1]), new RegExp('^' + series), `auto series for ${tol} %`);
}
assert.match(String(color.fn({mode: 'encode', bands: 5, value: '4.7k', unit: 'Ом', series: 'E24', tol: 1}).find(r => r[0] === 'Ряд E')[1]), /^E24.*вручную/);

// 6 полос: ТКС добавляется в цвета.
const enc6 = color.fn({mode: 'encode', bands: 6, value: '10k', unit: 'Ом', series: 'auto', tol: 1, tcr: 100});
assert.match(String(enc6.find(r => r[0] === 'Цветовая маркировка №1')[1]), /коричневый.*6 полос|коричневый – чёрный – чёрный – красный – коричневый – коричневый/);
assert.equal(enc6.find(r => r[0] === 'ТКС (6-я полоса)')[1], 100);

// Предпросмотр для SVG: декодирование и кодирование.
const pvDecode = color.preview({bands: 4, a: 1, b: 0, c: 0, m: 100, tol: 5});
assert.equal(pvDecode.mode, 'decode');
assert.equal(pvDecode.variants[0].bandList.length, 4);
assert.deepEqual(pvDecode.variants[0].bandList.map(b => b.hex), ['#7b3f20', '#111111', '#d62828', '#d4af37']);
const pvEncode = color.preview({mode: 'encode', bands: 4, value: '4.6k', unit: 'Ом', series: 'E24', tol: 5});
assert.equal(pvEncode.mode, 'encode');
assert.equal(pvEncode.variants.length, 2, 'preview shows both nearest variants');
assert.equal(pvEncode.variants[0].bandList.length, 4);
const pvExact = color.preview({mode: 'encode', bands: 4, value: '4.7k', unit: 'Ом', series: 'auto', tol: 5});
assert.equal(pvExact.exact, true);
assert.equal(pvExact.variants.length, 1, 'exact match shows only one variant');
const exactRows = color.fn({mode: 'encode', bands: 4, value: '4.7k', unit: 'Ом', series: 'auto', tol: 5});
assert.ok(!exactRows.some(r => /№2/.test(r[0])), 'exact match has no second nearest variant');
// Поля цветов содержат названия цветов, а UI рисует выпадающий список.
const digitField = color.f.find(f => f[0] === 'b');
assert.ok(digitField[4].some(o => o[1] === 'красный'), 'digit options show colour names');
assert.ok(color.f.find(f => f[0] === 'm')[4].some(o => /золотой.*×0,1/.test(o[1])), 'multiplier options show colour and factor');
assert.ok(color.f.find(f => f[0] === 'tol')[4].some(o => /оранжевый.*±0,05/.test(o[1])), 'tolerance options show colour and tolerance');
assert.ok(ui.includes('colorDropdownControl') && ui.includes('color-select-menu') && ui.includes('color-option-label') && ui.includes('data-color-toggle'), 'colour controls use a dropdown with colour names');
assert.ok(ui.includes('colorContrastText') && ui.includes('border-color:${selectedBg}'), 'selected colour fills the whole dropdown with contrasting text');
assert.ok(color.f.find(f => f[0] === 'a')[1] === 'Полоса 1' && color.f.find(f => f[0] === 'b')[1] === 'Полоса 2', 'resistor colour fields are labelled as bands');
assert.ok(ui.includes("(t.id==='cap_marking'&&['ca','cb','cm','ct','ctc'].includes(k))"), 'capacitor colour fields also use the colour dropdown');
assert.ok((ui.match(/!\['color','cap_marking','indcol'\]\.includes\(cur\.id\)/g)||[]).length>=2,'colour dropdown click handlers work for color, cap_marking and indcol');

/* ---------- Конденсаторы: маркировка ↔ ёмкость ---------- */
const cap = byId('cap_marking');
assert.ok(cap, 'cap_marking calculator exists');
assert.ok(cap.f.some(f => f[0] === 'marking') && cap.f.some(f => f[0] === 'value') && cap.f.some(f => f[0] === 'voltCode'));

const decodeCases = [
  [{marking: '104'}, 100000, '3-значный код'],
  [{marking: '472'}, 4700, '3-значный код'],
  [{marking: '1004'}, 1000000, '4-значный код'],
  [{marking: '4n7'}, 4700, 'прямая/смешанная запись'],
  [{marking: '3n3'}, 3300, 'прямая/смешанная запись'],
  [{marking: '6p8'}, 6.8, 'прямая/смешанная запись'],
  [{marking: '0.1µF'}, 100000, 'прямая/смешанная запись'],
  [{marking: '100 nF'}, 100000, 'прямая/смешанная запись'],
  [{marking: '4µ7'}, 4700000, 'прямая/смешанная запись']
];
for (const [v, expected, kind] of decodeCases) {
  const rows = cap.fn(v);
  assert.equal(rows.find(r => r[0] === 'Ёмкость')[1], expected, `capacitance for ${v.marking}`);
  assert.equal(rows.find(r => r[0] === 'Тип записи')[1], kind);
  assert.match(String(rows.find(r => r[0] === 'Нормативная основа')[1]), /ГОСТ IEC 60062-2014/);
}

// Буквы допусков F/G/J/K/M и ГОСТ-таблица.
for (const [letter, label] of [['F', '±1 %'], ['G', '±2 %'], ['J', '±5 %'], ['K', '±10 %'], ['M', '±20 %']]) {
  const rows = cap.fn({mode: 'encode', value: '100 нФ', unit: 'nF', tol: letter});
  assert.equal(rows.find(r => r[0] === 'Допуск')[1], `${letter} ${label}`);
  assert.equal(rows.find(r => r[0] === 'Маркировка по ГОСТ с буквой допуска')[1], '100n' + letter);
}
const parsedLetter = cap.fn({marking: '104J'});
assert.equal(parsedLetter.find(r => r[0] === 'Допуск')[1], 'J ±5 % (из маркировки)');
assert.equal(parsedLetter.find(r => r[0] === 'Ёмкость')[1], 100000);
assert.equal(cap.fn({marking: '104Z'}).find(r => r[0] === 'Допуск')[1], 'Z +80/−20 % (из маркировки)');

// Обратный перевод: показываются оба цифровых кода и буквенный код ГОСТ.
const enc100n = cap.fn({mode: 'encode', value: '100 нФ', unit: 'nF'});
assert.equal(enc100n.find(r => r[0] === 'Код 3 знаков (AB×10^C пФ)')[1], '104');
assert.equal(enc100n.find(r => r[0] === 'Код 4 знака (ABC×10^D пФ)')[1], '1003');
assert.equal(enc100n.find(r => r[0] === 'Код по ГОСТ IEC 60062-2014 (буквенно-цифровой)')[1], '100n');
assert.equal(enc100n.find(r => r[0] === 'Практическая маркировка с допуском (3 знака)')[1], '104K');
assert.equal(enc100n.find(r => r[0] === 'Практическая маркировка с допуском (4 знака)')[1], '1003K');

const enc4n7 = cap.fn({mode: 'encode', value: '4.7 нФ', unit: 'nF'});
assert.equal(enc4n7.find(r => r[0] === 'Код 3 знаков (AB×10^C пФ)')[1], '472');
assert.equal(enc4n7.find(r => r[0] === 'Код 4 знака (ABC×10^D пФ)')[1], '4701');
assert.equal(enc4n7.find(r => r[0] === 'Код по ГОСТ IEC 60062-2014 (буквенно-цифровой)')[1], '4n7');

const enc1u = cap.fn({mode: 'encode', value: '1 мкФ', unit: 'uF'});
assert.equal(enc1u.find(r => r[0] === 'Код 3 знаков (AB×10^C пФ)')[1], '105');
assert.equal(enc1u.find(r => r[0] === 'Код 4 знака (ABC×10^D пФ)')[1], '1004');
assert.equal(enc1u.find(r => r[0] === 'Код по ГОСТ IEC 60062-2014 (буквенно-цифровой)')[1], '1µ0');

const enc6p8 = cap.fn({mode: 'encode', value: '6p8', unit: 'pF', tol: 'G'});
assert.match(String(enc6p8.find(r => r[0] === 'Код 3 знаков (AB×10^C пФ)')[1]), /не применим/);
assert.match(String(enc6p8.find(r => r[0] === 'Код 4 знака (ABC×10^D пФ)')[1]), /не применим/);
assert.equal(enc6p8.find(r => r[0] === 'Код по ГОСТ IEC 60062-2014 (буквенно-цифровой)')[1], '6p8');
assert.equal(enc6p8.find(r => r[0] === 'Маркировка по ГОСТ с буквой допуска')[1], '6p8G');
assert.ok(enc6p8.some(r => /Допуск <10 пФ/.test(r[0])), 'small capacitance fixed tolerance note');

// Единицы: выбор единицы для числа без буквы.
assert.equal(cap.fn({mode: 'encode', value: '0.1', unit: 'uF'}).find(r => r[0] === 'Ёмкость')[1], 100000);
assert.equal(cap.fn({mode: 'encode', value: '470', unit: 'nF'}).find(r => r[0] === 'Ёмкость')[1], 470000);
assert.equal(cap.fn({mode: 'encode', value: '1000', unit: 'pF'}).find(r => r[0] === 'Ёмкость')[1], 1000);

// Напряжение: разбор из маркировки, буквенный код ГОСТ 28883-90 и мягкая рекомендация 20–50 %.
const voltageNum = cap.fn({marking: '104K 50V', workingV: 12});
assert.equal(voltageNum.find(r => r[0].startsWith('Напряжение по маркировке'))[1], 50);
assert.ok(voltageNum.some(r => r[0] === 'Рекомендуемый номинал напряжения (запас 20–50 %)' && /14,4…18/.test(String(r[1]))));
assert.equal(voltageNum.find(r => r[0] === 'Проверка запаса по напряжению')[3], 'ok');
const voltageLetter = cap.fn({marking: '104K', voltCode: 'D', workingV: 10});
assert.equal(voltageLetter.find(r => r[0].startsWith('Напряжение по маркировке'))[1], 10);
assert.equal(voltageLetter.find(r => r[0] === 'Проверка запаса по напряжению')[3], 'warn');
const voltageLow = cap.fn({marking: '104K 6V', workingV: 12});
assert.equal(voltageLow.find(r => r[0] === 'Проверка запаса по напряжению')[3], 'warn', 'voltage below working warns without blocking');
assert.ok(voltageLow.find(r => r[0] === 'Ёмкость')[1] === 100000, 'calculation remains available despite voltage warning');

// Цветовая маркировка конденсаторов (справочно): 5 полос A/B/D/T/TC.
const colorDecodeDefault = cap.fn({mode: 'color_decode'});
assert.equal(colorDecodeDefault.find(r => r[0] === 'Ёмкость')[1], 100000);
assert.equal(colorDecodeDefault.find(r => r[0] === 'Цветовая маркировка')[1], 'A: коричневый, B: чёрный, D: жёлтый, T: золотой (4 полос)');
assert.match(String(colorDecodeDefault.find(r => r[0] === 'Допуск')[1]), /±5 %/);
assert.equal(colorDecodeDefault.find(r => r[0] === 'Статус цветовой маркировки')[3], 'warn');
const colorDecodeTc = cap.fn({mode: 'color_decode', ca: 'red', cb: 'red', cm: 'orange', ct: '', ctc: 'brown'});
assert.equal(colorDecodeTc.find(r => r[0] === 'Ёмкость')[1], 22000);
assert.equal(colorDecodeTc.find(r => r[0] === 'Температурный коэффициент')[1], '±100 ppm/°C');
const colorDecodeSmall = cap.fn({mode: 'color_decode', ca: 'red', cb: 'red', cm: 'gold', ct: 'brown'});
assert.equal(colorDecodeSmall.find(r => r[0] === 'Ёмкость')[1], 2.2);
assert.match(String(colorDecodeSmall.find(r => r[0] === 'Допуск')[1]), /±0,1 пФ/);
assert.equal(cap.fn({mode: 'color_decode', ca: 'black'})[0][0], 'Ошибка ввода');
assert.equal(cap.fn({mode: 'color_decode', ctc: 'white'})[0][0], 'Ошибка ввода');
const colorEncExact = cap.fn({mode: 'color_encode', value: '100 нФ', unit: 'nF', ct: 'gold'});
assert.equal(colorEncExact.find(r => r[0] === 'Ближайшая ёмкость по цветовому коду №1')[1], 100000);
assert.match(String(colorEncExact.find(r => r[0] === 'Цветовая маркировка №1')[1]), /A: коричневый, B: чёрный, D: жёлтый, T: золотой/);
assert.ok(!colorEncExact.some(r => /№2/.test(r[0])), 'exact capacitance shows one colour variant');
const colorEncNear = cap.fn({mode: 'color_encode', value: '4650 pF', unit: 'pF', ct: 'gold'});
assert.equal(colorEncNear.find(r => r[0] === 'Ближайшая ёмкость по цветовому коду №1')[1], 4600);
assert.equal(colorEncNear.find(r => r[0] === 'Ближайшая ёмкость по цветовому коду №2')[1], 4700);
const capColorPv = cap.preview({mode: 'color_decode'});
assert.equal(capColorPv.mode, 'color');
assert.equal(capColorPv.variants[0].bandList.length, 4);
const capColorPvEnc = cap.preview({mode: 'color_encode', value: '100 нФ', unit: 'nF', ct: 'gold'});
assert.equal(capColorPvEnc.exact, true);
assert.equal(capColorPvEnc.variants.length, 1);

// Ошибки ввода и отключённые поля не ломают расчёт.
assert.equal(cap.fn({mode: 'bad'})[0][0], 'Ошибка ввода');
assert.equal(cap.fn({marking: 'abc'})[0][0], 'Ошибка ввода');
assert.equal(cap.fn({marking: '104', tol: 'W'})[0][0], 'Ошибка ввода');
assert.equal(cap.fn({marking: '104', voltCode: 'W?'})[0][0], 'Ошибка ввода');
assert.equal(cap.fn({marking: '104', workingV: NaN})[0][0], 'Ошибка ввода');
assert.deepEqual(cap.fn({mode: 'decode', marking: '104', value: 'неверно', unit: 'bad'}), cap.fn({mode: 'decode', marking: '104', unit: 'nF'}), 'hidden encode fields do not affect decode');
assert.deepEqual(cap.fn({mode: 'encode', value: '100 нФ', unit: 'nF', marking: 'неверно', voltCode: 'bad'}), cap.fn({mode: 'encode', value: '100 нФ', unit: 'nF'}), 'hidden decode fields do not affect encode');

// Нормативная основа и справочная цветовая маркировка с предупреждением.
assert.match(cap.th, /ГОСТ IEC 60062-2014/);
assert.match(cap.th, /ГОСТ 28883-90/);
assert.match(cap.th, /Цветовая маркировка конденсаторов не унифицирована/);
const advice = cap.advice();
assert.match(advice, /Справочная таблица: цветовая маркировка конденсаторов/);
assert.match(advice, /расходятся/);
assert.match(advice, /Цветовая маркировка \(справочно\)|справочных/);
assert.match(advice, /золотой/);
assert.match(advice, /серебряный/);
assert.ok(!/https?:\/\//.test(advice), 'color reference block has no external links');

// Справочные таблицы для остальных цветовых инструментов.
const resistorAdvice = color.advice();
assert.match(resistorAdvice, /Справочная таблица: цветовая маркировка резисторов/);
assert.match(resistorAdvice, /ГОСТ IEC 60062-2014/);
assert.match(resistorAdvice, /серебряный/);
assert.match(resistorAdvice, /±0,05/);
assert.ok(!/https?:\/\//.test(resistorAdvice), 'resistor reference table has no external links');
const indcol = byId('indcol');
assert.ok(indcol, 'inductor colour-code calculator exists');
assert.ok(indcol.f.some(f => f[0] === 'advice') === false, 'advice is a tool property, not an input field');
const inductorAdvice = indcol.advice();
assert.match(inductorAdvice, /Справочная таблица: цветовая маркировка индуктивностей/);
assert.match(inductorAdvice, /мкГн/);
assert.match(inductorAdvice, /золотой/);
assert.ok(!/https?:\/\//.test(inductorAdvice), 'inductor reference table has no external links');
assert.equal(indcol.f.find(f => f[0] === 'a')[1], 'Полоса 1');
assert.equal(indcol.f.find(f => f[0] === 'm')[1], 'Множитель');
assert.ok(indcol.f.find(f => f[0] === 'm')[4].some(o => /золотой.*\(×0,1\)/.test(o[1])), 'inductor multiplier options use colour names');
assert.ok(ui.includes("(t.id==='indcol'&&['a','b','m','tol'].includes(k))"), 'inductor colour fields use the colour dropdown');
const indRow = (rows, label) => rows.find(r => r[0] === label);
const indDecode = indcol.fn({mode: 'decode', bands: 4, a: 4, b: 7, m: 10, tol: 10});
assert.equal(indRow(indDecode, 'Индуктивность')[1], '470 мкГн');
assert.equal(indRow(indDecode, 'В микрогенри')[1], 470);
assert.equal(indRow(indDecode, 'Цветовая маркировка')[1], 'жёлтый – фиолетовый – коричневый – серебряный (4 полосы)');
assert.match(String(indRow(indDecode, 'Справочная основа')[1]), /справочная практика/);
const indThree = indcol.fn({mode: 'decode', bands: 3, a: 1, b: 0, m: 10, tol: 5});
assert.equal(indRow(indThree, 'Индуктивность')[1], '100 мкГн');
assert.equal(indRow(indThree, 'Допуск')[1], '±20 % (без полосы допуска)');
assert.equal(indRow(indThree, 'Цветовая маркировка')[1], 'коричневый – чёрный – коричневый (3 полосы)');
assert.equal(indcol.fn({mode: 'decode', a: 0, b: 7, m: 10, tol: 10})[0][0], 'Ошибка ввода', 'first inductor digit cannot be zero');
assert.equal(indcol.fn({mode: 'decode', a: 4, b: 7, m: 100000, tol: 10})[0][0], 'Ошибка ввода', 'green multiplier is not part of inductor colour code');
assert.equal(indcol.fn({mode: 'decode', a: 4, b: 7, m: 10, tol: 7})[0][0], 'Ошибка ввода', 'unknown tolerance rejected');
assert.equal(indcol.fn({mode: 'bad'})[0][0], 'Ошибка ввода', 'unknown inductor mode rejected');
const indEncode = indcol.fn({mode: 'encode', bands: 4, value: '100u', unit: 'мкГн', tol: 10});
assert.equal(indRow(indEncode, 'В микрогенри')[1], 100);
assert.equal(indRow(indEncode, 'Цветовая маркировка №1')[1], 'коричневый – чёрный – коричневый – серебряный (4 полосы)');
assert.ok(!indRow(indEncode, 'Цветовая маркировка №2'), 'exact inductor match shows one variant');
const ind4R7 = indcol.fn({mode: 'encode', bands: 3, value: '4R7', unit: 'мкГн', tol: 5});
assert.equal(indRow(ind4R7, 'В микрогенри')[1], 4.7);
assert.equal(indRow(ind4R7, 'Цветовая маркировка №1')[1], 'жёлтый – фиолетовый – золотой (3 полосы)');
const indApprox = indcol.fn({mode: 'encode', bands: 4, value: '123 мкГн', unit: 'мкГн', tol: 5});
assert.equal(indRow(indApprox, 'В микрогенри')[1], 120);
assert.ok(indRow(indApprox, 'Цветовая маркировка №2'), 'non-exact inductor value shows two nearest codes');
assert.equal(indRow(indApprox, 'Отклонение от введённого значения №1')[3], 'warn');
assert.equal(indcol.fn({mode: 'encode', value: 'abc', unit: 'мкГн'})[0][0], 'Ошибка ввода');
const indPreviewDecode = indcol.preview({mode: 'decode', bands: 4, a: 4, b: 7, m: 10, tol: 10});
assert.equal(indPreviewDecode.mode, 'decode');
assert.equal(indPreviewDecode.variants[0].bandList.length, 4);
assert.equal(indPreviewDecode.variants[0].bandList[2].label, 'коричневый');
const indPreviewEncode = indcol.preview({mode: 'encode', bands: 4, value: '123u', unit: 'мкГн', tol: 5});
assert.equal(indPreviewEncode.mode, 'encode');
assert.equal(indPreviewEncode.variants.length, 2);
assert.equal(indPreviewEncode.variants[0].bandList[3].hex, '#d4af37');

/* ---------- UI и справка ---------- */
assert.ok(ui.includes('colorDropdownControl') && ui.includes('data-color-toggle') && ui.includes('data-color-value') && ui.includes('color-select-menu') && ui.includes('color-option-label'), 'color fields use a dropdown with colour names');
assert.ok(ui.includes('Динамическая цветовая маркировка ${bands}-полосного резистора'), 'resistor SVG aria-label remains dynamic');
assert.ok(ui.includes('Динамическая цветовая маркировка конденсатора (справочно)'), 'capacitor colour SVG preview exists');
assert.ok(html.includes('.color-select-menu{') && html.includes('.color-option.on{'), 'colour dropdown CSS exists');
assert.ok(ui.includes("(['color','cap_marking','indcol'].includes(t.id))?markingFieldVisible(t,k)"), 'marking tools render only active fields');
assert.ok(ui.includes("cur.id==='cap_marking'&&e.target.dataset.k==='mode'"), 'capacitor mode switch re-renders active fields');
assert.ok(ui.includes("cur.id==='indcol'&&['mode','bands'].includes(e.target.dataset.k)"), 'inductor mode/bands switch re-renders active fields');
assert.ok(ui.includes('Динамическая цветовая маркировка индуктивности'), 'inductor SVG preview exists');
assert.ok(ui.includes("toolId==='indcol'&&k==='tol'"), 'inductor black tolerance uses black swatch');
assert.match(help, /window\.HELP\.color=\{/);
assert.match(help, /window\.HELP\.cap_marking=\{/);
assert.match(help, /window\.HELP\.indcol=\{/);
assert.match(help, /ГОСТ 28883-90/);
assert.match(cap.n, /Маркировка конденсатора/);
assert.ok(ui.includes("t.thInNormative?'':t.th+'<br>'"), 'long method notes are moved out of the result footer when thInNormative is set');
assert.ok(fs.readFileSync(path.join(src, 'result-blocks.js'), 'utf8').includes('t.thInNormative && t.th'), 'normative block includes the moved method note');
assert.ok(core.T.some(t => t.id === 'cap_marking'), 'new tool is registered in the main registry');
assert.equal(core.T.some(t => t.id === 'capcode'), false, 'legacy duplicate capcode is removed from the registry');

console.log('Маркировка: резисторы 3–6 полос, обратный подбор, конденсаторы 3/4 знака и ГОСТ-коды, индуктивности 3/4 полосы и обратный подбор, допуски, напряжение, справочная цветовая таблица — PASS');
