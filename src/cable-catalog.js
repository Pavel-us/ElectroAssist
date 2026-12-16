/* ElectroAssist — API кабельного каталога v2.
 *
 * Модуль не знает про DOM и расчёты: он только читает данные каталога и отдаёт
 * выборки. Данные подключаются отдельно (EACableCatalogDataCore /
 * EACableCatalogDataVariants) или передаются в load(). Нормативные таблицы
 * токов в каталог не входят: по варианту возвращаются только ссылки на них.
 */
(function(root, factory){
  const api = factory(root);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.EACableCatalog = api;
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this), function(root){
  'use strict';
  let state = null;

  function normalize(value){
    return String(value == null ? '' : value).toLocaleLowerCase('ru').replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();
  }
  function tokens(query){
    return normalize(query).split(' ').filter(Boolean);
  }
  function has(value){
    return value !== null && value !== undefined && value !== '' && !(Array.isArray(value) && !value.length);
  }
  function path(obj, dotted){
    let cur = obj;
    const parts = dotted.split('.');
    for (let i = 0; i < parts.length; i += 1) {
      if (cur === null || cur === undefined) return null;
      cur = cur[parts[i]];
    }
    return cur === undefined ? null : cur;
  }

  /* ------------------------------------------------------------------ load */

  function load(data, reference){
    if (!data) throw new Error('CableCatalog: данные не переданы');
    const products = data.products || [];
    const variants = data.variants || [];
    const families = data.families || [];
    const byProduct = new Map();
    const byVariant = new Map();
    const byFamily = new Map();
    const variantsByProduct = new Map();
    products.forEach(function(product){
      byProduct.set(product.product_id, product);
      variantsByProduct.set(product.product_id, []);
    });
    variants.forEach(function(variant){
      byVariant.set(variant.variant_id, variant);
      const bucket = variantsByProduct.get(variant.product_id);
      if (bucket) bucket.push(variant);
    });
    families.forEach(function(family){ byFamily.set(family.family_id, family); });
    const byDesignation = new Map();
    (data.crosswalk || []).forEach(function(entry){
      (entry.designations || []).forEach(function(code){
        byDesignation.set(normalize(code), entry);
      });
    });
    state = {
      data: data,
      reference: reference || null,
      products: products,
      variants: variants,
      families: families,
      byProduct: byProduct,
      byVariant: byVariant,
      byFamily: byFamily,
      variantsByProduct: variantsByProduct,
      byDesignation: byDesignation
    };
    return api;
  }

  function ensure(){
    if (state) return state;
    const data = root && (root.EACableCatalogData || root.EACableCatalogDataCore);
    if (!data) throw new Error('CableCatalog: сначала загрузите модуль данных');
    const variants = root.EACableCatalogDataVariants;
    const merged = variants ? Object.assign({}, data, {variants: variants.variants || []}) : data;
    const reference = root.EACableCatalogReference || null;
    load(merged, reference);
    return state;
  }
  function loaded(){ return !!state; }
  function info(){
    const s = ensure();
    return {
      schemaVersion: s.data.schema_version,
      products: s.products.length,
      variants: s.variants.length,
      families: s.families.length,
      placeholders: (s.data.placeholders || []).length,
      accessories: (s.data.accessories || []).length
    };
  }

  /* ------------------------------------------------------------ выборки */

  function families(filter){
    const s = ensure();
    const f = filter || {};
    return s.families.filter(function(family){
      if (f.categoryId && family.category_id !== f.categoryId) return false;
      if (f.profileGroup && family.profile_group !== f.profileGroup) return false;
      if (f.withProducts && !s.products.some(function(p){ return p.family_id === family.family_id; })) return false;
      return true;
    });
  }
  function family(id){
    return ensure().byFamily.get(id) || null;
  }
  function products(filter){
    const s = ensure();
    const f = filter || {};
    const words = tokens(f.query || '');
    return s.products.filter(function(product){
      if (f.familyId && product.family_id !== f.familyId) return false;
      if (f.categoryId && product.category_id !== f.categoryId) return false;
      if (f.manufacturerId && product.manufacturer_id !== f.manufacturerId) return false;
      if (f.hasManufacturer === true && !product.manufacturer_id) return false;
      if (!words.length) return true;
      return words.every(function(word){ return textFor(product).indexOf(word) >= 0; });
    });
  }
  function textFor(product){
    const s = state;
    const fam = s.byFamily.get(product.family_id);
    const parts = [product.marking, product.brand || ''];
    if (fam) parts.push(fam.names.ru, fam.names.en || '');
    (product.designation_codes || []).forEach(function(code){ parts.push(code); });
    const entry = s.byDesignation.get(normalize(product.marking));
    if (entry) parts.push(entry.description || '');
    return normalize(parts.join(' '));
  }
  function product(id){ return ensure().byProduct.get(id) || null; }
  function variant(id){ return ensure().byVariant.get(id) || null; }

  function variants(productId, filter){
    const s = ensure();
    const f = filter || {};
    const list = s.variantsByProduct.get(productId) || [];
    return list.filter(function(v){
      if (f.cores != null && v.cores !== f.cores) return false;
      if (f.section != null && v.cross_section_mm2 !== f.section) return false;
      if (f.shape && v.shape !== f.shape) return false;
      if (f.voltageKv != null && (!v.voltage || v.voltage.u_kv !== f.voltageKv)) return false;
      if (f.minOd != null) {
        const od = v.dimensions && v.dimensions.od_mm;
        if (od == null || od < f.minOd) return false;
      }
      if (f.maxOd != null) {
        const od = v.dimensions && v.dimensions.od_mm;
        if (od == null || od > f.maxOd) return false;
      }
      return true;
    });
  }

  function search(query, limit){
    const s = ensure();
    const words = tokens(query);
    if (!words.length) return [];
    const hits = [];
    s.products.forEach(function(p){
      const text = textFor(p);
      if (!words.every(function(word){ return text.indexOf(word) >= 0; })) return;
      const fam = s.byFamily.get(p.family_id);
      hits.push({product: p, family: fam, score: text.indexOf(words[0]) === 0 ? 0 : 1});
    });
    hits.sort(function(a, b){ return a.score - b.score || a.product.marking.localeCompare(b.product.marking, 'ru'); });
    return (limit ? hits.slice(0, limit) : hits).map(function(hit){
      return {product: hit.product, family: hit.family};
    });
  }

  /* ------------------------------------------------------------ арматура */

  function accessories(kind){
    const s = ensure();
    return (s.data.accessories || []).filter(function(item){
      return !kind || item.kind === kind;
    });
  }
  /* Подбор ввода по наружному диаметру кабеля: попадание в диапазон,
   * затем минимальный запас. Вводы без диапазона не предлагаются. */
  function matchGlands(odMm, filter){
    const f = filter || {};
    const list = accessories('gland').filter(function(g){
      if (g.cable_od_min_mm == null || g.cable_od_max_mm == null) return false;
      if (odMm == null) return true;
      if (odMm < g.cable_od_min_mm || odMm > g.cable_od_max_mm) return false;
      if (f.threadSystem && g.thread_system !== f.threadSystem) return false;
      if (f.armorType && g.armor_type !== f.armorType) return false;
      return true;
    });
    if (odMm == null) return list;
    return list.sort(function(a, b){
      return (a.cable_od_max_mm - a.cable_od_min_mm) - (b.cable_od_max_mm - b.cable_od_min_mm);
    });
  }
  /* Трубы: внутренний диаметр не меньше требуемого. */
  function matchConduits(minInnerMm){
    return accessories('conduit')
      .filter(function(c){ return minInnerMm == null || (c.inner_diameter_mm != null && c.inner_diameter_mm >= minInnerMm); })
      .sort(function(a, b){ return (a.inner_diameter_mm || 0) - (b.inner_diameter_mm || 0); });
  }

  /* --------------------------------------------------------- сопротивление */

  const DEFAULT_CLASS = {
    flexible: '5', sp_appliance: '5', pwr_welding: '5', sp_dragchain: '5',
    sp_robot: '5', sp_servo: '5', ctl_general: '2', ctl_screened: '2'
  };

  function resistance(input){
    const s = ensure();
    const opts = input || {};
    const prod = opts.productId ? product(opts.productId) : opts.product || null;
    const vari = opts.variantId ? variant(opts.variantId) : opts.variant || null;
    const material = opts.material || (prod && prod.construction && prod.construction.conductor_material) || null;
    const section = opts.section != null ? opts.section : (vari && vari.cross_section_mm2);
    let cls = opts.conductorClass || (prod && prod.construction && prod.construction.conductor_class) || null;
    let basis = 'declared_class';
    if (!cls && prod) {
      cls = DEFAULT_CLASS[prod.family_id] || '2';
      basis = 'assumed_class';
    }
    if (!s.reference || !material || section == null || !cls) {
      return {value: null, basis: basis, status: 'needs_source', reason: 'нет материала, сечения, класса жилы или справочной таблицы'};
    }
    const table = s.reference['class_' + cls] && s.reference['class_' + cls][material];
    if (!table) {
      return {value: null, basis: basis, status: 'needs_source', reason: 'в справочнике нет класса ' + cls + ' для ' + material};
    }
    const key = String(section);
    const value = table[key] != null ? table[key] : table[String(Number(section))];
    if (value == null) {
      return {value: null, basis: basis, status: 'needs_source', reason: 'сечения ' + section + ' мм² нет в справочнике'};
    }
    return {
      value: value,
      basis: basis,
      status: basis === 'assumed_class' ? 'provisional' : 'reference',
      verify: true,
      note: 'Максимальное сопротивление при 20 °C; сверить с редакцией стандарта и паспортом кабеля.'
    };
  }

  /* ------------------------------------------------------------- ссылки */

  function ampacityRefs(variantId){
    const s = ensure();
    const entry = (s.data.ampacity_refs || []).find(function(item){ return item.variant_id === variantId; });
    return entry ? entry.table_ids.slice() : [];
  }
  function ampacityTables(){
    const s = ensure();
    return (s.data.ampacity_tables || []).slice();
  }

  /* ---------------------------------------------------------- полнота */

  function completeness(productId){
    const s = ensure();
    const prod = product(productId);
    if (!prod) return null;
    const fam = s.byFamily.get(prod.family_id);
    if (!fam) return null;
    const list = s.variantsByProduct.get(productId) || [];
    const missing = [];
    let filled = 0;
    fam.required_attributes.forEach(function(dotted){
      const head = dotted.split('.')[0];
      let ok = false;
      if (head === 'product') ok = has(path(prod, dotted));
      else if (head === 'variant') ok = list.some(function(v){ return has(path(v, dotted)); });
      if (ok) filled += 1; else missing.push(dotted);
    });
    return {
      familyId: fam.family_id,
      required: fam.required_attributes.length,
      filled: filled,
      percent: fam.required_attributes.length ? Math.round(100 * filled / fam.required_attributes.length) : 100,
      missing: missing
    };
  }

  /* ------------------------------------------------------------ crosswalk */

  function crosswalk(code){
    const s = ensure();
    return s.byDesignation.get(normalize(code)) || null;
  }
  function placeholders(){
    return (ensure().data.placeholders || []).slice();
  }


  /* ------------------------------------------------------- расчётная модель */

  /* Электрические параметры типоразмера: посчитаны по геометрии и константам
   * материалов (model_params.json), а не взяты у изготовителя. */
  function electrical(variantId){
    const v = variant(variantId);
    if (!v) return null;
    if (!v.electrical) return {variantId: variantId, available: false, reason: 'нет сечения или тип кабеля не электрический'};
    const el = v.electrical;
    const model = el.model || {};
    return {
      variantId: variantId,
      available: true,
      r20: el.r20_ohm_km,
      rMax20: el.r_max_20_ohm_km,
      r90: el.r90_ohm_km,
      x: el.x_ohm_km,
      c: el.c_nf_km,
      l: el.l_mh_km,
      z0: el.z0_ohm,
      chargingCurrent: el.charging_current_a_km,
      method: model.method || null,
      confidence: model.confidence || null,
      tolerancePct: model.tolerance_pct == null ? null : model.tolerance_pct
    };
  }

  /* Радиус изгиба по правилу R = k·D. */
  function bendRadius(variantId){
    const v = variant(variantId);
    if (!v || !v.bend_radius) return null;
    return {
      variantId: variantId,
      staticMm: v.bend_radius.static_mm,
      dynamicMm: v.bend_radius.dynamic_mm,
      factorStatic: v.bend_radius.factor_static,
      factorDynamic: v.bend_radius.factor_dynamic,
      basis: v.bend_radius.basis || null,
      confidence: v.bend_radius.confidence || null
    };
  }

  /* Документация модели: формулы, коды допущений, результаты сверки. */
  function modelInfo(){
    return ensure().data.model || null;
  }

  const api = {
    load: load,
    loaded: loaded,
    info: info,
    families: families,
    family: family,
    products: products,
    product: product,
    variants: variants,
    variant: variant,
    search: search,
    accessories: accessories,
    matchGlands: matchGlands,
    matchConduits: matchConduits,
    resistance: resistance,
    electrical: electrical,
    bendRadius: bendRadius,
    modelInfo: modelInfo,
    ampacityRefs: ampacityRefs,
    ampacityTables: ampacityTables,
    completeness: completeness,
    crosswalk: crosswalk,
    placeholders: placeholders,
    normalize: normalize
  };
  return api;
});
