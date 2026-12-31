'use strict';
/* Централизованные метаданные проекта: проверка версии и ссылок, безопасный
 * set-version без изменения версий зависимостей, подсчёт статистики. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const {checkProject, setVersion, expectedLinks, readConfig} = require('../scripts/project-meta.js');
const {collectStats, checkDocs} = require('../scripts/project-stats.js');

/* Основной репозиторий согласован. */
{
  const result = checkProject(ROOT);
  assert.equal(result.ok, true, result.errors.join('; '));
  assert.deepEqual(expectedLinks(result.repo), result.links);
  assert.deepEqual(readConfig(ROOT).links, result.links);
}

/* set-version обновляет только версию приложения и документацию. */
{
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'ea-project-meta-'));
  const files = [
    'package.json', 'package-lock.json', 'src/config.js', 'src/journal.js',
    'src-tauri/tauri.conf.json', 'src-tauri/Cargo.toml', 'src-tauri/Cargo.lock',
    'README.md', 'docs/ROADMAP.md', 'docs/UNIT_SYSTEM.md',
    'docs/PUBLIC_DATA_AUDIT.md', 'docs/NORMATIVE_STATUS.md', 'docs/README.md',
    'src/robots.txt', 'src/sitemap.xml'
  ];
  try {
    for (const rel of files) {
      const target = path.join(temp, rel);
      fs.mkdirSync(path.dirname(target), {recursive: true});
      fs.copyFileSync(path.join(ROOT, rel), target);
    }
    const cargoBefore = fs.readFileSync(path.join(temp, 'src-tauri/Cargo.lock'), 'utf8');
    const dependencyVersionsBefore = cargoBefore.match(/version = "1\.1\.0"/g) || [];
    const appVersion = JSON.parse(fs.readFileSync(path.join(temp, 'package.json'), 'utf8')).version;

    const result = setVersion(temp, '9.8.7');
    assert.equal(result.from, appVersion);
    assert.equal(result.to, '9.8.7');
    assert.equal(checkProject(temp).ok, true);

    const pkg = JSON.parse(fs.readFileSync(path.join(temp, 'package.json'), 'utf8'));
    assert.equal(pkg.version, '9.8.7');
    const lock = JSON.parse(fs.readFileSync(path.join(temp, 'package-lock.json'), 'utf8'));
    assert.equal(lock.version, '9.8.7');
    assert.equal(lock.packages[''].version, '9.8.7');
    assert.match(fs.readFileSync(path.join(temp, 'src/config.js'), 'utf8'), /version:'9\.8\.7'/);
    assert.match(fs.readFileSync(path.join(temp, 'src/journal.js'), 'utf8'), /cfg\.version\|\|'9\.8\.7'/);
    const roadmap = fs.readFileSync(path.join(temp, 'docs/ROADMAP.md'), 'utf8');
    assert.match(roadmap, /Рабочая версия приложения: \*\*9\.8\.7\*\*/);
    assert.ok(roadmap.includes(`Релиз **9.8.7** — публичная версия; релизы ${appVersion}, `),
      'previous version is prepended to release history');
    assert.match(fs.readFileSync(path.join(temp, 'README.md'), 'utf8'), /по состоянию на версию 9\.8\.7\./);

    const cargoAfter = fs.readFileSync(path.join(temp, 'src-tauri/Cargo.lock'), 'utf8');
    const dependencyVersionsAfter = cargoAfter.match(/version = "1\.1\.0"/g) || [];
    assert.deepEqual(dependencyVersionsAfter, dependencyVersionsBefore, 'dependency versions in Cargo.lock stay untouched');
    assert.match(cargoAfter, /name = "elektropomoshnik"\nversion = "9\.8\.7"/);

    assert.throws(() => setVersion(temp, '9.8'), /X\.Y\.Z/);

    const pkgPath = path.join(temp, 'package.json');
    const stale = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    stale.version = '9.8.8';
    fs.writeFileSync(pkgPath, JSON.stringify(stale, null, 2) + '\n');
    const mismatch = checkProject(temp);
    assert.equal(mismatch.ok, false);
    assert.ok(mismatch.errors.some(error => /src\/config\.js/.test(error)));
    assert.ok(mismatch.errors.some(error => /README\.md/.test(error)));
  } finally {
    fs.rmSync(temp, {recursive: true, force: true});
  }
}

/* Статистика считается из реестров и совпадает с документацией. */
{
  const stats = collectStats();
  assert.equal(stats.version, JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version);
  assert.equal(stats.tools.calculations, 260);
  assert.equal(stats.tools.diagnostics, 5);
  assert.equal(stats.tools.total, stats.tools.calculations + stats.tools.diagnostics);
  assert.equal(stats.examples, 654);
  assert.equal(stats.normative.linked, 133);
  assert.equal(stats.normative.normFree, 127);
  assert.equal(stats.normative.gap, 0);
  assert.equal(stats.normative.unclassified, 0);
  assert.equal(stats.normative.tables, 73);
  assert.equal(stats.normative.standards, 53);
  assert.deepEqual(checkDocs(stats), []);
}

console.log('Project meta and stats: version, links, docs consistency — PASS');
