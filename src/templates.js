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
    const name = (String(raw.name == null ? '' : raw.name).trim().slice(0, 120) || toolTitle || toolId).slice(0, 120);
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

  return {KEY, MAX_TEMPLATES, normalize, load, list, get, create, update, remove, persist};
});
