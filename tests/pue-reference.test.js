'use strict';
// Полный офлайн-справочник ПУЭ (главы 1–7 и приложения): данные, оглавление,
// поиск, привязки к расчётам и панель требований.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const src = path.join(root, 'src');
global.window = global;
require('../src/pue-reference.js');
require(path.join(src, 'pue-index.js'));
require(path.join(src, 'pue-reader.js'));
const V = require(path.join(src, 'pue-reference-view.js'));
const { T } = require(path.join(src, 'core2.js'));
global.T = T;
const I = global.EAPueIndex;
const R = global.EAPueReader;
assert.ok(I && I.chapters.length === 46, '42 главы + 4 приложения');
assert.equal(I.chapters.filter(c => c.type === 'chapter').length, 42);
assert.equal(I.chapters.filter(c => c.type === 'appendix').length, 4);
assert.ok(I.chapters.some(c => c.id === '1.3' && c.edition === '6' && c.tables > 30));
assert.ok(I.chapters.some(c => c.id === '7.1' && c.edition === '7'));
assert.ok(I.chapters.some(c => c.id === '5.3' && c.paragraphs > 50), 'HTML-дыра 5.3 добита из PDF');
assert.ok(I.stats.paragraphs > 3500 && I.stats.tables > 250);
assert.ok(I.meta.statusNote.includes('добровольном порядке'));
// No external URLs in generated client files
for (const f of ['pue-index.js', 'pue-reader.js', 'pue-reference-view.js', 'pue-data-1.js', 'pue-data-2.js', 'pue-data-3.js', 'pue-data-4.js', 'pue-data-5.js', 'pue-data-6.js', 'pue-data-7.js', 'pue-data-app.js', 'pue-search-index.js']) {
  const text = fs.readFileSync(path.join(src, f), 'utf8');
  assert.ok(!/https?:\/\//.test(text), f + ': внешние URL в клиентском модуле');
}
// lazy sections load on demand
R.ensureSection('2', ok => {
  assert.ok(ok, 'раздел 2 загружается');
  const ch = global.EAPueData['2'].find(c => c.id === '2.3');
  assert.ok(ch && ch.id === '2.3' && ch.blocks.length > 50);
  assert.ok(ch.blocks.some(b => b.type === 'p' && b.n === '2.3.40' && b.html.length > 10));
  assert.ok(ch.blocks.some(b => b.type === 't' && b.id && b.html.includes('<table')));
});
R.ensureSection('1', ok => {
  assert.ok(ok);
  const ch = global.EAPueData['1'].find(c => c.id === '1.3');
  assert.ok(ch && ch.blocks.some(b => b.type === 't' && b.id === '1.3.6'));
  assert.ok(ch.blocks.some(b => b.type === 'p' && b.n === '1.3.1'));
});
R.ensureSearch(ok => {
  assert.ok(ok);
  assert.ok(R.searchSync('2.3.40').some(e => e.k === 'p' && e.c === '2.3' && e.id === '2.3.40'));
  assert.ok(R.searchSync('сечение заземл').length > 10);
  assert.ok(R.searchSync('1.3.3').some(e => e.k === 't' && e.c === '1.3' && e.id === '1.3.3'));
  assert.equal(R.searchSync('', {chapter: '3.1', onlyParagraphs: true}).length > 10, true);
  assert.ok(V.search('2.3.40').some(p => p.n === '2.3.40'));
  assert.ok(V.search('заземл', null, false, false).length > 100);
  const ch31 = R.searchSync('', {chapter: '3.1', onlyParagraphs: true}).length;
  assert.equal(V.search('', '3.1').length, ch31, 'фильтр по главе');
});
// table-to-tool bindings and implementation flags
const t211 = V.tablesFor('cable_sizing_full').find(x => x.id === '2.1.1');
assert.ok(t211 && t211.impl === 'cable_sizing_full', 'таблица 2.1.1 привязана к cable_sizing_full');
for (const id of ['cable_sizing_full', 'rcd_type_select', 'uzosel', 'uzotest', 'vl_min_section_pue', 'fire_zone_ip_pue', 'motor_starter_select']) {
  assert.ok(T.some(t => t.id === id), id + ' существует');
  const html = V.panelHtml(T.find(t => t.id === id), 'pue');
  assert.match(html, /Требования ПУЭ, применимые к этому расчёту/, id + ': панель ПУЭ');
  assert.match(html, /data-pue-tool/, id + ': кнопка открытия полного ПУЭ');
}
const cableHtml = V.panelHtml(T.find(t => t.id === 'cable_sizing_full'), 'pue');
assert.match(cableHtml, /Таблица 2\.1\.1/);
assert.match(cableHtml, /реализована в расчёте/);
assert.equal(V.panelHtml(T.find(t => t.id === 'cable_sizing_full'), 'iec'), '', 'ПУЭ скрыт при IEC');
assert.equal(V.panelHtml(T.find(t => t.id === 'cable_sizing_full'), 'vde'), '', 'ПУЭ скрыт при VDE');
assert.equal(V.panelHtml(T.find(t => t.id === 'indmeas'), 'pue'), '', 'нет привязок — нет панели');
const ui = fs.readFileSync(path.join(src, 'ui.js'), 'utf8');
assert.match(ui, /norm-context norm-context-compact/, 'в полях оставлена компактная строка выбора норм');
assert.ok(!/numericLinksHtml|pueReqHtml|iecReqHtml|tableBindingHtml|norm-result-warning/.test(ui), 'старые дублирующие нормативные блоки убраны из ui.js');

// --- Навигация читалки: возврат к пунктам расчёта, история и сохранение прокрутки ---
const named = new Map();
class El {
  constructor(tag){ this.tagName = tag; this.id = ''; this._html = ''; this.children = []; this.listeners = {}; this.scrollTop = 0; this.disabled = false; this.hidden = false; this.value = ''; this.checked = false; this.title = ''; this._map = new Map(); this.scrolled = false;
    const set = new Set();
    this.classList = {add: c => set.add(c), remove: c => set.delete(c), contains: c => set.has(c)};
  }
  set innerHTML(v){
    this._html = String(v);
    if (this.tagName === 'dialog' || this.tagName === 'section' || String(this.className || '').includes('pue-reader-shell')) {
      this._map.clear();
      for (const m of this._html.matchAll(/id="([^"]+)"/g)) { const c = new El('div'); c.id = m[1]; this._map.set(m[1], c); }
    }
    if (this.tagName === 'article') {
      this._map.clear();
      for (const m of this._html.matchAll(/id="([^"]+)"/g)) { const c = new El('p'); c.id = m[1]; this._map.set(m[1], c); }
    }
  }
  get innerHTML(){ return this._html; }
  appendChild(c){ this.children.push(c); if (c.id) named.set(c.id, c); return c; }
  addEventListener(ev, fn){ (this.listeners[ev] || (this.listeners[ev] = [])).push(fn); }
  querySelector(sel){
    if (sel.startsWith('#')) {
      const id = sel.slice(1);
      if (this.tagName === 'article') {
        if (!this._html.includes(`id="${id}"`)) return null;
        if (!this._map.has(id)) this._map.set(id, new El('p'));
        const el = this._map.get(id);
        el.scrolled = false;
        el.scrollIntoView = () => { el.scrolled = true; };
        return el;
      }
      if (this.tagName === 'nav' && id === 'pueNavToc') { const b = new El('button'); b.id = id; return b; }
      return this._map.get(id) || named.get(id) || null;
    }
    return null;
  }
  querySelectorAll(sel){ return sel === '.pue-highlight' ? [...this._map.values()].filter(el => el.classList.contains('pue-highlight')) : []; }
  setAttribute(k, v){ this[k] = v; }
  showModal(){ this.open = true; }
  close(){ this.open = false; }
  scrollTo(){ this.scrollTop = 0; }
}
global.document = {
  head: new El('head'), body: new El('body'), documentElement: new El('html'),
  getElementById(id){ return named.get(id) || null; },
  createElement(tag){ return new El(tag); },
  addEventListener(){},
  querySelector(){ return null; }
};
R.open({tool: 'cable_sizing_full', toolTitle: 'Полный подбор кабеля'});
assert.equal(R.isOpen(), true);
// Из расчёта ПУЭ открывается модальным окном (как вики), приложение не скрывается.
const dialogEl = named.get('pueReaderDialog');
assert.ok(dialogEl && dialogEl.open === true, 'из расчёта открыто модальное окно ПУЭ');
assert.equal(dialogEl.className, 'pue-reader-dialog');
assert.equal(document.body.classList.contains('pue-mode'), false, 'под модальным окном приложение остаётся на месте');
assert.equal(named.get('pueReaderScreen'), undefined, 'полноэкранный контейнер ещё не создан');
const shellEl = named.get('pueReaderShell');
assert.ok(shellEl, 'оболочка читалки создана');
const exitBtn = shellEl.querySelector('#pueReaderExit');
assert.equal(exitBtn.textContent, '← К расчёту', 'из расчёта возврат подписан явно');
const content = shellEl.querySelector('#pueReaderContent');
const crumbs = shellEl.querySelector('#pueReaderCrumbs');
const backBtn = shellEl.querySelector('#pueReaderBack');
const fwdBtn = shellEl.querySelector('#pueReaderForward');
const backTool = shellEl.querySelector('#pueReaderBackTool');
assert.match(content.innerHTML, /требования к расчёту/);
assert.equal(R.canBack(), false);
assert.equal(R.canForward(), false);
assert.equal(backBtn.disabled, true);
assert.equal(fwdBtn.disabled, true);
assert.equal(backTool.hidden, true, 'в списке расчёта контекстная кнопка скрыта');
assert.match(crumbs.innerHTML, /Требования к расчёту/);

R.navigate({mode: 'chapter', chapter: '2.1', anchor: '2.1.1', scroll: 0});
assert.match(content.innerHTML, /id="pue-2\.1\.1"/);
assert.equal(R.canBack(), true);
assert.equal(backBtn.disabled, false);
assert.equal(backTool.hidden, false, 'из главы видна кнопка возврата к пунктам расчёта');
assert.match(backTool.title, /Полный подбор кабеля/);
assert.match(crumbs.innerHTML, /data-pue-crumb="0"/);
assert.match(crumbs.innerHTML, /Гл\. 2\.1 · 2\.1\.1/);

// Переход по якорю той же главы не создаёт лишнюю запись истории.
R.navigate({mode: 'chapter', chapter: '2.1', anchor: '2.1.2', scroll: 0});
assert.match(content.innerHTML, /id="pue-2\.1\.2"/, 'якорь внутри главы обновлён');
R.back();
assert.match(content.innerHTML, /требования к расчёту/, 'один шаг назад возвращает к списку расчёта');
assert.equal(backTool.hidden, true);
assert.equal(fwdBtn.disabled, false);
R.forward();
assert.match(content.innerHTML, /id="pue-2\.1\.2"/, 'вперёд возвращает в прочитанный пункт');

// Прокрутка списка пунктов сохраняется при возврате из главы.
R.back();
content.scrollTop = 321;
R.navigate({mode: 'chapter', chapter: '2.3', anchor: null, scroll: 0});
assert.match(content.innerHTML, /id="pue-2\.3\.40"/);
assert.equal(content.scrollTop, 0);
assert.equal(R.back(), true);
assert.match(content.innerHTML, /требования к расчёту/);
assert.equal(content.scrollTop, 321, 'позиция прокрутки списка восстановлена');

// Контекстная кнопка возвращает к списку расчёта сразу из поиска.
R.open({tool: 'uzosel', toolTitle: 'Подбор УЗО'});
R.navigate({mode: 'search', query: 'заземл', chapter: '', onlyBound: false, onlyTables: false, scroll: 0});
assert.match(content.innerHTML, /Поиск по ПУЭ: «заземл»/);
assert.equal(backTool.hidden, false);
R.navigate({mode: 'search', query: 'заземление', chapter: '', onlyBound: false, onlyTables: false, scroll: 0});
R.back();
assert.match(content.innerHTML, /требования к расчёту/, 'уточнение запроса не копит историю поиска');
R.forward();
assert.match(content.innerHTML, /Поиск по ПУЭ: «заземление»/);
assert.equal(R.backToTool(), true);
assert.match(content.innerHTML, /требования к расчёту/);
assert.equal(backTool.hidden, true);

// Хлебные крошки и оглавление.
R.open({modal: false});
assert.match(content.innerHTML, /Правила устройства электроустановок/);
const screenEl = named.get('pueReaderScreen');
assert.ok(screenEl && screenEl.hidden === false, 'справочник открывается полноэкранным разделом');
assert.equal(document.body.classList.contains('pue-mode'), true, 'рабочая область скрыта под экраном ПУЭ');
assert.equal(dialogEl.open, false, 'модальное окно закрыто при переходе в полноэкранный режим');
assert.equal(exitBtn.textContent, '← В приложение', 'из справки возврат в приложение');
assert.equal(R.closeScreen(), true);
assert.equal(R.isOpen(), false);
assert.equal(screenEl.hidden, true);
assert.equal(document.body.classList.contains('pue-mode'), false);
// Карточка справочника открывает полноэкранный раздел явно.
assert.match(fs.readFileSync(path.join(src, 'pue-reader.js'), 'utf8'), /\[data-pue-reader\][^}]*open\(\{modal: false\}\)/s);
R.navigate({mode: 'chapter', chapter: '1.3', anchor: null, scroll: 0});
assert.match(content.innerHTML, /id="pue-t-1\.3\.6"/);
R.back();
assert.match(content.innerHTML, /Правила устройства электроустановок/, 'возврат к оглавлению');
assert.equal(crumbs.innerHTML.includes('data-pue-crumb'), false);

console.log(`ПУЭ: ${I.chapters.length} глав/приложений, ${I.stats.paragraphs} абзацев, ${I.stats.tables} таблиц, ${I.stats.images} изображений, ${Object.keys(I.links).length} инструментов с привязками — PASS`);
