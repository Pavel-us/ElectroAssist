/* ElectroAssist — каталог периферии ЧРП: тормозные резисторы, дроссели и фильтры.
 * Данные — раздел vfd_peripherals (167 строк из релиза v3.7.0), нормализованные
 * API EATransformer... нет: EAProtectionDevices.vfdAccessories().
 */
(function(root, factory){
  const core = (typeof module !== 'undefined' && typeof require === 'function') ? require('./core.js') : null;
  const registry = core ? core.T : (typeof T !== 'undefined' ? T : null);
  const api = factory(root, registry);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.EAVfdAccessoriesPanel = api;
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this), function(root, T){
  'use strict';

  const pickApi = (root && root.EACatalogPick) || (typeof require === 'function' ? (() => { try { return require('./catalog-pick.js'); } catch (_) { return null; } })() : null);
  const picker = pickApi ? pickApi.create('vfd_accessories', {
    visibleKeys: () => (allDialog && allDialog.open ? allFound().slice(0, allState.limit) : filterItems(readFilters()).slice(0, PAGE)).map(item => itemKey(item))
  }) : null;
  function itemKey(item){ return String(item && (item.id || item.model) || ''); }

  const LAYER_OPTIONS = [['brakes', 'Тормозные резисторы (86 строк)'], ['filters', 'Дроссели и фильтры (81 строка)']];
  const MFR_OPTIONS = [['', 'Все производители'], ['KEB', 'KEB'], ['INSTART', 'INSTART'], ['ОВЕН', 'ОВЕН'], ['Schaffner', 'Schaffner'], ['TDK/EPCOS', 'TDK/EPCOS']];
  const KIND_OPTIONS = [
    ['', 'Все типы'],
    ['brake_resistor', 'Тормозной резистор'], ['brake_selection', 'Подбор резисторов (привод)'],
    ['line_reactor', 'Сетевой дроссель / реактор'], ['motor_reactor', 'Моторный дроссель / реактор'],
    ['emc_filter', 'ЭМС-фильтр'], ['sine_filter', 'Синус-фильтр']
  ];
  const PAGE = 200;
  const ALL_LIMIT = 200;

  const num = v => {
    if (typeof v === 'number') return Number.isFinite(v) ? v : NaN;
    if (v === null || v === undefined) return NaN;
    const s = String(v).replace(',', '.').trim();
    if (!s) return NaN;
    const n = Number(s);
    return Number.isFinite(n) ? n : NaN;
  };
  const fmt = (v, d) => { const x = num(v); return Number.isFinite(x) ? String(Number(x.toFixed(d == null ? 2 : d))).replace('.', ',') : '—'; };
  const esc = v => String(v === null || v === undefined ? '' : v).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));

  function api(){
    if (typeof require === 'function') {
      try {
        const a = require('./protection-devices.js');
        if (a && !a.ready()) { try { require('./protection-devices-data.js'); } catch (_) {} }
        return a;
      } catch (_) { return null; }
    }
    return (root && root.EAProtectionDevices) || null;
  }
  function readyApi(){ const a = api(); return a && a.ready && a.ready() ? a : null; }

  function readFiltersFromV(v){
    const o = v || {};
    return {
      layer: String(o.layer == null ? 'brakes' : o.layer), query: String(o.query == null ? '' : o.query),
      mfr: String(o.mfr == null ? '' : o.mfr), kind: String(o.kind == null ? '' : o.kind),
      currentMin: num(o.currentMin), powerMin: num(o.powerMin), resistanceMin: num(o.resistanceMin)
    };
  }
  function readFilters(){
    const read = key => {
      if (typeof document === 'undefined') return '';
      const f = document.querySelector('#panel [data-k="' + key + '"]');
      return f ? f.value : '';
    };
    return {
      layer: read('layer') || 'brakes', query: read('query'), mfr: read('mfr'), kind: read('kind'),
      currentMin: num(read('currentMin')), powerMin: num(read('powerMin')), resistanceMin: num(read('resistanceMin'))
    };
  }
  function filterItems(filters){
    const a = readyApi();
    if (!a) return [];
    const f = filters || {};
    const res = a.selectVfdAccessories({
      layer: f.layer === 'filters' ? 'filters' : 'brakes',
      kind: f.kind || undefined, manufacturer: f.mfr || undefined, query: f.query || undefined,
      currentMin: f.currentMin, powerMin: f.powerMin, resistanceMin: f.resistanceMin
    });
    return res.items || [];
  }

  function paramText(item){
    const parts = [];
    const add = (label, value, unit) => { if (value !== null && value !== undefined && value !== '') parts.push(label + (value === true ? '' : ' ' + value) + (unit ? ' ' + unit : '')); };
    if (item.kind === 'brake_resistor') {
      add('R', fmt(item.resistance_ohm, 3), 'Ом'); add('P', fmt(item.continuous_power_w / 1000, 3), 'кВт');
      if (item.drive_power_kw != null) add('P привода', fmt(item.drive_power_kw, 2), 'кВт');
      if (item.modules_qty != null) add('модулей', item.modules_qty);
      if (item.voltage) add('U', item.voltage); if (item.max_temp_c != null) add('Tmax', item.max_temp_c, '°C');
      if (item.pulse_power_w && typeof item.pulse_power_w === 'object') {
        const p = item.pulse_power_w;
        const a = p.p6_w != null ? p.p6_w : p.t6_s, b = p.p25_w != null ? p.p25_w : p.t25_s, c = p.p40_w != null ? p.p40_w : p.t40_s;
        if (a != null || b != null || c != null) parts.push(`P6/P25/P40: ${fmt(a, 0)}/${fmt(b, 0)}/${fmt(c, 0)} Вт`);
      }
    } else if (item.kind === 'brake_selection') {
      if (item.duty) add('режим', item.duty);
      if (item.braking_module) add('модуль', item.braking_module);
      if (item.resistance_ohm != null) add('R рез.', fmt(item.resistance_ohm, 3), 'Ом');
      if (item.continuous_power_w != null) add('P рез.', fmt(item.continuous_power_w / 1000, 3), 'кВт');
      if (item.resistor_qty != null) add('резисторов', item.resistor_qty + '×' + fmt(item.resistor_ohm_each, 3) + ' Ом/' + fmt(item.resistor_kw_each, 2) + ' кВт');
      if (item.rb1_400ohm_200w_qty != null) parts.push(`РБ1 400Ом/200Вт: ${item.rb1_400ohm_200w_qty}; РБ1 80Ом/1кВт: ${item.rb1_80ohm_1kw_qty}`);
      if (item.light_braking_rb3) add('лёгкое', item.light_braking_rb3);
      if (item.heavy_braking_rb4) add('тяжёлое', item.heavy_braking_rb4);
      if (item.application) add('применение', item.application);
    } else if (item.kind === 'sine_filter') {
      add('I50', fmt(item.rated_current_a, 2), 'А'); add('I100', fmt(item.rated_current_a_100hz, 2), 'А');
      if (item.typical_drive_kw) add('Pдв', item.typical_drive_kw, 'кВт');
      if (item.inductance_mh != null) add('L', fmt(item.inductance_mh, 3), 'мГн');
      if (item.capacitance_uf != null) add('C', fmt(item.capacitance_uf, 2), 'мкФ');
      if (item.min_switching_freq_khz != null) add('fШИМ ≥', item.min_switching_freq_khz, 'кГц');
      if (item.power_loss_w != null) add('потери', item.power_loss_w, 'Вт'); if (item.weight_kg != null) add('масса', item.weight_kg, 'кг');
    } else if (item.kind === 'emc_filter') {
      if (item.rated_current_a != null) add('I', fmt(item.rated_current_a, 1), 'А');
      if (item.voltage_ac) add('U', item.voltage_ac, 'В AC');
      if (item.leakage_current_ma != null) add('Iут', fmt(item.leakage_current_ma, 3), 'мА');
      if (item.typical_resistance_mohm != null) add('R', item.typical_resistance_mohm, 'мОм');
      if (item.weight_kg != null) add('масса', item.weight_kg, 'кг');
    } else if (item.kind === 'line_reactor' || item.kind === 'motor_reactor') {
      if (item.inductance_mh != null) add('L', fmt(item.inductance_mh, 4), 'мГн');
      if (item.budget_model) add('эконом', item.budget_model);
      if (item.supply) add('сеть', item.supply);
      if (item.drive_model) add('привод', item.drive_model);
    }
    return parts.join(' · ') || '—';
  }
  function prefillFor(item){
    if (item.layer === 'filters' && item.rated_current_a > 0) return {target: 'vfd_filter_select', values: {I: item.rated_current_a, Idev: item.rated_current_a}};
    if (item.layer === 'brakes' && item.continuous_power_w > 0) return {target: 'vfd_brake_resistor_select', values: {Pres: item.continuous_power_w}};
    return null;
  }
  function actionsHtml(item){
    const id = esc(item.id || item.model || '');
    const pre = prefillFor(item);
    return `<span class="va-actions">` + (pre ? `<button type="button" data-va-open="${esc(pre.target)}" data-va-id="${id}">В расчёт</button>` : '')
      + `<button type="button" data-va-detail="1" data-va-id="${id}">Подробнее</button></span>`;
  }
  const COLS = [
    {label: 'Тип', width: '12%'}, {label: 'Производитель', width: '10%'}, {label: 'Серия / группа', width: '13%'},
    {label: 'Модель / привод', width: '17%'}, {label: 'Параметры', width: '30%'}, {label: 'Статус', width: '7%'}, {label: 'Действия', width: '11%'},
    {label: 'В отчёт', width: '6%', pick: true}
  ];
  function tableHtml(rows, a){
    const head = COLS.map(c => {
      const cls = c.pick ? 'catalog-pick-head' : '';
      return `<th${cls ? ` class="${cls}"` : ''}${c.pick ? ' title="Включить строку в журнал и печать"' : ''}>${esc(c.label)}</th>`;
    }).join('');
    const cols = '<colgroup>' + COLS.map(c => `<col style="width:${c.width}">`).join('') + '</colgroup>';
    const body = rows.map(item => {
      const key = picker ? picker.remember(itemKey(item), item) : '';
      return `<tr><td>${esc(item.kindLabel || item.kind)}</td><td>${esc(item.manufacturer || '')}</td>`
        + `<td>${esc(item.series || '')}</td><td><b>${esc(item.model || '')}</b></td><td>${esc(paramText(item))}</td>`
        + `<td>${esc(a.statusLabel ? a.statusLabel(item.status) : item.status)}</td><td>${actionsHtml(item)}</td>`
        + `<td class="catalog-pick-cell">${picker ? picker.input(key) : ''}</td></tr>`;
    }).join('');
    return `<table>${cols}<thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`;
  }
  function cardHtml(item, a){
    const key = picker ? picker.remember(itemKey(item), item) : '';
    const pick = picker ? picker.label(key) : '';
    return `<article class="va-card"><header><b>${esc(item.model || '')}</b><span>${esc(item.manufacturer || '')} · ${esc(item.kindLabel || '')}</span></header>`
      + `<p class="va-card-params">${esc(paramText(item))}</p><p class="th">${esc(item.group || '')} · ${esc(a.statusLabel ? a.statusLabel(item.status) : item.status)}</p>${pick}${actionsHtml(item)}</article>`;
  }

  let allDialog = null, detailDialog = null, mounted = false, layout = 'auto', listening = false;
  const allState = {search: '', limit: ALL_LIMIT, scroll: 0};
  function allFound(){
    const base = filterItems(readFilters());
    const q = String(allState.search || '').toLocaleLowerCase('ru').replace(/ё/g, 'е').trim();
    if (!q) return base;
    const tokens = q.split(' ').filter(Boolean);
    return base.filter(item => {
      const hay = [item.kindLabel, item.manufacturer, item.series, item.model, item.drive_model, item.group, paramText(item), item.group].join(' ').toLocaleLowerCase('ru').replace(/ё/g, 'е');
      return tokens.every(t => hay.indexOf(t) >= 0);
    });
  }
  function paintAll(){
    if (!allDialog) return;
    const a = readyApi();
    const found = allFound();
    const body = allDialog.querySelector('#vaAllBody');
    const foot = allDialog.querySelector('#vaAllFoot');
    const count = allDialog.querySelector('#vaAllCount');
    const more = allDialog.querySelector('[data-va-more]');
    if (body) body.innerHTML = found.length ? `<div class="va-scroll">${tableHtml(found.slice(0, allState.limit), a)}</div>` : '<p class="th">Ничего не найдено. Измените фильтры или поиск.</p>';
    if (picker) picker.sync();
    if (foot) foot.textContent = found.length ? `Показаны ${Math.min(allState.limit, found.length)} из ${found.length}` : '';
    if (count) count.textContent = `Периферия ЧРП · найдено: ${found.length} · фильтры из панели и поиск в окне`;
    if (more) more.hidden = found.length <= allState.limit;
  }
  function ensureAllDialog(){
    if (allDialog || typeof document === 'undefined') return allDialog;
    allDialog = document.createElement('dialog');
    allDialog.id = 'vaAllDialog';
    allDialog.className = 'va-dialog';
    allDialog.innerHTML = '<div class="va-dialog-shell"><div class="va-dialog-head"><div class="va-dialog-title"><h2>Периферия ЧРП: тормозные резисторы, дроссели и фильтры</h2><p id="vaAllCount"></p></div>'
      + '<button type="button" class="va-dialog-close" data-va-close-all aria-label="Закрыть">✕</button></div>'
      + '<div class="va-dialog-search"><input type="search" id="vaAllSearch" placeholder="Поиск по модели, производителю, серии, параметрам…" autocomplete="off"></div>'
      + '<div class="vfd-accessories va-dialog-body" id="vaAllBody"></div><div class="va-dialog-foot"><span id="vaAllFoot"></span><span class="catalog-pick-summary" data-catalog-pick-count="vfd_accessories"></span><button type="button" data-va-more>Показать ещё</button></div></div>';
    document.body.appendChild(allDialog);
    allDialog.addEventListener('click', e => { if (e.target === allDialog) allDialog.close(); });
    const search = allDialog.querySelector('#vaAllSearch');
    if (search) search.addEventListener('input', e => { allState.search = e.target.value; allState.limit = ALL_LIMIT; paintAll(); });
    return allDialog;
  }
  function openAll(){
    if (typeof document === 'undefined') return;
    ensureStyle();
    const dlg = ensureAllDialog();
    if (!dlg) return;
    const search = dlg.querySelector('#vaAllSearch');
    if (search) search.value = allState.search;
    paintAll();
    if (!dlg.open) dlg.showModal();
  }
  function ensureDetailDialog(){
    if (detailDialog || typeof document === 'undefined') return detailDialog;
    detailDialog = document.createElement('dialog');
    detailDialog.id = 'vaDetailDialog';
    detailDialog.className = 'va-dialog va-detail-dialog';
    detailDialog.innerHTML = '<div class="va-dialog-shell"><div class="va-dialog-head"><div class="va-dialog-title"><h2 id="vaDetailTitle"></h2><p id="vaDetailSub"></p></div>'
      + '<button type="button" class="va-dialog-close" data-va-close-detail aria-label="Закрыть">✕</button></div>'
      + '<div class="vfd-accessories va-dialog-body" id="vaDetailBody"></div></div>';
    document.body.appendChild(detailDialog);
    detailDialog.addEventListener('click', e => { if (e.target === detailDialog) detailDialog.close(); });
    return detailDialog;
  }
  function closeDialogs(){
    if (allDialog && allDialog.open) allDialog.close();
    if (detailDialog && detailDialog.open) detailDialog.close();
  }
  function detailHtml(item, a){
    const raw = item.raw || {};
    const skip = new Set(['evidence', 'data_status', 'source_key', 'verification_date']);
    const rows = [];
    Object.keys(raw).forEach(key => {
      if (skip.has(key)) return;
      const value = raw[key];
      if (value === null || value === undefined || value === '') return;
      rows.push([key, typeof value === 'object' ? JSON.stringify(value) : String(value)]);
    });
    const body = rows.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join('');
    const src = (a.vfdPeripherals().source_registry && a.vfdPeripherals().source_registry.source_key_map && a.vfdPeripherals().source_registry.source_key_map[item.sourceKey]) || null;
    return `<p class="th"><b>${esc(item.kindLabel || item.kind)}</b> · ${esc(item.manufacturer || '')} · ${esc(item.series || '')} · ${esc(item.model || '')} · статус: ${esc(a.statusLabel ? a.statusLabel(item.status) : item.status)}</p>`
      + `<div class="va-detail-table"><table><colgroup><col style="width:34%"><col style="width:66%"></colgroup><tbody>${body}</tbody></table></div>`
      + (item.evidence ? `<p class="th"><b>Выдержка:</b> ${esc(item.evidence)}</p>` : '')
      + `<p class="th">source_key: ${esc(item.sourceKey || '—')}${src ? ' · ' + esc((src.note || '')) : ''} · дата проверки: ${esc(item.verificationDate || '—')}</p>`
      + '<p class="th">Подбор: для тормозных резисторов R_факт ≥ R_min тормозного ключа и P ≥ P_IMAX·ПВ; для дросселей/фильтров проверяйте ток, напряжение, категорию ЭМС и f_ШИМ по паспорту изготовителя.</p>';
  }
  function findItem(id){
    const a = readyApi();
    if (!a) return null;
    return a.vfdAccessories().find(x => x.id === id) || null;
  }
  function showDetail(id){
    const a = readyApi(); const item = findItem(id);
    if (!a || !item) return;
    closeDialogs();
    ensureStyle();
    const dlg = ensureDetailDialog();
    if (!dlg) return;
    dlg.querySelector('#vaDetailTitle').textContent = item.model || item.kindLabel || 'Периферия ЧРП';
    dlg.querySelector('#vaDetailSub').textContent = [item.manufacturer, item.series, item.kindLabel].filter(Boolean).join(' · ');
    dlg.querySelector('#vaDetailBody').innerHTML = detailHtml(item, a);
    if (!dlg.open) dlg.showModal();
  }

  const STYLE_ID = 'vfdAccessoriesStyle';
  function ensureStyle(){
    if (typeof document === 'undefined' || !document.head) return;
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = '.vfd-accessories{margin-top:14px;border:1px solid var(--bd);border-radius:10px;padding:12px}'
      + '.vfd-accessories .va-scroll{max-height:520px;overflow:auto;margin-top:8px;border:1px solid var(--bd);border-radius:9px}'
      + '.vfd-accessories table{width:100%;border-collapse:collapse;font-size:12px;table-layout:fixed;background:var(--sf,#fff)}'
      + '.vfd-accessories th,.vfd-accessories td{border-bottom:1px solid var(--bd);padding:4px 6px;text-align:left;vertical-align:top;overflow-wrap:anywhere}'
      + '.vfd-accessories th{position:sticky;top:0;z-index:2;background:var(--bg,#fff);font-weight:600;color:var(--mu)}'
      + '.vfd-accessories tbody tr:last-child td{border-bottom:0}'
      + '.vfd-accessories .va-actions{display:flex;gap:3px;flex-wrap:wrap}'
      + '.vfd-accessories .va-actions button{font-size:10.5px;line-height:1.35;padding:1px 5px;border-radius:6px;white-space:nowrap}'
      + '.vfd-accessories .va-layout{display:flex;gap:6px;justify-content:flex-end;margin:6px 0 0}'
      + '.vfd-accessories .va-cards{display:grid;gap:8px;margin-top:8px}'
      + '.vfd-accessories .va-card{border:1px solid var(--bd);border-radius:9px;padding:8px 10px}'
      + '.vfd-accessories .va-card header{display:flex;gap:8px;justify-content:space-between;align-items:baseline}'
      + '.vfd-accessories .va-card header span{color:var(--mu);font-size:11px;text-align:right}'
      + '.vfd-accessories .va-card-params{font-size:11.5px;margin:6px 0}'
      + '.vfd-accessories .va-detail-table{margin-top:8px;border:1px solid var(--bd);border-radius:9px;overflow:auto}'
      + '.vfd-accessories .va-detail-table td:first-child{color:var(--mu)}'
      + '.va-dialog{width:min(1180px,97vw);height:min(88vh,900px);max-width:97vw;max-height:90vh;padding:0;border:1px solid var(--bd);border-radius:15px;background:var(--bg);color:var(--tx);box-shadow:0 24px 90px #0006;overflow:hidden;box-sizing:border-box}'
      + '.va-dialog::backdrop{background:#101827bb;backdrop-filter:blur(3px)}'
      + '.va-dialog-shell{display:grid;grid-template-rows:auto auto minmax(0,1fr) auto;height:100%;min-height:0;background:var(--bg)}'
      + '.va-detail-dialog .va-dialog-shell{grid-template-rows:auto minmax(0,1fr)}'
      + '.va-dialog-head{display:flex;align-items:center;gap:12px;padding:14px 18px;border-bottom:1px solid var(--bd);background:var(--sf)}'
      + '.va-dialog-title{min-width:0;flex:1 1 auto}.va-dialog-title h2{margin:0;font-size:19px;line-height:1.25}'
      + '.va-dialog-title p{margin:3px 0 0;color:var(--mu);font-size:12px}'
      + '.va-dialog-close{flex:0 0 auto;min-width:38px;min-height:38px;padding:4px 10px;border:1px solid var(--bd);border-radius:10px;background:var(--sf);color:var(--tx);font-size:16px;line-height:1;cursor:pointer}'
      + '.va-dialog-search{display:flex;gap:8px;padding:10px 14px;border-bottom:1px solid var(--bd);background:var(--sf)}'
      + '.va-dialog-search input{width:100%;min-width:0;padding:10px 12px;border:1px solid var(--bd);border-radius:9px;background:var(--bg);color:var(--tx);font:inherit;font-size:14px}'
      + '.va-dialog .va-dialog-body{min-height:0;overflow:auto;margin:0;border:0;border-radius:0;padding:14px clamp(12px,2vw,20px) 20px;background:var(--bg)}'
      + '.va-dialog .vfd-accessories{margin:0;border:0;border-radius:0;padding:0}'
      + '.va-dialog .vfd-accessories table{font-size:13px}'
      + '.va-dialog .vfd-accessories th,.va-dialog .vfd-accessories td{padding:8px 10px;border-bottom:1px solid var(--bd)}'
      + '.va-dialog .vfd-accessories th{background:var(--bg);color:var(--mu);font-weight:600}'
      + '.va-dialog-foot{display:flex;gap:10px;align-items:center;justify-content:space-between;padding:10px 16px;border-top:1px solid var(--bd);background:var(--sf);font-size:12px;color:var(--mu)}'
      + '.va-dialog-foot button{font-size:12px;padding:7px 12px;border-radius:8px}'
      + '@media(max-width:700px){.va-dialog{width:100vw;max-width:100vw;height:100dvh;max-height:100dvh;border-radius:0;border:0}.va-dialog .va-dialog-body{padding:10px 10px 16px}.va-dialog .vfd-accessories th,.va-dialog .vfd-accessories td{padding:6px 7px;font-size:12px}}';
    document.head.appendChild(style);
  }

  function introHtml(found){
    return `<p class="th">Периферия ЧРП: тормозные резисторы (86 строк) и дроссели/фильтры (81 строка), 167 подтверждённых позиций из 8 источников; API объединяет их в ${readyApi() ? readyApi().vfdAccessories().length : '—'} карточек (строки подбора INSTART/ОВЕН разворачиваются по типам). Найдено: ${found.length}. Фильтры задаются полями выше; кнопки передают параметры в расчёты.</p>`;
  }
  function renderTable(){
    if (typeof document === 'undefined' || !mounted) return;
    const host = document.getElementById('vfdAccessoriesTable');
    if (!host) return;
    const a = readyApi();
    if (!a) { host.innerHTML = '<p class="th">Данные периферии ЧРП не загружены. Откройте инструмент заново.</p>'; return; }
    const filters = readFilters();
    const found = filterItems(filters);
    if (!found.length) { host.innerHTML = introHtml(found) + '<p class="th">Ничего не найдено. Измените слой каталога или фильтры.</p>'; return; }
    const useCards = layout === 'cards' || (layout === 'auto' && host.clientWidth > 0 && host.clientWidth < 680);
    const pickTools = picker ? `<span class="catalog-pick-summary" data-catalog-pick-count="vfd_accessories">Выбрано: ${picker.size()}</span>`
      + '<button type="button" data-catalog-pick-all="vfd_accessories">Выбрать видимые</button>'
      + '<button type="button" data-catalog-pick-clear="vfd_accessories">Снять выбор</button>' : '';
    const toggle = `<p class="va-layout">${pickTools}<button type="button" data-va-layout="${useCards ? 'table' : 'cards'}">${useCards ? 'Показать таблицей' : 'Показать карточками'}</button>`
      + '<button type="button" data-va-all>Показать всё</button></p>';
    const slice = found.slice(0, PAGE);
    host.innerHTML = introHtml(found) + toggle + (useCards
      ? `<div class="va-cards">${slice.map(item => cardHtml(item, a)).join('')}</div>`
      : `<div class="va-scroll">${tableHtml(slice, a)}</div>`);
    if (picker) picker.sync();
  }
  function panelHtml(){
    return '<section class="vfd-accessories" id="vfdAccessoriesPanel"><h3>Каталог периферии ЧРП: тормозные резисторы, дроссели и фильтры</h3>'
      + '<p class="th">Тормозные резисторы KEB/INSTART/ОВЕН и дроссели/фильтры INSTART/ОВЕН/Schaffner/TDK. Выберите слой каталога (тормозные резисторы или дроссели/фильтры), задайте фильтры и откройте строку для подробностей.</p>'
      + '<div id="vfdAccessoriesTable"></div></section>';
  }
  function mount(tool){
    if (typeof document === 'undefined') return;
    if (!tool || tool.id !== TOOL.id) { mounted = false; if (picker) picker.clear(); return; }
    ensureStyle();
    bindEvents();
    mounted = true;
    const results = document.querySelector('#res');
    if (!results) return;
    const old = document.getElementById('vfdAccessoriesPanel');
    if (old) old.remove();
    results.insertAdjacentHTML('afterend', panelHtml());
    renderTable();
  }
  function bindEvents(){
    if (listening || typeof document === 'undefined' || !document.addEventListener) return;
    listening = true;
    const selector = '#panel [data-k="layer"],#panel [data-k="query"],#panel [data-k="mfr"],#panel [data-k="kind"],#panel [data-k="currentMin"],#panel [data-k="powerMin"],#panel [data-k="resistanceMin"]';
    const refresh = () => { renderTable(); if (allDialog && allDialog.open) { allState.limit = ALL_LIMIT; paintAll(); } };
    document.addEventListener('input', e => { if (!e.target || !e.target.matches || !e.target.matches(selector) || !mounted) return; refresh(); });
    document.addEventListener('change', e => { if (!e.target || !e.target.matches || !e.target.matches(selector) || !mounted) return; refresh(); });
    document.addEventListener('click', e => {
      const t = e.target;
      if (!t || !t.closest || !mounted) return;
      if (t.closest('[data-va-close-all]')) { e.preventDefault(); if (allDialog) allDialog.close(); return; }
      if (t.closest('[data-va-close-detail]')) { e.preventDefault(); if (detailDialog) detailDialog.close(); return; }
      if (t.closest('[data-va-more]')) { e.preventDefault(); allState.limit += ALL_LIMIT; paintAll(); return; }
      if (t.closest('[data-va-all]')) { e.preventDefault(); openAll(); return; }
      const lp = t.closest('[data-va-layout]');
      if (lp) { e.preventDefault(); layout = lp.getAttribute('data-va-layout') === 'cards' ? 'cards' : 'table'; renderTable(); return; }
      const d = t.closest('[data-va-detail]');
      if (d) { e.preventDefault(); showDetail(d.getAttribute('data-va-id')); return; }
      const o = t.closest('[data-va-open]');
      if (o) {
        e.preventDefault();
        const item = findItem(o.getAttribute('data-va-id'));
        const pre = item ? prefillFor(item) : null;
        if (!pre) return;
        closeDialogs();
        if (typeof window !== 'undefined' && typeof window.openTool === 'function') window.openTool(pre.target, pre.values);
      }
    });
  }

  function summary(v){
    try {
      const f = readFiltersFromV(v);
      if (f.layer !== 'brakes' && f.layer !== 'filters') return [['Ошибка ввода', 'Выберите слой каталога из списка', '', 'bad']];
      if (f.mfr && !MFR_OPTIONS.some(o => o[0] === f.mfr)) return [['Ошибка ввода', 'Выберите производителя из списка', '', 'bad']];
      if (f.kind && !KIND_OPTIONS.some(o => o[0] === f.kind)) return [['Ошибка ввода', 'Выберите тип из списка', '', 'bad']];
      if (f.powerMin > 0 && f.layer !== 'brakes') { /* допустимо, просто не влияет на фильтры */ }
      const a = readyApi();
      if (!a) return [['Периферия ЧРП', 'Данные не загружены. Откройте инструмент заново.', '', 'warn']];
      const found = filterItems(f);
      const rows = [['Слой каталога', f.layer === 'brakes' ? 'Тормозные резисторы' : 'Дроссели и фильтры', ''], ['Найдено', found.length, 'карточек']];
      if (f.query) rows.push(['Поиск', f.query, '']);
      if (f.mfr) rows.push(['Производитель', f.mfr, '']);
      if (f.kind) rows.push(['Тип', f.kind, '']);
      if (f.currentMin > 0) rows.push(['Ток ≥', f.currentMin, 'А']);
      if (f.powerMin > 0) rows.push(['Мощность ≥', f.powerMin, 'кВт']);
      if (f.resistanceMin > 0) rows.push(['Сопротивление ≥', f.resistanceMin, 'Ом']);
      if (!found.length) rows.push(['Результат', 'Ничего не найдено. Измените фильтры.', '', 'warn']);
      else {
        found.slice(0, 20).forEach(item => rows.push([item.manufacturer + ' ' + item.series, [item.model, paramText(item)].filter(Boolean).join(' · '), '']));
        if (found.length > 20) rows.push(['Показаны первые 20 из ' + found.length, 'Откройте панель каталога или «Показать всё».', '']);
      }
      rows.push(['Статус данных', 'Все 167 строк периферии verified (source_key, дата, выдержка); подбор проверяйте по паспорту изготовителя.', '', 'warn']);
      return rows;
    } catch (e) { return [['Ошибка', 'Не удалось построить выборку: ' + String(e && e.message || e), '', 'bad']]; }
  }

  const TOOL = {
    id: 'vfd_accessories',
    s: 'mot',
    w: 2,
    n: 'Каталог периферии ЧРП: тормозные резисторы, дроссели и фильтры',
    y: 'каталог чрп периферия тормозные резисторы дроссели реакторы эмс фильтры синус фильтры schaffner tdk keb instart овен',
    lazyData: {script: 'protection-devices-data.js', global: 'EAProtectionDevicesData'},
    f: [
      ['layer', 'Слой каталога', 'brakes', '', LAYER_OPTIONS],
      ['query', 'Поиск по модели, артикулу, приводу, параметрам', '', '', 't'],
      ['mfr', 'Производитель', '', '', MFR_OPTIONS],
      ['kind', 'Тип', '', '', KIND_OPTIONS],
      ['currentMin', 'Ток от, А (для фильтров; 0 — без ограничения)', 0, 'А'],
      ['powerMin', 'Длительная мощность от, кВт (для резисторов; 0 — без ограничения)', 0, 'кВт'],
      ['resistanceMin', 'Сопротивление от, Ом (для резисторов; 0 — без ограничения)', 0, 'Ом']
    ],
    fn: summary,
    th: 'Каталог периферии ЧРП: 167 подтверждённых строк из 8 источников — тормозные резисторы KEB BR/OHM-A/B, INSTART LCI, ОВЕН ПЧВ (86 строк) и дроссели/ЭМС/синус-фильтры INSTART LCI, ОВЕН ПЧВ, Schaffner FN5040/5045, TDK B84143A (81 строка). Строки подбора INSTART/ОВЕН разворачиваются в карточки по типам. Для тормозных резисторов проверяйте R ≥ Rmin тормозного ключа и P ≥ P_IMAX·ПВ; для фильтров — ток, напряжение, категорию ЭМС и f_ШИМ по паспорту изготовителя.',
    t: [
      [{}, 1, 86, 0],
      [{layer: 'filters'}, 1, 115, 0],
      [{layer: 'bad'}, 0, 'Недопустимое значение поля «Слой каталога». Выберите значение из списка.', 0]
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
    const a = readyApi();
    const rows = entries.map(({payload: item}) => [
      item.kindLabel || item.kind || '—',
      item.manufacturer || '—',
      item.series || '—',
      item.model || '—',
      paramText(item),
      a && a.statusLabel ? a.statusLabel(item.status) : item.status
    ]);
    return [{
      title: 'Каталог периферии ЧРП',
      summary: `Выбрано строк: ${rows.length}`,
      columns: ['Тип', 'Производитель', 'Серия / группа', 'Модель / привод', 'Параметры', 'Статус'],
      rows
    }];
  }

  return {tools: [TOOL.id], tool: TOOL, filterItems, prefillFor, summary, selectedCatalog, selection: picker, mount, state: allState};
});
