/* ElectroAssist — полный справочник трансформаторов как инструмент.
 *
 * Панель каталога по образцу кабельного: фильтры — поля инструмента,
 * таблица/карточки, окно «Показать всё», карточка «Подробнее», аналоги по
 * параметрам и передача параметров в трансформаторные расчёты.
 * Данные (transformer-catalog-data.js) догружаются лениво через lazyData.
 */
(function(root, factory){
  const core = (typeof module !== 'undefined' && typeof require === 'function') ? require('./core.js') : null;
  const registry = core ? core.T : (typeof T !== 'undefined' ? T : null);
  const api = factory(root, registry);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.EATransformerCatalogPanel = api;
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this), function(root, T){
  'use strict';

  const pickApi = (root && root.EACatalogPick) || (typeof require === 'function' ? (() => { try { return require('./catalog-pick.js'); } catch (_) { return null; } })() : null);
  const picker = pickApi ? pickApi.create('transformer_catalog', {
    visibleKeys: () => {
      const layer = readFilters().layer === 'reference' ? 'reference' : 'verified';
      const found = allDialog && allDialog.open ? allFound().slice(0, allState.limit) : filterItems(readFilters()).slice(0, PAGE);
      return found.map(item => pickKey(item, layer)).filter(Boolean);
    }
  }) : null;

  const LAYER_OPTIONS = [
    ['verified', 'Подтверждённые изделия'],
    ['reference', 'Справочные серии и модели (типовой шаблон)']
  ];
  const CATEGORY_OPTIONS = [
    ['', 'Все категории'],
    ['Силовые и распределительные трансформаторы', 'Силовые и распределительные трансформаторы'],
    ['Трансформаторы тока (CT)', 'Трансформаторы тока (CT)'],
    ['Трансформаторы напряжения (VT/PT)', 'Трансформаторы напряжения (VT/PT)'],
    ['Специальные трансформаторы', 'Специальные трансформаторы']
  ];
  const PREFILL = {
    trafo: {label: 'Токи/КЗ', fields: ['S', 'U1', 'U2', 'uk']},
    trafo_perf: {label: 'Потери', fields: ['S', 'uk']},
    transformer_parallel_compat: {label: 'Параллельно', fields: ['S1', 'S2', 'U1', 'U2', 'V1', 'V2', 'uk1', 'uk2']}
  };
  const PREFILL_ORDER = ['trafo', 'trafo_perf', 'transformer_parallel_compat'];

  const PARAM_LABELS = {
    power_kva: 'Мощность, кВА', hv_kv: 'Напряжение ВН, кВ', lv_kv: 'Напряжение НН, кВ',
    vector_group: 'Группа соединения', uk_percent: 'Напряжение КЗ uк, %',
    construction: 'Исполнение', cooling: 'Охлаждение', frequency_hz: 'Частота, Гц',
    standard: 'Стандарт', tap_changer: 'Переключатель ответвлений',
    no_load_loss_w: 'Потери холостого хода, Вт', load_loss_w: 'Потери КЗ, Вт',
    no_load_current_percent: 'Ток холостого хода, %', weight_kg: 'Масса, кг', ip_rating: 'Степень защиты IP',
    primary_current_a: 'Первичный ток, А', secondary_current_a: 'Вторичный ток, А',
    accuracy_class: 'Класс точности', burden_va: 'Нагрузка, ВА', rated_voltage_kv: 'Номинальное напряжение, кВ',
    execution: 'Исполнение', thermal_current_ka: 'Термическая стойкость, кА',
    dynamic_current_ka: 'Динамическая стойкость, кА', insulation_level_kv: 'Уровень изоляции, кВ',
    primary_voltage_kv: 'Первичное напряжение, кВ', secondary_voltage_v: 'Вторичное напряжение, В',
    vt_type: 'Тип ТН', connection: 'Схема соединения', subtype: 'Подтип',
    input_v: 'Входное напряжение, В', output_v: 'Выходное напряжение, В',
    insulation_class: 'Класс изоляции', duty_cycle: 'Режим работы',
    power_or_class: 'Мощность / класс', voltage_kv: 'Напряжение, кВ'
  };

  const num = value => {
    if (typeof value === 'number') return Number.isFinite(value) ? value : NaN;
    if (value === null || value === undefined) return NaN;
    const s = String(value).replace(',', '.').trim();
    if (!s) return NaN;
    const n = Number(s);
    return Number.isFinite(n) ? n : NaN;
  };
  const fmt = (value, digits) => {
    const x = num(value);
    if (!Number.isFinite(x)) return '—';
    return String(Number(x.toFixed(digits == null ? 2 : digits))).replace('.', ',');
  };
  const esc = value => String(value === null || value === undefined ? '' : value)
    .replace(/[&<>"]/g, ch => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[ch]));
  const norm = value => String(value === null || value === undefined ? '' : value)
    .toLocaleLowerCase('ru').replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();

  function engine(){
    if (typeof require === 'function') {
      try {
        const api = require('./transformer-catalog.js');
        if (api && !api.ready()) { try { require('./transformer-catalog-data.js'); } catch (_) {} }
        return api;
      } catch (_) { return null; }
    }
    return (root && root.EATransformerCatalog) || null;
  }
  function layerLabel(layer){ return layer === 'reference' ? 'Справочные серии и модели' : 'Подтверждённые изделия'; }

  /* ---------------- фильтры ---------------- */
  function readFiltersFromV(v){
    const o = v || {};
    return {
      layer: String(o.layer == null ? 'verified' : o.layer),
      query: String(o.query == null ? '' : o.query),
      cat: String(o.cat == null ? '' : o.cat),
      brand: String(o.brand == null ? '' : o.brand),
      series: String(o.series == null ? '' : o.series),
      powerMin: num(o.powerMin), powerMax: num(o.powerMax), volt: num(o.volt)
    };
  }
  function readFilters(){
    const read = key => {
      if (typeof document === 'undefined') return '';
      const field = document.querySelector('#panel [data-k="' + key + '"]');
      return field ? field.value : '';
    };
    return {
      layer: read('layer') || 'verified', query: read('query'), cat: read('cat'), brand: read('brand'), series: read('series'),
      powerMin: num(read('powerMin')), powerMax: num(read('powerMax')), volt: num(read('volt'))
    };
  }

  const baseCache = {api: null, verified: null, models: null, verifiedIndex: null};
  const hayCache = new WeakMap();
  function prepared(api){
    if (baseCache.api !== api || !baseCache.verified || !baseCache.models) {
      const verified = api.verifiedProducts().slice().sort((a, b) =>
        String(a.designation || '').localeCompare(String(b.designation || ''), 'ru')
        || String(a.brand || '').localeCompare(String(b.brand || ''), 'ru'));
      const models = api.models().slice().sort((a, b) =>
        String(a.brand || '').localeCompare(String(b.brand || ''), 'ru')
        || String(a.series || '').localeCompare(String(b.series || ''), 'ru')
        || String(a.model || '').localeCompare(String(b.model || ''), 'ru'));
      const verifiedIndex = new Map();
      verified.forEach((p, i) => verifiedIndex.set(p, i));
      baseCache.api = api; baseCache.verified = verified; baseCache.models = models; baseCache.verifiedIndex = verifiedIndex;
    }
    return baseCache;
  }
  function haystack(item, kind){
    let text = hayCache.get(item);
    if (text !== undefined) return text;
    const p = item.parameters || {};
    const parts = kind === 'verified'
      ? [item.designation, item.series, item.brand, item.manufacturer, item.standard, item.category, p.power_or_class, p.voltage_kv, item.source_key]
      : [item.model, item.series, item.brand, item.category, Object.keys(p).map(k => p[k]).join(' '), item.source_key];
    text = norm(parts.filter(x => x !== null && x !== undefined && x !== '').join(' '));
    hayCache.set(item, text);
    return text;
  }
  function powerOf(item, kind){
    if (kind === 'verified') return Number.isFinite(item.powerValue) ? item.powerValue : NaN;
    return num(item.parameters && item.parameters.power_kva);
  }
  function voltageValues(item, kind){
    if (kind === 'verified') return item.voltageValues || [];
    const p = item.parameters || {};
    return ['hv_kv', 'primary_voltage_kv', 'rated_voltage_kv'].map(k => num(p[k])).filter(Number.isFinite);
  }
  function matchFilters(item, kind, f){
    if (f.cat && item.category !== f.cat) return false;
    if (f.brand && norm(item.brand).indexOf(norm(f.brand)) < 0) return false;
    if (f.series && norm(item.series).indexOf(norm(f.series)) < 0) return false;
    if (f.query) {
      const hay = haystack(item, kind);
      const tokens = norm(f.query).split(' ').filter(Boolean);
      if (!tokens.every(token => hay.indexOf(token) >= 0)) return false;
    }
    if (f.powerMin > 0 || f.powerMax > 0) {
      const pw = powerOf(item, kind);
      if (!Number.isFinite(pw)) return false;
      if (f.powerMin > 0 && pw < f.powerMin - 1e-9) return false;
      if (f.powerMax > 0 && pw > f.powerMax + 1e-9) return false;
    }
    if (f.volt > 0) {
      const vals = voltageValues(item, kind);
      if (!vals.some(v => Math.abs(v - f.volt) <= Math.max(Math.abs(f.volt), 1) * 1e-6)) return false;
    }
    return true;
  }
  function filterItems(filters){
    const api = engine();
    if (!api || !api.ready || !api.ready()) return [];
    const f = filters || {};
    const layer = f.layer === 'reference' ? 'reference' : 'verified';
    const base = prepared(api);
    return (layer === 'verified' ? base.verified : base.models).filter(item => matchFilters(item, layer, f));
  }
  function itemByKey(kind, key){
    const api = engine();
    if (!api || !api.ready || !api.ready()) return null;
    const base = prepared(api);
    if (kind === 'verified') return base.verified[Number(key)] || null;
    return base.models[Number(key)] || null;
  }
  function keyOf(item, kind){
    const api = engine();
    if (!api || !api.ready || !api.ready()) return '';
    const base = prepared(api);
    if (kind === 'verified') return String(base.verifiedIndex.get(item) == null ? '' : base.verifiedIndex.get(item));
    return String(item.index);
  }
  function allModelText(item){
    const p = item.parameters || {};
    const parts = [];
    const add = (label, value, digits, unit) => {
      if (value === null || value === undefined || value === '') return;
      parts.push(label + ' ' + (typeof value === 'number' ? fmt(value, digits) : String(value)) + (unit ? ' ' + unit : ''));
    };
    const cat = String(item.category || '');
    if (cat === 'Силовые и распределительные трансформаторы') {
      add('P', p.power_kva, 3, 'кВА');
      if (p.hv_kv != null || p.lv_kv != null) parts.push(`${p.hv_kv != null ? fmt(p.hv_kv, 2) : '—'}/${p.lv_kv != null ? fmt(p.lv_kv, 3) : '—'} кВ`);
      add('гр.', p.vector_group); add('uк', p.uk_percent, 2, '%'); add('исп.', p.construction); add('охл.', p.cooling);
      add('f', p.frequency_hz, 0, 'Гц'); add('P₀', p.no_load_loss_w, 0, 'Вт'); add('Pк', p.load_loss_w, 0, 'Вт');
      add('i₀', p.no_load_current_percent, 2, '%'); add('РПН', p.tap_changer); add('стандарт', p.standard); add('IP', p.ip_rating);
    } else if (cat === 'Трансформаторы тока (CT)') {
      add('I₁', p.primary_current_a, 1, 'А'); add('I₂', p.secondary_current_a, 1, 'А');
      add('кл.', p.accuracy_class); add('S', p.burden_va, 1, 'ВА'); add('U', p.rated_voltage_kv, 2, 'кВ');
      add('исп.', p.execution); add('f', p.frequency_hz, 0, 'Гц'); add('стандарт', p.standard);
      add('Iтерм', p.thermal_current_ka, 2, 'кА'); add('Iдин', p.dynamic_current_ka, 2, 'кА');
      add('изол.', p.insulation_level_kv, 2, 'кВ'); add('IP', p.ip_rating);
    } else if (cat === 'Трансформаторы напряжения (VT/PT)') {
      add('U₁', p.primary_voltage_kv, 2, 'кВ'); add('U₂', p.secondary_voltage_v, 1, 'В');
      add('кл.', p.accuracy_class); add('S', p.burden_va, 1, 'ВА'); add('тип', p.vt_type);
      add('схема', p.connection); add('f', p.frequency_hz, 0, 'Гц'); add('стандарт', p.standard);
      add('изол.', p.insulation_level_kv, 2, 'кВ'); add('IP', p.ip_rating);
    } else {
      add('подтип', p.subtype); add('P', p.power_kva, 3, 'кВА');
      if (p.input_v != null || p.output_v != null) parts.push(`${p.input_v != null ? fmt(p.input_v, 0) : '—'} В → ${p.output_v != null ? fmt(p.output_v, 0) : '—'} В`);
      add('кл. изол.', p.insulation_class); add('IP', p.ip_rating); add('режим', p.duty_cycle);
      add('f', p.frequency_hz, 0, 'Гц'); add('охл.', p.cooling);
    }
    return parts.join(' · ') || '—';
  }
  function verifiedParams(item){
    const p = item.parameters || {};
    return [
      p.power_or_class != null && p.power_or_class !== '' ? 'Мощность / класс ' + p.power_or_class : '',
      p.voltage_kv != null && p.voltage_kv !== '' ? 'Напряжение ' + p.voltage_kv + ' кВ' : ''
    ].filter(Boolean).join(' · ');
  }

  /* ---------------- передача в расчёты ---------------- */
  function prefillFor(target, item, kind){
    if (!item || !PREFILL[target]) return null;
    if (String(item.category || '') !== 'Силовые и распределительные трансформаторы') return null;
    const out = {};
    const put = (key, value) => { const x = num(value); if (Number.isFinite(x) && x > 0) out[key] = x; };
    if (kind === 'verified') {
      const S = item.powerValue, U = (item.voltageValues || [])[0];
      if (!(S > 0) || target === 'trafo_perf') return null;
      if (target === 'trafo') {
        out.S = S;
        if (U > 0) out.U1 = U;
        return out;
      }
      if (target === 'transformer_parallel_compat') {
        out.S1 = S; out.S2 = S;
        if (U > 0) { out.U1 = U * 1000; out.U2 = U * 1000; }
        return out;
      }
      return null;
    }
    const p = item.parameters || {};
    const S = num(p.power_kva), U1 = num(p.hv_kv), U2 = num(p.lv_kv), uk = num(p.uk_percent);
    if (!(S > 0)) return null;
    if (target === 'trafo') {
      out.S = S; put('U1', U1); put('U2', U2); put('uk', uk);
      return out;
    }
    if (target === 'trafo_perf') {
      out.S = S; put('uk', uk);
      return out;
    }
    if (target === 'transformer_parallel_compat') {
      out.S1 = S; out.S2 = S;
      if (U1 > 0) { out.U1 = U1 * 1000; out.U2 = U1 * 1000; }
      if (U2 > 0) { out.V1 = U2 * 1000; out.V2 = U2 * 1000; }
      if (uk > 0) { out.uk1 = uk; out.uk2 = uk; }
      return out;
    }
    return null;
  }

  /* ---------------- таблица и карточки ---------------- */
  const PAGE = 200;
  const ALL_LIMIT = 200;
  const allState = {search: '', limit: ALL_LIMIT, scroll: 0};
  let allDialog = null;
  let detailDialog = null;
  let mounted = false;
  let layout = 'auto';
  let listening = false;

  function heads(kind){
    return kind === 'verified'
      ? [{label: 'Обозначение', width: '14%'}, {label: 'Бренд / изготовитель', width: '15%'}, {label: 'Серия', width: '7%'}, {label: 'Категория', width: '15%'},
         {label: 'Мощность / класс', width: '8%', num: true}, {label: 'Напряжение, кВ', width: '8%'}, {label: 'Статус', width: '9%'}, {label: 'Действия', width: '18%'}, {label: 'В отчёт', width: '6%', pick: true}]
      : [{label: 'Обозначение', width: '14%'}, {label: 'Бренд', width: '10%'}, {label: 'Серия', width: '7%'}, {label: 'Категория', width: '13%'},
         {label: 'Параметры (типовой ориентир)', width: '29%'}, {label: 'Статус', width: '10%'}, {label: 'Действия', width: '11%'}, {label: 'В отчёт', width: '6%', pick: true}];
  }
  function pickKey(item, kind){
    const key = keyOf(item, kind);
    return key === '' ? '' : kind + ':' + key;
  }
  function actionsHtml(item, kind){
    const key = keyOf(item, kind);
    const buttons = [];
    for (const target of PREFILL_ORDER) {
      if (prefillFor(target, item, kind)) {
        const label = PREFILL[target].label;
        buttons.push(`<button type="button" data-tr-open="${target}" data-tr-kind="${kind}" data-tr-key="${esc(key)}" title="Подставить параметры в расчёт (${esc(label)})">${esc(label)}</button>`);
      }
    }
    buttons.push(`<button type="button" data-tr-detail="1" data-tr-kind="${kind}" data-tr-key="${esc(key)}">Подробнее</button>`);
    buttons.push(`<button type="button" data-tr-analog="1" data-tr-kind="${kind}" data-tr-key="${esc(key)}">Аналоги</button>`);
    return `<span class="tr-actions">${buttons.join('')}</span>`;
  }
  function rowHtml(item, kind, api){
    const status = api && api.statusLabel ? api.statusLabel(item.status) : item.status;
    const key = picker ? picker.remember(pickKey(item, kind), {item, kind}) : '';
    const pick = picker ? `<td class="catalog-pick-cell">${picker.input(key)}</td>` : '';
    if (kind === 'verified') {
      const brand = item.manufacturer || item.brand || '—';
      return `<tr><td><b>${esc(item.designation || '')}</b></td>`
        + `<td>${esc(brand)}${item.standard ? '<br><small>' + esc(item.standard) + '</small>' : ''}</td>`
        + `<td>${esc(item.series || '')}</td><td>${esc(item.category || '')}</td>`
        + `<td class="tr-num">${esc(item.parameters && item.parameters.power_or_class != null ? item.parameters.power_or_class : '—')}</td>`
        + `<td>${esc(item.parameters && item.parameters.voltage_kv ? item.parameters.voltage_kv : '—')}</td>`
        + `<td>${esc(status)}</td><td>${actionsHtml(item, kind)}</td>${pick}</tr>`;
    }
    return `<tr><td><b>${esc(item.model || '')}</b></td><td>${esc(item.brand || '')}</td>`
      + `<td>${esc(item.series || '')}</td><td>${esc(item.category || '')}</td>`
      + `<td>${esc(allModelText(item))}</td>`
      + `<td>${esc(status)}<br><small>${esc(item.parameter_origin || '')}</small></td>`
      + `<td>${actionsHtml(item, kind)}</td>${pick}</tr>`;
  }
  function tableHtml(rows, kind){
    const api = engine();
    const cols = heads(kind);
    const colgroup = '<colgroup>' + cols.map(c => `<col style="width:${c.width}">`).join('') + '</colgroup>';
    const head = cols.map(c => {
      const cls = [c.num ? 'tr-num' : '', c.pick ? 'catalog-pick-head' : ''].filter(Boolean).join(' ');
      return `<th${cls ? ` class="${cls}"` : ''}${c.pick ? ' title="Включить строку в журнал и печать"' : ''}>${esc(c.label)}</th>`;
    }).join('');
    return '<table><colgroup>' + colgroup.replace(/<\/?colgroup>/g, '') + '</colgroup>'
      + `<thead><tr>${head}</tr></thead><tbody>${rows.map(r => rowHtml(r, kind, api)).join('')}</tbody></table>`;
  }
  function cardHtml(item, kind, api){
    const status = api && api.statusLabel ? api.statusLabel(item.status) : item.status;
    const pairs = kind === 'verified'
      ? [['Бренд', item.manufacturer || item.brand || '—'], ['Серия', item.series || '—'], ['Категория', item.category || '—'],
         ['Мощность / класс', item.parameters && item.parameters.power_or_class != null ? item.parameters.power_or_class : '—'],
         ['Напряжение, кВ', item.parameters && item.parameters.voltage_kv ? item.parameters.voltage_kv : '—'],
         ['Стандарт', item.standard || '—'], ['Статус', status]]
      : [['Бренд', item.brand || '—'], ['Серия', item.series || '—'], ['Категория', item.category || '—'], ['Статус', status],
         ['Параметры', allModelText(item)]];
    const body = pairs.map(([label, value]) => `<div class="tr-card-pair"><span>${esc(label)}</span><b>${esc(String(value))}</b></div>`).join('');
    const key = picker ? picker.remember(pickKey(item, kind), {item, kind}) : '';
    const pick = picker ? picker.label(key) : '';
    return `<article class="tr-card"><header><b>${esc(kind === 'verified' ? item.designation : item.model)}</b><span>${esc(kind === 'verified' ? item.category : item.parameter_origin || '')}</span></header>`
      + `<div class="tr-card-grid">${body}</div><div class="tr-actions">${pick}${actionsHtml(item, kind)}</div></article>`;
  }
  function autoCards(){
    if (typeof document !== 'undefined') {
      const host = document.getElementById('transformerCatalogTable');
      if (host && host.clientWidth > 0) return host.clientWidth < 640;
    }
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(max-width: 760px)').matches;
  }
  function useCards(){
    if (layout === 'cards') return true;
    if (layout === 'table') return false;
    return autoCards();
  }
  function readFiltersSafe(){ return readFilters(); }
  function introHtml(filters, found){
    const layer = filters.layer === 'reference' ? 'reference' : 'verified';
    const parts = [];
    if (layer === 'verified') parts.push('Подтверждённые изделия из каталогов: 385 записей, статус «подтверждено»');
    else parts.push('Справочный реестр: 17 140 моделей в 617 сериях 98 брендов; обозначения по шаблону серии, параметры типовые (требуют проверки)');
    parts.push('Найдено: ' + found.length);
    return `<p class="th">${esc(parts.join('. '))}. Фильтры задаются полями выше. Кнопки «Токи/КЗ», «Потери», «Параллельно» передают параметры в расчёт (для шаблонных моделей — типовые). ` + (found.length > PAGE ? `Показаны первые ${PAGE}` : 'Показаны все') + '.</p>';
  }
  function renderTable(){
    if (typeof document === 'undefined' || !mounted) return;
    const host = document.getElementById('transformerCatalogTable');
    if (!host) return;
    const api = engine();
    if (!api || !api.ready || !api.ready()) {
      host.innerHTML = '<p class="th">Данные справочника трансформаторов ещё не загружены. Откройте инструмент заново.</p>';
      return;
    }
    const filters = readFiltersSafe();
    const layer = filters.layer === 'reference' ? 'reference' : 'verified';
    const found = filterItems(filters);
    if (!found.length) {
      host.innerHTML = introHtml(filters, found) + '<p class="th">Ничего не найдено. Измените слой каталога или фильтры.</p>';
      return;
    }
    const pickTools = picker ? `<span class="catalog-pick-summary" data-catalog-pick-count="transformer_catalog">Выбрано: ${picker.size()}</span>`
      + '<button type="button" data-catalog-pick-all="transformer_catalog">Выбрать видимые</button>'
      + '<button type="button" data-catalog-pick-clear="transformer_catalog">Снять выбор</button>' : '';
    const toggle = `<p class="tr-layout">${pickTools}<button type="button" data-tr-layout="${useCards() ? 'table' : 'cards'}">${useCards() ? 'Показать таблицей' : 'Показать карточками'}</button>`
      + '<button type="button" data-tr-all>Показать всё</button></p>';
    const slice = found.slice(0, PAGE);
    const body = useCards()
      ? `<div class="tr-cards">${slice.map(item => cardHtml(item, layer, api)).join('')}</div>`
      : `<div class="tr-scroll">${tableHtml(slice, layer)}</div>`;
    host.innerHTML = introHtml(filters, found) + toggle + body;
    if (picker) picker.sync();
  }

  /* ---------------- «Показать всё» ---------------- */
  function allFound(){
    const base = filterItems(readFiltersSafe());
    const q = norm(allState.search);
    if (!q) return base;
    const tokens = q.split(' ').filter(Boolean);
    return base.filter(item => {
      const layer = readFiltersSafe().layer === 'reference' ? 'reference' : 'verified';
      const hay = haystack(item, layer);
      return tokens.every(token => hay.indexOf(token) >= 0);
    });
  }
  function paintAll(){
    if (!allDialog) return;
    const filters = readFiltersSafe();
    const layer = filters.layer === 'reference' ? 'reference' : 'verified';
    const api = engine();
    const found = allFound();
    const body = allDialog.querySelector('#trAllBody');
    const foot = allDialog.querySelector('#trAllFoot');
    const count = allDialog.querySelector('#trAllCount');
    const more = allDialog.querySelector('[data-tr-more]');
    if (body) {
      body.innerHTML = found.length
        ? `<div class="tr-scroll">${tableHtml(found.slice(0, allState.limit), layer)}</div>`
        : '<p class="th">По этому запросу ничего не найдено. Измените поиск или фильтры в панели.</p>';
    }
    if (picker) picker.sync();
    if (foot) foot.textContent = found.length ? `Показаны ${Math.min(allState.limit, found.length)} из ${found.length}` : '';
    if (count) count.textContent = `${layerLabel(layer)} · найдено: ${found.length} · фильтры из панели и поиск в окне`;
    if (more) more.hidden = found.length <= allState.limit;
  }
  function ensureAllDialog(){
    if (allDialog || typeof document === 'undefined') return allDialog;
    allDialog = document.createElement('dialog');
    allDialog.id = 'trAllDialog';
    allDialog.className = 'tr-dialog';
    allDialog.innerHTML = '<div class="tr-dialog-shell">'
      + '<div class="tr-dialog-head"><div class="tr-dialog-title"><h2>Справочник трансформаторов</h2><p id="trAllCount"></p></div>'
      + '<button type="button" class="tr-dialog-close" data-tr-close-all aria-label="Закрыть окно">✕</button></div>'
      + '<div class="tr-dialog-search"><input type="search" id="trAllSearch" placeholder="Поиск по обозначению, бренду, серии, параметрам…" autocomplete="off" aria-label="Поиск по каталогу"></div>'
      + '<div class="transformer-catalog tr-dialog-body" id="trAllBody"></div>'
      + '<div class="tr-dialog-foot"><span id="trAllFoot"></span><span class="catalog-pick-summary" data-catalog-pick-count="transformer_catalog"></span><button type="button" data-tr-more>Показать ещё</button></div>'
      + '</div>';
    document.body.appendChild(allDialog);
    allDialog.addEventListener('click', event => { if (event.target === allDialog) allDialog.close(); });
    const search = allDialog.querySelector('#trAllSearch');
    if (search) search.addEventListener('input', event => {
      allState.search = event.target.value;
      allState.limit = ALL_LIMIT;
      const body = allDialog.querySelector('#trAllBody');
      if (body) body.scrollTop = 0;
      paintAll();
    });
    return allDialog;
  }
  function openAll(){
    if (typeof document === 'undefined') return;
    ensureStyle();
    const dlg = ensureAllDialog();
    if (!dlg) return;
    const search = dlg.querySelector('#trAllSearch');
    if (search) search.value = allState.search;
    paintAll();
    if (!dlg.open) dlg.showModal();
    const body = dlg.querySelector('#trAllBody');
    if (body) body.scrollTop = allState.scroll || 0;
  }
  function ensureDetailDialog(){
    if (detailDialog || typeof document === 'undefined') return detailDialog;
    detailDialog = document.createElement('dialog');
    detailDialog.id = 'trDetailDialog';
    detailDialog.className = 'tr-dialog tr-detail-dialog';
    detailDialog.innerHTML = '<div class="tr-dialog-shell">'
      + '<div class="tr-dialog-head"><div class="tr-dialog-title"><h2 id="trDetailTitle"></h2><p id="trDetailSub"></p></div>'
      + '<button type="button" class="tr-dialog-close" data-tr-close-detail aria-label="Закрыть окно">✕</button></div>'
      + '<div class="transformer-catalog tr-dialog-body" id="trDetailBody"></div>'
      + '</div>';
    document.body.appendChild(detailDialog);
    detailDialog.addEventListener('click', event => { if (event.target === detailDialog) detailDialog.close(); });
    return detailDialog;
  }
  function openDetail(title, sub, html){
    if (typeof document === 'undefined') return;
    ensureStyle();
    const dlg = ensureDetailDialog();
    if (!dlg) return;
    dlg.querySelector('#trDetailTitle').textContent = title;
    dlg.querySelector('#trDetailSub').textContent = sub || '';
    dlg.querySelector('#trDetailBody').innerHTML = html;
    if (!dlg.open) dlg.showModal();
  }
  function sourceNote(api, item, kind){
    if (kind === 'verified') {
      const src = (api.sources() || []).find(s => s.source_key === item.source_key);
      const parts = [];
      if (src && src.title) parts.push('Документ: ' + src.title);
      if (src && src.publisher) parts.push('Издатель: ' + src.publisher);
      if (src && src.source_type) parts.push('Тип: ' + src.source_type);
      if (src && src.checked_date) parts.push('Дата проверки: ' + src.checked_date);
      if (src && src.note) parts.push(src.note);
      return parts.join(' · ') || ('source_key: ' + (item.source_key || '—'));
    }
    return 'source_key: ' + (item.source_key || '—') + ' · параметры: ' + (item.parameter_origin || 'catalog_template_typical')
      + ' · обозначение: ' + (item.designation_source || 'series_naming_template');
  }
  function detailHtml(api, item, kind){
    const status = api.statusLabel ? api.statusLabel(item.status) : item.status;
    const rows = [];
    if (kind === 'verified') {
      rows.push(['Обозначение', item.designation], ['Бренд / изготовитель', item.manufacturer || item.brand], ['Серия', item.series],
        ['Категория', item.category], ['Статус', status]);
      if (item.standard) rows.push(['Стандарт', item.standard]);
      const p = item.parameters || {};
      rows.push(['Мощность / класс', p.power_or_class != null ? p.power_or_class : '—']);
      rows.push(['Напряжение, кВ', p.voltage_kv ? p.voltage_kv : '—']);
    } else {
      rows.push(['Обозначение', item.model], ['Бренд', item.brand], ['Серия', item.series], ['Категория', item.category],
        ['Статус', status], ['Происхождение параметров', item.parameter_origin || 'catalog_template_typical'],
        ['Источник обозначения', item.designation_source || 'series_naming_template']);
      const p = item.parameters || {};
      Object.keys(p).forEach(key => {
        if (p[key] === null || p[key] === undefined || p[key] === '') return;
        rows.push([PARAM_LABELS[key] || key, typeof p[key] === 'number' ? fmt(p[key], 4) : String(p[key])]);
      });
    }
    const body = rows.map(([label, value]) => `<tr><td>${esc(label)}</td><td>${esc(value == null || value === '' ? '—' : value)}</td></tr>`).join('');
    const note = kind === 'verified'
      ? (item.note || 'Запись перенесена из каталожного документа; полные паспортные данные сверяйте с актуальной редакцией документа производителя.')
      : 'Типовой шаблон серии: обозначение и параметры требуют проверки по каталогу изготовителя и не являются паспортными данными.';
    return `<p class="th">${esc(sourceNote(api, item, kind))}</p>`
      + `<div class="tr-detail-table"><table><colgroup><col style="width:34%"><col style="width:66%"></colgroup><tbody>${body}</tbody></table></div>`
      + `<p class="th">${esc(note)}</p>`;
  }
  function showDetail(kind, key){
    const api = engine();
    const item = itemByKey(kind, key);
    if (!api || !item) return;
    closeDialogs();
    openDetail(kind === 'verified' ? item.designation : item.model,
      (item.manufacturer || item.brand || '') + ' · ' + (item.series || '') + ' · ' + (item.category || ''),
      detailHtml(api, item, kind));
  }
  function showAnalogues(kind, key){
    const api = engine();
    const item = itemByKey(kind, key);
    if (!api || !item) return;
    const res = api.analogues(item.designation || item.model, {item: item, limit: 50});
    const rows = (res.items || []).map(x => {
      const it = x.item || {};
      if (x.kind === 'verified') {
        const src = (api.sources() || []).find(s => s.source_key === it.source_key);
        return `<tr><td><b>${esc(it.designation || '')}</b></td><td>${esc(it.manufacturer || it.brand || '')}</td><td>${esc(it.series || '')}</td>`
          + `<td>${esc(it.category || '')}</td><td>${esc(verifiedParams(it) || '—')}</td><td class="tr-num">${fmt(x.similarity * 100, 0)}%</td>`
          + `<td>${esc(api.statusLabel(it.status))}${src && src.title ? '<br><small>' + esc(src.title) + '</small>' : ''}</td></tr>`;
      }
      return `<tr><td><b>${esc(it.model || '')}</b></td><td>${esc(it.brand || '')}</td><td>${esc(it.series || '')}</td>`
        + `<td>${esc(it.category || '')}</td><td>${esc(allModelText(it))}</td><td class="tr-num">${fmt(x.similarity * 100, 0)}%</td>`
        + `<td>${esc(api.statusLabel(it.status))}</td></tr>`;
    }).join('');
    const head = '<tr><th>Обозначение</th><th>Бренд</th><th>Серия</th><th>Категория</th><th>Параметры</th><th class="tr-num">Близость</th><th>Статус</th></tr>';
    const html = (res.ok
      ? `<p class="th">Похожие по параметрам записи для «${esc(item.designation || item.model)}» (${esc(item.brand || '')}). ${esc(res.note || '')} Показано ${Math.min(50, res.total)} из ${res.total}.</p>`
        + `<div class="tr-detail-table"><table><colgroup><col style="width:13%"><col style="width:12%"><col style="width:8%"><col style="width:14%"><col style="width:29%"><col style="width:8%"><col style="width:16%"></colgroup><thead>${head}</thead><tbody>${rows}</tbody></table></div>`
      : `<p class="th">${esc(res.error || 'Аналоги не найдены')}</p>`);
    closeDialogs();
    openDetail('Аналоги', (item.designation || item.model) + ' · ' + (item.brand || ''), html);
  }
  function closeDialogs(){
    if (allDialog && allDialog.open) {
      const body = allDialog.querySelector('#trAllBody');
      allState.scroll = body ? body.scrollTop : 0;
      allDialog.close();
    }
    if (detailDialog && detailDialog.open) detailDialog.close();
  }

  /* ---------------- стили ---------------- */
  const STYLE_ID = 'transformerCatalogStyle';
  function ensureStyle(){
    if (typeof document === 'undefined' || !document.head) return;
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = '.transformer-catalog{margin-top:14px;border:1px solid var(--bd);border-radius:10px;padding:12px}'
      + '.transformer-catalog h3{margin:0 0 6px;font-size:15px}'
      + '.transformer-catalog .tr-scroll{max-height:520px;overflow:auto;margin-top:8px;border:1px solid var(--bd);border-radius:9px}'
      + '.transformer-catalog table{width:100%;border-collapse:collapse;font-size:12px;table-layout:fixed;background:var(--sf,#fff)}'
      + '.transformer-catalog th,.transformer-catalog td{border-bottom:1px solid var(--bd);padding:4px 6px;text-align:left;vertical-align:top;overflow-wrap:anywhere}'
      + '.transformer-catalog th{position:sticky;top:0;z-index:2;background:var(--bg,#fff);font-weight:600;color:var(--mu)}'
      + '.transformer-catalog td.tr-num,.transformer-catalog th.tr-num{text-align:right;white-space:nowrap}'
      + '.transformer-catalog tbody tr:last-child td{border-bottom:0}'
      + '.transformer-catalog .tr-actions{display:flex;gap:3px;flex-wrap:wrap}'
      + '.transformer-catalog .tr-actions button{font-size:10.5px;line-height:1.35;padding:1px 5px;border-radius:6px;white-space:nowrap}'
      + '.transformer-catalog .tr-layout{display:flex;gap:6px;justify-content:flex-end;margin:6px 0 0}'
      + '.transformer-catalog .tr-layout button{font-size:11px;padding:2px 8px}'
      + '.transformer-catalog .tr-cards{display:grid;gap:8px;margin-top:8px}'
      + '.transformer-catalog .tr-card{border:1px solid var(--bd);border-radius:9px;padding:8px 10px}'
      + '.transformer-catalog .tr-card header{display:flex;gap:8px;align-items:baseline;justify-content:space-between;margin-bottom:6px}'
      + '.transformer-catalog .tr-card header b{font-size:13px}'
      + '.transformer-catalog .tr-card header span{color:var(--mu);font-size:11px;text-align:right}'
      + '.transformer-catalog .tr-card-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:3px 12px}'
      + '.transformer-catalog .tr-card-pair{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.25fr);gap:6px;align-items:start;font-size:11.5px;line-height:1.45}'
      + '.transformer-catalog .tr-card-pair span{color:var(--mu);min-width:0;overflow-wrap:anywhere}'
      + '.transformer-catalog .tr-card-pair b{font-weight:600;text-align:right;min-width:0;white-space:normal;overflow-wrap:anywhere}'
      + '.transformer-catalog .tr-card .tr-actions{margin-top:6px}'
      + '.transformer-catalog .tr-detail-table{margin-top:8px;border:1px solid var(--bd);border-radius:9px;overflow:auto}'
      + '.transformer-catalog .tr-detail-table table{table-layout:fixed}'
      + '.transformer-catalog .tr-detail-table td:first-child{color:var(--mu)}'
      + '.tr-dialog{width:min(1180px,97vw);height:min(88vh,900px);max-width:97vw;max-height:90vh;padding:0;border:1px solid var(--bd);border-radius:15px;background:var(--bg);color:var(--tx);box-shadow:0 24px 90px #0006;overflow:hidden;box-sizing:border-box}'
      + '.tr-dialog::backdrop{background:#101827bb;backdrop-filter:blur(3px)}'
      + '.tr-dialog-shell{display:grid;grid-template-rows:auto auto minmax(0,1fr) auto;height:100%;min-height:0;background:var(--bg)}'
      + '.tr-detail-dialog .tr-dialog-shell{grid-template-rows:auto minmax(0,1fr)}'
      + '.tr-dialog-head{display:flex;align-items:center;gap:12px;padding:14px 18px;border-bottom:1px solid var(--bd);background:var(--sf)}'
      + '.tr-dialog-title{min-width:0;flex:1 1 auto}.tr-dialog-title h2{margin:0;font-size:19px;line-height:1.25}'
      + '.tr-dialog-title p{margin:3px 0 0;color:var(--mu);font-size:12px}'
      + '.tr-dialog-close{flex:0 0 auto;min-width:38px;min-height:38px;padding:4px 10px;border:1px solid var(--bd);border-radius:10px;background:var(--sf);color:var(--tx);font-size:16px;line-height:1;cursor:pointer}'
      + '.tr-dialog-search{display:flex;gap:8px;padding:10px 14px;border-bottom:1px solid var(--bd);background:var(--sf)}'
      + '.tr-dialog-search input{width:100%;min-width:0;padding:10px 12px;border:1px solid var(--bd);border-radius:9px;background:var(--bg);color:var(--tx);font:inherit;font-size:14px}'
      + '.tr-dialog .tr-dialog-body{min-height:0;overflow:auto;margin:0;border:0;border-radius:0;padding:14px clamp(12px,2vw,20px) 20px;background:var(--bg)}'
      + '.tr-dialog .transformer-catalog{margin:0;border:0;border-radius:0;padding:0}'
      + '.tr-dialog .transformer-catalog table{font-size:13px}'
      + '.tr-dialog .transformer-catalog th,.tr-dialog .transformer-catalog td{padding:8px 10px;vertical-align:top;border-bottom:1px solid var(--bd)}'
      + '.tr-dialog .transformer-catalog th{background:var(--bg);color:var(--mu);font-weight:600}'
      + '.tr-dialog .transformer-catalog .tr-actions{gap:4px}'
      + '.tr-dialog .transformer-catalog .tr-actions button{font-size:11.5px;line-height:1.35;padding:3px 8px;border-radius:7px}'
      + '.tr-dialog-foot{display:flex;gap:10px;align-items:center;justify-content:space-between;padding:10px 16px;border-top:1px solid var(--bd);background:var(--sf);font-size:12px;color:var(--mu)}'
      + '.tr-dialog-foot button{font-size:12px;padding:7px 12px;border-radius:8px}'
      + '@media(max-width:700px){'
      + '.tr-dialog{width:100vw;max-width:100vw;height:100dvh;max-height:100dvh;border-radius:0;border:0;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px);overflow-x:hidden}'
      + '.tr-dialog-head{padding:10px 12px;gap:8px}.tr-dialog-title h2{font-size:17px}.tr-dialog-title p{font-size:11px}'
      + '.tr-dialog-search{padding:8px 10px}.tr-dialog-search input{padding:9px 10px;font-size:16px}'
      + '.tr-dialog .tr-dialog-body{padding:10px 10px 16px;overflow-x:hidden}'
      + '.transformer-catalog{min-width:0;max-width:100%}'
      + '.transformer-catalog .tr-layout{display:flex;gap:6px;flex-wrap:wrap;justify-content:stretch}'
      + '.transformer-catalog .tr-layout button{flex:1 1 130px;padding:8px 8px;font-size:12px;white-space:nowrap}'
      + '.transformer-catalog .tr-cards{gap:10px;min-width:0}'
      + '.transformer-catalog .tr-card{padding:9px 10px;min-width:0;overflow-wrap:anywhere}'
      + '.transformer-catalog .tr-card header{flex-wrap:wrap;gap:4px 8px}'
      + '.transformer-catalog .tr-card header b{font-size:14px;overflow-wrap:anywhere}'
      + '.transformer-catalog .tr-card-grid{grid-template-columns:minmax(0,1fr);gap:2px;min-width:0}'
      + '.transformer-catalog .tr-card-pair{grid-template-columns:minmax(0,1fr) minmax(0,1.05fr);gap:8px;font-size:12px;line-height:1.45;padding:2px 0;border-bottom:1px dashed color-mix(in srgb,var(--bd) 70%,transparent)}'
      + '.transformer-catalog .tr-card-pair:last-child{border-bottom:0}'
      + '.transformer-catalog .tr-card .tr-actions{gap:5px;margin-top:8px}'
      + '.transformer-catalog .tr-card .tr-actions button{font-size:11.5px;padding:5px 8px;border-radius:7px}'
      + '.transformer-catalog .tr-scroll{max-width:100%;overflow-x:auto;-webkit-overflow-scrolling:touch}'
      + '.transformer-catalog table{min-width:880px;table-layout:fixed}'
      + '.transformer-catalog .tr-detail-table{max-width:100%;overflow-x:auto}'
      + '.transformer-catalog .tr-detail-table table{min-width:620px}'
      + '.tr-dialog .transformer-catalog th,.tr-dialog .transformer-catalog td{padding:6px 7px;font-size:12px}'
      + '.tr-dialog-foot{padding:8px 12px;flex-wrap:wrap}'
      + '}';
    document.head.appendChild(style);
  }

  /* ---------------- панель и события ---------------- */
  function panelHtml(){
    return '<section class="transformer-catalog" id="transformerCatalogPanel">'
      + '<h3>Справочник трансформаторов</h3>'
      + '<p class="th">Полный каталог: подтверждённые изделия из PDF-каталогов и справочные серии/модели с типовыми параметрами. Фильтры задаются полями выше; «Показать всё» открывает полный список с поиском. Кнопки в строке показывают подробности, аналоги по параметрам и передают параметры в трансформаторные расчёты.</p>'
      + '<div id="transformerCatalogTable"></div>'
      + '</section>';
  }
  function mount(tool){
    if (typeof document === 'undefined') return;
    if (!tool || tool.id !== TOOL.id) { mounted = false; if (picker) picker.clear(); return; }
    ensureStyle();
    bindEvents();
    mounted = true;
    const results = document.querySelector('#res');
    if (!results) return;
    const old = document.getElementById('transformerCatalogPanel');
    if (old) old.remove();
    results.insertAdjacentHTML('afterend', panelHtml());
    renderTable();
  }
  function bindEvents(){
    if (listening || typeof document === 'undefined' || !document.addEventListener) return;
    listening = true;
    const selector = '#panel [data-k="layer"],#panel [data-k="query"],#panel [data-k="cat"],#panel [data-k="brand"],#panel [data-k="series"],#panel [data-k="powerMin"],#panel [data-k="powerMax"],#panel [data-k="volt"]';
    const refresh = () => {
      renderTable();
      if (allDialog && allDialog.open) {
        allState.limit = ALL_LIMIT;
        paintAll();
      }
    };
    document.addEventListener('input', event => {
      const target = event.target;
      if (!target || !target.matches || !target.matches(selector) || !mounted) return;
      refresh();
    });
    document.addEventListener('change', event => {
      const target = event.target;
      if (!target || !target.matches || !target.matches(selector) || !mounted) return;
      refresh();
    });
    document.addEventListener('click', event => {
      const target = event.target;
      if (!target || !target.closest || !mounted) return;
      if (target.closest('[data-tr-close-all]')) {
        event.preventDefault();
        if (allDialog) allDialog.close();
        return;
      }
      if (target.closest('[data-tr-close-detail]')) {
        event.preventDefault();
        if (detailDialog) detailDialog.close();
        return;
      }
      if (target.closest('[data-tr-more]')) {
        event.preventDefault();
        allState.limit += ALL_LIMIT;
        paintAll();
        return;
      }
      if (target.closest('[data-tr-all]')) {
        event.preventDefault();
        openAll();
        return;
      }
      const layoutButton = target.closest('[data-tr-layout]');
      if (layoutButton) {
        event.preventDefault();
        layout = layoutButton.getAttribute('data-tr-layout') === 'cards' ? 'cards' : 'table';
        renderTable();
        return;
      }
      const detailButton = target.closest('[data-tr-detail]');
      if (detailButton) {
        event.preventDefault();
        showDetail(detailButton.getAttribute('data-tr-kind'), detailButton.getAttribute('data-tr-key'));
        return;
      }
      const analogButton = target.closest('[data-tr-analog]');
      if (analogButton) {
        event.preventDefault();
        showAnalogues(analogButton.getAttribute('data-tr-kind'), analogButton.getAttribute('data-tr-key'));
        return;
      }
      const openButton = target.closest('[data-tr-open]');
      if (openButton) {
        event.preventDefault();
        const kind = openButton.getAttribute('data-tr-kind');
        const item = itemByKey(kind, openButton.getAttribute('data-tr-key'));
        const targetId = openButton.getAttribute('data-tr-open');
        const prefill = prefillFor(targetId, item, kind);
        if (!prefill) return;
        closeDialogs();
        if (typeof window !== 'undefined' && typeof window.openTool === 'function') window.openTool(targetId, prefill);
      }
    });
    if (typeof window !== 'undefined' && window.addEventListener) {
      let pending = 0;
      window.addEventListener('resize', () => {
        if (layout !== 'auto' || !mounted) return;
        clearTimeout(pending);
        pending = setTimeout(renderTable, 150);
      });
    }
  }

  /* ---------------- сводка инструмента ---------------- */
  function summary(v){
    try {
      const f = readFiltersFromV(v);
      if (f.layer !== 'verified' && f.layer !== 'reference') return [['Ошибка ввода', 'Выберите слой каталога из списка', '', 'bad']];
      if (f.powerMin > 0 && f.powerMax > 0 && f.powerMin > f.powerMax) return [['Ошибка ввода', 'Нижняя граница мощности больше верхней', '', 'bad']];
      const api = engine();
      if (!api || !api.ready || !api.ready()) return [['Справочник трансформаторов', 'Данные каталога ещё не загружены. Откройте инструмент заново.', '', 'warn']];
      const found = filterItems(f);
      const rows = [['Слой каталога', layerLabel(f.layer), ''], ['Найдено', found.length, 'записей']];
      if (f.layer === 'reference') rows.push(['Справочные модели', api.info().models + ' моделей в ' + api.info().series + ' сериях; параметры типовые (catalog_template_typical)', '', 'warn']);
      else rows.push(['Подтверждённые изделия', api.info().verifiedProducts + ' записей из PDF-каталогов; статус verified', '']);
      const filters = [];
      if (f.query) filters.push('поиск: ' + f.query);
      if (f.cat) filters.push('категория: ' + f.cat);
      if (f.brand) filters.push('бренд: ' + f.brand);
      if (f.series) filters.push('серия: ' + f.series);
      if (f.powerMin > 0) filters.push('P ≥ ' + fmt(f.powerMin, 3) + ' кВА');
      if (f.powerMax > 0) filters.push('P ≤ ' + fmt(f.powerMax, 3) + ' кВА');
      if (f.volt > 0) filters.push('U = ' + fmt(f.volt, 2) + ' кВ');
      if (filters.length) rows.push(['Фильтры', filters.join('; '), '']);
      if (!found.length) rows.push(['Результат', 'Ничего не найдено. Измените слой каталога или фильтры.', '', 'warn']);
      else {
        found.slice(0, 20).forEach(item => {
          if (f.layer === 'verified') {
            rows.push([item.designation, [item.manufacturer || item.brand, item.series, item.category, item.parameters && item.parameters.power_or_class ? item.parameters.power_or_class + ' кВА' : '', item.parameters && item.parameters.voltage_kv ? item.parameters.voltage_kv + ' кВ' : ''].filter(Boolean).join(' · '), '']);
          } else {
            rows.push([item.model, [item.brand, item.series, item.category, allModelText(item)].filter(Boolean).join(' · '), '']);
          }
        });
        if (found.length > 20) rows.push(['Показаны первые 20 из ' + found.length, 'Откройте панель каталога или «Показать всё» для полного списка.', '']);
      }
      rows.push(['Статус данных', 'Решение о применении принимает пользователь; типовые параметры шаблонных моделей требуют сверки с каталогом изготовителя.', '', 'warn']);
      return rows;
    } catch (error) {
      return [['Ошибка', 'Не удалось построить выборку: ' + String(error && error.message || error), '', 'bad']];
    }
  }

  const TOOL = {
    id: 'transformer_catalog',
    s: 'trafo',
    w: 1,
    n: 'Справочник трансформаторов: изделия, серии и модели',
    y: 'каталог трансформаторов справочник силовые трансформаторы тока напряжения специальные мощность напряжение группа соединения uk аналоги подбор',
    lazyData: {script: 'transformer-catalog-data.js', global: 'EATransformerCatalogData'},
    f: [
      ['layer', 'Слой каталога', 'verified', '', LAYER_OPTIONS],
      ['query', 'Поиск по обозначению, серии, бренду, параметрам', '', '', 't'],
      ['cat', 'Категория', '', '', CATEGORY_OPTIONS],
      ['brand', 'Бренд / изготовитель (часть названия)', '', '', 't'],
      ['series', 'Серия (часть названия)', '', '', 't'],
      ['powerMin', 'Мощность от, кВА (0 — без ограничения)', 0, 'кВА'],
      ['powerMax', 'Мощность до, кВА (0 — без ограничения)', 0, 'кВА'],
      ['volt', 'Напряжение, кВ (ВН/первичное, точно; 0 — любое)', 0, 'кВ']
    ],
    fn: summary,
    th: 'Справочник трансформаторов ElectroAssist: 385 подтверждённых изделий из PDF-каталогов (статус verified) и 17 140 справочных моделей в 617 сериях 98 брендов (статус reference_only, designation_source series_naming_template, параметры catalog_template_typical). Типовые параметры шаблонных моделей не являются паспортными данными: перед применением сверяйте их с каталогом изготовителя. «Аналоги» ищет похожие по параметрам записи и не подтверждает прямую замену. Кнопки «Токи/КЗ», «Потери», «Параллельно» передают параметры в расчёты trafo, trafo_perf и transformer_parallel_compat соответственно.',
    t: [
      [{}, 1, 385, 0],
      [{layer: 'reference'}, 1, 17140, 0],
      [{powerMin: 800, powerMax: 100}, 0, 'Нижняя граница мощности больше верхней', 0]
    ]
  };

  if (Array.isArray(T)) {
    const known = new Set(T.map(tool => tool && tool.id));
    if (!known.has(TOOL.id)) T.push(TOOL);
  }

  function selectedCatalog(){
    if (!picker) return [];
    const entries = picker.entries();
    if (!entries.length) return [];
    const verified = entries.filter(entry => entry.payload.kind === 'verified').map(entry => entry.payload.item);
    const reference = entries.filter(entry => entry.payload.kind === 'reference').map(entry => entry.payload.item);
    const api = engine();
    const status = item => api && api.statusLabel ? api.statusLabel(item.status) : item.status;
    const groups = [];
    if (verified.length) groups.push({
      title: 'Справочник трансформаторов: подтверждённые изделия',
      summary: `Выбрано строк: ${verified.length}`,
      columns: ['Обозначение', 'Бренд / изготовитель', 'Серия', 'Категория', 'Мощность / класс', 'Напряжение, кВ', 'Статус'],
      rows: verified.map(item => [
        item.designation || '—',
        item.manufacturer || item.brand || '—',
        item.series || '—',
        item.category || '—',
        item.parameters && item.parameters.power_or_class != null ? String(item.parameters.power_or_class) : '—',
        item.parameters && item.parameters.voltage_kv ? String(item.parameters.voltage_kv) : '—',
        status(item)
      ])
    });
    if (reference.length) groups.push({
      title: 'Справочник трансформаторов: справочные модели',
      summary: `Выбрано строк: ${reference.length} · параметры типовые`,
      columns: ['Обозначение', 'Бренд', 'Серия', 'Категория', 'Параметры (типовой ориентир)', 'Статус'],
      rows: reference.map(item => [
        item.model || '—',
        item.brand || '—',
        item.series || '—',
        item.category || '—',
        allModelText(item) || '—',
        status(item)
      ])
    });
    return groups;
  }

  return {
    tools: [TOOL.id], tool: TOOL, prefill: PREFILL, prefillOrder: PREFILL_ORDER,
    filterItems, prefillFor, summary, mount, readFilters, selectedCatalog, selection: picker,
    items: filterItems, state: allState
  };
});
