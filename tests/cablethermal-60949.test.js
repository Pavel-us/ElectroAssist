'use strict';
const assert = require('node:assert/strict');
const { T, vals } = require('../src/core2.js');

const tool = T.find(t => t.id === 'cablethermal');
assert.ok(tool, 'cablethermal exists');
const row = (rows, label) => rows.find(r => r[0] === label);

{
  const rows = tool.fn(vals(tool));
  const check = row(rows, 'Проверка термической стойкости');
  assert.equal(check[3], 'bad', 'default adiabatic case fails: 5 M A²s > 3.3856 M A²s');
  assert.equal(row(rows, 'Коэффициент неадиабатичности ε (ГОСТ Р МЭК 60949-2009)')[1], 1);
}

{
  const rows = tool.fn(vals(tool, { epsilon: 1.3 }));
  const check = row(rows, 'Проверка термической стойкости');
  assert.equal(check[3], 'ok', 'non-adiabatic factor ε = 1.3 permits the same I²t under GOST R IEC 60949-2009');
  assert.ok(row(rows, 'Допустимый ток Iк с учётом ε')[1] > row(rows, 'Допустимый ток Iк по K·S/√t')[1]);
  assert.match(tool.th, /ГОСТ Р МЭК 60949-2009/);
}

{
  const rows = tool.fn(vals(tool, { epsilon: 0.9 }));
  assert.equal(rows[0][0], 'Ошибка ввода', 'ε below 1 is rejected');
}

console.log('Термическая стойкость кабеля: адиабатический и неадиабатический режимы ГОСТ Р МЭК 60949-2009 — PASS');
