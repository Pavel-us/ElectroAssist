/* Локальное хранилище шаблонов исходных данных расчётов.
 * Шаблон хранит только входные значения, единицы и состояние расширенных
 * полей; результат при открытии пересчитывается заново. */
(function(root, factory){
  const api = factory(root);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.EATemplates = api;
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this), function(root){
  'use strict';

  const KEY = 'ea.templates.v1';
  const MAX_TEMPLATES = 500;

  function storage(){
    try { return root && root.localStorage ? root.localStorage : null; } catch (_) { return null; }
  }
  function nowIso(){ return new Date().toISOString(); }
  function newId(){
    return 'tpl-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
  }
  function resolveToolId(id){
    const raw = id === undefined || id === null ? '' : String(id).trim();
    const A = root && root.EAToolAliases;
    if (A && typeof A.resolveId === 'function') {
      try { return String(A.resolveId(raw) || raw); } catch (_) {}
    }
    return raw;
  }
  function plainObject(value){
    return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
  }
  function cloneObject(value){
    const obj = plainObject(value);
    if (!obj) return {};
    try { return JSON.parse(JSON.stringify(obj)); } catch (_) { return {}; }
  }
  function normalize(raw, index){
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const toolId = resolveToolId(raw.toolId);
    if (!toolId) return null;
    const toolTitle = String(raw.toolTitle == null ? '' : raw.toolTitle).trim().slice(0, 200);
    const rawName = String(raw.name == null ? '' : raw.name).trim();
    if (raw.name !== undefined && raw.name !== null && !rawName) return null;
    const name = (rawName.slice(0, 120) || toolTitle || toolId).slice(0, 120);
    if (!name) return null;
    const created = typeof raw.createdAt === 'string' && raw.createdAt ? raw.createdAt : nowIso();
    const updated = typeof raw.updatedAt === 'string' && raw.updatedAt ? raw.updatedAt : created;
    return {
      id: typeof raw.id === 'string' && raw.id ? raw.id : 'tpl-legacy-' + index + '-' + toolId,
      name,
      toolId,
      toolTitle,
      values: cloneObject(raw.values),
      units: cloneObject(raw.units),
      outUnits: cloneObject(raw.outUnits),
      advOpen: !!raw.advOpen,
      normProfile: String(raw.normProfile == null ? '' : raw.normProfile).trim().slice(0, 40),
      createdAt: created,
      updatedAt: updated
    };
  }
  function load(){
    const s = storage();
    if (!s) return [];
    let raw;
    try { raw = JSON.parse(s.getItem(KEY) || '[]'); } catch (_) { return []; }
    if (!Array.isArray(raw)) return [];
    const out = [];
    raw.forEach(function(item, index){
      try {
        const normalized = normalize(item, index);
        if (normalized) out.push(normalized);
      } catch (_) {}
    });
    return out;
  }
  function persist(list){
    const s = storage();
    if (!s) return false;
    try { s.setItem(KEY, JSON.stringify(list)); return true; } catch (_) { return false; }
  }
  function list(){ return load(); }
  function get(id){
    const key = String(id == null ? '' : id);
    return load().find(function(item){ return item.id === key; }) || null;
  }
  function create(data){
    const input = Object.assign({}, data || {}, {
      id: newId(), createdAt: nowIso(), updatedAt: nowIso()
    });
    let item;
    try { item = normalize(input, 0); } catch (_) { item = null; }
    if (!item) return {ok:false, error:'Не удалось подготовить шаблон: проверьте название и инструмент.'};
    const items = load();
    if (items.length >= MAX_TEMPLATES) return {ok:false, error:'Слишком много шаблонов. Удалите неиспользуемые.'};
    items.unshift(item);
    if (!persist(items)) return {ok:false, error:'Не удалось сохранить шаблон: локальное хранилище недоступно или переполнено.'};
    return {ok:true, item};
  }
  function update(id, patch){
    const key = String(id == null ? '' : id);
    const items = load();
    const index = items.findIndex(function(item){ return item.id === key; });
    if (index < 0) return {ok:false, error:'Шаблон не найден.'};
    const merged = Object.assign({}, items[index], patch || {}, {
      id: items[index].id,
      createdAt: items[index].createdAt,
      updatedAt: nowIso()
    });
    let item;
    try { item = normalize(merged, index); } catch (_) { item = null; }
    if (!item) return {ok:false, error:'Некорректные данные шаблона.'};
    items[index] = item;
    if (!persist(items)) return {ok:false, error:'Не удалось сохранить изменения шаблона.'};
    return {ok:true, item};
  }
  function remove(id){
    const key = String(id == null ? '' : id);
    const items = load();
    const next = items.filter(function(item){ return item.id !== key; });
    if (next.length === items.length) return {ok:false, error:'Шаблон не найден.'};
    if (!persist(next)) return {ok:false, error:'Не удалось удалить шаблон.'};
    return {ok:true};
  }

  const EXPORT_VERSION = 1;
  const MAX_IMPORT_BYTES = 2_000_000;
  const MAX_IMPORT_ITEMS = 2000;

  function exportData(){
    return {
      schemaVersion: EXPORT_VERSION,
      app: 'ElectroAssist',
      exportedAt: nowIso(),
      templates: load()
    };
  }
  function exportJson(){
    return JSON.stringify(exportData(), null, 2) + '\n';
  }
  function parsePayload(input){
    let raw = input;
    if (typeof input === 'string') {
      if (input.length > MAX_IMPORT_BYTES) return {ok:false, error:'Файл слишком большой для импорта шаблонов.'};
      try { raw = JSON.parse(input); } catch (_) { return {ok:false, error:'Не удалось прочитать JSON: файл повреждён или выбран не тот формат.'}; }
    }
    let list;
    if (Array.isArray(raw)) {
      list = raw;
    } else if (raw && typeof raw === 'object' && Array.isArray(raw.templates)) {
      if (raw.schemaVersion !== undefined && Number(raw.schemaVersion) !== EXPORT_VERSION) {
        return {ok:false, error:'Неподдерживаемая версия файла шаблонов: ' + String(raw.schemaVersion)};
      }
      list = raw.templates;
    } else {
      return {ok:false, error:'Файл не похож на экспорт шаблонов ElectroAssist.'};
    }
    if (!list.length) return {ok:false, error:'Файл не содержит шаблонов.'};
    if (list.length > MAX_IMPORT_ITEMS) return {ok:false, error:'В файле слишком много записей для импорта.'};
    return {ok:true, templates:list};
  }
  function importPayload(input){
    const parsed = parsePayload(input);
    if (!parsed.ok) return parsed;
    const items = load();
    const usedIds = new Set(items.map(function(item){ return item.id; }));
    let added = 0, updated = 0, skipped = 0;
    for (let i = 0; i < parsed.templates.length; i++) {
      let item;
      try { item = normalize(parsed.templates[i], i); } catch (_) { item = null; }
      if (!item) { skipped++; continue; }
      let index = items.findIndex(function(existing){ return existing.id === item.id; });
      if (index < 0) {
        const key = item.toolId + '|' + item.name.toLowerCase();
        index = items.findIndex(function(existing){ return existing.toolId + '|' + existing.name.toLowerCase() === key; });
      }
      if (index >= 0) {
        const old = items[index];
        items[index] = Object.assign({}, item, {
          id: old.id,
          createdAt: old.createdAt || item.createdAt
        });
        usedIds.add(old.id);
        updated++;
        continue;
      }
      if (items.length >= MAX_TEMPLATES) { skipped++; continue; }
      let id = item.id;
      if (!id || usedIds.has(id)) {
        do { id = newId(); } while (usedIds.has(id));
      }
      items.unshift(Object.assign({}, item, {id}));
      usedIds.add(id);
      added++;
    }
    if (!added && !updated) return {ok:false, error:'В файле не найдено корректных шаблонов.', added, updated, skipped};
    if (!persist(items)) return {ok:false, error:'Не удалось сохранить импортированные шаблоны: локальное хранилище недоступно или переполнено.', added, updated, skipped};
    return {ok:true, added, updated, skipped, total:items.length};
  }
  function importJson(text){
    return importPayload(text);
  }

  return {KEY, MAX_TEMPLATES, EXPORT_VERSION, normalize, load, list, get, create, update, remove, persist, exportData, exportJson, parsePayload, importPayload, importJson};
});
