'use strict';
/* Внешние ссылки: «О программе» содержит репозиторий, а в десктопной версии
 * http(s)-ссылки открываются системным браузером через команду Tauri. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const pilot = fs.readFileSync(path.join(ROOT, 'src', 'pilot.js'), 'utf8');
const rust = fs.readFileSync(path.join(ROOT, 'src-tauri', 'src', 'lib.rs'), 'utf8');
const cargo = fs.readFileSync(path.join(ROOT, 'src-tauri', 'Cargo.toml'), 'utf8');

/* Rust-команда и платформенные обработчики. */
assert.match(rust, /fn validate_external_url\(/);
assert.match(rust, /fn open_external_url\(/);
assert.match(rust, /open_external_url,/);
assert.match(rust, /tauri_plugin_opener::init\(\)/);
assert.match(rust, /\.opener\(\)\s*\.open_url\(/);
assert.match(rust, /#\[cfg\(any\(target_os = "windows", target_os = "macos", target_os = "android"\)\)\]\nfn open_external_desktop\(/, 'opener handles external links on desktop and Android');
assert.match(rust, /#\[tauri::command\]\nfn open_external_url\(app: tauri::AppHandle, url: String\)/, 'single open_external_url command works on all platforms');
assert.ok(!rust.includes('Открытие внешних ссылок в Android-сборке недоступно'), 'Android no longer rejects external links');
assert.match(rust, /\.plugin\(tauri_plugin_opener::init\(\)\)/, 'opener plugin is registered on all platforms');
const dependencyBlock = cargo.split('[target.')[0];
assert.ok(/tauri-plugin-opener = "2"/.test(dependencyBlock), 'opener plugin is built for Android too');
assert.match(rust, /fn launch_external_linux\(/, 'Linux uses its own launcher chain');
assert.match(rust, /fn appimage_clean_env\(/, 'Linux launcher strips AppImage environment for host tools');
assert.match(rust, /cmd\.env_remove\("LD_LIBRARY_PATH"\)/);
assert.match(rust, /cmd\.env_remove\("LD_PRELOAD"\)/);
for (const variable of ['GTK_THEME', 'GTK_DATA_PREFIX', 'GDK_PIXBUF_MODULE_FILE', 'GIO_MODULE_DIR', 'GSETTINGS_SCHEMA_DIR']) {
  assert.ok(rust.includes(`"${variable}"`), `AppImage environment strips ${variable}`);
}
for (const program of ['xdg-open', 'gio', 'gnome-open', 'kde-open5', 'kde-open', 'sensible-browser']) {
  assert.ok(rust.includes(`"${program}"`), `Linux launcher supports ${program}`);
}
assert.match(rust, /Разрешены только ссылки http:\/\/ и https:\/\//);

/* Поведение штатного кода: клик по ссылке в Tauri вызывает invoke, а
 * «О программе» показывает ссылку на репозиторий. */
const listeners = {};
const calls = [];
const panel = {innerHTML: ''};
const app = {classList: {classes: new Set(), add(c) { this.classes.add(c); }}};
const anchor = {getAttribute: name => name === 'href' ? 'https://github.com/Pavel-us/ElectroAssist' : null};
const sandbox = {
  console, Date, JSON, Math, Number, String, Object, Array, Error, Promise, RegExp,
  navigator: {userAgent: 'Electron'},
  APP_CONFIG: {
    repo: 'Pavel-us/ElectroAssist', version: '1.2.0',
    links: {
      site: 'https://pavel-us.github.io/ElectroAssist/',
      releases: 'https://github.com/Pavel-us/ElectroAssist/releases',
      issues: 'https://github.com/Pavel-us/ElectroAssist/issues/new/choose',
      discussions: 'https://github.com/Pavel-us/ElectroAssist/discussions'
    }
  },
  T: [{s: 'sil'}, {s: 'faults'}],
  alert() {},
  setTimeout() {},
  __TAURI__: {
    core: {
      invoke(command, payload) {
        calls.push({command, payload});
        return Promise.resolve();
      }
    }
  },
  document: {
    querySelector(selector) {
      if (selector === '#panel') return panel;
      if (selector === '#app') return app;
      return null;
    },
    addEventListener(event, handler) {
      (listeners[event] = listeners[event] || []).push(handler);
    }
  }
};
sandbox.window = sandbox;
vm.createContext(sandbox);
vm.runInContext(pilot, sandbox, {filename: 'pilot.js'});

/* about(): ссылка на главную страницу репозитория и остальные ссылки. */
{
  const clickEvent = {target: {closest(selector) { return selector === 'button' ? {id: 'ab'} : null; }}};
  listeners.click.forEach(fn => fn(clickEvent));
  assert.match(panel.innerHTML, /<span>Репозиторий<\/span><b><a href="https:\/\/github\.com\/Pavel-us\/ElectroAssist"/);
  assert.match(panel.innerHTML, /Открыть репозиторий на GitHub/);
  assert.match(panel.innerHTML, /https:\/\/github\.com\/Pavel-us\/ElectroAssist\/discussions/);
  assert.match(panel.innerHTML, /https:\/\/github\.com\/Pavel-us\/ElectroAssist\/issues\/new\/choose/);
  assert.equal(app.classList.classes.has('open'), true);
}

/* Клик по внешней ссылке перехватывается и открывается через Tauri. */
{
  let prevented = false;
  const event = {
    target: {closest(selector) { return selector === 'a[href]' ? anchor : null; }},
    preventDefault() { prevented = true; }
  };
  listeners.click.forEach(fn => fn(event));
  assert.equal(prevented, true, 'desktop link does not navigate WebView');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].command, 'open_external_url');
  assert.equal(calls[0].payload.url, 'https://github.com/Pavel-us/ElectroAssist');
  assert.equal(sandbox.EAExternalLinks.repo, 'https://github.com/Pavel-us/ElectroAssist');
  assert.equal(sandbox.EAExternalLinks.links.site, 'https://pavel-us.github.io/ElectroAssist/');
  assert.equal(sandbox.EAExternalLinks.links.releases, 'https://github.com/Pavel-us/ElectroAssist/releases');
}

/* В веб-версии ссылка не перехватывается. */
{
  const webListeners = {};
  const webSandbox = {
    console, Date, JSON, Math, Number, String, Object, Array, Error, Promise, RegExp,
    navigator: {userAgent: 'Mozilla/5.0'},
    APP_CONFIG: {repo: 'Pavel-us/ElectroAssist', version: '1.2.0'},
    T: [],
    document: {addEventListener(event, handler) { (webListeners[event] = webListeners[event] || []).push(handler); }, querySelector() { return null; }}
  };
  webSandbox.window = webSandbox;
  vm.createContext(webSandbox);
  vm.runInContext(pilot, webSandbox, {filename: 'pilot.js'});
  let preventedWeb = false;
  const event = {target: {closest(selector) { return selector === 'a[href]' ? anchor : null; }}, preventDefault() { preventedWeb = true; }};
  (webListeners.click || []).forEach(fn => fn(event));
  assert.equal(preventedWeb, false, 'web version keeps normal link navigation');
}

console.log('Внешние ссылки: репозиторий в «О программе» и открытие браузера в desktop — PASS');
