#!/usr/bin/env node
'use strict';
/* Аудит нормативных таблиц: где таблица объявлена, где используется, какие
 * ID пересекаются между основным и дополнительным фасадами, какие таблицы
 * являются справочными заглушками или не имеют числовых строк.
 *
 * Отчёт пишется в .local-reports/normative-usage-audit.{json,md}.
 * --strict возвращает ненулевой код при пересечении ID между фасадами. */
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'src');
const STANDARDS = path.join(ROOT, 'data', 'normative', 'standards');
const REPORTS = path.join(ROOT, '.local-reports');
const STRICT = process.argv.includes('--strict');

function readJson(file) { return JSON.parse(fs.readFileSync(file, 'utf8')); }

function loadGenerated(file, globalName) {
  const store = new Map();
  global.localStorage = { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
  global.window = global;
  require(path.join(SRC, file));
  return global[globalName] || {};
}

function rowCount(table) {
  if (!table) return 0;
  if (Array.isArray(table.rows)) return table.rows.length;
  if (table.rows && typeof table.rows === 'object') return Object.keys(table.rows).length;
  if (Array.isArray(table.points)) return table.points.length;
  if (table.factors && typeof table.factors === 'object') return Object.keys(table.factors).length;
  return 0;
}

function shape(table) {
  if (!table) return 'missing';
  if (Array.isArray(table.rows)) return 'rows-array';
  if (table.rows && typeof table.rows === 'object') return 'rows-object';
  if (Array.isArray(table.points)) return 'points';
  if (table.factors) return 'factors';
  return 'other';
}

function collectFiles(dir, ext, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) collectFiles(abs, ext, out);
    else if (entry.name.endsWith(ext)) out.push(abs);
  }
  return out;
}

function citations() {
  const result = [];
  for (const file of collectFiles(STANDARDS, '.json')) {
    const rel = path.relative(STANDARDS, file);
    if (!/rules[\\/]citations\.json$/.test(rel)) continue;
    const doc = readJson(file);
    const stdId = rel.split(path.sep)[0];
    for (const [alias, entry] of Object.entries((doc.rules && doc.rules.tables) || {})) {
      result.push({ standardId: stdId, alias, tableId: entry.tableId || null, number: entry.number != null ? String(entry.number) : null });
    }
  }
  return result.sort((a, b) => (a.standardId + a.alias).localeCompare(b.standardId + b.alias));
}

const main = loadGenerated('normative-tables.js', 'EANormativeTables').tables || {};
const extra = loadGenerated('normative-extra-data.js', 'EAExtraTablesData').tables || {};
const mainIds = Object.keys(main).sort();
const extraIds = Object.keys(extra).sort();
const mainSet = new Set(mainIds), extraSet = new Set(extraIds);
const collisions = mainIds.filter(id => extraSet.has(id)).map(id => ({
  id,
  main: { title: main[id].title || '', rows: rowCount(main[id]), shape: shape(main[id]), table: main[id].table || '' },
  extra: { title: extra[id].title || '', rows: rowCount(extra[id]), shape: shape(extra[id]), table: extra[id].table || '' },
  samePayload: JSON.stringify(main[id]) === JSON.stringify(extra[id])
}));

const sourceFiles = fs.readdirSync(SRC).filter(name => name.endsWith('.js') && !/^normative-(?:tables|standards|extra-data|registry)\.js$/.test(name));
const testFiles = fs.readdirSync(path.join(ROOT, 'tests')).filter(name => name.endsWith('.js'));
const sourceText = sourceFiles.map(name => fs.readFileSync(path.join(SRC, name), 'utf8')).join('\n');
const testText = testFiles.map(name => fs.readFileSync(path.join(ROOT, 'tests', name), 'utf8')).join('\n');
function refCount(text, id) {
  const escaped = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return (text.match(new RegExp('(?<![\\w.-])' + escaped + '(?![\\w.-])', 'g')) || []).length;
}
const citationList = citations();
const byId = Object.create(null);
for (const id of [...new Set([...mainIds, ...extraIds])].sort()) {
  const table = main[id] || extra[id];
  byId[id] = {
    facades: [mainSet.has(id) ? 'main' : null, extraSet.has(id) ? 'extra' : null].filter(Boolean),
    status: table.status || '',
    rows: rowCount(table),
    shape: shape(table),
    sourceRefs: refCount(sourceText, id),
    testRefs: refCount(testText, id),
    citations: citationList.filter(item => item.tableId === id).map(item => `${item.standardId}:${item.alias}`)
  };
}
const emptyMain = mainIds.filter(id => rowCount(main[id]) === 0);
const emptyExtra = extraIds.filter(id => rowCount(extra[id]) === 0);
const referenceOnly = mainIds.filter(id => main[id].status === 'reference_only');
const orphanCandidates = Object.entries(byId)
  .filter(([, info]) => info.sourceRefs === 0 && info.citations.length === 0)
  .map(([id]) => id);
const report = {
  schemaVersion: 1,
  generatedAt: new Date().toISOString(),
  counts: {
    mainTables: mainIds.length,
    extraTables: extraIds.length,
    collisions: collisions.length,
    mainEmpty: emptyMain.length,
    extraEmpty: emptyExtra.length,
    referenceOnly: referenceOnly.length,
    citationAliases: citationList.length,
    orphanCandidates: orphanCandidates.length
  },
  collisions,
  emptyMain,
  emptyExtra,
  referenceOnly,
  orphanCandidates,
  tables: byId
};
fs.mkdirSync(REPORTS, { recursive: true });
fs.writeFileSync(path.join(REPORTS, 'normative-usage-audit.json'), JSON.stringify(report, null, 2) + '\n');
const md = [
  '# Аудит использования нормативных таблиц', '',
  `Сгенерировано: ${report.generatedAt}`, '',
  `- Основной фасад: ${report.counts.mainTables} таблиц`,
  `- Дополнительный фасад: ${report.counts.extraTables} таблиц`,
  `- Пересечений ID между фасадами: ${report.counts.collisions}`,
  `- Пустых строк в основном фасаде: ${report.counts.mainEmpty}`,
  `- Пустых строк в дополнительном фасаде: ${report.counts.extraEmpty}`,
  `- Справочных заглушек reference_only: ${report.counts.referenceOnly}`,
  `- Ссылок citations: ${report.counts.citationAliases}`,
  `- Кандидатов без прямых ссылок в src и citations: ${report.counts.orphanCandidates}`, '',
  '## Пересечения ID', '',
  ...(collisions.length
    ? ['| ID | Основной слой | Доп. слой | Совпадает payload |', '|---|---|---|---|',
       ...collisions.map(c => `| ${c.id} | ${c.main.rows} строк, ${c.main.shape} | ${c.extra.rows} строк, ${c.extra.shape} | ${c.samePayload ? 'да' : 'нет'} |`)]
    : ['Пересечений нет.']), '',
  '## Пустые таблицы основного фасада', '',
  emptyMain.length ? emptyMain.map(id => `- ${id}: ${main[id].title || ''}`).join('\n') : 'Нет.', '',
  '## Пустые таблицы дополнительного фасада', '',
  emptyExtra.length ? emptyExtra.map(id => `- ${id}: ${extra[id].title || ''}`).join('\n') : 'Нет.', '',
  '## Кандидаты без прямых ссылок в src/citations', '',
  orphanCandidates.length ? orphanCandidates.map(id => `- ${id}: ${byId[id].status || '—'}, строк ${byId[id].rows}`).join('\n') : 'Нет.'
];
fs.writeFileSync(path.join(REPORTS, 'normative-usage-audit.md'), md.join('\n') + '\n');
console.log(`Normative usage audit: main ${mainIds.length}, extra ${extraIds.length}, collisions ${collisions.length}, empty ${emptyMain.length}/${emptyExtra.length}, reference_only ${referenceOnly.length}, citation aliases ${citationList.length}`);
if (STRICT && collisions.length) {
  console.error('normative-usage-audit: найдены пересечения ID между основным и дополнительным фасадами');
  process.exit(1);
}
