'use strict';
const assert = require('node:assert/strict');
const { T, vals } = require('../src/core2.js');

const tool = T.find(t => t.id === 'opt_att');
assert.ok(tool, 'opt_att exists');
const row = (rows, label) => rows.find(r => r[0] === label);
const value = (rows, label) => {
  const r = row(rows, label);
  assert.ok(r, 'row exists: ' + label);
  return r[1];
};
const status = (rows, label) => {
  const r = row(rows, label);
  assert.ok(r, 'row exists: ' + label);
  return r[3];
};

{
  const rows = tool.fn(vals(tool));
  assert.equal(value(rows, 'Затухание линии'), 11.5, 'default: 0,5 dB/km × 20 km + 2 × 0,75 dB');
  assert.equal(value(rows, 'С запасом P'), 14.5, 'default reserve is shown separately');
  assert.equal(value(rows, 'Нормативный предел вносимых потерь'), 11.5, 'backbone limit follows GOST R 53245 formula');
  assert.equal(status(rows, 'Проверка вносимых потерь по ГОСТ Р 53245-2008'), 'ok');
}

{
  const rows = tool.fn(vals(tool, { a: 0.7 }));
  assert.equal(value(rows, 'Затухание линии'), 15.5, 'higher actual cable attenuation increases insertion loss');
  assert.equal(status(rows, 'Проверка вносимых потерь по ГОСТ Р 53245-2008'), 'bad');
}

{
  const rows = tool.fn(vals(tool, { fiber: 'mm-850', a: 3, L: 1, connectors: 1, splices: 2 }));
  assert.equal(value(rows, 'Затухание линии'), 4.35, 'multimode cable + connector pair + two splices');
  assert.equal(value(rows, 'Нормативный предел вносимых потерь'), 4.85, 'multimode normative coefficient 3,5 dB/km');
  assert.equal(status(rows, 'Проверка вносимых потерь по ГОСТ Р 53245-2008'), 'ok');
}

{
  const rows = tool.fn(vals(tool, { subsystem: 'horizontal', fiber: 'sm-outdoor', a: 0.5, L: 0.09, connectors: 1 }));
  assert.equal(value(rows, 'Нормативный предел вносимых потерь'), 2.0, 'horizontal subsystem limit');
  assert.equal(value(rows, 'Затухание линии'), 0.795);
  assert.equal(status(rows, 'Проверка вносимых потерь по ГОСТ Р 53245-2008'), 'ok');
  const cp = tool.fn(vals(tool, { subsystem: 'horizontal-cp', fiber: 'sm-outdoor', a: 0.5, L: 0.09, connectors: 1 }));
  assert.equal(value(cp, 'Нормативный предел вносимых потерь'), 2.75, 'horizontal with consolidation point limit');
}

{
  const rows = tool.fn(vals(tool, { a: 0 }));
  assert.equal(rows[0][0], 'Ошибка ввода');
}

console.log('ВОЛС: вносимые потери, нормативные коэффициенты и пределы ГОСТ Р 53245-2008 — PASS');
