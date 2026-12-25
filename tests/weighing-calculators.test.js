'use strict';
/* Тензорезисторы, весоизмерительные датчики и неавтоматические весы:
 * мост Уитстона, ГОСТ 8.631-2013 (OIML R60), ГОСТ OIML R76-1-2011. */
const assert = require('node:assert/strict');
const { T, vals } = require('../src/core2.js');

const tool = id => T.find(t => t.id === id);
const row = (rows, label) => {
  const found = rows.find(r => r[0] === label);
  assert.ok(found, 'missing row: ' + label);
  return found;
};
const value = (rows, label) => row(rows, label)[1];
const near = (actual, expected, tol, message) => assert.ok(Math.abs(actual - expected) <= tol, `${message}: ${actual} != ${expected} ± ${tol}`);
const result = (id, input) => tool(id).fn(vals(tool(id), input || {}));

/* --------------------------- strain_gauge_bridge ------------------------- */
{
  const t = tool('strain_gauge_bridge');
  assert.ok(t, 'strain_gauge_bridge exists');
  assert.equal(t.s, 'kip');
  const quarter = result('strain_gauge_bridge', { mode: 'quarter', eps: 1000, GF: 2, R: 350, Uex: 5 });
  near(value(quarter, 'Относительное изменение сопротивления ΔR/R'), 0.2, 1e-12, 'ΔR/R');
  near(value(quarter, 'Приращение сопротивления ΔR'), 0.7, 1e-12, 'ΔR');
  near(value(quarter, 'Выход моста (линейная оценка)'), 0.5, 1e-12, 'linear quarter output');
  near(value(quarter, 'Выход моста (для выбранной схемы)'), 2 / 4.004, 1e-9, 'exact quarter output mV/V');
  near(value(quarter, 'Напряжение на выходе моста'), (2 / 4.004) * 5, 1e-9, 'quarter output mV');
  assert.match(String(value(quarter, 'Ограничение')), /температуры/);
  const half = result('strain_gauge_bridge', { mode: 'half', eps: 1000, GF: 2, R: 350, Uex: 5 });
  near(value(half, 'Напряжение на выходе моста'), 5, 1e-9, 'half bridge output');
  const full = result('strain_gauge_bridge', { mode: 'full', eps: 1000, GF: 2, R: 350, Uex: 5 });
  near(value(full, 'Напряжение на выходе моста'), 10, 1e-9, 'full bridge output');
  const compression = result('strain_gauge_bridge', { mode: 'quarter', eps: -1000, GF: 2, R: 350, Uex: 5 });
  near(value(compression, 'Напряжение на выходе моста'), -2.5025025, 1e-6, 'compressive strain output sign');
  assert.ok(result('strain_gauge_bridge', { mode: 'quarter', eps: 1000001 }).some(r => r[0] === 'Ошибка ввода'));
  assert.ok(result('strain_gauge_bridge', { mode: 'quarter', GF: 0 }).some(r => r[0] === 'Ошибка ввода'));
}

/* ----------------------------- load_cell_verify -------------------------- */
{
  const t = tool('load_cell_verify');
  assert.ok(t, 'load_cell_verify exists');
  const base = { cls: 'C', Emax: 1000, v: 1, vmin: 0.5, m: 500, pLC: 0.7, ratedOutput: 2, Uex: 10 };
  const rows = result('load_cell_verify', base);
  assert.equal(value(rows, 'Число поверочных интервалов n = Emax/v'), 1000);
  assert.equal(row(rows, 'Число поверочных интервалов n = Emax/v')[3], 'ok');
  assert.equal(value(rows, 'Допустимый диапазон n для класса'), '500…10000');
  near(value(rows, 'Предел допускаемой погрешности ±mpe (таблица 5)'), 0.35, 1e-12, 'mpe at 500v');
  near(value(rows, 'Выходной сигнал при нагрузке m (расчёт)'), 1, 1e-12, 'mV/V at load');
  near(value(rows, 'Напряжение на выходе при нагрузке m'), 10, 1e-12, 'mV at load');
  assert.equal(value(rows, 'Заключение'), 'Соответствует выбранному критерию');

  near(value(result('load_cell_verify', { ...base, m: 600 }), 'Предел допускаемой погрешности ±mpe (таблица 5)'), 0.7, 1e-12, 'mpe at 600v');
  near(value(result('load_cell_verify', { ...base, Emax: 3000, m: 2500 }), 'Предел допускаемой погрешности ±mpe (таблица 5)'), 1.05, 1e-12, 'mpe at 2500v');

  near(value(result('load_cell_verify', { ...base, cls: 'B', Emax: 100000, m: 6000 }), 'Предел допускаемой погрешности ±mpe (таблица 5)'), 0.7, 1e-12, 'class B mpe at 6000v');
  near(value(result('load_cell_verify', { ...base, cls: 'A', Emax: 300000, m: 250000 }), 'Предел допускаемой погрешности ±mpe (таблица 5)'), 1.05, 1e-12, 'class A third range mpe');
  const badClass = result('load_cell_verify', { ...base, cls: 'D', Emax: 1001, v: 1 });
  assert.equal(row(badClass, 'Число поверочных интервалов n = Emax/v')[3], 'bad');
  assert.equal(value(badClass, 'Заключение'), 'Не соответствует выбранному критерию');
  const badVmin = result('load_cell_verify', { ...base, vmin: 2 });
  assert.equal(row(badVmin, 'Проверка v ≥ vmin')[3], 'bad');
  assert.equal(value(badVmin, 'Заключение'), 'Не соответствует выбранному критерию');
  assert.ok(result('load_cell_verify', { ...base, pLC: 0.2 }).some(r => r[0] === 'Ошибка ввода'));
  assert.ok(result('load_cell_verify', { ...base, m: 1200 }).some(r => r[0] === 'Ошибка ввода'));
}

/* ---------------------------- weighing_scales_r76 ------------------------ */
{
  const t = tool('weighing_scales_r76');
  assert.ok(t, 'weighing_scales_r76 exists');
  const base = { cls: 'III', Max: 3000, e: 1, d: 1, m: 1000 };
  const rows = result('weighing_scales_r76', base);
  assert.equal(value(rows, 'Число поверочных интервалов n = Max/e'), 3000);
  assert.equal(value(rows, 'Допустимый диапазон n для класса'), '500…10000');
  assert.equal(value(rows, 'Минимальная нагрузка Min (нижний предел по таблице 3, с заменой e на d)'), 20);
  near(value(rows, 'Предел допускаемой погрешности ±mpe при первичной поверке'), 1, 1e-12, 'mpe at 1000e');
  near(value(rows, 'Предел допускаемой погрешности в эксплуатации (удвоенный)'), 2, 1e-12, 'operational mpe');
  assert.equal(value(rows, 'Заключение'), 'Соответствует выбранному критерию');

  near(value(result('weighing_scales_r76', { ...base, m: 400 }), 'Предел допускаемой погрешности ±mpe при первичной поверке'), 0.5, 1e-12, 'mpe at 400e');
  near(value(result('weighing_scales_r76', { ...base, m: 2500 }), 'Предел допускаемой погрешности ±mpe при первичной поверке'), 1.5, 1e-12, 'mpe at 2500e');
  const badN = result('weighing_scales_r76', { ...base, Max: 400, m: 300 });
  assert.equal(row(badN, 'Число поверочных интервалов n = Max/e')[3], 'bad');
  assert.equal(value(badN, 'Заключение'), 'Не соответствует выбранному критерию');
  const badE = result('weighing_scales_r76', { ...base, e: 1, d: 2 });
  assert.equal(row(badE, 'Проверка соотношения d и e (d ≤ e ≤ 10d)')[3], 'warn');
  assert.equal(value(badE, 'Заключение'), 'Не соответствует выбранному критерию');
  assert.ok(result('weighing_scales_r76', { ...base, e: 0.003 }).some(r => r[0] === 'Ошибка ввода'));
  assert.ok(result('weighing_scales_r76', { ...base, m: 4000 }).some(r => r[0] === 'Ошибка ввода'));

  /* 3.4.4: class I with d < 0.1 mg may have n < 50000; d < 1 mg -> e = 1 mg. */
  const classISmall = result('weighing_scales_r76', { cls: 'I', Max: 0.01, e: 0.000001, d: 0.00000005, m: 0.005 });
  assert.equal(value(classISmall, 'Число поверочных интервалов n = Max/e'), 10000);
  assert.equal(row(classISmall, 'Число поверочных интервалов n = Max/e')[3], 'ok');
  assert.equal(row(classISmall, 'Проверка соотношения d и e (d ≤ e ≤ 10d)')[3], 'ok');
  assert.equal(value(classISmall, 'Заключение'), 'Соответствует выбранному критерию');
}

/* --------------------------- load_cell_calibration ----------------------- */
{
  const t = tool('load_cell_calibration');
  assert.ok(t, 'load_cell_calibration exists');
  assert.equal(t.s, 'kip');
  const base = { wire: 'six', S: 2, Emax: 1000, R: 350, GF: 2, Rsh: 100000, Uex: 10, Rc: 1, Imax: 30 };
  const rows = result('load_cell_calibration', base);
  near(value(rows, 'Напряжение на мосту с учётом линии Uб'), 10, 1e-12, 'six-wire bridge voltage');
  near(value(rows, 'Ток питания моста'), 10000 / 350, 1e-9, 'bridge current mA');
  assert.equal(row(rows, 'Ток питания моста')[3], 'ok');
  near(value(rows, 'Выход моста от шунта (точная схема)'), 1000 * (350 / 100350) / (4 - 2 * (350 / 100350)), 1e-9, 'exact shunt output');
  near(value(rows, 'Эквивалентная масса от шунта'), 436.7357125, 1e-6, 'shunt equivalent load');
  assert.equal(value(rows, 'Заключение'), 'Соответствует выбранному критерию');

  const four = result('load_cell_calibration', { ...base, wire: 'four', Rc: 1 });
  near(value(four, 'Напряжение на мосту с учётом линии Uб'), 10 * 350 / 352, 1e-12, 'four-wire bridge voltage');
  assert.ok(value(four, 'Выход на индикаторе с учётом линии') < value(rows, 'Выход на индикаторе с учётом линии'), 'line drop reduces output');
  near(value(four, 'Напряжение на выходе моста при шунте'), (1000 * (350 / 100350) / (4 - 2 * (350 / 100350))) * (10 * 350 / 352), 1e-9, 'bridge output voltage with line drop');
  const highCurrent = result('load_cell_calibration', { ...base, Uex: 20, Imax: 20 });
  assert.equal(row(highCurrent, 'Ток питания моста')[3], 'bad');
  assert.equal(value(highCurrent, 'Заключение'), 'Не соответствует выбранному критерию');
  const overRange = result('load_cell_calibration', { ...base, Rsh: 1000 });
  assert.equal(value(overRange, 'Заключение'), 'Предварительный результат');
  assert.ok(result('load_cell_calibration', { ...base, S: 0 }).some(r => r[0] === 'Ошибка ввода'));
  assert.ok(result('load_cell_calibration', { ...base, Rsh: -1 }).some(r => r[0] === 'Ошибка ввода'));
  assert.ok(result('load_cell_calibration', { ...base, wire: 'bad' }).some(r => r[0] === 'Ошибка ввода'));
}

/* ----------------------------- load_cell_select -------------------------- */
{
  const t = tool('load_cell_select');
  assert.ok(t, 'load_cell_select exists');
  assert.equal(t.s, 'kip');
  const base = { scaleCls: 'III', Max: 3000, e: 1, d: 1, N: 4, R: 1, DL: 500, IZSR: 0, NUD: 0, T: 0, pLC: 0.7, candCls: 'C', Emax: 1000, nmax: 3000, vmin: 0.2, Emin: 0 };
  const rows = result('load_cell_select', base);
  near(value(rows, 'Поправочный коэффициент Q'), 3500 / 3000, 1e-12, 'Q factor');
  near(value(rows, 'Требуемая максимальная нагрузка на датчик Emax ≥ Q·Max·R/N'), 875, 1e-9, 'required Emax');
  assert.equal(value(rows, 'Ближайший стандартный ряд Emax'), 1000);
  assert.equal(value(rows, 'Предельно допустимый vmin = e·R/√N'), 0.5);
  assert.equal(value(rows, 'Заключение'), 'Соответствует выбранному критерию');

  const lowEmax = result('load_cell_select', { ...base, Emax: 750 });
  assert.equal(row(lowEmax, 'Проверка Emax датчика')[3], 'bad');
  assert.equal(value(lowEmax, 'Заключение'), 'Не соответствует выбранному критерию');
  const lowNmax = result('load_cell_select', { ...base, nmax: 2000 });
  assert.equal(row(lowNmax, 'Проверка nLC ≥ n')[3], 'bad');
  const highVmin = result('load_cell_select', { ...base, vmin: 0.6 });
  assert.equal(row(highVmin, 'Проверка vmin датчика')[3], 'bad');
  const highEmin = result('load_cell_select', { ...base, Emin: 130 });
  assert.equal(row(highEmin, 'Проверка Emin ≤ DL·R/N')[3], 'bad');
  const badClass = result('load_cell_select', { ...base, candCls: 'D' });
  assert.equal(row(badClass, 'Проверка класса датчика')[3], 'bad');
  const higherClass = result('load_cell_select', { ...base, candCls: 'A' });
  assert.equal(row(higherClass, 'Проверка класса датчика')[3], 'ok');
  const lever = result('load_cell_select', { ...base, R: 2 });
  near(value(lever, 'Требуемая максимальная нагрузка на датчик Emax ≥ Q·Max·R/N'), 1750, 1e-9, 'lever ratio');
  assert.ok(result('load_cell_select', { ...base, N: 0 }).some(r => r[0] === 'Ошибка ввода'));
  assert.ok(result('load_cell_select', { ...base, N: 2.5 }).some(r => r[0] === 'Ошибка ввода'));
  assert.ok(result('load_cell_select', { ...base, pLC: 0.2 }).some(r => r[0] === 'Ошибка ввода'));
  assert.ok(result('load_cell_select', { ...base, e: 0.003 }).some(r => r[0] === 'Ошибка ввода'));
}

/* -------------------------- scale_verification_check --------------------- */
{
  const t = tool('scale_verification_check');
  assert.ok(t, 'scale_verification_check exists');
  assert.equal(t.s, 'kip');
  const base = { cls: 'III', Max: 3000, e: 1, d: 1, m: 1000, L: 1000, I: 1000, kind: 'initial' };
  const rows = result('scale_verification_check', base);
  near(value(rows, 'Погрешность показания E = I − L'), 0, 1e-12, 'zero error');
  near(value(rows, 'Предел допускаемой погрешности ±MPE'), 1, 1e-12, 'mpe at 1000e');
  assert.equal(row(rows, 'Проверка |E| ≤ MPE')[3], 'ok');
  assert.equal(value(rows, 'Заключение'), 'Соответствует выбранному критерию');

  near(value(result('scale_verification_check', { ...base, m: 400, L: 400, I: 400 }), 'Предел допускаемой погрешности ±MPE'), 0.5, 1e-12, 'mpe at 400e');
  near(value(result('scale_verification_check', { ...base, m: 2500, L: 2500, I: 2500 }), 'Предел допускаемой погрешности ±MPE'), 1.5, 1e-12, 'mpe at 2500e');
  near(value(result('scale_verification_check', { ...base, kind: 'operation' }), 'Предел допускаемой погрешности ±MPE'), 2, 1e-12, 'operating mpe doubled');
  const badError = result('scale_verification_check', { ...base, I: 1002 });
  assert.equal(row(badError, 'Проверка |E| ≤ MPE')[3], 'bad');
  assert.equal(value(badError, 'Заключение'), 'Не соответствует выбранному критерию');
  const repeatPass = result('scale_verification_check', { ...base, Imin: 999.5, Imax: 1000.5 });
  assert.equal(row(repeatPass, 'Проверка повторяемости Rповт ≤ MPE')[3], 'ok');
  const repeatFail = result('scale_verification_check', { ...base, Imin: 999, Imax: 1001.1 });
  assert.equal(row(repeatFail, 'Проверка повторяемости Rповт ≤ MPE')[3], 'bad');
  assert.equal(value(repeatFail, 'Заключение'), 'Не соответствует выбранному критерию');
  const noRepeat = result('scale_verification_check', base);
  assert.ok(!noRepeat.some(r => r[0] === 'Размах повторных показаний Imax − Imin'), 'optional repeatability is skipped when blank');
  assert.ok(result('scale_verification_check', { ...base, Imin: 999.5 }).some(r => r[0] === 'Ошибка ввода'), 'one repeat field alone is rejected');
  assert.ok(result('scale_verification_check', { ...base, Imin: 1001, Imax: 1000 }).some(r => r[0] === 'Ошибка ввода'));
  assert.ok(result('scale_verification_check', { ...base, m: 4000 }).some(r => r[0] === 'Ошибка ввода'));
}

/* ----------------------------- hook_load_indicator ----------------------- */
{
  const t = tool('hook_load_indicator');
  assert.ok(t, 'hook_load_indicator exists');
  assert.equal(t.s, 'kip');
  const base = { mode: 'forward', m: 50000, n: 10, eta: 0.96, sensor: 'dead', Td: 40, Wmax: 1000 };
  const rows = result('hook_load_indicator', base);
  near(value(rows, 'Вес груза на крюке W'), 490.3325, 1e-4, 'hook load');
  near(value(rows, 'Вес на крюке'), 50, 1e-9, 'tonnes-force');
  const sum = (1 - Math.pow(0.96, 10)) / 0.04;
  near(value(rows, 'Суммарный коэффициент струн SΣ = Ση^k'), sum, 1e-9, 'sum factor');
  near(value(rows, 'Натяжение ходовой (быстрой) струны T_fast'), 490.3325 / sum, 1e-3, 'fast line');
  near(value(rows, 'Натяжение неподвижной струны / deadline anchor T_dead'), 490.3325 / sum * Math.pow(0.96, 9), 1e-3, 'dead line');
  near(value(rows, 'Показание индикатора (расчётное)'), 490.3325 / sum * Math.pow(0.96, 9), 1e-3, 'indicator on dead line');
  assert.equal(value(rows, 'Заключение'), 'Предварительный результат');

  const fast = result('hook_load_indicator', { ...base, sensor: 'fast' });
  near(value(fast, 'Показание индикатора (расчётное)'), 490.3325 / sum, 1e-3, 'indicator on fast line');
  const inverse = result('hook_load_indicator', { mode: 'inverse', m: 0, n: 10, eta: 0.96, sensor: 'dead', Td: 40, Wmax: 1000 });
  near(value(inverse, 'Вес груза на крюке W'), 483.9724, 0.01, 'inverse hook load');
  near(value(inverse, 'Натяжение неподвижной струны / deadline anchor T_dead'), 40, 1e-6, 'inverse returns reading');
  const inverseFast = result('hook_load_indicator', { mode: 'inverse', m: 0, n: 10, eta: 0.96, sensor: 'fast', Td: 60, Wmax: 1000 });
  near(value(inverseFast, 'Натяжение ходовой (быстрой) струны T_fast'), 60, 1e-6, 'inverse fast returns reading');
  const ideal = result('hook_load_indicator', { mode: 'forward', m: 10000, n: 10, eta: 1, sensor: 'dead', Td: 0, Wmax: 200 });
  near(value(ideal, 'Натяжение ходовой (быстрой) струны T_fast'), 9.80665, 1e-6, 'ideal block fast line');
  near(value(ideal, 'Натяжение неподвижной струны / deadline anchor T_dead'), 9.80665, 1e-6, 'ideal block dead line');
  const overload = result('hook_load_indicator', { ...base, m: 200000, Wmax: 1000 });
  assert.equal(row(overload, 'Проверка допустимой нагрузки')[3], 'bad');
  assert.equal(value(overload, 'Заключение'), 'Не соответствует выбранному критерию');
  assert.ok(result('hook_load_indicator', { ...base, n: 0 }).some(r => r[0] === 'Ошибка ввода'));
  assert.ok(result('hook_load_indicator', { ...base, n: 2.5 }).some(r => r[0] === 'Ошибка ввода'));
  assert.ok(result('hook_load_indicator', { ...base, eta: 1.1 }).some(r => r[0] === 'Ошибка ввода'));
}

/* METHOD_SOURCES registration, method rows and reference article for the weighing set. */
{
  const fs = require('node:fs');
  const path = require('node:path');
  const sources = fs.readFileSync(path.join(__dirname, '..', 'docs', 'METHOD_SOURCES.md'), 'utf8');
  for (const id of ['strain_gauge_bridge', 'load_cell_verify', 'weighing_scales_r76', 'load_cell_calibration', 'load_cell_select', 'scale_verification_check', 'hook_load_indicator']) {
    const t = tool(id);
    assert.ok(t.m && t.m.formula && t.m.basis && t.m.domain, id + ' declares method sections');
    if (Array.isArray(t.m.sources)) for (const src of t.m.sources) assert.ok(sources.includes('`' + src + '`'), id + ': ' + src + ' is registered');
    const rows = t.fn(vals(t));
    const expected = ['Методика', 'Нормативная основа', 'Область применимости', 'Заключение'];
    if (Array.isArray(t.m.sources) && t.m.sources.length) expected.push('Источники');
    for (const label of expected) assert.ok(rows.some(r => r[0] === label), id + ' shows ' + label);
  }
  const refDir = path.join(__dirname, '..', 'src');
  const article = fs.readFileSync(path.join(refDir, 'ref_weighing.js'), 'utf8');
  const hub = fs.readFileSync(path.join(refDir, 'ref-hub.js'), 'utf8');
  const html = fs.readFileSync(path.join(refDir, 'index.html'), 'utf8');
  for (const text of ['мост Уитстона', '4- и 6-проводное подключение', 'Шунтовая калибровка', 'ГОСТ 8.631-2013', 'ГОСТ OIML R 76-1-2011', 'ГОСТ 8.453-82', 'Талевая система', 'ЭМС и взрывозащита', 'deadline anchor', 'ГОСТ 30804.6.2-2013', 'ГОСТ 31610.0-2014']) assert.ok(article.includes(text), 'weighing reference: ' + text);
  assert.ok(!/https?:\/\//.test(article), 'weighing reference is offline');
  assert.ok(hub.includes("weighing: {") && hub.includes("'hook_load_indicator'") && hub.includes("'load_cell_calibration'"), 'hub registers the weighing reference and tools');
  assert.ok(html.includes('<script src="ref_weighing.js" defer></script>'), 'page loads ref_weighing.js');
  const svg = require('../src/ref-svg.js').forRef('weighing');
  assert.ok(svg.includes('Мост Уитстона') && svg.includes('deadline anchor') && !/https?:\/\//.test(svg), 'reference figure is present and offline');
}

console.log('Тензодатчики и весы: мост Уитстона, ГОСТ 8.631-2013, ГОСТ OIML R 76-1-2011 — PASS');
