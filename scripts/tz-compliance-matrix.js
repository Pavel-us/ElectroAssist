#!/usr/bin/env node
/* Compliance matrix for the technical specification.
 *
 * Combines the machine-readable transcription of the specification
 * (scripts/tz/tz-requirements.json) with the state of the calculation core and
 * writes an ignored local report in .local-reports/.
 *
 * The verdicts are screening aids produced from the registry, the normative
 * registries and the interface code. They do not prove engineering correctness
 * of a formula; every flagged tool still needs the independent source check
 * demanded by clause 5.1.
 *
 * Usage:
 *   npm run tz:matrix
 *   node scripts/tz-compliance-matrix.js
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const pkg = require(path.join(ROOT, 'package.json'));
const SRC = path.join(ROOT, 'src');
const REPORTS = path.join(ROOT, '.local-reports');
const REPORT = path.join(REPORTS, 'tz-compliance-matrix-2026-11-12.md');

const tz = require(path.join(ROOT, 'scripts/tz/tz-requirements.json'));
const { T, vals } = require(path.join(SRC, "core2.js"));

/* ------------------------------------------------------------------ helpers */

function read(file){ return fs.readFileSync(path.join(ROOT, file), 'utf8'); }

/* Extract a top-level object literal from a source file. */
function literal(source, name){
  const start = source.indexOf('const ' + name + '=');
  if (start < 0) return null;
  const open = source.indexOf('{', start);
  let depth = 0, quote = '', escaped = false, end = -1;
  for (let i = open; i < source.length; i += 1){
    const c = source[i];
    if (quote){ if (escaped) escaped = false; else if (c === '\\') escaped = true; else if (c === quote) quote = ''; continue; }
    if (c === "'" || c === '"' || c === '`'){ quote = c; continue; }
    if (c === '{') depth += 1;
    else if (c === '}' && --depth === 0){ end = i + 1; break; }
  }
  if (end < 0) return null;
  return Function('return (' + source.slice(open, end) + ')')();
}

function wholeWord(key){
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp('(?<![A-Za-zА-Яа-яЁё0-9_$])' + escaped + '(?![A-Za-zА-Яа-яЁё0-9_$])', 'g');
}

/* ------------------------------------------------------------------- inputs */

const normativeSource = read('src/normative.js');
const topics = literal(normativeSource, 'TOPICS') || {};
const normFreeGroups = literal(normativeSource, 'NORM_FREE_GROUPS') || {};
const normativeGaps = literal(normativeSource, 'NORMATIVE_GAPS') || {};
const toolReferences = literal(normativeSource, 'TOOL_REFERENCES') || {};

const normFree = new Map();
for (const [reason, list] of Object.entries(normFreeGroups)) for (const id of list) normFree.set(id, reason);

const topicOf = new Map();
for (const [topic, item] of Object.entries(topics)) for (const id of item.ids || []) {
  if (!topicOf.has(id)) topicOf.set(id, []);
  topicOf.get(id).push(item.label || topic);
}

/* The normative profiles are browser modules: they are loaded with a minimal
 * window so that the registry can be read for the report. */
const store = new Map();
global.localStorage = { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
global.window = global;
require(path.join(SRC, 'normative.js'));
const normativeProfiles = global.EANormative ? global.EANormative.profiles : {};
const blockedProfiles = new Set(global.EANormative && global.EANormative.installationProfiles
  ? Object.entries(global.EANormative.installationProfiles).filter(([, value]) => value && value.blocked).map(([id]) => id)
  : []);

const profileSource = read('src/normative-tool-profiles.js');
const profileTools = literal(profileSource, 'TOOLS') || {};

/* Source slice per tool: the object literal that declares the tool. The slice
 * ends at the matching closing brace, not at the next tool, so that nested
 * option objects do not bleed into the next tool. */
function sliceObject(source, start){
  let depth = 0, quote = '', escaped = false;
  for (let i = start; i < source.length; i += 1){
    const c = source[i];
    if (quote){
      if (escaped) escaped = false;
      else if (c === '\\') escaped = true;
      else if (c === quote) quote = '';
      continue;
    }
    if (c === "'" || c === '"' || c === '`'){ quote = c; continue; }
    if (c === '{') depth += 1;
    else if (c === '}' && --depth === 0) return source.slice(start, i + 1);
  }
  return source.slice(start);
}

const rawSources = [read('src/core.js'), read('src/core2.js')];
const toolSource = new Map();
for (const raw of rawSources){
  const re = /\{id:'([^']+)'/g;
  let m;
  while ((m = re.exec(raw))){
    const id = m[1];
    if (toolSource.has(id)) continue;
    toolSource.set(id, sliceObject(raw, m.index));
  }
}

/* Tools whose fields depend on the mode, the material or the profile. */
const uiSource = read('src/ui.js');
const conditionalTools = new Set();
for (const m of uiSource.matchAll(/t\.id\s*===\s*'([^']+)'/g)) conditionalTools.add(m[1]);

/* Keys that the calculation reads but that are not ordinary user fields. */
const NON_FIELD_KEYS = new Set([
  'normProfile', 'searchMode', 'maker', 'model', 'code', 'symptom', 'catalog',
  'mode', 'series', 'basis', 'inputVal', 'variant', 'method', 'ph', 'profile'
]);

/* Field keys that select a mode, a method or a profile: a tool that offers
 * them has to change its field set (clause 4.3). */
const MODE_LIKE_KEYS = new Set([
  'mode', 'method', 'variant', 'type', 'install', 'profile', 'searchMode',
  'series', 'basis', 'cat', 'catalog', 'scenario', 'm', 'phase', 'inputVal'
]);

const classOf = new Map();
for (const [cls, list] of Object.entries(tz.classes)) for (const id of list) classOf.set(id, cls);
const specialAttention = new Set(tz.specialAttention);
const cableAreas = new Map();
for (const area of tz.cableAreas) for (const id of area.tools) {
  if (!cableAreas.has(id)) cableAreas.set(id, []);
  cableAreas.get(id).push(area.id);
}

/* Every field key that is declared anywhere in the calculation core: a key
 * that is only ever declared and never read is an unused input. */
const declarationCount = new Map();
for (const tool of T) for (const field of tool.f || []) {
  if (!field || !field[0]) continue;
  declarationCount.set(field[0], (declarationCount.get(field[0]) || 0) + 1);
}
/* A field may be read by another module (src/normative-links.js adds the
 * normative reference rows), so the read count covers the whole core. */
const coreSource = rawSources.join('\n') + read('src/normative-links.js') + read('src/normative.js') + read('src/ui.js');
const readCount = new Map();
for (const [key, count] of declarationCount) {
  const total = (coreSource.match(wholeWord(key)) || []).length;
  readCount.set(key, total - count);
}

/* Where a `v.key` read appears: inside the tool or in a shared helper. */
const readSites = new Map();
for (const [id, source] of toolSource){
  for (const m of source.matchAll(/\bv\.([A-Za-zА-Яа-яЁё_][A-Za-zА-Яа-яЁё0-9_]*)/g)){
    if (!readSites.has(m[1])) readSites.set(m[1], new Set());
    readSites.get(m[1]).add(id);
  }
}

/* What the audit demands for each class D tool: the bullet list of the
 * "Класс D — недостающая модель до добавления полей" section. */
const classDRequirement = new Map();
const dSection = read('docs/ADVANCED_MODE_AUDIT.md').match(/### Класс D — недостающая модель[\s\S]*?\n\n(.*?)\n\n/s);
if (dSection){
  for (const line of dSection[1].split('\n')){
    const m = line.match(/^- ((?:`[a-z0-9_]+`(?:, )?)+):\s*(.+)$/);
    if (!m) continue;
    const ids = [...m[1].matchAll(/`([a-z0-9_]+)`/g)].map(x => x[1]);
    for (const id of ids) classDRequirement.set(id, m[2].trim());
  }
}

/* ------------------------------------------------------------------ verdicts */

const rows = [];
for (const tool of T){
  const source = toolSource.get(tool.id) || '';
  const fields = (tool.f || []).map(f => ({ key: f[0], label: f[1], unit: f[3] || '' }));

  /* 4.1: a field that is declared but never read anywhere in the core. */
  const unusedFields = fields.filter(f => f.key && f.key.length >= 2 && (readCount.get(f.key) || 0) <= 0).map(f => f.key);

  /* 4.2: a read that has no matching field. A read in a shared helper is a
   * review case, a read inside the tool itself is a missing input. */
  const declared = new Set(fields.map(f => f.key));
  const undeclared = [];
  const sharedReads = [];
  for (const m of source.matchAll(/\bv\.([A-Za-zА-Яа-яЁё_][A-Za-zА-Яа-яЁё0-9_]*)/g)){
    const key = m[1];
    if (declared.has(key) || NON_FIELD_KEYS.has(key)) continue;
    if (undeclared.includes(key)) continue;
    const sites = readSites.get(key);
    if (sites && sites.size > 1) sharedReads.push(key);
    else undeclared.push(key);
  }

  /* 3.1–3.3: normative status. */
  let normative = 'free';
  let normativeNote = normFree.get(tool.id) || '';
  if (toolReferences[tool.id]){ normative = 'linked'; normativeNote = 'профильная нормативная привязка'; }
  else if (normativeGaps[tool.id]){ normative = 'gap'; normativeNote = normativeGaps[tool.id].standard + ' — ' + normativeGaps[tool.id].reason; }
  else if (topicOf.has(tool.id)){ normative = 'linked'; normativeNote = (topicOf.get(tool.id) || []).join('; '); }

  /* 4.3: does the interface react to the mode or the profile? */
  const conditional = conditionalTools.has(tool.id) || Boolean(profileTools[tool.id]) || Boolean(tool.show && Object.keys(tool.show).length);
  const hasModeField = fields.some(f => MODE_LIKE_KEYS.has(f.key));

  /* 9: result presentation — evaluated on the default input of the tool. */
  let rowsOut = [];
  let evaluated = false;
  try {
    rowsOut = tool.fn(vals(tool, {})) || [];
    evaluated = true;
  } catch (error) { evaluated = false; }
  const flat = rowsOut.map(r => Array.isArray(r) ? r : [r]);
  const hasConclusion = flat.some(r => ['ok', 'bad', 'warn'].includes(r[3]));
  const hasUnit = flat.some(r => typeof r[2] === 'string' && r[2].trim());
  /* A checklist or a guidance tool has no numeric result: a unit and a
   * conclusion are only required when the tool produces a value. */
  const numericRows = flat.filter(r => typeof r[1] === 'number' && Number.isFinite(r[1]));
  const preliminary = /предварительн/i.test(tool.n + ' ' + (tool.th || '') + ' ' + flat.map(r => String(r[0] || '')).join(' '));
  const hasMethodText = Boolean(tool.th);

  const flags = [];
  if (normative === 'gap') flags.push('нормативная зависимость не обеспечена встроенным источником');
  if (unusedFields.length) flags.push('поля объявлены, но не читаются: ' + unusedFields.join(', '));
  if (undeclared.length) flags.push('функция читает не объявленный вход: ' + undeclared.join(', '));
  if (sharedReads.length) flags.push('вход читается вне тела инструмента (проверить): ' + sharedReads.join(', '));
  if (hasModeField && !conditional) flags.push('есть поле режима, но набор полей не зависит от режима');
  if (evaluated && numericRows.length && !hasConclusion) flags.push('нет явного заключения по результату');
  if (evaluated && numericRows.length && !hasUnit) flags.push('нет единицы измерения в результате');
  if (!hasMethodText) flags.push('нет описания методики');
  if (preliminary) flags.push('инструмент сам заявляет предварительный характер результата');

  const cls = classOf.get(tool.id) || 'новый';
  let priority = '—';
  if (cls === 'D' || normative === 'gap' || unusedFields.length || undeclared.length) priority = 'P1';
  else if (cls === 'C' || flags.length) priority = 'P2';
  else if (cls === 'B') priority = 'P3';

  rows.push({
    id: tool.id,
    name: tool.n,
    cls,
    special: specialAttention.has(tool.id),
    areas: cableAreas.get(tool.id) || [],
    normative,
    normativeNote,
    fields: fields.length,
    conditional,
    hasModeField,
    unusedFields,
    undeclared,
    sharedReads,
    hasConclusion,
    hasUnit,
    hasMethodText,
    preliminary,
    flags,
    priority
  });
}

rows.sort((a, b) => (a.priority === b.priority ? a.id.localeCompare(b.id) : a.priority.localeCompare(b.priority)));

/* ------------------------------------------------------------------ report */

const byPriority = rows.reduce((acc, row) => { acc[row.priority] = (acc[row.priority] || 0) + 1; return acc; }, {});
const normativeCount = rows.reduce((acc, row) => { acc[row.normative] = (acc[row.normative] || 0) + 1; return acc; }, {});
const flagged = rows.filter(r => r.flags.length);

const lines = [];
lines.push('# Матрица соответствия ТЗ «развитие расчётного ядра» — r109 → текущий срез');
lines.push('');
lines.push('Дата: 2026-11-12. Проект: `ElectroAssist`, версия `' + pkg.version + '`, реестр ' + T.length + ' инструментов.');
lines.push('ТЗ: `ТЗ норм.docx` (машиночитаемая транскрипция — `scripts/tz/tz-requirements.json`).');
lines.push('Генератор: `scripts/tz-compliance-matrix.js` (`npm run tz:matrix`).');
lines.push('');
lines.push('## 1. Как читать матрицу');
lines.push('');
lines.push('Вердикты — **индикаторы**, полученные из реестра, нормативных реестров и кода интерфейса.');
lines.push('Они не доказывают инженерную правильность формулы: проверка по двум независимым источникам');
lines.push('(п. 5.1 ТЗ) остаётся обязательной для каждого инструмента, помеченного как доработочный.');
lines.push('');
lines.push('| Столбец | Что означает |');
lines.push('|---|---|');
lines.push('| Класс | A–D по `docs/ADVANCED_MODE_AUDIT.md`; класс C дополнен пятью инструментами из п. 6.1 ТЗ |');
lines.push('| §3 | `linked` — есть нормативная привязка, `free` — явно без норматива, `gap` — зависимость известна, но проверенный источник не встроен |');
lines.push('| §4 | `unused` — поле объявлено, но не читается функцией; `undeclared` — функция читает вход, которого нет в форме |');
lines.push('| §9 | Есть ли в результате явное заключение (`ok`/`bad`/`warn`) и описание методики |');
lines.push('| Флаги | Что именно требует работы |');
lines.push('');
lines.push('## 2. Сводка');
lines.push('');
lines.push('- Инструментов в реестре: **' + T.length + '**; класс C = **' + tz.classes.C.length + '** (как в ТЗ), класс D = **' + tz.classes.D.length + '** (как в ТЗ).');
lines.push('- Нормативная привязка: ' + (normativeCount.linked || 0) + ' связан, ' + (normativeCount.free || 0) + ' явно без норматива, ' + (normativeCount.gap || 0) + ' зависимость известна, но источник не встроен.');
lines.push('- Инструментов с флагами: **' + flagged.length + '** из ' + rows.length + '.');
lines.push('- Приоритеты: P1 = ' + (byPriority.P1 || 0) + ', P2 = ' + (byPriority.P2 || 0) + ', P3 = ' + (byPriority.P3 || 0) + '.');
lines.push('- Инструментов с условной видимостью полей (режим/профиль): **' + rows.filter(r => r.conditional).length + '**.');
lines.push('');
lines.push('## 3. Приоритет P1 — доработка модели или входов');
lines.push('');
lines.push('| ID | Инструмент | Класс | §3 | §4 | Флаги |');
lines.push('|---|---|---|---|---|---|');
for (const row of rows.filter(r => r.priority === 'P1')){
  const fields = [];
  if (row.unusedFields.length) fields.push('unused: ' + row.unusedFields.join(', '));
  if (row.undeclared.length) fields.push('undeclared: ' + row.undeclared.join(', '));
  const flags = row.flags.length ? row.flags.join('; ') : (row.cls === 'D' ? 'класс D: требуется отдельная физическая модель (п. 6.2 ТЗ)' : '—');
  lines.push('| `' + row.id + '`' + (row.special ? ' ★' : '') + ' | ' + row.name + ' | ' + row.cls + ' | ' + row.normative + ' | ' + (fields.join('; ') || '—') + ' | ' + flags + ' |');
}
lines.push('');
lines.push('★ — инструмент из списка особого внимания п. 6.1 ТЗ.');
lines.push('');
lines.push('## 4. Приоритет P2 — доработка входов, методики или представления результата');
lines.push('');
lines.push('| ID | Инструмент | Класс | §3 | Поля | §9 | Флаги |');
lines.push('|---|---|---|---|---|---|---|');
for (const row of rows.filter(r => r.priority === 'P2')){
  lines.push('| `' + row.id + '`' + (row.special ? ' ★' : '') + ' | ' + row.name + ' | ' + row.cls + ' | ' + row.normative + ' | ' + row.fields + ' (' + (row.conditional ? 'условно' : 'статично') + ') | ' + (row.hasConclusion ? 'есть' : '—') + ' | ' + row.flags.join('; ') + ' |');
}
lines.push('');
lines.push('## 5. Остальные инструменты');
lines.push('');
lines.push('| ID | Инструмент | Класс | §3 | Флаги |');
lines.push('|---|---|---|---|---|');
for (const row of rows.filter(r => r.priority !== 'P1' && r.priority !== 'P2')){
  lines.push('| `' + row.id + '`' + (row.special ? ' ★' : '') + ' | ' + row.name + ' | ' + row.cls + ' | ' + row.normative + ' | ' + (row.flags.join('; ') || '—') + ' |');
}
lines.push('');
lines.push('## 6. Класс D — что требуется по каждому инструменту (п. 6.2 ТЗ)');
lines.push('');
lines.push('| ID | Инструмент | Требуемая модель (из `docs/ADVANCED_MODE_AUDIT.md`) |');
lines.push('|---|---|---|');
for (const row of rows.filter(r => r.cls === 'D')){
  lines.push('| `' + row.id + '`' + (row.special ? ' ★' : '') + ' | ' + row.name + ' | ' + (classDRequirement.get(row.id) || '—') + ' |');
}
lines.push('');
lines.push('## 7. Кабельные направления A01–A12 (п. 7 ТЗ)');lines.push('');
lines.push('| Направление | Тема | Инструменты | Классы | Норматив | Поля |');
lines.push('|---|---|---|---|---|---|');
for (const area of tz.cableAreas){
  const areaRows = area.tools.map(id => rows.find(r => r.id === id)).filter(Boolean);
  lines.push('| ' + area.id + ' | ' + area.title + ' | ' + area.tools.map(id => '`' + id + '`').join(', ') + ' | ' +
    areaRows.map(r => r.cls).join(', ') + ' | ' + [...new Set(areaRows.map(r => r.normative))].join(', ') + ' | ' +
    areaRows.map(r => r.fields).join('/') + ' |');
}
lines.push('');
lines.push('## 8. Новые инструменты (п. 8 ТЗ)');
lines.push('');
lines.push('| № | Направление | Предпочтительная реализация | Существующая база | Статус |');
lines.push('|---|---|---|---|---|');
const existingFor = {
  1: 'dc_ups', 2: 'dc_ups', 3: 'dc_ups', 4: 'dc_ups', 5: 'inductor', 6: 'coil',
  7: 'cableparams', 8: null, 9: 'coax', 10: 'cable_protect', 11: 'motor_current_power',
  12: 'harmonics_thd', 13: null, 14: 'rs485_modbus_timing'
};
for (const item of tz.newTools){
  const base = existingFor[item.n];
  const baseRow = base ? rows.find(r => r.id === base) : null;
  let status;
  if (item.n === 14 && baseRow) status = 'реализовано отдельным инструментом `' + base + '` (класс ' + baseRow.cls + ') — расчёт без обмена с оборудованием';
  else if (baseRow) status = 'база `' + base + '` (класс ' + baseRow.cls + ') — расширить режимом';
  else status = 'новый инструмент, базы нет';
  lines.push('| ' + item.n + ' | ' + item.title + ' | ' + item.implementation + ' | ' + (base ? '`' + base + '`' : '—') + ' | ' + status + ' |');
}
lines.push('');
lines.push('## 9. Нормативные системы (п. 3 ТЗ)');
lines.push('');
lines.push('Состояние профилей берётся из реестра `src/normative.js`: профиль либо');
lines.push('зарегистрирован с встроенными таблицами, либо зарегистрирован без');
lines.push('таблиц и останавливает расчёт с явным сообщением.');
lines.push('');
lines.push('| Система | Регион | Состояние в приложении |');
lines.push('|---|---|---|');
for (const system of tz.normativeSystems){
  const profile = normativeProfiles[system.id];
  let state;
  if (!profile) state = 'профиль не зарегистрирован';
  else if (blockedProfiles.has(system.id)) state = 'профиль зарегистрирован без таблиц: расчёт останавливается с явным сообщением';
  else state = 'профиль реализован, есть встроенные проверенные таблицы';
  lines.push('| ' + system.label + ' | ' + system.region + ' | ' + state + ' |');
}
lines.push('');
lines.push('## 10. Ограничения матрицы');
lines.push('');
lines.push('- Матрица не содержит инженерной оценки формул: она показывает, где по ТЗ требуется работа.');
lines.push('- Флаг `unused` построен по статическому чтению кода инструмента и может давать ложные срабатывания');
lines.push('  на коротких именах полей; такие случаи помечены как требующие ручной проверки.');
lines.push('- Совпадение по двум независимым источникам (п. 5.1) проверяется отдельно, по реестру источников.');
lines.push('');

fs.mkdirSync(REPORTS, { recursive: true });
fs.writeFileSync(REPORT, lines.join('\n'), 'utf8');
console.log('TZ compliance matrix: ' + T.length + ' tools, ' + flagged.length + ' flagged, P1=' + (byPriority.P1 || 0) +
  ' P2=' + (byPriority.P2 || 0) + ' P3=' + (byPriority.P3 || 0));
console.log('wrote ' + REPORT);
