#!/usr/bin/env node
'use strict';
/* Этап 0: единый реестр остатков нормативного блока.
 * Источник данных — registry.json, сгенерированные нормативные модули,
 * каталог IEC и pue-7. Полный JSON и Markdown пишутся в .local-reports/
 * (не коммитятся); в консоль выводится сводка. */
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'src');
const DATA = path.join(ROOT, 'data', 'normative');
const REPORTS = path.join(ROOT, '.local-reports');

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function loadRuntime() {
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
    'normative-links'
  ]) require(path.join(SRC, file + '.js'));
  const { T } = require(path.join(SRC, 'core2.js'));
  require(path.join(SRC, 'normative.js'));
  require(path.join(SRC, 'normative-tool-profiles.js'));
  return { T, N: global.EANormative, TP: global.EANormativeToolProfiles };
}

function pueTableIndex() {
  const context = { window: {} };
  context.window = context;
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(SRC, 'pue-normative-data.js'), 'utf8'), context);
  const data = context.EAPueNormativeData || {};
  const index = Array.isArray(data.tableIndex) ? data.tableIndex : [];
  const counts = {};
  for (const item of index) counts[item.implementation || 'unknown'] = (counts[item.implementation || 'unknown'] || 0) + 1;
  return { total: index.length, counts };
}

function pueChapter13State() {
  const tableFile = path.join(DATA, 'standards', 'pue-7', 'tables', '1.3-ampacity.json');
  if (!fs.existsSync(tableFile)) return { present: 0, missing: [] };
  const tables = Object.keys(readJson(tableFile).tables || {});
  const missing = [];
  for (let i = 1; i <= 36; i++) {
    if (!tables.some(id => id === `PUE-1.3.${i}` || id.startsWith(`PUE-1.3.${i}-`))) missing.push(`1.3.${i}`);
  }
  return { present: tables.length, uniqueNumbers: 36 - missing.length, missing };
}

function iecCatalogState() {
  const catalog = readJson(path.join(SRC, 'iec-installation-catalog.json'));
  const counts = {};
  for (const item of catalog.items || []) {
    const key = item.currentTableStatus || 'not-mapped';
    counts[key] = (counts[key] || 0) + 1;
  }
  return { total: (catalog.items || []).length, counts };
}

const STAGE_LABELS = {
  0: '0 — baseline и реестр остатков',
  1: '1 — ПУЭ, гл. 1.3: допустимые токи и поправки',
  2: '2 — IEC 60364-5-52: сверка таблиц и каталога методов',
  3: '3 — перегрузка и тепловой режим кабеля',
  4: '4 — воздушные линии',
  5: '5 — КЗ, защита, заземление, термическая стойкость',
  6: '6 — молниезащита и УЗИП',
  7: '7 — трансформаторы, двигатели, аппараты',
  8: '8 — процесс, метрология, освещение, весы, оптика',
  9: '9 — ГОСТ-first: IEC/ISO без подтверждённого ГОСТ-аналога',
  10: '10 — профильная симметрия',
  11: '11 — финальная приёмка и выпуск'
};

function stagesFor(t, item, cfg, topics) {
  const stages = new Set();
  const add = n => stages.add(n);
  if (t.id === 'cable_overload_pue') add(3);
  else if (topics.has('ampacity') || topics.has('installation') || topics.has('voltage_drop')) {
    if (item.profiles.pue && item.profiles.pue.status !== 'mapped') add(1);
    if (item.profiles.iec && item.profiles.iec.status !== 'mapped') add(2);
  }
  if (topics.has('overhead_line') || t.id.startsWith('vl_')) add(4);
  if (topics.has('short_circuit') || topics.has('protection') || topics.has('grounding') || topics.has('thermal')) add(5);
  if (topics.has('lightning') || t.id.startsWith('spd_')) add(6);
  if (topics.has('transformer_parallel') || topics.has('equipment') || topics.has('switchgear_test') || topics.has('rotating_machines')) add(7);
  if (['process', 'metrology', 'instrumentation', 'signal_loop', 'instrument_accuracy', 'flow_differential',
    'pump_performance', 'terminal_connections', 'fiber_optic', 'lighting_norm', 'weighing', 'enclosure',
    'power_quality', 'emergency_lighting', 'temperature_correction', 'insulation'].some(key => topics.has(key))) add(8);
  if (cfg && Array.isArray(cfg.supported) && cfg.supported.length === 1) add(10);
  if (item.open.length && !stages.size) add(11);
  return [...stages].sort((a, b) => a - b);
}

function profileState(t, profile, N, TP, boundary) {
  const cfg = TP.configFor(t);
  const accepted = boundary && boundary.kind ? boundary : null;
  if (cfg && Array.isArray(cfg.supported) && !cfg.supported.includes(profile)) {
    return { supported: false, status: accepted ? accepted.kind : 'refusal', refs: [], boundary: accepted };
  }
  const seenRefs = new Set();
  const refs = (N.applicableStandardsFor(t, profile) || []).map(ref => {
    const embedded = String(ref.embedded || '');
    let status = 'mapped';
    if (ref.missing) status = 'missing-reference';
    else if (/^Не реализовано/i.test(embedded)) status = 'refusal';
    else if (ref.implemented === false) status = 'partial';
    return {
      standard: ref.standard || '',
      clauses: ref.clauses || '',
      scope: ref.scope || '',
      status,
      embedded
    };
  }).filter(ref => {
    const key = [ref.standard, ref.clauses, ref.scope, ref.status].join('\u0000');
    if (seenRefs.has(key)) return false;
    seenRefs.add(key);
    return true;
  });
  let status = 'mapped';
  if (!refs.length || refs.some(ref => ref.status === 'missing-reference')) status = 'missing-reference';
  else if (refs.some(ref => ref.status === 'refusal')) status = 'refusal';
  else if (refs.some(ref => ref.status === 'partial')) status = 'partial';
  if (accepted) status = accepted.kind;
  return { supported: true, status, refs, boundary: accepted };
}

function build() {
  const { T, N, TP } = loadRuntime();
  const registry = readJson(path.join(DATA, 'registry.json'));
  const profileIds = ['iec', 'pue'];
  const tools = [];
  const statusCounts = {};
  const profileStatusCounts = { iec: {}, pue: {} };
  const stageCounts = {};
  let normFreeCount = 0;
  let linkedCount = 0;

  for (const t of T) {
    const cls = N.normativeClass(t);
    const cfg = TP.configFor(t);
    const topics = new Set((N.requirementsFor(t) || []).map(item => item.key));
    const item = {
      id: t.id,
      name: t.n || t.id,
      section: t.s || '',
      classification: cls,
      normFree: cls === 'norm-free' ? N.normFree(t) : null,
      topics: [...topics],
      profiles: {},
      open: [],
      accepted: [],
      stages: []
    };
    if (cls === 'norm-free') {
      normFreeCount++;
      item.status = 'norm-free';
    } else if (cls === 'gap') {
      item.status = 'gap';
    } else if (cls === 'linked') {
      linkedCount++;
      const acceptedBoundaries = ((registry.tools || {})[t.id] || {}).acceptedBoundaries || {};
      for (const profile of profileIds) {
        const state = profileState(t, profile, N, TP, acceptedBoundaries[profile]);
        item.profiles[profile] = state;
        const bucket = profileStatusCounts[profile];
        bucket[state.status] = (bucket[state.status] || 0) + 1;
        if (state.status === 'accepted-refusal' || state.status === 'accepted-boundary' || state.status === 'blocked') {
          item.accepted.push({
            profile,
            status: state.status,
            kind: state.boundary && state.boundary.kind || state.status,
            reason: state.boundary && state.boundary.reason || ''
          });
        } else if (state.status !== 'mapped') item.open.push(`${profile}:${state.status}`);
      }
      if (item.open.length) {
        item.status = item.open.every(entry => /:refusal$/.test(entry)) ? 'refusal' : 'partial';
      } else if (item.accepted.length) {
        item.status = item.accepted.every(entry => entry.kind === 'accepted-refusal') ? 'accepted-refusal' : 'accepted-boundary';
      } else {
        item.status = 'mapped';
      }
      item.stages = stagesFor(t, item, cfg, topics);
      for (const stage of item.stages) stageCounts[stage] = (stageCounts[stage] || 0) + 1;
    } else {
      item.status = 'unclassified';
    }
    statusCounts[item.status] = (statusCounts[item.status] || 0) + 1;
    tools.push(item);
  }
  const openStageCounts = {};
  for (const tool of tools) {
    if (!tool.open.length) continue;
    for (const stage of tool.stages) openStageCounts[stage] = (openStageCounts[stage] || 0) + 1;
  }

  const standardDirs = fs.readdirSync(path.join(DATA, 'standards'))
    .filter(name => fs.existsSync(path.join(DATA, 'standards', name, 'standard.json')));
  const referencedDocs = new Set();
  for (const tool of Object.values(registry.tools || {})) {
    for (const doc of tool.standardsDocs || []) referencedDocs.add(doc);
  }
  const standardsMap = readJson(path.join(DATA, 'standards-map.json'));
  const mapEntries = standardsMap.entries || {};
  const mapValues = Object.values(mapEntries);
  const exactCard = mapValues.filter(entry => entry.resolution === 'exact-card').length;
  const aliases = mapValues.filter(entry => entry.resolution === 'alias').length;
  const missingCard = mapValues.filter(entry => entry.resolution === 'missing-card').length;
  const withGostAnalog = mapValues.filter(entry => entry.gostAnalog).length;
  const missingCardWithGostAnalog = mapValues.filter(entry => entry.resolution === 'missing-card' && entry.gostAnalog).length;
  const resolvedCards = new Set(mapValues.map(entry => entry.card).filter(Boolean)).size;
  const docsWithoutCard = Object.keys(mapEntries)
    .filter(doc => mapEntries[doc].resolution === 'missing-card')
    .sort();

  return {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    applicationVersion: require(path.join(ROOT, 'package.json')).version,
    counts: {
      tools: T.length,
      linked: linkedCount,
      normFree: normFreeCount,
      gap: statusCounts.gap || 0,
      statuses: statusCounts,
      profiles: profileStatusCounts,
      stages: stageCounts,
      openStages: openStageCounts,
      openTools: tools.filter(tool => tool.open.length).length,
      acceptedTools: tools.filter(tool => tool.accepted.length).length,
      standardCards: standardDirs.length,
      referencedStandardsDocs: referencedDocs.size,
      standardsDocsExactCard: exactCard,
      standardsDocsAliases: aliases,
      standardsDocsMissingCard: missingCard,
      standardsDocsResolvedCards: resolvedCards,
      standardsDocsWithGostAnalog: withGostAnalog,
      standardsDocsMissingCardWithGostAnalog: missingCardWithGostAnalog,
      standardsDocsWithoutExactCard: missingCard,
      pueTableIndex: pueTableIndex(),
      pueChapter13: pueChapter13State(),
      iecCatalog: iecCatalogState()
    },
    stageLabels: STAGE_LABELS,
    docsWithoutExactCard: docsWithoutCard,
    gostAnalogs: Object.keys(mapEntries).sort()
      .filter(doc => mapEntries[doc].gostAnalog)
      .map(doc => ({ doc, ...mapEntries[doc].gostAnalog })),
    tools
  };
}

function profileCell(state) {
  if (!state) return '—';
  if (!state.supported) return 'отказ профиля';
  if (!state.refs.length) return state.status;
  const refs = state.refs.map(ref => `${ref.standard || '—'}: ${ref.status}`).join('; ');
  return `${state.status} [${refs}]`;
}

function markdown(report) {
  const lines = [
    '# Реестр остатков нормативного блока — этап 0',
    '',
    `Сгенерировано: ${report.generatedAt}. Версия приложения: ${report.applicationVersion}.`,
    '',
    '## Сводка',
    '',
    `- Инструментов: ${report.counts.tools}; связано с нормативом: ${report.counts.linked}; normFree: ${report.counts.normFree}; gap: ${report.counts.gap}.`,
    `- Actionable-открытых инструментов: ${report.counts.openTools}; с принятыми границами/отказами: ${report.counts.acceptedTools}.`,
    `- Статусы инструментов: ${Object.entries(report.counts.statuses).map(([k, v]) => `${k}=${v}`).join(', ')}.`,
    `- Статусы профилей IEC: ${Object.entries(report.counts.profiles.iec).map(([k, v]) => `${k}=${v}`).join(', ')}.`,
    `- Статусы профилей ПУЭ: ${Object.entries(report.counts.profiles.pue).map(([k, v]) => `${k}=${v}`).join(', ')}.`,
    `- Карточек стандартов: ${report.counts.standardCards}; уникальных standardsDocs: ${report.counts.referencedStandardsDocs}; одноимённые карточки: ${report.counts.standardsDocsExactCard}; алиасы: ${report.counts.standardsDocsAliases}; без карточки: ${report.counts.standardsDocsMissingCard}; подтверждённых ГОСТ-аналогов IEC/ISO: ${report.counts.standardsDocsWithGostAnalog} (из позиций без карточки: ${report.counts.standardsDocsMissingCardWithGostAnalog}).`,
    `- PUE tableIndex: ${report.counts.pueTableIndex.total}; статусы: ${Object.entries(report.counts.pueTableIndex.counts).map(([k, v]) => `${k}=${v}`).join(', ')}.`,
    `- PUE гл. 1.3: таблиц в pue-7 — ${report.counts.pueChapter13.present}; отсутствуют номера: ${report.counts.pueChapter13.missing.join(', ') || 'нет'}.`,
    `- IEC каталог способов прокладки: ${report.counts.iecCatalog.total}; статусы: ${Object.entries(report.counts.iecCatalog.counts).map(([k, v]) => `${k}=${v}`).join(', ')}.`,
    '',
    '## Actionable-открытые инструменты по этапам',
    '',
    '| Этап | Инструментов |',
    '|---|---:|',
    ...Object.entries(report.counts.openStages).sort((a, b) => Number(a[0]) - Number(b[0]))
      .map(([stage, count]) => `| ${report.stageLabels[stage] || stage} | ${count} |`),
    '',
    '## Actionable-открытые инструменты',
    '',
    '| ID | Название | Статус | Этапы | IEC | ПУЭ |',
    '|---|---|---|---|---|---|',
    ...report.tools.filter(tool => tool.open.length)
      .map(tool => `| \`${tool.id}\` | ${String(tool.name).replace(/\|/g, '\\|')} | ${tool.status} | ${tool.stages.join(', ') || '—'} | ${profileCell(tool.profiles.iec)} | ${profileCell(tool.profiles.pue)} |`),
    '',
    '## ГОСТ-first: подтверждённые аналоги IEC/ISO',
    '',
    '| IEC/ISO-документ | ГОСТ-аналог | Отношение | Редакция | Карточка |',
    '|---|---|---|---|---|',
    ...report.gostAnalogs.map(entry =>
      `| \`${entry.doc}\` | ${entry.designation} | ${entry.relation} | ${entry.edition} | ${entry.card ? `\`${entry.card}\`` : '—'} |`),
    '',
    '## Принятые границы и отказы',
    '',
    '| ID | Название | Этапы | Профиль | Статус | Причина |',
    '|---|---|---|---|---|---|',
    ...report.tools.filter(tool => tool.accepted.length).flatMap(tool => tool.accepted.map(entry =>
      `| \`${tool.id}\` | ${String(tool.name).replace(/\|/g, '\\|')} | ${tool.stages.join(', ') || '—'} | ${entry.profile} | ${entry.status} | ${String(entry.reason || '').replace(/\|/g, '\\|')} |`)),
    '',
    '## Все инструменты',
    '',
    '| ID | Класс | Статус | Этапы | Actionable-открытые профили | Принятые границы |',
    '|---|---|---|---|---|---|',
    ...report.tools.map(tool => `| \`${tool.id}\` | ${tool.classification} | ${tool.status} | ${tool.stages.join(', ') || '—'} | ${tool.open.join(', ') || '—'} | ${tool.accepted.map(entry => `${entry.profile}:${entry.status}`).join(', ') || '—'} |`)
  ];
  return lines.join('\n') + '\n';
}

const report = build();
fs.mkdirSync(REPORTS, { recursive: true });
fs.writeFileSync(path.join(REPORTS, 'normative-backlog.json'), JSON.stringify(report, null, 2) + '\n');
fs.writeFileSync(path.join(REPORTS, 'normative-backlog.md'), markdown(report));
console.log(`Normative backlog: tools ${report.counts.tools}, linked ${report.counts.linked}, normFree ${report.counts.normFree}, actionable open ${report.counts.openTools}, accepted boundaries ${report.counts.acceptedTools}, open stages ${Object.keys(report.counts.openStages).length}`);
