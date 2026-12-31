'use strict';
/* Гигиена нормативных таблиц: один канонический ID на таблицу, нет пустых
 * заглушек и пересечений между основным и дополнительным фасадами; citations
 * указывают на канонический слой. */
const assert = require('node:assert/strict');
const path = require('node:path');
const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'src');
const store = new Map();
global.localStorage = { getItem: k => store.has(k) ? store.get(k) : null, setItem: () => {}, removeItem: () => {} };
global.window = global;
require(path.join(SRC, 'normative-tables.js'));
require(path.join(SRC, 'normative-standards.js'));
require(path.join(SRC, 'normative-extra-data.js'));
const CIT = require(path.join(SRC, 'normative-citations.js'));
const main = global.EANormativeTables.tables;
const extra = global.EAExtraTablesData.tables;
const standards = global.EANormativeStandards;
const mainIds = Object.keys(main).sort();
const extraIds = Object.keys(extra).sort();
assert.equal(mainIds.length, 72, 'основной реестр содержит 72 числовые таблицы');
assert.equal(extraIds.length, 37, 'extra-фасад содержит 37 таблиц стандартов вне legacy-слоя');
assert.equal(Object.keys(main).filter(id => Object.prototype.hasOwnProperty.call(extra, id)).length, 0, 'ID таблиц не пересекаются между фасадами');
const numericCount = table => {
  if (!table) return 0;
  if (Array.isArray(table.rows)) return table.rows.length;
  if (table.rows && typeof table.rows === 'object') return Object.keys(table.rows).length;
  if (Array.isArray(table.points)) return table.points.length;
  if (table.factors && typeof table.factors === 'object') return Object.keys(table.factors).length;
  return 0;
};
for (const [id, table] of Object.entries(Object.assign({}, main, extra))) {
  assert.ok(numericCount(table) > 0, id + ': нет пустых числовых таблиц');
  assert.notEqual(table.status, 'reference_only', id + ': справочные заглушки не входят в числовой реестр');
}
assert.equal(standards.standards['pue-7'].tablesData['PUE-1.3.1'].title.includes('кратковременная перегрузка'), true, 'PUE-1.3.1 — таблица кратковременной перегрузки');
assert.equal(standards.standards['pue-7'].tablesData['PUE-1.3.4'].rows.find(row => String(row[0]) === '2.5')[1], 30, 'PUE-1.3.4 канонизирована в основном реестре');
assert.ok(standards.tableIndex['PUE-1.3.31'] === 'pue-7' && standards.tableIndex['PUE-1.3.30-round'] === 'pue-7', 'шины ПУЭ перенесены в основной реестр');
assert.equal(Object.keys(standards.standards['pue-7'].extraTablesData).length, 0, 'в pue-7 не осталось extra-дублей');
assert.equal(Object.keys(standards.extraTableIndex).some(id => /^PUE-/.test(id)), false, 'в extra-индексе нет ПУЭ-таблиц');
assert.equal(CIT.tableByAlias('pue', 'overloadShort').rows.find(row => String(row[0]) === '0.6')[1], 1.35, 'citations overloadShort читает каноническую таблицу');
assert.equal(CIT.tableByAlias('pue', 'soilResistivity').rows[0][1], 1.05, 'citations soilResistivity читает каноническую таблицу');
assert.equal(CIT.tableByAlias('pue', 'groundGrouping').rows.length, 3, 'citations groundGrouping читает каноническую таблицу');
assert.deepEqual(CIT.tableByAlias('pue', 'roundBars').rows.find(row => String(row[0]) === '6').slice(1), [155, 155, 120, 120], 'круглые шины доступны по citation alias');
assert.equal(main['IEC-C.52.2'].rows.find(row => row[0] === 'Медь: 10 мм²')[1], 63, 'Annex C.52.2 перенесена из IEC 60364-5-52:2009');
assert.equal(main['IEC-G.52.1'].rows[1][1], 6, 'Annex G.52.1 перенесена из IEC 60364-5-52:2009');
assert.equal(main['IEC-60947-7-1-T1'].rows.length, 22, 'таблица 1 IEC 60947-7-1 перенесена');
assert.equal(main['IEC-60947-7-1-T4'].rows.find(row => row[0] === 300)[1], 520, 'таблица 4 IEC 60947-7-1 перенесена');
console.log('Гигиена нормативных таблиц: 72 канонические таблицы, 0 пересечений и пустых заглушек — PASS');
