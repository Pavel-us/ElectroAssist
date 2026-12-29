/* ElectroAssist — встроенная читалка документов из плагинов-библиотек.
 *
 * Движок чтения, оглавления, поиска и якорей находится в программе. Плагины
 * поставляют только документы (разделы, абзацы, списки, таблицы, изображения).
 * Весь текст экранируется; исполняемый HTML/JS из плагинов не поддерживается.
 * Без включённого плагина с capability "library" читалка не открывается.
 */
(function(root, factory){
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.EALibraryReader = api;
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this), function(root){
  'use strict';
  const DIALOG_ID = 'eaLibraryDialog';
  const IMAGE_DATA_RE = /^data:image\/(?:png|jpeg|jpg|gif|webp|svg\+xml);base64,[a-z0-9+/=\s]+$/i;
  let state = {pluginId: '', documentId: '', sectionId: '', query: ''};

  function esc(value){
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function pluginApi(){
    if (root && root.EAPlugins) return root.EAPlugins;
    if (typeof require === 'function') { try { return require('./plugins.js'); } catch (_) {} }
    return null;
  }
  function entries(){ const api = pluginApi(); return api && typeof api.libraryEntries === 'function' ? api.libraryEntries() : []; }
  function hasContent(){ return entries().length > 0; }
  function norm(value){ return String(value == null ? '' : value).toLocaleLowerCase('ru').replace(/ё/g, 'е').replace(/\s+/g, ' ').trim(); }
  function safeId(value){ return String(value == null ? '' : value).replace(/[^a-z0-9_-]+/gi, '-'); }
  function anchorId(pluginId, documentId, sectionId){ return `ea-lib-${safeId(pluginId)}-${safeId(documentId)}-${safeId(sectionId)}`; }

  function blockToText(block){
    if (!block || typeof block !== 'object') return '';
    if (typeof block.text === 'string') return block.text;
    if (Array.isArray(block.items)) return block.items.join('\n');
    if (Array.isArray(block.columns) && Array.isArray(block.rows)) return [block.columns.join(' | ')].concat(block.rows.map(row => (row || []).join(' | '))).join('\n');
    if (block.type === 'image') return [block.alt || '', block.caption || ''].filter(Boolean).join(' ');
    return '';
  }
  function sectionText(section){ return [section.title || ''].concat((section.blocks || []).map(blockToText)).join('\n'); }
  function searchLibrary(query){
    const q = norm(query);
    if (q.length < 2) return [];
    const out = [];
    for (const entry of entries()) {
      const doc = entry.document || {};
      const titleMatch = norm(doc.title).includes(q) || norm(doc.subtitle).includes(q) || (doc.tags || []).some(tag => norm(tag).includes(q));
      for (const section of doc.sections || []) {
        const haystack = norm(sectionText(section));
        const index = haystack.indexOf(q);
        if (index < 0 && !titleMatch) continue;
        const raw = sectionText(section);
        const rawIndex = norm(raw).indexOf(q);
        const sourceText = rawIndex >= 0 ? raw.slice(Math.max(0, rawIndex - 45), rawIndex + q.length + 75) : (section.title || doc.title || '');
        out.push({
          pluginId: entry.pluginId, documentId: doc.id, key: entry.key,
          documentTitle: doc.title, sectionId: section.id, sectionTitle: section.title || '',
          snippet: sourceText.replace(/\s+/g, ' ').trim()
        });
        if (out.length >= 50) return out;
      }
    }
    return out;
  }

  function renderBlock(block){
    if (!block || typeof block !== 'object') return '';
    switch (block.type) {
      case 'paragraph': return `<p class="ea-lib-p">${esc(block.text || '')}</p>`;
      case 'note': return `<div class="ea-lib-note" role="note">${esc(block.text || '')}</div>`;
      case 'list': return `<ul class="ea-lib-list">${(block.items || []).map(item => `<li>${esc(item)}</li>`).join('')}</ul>`;
      case 'table': {
        const cols = Array.isArray(block.columns) ? block.columns : [];
        const rows = Array.isArray(block.rows) ? block.rows : [];
        const head = cols.map(col => `<th>${esc(col)}</th>`).join('');
        const body = rows.map(row => `<tr>${cols.map((_, i) => `<td>${esc((row || [])[i] || '')}</td>`).join('')}</tr>`).join('');
        return `<div class="ea-lib-table-wrap"><table class="ea-lib-table"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
      }
      case 'image': {
        const src = String(block.src || '');
        if (!IMAGE_DATA_RE.test(src)) return '';
        const caption = block.caption ? `<figcaption>${esc(block.caption)}</figcaption>` : '';
        return `<figure class="ea-lib-figure"><img src="${esc(src)}" alt="${esc(block.alt || '')}" loading="lazy">${caption}</figure>`;
      }
      default: return '';
    }
  }
  function renderDocumentHtml(entry){
    if (!entry || !entry.document) return '';
    const doc = entry.document;
    const meta = [
      entry.pluginName ? `Плагин: ${entry.pluginName}${entry.pluginVersion ? ' ' + entry.pluginVersion : ''}` : '',
      doc.author ? `Автор: ${doc.author}` : '',
      doc.edition ? `Редакция: ${doc.edition}` : '',
      doc.source ? `Источник: ${doc.source}` : ''
    ].filter(Boolean);
    const toc = (doc.sections || []).map((section, index) => `<li><a href="#${anchorId(entry.pluginId, doc.id, section.id)}" data-ea-lib-section="${esc(section.id)}">${esc(section.title || section.id)}</a></li>`).join('');
    const sections = (doc.sections || []).map(section => {
      const anchor = anchorId(entry.pluginId, doc.id, section.id);
      const blocks = (section.blocks || []).map(renderBlock).join('');
      return `<section class="ea-lib-section" id="${anchor}" data-section-id="${esc(section.id)}">` +
        (section.title ? `<h3>${esc(section.title)}</h3>` : '') + blocks + '</section>';
    }).join('');
    return `<article class="ea-lib-article" data-plugin-id="${esc(entry.pluginId)}" data-document-id="${esc(doc.id)}">` +
      `<header class="ea-lib-doc-head"><h2>${esc(doc.title)}</h2>` +
      (doc.subtitle ? `<p class="ea-lib-doc-subtitle">${esc(doc.subtitle)}</p>` : '') +
      (meta.length ? `<p class="ea-lib-doc-meta">${meta.map(esc).join(' · ')}</p>` : '') + '</header>' +
      (toc ? `<details class="ea-lib-toc" open><summary>Содержание</summary><ol>${toc}</ol></details>` : '') +
      `<div class="ea-lib-sections">${sections}</div></article>`;
  }

  function docListHtml(){
    const all = entries();
    if (!all.length) return '<p class="ea-lib-empty">Нет подключённых документов. Установите плагин-библиотеку в настройках.</p>';
    const groups = new Map();
    for (const entry of all) {
      if (!groups.has(entry.pluginId)) groups.set(entry.pluginId, {name: entry.pluginName, version: entry.pluginVersion, items: []});
      groups.get(entry.pluginId).items.push(entry);
    }
    return Array.from(groups.values()).map(group =>
      `<div class="ea-lib-group"><div class="ea-lib-group-title">${esc(group.name)} <small>${esc(group.version || '')}</small></div>` +
      group.items.map(entry => {
        const active = entry.pluginId === state.pluginId && entry.document.id === state.documentId;
        return `<button type="button" class="ea-lib-doc-link${active ? ' on' : ''}" data-ea-lib-doc="${esc(entry.document.id)}" data-ea-lib-plugin="${esc(entry.pluginId)}">` +
          `<b>${esc(entry.document.title)}</b>${entry.document.edition ? `<small>${esc(entry.document.edition)}</small>` : ''}</button>`;
      }).join('') + '</div>'
    ).join('');
  }
  function searchResultsHtml(){
    const results = searchLibrary(state.query);
    if (!state.query.trim()) return docListHtml();
    if (!results.length) return '<p class="ea-lib-empty">Ничего не найдено.</p>';
    return results.map(item =>
      `<button type="button" class="ea-lib-result" data-ea-lib-result data-plugin-id="${esc(item.pluginId)}" data-document-id="${esc(item.documentId)}" data-section-id="${esc(item.sectionId)}">` +
      `<b>${esc(item.documentTitle)}${item.sectionTitle ? ' — ' + esc(item.sectionTitle) : ''}</b><small>${esc(item.snippet)}</small></button>`
    ).join('');
  }
  function currentEntry(){
    return entries().find(entry => entry.pluginId === state.pluginId && entry.document.id === state.documentId) || null;
  }
  function renderReader(){
    const d = typeof document !== 'undefined' ? document.getElementById(DIALOG_ID) : null;
    if (!d) return;
    const list = d.querySelector('#eaLibList'), content = d.querySelector('#eaLibContent'), search = d.querySelector('#eaLibSearch');
    if (list) list.innerHTML = searchResultsHtml();
    if (search && search.value !== state.query) search.value = state.query;
    const entry = currentEntry();
    if (!entry) {
      if (content) content.innerHTML = '<div class="ea-lib-empty">Выберите документ из списка слева.</div>';
      return;
    }
    if (content) {
      content.innerHTML = renderDocumentHtml(entry);
      const target = state.sectionId ? content.querySelector(`[data-section-id="${String(state.sectionId).replace(/"/g, '')}"]`) : null;
      if (target) {
        target.classList.add('ea-lib-target');
        if (typeof target.scrollIntoView === 'function') target.scrollIntoView({block: 'start'});
      } else if (typeof content.scrollTo === 'function') {
        content.scrollTo(0, 0);
      }
    }
  }
  function bindDialog(d){
    if (d.dataset.bound === '1') return;
    d.dataset.bound = '1';
    d.addEventListener('click', event => {
      const target = event.target && event.target.closest ? event.target.closest('button, a') : null;
      if (!target) {
        if (event.target === d) d.close();
        return;
      }
      if (target.hasAttribute('data-ea-lib-close')) { d.close(); return; }
      if (target.hasAttribute('data-ea-lib-doc')) {
        state.pluginId = target.getAttribute('data-ea-lib-plugin') || '';
        state.documentId = target.getAttribute('data-ea-lib-doc') || '';
        state.sectionId = '';
        renderReader();
        return;
      }
      if (target.hasAttribute('data-ea-lib-result')) {
        state.pluginId = target.getAttribute('data-plugin-id') || '';
        state.documentId = target.getAttribute('data-document-id') || '';
        state.sectionId = target.getAttribute('data-section-id') || '';
        state.query = '';
        renderReader();
        return;
      }
      if (target.hasAttribute('data-ea-lib-section')) {
        event.preventDefault();
        const sid = target.getAttribute('data-ea-lib-section') || '';
        state.sectionId = sid;
        renderReader();
      }
    });
    const search = d.querySelector('#eaLibSearch');
    if (search) search.addEventListener('input', () => { state.query = search.value; renderReader(); });
  }
  function ensureDialog(){
    if (typeof document === 'undefined' || !document.body) return null;
    let d = document.getElementById(DIALOG_ID);
    if (d) return d;
    d = document.createElement('dialog');
    d.id = DIALOG_ID;
    d.className = 'ea-library-dialog';
    d.innerHTML = '<div class="ea-lib-shell"><header class="ea-lib-head"><div><h2>Библиотека</h2><p class="ea-lib-sub">Документы из подключённых плагинов</p></div>' +
      '<button type="button" class="ea-lib-close" data-ea-lib-close aria-label="Закрыть">✕</button></header>' +
      '<div class="ea-lib-layout"><aside class="ea-lib-sidebar"><input id="eaLibSearch" type="search" placeholder="Поиск по библиотеке…" aria-label="Поиск по библиотеке" autocomplete="off">' +
      '<div id="eaLibList" class="ea-lib-list"></div></aside><main id="eaLibContent" class="ea-lib-content"></main></div></div>';
    document.body.appendChild(d);
    bindDialog(d);
    return d;
  }
  function openLibrary(options){
    const opts = options || {};
    const all = entries();
    if (!all.length) return false;
    let entry = null;
    if (opts.pluginId || opts.documentId) {
      entry = all.find(item => item.pluginId === (opts.pluginId || item.pluginId) && (!opts.documentId || item.document.id === opts.documentId)) || null;
    }
    if (!entry) entry = all.find(item => item.pluginId === state.pluginId && item.document.id === state.documentId) || all[0];
    if (!entry) return false;
    state.pluginId = entry.pluginId;
    state.documentId = entry.document.id;
    state.sectionId = opts.sectionId || opts.anchor || '';
    state.query = '';
    const d = ensureDialog();
    if (!d) return false;
    if (d.open) d.close();
    d.showModal();
    renderReader();
    return true;
  }
  function openReference(ref){
    const api = pluginApi();
    const resolved = api && typeof api.resolveReference === 'function' ? api.resolveReference(ref) : null;
    if (!resolved) return false;
    return openLibrary({pluginId: resolved.pluginId, documentId: resolved.documentId, sectionId: resolved.sectionId});
  }
  function close(){ const d = typeof document !== 'undefined' ? document.getElementById(DIALOG_ID) : null; if (d && d.open) d.close(); }
  function linkHtml(ref, label){
    const api = pluginApi();
    const resolved = api && typeof api.resolveReference === 'function' ? api.resolveReference(ref) : null;
    if (!resolved) return '';
    return `<button type="button" class="ea-lib-open-link" data-ea-lib-open data-lib-plugin="${esc(resolved.pluginId)}" data-lib-document="${esc(resolved.documentId)}" data-lib-section="${esc(resolved.sectionId || '')}">${esc(label || 'Открыть в библиотеке')}</button>`;
  }
  if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('click', event => {
      const target = event.target && event.target.closest ? event.target.closest('[data-ea-lib-open]') : null;
      if (!target) return;
      event.preventDefault();
      const pluginId = target.getAttribute('data-lib-plugin') || '';
      const documentId = target.getAttribute('data-lib-document') || '';
      const sectionId = target.getAttribute('data-lib-section') || '';
      if (pluginId && documentId) openLibrary({pluginId, documentId, sectionId});
    });
  }

  return {
    DIALOG_ID, hasContent, entries, searchLibrary, renderDocumentHtml, anchorId,
    openLibrary, openReference, close, linkHtml, _searchLibrary: searchLibrary, _renderBlock: renderBlock
  };
});
