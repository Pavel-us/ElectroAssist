'use strict';
/* The class C instruments named in clause 6.1 of the specification.
 *
 * Two of the five instruments of clause 6.1 were reviewed in this cycle:
 *   kty84 — the characteristic resistance–temperature, the range, the
 *   measuring current, the self-heating, the tables and the approximation;
 *   resistance_temperature_correction — the linear correction of the
 *   resistance with the temperature coefficient.
 *
 * The check covers the method, the sources, the conclusion and the field set
 * of the mode (clauses 4.1, 4.3, 9 and 10).
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const { T, vals, fieldActive } = require('../src/core2.js');
const methods = require('../src/calculation-method.js');

const tool = id => T.find(t => t.id === id);
const rows = (id, input) => tool(id).fn(vals(tool(id), input || {}));
const rowOf = (list, label) => list.find(r => r[0] === label);
const rowValue = (list, label) => {
  const row = rowOf(list, label);
  return row ? row[1] : undefined;
};
const rowStatus = (list, label) => {
  const row = rowOf(list, label);
  return row ? row[3] : undefined;
};
const conclusion = list => {
  const row = rowOf(list, 'Заключение');
  assert.ok(row, 'the result contains a conclusion');
  return row[1];
};
const close = (actual, expected, tolerance, message) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, message + ': ' + actual + ' != ' + expected);

const sourceRegistry = fs.readFileSync(path.join(ROOT, 'docs/NORMATIVE_SOURCES_R106.md'), 'utf8');
const allowed = new Set(Object.values(methods.CONCLUSION));

/* --------------------------------------- 1. kty84: the sensor model ------ */

{
  const current = tool('kty84');
  assert.ok(current.m, 'kty84 declares its method');
  for (const part of ['formula', 'basis', 'domain']){
    assert.ok(current.m[part] && String(current.m[part]).trim(), 'kty84 declares the method ' + part);
  }
  assert.ok(current.m.sources.length >= 2, 'kty84 declares at least two sources');
  for (const source of current.m.sources){
    assert.ok(sourceRegistry.includes(source), 'the source ' + source + ' is registered');
  }
  /* The table of the typical characteristic: 603 Ом at 25 °C, 1000 Ом at 100 °C. */
  const table = rows('kty84', { mod: 'table', m: 'rt', R: 603 });
  close(rowValue(table, 'Температура'), 25, 1e-9, 'the temperature of the table');
  const at100 = rows('kty84', { mod: 'table', m: 'rt', R: 1000 });
  close(rowValue(at100, 'Температура'), 100, 1e-9, 'the temperature of the table');
  assert.equal(conclusion(table), methods.CONCLUSION.ok);
  /* The reverse direction: the resistance of the sensor at the temperature. */
  const reverse = rows('kty84', { mod: 'table', m: 'tr', T: 100 });
  close(rowValue(reverse, 'Сопротивление датчика (тип.)'), 1000, 1e-9, 'the resistance of the table');
  /* The two-wire line is subtracted from the measured resistance. */
  const withLine = rows('kty84', { mod: 'table', m: 'rt', R: 1001, Rl: 1 });
  close(rowValue(withLine, 'Температура'), 100, 1e-9, 'the line resistance is subtracted');
  assert.ok(rowOf(withLine, 'Ошибка, если линию не учесть'), 'the error of the neglected line is reported');
  /* The quadratic approximation: R(t) = R25·(1 + α·Δt + β·Δt²). */
  const quad = rows('kty84', { mod: 'quad', m: 'tr', T: 100 });
  const expected = 603 * (1 + 0.00788 * 75 + 0.00001937 * 75 * 75);
  close(rowValue(quad, 'Сопротивление датчика (тип.)'), expected, 1e-6, 'the quadratic approximation');
  assert.equal(conclusion(quad), methods.CONCLUSION.preliminary, 'the approximation is a preliminary result');
  /* The deviation of the approximation from the table is reported. */
  assert.ok(rowOf(quad, 'Отклонение формулы от таблицы'), 'the deviation from the table is reported');
}
/* The measuring current, the self-heating and the tolerances are stated. */
{
  const result = rows('kty84', { mod: 'table', m: 'rt', R: 603 });
  assert.match(String(rowValue(result, 'Примечание')), /2 мА/, 'the measuring current is stated');
  assert.match(String(rowValue(result, 'Примечание')), /самонагрев/, 'the self-heating is named as not modelled');
  assert.ok(rowOf(result, 'Допуск сопротивления по таблице'), 'the tolerance of the table is reported');
  assert.ok(rowOf(result, 'Предел температуры по таблице'), 'the temperature limit of the table is reported');
}
/* A resistance outside the table range is a failure, not a value. */
{
  const result = rows('kty84', { mod: 'table', m: 'rt', R: 3000 });
  assert.equal(conclusion(result), methods.CONCLUSION.fail);
  assert.ok(result.some(r => r[0] === 'Внимание'), 'the out-of-range value is reported');
}
/* The field set depends on the model and on the direction (clauses 4.1, 4.3). */
{
  const current = tool('kty84');
  for (const key of ['R25', 'a', 'b']){
    assert.equal(current.show[key].field, 'mod', key + ' belongs to the quadratic model');
    assert.equal(current.show[key].equals, 'quad');
  }
  assert.equal(current.show.R.field, 'm', 'the measured resistance belongs to the direction R → t');
  assert.equal(current.show.R.equals, 'rt');
  assert.equal(current.show.T.field, 'm', 'the temperature belongs to the direction t → R');
  assert.equal(current.show.T.equals, 'tr');
  /* The hidden fields have no influence and do not block the calculation. */
  const table = rows('kty84', { mod: 'table', m: 'rt', R: 1000, R25: NaN, a: NaN, b: NaN });
  assert.ok(!table.some(r => r[3] === 'bad'), 'the hidden formula parameters do not block the calculation');
  close(rowValue(table, 'Температура'), 100, 1e-9, 'the hidden formula parameters do not change the result');
  const reverse = rows('kty84', { mod: 'table', m: 'tr', T: 100, R: NaN });
  assert.ok(!reverse.some(r => r[3] === 'bad'), 'the hidden measured resistance does not block the calculation');
  /* The interface applies the declarative rule instead of a special case. */
  const ui = fs.readFileSync(path.join(ROOT, 'src', 'ui.js'), 'utf8');
  assert.ok(!/t\.id==='kty84'\?t\.v\.mod/.test(ui), 'the special case of the interface is removed');
}

/* ------------------------ 2. resistance_temperature_correction --------- */

{
  const current = tool('resistance_temperature_correction');
  assert.ok(current.m, 'the tool declares its method');
  assert.ok(current.m.sources.length >= 2, 'the tool declares at least two sources');
  for (const source of current.m.sources){
    assert.ok(sourceRegistry.includes(source), 'the source ' + source + ' is registered');
  }
  /* Without the origin of the coefficient the calculation is not performed. */
  const without = rows('resistance_temperature_correction', {});
  assert.equal(conclusion(without), methods.CONCLUSION.missing);
  assert.ok(without.some(r => r[0] === 'Не хватает происхождения данных'), 'the missing origin is reported');
  /* The linear model: R(T) = R(Tref)·[1 + α·(T − Tref)]. */
  const withData = rows('resistance_temperature_correction', { material: 'Медь', source: 'Паспорт производителя', R: 100, T: 50, Tref: 20, tcr: 3900, tcrUnit: 'ppm/°C' });
  close(rowValue(withData, 'Температурный коэффициент α'), 0.0039, 1e-12, 'the temperature coefficient');
  /* The direction "to the reference temperature": R(Tref) = R(T) / [1 + α·(T − Tref)]. */
  close(rowValue(withData, 'Сопротивление при целевой температуре'), 100 / (1 + 0.0039 * 30), 1e-9, 'the corrected resistance');
  close(rowValue(withData, 'Относительное изменение сопротивления'), (100 / (1 + 0.0039 * 30) - 100) / 100 * 100, 1e-9, 'the relative change');
  assert.equal(conclusion(withData), methods.CONCLUSION.ok);
  /* A preliminary coefficient is marked as preliminary. */
  const preliminary = rows('resistance_temperature_correction', { material: 'Медь', source: 'Справочник', R: 100, T: 50, Tref: 20, tcr: 3900, sourceStatus: 'preliminary' });
  assert.equal(conclusion(preliminary), methods.CONCLUSION.preliminary);
  assert.ok(preliminary.some(r => r[0] === 'Достоверность коэффициента'), 'the reliability of the coefficient is reported');
  /* The direction of the correction changes the result. */
  const toReference = rows('resistance_temperature_correction', { material: 'Медь', source: 'Паспорт производителя', mode: 'to_reference', R: 100, T: 50, Tref: 20, tcr: 3900 });
  const toMeasured = rows('resistance_temperature_correction', { material: 'Медь', source: 'Паспорт производителя', mode: 'reference_to_measured', R: 100, T: 50, Tref: 20, tcr: 3900 });
  close(rowValue(toMeasured, 'Сопротивление при целевой температуре'), 100 * (1 + 0.0039 * 30), 1e-9, 'the resistance brought to the measured temperature');
  assert.notEqual(rowValue(toReference, 'Сопротивление при целевой температуре'), rowValue(toMeasured, 'Сопротивление при целевой температуре'), 'the direction of the correction is applied');
}

console.log('ТЗ класс C (п. 6.1): kty84 и температурная коррекция сопротивления — PASS');
