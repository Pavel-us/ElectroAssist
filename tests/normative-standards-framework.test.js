'use strict';
/* Этап 1: каркас модульных нормативов. Схемы, профили, манифесты стандартов
 * и автосборка согласованы; совместимый фасад старых таблиц не изменился. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'src');
const DATA = path.join(ROOT, 'data', 'normative');

execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'normative', 'build.js'), '--check'], { stdio: 'pipe' });

for (const rel of [
  'schema/profile.schema.json',
  'schema/standard.schema.json',
  'schema/table.schema.json',
  'schema/template.schema.json',
  'schema/rule.schema.json',
  'profiles/pue.json',
  'profiles/iec.json',
  'standards/pue-7/standard.json',
  'standards/iec-60364-5-52/standard.json'
]) {
  assert.ok(fs.existsSync(path.join(DATA, rel)), rel + ' существует');
  JSON.parse(fs.readFileSync(path.join(DATA, rel), 'utf8'));
}
assert.ok(fs.existsSync(path.join(SRC, 'normative-standards.js')), 'сгенерированный модуль стандартов существует');
assert.ok(!/https?:\/\//.test(fs.readFileSync(path.join(SRC, 'normative-standards.js'), 'utf8')), 'в сгенерированных стандартах нет внешних URL');

const standardSchema = JSON.parse(fs.readFileSync(path.join(DATA, 'schema', 'standard.schema.json'), 'utf8'));
assert.ok(standardSchema.required.includes('profile') && standardSchema.required.includes('tables'), 'манифест стандарта требует профиль и список таблиц');
const tableSchema = JSON.parse(fs.readFileSync(path.join(DATA, 'schema', 'table.schema.json'), 'utf8'));
assert.ok(tableSchema.properties.status && tableSchema.properties.sourceKey && tableSchema.properties.revision, 'контракт таблицы поддерживает статус, источник и редакцию');

require(path.join(SRC, 'normative-tables.js'));
require(path.join(SRC, 'normative-standards.js'));
const legacy = JSON.parse(fs.readFileSync(path.join(DATA, 'tables.json'), 'utf8'));
assert.deepEqual(global.EANormativeTables.tables, legacy.tables, 'совместимый фасад EANormativeTables.tables совпадает с tables.json');
const mod = global.EANormativeStandards;
assert.ok(mod && mod.schemaVersion === 1, 'EANormativeStandards загружается');
assert.deepEqual(Object.keys(mod.profiles).sort(), ['iec', 'pue'], 'профили обнаружены автосборкой');
assert.deepEqual(Object.keys(mod.standards).sort(), ['iec-60364-5-52', 'pue-7'], 'стандарты обнаружены автосборкой');
for (const standard of Object.values(mod.standards)) {
  assert.ok(mod.profiles[standard.profile], standard.id + ': профиль существует');
  assert.ok(standard.tablesData && typeof standard.tablesData === 'object', standard.id + ': таблицы представлены объектом');
}
assert.ok(mod.tableIndex && typeof mod.tableIndex === 'object', 'индекс таблиц сформирован');

console.log('Каркас модульных нормативов: схемы, профили, автосборка стандартов и совместимый фасад — PASS');
