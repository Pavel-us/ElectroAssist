#!/usr/bin/env node
'use strict';
/* Единый источник метаданных проекта: версия приложения и внешние ссылки.
 * Версия хранится в package.json; ссылки — в src/config.js. Скрипт
 * синхронизирует производные файлы и проверяет расхождения до сборки. */
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const SEMVER = /^\d+\.\d+\.\d+$/;

function fail(message) {
  throw new Error(message);
}

function escapeRe(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function read(root, rel) {
  return fs.readFileSync(path.join(root, rel), 'utf8');
}

function write(root, rel, text) {
  fs.writeFileSync(path.join(root, rel), text);
}

function replaceExact(text, from, to, rel) {
  if (!text.includes(from)) fail(`${rel}: не найден фрагмент ${JSON.stringify(from)}`);
  return text.split(from).join(to);
}

function replaceRegexOnce(text, regex, replacement, rel, label) {
  const flags = regex.flags.includes('g') ? regex.flags : regex.flags + 'g';
  const matches = text.match(new RegExp(regex.source, flags));
  if (!matches || matches.length !== 1) {
    fail(`${rel}: ожидалось одно совпадение для ${label}, найдено ${matches ? matches.length : 0}`);
  }
  return text.replace(regex, replacement);
}

function expectedLinks(repo) {
  const parts = String(repo || '').split('/');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    fail('APP_CONFIG.repo должен иметь вид владелец/репозиторий');
  }
  const [owner, name] = parts;
  const base = `https://github.com/${owner}/${name}`;
  return {
    site: `https://${owner.toLowerCase()}.github.io/${name}/`,
    releases: `${base}/releases`,
    issues: `${base}/issues/new/choose`,
    discussions: `${base}/discussions`
  };
}

function readConfig(root) {
  const text = read(root, 'src/config.js');
  const version = text.match(/version\s*:\s*'([^']+)'/)?.[1] || '';
  const repo = text.match(/repo\s*:\s*'([^']+)'/)?.[1] || '';
  const links = {};
  const linksBlock = text.match(/links\s*:\s*\{([\s\S]*?)\}/)?.[1] || '';
  for (const name of ['site', 'releases', 'issues', 'discussions']) {
    links[name] = linksBlock.match(new RegExp(`\\b${name}\\s*:\\s*'([^']+)'`))?.[1] || '';
  }
  return {version, repo, links, text};
}

function formatHistory(versions) {
  if (versions.length <= 1) return versions.join('');
  return versions.slice(0, -1).join(', ') + ' и ' + versions[versions.length - 1];
}

function collectErrors(fn) {
  try {
    fn();
    return [];
  } catch (error) {
    return [error.message];
  }
}

function checkProject(root) {
  const errors = [];
  const check = (condition, message) => {
    if (!condition) errors.push(message);
  };
  const readSafe = rel => {
    try {
      return read(root, rel);
    } catch (error) {
      errors.push(`не удалось прочитать ${rel}: ${error.message}`);
      return null;
    }
  };

  const pkgText = readSafe('package.json');
  let pkg = null;
  if (pkgText) {
    try {
      pkg = JSON.parse(pkgText);
    } catch (error) {
      errors.push(`package.json: некорректный JSON (${error.message})`);
    }
  }
  const version = pkg && pkg.version || '';
  if (pkg) check(SEMVER.test(version), `package.json: версия ${JSON.stringify(version)} не в формате X.Y.Z`);
  if (!version) return {ok: false, errors, version, repo: '', links: {}};

  const config = readConfig(root);
  check(config.version === version, `src/config.js: version ${config.version}, ожидается ${version}`);
  const comment = config.text.match(/Базовая линия разработки проекта:\s*(\d+\.\d+\.\d+)/)?.[1];
  check(comment === version, `src/config.js: комментарий с версией ${comment || 'отсутствует'}, ожидается ${version}`);

  const journal = readSafe('src/journal.js');
  if (journal) {
    const fallbacks = [...journal.matchAll(/cfg\.version\s*\|\|\s*'([^']+)'/g)].map(match => match[1]);
    check(fallbacks.length > 0, 'src/journal.js: не найден резервный номер версии');
    for (const value of fallbacks) {
      check(value === version, `src/journal.js: резервная версия ${value}, ожидается ${version}`);
    }
  }

  const tauriText = readSafe('src-tauri/tauri.conf.json');
  let tauri = null;
  if (tauriText) {
    try {
      tauri = JSON.parse(tauriText);
      check(tauri.version === version, `src-tauri/tauri.conf.json: version ${tauri.version}, ожидается ${version}`);
    } catch (error) {
      errors.push(`src-tauri/tauri.conf.json: некорректный JSON (${error.message})`);
    }
  }

  const cargo = readSafe('src-tauri/Cargo.toml');
  if (cargo) {
    const cargoVersion = cargo.match(/^version = "([^"]+)"/m)?.[1];
    check(cargoVersion === version, `src-tauri/Cargo.toml: version ${cargoVersion}, ожидается ${version}`);
  }

  const cargoLock = readSafe('src-tauri/Cargo.lock');
  if (cargoLock) {
    const lockVersion = cargoLock.match(/\[\[package\]\]\nname = "elektropomoshnik"\nversion = "([^"]+)"/)?.[1];
    check(lockVersion === version, `src-tauri/Cargo.lock: пакет elektropomoshnik ${lockVersion}, ожидается ${version}`);
  }

  const lockText = readSafe('package-lock.json');
  if (lockText) {
    try {
      const lock = JSON.parse(lockText);
      check(lock.version === version, `package-lock.json: version ${lock.version}, ожидается ${version}`);
      const rootPackageVersion = lock.packages && lock.packages[''] && lock.packages[''].version;
      check(rootPackageVersion === version, `package-lock.json: packages[""].version ${rootPackageVersion}, ожидается ${version}`);
    } catch (error) {
      errors.push(`package-lock.json: некорректный JSON (${error.message})`);
    }
  }

  const docPatterns = [
    ['README.md', /по состоянию на версию (\d+\.\d+\.\d+)/],
    ['README.md', /\*\*Версия (\d+\.\d+\.\d+)\.\*\*/],
    ['docs/ROADMAP.md', /Рабочая версия приложения: \*\*(\d+\.\d+\.\d+)\*\*/],
    ['docs/ROADMAP.md', /^- Релиз \*\*(\d+\.\d+\.\d+)\*\* — публичная версия/m],
    ['docs/UNIT_SYSTEM.md', /Актуальная версия приложения — `(\d+\.\d+\.\d+)`/],
    ['docs/PUBLIC_DATA_AUDIT.md', /публичной сборки (\d+\.\d+\.\d+)/],
    ['docs/NORMATIVE_STATUS.md', /\(релиз (\d+\.\d+\.\d+)\)/],
    ['docs/README.md', /публичной сборки (\d+\.\d+\.\d+)\./]
  ];
  const docCache = new Map();
  for (const [rel, regex] of docPatterns) {
    if (!docCache.has(rel)) docCache.set(rel, readSafe(rel));
    const text = docCache.get(rel);
    if (text == null) continue;
    const found = text.match(regex)?.[1];
    if (!found) {
      errors.push(`${rel}: не найдено упоминание текущей версии (${regex})`);
    } else {
      check(found === version, `${rel}: указана версия ${found}, ожидается ${version}`);
    }
  }

  let links = config.links;
  try {
    const expected = expectedLinks(config.repo);
    for (const [name, value] of Object.entries(expected)) {
      check(config.links[name] === value, `src/config.js: links.${name} = ${JSON.stringify(config.links[name])}, ожидается ${value}`);
    }
    links = expected;
    const readme = readSafe('README.md');
    if (readme) {
      check(readme.includes(expected.site), `README.md: нет ссылки на сайт ${expected.site}`);
      check(readme.includes(expected.releases), `README.md: нет ссылки на релизы ${expected.releases}`);
    }
    if (tauri) {
      const endpoints = tauri.plugins && tauri.plugins.updater && tauri.plugins.updater.endpoints;
      const manifest = `${expected.releases}/latest/download/latest.json`;
      check(Array.isArray(endpoints) && endpoints.includes(manifest),
        `src-tauri/tauri.conf.json: endpoint обновления должен содержать ${manifest}`);
    }
    const robots = readSafe('src/robots.txt');
    if (robots) check(robots.includes(`Sitemap: ${expected.site}sitemap.xml`), `src/robots.txt: Sitemap должен указывать на ${expected.site}sitemap.xml`);
    const sitemap = readSafe('src/sitemap.xml');
    if (sitemap) check(sitemap.includes(`<loc>${expected.site}</loc>`), `src/sitemap.xml: loc должен быть ${expected.site}`);
  } catch (error) {
    errors.push(error.message);
  }

  return {ok: errors.length === 0, errors, version, repo: config.repo, links};
}

function setVersion(root, next) {
  if (!SEMVER.test(String(next || ''))) fail(`версия должна быть в формате X.Y.Z, получено: ${next}`);
  const pkg = JSON.parse(read(root, 'package.json'));
  const old = pkg.version;
  if (!SEMVER.test(String(old || ''))) fail(`текущая версия в package.json некорректна: ${old}`);
  const updated = [];

  const update = (rel, mutate) => {
    const text = read(root, rel);
    const result = mutate(text);
    if (result !== text) {
      write(root, rel, result);
      updated.push(rel);
    }
  };

  update('package.json', text => {
    const parsed = JSON.parse(text);
    parsed.version = next;
    return JSON.stringify(parsed, null, 2) + '\n';
  });

  update('package-lock.json', text => {
    const target = `"version": "${old}"`;
    const count = text.split(target).length - 1;
    if (count !== 2) fail(`package-lock.json: ожидалось 2 вхождения версии ${old}, найдено ${count}`);
    return text.split(target).join(`"version": "${next}"`);
  });

  update('src/config.js', text => {
    let out = replaceRegexOnce(
      text,
      new RegExp(`version(\\s*:\\s*)'${escapeRe(old)}'`),
      `version$1'${next}'`,
      'src/config.js',
      'APP_CONFIG.version'
    );
    out = out.replace(
      new RegExp(`(Базовая линия разработки проекта:\\s*)${escapeRe(old)}`),
      `$1${next}`
    );
    return out;
  });

  update('src/journal.js', text => {
    const target = `cfg.version||'${old}'`;
    if (!text.includes(target)) fail(`src/journal.js: не найден резервный номер версии ${old}`);
    return text.split(target).join(`cfg.version||'${next}'`);
  });

  update('src-tauri/tauri.conf.json', text => {
    return replaceRegexOnce(
      text,
      new RegExp(`("version":\\s*")${escapeRe(old)}(")`),
      `$1${next}$2`,
      'src-tauri/tauri.conf.json',
      'version'
    );
  });

  update('src-tauri/Cargo.toml', text => {
    return replaceRegexOnce(
      text,
      new RegExp(`^version = "${escapeRe(old)}"$`, 'm'),
      `version = "${next}"`,
      'src-tauri/Cargo.toml',
      'package version'
    );
  });

  update('src-tauri/Cargo.lock', text => {
    const from = `[[package]]\nname = "elektropomoshnik"\nversion = "${old}"`;
    const to = `[[package]]\nname = "elektropomoshnik"\nversion = "${next}"`;
    return replaceExact(text, from, to, 'src-tauri/Cargo.lock');
  });

  update('README.md', text => {
    let out = replaceExact(text, `по состоянию на версию ${old}`, `по состоянию на версию ${next}`, 'README.md');
    out = replaceExact(out, `**Версия ${old}.**`, `**Версия ${next}.**`, 'README.md');
    return out;
  });

  update('docs/ROADMAP.md', text => {
    let out = replaceExact(
      text,
      `Рабочая версия приложения: **${old}**.`,
      `Рабочая версия приложения: **${next}**.`,
      'docs/ROADMAP.md'
    );
    const releaseRe = /^- Релиз \*\*\d+\.\d+\.\d+\*\* — публичная версия; релизы (.+?) сохранены в истории\.(.*)$/m;
    if (!releaseRe.test(out)) fail('docs/ROADMAP.md: не найдена строка истории релизов');
    out = out.replace(releaseRe, (line, list, tail) => {
      const previous = [old].concat(list.match(/\d+\.\d+\.\d+/g) || []);
      const history = previous.filter((value, index) => value !== next && previous.indexOf(value) === index);
      return `- Релиз **${next}** — публичная версия; релизы ${formatHistory(history)} сохранены в истории.${tail}`;
    });
    return out;
  });

  update('docs/UNIT_SYSTEM.md', text =>
    replaceExact(text, `Актуальная версия приложения — \`${old}\``, `Актуальная версия приложения — \`${next}\``, 'docs/UNIT_SYSTEM.md'));

  update('docs/PUBLIC_DATA_AUDIT.md', text =>
    replaceExact(text, `публичной сборки ${old}`, `публичной сборки ${next}`, 'docs/PUBLIC_DATA_AUDIT.md'));

  update('docs/NORMATIVE_STATUS.md', text =>
    replaceExact(text, `(релиз ${old})`, `(релиз ${next})`, 'docs/NORMATIVE_STATUS.md'));

  update('docs/README.md', text =>
    replaceExact(text, `публичной сборки ${old}.`, `публичной сборки ${next}.`, 'docs/README.md'));

  const result = checkProject(root);
  if (!result.ok) fail('после обновления обнаружены расхождения:\n  ' + result.errors.join('\n  '));
  return {from: old, to: next, updated};
}

function main(argv) {
  const [command, argument] = argv;
  if (command === 'check') {
    const result = checkProject(ROOT);
    if (!result.ok) {
      console.error('project-meta: обнаружены расхождения:');
      for (const error of result.errors) console.error('  ' + error);
      process.exit(1);
    }
    console.log(`Project meta: версия ${result.version}, ссылки соответствуют ${result.repo} — PASS`);
    return;
  }
  if (command === 'set-version') {
    if (!argument) fail('использование: node scripts/project-meta.js set-version X.Y.Z');
    const result = setVersion(ROOT, argument);
    console.log(`Project meta: версия ${result.from} -> ${result.to}; обновлено файлов: ${result.updated.length}`);
    for (const rel of result.updated) console.log('  ' + rel);
    return;
  }
  if (command === 'show') {
    const config = readConfig(ROOT);
    const pkg = JSON.parse(read(ROOT, 'package.json'));
    console.log(JSON.stringify({version: pkg.version, repo: config.repo, links: config.links}, null, 2));
    return;
  }
  fail('использование: node scripts/project-meta.js <check|show|set-version X.Y.Z>');
}

if (require.main === module) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error('project-meta: ' + error.message);
    process.exit(1);
  }
}

module.exports = {checkProject, setVersion, expectedLinks, readConfig, collectErrors, ROOT};
