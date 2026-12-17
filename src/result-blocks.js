/* ElectroAssist — дополнительные блоки под результатами расчётов:
 * нормативная основа, близкие кабели из каталога и близкие электродвигатели.
 * Расчётные функции T.fn() не изменяются: блоки строятся в UI по значениям
 * полей и строкам результата, данные каталогов загружаются лениво. */
(function(root, factory){
  const api = factory(root);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.EAResultBlocks = api;
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this), function(root){
  'use strict';

  const STYLE_ID = 'resultBlocksStyle';
  const CABLE_TOOLS = new Set(['cable_sizing_full', 'cablemulti', 'cablebybreaker', 'cablebydrop', 'cablelength']);
  const MOTOR_TOOLS = new Set(['motor', 'motor_select', 'motor_current_power', 'motor_starter_select', 'thermal_relay_select', 'motor_mpcb_select']);

  function esc(value){
    return String(value === null || value === undefined ? '' : value)
      .replace(/[&<>"]/g, ch => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[ch]));
  }
  function num(value){
    if (typeof value === 'number') return value;
    if (value === null || value === undefined || value === '') return NaN;
    return Number(String(value).replace(',', '.'));
  }
  function fmt(value, digits){
    const x = num(value);
    if (!Number.isFinite(x)) return '—';
    return x.toLocaleString('ru', {maximumFractionDigits: digits === undefined ? 2 : digits});
  }
  function rowNumber(rows, re){
    for (const row of rows || []) {
      if (row && re.test(String(row[0] || '')) && typeof row[1] === 'number' && Number.isFinite(row[1])) return row[1];
    }
    return null;
  }

  function ensureStyle(){
    if (typeof document === 'undefined' || !document.head) return;
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = '.rb-blocks{margin-top:14px;display:grid;gap:10px}'
      + '.rb-block{border:1px solid var(--bd);border-radius:12px;background:var(--sf);overflow:hidden;text-align:left}'
      + '.rb-block>summary{cursor:pointer;list-style:none;padding:10px 12px;font-weight:600;font-size:13px;line-height:1.4;color:var(--tx);display:flex;gap:8px;align-items:baseline}'
      + '.rb-block>summary::-webkit-details-marker{display:none}'
      + '.rb-block>summary::before{content:"▸";color:var(--ac);font-size:13px;flex:0 0 auto;transition:transform .15s}'
      + '.rb-block[open]>summary::before{transform:rotate(90deg)}'
      + '.rb-block>summary small{color:var(--mu);font-weight:400;font-size:11.5px;margin-left:auto}'
      + '.rb-body{padding:0 12px 12px;border-top:1px solid var(--bd)}'
      + '.rb-note{font-size:12px;color:var(--mu);line-height:1.5;margin:8px 0}'
      + '.rb-scroll{overflow:auto;margin-top:8px;border:1px solid var(--bd);border-radius:9px}'
      + '.rb-table{width:100%;border-collapse:collapse;font-size:12px;background:var(--sf)}'
      + '.rb-table th,.rb-table td{padding:6px 8px;border-bottom:1px solid var(--bd);text-align:left;vertical-align:top;overflow-wrap:anywhere}'
      + '.rb-table th{color:var(--mu);font-weight:600;white-space:nowrap;background:var(--bg)}'
      + '.rb-table tbody tr:last-child td{border-bottom:0}'
      + '.rb-table td.rb-num,.rb-table th.rb-num{text-align:right;white-space:nowrap}'
      + '.rb-table td:first-child{white-space:nowrap}'
      + '.rb-table button{font-size:11px;padding:2px 7px;border-radius:7px;white-space:nowrap}'
      + '.rb-empty{padding:10px 0;color:var(--mu);font-size:13px}'
      + '.rb-norm-list{margin:6px 0 0;padding-left:20px;font-size:12px;line-height:1.5}'
      + '.rb-norm-list li{margin:4px 0}'
      + '.rb-norm-list .rb-missing{color:var(--er)}'
      + '@media(max-width:600px){.rb-block>summary{font-size:12.5px}.rb-table th,.rb-table td{padding:5px 6px}}';
    document.head.appendChild(style);
  }

  /* ------------------------------------------------------ нормативная основа */

  function normativeBlock(t, v){
    if (!t || t.s === 'faults') return null;
    const N = root.EANormative;
    if (!N) return null;
    let status = null;
    try {
      const TP = root.EANormativeToolProfiles;
      status = TP && typeof TP.statusFor === 'function' ? TP.statusFor(t, v) : null;
    } catch (_) { status = null; }
    if (!status && typeof N.status === 'function') {
      try { status = N.status(t); } catch (_) { status = null; }
    }
    let cls = null;
    if (typeof N.normativeClass === 'function') {
      try { cls = N.normativeClass(t); } catch (_) { cls = null; }
    }
    if (!status && !cls) return null;
    const classLabel = cls === 'linked' ? 'связан с нормативом'
      : cls === 'norm-free' ? 'нормативно не нормируется'
      : cls === 'gap' ? 'пробел нормативного источника'
      : cls === 'unclassified' ? 'классификация не выполнена' : 'нормативная основа';
    const profile = (status && status.profile && status.profile.label) || '';
    const standards = (status && Array.isArray(status.standards)) ? status.standards : [];
    const requirements = (status && Array.isArray(status.requirements)) ? status.requirements : [];
    const message = (status && status.message) || '';
    const revision = (status && status.revision) || '';
    let body = '';
    if (message) body += `<p class="rb-note">${esc(message)}</p>`;
    if (revision) body += `<p class="rb-note">Редакция встроенных данных: ${esc(revision)}.</p>`;
    if (status && (status.manualTable || status.manualCriteria)) {
      body += `<p class="rb-note">В расчёте используются пользовательские данные${status.manualTable ? ': таблица допустимого тока' : ''}${status.manualCriteria ? (status.manualTable ? '; ' : ': ') + 'дополнительные критерии' : ''}.</p>`;
    }
    if (requirements.length) {
      body += `<p class="rb-note"><b>Затрагиваемые проверки:</b> ${esc(requirements.map(q => q.label || q).join('; '))}.</p>`;
    }
    if (standards.length) {
      body += '<ul class="rb-norm-list">' + standards.map(q =>
        `<li class="${q.missing ? 'rb-missing' : ''}"><b>${esc(q.standard || '')}</b>${q.scope ? ' — ' + esc(q.scope) : ''}${q.clauses ? '. <span>' + esc(q.clauses) + '</span>' : ''}${q.embedded ? '<br><small>' + esc(q.embedded) + '</small>' : ''}${q.missing ? ' — в базе отсутствует, результат не подтверждён' : ''}</li>`
      ).join('') + '</ul>';
    }
    body += '<p class="rb-note">Нормативная справка приведена для выбранного профиля; перед применением сверяйте действующую редакцию документа, пункт/таблицу и условия конкретной установки.</p>';
    return {
      cls, classLabel,
      html: `<details class="rb-block rb-normative"><summary>Нормативная основа: ${esc(profile || 'профиль не выбран')} · ${esc(classLabel)}</summary><div class="rb-body">${body}</div></details>`
    };
  }

  /* ------------------------------------------------------ близкие кабели */

  function mapInsulation(value){
    const raw = String(value || '').trim().toLowerCase();
    if (raw === 'pvc') return 'pvc';
    if (raw === 'xlpe') return 'xlpe';
    if (raw === 'lshz' || raw === 'ls') return 'lshz';
    if (raw === 'epr' || raw === 'rubber') return raw === 'epr' ? 'epr' : 'rubber';
    if (raw === 'paper') return 'paper';
    return null;
  }

  function cableCriteria(t, v, rows){
    if (!t || !CABLE_TOOLS.has(t.id)) return null;
    v = v || {};
    let section = null;
    if (t.id === 'cable_sizing_full') {
      section = rowNumber(rows, /^Минимальное сечение по расчёту/);
    } else if (t.id === 'cablemulti') {
      section = rowNumber(rows, /^Минимальное найденное сечение/) || rowNumber(rows, /сечение/i);
    } else if (t.id === 'cablebybreaker') {
      section = rowNumber(rows, /^Предварительное сечение/);
    } else if (t.id === 'cablebydrop' || t.id === 'cablelength') {
      section = num(v.S);
    }
    if (!Number.isFinite(section) || section <= 0) return null;
    const matRaw = String(v.mat || 'cu').toLowerCase();
    const mat = (matRaw === 'cu' || matRaw === 'al') ? matRaw : null;
    const insRaw = t.id === 'cable_sizing_full' ? v.insulation : v.insul;
    const ins = mapInsulation(insRaw);
    let cores = null;
    if (t.id === 'cable_sizing_full') {
      const c = num(v.cores);
      if (Number.isFinite(c) && c > 0 && Math.round(c) === c) cores = c;
    }
    let method = '';
    if (t.id === 'cable_sizing_full') method = String(v.method || '');
    else if (t.id === 'cablebybreaker') method = String(v.install || '') === 'ground' ? 'D2' : '';
    return {section, mat, ins, cores, ukv: null, method, toolId: t.id};
  }

  function rankRelatedCables(candidates, criteria, limit){
    const max = limit || 6;
    const target = criteria.section;
    if (!Number.isFinite(target) || target <= 0) return [];
    const scored = [];
    const seen = new Set();
    for (const c of candidates || []) {
      if (!c || !Number.isFinite(num(c.sec)) || num(c.sec) <= 0) continue;
      if (criteria.mat && c.mat !== criteria.mat) continue;
      if (criteria.ins && c.ins !== criteria.ins) continue;
      if (criteria.cores && c.cores !== criteria.cores) continue;
      if (criteria.ukv !== null && criteria.ukv !== undefined && c.ukv !== null && c.ukv !== undefined && Math.abs(num(c.ukv) - criteria.ukv) > 0.001) continue;
      const sec = num(c.sec);
      const key = [c.pid || '', sec, c.cores == null ? '' : c.cores, c.display || ''].join('|');
      if (seen.has(key)) continue;
      seen.add(key);
      scored.push({c, sec, above: sec >= target ? 0 : 1, diff: Math.abs(sec - target)});
    }
    scored.sort((a, b) => a.above - b.above || a.diff - b.diff || String(a.c.m || '').localeCompare(String(b.c.m || ''), 'ru') || (a.c.cores || 0) - (b.c.cores || 0));
    return scored.slice(0, max).map(x => x.c);
  }

  function fromIndex(index, criteria, limit){
    if (!index || !Array.isArray(index.products) || !Array.isArray(index.variants)) return [];
    const products = index.products;
    const target = criteria.section;
    const scored = [];
    const seen = new Set();
    for (const row of index.variants) {
      const p = products[row[0]];
      if (!p) continue;
      const mat = p[4] || null;
      const ins = p[5] || null;
      if (criteria.mat && mat !== criteria.mat) continue;
      if (criteria.ins && ins !== criteria.ins) continue;
      if (criteria.cores && row[1] !== criteria.cores) continue;
      const sec = num(row[2]);
      if (!Number.isFinite(sec) || sec <= 0) continue;
      const ukv = row[3] == null ? null : num(row[3]);
      if (criteria.ukv !== null && criteria.ukv !== undefined && ukv !== null && Math.abs(ukv - criteria.ukv) > 0.001) continue;
      const key = [p[0], sec, row[1] == null ? '' : row[1], row[8] || ''].join('|');
      if (seen.has(key)) continue;
      seen.add(key);
      scored.push({
        sec, above: sec >= target ? 0 : 1, diff: Math.abs(sec - target), marking: String(p[1] || ''),
        candidate: {
          pid: p[0], m: p[1] || '', fam: p[2] || '', catId: p[3] || '', mat, ins, cls: p[6] || null,
          k: p[7] == null ? null : p[7], tmax: p[8] == null ? null : p[8], std: p[9] || '',
          cores: row[1], sec, ukv, od: row[4], mass: row[5], r20: row[6], x: row[7], display: row[8] || ''
        }
      });
    }
    scored.sort((a, b) => a.above - b.above || a.diff - b.diff || a.marking.localeCompare(b.marking, 'ru') || (a.candidate.cores || 0) - (b.candidate.cores || 0));
    const out = [];
    for (const item of scored) {
      out.push(item.candidate);
      if (out.length >= (limit || 6)) break;
    }
    return out;
  }

  function izForResult(candidate, criteria){
    const panel = root.EACableCatalogPanel;
    if (!panel || typeof panel.izFor !== 'function') return null;
    try { return panel.izFor(candidate, criteria.method || '').value; } catch (_) { return null; }
  }

  function cableTableHtml(candidates, criteria){
    if (!candidates.length) return '<div class="rb-empty">Подходящих исполнений рядом с расчётным сечением не найдено.</div>';
    const rows = candidates.map(c => {
      const iz = izForResult(c, criteria);
      return `<tr><td><b>${esc(c.m)}</b></td><td>${esc(c.fam || '')}</td><td>${esc(c.display || '')}</td>`
        + `<td class="rb-num">${fmt(c.sec, 3)}</td><td class="rb-num">${c.ukv == null ? '—' : fmt(c.ukv, 2)}</td>`
        + `<td class="rb-num">${c.od == null ? '—' : fmt(c.od, 1)}</td><td class="rb-num">${c.r20 == null ? '—' : fmt(c.r20, 3)}</td>`
        + `<td class="rb-num">${c.x == null ? '—' : fmt(c.x, 3)}</td><td class="rb-num">${iz == null ? '—' : fmt(iz, 0)}</td>`
        + `<td>${esc(c.std || '')}</td><td><button type="button" data-rb-open-tool="cable_catalog" data-rb-query="${esc(c.m)}">В каталог</button></td></tr>`;
    }).join('');
    return '<div class="rb-scroll"><table class="rb-table"><thead><tr><th>Марка</th><th>Семейство</th><th>Исполнение</th>'
      + '<th class="rb-num">S, мм²</th><th class="rb-num">U, кВ</th><th class="rb-num">Ø, мм</th><th class="rb-num">R₂₀</th><th class="rb-num">X</th><th class="rb-num">Iz, А</th><th>Стандарт</th><th></th></tr></thead><tbody>'
      + rows + '</tbody></table></div>';
  }

  function cableSummary(criteria){
    const parts = [`ориентир S = ${fmt(criteria.section, 3)} мм²`];
    if (criteria.mat) parts.push(criteria.mat === 'cu' ? 'медь' : 'алюминий');
    if (criteria.ins) parts.push('изоляция ' + criteria.ins.toUpperCase());
    if (criteria.cores) parts.push(criteria.cores + ' жил');
    return parts.join(' · ');
  }

  let cableIndexWaiters = null;
  function ensureCableIndex(callback){
    if (root.EACableCatalogIndex) { callback(root.EACableCatalogIndex); return; }
    if (typeof require === 'function') {
      try { require('./cable-catalog-index.js'); } catch (_) { /* данные могут отсутствовать в урезанной сборке */ }
      if (root.EACableCatalogIndex) { callback(root.EACableCatalogIndex); return; }
    }
    if (typeof document === 'undefined') { callback(null); return; }
    if (cableIndexWaiters) { cableIndexWaiters.push(callback); return; }
    cableIndexWaiters = [callback];
    const script = document.createElement('script');
    script.src = 'cable-catalog-index.js';
    script.async = true;
    const finish = ok => {
      const list = cableIndexWaiters || [];
      cableIndexWaiters = null;
      list.forEach(fn => { try { fn(ok ? root.EACableCatalogIndex : null); } catch (error) { console.error(error); } });
    };
    script.onload = () => finish(true);
    script.onerror = () => finish(false);
    (document.head || document.body || document.documentElement).appendChild(script);
  }

  function tauriInvoke(){
    const tauri = root && root.__TAURI__;
    if (tauri && tauri.core && typeof tauri.core.invoke === 'function') return tauri.core.invoke.bind(tauri.core);
    return null;
  }

  function paintCableBlock(body, candidates, criteria){
    body.innerHTML = `<p class="rb-note"><b>Близкие типоразмеры:</b> ${esc(cableSummary(criteria))}. Это справочные варианты из каталога рядом с расчётным сечением, а не автоматический выбор; проверяйте допустимый ток, способ прокладки, напряжение и паспорт изготовителя.</p>`
      + cableTableHtml(candidates, criteria);
  }

  function appendCableBlock(host, t, v, rows){
    const criteria = cableCriteria(t, v, rows);
    if (!criteria) return;
    const details = document.createElement('details');
    details.className = 'rb-block rb-cables';
    details.open = true;
    details.innerHTML = `<summary>Близкие кабели из каталога<small>${esc(cableSummary(criteria))}</small></summary><div class="rb-body"><div class="rb-empty">Загрузка каталога…</div></div>`;
    host.appendChild(details);
    const body = details.querySelector('.rb-body');
    const invoke = tauriInvoke();
    const loadWeb = () => ensureCableIndex(index => {
      if (!index) { if (body) body.innerHTML = '<div class="rb-empty">Индекс кабелей не загружен.</div>'; return; }
      const candidates = fromIndex(index, criteria, 6);
      if (body) paintCableBlock(body, candidates, criteria);
    });
    if (invoke) {
      let pending;
      try {
        pending = invoke('cable_catalog_related', {
          section: criteria.section, mat: criteria.mat, ins: criteria.ins,
          cores: criteria.cores, ukv: criteria.ukv, limit: 90
        });
      } catch (_) { loadWeb(); return; }
      Promise.resolve(pending).then(payload => {
        const parsed = typeof payload === 'string' ? JSON.parse(payload) : payload;
        const rowsOut = Array.isArray(parsed) ? parsed : [];
        if (body) paintCableBlock(body, rankRelatedCables(rowsOut, criteria, 6), criteria);
      }).catch(() => { if (body) body.innerHTML = '<div class="rb-empty">Загрузка каталога…</div>'; loadWeb(); });
      return;
    }
    loadWeb();
  }

  /* ------------------------------------------------------ близкие двигатели */

  function motorCriteria(t, v, rows){
    if (!t || !MOTOR_TOOLS.has(t.id)) return null;
    v = v || {};
    let powerKw = null, currentA = null, speed = null;
    if (t.id === 'motor') {
      powerKw = num(v.P);
      currentA = rowNumber(rows, /^Номинальный ток/);
      speed = num(v.n);
    } else if (t.id === 'motor_select') {
      powerKw = rowNumber(rows, /^Ближайшая стандартная мощность/) || num(v.Pload);
      currentA = rowNumber(rows, /^Оценочный номинальный ток/);
      speed = rowNumber(rows, /^Синхронная скорость/) || num(v.poles) * 250;
    } else if (t.id === 'motor_current_power') {
      powerKw = rowNumber(rows, /^Мощность на валу/) || num(v.P);
      currentA = rowNumber(rows, /^Расчётный ток/) || num(v.I);
      speed = null;
    } else if (t.id === 'motor_starter_select') {
      powerKw = num(v.P);
      currentA = rowNumber(rows, /^Расчётный номинальный ток/);
      speed = null;
    } else if (t.id === 'thermal_relay_select' || t.id === 'motor_mpcb_select') {
      currentA = num(v.I) || rowNumber(rows, /^Ток двигателя/);
      speed = null;
    }
    if (!(powerKw > 0) && !(currentA > 0)) return null;
    return {powerKw: powerKw > 0 ? powerKw : null, currentA: currentA > 0 ? currentA : null, speed: speed > 0 ? speed : null, toolId: t.id};
  }

  function motorData(){
    if (root.EAMotorCatalogData) return root.EAMotorCatalogData;
    if (typeof require === 'function') {
      try { return require('./motor-catalog-data.js'); } catch (_) { /* ignore */ }
    }
    return null;
  }

  function rankRelatedMotors(items, criteria, limit){
    const max = limit || 6;
    if (!Array.isArray(items) || !criteria) return [];
    const usePower = criteria.powerKw > 0;
    const scored = [];
    for (const item of items) {
      if (!item || !item.m) continue;
      const p = num(item.P), i = num(item.I), n = num(item.n);
      let metric = null;
      if (usePower) {
        if (!(p > 0)) continue;
        const d = Math.abs(p - criteria.powerKw) / Math.max(p, criteria.powerKw);
        metric = d;
      } else {
        if (!(i > 0)) continue;
        const d = Math.abs(i - criteria.currentA) / Math.max(i, criteria.currentA);
        metric = d;
      }
      if (criteria.speed > 0 && n > 0) metric += Math.min(0.35, Math.abs(n - criteria.speed) / Math.max(n, criteria.speed) * 0.35);
      scored.push({item, metric, p: p || 0, n: n || 0});
    }
    scored.sort((a, b) => a.metric - b.metric || a.p - b.p || String(a.item.m).localeCompare(String(b.item.m), 'ru'));
    return scored.slice(0, max).map(x => x.item);
  }

  function motorSummary(criteria){
    const parts = [];
    if (criteria.powerKw) parts.push(`P ≈ ${fmt(criteria.powerKw, 2)} кВт`);
    if (criteria.currentA) parts.push(`I ≈ ${fmt(criteria.currentA, 2)} А`);
    if (criteria.speed) parts.push(`n ≈ ${fmt(criteria.speed, 0)} об/мин`);
    return parts.join(' · ');
  }

  function motorTableHtml(items, data){
    if (!items.length) return '<div class="rb-empty">Похожих двигателей в каталоге не найдено.</div>';
    const seriesMap = new Map(((data && data.series) || []).map(s => [s.id, s.label || s.id]));
    const rows = items.map(item =>
      `<tr><td><b>${esc(item.m)}</b></td><td>${esc(seriesMap.get(item.s) || item.s || '')}</td>`
      + `<td class="rb-num">${fmt(item.P, 3)}</td><td class="rb-num">${item.n ? fmt(item.n, 0) : '—'}</td>`
      + `<td class="rb-num">${item.I ? fmt(item.I, 2) : '—'}</td><td class="rb-num">${item.U ? fmt(item.U, 0) : '—'}</td>`
      + `<td class="rb-num">${item.Z == null ? '—' : item.Z}</td><td>${esc(item.y || '—')}</td>`
      + `<td class="rb-num">${item.w == null ? '—' : item.w}</td><td class="rb-num">${item.d == null ? '—' : fmt(item.d, 3)}</td>`
      + `<td><button type="button" data-rb-open-tool="motor_catalog" data-rb-query="${esc(item.m)}">В каталог</button></td></tr>`).join('');
    return '<div class="rb-scroll"><table class="rb-table"><thead><tr><th>Модель</th><th>Серия</th>'
      + '<th class="rb-num">P, кВт</th><th class="rb-num">n, об/мин</th><th class="rb-num">I, А</th><th class="rb-num">U, В</th>'
      + '<th class="rb-num">Z</th><th>y</th><th class="rb-num">w</th><th class="rb-num">d, мм</th><th></th></tr></thead><tbody>'
      + rows + '</tbody></table></div>';
  }

  function appendMotorBlock(host, t, v, rows){
    const criteria = motorCriteria(t, v, rows);
    if (!criteria) return;
    const data = motorData();
    const details = document.createElement('details');
    details.className = 'rb-block rb-motors';
    details.open = true;
    details.innerHTML = `<summary>Близкие электродвигатели из справочника<small>${esc(motorSummary(criteria))}</small></summary>`
      + '<div class="rb-body"></div>';
    host.appendChild(details);
    const body = details.querySelector('.rb-body');
    if (!data || !Array.isArray(data.items)) {
      if (body) body.innerHTML = '<div class="rb-empty">Справочник двигателей не загружен.</div>';
      return;
    }
    const items = rankRelatedMotors(data.items, criteria, 6);
    if (body) {
      body.innerHTML = `<p class="rb-note"><b>Похожие двигатели:</b> ${esc(motorSummary(criteria))}. Подбор ориентировочный по каталогу справочника обмотчика; проверяйте мощность, обороты, ток и напряжение по шильдику и паспорту конкретного двигателя.</p>`
        + motorTableHtml(items, data);
    }
  }

  /* --------------------------------------------------------------- рендер */

  function render(t, v, rows, host){
    if (typeof document === 'undefined' || !host || !t || t.s === 'faults') return;
    ensureStyle();
    const old = host.querySelector('.rb-blocks');
    if (old) old.remove();
    const wrap = document.createElement('div');
    wrap.className = 'rb-blocks';
    host.appendChild(wrap);
    try {
      const norm = normativeBlock(t, v);
      if (norm) wrap.insertAdjacentHTML('beforeend', norm.html);
    } catch (error) { console.error(error); }
    try { appendCableBlock(wrap, t, v, rows); } catch (error) { console.error(error); }
    try { appendMotorBlock(wrap, t, v, rows); } catch (error) { console.error(error); }
  }

  if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('click', event => {
      const button = event.target && event.target.closest ? event.target.closest('[data-rb-open-tool]') : null;
      if (!button) return;
      event.preventDefault();
      const id = button.getAttribute('data-rb-open-tool');
      const query = button.getAttribute('data-rb-query') || '';
      if (typeof root.openTool === 'function') root.openTool(id, {query});
    });
  }

  return {
    render, normativeBlock, cableCriteria, rankRelatedCables, fromIndex,
    motorCriteria, rankRelatedMotors, ensureStyle
  };
});
