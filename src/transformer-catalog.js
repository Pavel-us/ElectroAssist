/* ElectroAssist — API справочника трансформаторов.
 *
 * Собственная база программы (data/transformers/transformer_db.json).
 * Модуль не знает про DOM: читает EATransformerCatalogData и отдаёт выборки
 * и строки для блоков результатов. Данные подключаются лениво
 * (transformer-catalog-data.js) или передаются в load().
 */
(function(root, factory){
  const api = factory(root);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.EATransformerCatalog = api;
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this), function(root){
  'use strict';
  let state = null;

  const STATUS = {
    verified: {label: 'подтверждено', tone: 'ok', rank: 2},
    reference_only: {label: 'справочно (типовой шаблон)', tone: 'warn', rank: 1}
  };
  const TEMPLATE_NOTE = 'Обозначение сформировано по шаблону серии; параметры — типовой ориентир (catalog_template_typical), требуется сверка с каталогом производителя.';
  const ANALOGUE_NOTE = 'Похожие по параметрам записи; совпадение параметров не является подтверждением прямой замены.';

  function num(value){
    if (typeof value === 'number') return Number.isFinite(value) ? value : NaN;
    if (value === null || value === undefined) return NaN;
    const s = String(value).replace(',', '.').replace(/\s+/g, '');
    if (!s) return NaN;
    const m = s.match(/^-?\d+(?:\.\d+)?/);
    return m ? Number(m[0]) : NaN;
  }
  function numbers(value){
    const out = [];
    String(value == null ? '' : value).replace(',', '.').replace(/\s+/g, '').replace(/[()]/g, ' ').split(' ').forEach(part => {
      const x = num(part);
      if (Number.isFinite(x)) out.push(x);
    });
    return out;
  }
  function fmt(value, digits){
    const x = num(value);
    if (!Number.isFinite(x)) return '—';
    const d = digits == null ? 2 : digits;
    return String(Number(x.toFixed(d))).replace('.', ',');
  }
  function norm(value){
    return String(value == null ? '' : value).toLocaleLowerCase('ru').replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();
  }
  function slug(value){
    return String(value == null ? '' : value).toLocaleLowerCase('ru').replace(/ё/g, 'е').replace(/[^a-zа-я0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'x';
  }
  function statusMeta(status){
    return STATUS[status] || {label: String(status || 'статус не указан'), tone: 'warn', rank: 0};
  }
  function statusLabel(status){ return statusMeta(status).label; }

  function load(raw){
    if (!raw) throw new Error('TransformerCatalog: данные не переданы');
    const categories = (raw.categories || []).map((c, i) => ({
      id: c.id, name: c.name, parameters: c.parameters || {}, comparison_criteria: c.comparison_criteria || '',
      paramOrder: (raw.paramOrders && raw.paramOrders[i]) || [],
      paramSet: new Set((raw.paramOrders && raw.paramOrders[i]) || [])
    }));
    const catByName = new Map(categories.map(c => [c.name, c]));
    const brands = (raw.brands || []).map(b => ({
      name: b.name, market: b.market || [], verification_status: b.verification_status || null,
      source_key: b.source_key || ('brand_site_' + slug(b.name))
    }));
    const brandByName = new Map(brands.map(b => [b.name, b]));
    const sources = (raw.sources || []).map(s => Object.assign({}, s));
    const sourceByKey = new Map(sources.map(s => [s.source_key, s]));

    const seriesFields = raw.seriesFields || ['id', 'categoryIdx', 'brandIdx', 'series', 'modelCount', 'parameterSchema'];
    const seriesList = (raw.series || []).map(row => {
      const o = {};
      seriesFields.forEach((f, i) => { o[f] = row[i]; });
      const cat = categories[o.categoryIdx] || null;
      const brand = brands[o.brandIdx] || null;
      return {
        id: o.id, category: cat ? cat.name : '', categoryIdx: o.categoryIdx,
        brand: brand ? brand.name : '', brandIdx: o.brandIdx, series: o.series,
        modelCount: o.modelCount || 0, parameterSchema: o.parameterSchema || [],
        status: 'reference_only', source_status: 'needs_verification',
        source_key: brand ? brand.source_key : 'brand_site_unknown'
      };
    });
    const seriesById = new Map(seriesList.map(s => [s.id, s]));

    const modelFields = raw.modelFields || ['model', 'seriesIdx', 'paramValues'];
    const models = (raw.models || []).map((row, idx) => {
      const o = {};
      modelFields.forEach((f, i) => { o[f] = row[i]; });
      const s = seriesList[o.seriesIdx];
      const cat = s ? categories[s.categoryIdx] : null;
      const params = {};
      const order = cat ? cat.paramOrder : [];
      (o.paramValues || []).forEach((value, i) => { if (order[i]) params[order[i]] = value; });
      return {
        index: idx, id: 'model-' + idx, model: o.model,
        seriesIdx: o.seriesIdx, seriesId: s ? s.id : null,
        series: s ? s.series : '', category: s ? s.category : '',
        categoryIdx: s ? s.categoryIdx : -1, brand: s ? s.brand : '',
        parameters: params, status: 'reference_only', source_status: 'needs_verification',
        parameter_origin: 'catalog_template_typical', designation_source: 'series_naming_template',
        source_key: s ? s.source_key : 'brand_site_unknown'
      };
    });

    const verified = (raw.verifiedProducts || []).map(p => {
      const params = p.parameters || {};
      const power = num(params.power_or_class);
      const voltList = numbers(params.voltage_kv);
      return Object.assign({}, p, {
        parameters: params,
        powerValue: Number.isFinite(power) ? power : null,
        voltageValues: voltList,
        status: p.status || 'verified', source_status: p.source_status || 'confirmed_from_catalog',
        sourceKey: p.source_key || null
      });
    });
    const facts = (raw.verificationFacts || []).map(f => Object.assign({}, f, {status: f.status || 'verified'}));

    state = {
      raw: raw, meta: raw.meta || {}, categories: categories, catByName: catByName,
      brands: brands, brandByName: brandByName, sources: sources, sourceByKey: sourceByKey,
      series: seriesList, seriesById: seriesById, models: models, verified: verified, facts: facts,
      selectionCriteria: raw.selectionCriteria || {}, replacementRules: raw.replacementRules || {},
      brandCorrections: raw.brandCorrections || {}, statistics: raw.statistics || {}
    };
    state.modelByDesignation = new Map();
    for (const m of models) {
      const key = norm(m.model);
      if (!state.modelByDesignation.has(key)) state.modelByDesignation.set(key, []);
      state.modelByDesignation.get(key).push(m);
    }
    state.verifiedByDesignation = new Map();
    for (const p of verified) {
      const key = norm(p.designation);
      if (!state.verifiedByDesignation.has(key)) state.verifiedByDesignation.set(key, []);
      state.verifiedByDesignation.get(key).push(p);
    }
    return state;
  }

  function ensure(){
    if (state) return state;
    let data = root && root.EATransformerCatalogData;
    if (!data && typeof require === 'function') {
      require('./transformer-catalog-data.js');
      data = root && root.EATransformerCatalogData;
    }
    if (!data) throw new Error('TransformerCatalog: загрузите transformer-catalog-data.js');
    return load(data);
  }
  function loaded(){ return !!state; }
  function ready(){ return !!(root && root.EATransformerCatalogData); }

  function info(){
    const s = ensure();
    return {
      schemaVersion: s.raw.schema_version, module: s.raw.module,
      categories: s.categories.length, brands: s.brands.length, series: s.series.length,
      models: s.models.length, verifiedProducts: s.verified.length, facts: s.facts.length,
      sources: s.sources.length,
      statistics: s.statistics
    };
  }

  function categories(){ return ensure().categories.slice(); }
  function brands(){ return ensure().brands.slice(); }
  function sources(){ return ensure().sources.slice(); }
  function facts(){ return ensure().facts.slice(); }
  function series(){ return ensure().series.slice(); }
  function models(){ return ensure().models.slice(); }
  function verifiedProducts(){ return ensure().verified.slice(); }
  function selectionCriteria(){ return ensure().selectionCriteria; }
  function replacementRules(){ return ensure().replacementRules; }
  function categorySchema(name){
    const s = ensure();
    const c = s.catByName.get(String(name || ''));
    return c ? {name: c.name, parameters: c.parameters, comparison_criteria: c.comparison_criteria} : null;
  }

  function matchesQuery(query, fields){
    const q = norm(query);
    if (!q) return true;
    const hay = norm(fields.filter(Boolean).join(' '));
    return q.split(' ').filter(Boolean).every(part => hay.indexOf(part) >= 0);
  }

  function paramRule(categoryName, key){
    const s = ensure();
    const c = s.catByName.get(categoryName);
    if (!c) return null;
    return (c.parameters && c.parameters.match && c.parameters.match[key]) || {mode: 'exact', unit: ''};
  }
  function hasParam(categoryName, key){
    const s = ensure();
    const c = s.catByName.get(categoryName);
    return !!(c && c.paramSet.has(key));
  }

  function matchCriterion(value, target, mode){
    if (value === null || value === undefined || value === '') return false;
    if (mode === 'minimum') {
      const v = num(value), t = num(target);
      return Number.isFinite(v) && Number.isFinite(t) && v >= t - 1e-9;
    }
    if (mode === 'enum') return norm(value) === norm(target);
    if (mode === 'range') {
      const v = num(value), t = num(target);
      if (!Number.isFinite(v) || !Number.isFinite(t)) return false;
      return Math.abs(v - t) <= Math.max(Math.abs(t) * 0.5, 0.5);
    }
    const vn = num(value), tn = num(target);
    if (Number.isFinite(vn) && Number.isFinite(tn)) {
      return Math.abs(vn - tn) <= Math.max(Math.abs(tn), 1) * 1e-6 + 1e-9;
    }
    return norm(value) === norm(target);
  }

  /* Фильтр подтверждённых изделий. Для мощных трансформаторов доступны
   * power_kva и voltage_kv; для остальных категорий — только текст/бренд. */
  function filterVerified(filter){
    const s = ensure();
    const f = filter || {};
    const powerTarget = num(f.power_kva);
    const voltageTarget = num(f.voltage_kv);
    return s.verified.filter(p => {
      if (f.category && p.category !== f.category) return false;
      if (f.brand && p.brand !== f.brand) return false;
      if (f.series && p.series !== f.series) return false;
      if (Number.isFinite(powerTarget) && powerTarget > 0) {
        if (!(p.powerValue >= powerTarget - 1e-9)) return false;
      }
      if (Number.isFinite(voltageTarget) && voltageTarget > 0) {
        if (!p.voltageValues.some(v => Math.abs(v - voltageTarget) <= Math.max(Math.abs(voltageTarget), 1) * 1e-6)) return false;
      }
      return matchesQuery(f.query, [p.designation, p.series, p.brand, p.category, p.standard, p.parameters && p.parameters.power_or_class, p.parameters && p.parameters.voltage_kv]);
    });
  }

  function scoreVerified(p, criteria){
    const c = criteria || {};
    let score = 0, parts = 0;
    const pt = num(c.power_kva), vt = num(c.voltage_kv);
    if (Number.isFinite(pt) && pt > 0) {
      parts += 1;
      if (p.powerValue && p.powerValue > 0) score += Math.abs(p.powerValue - pt) / Math.max(p.powerValue, pt);
      else score += 1;
    }
    if (Number.isFinite(vt) && vt > 0) {
      parts += 1;
      if (p.voltageValues.length) {
        const best = Math.min.apply(null, p.voltageValues.map(v => Math.abs(v - vt) / Math.max(v, vt)));
        score += best;
      } else score += 1;
    }
    return parts ? score / parts : 0;
  }
  function rankVerified(criteria, options){
    const c = criteria || {};
    const o = options || {};
    const filter = Object.assign({}, c);
    if (o.query !== undefined) filter.query = o.query;
    if (o.category !== undefined) filter.category = o.category;
    if (o.brand !== undefined) filter.brand = o.brand;
    const list = filterVerified(filter);
    const scored = list.map(p => {
      const metric = scoreVerified(p, c);
      return {item: p, metric: metric, close: metric <= 0.35};
    });
    scored.sort((a, b) => a.metric - b.metric
      || String(a.item.designation || '').localeCompare(String(b.item.designation || ''), 'ru')
      || String(a.item.brand || '').localeCompare(String(b.item.brand || ''), 'ru'));
    return scored.map(x => Object.assign({}, x.item, {matchMetric: x.metric, close: x.close}));
  }

  function filterModels(filter){
    const s = ensure();
    const f = filter || {};
    const params = f.params || {};
    const criteriaKeys = Object.keys(params);
    return s.models.filter(m => {
      if (f.category && m.category !== f.category) return false;
      if (f.brand && m.brand !== f.brand) return false;
      if (f.series && m.series !== f.series) return false;
      if (f.query && !matchesQuery(f.query, [m.model, m.series, m.brand, m.category])) return false;
      for (const key of criteriaKeys) {
        if (!hasParam(m.category, key)) return false;
        const rule = paramRule(m.category, key);
        const mode = rule && rule.mode ? rule.mode : 'exact';
        if (!matchCriterion(m.parameters[key], params[key], mode)) return false;
      }
      return true;
    });
  }

  function scoreCandidate(m, criteria){
    const c = criteria || {};
    let score = 0, weight = 0;
    const schema = categorySchema(m.category);
    const keys = schema ? Object.keys(schema.parameters.match || {}) : [];
    for (const key of keys) {
      if (!Object.prototype.hasOwnProperty.call(c, key)) continue;
      const value = m.parameters[key];
      const target = c[key];
      if (value === null || value === undefined || value === '') continue;
      const w = (schema.parameters.required || []).indexOf(key) >= 0 ? 1 : 0.35;
      const vn = num(value), tn = num(target);
      if (Number.isFinite(vn) && Number.isFinite(tn)) {
        weight += w;
        score += w * Math.min(1, Math.abs(vn - tn) / Math.max(Math.abs(vn), Math.abs(tn), 1e-9));
      } else {
        weight += w;
        score += w * (norm(value) === norm(target) ? 0 : 1);
      }
    }
    return weight ? score / weight : 0;
  }
  function rankModels(criteria, options){
    const c = criteria || {};
    const o = options || {};
    const params = {};
    const filter = {
      category: o.category !== undefined ? o.category : c.category,
      brand: o.brand !== undefined ? o.brand : c.brand,
      series: o.series !== undefined ? o.series : c.series,
      query: o.query !== undefined ? o.query : c.query,
      params: params
    };
    for (const key of Object.keys(c)) {
      if (['category', 'brand', 'series', 'query'].indexOf(key) < 0) params[key] = c[key];
    }
    const list = filterModels(filter);
    const scored = list.map(m => {
      const metric = scoreCandidate(m, params);
      return {item: m, metric: metric, close: metric <= 0.35};
    });
    scored.sort((a, b) => a.metric - b.metric
      || String(a.item.brand || '').localeCompare(String(b.item.brand || ''), 'ru')
      || String(a.item.series || '').localeCompare(String(b.item.series || ''), 'ru')
      || String(a.item.model || '').localeCompare(String(b.item.model || ''), 'ru'));
    return scored.map(x => Object.assign({}, x.item, {matchMetric: x.metric, close: x.close}));
  }

  function search(query, options){
    const o = options || {};
    const limit = o.limit == null ? 100 : Math.max(0, Number(o.limit) || 0);
    const q = norm(query);
    if (!q) return {verified: [], models: []};
    const v = filterVerified({query: query});
    const m = filterModels({query: query});
    return {
      verified: (limit ? v.slice(0, limit) : v),
      models: (limit ? m.slice(0, limit) : m)
    };
  }
  function byDesignation(designation){
    const s = ensure();
    const key = norm(designation);
    return {
      verified: (s.verifiedByDesignation.get(key) || []).slice(),
      models: (s.modelByDesignation.get(key) || []).slice()
    };
  }

  /* Подбор аналогов: похожие по параметрам записи той же категории.
   * Результат носит справочный характер и не подтверждает замену. */
  function analogues(query, options){
    const s = ensure();
    const o = options || {};
    const limit = o.limit == null ? 10 : Math.max(1, Number(o.limit) || 10);
    const key = norm(query);
    if (!key && !(o.item && (o.item.designation || o.item.model))) return {ok: false, error: 'Укажите обозначение или серию', items: [], total: 0, note: ANALOGUE_NOTE};
    const direct = o.item || null;
    const verifiedBase = direct && direct.status === 'verified' ? direct : ((s.verifiedByDesignation.get(key) || [])[0] || null);
    if (verifiedBase) {
      const items = s.verified.filter(p => p !== verifiedBase).map(p => {
        let score = 0, weight = 0;
        if (verifiedBase.powerValue > 0) {
          weight += 1;
          if (p.powerValue > 0) score += Math.abs(p.powerValue - verifiedBase.powerValue) / Math.max(p.powerValue, verifiedBase.powerValue);
          else score += 1;
        }
        if (verifiedBase.voltageValues.length) {
          weight += 1;
          if (p.voltageValues.length) {
            score += Math.min.apply(null, p.voltageValues.map(v => Math.min.apply(null, verifiedBase.voltageValues.map(b => Math.abs(v - b) / Math.max(v, b)))));
          } else score += 1;
        }
        if (p.category !== verifiedBase.category) { weight += 0.5; score += 0.5; }
        const metric = weight ? score / weight : 1;
        return {kind: 'verified', item: p, metric: metric, similarity: Math.max(0, 1 - metric)};
      }).sort((a, b) => a.metric - b.metric
        || String(a.item.designation || '').localeCompare(String(b.item.designation || ''), 'ru'));
      return {
        ok: true, base: {kind: 'verified', designation: verifiedBase.designation, category: verifiedBase.category, brand: verifiedBase.brand},
        items: items.slice(0, limit), total: items.length, note: ANALOGUE_NOTE
      };
    }
    const modelBase = direct && direct.status === 'reference_only' ? direct : ((s.modelByDesignation.get(key) || [])[0] || null);
    if (!modelBase) {
      const seriesHits = s.series.filter(x => norm(x.series) === key);
      if (seriesHits.length) {
        const first = s.models.find(m => m.seriesId === seriesHits[0].id);
        if (first) return analogues(first.model, options);
      }
      return {ok: false, error: 'Запись «' + query + '» не найдена', items: [], total: 0, note: ANALOGUE_NOTE};
    }
    const schema = categorySchema(modelBase.category);
    const required = (schema && schema.parameters.required) || [];
    const optional = (schema && schema.parameters.optional) || [];
    const items = s.models.filter(m => m.category === modelBase.category && m !== modelBase && m.model !== modelBase.model).map(m => {
      let score = 0, weight = 0;
      const keys = required.concat(optional);
      for (const k of keys) {
        const a = modelBase.parameters[k], b = m.parameters[k];
        if (a === null || a === undefined || a === '' || b === null || b === undefined || b === '') continue;
        const w = required.indexOf(k) >= 0 ? 1 : 0.25;
        const an = num(a), bn = num(b);
        weight += w;
        if (Number.isFinite(an) && Number.isFinite(bn)) score += w * Math.min(1, Math.abs(an - bn) / Math.max(Math.abs(an), Math.abs(bn), 1e-9));
        else score += w * (norm(a) === norm(b) ? 0 : 1);
      }
      const metric = weight ? score / weight : 1;
      return {kind: 'reference_only', item: m, metric: metric, similarity: Math.max(0, 1 - metric), sameSeries: m.series === modelBase.series};
    }).sort((a, b) => a.metric - b.metric || Number(a.sameSeries ? 0 : 1) - Number(b.sameSeries ? 0 : 1)
      || String(a.item.brand || '').localeCompare(String(b.item.brand || ''), 'ru')
      || String(a.item.model || '').localeCompare(String(b.item.model || ''), 'ru'));
    return {
      ok: true, base: {kind: 'reference_only', designation: modelBase.model, category: modelBase.category, brand: modelBase.brand, series: modelBase.series},
      items: items.slice(0, limit), total: items.length, note: ANALOGUE_NOTE
    };
  }

  return {
    load, loaded, ready, info, statusMeta, statusLabel, statuses: STATUS, TEMPLATE_NOTE, ANALOGUE_NOTE,
    categories, brands, sources, facts, series, models, verifiedProducts,
    selectionCriteria, replacementRules, categorySchema, paramRule, hasParam, matchCriterion,
    filterVerified, rankVerified, filterModels, rankModels, search, byDesignation, analogues, fmt
  };
});
