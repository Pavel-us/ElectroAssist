/* ElectroAssist — минимальный хост плагинов-библиотек.
 *
 * Плагин — это JSON-файл (.eaplug.json) с манифестом и данными. Он не содержит
 * исполняемого кода: программа сама проверяет схему, хранит разрешённые плагины
 * локально и отдаёт их документы встроенной читалке. Без установленного плагина
 * читалка не получает документов и остаётся неактивной.
 */
(function(root, factory){
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.EAPlugins = api;
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this), function(root){
  'use strict';
  const STORAGE_KEY = 'ea.plugins.v1';
  const SCHEMA = 1;
  const MAX_FILE_BYTES = 2 * 1024 * 1024;
  const MAX_DOCUMENTS = 50;
  const MAX_SECTIONS = 500;
  const MAX_BLOCKS = 2000;
  const MAX_BLOCKS_PER_SECTION = 500;
  const SUPPORTED_CAPABILITIES = ['library'];
  const ID_RE = /^[a-z0-9][a-z0-9._-]{1,63}$/;
  const DOC_ID_RE = /^[a-z0-9][a-z0-9._-]{0,63}$/;
  const SECTION_ID_RE = /^[a-z0-9][a-z0-9._:-]{0,63}$/i;
  const BLOCK_TYPES = ['paragraph', 'note', 'list', 'table', 'image'];
  const IMAGE_DATA_RE = /^data:image\/(?:png|jpeg|jpg|gif|webp|svg\+xml);base64,[a-z0-9+/=\s]+$/i;
  let memoryStore = {};
  let memoryOnly = false;

  function storage(){
    try {
      if (root && root.localStorage) return root.localStorage;
    } catch (_) {}
    memoryOnly = true;
    return {
      getItem(key){ return Object.prototype.hasOwnProperty.call(memoryStore, key) ? memoryStore[key] : null; },
      setItem(key, value){ memoryStore[key] = String(value); },
      removeItem(key){ delete memoryStore[key]; }
    };
  }
  function readStore(){
    let raw = null;
    try { raw = storage().getItem(STORAGE_KEY); } catch (_) { raw = null; }
    if (!raw) return {schema: 1, plugins: {}};
    try {
      const parsed = JSON.parse(raw);
      if (!parsed || parsed.schema !== 1 || !parsed.plugins || typeof parsed.plugins !== 'object' || Array.isArray(parsed.plugins)) return {schema: 1, plugins: {}};
      return {schema: 1, plugins: parsed.plugins};
    } catch (_) {
      return {schema: 1, plugins: {}};
    }
  }
  function writeStore(store){
    try { storage().setItem(STORAGE_KEY, JSON.stringify(store)); return true; } catch (_) { return false; }
  }
  function clone(value){ return value == null ? value : JSON.parse(JSON.stringify(value)); }
  function isPlainObject(value){ return value !== null && typeof value === 'object' && !Array.isArray(value); }
  function text(value, max){
    const s = value == null ? '' : String(value).trim();
    return s.length > max ? s.slice(0, max) : s;
  }
  function appVersion(){
    const config = root && root.APP_CONFIG;
    return config && config.version ? String(config.version) : '0.0.0';
  }
  function parseVersion(value){
    const m = String(value || '').trim().match(/^(\d+)\.(\d+)\.(\d+)/);
    return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
  }
  function compareVersions(a, b){
    const x = parseVersion(a), y = parseVersion(b);
    if (!x || !y) return 0;
    for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i] ? 1 : -1;
    return 0;
  }
  function blockText(block){
    if (!block || typeof block !== 'object') return '';
    if (typeof block.text === 'string') return block.text;
    if (Array.isArray(block.items)) return block.items.join(' ');
    if (Array.isArray(block.rows)) return block.rows.map(row => (Array.isArray(row) ? row.join(' ') : String(row))).join(' ');
    return '';
  }
  function validateBlock(block, path, errors){
    if (!isPlainObject(block)) { errors.push(`${path}: блок должен быть объектом`); return null; }
    const type = String(block.type || '');
    if (!BLOCK_TYPES.includes(type)) { errors.push(`${path}: неизвестный тип блока «${type}»`); return null; }
    if (type === 'paragraph' || type === 'note') {
      const value = text(block.text, 20000);
      if (!value) { errors.push(`${path}: пустой текст блока`); return null; }
      return {type, text: value};
    }
    if (type === 'list') {
      if (!Array.isArray(block.items) || !block.items.length) { errors.push(`${path}: список должен содержать пункты`); return null; }
      const items = block.items.slice(0, 200).map(item => text(item, 4000)).filter(Boolean);
      if (!items.length) { errors.push(`${path}: список пуст`); return null; }
      return {type, items};
    }
    if (type === 'table') {
      if (!Array.isArray(block.columns) || !block.columns.length) { errors.push(`${path}: таблица должна содержать колонки`); return null; }
      const columns = block.columns.slice(0, 50).map(item => text(item, 200));
      if (columns.some(item => !item)) { errors.push(`${path}: пустая колонка таблицы`); return null; }
      if (!Array.isArray(block.rows) || !block.rows.length) { errors.push(`${path}: таблица должна содержать строки`); return null; }
      const rows = [];
      for (let i = 0; i < block.rows.length && i < 1000; i++) {
        const row = block.rows[i];
        if (!Array.isArray(row)) { errors.push(`${path}: строка таблицы ${i + 1} должна быть массивом`); continue; }
        rows.push(columns.map((_, index) => text(row[index], 2000)));
      }
      if (!rows.length) { errors.push(`${path}: таблица пуста`); return null; }
      return {type, columns, rows};
    }
    if (type === 'image') {
      const src = text(block.src, 2 * 1024 * 1024);
      if (!IMAGE_DATA_RE.test(src)) { errors.push(`${path}: изображение должно быть data:image/...;base64 (png/jpeg/gif/webp/svg)`); return null; }
      return {type, src, alt: text(block.alt, 300), caption: text(block.caption, 300)};
    }
    return null;
  }
  function validateDocument(doc, path, errors){
    if (!isPlainObject(doc)) { errors.push(`${path}: документ должен быть объектом`); return null; }
    const id = String(doc.id || '').trim();
    if (!DOC_ID_RE.test(id)) { errors.push(`${path}.id: недопустимый идентификатор документа`); return null; }
    const title = text(doc.title, 300);
    if (!title) { errors.push(`${path}.title: укажите название документа`); return null; }
    if (!Array.isArray(doc.sections) || !doc.sections.length) { errors.push(`${path}.sections: нужен хотя бы один раздел`); return null; }
    if (doc.sections.length > MAX_SECTIONS) { errors.push(`${path}.sections: слишком много разделов`); return null; }
    const sectionIds = new Set(), sections = [];
    let blockCount = 0;
    for (let i = 0; i < doc.sections.length; i++) {
      const raw = doc.sections[i], sp = `${path}.sections[${i}]`;
      if (!isPlainObject(raw)) { errors.push(`${sp}: раздел должен быть объектом`); continue; }
      const sid = String(raw.id || '').trim();
      if (!SECTION_ID_RE.test(sid)) { errors.push(`${sp}.id: недопустимый идентификатор раздела`); continue; }
      if (sectionIds.has(sid)) { errors.push(`${sp}.id: повтор раздела «${sid}»`); continue; }
      sectionIds.add(sid);
      const sectionTitle = text(raw.title, 300);
      const clauses = Array.isArray(raw.clauses) ? raw.clauses.slice(0, 100).map(item => text(item, 100)).filter(Boolean) : [];
      const tables = Array.isArray(raw.tables) ? raw.tables.slice(0, 100).map(item => text(item, 100)).filter(Boolean) : [];
      const blocks = [];
      const rawBlocks = Array.isArray(raw.blocks) ? raw.blocks : [];
      if (rawBlocks.length > MAX_BLOCKS_PER_SECTION) { errors.push(`${sp}.blocks: слишком много блоков`); continue; }
      for (let j = 0; j < rawBlocks.length; j++) {
        if (++blockCount > MAX_BLOCKS) { errors.push(`${path}: слишком много блоков во всём документе`); break; }
        const valid = validateBlock(rawBlocks[j], `${sp}.blocks[${j}]`, errors);
        if (valid) blocks.push(valid);
      }
      sections.push({id: sid, title: sectionTitle, clauses, tables, blocks});
    }
    if (!sections.length) return null;
    const tags = Array.isArray(doc.tags) ? doc.tags.slice(0, 20).map(item => text(item, 40)).filter(Boolean) : [];
    const aliases = Array.isArray(doc.aliases) ? doc.aliases.slice(0, 20).map(item => text(item, 100)).filter(Boolean) : [];
    return {
      id, title,
      subtitle: text(doc.subtitle, 300),
      author: text(doc.author, 200),
      edition: text(doc.edition, 100),
      source: text(doc.source, 300),
      tags, aliases, sections
    };
  }
  function validateManifest(raw, options){
    const opts = options || {};
    const errors = [];
    if (!isPlainObject(raw)) return {ok: false, errors: ['Манифест плагина должен быть JSON-объектом']};
    if (raw.schema !== SCHEMA) errors.push(`Неподдерживаемая версия схемы плагина: ${raw.schema === undefined ? 'не указана' : raw.schema}`);
    const id = String(raw.id || '').trim().toLowerCase();
    if (!ID_RE.test(id)) errors.push('id плагина: строчные латинские буквы, цифры, точка, дефис или подчёркивание (2…64 символа)');
    const name = text(raw.name, 200);
    if (!name) errors.push('Не указано название плагина');
    const version = String(raw.version || '').trim();
    if (!parseVersion(version)) errors.push('Версия плагина должна быть в формате X.Y.Z');
    if (raw.minAppVersion !== undefined && raw.minAppVersion !== null && raw.minAppVersion !== '') {
      const min = String(raw.minAppVersion).trim();
      if (!parseVersion(min)) errors.push('minAppVersion должен быть в формате X.Y.Z');
      else if (compareVersions(opts.appVersion || appVersion(), min) < 0) errors.push(`Плагин требует версию программы не ниже ${min}`);
    }
    if (!Array.isArray(raw.capabilities) || !raw.capabilities.length) errors.push('Укажите возможности плагина (capabilities)');
    const capabilities = Array.isArray(raw.capabilities) ? Array.from(new Set(raw.capabilities.map(item => String(item || '').trim()).filter(Boolean))) : [];
    for (const capability of capabilities) if (!SUPPORTED_CAPABILITIES.includes(capability)) errors.push(`Возможность плагина «${capability}» не поддерживается этой версией программы`);
    if (!capabilities.length) errors.push('Плагин не объявляет ни одной поддерживаемой возможности');
    let documents = [];
    if (capabilities.includes('library')) {
      if (!Array.isArray(raw.documents) || !raw.documents.length) errors.push('Для библиотеки нужен хотя бы один документ в documents');
      else if (raw.documents.length > MAX_DOCUMENTS) errors.push(`Слишком много документов в плагине (максимум ${MAX_DOCUMENTS})`);
      else {
        const docIds = new Set();
        for (let i = 0; i < raw.documents.length; i++) {
          const doc = validateDocument(raw.documents[i], `documents[${i}]`, errors);
          if (!doc) continue;
          if (docIds.has(doc.id)) { errors.push(`documents[${i}].id: повтор документа «${doc.id}»`); continue; }
          docIds.add(doc.id);
          documents.push(doc);
        }
      }
    }
    if (errors.length) return {ok: false, errors};
    return {
      ok: true,
      errors: [],
      plugin: {
        schema: SCHEMA,
        id,
        name,
        version,
        minAppVersion: raw.minAppVersion ? String(raw.minAppVersion).trim() : '',
        author: text(raw.author, 200),
        description: text(raw.description, 1000),
        license: text(raw.license, 100),
        capabilities,
        documents
      }
    };
  }
  function summaries(){
    const store = readStore(), out = [];
    for (const id of Object.keys(store.plugins).sort()) {
      const item = store.plugins[id];
      if (!item || !isPlainObject(item.manifest)) continue;
      const manifest = item.manifest;
      out.push({
        id: manifest.id,
        name: manifest.name,
        version: manifest.version,
        author: manifest.author || '',
        description: manifest.description || '',
        license: manifest.license || '',
        capabilities: Array.isArray(manifest.capabilities) ? manifest.capabilities.slice() : [],
        documentsCount: Array.isArray(manifest.documents) ? manifest.documents.length : 0,
        enabled: item.enabled !== false
      });
    }
    return out;
  }
  function listPlugins(){ return summaries(); }
  function getPlugin(id){
    const item = readStore().plugins[String(id || '')];
    if (!item || !item.manifest) return null;
    return clone({enabled: item.enabled !== false, manifest: item.manifest});
  }
  function install(raw, options){
    const checked = validateManifest(raw, options);
    if (!checked.ok) return {ok: false, errors: checked.errors};
    const store = readStore();
    if (store.plugins[checked.plugin.id]) return {ok: false, errors: [`Плагин «${checked.plugin.id}» уже установлен. Удалите старый перед установкой нового.`]};
    store.plugins[checked.plugin.id] = {enabled: true, manifest: checked.plugin};
    if (!writeStore(store)) return {ok: false, errors: ['Не удалось сохранить плагин локально (хранилище недоступно или переполнено)']};
    return {ok: true, errors: [], plugin: summaries().find(item => item.id === checked.plugin.id)};
  }
  function installJson(rawText, options){
    const raw = String(rawText == null ? '' : rawText);
    if (raw.length > MAX_FILE_BYTES) return {ok: false, errors: [`Файл плагина слишком большой (максимум ${Math.round(MAX_FILE_BYTES / 1024 / 1024 * 10) / 10} МБ)`]};
    let parsed;
    try { parsed = JSON.parse(raw); } catch (error) { return {ok: false, errors: ['Не удалось разобрать JSON: ' + (error && error.message ? error.message : String(error))]}; }
    return install(parsed, options);
  }
  function setEnabled(id, enabled){
    const store = readStore(), key = String(id || '');
    if (!store.plugins[key]) return false;
    store.plugins[key].enabled = !!enabled;
    writeStore(store);
    return true;
  }
  function remove(id){
    const store = readStore(), key = String(id || '');
    if (!store.plugins[key]) return false;
    delete store.plugins[key];
    writeStore(store);
    return true;
  }
  function libraryEntries(){
    const store = readStore(), out = [];
    for (const pluginId of Object.keys(store.plugins).sort()) {
      const item = store.plugins[pluginId];
      if (!item || item.enabled === false || !item.manifest) continue;
      const manifest = item.manifest;
      if (!Array.isArray(manifest.capabilities) || !manifest.capabilities.includes('library')) continue;
      const docs = Array.isArray(manifest.documents) ? manifest.documents : [];
      docs.forEach(doc => out.push({
        key: `${manifest.id}/${doc.id}`,
        pluginId: manifest.id,
        pluginName: manifest.name,
        pluginVersion: manifest.version,
        document: doc
      }));
    }
    return out;
  }
  function findLibraryEntry(pluginId, documentId){
    const entries = libraryEntries();
    return entries.find(entry => (!pluginId || entry.pluginId === pluginId) && entry.document.id === documentId) || null;
  }
  function normRef(value){
    return String(value == null ? '' : value).toLocaleLowerCase('ru').replace(/ё/g, 'е')
      .replace(/[«»"'`]/g, '')
      .replace(/^\s*(?:п\.?|пункт|табл\.?|таблица|разд\.?|раздел|гл\.?|глава)\s*/, '')
      .replace(/\s+/g, ' ').trim();
  }
  function docMatches(doc, aliases){
    if (!aliases.length) return false;
    const names = [doc.id, doc.title].concat(Array.isArray(doc.aliases) ? doc.aliases : []).map(normRef).filter(Boolean);
    return aliases.some(alias => {
      const q = normRef(alias);
      if (!q) return false;
      return names.some(name => name === q || (q.length >= 4 && (name.startsWith(q + ' ') || name.startsWith(q + '.') || name.startsWith(q + ','))) || (q.length >= 6 && name.startsWith(q)));
    });
  }
  function resolveReference(ref){
    const q = ref || {};
    const documentId = q.documentId ? String(q.documentId) : '';
    const aliases = [];
    if (q.alias) aliases.push(String(q.alias));
    if (Array.isArray(q.aliases)) aliases.push(...q.aliases.map(item => String(item || '')));
    const entries = libraryEntries();
    let entry = null;
    if (q.pluginId) entry = entries.find(item => item.pluginId === q.pluginId && (!documentId || item.document.id === documentId)) || null;
    if (!entry && documentId) entry = entries.find(item => item.document.id === documentId) || null;
    if (!entry && aliases.length) entry = entries.find(item => docMatches(item.document, aliases)) || null;
    if (!entry) return null;
    const anchor = q.anchor ? String(q.anchor).replace(/^#/, '') : (q.sectionId ? String(q.sectionId) : '');
    const table = q.table ? String(q.table) : '';
    const clause = q.clause ? String(q.clause) : '';
    const sections = Array.isArray(entry.document.sections) ? entry.document.sections : [];
    let section = null;
    if (anchor) section = sections.find(item => item.id === anchor) || null;
    if (!section && table) {
      const t = normRef(table);
      section = sections.find(item => (Array.isArray(item.tables) && item.tables.some(x => normRef(x) === t)) || normRef(item.id) === t || normRef(item.id) === 'table ' + t || normRef(item.id) === 'таблица ' + t) || null;
    }
    if (!section && clause) {
      const c = normRef(clause);
      section = sections.find(item => (Array.isArray(item.clauses) && item.clauses.some(x => normRef(x) === c)) || normRef(item.id) === c || normRef(item.id) === 'clause ' + c || normRef(item.id) === 'пункт ' + c) || null;
    }
    if ((anchor || table || clause) && !section) return null;
    return {pluginId: entry.pluginId, documentId: entry.document.id, key: entry.key, sectionId: section ? section.id : ''};
  }
  const api = {
    STORAGE_KEY, SCHEMA, MAX_FILE_BYTES, SUPPORTED_CAPABILITIES, BLOCK_TYPES,
    validateManifest, listPlugins, getPlugin, install, installJson, setEnabled, remove,
    libraryEntries, findLibraryEntry, resolveReference,
    _blockText: blockText
  };
  return api;
});
