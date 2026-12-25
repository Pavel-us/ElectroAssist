'use strict';
/* Публичная сборка: нет ссылок на удалённые читалки и корпуса, нет устаревших
 * упоминаний полных текстов, локальные ссылки документации ведут на существующие файлы. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'src');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

/* Удалённые корпуса и читалки отсутствуют. */
for (const rel of ['data/pue', 'data/pteep', 'data/standards', 'src/pue-assets', 'src/pteep-assets',
  'src/pue-reader.js', 'src/pteep-reader.js', 'src/standards-reader.js',
  'src/pue-index.js', 'src/pteep-index.js', 'src/standards-index.js',
  'src/pue-reference-view.js', 'src/pteep-reference-view.js', 'src/standards-reference-view.js',
  'docs/PUE_SOURCE.md', 'docs/PTEEP_SOURCE.md', 'docs/STANDARDS_SOURCE.md',
  'docs/NORMATIVE_SOURCES_R105.md', 'docs/NORMATIVE_SOURCES_R106.md', 'docs/NORMATIVE_STATUS_R104.md',
  'docs/NORMATIVE_AUDIT_0.2.0.md', 'docs/NORMATIVE_AUDIT_MASTER_R64.md', 'docs/NORMATIVE_AUDIT_MASTER_R64.json',
  'docs/NORMATIVE_CALCULATION_INTEGRATION_AUDIT_R64.md', 'docs/PUE_NORMATIVE_AUDIT.md',
  'docs/DATA_SOURCES_FOUND.md', 'docs/NEEDED_SOURCES.md', 'docs/DIAGNOSTICS_COVERAGE_R91.md',
  'docs/DIAGNOSTICS_RANDOM_CHECK_R91.md', 'docs/ADVANCED_MODE_AUDIT.md']) {
  assert.ok(!fs.existsSync(path.join(ROOT, rel)), 'удалённый объект не вернулся: ' + rel);
}
assert.ok(fs.existsSync(path.join(ROOT, 'docs/METHOD_SOURCES.md')), 'чистый реестр источников методик существует');

/* В коде нет обращений к удалённым читалкам и их данным. */
const resultBlocks = read('src/result-blocks.js');
assert.ok(!/EAPueIndex|EAPueReader|EAPueData|EAPteepReferenceView|EAPteepIndex|EAStandardsReferenceView|EAStandardsIndex/.test(resultBlocks),
  'result-blocks.js не обращается к удалённым читалкам');
assert.ok(!/rb-norm-pue-line|rb-pue-table-link|pteep-panel|std-panel/.test(resultBlocks),
  'result-blocks.js не содержит следов удалённых панелей-читалок');
const ui = read('src/ui.js');
assert.ok(!/EAPueReader|EAPteepReader|EAStandardsReader|pteep-panel|std-panel/.test(ui), 'ui.js не обращается к удалённым читалкам');
const refHub = read('src/ref-hub.js');
assert.ok(!/data-pue-reader|data-pteep-reader|data-std-reader|norm_pue|norm_pteep|norm_std/.test(refHub), 'центр справочников не содержит карточек полных текстов');
const ref = read('src/ref.js');
assert.ok(!/data-pue-reader|data-pteep-reader|data-std-reader/.test(ref), 'ref.js не содержит карточек полных текстов');
const indexHtml = read('src/index.html');
assert.ok(!/pue-reader\.js|pteep-reader\.js|standards-reader\.js|pue-index\.js|pteep-index\.js|standards-index\.js|pue-reference-view\.js|pteep-reference-view\.js|standards-reference-view\.js/.test(indexHtml),
  'index.html не подключает удалённые читалки');

/* В пользовательских текстах нет ложных заявлений о встроенных полных текстах. */
for (const rel of ['data/normative/registry.json', 'src/normative-registry.js', 'src/core2.js', 'src/normative-tool-profiles.js']) {
  const text = read(rel);
  assert.ok(!/встроены полным текстом|в корпусе отсутствует|не включён в корпус/.test(text), rel + ': нет устаревших упоминаний корпуса/полного текста');
}
for (const rel of ['README.md', 'docs/README.md', 'docs/BUILD.md', 'docs/NORMATIVE_REGISTRY.md', 'docs/TEST_PLAN.md']) {
  const text = read(rel);
  assert.ok(!/PUE_SOURCE\.md|PTEEP_SOURCE\.md|STANDARDS_SOURCE\.md|pue:emit|pteep:emit|standards:emit|standards:rebuild/.test(text), rel + ': нет ссылок на удалённые документы и команды');
}
for (const rel of ['README.md', 'docs/README.md', 'docs/ROADMAP.md', 'docs/TEST_PLAN.md', 'docs/PUBLICATION_CHECKLIST.md']) {
  const text = read(rel);
  assert.ok(!/NORMATIVE_SOURCES_R10|ADVANCED_MODE_AUDIT|NORMATIVE_AUDIT_|NORMATIVE_STATUS_R104|PUE_NORMATIVE_AUDIT|DATA_SOURCES_FOUND|NEEDED_SOURCES|DIAGNOSTICS_COVERAGE_R91|DIAGNOSTICS_RANDOM_CHECK_R91/.test(text), rel + ': нет ссылок на удалённые исторические документы');
}
{
  const methodSources = read('docs/METHOD_SOURCES.md');
  assert.ok(!/https?:\/\/|полный текст|полные тексты/i.test(methodSources), 'METHOD_SOURCES.md не содержит внешних ссылок и упоминаний полных текстов');
  assert.ok(/^\| `[^`]+` \|/m.test(methodSources), 'METHOD_SOURCES.md содержит таблицу идентификаторов');
}
for (const rel of ['docs/MARKING.md', 'docs/TEMPERATURE_RESISTANCE.md', 'docs/PROTECTION_DEVICES.md']) {
  assert.ok(!/https?:\/\//.test(read(rel)), rel + ': внешние ссылки на источники удалены');
}
for (const rel of ['NOTICE.md', 'README.md', 'docs/NORMATIVE_STATUS.md', 'docs/ROADMAP.md', 'docs/PUBLIC_DATA_AUDIT.md']) {
  const text = read(rel);
  assert.ok(!/приватн\p{L}*\s+репозитор|private\s+repo|закрыт\p{L}*\s+репозитор/iu.test(text), rel + ': приватный репозиторий не упоминается');
}

/* Локальные ссылки в активной документации не битые. */
const docs = ['README.md', 'CONTRIBUTING.md', 'NOTICE.md', ...fs.readdirSync(path.join(ROOT, 'docs')).filter(f => f.endsWith('.md')).map(f => 'docs/' + f)];
for (const rel of ['data/cable/README.md', 'data/normative/README.md', 'data/protection-devices/README.md', 'data/diagnostics/README.md', 'data/transformers/README.md']) {
  if (fs.existsSync(path.join(ROOT, rel))) docs.push(rel);
}
for (const rel of docs) {
  const text = read(rel), dir = path.dirname(path.join(ROOT, rel));
  for (const match of text.matchAll(/\[[^\]]*\]\(([^)]+)\)/g)) {
    const target = match[1].trim();
    if (!target || /^(https?:|mailto:|#)/.test(target)) continue;
    const clean = target.split('#')[0];
    if (!clean) continue;
    assert.ok(fs.existsSync(path.resolve(dir, clean)), `${rel}: локальная ссылка ведёт на существующий файл: ${target}`);
  }
}

console.log(`Публичная сборка: нет ссылок на удалённые читалки/корпуса, ${docs.length} документов проверены на битые ссылки — PASS`);
