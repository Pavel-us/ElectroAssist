/* Совместимость реестра: удалённые дубли перенаправляются на расширенные
 * инструменты. Модуль не зависит от реестра T и работает как в браузере, так
 * и в Node (для тестов). Старые идентификаторы сохраняются в избранном и
 * журнале, поэтому при загрузке они мигрируют на актуальные инструменты. */
(function(root, factory){
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.EAToolAliases = api;
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this), function(){
  'use strict';
  const ALIASES = Object.freeze({
    ma: 'signal_scaling_diagnostics',
    analogscale: 'signal_scaling_diagnostics',
    loop420_budget: 'loop_voltage_budget',
    errsum: 'kip_channel_error',
    cable_zrx: 'cableparams',
    distributed_drop: 'distributed',
    conduit_fill: 'conduitfill',
    neutral_harmonics: 'neutral',
    cable_adiabatic: 'cablethermal',
    motor_reverse: 'motor_current_power',
    capcode: 'cap_marking'
  });
  /* Поисковые слова удалённых дублей: поиск по старому названию или
   * характерному термину приводит к расширенному инструменту. */
  const SEARCH_TERMS = Object.freeze({
    ma: 'токовая петля 4-20 ма шкала обрыв насыщение ne43 диагностика',
    analogscale: 'аналоговый сигнал масштабирование 4-20 0-20 0-10 инженерные единицы перегрузка выход за диапазон',
    loop420_budget: 'бюджет напряжения петли 4-20 ma падение сопротивление кабель барьер изолятор питание',
    errsum: 'сумматор погрешностей канала датчик линия модуль ввода rss приведённая',
    cable_zrx: 'кабель r x z импеданс реактивное сопротивление падение напряжения потери cos phi температура',
    distributed_drop: 'распределённые нагрузки сегменты несколько нагрузок падение напряжения линия',
    conduit_fill: 'заполнение трубы кабельного канала диаметр кабелей площадь процент',
    neutral_harmonics: 'ток нейтрали несимметрия третья гармоника фазные токи',
    cable_adiabatic: 'адиабатическая стойкость кабеля короткое замыкание i2t k2s2 сечение время отключения',
    motor_reverse: 'двигатель обратный расчёт ток мощность на валу входная мощность кпд cos phi',
    capcode: 'конденсатор код 104 473 маркировка ёмкость smd 4n7 буква допуска'
  });
  const STORAGE_KEYS = Object.freeze({ favorites: 'fav', journal: 'jr' });

  function resolveId(id){
    const key = id === undefined || id === null ? '' : String(id).trim();
    return Object.prototype.hasOwnProperty.call(ALIASES, key) ? ALIASES[key] : key;
  }
  function isAlias(id){
    return Object.prototype.hasOwnProperty.call(ALIASES, String(id === undefined || id === null ? '' : id).trim());
  }
  function resolve(id, tools){
    const target = resolveId(id);
    if (!Array.isArray(tools)) return null;
    return tools.find(tool => tool && tool.id === target) || null;
  }
  function searchTerms(id){
    const key = String(id === undefined || id === null ? '' : id).trim();
    const parts = [];
    if (SEARCH_TERMS[key]) parts.push(SEARCH_TERMS[key]);
    for (const oldId of Object.keys(ALIASES)){
      if (oldId !== key && ALIASES[oldId] === key && SEARCH_TERMS[oldId]) parts.push(SEARCH_TERMS[oldId]);
    }
    return parts.join(' ');
  }
  function migrateIdList(list){
    if (!Array.isArray(list)) return [];
    const out = [];
    for (const item of list){
      const id = resolveId(item);
      if (id && !out.includes(id)) out.push(id);
    }
    return out;
  }
  function migrateFavorites(list){
    return migrateIdList(list);
  }
  function migrateJournal(entries){
    if (!Array.isArray(entries)) return [];
    return entries.map(entry => {
      if (!entry || typeof entry !== 'object') return entry;
      const oldId = entry.id;
      const nextId = resolveId(oldId);
      if (nextId === oldId) return entry;
      const migrated = Object.assign({}, entry, { id: nextId });
      if (!migrated.legacyId) migrated.legacyId = oldId;
      return migrated;
    });
  }
  function readStorage(storage, key){
    try {
      if (!storage) return null;
      const raw = storage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch (error) {
      return null;
    }
  }
  function writeStorage(storage, key, value){
    try {
      if (!storage) return false;
      storage.setItem(key, JSON.stringify(value));
      return true;
    } catch (error) {
      return false;
    }
  }
  /* Миграция сохранённых данных. Возвращает итоговые значения и признак
   * изменения, чтобы вызывающая сторона могла перезаписать хранилище только
   * при реальном изменении. */
  function migrateStorage(storage){
    const favorites = migrateFavorites(readStorage(storage, STORAGE_KEYS.favorites) || []);
    const journal = migrateJournal(readStorage(storage, STORAGE_KEYS.journal) || []);
    let changed = false;
    const rawFavorites = readStorage(storage, STORAGE_KEYS.favorites);
    if (Array.isArray(rawFavorites) && JSON.stringify(rawFavorites) !== JSON.stringify(favorites)) changed = true;
    const rawJournal = readStorage(storage, STORAGE_KEYS.journal);
    if (Array.isArray(rawJournal) && JSON.stringify(rawJournal) !== JSON.stringify(journal)) changed = true;
    if (changed) {
      writeStorage(storage, STORAGE_KEYS.favorites, favorites);
      writeStorage(storage, STORAGE_KEYS.journal, journal);
    }
    return { favorites, journal, changed };
  }

  return {
    ALIASES,
    SEARCH_TERMS,
    STORAGE_KEYS,
    resolveId,
    isAlias,
    resolve,
    searchTerms,
    migrateIdList,
    migrateFavorites,
    migrateJournal,
    migrateStorage
  };
});
