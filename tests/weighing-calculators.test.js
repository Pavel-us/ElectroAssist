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

/* METHOD_SOURCES registration and method rows for all three tools. */
{
  const fs = require('node:fs');
  const path = require('node:path');
  const sources = fs.readFileSync(path.join(__dirname, '..', 'docs', 'METHOD_SOURCES.md'), 'utf8');
  for (const id of ['strain_gauge_bridge', 'load_cell_verify', 'weighing_scales_r76']) {
    const t = tool(id);
    assert.ok(t.m && t.m.formula && t.m.basis && t.m.domain, id + ' declares method sections');
    for (const s of t.m.sources) assert.ok(sources.includes('`' + s + '`'), id + ': ' + s + ' is registered');
    const rows = t.fn(vals(t));
    for (const label of ['Методика', 'Нормативная основа', 'Область применимости', 'Источники', 'Заключение']) {
      assert.ok(rows.some(r => r[0] === label), id + ' shows ' + label);
    }
  }
}

console.log('Тензодатчики и весы: мост Уитстона, ГОСТ 8.631-2013, ГОСТ OIML R 76-1-2011 — PASS');
