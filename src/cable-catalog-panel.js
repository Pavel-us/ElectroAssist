/* ElectroAssist — кабельный каталог v2 как расчётный инструмент.
 *
 * Каталог (cable-catalog.js + модули данных) — источник паспортных данных:
 * марка, материал и класс жилы, изоляция, число жил и сечение, напряжение,
 * наружный диаметр, масса, R₂₀/X расчётной модели и коэффициент K.
 * Допустимый длительный ток каталог не хранит: он берётся из нормативного
 * движка (EANormative.ampacityTable) по активному профилю — IEC или ПУЭ.
 *
 * Модуль подключён до защитных обёрток core2.js, как справочник обмотчика:
 * инструмент получает общую защиту от NaN/Infinity и общие строки ссылок.
 * Фильтры — это поля инструмента, поэтому таблица каталога читает их из формы
 * расчёта, а кнопки строки передают исполнение в кабельные расчёты.
 */
(function(root, factory){
  const core = (typeof module !== 'undefined' && typeof require === 'function') ? require('./core.js') : null;
  const registry = core ? core.T : (typeof T !== 'undefined' ? T : null);
  const api = factory(root, registry);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.EACableCatalogPanel = api;
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this), function(root, T){
  'use strict';

  const pickApi = (root && root.EACatalogPick) || (typeof require === 'function' ? (() => { try { return require('./catalog-pick.js'); } catch (_) { return null; } })() : null);
  const citationsApi = (root && root.EACitations) || (typeof require === 'function' ? (() => { try { return require('./normative-citations.js'); } catch (_) { return null; } })() : null);
  const cite = value => citationsApi && typeof citationsApi.resolveString === 'function' ? citationsApi.resolveString(value) : value;
  const picker = pickApi ? pickApi.create('cable_catalog', {
    visibleKeys: () => allDialog && allDialog.open
      ? allFound().slice(0, allState.limit).map(record => String(record.vid))
      : filterItems(readFilters()).slice(0, PAGE).map(record => String(record.vid))
  }) : null;

  /* ---------------- Справочники предметной области ------------------------ */
  const MATERIAL_LABEL = {cu: 'Медь', al: 'Алюминий', bimetal: 'Биметалл', none: '—'};
  const INSULATION_LABEL = {
    pvc: 'ПВХ', xlpe: 'СПЭ', lshz: 'ПВХ пониженного дымообразования', paper: 'Бумажная пропитанная',
    rubber: 'Резина', tpe: 'ТПЭ', pp: 'ПП', ptfe: 'ПТФЭ', pe: 'ПЭ', silicone: 'Кремнийорганическая', none: '—'
  };
  /* Изоляция каталога → колонка нормативной таблицы и значение поля insul
   * кабельных расчётов. В таблицы B.52 входят только термопластик (ПВХ) и
   * термореактивная изоляция (СПЭ/ЭПР). Подменять ТПЭ, ПЭ, ПП и силикон на
   * СПЭ нельзя: у них другая допустимая температура жилы. ПТФЭ, бумажная
   * и кремнийорганическая изоляция в нормативные таблицы не входят. */
  const INSULATION_STD = {pvc: 'PVC', lshz: 'PVC', xlpe: 'XLPE', rubber: 'EPR'};
  const INSULATION_KEY = {pvc: 'pvc', lshz: 'pvc', xlpe: 'xlpe'};
  const MATERIAL_KEY = {cu: 'cu', al: 'al'};

  /* Способы прокладки. Письма IEC — ссылочные методы Приложения B; ПУЭ задаёт
   * только «воздух» и «землю». Метод действует только в своём профиле: чужой
   * метод не сводится к ближайшему, иначе ток был бы взят из другой таблицы. */
  const IEC_METHODS = [
    ['A1', 'A1 — провод в трубе в теплоизолированной стене'],
    ['A2', 'A2 — кабель в трубе в теплоизолированной стене'],
    ['B1', 'B1 — провод в трубе на стене'],
    ['B2', 'B2 — кабель в трубе или коробе на стене'],
    ['C', 'C — открыто на поверхности'],
    ['D1', 'D1 — кабель в трубе в земле'],
    ['D2', 'D2 — кабель непосредственно в земле'],
    ['E', 'E — многожильный кабель в свободном воздухе']
  ];
  const PUE_METHODS = [
    ['pue-air', cite('ПУЭ: воздух (табл. {{pue.cableCu.number}}, {{pue.cableAl.number}})')],
    ['pue-ground', cite('ПУЭ: земля (табл. {{pue.cableCu.number}}, {{pue.cableAl.number}})')]
  ];
  const METHOD_OPTIONS = [['', 'Не выбрано (C для IEC, воздух для ПУЭ)']]
    .concat(IEC_METHODS.map(item => [item[0], item[1], 'IEC 60364-5-52, Приложение B']))
    .concat(PUE_METHODS.map(item => [item[0], item[1], 'ПУЭ-7, гл. 1.3']));
  const METHOD_IDS = new Set(METHOD_OPTIONS.map(item => item[0]));
  const PUE_CONDITION = {'pue-air': 'air', 'pue-ground': 'ground'};
  const IEC_METHOD_IDS = new Set(IEC_METHODS.map(item => item[0]));
  /* Выбранный способ прокладки действует только в своём профиле. Пустое поле
   * означает принятый в профиле по умолчанию: C для IEC, воздух для ПУЭ.
   * Метод другого профиля не сводится молча к ближайшему: ток не показывается. */
  function effectiveMethod(method, currentProfile){
    const value = String(method || '');
    const kind = currentProfile || profile();
    if (!value) return kind === 'pue' ? 'pue-air' : 'C';
    if (kind === 'pue') return value === 'pue-air' || value === 'pue-ground' ? value : null;
    return IEC_METHOD_IDS.has(value) ? value : null;
  }

  /* Подписи категорий заданы статически: список вариантов поля строится при
   * загрузке модуля, когда данные каталога ещё не подключены. */
  const CATEGORY_LABEL = {
    power: 'Силовые кабели и провода',
    power_lv: 'Силовые НН',
    power_mv: 'Силовые СН',
    power_hv: 'Силовые ВН',
    flexible: 'Гибкие силовые',
    sip: 'СИП (воздушные линии)',
    bare: 'Неизолированные провода',
    control: 'Контрольные',
    instrumentation: 'КИПиА',
    thermocouple: 'Термопарные',
    compensating: 'Компенсационные',
    signal: 'Сигнальные и интерфейсные',
    coaxial: 'Коаксиальные',
    rf: 'Радиочастотные',
    optical: 'Оптические',
    optical_indoor: 'Оптические внутренние',
    optical_outdoor: 'Оптические наружные',
    optical_armoured: 'Оптические бронированные',
    optical_self_supporting: 'Оптические самонесущие',
    optical_submarine: 'Оптические подводные',
    special: 'Специальные',
    ship: 'Судовые',
    offshore: 'Морские / offshore',
    mining: 'Шахтные',
    excavator: 'Экскаваторные',
    drilling: 'Буровые',
    well: 'Скважинные / погружные',
    geophysical: 'Геофизические / каротажные',
    heat_resistant: 'Термостойкие (силикон, фторполимер)',
    welding: 'Сварочные',
    railway: 'Железнодорожные',
    automotive: 'Автомобильные',
    robotics: 'Роботизированные',
    drag_chain: 'Для кабельных цепей',
    submersible: 'Погружные насосные',
    special_industrial: 'Специальные промышленные'
  };
  const CATEGORY_IDS = Object.keys(CATEGORY_LABEL);
  const CATEGORY_OPTIONS = [['', 'Все категории']]
    .concat(CATEGORY_IDS.map(id => [id, CATEGORY_LABEL[id]]));
  const MATERIAL_OPTIONS = [['', 'Любой материал'], ['cu', 'Медь'], ['al', 'Алюминий'], ['bimetal', 'Биметалл']];
  const INSULATION_OPTIONS = [['', 'Любая изоляция'], ['pvc', 'ПВХ'], ['xlpe', 'СПЭ'], ['lshz', 'ПВХ пониженного дымообразования'], ['rubber', 'Резина'], ['pe', 'ПЭ'], ['paper', 'Бумажная пропитанная']];
  const CORES_OPTIONS = [['', 'Любое число жил'], ['1', '1 жила'], ['2', '2 жилы'], ['3', '3 жилы'], ['4', '4 жилы'], ['5', '5 и более']];

  const num = value => {
    if (typeof value === 'number') return value;
    if (value === null || value === undefined || value === '') return NaN;
    return Number(String(value).replace(',', '.'));
  };
  const fmt = (value, digits = 2) => (typeof value === 'number' && Number.isFinite(value))
    ? value.toLocaleString('ru', {maximumFractionDigits: digits})
    : '—';
  const esc = value => String(value === null || value === undefined ? '' : value)
    .replace(/[&<>"]/g, ch => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[ch]));
  const error = message => [['Ошибка ввода', message, '', 'bad']];

  /* ---------------- Доступ к данным --------------------------------------- */
  /* Каталог и данные читаются лениво: ядро и справочник подключены в
   * index.html, типоразмеры (5,8 МБ) догружаются скриптом при первом
   * открытии каталога. В Node модули подключаются при первом обращении.
   * Так подключение панели не тянет мегабайты данных в каждый тест. */
  function catalog(){
    if (root && root.EACableCatalog) return root.EACableCatalog;
    if (typeof require === 'function') {
      try { return require('./cable-catalog.js'); } catch (_) { return null; }
    }
    return null;
  }
  function dataCore(){
    return (root && root.EACableCatalogDataCore) || null;
  }
  /* Tauri-приложение отдаёт компактный реестр исполнений из встроенной
   * SQLite-базы командой cable_catalog_records. Веб-сборка и Node-тесты
   * продолжают читать JSON-модули данных из src/. */
  function tauriInvoke(){
    const tauri = root && root.__TAURI__;
    if (tauri && tauri.core && typeof tauri.core.invoke === 'function') return tauri.core.invoke.bind(tauri.core);
    return null;
  }
  let ready = false;
  let variantsState = 'idle';
  let sqlRecords = null;

  function finishSqlSnapshot(payload){
    const data = typeof payload === 'string' ? JSON.parse(payload) : payload;
    if (!data || !Array.isArray(data.records)) throw new Error('CableCatalog SQL: нет реестра исполнений');
    const categories = new Map();
    for (const category of data.categories || []) categories.set(category.category_id, category);
    const ancestry = new Map();
    const catPath = catId => {
      if (catId === null || catId === undefined || catId === '') return [];
      if (ancestry.has(catId)) return ancestry.get(catId);
      const chain = [];
      const guard = new Set();
      let cursor = catId;
      while (cursor && !guard.has(cursor)) {
        guard.add(cursor);
        chain.push(cursor);
        const node = categories.get(cursor);
        cursor = node ? node.parent_id : null;
      }
      ancestry.set(catId, chain);
      return chain;
    };
    const out = data.records.map(record => Object.assign({}, record, {catPath: catPath(record.catId)}));
    out.sort((a, b) => String(a.m).localeCompare(String(b.m), 'ru')
      || (a.sec || 0) - (b.sec || 0)
      || (a.cores || 0) - (b.cores || 0));
    sqlRecords = out;
    ready = true;
  }

  function loadSqlSnapshot(){
    const invoke = tauriInvoke();
    if (!invoke) { variantsState = 'failed'; return; }
    variantsState = 'loading';
    let pending;
    try { pending = invoke('cable_catalog_records'); }
    catch (_) { variantsState = 'failed'; return; }
    Promise.resolve(pending).then(payload => {
      try {
        finishSqlSnapshot(payload);
        variantsState = 'ready';
      } catch (_) {
        sqlRecords = null;
        ready = false;
        variantsState = 'failed';
      }
      records = null;
      if (mounted) {
        renderTable();
        /* Пересчёт сводки имеет смысл только пока открыт каталог: после
         * возврата на главную панель уже очищена, а cur равен null. */
        if (typeof root.calc === 'function' && typeof document !== 'undefined' && document.getElementById('cableCatalogPanel')) root.calc();
      }
    }, () => {
      variantsState = 'failed';
      sqlRecords = null;
      ready = false;
      records = null;
      if (mounted) renderTable();
    });
  }

  function injectScript(src, onload, onerror){
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.onload = onload;
    script.onerror = onerror;
    (document.head || document.body || document.documentElement).appendChild(script);
    return script;
  }

  function loadVariantsScript(){
    injectScript('cable-catalog-data-variants.js', () => {
      variantsState = 'ready';
      const api = catalog();
      const data = dataCore();
      const variants = root && root.EACableCatalogDataVariants;
      if (!api || !data || !variants) {
        variantsState = 'failed';
        renderTable();
        return;
      }
      try {
        api.load(Object.assign({}, data, {variants: variants.variants || []}), root.EACableCatalogReference || null);
        ready = true;
      } catch (_) {
        ready = false;
        variantsState = 'failed';
      }
      records = null;
      if (mounted) {
        renderTable();
        /* Пересчёт сводки имеет смысл только пока открыт каталог: после
         * возврата на главную панель уже очищена, а cur равен null. */
        if (typeof root.calc === 'function' && typeof document !== 'undefined' && document.getElementById('cableCatalogPanel')) root.calc();
      }
    }, () => {
      variantsState = 'failed';
      records = null;
      if (mounted) renderTable();
    });
  }

  function loadVariants(){
    if (variantsState === 'loading' || variantsState === 'ready') return;
    if (tauriInvoke()) { loadSqlSnapshot(); return; }
    if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
      variantsState = 'failed';
      return;
    }
    variantsState = 'loading';
    if (!dataCore()) {
      injectScript('cable-catalog-data-core.js', () => loadVariantsScript(), () => {
        variantsState = 'failed';
        records = null;
        if (mounted) renderTable();
      });
      return;
    }
    loadVariantsScript();
  }
  function ensureData(){
    if (ready) return true;
    if (tauriInvoke()) {
      if (variantsState === 'idle') loadVariants();
      return false;
    }
    const api = catalog();
    if (!api) return false;
    if (typeof require === 'function') {
      if (!dataCore() || !root.EACableCatalogDataVariants || !root.EACableCatalogReference) {
        try {
          require('./cable-catalog-data-core.js');
          require('./cable-catalog-data-variants.js');
          require('./cable-catalog-reference.js');
        } catch (_) { return false; }
      }
    } else {
      if (!dataCore()) {
        if (variantsState === 'idle') loadVariants();
        return false;
      }
      if (!root.EACableCatalogDataVariants) {
        if (variantsState === 'idle') loadVariants();
        return false;
      }
    }
    try {
      api.info();
      ready = true;
    } catch (_) { ready = false; }
    return ready;
  }
  function profile(){
    const N = root && root.EANormative;
    return (N && N.state && N.state.profile) || 'iec';
  }
  function normative(){
    return (root && root.EANormative) || null;
  }

  /* ---------------- Реестр исполнений ------------------------------------- */
  /* Записи строятся один раз: 5063 исполнения в 154 изделиях. Производные
   * поля подняты наверх, чтобы фильтрация не ходила по вложенным объектам. */
  let records = null;
  function buildRecords(){
    const out = [];
    const api = catalog();
    if (!api) return out;
    let products = [];
    try { products = api.products(); } catch (_) { return out; }
    const core = dataCore();
    const categories = new Map();
    if (core && Array.isArray(core.categories)) for (const item of core.categories) categories.set(item.category_id, item);
    for (const product of products) {
      const family = (() => { try { return api.family(product.family_id); } catch (_) { return null; } })();
      const construction = product.construction || {};
      const ratings = product.ratings || {};
      const category = categories.get(product.category_id);
      const familyName = family && family.names ? family.names.ru : product.family_id;
      const categoryName = category && category.names ? category.names.ru : product.category_id;
      /* Категории образуют дерево, поэтому фильтр по «Силовым НН» должен
       * находить и записи подкатегорий: сохраняем всю цепочку предков. */
      const ancestry = [];
      let cursor = product.category_id;
      const guard = new Set();
      while (cursor && !guard.has(cursor)) {
        guard.add(cursor);
        ancestry.push(cursor);
        const node = categories.get(cursor);
        cursor = node ? node.parent_id : null;
      }
      let variants = [];
      try { variants = api.variants(product.product_id); } catch (_) { variants = []; }
      for (const variant of variants) {
        const config = variant.core_configuration || {};
        const electrical = variant.electrical || {};
        const dims = variant.dimensions || {};
        const section = num(variant.cross_section_mm2);
        const cores = num(variant.cores);
        const ukv = variant.voltage ? num(variant.voltage.u_kv) : NaN;
        out.push({
          vid: variant.variant_id,
          pid: product.product_id,
          m: product.marking,
          fam: familyName,
          catId: product.category_id,
          catPath: ancestry,
          cat: categoryName,
          mat: construction.conductor_material || null,
          ins: construction.insulation || null,
          cls: construction.conductor_class || null,
          cores: Number.isFinite(cores) && cores > 0 ? cores : null,
          sec: Number.isFinite(section) && section > 0 ? section : null,
          ukv: Number.isFinite(ukv) ? ukv : null,
          od: Number.isFinite(num(dims.od_mm)) ? num(dims.od_mm) : null,
          mass: Number.isFinite(num(variant.mass_kg_km)) ? num(variant.mass_kg_km) : null,
          r20: Number.isFinite(num(electrical.r20_ohm_km)) ? num(electrical.r20_ohm_km) : null,
          x: Number.isFinite(num(electrical.x_ohm_km)) ? num(electrical.x_ohm_km) : null,
          k: Number.isFinite(num(ratings.k_a_sqrt_s_mm2)) ? num(ratings.k_a_sqrt_s_mm2) : null,
          tmax: Number.isFinite(num(ratings.conductor_max_c)) ? num(ratings.conductor_max_c) : null,
          display: config.display || null
        });
      }
    }
    out.sort((a, b) => String(a.m).localeCompare(String(b.m), 'ru')
      || (a.sec || 0) - (b.sec || 0)
      || (a.cores || 0) - (b.cores || 0));
    return out;
  }
  function items(){
    if (!records) {
      if (!ensureData()) return [];
      if (sqlRecords) return sqlRecords;
      records = buildRecords();
    }
    return records;
  }

  /* ---------------- Допустимый ток из нормативного движка ------------------ */
  /* Контекст таблицы зависит только от материала, изоляции, числа жил и
   * способа прокладки, поэтому таблица считается один раз на комбинацию:
   * иначе 200 отрисованных строк пересобирали бы её на каждую строку. */
  const izCache = new Map();
  function contextFor(record, method, loaded){
    if (!record) return null;
    const mat = record.mat === 'al' ? 'al' : record.mat === 'cu' ? 'cu' : null;
    const ins = INSULATION_STD[record.ins] || null;
    if (!mat || !ins) return null;
    const rawCores = record.cores == null || record.cores === '' ? NaN : Number(record.cores);
    const cores = Number.isFinite(rawCores) && rawCores > 0 ? rawCores : 3;
    /* Требуемое число нагруженных жил из расчёта: таблица выбирается по нему,
     * а кабель с меньшим числом жил не получает ток большей графы. */
    let loadedConductors;
    const requested = loaded == null || loaded === '' ? null : Number(loaded);
    if (requested !== null) {
      if (!Number.isFinite(requested) || (requested !== 2 && requested !== 3)) return null;
      if (!Number.isFinite(rawCores) || rawCores < requested) return null;
      loadedConductors = requested;
    } else {
      loadedConductors = Math.min(cores, 3);
    }
    if (profile() === 'pue') {
      const condition = PUE_CONDITION[method];
      if (!condition) return null;
      if (cores === 1) {
        /* ПУЭ {{pue.cableCu.number}}/{{pue.cableAl.number}} не содержит одножильного кабеля в земле. */
        if (condition === 'ground') return null;
        return {installMethod: 'pue-air-single-core', cores: cores, coreCount: cores, loadedConductors: 1, ph: 1, install: 'air'};
      }
      const three = loadedConductors >= 3;
      if (condition === 'ground') return {installMethod: three ? 'pue-ground-three-core' : 'pue-ground-two-core', cores: cores, coreCount: cores, loadedConductors: loadedConductors, ph: three ? 3 : 1, install: 'ground'};
      return {installMethod: three ? 'pue-air-three-core' : 'pue-air-two-core', cores: cores, coreCount: cores, loadedConductors: loadedConductors, ph: three ? 3 : 1, install: 'air'};
    }
    /* Профиль IEC: движок строит таблицы {{iec.b52_2.number}}–{{iec.b52_5.number}} для двух и трёх
     * нагруженных проводников, поэтому одножильный кабель и методы F/G здесь
     * не поддерживаются — это ограничение данных, а не результат. */
    if (!IEC_METHOD_IDS.has(method)) return null;
    if (cores === 1) return null;
    return {
      installMethod: method,
      coreCount: cores,
      loadedConductors: loadedConductors,
      insulation: ins,
      cableType: 'multi-core',
      cableRatedVoltage: '750',
      ph: loadedConductors === 3 ? 3 : 1,
      install: method === 'D1' || method === 'D2' ? 'ground' : 'air'
    };
  }
  /* Метод приводится к действующему в профиле до построения контекста: метод
   * другого профиля даёт null и, следовательно, прочерк вместо подмены. */
  function izTable(record, method, loaded){
    const N = normative();
    if (!N || typeof N.ampacityTable !== 'function') return {table: null, origin: 'unsupported', context: null};
    const resolved = effectiveMethod(method, profile());
    if (!resolved) return {table: null, origin: 'unsupported', context: null};
    const ctx = contextFor(record, resolved, loaded);
    if (!ctx) return {table: null, origin: 'unsupported', context: null};
    const key = [profile(), resolved, record.mat, record.ins, record.cores, ctx.loadedConductors].join('|');
    if (izCache.has(key)) return izCache.get(key);
    let table = null, origin = 'unsupported';
    try {
      table = N.ampacityTable(record.mat, ctx) || null;
      origin = typeof N.ampacityOrigin === 'function' ? N.ampacityOrigin(record.mat, ctx) : 'unsupported';
    } catch (_) { table = null; origin = 'unsupported'; }
    const entry = {table: table, origin: origin, context: ctx};
    izCache.set(key, entry);
    return entry;
  }
  /* Прочерк означает, что в выбранном профиле нет строки для этого сочетания
   * условий, а не что ток равен нулю. */
  function izFor(record, method, loaded){
    const result = {value: null, origin: 'unsupported', label: ''};
    if (!record || record.sec === null) return result;
    const found = izTable(record, method, loaded);
    result.origin = found.origin;
    if (!found.table) return result;
    const raw = found.table[String(record.sec)];
    if (!Number.isFinite(raw)) return result;
    result.value = raw;
    const N = normative();
    if (N && typeof N.ampacitySourceLabel === 'function') {
      try {
        result.label = N.ampacitySourceLabel({
          material: record.mat,
          installMethod: found.context.installMethod,
          coreCount: record.cores,
          loadedConductors: found.context.loadedConductors,
          insulation: INSULATION_STD[record.ins],
          ph: found.context.ph,
          install: found.context.install
        });
      } catch (_) { result.label = ''; }
    }
    return result;
  }

  /* ---------------- Фильтры ------------------------------------------------ */
  const state = {query: '', cat: '', mat: '', ins: '', cores: '', secMin: '', secMax: '', ukv: '', method: ''};
  function fold(value){
    return String(value === null || value === undefined ? '' : value)
      .toLocaleLowerCase('ru').replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();
  }
  function filterItems(filters){
    const f = filters || state;
    const query = fold(f.query);
    const cat = String(f.cat || '');
    const mat = String(f.mat || '');
    const ins = String(f.ins || '');
    const cores = String(f.cores || '');
    const secMin = num(f.secMin), secMax = num(f.secMax), ukv = num(f.ukv);
    const hasMin = Number.isFinite(secMin) && secMin > 0;
    const hasMax = Number.isFinite(secMax) && secMax > 0;
    const hasU = Number.isFinite(ukv) && ukv > 0;
    return items().filter(record => {
      if (cat && !(record.catPath || [record.catId]).includes(cat)) return false;
      if (mat && record.mat !== mat) return false;
      if (ins && record.ins !== ins) return false;
      if (cores) {
        const wanted = num(cores);
        if (wanted >= 5 ? !(record.cores >= 5) : record.cores !== wanted) return false;
      }
      if (hasMin && !(record.sec >= secMin)) return false;
      if (hasMax && !(record.sec <= secMax)) return false;
      if (hasU && !(record.ukv <= ukv)) return false;
      if (query) {
        const hay = fold(record.m + ' ' + record.fam + ' ' + (record.display || ''));
        if (!hay.includes(query)) return false;
      }
      return true;
    });
  }

  /* ---------------- Передача данных в расчёты ----------------------------- */
  /* Сечения и способы прокладки, которые принимает расчёт «Кабель по
   * заданному сечению». Каталожное исполнение переносится только если все его
   * паспортные поля помещаются в собственные варианты этого расчёта. */
  const WIRE_SECTIONS = [1.5, 2.5, 4, 6, 10, 16, 25, 35, 50, 70, 95];
  const WIRE_INSTALLS = ['air', 'tray', 'pipe', 'ground'];
  const WIRE_INSTALL_LABEL = {air: 'на воздухе', tray: 'в лотке', pipe: 'в трубе', ground: 'в земле'};
  const PUE_INSTALL = {
    'pue-air-single-core': 'air', 'pue-air-two-core': 'air', 'pue-air-three-core': 'air',
    'pue-ground-two-core': 'ground', 'pue-ground-three-core': 'ground',
    'pue-tray-air': 'tray', 'tray': 'tray', 'pipe': 'pipe', 'parallel': 'air'
  };

  const CABLE_ACTION_TOOLS = ['quick', 'cable_sizing_full', 'cablemulti', 'cablebybreaker', 'cablebywire', 'cablebydrop', 'cablelength',
    'cableparams', 'cable_protect', 'cablethermal', 'instrument_cable_check', 'loop_voltage_budget',
    'wireRls', 'wirelengthr', 'wiresectionr', 'conduitfill', 'cable_gland_select', 'vl_min_section_pue',
    'cable_ampacity_correct', 'cablesc', 'network_sc', 'cable_max_length_ik', 'distributed', 'open',
    'trafo', 'trafoinrush', 'trafo_perf', 'transformer_parallel_compat',
    'vfd', 'vfdreactor', 'vfd_filter_select', 'vfd_brake_resistor_select',
    'motor', 'motor_select', 'motor_current_power', 'motor_starter_select', 'thermal_relay_select',
    'motor_mpcb_select', 'motor_star_delta_check', 'motor_coordination_check', 'motor_fuse_select'];
  const LOCAL_ACTION_TOOLS = new Set(['cablebywire', 'cablebydrop', 'cablelength',
    'cableparams', 'cable_protect', 'cablethermal', 'instrument_cable_check', 'loop_voltage_budget',
    'wireRls', 'wirelengthr', 'conduitfill', 'cable_gland_select', 'vl_min_section_pue',
    'cable_ampacity_correct', 'cablesc', 'network_sc', 'cable_max_length_ik', 'distributed', 'open',
    'trafo', 'trafoinrush', 'trafo_perf', 'transformer_parallel_compat',
    'vfdreactor', 'vfd_filter_select', 'vfd_brake_resistor_select',
    'motor', 'motor_current_power', 'motor_starter_select', 'thermal_relay_select',
    'motor_mpcb_select', 'motor_star_delta_check', 'motor_coordination_check', 'motor_fuse_select']);
  const VIA_WIRE_ACTION_TOOLS = new Set(['cable_sizing_full', 'quick', 'cablemulti', 'cablebybreaker']);

  function actionKindForTool(toolId) {
    if (['trafo', 'trafoinrush', 'trafo_perf', 'transformer_parallel_compat'].includes(toolId)) return 'transformer';
    if (['motor', 'motor_select', 'motor_current_power', 'motor_starter_select', 'thermal_relay_select', 'motor_mpcb_select', 'motor_star_delta_check', 'motor_coordination_check', 'motor_fuse_select'].includes(toolId)) return 'motor';
    if (['vfd', 'vfdreactor', 'vfd_filter_select', 'vfd_brake_resistor_select'].includes(toolId)) return 'vfd';
    if (['conduitfill', 'cable_gland_select'].includes(toolId)) return 'accessory';
    if (['wireRls', 'wirelengthr', 'wiresectionr'].includes(toolId)) return 'wire';
    if (toolId === 'vl_min_section_pue') return 'sip';
    return 'cable';
  }

  function targetPhaseFor(toolId, values) {
    const v = values || {};
    if (toolId === 'cable_sizing_full') {
      const ph = String(v.ph == null || v.ph === '' ? '3' : v.ph);
      if (ph === '3') return 3;
      if (ph !== '1') return null;
      return String(v.currentType || 'ac') === 'dc' ? 0 : 1;
    }
    if (CABLE_ACTION_TOOLS.includes(toolId)) {
      const ph = Number(v.ph);
      return ph === 3 ? 3 : (ph === 0 || ph === 1) ? ph : null;
    }
    return null;
  }
  function requiredLoadedFor(toolId, values) {
    const v = values || {};
    if (toolId === 'cable_protect' || toolId === 'cable_ampacity_correct') {
      const loaded = Number(v.cores);
      return Number.isFinite(loaded) && loaded >= 1 ? loaded : null;
    }
    if (toolId === 'instrument_cable_check' || toolId === 'loop_voltage_budget') return 2;
    const ph = targetPhaseFor(toolId, v);
    return ph === null ? null : (ph === 3 ? 3 : 2);
  }

  /* Проверка паспортных данных исполнения каталога. Возвращает причину
   * отказа, а не подменяет неподходящие поля. */
  function recordCheck(record, required, options) {
    const o = options || {};
    const requireInsulation = o.requireInsulation !== false;
    const requireX = o.requireX !== false;
    const requireMaterial = o.requireMaterial !== false;
    const requireCores = o.requireCores !== false;
    if (!record) return {ok: false, reason: 'нет данных исполнения каталога'};
    let mat = null;
    if (requireMaterial) {
      mat = MATERIAL_KEY[record.mat];
      if (!mat) {
        const label = record.mat ? (MATERIAL_LABEL[record.mat] || record.mat) : 'не указан';
        return {ok: false, reason: `материал жилы «${label}» не переносится: расчёт поддерживает медь и алюминий`};
      }
    }
    let insul = null;
    if (requireInsulation) {
      insul = INSULATION_KEY[record.ins];
      if (!insul) {
        const label = record.ins ? (INSULATION_LABEL[record.ins] || record.ins) : 'не указана';
        return {ok: false, reason: `изоляция «${label}» не переносится: расчёт поддерживает ПВХ и СПЭ (XLPE)`};
      }
    }
    const sec = record.sec == null || record.sec === '' ? NaN : Number(record.sec);
    if (!Number.isFinite(sec) || sec <= 0) {
      return {ok: false, reason: 'в каталоге не указано положительное сечение жилы'};
    }
    if (o.sectionList && !WIRE_SECTIONS.includes(sec)) {
      return {ok: false, reason: `сечение ${fmt(sec, 3)} мм² отсутствует в списке сечений расчёта (1,5…95 мм²)`};
    }
    let x = null;
    if (requireX) {
      x = record.x == null || record.x === '' ? NaN : Number(record.x);
      if (!Number.isFinite(x) || x < 0) {
        return {ok: false, reason: 'в каталоге не указано реактивное сопротивление X (Ом/км)'};
      }
    }
    const coresRaw = record.cores == null || record.cores === '' ? NaN : Number(record.cores);
    let cores = Number.isFinite(coresRaw) && coresRaw >= 1 ? coresRaw : null;
    if (requireCores) {
      if (cores === null) return {ok: false, reason: 'в каталоге не указано число жил'};
      if (required != null && cores < required) {
        const label = required === 3 ? 'трёхфазная сеть' : (required >= 4 ? 'четыре нагруженных проводника' : 'однофазная/DC сеть');
        return {ok: false, reason: `число жил ${cores} меньше требуемых нагруженных жил (${required}: ${label})`};
      }
    }
    return {ok: true, mat, insul, sec, x, cores, mappedFromLshz: record.ins === 'lshz', extraCores: required != null && cores != null && cores > required ? cores - required : 0};
  }

  /* Способ прокладки для целевого расчёта: явное поле install, а если оно
   * скрыто режимом исходного расчёта — действующий метод прокладки. */
  function targetInstallForSizing(values) {
    const v = values || {};
    const explicit = String(v.install == null ? '' : v.install);
    if (WIRE_INSTALLS.includes(explicit) && explicit) return {install: explicit, derived: false, source: ''};
    const code = String(v.normMethod || v.variant || '');
    if (code && PUE_INSTALL[code]) return {install: PUE_INSTALL[code], derived: false, source: ''};
    let method = '';
    if (code) {
      const parts = code.split('-');
      method = parts.find(part => /^(A1|A2|B1|B2|C|D1|D2|E|F|G)$/.test(part)) || '';
      if (!method) {
        const N = normative();
        if (N && typeof N.installationChoices === 'function') {
          try {
            const cat = N.installationChoices(profile());
            const hit = cat && Array.isArray(cat.choices) ? cat.choices.find(choice => String(choice.id) === code) : null;
            if (hit && /^(A1|A2|B1|B2|C|D1|D2|E|F|G)$/.test(String(hit.id))) method = String(hit.id);
          } catch (_) { /* каталог способов прокладки недоступен — сработает запасной метод ниже */ }
        }
      }
    }
    if (!method) method = String(v.method || '');
    if (/^(A1|A2|B1|B2)$/.test(method)) return {install: 'pipe', derived: true, source: method};
    if (method === 'C') return {install: 'air', derived: true, source: method};
    if (/^(D1|D2)$/.test(method)) return {install: 'ground', derived: true, source: method};
    if (/^[EFG]$/.test(method)) return {install: /tray|perforated|ladder/i.test(code) ? 'tray' : 'air', derived: true, source: method};
    return null;
  }

  function sourceNumber(values, key) {
    const raw = values ? values[key] : undefined;
    return raw == null || raw === '' ? NaN : Number(raw);
  }
  function validSourceBasics(v, targetPh) {
    const U = sourceNumber(v, 'U'), L = sourceNumber(v, 'L'), cosRaw = sourceNumber(v, 'cos');
    const cos = targetPh === 0 ? 1 : cosRaw;
    if (!Number.isFinite(U) || U <= 0) return {ok: false, reason: 'в исходном расчёте не задано напряжение U > 0'};
    if (!Number.isFinite(L) || L < 0) return {ok: false, reason: 'в исходном расчёте не задана длина L ≥ 0'};
    if (!Number.isFinite(cos) || cos < 0 || cos > 1) return {ok: false, reason: 'в исходном расчёте cosφ должен быть в диапазоне 0…1'};
    return {ok: true, U, L, cos};
  }

  /* Перенос из комплексного подбора в «Кабель по заданному сечению»:
   * проверяются сеть, число нагруженных жил и поля, которые принимает цель. */
  function sizingSourceCheck(v) {
    const targetPh = targetPhaseFor('cable_sizing_full', v);
    if (targetPh === null) return {ok: false, reason: 'в исходном расчёте не выбрана сеть (трёхфазная AC, однофазная AC или однофазная DC)'};
    const required = targetPh === 3 ? 3 : 2;
    const loadedRaw = v.loaded;
    if (loadedRaw !== undefined && loadedRaw !== null && loadedRaw !== '') {
      const loaded = Number(loadedRaw);
      if (!Number.isFinite(loaded) || !Number.isInteger(loaded) || loaded < 1 || loaded > 4) {
        return {ok: false, reason: 'число нагруженных проводников в исходном расчёте должно быть целым 1–4'};
      }
      if (loaded === 4) {
        return {ok: false, reason: '4 нагруженных проводника нельзя переносить в «Кабель по заданному сечению»: расчёт по заданному сечению поддерживает 2 или 3 нагруженные жилы'};
      }
      if (loaded !== required) {
        return {ok: false, reason: `в исходном расчёте указано ${loaded} нагруженных проводник(а/ов), а выбранной сети требуется ${required}; исправьте число нагруженных проводников или сеть перед переносом`};
      }
    }
    const basics = validSourceBasics(v, targetPh);
    if (!basics.ok) return basics;
    const du = sourceNumber(v, 'du'), temp = sourceNumber(v, 'ambientC'), group = sourceNumber(v, 'group');
    if (!Number.isFinite(du) || du <= 0) return {ok: false, reason: 'в исходном расчёте не задано допустимое падение напряжения > 0'};
    if (!Number.isFinite(temp)) return {ok: false, reason: 'в исходном расчёте не задана температура окружающей среды'};
    if (!Number.isFinite(group) || group < 1) return {ok: false, reason: 'в исходном расчёте число сгруппированных цепей/кабелей должно быть ≥ 1'};
    if (v.parallel != null && v.parallel !== '' && Number(v.parallel) !== 1) {
      return {ok: false, reason: 'в исходном расчёте задано несколько параллельных проводников на фазу; «Кабель по заданному сечению» рассчитывает один кабель'};
    }
    const install = targetInstallForSizing(v);
    if (!install) return {ok: false, reason: 'не удалось определить способ прокладки исходного расчёта (воздух, лоток, труба или земля)'};
    return {
      ok: true, targetPh, required,
      fields: {U: basics.U, ph: targetPh, L: basics.L, du, cos: basics.cos, temp, group, install: install.install},
      installDerived: install.derived, installSource: install.source,
      limitations: ['В «Кабель по заданному сечению» не переносятся и не проверяются расчётный ток нагрузки I, ток КЗ, время срабатывания и термическая стойкость; сечение задано выбранным исполнением каталога.'],
      attention: []
    };
  }

  function quickSourceCheck(v) {
    const targetPh = targetPhaseFor('quick', v);
    if (targetPh === null) return {ok: false, reason: 'в «Быстром расчёте» не выбрана сеть (трёхфазная AC, однофазная AC или однофазная DC)'};
    const required = targetPh === 3 ? 3 : 2;
    const basics = validSourceBasics(v, targetPh);
    if (!basics.ok) return basics;
    let du = 5;
    const N = normative();
    if (N && typeof N.maxVoltageDrop === 'function') {
      try {
        const lim = Number(N.maxVoltageDrop());
        if (Number.isFinite(lim) && lim > 0) du = lim;
      } catch (_) { /* предел профиля недоступен — остаётся значение быстрого расчёта */ }
    }
    const limitations = [
      'расчётный ток, мощность P, сечение и автомат «Быстрого расчёта» не переносятся; выбранное сечение каталога проверяется в «Кабеле по заданному сечению» по Iдоп и ΔU.',
      `предел падения напряжения принят ${fmt(du, 3)} % как в «Быстром расчёте» (в его форме нет поля du).`,
      'коэффициент kt «Быстрого расчёта» не переносится; температура 30 °C, группировка 1 и способ прокладки «на воздухе» приняты по умолчанию «Кабеля по заданному сечению».'
    ];
    if (targetPh === 0) limitations.push('однофазная сеть постоянного тока перенесена как сеть постоянного тока (ph = 0)');
    return {
      ok: true, targetPh, required,
      fields: {U: basics.U, ph: targetPh, L: basics.L, du, cos: basics.cos, temp: 30, group: 1, install: 'air'},
      limitations, attention: ['temp', 'group', 'install']
    };
  }

  function cablemultiSourceCheck(v) {
    const targetPh = targetPhaseFor('cablemulti', v);
    if (targetPh === null) return {ok: false, reason: 'в «Комплексном подборе» не выбрана система (трёхфазная AC, однофазная AC или однофазная DC)'};
    const required = targetPh === 3 ? 3 : 2;
    const basics = validSourceBasics(v, targetPh);
    if (!basics.ok) return basics;
    const drop = sourceNumber(v, 'drop');
    if (!Number.isFinite(drop) || drop <= 0) return {ok: false, reason: 'в исходном расчёте не задано допустимое падение напряжения drop > 0'};
    const rawInstall = String(v.install == null ? '' : v.install);
    const installMap = {air: 'air', ground: 'ground', conduit: 'pipe'};
    if (!installMap[rawInstall]) return {ok: false, reason: 'в исходном расчёте выберите способ прокладки: воздух, земля или труба/канал'};
    const limitations = [
      'расчётный ток I, коэффициент k, ток КЗ Ik, время t, коэффициент K и ограничение Smax не переносятся; «Кабель по заданному сечению» проверяет выбранное сечение только по Iдоп и ΔU.',
      'температура 30 °C и группировка 1 приняты по умолчанию «Кабеля по заданному сечению»: в «Комплексном подборе» эти поля отсутствуют.'
    ];
    if (rawInstall === 'conduit') limitations.push('способ прокладки «труба/канал» передан как «в трубе» (pipe).');
    if (targetPh === 0) limitations.push('однофазная сеть постоянного тока перенесена как сеть постоянного тока (ph = 0)');
    const smaxRaw = sourceNumber(v, 'Smax');
    return {
      ok: true, targetPh, required, smax: Number.isFinite(smaxRaw) && smaxRaw > 0 ? smaxRaw : null,
      fields: {U: basics.U, ph: targetPh, L: basics.L, du: drop, cos: basics.cos, temp: 30, group: 1, install: installMap[rawInstall]},
      limitations, attention: ['temp', 'group']
    };
  }

  function cablebybreakerSourceCheck(v) {
    const targetPh = targetPhaseFor('cablebybreaker', v);
    if (targetPh === null) return {ok: false, reason: 'в исходном расчёте не выбрана сеть (трёхфазная AC, однофазная AC или однофазная DC)'};
    const required = targetPh === 3 ? 3 : 2;
    const basics = validSourceBasics(v, targetPh);
    if (!basics.ok) return basics;
    const du = sourceNumber(v, 'du'), temp = sourceNumber(v, 'temp'), group = sourceNumber(v, 'group');
    const install = String(v.install == null ? '' : v.install);
    if (!Number.isFinite(du) || du <= 0) return {ok: false, reason: 'в исходном расчёте не задано допустимое падение напряжения > 0'};
    if (!Number.isFinite(temp)) return {ok: false, reason: 'в исходном расчёте не задана температура окружающей среды'};
    if (!Number.isFinite(group) || group < 1) return {ok: false, reason: 'в исходном расчёте число нагруженных кабелей рядом должно быть ≥ 1'};
    if (!WIRE_INSTALLS.includes(install)) return {ok: false, reason: 'в исходном расчёте не выбран способ прокладки (воздух, лоток, труба или земля)'};
    const limitations = [
      'номинал автомата, его характеристика и проверка перегрузки не переносятся; выбранное сечение каталога проверяется в «Кабеле по заданному сечению» без согласования с автоматом.',
      'X выбранного исполнения взят из каталога (расчётная модель, provisional); значение xkm исходного расчёта не переносится.'
    ];
    if (targetPh === 0) limitations.push('однофазная сеть постоянного тока перенесена как сеть постоянного тока (ph = 0)');
    return {
      ok: true, targetPh, required,
      fields: {U: basics.U, ph: targetPh, L: basics.L, du, cos: basics.cos, temp, group, install},
      limitations, attention: ['xkm']
    };
  }

  function actionRecordName(record) {
    return `${record && record.m ? record.m : ''}${record && record.display ? ' ' + record.display : ''}`.trim();
  }
  function cableDetails(check, withExtras) {
    const parts = [`S = ${fmt(check.sec, 3)} мм²`, check.mat === 'al' ? 'алюминий' : 'медь'];
    if (withExtras) {
      parts.push(`изоляция ${check.insul === 'xlpe' ? 'XLPE' : 'ПВХ'}`);
      parts.push(`X = ${fmt(check.x, 3)} Ом/км`);
    }
    return parts.join(', ');
  }

  function recordCoefficient(record) {
    const raw = record ? record.k : null;
    if (raw == null || raw === '') return NaN;
    return Number(raw);
  }
  function localResult(toolId, record, prefill, check, required, limitations, notes, attention, noteText, estimate) {
    const lim = (limitations || []).slice();
    if (estimate) lim.push('оценочный режим: нормативные таблицы IEC/ПУЭ не применены; выбранное исполнение проверяется по оценочной модели.');
    return {
      ok: true, target: toolId, local: true, kind: actionKindForTool(toolId), prefill, required: required == null ? null : required, requiredLoaded: required == null ? null : required,
      limitations: lim, notes: notes || [], attention: attention || [], transferred: Object.keys(prefill),
      note: noteText || `Выбран кабель из каталога «${actionRecordName(record)}».`
    };
  }
  function cableparamsActionFor(v, record, estimate) {
    const required = requiredLoadedFor('cableparams', v);
    if (required === null) return {ok: false, target: 'cableparams', local: true, reason: 'выберите сеть: однофазная, трёхфазная или постоянный ток'};
    const check = recordCheck(record, required, {sectionList: false, requireInsulation: false, requireX: true, requireMaterial: true});
    if (!check.ok) return {ok: false, target: 'cableparams', local: true, reason: check.reason};
    const prefill = {S: check.sec, mat: check.mat, X: check.x};
    const limitations = [`X = ${fmt(check.x, 3)} Ом/км передано из каталога как расчётная модель (provisional); R₂₀ каталога не переносится — расчёт использует rho-модель, сверьте с паспортом изготовителя.`];
    const notes = [];
    if (check.extraCores > 0) notes.push(`в исполнении ${check.cores} жил: нагруженных по расчёту ${required}, остальные ${check.extraCores} могут быть PE/резервом`);
    const details = `S = ${fmt(check.sec, 3)} мм², ${check.mat === 'al' ? 'алюминий' : 'медь'}, X = ${fmt(check.x, 3)} Ом/км`;
    return localResult('cableparams', record, prefill, check, required, limitations, notes, [], `Выбран кабель из каталога «${actionRecordName(record)}»: ${details}.`, estimate);
  }
  function cableProtectActionFor(v, record, estimate) {
    const loaded = sourceNumber(v, 'cores');
    if (!Number.isFinite(loaded) || loaded < 1 || loaded > 4) return {ok: false, target: 'cable_protect', local: true, reason: 'в исходном расчёте выберите число нагруженных жил 2, 3 или 4'};
    const check = recordCheck(record, loaded, {sectionList: false, requireInsulation: true, requireX: false, requireMaterial: true});
    if (!check.ok) return {ok: false, target: 'cable_protect', local: true, reason: check.reason};
    const k = recordCoefficient(record);
    if (!Number.isFinite(k) || k <= 0) return {ok: false, target: 'cable_protect', local: true, reason: 'в каталоге не указан коэффициент k для термической проверки'};
    const prefill = {S: check.sec, mat: check.mat, insul: check.insul, k};
    const limitations = [`k = ${fmt(k, 0)} А·√с/мм² передано из каталога (по материалу и изоляции); проверьте применимость k к конкретному кабелю и условиям КЗ.`];
    if (check.mappedFromLshz) limitations.push('изоляция «ПВХ пониженного дымообразования» (lshz) в «Согласовании кабеля и защиты» передана как ПВХ (pvc): отдельного варианта lshz в расчёте нет');
    const notes = [];
    if (check.extraCores > 0) notes.push(`в исполнении ${check.cores} жил: нагруженных по расчёту ${loaded}, остальные ${check.extraCores} могут быть PE/резервом`);
    const details = `S = ${fmt(check.sec, 3)} мм², ${check.mat === 'al' ? 'алюминий' : 'медь'}, изоляция ${check.insul === 'xlpe' ? 'XLPE' : 'ПВХ'}, k = ${fmt(k, 0)} А·√с/мм²`;
    return localResult('cable_protect', record, prefill, check, loaded, limitations, notes, ['k'], `Выбран кабель из каталога «${actionRecordName(record)}»: ${details}.`, estimate);
  }
  function cableThermalActionFor(v, record, estimate) {
    const sec = record && record.sec != null && record.sec !== '' ? Number(record.sec) : NaN;
    if (!Number.isFinite(sec) || sec <= 0) return {ok: false, target: 'cablethermal', local: true, reason: 'в каталоге не указано положительное сечение жилы'};
    const k = recordCoefficient(record);
    if (!Number.isFinite(k) || k <= 0) return {ok: false, target: 'cablethermal', local: true, reason: 'в каталоге не указан коэффициент k для термической проверки'};
    const prefill = {S: sec, K: k};
    const limitations = [`K = ${fmt(k, 0)} А·√с/мм² передано из каталога (по материалу и изоляции); сверьте коэффициент K с паспортом кабеля и условиями КЗ.`];
    const details = `S = ${fmt(sec, 3)} мм², K = ${fmt(k, 0)} А·√с/мм²`;
    return localResult('cablethermal', record, prefill, null, null, limitations, [], ['K'], `Выбран кабель из каталога «${actionRecordName(record)}»: ${details}.`, estimate);
  }
  function instrumentActionFor(toolId, v, record, estimate) {
    const kind = String(v && v.kind || '4-20mA');
    const categories = toolId === 'instrument_cable_check'
      ? (kind === 'TC' ? ['thermocouple', 'compensating', 'instrumentation', 'control'] : ['instrumentation', 'control', 'signal', 'special_industrial'])
      : ['instrumentation', 'control', 'signal'];
    const catId = String(record && record.catId || '');
    if (!catId || !categories.includes(catId)) {
      return {ok: false, target: toolId, local: true, reason: 'категория исполнения не подходит для КИПиА/сигнальной линии выбранного типа'};
    }
    const sec = record && record.sec != null && record.sec !== '' ? Number(record.sec) : NaN;
    if (!Number.isFinite(sec) || sec <= 0) return {ok: false, target: toolId, local: true, reason: 'в каталоге не указано положительное сечение жилы'};
    const cores = record.cores == null || record.cores === '' ? NaN : Number(record.cores);
    if (!Number.isFinite(cores) || cores < 2) return {ok: false, target: toolId, local: true, reason: 'для измерительной/сигнальной линии нужно не менее 2 жил в исполнении'};
    if (toolId === 'instrument_cable_check') {
      const prefill = {S: sec};
      const limitations = ['R₂₀ каталога не переносится: проверка использует введённое rho; сверьте сопротивление петли и падение напряжения по паспорту кабеля.'];
      const details = `S = ${fmt(sec, 3)} мм², жил ${cores}`;
      return localResult(toolId, record, prefill, null, 2, limitations, [], [], `Выбран кабель из каталога «${actionRecordName(record)}»: ${details}.`, estimate);
    }
    const mat = MATERIAL_KEY[record.mat];
    if (!mat) return {ok: false, target: toolId, local: true, reason: 'материал жилы не переносится: расчёт петли поддерживает медь и алюминий'};
    const prefill = {S: sec, mat};
    const limitations = ['Rtx, Rin, Rbar, L, Vs и другие параметры петли не переносятся; R₂₀ каталога не переносится — сопротивление петли пересчитывается по введённым параметрам и rho-модели.'];
    const details = `S = ${fmt(sec, 3)} мм², ${mat === 'al' ? 'алюминий' : 'медь'}, жил ${cores}`;
    return localResult(toolId, record, prefill, null, 2, limitations, [], [], `Выбран кабель из каталога «${actionRecordName(record)}»: ${details}.`, estimate);
  }

  function wireReferenceActionFor(toolId, record, estimate) {
    const mat = MATERIAL_KEY[record && record.mat];
    if (!mat) return {ok: false, target: toolId, local: true, reason: 'в справочнике не указан материал жилы: поддерживаются медь и алюминий'};
    const sec = record && record.sec != null && record.sec !== '' ? Number(record.sec) : NaN;
    if (!Number.isFinite(sec) || sec <= 0) return {ok: false, target: toolId, local: true, reason: 'в справочнике не указано положительное сечение жилы'};
    const prefill = {S: sec, mat};
    const limitations = ['R₂₀max из справочника IEC 60228 / ГОСТ 22483 не переносится: расчёт использует rho/alpha-модель; при необходимости сверьте результат с таблицей стандарта.'];
    const details = `S = ${fmt(sec, 3)} мм², ${mat === 'al' ? 'алюминий' : 'медь'} (стандартное сечение IEC 60228 / ГОСТ 22483)`;
    const res = localResult(toolId, record, prefill, null, null, limitations, [], [], `Выбрано стандартное сечение «${fmt(sec, 3)} мм²»: ${details}.`, estimate);
    res.details = details;
    return res;
  }
  function wireSectionActionFor(v, record, estimate) {
    const mat = MATERIAL_KEY[record && record.mat];
    if (!mat) return {ok: false, target: 'wireRls', local: false, reason: 'в справочнике не указан материал жилы: поддерживаются медь и алюминий'};
    if (String(v.mat || '') !== mat) return {ok: false, target: 'wireRls', local: false, reason: 'материал выбранного стандартного сечения не совпадает с материалом исходного расчёта'};
    const sec = record && record.sec != null && record.sec !== '' ? Number(record.sec) : NaN;
    if (!Number.isFinite(sec) || sec <= 0) return {ok: false, target: 'wireRls', local: false, reason: 'в справочнике не указано положительное сечение жилы'};
    const L = sourceNumber(v, 'L'), T = sourceNumber(v, 'T'), rho = sourceNumber(v, 'rho'), alpha = sourceNumber(v, 'alpha'), Rc = sourceNumber(v, 'Rc');
    if (!Number.isFinite(L) || L < 0) return {ok: false, target: 'wireRls', local: false, reason: 'в исходном расчёте не задана длина L ≥ 0'};
    if (!Number.isFinite(T)) return {ok: false, target: 'wireRls', local: false, reason: 'в исходном расчёте не задана температура T'};
    if (!Number.isFinite(rho) || rho <= 0) return {ok: false, target: 'wireRls', local: false, reason: 'в исходном расчёте не задано удельное сопротивление rho > 0'};
    if (!Number.isFinite(alpha) || alpha < 0) return {ok: false, target: 'wireRls', local: false, reason: 'в исходном расчёте не задан температурный коэффициент alpha'};
    const parallel = Number(v.parallel), path = String(v.path || 'one');
    if (!Number.isInteger(parallel) || parallel < 1) return {ok: false, target: 'wireRls', local: false, reason: 'число параллельных жил должно быть целым числом ≥ 1'};
    if (!['one', 'loop'].includes(path)) return {ok: false, target: 'wireRls', local: false, reason: 'выберите путь измерения one или loop'};
    const prefill = {S: sec, mat, L, T, parallel, path, rho, alpha};
    const limitations = [
      'измеренное сопротивление R и исходная длина не переносятся как результат: «Сопротивление проводника по длине и сечению» пересчитывает R по выбранному сечению, длине, материалу и температуре.',
      'R₂₀max из справочника IEC 60228 / ГОСТ 22483 не переносится: расчёт использует rho/alpha-модель.'
    ];
    if (Number.isFinite(Rc) && Math.abs(Rc) > 1e-12) limitations.push(`суммарное сопротивление контактов/щупов Rc = ${fmt(Rc, 4)} Ом не переносится; проверьте результат с учётом контактов.`);
    return {
      ok: true, target: 'wireRls', local: false, kind: 'wire', prefill, required: null, requiredLoaded: null,
      limitations, notes: [], attention: [], transferred: Object.keys(prefill),
      note: `Стандартное сечение «${fmt(sec, 3)} мм²» (${mat === 'al' ? 'алюминий' : 'медь'}) перенесено в «Сопротивление проводника по длине и сечению» вместе с длиной, температурой и параметрами цепи.`
    };
  }
  function conduitActionFor(v, record, estimate) {
    const inner = record && record.inner != null && record.inner !== '' ? Number(record.inner) : NaN;
    if (!Number.isFinite(inner) || inner <= 0) return {ok: false, target: 'conduitfill', local: true, reason: 'в каталоге не указан внутренний диаметр трубы'};
    const prefill = {D: inner};
    const limitations = [`D = ${fmt(inner, 2)} мм подставлен из каталога (внутренний диаметр трубы); тип канала и предельное заполнение не переносятся и остаются текущими.`];
    const details = `труба: внутренний Ø ${fmt(inner, 2)} мм`;
    const res = localResult('conduitfill', record, prefill, null, null, limitations, [], [], `Выбрана труба из каталога «${actionRecordName(record)}»: ${details}.`, estimate);
    res.details = details;
    return res;
  }
  function glandActionFor(v, record, estimate) {
    const odMin = record && record.odMin != null && record.odMin !== '' ? Number(record.odMin) : NaN;
    const odMax = record && record.odMax != null && record.odMax !== '' ? Number(record.odMax) : NaN;
    if (!Number.isFinite(odMin) || !Number.isFinite(odMax) || odMin <= 0 || odMax < odMin) {
      return {ok: false, target: 'cable_gland_select', local: true, reason: 'в каталоге не указан корректный диапазон диаметров кабеля для ввода'};
    }
    const prefill = {dmin: odMin, dmax: odMax};
    const limitations = ['диапазон зажима dmin…dmax подставлен из каталога; степень защиты IP, материал, Ex-исполнение и фактический наружный диаметр кабеля d не переносятся — проверьте по паспорту и сертификату.'];
    const details = `кабельный ввод: диапазон Ø ${fmt(odMin, 2)}…${fmt(odMax, 2)} мм`;
    const res = localResult('cable_gland_select', record, prefill, null, null, limitations, [], [], `Выбран кабельный ввод из каталога «${actionRecordName(record)}»: ${details}.`, estimate);
    res.details = details;
    return res;
  }
  function vlSipActionFor(v, record, estimate) {
    if (!record || record.catId !== 'sip' || record.mat !== 'al') return {ok: false, target: 'vl_min_section_pue', local: true, reason: 'подставляются только исполнения СИП с алюминиевыми жилами'};
    const sec = record.sec != null && record.sec !== '' ? Number(record.sec) : NaN;
    if (!Number.isFinite(sec) || sec <= 0) return {ok: false, target: 'vl_min_section_pue', local: true, reason: 'в каталоге не указано положительное сечение СИП'};
    const prefill = {S: sec};
    const limitations = [`S = ${fmt(sec, 2)} мм² принято по исполнению СИП (ГОСТ 31946); остальные параметры ВЛ не переносятся — проверьте минимальное сечение и условия линии.`];
    const details = `СИП ${record.m || ''}${record.display ? ' ' + record.display : ''}: S = ${fmt(sec, 2)} мм², алюминий`;
    const res = localResult('vl_min_section_pue', record, prefill, null, null, limitations, [], [], `Выбран провод СИП из каталога «${actionRecordName(record)}»: ${details}.`, estimate);
    res.details = details;
    return res;
  }

  function simpleSectionAction(toolId, v, record, estimate, options) {
    const o = options || {};
    const check = recordCheck(record, o.required == null ? null : o.required, {
      sectionList: false,
      requireMaterial: o.requireMaterial === true,
      requireInsulation: o.requireInsulation === true,
      requireX: false,
      requireCores: o.requireCores === true
    });
    if (!check.ok) return {ok: false, target: toolId, local: true, reason: check.reason};
    const prefill = {};
    if (o.sectionKey) prefill[o.sectionKey] = check.sec;
    if (o.includeMat) prefill.mat = check.mat;
    if (o.includeInsul) prefill.insul = check.insul;
    const limitations = (o.limitations || []).slice();
    if (o.includeInsul && check.mappedFromLshz) limitations.push(`изоляция «ПВХ пониженного дымообразования» (lshz) в расчёте передана как ПВХ (pvc): отдельного варианта lshz в расчёте нет`);
    if (o.required != null && check.extraCores > 0) o.extraNote = `в исполнении ${check.cores} жил: нагруженных по расчёту ${o.required}, остальные ${check.extraCores} могут быть PE/резервом`;
    const details = o.details ? o.details(check) : `S = ${fmt(check.sec, 3)} мм²${o.includeMat ? ', ' + (check.mat === 'al' ? 'алюминий' : 'медь') : ''}${o.includeInsul ? ', изоляция ' + (check.insul === 'xlpe' ? 'XLPE' : 'ПВХ') : ''}`;
    const res = localResult(toolId, record, prefill, check, o.required == null ? null : o.required, limitations, o.extraNote ? [o.extraNote] : [], o.attention || [], o.note ? o.note(details) : `Выбран кабель из каталога «${actionRecordName(record)}»: ${details}.`, estimate);
    res.details = details;
    return res;
  }
  function cablescActionFor(v, record, estimate) {
    const ph = Number(v.ph), required = ph === 3 ? 3 : 2;
    return simpleSectionAction('cablesc', v, record, estimate, {
      required, requireMaterial: true, requireCores: true, sectionKey: 'S', includeMat: true,
      limitations: ['X и R₂₀max каталога не переносятся: расчёт тока КЗ использует введённые Zs, длину и модель сопротивления; проверьте результат по паспорту кабеля.'],
      note: details => `Выбран кабель из каталога «${actionRecordName(record)}»: ${details}. Сечение и материал подставлены в расчёт КЗ; Zs и длина не меняются.`
    });
  }
  function networkScActionFor(v, record, estimate) {
    return simpleSectionAction('network_sc', v, record, estimate, {
      requireMaterial: false, requireCores: false, sectionKey: 'Scond',
      limitations: ['R₂₀/X каталога и материал жилы не переносятся: расчёт сети использует введённые rho, Z сети/трансформатора и схему; Scond подставлено из каталога.'],
      note: details => `Выбран кабель из каталога «${actionRecordName(record)}»: ${details}. Сечение Scond подставлено; остальные параметры сети не меняются.`
    });
  }
  function cableMaxLengthActionFor(v, record, estimate) {
    return simpleSectionAction('cable_max_length_ik', v, record, estimate, {
      requireMaterial: false, requireCores: false, sectionKey: 'S',
      limitations: ['R₂₀/X каталога не переносятся: расчёт максимальной длины использует введённое rho; сечение S подставлено из каталога.'],
      note: details => `Выбран кабель из каталога «${actionRecordName(record)}»: ${details}. Сечение S подставлено; параметры источника и петли не меняются.`
    });
  }
  function distributedActionFor(v, record, estimate) {
    const ph = Number(v.ph), required = ph === 3 ? 3 : 2;
    return simpleSectionAction('distributed', v, record, estimate, {
      required, requireMaterial: true, requireCores: true, sectionKey: 'S', includeMat: true,
      limitations: ['R₂₀/X каталога не переносятся: расчёт распределённой нагрузки использует введённое rho и температуру; сечение и материал подставлены из каталога.'],
      note: details => `Выбран кабель из каталога «${actionRecordName(record)}»: ${details}. Сечение и материал подставлены; длины, токи и температура участков не меняются.`
    });
  }
  function ampacityCorrectActionFor(v, record, estimate) {
    const loaded = sourceNumber(v, 'cores');
    if (!Number.isFinite(loaded) || loaded < 1 || loaded > 4) return {ok: false, target: 'cable_ampacity_correct', local: true, reason: 'в исходном расчёте выберите число нагруженных жил 2, 3 или 4'};
    return simpleSectionAction('cable_ampacity_correct', v, record, estimate, {
      required: loaded, requireMaterial: true, requireInsulation: true, requireCores: true, sectionKey: 'S', includeMat: true, includeInsul: true,
      limitations: ['Iz₀ не переносится: базовый допустимый ток рассчитывается по выбранному нормативу/таблице или вводится вручную; коэффициенты kt, kg, ki и номинал In остаются текущими.'],
      note: details => `Выбран кабель из каталога «${actionRecordName(record)}»: ${details}. Сечение, материал и изоляция подставлены; Iz₀ и коэффициенты не меняются.`
    });
  }
  function openCapacitanceActionFor(v, record, estimate) {
    const cRaw = record && record.c != null && record.c !== '' ? Number(record.c) : NaN;
    if (!Number.isFinite(cRaw) || cRaw <= 0) return {ok: false, target: 'open', local: true, reason: 'в каталоге не указана погонная ёмкость кабеля'};
    const cPerM = cRaw / 1000;
    const prefill = {c: cPerM};
    const limitations = [`c = ${fmt(cPerM, 3)} нФ/м получено из каталоговой погонной ёмкости ${fmt(cRaw, 1)} нФ/км (расчётная модель); ёмкости CA/CB и длина L не переносятся.`];
    const details = `C = ${fmt(cRaw, 1)} нФ/км → c = ${fmt(cPerM, 3)} нФ/м`;
    const res = localResult('open', record, prefill, null, null, limitations, [], [], `Выбран кабель из каталога «${actionRecordName(record)}»: ${details}.`, estimate);
    res.details = details;
    return res;
  }

  function transformerField(record, flat, nested) {
    const p = record && record.parameters && typeof record.parameters === 'object' ? record.parameters : {};
    const parse = raw => {
      if (raw === null || raw === undefined || raw === '') return null;
      const n = Number(String(raw).replace(',', '.'));
      return Number.isFinite(n) ? n : null;
    };
    let power = parse(record && record[flat]);
    if (power === null) power = parse(flat === 'power_kva' && record ? record.powerValue : null);
    if (power === null) power = parse(p[flat]);
    if (power === null && flat === 'power_kva') power = parse(p.power_or_class);
    let hv = parse(record && record.hv_kv);
    if (hv === null) hv = parse(p.hv_kv);
    if (hv === null && flat === 'power_kva') {
      const vk = String(p.voltage_kv == null ? '' : p.voltage_kv).trim();
      if (/^\d+(?:[.,]\d+)?$/.test(vk)) hv = parse(vk);
    }
    const lv = parse(record && record.lv_kv) !== null ? parse(record && record.lv_kv) : parse(p.lv_kv);
    const uk = parse(record && record.uk_percent) !== null ? parse(record && record.uk_percent) : parse(p.uk_percent);
    const p0 = parse(record && record.no_load_loss_w) !== null ? parse(record && record.no_load_loss_w) : parse(p.no_load_loss_w);
    const pk = parse(record && record.load_loss_w) !== null ? parse(record && record.load_loss_w) : parse(p.load_loss_w);
    const freq = parse(record && record.frequency_hz) !== null ? parse(record && record.frequency_hz) : parse(p.frequency_hz);
    const vg = (record && record.vector_group) || p.vector_group || '';
    return {power, hv, lv, uk, p0, pk, freq, vg};
  }
  function transformerActionFor(toolId, v, record, estimate) {
    const category = String(record && record.category || '');
    if (category && category !== 'Силовые и распределительные трансформаторы') {
      return {ok: false, target: toolId, local: true, reason: `категория «${category}» не относится к силовым/распределительным трансформаторам и не переносится в этот расчёт`};
    }
    const f = transformerField(record, 'power_kva');
    const prefill = {};
    const missing = [];
    const parts = [];
    const addNum = (key, value, digits, unit, label) => {
      if (Number.isFinite(value) && value > 0) { prefill[key] = value; parts.push(`${label} ${fmt(value, digits)}${unit ? ' ' + unit : ''}`); }
      else missing.push(label);
    };
    let slot = null;
    if (toolId === 'trafo') {
      addNum('S', f.power, 3, 'кВА', 'P');
      addNum('U1', f.hv, 2, 'кВ', 'Uвн');
      addNum('U2', f.lv, 3, 'кВ', 'Uнн');
      addNum('uk', f.uk, 2, '%', 'uк');
    } else if (toolId === 'trafoinrush') {
      addNum('S', f.power, 3, 'кВА', 'P');
      addNum('U', f.hv, 2, 'кВ', 'U');
      addNum('fr', f.freq, 0, 'Гц', 'fном');
    } else if (toolId === 'trafo_perf') {
      addNum('S', f.power, 3, 'кВА', 'P');
      addNum('P0', f.p0 != null ? f.p0 / 1000 : null, 3, 'кВт', 'P₀');
      addNum('Pk', f.pk != null ? f.pk / 1000 : null, 3, 'кВт', 'Pк');
      addNum('uk', f.uk, 2, '%', 'uк');
    } else if (toolId === 'transformer_parallel_compat') {
      const s1 = sourceNumber(v, 'S1'), s2 = sourceNumber(v, 'S2');
      slot = !(Number.isFinite(s1) && s1 > 0) ? 1 : (!(Number.isFinite(s2) && s2 > 0) ? 2 : 2);
      addNum('S' + slot, f.power, 3, 'кВА', 'P');
      addNum('U' + slot, f.hv != null ? f.hv * 1000 : null, 0, 'В', 'Uвн');
      addNum('V' + slot, f.lv != null ? f.lv * 1000 : null, 0, 'В', 'Uнн');
      addNum('uk' + slot, f.uk, 2, '%', 'uк');
      const allowedGroups = ['Yy0', 'Yd1', 'Yd11', 'Dy1', 'Dy11', 'Dyn11', 'Yyn0', 'Dd0'];
      if (f.vg && allowedGroups.includes(String(f.vg))) prefill['g' + slot] = String(f.vg);
    }
    if (!Object.keys(prefill).length) {
      return {ok: false, target: toolId, local: true, reason: 'в карточке трансформатора нет параметров, подходящих для этого расчёта'};
    }
    const recordName = actionRecordName(record);
    const reference = record && (record.reference_only === true || record.status === 'reference_only');
    const limitations = [];
    if (reference) limitations.push('запись справочного реестра серий и моделей (reference_only, типовой ориентир catalog_template_typical), а не паспортные данные; подтвердите параметры по документации изготовителя.');
    else limitations.push('запись перенесена из подтверждённой карточки каталога; отсутствующие в карточке параметры не подставляются — проверьте полные данные по паспорту.');
    if (missing.length) limitations.push(`в карточке отсутствуют: ${missing.join(', ')} — соответствующие поля расчёта не изменены.`);
    const details = `${parts.join(', ')}${slot ? ` (слот ${slot})` : ''}${reference ? ' · справочный реестр' : ' · подтверждённое изделие'}`;
    const note = `Выбран трансформатор из каталога «${recordName}»: ${details}.${slot ? ` Данные подставлены в слот ${slot} проверки параллельной работы.` : ''}`;
    const res = localResult(toolId, record, prefill, null, null, limitations, [], [], note, estimate);
    res.details = details;
    return res;
  }

  function vfdCurrentActionFor(toolId, record, estimate) {
    const current = record && (record.rated_output_current_a != null ? Number(record.rated_output_current_a) : NaN);
    if (!Number.isFinite(current) || current <= 0) return {ok: false, target: toolId, local: true, reason: 'в карточке ЧРП не указан номинальный выходной ток'};
    const voltage = record && record.supply_voltage_v != null ? Number(record.supply_voltage_v) : NaN;
    const prefill = {I: current};
    if (toolId !== 'vfd_filter_select' && Number.isFinite(voltage) && voltage > 0) prefill.U = voltage;
    const parts = [`Iвых = ${fmt(current, 1)} А`];
    if (Number.isFinite(voltage) && voltage > 0) parts.push(`U = ${fmt(voltage, 0)} В`);
    if (record.overload_mode) parts.push(String(record.overload_mode));
    const details = parts.join(', ');
    if (toolId === 'vfdreactor') {
      const limitations = ['U и I взяты из паспортной карточки ЧРП (напряжение питания и номинальный выходной ток); параметры двигателя motorU/motorI/motorP/motorF, частота ШИМ, тип дросселя и длина кабеля не меняются.'];
      const res = localResult('vfdreactor', record, prefill, null, null, limitations, [], [], `Выбран ЧРП из каталога «${actionRecordName(record)}»: ${details}.`, estimate);
      res.details = details; res.kind = 'vfd';
      return res;
    }
    if (toolId === 'vfd') {
      const limitations = ['расчёт частоты, момента и мощности «ЧРП: обороты, момент и мощность» не переносится: выбранный привод открыт в предварительном расчёте дросселя/фильтра по выходному току и напряжению; параметры двигателя Pn/fn/p/nn остаются текущими.'];
      return {
        ok: true, target: 'vfdreactor', local: false, kind: 'vfd', prefill, required: null, requiredLoaded: null,
        limitations, notes: [], attention: [], transferred: Object.keys(prefill), details,
        note: `Выбран ЧРП из каталога «${actionRecordName(record)}»: ${details}. Открыт предварительный расчёт дросселя/фильтра по выходному току и напряжению ЧРП.`
      };
    }
    const limitations = ['I = номинальный выходной ток ЧРП подставлен в расчёт фильтра; номинальный ток фильтра Idev, длина кабеля, категория ЭМС, частота ШИМ и экранирование не меняются.'];
    const res = localResult(toolId, record, prefill, null, null, limitations, [], [], `Выбран ЧРП из каталога «${actionRecordName(record)}»: ${details}.`, estimate);
    res.details = details; res.kind = 'vfd';
    return res;
  }
  function vfdAccessoryActionFor(toolId, record, estimate) {
    if (!record) return {ok: false, target: toolId, local: true, reason: 'нет данных изделия каталога'};
    if (toolId === 'vfd_filter_select') {
      const current = record.rated_current_a != null ? Number(record.rated_current_a) : NaN;
      if (!Number.isFinite(current) || current <= 0) return {ok: false, target: toolId, local: true, reason: 'в карточке фильтра/дросселя не указан номинальный ток устройства'};
      const prefill = {Idev: current};
      const kindMap = {emc_filter: 'emc', line_reactor: 'line_choke', sine_filter: 'sine'};
      const mappedKind = kindMap[String(record.kind || '')];
      if (mappedKind) prefill.kind = mappedKind;
      const limitations = ['Idev = номинальный ток фильтра/дросселя из карточки; I ЧРП, длина кабеля, категория ЭМС, частота ШИМ и экранирование не меняются.'];
      if (!mappedKind && record.kind) limitations.push(`тип устройства «${record.kindLabel || record.kind}» не сопоставлен автоматически с полем «Тип устройства» — проверьте его вручную.`);
      const details = `${record.kindLabel || record.kind || 'фильтр'}: I = ${fmt(current, 1)} А${mappedKind ? ` · тип ${mappedKind}` : ''}`;
      const res = localResult(toolId, record, prefill, null, null, limitations, [], [], `Выбрано устройство из каталога «${actionRecordName(record)}»: ${details}.`, estimate);
      res.details = details; res.kind = 'accessory';
      return res;
    }
    const power = record.continuous_power_w != null ? Number(record.continuous_power_w) : NaN;
    if (!Number.isFinite(power) || power <= 0) return {ok: false, target: toolId, local: true, reason: 'в карточке тормозного резистора не указана длительная мощность'};
    const prefill = {Pres: power};
    const r = record.resistance_ohm != null ? Number(record.resistance_ohm) : NaN;
    const limitations = ['Pres = длительная мощность выбранного резистора из карточки; Rmin (минимально допустимое сопротивление привода), момент инерции, скорости и время торможения не меняются.'];
    if (Number.isFinite(r) && r > 0) limitations.push(`сопротивление выбранного резистора R = ${fmt(r, 2)} Ом не переносится: проверьте условие R ≥ Rmin по каталогу и паспорту.`);
    const detailsText = `Pдлит = ${fmt(power, 0)} Вт${Number.isFinite(r) && r > 0 ? `, R = ${fmt(r, 2)} Ом` : ''}`;
    const res = localResult(toolId, record, prefill, null, null, limitations, [], [], `Выбран тормозной резистор из каталога «${actionRecordName(record)}»: ${detailsText}.`, estimate);
    res.details = detailsText; res.kind = 'accessory';
    return res;
  }

  function motorPositive(record, key) {
    const raw = record ? record[key] : null;
    if (raw === null || raw === undefined || raw === '') return null;
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 ? n : null;
  }
  function motorCatalogDetails(record, P, n, I, U) {
    const parts = [];
    if (P) parts.push(`P = ${fmt(P, 3)} кВт`);
    if (n) parts.push(`n = ${fmt(n, 0)} об/мин`);
    if (I) parts.push(`I = ${fmt(I, 2)} А`);
    if (U) parts.push(`U = ${fmt(U, 0)} В`);
    return parts.join(', ') || 'параметры не указаны';
  }
  function motorCatalogActionFor(toolId, record, estimate) {
    const P = motorPositive(record, 'P'), n = motorPositive(record, 'n'), I = motorPositive(record, 'I'), U = motorPositive(record, 'U');
    const prefill = {};
    const missing = [];
    const limitations = ['данные справочника обмотчика носят справочный характер; проверяйте мощность, обороты, ток и напряжение по шильдику и паспорту конкретного двигателя.'];
    if (toolId === 'motor') {
      if (!P) return {ok: false, target: toolId, local: true, reason: 'в карточке двигателя не указана мощность P'};
      prefill.P = P; if (n) prefill.n = n; else missing.push('n');
      if (U) prefill.U = U; else missing.push('U');
      limitations.push('cosφ, КПД и частота сети из справочника не переносятся — проверьте их по шильдику.');
    } else if (toolId === 'motor_current_power') {
      if (P) prefill.P = P;
      if (I) prefill.I = I;
      if (U) prefill.U = U;
      if (!P && !I) return {ok: false, target: toolId, local: true, reason: 'в карточке двигателя нет ни мощности P, ни тока I'};
      limitations.push('режим расчёта mode не меняется; cosφ и КПД не переносятся, если отсутствуют в справочнике.');
    } else if (toolId === 'motor_starter_select') {
      if (P) prefill.P = P;
      if (I) prefill.I = I;
      if (U) prefill.U = U;
      if (!P && !I) return {ok: false, target: toolId, local: true, reason: 'в карточке двигателя нет ни мощности P, ни тока I'};
      limitations.push('cosφ, КПД и параметры пуска (категория, пуски, реверс, аппарат) не переносятся; проверьте их по шильдику и проекту.');
    } else if (toolId === 'thermal_relay_select' || toolId === 'motor_mpcb_select' || toolId === 'motor_star_delta_check' || toolId === 'motor_fuse_select') {
      if (!I) return {ok: false, target: toolId, local: true, reason: 'в карточке двигателя не указан номинальный ток I'};
      prefill.I = I;
      const keep = {
        thermal_relay_select: 'коэффициент запаса, производитель и статус записей',
        motor_mpcb_select: 'пусковой множитель, число пусков, Isc, Icu и защита от потери фазы',
        motor_star_delta_check: 'напряжения, число выводов, момент нагрузки, таймер и кратность пускового тока',
        motor_fuse_select: 'тип вставки, пусковой множитель, время разгона, Isc и отключающая способность'
      }[toolId];
      limitations.push(`переносится только номинальный ток двигателя; ${keep} не меняются.`);
    } else if (toolId === 'motor_coordination_check') {
      if (!I) return {ok: false, target: toolId, local: true, reason: 'в карточке двигателя не указан номинальный ток I'};
      prefill.Ib = I;
      limitations.push('переносится только расчётный ток двигателя Ib; номинал защиты, допустимый ток кабеля, ток контактора, Isc, Icu и координация не меняются.');
    }
    if (!Object.keys(prefill).length) return {ok: false, target: toolId, local: true, reason: 'в карточке двигателя нет параметров, подходящих для этого расчёта'};
    if (missing.length) limitations.push(`в карточке отсутствуют: ${missing.join(', ')} — соответствующие поля не изменены.`);
    const details = `${motorCatalogDetails(record, P, n, I, U)} · справочник обмотчика`;
    const note = `Выбран электродвигатель из справочника «${actionRecordName(record)}»: ${details}.`;
    const res = localResult(toolId, record, prefill, null, null, limitations, [], [], note, estimate);
    res.details = details;
    return res;
  }
  function motorSelectActionFor(v, record, estimate) {
    const P = motorPositive(record, 'P'), n = motorPositive(record, 'n'), U = motorPositive(record, 'U');
    if (!P) return {ok: false, target: 'motor', local: false, reason: 'в карточке двигателя не указана мощность P'};
    const prefill = {P};
    if (n) prefill.n = n;
    if (U) prefill.U = U;
    const limitations = ['данные справочника обмотчика носят справочный характер; проверяйте параметры по шильдику и паспорту.'];
    limitations.push('параметры нагрузки (Pload, запас, частота, полюса) и требования к монтажу/валу/массе не переносятся: выбранный двигатель открыт в расчёте по шильдику; cosφ, КПД и частота сети остаются текущими.');
    const missing = [];
    if (!n) missing.push('n'); if (!U) missing.push('U');
    if (missing.length) limitations.push(`в карточке отсутствуют: ${missing.join(', ')} — соответствующие поля не изменены.`);
    const details = `${motorCatalogDetails(record, P, n, null, U)} · справочник обмотчика`;
    return {
      ok: true, target: 'motor', local: false, kind: 'motor', prefill, required: null, requiredLoaded: null,
      limitations, notes: [], attention: [], transferred: Object.keys(prefill), details,
      note: `Выбран электродвигатель из справочника «${actionRecordName(record)}»: ${details}. Открыт расчёт «Двигатель по шильдику».`
    };
  }

  function localCableActionFor(toolId, v, record, estimate) {
    const required = requiredLoadedFor(toolId, v);
    if (required === null) return {ok: false, target: toolId, local: true, reason: 'выберите сеть: однофазная, трёхфазная или постоянный ток'};
    const withExtras = toolId !== 'cablelength';
    const check = recordCheck(record, required, {sectionList: toolId === 'cablebywire', requireInsulation: withExtras, requireX: withExtras});
    if (!check.ok) return {ok: false, target: toolId, local: true, reason: check.reason};
    const prefill = {S: check.sec, mat: check.mat};
    if (withExtras) { prefill.insul = check.insul; prefill.xkm = check.x; }
    const limitations = [];
    if (withExtras) {
      limitations.push(`X = ${fmt(check.x, 3)} Ом/км передано из каталога как расчётная модель (provisional); сверьте с паспортом изготовителя.`);
      if (check.mappedFromLshz) {
        const where = toolId === 'cablebydrop' ? '«Кабеле по потере напряжения»' : '«Кабеле по заданному сечению»';
        limitations.push(`изоляция «ПВХ пониженного дымообразования» (lshz) в ${where} передана как ПВХ (pvc): отдельного варианта lshz в расчёте нет`);
      }
    }
    if (estimate) limitations.push('оценочный режим: нормативные таблицы IEC/ПУЭ не применены; выбранное сечение проверяется по оценочной модели.');
    const notes = [];
    if (check.extraCores > 0) notes.push(`в исполнении ${check.cores} жил: нагруженных по расчёту ${required}, остальные ${check.extraCores} могут быть PE/резервом`);
    const details = cableDetails(check, withExtras);
    return {
      ok: true, target: toolId, local: true, prefill, required, requiredLoaded: required,
      limitations, notes, attention: [], transferred: Object.keys(prefill),
      note: `Выбран кабель из каталога «${actionRecordName(record)}»: ${details}.`
    };
  }

  function viaWireActionFor(toolId, v, record, estimate) {
    let src;
    if (toolId === 'cable_sizing_full') src = sizingSourceCheck(v);
    else if (toolId === 'quick') src = quickSourceCheck(v);
    else if (toolId === 'cablemulti') src = cablemultiSourceCheck(v);
    else src = cablebybreakerSourceCheck(v);
    if (!src.ok) return {ok: false, target: 'cablebywire', local: false, reason: src.reason};
    if (toolId === 'cablemulti' && src.smax != null && Number(record && record.sec) > src.smax) {
      return {ok: false, target: 'cablebywire', local: false, reason: `сечение ${fmt(Number(record.sec), 3)} мм² больше максимального проверяемого сечения Smax = ${fmt(src.smax, 3)} мм² в исходном расчёте`};
    }
    const check = recordCheck(record, src.required, {sectionList: true, requireInsulation: true, requireX: true});
    if (!check.ok) return {ok: false, target: 'cablebywire', local: false, reason: check.reason};
    const prefill = Object.assign({S: check.sec, mat: check.mat, insul: check.insul, xkm: check.x}, src.fields);
    const limitations = (src.limitations || []).slice();
    limitations.push(`X = ${fmt(check.x, 3)} Ом/км — расчётная модель каталога (provisional), а не паспортное значение; подтвердите по паспорту изготовителя.`);
    const notes = [];
    const attention = (src.attention || []).slice();
    if (attention.indexOf('xkm') < 0) attention.push('xkm');
    if (check.mappedFromLshz) {
      limitations.push('изоляция «ПВХ пониженного дымообразования» (lshz) в «Кабеле по заданному сечению» передана как ПВХ (pvc): отдельного варианта lshz в расчёте нет');
      attention.push('insul');
    }
    if (src.installDerived) {
      limitations.push(`способ прокладки перенесён как «${WIRE_INSTALL_LABEL[src.fields.install]}» по методу исходного расчёта (${src.installSource}); проверьте соответствие фактической трассе`);
      attention.push('install');
    }
    if (check.extraCores > 0) notes.push(`в исполнении ${check.cores} жил: нагруженных по расчёту ${src.required}, остальные ${check.extraCores} могут быть PE/резервом`);
    if (estimate) limitations.push('оценочный режим: нормативные таблицы IEC/ПУЭ не применены; изоляция, X, температура, группировка и способ прокладки взяты из расширенных полей формы исходного расчёта');
    return {
      ok: true, target: 'cablebywire', local: false, prefill, required: src.required, requiredLoaded: src.required,
      limitations, notes, attention, transferred: Object.keys(prefill), details: cableDetails(check, true),
      note: `Выбран кабель из каталога «${actionRecordName(record)}»: ${cableDetails(check, true)}. Данные каталога и исходного расчёта перенесены в «Кабель по заданному сечению».`
    };
  }

  /* Действие кнопки «Рассчитать» для строки блока «Близкие типоразмеры»:
   * расчёты с полем S подставляют данные исполнения локально, остальные
   * открывают cablebywire с переносом данных. */
  function cableActionFor(toolId, record, values) {
    const v = values || {};
    const estimate = String(v.calcMode || '') === 'estimate';
    if (toolId === 'cableparams') return cableparamsActionFor(v, record, estimate);
    if (toolId === 'cable_protect') return cableProtectActionFor(v, record, estimate);
    if (toolId === 'cablethermal') return cableThermalActionFor(v, record, estimate);
    if (toolId === 'instrument_cable_check' || toolId === 'loop_voltage_budget') return instrumentActionFor(toolId, v, record, estimate);
    if (toolId === 'wireRls' || toolId === 'wirelengthr') return wireReferenceActionFor(toolId, record, estimate);
    if (toolId === 'wiresectionr') return wireSectionActionFor(v, record, estimate);
    if (toolId === 'conduitfill') return conduitActionFor(v, record, estimate);
    if (toolId === 'cable_gland_select') return glandActionFor(v, record, estimate);
    if (toolId === 'vl_min_section_pue') return vlSipActionFor(v, record, estimate);
    if (toolId === 'cablesc') return cablescActionFor(v, record, estimate);
    if (toolId === 'network_sc') return networkScActionFor(v, record, estimate);
    if (toolId === 'cable_max_length_ik') return cableMaxLengthActionFor(v, record, estimate);
    if (toolId === 'distributed') return distributedActionFor(v, record, estimate);
    if (toolId === 'cable_ampacity_correct') return ampacityCorrectActionFor(v, record, estimate);
    if (toolId === 'open') return openCapacitanceActionFor(v, record, estimate);
    if (toolId === 'trafo' || toolId === 'trafoinrush' || toolId === 'trafo_perf' || toolId === 'transformer_parallel_compat') return transformerActionFor(toolId, v, record, estimate);
    if (toolId === 'vfd') return vfdCurrentActionFor('vfd', record, estimate);
    if (toolId === 'vfdreactor') return vfdCurrentActionFor('vfdreactor', record, estimate);
    if (toolId === 'vfd_filter_select') {
      const isVfdCard = record && record.rated_output_current_a != null && record.rated_current_a == null;
      return isVfdCard ? vfdCurrentActionFor('vfd_filter_select', record, estimate) : vfdAccessoryActionFor('vfd_filter_select', record, estimate);
    }
    if (toolId === 'vfd_brake_resistor_select') return vfdAccessoryActionFor('vfd_brake_resistor_select', record, estimate);
    if (toolId === 'motor_select') return motorSelectActionFor(v, record, estimate);
    if (['motor', 'motor_current_power', 'motor_starter_select', 'thermal_relay_select', 'motor_mpcb_select', 'motor_star_delta_check', 'motor_coordination_check', 'motor_fuse_select'].includes(toolId)) return motorCatalogActionFor(toolId, record, estimate);
    if (LOCAL_ACTION_TOOLS.has(toolId)) return localCableActionFor(toolId, v, record, estimate);
    if (VIA_WIRE_ACTION_TOOLS.has(toolId)) return viaWireActionFor(toolId, v, record, estimate);
    return {ok: false, target: null, local: false, reason: 'переход для этого расчёта не поддерживается'};
  }

  /* Каждый расчёт получает только те поля, которые он принимает. Значения
   * приводятся к его собственным вариантам; если хотя бы одного значения нет,
   * кнопка не показывается — иначе расчёт открылся бы с пустыми данными. */
  const PREFILL = {
    cablebywire: {
      label: 'Кабель по сечению',
      build: record => {
        const check = recordCheck(record, 2, {sectionList: true, requireInsulation: true, requireX: true});
        if (!check.ok) return null;
        return {S: check.sec, mat: check.mat, insul: check.insul, xkm: check.x};
      }
    },
    cableparams: {
      label: 'R, X и ΔU',
      build: record => ({S: record.sec, mat: record.mat, X: record.x})
    },
    cablelength: {
      label: 'Длина по ΔU',
      build: record => ({S: record.sec, mat: record.mat})
    },
    cablethermal: {
      label: 'Термостойкость',
      build: record => ({S: record.sec, K: record.k})
    },
    cable_gland_select: {
      label: 'Подбор ввода',
      build: record => ({d: record.od})
    },
    conduitfill: {
      label: 'Заполнение канала',
      build: record => ({d1: record.od})
    },
    cablemulti: {
      label: 'Комплексный подбор',
      build: record => ({mat: record.mat, insul: INSULATION_KEY[record.ins], K: record.k})
    },
    cable_sizing_full: {
      label: 'Подбор IEC/ПУЭ',
      build: (record, method) => {
        const cores = record.cores >= 5 ? 5 : record.cores;
        const values = {
          mat: record.mat,
          cores: cores,
          insulation: INSULATION_STD[record.ins],
          k: record.k
        };
        /* Метод и число нагруженных проводников передаются только когда они
         * помещаются в собственные варианты расчёта и действуют в профиле. */
        if (record.cores <= 5) values.loaded = Math.min(record.cores, 3);
        if (method && IEC_METHOD_IDS.has(method) && profile() === 'iec') values.method = method;
        return values;
      }
    },
    cable_ampacity_correct: {
      label: 'Допустимый ток',
      build: (record, method) => ({S: record.sec, mat: record.mat, Iz0: izFor(record, method).value})
    }
  };
  const TOOL_ORDER = Object.keys(PREFILL);

  function prefillFor(toolId, record, method){
    const entry = PREFILL[toolId];
    if (!entry || !record) return null;
    /* Сырой способ прокладки передаётся как есть: пустое поле означает
     * принятый в профиле по умолчанию, а метод другого профиля даёт прочерк
     * только в расчётах, которым нужен допустимый ток. Остальные расчёты
     * получают паспортные данные исполнения, как и раньше. */
    const values = entry.build(record, String(method || ''));
    if (!values || typeof values !== 'object' || !Object.keys(values).length) return null;
    /* Материал жилы передаётся только в те расчёты, где он есть в вариантах:
     * биметалл и изделия без жилы (оптика) в такие расчёты не подставляются. */
    if (values.mat !== undefined && !MATERIAL_KEY[values.mat]) return null;
    for (const value of Object.values(values)) {
      if (value === null || value === undefined || value === '') return null;
      if (typeof value === 'number' && !Number.isFinite(value)) return null;
    }
    return values;
  }
  function prefillKeys(toolId, record, method){
    const values = prefillFor(toolId, record, method);
    return values ? Object.keys(values) : [];
  }

  /* ---------------- Сводка инструмента ------------------------------------ */
  function summary(v){
    const secMin = num(v.secMin), secMax = num(v.secMax), ukv = num(v.ukv);
    const blank = value => value === '' || value === null || value === undefined;
    for (const [key, label, value] of [['secMin', 'Сечение от', secMin], ['secMax', 'Сечение до', secMax], ['ukv', 'Напряжение до', ukv]]) {
      if (blank(v[key])) continue;
      if (!Number.isFinite(value)) return error(`Поле «${label}» должно быть числом.`);
      if (value < 0) return error(`Поле «${label}» не может быть отрицательным.`);
    }
    if (secMin > 0 && secMax > 0 && secMin > secMax) {
      return error('Нижняя граница сечения больше верхней.');
    }
    const method = String(v.method || '');
    if (method && !METHOD_IDS.has(method)) {
      return error('Способ прокладки выбирается из списка.');
    }
    if (v.method && !effectiveMethod(method, profile())) {
      return error(profile() === 'pue'
        ? 'В профиле ПУЭ действуют только способы прокладки ПУЭ: выберите «воздух» или «землю».'
        : 'В профиле IEC действуют только методы IEC 60364-5-52: выберите метод A1…E.');
    }
    if (!ensureData()) {
      if (variantsState === 'loading') {
        return [['Каталог загружается', 'Типоразмеры кабельного каталога загружаются, расчёт обновится автоматически.', '', 'warn']];
      }
      return [['Каталог не загружен', variantsState === 'failed'
        ? 'Не удалось загрузить файл типоразмеров кабельного каталога.'
        : 'Модуль данных кабельного каталога не подключён. Откройте каталог в приложении, где загружены файлы кабельных данных.', '', 'bad']];
    }
    const all = items();
    const found = filterItems(v);
    const rows = [
      ['Исполнений в каталоге', all.length, 'шт'],
      ['Изделий в каталоге', new Set(all.map(record => record.pid)).size, 'шт'],
      ['Найдено по фильтру', found.length, 'шт']
    ];
    if (!found.length) {
      rows.push(['Статус поиска', 'Ничего не найдено', '', 'warn']);
      rows.push(['Что изменить', 'Проверьте марку, категорию, материал и изоляцию жилы, число жил, диапазон сечения и напряжения.', '']);
      return rows;
    }
    const materials = [...new Set(found.map(record => MATERIAL_LABEL[record.mat] || record.mat || '—'))];
    rows.push(['Материалы жил в выборке', materials.join(', '), '']);
    const categories = [...new Set(found.map(record => record.cat).filter(Boolean))];
    rows.push(['Категории в выборке', categories.slice(0, 6).join(', ') + (categories.length > 6 ? ` и ещё ${categories.length - 6}` : ''), '']);
    const sections = found.map(record => record.sec).filter(Number.isFinite);
    if (sections.length) rows.push(['Сечения в выборке', `${fmt(Math.min(...sections), 3)}…${fmt(Math.max(...sections), 3)} мм²`, '']);
    const coreCounts = [...new Set(found.map(record => record.cores).filter(value => Number.isFinite(value)))].sort((a, b) => a - b);
    if (coreCounts.length) rows.push(['Число жил в выборке', coreCounts.join(', '), '']);
    const resolved = effectiveMethod(method, profile());
    const methodLabel = resolved
      ? (METHOD_OPTIONS.find(item => item[0] === resolved) || ['', resolved])[1]
      : 'не применяется в выбранном профиле';
    rows.push(['Нормативный профиль', profile() === 'pue' ? 'ПУЭ-7, гл. 1.3' : 'IEC 60364-5-52:2009', '']);
    rows.push(['Способ прокладки для тока', methodLabel, '', resolved ? '' : 'warn']);
    let withIz = 0;
    for (const record of found) if (izFor(record, method).value !== null) withIz += 1;
    rows.push(['Есть допустимый ток в профиле', `${withIz} из ${found.length}`, '', withIz ? '' : 'warn']);
    for (const record of found.slice(0, 25)) {
      const iz = izFor(record, method).value;
      const parts = [];
      if (record.display) parts.push(record.display);
      if (record.ukv !== null) parts.push(`${fmt(record.ukv, 2)} кВ`);
      if (record.od !== null) parts.push(`Ø ${fmt(record.od, 1)} мм`);
      if (iz !== null) parts.push(`${fmt(iz, 0)} А`);
      rows.push([record.m, parts.join(' · '), '']);
    }
    if (found.length > 25) {
      rows.push(['Показаны первые 25 из ' + found.length, 'Уточните фильтр или откройте «Показать всё» в панели каталога.', '']);
    }
    return rows;
  }

  /* ---------------- Инструмент в реестре ---------------------------------- */
  const TOOL = {
    id: 'cable_catalog',
    s: 'cab',
    w: 1,
    n: 'Каталог кабелей: исполнения и данные для расчёта',
    y: 'каталог кабелей проводов ввг h07rn-f кг кспв сип оптический изоляция жила сечение наружный диаметр масса r20 сопротивление допустимый ток ampacity подбор',
    f: [
      ['query', 'Поиск по марке, семейству или обозначению', '', '', 't'],
      ['cat', 'Категория кабеля', '', '', CATEGORY_OPTIONS],
      ['mat', 'Материал жилы', '', '', MATERIAL_OPTIONS],
      ['ins', 'Изоляция', '', '', INSULATION_OPTIONS],
      ['cores', 'Число жил', '', '', CORES_OPTIONS],
      ['secMin', 'Сечение от, мм²', 0, 'мм²'],
      ['secMax', 'Сечение до, мм² (0 — без ограничения)', 0, 'мм²'],
      ['ukv', 'Напряжение до, кВ (0 — без ограничения)', 0, 'кВ'],
      ['method', 'Способ прокладки для допустимого тока', '', '', METHOD_OPTIONS]
    ],
    fn: summary,
    th: 'Каталог собран из паспортных данных изготовителей и нормативной таксономии: марка, материал и класс жилы, изоляция, число жил и сечение, номинальное напряжение, наружный диаметр, масса, расчётные R₂₀ и X, коэффициент K для термической стойкости. Допустимый длительный ток в каталоге не хранится: он берётся из нормативного движка по выбранному профилю и способу прокладки. Прочерк в столбце тока означает, что в таблицах выбранного профиля нет строки для этого сочетания материала, изоляции, числа жил и условий прокладки; значение не подставляется и не экстраполируется. R₂₀ и X относятся к расчётной модели каталога и должны сверяться с паспортом изготовителя для конкретной партии.',
    t: [
      [{query: 'марка-которой-нет'}, 2, 0, 0],
      [{secMin: 2000}, 3, 'Ничего не найдено', 0],
      [{secMin: 95, secMax: 16}, 0, 'Нижняя граница сечения больше верхней.', 0]
    ]
  };

  if (Array.isArray(T)) {
    const known = new Set(T.map(tool => tool && tool.id));
    for (const tool of [TOOL]) if (!known.has(tool.id)) T.push(tool);
  }

  /* ---------------- Панель ------------------------------------------------- */
  const STYLE_ID = 'cableCatalogStyle';
  function ensureStyle(){
    if (typeof document === 'undefined' || !document.head) return;
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = '.cable-catalog{margin-top:14px;border:1px solid var(--bd);border-radius:10px;padding:12px}'
      + '.cable-catalog h3{margin:0 0 6px;font-size:15px}'
      + '.cable-catalog .cc-scroll{max-height:420px;overflow:auto;margin-top:8px}'
      + '.cable-catalog table{width:100%;border-collapse:collapse;font-size:12px;table-layout:auto}'
      + '.cable-catalog th,.cable-catalog td{border-bottom:1px solid var(--bd);padding:3px 5px;text-align:left;vertical-align:top;overflow-wrap:anywhere}'
      + '.cable-catalog th{position:sticky;top:0;z-index:2;background:var(--sf,#fff);font-weight:600;white-space:nowrap}'
      + '.cable-catalog th.cc-num,.cable-catalog td.cc-num{text-align:right;white-space:nowrap}'
      + '.cable-catalog th:first-child,.cable-catalog td:first-child{position:sticky;left:0;z-index:1;background:var(--sf,#fff);box-shadow:1px 0 0 var(--bd);white-space:nowrap}'
      + '.cable-catalog th:first-child{z-index:3}'
      + '.cable-catalog th:nth-last-child(2),.cable-catalog td:nth-last-child(2){min-width:126px}'
      + '.cable-catalog .cc-actions{display:flex;gap:2px;flex-wrap:wrap}'
      + '.cable-catalog .cc-actions button{padding:0 4px;font-size:10px;line-height:1.5;white-space:nowrap}'
      + '.cable-catalog .cc-layout{display:flex;gap:6px;justify-content:flex-end;margin:6px 0 0}'
      + '.cable-catalog .cc-layout button{font-size:11px;padding:2px 8px}'
      + '.cable-catalog .cc-cards{display:grid;gap:8px;margin-top:8px}'
      + '.cable-catalog .cc-card{border:1px solid var(--bd);border-radius:9px;padding:8px 10px}'
      + '.cable-catalog .cc-card header{display:flex;gap:8px;align-items:baseline;justify-content:space-between;margin-bottom:6px}'
      + '.cable-catalog .cc-card header b{font-size:13px}'
      + '.cable-catalog .cc-card header span{color:var(--mu);font-size:11px;text-align:right}'
      + '.cable-catalog .cc-card-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:3px 12px}'
      + '.cable-catalog .cc-card-pair{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.25fr);gap:6px;align-items:start;font-size:11.5px;line-height:1.45}'
      + '.cable-catalog .cc-card-pair span{color:var(--mu);min-width:0;overflow-wrap:anywhere}'
      + '.cable-catalog .cc-card-pair b{font-weight:600;text-align:right;min-width:0;white-space:normal;overflow-wrap:anywhere}'
      + '.cable-catalog .cc-card .cc-actions{margin-top:6px}'
      + '.cable-catalog .cc-card .cc-actions button{font-size:11px;padding:1px 6px}'
      + '.cable-catalog .cc-card-note{margin:6px 0 0;color:var(--mu);font-size:11px}'
      + '.cc-dialog{width:min(1180px,97vw);height:min(88vh,900px);max-width:97vw;max-height:90vh;padding:0;border:1px solid var(--bd);border-radius:15px;background:var(--bg);color:var(--tx);box-shadow:0 24px 90px #0006;overflow:hidden;box-sizing:border-box}'
      + '.cc-dialog::backdrop{background:#101827bb;backdrop-filter:blur(3px)}'
      + '.cc-dialog-shell{display:grid;grid-template-rows:auto auto minmax(0,1fr) auto;height:100%;min-height:0;background:var(--bg)}'
      + '.cc-dialog-head{display:flex;align-items:center;gap:12px;padding:14px 18px;border-bottom:1px solid var(--bd);background:var(--sf)}'
      + '.cc-dialog-title{min-width:0;flex:1 1 auto}'
      + '.cc-dialog-title h2{margin:0;font-size:19px;line-height:1.25;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
      + '.cc-dialog-title p{margin:3px 0 0;color:var(--mu);font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
      + '.cc-dialog-close{flex:0 0 auto;min-width:38px;min-height:38px;padding:4px 10px;border:1px solid var(--bd);border-radius:10px;background:var(--sf);color:var(--tx);font-size:16px;line-height:1;cursor:pointer}'
      + '.cc-dialog-close:hover{border-color:var(--ac)}'
      + '.cc-dialog-search{display:flex;gap:8px;padding:10px 14px;border-bottom:1px solid var(--bd);background:var(--sf)}'
      + '.cc-dialog-search input{width:100%;min-width:0;padding:10px 12px;border:1px solid var(--bd);border-radius:9px;background:var(--bg);color:var(--tx);font:inherit;font-size:14px}'
      + '.cc-dialog .cc-dialog-body{min-height:0;overflow:auto;margin:0;border:0;border-radius:0;padding:14px clamp(12px,2vw,20px) 20px;background:var(--bg)}'
      + '.cc-dialog .cable-catalog{margin:0;border:0;border-radius:0}'
      + '.cc-dialog .cable-catalog table{font-size:13px}'
      + '.cc-dialog .cable-catalog th,.cc-dialog .cable-catalog td{padding:8px 10px;vertical-align:top;border-bottom:1px solid var(--bd)}'
      + '.cc-dialog .cable-catalog th{background:var(--bg);color:var(--mu);font-weight:600}'
      + '.cc-dialog .cable-catalog th:first-child,.cc-dialog .cable-catalog td:first-child{background:var(--bg)}'
      + '.cc-dialog .cable-catalog tbody tr:last-child td{border-bottom:0}'
      + '.cc-dialog .cable-catalog .cc-actions{gap:4px}'
      + '.cc-dialog .cable-catalog .cc-actions button{font-size:11.5px;line-height:1.35;padding:3px 8px;border-radius:7px;white-space:nowrap}'
      + '.cc-dialog .cc-dialog-body .th{font-size:13px;line-height:1.5;padding:16px 2px}'
      + '.cc-dialog-foot{display:flex;gap:10px;align-items:center;justify-content:space-between;padding:10px 16px;border-top:1px solid var(--bd);background:var(--sf);font-size:12px;color:var(--mu)}'
      + '.cc-dialog-foot button{font-size:12px;padding:7px 12px;border-radius:8px}'
      + '.cc-return{position:fixed;right:14px;bottom:14px;z-index:60;font:inherit;font-size:12px;padding:6px 12px;border:1px solid var(--ac);border-radius:999px;background:var(--sf);color:var(--ac);box-shadow:0 8px 24px #0004;cursor:pointer}'
      + '@media(max-width:700px){'
      + '.cc-dialog{width:100vw;max-width:100vw;height:100dvh;max-height:100dvh;border-radius:0;border:0;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px);overflow-x:hidden}'
      + '.cc-dialog-head{padding:10px 12px;gap:8px}.cc-dialog-title h2{font-size:17px}.cc-dialog-title p{display:none}.cc-dialog-close{margin-left:auto}'
      + '.cc-dialog-search{padding:8px 10px}.cc-dialog-search input{padding:9px 10px;font-size:16px}'
      + '.cc-dialog .cc-dialog-body{padding:10px 10px 16px;overflow-x:hidden}'
      + '.cable-catalog{min-width:0;max-width:100%}'
      + '.cable-catalog .cc-layout{display:flex;gap:6px;flex-wrap:wrap;justify-content:stretch}'
      + '.cable-catalog .cc-layout button{flex:1 1 130px;padding:8px 8px;font-size:12px;white-space:nowrap}'
      + '.cable-catalog .cc-cards{gap:10px;min-width:0}'
      + '.cable-catalog .cc-card{padding:9px 10px;min-width:0;overflow-wrap:anywhere}'
      + '.cable-catalog .cc-card header{flex-wrap:wrap;gap:4px 8px}'
      + '.cable-catalog .cc-card header b{font-size:14px;overflow-wrap:anywhere}'
      + '.cable-catalog .cc-card header span{font-size:11.5px}'
      + '.cable-catalog .cc-card-grid{grid-template-columns:minmax(0,1fr);gap:2px;min-width:0}'
      + '.cable-catalog .cc-card-pair{grid-template-columns:minmax(0,1fr) minmax(0,1.05fr);gap:8px;font-size:12px;line-height:1.45;padding:2px 0;border-bottom:1px dashed color-mix(in srgb,var(--bd) 70%,transparent)}'
      + '.cable-catalog .cc-card-pair:last-child{border-bottom:0}'
      + '.cable-catalog .cc-card-pair b{white-space:normal;overflow-wrap:anywhere;text-align:right}'
      + '.cable-catalog .cc-card .cc-actions{gap:5px;margin-top:8px}'
      + '.cable-catalog .cc-card .cc-actions button{font-size:11.5px;padding:5px 8px;white-space:nowrap;border-radius:7px}'
      + '.cable-catalog .cc-card-note{font-size:11.5px}'
      + '.cable-catalog .cc-scroll{max-width:100%;overflow-x:auto;-webkit-overflow-scrolling:touch}'
      + '.cable-catalog table{min-width:760px}'
      + '.cc-dialog .cable-catalog th,.cc-dialog .cable-catalog td{padding:6px 7px;font-size:12px}'
      + '.cc-dialog-foot{padding:8px 12px;flex-wrap:wrap}'
      + '}';
    document.head.appendChild(style);
  }

  function readFilters(){
    const read = key => {
      if (typeof document === 'undefined') return '';
      const field = document.querySelector('#panel [data-k="' + key + '"]');
      return field ? field.value : '';
    };
    return {
      query: read('query'), cat: read('cat'), mat: read('mat'), ins: read('ins'), cores: read('cores'),
      secMin: read('secMin'), secMax: read('secMax'), ukv: read('ukv'), method: read('method')
    };
  }

  function actionsHtml(record){
    const method = readFilters().method;
    return TOOL_ORDER
      .filter(id => prefillFor(id, record, method))
      .map(id => `<button type="button" data-cc-open="${id}" data-cc-variant="${esc(record.vid)}">${esc(PREFILL[id].label)}</button>`)
      .join('');
  }

  function headHtml(){
    return '<thead><tr><th>Марка</th><th>Семейство</th><th class="cc-num">Жил</th><th class="cc-num">S, мм²</th>'
      + '<th class="cc-num">U, кВ</th><th class="cc-num">Ø, мм</th><th class="cc-num">R₂₀, Ом/км</th>'
      + '<th class="cc-num">Iz, А</th><th>В расчёт</th><th class="catalog-pick-head" title="Включить строку в журнал и печать">В отчёт</th></tr></thead>';
  }

  function rowHtml(record, method){
    const iz = izFor(record, method).value;
    const pickKey = picker ? picker.remember(record.vid, record) : '';
    return `<tr><td><b>${esc(record.m)}</b></td>`
      + `<td>${esc(record.fam)}</td>`
      + `<td class="cc-num">${record.cores === null ? '—' : record.cores}</td>`
      + `<td class="cc-num">${fmt(record.sec, 3)}</td>`
      + `<td class="cc-num">${record.ukv === null ? '—' : fmt(record.ukv, 2)}</td>`
      + `<td class="cc-num">${fmt(record.od, 1)}</td>`
      + `<td class="cc-num">${fmt(record.r20, 3)}</td>`
      + `<td class="cc-num">${iz === null ? '—' : fmt(iz, 0)}</td>`
      + `<td><span class="cc-actions">${actionsHtml(record) || '—'}</span></td>`
      + `<td class="catalog-pick-cell">${picker ? picker.input(pickKey) : ''}</td></tr>`;
  }

  let layout = 'auto';
  const CARD_WIDTH = 560;
  function autoCards(){
    if (typeof document !== 'undefined') {
      const host = document.getElementById('cableCatalogTable');
      if (host && host.clientWidth > 0) return host.clientWidth < CARD_WIDTH;
    }
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(max-width:760px)').matches;
  }
  function useCards(){
    if (layout === 'cards') return true;
    if (layout === 'table') return false;
    return autoCards();
  }
  function cardHtml(record, method){
    const iz = izFor(record, method);
    const pairs = [
      ['Жил', record.cores === null ? '—' : String(record.cores)],
      ['Сечение', record.sec === null ? '—' : `${fmt(record.sec, 3)} мм²`],
      ['Напряжение', record.ukv === null ? '—' : `${fmt(record.ukv, 2)} кВ`],
      ['Наружный Ø', record.od === null ? '—' : `${fmt(record.od, 1)} мм`],
      ['R₂₀', record.r20 === null ? '—' : `${fmt(record.r20, 3)} Ом/км`],
      ['X', record.x === null ? '—' : `${fmt(record.x, 3)} Ом/км`],
      ['Масса', record.mass === null ? '—' : `${fmt(record.mass, 1)} кг/км`],
      ['Iz', iz.value === null ? '—' : `${fmt(iz.value, 0)} А`],
      ['Материал', MATERIAL_LABEL[record.mat] || '—'],
      ['Изоляция', INSULATION_LABEL[record.ins] || '—'],
      ['Класс жилы', record.cls || '—'],
      ['T жилы', record.tmax === null ? '—' : `${fmt(record.tmax, 0)} °C`]
    ];
    const body = pairs.map(([label, value]) =>
      `<div class="cc-card-pair"><span>${esc(label)}</span><b>${esc(String(value))}</b></div>`).join('');
    const actions = actionsHtml(record);
    const pickKey = picker ? picker.remember(record.vid, record) : '';
    const pick = picker ? picker.label(pickKey) : '';
    return `<article class="cc-card" data-cc-card="${esc(record.vid)}">`
      + `<header><b>${esc(record.m)}</b><span>${esc(record.display || record.fam)}</span></header>`
      + `<div class="cc-card-grid">${body}</div>`
      + `<div class="cc-actions">${pick}${actions}</div>`
      + (actions ? '' : '<p class="cc-card-note">Для этой строки нет полного набора данных: расчёт не заполняется.</p>')
      + '</article>';
  }

  const PAGE = 200;
  const ALL_LIMIT = 200;
  const allState = {search: '', limit: ALL_LIMIT, scroll: 0};
  let allDialog = null;
  let mounted = false;

  function methodNote(method){
    if (!normative()) return ' Нормативный движок не загружен: допустимый ток не рассчитывается.';
    if (!effectiveMethod(method, profile())) {
      return profile() === 'pue'
        ? ' Выбран способ прокладки IEC, а активен профиль ПУЭ: допустимый ток не подставляется. Выберите воздух или землю.'
        : ' Выбран способ прокладки ПУЭ, а активен профиль IEC: допустимый ток не подставляется. Выберите метод IEC.';
    }
    if (profile() === 'pue') return cite(' Допустимый ток — ПУЭ-7, гл. 1.3 (табл. {{pue.cableCu.number}}, {{pue.cableAl.number}}).');
    return ' Допустимый ток — IEC 60364-5-52:2009, Приложение B, выбранный ссылочный метод.';
  }

  function tableHtml(){
    if (!ensureData()) {
      if (variantsState === 'loading') return '<p class="th">Загрузка типоразмеров кабельного каталога…</p>';
      if (variantsState === 'failed') return '<p class="th">Не удалось загрузить данные кабельного каталога.</p>';
      return '<p class="th">Данные кабельного каталога не загружены.</p>';
    }
    const filters = readFilters();
    const method = filters.method;
    const found = filterItems(filters);
    if (!found.length) return '<p class="th">Ни одного исполнения не найдено. Измените фильтры выше.</p>';
    const note = found.length > PAGE ? `<p class="th">Показаны первые ${PAGE} из ${found.length}. Откройте «Показать всё» или уточните фильтр.</p>` : '';
    const pickTools = picker ? `<span class="catalog-pick-summary" data-catalog-pick-count="cable_catalog">Выбрано: ${picker.size()}</span>`
      + '<button type="button" data-catalog-pick-all="cable_catalog">Выбрать видимые</button>'
      + '<button type="button" data-catalog-pick-clear="cable_catalog">Снять выбор</button>' : '';
    const toggle = `<p class="cc-layout">${pickTools}<button type="button" data-cc-layout="${useCards() ? 'table' : 'cards'}">${useCards() ? 'Показать таблицей' : 'Показать карточками'}</button>`
      + '<button type="button" data-cc-all>Показать всё</button></p>';
    const intro = `<p class="th">Найдено: ${found.length}. Кнопка строки передаёт данные исполнения в поля соответствующего расчёта.${methodNote(filters.method)}</p>${note}`;
    if (useCards()) {
      const cards = found.slice(0, PAGE).map(record => cardHtml(record, method)).join('');
      return `${intro}${toggle}<div class="cc-cards">${cards}</div>`;
    }
    const rows = found.slice(0, PAGE).map(record => rowHtml(record, method)).join('');
    return `${intro}${toggle}<div class="cc-scroll"><table>${headHtml()}<tbody>${rows}</tbody></table></div>`;
  }

  function allFound(){
    const found = filterItems(readFilters());
    const query = fold(allState.search);
    return query ? found.filter(record => fold(record.m + ' ' + record.fam + ' ' + (record.display || '')).includes(query)) : found;
  }
  function allBodyHtml(){
    const filters = readFilters();
    const found = allFound();
    if (!found.length) {
      return allState.search.trim()
        ? '<p class="th">По этому запросу ничего не найдено. Очистите поиск в окне.</p>'
        : '<p class="th">Ни одного исполнения не найдено. Измените фильтры в панели расчёта.</p>';
    }
    const method = filters.method;
    const rows = found.slice(0, allState.limit).map(record => rowHtml(record, method)).join('');
    return `<table>${headHtml()}<tbody>${rows}</tbody></table>`;
  }
  function paintAll(){
    if (!allDialog) return;
    const body = allDialog.querySelector('#ccAllBody');
    const foot = allDialog.querySelector('#ccAllFoot');
    const count = allDialog.querySelector('#ccAllCount');
    const more = allDialog.querySelector('[data-cc-more]');
    const found = allFound().length;
    if (body) body.innerHTML = allBodyHtml();
    if (picker) picker.sync();
    if (foot) foot.textContent = found ? `Показаны ${Math.min(allState.limit, found)} из ${found}` : '';
    if (count) count.textContent = `Найдено исполнений: ${found} · фильтры из панели расчёта и поиск в окне`;
    if (more) more.hidden = found <= allState.limit;
  }
  function openAll(){
    if (typeof document === 'undefined') return;
    ensureStyle();
    if (!allDialog) {
      allDialog = document.createElement('dialog');
      allDialog.id = 'ccAllDialog';
      allDialog.className = 'cc-dialog';
      allDialog.innerHTML = '<div class="cc-dialog-shell">'
        + '<div class="cc-dialog-head">'
        + '<div class="cc-dialog-title"><h2>Каталог кабелей: исполнения и данные для расчёта</h2><p id="ccAllCount"></p></div>'
        + '<button type="button" class="cc-dialog-close" data-cc-close aria-label="Закрыть окно каталога">✕</button>'
        + '</div>'
        + '<div class="cc-dialog-search">'
        + '<input type="search" id="ccAllSearch" placeholder="Поиск по марке, семейству или исполнению…" autocomplete="off" aria-label="Поиск по марке в окне каталога">'
        + '</div>'
        + '<div class="cable-catalog cc-dialog-body" id="ccAllBody"></div>'
        + '<div class="cc-dialog-foot"><span id="ccAllFoot"></span><span class="catalog-pick-summary" data-catalog-pick-count="cable_catalog"></span><button type="button" data-cc-more>Показать ещё</button></div>'
        + '</div>';
      document.body.appendChild(allDialog);
      const search = allDialog.querySelector('#ccAllSearch');
      if (search) search.addEventListener('input', event => {
        allState.search = event.target.value;
        allState.limit = ALL_LIMIT;
        const body = allDialog.querySelector('#ccAllBody');
        if (body) body.scrollTop = 0;
        paintAll();
      });
    }
    const search = allDialog.querySelector('#ccAllSearch');
    if (search) search.value = allState.search;
    paintAll();
    if (!allDialog.open) allDialog.showModal();
    const body = allDialog.querySelector('#ccAllBody');
    if (body) body.scrollTop = allState.scroll || 0;
  }

  function renderTable(){
    if (typeof document === 'undefined' || !mounted) return;
    const host = document.getElementById('cableCatalogTable');
    if (!host) return;
    host.innerHTML = tableHtml();
    if (picker) picker.sync();
  }

  function panelHtml(){
    return `<section class="cable-catalog" id="cableCatalogPanel">`
      + '<h3>Каталог кабелей: исполнения и данные для расчёта</h3>'
      + '<p class="th">Фильтры задаются полями расчёта. Таблица показывает исполнения каталога и передаёт паспортные данные в кабельные расчёты: сечение, материал и изоляцию, наружный диаметр, R₂₀/X и коэффициент K. Допустимый ток берётся из нормативного движка для выбранного способа прокладки.</p>'
      + '<div id="cableCatalogTable"></div>'
      + '</section>';
  }

  function mount(tool){
    if (typeof document === 'undefined') return;
    if (!tool || tool.id !== TOOL.id) { mounted = false; if (picker) picker.clear(); return; }
    ensureStyle();
    bindEvents();
    /* Открытие каталога обычным путём снимает кнопку возврата: возвращаться
     * уже некуда, окно каталога закрыто. */
    hideReturn();
    mounted = true;
    const results = document.querySelector('#res');
    if (!results) return;
    const old = document.getElementById('cableCatalogPanel');
    if (old) old.remove();
    results.insertAdjacentHTML('afterend', panelHtml());
    renderTable();
  }

  /* Кнопка возврата: после перехода в расчёт фильтры каталога сохраняются,
   * поэтому возврат открывает каталог с той же выборкой. */
  function showReturn(filters){
    if (typeof document === 'undefined' || !document.body) return;
    let button = document.getElementById('ccReturnButton');
    if (!button) {
      button = document.createElement('button');
      button.id = 'ccReturnButton';
      button.type = 'button';
      button.className = 'cc-return';
      button.setAttribute('data-cc-return', '');
      document.body.appendChild(button);
    }
    button.textContent = '← Вернуться в каталог';
    button.hidden = false;
    button.__filters = filters || null;
  }
  function hideReturn(){
    const button = typeof document !== 'undefined' ? document.getElementById('ccReturnButton') : null;
    if (button) button.hidden = true;
  }
  function returnToCatalog(button){
    hideReturn();
    const filters = (button && button.__filters) || null;
    if (typeof window !== 'undefined' && typeof window.openTool === 'function') window.openTool(TOOL.id, filters || {});
  }

  function openFromCatalog(target){
    const id = target.getAttribute('data-cc-open');
    const vid = target.getAttribute('data-cc-variant');
    const record = items().find(entry => entry.vid === vid);
    const filters = readFilters();
    const prefill = record ? prefillFor(id, record, filters.method) : null;
    if (!prefill) return;
    if (allDialog && allDialog.open) {
      const body = allDialog.querySelector('#ccAllBody');
      allState.scroll = body ? body.scrollTop : 0;
      allDialog.close();
    }
    showReturn(filters);
    if (typeof window !== 'undefined' && typeof window.openTool === 'function') window.openTool(id, prefill);
  }

  let listening = false;
  function bindEvents(){
    if (listening || typeof document === 'undefined' || !document.addEventListener) return;
    listening = true;
    const filterSelector = '#panel [data-k="query"],#panel [data-k="cat"],#panel [data-k="mat"],#panel [data-k="ins"],#panel [data-k="cores"],#panel [data-k="secMin"],#panel [data-k="secMax"],#panel [data-k="ukv"],#panel [data-k="method"]';
    const refresh = () => {
      renderTable();
      if (allDialog && allDialog.open) {
        allState.limit = ALL_LIMIT;
        paintAll();
      }
    };
    document.addEventListener('input', event => {
      const target = event.target;
      if (!target || !target.matches || !target.matches(filterSelector)) return;
      if (!mounted) return;
      refresh();
    });
    document.addEventListener('change', event => {
      const target = event.target;
      if (!target || !target.matches || !target.matches(filterSelector)) return;
      if (!mounted) return;
      refresh();
    });
    document.addEventListener('click', event => {
      if (!event.target || !event.target.closest) return;
      if (event.target.closest('[data-cc-return]')) {
        event.preventDefault();
        returnToCatalog(event.target.closest('[data-cc-return]'));
        return;
      }
      if (event.target.closest('[data-cc-close]')) {
        event.preventDefault();
        if (allDialog) allDialog.close();
        return;
      }
      if (event.target.closest('[data-cc-more]')) {
        event.preventDefault();
        allState.limit += ALL_LIMIT;
        paintAll();
        return;
      }
      if (event.target.closest('[data-cc-all]')) {
        event.preventDefault();
        openAll();
        return;
      }
      const layoutButton = event.target.closest('[data-cc-layout]');
      if (layoutButton) {
        event.preventDefault();
        layout = layoutButton.getAttribute('data-cc-layout') === 'cards' ? 'cards' : 'table';
        renderTable();
        return;
      }
      if (event.target.closest('[data-o],.card')) hideReturn();
      const button = event.target.closest('[data-cc-open]');
      if (!button) return;
      event.preventDefault();
      openFromCatalog(button);
    });
    /* Ширина панели меняется вместе с окном и открытым списком расчётов:
     * перерисовка отложена, иначе 200 карточек собирались бы на каждый пиксель. */
    if (typeof window !== 'undefined' && window.addEventListener) {
      let pending = 0;
      window.addEventListener('resize', () => {
        if (layout !== 'auto' || !mounted) return;
        clearTimeout(pending);
        pending = setTimeout(renderTable, 150);
      });
    }
  }

  function selectedCatalog(){
    if (!picker) return [];
    const entries = picker.entries();
    if (!entries.length) return [];
    const method = readFilters().method;
    const rows = entries.map(({payload: record}) => {
      const iz = izFor(record, method).value;
      return [
        record.m,
        record.fam,
        record.cores === null ? '—' : String(record.cores),
        fmt(record.sec, 3),
        record.ukv === null ? '—' : fmt(record.ukv, 2),
        fmt(record.od, 1),
        fmt(record.r20, 3),
        iz === null ? '—' : fmt(iz, 0)
      ];
    });
    return [{
      title: 'Каталог кабелей',
      summary: `Выбрано строк: ${rows.length}`,
      columns: ['Марка', 'Семейство', 'Жил', 'S, мм²', 'U, кВ', 'Ø, мм', 'R₂₀, Ом/км', 'Iz, А'],
      rows
    }];
  }

  return {
    tools: [TOOL.id],
    tool: TOOL,
    prefill: PREFILL,
    prefillTools: TOOL_ORDER,
    items: items,
    filterItems: filterItems,
    izFor: izFor,
    contextFor: contextFor,
    prefillFor: prefillFor,
    prefillKeys: prefillKeys,
    cableActionFor: cableActionFor,
    cableActionTools: CABLE_ACTION_TOOLS.slice(),
    requiredLoadedFor: requiredLoadedFor,
    targetPhaseFor: targetPhaseFor,
    recordCheck: recordCheck,
    wireSections: WIRE_SECTIONS.slice(),
    summary: summary,
    selectedCatalog: selectedCatalog,
    selection: picker,
    mount: mount,
    state: state,
    profile: profile,
    methodOptions: METHOD_OPTIONS
  };
});
