/* ElectroAssist — офлайн-заполнение DOCX-шаблонов протоколов.
 * Использует вендорный fflate (ZIP) и XML-подстановку без внешних сервисов.
 * Текст, таблицы, повторяемые строки, изображения (логотип, подписи, печать).
 */
(function(root){
'use strict';
const IMAGE_TOKENS = {
  logo: {widthMm: 34, maxHeightMm: 22, name: 'logo'},
  engineer_signature: {widthMm: 30, maxHeightMm: 12, name: 'signature'},
  assistant_signature: {widthMm: 30, maxHeightMm: 12, name: 'signature'},
  chief_signature: {widthMm: 30, maxHeightMm: 12, name: 'signature'},
  supervisor_signature: {widthMm: 30, maxHeightMm: 12, name: 'signature'},
  stamp_image: {widthMm: 36, maxHeightMm: 36, name: 'stamp'}
};
const NS_A = 'http' + '://schemas.openxmlformats.org/drawingml/2006/main';
const NS_PIC = 'http' + '://schemas.openxmlformats.org/drawingml/2006/picture';
const NS_WP = 'http' + '://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing';
const NS_R = 'http' + '://schemas.openxmlformats.org/officeDocument/2006/relationships';
const REL_IMAGE = 'http' + '://schemas.openxmlformats.org/officeDocument/2006/relationships/image';

function lib(){
  if (root.fflate) return root.fflate;
  if (typeof require === 'function') {
    try { return require('./fflate-vendor.js'); } catch (e) { /* browser */ }
  }
  throw new Error('fflate не загружен');
}
function manifest(){
  if (root.EAProtocolTemplates) return root.EAProtocolTemplates;
  if (typeof require === 'function') {
    try { require('./protocol-templates-index.js'); } catch (e) { /* browser */ }
  }
  return root.EAProtocolTemplates || null;
}
function templateMeta(id){
  const m = manifest();
  const built = m && m.templates ? m.templates.find(t => t.id === id) || null : null;
  if (built) return built;
  if (root.EAProtocolCustomTemplates && typeof root.EAProtocolCustomTemplates.getMeta === 'function') return root.EAProtocolCustomTemplates.getMeta(id);
  return null;
}
function base64ToBytes(b64){
  if (typeof Buffer !== 'undefined') return new Uint8Array(Buffer.from(b64, 'base64'));
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
function bytesToBase64(bytes){
  if (typeof Buffer !== 'undefined') return Buffer.from(bytes).toString('base64');
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
function ensureTemplateData(cb){
  if (root.EAProtocolTemplateData) { if (cb) cb(true); return true; }
  if (typeof require === 'function') {
    try { require('./protocol-templates-data.js'); } catch (e) { /* browser */ }
    if (cb) cb(!!root.EAProtocolTemplateData);
    return !!root.EAProtocolTemplateData;
  }
  if (typeof document === 'undefined') { if (cb) cb(false); return false; }
  const waiters = root.__eaProtocolTemplateWaiters || (root.__eaProtocolTemplateWaiters = []);
  waiters.push(cb);
  if (waiters.length > 1) return false;
  const script = document.createElement('script');
  script.src = 'protocol-templates-data.js';
  script.async = true;
  const done = ok => {
    const list = root.__eaProtocolTemplateWaiters || [];
    root.__eaProtocolTemplateWaiters = null;
    list.forEach(fn => { try { if (fn) fn(ok && !!root.EAProtocolTemplateData); } catch (e) { console.error(e); } });
  };
  script.onload = () => done(true);
  script.onerror = () => done(false);
  (document.head || document.body || document.documentElement).appendChild(script);
  return false;
}
function templateBytes(id){
  if (root.EAProtocolCustomTemplates && typeof root.EAProtocolCustomTemplates.getItem === 'function') {
    const item = root.EAProtocolCustomTemplates.getItem(id);
    if (item && item.base64) return base64ToBytes(item.base64);
  }
  ensureTemplateData();
  const d = root.EAProtocolTemplateData;
  const b64 = d && d.files && d.files[id];
  if (!b64) throw new Error('Шаблон не найден: ' + id);
  return base64ToBytes(b64);
}
function escXml(v){
  return String(v == null ? '' : v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function xmlText(v){
  const raw = escXml(v);
  return raw.replace(/\r?\n/g, '</w:t><w:br/><w:t xml:space="preserve">');
}
function hasFieldValue(values, key){
  const v = values && values[key];
  return v !== undefined && v !== null && String(v).trim() !== '';
}
function expandConditionals(xml, values){
  let out = String(xml || ''), guard = 0;
  while (guard++ < 20 && out.indexOf('{{#if ') >= 0) {
    const next = out.replace(/\{\{#if ([a-zA-Z0-9_]+)\}\}((?:(?!\{\{#if )[\s\S])*?)\{\{\/if\}\}/g, (m, key, body) => {
      const parts = body.split('{{else}}');
      return hasFieldValue(values, key) ? parts[0] : (parts[1] || '');
    });
    if (next === out) break;
    out = next;
  }
  return out;
}
function ensureTableCellParagraphs(xml){
  return xml.replace(/<w:tc\b[^>]*>[\s\S]*?<\/w:tc>/g, cell => {
    if (/<w:p\b/.test(cell)) return cell;
    return cell.replace(/<\/w:tc>$/, '<w:p/></w:tc>');
  });
}
function applyConditionals(xml, values){
  // Opening tag не должен совпадать с самозакрывающимся <w:p/>: иначе захватываются следующие абзацы.
  const out = xml.replace(/<w:p\b(?:(?!\/>)[^>])*>[\s\S]*?<\/w:p>/g, para => {
    if (para.indexOf('{{#if ') < 0) return para;
    const evaluated = expandConditionals(para, values);
    const text = (evaluated.match(/<w:t[^>]*>([\s\S]*?)<\/w:t>/g) || []).map(x => x.replace(/<[^>]+>/g, '')).join('');
    const hasObject = /<w:drawing\b|<w:br\b|<w:tab\b|<w:pict\b|<w:fldChar\b/.test(evaluated);
    if (!text.trim() && !hasObject) return '';
    return evaluated;
  });
  return ensureTableCellParagraphs(out);
}
function paragraphProps(para){
  const m = /<w:pPr>[\s\S]*?<\/w:pPr>/.exec(para);
  return m ? m[0] : '';
}
function tokenRunProps(para, key){
  const runs = para.match(/<w:r\b[^>]*>[\s\S]*?<\/w:r>/g) || [];
  const run = runs.find(r => r.includes('{{' + key + '}}')) || runs[0] || '';
  const m = /<w:rPr>[\s\S]*?<\/w:rPr>/.exec(run);
  return m ? m[0] : '';
}
function cleanParagraphProps(pPr){
  return pPr
    .replace(/<w:tabs>[\s\S]*?<\/w:tabs>/g, '')
    .replace(/<w:spacing\b[^>]*\/>/g, '')
    .replace(/<w:ind\b[^>]*\/>/g, '');
}
function withListIndent(pPr, left, hanging){
  const tabs = '<w:tabs><w:tab w:val="left" w:pos="' + left + '"/></w:tabs>';
  const ind = '<w:ind w:left="' + left + '" w:hanging="' + hanging + '"/>';
  if (!pPr) return '<w:pPr>' + tabs + ind + '</w:pPr>';
  let inner = pPr.replace(/^<w:pPr>/, '').replace(/<\/w:pPr>$/, '');
  const before = inner.indexOf('<w:jc');
  const rpr = inner.indexOf('<w:rPr');
  const at = before >= 0 ? before : rpr;
  if (at >= 0) inner = inner.slice(0, at) + tabs + ind + inner.slice(at);
  else inner += tabs + ind;
  return '<w:pPr>' + inner + '</w:pPr>';
}
function withFirstLineIndent(pPr, firstLine){
  const ind = '<w:ind w:firstLine="' + firstLine + '"/>';
  if (!pPr) return '<w:pPr>' + ind + '</w:pPr>';
  let inner = pPr.replace(/^<w:pPr>/, '').replace(/<\/w:pPr>$/, '');
  const jc = inner.indexOf('<w:jc');
  const rpr = inner.indexOf('<w:rPr');
  const at = jc >= 0 ? jc : rpr;
  if (at >= 0) inner = inner.slice(0, at) + ind + inner.slice(at);
  else inner += ind;
  return '<w:pPr>' + inner + '</w:pPr>';
}
/* Списки записей в одном документе: нумерованные заголовки получают
 * висячий отступ и табуляцию, как автоматическая нумерация Word; абзацы
 * результатов служебной записки — красную строку 12,5 мм. */
function expandListFields(xml, values){
  const listFields = /^(memo_results|result_summary|calc_summary_block)$/;
  return xml.replace(/<w:p\b(?:(?!\/>)[^>])*>[\s\S]*?<\/w:p>/g, para => {
    if (para.indexOf('{{') < 0) return para;
    const text = (para.match(/<w:t[^>]*>([\s\S]*?)<\/w:t>/g) || []).map(x => x.replace(/<[^>]+>/g, '')).join('').trim();
    const m = /^\{\{([a-zA-Z0-9_]+)\}\}$/.exec(text);
    if (!m || !listFields.test(m[1])) return para;
    const key = m[1];
    const value = values && values[key];
    if (value === undefined || value === null || String(value).trim() === '') return '';
    const lines = String(value).replace(/\r\n?/g, '\n').split('\n');
    const hasNumbered = lines.some(line => /^\s*\d+\.\s/.test(line));
    if (!hasNumbered && !(key === 'memo_results' && lines.length > 1)) return para;
    const basePPr = paragraphProps(para);
    const baseRPr = tokenRunProps(para, key);
    const firstLine = /<w:ind\b[^>]*w:firstLine="(\d+)"/.exec(basePPr);
    const start = firstLine ? Number(firstLine[1]) : 0;
    const hanging = 340;
    const cleanPPr = cleanParagraphProps(basePPr);
    const out = lines.map(line => {
      const numbered = /^\s*(\d+)\.\s+(.*)$/.exec(line);
      if (numbered) {
        const pPr = withListIndent(cleanPPr, start + hanging, hanging);
        return '<w:p>' + pPr + '<w:r>' + baseRPr + '<w:t>' + escXml(numbered[1]) + '.</w:t><w:tab/>'
          + '<w:t xml:space="preserve">' + escXml(numbered[2]) + '</w:t></w:r></w:p>';
      }
      if (!line.trim()) return '<w:p>' + cleanPPr + '</w:p>';
      const pPr = key === 'memo_results' && start > 0 ? withFirstLineIndent(cleanPPr, start) : cleanPPr;
      return '<w:p>' + pPr + '<w:r>' + baseRPr + '<w:t xml:space="preserve">' + xmlText(line) + '</w:t></w:r></w:p>';
    });
    return out.join('');
  });
}
function replaceTokens(xml, values){
  const conditioned = applyConditionals(xml, values || {});
  const expanded = expandListFields(conditioned, values || {});
  const preserved = expanded.replace(/<w:t(?![^>]*\bxml:space=)([^>]*)>([^<]*\{\{[a-zA-Z0-9_]+\}\}[^<]*)<\/w:t>/g, '<w:t$1 xml:space="preserve">$2</w:t>');
  return preserved.replace(/\{\{([a-zA-Z0-9_]+)\}\}/g, (m, key) => {
    if (Object.prototype.hasOwnProperty.call(values, key) && values[key] !== undefined && values[key] !== null) {
      return xmlText(values[key]);
    }
    return '';
  });
}
function parseImageData(img){
  if (!img) return null;
  let bytes, mime = img.mime || '';
  if (img.bytes) bytes = img.bytes instanceof Uint8Array ? img.bytes : new Uint8Array(img.bytes);
  else if (img.dataUrl) {
    const m = /^data:([^;,]+)?(;base64)?,(.*)$/s.exec(String(img.dataUrl));
    if (!m) return null;
    mime = mime || m[1] || 'image/png';
    bytes = m[2] ? base64ToBytes(m[3]) : new Uint8Array(Buffer.from(decodeURIComponent(m[3]), 'binary'));
  } else if (img.base64) {
    bytes = base64ToBytes(img.base64);
  } else return null;
  if (!bytes || !bytes.length) return null;
  if (!mime) mime = bytes[0] === 0x89 && bytes[1] === 0x50 ? 'image/png' : 'image/jpeg';
  const ext = /png/i.test(mime) ? 'png' : /jpe?g/i.test(mime) ? 'jpeg' : null;
  if (!ext) return null;
  let w = Number(img.widthPx) || 0, h = Number(img.heightPx) || 0;
  if ((!w || !h) && ext === 'png' && bytes.length > 24) {
    w = ((bytes[16] << 24) | (bytes[17] << 16) | (bytes[18] << 8) | bytes[19]) >>> 0;
    h = ((bytes[20] << 24) | (bytes[21] << 16) | (bytes[22] << 8) | bytes[23]) >>> 0;
  }
  if ((!w || !h) && ext === 'jpeg') {
    let i = 2;
    while (i < bytes.length - 9) {
      if (bytes[i] !== 0xff) { i++; continue; }
      const marker = bytes[i + 1];
      if (marker >= 0xc0 && marker <= 0xc3) {
        h = (bytes[i + 5] << 8) | bytes[i + 6];
        w = (bytes[i + 7] << 8) | bytes[i + 8];
        break;
      }
      const len = (bytes[i + 2] << 8) | bytes[i + 3];
      if (len < 2) break;
      i += 2 + len;
    }
  }
  return {bytes, mime, ext, widthPx: w, heightPx: h, widthMm: Number(img.widthMm) || 0, heightMm: Number(img.heightMm) || 0};
}
function anchoredDrawingXml(rid, cx, cy, idx, name, posH, posV){
  return '<w:r><w:drawing><wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="' + (251658240 + idx) + '" behindDoc="0" locked="0" layoutInCell="1" allowOverlap="1" xmlns:wp="' + NS_WP + '">'
    + '<wp:simplePos x="0" y="0"/>'
    + '<wp:positionH relativeFrom="column"><wp:posOffset>' + Math.round(posH) + '</wp:posOffset></wp:positionH>'
    + '<wp:positionV relativeFrom="paragraph"><wp:posOffset>' + Math.round(posV) + '</wp:posOffset></wp:positionV>'
    + '<wp:extent cx="' + cx + '" cy="' + cy + '"/>'
    + '<wp:effectExtent l="0" t="0" r="0" b="0"/>'
    + '<wp:wrapNone/>'
    + '<wp:docPr id="' + (300 + idx) + '" name="' + escXml(name) + '"/>'
    + '<wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="' + NS_A + '" noChangeAspect="1"/></wp:cNvGraphicFramePr>'
    + '<a:graphic xmlns:a="' + NS_A + '"><a:graphicData uri="' + NS_PIC + '"><pic:pic xmlns:pic="' + NS_PIC + '">'
    + '<pic:nvPicPr><pic:cNvPr id="' + (300 + idx) + '" name="' + escXml(name) + '"/><pic:cNvPicPr/></pic:nvPicPr>'
    + '<pic:blipFill><a:blip xmlns:r="' + NS_R + '" r:embed="' + rid + '"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>'
    + '<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="' + cx + '" cy="' + cy + '"/></a:xfrm>'
    + '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic>'
    + '</wp:anchor></w:drawing></w:r>';
}
function drawingXml(rid, cx, cy, idx, name){
  return '<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0" xmlns:wp="' + NS_WP + '">'
    + '<wp:extent cx="' + cx + '" cy="' + cy + '"/><wp:docPr id="' + (100 + idx) + '" name="' + escXml(name) + '"/>'
    + '<wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="' + NS_A + '" noChangeAspect="1"/></wp:cNvGraphicFramePr>'
    + '<a:graphic xmlns:a="' + NS_A + '"><a:graphicData uri="' + NS_PIC + '"><pic:pic xmlns:pic="' + NS_PIC + '">'
    + '<pic:nvPicPr><pic:cNvPr id="' + (100 + idx) + '" name="' + escXml(name) + '"/><pic:cNvPicPr/></pic:nvPicPr>'
    + '<pic:blipFill><a:blip xmlns:r="' + NS_R + '" r:embed="' + rid + '"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>'
    + '<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="' + cx + '" cy="' + cy + '"/></a:xfrm>'
    + '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic>'
    + '</wp:inline></w:drawing></w:r>';
}
function applyImages(xml, images, relsState, meta){
  const manualInsertTokens = new Set(['engineer_signature', 'assistant_signature', 'chief_signature', 'supervisor_signature', 'stamp_image']);
  let out = xml;
  let idx = 0;
  for (const token of Object.keys(IMAGE_TOKENS)) {
    const imgSpec = manualInsertTokens.has(token) ? null : images[token];
    const parsed = parseImageData(imgSpec);
    if (!parsed) {
      // Удаляем абзац только если в нём нет другого текста/объектов; иначе убираем сам токен.
      const paraRe = new RegExp('<w:p\\b(?:(?!\\/>)[^>])*>(?:(?!<\\/w:p>)[\\s\\S])*\\{\\{' + token + '\\}\\}(?:(?!<\\/w:p>)[\\s\\S])*<\\/w:p>', 'g');
      const tokenRe = new RegExp('\\{\\{' + token + '\\}\\}', 'g');
      out = out.replace(paraRe, para => {
        const without = para.replace(tokenRe, '');
        const text = (without.match(/<w:t[^>]*>([\s\S]*?)<\/w:t>/g) || []).map(x => x.replace(/<[^>]+>/g, '')).join('');
        const hasObject = /<w:drawing\b|<w:pict\b|<w:fldChar\b/.test(without);
        return (!text.trim() && !hasObject) ? '' : para;
      });
      out = out.replace(tokenRe, '');
      continue;
    }
    const cfg = IMAGE_TOKENS[token];
    let widthMm = parsed.widthMm || Number(imgSpec.widthMm) || cfg.widthMm;
    let heightMm = parsed.heightMm || Number(imgSpec.heightMm) || 0;
    if (!heightMm) {
      if (parsed.widthPx > 0 && parsed.heightPx > 0) heightMm = widthMm * parsed.heightPx / parsed.widthPx;
      else heightMm = widthMm * 0.45;
    }
    if (cfg.maxHeightMm && heightMm > cfg.maxHeightMm) {
      widthMm = widthMm * cfg.maxHeightMm / heightMm;
      heightMm = cfg.maxHeightMm;
    }
    const memoSignature = meta && meta.id === 'universalnaya_zapiska' && token === 'engineer_signature';
    if (memoSignature && heightMm > 9) {
      widthMm = widthMm * 9 / heightMm;
      heightMm = 9;
    }
    const cx = Math.round(widthMm * 36000), cy = Math.round(heightMm * 36000);
    const rid = 'rIdEaImg' + (++relsState.count);
    const mediaName = 'ea_' + token + '_' + relsState.count + '.' + parsed.ext;
    relsState.media[mediaName] = parsed.bytes;
    relsState.rels.push({id: rid, target: 'media/' + mediaName});
    relsState.exts[parsed.ext] = parsed.mime;
    let drawing;
    if (memoSignature) {
      // Подпись привязана к строке подписи: центр по колонке 48–90 мм, низ — на линии.
      const posH = (81 - widthMm / 2) * 36000;
      const lineDrop = Math.round(15 * 12700);
      drawing = anchoredDrawingXml(rid, cx, cy, idx++, cfg.name, posH, lineDrop - cy);
    } else {
      drawing = drawingXml(rid, cx, cy, idx++, cfg.name);
    }
    // replace token-only run with drawing run
    const runRe = new RegExp('<w:r\\b[^>]*>(?:(?!<\\/w:r>)[\\s\\S])*\\{\\{' + token + '\\}\\}(?:(?!<\\/w:r>)[\\s\\S])*<\\/w:r>');
    if (runRe.test(out)) out = out.replace(runRe, drawing);
    else out = out.replace(new RegExp('\\{\\{' + token + '\\}\\}', 'g'), '');
  }
  return out;
}
function ensureRootNamespaces(xml){
  return xml.replace(/<w:document\b([^>]*)>/, (m, attrs) => {
    let add = '';
    if (!/xmlns:wp=/.test(attrs)) add += ' xmlns:wp="' + NS_WP + '"';
    if (!/xmlns:a=/.test(attrs)) add += ' xmlns:a="' + NS_A + '"';
    if (!/xmlns:pic=/.test(attrs)) add += ' xmlns:pic="' + NS_PIC + '"';
    if (!/xmlns:r=/.test(attrs)) add += ' xmlns:r="' + NS_R + '"';
    return '<w:document' + attrs + add + '>';
  });
}
const TABLE_NUM_COLS = new Set(['row_num','bond_num','ins_num','work_num','mat_num','temp_point_no','tcr_point_no']);
function isTableNumCol(c){ return TABLE_NUM_COLS.has(String(c || '')); }
function isTableNoteCol(c){ return /(^|_)(note|comment)$/i.test(String(c || '')); }
function orderedTableColumns(cols){
  const arr = Array.isArray(cols) ? cols.slice() : [];
  const num = arr.filter(isTableNumCol);
  const note = arr.filter(isTableNoteCol);
  const mid = arr.filter(c => !isTableNumCol(c) && !isTableNoteCol(c));
  return num.concat(mid, note);
}
function rowCellXmls(rowXml){
  return rowXml.match(/<w:tc\b[^>]*>[\s\S]*?<\/w:tc>/g) || [];
}
function rowCellToken(cellXml){
  const texts = cellXml.match(/<w:t[^>]*>([\s\S]*?)<\/w:t>/g) || [];
  const joined = texts.map(t => t.replace(/<[^>]+>/g, '')).join('');
  const m = /\{\{([a-zA-Z0-9_]+)\}\}/.exec(joined);
  return m ? m[1] : '';
}
function filterResizeRowXml(rowXml, keptIndices, newWidths){
  const cells = rowCellXmls(rowXml);
  if (!cells.length) return rowXml;
  const first = rowXml.indexOf(cells[0]);
  const last = cells[cells.length - 1];
  const tailIdx = rowXml.lastIndexOf(last) + last.length;
  const picked = keptIndices.map((idx, j) => {
    let cell = cells[idx];
    if (cell == null) return '';
    const w = newWidths[j];
    if (w) cell = cell.replace(/(<w:tcW\b[^>]*\bw:w=")(\d+)(")/, (m, a, n, b) => a + w + b);
    return cell;
  });
  return rowXml.slice(0, first) + picked.join('') + rowXml.slice(tailIdx);
}
function processRepeatTables(xml, tableSpecs, fields, tablesData){
  if (!tableSpecs || !tableSpecs.length) return xml;
  const tableRe = /<w:tbl>[\s\S]*?<\/w:tbl>/g;
  const tables = xml.match(tableRe) || [];
  if (!tables.length) return xml;
  const byIndex = new Map();
  for (const spec of tableSpecs) byIndex.set(spec.index, spec);
  const updated = tables.map((tbl, ti) => {
    const spec = byIndex.get(ti);
    if (!spec) return tbl;
    const rows = tbl.match(/<w:tr\b[^>]*>[\s\S]*?<\/w:tr>/g) || [];
    if (spec.rowIndex >= rows.length) return tbl;
    const rowTemplate = rows[spec.rowIndex];
    const dataRows = (tablesData && Array.isArray(tablesData[spec.key])) ? tablesData[spec.key] : [];
    const mergedRows = (dataRows.length ? dataRows : [{}]).map(row => Object.assign({}, fields, row && typeof row === 'object' ? row : {}));
    // Определяем физические столбцы по ячейкам шаблонной строки.
    const templateCells = rowCellXmls(rowTemplate);
    const physicalCols = templateCells.length
      ? templateCells.map((cell, i) => rowCellToken(cell) || (spec.columns || [])[i] || '')
      : (spec.columns || []).slice();
    const ordered = orderedTableColumns(physicalCols);
    const hasVal = (row, c) => !!(row && String(row[c] ?? '').trim() !== '');
    const hasData = ordered.some(c => !isTableNumCol(c) && mergedRows.some(row => hasVal(row, c)));
    if (!hasData) return '';
    const visible = ordered.filter(c => isTableNumCol(c) || mergedRows.some(row => hasVal(row, c)));
    const keptIndices = [], usedIdx = new Set();
    for (const name of visible) {
      const idx = physicalCols.findIndex((c, i) => c === name && !usedIdx.has(i));
      if (idx >= 0) { keptIndices.push(idx); usedIdx.add(idx); }
    }
    if (!keptIndices.length) return '';
    const origGrid = (tbl.match(/<w:gridCol\b[^>]*\/>/g) || []);
    const origWidths = origGrid.map(x => Number((/w:w="(\d+)"/.exec(x) || [])[1] || 0));
    const totalW = origWidths.reduce((a, b) => a + b, 0);
    const keptW = keptIndices.map(i => origWidths[i] || Math.round(totalW / Math.max(1, origWidths.length)) || 1000);
    const sumKept = keptW.reduce((a, b) => a + b, 0) || 1;
    const targetW = totalW || sumKept;
    const newWidths = keptW.map(w => Math.max(300, Math.round(w * targetW / sumKept)));
    const filteredTemplate = filterResizeRowXml(rowTemplate, keptIndices, newWidths);
    const newRows = mergedRows.map(row => replaceTokens(filteredTemplate, row));
    const tblHead = tbl.slice(0, tbl.indexOf(rowTemplate)).replace(/<w:tr\b[^>]*>[\s\S]*?<\/w:tr>/g, r => filterResizeRowXml(r, keptIndices, newWidths));
    const withHead = tblHead.replace(/<w:tblGrid>[\s\S]*?<\/w:tblGrid>/, '<w:tblGrid>' + newWidths.map(w => '<w:gridCol w:w="' + w + '"/>').join('') + '</w:tblGrid>');
    const tail = tbl.slice(tbl.lastIndexOf('</w:tr>') + '</w:tr>'.length);
    return withHead + newRows.join('') + tail;
  });
  let i = 0;
  return xml.replace(tableRe, () => updated[i++]);
}
function expandCalcImagesBlock(xml, calcImages, relsState, meta){
  const token = '{{calc_images_block}}';
  if (xml.indexOf(token) < 0) return xml;
  return xml.replace(/<w:p\b(?:(?!\/>)[^>])*>[\s\S]*?<\/w:p>/g, para => {
    if (para.indexOf(token) < 0) return para;
    const text = (para.match(/<w:t[^>]*>([\s\S]*?)<\/w:t>/g) || []).map(x => x.replace(/<[^>]+>/g, '')).join('').trim();
    if (text !== token) return para;
    const valid = [];
    for (const item of (Array.isArray(calcImages) ? calcImages : [])) {
      const raw = typeof item === 'string' ? {dataUrl: item} : (item || {});
      const parsed = parseImageData(raw);
      if (!parsed) continue;
      valid.push({parsed, raw, caption: String(raw.caption || raw.title || '').trim()});
    }
    if (!valid.length) return '';
    const landscape = meta && meta.orientation === 'landscape';
    const maxWmm = landscape ? 240 : 150;
    const maxHmm = landscape ? 130 : 190;
    const paragraphs = ['<w:p><w:pPr><w:keepNext/><w:spacing w:before="120" w:after="80"/><w:jc w:val="left"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:b/></w:rPr><w:t>Приложение. Графики и схемы расчётов</w:t></w:r></w:p>'];
    valid.forEach((img, i) => {
      const p = img.parsed;
      let widthMm = p.widthPx ? p.widthPx * 25.4 / 96 : maxWmm;
      let heightMm = p.heightPx ? p.heightPx * 25.4 / 96 : widthMm * 0.6;
      if (!widthMm || !heightMm) { widthMm = Math.min(maxWmm, 120); heightMm = widthMm * 0.6; }
      if (widthMm > maxWmm) { heightMm = heightMm * maxWmm / widthMm; widthMm = maxWmm; }
      if (heightMm > maxHmm) { widthMm = widthMm * maxHmm / heightMm; heightMm = maxHmm; }
      const cx = Math.round(widthMm * 36000), cy = Math.round(heightMm * 36000);
      const rid = 'rIdEaImg' + (++relsState.count);
      const mediaName = 'ea_calc_image_' + relsState.count + '.' + p.ext;
      relsState.media[mediaName] = p.bytes;
      relsState.rels.push({id: rid, target: 'media/' + mediaName});
      relsState.exts[p.ext] = p.mime;
      const drawing = drawingXml(rid, cx, cy, 400 + i, 'calc_image');
      paragraphs.push('<w:p><w:pPr><w:keepNext/><w:spacing w:before="40" w:after="40"/><w:jc w:val="center"/></w:pPr>' + drawing + '</w:p>');
      if (img.raw.showCaption !== false) {
        const caption = 'Рис. ' + (i + 1) + '. ' + (img.caption || 'Иллюстрация расчёта');
        paragraphs.push('<w:p><w:pPr><w:spacing w:after="160"/><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:i/><w:sz w:val="18"/></w:rPr><w:t xml:space="preserve">' + escXml(caption) + '</w:t></w:r></w:p>');
      }
    });
    return paragraphs.join('');
  });
}
function memoHeaderRun(text, opts){
  const o = opts || {};
  const size = o.size || 14;
  const rPr = '<w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/>'
    + (o.bold ? '<w:b/>' : '<w:b w:val="0"/>') + '<w:sz w:val="' + (size * 2) + '"/></w:rPr>';
  if (text === '\t') return '<w:r>' + rPr + '<w:tab/></w:r>';
  return '<w:r>' + rPr + '<w:t xml:space="preserve">' + escXml(text) + '</w:t></w:r>';
}
function memoHeaderParagraph(parts, tabs, spacing){
  const tabsXml = tabs.map(t => '<w:tab w:val="' + t.val + '" w:pos="' + t.pos + '"' + (t.leader ? ' w:leader="' + t.leader + '"' : '') + '/>').join('');
  return '<w:p><w:pPr><w:tabs>' + tabsXml + '</w:tabs>' + (spacing || '<w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/>')
    + '</w:pPr>' + parts.map(p => memoHeaderRun(p.text, p)).join('') + '</w:p>';
}
function expandMemoHeaderBlock(xml, fields){
  const token = '{{memo_header_block}}';
  if (xml.indexOf(token) < 0) return xml;
  const smartQuotes = text => {
    let open = true;
    return String(text == null ? '' : text).replace(/"/g, () => {
      const ch = open ? '«' : '»';
      open = !open;
      return ch;
    });
  };
  const val = k => smartQuotes(String(fields && fields[k] != null ? fields[k] : '').trim());
  const left = [];
  if (val('lab_name')) left.push({text: val('lab_name'), bold: true, size: 14});
  if (val('lab_address')) left.push({text: val('lab_address'), bold: false, size: 9});
  if (val('lab_contacts')) left.push({text: val('lab_contacts'), bold: false, size: 9});
  const right = [];
  const addPlaceholder = (prefix, captionText) => {
    right.push({type: 'blank', prefix});
    const prefixMm = prefix === 'кому' ? 12 : prefix === 'от' ? 5.4 : 0;
    right.push({type: 'caption', text: captionText, center: Math.round((95 + prefixMm + 180) / 2 * 56.6929)});
  };
  const addr = ['addressee_position', 'addressee_organization', 'addressee_name'].map(val).filter(Boolean);
  if (addr.length) addr.forEach(t => right.push({type: 'filled', text: t}));
  else {
    addPlaceholder('кому', '(должность, наименование организации)');
    addPlaceholder('', '(инициалы, фамилия адресата)');
  }
  const memoFrom = String(fields && fields.memo_from != null ? fields.memo_from : '').trim().replace(/^от\s+/i, '');
  const senderPos = val('memo_from_position') || val('engineer_position'), senderName = val('memo_from_name') || val('engineer_name');
  if (memoFrom) {
    right.push({type: 'filled', text: 'от ' + smartQuotes(memoFrom)});
  } else if (senderPos || senderName) {
    if (senderPos) right.push({type: 'filled', text: 'от ' + senderPos});
    if (senderName) right.push({type: 'filled', text: senderName});
  } else {
    addPlaceholder('от', '(должность, подразделение)');
    addPlaceholder('', '(инициалы, фамилия отправителя)');
  }
  const RIGHT = 10205, MID = 5386, CENTER = 7795;
  const rows = Math.max(left.length, right.length);
  const paragraphs = [];
  for (let i = 0; i < rows; i++) {
    const l = left[i] || null;
    const r = right[i] || null;
    const parts = [];
    if (l) parts.push({text: l.text, bold: l.bold, size: l.size});
    if (!r) {
      paragraphs.push(memoHeaderParagraph(parts, [{val: 'left', pos: MID}]));
      continue;
    }
    if (r.type === 'filled') {
      parts.push({text: '\t'});
      parts.push({text: r.text, size: 14});
      paragraphs.push(memoHeaderParagraph(parts, [{val: 'left', pos: MID}]));
    } else if (r.type === 'blank') {
      parts.push({text: '\t'});
      if (r.prefix) parts.push({text: r.prefix, size: 14});
      parts.push({text: '\t'});
      paragraphs.push(memoHeaderParagraph(parts, [{val: 'left', pos: MID}, {val: 'right', pos: RIGHT, leader: 'underscore'}], '<w:spacing w:before="0" w:after="0" w:line="460" w:lineRule="exact"/>'));
    } else if (r.type === 'caption') {
      parts.push({text: '\t'});
      parts.push({text: r.text, size: 8});
      paragraphs.push(memoHeaderParagraph(parts, [{val: 'center', pos: r.center || CENTER}], '<w:spacing w:before="0" w:after="120" w:line="200" w:lineRule="exact"/>'));
    }
  }
  const paraRe = /<w:p\b(?:(?!\/>)[^>])*>[\s\S]*?<\/w:p>/g;
  return xml.replace(paraRe, para => {
    if (para.indexOf(token) < 0) return para;
    const text = (para.match(/<w:t[^>]*>([\s\S]*?)<\/w:t>/g) || []).map(x => x.replace(/<[^>]+>/g, '')).join('').trim();
    return text === token ? paragraphs.join('') : para;
  });
}
function fillXml(xml, fields, tableSpecs, tablesData, images, relsState, isBody, meta, calcImages){
  let out = xml;
  if (isBody) out = ensureRootNamespaces(out);
  out = processRepeatTables(out, tableSpecs, fields, tablesData);
  if (isBody) out = applyImages(out, images || {}, relsState, meta);
  else {
    for (const token of Object.keys(IMAGE_TOKENS)) out = out.replace(new RegExp('\\{\\{' + token + '\\}\\}', 'g'), '');
  }
  if (isBody) {
    out = expandMemoHeaderBlock(out, fields || {});
    out = expandCalcImagesBlock(out, calcImages, relsState, meta);
  }
  out = replaceTokens(out, fields || {});
  // Инструмент: любые оставшиеся токены не должны попадать в документ.
  out = out.replace(/\{\{[a-zA-Z0-9_]+\}\}/g, '');
  return out;
}
function addContentTypes(xml, exts){
  let out = xml;
  for (const [ext, mime] of Object.entries(exts || {})) {
    if (new RegExp('<Default\\b[^>]*Extension="' + ext + '"', 'i').test(out)) continue;
    out = out.replace('</Types>', '<Default Extension="' + ext + '" ContentType="' + mime + '"/></Types>');
  }
  return out;
}
function addRels(xml, rels){
  if (!rels || !rels.length) return xml;
  let add = '';
  for (const r of rels) {
    add += '<Relationship Id="' + r.id + '" Type="' + REL_IMAGE + '" Target="' + r.target + '"/>';
  }
  return xml.replace('</Relationships>', add + '</Relationships>');
}
function renderDocx(templateId, data){
  const f = lib();
  const meta = templateMeta(templateId);
  const bytes = templateId instanceof Uint8Array ? templateId : templateBytes(templateId);
  const files = f.unzipSync(bytes);
  const dec = f.strFromU8, enc = f.strToU8;
  const input = data || {};
  const fields = Object.assign({}, input.fields || {});
  const tables = input.tables || {};
  const images = input.images || {};
  const calcImages = Array.isArray(input.calcImages) ? input.calcImages : [];
  const relsState = {count: 0, rels: [], media: {}, exts: {}};
  const docPath = 'word/document.xml';
  if (!files[docPath]) throw new Error('В DOCX нет word/document.xml');
  let docXml = dec(files[docPath]);
  docXml = fillXml(docXml, fields, meta ? meta.tables : [], tables, images, relsState, true, meta, calcImages);
  files[docPath] = enc(docXml);
  // headers/footers
  for (const name of Object.keys(files)) {
    if (!/^word\/(header|footer)\d*\.xml$/.test(name)) continue;
    let xml = dec(files[name]);
    xml = fillXml(xml, fields, [], null, {}, relsState, false);
    files[name] = enc(xml);
  }
  if (relsState.rels.length) {
    const relsPath = 'word/_rels/document.xml.rels';
    let relsXml = files[relsPath] ? dec(files[relsPath]) : '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="' + 'http' + '://schemas.openxmlformats.org/package/2006/relationships"></Relationships>';
    relsXml = addRels(relsXml, relsState.rels);
    files[relsPath] = enc(relsXml);
    const ctPath = '[Content_Types].xml';
    let ct = dec(files[ctPath]);
    ct = addContentTypes(ct, relsState.exts);
    files[ctPath] = enc(ct);
    for (const [name, dataBytes] of Object.entries(relsState.media)) files['word/media/' + name] = dataBytes;
  }
  const out = f.zipSync(files, {level: 6});
  return {bytes: out, template: meta, base64: bytesToBase64(out)};
}
function renderDocxBase64(templateId, data){
  return renderDocx(templateId, data).base64;
}
function collectValues(profile, record, extra){
  const out = {};
  if (profile) {
    for (const k of ['lab_name','company_name','department_name','workshop_or_section','lab_address','lab_contacts','lab_certificate','lab_cert_date','lab_cert_valid_until','city','chief_position','chief_engineer_name','engineer_position','engineer_name','assistant_name','supervisor_position','supervisor_name','approver_position','approver_name','addressee_position','addressee_name']) {
      if (profile[k] !== undefined) out[k] = profile[k];
    }
  }
  if (record) {
    for (const k of Object.keys(record)) if (record[k] !== undefined && record[k] !== null && typeof record[k] !== 'object') out[k] = record[k];
    if (record.protocol_number && !out.protocol_number) out.protocol_number = record.protocol_number;
  }
  if (extra) Object.assign(out, extra);
  if (profile && profile.images) {
    // images передаются отдельно через data.images
  }
  return out;
}
const api = {
  manifest, templateMeta, ensureTemplateData, templateBytes, renderDocx, renderDocxBase64,
  collectValues, parseImageData, xmlText, IMAGE_TOKENS
};
root.EAProtocolDocx = api;
if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
