'use strict';
/* Публичная сборка: реестр нормативных привязок и числовые таблицы согласованы,
 * а полные тексты нормативов и их читалки в репозиторий не входят. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'src');
const registry = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/normative/registry.json'), 'utf8'));
const tables = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/normative/tables.json'), 'utf8'));

// 1. Схемы, генератор и единый реестр.
execFileSync(process.execPath, [path.join(ROOT, 'scripts/normative/build.js'), '--check'], { stdio: 'pipe' });
for (const rel of ['data/normative/schema.json', 'data/normative/tables.schema.json', 'src/normative-registry.js', 'src/normative-tables.js']) {
  assert.ok(fs.existsSync(path.join(ROOT, rel)), rel + ' существует');
}
assert.ok(!/https?:\/\//.test(fs.readFileSync(path.join(SRC, 'normative-registry.js'), 'utf8')));
assert.ok(!/https?:\/\//.test(fs.readFileSync(path.join(SRC, 'normative-tables.js'), 'utf8')));
assert.ok(registry && Array.isArray(registry.tools) === false && registry.tools && Object.keys(registry.tools).length > 0, 'реестр содержит привязки инструментов');

// 2. Полные корпуса нормативов отсутствуют; числовые таблицы остаются в data/normative.
for (const dir of ['data/pue', 'data/pteep', 'data/standards']) {
  assert.ok(!fs.existsSync(path.join(ROOT, dir)), 'публичная ветка не содержит корпус ' + dir);
}
for (const prefix of ['pue-data-', 'pteep-data-', 'standards-data-']) {
  assert.deepEqual(fs.readdirSync(SRC).filter(name => name.startsWith(prefix)), [], 'нет сгенерированных текстов ' + prefix);
}
for (const file of ['pue-reader.js', 'pteep-reader.js', 'standards-reader.js', 'pue-index.js', 'pteep-index.js', 'standards-index.js', 'pue-search-index.js', 'pteep-search-index.js', 'standards-search-index.js']) {
  assert.ok(!fs.existsSync(path.join(SRC, file)), 'публичная ветка не содержит ' + file);
}

// 3. Числовые таблицы вынесены из кода в data/normative/tables.json.
const linksSource = fs.readFileSync(path.join(SRC, 'normative-links.js'), 'utf8');
assert.ok(!/const TABLES=\{\s*'PUE-/.test(linksSource), 'normative-links.js не содержит встроенную копию таблиц');
assert.ok(Object.keys(tables.tables).length >= 39, 'tables.json содержит числовые таблицы');
assert.ok(!/data-pue-chapter|data-pue-tool|rb-pue-table-link/.test(linksSource), 'нет кнопок открытия удалённой читалки ПУЭ');

console.log('Единый нормативный реестр: схемы, генерация и числовые таблицы согласованы; полных текстов нет — PASS');
