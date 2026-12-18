/* ElectroAssist — дополнительные блоки под результатами расчётов:
 * нормативная основа, близкие кабели и электродвигатели из каталогов,
 * тепловые реле и пускатели. Расчётные функции T.fn() не изменяются:
 * блоки строятся в UI по значениям полей и строкам результата, данные
 * каталогов загружаются лениво. */
(function(root, factory){
  const api = factory(root);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.EAResultBlocks = api;
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this), function(root){
  'use strict';

  const STYLE_ID = 'resultBlocksStyle';
  const CABLE_TOOLS = new Set(['quick', 'cable_sizing_full', 'cablemulti', 'cablebybreaker', 'cablebywire', 'cablebydrop', 'cablelength']);
  const MOTOR_TOOLS = new Set(['motor', 'motor_select', 'motor_current_power', 'motor_starter_select', 'thermal_relay_select', 'motor_mpcb_select']);
  const PROTECTION_TOOLS = new Set(['motor_starter_select', 'motor_reversing_starter', 'thermal_relay_select']);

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
  function rowText(rows, re){
    for (const row of rows || []) {
      if (row && re.test(String(row[0] || '')) && row[1] !== null && row[1] !== undefined && String(row[1]).trim()) return String(row[1]).trim();
    }
    return '';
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
    } else if (t.id === 'quick') {
      section = rowNumber(rows, /^Сечение$/);
    } else if (t.id === 'cablebywire') {
      section = num(v.S);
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

  /* ---- расширенный индекс каталога для блоков под другими расчётами ---- */

  const indexRecordsCache = new WeakMap();
  function recordsFromIndex(index){
    if (!index || !Array.isArray(index.products) || !Array.isArray(index.variants)) return [];
    const cached = indexRecordsCache.get(index);
    if (cached) return cached;
    const out = [];
    for (const row of index.variants) {
      const p = index.products[row[0]];
      if (!p) continue;
      const sec = num(row[2]);
      if (!Number.isFinite(sec) || sec <= 0) continue;
      out.push({
        pid: p[0], m: p[1] || '', fam: p[2] || '', catId: p[3] || '', mat: p[4] || null, ins: p[5] || null,
        cls: p[6] || null, k: p[7] == null ? null : num(p[7]), tmax: p[8] == null ? null : num(p[8]), std: p[9] || '',
        screen: p[10] === true ? true : p[10] === false ? false : null, armor: p[11] || null, fire: num(p[12]) || 0,
        tmin: p[13] == null ? null : num(p[13]), tmaxAmb: p[14] == null ? null : num(p[14]),
        tiMin: p[15] == null ? null : num(p[15]), vsystem: p[16] || '',
        cores: row[1] == null ? null : num(row[1]), sec,
        ukv: row[3] == null ? null : num(row[3]), od: row[4] == null ? null : num(row[4]),
        mass: row[5] == null ? null : num(row[5]), r20: row[6] == null ? null : num(row[6]),
        x: row[7] == null ? null : num(row[7]), display: row[8] || '',
        rmax20: row[9] == null ? null : num(row[9]), r90: row[10] == null ? null : num(row[10]),
        c: row[11] == null ? null : num(row[11]), l: row[12] == null ? null : num(row[12]),
        bend: row[13] == null ? null : num(row[13]), pairs: row[14] == null ? null : num(row[14])
      });
    }
    indexRecordsCache.set(index, out);
    return out;
  }
  const FIRE_BITS = ['flame_retardant', 'fire_resistant', 'halogen_free', 'low_smoke', 'low_toxicity'];
  const FIRE_LABELS = {flame_retardant: 'нг', fire_resistant: 'FR', halogen_free: 'HF', low_smoke: 'LS', low_toxicity: 'LTx'};
  function fireList(mask){
    const out = [];
    for (let i = 0; i < FIRE_BITS.length; i += 1) if ((mask || 0) & (1 << i)) out.push(FIRE_LABELS[FIRE_BITS[i]]);
    return out;
  }
  function armorLabel(value){
    const key = String(value || '').toLowerCase();
    if (!key || key === 'none') return 'без брони';
    if (key === 'steel_tape') return 'стальная лента';
    if (key === 'steel_wire') return 'стальная проволока';
    if (key === 'al_tape') return 'алюминиевая лента';
    return key;
  }
  function screenLabel(record){
    if (record.screen === true) return 'есть';
    if (record.screen === false) return 'нет';
    return 'не указан';
  }
  function standardNumberSections(ref){
    const table = ref && ref.class_2;
    if (!table) return [];
    const sets = [table.cu, table.al].filter(Boolean);
    const values = new Set();
    for (const group of sets) for (const key of Object.keys(group)) {
      const x = num(key);
      if (Number.isFinite(x)) values.add(x);
    }
    return [...values].sort((a, b) => a - b);
  }
  function cableOpenButton(record){
    return `<button type="button" data-rb-open-tool="cable_catalog" data-rb-query="${esc(record.m || '')}">В каталог</button>`;
  }
  function makeBlock(host, className, title, summary, loadingText){
    const details = document.createElement('details');
    details.className = 'rb-block ' + className;
    details.open = true;
    details.innerHTML = `<summary>${esc(title)}<small>${esc(summary || '')}</small></summary>`
      + `<div class="rb-body"><div class="rb-empty">${esc(loadingText || 'Загрузка каталога…')}</div></div>`;
    host.appendChild(details);
    return details.querySelector('.rb-body');
  }
  function pickRecords(records, opts){
    const o = opts || {};
    const target = o.section;
    const scored = [];
    const seen = new Set();
    for (const c of records) {
      if (o.mat && c.mat !== o.mat) continue;
      if (o.ins && c.ins !== o.ins) continue;
      if (o.categories && !o.categories.includes(c.catId)) continue;
      if (o.minSec != null && c.sec < o.minSec) continue;
      if (o.maxSec != null && c.sec > o.maxSec) continue;
      if (o.hasK && !(c.k > 0)) continue;
      if (o.hasR20 && !(c.r20 > 0 || c.rmax20 > 0)) continue;
      const key = [c.pid, c.sec, c.cores == null ? '' : c.cores, c.display].join('|');
      if (seen.has(key)) continue;
      seen.add(key);
      let score = 0;
      if (target > 0) score += Math.abs(c.sec - target) / Math.max(target, 1);
      if (o.categoryRank) {
        const idx = o.categoryRank.indexOf(c.catId);
        score += (idx < 0 ? o.categoryRank.length : idx) * 0.5;
      }
      if (o.corePrefer) {
        const cores = c.cores || 0;
        const exact = o.corePrefer.includes(cores) ? 0 : 1;
        score += exact * 1.5;
      }
      if (o.screenPrefer) score += c.screen === true ? 0 : (c.screen === null ? 0.2 : 0.4);
      if (o.armorPrefer) score += c.armor && c.armor !== 'none' ? 0 : 0.4;
      if (o.firePrefer) {
        const mask = c.fire || 0;
        score += (mask & 2) ? 0 : (mask & 1) ? 0.2 : 1.5;
      }
      scored.push({c, score, marking: String(c.m || '')});
    }
    scored.sort((a, b) => a.score - b.score
      || a.c.sec - b.c.sec
      || (a.c.cores || 0) - (b.c.cores || 0)
      || a.marking.localeCompare(b.marking, 'ru'));
    return scored.slice(0, o.limit || 7).map(x => x.c);
  }
  function ensureCableReference(callback){
    if (root.EACableCatalogReference) { callback(root.EACableCatalogReference); return; }
    if (typeof require === 'function') {
      try { require('./cable-catalog-reference.js'); } catch (_) { /* ignore */ }
      callback(root.EACableCatalogReference || null);
      return;
    }
    if (typeof document === 'undefined') { callback(null); return; }
    if (cableReferenceWaiters) { cableReferenceWaiters.push(callback); return; }
    cableReferenceWaiters = [callback];
    const script = document.createElement('script');
    script.src = 'cable-catalog-reference.js';
    script.async = true;
    const finish = ok => {
      const list = cableReferenceWaiters || [];
      cableReferenceWaiters = null;
      list.forEach(fn => { try { fn(ok ? root.EACableCatalogReference : null); } catch (error) { console.error(error); } });
    };
    script.onload = () => finish(true);
    script.onerror = () => finish(false);
    (document.head || document.body || document.documentElement).appendChild(script);
  }
  let cableReferenceWaiters = null;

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

  /* -------------------------------------------- кабели из каталога под другими расчётами */

  function appendParamBlock(host, t, v){
    if (!t || t.id !== 'cableparams') return;
    const section = num(v.S), mat = v.mat === 'al' ? 'al' : v.mat === 'cu' ? 'cu' : null;
    const ph = Number.isFinite(num(v.ph)) ? num(v.ph) : 3;
    const temp = Number.isFinite(num(v.temp)) ? num(v.temp) : 70;
    const I = num(v.I), U = num(v.U), L = num(v.L), hours = num(v.hours) || 0;
    if (!(section > 0) || !mat || !(I >= 0) || !(U > 0) || !(L >= 0)) return;
    const cos = ph === 0 ? 1 : (Number.isFinite(num(v.cos)) ? num(v.cos) : 0.9);
    const alpha = mat === 'al' ? 0.00403 : 0.00393;
    const summary = `S = ${fmt(section, 3)} мм² · ${mat === 'cu' ? 'медь' : 'алюминий'} · T = ${fmt(temp, 0)} °C · I = ${fmt(I, 1)} А · L = ${fmt(L, 0)} м`;
    const body = makeBlock(host, 'rb-params', 'Параметры кабелей из каталога', summary);
    ensureCableIndex(index => {
      if (!body) return;
      if (!index) { body.innerHTML = '<div class="rb-empty">Индекс кабелей не загружен.</div>'; return; }
      const records = recordsFromIndex(index);
      const candidates = pickRecords(records, {
        mat, section, limit: 7, hasR20: true,
        categoryRank: ['power_lv', 'sip', 'power_mv', 'power_hv', 'flexible', 'control', 'special_industrial'],
        corePrefer: ph === 3 ? [3, 4] : [2, 3, 1]
      });
      if (!candidates.length) {
        body.innerHTML = '<div class="rb-empty">Подходящих записей каталога при выбранных материале и сечении не найдено.</div>';
        return;
      }
      const rows = candidates.map(c => {
        const r20 = c.r20 != null ? c.r20 : c.rmax20;
        const rmax = c.rmax20;
        const x = c.x || 0;
        const rT = r20 != null ? r20 * (1 + alpha * (temp - 20)) * L / 1000 : null;
        const xLine = x * L / 1000;
        const sin = Math.sqrt(Math.max(0, 1 - cos * cos));
        const factor = ph === 3 ? Math.sqrt(3) : 2;
        const du = rT != null ? factor * I * (rT * cos + xLine * sin) / U * 100 : null;
        const loss = rT != null ? (ph === 3 ? 3 : 2) * I * I * rT : null;
        return `<tr><td><b>${esc(c.m)}</b></td><td>${esc(c.display || '')}</td>`
          + `<td class="rb-num">${r20 == null ? '—' : fmt(r20, 3)}</td>`
          + `<td class="rb-num">${rmax == null ? '—' : fmt(rmax, 3)}</td>`
          + `<td class="rb-num">${fmt(x, 3)}</td>`
          + `<td class="rb-num">${rT == null ? '—' : fmt(rT, 3)}</td>`
          + `<td class="rb-num">${du == null ? '—' : fmt(du, 2)}</td>`
          + `<td class="rb-num">${loss == null ? '—' : fmt(loss, 2)}</td>`
          + `<td>${esc(c.std || '')}</td><td>${cableOpenButton(c)}</td></tr>`;
      }).join('');
      body.innerHTML = `<p class="rb-note"><b>Сравнение с каталогом:</b> ${esc(summary)}. В расчёте выше используется удельное сопротивление ρ и введённое X = ${esc(fmt(v.X, 3))} Ом/км. В таблице: R₂₀ — расчётная модель каталога, Rmax₂₀ — предел по стандарту (ГОСТ/IEC); R(T) и потери пересчитаны по L и T для одного кабеля. Это справочные варианты, проверяйте паспорт и допустимый ток по таблицам.</p>`
        + '<div class="rb-scroll"><table class="rb-table"><thead><tr><th>Марка</th><th>Исполнение</th>'
        + '<th class="rb-num">R₂₀, Ом/км</th><th class="rb-num">Rmax₂₀</th><th class="rb-num">X, Ом/км</th>'
        + '<th class="rb-num">R(T), Ом</th><th class="rb-num">ΔU, %</th><th class="rb-num">Потери, Вт</th><th>Стандарт</th><th></th></tr></thead><tbody>'
        + rows + '</tbody></table></div>';
    });
  }

  function appendCableProtectCatalogBlock(host, t, v, rows){
    if (!t || t.id !== 'cable_protect') return;
    for (const row of rows || []) if (row && /^Ошибка$/.test(String(row[0] || ''))) return;
    const Ik = num(v.Ik), tt = num(v.t), section = num(v.S), mat = v.mat === 'al' ? 'al' : 'cu';
    if (!(Ik > 0) || !(tt > 0) || !(section > 0)) return;
    const required = Ik * Math.sqrt(tt);
    const summary = `I·√t = ${fmt(required, 0)} А·√с · S = ${fmt(section, 3)} мм² · ${mat === 'cu' ? 'медь' : 'алюминий'}`;
    const body = makeBlock(host, 'rb-protect-cables', 'Кабели из каталога по термической стойкости', summary);
    ensureCableIndex(index => {
      if (!body) return;
      if (!index) { body.innerHTML = '<div class="rb-empty">Индекс кабелей не загружен.</div>'; return; }
      const scored = [];
      const seen = new Set();
      for (const c of recordsFromIndex(index)) {
        if (c.mat !== mat || !(c.k > 0)) continue;
        const key = [c.pid, c.sec, c.cores == null ? '' : c.cores, c.display].join('|');
        if (seen.has(key)) continue;
        seen.add(key);
        const passes = c.k * c.sec >= required;
        scored.push({c, passes, diff: Math.abs(c.sec - section)});
      }
      scored.sort((a, b) => (a.passes === b.passes ? 0 : a.passes ? -1 : 1)
        || a.diff - b.diff || a.c.sec - b.c.sec
        || String(a.c.m).localeCompare(String(b.c.m), 'ru') || (a.c.cores || 0) - (b.c.cores || 0));
      const list = scored.slice(0, 7).map(x => x.c);
      if (!list.length) {
        body.innerHTML = '<div class="rb-empty">В каталоге нет записей с коэффициентом k для выбранного материала.</div>';
        return;
      }
      const tableRows = list.map(c => {
        const passes = c.k * c.sec >= required;
        return `<tr><td><b>${esc(c.m)}</b></td><td>${esc(c.display || '')}</td>`
          + `<td class="rb-num">${fmt(c.sec, 3)}</td><td class="rb-num">${fmt(c.k, 0)}</td>`
          + `<td class="rb-num">${fmt(c.k * c.sec, 0)}</td>`
          + `<td>${passes ? 'выполняется' : 'не выполняется'}</td><td>${esc(c.std || '')}</td><td>${cableOpenButton(c)}</td></tr>`;
      }).join('');
      body.innerHTML = `<p class="rb-note"><b>Термическая проверка по каталогу:</b> ${esc(summary)}; введено k = ${esc(fmt(v.k, 0))} А·√с/мм². Показаны варианты с наибольшим приближением к требуемому сечению; k взят из паспортных пределов материала/изоляции каталога. Условия Ib ≤ In ≤ Iz и Icu ≥ Iкз проверяются отдельно по введённым данным и применимому стандарту.</p>`
        + '<div class="rb-scroll"><table class="rb-table"><thead><tr><th>Марка</th><th>Исполнение</th>'
        + '<th class="rb-num">S, мм²</th><th class="rb-num">k</th><th class="rb-num">k·S, А·√с</th><th>Проверка</th><th>Стандарт</th><th></th></tr></thead><tbody>'
        + tableRows + '</tbody></table></div>';
    });
  }

  function instrumentCriteria(t, v){
    if (!t) return null;
    if (t.id === 'instrument_cable_check') {
      const kind = String(v.kind || '4-20mA');
      const L = num(v.L), S = num(v.S), I = num(v.I), U = num(v.U);
      if (!(L >= 0) || !(S > 0) || !(U > 0) || !(I >= 0)) return null;
      const categories = kind === 'TC' ? ['thermocouple', 'compensating', 'instrumentation', 'control']
        : ['instrumentation', 'control', 'signal', 'special_industrial'];
      return {kind, L, S, I, U, categories, mat: 'cu', shield: v.shield !== false, source: t.id};
    }
    if (t.id === 'loop_voltage_budget') {
      const L = num(v.L), S = num(v.S), I = num(v.I);
      if (!(L >= 0) || !(S > 0) || !(I >= 0)) return null;
      return {kind: '4-20mA', L, S, I, U: num(v.Vs), categories: ['instrumentation', 'control', 'signal'],
        mat: v.mat === 'al' ? 'al' : 'cu', shield: true, source: t.id};
    }
    return null;
  }

  function appendInstrumentCatalogBlock(host, t, v){
    const cr = instrumentCriteria(t, v);
    if (!cr) return;
    const summary = `S ≈ ${fmt(cr.S, 2)} мм² · L = ${fmt(cr.L, 0)} м · I = ${fmt(cr.I, 3)} А`;
    const body = makeBlock(host, 'rb-instrument-cables', 'Кабели КИПиА и сигнальные из каталога', summary);
    ensureCableIndex(index => {
      if (!body) return;
      if (!index) { body.innerHTML = '<div class="rb-empty">Индекс кабелей не загружен.</div>'; return; }
      const candidates = pickRecords(recordsFromIndex(index), {
        mat: cr.mat, categories: cr.categories, section: cr.S, limit: 7, hasR20: true,
        categoryRank: cr.categories, screenPrefer: cr.shield, corePrefer: cr.kind === 'TC' ? [2] : [2, 3, 1]
      });
      if (!candidates.length) {
        body.innerHTML = '<div class="rb-empty">Подходящих записей каталога при выбранных материале, сечении и категории не найдено.</div>';
        return;
      }
      const rows = candidates.map(c => {
        const r20 = c.r20 != null ? c.r20 : c.rmax20;
        const rLoop = r20 != null ? 2 * r20 * cr.L / 1000 : null;
        const du = rLoop != null ? cr.I * rLoop : null;
        const pct = du != null && cr.U > 0 ? du / cr.U * 100 : null;
        return `<tr><td><b>${esc(c.m)}</b></td><td>${esc(c.display || '')}</td>`
          + `<td class="rb-num">${r20 == null ? '—' : fmt(r20, 3)}</td>`
          + `<td class="rb-num">${rLoop == null ? '—' : fmt(rLoop, 2)}</td>`
          + `<td class="rb-num">${du == null ? '—' : fmt(du, 3)}</td>`
          + `<td class="rb-num">${pct == null ? '—' : fmt(pct, 2)}</td>`
          + `<td class="rb-num">${c.c == null ? '—' : fmt(c.c, 1)}</td>`
          + `<td>${esc(screenLabel(c))}${c.armor && c.armor !== 'none' ? ' / ' + esc(armorLabel(c.armor)) : ''}</td>`
          + `<td class="rb-num">${c.od == null ? '—' : fmt(c.od, 1)}</td>`
          + `<td>${esc(c.std || '')}</td><td>${cableOpenButton(c)}</td></tr>`;
      }).join('');
      body.innerHTML = `<p class="rb-note"><b>Кабели КИПиА:</b> ${esc(summary)}. R петли пересчитано по R₂₀ каталога для двух жил; ΔU — при заданном токе. Признак экрана указан не у всех исполнений каталога; пустое значение означает «не подтверждено». Для энкодера и RS-485 ёмкость приведена справочно, волновое сопротивление и требования интерфейса проверяйте по паспорту и спецификации.</p>`
        + '<div class="rb-scroll"><table class="rb-table"><thead><tr><th>Марка</th><th>Исполнение</th>'
        + '<th class="rb-num">R₂₀, Ом/км</th><th class="rb-num">R петли, Ом</th><th class="rb-num">ΔU, В</th><th class="rb-num">ΔU, %</th>'
        + '<th class="rb-num">C, нФ/км</th><th>Экран / броня</th><th class="rb-num">Ø, мм</th><th>Стандарт</th><th></th></tr></thead><tbody>'
        + rows + '</tbody></table></div>';
    });
  }

  function routingCriteria(t, v){
    if (!t || t.id !== 'cable_routing_planner') return null;
    const kind = String(v.kind || 'signal');
    const route = String(v.route || 'tray');
    const categories = ['power', 'vfd', 'safety'].includes(kind)
      ? ['power_lv', 'control', 'power_mv']
      : ['instrumentation', 'control', 'signal', 'special_industrial'];
    return {kind, route, environment: String(v.environment || 'normal'), shield: String(v.shield || 'appropriate'), categories};
  }

  function appendRoutingBlock(host, t, v){
    const cr = routingCriteria(t, v);
    if (!cr) return;
    const summary = `${cr.kind} · ${cr.route} · ${cr.environment}`;
    const body = makeBlock(host, 'rb-routing', 'Кабели из каталога под условия трассы', summary);
    ensureCableIndex(index => {
      if (!body) return;
      if (!index) { body.innerHTML = '<div class="rb-empty">Индекс кабелей не загружен.</div>'; return; }
      const records = recordsFromIndex(index);
      const base = {mat: cr.kind === 'power' ? 'cu' : null, categories: cr.categories, limit: 7,
        categoryRank: cr.categories, screenPrefer: cr.kind === 'vfd' || cr.shield !== 'unshielded',
        armorPrefer: cr.route === 'ground', firePrefer: cr.environment === 'fire', section: 0};
      let candidates = pickRecords(records, base);
      if (cr.environment === 'fire') {
        const withFire = pickRecords(records, {...base, limit: 40}).filter(c => (c.fire & 3) !== 0).slice(0, 7);
        if (withFire.length) candidates = withFire;
      }
      if (!candidates.length) {
        body.innerHTML = '<div class="rb-empty">Подходящих записей каталога при выбранных условиях не найдено.</div>';
        return;
      }
      const catLabel = {power_lv: 'силовой НН', power_mv: 'силовой СН', instrumentation: 'КИПиА', signal: 'сигнальный', control: 'контрольный', special_industrial: 'специальный'};
      const rows = candidates.map(c => {
        const temp = c.tmin == null && c.tmaxAmb == null ? '—'
          : `${c.tmin == null ? '—' : fmt(c.tmin, 0)}…${c.tmaxAmb == null ? '—' : fmt(c.tmaxAmb, 0)}`;
        const fire = fireList(c.fire).join(', ') || '—';
        return `<tr><td><b>${esc(c.m)}</b></td><td>${esc(catLabel[c.catId] || c.fam)}</td><td>${esc(c.display || '')}</td>`
          + `<td>${esc(screenLabel(c))}</td><td>${esc(armorLabel(c.armor))}</td><td>${esc(fire)}</td>`
          + `<td class="rb-num">${esc(temp)}</td><td class="rb-num">${c.od == null ? '—' : fmt(c.od, 1)}</td>`
          + `<td class="rb-num">${c.bend == null ? '—' : fmt(c.bend, 0)}</td>`
          + `<td>${esc(c.std || '')}</td><td>${cableOpenButton(c)}</td></tr>`;
      }).join('');
      const envNote = ['wet', 'uv', 'chemical'].includes(cr.environment)
        ? ' Стойкость к влаге, УФ и химической среде не закодирована в признаках каталога — подтверждайте по ТУ/паспорту конкретного кабеля.'
        : '';
      body.innerHTML = `<p class="rb-note"><b>Кабели под условия трассы:</b> ${esc(summary)}. Показаны исполнения нужного назначения с учётом экрана, брони и пожарных признаков; это справочная выборка, а не подтверждение допустимости прокладки.${envNote}</p>`
        + '<div class="rb-scroll"><table class="rb-table"><thead><tr><th>Марка</th><th>Категория</th><th>Исполнение</th>'
        + '<th>Экран</th><th>Броня</th><th>Пожарные признаки</th><th class="rb-num">T, °C</th><th class="rb-num">Ø, мм</th>'
        + '<th class="rb-num">Rизг, мм</th><th>Стандарт</th><th></th></tr></thead><tbody>'
        + rows + '</tbody></table></div>';
    });
  }

  function selectGlands(index, d){
    if (!index || !(d > 0)) return [];
    return (index.accessories || []).filter(a => a.kind === 'gland'
      && a.odMin != null && a.odMax != null && d >= a.odMin && d <= a.odMax)
      .sort((a, b) => (a.odMax - a.odMin) - (b.odMax - b.odMin)
        || String(a.mfr).localeCompare(String(b.mfr), 'ru') || String(a.thread || '').localeCompare(String(b.thread || ''), 'ru'));
  }

  function appendGlandBlock(host, t, v){
    if (!t || t.id !== 'cable_gland_select') return;
    const d = num(v.d);
    if (!(d > 0)) return;
    const ip = num(v.ip);
    const summary = `Ø кабеля = ${fmt(d, 2)} мм${Number.isFinite(ip) ? ' · IP ' + fmt(ip, 0) : ''}${v.ex ? ' · Ex требуется' : ''}`;
    const body = makeBlock(host, 'rb-glands', 'Кабельные вводы из каталога', summary);
    ensureCableIndex(index => {
      if (!body) return;
      if (!index) { body.innerHTML = '<div class="rb-empty">Индекс кабелей не загружен.</div>'; return; }
      const list = selectGlands(index, d);
      const shown = list.slice(0, 7);
      if (!shown.length) {
        body.innerHTML = `<div class="rb-empty">Кабельных вводов с диапазоном, включающим ${esc(fmt(d, 2))} мм, в каталоге не найдено.</div>`;
        return;
      }
      const rows = shown.map(a =>
        `<tr><td>${esc(a.mfr || '')}</td><td>${esc(a.series || a.type || '')}</td><td>${esc(a.thread || '—')}</td>`
        + `<td class="rb-num">${fmt(a.odMin, 2)}…${fmt(a.odMax, 2)}</td><td>${esc(a.material || '—')}</td>`
        + `<td>${a.ip == null ? '—' : esc(String(a.ip))}</td><td>${esc(a.status || '')}</td></tr>`).join('');
      body.innerHTML = `<p class="rb-note"><b>Кабельные вводы по диаметру:</b> ${esc(summary)}. Найдено ${list.length}${list.length > shown.length ? ', показаны первые ' + shown.length : ''}. Записи каталога имеют статус provisional; IP и материал заполнены не у всех, стандарт и Ex-исполнение в каталоге не подтверждены — проверяйте по сертификату и паспорту ввода.</p>`
        + '<div class="rb-scroll"><table class="rb-table"><thead><tr><th>Производитель</th><th>Серия</th><th>Резьба</th>'
        + '<th class="rb-num">Ø кабеля, мм</th><th>Материал</th><th>IP</th><th>Статус</th></tr></thead><tbody>'
        + rows + '</tbody></table></div>';
    });
  }

  function selectConduits(index, area, limit){
    if (!index || !(limit > 0 && limit <= 100)) return {requiredInner: 0, list: []};
    const requiredInner = area > 0 ? Math.sqrt(4 * area / (Math.PI * limit / 100)) : 0;
    const list = (index.accessories || []).filter(a => a.kind === 'conduit' && a.inner != null && a.inner > 0 && a.inner >= requiredInner - 1e-9)
      .sort((a, b) => a.inner - b.inner || String(a.mfr).localeCompare(String(b.mfr), 'ru'));
    return {requiredInner, list};
  }

  function appendConduitBlock(host, t, v, rows){
    if (!t || t.id !== 'conduitfill') return;
    const n = [num(v.n1), num(v.n2), num(v.n3)].map(x => Number.isFinite(x) ? x : 0);
    const d = [num(v.d1), num(v.d2), num(v.d3)];
    if (n.some(x => !(x >= 0)) || d.some(x => !(x >= 0))) return;
    const area = n.reduce((sum, count, i) => sum + count * Math.PI * d[i] * d[i] / 4, 0);
    let limit = num(v.limit);
    for (const row of rows || []) {
      if (row && /^(Применённый пользовательский предел заполнения|Применённый предел по ПУЭ 2\.1\.61)$/.test(String(row[0] || ''))) {
        const value = num(row[1]);
        if (Number.isFinite(value)) limit = value;
      }
    }
    if (!(limit > 0 && limit <= 100)) return;
    const requiredInner = area > 0 ? Math.sqrt(4 * area / (Math.PI * limit / 100)) : 0;
    const summary = `S кабелей = ${fmt(area, 1)} мм² · предел ${fmt(limit, 0)} % · нужен Ø внутр. ≥ ${fmt(requiredInner, 1)} мм`;
    const body = makeBlock(host, 'rb-conduits', 'Трубы из каталога', summary);
    ensureCableIndex(index => {
      if (!body) return;
      if (!index) { body.innerHTML = '<div class="rb-empty">Индекс кабелей не загружен.</div>'; return; }
      const list = selectConduits(index, area, limit).list;
      const shown = list.slice(0, 7);
      if (!shown.length) {
        body.innerHTML = `<div class="rb-empty">Труб с внутренним диаметром не менее ${esc(fmt(requiredInner, 1))} мм в каталоге не найдено.</div>`;
        return;
      }
      const rows = shown.map(a => {
        const fill = area / (Math.PI * a.inner * a.inner / 4) * 100;
        return `<tr><td>${esc(a.mfr || '')}</td><td>${esc(a.type || '—')}</td><td>${esc(a.material || '—')}</td>`
          + `<td class="rb-num">${a.outer == null ? '—' : fmt(a.outer, 1)}</td><td class="rb-num">${fmt(a.inner, 1)}</td>`
          + `<td class="rb-num">${fmt(fill, 1)}</td><td>${esc(a.status || '')}</td></tr>`;
      }).join('');
      body.innerHTML = `<p class="rb-note"><b>Трубы из каталога:</b> ${esc(summary)}. Показаны трубы с внутренним диаметром не меньше требуемого по заданному пределу заполнения; расчёт заполнения — геометрический, нормативная справка приведена в блоке «Нормативная основа». Записи труб имеют статус provisional, стандарт в каталоге не указан — проверяйте по паспорту изделия.</p>`
        + '<div class="rb-scroll"><table class="rb-table"><thead><tr><th>Производитель</th><th>Тип</th><th>Материал</th>'
        + '<th class="rb-num">Ø наруж., мм</th><th class="rb-num">Ø внутр., мм</th><th class="rb-num">Заполнение, %</th><th>Статус</th></tr></thead><tbody>'
        + rows + '</tbody></table></div>';
    });
  }

  function wireRefCriteria(t, v, rows){
    if (!t || !['wirelengthr', 'wiresectionr', 'wireRls'].includes(t.id)) return null;
    const mat = v.mat === 'al' ? 'al' : v.mat === 'cu' ? 'cu' : null;
    if (!mat) return null;
    const T = num(v.T);
    const parallel = Math.max(1, Math.floor(num(v.parallel) || 1));
    const path = v.path === 'loop' ? 2 : 1;
    const Rc = num(v.Rc) || 0;
    if (!Number.isFinite(T)) return null;
    if (t.id === 'wirelengthr') {
      const S = num(v.S), R = num(v.R);
      if (!(S > 0) || !(R - Rc > 0)) return null;
      return {tool: t.id, mat, S, T, parallel, path, alpha: mat === 'al' ? 0.00403 : 0.00393, R, Rc,
        geom: rowNumber(rows, /^Расчётная длина проводника/)};
    }
    if (t.id === 'wiresectionr') {
      const S = rowNumber(rows, /^Расчётное сечение/), R = num(v.R), L = num(v.L);
      if (!(S > 0) || !(L > 0) || !(R - Rc > 0)) return null;
      return {tool: t.id, mat, S, T, parallel, path, alpha: mat === 'al' ? 0.00403 : 0.00393, R, Rc, L};
    }
    const S = num(v.S), L = num(v.L);
    if (!(S > 0) || !(L > 0)) return null;
    return {tool: t.id, mat, S, T, parallel, path, alpha: mat === 'al' ? 0.00403 : 0.00393, L,
      geom: rowNumber(rows, /^Сопротивление проводника/)};
  }

  function appendWireReferenceBlock(host, t, v, rows){
    const cr = wireRefCriteria(t, v, rows);
    if (!cr) return;
    const summary = `${cr.mat === 'cu' ? 'медь' : 'алюминий'} · S ≈ ${fmt(cr.S, 2)} мм² · T = ${fmt(cr.T, 0)} °C`;
    const body = makeBlock(host, 'rb-wire-reference', 'Справочник IEC 60228 / ГОСТ 22483 (класс 2)', summary);
    ensureCableReference(ref => {
      if (!body) return;
      const table = ref && ref.class_2 && ref.class_2[cr.mat];
      if (!table) { body.innerHTML = '<div class="rb-empty">Справочник IEC 60228 не загружен.</div>'; return; }
      const entries = Object.keys(table).map(key => ({S: num(key), r20: num(table[key])}))
        .filter(x => x.S > 0 && x.r20 > 0).sort((a, b) => a.S - b.S);
      const factor = 1 + cr.alpha * (cr.T - 20);
      let list;
      if (cr.tool === 'wiresectionr') {
        list = entries.filter(x => x.S >= cr.S * 0.5 && x.S <= cr.S * 2.2).slice(0, 7);
      } else {
        const idx = entries.findIndex(x => x.S === cr.S);
        const i = idx >= 0 ? idx : entries.reduce((best, x, k) => Math.abs(x.S - cr.S) < Math.abs(entries[best].S - cr.S) ? k : best, 0);
        list = entries.slice(Math.max(0, i - 1), i + 2);
      }
      const rowsHtml = list.map(x => {
        const rT = x.r20 * factor;
        let extra;
        if (cr.tool === 'wirelengthr') {
          const L = (cr.R - cr.Rc) * 1000 * cr.parallel / (x.r20 * factor * cr.path);
          extra = `<td class="rb-num">${fmt(L, 2)}</td><td class="rb-num">${cr.geom == null ? '—' : fmt(L - cr.geom, 2)}</td>`;
        } else if (cr.tool === 'wiresectionr') {
          const rStd = x.r20 * factor / 1000 * cr.L * cr.path / cr.parallel;
          const geom = cr.R - cr.Rc;
          extra = `<td class="rb-num">${fmt(rStd, 4)}</td><td class="rb-num">${fmt(rStd - geom, 4)}</td>`;
        } else {
          const rStd = x.r20 * factor / 1000 * cr.L * cr.path / cr.parallel;
          extra = `<td class="rb-num">${fmt(rStd, 4)}</td><td class="rb-num">${cr.geom == null ? '—' : fmt(rStd - cr.geom, 4)}</td>`;
        }
        return `<tr><td class="rb-num"><b>${fmt(x.S, 3)}</b></td><td class="rb-num">${fmt(x.r20, 3)}</td>`
          + `<td class="rb-num">${fmt(rT, 3)}</td>${extra}</tr>`;
      }).join('');
      const head = cr.tool === 'wirelengthr'
        ? '<th class="rb-num">S, мм²</th><th class="rb-num">R₂₀max, Ом/км</th><th class="rb-num">R(T)max, Ом/км</th><th class="rb-num">L по R₂₀max, м</th><th class="rb-num">Δ к геом., м</th>'
        : '<th class="rb-num">S, мм²</th><th class="rb-num">R₂₀max, Ом/км</th><th class="rb-num">R(T)max, Ом/км</th><th class="rb-num">R(T)max расч., Ом</th><th class="rb-num">Δ к геом., Ом</th>';
      const note = cr.tool === 'wiresectionr'
        ? '<b>Сечение по стандарту:</b> показаны ближайшие стандартные сечения и их максимальное R₂₀ по IEC 60228 (класс 2); R(T)max — верхний предел сопротивления при заданной температуре и длине. Геометрическая оценка выше остаётся в строке результата.'
        : '<b>Проверка по стандарту:</b> R₂₀max — максимальное сопротивление жилы при 20 °C по IEC 60228 / ГОСТ 22483 (класс 2); R(T)max — верхний предел при заданной температуре. Сравнение с геометрической оценкой показывает влияние допуска и класса жилы, а не заменяет расчёт.';
      body.innerHTML = `<p class="rb-note">${note} Для гибких жил класса 5 справочник содержит ограниченный набор сечений; для других материалов (серебро, латунь и т. п.) таблица не применяется — используется геометрическая оценка.</p>`
        + `<div class="rb-scroll"><table class="rb-table"><thead><tr>${head}</tr></thead><tbody>${rowsHtml}</tbody></table></div>`;
    });
  }

  function appendVlSipBlock(host, t, v, rows){
    if (!t || t.id !== 'vl_min_section_pue') return;
    const kind = String(v.kind || 'above');
    if (!/^vli/.test(kind) || kind === 'vli-1kv-stress') return;
    const minSection = rowNumber(rows, /^Расчётное минимальное значение|^Наименьшее допустимое сечение/);
    if (!(minSection > 0)) return;
    const summary = `S ≥ ${fmt(minSection, 2)} мм² · СИП по ГОСТ 31946`;
    const body = makeBlock(host, 'rb-vl-sip', 'Провода СИП из каталога', summary);
    ensureCableIndex(index => {
      if (!body) return;
      if (!index) { body.innerHTML = '<div class="rb-empty">Индекс кабелей не загружен.</div>'; return; }
      const scored = [];
      const seen = new Set();
      for (const c of recordsFromIndex(index)) {
        if (c.catId !== 'sip' || c.mat !== 'al' || c.sec < minSection) continue;
        const key = [c.pid, c.sec, c.cores, c.display].join('|');
        if (seen.has(key)) continue;
        seen.add(key);
        scored.push(c);
      }
      scored.sort((a, b) => a.sec - b.sec || String(a.m).localeCompare(String(b.m), 'ru') || (a.cores || 0) - (b.cores || 0));
      const list = scored.slice(0, 7);
      if (!list.length) { body.innerHTML = '<div class="rb-empty">Подходящих записей СИП в каталоге не найдено.</div>'; return; }
      const rowsHtml = list.map(c =>
        `<tr><td><b>${esc(c.m)}</b></td><td>${esc(c.display || '')}</td><td class="rb-num">${fmt(c.sec, 2)}</td>`
        + `<td class="rb-num">${c.r20 == null ? '—' : fmt(c.r20, 3)}</td><td class="rb-num">${c.rmax20 == null ? '—' : fmt(c.rmax20, 3)}</td>`
        + `<td class="rb-num">${c.x == null ? '—' : fmt(c.x, 3)}</td><td class="rb-num">${c.od == null ? '—' : fmt(c.od, 1)}</td>`
        + `<td>${esc(c.std || '')}</td><td>${cableOpenButton(c)}</td></tr>`).join('');
      body.innerHTML = `<p class="rb-note"><b>СИП из каталога:</b> минимальное сечение ${esc(fmt(minSection, 2))} мм² определено по ПУЭ (результат выше). Показаны исполнения СИП по ГОСТ 31946-2012 с сечением не менее минимального; записи каталога имеют статус provisional, R₂₀ — расчётная модель, Rmax₂₀ — предел по стандарту.</p>`
        + '<div class="rb-scroll"><table class="rb-table"><thead><tr><th>Марка</th><th>Исполнение</th><th class="rb-num">S, мм²</th>'
        + '<th class="rb-num">R₂₀, Ом/км</th><th class="rb-num">Rmax₂₀</th><th class="rb-num">X, Ом/км</th><th class="rb-num">Ø, мм</th>'
        + '<th>Стандарт</th><th></th></tr></thead><tbody>' + rowsHtml + '</tbody></table></div>';
    });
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

  /* ------------------------------------- пускатели и тепловые реле (каталог) */

  function protectionCriteria(t, v, rows){
    if (!t || !PROTECTION_TOOLS.has(t.id)) return null;
    v = v || {};
    for (const row of rows || []) {
      if (row && /^(Ошибка ввода|Расчёт остановлен|Расчёт не выполнен)$/.test(String(row[0] || ''))) return null;
    }
    if (t.id === 'thermal_relay_select') {
      const current = rowNumber(rows, /^Ток двигателя/) || num(v.I);
      if (!(current > 0)) return null;
      const rawK = num(v.k);
      const factor = rawK >= 1 && rawK <= 1.3 ? rawK : 1.05;
      const setting = rowNumber(rows, /^Требуемая уставка/) || Math.round(current * factor * 1000) / 1000;
      const status = ['verified', 'partially_verified', 'all'].indexOf(String(v.st || '')) >= 0 ? String(v.st) : 'verified';
      const manufacturer = String(v.mfr || 'all') || 'all';
      return {kind: 'thermal', current, factor, setting, manufacturer, status, toolId: t.id};
    }
    if (t.id === 'motor_starter_select') {
      const current = rowNumber(rows, /^Ток для выбора теплового реле/) || rowNumber(rows, /^Расчётный номинальный ток/) || num(v.I);
      if (!(current > 0)) return null;
      const relaySetting = rowNumber(rows, /^Расчётная уставка теплового реле/) || current;
      const contactor = rowNumber(rows, /^Предварительно выбранный номинал контактора/);
      const relayRange = rowText(rows, /^Подходящий диапазон регулировки теплового реле/);
      const tripClass = rowText(rows, /^Класс срабатывания реле/);
      const category = rowText(rows, /^Категория применения/);
      let factor = relaySetting / current;
      if (!(factor >= 1 && factor <= 1.3)) factor = 1;
      return {kind: 'starter', current, factor, setting: relaySetting, contactor, relayRange, tripClass, category, manufacturer: 'all', status: 'verified', toolId: t.id};
    }
    if (t.id === 'motor_reversing_starter') {
      const contactor = rowNumber(rows, /^Номинал каждого контактора/) || num(v.I);
      if (!(contactor > 0)) return null;
      return {kind: 'reversing', current: contactor, factor: 1, setting: contactor, contactor, relayRange: '', tripClass: '', category: rowText(rows, /^Категория/), manufacturer: 'all', status: 'verified', toolId: t.id};
    }
    return null;
  }

  function relayCandidates(api, criteria){
    if (!api || typeof api.selectRelays !== 'function' || !criteria) return null;
    const result = api.selectRelays(criteria.current, {
      factor: criteria.factor, manufacturer: criteria.manufacturer || 'all',
      status: criteria.status || 'verified', limit: 7
    });
    return result && result.ok ? result : null;
  }

  function relayTableHtml(result, api, criteria){
    if (!result || !Array.isArray(result.candidates) || !result.candidates.length) {
      const setting = criteria && criteria.setting ? ` для уставки ${fmt(criteria.setting, 3)} А` : '';
      return `<div class="rb-empty">В каталоге нет записей${setting} при выбранном фильтре статуса и производителя. Проверьте фильтр или паспорт реле.</div>`;
    }
    const rowsMeta = typeof api.relayRows === 'function' ? api.relayRows() : [];
    const rowMap = new Map((rowsMeta || []).map(item => [item.id, item]));
    const rows = result.candidates.map(candidate => {
      const meta = typeof api.statusMeta === 'function' ? api.statusMeta(candidate.status) : {label: candidate.status || '—'};
      const range = candidate.range ? `${fmt(candidate.range[0], 3)}…${fmt(candidate.range[1], 3)}` : '—';
      const rowInfo = rowMap.get(candidate.rowId);
      const trip = candidate.trippingClass || (rowInfo && Array.isArray(rowInfo.tripClass) ? rowInfo.tripClass.join(', ') : '') || '—';
      const flags = (candidate.covers === 'current' ? ' · покрывает только Iном' : '')
        + (candidate.lifecycle === 'discontinued' ? ' · снято с производства' : '');
      return `<tr><td>${esc(candidate.manufacturer || '')}</td><td><b>${esc(candidate.model || '')}</b></td>`
        + `<td class="rb-num">${esc(range)}</td><td>${esc(trip)}</td>`
        + `<td>${esc(meta.label || '')}${esc(flags)}${candidate.note ? '<br><small>' + esc(candidate.note) + '</small>' : ''}</td>`
        + `<td>${esc(candidate.article || '—')}</td></tr>`;
    }).join('');
    const shown = result.candidates.length;
    const total = result.total > shown ? ` Показаны первые ${shown} из ${result.total}; уточните производителя или ток.` : '';
    return `<p class="rb-note">Найдено записей: ${result.total}${total} Диапазон уставки должен включать ${fmt(result.setting, 3)} А.</p>`
      + '<div class="rb-scroll"><table class="rb-table"><thead><tr><th>Производитель</th><th>Модель</th>'
      + '<th class="rb-num">Диапазон, А</th><th>Класс</th><th>Статус</th><th>Артикул</th></tr></thead><tbody>'
      + rows + '</tbody></table></div>';
  }

  function protectionSummary(criteria){
    if (criteria.kind === 'thermal') {
      const statusLabel = criteria.status === 'all' ? 'все записи'
        : criteria.status === 'partially_verified' ? 'подтверждённые и частично' : 'только подтверждённые';
      const mfr = criteria.manufacturer && criteria.manufacturer !== 'all' ? ` · ${criteria.manufacturer}` : '';
      return `I = ${fmt(criteria.current, 2)} А · уставка ${fmt(criteria.setting, 2)} А · ${statusLabel}${mfr}`;
    }
    const parts = [`I = ${fmt(criteria.current, 2)} А`];
    if (criteria.contactor) parts.push(`контактор ≈ ${fmt(criteria.contactor, 1)} А`);
    if (criteria.kind === 'starter') {
      if (criteria.relayRange) parts.push(`реле ${criteria.relayRange}`);
      else parts.push(`реле ${fmt(criteria.setting, 2)} А`);
    }
    return parts.join(' · ');
  }

  function protectionBodyHtml(api, criteria){
    const result = relayCandidates(api, criteria);
    let intro = '';
    if (criteria.kind === 'thermal') {
      intro = `<p class="rb-note"><b>Тепловые реле из каталога:</b> ток двигателя ${fmt(criteria.current, 2)} А, требуемая уставка ${fmt(criteria.setting, 2)} А (${fmt(criteria.factor, 2)}·Iном). Это справочные варианты для повторной проверки, а не автоматический выбор: сверяйте диапазон уставки, класс расцепления и артикул с паспортом реле.</p>`;
    } else {
      const contactorText = criteria.contactor ? `${fmt(criteria.contactor, 1)} А` : 'не определён';
      const relayText = `ток ${fmt(criteria.current, 2)} А, уставка ${fmt(criteria.setting, 2)} А`
        + (criteria.relayRange ? `, диапазон расчёта ${esc(criteria.relayRange)}` : '')
        + (criteria.tripClass ? `, класс ${esc(criteria.tripClass)}` : '');
      intro = `<p class="rb-note"><b>Пускатель:</b> предварительный номинал контактора ${esc(contactorText)} по встроенному типовому ряду. Каталожные модели контакторов в базе отсутствуют — подбирайте конкретный контактор по каталогу изготовителя и проверяйте совместимость с тепловым реле. <b>Тепловое реле:</b> ${esc(relayText)}.</p>`;
    }
    const table = relayTableHtml(result, api, criteria);
    return intro + table
      + '<p class="rb-note">Каталожные записи приведены со статусом подтверждения; перед применением сверяйте паспорт, схему включения и координацию с пускателем. Подбор не заменяет проверку изготовителя.</p>';
  }

  let protectionWaiters = null;
  function ensureProtectionData(callback){
    const bridge = root.EAProtectionDevices;
    if (bridge && typeof bridge.ready === 'function' && bridge.ready()) { callback(bridge); return; }
    if (typeof require === 'function') {
      let api = bridge;
      try {
        if (!api) api = require('./protection-devices.js');
        if (!api || !api.ready || !api.ready()) require('./protection-devices-data.js');
        if (!api && root.EAProtectionDevices) api = root.EAProtectionDevices;
        callback(api && api.ready && api.ready() ? api : null);
      } catch (_) { callback(null); }
      return;
    }
    if (typeof document === 'undefined') { callback(null); return; }
    if (protectionWaiters) { protectionWaiters.push(callback); return; }
    protectionWaiters = [callback];
    const finish = ok => {
      const list = protectionWaiters || [];
      protectionWaiters = null;
      const api = ok && root.EAProtectionDevices && root.EAProtectionDevices.ready && root.EAProtectionDevices.ready()
        ? root.EAProtectionDevices : null;
      list.forEach(fn => { try { fn(api); } catch (error) { console.error(error); } });
    };
    const script = document.createElement('script');
    script.src = 'protection-devices-data.js';
    script.async = true;
    script.onload = () => finish(true);
    script.onerror = () => finish(false);
    (document.head || document.body || document.documentElement).appendChild(script);
  }

  function appendProtectionBlock(host, t, v, rows){
    const criteria = protectionCriteria(t, v, rows);
    if (!criteria) return;
    const details = document.createElement('details');
    details.className = 'rb-block rb-protection';
    details.open = true;
    const title = criteria.kind === 'thermal' ? 'Тепловые реле из каталога' : 'Пускатель и тепловое реле';
    details.innerHTML = `<summary>${title}<small>${esc(protectionSummary(criteria))}</small></summary>`
      + '<div class="rb-body"><div class="rb-empty">Загрузка каталога аппаратов защиты…</div></div>';
    host.appendChild(details);
    const body = details.querySelector('.rb-body');
    ensureProtectionData(api => {
      if (!body) return;
      if (!api) {
        body.innerHTML = '<div class="rb-empty">Каталог аппаратов защиты не загружен: откройте подбор теплового реле или обновите страницу.</div>';
        return;
      }
      try { body.innerHTML = protectionBodyHtml(api, criteria); }
      catch (error) { body.innerHTML = `<div class="rb-empty">Не удалось построить подбор: ${esc(error && error.message || error)}</div>`; }
    });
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
    try { appendParamBlock(wrap, t, v); } catch (error) { console.error(error); }
    try { appendCableProtectCatalogBlock(wrap, t, v, rows); } catch (error) { console.error(error); }
    try { appendInstrumentCatalogBlock(wrap, t, v); } catch (error) { console.error(error); }
    try { appendRoutingBlock(wrap, t, v); } catch (error) { console.error(error); }
    try { appendGlandBlock(wrap, t, v); } catch (error) { console.error(error); }
    try { appendConduitBlock(wrap, t, v, rows); } catch (error) { console.error(error); }
    try { appendWireReferenceBlock(wrap, t, v, rows); } catch (error) { console.error(error); }
    try { appendVlSipBlock(wrap, t, v, rows); } catch (error) { console.error(error); }
    try { appendProtectionBlock(wrap, t, v, rows); } catch (error) { console.error(error); }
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
    motorCriteria, rankRelatedMotors, protectionCriteria, relayCandidates,
    relayTableHtml, protectionSummary, protectionBodyHtml, ensureProtectionData,
    recordsFromIndex, pickRecords, fireList, armorLabel, screenLabel,
    instrumentCriteria, routingCriteria, wireRefCriteria,
    selectGlands, selectConduits, ensureCableIndex, ensureCableReference, ensureStyle
  };
});
