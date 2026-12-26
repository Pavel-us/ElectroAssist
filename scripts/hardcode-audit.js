#!/usr/bin/env node
'use strict';
/* Контроль хардкод-ссылок на нормативные таблицы вне нормативного/data-слоя.
 * Новые литералы вида 1.3.6 / 1.7.7 / B.52.16 в расчётных и UI-модулях
 * запрещены; существующие зафиксированы в baseline и постепенно выводятся. */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'src');
const BASELINE = path.join(ROOT, 'data', 'normative', 'hardcode-baseline.json');
const UPDATE = process.argv.includes('--update');

const EXCLUDED = [
  /^normative(?:-.*)?\.js$/,
  /^iec-reference(?:-view)?\.js$/,
  /^iec-ampacity-db\.js$/,
  /^iec-installation-catalog\.js$/,
  /^pue-normative-data\.js$/,
  /^cable-catalog-(?:data|index).*\.js$/,
  /-data\.js$/,
  /-db\.js$/
];
const REF_RE = /\b(?:1\.3\.\d+|1\.7\.\d+|B\.52\.\d+)\b/g;
const hash = (file, line) => crypto.createHash('sha256').update(file + '\0' + line.trim()).digest('hex').slice(0, 16);

function scan() {
  const entries = [];
  const details = new Map();
  for (const file of fs.readdirSync(SRC).filter(name => name.endsWith('.js')).sort()) {
    if (EXCLUDED.some(re => re.test(file))) continue;
    const lines = fs.readFileSync(path.join(SRC, file), 'utf8').split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      REF_RE.lastIndex = 0;
      if (!REF_RE.test(line)) continue;
      const key = file + ':' + hash(file, line);
      entries.push(key);
      details.set(key, `${file}:${i + 1}: ${line.trim().slice(0, 160)}`);
    }
  }
  return { entries: entries.sort(), details };
}

const current = scan();
if (UPDATE) {
  fs.writeFileSync(BASELINE, JSON.stringify({
    schemaVersion: 1,
    description: 'Временный baseline хардкод-ссылок вне нормативного/data-слоя. Уменьшать по мере перевода инструментов на нормативный резолвер.',
    entries: current.entries
  }, null, 2) + '\n');
  console.log('Hardcode audit: baseline updated (' + current.entries.length + ' entries)');
  process.exit(0);
}

if (!fs.existsSync(BASELINE)) {
  console.error('hardcode-audit: отсутствует data/normative/hardcode-baseline.json; выполните node scripts/hardcode-audit.js --update');
  process.exit(1);
}
const baseline = JSON.parse(fs.readFileSync(BASELINE, 'utf8'));
const allowed = new Map();
for (const key of baseline.entries || []) allowed.set(key, (allowed.get(key) || 0) + 1);
const added = [];
for (const key of current.entries) {
  if (allowed.get(key)) allowed.set(key, allowed.get(key) - 1);
  else added.push(current.details.get(key) || key);
}
if (added.length) {
  console.error('hardcode-audit: найдены новые хардкод-ссылки вне нормативного/data-слоя:');
  for (const line of added.slice(0, 30)) console.error('  ' + line);
  if (added.length > 30) console.error('  … ещё ' + (added.length - 30));
  process.exit(1);
}
const removed = [...allowed.values()].reduce((sum, count) => sum + count, 0);
console.log('Hardcode audit: PASS (' + current.entries.length + ' унаследованных ссылок, новых нет' + (removed ? ', baseline можно уменьшить на ' + removed : '') + ')');
