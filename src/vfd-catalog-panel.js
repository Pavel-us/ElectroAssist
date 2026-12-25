/* ElectroAssist — полный каталог ЧРП как инструмент.
 *
 * Каталог использует подтверждённые позиции раздела variable_frequency_drives
 * (324 строки, 8 семейств, 8 источников). Фильтры — поля инструмента; в строке:
 * подробности, аналоги по параметрам и передача параметров в расчёты
 * vfd_filter_select, vfdreactor и vfd. Данные догружаются лениво вместе с
 * базой аппаратов защиты.
 */
(function(root, factory){
  const core = (typeof module !== 'undefined' && typeof require === 'function') ? require('./core.js') : null;
  const registry = core ? core.T : (typeof T !== 'undefined' ? T : null);
  const api = factory(root, registry);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.EAVfdCatalogPanel = api;
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this), function(root, T){
  'use strict';

  const pickApi = (root && root.EACatalogPick) || (typeof require === 'function' ? (() => { try { return require('./catalog-pick.js'); } catch (_) { return null; } })() : null);
  const picker = pickApi ? pickApi.create('vfd_catalog', {
    visibleKeys: () => (allDialog && allDialog.open ? allFound().slice(0, allState.limit) : filterItems(readFilters()).slice(0, PAGE)).map(row => rowKey(row))
  }) : null;

  const MFR_OPTIONS = [
    ['', 'Все производители'],
    ['ABB', 'ABB'], ['Schneider Electric', 'Schneider Electric'], ['Siemens', 'Siemens'], ['Eaton', 'Eaton'],
    ['IEK', 'IEK'], ['EKF', 'EKF'], ['Delta Electronics', 'Delta Electronics'], ['Dastech', 'Dastech']
  ];
  const VOLT_OPTIONS = [
    ['', 'Любое напряжение'], ['220', '220 В'], ['3~380/400', '380/400 В (3~)'], ['690', '690 В']
  ];
  const PREFILL = {
    vfd_filter_select: {label: 'В фильтр', fields: ['I', 'Idev']},
    vfdreactor: {label: 'В дроссель', fields: ['U', 'motorU', 'motorP', 'motorI']},
    vfd: {label: 'В ЧРП', fields: ['Pn']}
  };
  const PREFILL_ORDER = ['vfd_filter_select', 'vfdreactor', 'vfd'];
  const PAGE = 200;
  const ALL_LIMIT = 200;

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
        const api = require('./protection-devices.js');
        if (api && !api.ready()) { try { require('./protection-devices-data.js'); } catch (_) {} }
        return api;
      } catch (_) { return null; }
    }
    return (root && root.EAProtectionDevices) || null;
  }
  function readyApi(){
    const api = engine();
    return api && api.ready && api.ready() ? api : null;
  }

  /* ---------------- фильтры ---------------- */
  function readFiltersFromV(v){
    const o = v || {};
    return {
      query: String(o.query == null ? '' : o.query),
      mfr: String(o.mfr == null ? '' : o.mfr),
      series: String(o.series == null ? '' : o.series),
      volt: String(o.volt == null ? '' : o.volt),
      powerMin: num(o.powerMin), powerMax: num(o.powerMax), currentMin: num(o.currentMin)
    };
  }
  function readFilters(){
    const read = key => {
      if (typeof document === 'undefined') return '';
      const field = document.querySelector('#panel [data-k="' + key + '"]');
      return field ? field.value : '';
    };
    return {
      query: read('query'), mfr: read('mfr'), series: read('series'), volt: read('volt'),
      powerMin: num(read('powerMin')), powerMax: num(read('powerMax')), currentMin: num(read('currentMin'))
    };
  }

  const baseCache = {api: null, rows: null};
  const hayCache = new WeakMap();
  function prepared(api){
    if (baseCache.api !== api || !baseCache.rows) {
      const rows = api.vfdCatalogRows().map(row => api.vfdCatalogRow(row)).sort((a, b) =>
        String(a.manufacturer || '').localeCompare(String(b.manufacturer || ''), 'ru')
        || String(a.series || '').localeCompare(String(b.series || ''), 'ru')
        || Number(a.rated_power_kw) - Number(b.rated_power_kw)
        || Number(a.rated_output_current_a) - Number(b.rated_output_current_a)
        || String(a.overload_mode || '').localeCompare(String(b.overload_mode || ''), 'ru')
        || String(a.model || '').localeCompare(String(b.model || ''), 'ru'));
      baseCache.api = api; baseCache.rows = rows;
    }
    return baseCache;
  }
  function haystack(row){
    let text = hayCache.get(row);
    if (text !== undefined) return text;
    text = norm([row.manufacturer, row.series, row.model, row.article, row.overload_mode, row.rated_power_kw,
      row.rated_output_current_a, row.supply_voltage_v, row.status, row.source_key].filter(x => x !== null && x !== undefined && x !== '').join(' '));
    hayCache.set(row, text);
    return text;
  }
  function voltageMatch(rowVoltage, filterVoltage){
    const v = String(filterVoltage || '');
    if (!v) return true;
    const rv = Number(rowVoltage);
    if (v === '3~380/400') return rv === 380 || rv === 400;
    return rv === Number(v);
  }
  function matchFilters(row, f){
    if (f.mfr && row.manufacturer !== f.mfr) return false;
    if (f.series && norm(row.series).indexOf(norm(f.series)) < 0) return false;
    if (!voltageMatch(row.supply_voltage_v, f.volt)) return false;
    if (f.powerMin > 0 && !(row.rated_power_kw >= f.powerMin - 1e-9)) return false;
    if (f.powerMax > 0 && !(row.rated_power_kw <= f.powerMax + 1e-9)) return false;
    if (f.currentMin > 0 && !(row.rated_output_current_a >= f.currentMin - 1e-9)) return false;
    if (f.query) {
      const hay = haystack(row);
      const tokens = norm(f.query).split(' ').filter(Boolean);
      if (!tokens.every(token => hay.indexOf(token) >= 0)) return false;
    }
    return true;
  }
  function filterItems(filters){
    const api = readyApi();
    if (!api) return [];
    const f = filters || {};
    return prepared(api).rows.filter(row => matchFilters(row, f));
  }
  function rowKey(row){ return [row.manufacturer, row.series, row.model, row.rated_power_kw, row.rated_output_current_a, row.supply_voltage_v, row.overload_mode].join('|'); }
  function findRow(api, key){
    const rows = prepared(api).rows;
    return rows.find(row => rowKey(row) === key) || null;
  }

  /* ---------------- передача в расчёты ---------------- */
  function prefillFor(target, row){
    if (!row || !PREFILL[target]) return null;
    const out = {};
    const put = (key, value) => { const x = num(value); if (Number.isFinite(x) && x > 0) out[key] = x; };
    if (target === 'vfd_filter_select') {
      put('I', row.rated_output_current_a); put('Idev', row.rated_output_current_a);
      return Object.keys(out).length ? out : null;
    }
    if (target === 'vfdreactor') {
      put('U', row.supply_voltage_v); put('motorU', row.supply_voltage_v);
      put('motorP', row.rated_power_kw); put('motorI', row.rated_output_current_a);
      return Object.keys(out).length ? out : null;
    }
    if (target === 'vfd') {
      put('Pn', row.rated_power_kw);
      return Object.keys(out).length ? out : null;
    }
    return null;
  }

  /* ---------------- аналоги по параметрам ---------------- */
  function analoguesFor(row, limit){
    const api = readyApi();
    if (!api || !row) return [];
    const vclass = v => (Number(v) === 380 || Number(v) === 400) ? '380/400' : String(v);
    const base = prepared(api).rows;
    const target = {p: Number(row.rated_power_kw), i: Number(row.rated_output_current_a), v: vclass(row.supply_voltage_v), mode: norm(row.overload_mode)};
    const out = base.filter(x => x !== row && vclass(x.supply_voltage_v) === target.v).map(x => {
      const p = Number(x.rated_power_kw), i = Number(x.rated_output_current_a);
      const dp = Math.abs(p - target.p) / Math.max(p, target.p, 1e-9);
      const di = Math.abs(i - target.i) / Math.max(i, target.i, 1e-9);
      const dm = norm(x.overload_mode) === target.mode ? 0 : 0.35;
      const metric = dp * 0.5 + di * 0.5 + dm;
      return {row: x, metric: metric, similarity: Math.max(0, 1 - metric), sameSeries: x.manufacturer === row.manufacturer && x.series === row.series};
    }).sort((a, b) => a.metric - b.metric
      || String(a.row.manufacturer || '').localeCompare(String(b.row.manufacturer || ''), 'ru')
      || Number(a.row.rated_power_kw) - Number(b.row.rated_power_kw));
    return out.slice(0, limit || 20);
  }

  /* ---------------- таблица, карточки, диалоги ---------------- */
  let allDialog = null, detailDialog = null, mounted = false, layout = 'auto', listening = false;
  const allState = {search: '', limit: ALL_LIMIT, scroll: 0};
  const COLS = [
    {label: 'Производитель', width: '11%'}, {label: 'Серия', width: '12%'}, {label: 'Модель', width: '15%'},
    {label: 'P, кВт', width: '6%', num: true}, {label: 'I вых, А', width: '6%', num: true}, {label: 'U, В', width: '6%', num: true},
    {label: 'Перегрузка', width: '15%'}, {label: 'Артикул', width: '11%'}, {label: 'Статус', width: '6%'}, {label: 'Действия', width: '12%'},
    {label: 'В отчёт', width: '6%', pick: true}
  ];
  function actionsHtml(row, api){
    const key = rowKey(row);
    const buttons = [];
    for (const target of PREFILL_ORDER) {
      if (prefillFor(target, row)) buttons.push(`<button type="button" data-vfd-open="${target}" data-vfd-key="${esc(key)}">${esc(PREFILL[target].label)}</button>`);
    }
    buttons.push(`<button type="button" data-vfd-detail="1" data-vfd-key="${esc(key)}">Подробнее</button>`);
    buttons.push(`<button type="button" data-vfd-analog="1" data-vfd-key="${esc(key)}">Аналоги</button>`);
    return `<span class="vfd-actions">${buttons.join('')}</span>`;
  }
  function rowHtml(row, api){
    const key = picker ? picker.remember(rowKey(row), row) : '';
    return `<tr><td>${esc(row.manufacturer || '')}</td><td>${esc(row.series || '')}</td><td><b>${esc(row.model || '')}</b></td>`
      + `<td class="vfd-num">${fmt(row.rated_power_kw, 2)}</td><td class="vfd-num">${fmt(row.rated_output_current_a, 1)}</td>`
      + `<td class="vfd-num">${fmt(row.supply_voltage_v, 0)}</td><td>${esc(row.overload_mode || '—')}</td>`
      + `<td>${esc(row.article || '—')}</td><td>${esc(api.statusLabel ? api.statusLabel(row.status) : row.status)}</td>`
      + `<td>${actionsHtml(row, api)}</td><td class="catalog-pick-cell">${picker ? picker.input(key) : ''}</td></tr>`;
  }
  function tableHtml(rows, api){
    const head = COLS.map(c => {
      const cls = [c.num ? 'vfd-num' : '', c.pick ? 'catalog-pick-head' : ''].filter(Boolean).join(' ');
      return `<th${cls ? ` class="${cls}"` : ''}${c.pick ? ' title="Включить строку в журнал и печать"' : ''}>${esc(c.label)}</th>`;
    }).join('');
    const cols = '<colgroup>' + COLS.map(c => `<col style="width:${c.width}">`).join('') + '</colgroup>';
    return `<table>${cols}<thead><tr>${head}</tr></thead><tbody>${rows.map(r => rowHtml(r, api)).join('')}</tbody></table>`;
  }
  function cardHtml(row, api){
    const pairs = [
      ['Производитель', row.manufacturer], ['Серия', row.series], ['Мощность', fmt(row.rated_power_kw, 2) + ' кВт'],
      ['Выходной ток', fmt(row.rated_output_current_a, 1) + ' А'], ['Напряжение', fmt(row.supply_voltage_v, 0) + ' В'],
      ['Перегрузка', row.overload_mode || '—'], ['Артикул', row.article || '—'], ['Статус', api.statusLabel ? api.statusLabel(row.status) : row.status]
    ];
    const key = picker ? picker.remember(rowKey(row), row) : '';
    const pick = picker ? picker.label(key) : '';
    return `<article class="vfd-card"><header><b>${esc(row.model || '')}</b><span>${esc(row.manufacturer || '')}</span></header>`
      + `<div class="vfd-card-grid">${pairs.map(([l, val]) => `<div class="vfd-card-pair"><span>${esc(l)}</span><b>${esc(String(val == null ? '—' : val))}</b></div>`).join('')}</div>`
      + `<div class="vfd-actions">${pick}${actionsHtml(row, api)}</div></article>`;
  }
  function autoCards(){
    if (typeof document !== 'undefined') {
      const host = document.getElementById('vfdCatalogTable');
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
  function introHtml(found){
    return `<p class="th">Каталог ЧРП: 324 подтверждённые позиции из 8 семейств и 8 источников; все строки verified (source_key, дата 18.12.2026, выдержка). Найдено: ${found.length}. Фильтры задаются полями выше; кнопки в строке передают параметры в <b>vfd_filter_select</b>, <b>vfdreactor</b> и <b>vfd</b>.`
      + (found.length > PAGE ? ` Показаны первые ${PAGE}.` : ' Показаны все.') + '</p>';
  }
  function renderTable(){
    if (typeof document === 'undefined' || !mounted) return;
    const host = document.getElementById('vfdCatalogTable');
    if (!host) return;
    const api = readyApi();
    if (!api) { host.innerHTML = '<p class="th">Данные каталога ЧРП ещё не загружены. Откройте инструмент заново.</p>'; return; }
    const filters = readFilters();
    const found = filterItems(filters);
    if (!found.length) { host.innerHTML = introHtml(found) + '<p class="th">Ничего не найдено. Измените фильтры.</p>'; return; }
    const pickTools = picker ? `<span class="catalog-pick-summary" data-catalog-pick-count="vfd_catalog">Выбрано: ${picker.size()}</span>`
      + '<button type="button" data-catalog-pick-all="vfd_catalog">Выбрать видимые</button>'
      + '<button type="button" data-catalog-pick-clear="vfd_catalog">Снять выбор</button>' : '';
    const toggle = `<p class="vfd-layout">${pickTools}<button type="button" data-vfd-layout="${useCards() ? 'table' : 'cards'}">${useCards() ? 'Показать таблицей' : 'Показать карточками'}</button>`
      + '<button type="button" data-vfd-all>Показать всё</button></p>';
    const slice = found.slice(0, PAGE);
    host.innerHTML = introHtml(found) + toggle + (useCards()
      ? `<div class="vfd-cards">${slice.map(r => cardHtml(r, api)).join('')}</div>`
      : `<div class="vfd-scroll">${tableHtml(slice, api)}</div>`);
    if (picker) picker.sync();
  }
  function allFound(){
    const base = filterItems(readFilters());
    const q = norm(allState.search);
    if (!q) return base;
    const tokens = q.split(' ').filter(Boolean);
    return base.filter(row => { const hay = haystack(row); return tokens.every(t => hay.indexOf(t) >= 0); });
  }
  function paintAll(){
    if (!allDialog) return;
    const api = readyApi();
    const found = allFound();
    const body = allDialog.querySelector('#vfdAllBody');
    const foot = allDialog.querySelector('#vfdAllFoot');
    const count = allDialog.querySelector('#vfdAllCount');
    const more = allDialog.querySelector('[data-vfd-more]');
    if (body) body.innerHTML = found.length
      ? `<div class="vfd-scroll">${tableHtml(found.slice(0, allState.limit), api)}</div>`
      : '<p class="th">По этому запросу ничего не найдено. Измените поиск или фильтры в панели.</p>';
    if (picker) picker.sync();
    if (foot) foot.textContent = found.length ? `Показаны ${Math.min(allState.limit, found.length)} из ${found.length}` : '';
    if (count) count.textContent = `Каталог ЧРП · найдено: ${found.length} · фильтры из панели и поиск в окне`;
    if (more) more.hidden = found.length <= allState.limit;
  }
  function ensureAllDialog(){
    if (allDialog || typeof document === 'undefined') return allDialog;
    allDialog = document.createElement('dialog');
    allDialog.id = 'vfdAllDialog';
    allDialog.className = 'vfd-dialog';
    allDialog.innerHTML = '<div class="vfd-dialog-shell">'
      + '<div class="vfd-dialog-head"><div class="vfd-dialog-title"><h2>Каталог ЧРП: приводы, токи и режимы перегрузки</h2><p id="vfdAllCount"></p></div>'
      + '<button type="button" class="vfd-dialog-close" data-vfd-close-all aria-label="Закрыть окно">✕</button></div>'
      + '<div class="vfd-dialog-search"><input type="search" id="vfdAllSearch" placeholder="Поиск по производителю, серии, модели, артикулу…" autocomplete="off" aria-label="Поиск по каталогу ЧРП"></div>'
      + '<div class="vfd-catalog vfd-dialog-body" id="vfdAllBody"></div>'
      + '<div class="vfd-dialog-foot"><span id="vfdAllFoot"></span><span class="catalog-pick-summary" data-catalog-pick-count="vfd_catalog"></span><button type="button" data-vfd-more>Показать ещё</button></div>'
      + '</div>';
    document.body.appendChild(allDialog);
    allDialog.addEventListener('click', event => { if (event.target === allDialog) allDialog.close(); });
    const search = allDialog.querySelector('#vfdAllSearch');
    if (search) search.addEventListener('input', event => {
      allState.search = event.target.value;
      allState.limit = ALL_LIMIT;
      const body = allDialog.querySelector('#vfdAllBody');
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
    const search = dlg.querySelector('#vfdAllSearch');
    if (search) search.value = allState.search;
    paintAll();
    if (!dlg.open) dlg.showModal();
    const body = dlg.querySelector('#vfdAllBody');
    if (body) body.scrollTop = allState.scroll || 0;
  }
  function ensureDetailDialog(){
    if (detailDialog || typeof document === 'undefined') return detailDialog;
    detailDialog = document.createElement('dialog');
    detailDialog.id = 'vfdDetailDialog';
    detailDialog.className = 'vfd-dialog vfd-detail-dialog';
    detailDialog.innerHTML = '<div class="vfd-dialog-shell">'
      + '<div class="vfd-dialog-head"><div class="vfd-dialog-title"><h2 id="vfdDetailTitle"></h2><p id="vfdDetailSub"></p></div>'
      + '<button type="button" class="vfd-dialog-close" data-vfd-close-detail aria-label="Закрыть окно">✕</button></div>'
      + '<div class="vfd-catalog vfd-dialog-body" id="vfdDetailBody"></div>'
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
    dlg.querySelector('#vfdDetailTitle').textContent = title;
    dlg.querySelector('#vfdDetailSub').textContent = sub || '';
    dlg.querySelector('#vfdDetailBody').innerHTML = html;
    if (!dlg.open) dlg.showModal();
  }
  function closeDialogs(){
    if (allDialog && allDialog.open) {
      const body = allDialog.querySelector('#vfdAllBody');
      allState.scroll = body ? body.scrollTop : 0;
      allDialog.close();
    }
    if (detailDialog && detailDialog.open) detailDialog.close();
  }
  function detailHtml(api, row){
    const src = (api.vfdSources ? api.vfdSources() : []).find(s => s.key === row.source_key);
    const rows = [
      ['Производитель', row.manufacturer], ['Серия', row.series], ['Модель', row.model],
      ['Мощность, кВт', fmt(row.rated_power_kw, 3)], ['Выходной ток, А', fmt(row.rated_output_current_a, 2)],
      ['Напряжение сети, В', fmt(row.supply_voltage_v, 0)], ['Режим перегрузки', row.overload_mode],
      ['Артикул', row.article || '—'], ['Статус', api.statusLabel ? api.statusLabel(row.status) : row.status],
      ['source_key', row.source_key], ['Дата проверки', row.verificationDate || '—'],
      ['Документ-источник', src ? src.title + (src.quality ? ' (' + src.quality + ')' : '') : '—']
    ];
    const body = rows.map(([l, val]) => `<tr><td>${esc(l)}</td><td>${esc(val == null || val === '' ? '—' : val)}</td></tr>`).join('');
    return `<div class="vfd-detail-table"><table><colgroup><col style="width:32%"><col style="width:68%"></colgroup><tbody>${body}</tbody></table></div>`
      + (row.evidence ? `<p class="th"><b>Выдержка из каталога:</b> ${esc(row.evidence)}</p>` : '')
      + '<p class="th">Подбор ЧРП выполняйте по выходному току при фактическом напряжении сети с учётом режима перегрузки (LO/HO/HD/ND), температуры, высоты и частоты ШИМ; проверяйте защиту входной цепи и координацию с двигателем.</p>';
  }
  function showDetail(api, key){
    const row = findRow(api, key);
    if (!row) return;
    closeDialogs();
    openDetail(row.model || row.series, [row.manufacturer, row.series, fmt(row.supply_voltage_v, 0) + ' В', fmt(row.rated_power_kw, 2) + ' кВт'].filter(Boolean).join(' · '), detailHtml(api, row));
  }
  function showAnalogues(api, key){
    const row = findRow(api, key);
    if (!row) return;
    const items = analoguesFor(row, 50);
    const html = items.length
      ? `<p class="th">Похожие по напряжению, мощности и току позиции для «${esc(row.model)}» (${esc(row.manufacturer)}, ${fmt(row.supply_voltage_v, 0)} В, ${fmt(row.rated_power_kw, 2)} кВт, ${fmt(row.rated_output_current_a, 1)} А). Совпадение параметров не подтверждает прямую замену: проверяйте режим перегрузки, артикул и условия эксплуатации. Показано ${Math.min(50, items.length)} из ${items.length}.</p>`
        + '<div class="vfd-detail-table"><table><colgroup><col style="width:12%"><col style="width:12%"><col style="width:15%"><col style="width:7%"><col style="width:7%"><col style="width:6%"><col style="width:17%"><col style="width:8%"><col style="width:16%"></colgroup>'
        + '<thead><tr><th>Производитель</th><th>Серия</th><th>Модель</th><th class="vfd-num">P, кВт</th><th class="vfd-num">I, А</th><th class="vfd-num">U, В</th><th>Перегрузка</th><th class="vfd-num">Близость</th><th>Статус</th></tr></thead><tbody>'
        + items.map(x => `<tr><td>${esc(x.row.manufacturer)}</td><td>${esc(x.row.series)}</td><td><b>${esc(x.row.model)}</b></td><td class="vfd-num">${fmt(x.row.rated_power_kw, 2)}</td><td class="vfd-num">${fmt(x.row.rated_output_current_a, 1)}</td><td class="vfd-num">${fmt(x.row.supply_voltage_v, 0)}</td><td>${esc(x.row.overload_mode || '—')}</td><td class="vfd-num">${fmt(x.similarity * 100, 0)}%</td><td>${esc(api.statusLabel ? api.statusLabel(x.row.status) : x.row.status)}${x.sameSeries ? '<br><small>та же серия</small>' : ''}</td></tr>`).join('')
        + '</tbody></table></div>'
      : `<p class="th">Похожих позиций для «${esc(row.model)}» не найдено.</p>`;
    closeDialogs();
    openDetail('Аналоги ЧРП', [row.model, row.manufacturer].filter(Boolean).join(' · '), html);
  }

  /* ---------------- стили ---------------- */
  const STYLE_ID = 'vfdCatalogStyle';
  function ensureStyle(){
    if (typeof document === 'undefined' || !document.head) return;
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = '.vfd-catalog{margin-top:14px;border:1px solid var(--bd);border-radius:10px;padding:12px}'
      + '.vfd-catalog h3{margin:0 0 6px;font-size:15px}'
      + '.vfd-catalog .vfd-scroll{max-height:520px;overflow:auto;margin-top:8px;border:1px solid var(--bd);border-radius:9px}'
      + '.vfd-catalog table{width:100%;border-collapse:collapse;font-size:12px;table-layout:fixed;background:var(--sf,#fff)}'
      + '.vfd-catalog th,.vfd-catalog td{border-bottom:1px solid var(--bd);padding:4px 6px;text-align:left;vertical-align:top;overflow-wrap:anywhere}'
      + '.vfd-catalog th{position:sticky;top:0;z-index:2;background:var(--bg,#fff);font-weight:600;color:var(--mu)}'
      + '.vfd-catalog td.vfd-num,.vfd-catalog th.vfd-num{text-align:right;white-space:nowrap}'
      + '.vfd-catalog tbody tr:last-child td{border-bottom:0}'
      + '.vfd-catalog .vfd-actions{display:flex;gap:3px;flex-wrap:wrap}'
      + '.vfd-catalog .vfd-actions button{font-size:10.5px;line-height:1.35;padding:1px 5px;border-radius:6px;white-space:nowrap}'
      + '.vfd-catalog .vfd-layout{display:flex;gap:6px;justify-content:flex-end;margin:6px 0 0}'
      + '.vfd-catalog .vfd-layout button{font-size:11px;padding:2px 8px}'
      + '.vfd-catalog .vfd-cards{display:grid;gap:8px;margin-top:8px}'
      + '.vfd-catalog .vfd-card{border:1px solid var(--bd);border-radius:9px;padding:8px 10px}'
      + '.vfd-catalog .vfd-card header{display:flex;gap:8px;align-items:baseline;justify-content:space-between;margin-bottom:6px}'
      + '.vfd-catalog .vfd-card header b{font-size:13px}'
      + '.vfd-catalog .vfd-card header span{color:var(--mu);font-size:11px;text-align:right}'
      + '.vfd-catalog .vfd-card-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:2px 10px}'
      + '.vfd-catalog .vfd-card-pair{display:flex;gap:6px;justify-content:space-between;font-size:11.5px;line-height:1.5}'
      + '.vfd-catalog .vfd-card-pair span{color:var(--mu)}'
      + '.vfd-catalog .vfd-card-pair b{font-weight:600;text-align:right;overflow-wrap:anywhere}'
      + '.vfd-catalog .vfd-detail-table{margin-top:8px;border:1px solid var(--bd);border-radius:9px;overflow:auto}'
      + '.vfd-catalog .vfd-detail-table table{table-layout:fixed}'
      + '.vfd-catalog .vfd-detail-table td:first-child{color:var(--mu)}'
      + '.vfd-dialog{width:min(1180px,97vw);height:min(88vh,900px);max-width:97vw;max-height:90vh;padding:0;border:1px solid var(--bd);border-radius:15px;background:var(--bg);color:var(--tx);box-shadow:0 24px 90px #0006;overflow:hidden;box-sizing:border-box}'
      + '.vfd-dialog::backdrop{background:#101827bb;backdrop-filter:blur(3px)}'
      + '.vfd-dialog-shell{display:grid;grid-template-rows:auto auto minmax(0,1fr) auto;height:100%;min-height:0;background:var(--bg)}'
      + '.vfd-detail-dialog .vfd-dialog-shell{grid-template-rows:auto minmax(0,1fr)}'
      + '.vfd-dialog-head{display:flex;align-items:center;gap:12px;padding:14px 18px;border-bottom:1px solid var(--bd);background:var(--sf)}'
      + '.vfd-dialog-title{min-width:0;flex:1 1 auto}.vfd-dialog-title h2{margin:0;font-size:19px;line-height:1.25}'
      + '.vfd-dialog-title p{margin:3px 0 0;color:var(--mu);font-size:12px}'
      + '.vfd-dialog-close{flex:0 0 auto;min-width:38px;min-height:38px;padding:4px 10px;border:1px solid var(--bd);border-radius:10px;background:var(--sf);color:var(--tx);font-size:16px;line-height:1;cursor:pointer}'
      + '.vfd-dialog-search{display:flex;gap:8px;padding:10px 14px;border-bottom:1px solid var(--bd);background:var(--sf)}'
      + '.vfd-dialog-search input{width:100%;min-width:0;padding:10px 12px;border:1px solid var(--bd);border-radius:9px;background:var(--bg);color:var(--tx);font:inherit;font-size:14px}'
      + '.vfd-dialog .vfd-dialog-body{min-height:0;overflow:auto;margin:0;border:0;border-radius:0;padding:14px clamp(12px,2vw,20px) 20px;background:var(--bg)}'
      + '.vfd-dialog .vfd-catalog{margin:0;border:0;border-radius:0;padding:0}'
      + '.vfd-dialog .vfd-catalog table{font-size:13px}'
      + '.vfd-dialog .vfd-catalog th,.vfd-dialog .vfd-catalog td{padding:8px 10px;vertical-align:top;border-bottom:1px solid var(--bd)}'
      + '.vfd-dialog .vfd-catalog th{background:var(--bg);color:var(--mu);font-weight:600}'
      + '.vfd-dialog .vfd-catalog .vfd-actions{gap:4px}'
      + '.vfd-dialog .vfd-catalog .vfd-actions button{font-size:11.5px;line-height:1.35;padding:3px 8px;border-radius:7px}'
      + '.vfd-dialog-foot{display:flex;gap:10px;align-items:center;justify-content:space-between;padding:10px 16px;border-top:1px solid var(--bd);background:var(--sf);font-size:12px;color:var(--mu)}'
      + '.vfd-dialog-foot button{font-size:12px;padding:7px 12px;border-radius:8px}'
      + '@media(max-width:700px){.vfd-dialog{width:100vw;max-width:100vw;height:100dvh;max-height:100dvh;border-radius:0;border:0;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}.vfd-dialog-head{padding:10px 12px;gap:8px}.vfd-dialog-title h2{font-size:17px}.vfd-dialog-search{padding:8px 10px}.vfd-dialog .vfd-dialog-body{padding:10px 10px 16px}.vfd-dialog .vfd-catalog th,.vfd-dialog .vfd-catalog td{padding:6px 7px;font-size:12px}.vfd-dialog-foot{padding:8px 12px}}';
    document.head.appendChild(style);
  }

  /* ---------------- панель и события ---------------- */
  function panelHtml(){
    return '<section class="vfd-catalog" id="vfdCatalogPanel">'
      + '<h3>Каталог ЧРП: приводы, токи и режимы перегрузки</h3>'
      + '<p class="th">Полный каталог подтверждённых позиций ЧРП: производитель, серия, модель, мощность, выходной ток, напряжение, режим перегрузки, артикул и источник. Фильтры задаются полями выше; «Показать всё» открывает полный список с поиском. Кнопки в строке показывают подробности, аналоги и передают параметры в расчёты фильтра, дросселя и ЧРП.</p>'
      + '<div id="vfdCatalogTable"></div>'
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
    const old = document.getElementById('vfdCatalogPanel');
    if (old) old.remove();
    results.insertAdjacentHTML('afterend', panelHtml());
    renderTable();
  }
  function bindEvents(){
    if (listening || typeof document === 'undefined' || !document.addEventListener) return;
    listening = true;
    const selector = '#panel [data-k="query"],#panel [data-k="mfr"],#panel [data-k="series"],#panel [data-k="volt"],#panel [data-k="powerMin"],#panel [data-k="powerMax"],#panel [data-k="currentMin"]';
    const refresh = () => {
      renderTable();
      if (allDialog && allDialog.open) { allState.limit = ALL_LIMIT; paintAll(); }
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
      if (target.closest('[data-vfd-close-all]')) { event.preventDefault(); if (allDialog) allDialog.close(); return; }
      if (target.closest('[data-vfd-close-detail]')) { event.preventDefault(); if (detailDialog) detailDialog.close(); return; }
      if (target.closest('[data-vfd-more]')) { event.preventDefault(); allState.limit += ALL_LIMIT; paintAll(); return; }
      if (target.closest('[data-vfd-all]')) { event.preventDefault(); openAll(); return; }
      const layoutButton = target.closest('[data-vfd-layout]');
      if (layoutButton) { event.preventDefault(); layout = layoutButton.getAttribute('data-vfd-layout') === 'cards' ? 'cards' : 'table'; renderTable(); return; }
      const api = readyApi();
      if (!api) return;
      const detailButton = target.closest('[data-vfd-detail]');
      if (detailButton) { event.preventDefault(); showDetail(api, detailButton.getAttribute('data-vfd-key')); return; }
      const analogButton = target.closest('[data-vfd-analog]');
      if (analogButton) { event.preventDefault(); showAnalogues(api, analogButton.getAttribute('data-vfd-key')); return; }
      const openButton = target.closest('[data-vfd-open]');
      if (openButton) {
        event.preventDefault();
        const row = findRow(api, openButton.getAttribute('data-vfd-key'));
        const targetId = openButton.getAttribute('data-vfd-open');
        const prefill = prefillFor(targetId, row);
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
      const pMin = f.powerMin, pMax = f.powerMax, iMin = f.currentMin;
      if (pMin > 0 && pMax > 0 && pMin > pMax) return [['Ошибка ввода', 'Нижняя граница мощности больше верхней', '', 'bad']];
      if (f.volt && !VOLT_OPTIONS.some(o => o[0] === f.volt)) return [['Ошибка ввода', 'Выберите напряжение из списка', '', 'bad']];
      if (f.mfr && !MFR_OPTIONS.some(o => o[0] === f.mfr)) return [['Ошибка ввода', 'Выберите производителя из списка', '', 'bad']];
      const api = readyApi();
      if (!api) return [['Каталог ЧРП', 'Данные каталога ещё не загружены. Откройте инструмент заново.', '', 'warn']];
      const found = filterItems(f);
      const rows = [['Каталог ЧРП', '324 подтверждённые позиции в 8 семействах', ''], ['Найдено', found.length, 'записей']];
      const filters = [];
      if (f.query) filters.push('поиск: ' + f.query);
      if (f.mfr) filters.push('производитель: ' + f.mfr);
      if (f.series) filters.push('серия: ' + f.series);
      if (f.volt) filters.push('напряжение: ' + f.volt + ' В');
      if (pMin > 0) filters.push('P ≥ ' + fmt(pMin, 2) + ' кВт');
      if (pMax > 0) filters.push('P ≤ ' + fmt(pMax, 2) + ' кВт');
      if (iMin > 0) filters.push('I ≥ ' + fmt(iMin, 1) + ' А');
      if (filters.length) rows.push(['Фильтры', filters.join('; '), '']);
      if (!found.length) rows.push(['Результат', 'Ничего не найдено. Измените фильтры.', '', 'warn']);
      else {
        found.slice(0, 20).forEach(row => rows.push([row.manufacturer + ' ' + row.series, [row.model, fmt(row.rated_power_kw, 2) + ' кВт', fmt(row.rated_output_current_a, 1) + ' А', fmt(row.supply_voltage_v, 0) + ' В', row.overload_mode, row.article].filter(Boolean).join(' · '), '']));
        if (found.length > 20) rows.push(['Показаны первые 20 из ' + found.length, 'Откройте панель каталога или «Показать всё» для полного списка.', '']);
      }
      rows.push(['Статус данных', 'Все позиции verified с source_key и датой; подбор ЧРП выполняйте по току при фактическом напряжении и режиму перегрузки.', '', 'warn']);
      return rows;
    } catch (error) {
      return [['Ошибка', 'Не удалось построить выборку: ' + String(error && error.message || error), '', 'bad']];
    }
  }

  const TOOL = {
    id: 'vfd_catalog',
    s: 'mot',
    w: 1,
    n: 'Каталог ЧРП: приводы, токи и режимы перегрузки',
    y: 'каталог чрп vfd преобразователи частоты приводы ток мощность напряжение siemens g120c abb acs580 schneider atv320 eaton dg1 iek ekf delta c2000 dastech d12 аналоги подбор',
    lazyData: {script: 'protection-devices-data.js', global: 'EAProtectionDevicesData'},
    f: [
      ['query', 'Поиск по производителю, серии, модели, артикулу, перегрузке', '', '', 't'],
      ['mfr', 'Производитель', '', '', MFR_OPTIONS],
      ['series', 'Серия (часть названия)', '', '', 't'],
      ['volt', 'Напряжение сети', '', '', VOLT_OPTIONS],
      ['powerMin', 'Мощность от, кВт (0 — без ограничения)', 0, 'кВт'],
      ['powerMax', 'Мощность до, кВт (0 — без ограничения)', 0, 'кВт'],
      ['currentMin', 'Выходной ток от, А (0 — без ограничения)', 0, 'А']
    ],
    fn: summary,
    th: 'Каталог ЧРП ElectroAssist: 324 подтверждённые позиции (статус verified, source_key, дата проверки и выдержка) в 8 семействах — ABB ACS580-01, Schneider Electric ATV320, Siemens SINAMICS G120C, Eaton PowerXL DG1, IEK CONTROL L620/H800/C600, EKF PROxima Vector VT100, Delta C2000 Plus, Dastech D12-S2. Выбирать привод следует по выходному току при фактическом напряжении сети с учётом режима перегрузки (LO/HO/HD/ND/CT/VT), дерейтинга и защиты входной цепи; совпадение мощности из названия модели не заменяет проверку по каталогу.',
    t: [
      [{}, 1, 324, 0],
      [{mfr: 'ABB'}, 1, 48, 0],
      [{powerMin: 10, powerMax: 1}, 0, 'Нижняя граница мощности больше верхней', 0]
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
    const api = readyApi();
    const rows = entries.map(({payload: row}) => [
      row.manufacturer || '—',
      row.series || '—',
      row.model || '—',
      fmt(row.rated_power_kw, 2),
      fmt(row.rated_output_current_a, 1),
      fmt(row.supply_voltage_v, 0),
      row.overload_mode || '—',
      row.article || '—',
      api && api.statusLabel ? api.statusLabel(row.status) : row.status
    ]);
    return [{
      title: 'Каталог ЧРП',
      summary: `Выбрано строк: ${rows.length}`,
      columns: ['Производитель', 'Серия', 'Модель', 'P, кВт', 'I вых, А', 'U, В', 'Перегрузка', 'Артикул', 'Статус'],
      rows
    }];
  }

  return {
    tools: [TOOL.id], tool: TOOL, prefill: PREFILL, prefillOrder: PREFILL_ORDER,
    filterItems, prefillFor, analoguesFor, summary, mount, readFilters, selectedCatalog, selection: picker, items: filterItems
  };
});
