/* Настройки меню и темы: скрытые инструменты, дерево разделов и выбор темы.
 *
 * Состояние скрытых разделов хранится как набор ID скрытых инструментов:
 * раздел или подраздел считается скрытым, когда скрыты все его инструменты.
 * Новые инструменты после обновления поэтому появляются в меню сразу.
 * Модуль не зависит от DOM на этапе загрузки и пригоден для проверки в Node.
 */
(function(root, factory){
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.EAMenuSettings = api;
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this), function(root){
  'use strict';
  const STORAGE_KEY = 'ea.hiddenTools.v1';
  const FILTERS_KEY = 'ea.filtersHidden.v1';
  const BACKUP_KEY = 'ea.menuShowAllBackup.v1';
  const THEME_KEY = 'ea.theme.v1';
  const HEADER_KEY = 'ea.hiddenHeaderButtons.v1';
  const THEMES = ['system', 'light', 'dark'];
  const HEADER_BUTTONS = [
    {id: 'tpl', label: 'Шаблоны'},
    {id: 'proto', label: 'Протоколы'},
    {id: 'sch', label: 'Схемы'},
    {id: 'jl', label: 'Журнал'},
    {id: 'cmp', label: 'Сравнить'},
    {id: 'favnav', label: 'Избранное'},
    {id: 'norm', label: 'Нормы'},
    {id: 'lib', label: 'Библиотека (если подключена)'}
  ];
  let hiddenCache = null;

  function storage(){
    try { return root && root.localStorage ? root.localStorage : null; } catch (error) { return null; }
  }
  function allTools(){
    try {
      if (root && Array.isArray(root.T)) return root.T;
      if (typeof T !== 'undefined' && Array.isArray(T)) return T;
    } catch (error) {}
    return [];
  }
  function structure(){
    try { return root && root.EACatalogStructure ? root.EACatalogStructure : null; } catch (error) { return null; }
  }
  function allSections(){
    const S = structure();
    if (!S) return [];
    if (Array.isArray(S.ALL)) return S.ALL;
    return (Array.isArray(S.SECTIONS) ? S.SECTIONS : []).concat(Array.isArray(S.FAULTS) ? S.FAULTS : []);
  }
  function sectionByKey(key){
    return allSections().find(function(section){ return section.key === key; }) || null;
  }
  function sectionIds(section){
    const ids = [];
    if (!section || !Array.isArray(section.subsections)) return ids;
    section.subsections.forEach(function(subsection){
      if (Array.isArray(subsection.ids)) ids.push.apply(ids, subsection.ids);
    });
    return ids;
  }
  function subsectionIds(key, name){
    const section = sectionByKey(key);
    if (!section || !Array.isArray(section.subsections)) return [];
    const subsection = section.subsections.find(function(item){ return item.name === name; });
    return subsection && Array.isArray(subsection.ids) ? subsection.ids.slice() : [];
  }
  function loadHidden(){
    if (hiddenCache) return hiddenCache;
    hiddenCache = new Set();
    try {
      const raw = storage() ? storage().getItem(STORAGE_KEY) : null;
      if (!raw) return hiddenCache;
      const list = JSON.parse(raw);
      if (!Array.isArray(list)) return hiddenCache;
      const known = new Set(allTools().map(function(tool){ return tool.id; }));
      list.forEach(function(id){
        if (typeof id === 'string' && (!known.size || known.has(id))) hiddenCache.add(id);
      });
    } catch (error) {}
    return hiddenCache;
  }
  function saveHidden(){
    try {
      const store = storage();
      if (store) store.setItem(STORAGE_KEY, JSON.stringify(Array.from(loadHidden()).sort()));
    } catch (error) {}
  }
  function isVisible(id){
    return !loadHidden().has(String(id || ''));
  }
  function hiddenCount(){
    return loadHidden().size;
  }
  function setToolHidden(id, hide){
    const key = String(id || '');
    if (!key) return false;
    const set = loadHidden();
    if (hide) set.add(key); else set.delete(key);
    saveHidden();
    clearBackup();
    return set.has(key);
  }
  function setIdsHidden(ids, hide){
    const set = loadHidden();
    (ids || []).forEach(function(id){
      if (hide) set.add(id); else set.delete(id);
    });
    saveHidden();
    clearBackup();
  }
  function setSectionHidden(key, hide){
    setIdsHidden(sectionIds(sectionByKey(key)), hide);
  }
  function setSubsectionHidden(key, name, hide){
    setIdsHidden(subsectionIds(key, name), hide);
  }
  function hiddenHeaderSet(){
    const set = new Set();
    try {
      const store = storage();
      const raw = store ? store.getItem(HEADER_KEY) : null;
      if (!raw) return set;
      const list = JSON.parse(raw);
      const known = new Set(HEADER_BUTTONS.map(function(item){ return item.id; }));
      if (Array.isArray(list)) list.forEach(function(id){ if (typeof id === 'string' && known.has(id)) set.add(id); });
    } catch (error) {}
    return set;
  }
  function saveHiddenHeader(set){
    try {
      const store = storage();
      if (!store) return;
      if (set.size) store.setItem(HEADER_KEY, JSON.stringify(Array.from(set).sort()));
      else store.removeItem(HEADER_KEY);
    } catch (error) {}
  }
  function headerButtons(){
    const hidden = hiddenHeaderSet();
    return HEADER_BUTTONS.map(function(item){ return {id: item.id, label: item.label, visible: !hidden.has(item.id)}; });
  }
  function hiddenHeaderCount(){ return hiddenHeaderSet().size; }
  function isHeaderButtonVisible(id){ return !hiddenHeaderSet().has(String(id || '')); }
  function setHeaderButtonHidden(id, hide){
    const key = String(id || '');
    if (!HEADER_BUTTONS.some(function(item){ return item.id === key; })) return false;
    const set = hiddenHeaderSet();
    if (hide) set.add(key); else set.delete(key);
    saveHiddenHeader(set);
    return set.has(key);
  }
  function showAllHeaderButtons(){ saveHiddenHeader(new Set()); }
  function applyFiltersHidden(hide){
    try {
      const store = storage();
      if (store) {
        if (hide) store.setItem(FILTERS_KEY, '1');
        else store.removeItem(FILTERS_KEY);
      }
    } catch (error) {}
  }
  function filtersHidden(){
    try {
      const store = storage();
      return !!(store && store.getItem(FILTERS_KEY) === '1');
    } catch (error) { return false; }
  }
  function setFiltersHidden(hide){
    applyFiltersHidden(hide);
    clearBackup();
    return !!hide;
  }
  function loadBackup(){
    try {
      const store = storage();
      if (!store) return null;
      const raw = store.getItem(BACKUP_KEY);
      if (!raw) return null;
      const data = JSON.parse(raw);
      if (!data || typeof data !== 'object') return null;
      const known = new Set(allTools().map(function(tool){ return tool.id; }));
      const hidden = Array.isArray(data.hidden) ? data.hidden.filter(function(id){ return typeof id === 'string' && (!known.size || known.has(id)); }) : [];
      const filters = !!data.filtersHidden;
      if (!hidden.length && !filters) return null;
      return { hidden: hidden, filtersHidden: filters };
    } catch (error) { return null; }
  }
  function saveBackup(data){
    try {
      const store = storage();
      if (store) store.setItem(BACKUP_KEY, JSON.stringify(data));
    } catch (error) {}
  }
  function clearBackup(){
    try {
      const store = storage();
      if (store) store.removeItem(BACKUP_KEY);
    } catch (error) {}
  }
  function restoreInfo(){
    const backup = loadBackup();
    return backup ? { tools: backup.hidden.length, filters: backup.filtersHidden } : null;
  }
  function restoreAll(){
    const backup = loadBackup();
    if (!backup) return false;
    const set = loadHidden();
    set.clear();
    backup.hidden.forEach(function(id){ set.add(id); });
    saveHidden();
    applyFiltersHidden(backup.filtersHidden);
    clearBackup();
    return true;
  }
  function showAll(){
    const set = loadHidden();
    const filters = filtersHidden();
    if (set.size || filters) {
      saveBackup({ hidden: Array.from(set).sort(), filtersHidden: filters });
      set.clear();
      saveHidden();
      applyFiltersHidden(false);
    }
  }
  function stateForIds(ids){
    const set = loadHidden();
    const total = ids.length;
    let visible = 0;
    ids.forEach(function(id){ if (!set.has(id)) visible += 1; });
    return {
      total: total,
      visible: visible,
      checked: total > 0 && visible === total,
      indeterminate: visible > 0 && visible < total,
      hidden: total > 0 && visible === 0
    };
  }
  function sectionState(key){
    const section = typeof key === 'object' && key ? key : sectionByKey(key);
    return stateForIds(sectionIds(section));
  }
  function subsectionState(key, name){
    return stateForIds(subsectionIds(key, name));
  }
  function toolState(id){
    const visible = isVisible(id);
    return { total: 1, visible: visible ? 1 : 0, checked: visible, indeterminate: false, hidden: !visible };
  }
  function tree(){
    const S = structure();
    const tools = new Map(allTools().map(function(tool){ return [tool.id, tool]; }));
    const set = loadHidden();
    return (S && typeof S.entry === 'function' ? allSections() : []).map(function(section){
      const subsections = (section.subsections || []).map(function(subsection){
        const list = (subsection.ids || []).map(function(id){
          const tool = tools.get(id);
          return { id: id, title: tool ? tool.n : id, visible: !set.has(id) };
        });
        const state = stateForIds(list.map(function(tool){ return tool.id; }));
        return Object.assign({ name: subsection.name, tools: list }, state);
      }).filter(function(subsection){ return subsection.total > 0; });
      const state = stateForIds(sectionIds(section));
      return Object.assign({ key: section.key, title: section.title, subsections: subsections }, state);
    }).filter(function(section){ return section.total > 0; });
  }
  /* Узел, который нужно включить, чтобы открытый инструмент появился в меню. */
  function hiddenContext(id){
    if (isVisible(id)) return null;
    const S = structure();
    const entry = S && typeof S.entry === 'function' ? S.entry(id) : null;
    if (!entry) return { level: 'tool', key: String(id || ''), sub: '', title: String(id || '') };
    const section = sectionByKey(entry.section);
    if (section && sectionState(section).hidden) {
      return { level: 'section', key: section.key, sub: '', title: section.title };
    }
    const ids = subsectionIds(entry.section, entry.subsection);
    if (ids.length && ids.every(function(item){ return !isVisible(item); })) {
      return { level: 'subsection', key: entry.section, sub: entry.subsection, title: entry.subsection };
    }
    return { level: 'tool', key: String(id), sub: '', title: String(id) };
  }
  function normalizeTheme(value){
    return THEMES.indexOf(value) >= 0 ? value : 'system';
  }
  function getTheme(){
    try {
      const store = storage();
      return normalizeTheme(store ? store.getItem(THEME_KEY) : 'system');
    } catch (error) { return 'system'; }
  }
  function applyTheme(mode){
    const value = normalizeTheme(mode);
    const doc = root && root.document;
    const html = doc && doc.documentElement;
    if (html && html.dataset) {
      if (value === 'system') delete html.dataset.theme;
      else html.dataset.theme = value;
    }
    try {
      const store = storage();
      if (store) {
        if (value === 'system') store.removeItem(THEME_KEY);
        else store.setItem(THEME_KEY, value);
      }
    } catch (error) {}
    return value;
  }
  function resolveTheme(mode){
    const value = normalizeTheme(mode);
    if (value === 'dark' || value === 'light') return value;
    try {
      return root && typeof root.matchMedia === 'function' && root.matchMedia('(prefers-color-scheme:dark)').matches ? 'dark' : 'light';
    } catch (error) { return 'light'; }
  }
  function reload(){
    hiddenCache = null;
  }
  return {
    STORAGE_KEY: STORAGE_KEY,
    FILTERS_KEY: FILTERS_KEY,
    BACKUP_KEY: BACKUP_KEY,
    THEME_KEY: THEME_KEY,
    HEADER_KEY: HEADER_KEY,
    THEMES: THEMES,
    HEADER_BUTTONS: HEADER_BUTTONS,
    headerButtons: headerButtons,
    hiddenHeaderCount: hiddenHeaderCount,
    isHeaderButtonVisible: isHeaderButtonVisible,
    setHeaderButtonHidden: setHeaderButtonHidden,
    showAllHeaderButtons: showAllHeaderButtons,
    getHiddenIds: function(){ return Array.from(loadHidden()).sort(); },
    hiddenCount: hiddenCount,
    isVisible: isVisible,
    filtersHidden: filtersHidden,
    setFiltersHidden: setFiltersHidden,
    restoreInfo: restoreInfo,
    restoreAll: restoreAll,
    setToolHidden: setToolHidden,
    setSectionHidden: setSectionHidden,
    setSubsectionHidden: setSubsectionHidden,
    showAll: showAll,
    sectionState: sectionState,
    subsectionState: subsectionState,
    toolState: toolState,
    tree: tree,
    hiddenContext: hiddenContext,
    normalizeTheme: normalizeTheme,
    getTheme: getTheme,
    applyTheme: applyTheme,
    resolveTheme: resolveTheme,
    reload: reload
  };
});
