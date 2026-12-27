#!/usr/bin/env node
'use strict';
/* Числовой shadow-контроль нормативных слоёв.
 * Снимает 654 контрольных примера и числовые строки всех расчётных
 * инструментов в профилях ПУЭ/IEC; при переносе данных в стандарты
 * сравнение должно оставаться нулевым. */
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'src');
const BASELINE = path.join(ROOT, 'data', 'normative', 'shadow-baseline.json');
const UPDATE = process.argv.includes('--update');
const PROFILES = ['pue', 'iec'];

function loadApp() {
  const store = new Map();
  global.localStorage = {
    getItem: key => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, String(value)),
    removeItem: key => store.delete(key)
  };
  global.window = global;
  for (const file of [
    'iec-ampacity-db', 'iec-installation-catalog', 'pue-normative-data',
    'motor-data', 'iec-motor-data', 'normative-extra-data', 'normative-extra',
    'normative-links', 'iec-reference', 'iec-reference-view'
  ]) require(path.join(SRC, file + '.js'));
  require(path.join(SRC, 'core.js'));
  const core2 = require(path.join(SRC, 'core2.js'));
  require(path.join(SRC, 'normative.js'));
  return { core2, normative: global.EANormative };
}

function numericRows(rows) {
  const out = [];
  for (const row of Array.isArray(rows) ? rows : []) {
    if (!Array.isArray(row) || row.length < 2) continue;
    if (typeof row[1] === 'number' && Number.isFinite(row[1])) out.push([String(row[0] == null ? '' : row[0]), row[1]]);
  }
  return out;
}

function snapshot() {
  const { core2, normative } = loadApp();
  const examples = core2.runTests().map(item => [String(item[0]), item[1], !!item[3]]);
  const tools = core2.T.filter(tool => tool && tool.s !== 'faults').slice().sort((a, b) => String(a.id).localeCompare(String(b.id)));
  const profiles = {};
  for (const profile of PROFILES) {
    normative.save({
      profile, mode: 'database', revision: '', ampacityCsv: '', criteriaCsv: '',
      maxVoltageDrop: '', tripMultiplier: '', region: '', notes: ''
    });
    const byTool = {};
    for (const tool of tools) {
      try {
        byTool[String(tool.id)] = numericRows(tool.fn(core2.vals(tool, {})));
      } catch (error) {
        byTool[String(tool.id)] = [['__error__', String(error && error.message ? error.message : error)]];
      }
    }
    profiles[profile] = byTool;
  }
  return { schemaVersion: 1, examples, profiles };
}

/* Числа сравниваются с относительным допуском 1e-9: V8 в Node 20 и 24 может
 * давать различие в последнем бите на трансцендентных/дробных цепочках.
 * Реальные числовые регрессии на несколько порядков больше этого допуска. */
function sameNumber(a, b) {
  if (typeof a !== 'number' || typeof b !== 'number') return a === b;
  if (Object.is(a, b) || a === b) return true;
  if (!Number.isFinite(a) || !Number.isFinite(b)) return false;
  return Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
}
function sameValue(a, b) {
  return typeof a === 'number' || typeof b === 'number' ? sameNumber(a, b) : a === b;
}
function sameNumericRow(a, b) {
  return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a[0] === b[0] && sameValue(a[1], b[1]);
}
function compare(baseline, current) {
  const diffs = [];
  if (!Array.isArray(baseline.examples) || baseline.examples.length !== current.examples.length) {
    diffs.push(`examples: длина ${baseline.examples && baseline.examples.length} != ${current.examples.length}`);
  } else {
    for (let i = 0; i < baseline.examples.length; i++) {
      const a = baseline.examples[i], b = current.examples[i];
      if (!a || !b || a[0] !== b[0] || !sameValue(a[1], b[1]) || a[2] !== b[2]) {
        diffs.push(`examples[${i}] ${a && a[0]}: ${JSON.stringify(a && a[1])} -> ${JSON.stringify(b && b[1])}`);
      }
    }
  }
  for (const profile of PROFILES) {
    const expectedTools = (baseline.profiles && baseline.profiles[profile]) || {};
    const actualTools = (current.profiles && current.profiles[profile]) || {};
    const ids = new Set([...Object.keys(expectedTools), ...Object.keys(actualTools)]);
    for (const id of ids) {
      const aRows = expectedTools[id] || [], bRows = actualTools[id] || [];
      if (aRows.length === bRows.length && aRows.every((row, i) => sameNumericRow(row, bRows[i]))) continue;
      if (aRows.length !== bRows.length) {
        diffs.push(`${profile}/${id}: число числовых строк ${aRows.length} -> ${bRows.length}`);
        continue;
      }
      for (let i = 0; i < aRows.length; i++) {
        if (!sameNumericRow(aRows[i], bRows[i])) {
          diffs.push(`${profile}/${id}: ${aRows[i] && aRows[i][0]} ${JSON.stringify(aRows[i] && aRows[i][1])} -> ${JSON.stringify(bRows[i] && bRows[i][1])}`);
          break;
        }
      }
    }
  }
  return diffs;
}

const current = snapshot();
if (UPDATE) {
  fs.writeFileSync(BASELINE, JSON.stringify(current, null, 2) + '\n');
  console.log(`Normative shadow: baseline updated (${current.examples.length} примеров, 2 профиля × ${Object.keys(current.profiles.pue).length} инструментов)`);
  process.exit(0);
}
if (!fs.existsSync(BASELINE)) {
  console.error('normative-shadow: отсутствует data/normative/shadow-baseline.json; выполните node scripts/normative-shadow.js --update');
  process.exit(1);
}
const baseline = JSON.parse(fs.readFileSync(BASELINE, 'utf8'));
const diffs = compare(baseline, current);
if (diffs.length) {
  console.error('normative-shadow: обнаружены числовые расхождения с эталоном:');
  for (const line of diffs.slice(0, 40)) console.error('  ' + line);
  if (diffs.length > 40) console.error('  … ещё ' + (diffs.length - 40));
  process.exit(1);
}
const toolCount = Object.keys(current.profiles.pue).length;
console.log(`Normative shadow: PASS (${current.examples.length} примеров, ${toolCount} инструментов × 2 профиля; числовые расхождения 0)`);
