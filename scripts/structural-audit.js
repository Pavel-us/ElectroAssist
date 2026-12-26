#!/usr/bin/env node
'use strict';
/* Структурный аудит строк результата всех расчётных инструментов.
 * Проверяет kind/code/priority, дубли кодов и отсутствие легаси-строк без kind.
 * Для уже мигрированных инструментов требования жёсткие; для остальных
 * известные долги зафиксированы в data/normative/structural-baseline.json. */
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'src');
const BASELINE = path.join(ROOT, 'data', 'normative', 'structural-baseline.json');
const UPDATE = process.argv.includes('--update');
const PROFILES = ['pue', 'iec'];
const KINDS = new Set(['result', 'note', 'assumption', 'limitation', 'error', 'source']);
/* Полностью мигрированные инструменты: строк без kind/code здесь быть не должно. */
const MIGRATED = new Set([
  'quick', 'cable_sizing_full', 'cablemulti', 'cablebybreaker', 'cablebywire',
  'cablebydrop', 'cable_protect', 'mcb', 'cable_ampacity_correct', 'cablethermal'
]);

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
  return { core2, normative: global.EANormative, blocks: require(path.join(SRC, 'result-blocks.js')) };
}

function rowIssues(rows) {
  const issues = [];
  const seenCodes = new Set();
  for (const row of rows) {
    if (!Array.isArray(row) || row.length < 2) {
      issues.push('malformed-row');
      continue;
    }
    const meta = row[4] && typeof row[4] === 'object' && !Array.isArray(row[4]) ? row[4] : null;
    const label = String(row[0] == null ? '' : row[0]);
    if (!meta || !meta.kind) {
      issues.push('missing-kind|' + label);
      continue;
    }
    if (!KINDS.has(meta.kind)) issues.push('invalid-kind|' + label + '|' + String(meta.kind));
    if (!meta.code || typeof meta.code !== 'string') {
      issues.push('missing-code|' + label);
    } else {
      if (seenCodes.has(meta.code)) issues.push('duplicate-code|' + meta.code);
      seenCodes.add(meta.code);
    }
    if (!Number.isFinite(Number(meta.priority)) || Number(meta.priority) <= 0) {
      issues.push('missing-priority|' + label);
    }
  }
  return issues.sort();
}

function audit() {
  const { core2, normative } = loadApp();
  const tools = core2.T.filter(tool => tool && tool.s !== 'faults');
  const report = { profiles: {}, migratedIssues: [], toolCount: tools.length };
  const save = profile => normative.save({
    profile, mode: 'database', revision: '', ampacityCsv: '', criteriaCsv: '',
    maxVoltageDrop: '', tripMultiplier: '', region: '', notes: ''
  });
  for (const profile of PROFILES) {
    save(profile);
    const byTool = {};
    const stats = { tools: tools.length, rows: 0, typedRows: 0, legacyRows: 0, issueCount: 0, toolsWithIssues: 0 };
    for (const tool of tools) {
      const id = String(tool.id || '');
      let rows;
      try {
        rows = tool.fn(core2.vals(tool, {}));
      } catch (error) {
        report.migratedIssues.push(`${profile}/${id}: исключение при расчёте: ${error && error.message ? error.message : error}`);
        continue;
      }
      if (!Array.isArray(rows)) {
        report.migratedIssues.push(`${profile}/${id}: результат не является массивом строк`);
        continue;
      }
      const issues = rowIssues(rows);
      stats.rows += rows.length;
      const legacy = issues.filter(issue => issue.startsWith('missing-kind|')).length;
      stats.legacyRows += legacy;
      stats.typedRows += rows.length - legacy;
      stats.issueCount += issues.length;
      if (issues.length) {
        stats.toolsWithIssues += 1;
        byTool[id] = issues;
        if (MIGRATED.has(id)) {
          for (const issue of issues) report.migratedIssues.push(`${profile}/${id}: ${issue}`);
        }
      }
    }
    report.profiles[profile] = { stats, byTool };
  }
  return report;
}

function multiset(entries) {
  const map = new Map();
  for (const entry of entries || []) map.set(entry, (map.get(entry) || 0) + 1);
  return map;
}

function compareWithBaseline(report, baseline) {
  const added = [];
  let removed = 0;
  for (const profile of PROFILES) {
    const expectedTools = (baseline.entries && baseline.entries[profile]) || {};
    const actualTools = report.profiles[profile].byTool;
    for (const [toolId, issues] of Object.entries(actualTools)) {
      if (MIGRATED.has(toolId)) continue;
      const expected = multiset(expectedTools[toolId]);
      for (const issue of issues) {
        if (expected.get(issue)) expected.set(issue, expected.get(issue) - 1);
        else added.push(`${profile}/${toolId}: ${issue}`);
      }
      for (const count of expected.values()) removed += count;
    }
    for (const [toolId, entries] of Object.entries(expectedTools)) {
      if (!actualTools[toolId]) removed += entries.length;
    }
  }
  const addedMigrated = report.migratedIssues.slice();
  return { added, addedMigrated, removed };
}

function buildBaseline(report) {
  const entries = {};
  for (const profile of PROFILES) {
    const profileEntries = {};
    for (const [toolId, issues] of Object.entries(report.profiles[profile].byTool)) {
      if (MIGRATED.has(toolId)) continue;
      profileEntries[toolId] = issues;
    }
    if (Object.keys(profileEntries).length) entries[profile] = profileEntries;
  }
  return {
    schemaVersion: 1,
    description: 'Временный baseline структурного аудита для ещё не мигрированных инструментов. Уменьшать по мере перевода семейств на типизированные строки.',
    entries
  };
}

const report = audit();
if (report.migratedIssues.length) {
  console.error('structural-audit: ошибки в мигрированных инструментах:');
  for (const line of report.migratedIssues.slice(0, 40)) console.error('  ' + line);
  process.exit(1);
}

if (UPDATE) {
  const baseline = buildBaseline(report);
  fs.mkdirSync(path.dirname(BASELINE), { recursive: true });
  fs.writeFileSync(BASELINE, JSON.stringify(baseline, null, 2) + '\n');
  const legacy = PROFILES.reduce((sum, profile) => sum + report.profiles[profile].stats.legacyRows, 0);
  console.log(`Structural audit: baseline updated (${legacy} легаси-строк в ${Object.keys(baseline.entries.pue || {}).length} инструментах профиля ПУЭ)`);
  process.exit(0);
}

if (!fs.existsSync(BASELINE)) {
  console.error('structural-audit: отсутствует data/normative/structural-baseline.json; выполните node scripts/structural-audit.js --update');
  process.exit(1);
}
const baseline = JSON.parse(fs.readFileSync(BASELINE, 'utf8'));
const diff = compareWithBaseline(report, baseline);
if (diff.added.length) {
  console.error('structural-audit: найдены новые структурные дефекты строк результата:');
  for (const line of diff.added.slice(0, 40)) console.error('  ' + line);
  if (diff.added.length > 40) console.error('  … ещё ' + (diff.added.length - 40));
  process.exit(1);
}
const pue = report.profiles.pue.stats;
const iec = report.profiles.iec.stats;
const migratedClean = [...MIGRATED].every(id => !report.profiles.pue.byTool[id] && !report.profiles.iec.byTool[id]);
if (!migratedClean) {
  console.error('structural-audit: мигрированные инструменты содержат легаси-строки');
  process.exit(1);
}
console.log(`Structural audit: PASS (${report.toolCount} инструментов × 2 профиля; ПУЭ: ${pue.rows} строк, легаси ${pue.legacyRows}; IEC: ${iec.rows} строк, легаси ${iec.legacyRows}; мигрировано ${MIGRATED.size} без замечаний${diff.removed ? '; baseline можно уменьшить на ' + diff.removed : ''})`);
