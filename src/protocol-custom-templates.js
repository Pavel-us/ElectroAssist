/* Пользовательские DOCX-шаблоны протоколов: импорт/экспорт, локальное хранение.
 * Поддерживаются .docx с {{плейсхолдерами}} и .zip (manifest.json + .docx).
 */
(function(root){
'use strict';
const KEY = 'ea_protocol_custom_templates_v1';
const REPEAT_TOKENS = ['row_num','bond_num','ins_num','tap_pos','point_pct','work_num','mat_num','instrument_name','result_param'];
function f(){ return root.fflate || (typeof require === 'function' ? require('./fflate-vendor.js') : null); }
function b64ToBytes(b64){
  if (typeof Buffer !== 'undefined') return new Uint8Array(Buffer.from(b64, 'base64'));
  const bin = atob(b64), out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
function bytesToB64(bytes){
  if (typeof Buffer !== 'undefined') return Buffer.from(bytes).toString('base64');
  let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
function load(){
  try {
    const raw = JSON.parse(root.localStorage.getItem(KEY) || '[]');
    return Array.isArray(raw) ? raw.filter(x => x && x.id && x.base64) : [];
  } catch (e) { return []; }
}
function persist(list){ try { root.localStorage.setItem(KEY, JSON.stringify(list)); return true; } catch (e) { return false; } }
let list = load();
function uid(){ return 'custom-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7); }
function rowCells(rowXml){ return (rowXml.match(/<w:tc\b[\s\S]*?<\/w:tc>/g) || []); }
function detectTables(xml){
  const tables = xml.match(/<w:tbl>[\s\S]*?<\/w:tbl>/g) || [];
  const out = [];
  tables.forEach((tbl, ti) => {
    const rows = tbl.match(/<w:tr\b[^>]*>[\s\S]*?<\/w:tr>/g) || [];
    for (let ri = 0; ri < rows.length; ri++) {
      const cells = rowCells(rows[ri]);
      const cols = [], toks = [];
      for (const c of cells) {
        const found = [...new Set(([...c.matchAll(/\{\{([a-zA-Z0-9_]+)\}\}/g)].map(m => m[1])))];
        if (found.length === 1) cols.push(found[0]);
        if (found.length) toks.push(...found);
      }
      const hit = toks.find(t => REPEAT_TOKENS.includes(t));
      if (hit && cols.length) {
        const base = {row_num:'results',bond_num:'bonds',instrument_name:'instruments',ins_num:'insulation',tap_pos:'windings',point_pct:'points',work_num:'works',mat_num:'materials',result_param:'results'}[hit] || hit;
        let key = base; if (out.some(x => x.key === key)) key = base + '2';
        out.push({index: ti, key, rowIndex: ri, columns: cols, token: hit});
        break;
      }
    }
  });
  return out;
}
function analyzeDocx(bytes){
  const ffl = f();
  const files = ffl.unzipSync(bytes);
  if (!files['word/document.xml']) throw new Error('В DOCX нет word/document.xml');
  const xml = ffl.strFromU8(files['word/document.xml']);
  const allXml = ['word/document.xml', ...Object.keys(files).filter(n => /^word\/(header|footer)\d*\.xml$/.test(n))].map(n => ffl.strFromU8(files[n])).join('\n');
  const tokens = [...new Set([...allXml.matchAll(/\{\{([a-zA-Z0-9_]+)\}\}/g)].map(m => m[1]))];
  if (!tokens.length) throw new Error('В шаблоне нет плейсхолдеров вида {{placeholder}}.');
  const pg = /<w:pgSz\b[^>]*w:w="(\d+)"[^>]*w:h="(\d+)"/.exec(xml) || /<w:pgSz\b[^>]*w:h="(\d+)"[^>]*w:w="(\d+)"/.exec(xml);
  let landscape = false;
  if (pg) { const w = Number(pg[1]), h = Number(pg[2]); landscape = w > h; }
  return {placeholders: tokens, tables: detectTables(xml), orientation: landscape ? 'landscape' : 'portrait'};
}
function allMeta(){
  const built = (root.EAProtocolTemplates && root.EAProtocolTemplates.templates) || [];
  return built.concat(list.map(x => x.meta));
}
function getMeta(id){ return allMeta().find(t => t.id === id) || null; }
function getItem(id){ return list.find(x => x.id === id) || null; }
function addDocx(bytes, opts){
  const o = opts || {};
  const info = analyzeDocx(bytes);
  const builtFields = (root.EAProtocolTemplates && root.EAProtocolTemplates.fields) || {};
  const fields = {};
  for (const tok of info.placeholders) fields[tok] = builtFields[tok] ? builtFields[tok] : {label: tok.replace(/_/g, ' '), group: 'manual'};
  // ensure table tokens described
  for (const spec of info.tables) for (const c of spec.columns) if (!fields[c]) fields[c] = builtFields[c] || {label: c.replace(/_/g, ' '), group: 'manual'};
  const id = o.id || uid();
  const meta = {
    id, title: o.title || ('Пользовательский шаблон ' + (list.length + 1)), kind: o.kind || 'protocol',
    file: id + '.docx', format: 'A4', orientation: info.orientation, custom: true,
    standards: o.standards || ['Пользовательский шаблон (проверки ГОСТ — рекомендательные)'],
    placeholders: info.placeholders, tables: info.tables
  };
  const item = {id, meta, base64: bytesToB64(bytes), fields, addedAt: new Date().toISOString()};
  // проверка что поля пользовательского шаблона доступны движку
  list = list.filter(x => x.id !== id).concat([item]);
  if (!persist(list)) { list = list.filter(x => x.id !== id); throw new Error('Не удалось сохранить шаблон: локальное хранилище заполнено.'); }
  if (root.EAProtocolTemplates) root.EAProtocolTemplates.fields = Object.assign({}, builtFields, ...list.map(x => x.fields));
  return meta;
}
function addZip(bytes){
  const ffl = f();
  const files = ffl.unzipSync(bytes);
  const docxName = Object.keys(files).find(n => /\.docx$/i.test(n));
  if (!docxName) throw new Error('В ZIP не найден DOCX-шаблон.');
  let opts = {};
  const manifestName = Object.keys(files).find(n => /(^|\/)manifest\.json$/i.test(n));
  if (manifestName) {
    try {
      const m = JSON.parse(ffl.strFromU8(files[manifestName]));
      const t = m.template || m;
      opts = {title: t.title, kind: t.kind, standards: t.standards, id: t.id && !getItem(t.id) ? t.id : undefined};
    } catch (e) { /* ignore bad manifest */ }
  }
  return addDocx(files[docxName], opts);
}
function remove(id){
  const before = list.length; list = list.filter(x => x.id !== id);
  if (list.length === before) return false;
  persist(list); return true;
}
function exportDocx(id){
  const item = getItem(id);
  if (item) return b64ToBytes(item.base64);
  if (root.EAProtocolDocx) return root.EAProtocolDocx.templateBytes(id);
  return null;
}
function exportZip(id){
  const ffl = f();
  const meta = getMeta(id); const docx = exportDocx(id);
  if (!meta || !docx) return null;
  const manifest = {schema: 'electroassist.protocol-template', schemaVersion: 1, template: meta, fields: (root.EAProtocolTemplates && root.EAProtocolTemplates.fields) || {}};
  return ffl.zipSync({'template.docx': docx, 'manifest.json': ffl.strToU8(JSON.stringify(manifest, null, 2))}, {level: 6});
}
function importFile(name, bytes){
  if (/\.zip$/i.test(name)) return addZip(bytes);
  return addDocx(bytes);
}
if (root.EAProtocolTemplates && list.length) {
  const merged = Object.assign({}, root.EAProtocolTemplates.fields || {});
  for (const it of list) Object.assign(merged, it.fields || {});
  root.EAProtocolTemplates.fields = merged;
}
const api = {list: () => list.slice(), allMeta, getMeta, getItem, addDocx, addZip, remove, exportDocx, exportZip, importFile, analyzeDocx, KEY};
root.EAProtocolCustomTemplates = api;
if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
