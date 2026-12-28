'use strict';
/* Android: приложение только проверяет новый релиз через GitHub API и
 * предлагает скачать APK в браузере. Внутри приложения APK не скачивается и
 * не устанавливается — решение остаётся за пользователем. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const pilot = fs.readFileSync(path.join(ROOT, 'src', 'pilot.js'), 'utf8');
const tauri = JSON.parse(fs.readFileSync(path.join(ROOT, 'src-tauri', 'tauri.conf.json'), 'utf8'));
const buildDocs = fs.readFileSync(path.join(ROOT, 'docs', 'BUILD.md'), 'utf8');

function makeSandbox({version, tagName}) {
  const listeners = {};
  const calls = [];
  const fetched = [];
  const panel = {innerHTML: ''};
  const app = {classList: {classes: new Set(), add(c) { this.classes.add(c); }}};
  const statusEl = {textContent: '', innerHTML: ''};
  const installBtn = {hidden: true, textContent: '', disabled: false};
  let banner = null;
  const release = {
    tag_name: tagName,
    body: 'Исправления следующей версии',
    assets: [{
      name: 'ElectroAssist-Android-arm64-release.apk',
      browser_download_url: 'https://github.com/Pavel-us/ElectroAssist/releases/download/' + tagName + '/ElectroAssist-Android-arm64-release.apk'
    }]
  };
  const sandbox = {
    console, Date, JSON, Math, Number, String, Object, Array, Error, Promise, RegExp,
    navigator: {userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36'},
    EA_ANDROID_APP: true,
    APP_CONFIG: {
      repo: 'Pavel-us/ElectroAssist', version,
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
    fetch(url, options) {
      fetched.push({url, options});
      return Promise.resolve({ok: true, status: 200, json: () => Promise.resolve(release)});
    },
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
        if (selector === '#updateStatus') return statusEl;
        if (selector === '#updInstallInAbout') return installBtn;
        if (selector === '#updateBanner') return banner;
        return null;
      },
      createElement() {
        const node = {
          id: '', className: '', innerHTML: '', attrs: {},
          setAttribute(name, value) { this.attrs[name] = value; },
          remove() { if (banner === node) banner = null; }
        };
        return node;
      },
      body: {appendChild(node) { banner = node; }},
      addEventListener(type, handler) { (listeners[type] = listeners[type] || []).push(handler); }
    }
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(pilot, sandbox, {filename: 'pilot.js'});
  const clickButton = id => {
    const event = {target: {closest(selector) { return selector === 'button' ? {id} : null; }}};
    (listeners.click || []).forEach(handler => handler(event));
  };
  return {sandbox, listeners, calls, fetched, panel, statusEl, installBtn, clickButton, getBanner: () => banner};
}

const flush = async () => {
  await new Promise(resolve => setImmediate(resolve));
  await new Promise(resolve => setImmediate(resolve));
};

(async () => {
  /* 1. Новая версия: баннер и кнопка «Скачать APK», без установки из приложения. */
  {
    const ctx = makeSandbox({version: '1.2.5', tagName: 'v1.2.6'});
    ctx.clickButton('ab');
    assert.match(ctx.panel.innerHTML, /<span>Платформа<\/span><b>Android<\/b>/, 'About показывает платформу Android');
    assert.match(ctx.panel.innerHTML, /Скачать APK/, 'в «О программе» есть кнопка скачивания APK');
    ctx.clickButton('updCheck');
    await flush();
    assert.equal(ctx.fetched.length, 1, 'выполнен один запрос к GitHub API');
    assert.equal(ctx.fetched[0].url, 'https://api.github.com/repos/Pavel-us/ElectroAssist/releases/latest');
    assert.equal(ctx.calls.length, 0, 'проверка не вызывает десктопный check_update');
    assert.ok(ctx.getBanner(), 'показан баннер доступного обновления');
    assert.match(ctx.getBanner().innerHTML, /Доступно обновление ElectroAssist 1\.2\.6/);
    assert.match(ctx.getBanner().innerHTML, /Скачать APK/);
    assert.equal(ctx.statusEl.innerHTML, 'Доступно обновление 1.2.6');
    assert.equal(ctx.installBtn.hidden, false);
    assert.equal(ctx.installBtn.textContent, 'Скачать APK 1.2.6');

    ctx.clickButton('updInstall');
    await flush();
    assert.equal(ctx.calls.length, 1, 'нажатие открывает ссылку через системный браузер');
    assert.equal(ctx.calls[0].command, 'open_external_url');
    assert.equal(ctx.calls[0].payload.url, 'https://github.com/Pavel-us/ElectroAssist/releases/download/v1.2.6/ElectroAssist-Android-arm64-release.apk');
    assert.ok(!ctx.calls.some(call => call.command === 'install_update'), 'приложение не запускает установку APK само');

    ctx.clickButton('updDismiss');
    assert.equal(ctx.getBanner(), null, 'баннер можно скрыть');
  }

  /* 2. Установлена последняя версия: баннера нет. */
  {
    const ctx = makeSandbox({version: '1.2.6', tagName: 'v1.2.6'});
    ctx.clickButton('ab');
    ctx.clickButton('updCheck');
    await flush();
    assert.equal(ctx.fetched.length, 1);
    assert.equal(ctx.getBanner(), null, 'для актуальной версии баннер не показывается');
    assert.equal(ctx.statusEl.textContent, 'Установлена последняя версия');
    assert.equal(ctx.installBtn.hidden, true);
  }

  /* 3. CSP разрешает только нужный запрос к GitHub API; нативный opener доступен. */
  assert.match(tauri.app.security.csp, /connect-src[^;]*https:\/\/api\.github\.com/, 'CSP разрешает запрос к GitHub API');
  assert.ok(pilot.includes('https://api.github.com/repos/'), 'Android проверяет последний релиз через GitHub API');
  assert.ok(pilot.includes("ElectroAssist-Android-arm64-release.apk"), 'ссылка ведёт на APK из релиза');
  assert.match(buildDocs, /Android проверяет последний опубликованный релиз через GitHub API/, 'BUILD.md описывает проверку обновлений на Android');
  assert.ok(!/REQUEST_INSTALL_PACKAGES/.test(pilot), 'JS не запрашивает установку APK из приложения');

  console.log('Android-обновление: проверка GitHub API, баннер и ссылка на APK без автоустановки — PASS');
})().catch(error => {
  console.error(error);
  process.exit(1);
});
