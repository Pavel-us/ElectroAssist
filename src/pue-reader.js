/* ElectroAssist — читалка ПУЭ: оглавление, полный текст по разделам (лениво),
 * поиск по пунктам/таблицам и переход из результатов расчётов к нужной норме. */
(function(root){
'use strict';
const esc = v => String(v == null ? '' : v).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const DATA_LOADERS = {
  '1': function(){ return require('./pue-data-1.js'); },
  '2': function(){ return require('./pue-data-2.js'); },
  '3': function(){ return require('./pue-data-3.js'); },
  '4': function(){ return require('./pue-data-4.js'); },
  '5': function(){ return require('./pue-data-5.js'); },
  '6': function(){ return require('./pue-data-6.js'); },
  '7': function(){ return require('./pue-data-7.js'); },
  'app': function(){ return require('./pue-data-app.js'); }
};
function index(){ return root.EAPueIndex || null; }
function data(){ return root.EAPueData || (root.EAPueData = {}); }
function sectionOfChapter(cid){
  const idx = index();
  if (!idx) return null;
  const ch = (idx.chapters || []).find(c => c.id === cid);
  return ch ? ch.section : (String(cid).startsWith('app') ? 'app' : String(cid).split('.')[0]);
}
function chapterMeta(cid){ const idx = index(); return idx ? (idx.chapters || []).find(c => c.id === cid) : null; }
function ensureSection(sec, cb){
  const d = data();
  if (d[sec]) { cb(true); return; }
  if (typeof require === 'function') {
    try { if (DATA_LOADERS[sec]) DATA_LOADERS[sec](); cb(!!data()[sec]); }
    catch (e) { console.error(e); cb(false); }
    return;
  }
  const waiters = root.__pueSectionWaiters || (root.__pueSectionWaiters = {});
  if (waiters[sec]) { waiters[sec].push(cb); return; }
  waiters[sec] = [cb];
  if (typeof document === 'undefined') { cb(false); return; }
  const script = document.createElement('script');
  script.src = 'pue-data-' + sec + '.js';
  script.async = true;
  const finish = ok => {
    const list = (root.__pueSectionWaiters || {})[sec] || [];
    delete (root.__pueSectionWaiters || {})[sec];
    list.forEach(fn => { try { fn(ok && !!data()[sec]); } catch (e) { console.error(e); } });
  };
  script.onload = () => finish(true);
  script.onerror = () => finish(false);
  (document.head || document.body || document.documentElement).appendChild(script);
}
function ensureSearch(cb){
  if (root.EAPueSearchIndex) { cb(true); return; }
  if (typeof require === 'function') {
    try { require('./pue-search-index.js'); cb(!!root.EAPueSearchIndex); }
    catch (e) { console.error(e); cb(false); }
    return;
  }
  const waiters = root.__pueSearchWaiters || (root.__pueSearchWaiters = []);
  if (waiters.length) { waiters.push(cb); return; }
  waiters.push(cb);
  if (typeof document === 'undefined') { cb(false); return; }
  const script = document.createElement('script');
  script.src = 'pue-search-index.js';
  script.async = true;
  const finish = ok => {
    const list = root.__pueSearchWaiters || [];
    root.__pueSearchWaiters = null;
    list.forEach(fn => { try { fn(ok && !!root.EAPueSearchIndex); } catch (e) { console.error(e); } });
  };
  script.onload = () => finish(true);
  script.onerror = () => finish(false);
  (document.head || document.body || document.documentElement).appendChild(script);
}

function normQ(text){ return String(text || '').toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim(); }
function words(text){ return normQ(text).split(/[^a-zа-я0-9]+/).filter(w => w.length >= 2); }
function tokenPrefix(word){
  if (word.length >= 6) return word.slice(0, -2);
  if (word.length >= 4) return word.slice(0, -1);
  return word;
}
function searchSync(query, options){
  const si = root.EAPueSearchIndex;
  if (!si) return [];
  const o = options || {};
  const entries = si.entries || [];
  const tokens = si.tokens || {};
  const q = normQ(query);
  const chapter = o.chapter ? String(o.chapter) : '';
  const onlyNum = !!o.onlyNumeric;
  const onlyBound = !!o.onlyBound;
  const onlyTables = !!o.onlyTables;
  const onlyParagraphs = !!o.onlyParagraphs;
  const pass = e => {
    if (chapter && e.c !== chapter) return false;
    if (onlyTables && e.k !== 't') return false;
    if (onlyParagraphs && e.k !== 'p') return false;
    if (onlyNum && !(e.k === 'p' && e.n)) return false;
    if (onlyBound && !((e.tools && e.tools.length) || e.impl)) return false;
    return true;
  };
  if (!q) return entries.filter(pass).map(e => Object.assign({}, e));
  // exact number match first
  const exact = [];
  if (/^\d+\.\d+\.\d+$/.test(q) || /^п?\d+(?:\.\d+)+$/i.test(q)) {
    const num = q.replace(/^п/i, '');
    for (const e of entries) {
      if (!pass(e)) continue;
      if ((e.k === 'p' && e.n === num) || (e.k === 't' && String(e.id) === num)) exact.push(Object.assign({}, e));
    }
  }
  if (exact.length) return exact;
  const qw = words(q);
  if (!qw.length) return exact;
  const sets = [];
  for (const w of qw) {
    const pref = tokenPrefix(w);
    const keys = Object.keys(tokens);
    const hit = new Set();
    for (const tok of keys) {
      if (tok === w || (pref.length >= 2 && tok.startsWith(pref))) {
        for (const idx of tokens[tok] || []) hit.add(idx);
      }
    }
    if (!hit.size) return exact;
    sets.push(hit);
  }
  sets.sort((a, b) => a.size - b.size);
  let common = [...sets[0]];
  for (let i = 1; i < sets.length; i++) common = common.filter(x => sets[i].has(x));
  const seen = new Set(exact.map(e => e.k + ':' + e.c + ':' + e.id));
  const matched = [];
  for (const idx of common) {
    const e = entries[idx];
    if (!e || !pass(e)) continue;
    const key = e.k + ':' + e.c + ':' + e.id;
    if (seen.has(key)) continue;
    seen.add(key);
    matched.push(Object.assign({}, e));
  }
  return exact.concat(matched);
}
function highlightSnippet(text, query){
  const raw = esc(text || '');
  const q = normQ(query);
  if (!q) return raw;
  const terms = words(q).map(tokenPrefix).filter(x => x.length >= 2).sort((a,b) => b.length - a.length);
  if (!terms.length) return raw;
  let out = raw;
  const re = new RegExp('(' + terms.map(t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')', 'gi');
  return out.replace(re, '<mark>$1</mark>');
}

let dlg = null, state = null;
function ensureStyle(){
  if (typeof document === 'undefined' || document.getElementById('pueReaderStyle')) return;
  const st = document.createElement('style');
  st.id = 'pueReaderStyle';
  st.textContent = '.pue-reader-dialog{width:min(1280px,98vw);height:min(92vh,960px);max-width:98vw;max-height:94vh;padding:0;border:1px solid var(--bd);border-radius:15px;background:var(--bg);color:var(--tx);box-shadow:0 24px 90px #0006;overflow:hidden;box-sizing:border-box}'
    + '.pue-reader-dialog::backdrop{background:#101827bb;backdrop-filter:blur(3px)}'
    + '.pue-reader-shell{display:grid;grid-template-rows:auto auto minmax(0,1fr);height:100%;min-height:0;background:var(--bg)}'
    + '.pue-reader-head{display:flex;align-items:center;gap:12px;padding:12px 18px;border-bottom:1px solid var(--bd);background:var(--sf)}'
    + '.pue-reader-title{min-width:0;flex:1 1 auto}.pue-reader-title h2{margin:0;font-size:19px;line-height:1.25}.pue-reader-title p{margin:3px 0 0;font-size:12px;color:var(--mu)}'
    + '.pue-reader-close{flex:0 0 auto;min-width:38px;min-height:38px;padding:4px 10px;border:1px solid var(--bd);border-radius:10px;background:var(--sf);color:var(--tx);font-size:16px;cursor:pointer}'
    + '.pue-reader-tools{display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:9px 14px;border-bottom:1px solid var(--bd);background:var(--sf)}'
    + '.pue-reader-tools input[type="search"]{flex:1 1 240px;min-width:0;padding:8px 11px;border:1px solid var(--bd);border-radius:9px;background:var(--bg);color:var(--tx);font:inherit;font-size:13px}'
    + '.pue-reader-tools select,.pue-reader-tools button{padding:7px 9px;border:1px solid var(--bd);border-radius:8px;background:var(--bg);color:var(--tx);font:inherit;font-size:12px}'
    + '.pue-reader-tools label{display:inline-flex;align-items:center;gap:4px;font-size:12px;color:var(--mu);white-space:nowrap}'
    + '.pue-reader-body{display:grid;grid-template-columns:minmax(230px,300px) minmax(0,1fr);min-height:0;overflow:hidden}'
    + '.pue-reader-nav{overflow:auto;border-right:1px solid var(--bd);padding:10px;background:var(--sf)}'
    + '.pue-reader-nav .pue-nav-sec{font-size:11px;text-transform:uppercase;letter-spacing:.05em;color:var(--mu);padding:9px 7px 4px}'
    + '.pue-reader-nav button{display:block;width:100%;text-align:left;border:0;border-radius:7px;background:transparent;color:var(--tx);padding:6px 8px;margin:1px 0;font-size:12px;line-height:1.35;cursor:pointer}'
    + '.pue-reader-nav button:hover,.pue-reader-nav button.active{background:color-mix(in srgb,var(--ac) 13%,var(--sf));color:var(--ac)}'
    + '.pue-reader-nav button small{display:block;color:var(--mu);font-size:10.5px;font-weight:400}'
    + '.pue-reader-content{min-width:0;overflow:auto;padding:18px clamp(14px,3vw,32px) 36px;line-height:1.55;overflow-wrap:anywhere}'
    + '.pue-reader-content h2{font-size:22px;margin:0 0 8px}.pue-reader-content h3{font-size:16px;margin:20px 0 8px}.pue-reader-content h4{font-size:14px;margin:16px 0 6px}'
    + '.pue-p{margin:7px 0;font-size:14px}.pue-p:target,.pue-highlight{background:color-mix(in srgb,var(--ac) 16%,transparent);border-radius:5px;padding:4px 5px;margin-left:-5px}'
    + '.pue-table-wrap{margin:12px 0 16px;border:1px solid var(--bd);border-radius:9px;overflow:auto;background:var(--sf)}'
    + '.pue-table-cap{padding:8px 10px;font-weight:600;font-size:13px;border-bottom:1px solid var(--bd);background:var(--bg)}'
    + '.pue-table{width:100%;border-collapse:collapse;font-size:12px;min-width:420px}'
    + '.pue-table th,.pue-table td{border:1px solid var(--bd);padding:5px 7px;vertical-align:top;text-align:left;overflow-wrap:anywhere}'
    + '.pue-table th{background:var(--bg);font-weight:600}'
    + '.pue-img{max-width:100%;height:auto;display:inline-block;vertical-align:middle}'
    + '.pue-img-missing{color:var(--mu);font-size:12px}'
    + '.pue-reader-meta{font-size:12px;color:var(--mu);margin:0 0 10px}'
    + '.pue-toc-section{margin:12px 0}.pue-toc-section h3{margin:0 0 4px}.pue-toc-list{columns:2;column-gap:26px}'
    + '.pue-toc-list button{display:block;width:100%;text-align:left;border:0;background:transparent;color:var(--ac);padding:4px 0;font-size:13px;cursor:pointer}'
    + '.pue-reader-chapter-index{margin:8px 0 14px;border:1px solid var(--bd);border-radius:8px;padding:8px 10px;background:var(--sf);font-size:12px}'
    + '.pue-reader-chapter-index a{color:var(--ac);cursor:pointer;margin-right:10px;text-decoration:underline}'
    + '.pue-result{border:1px solid var(--bd);border-radius:9px;padding:9px 11px;margin:8px 0;background:var(--sf)}'
    + '.pue-result button{border:0;background:transparent;color:var(--ac);text-align:left;padding:0;font:inherit;font-size:13px;font-weight:600;cursor:pointer}'
    + '.pue-result .pue-result-meta{font-size:11.5px;color:var(--mu);margin-top:3px}.pue-result p{margin:5px 0 0;font-size:12.5px}'
    + '.pue-result mark{background:color-mix(in srgb,var(--wn) 35%,transparent);color:var(--tx);border-radius:3px}'
    + '.pue-note{border-left:4px solid var(--ac);background:var(--sf);padding:9px 11px;margin:10px 0;font-size:12.5px;border-radius:7px}'
    + '.pue-reader-content .pue-tools-line{font-size:11.5px;color:var(--mu);margin:6px 0 0}'
    + '@media(max-width:760px){.pue-reader-dialog{width:100vw;max-width:100vw;height:100dvh;max-height:100dvh;border-radius:0;border:0}.pue-reader-body{grid-template-columns:1fr;grid-template-rows:minmax(110px,24vh) minmax(0,1fr)}.pue-reader-nav{border-right:0;border-bottom:1px solid var(--bd);display:flex;flex-wrap:wrap;gap:4px;align-items:flex-start}.pue-reader-nav .pue-nav-sec{width:100%;padding:5px 4px 1px}.pue-reader-nav button{width:auto;max-width:100%}.pue-toc-list{columns:1}.pue-reader-content{padding:14px 12px 28px}.pue-reader-head{padding:9px 11px}.pue-reader-title h2{font-size:16px}.pue-reader-title p{display:none}.pue-reader-tools{padding:7px 9px}}';
  document.head.appendChild(st);
}
function ensureDialog(){
  if (dlg || typeof document === 'undefined') return dlg;
  ensureStyle();
  dlg = document.createElement('dialog');
  dlg.id = 'pueReaderDialog';
  dlg.className = 'pue-reader-dialog';
  dlg.innerHTML = '<div class="pue-reader-shell">'
    + '<div class="pue-reader-head"><div class="pue-reader-title"><h2>ПУЭ — Правила устройства электроустановок</h2><p id="pueReaderSub"></p></div>'
    + '<button type="button" class="pue-reader-close" data-pue-close aria-label="Закрыть ПУЭ">✕</button></div>'
    + '<div class="pue-reader-tools"><input id="pueReaderSearch" type="search" placeholder="Поиск: 2.3.40 или слова, например «сечение заземл»" autocomplete="off" aria-label="Поиск по ПУЭ">'
    + '<select id="pueReaderChapter" aria-label="Глава"><option value="">Все главы</option></select>'
    + '<label><input type="checkbox" id="pueReaderBound"> только связанные с расчётами</label>'
    + '<label><input type="checkbox" id="pueReaderTables"> только таблицы</label>'
    + '<button type="button" id="pueReaderHome">Оглавление</button></div>'
    + '<div class="pue-reader-body"><nav class="pue-reader-nav" id="pueReaderNav" aria-label="Содержание ПУЭ"></nav><article class="pue-reader-content" id="pueReaderContent"></article></div>'
    + '</div>';
  document.body.appendChild(dlg);
  dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
  const close = e => { const b = e.target.closest && e.target.closest('[data-pue-close]'); if (b) { e.preventDefault(); dlg.close(); } };
  dlg.addEventListener('click', close);
  const search = dlg.querySelector('#pueReaderSearch');
  let timer = null;
  const runSearch = () => {
    const q = search.value.trim();
    if (!q) { if (state && state.chapter) openChapter(state.chapter, null, true); else showToc(); return; }
    showSearch(q);
  };
  search.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(runSearch, 180); });
  search.addEventListener('keydown', e => { if (e.key === 'Enter') { clearTimeout(timer); runSearch(); } });
  dlg.querySelector('#pueReaderChapter').addEventListener('change', () => { if (search.value.trim()) showSearch(search.value.trim()); });
  dlg.querySelector('#pueReaderBound').addEventListener('change', () => { if (search.value.trim()) showSearch(search.value.trim()); });
  dlg.querySelector('#pueReaderTables').addEventListener('change', () => { if (search.value.trim()) showSearch(search.value.trim()); });
  dlg.querySelector('#pueReaderHome').addEventListener('click', () => { search.value = ''; showToc(); });
  dlg.addEventListener('click', e => {
    const btn = e.target.closest && e.target.closest('[data-pue-go]');
    if (btn) {
      e.preventDefault();
      openChapter(btn.getAttribute('data-pue-go'), btn.getAttribute('data-pue-anchor') || null);
      return;
    }
    const anchor = e.target.closest && e.target.closest('[data-pue-anchor]');
    if (anchor) {
      e.preventDefault();
      openChapter(anchor.getAttribute('data-pue-chapter'), anchor.getAttribute('data-pue-anchor'));
    }
  });
  return dlg;
}
function renderNav(active){
  const nav = dlg && dlg.querySelector('#pueReaderNav');
  const idx = index();
  if (!nav || !idx) return;
  const groups = [];
  const sections = [['1','Раздел 1. Общие правила'],['2','Раздел 2. Канализация электроэнергии'],['3','Раздел 3. Защита и автоматика'],['4','Раздел 4. Распределительные устройства и подстанции'],['5','Раздел 5. Электросиловые установки'],['6','Раздел 6. Электрическое освещение'],['7','Раздел 7. Электрооборудование специальных установок'],['app','Приложения']];
  for (const [sec, title] of sections) {
    const chs = idx.chapters.filter(c => c.section === sec);
    if (!chs.length) continue;
    groups.push('<div class="pue-nav-sec">' + esc(title) + '</div>');
    for (const c of chs) {
      groups.push(`<button type="button" data-pue-go="${esc(c.id)}" class="${active === c.id ? 'active' : ''}">${esc(c.id)} ${esc(c.title)}<small>${esc(c.edition ? (c.edition + '-е изд.') : (c.type === 'appendix' ? 'приложение' : ''))}${c.paragraphs ? ' · ' + c.paragraphs + ' п.' : ''}${c.tables ? ' · ' + c.tables + ' табл.' : ''}</small></button>`);
    }
  }
  nav.innerHTML = '<button type="button" id="pueNavToc">⌂ Оглавление ПУЭ</button>' + groups.join('');
  const tocBtn = nav.querySelector('#pueNavToc');
  if (tocBtn) tocBtn.addEventListener('click', () => { const s = dlg.querySelector('#pueReaderSearch'); if (s) s.value = ''; showToc(); });
}
function showToc(){
  if (!dlg) return;
  const idx = index();
  const content = dlg.querySelector('#pueReaderContent');
  const nav = dlg.querySelector('#pueReaderNav');
  if (!idx || !content) return;
  renderNav(null);
  if (nav) nav.querySelectorAll('button').forEach(b => b.classList.remove('active'));
  state = {mode: 'toc', chapter: null};
  const select = dlg.querySelector('#pueReaderChapter');
  if (select) {
    select.innerHTML = '<option value="">Все главы</option>' + idx.chapters.map(c => `<option value="${esc(c.id)}">${esc(c.id)} ${esc(c.title)}</option>`).join('');
    select.value = '';
  }
  const meta = idx.meta || {};
  let html = `<h2>Правила устройства электроустановок (ПУЭ)</h2><p class="pue-reader-meta">${esc(meta.edition || '')} · ${esc(meta.sourceName || '')}</p><div class="pue-note">${esc(meta.statusNote || '')}</div>`;
  const sections = [['1','Раздел 1. Общие правила'],['2','Раздел 2. Канализация электроэнергии'],['3','Раздел 3. Защита и автоматика'],['4','Раздел 4. Распределительные устройства и подстанции'],['5','Раздел 5. Электросиловые установки'],['6','Раздел 6. Электрическое освещение'],['7','Раздел 7. Электрооборудование специальных установок'],['app','Приложения']];
  for (const [sec, title] of sections) {
    const chs = idx.chapters.filter(c => c.section === sec);
    if (!chs.length) continue;
    html += `<section class="pue-toc-section"><h3>${esc(title)}</h3><div class="pue-toc-list">`;
    for (const c of chs) html += `<button type="button" data-pue-go="${esc(c.id)}">${esc(c.id)}. ${esc(c.title)} <small>${esc(c.edition ? '(' + c.edition + '-е изд.)' : '')}</small></button>`;
    html += '</div></section>';
  }
  html += `<p class="pue-reader-meta">Глав: ${idx.chapters.length} · пунктов: ${(idx.stats && idx.stats.paragraphs) || '—'} · таблиц: ${(idx.stats && idx.stats.tables) || '—'}. Текст перенесён из открытой сводной публикации действующих глав 6-го и 7-го изданий; проверяйте актуальность и смежные ГОСТ/СП.</p>`;
  content.innerHTML = html;
  content.scrollTop = 0;
}
function showSearch(q){
  if (!dlg) return;
  const content = dlg.querySelector('#pueReaderContent');
  const search = dlg.querySelector('#pueReaderSearch');
  const chapterSel = dlg.querySelector('#pueReaderChapter');
  const onlyBound = dlg.querySelector('#pueReaderBound');
  const onlyTables = dlg.querySelector('#pueReaderTables');
  if (content) content.innerHTML = '<p class="pue-empty">Загрузка поискового индекса ПУЭ…</p>';
  ensureSearch(ok => {
    if (!ok) { if (content) content.innerHTML = '<p class="pue-empty">Поисковый индекс ПУЭ не загружен.</p>'; return; }
    state = {mode: 'search', query: q};
    renderNav(null);
    if (search && search.value !== q) search.value = q;
    const opts = {chapter: chapterSel ? chapterSel.value : '', onlyBound: !!(onlyBound && onlyBound.checked), onlyTables: !!(onlyTables && onlyTables.checked)};
    const found = searchSync(q, opts);
    const idx = index();
    if (!content) return;
    let html = `<h2>Поиск по ПУЭ: «${esc(q)}»</h2><p class="pue-reader-meta">Найдено: ${found.length}${found.length > 200 ? ' (показаны первые 200)' : ''}</p>`;
    if (!found.length) html += '<div class="pue-note">Ничего не найдено. Проверьте запрос, выбранную главу и фильтры.</div>';
    for (const e of found.slice(0, 200)) {
      const ch = idx ? idx.chapters.find(c => c.id === e.c) : null;
      const title = e.k === 't' ? (e.t ? e.t.split(/(?<=\.)\s/)[0] : ('Таблица ' + e.id)) : (e.n ? ('ПУЭ ' + e.n) : ('ПУЭ, глава ' + e.c));
      const anchor = e.id;
      html += `<div class="pue-result"><button type="button" data-pue-chapter="${esc(e.c)}" data-pue-anchor="${esc(anchor)}">${esc(title.length > 140 ? title.slice(0, 140) + '…' : title)}</button>`
        + `<div class="pue-result-meta">${esc(e.c)} ${esc(ch ? ch.title : '')}${e.k === 't' ? ' · таблица' : ''}${e.tools && e.tools.length ? ' · связан с расчётами' : ''}${e.impl ? ' · реализована в расчёте' : ''}</div>`
        + `<p>${highlightSnippet(e.t || '', q)}</p></div>`;
    }
    content.innerHTML = html;
    content.scrollTop = 0;
  });
}
function openChapter(cid, anchor, fromSearch){
  if (!dlg) return;
  const sec = sectionOfChapter(cid);
  const content = dlg.querySelector('#pueReaderContent');
  if (!sec) { if (content) content.innerHTML = '<p class="pue-empty">Глава ПУЭ не найдена.</p>'; return; }
  if (content) content.innerHTML = '<p class="pue-empty">Загрузка главы ' + esc(cid) + '…</p>';
  ensureSection(sec, ok => {
    if (!ok) { if (content) content.innerHTML = '<p class="pue-empty">Не удалось загрузить текст раздела ' + esc(sec) + '.</p>'; return; }
    const list = data()[sec] || [];
    const ch = list.find(c => c.id === cid);
    if (!ch) { if (content) content.innerHTML = '<p class="pue-empty">Глава ' + esc(cid) + ' не найдена в разделе.</p>'; return; }
    state = {mode: 'chapter', chapter: cid, anchor: anchor || null};
    const meta = chapterMeta(cid) || {};
    renderNav(cid);
    const select = dlg.querySelector('#pueReaderChapter');
    if (select) select.value = cid;
    const blocks = ch.blocks || [];
    let inner = '';
    const tocLinks = [];
    for (const b of blocks) {
      if (b.type === 'h') {
        const lvl = Math.min(4, Math.max(3, Number(b.level) || 3));
        inner += `<h${lvl}>${esc(b.text || '')}</h${lvl}>`;
      } else if (b.type === 'p') {
        const id = b.id || b.n || '';
        if (b.n) tocLinks.push(`<a data-pue-anchor="${esc(id)}" data-pue-chapter="${esc(cid)}">${esc(b.n)}</a>`);
        inner += `<p class="pue-p" id="pue-${esc(id)}">${b.html || esc(b.text || '')}</p>`;
      } else if (b.type === 't') {
        const cap = b.caption || ('Таблица ' + (b.id || ''));
        const tid = b.id || '';
        inner += `<div class="pue-table-wrap" id="pue-t-${esc(tid)}"><div class="pue-table-cap">${esc(cap)}${b.impl ? ' <span class="pue-impl">— реализована в расчёте</span>' : ''}</div>${b.html || ''}</div>`;
        if (b.tools && b.tools.length) inner += `<p class="pue-tools-line">Связано с расчётами: ${esc(b.tools.length)} поз.</p>`;
      } else {
        inner += `<div class="pue-block">${b.html || ''}</div>`;
      }
    }
    let html = `<h2>${esc(cid)}. ${esc(ch.title || meta.title || '')}</h2>`
      + `<p class="pue-reader-meta">${esc(meta.edition ? meta.edition + '-е издание' : '')}${meta.paragraphs ? ' · пунктов: ' + meta.paragraphs : ''}${meta.tables ? ' · таблиц: ' + meta.tables : ''}</p>`;
    if (tocLinks.length) html += `<details class="pue-reader-chapter-index"><summary>Содержание главы (${tocLinks.length} пунктов)</summary><div style="margin-top:6px">${tocLinks.join(' ')}</div></details>`;
    html += inner;
    content.innerHTML = html;
    content.scrollTop = 0;
    // scroll to anchor
    if (anchor) {
      const el = content.querySelector('#pue-' + (typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(anchor) : anchor))
        || content.querySelector('#pue-t-' + (typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(anchor) : anchor));
      if (el) {
        el.classList.add('pue-highlight');
        if (typeof el.scrollIntoView === 'function') el.scrollIntoView({block: 'start'});
      }
    }
  });
}
function showForTool(toolId, title){
  if (!dlg) return;
  const idx = index();
  const content = dlg.querySelector('#pueReaderContent');
  if (!idx || !content) return;
  state = {mode: 'tool', tool: toolId};
  renderNav(null);
  const links = (idx.links && idx.links[toolId]) || [];
  const chapters = (idx.chapterLinks && idx.chapterLinks[toolId]) || [];
  let html = `<h2>ПУЭ: требования к расчёту${title ? ' «' + esc(title) + '»' : ''}</h2><p class="pue-reader-meta">Показаны пункты и таблицы ПУЭ, связанные с этим расчётом. Нажмите на строку, чтобы открыть полный текст в ПУЭ.</p>`;
  if (!links.length && !chapters.length) {
    html += '<div class="pue-note">Для этого расчёта отдельные пункты ПУЭ не привязаны. Откройте оглавление или воспользуйтесь поиском.</div>';
  } else {
    if (chapters.length) {
      html += '<h3>Главы</h3>';
      for (const c of chapters) {
        const meta = chapterMeta(c.c) || {};
        html += `<div class="pue-result"><button type="button" data-pue-chapter="${esc(c.c)}" data-pue-anchor="">${esc(c.c)}. ${esc(c.title || meta.title || '')}</button><div class="pue-result-meta">${esc(meta.edition ? meta.edition + '-е издание' : '')}${c.tables ? ' · таблиц: ' + c.tables : ''}</div></div>`;
      }
    }
    if (links.length) {
      html += `<h3>Пункты и таблицы (${links.length})</h3>`;
      for (const it of links) {
        const kind = it[0], cid = it[1], id = it[2], label = it[3], impl = it[4];
        const ch = chapterMeta(cid);
        const titleText = kind === 't' ? (label || ('Таблица ' + id)) : (label || ('п. ' + id));
        html += `<div class="pue-result"><button type="button" data-pue-chapter="${esc(cid)}" data-pue-anchor="${esc(id)}">${esc(titleText)}</button>`
          + `<div class="pue-result-meta">${esc(cid)} ${esc(ch ? ch.title : '')}${kind === 't' ? ' · таблица' : ' · пункт'}${impl ? ' · реализована в расчёте' : ''}</div></div>`;
      }
    }
  }
  content.innerHTML = html;
  content.scrollTop = 0;
  const search = dlg.querySelector('#pueReaderSearch');
  if (search) search.value = '';
}
function open(opts){
  if (typeof document === 'undefined') return;
  const idx = index();
  if (!idx) return;
  ensureDialog();
  const o = opts || {};
  const sub = dlg.querySelector('#pueReaderSub');
  if (sub) sub.textContent = (idx.meta && (idx.meta.edition || '')) + ' · действующие главы 6-го и 7-го изданий';
  const search = dlg.querySelector('#pueReaderSearch');
  if (search) search.value = '';
  if (!dlg.open) { try { dlg.showModal(); } catch (e) { dlg.setAttribute('open', ''); } }
  if (o.tool) showForTool(o.tool, o.toolTitle || '');
  else if (o.query) { if (search) search.value = o.query; showSearch(o.query); }
  else if (o.chapter) openChapter(o.chapter, o.anchor || null);
  else showToc();
}
// Global click hooks: "ПУЭ" card in references, buttons in calculation results and panels.
if (typeof document !== 'undefined' && document.addEventListener) {
  document.addEventListener('click', e => {
    const t = e.target;
    if (!t || !t.closest) return;
    if (t.closest('#pueReaderDialog')) return;
    if (t.closest('[data-pue-reader]')) { e.preventDefault(); open({}); return; }
    const tool = t.closest('[data-pue-tool]');
    if (tool) {
      e.preventDefault();
      const id = tool.getAttribute('data-pue-tool');
      const title = tool.getAttribute('data-pue-title') || tool.getAttribute('data-tool-title') || '';
      open({tool: id, toolTitle: title});
      return;
    }
    const go = t.closest('[data-pue-chapter][data-pue-anchor]');
    if (go) {
      e.preventDefault();
      open({chapter: go.getAttribute('data-pue-chapter'), anchor: go.getAttribute('data-pue-anchor') || null});
    }
  }, true);
}
root.EAPueReader = {
  open, openForTool: (id, title) => open({tool: id, toolTitle: title}),
  openChapter: (cid, anchor) => open({chapter: cid, anchor: anchor}),
  searchSync, ensureSection, ensureSearch, tokenPrefix, sectionOfChapter, chapterMeta
};
if (typeof module !== 'undefined' && module.exports) module.exports = root.EAPueReader;
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
