#!/usr/bin/env node
'use strict';
/* Подсчёт фактических значений проекта из данных и проверка того, что числа
 * в документации не разошлись с реестром. Значения не хранятся вручную. */
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');

function read(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

function loadTools() {
  const store = new Map();
  globalThis.localStorage = {
    getItem: key => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, String(value)),
    removeItem: key => store.delete(key)
  };
  globalThis.window = globalThis;
  for (const file of [
    'iec-ampacity-db', 'iec-installation-catalog', 'pue-normative-data',
    'motor-data', 'iec-motor-data', 'normative-extra-data', 'normative-extra',
    'normative-links', 'iec-reference', 'iec-reference-view'
  ]) require(path.join(ROOT, 'src', file + '.js'));
  const core2 = require(path.join(ROOT, 'src', 'core2.js'));
  globalThis.T = core2.T;
  globalThis.SEC = core2.SEC;
  require(path.join(ROOT, 'src', 'normative.js'));
  require(path.join(ROOT, 'src', 'diagnostics.js'));
  return {core2, normative: globalThis.EANormative};
}

function collectStats() {
  const {core2, normative} = loadTools();
  const tools = core2.T;
  const diagnostics = tools.filter(tool => tool.s === 'faults');
  const calculations = tools.filter(tool => tool.s !== 'faults');
  const sections = Object.keys(core2.SEC).filter(key => key !== 'faults');
  const examples = core2.runTests();

  const registry = JSON.parse(read('data/normative/registry.json'));
  const tables = JSON.parse(read('data/normative/tables.json'));
  const standardsDir = path.join(ROOT, 'data', 'normative', 'standards');
  const standards = fs.existsSync(standardsDir)
    ? fs.readdirSync(standardsDir, {withFileTypes: true}).filter(entry => entry.isDirectory()).length
    : 0;
  const classes = {linked: 0, 'norm-free': 0, gap: 0, unclassified: 0};
  for (const tool of calculations) {
    const cls = normative.normativeClass(tool);
    classes[cls] = (classes[cls] || 0) + 1;
  }
  const normFree = classes['norm-free'];
  const gap = classes.gap;
  const unclassified = classes.unclassified;
  const linked = classes.linked;

  return {
    version: JSON.parse(read('package.json')).version,
    tools: {
      calculations: calculations.length,
      diagnostics: diagnostics.length,
      total: tools.length,
      calculationSections: sections.length
    },
    examples: examples.length,
    normative: {
      tools: calculations.length,
      linked,
      normFree,
      gap,
      unclassified,
      topics: Object.keys(registry.topics || {}).length,
      tables: Object.keys(tables.tables || {}).length,
      standards
    }
  };
}

function checkDocs(stats) {
  const {calculations, diagnostics, total} = stats.tools;
  const {linked, normFree, gap, topics} = stats.normative;
  const checks = [
    ['README.md', `${calculations} расчётных инструментов`],
    ['README.md', `${diagnostics} диагностических сценариев`],
    ['README.md', `по состоянию на версию ${stats.version}`],
    ['src/index.html', `${calculations} инженерных расчётов`],
    ['docs/ROADMAP.md', `**${calculations} расчётных инструментов**`],
    ['docs/ROADMAP.md', `**${diagnostics} диагностических сценариев**`],
    ['docs/ROADMAP.md', `(всего **${total} инструментов**)`],
    ['docs/ROADMAP.md', `**${stats.examples} контрольных пример`],
    ['docs/PROJECT_AUDIT.md', `Расчётных инструментов: ${calculations}`],
    ['docs/PROJECT_AUDIT.md', `Диагностических сценариев: ${diagnostics}`],
    ['docs/PROJECT_AUDIT.md', `Всего инструментов: ${total}`],
    ['docs/PROJECT_AUDIT.md', `Контрольные примеры: ${stats.examples}`],
    ['docs/NORMATIVE_STATUS.md', `Все ${calculations} расчётных инструментов`],
    ['docs/NORMATIVE_STATUS.md', `${linked} привязаны к нормативу, ${normFree} явно \`normFree\`, \`gap = ${gap}\``],
    ['docs/NORMATIVE_STATUS.md', `Всего инструментов: **${calculations}**`],
    ['docs/NORMATIVE_STATUS.md', `Связаны с нормативом: **${linked}**`],
    ['docs/NORMATIVE_STATUS.md', `Явно без норматива (\`normFree\`): **${normFree}**`],
    ['docs/NORMATIVE_STATUS.md', `Явных пробелов (\`gap\`): **${gap}**`],
    ['docs/NORMATIVE_STATUS.md', `Тем нормативных требований: **${topics}**`]
  ];
  const cache = new Map();
  const errors = [];
  for (const [rel, expected] of checks) {
    if (!cache.has(rel)) cache.set(rel, read(rel));
    if (!cache.get(rel).includes(expected)) {
      errors.push(`${rel}: не найдено актуальное значение «${expected}»`);
    }
  }
  return errors;
}

function printStats(stats) {
  console.log(`ElectroAssist ${stats.version}`);
  console.log(`Расчётных инструментов: ${stats.tools.calculations}`);
  console.log(`Диагностических сценариев: ${stats.tools.diagnostics}`);
  console.log(`Всего инструментов: ${stats.tools.total}`);
  console.log(`Тематических разделов: ${stats.tools.calculationSections}`);
  console.log(`Контрольных примеров: ${stats.examples}`);
  console.log(`Нормативных таблиц: ${stats.normative.tables}, стандартов: ${stats.normative.standards}`);
  console.log(`Нормативная классификация: связано ${stats.normative.linked}, normFree ${stats.normative.normFree}, gap ${stats.normative.gap}`);
}

function main(argv) {
  const stats = collectStats();
  if (argv.includes('--json')) {
    console.log(JSON.stringify(stats, null, 2));
    return;
  }
  if (argv.includes('--check')) {
    const errors = checkDocs(stats);
    if (errors.length) {
      console.error('project-stats: числа в документации разошлись с реестром:');
      for (const error of errors) console.error('  ' + error);
      process.exit(1);
    }
    console.log(`Project stats: ${stats.tools.calculations} расчётов, ${stats.tools.diagnostics} диагностических сценариев, ${stats.examples} примеров; документация согласована — PASS`);
    return;
  }
  printStats(stats);
}

if (require.main === module) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error('project-stats: ' + error.message);
    process.exit(1);
  }
}

module.exports = {collectStats, checkDocs, ROOT};
