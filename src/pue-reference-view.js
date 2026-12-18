/* Offline PUE reference: панель «Требования ПУЭ к расчёту» и переход в читалку ПУЭ. */
(function(){
'use strict';
const root = typeof window !== 'undefined' ? window : globalThis;
const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const idx = () => root.EAPueIndex || null;
const reader = () => root.EAPueReader || null;
function toolName(id){ try { const list = typeof T !== 'undefined' ? T : (root.T || []); const t = list.find(x => x.id === id); return t ? t.n : id; } catch (e) { return id; } }
function linksFor(tool){ const i = idx(); if (!i || !tool) return {links: [], chapters: []}; return {links: (i.links && i.links[tool.id]) || [], chapters: (i.chapterLinks && i.chapterLinks[tool.id]) || []}; }
function paragraphsFor(toolId){
  if (!toolId) return [];
  const i = idx(); if (!i || !i.links) return [];
  return (i.links[toolId] || []).filter(x => x[0] === 'p').map(x => ({n: x[2], c: x[1], t: x[3], tools: [toolId]}));
}
function tablesFor(toolId){
  if (!toolId) return [];
  const i = idx(); if (!i || !i.links) return [];
  return (i.links[toolId] || []).filter(x => x[0] === 't').map(x => ({id: x[2], c: x[1], cap: x[3], impl: x[4] || null, tools: [toolId]}));
}
function panelHtml(tool, profile){
  if (profile !== 'pue' || !tool) return '';
  const got = linksFor(tool);
  const links = got.links, chapters = got.chapters;
  if (!links.length && !chapters.length) return '';
  const pLinks = links.filter(x => x[0] === 'p');
  const tLinks = links.filter(x => x[0] === 't').sort((a, b) => Number(!!b[4]) - Number(!!a[4]));
  const shownT = tLinks.slice(0, 6), shownP = pLinks.slice(0, 6);
  let body = `<p class="norm-help">${esc('Нормы ПУЭ из действующих глав 6-го и 7-го изданий. Нажмите на пункт или таблицу, чтобы открыть полный текст в ПУЭ.')}</p>`;
  if (shownT.length) {
    body += '<p class="pue-sub">' + esc('Таблицы') + ' (' + tLinks.length + ')</p><ul class="rb-norm-list">'
      + shownT.map(x => `<li><button type="button" class="pue-link" data-pue-chapter="${esc(x[1])}" data-pue-anchor="${esc(x[2])}"><b>${esc(x[3] || ('Таблица ' + x[2]))}</b></button>${x[4] ? ' <span class="pue-impl">' + esc('реализована в расчёте') + '</span>' : ''}</li>`).join('') + '</ul>';
  }
  if (shownP.length) {
    body += '<p class="pue-sub">' + esc('Пункты') + ' (' + pLinks.length + ')</p><ul class="rb-norm-list">'
      + shownP.map(x => `<li><button type="button" class="pue-link" data-pue-chapter="${esc(x[1])}" data-pue-anchor="${esc(x[2])}">${esc(x[3] || ('п. ' + x[2]))}</button></li>`).join('') + '</ul>';
  }
  const total = pLinks.length + tLinks.length;
  if (total > shownP.length + shownT.length) body += `<p class="norm-help">${esc('Показаны первые ' + (shownP.length + shownT.length) + ' из ' + total + '; остальные — в окне ПУЭ.')}</p>`;
  body += `<p><button type="button" class="pue-link" data-pue-tool="${esc(tool.id)}" data-pue-title="${esc(tool.n || '')}">${esc('Открыть требования ПУЭ к этому расчёту')}</button></p>`;
  return `<details class="pue-panel"><summary><b>${esc('Требования ПУЭ, применимые к этому расчёту')}</b> — ${pLinks.length} ${esc('пунктов')}, ${tLinks.length} ${esc('таблиц')}</summary>${body}</details>`;
}
function search(q, chapter, onlyNum, onlyBound){
  const r = reader();
  const si = root.EAPueSearchIndex;
  if (!r || !si) return [];
  const res = r.searchSync(q, {chapter: chapter || '', onlyNumeric: !!onlyNum, onlyBound: !!onlyBound, onlyParagraphs: true});
  return res.filter(e => e.k === 'p').map(e => ({n: e.n || '', c: e.c, t: e.t || '', tools: e.tools || [], k: 'n'}));
}
function openPueReference(opts){
  const r = reader();
  if (r) r.open(opts || {});
}
root.EAPueReferenceView = {open: openPueReference, panelHtml, search, paragraphsFor, tablesFor, toolName};
if (typeof module !== 'undefined' && module.exports) module.exports = root.EAPueReferenceView;
})();
