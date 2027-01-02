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
  const CABLE_ACTION_TOOLS = new Set(['quick', 'cable_sizing_full', 'cablemulti', 'cablebybreaker', 'cablebywire', 'cablebydrop', 'cablelength', 'cableparams', 'cable_protect', 'cablethermal', 'instrument_cable_check', 'loop_voltage_budget', 'wireRls', 'wirelengthr', 'wiresectionr', 'conduitfill', 'cable_gland_select', 'vl_min_section_pue', 'cable_ampacity_correct', 'cablesc', 'network_sc', 'cable_max_length_ik', 'distributed', 'open', 'trafo', 'trafoinrush', 'trafo_perf', 'transformer_parallel_compat', 'vfd', 'vfdreactor', 'vfd_filter_select', 'vfd_brake_resistor_select', 'motor', 'motor_select', 'motor_current_power', 'motor_starter_select', 'thermal_relay_select', 'motor_mpcb_select', 'motor_star_delta_check', 'motor_coordination_check', 'motor_fuse_select']);
  const CABLE_LOCAL_ACTION_TOOLS = new Set(['cablebywire', 'cablebydrop', 'cablelength', 'cableparams', 'cable_protect', 'cablethermal', 'instrument_cable_check', 'loop_voltage_budget', 'wireRls', 'wirelengthr', 'conduitfill', 'cable_gland_select', 'vl_min_section_pue', 'cable_ampacity_correct', 'cablesc', 'network_sc', 'cable_max_length_ik', 'distributed', 'open', 'trafo', 'trafoinrush', 'trafo_perf', 'transformer_parallel_compat', 'vfd', 'vfdreactor', 'vfd_filter_select', 'vfd_brake_resistor_select', 'motor', 'motor_select', 'motor_current_power', 'motor_starter_select', 'thermal_relay_select', 'motor_mpcb_select', 'motor_star_delta_check', 'motor_coordination_check', 'motor_fuse_select']);
  const CABLE_ESTIMATE_ACTION_TOOLS = new Set(['cablebywire', 'cable_sizing_full', 'cablebydrop', 'quick', 'cablemulti', 'cablebybreaker']);
  const MOTOR_TOOLS = new Set(['motor', 'motor_select', 'motor_current_power', 'motor_starter_select', 'thermal_relay_select', 'motor_mpcb_select', 'motor_star_delta_check', 'motor_coordination_check', 'motor_fuse_select']);
  const PROTECTION_TOOLS = new Set(['motor_starter_select', 'motor_reversing_starter', 'thermal_relay_select', 'motor_coordination_check', 'overload_relay_iec_60947_4_1']);
  const TRANSFORMER_TOOLS = new Set(['trafo', 'trafoinrush', 'trafo_perf', 'transformer_parallel_compat', 'control_transformer_select', 'transformer_winding', 'transformer_turns']);
  const VFD_TOOLS = new Set(['vfd', 'vfdreactor', 'vfd_filter_select']);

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
  const NOTE_LABEL_ALWAYS = /^(?:Причина|Примечани|Пояснени|Ограничени|Оговорка|Важное ограничение|Важно$|Внимание$|Предупреждение$|Граница|Область применения|Условия применения|Условие$|Методика|Метод$|Основани|Справочная основа|Источник|Статус|Заключение|Итог$|Модель$|Расчёт$|Что сделать|Тепловой режим|Подавление выбросов|Резервирование|Защита и заземление|Проверка отключения при КЗ|Проверка плавления при пуске|Проверка пускового провала|Проверка коммутации|Проверка нагрева|Проверка$|Уставка теплового расцепителя|Перегрузка двигателя|Ток утечки|Нормативн|Обязательные проверки|Доступность|Выбранный критерий|Поправочные коэффициенты|Рекомендация|Рекомендуем|Предварительн|Ориентировочн|Номинал каждого контактора|Минимальный номинал|Минимальное сечение|Базовый допустимый ток|Допустимый ток после оценочных|Допустимый ток после поправок|Дополнительно|Оценка выбранного|Статистическая оценка|Материал образца|Условия и методика|Предиктор|Безопасность и нормативы)/i;
  const NOTE_HINT_RE = /(оценочн|упрощённ|упрощенн|предварительн|ориентировочн|справочн|проверьте|проверяйте|проверить|сверить|сверьте|подтверд|требуется отдельно|не заменяет|не является|для точного расчёта|нужн|не требуется|рекомендуется|рассмотреть|предусмотреть|приблизительн|должны попадать|подберите|выбирают|используйте|при необходимости)/i;
  const SOFT_NOTE_RE = /(не задано\s*[—–-]\s*проверьте|не задано[^.]*проверьте)/i;
  const HARD_WARN_RE = /(не выполняется|недостаточ|недостаточен|превышает|выше заданного|выше\s+1\/3|может отключиться|ложные срабатывания|не найден|не подтвержд|не задан|отсутств|дефицит|перегруз|риск|опасн|критичн|не проходит|не соответствует|не обеспечивает|не защищает|нельзя|запрещ|ошибк|авар|поврежд|неверн)/i;
  function rowMeta(row){
    return Array.isArray(row) && row[4] && typeof row[4] === 'object' && !Array.isArray(row[4]) ? row[4] : null;
  }
  function legacyNoteRow(row){
    const label = String(row[0] == null ? '' : row[0]);
    const value = String(row[1] == null ? '' : row[1]);
    if (NOTE_LABEL_ALWAYS.test(label)) return true;
    if (SOFT_NOTE_RE.test(value)) return true;
    if (HARD_WARN_RE.test(value)) return false;
    return NOTE_HINT_RE.test(value) || NOTE_HINT_RE.test(label);
  }
  function resultNoteRow(row){
    if (!Array.isArray(row)) return false;
    const meta = rowMeta(row);
    if (meta && meta.kind) return meta.kind === 'note' || meta.kind === 'assumption';
    return row[3] === 'warn' && legacyNoteRow(row);
  }
  function resultKind(row){
    if (!Array.isArray(row)) return 'result';
    const meta = rowMeta(row);
    if (meta && meta.kind) {
      if (row[3] === 'bad' && meta.kind === 'result') return 'error';
      return meta.kind;
    }
    if (row[3] === 'bad') return 'error';
    if (row[3] === 'warn') return legacyNoteRow(row) ? 'note' : 'limitation';
    return 'result';
  }
  function resultCode(row){
    const meta = rowMeta(row);
    return meta && meta.code ? String(meta.code) : '';
  }
  function rowPriority(row){
    const meta = rowMeta(row), value = meta && meta.priority != null ? Number(meta.priority) : 0;
    return Number.isFinite(value) ? value : 0;
  }
  function dedupeRows(rows){
    const list = Array.isArray(rows) ? rows : [], seen = new Map(), out = [];
    for (const row of list) {
      const code = resultCode(row);
      if (code) {
        if (seen.has(code)) {
          const index = seen.get(code);
          if (rowPriority(row) > rowPriority(out[index])) out[index] = row;
          continue;
        }
        seen.set(code, out.length);
      }
      out.push(row);
    }
    return out;
  }
  function resultStatus(rows, options){
    const list = dedupeRows(Array.isArray(rows) ? rows : []);
    let errors = 0, warnings = 0, notes = 0, okLabel = '';
    for (const row of list) {
      if (!Array.isArray(row)) continue;
      const kind = resultKind(row), meta = rowMeta(row);
      if (meta && meta.okLabel) okLabel = String(meta.okLabel);
      if (row[3] === 'bad' || kind === 'error') errors += 1;
      else if (meta && meta.advanced) continue;
      else if (kind === 'limitation') warnings += 1;
      else if (kind === 'note' || kind === 'assumption') notes += 1;
      else if (row[3] === 'warn') {
        const typedKind = meta && meta.kind;
        if ((!typedKind && legacyNoteRow(row)) || typedKind === 'source') notes += 1;
        else warnings += 1;
      }
    }
    if (options && options.invalidOutput) warnings += 1;
    const status = errors ? 'bad' : (warnings ? 'warn' : 'ok');
    const label = status === 'bad' ? '✕ Не проходит' : status === 'warn' ? '! Есть замечания' : (okLabel || '✓ Проходит');
    const counts = 'Ошибок: ' + errors + ' · Замечаний: ' + warnings + (notes ? ' · Примечаний: ' + notes : '');
    return {status, label, errors, warnings, notes, counts};
  }
  function resultLimitationRows(rows){
    return dedupeRows(Array.isArray(rows) ? rows : []).filter(row => {
      if (!Array.isArray(row) || resultKind(row) !== 'limitation') return false;
      const meta = rowMeta(row);
      return !(meta && meta.advanced);
    });
  }
  function limitationText(row){
    if (!Array.isArray(row)) return '';
    const meta = rowMeta(row);
    if (meta && meta.code) {
      if (meta.limitationText) return String(meta.limitationText);
      const byCode = {
        'cable.limitation.ampacity_unchecked': 'не проверен длительно допустимый ток (не выбран способ прокладки)',
        'cable.limitation.ampacity_unconfirmed': 'длительно допустимый ток не подтверждён',
        'thermal.adiabatic_range': 'адиабатическая формула вне диапазона'
      };
      if (byCode[meta.code]) return byCode[meta.code];
    }
    const label = String(row[0] == null ? '' : row[0]).trim(), value = String(row[1] == null ? '' : row[1]).trim();
    if (/^Проверка длительно допустимого тока$/i.test(label)) {
      if (/не выполнялась/i.test(value) && /способ прокладки не выбран/i.test(value)) return 'не проверен длительно допустимый ток (не выбран способ прокладки)';
      return 'длительно допустимый ток не подтверждён';
    }
    if (/^Проверка допустимого тока$/i.test(label)) return 'длительно допустимый ток не подтверждён';
    if (/^Применимость адиабатической формулы$/i.test(label)) return 'адиабатическая формула вне диапазона';
    const v = value.length > 120 ? value.slice(0, 117) + '…' : value;
    return label ? (v ? label + ': ' + v : label) : v;
  }
  function estimateMode(t, v){
    if ((v && v.calcMode === 'estimate') || (t && t.v && t.v.calcMode === 'estimate')) return true;
    if (t && t.s === 'faults') return false;
    try { if (root && root.localStorage && root.localStorage.getItem('ea.estimateMode.v1') === '1') return true; } catch (_) {}
    return !!(root && root.EAEstimateProfileActive === true);
  }
  function resultSource(t, normStatus){
    if (estimateMode(t, t && t.v)) {
      return {text: 'Оценка без таблиц', tone: 'warn', title: 'Оценочный расчёт: нормативные таблицы IEC/ПУЭ не применены'};
    }
    if (normStatus && normStatus.relevant === false && normStatus.gap) {
      return {text: 'Норматив не реализован', tone: 'bad', title: normStatus.message || 'Нормативная зависимость известна, но проверенная таблица не встроена.'};
    }
    if (normStatus && normStatus.relevant !== false) {
      const profile = normStatus.profile || {};
      const rawShort = profile.short || profile.label || String(normStatus.profileId || '').toUpperCase() || 'норматив';
      const short = normStatus.profileId === 'pue' || rawShort === 'ПУЭ' ? 'ПУЭ/ГОСТ' : rawShort;
      const manual = normStatus.manualTable || normStatus.manualCriteria ? ' · ручные данные' : '';
      if (normStatus.available === false) {
        return {text: 'Норматив не поддержан', tone: 'bad', title: normStatus.message || 'Для выбранного норматива таблица в этом расчёте не реализована.'};
      }
      return {text: 'Норматив: ' + short + manual, tone: 'norm', title: [profile.label || short, normStatus.revision || ''].filter(Boolean).join(' · ')};
    }
    return {text: 'Инженерный расчёт', tone: 'muted', title: 'Для этого расчёта нормативная таблица не применяется; проверяйте исходные данные и ограничения.'};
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
      + '.rb-table.rb-table-fixed{table-layout:fixed}.rb-table.rb-table-fixed th,.rb-table.rb-table-fixed td{overflow-wrap:anywhere}'
      + '.rb-table td:first-child{white-space:normal}'
      + '.rb-table th.rb-pick-head,.rb-table td.rb-pick-cell{width:56px;text-align:center;white-space:nowrap;padding-left:4px;padding-right:4px}'
      + '.rb-pick{width:16px;height:16px;cursor:pointer;accent-color:var(--ac)}'
      + '.rb-table tr.rb-row-picked td{background:var(--bg)}'
      + '.rb-mobile-pick{display:inline-flex;align-items:center;gap:5px;font-size:11px;color:var(--mu);white-space:nowrap}'
      + '.rb-mobile-card.rb-row-picked{border-color:var(--ac)}'
      + '.rb-table button{font-size:11px;padding:2px 7px;border-radius:7px;white-space:nowrap}'
      + '.rb-calc-actions{display:flex;gap:4px;flex-wrap:wrap;align-items:center}.rb-calc-primary{font-weight:600;border-color:var(--ac);color:var(--ac)}.rb-calc-primary:disabled{opacity:.55;cursor:not-allowed;border-color:var(--bd);color:var(--mu)}.rb-calc-secondary{opacity:.85}'
      + '.rb-calc-reason{font-size:11px;color:var(--mu);margin-top:3px;line-height:1.35;max-width:240px}'
      + '.rb-selected-tag{display:inline-block;margin-left:4px;padding:1px 5px;border-radius:999px;border:1px solid var(--ac);color:var(--ac);font-size:10px;font-weight:600;white-space:nowrap}'
      + '.rb-selected-tag-warn{border-color:var(--er);color:var(--er)}'
      + '.rb-empty{padding:10px 0;color:var(--mu);font-size:13px}'
      + '.rb-list-foot{display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap;margin-top:8px;font-size:12px;color:var(--mu)}'
      + '.rb-list-foot button,.rb-more{font-size:12px;padding:5px 11px;border-radius:8px}'
      + '.rb-dialog{width:min(1180px,97vw);height:min(88vh,900px);max-width:97vw;max-height:90vh;padding:0;border:1px solid var(--bd);border-radius:15px;background:var(--bg);color:var(--tx);box-shadow:0 24px 90px #0006;overflow:hidden;box-sizing:border-box}'
      + '.rb-dialog::backdrop{background:#101827bb;backdrop-filter:blur(3px)}'
      + '.rb-dialog-shell{display:grid;grid-template-columns:minmax(0,1fr);grid-template-rows:auto auto minmax(0,1fr) auto;height:100%;min-height:0;background:var(--bg)}'
      + '.rb-dialog-head{display:flex;align-items:center;gap:12px;padding:14px 18px;border-bottom:1px solid var(--bd);background:var(--sf)}'
      + '.rb-dialog-title{min-width:0;flex:1 1 auto}.rb-dialog-title h2{margin:0;font-size:19px;line-height:1.25}.rb-dialog-title p{margin:3px 0 0;color:var(--mu);font-size:12px}'
      + '.rb-dialog-close{flex:0 0 auto;min-width:38px;min-height:38px;padding:4px 10px;border:1px solid var(--bd);border-radius:10px;background:var(--sf);color:var(--tx);font-size:16px;line-height:1;cursor:pointer}'
      + '.rb-dialog-tools{display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:10px 14px;border-bottom:1px solid var(--bd);background:var(--sf)}'
      + '.rb-dialog-tools>input{flex:1 1 220px;min-width:0;box-sizing:border-box;padding:9px 12px;border:1px solid var(--bd);border-radius:9px;background:var(--bg);color:var(--tx);font:inherit;font-size:14px}'
      + '.rb-dialog-tabs{display:flex;gap:6px;flex-wrap:wrap}.rb-dialog-tabs button{font-size:12px;padding:6px 10px;border-radius:8px}.rb-dialog-tabs button.on{border-color:var(--ac);color:var(--ac)}'
      + '.rb-multiselect{position:relative;min-width:160px;max-width:280px;flex:0 1 240px;font-size:12px}'
      + '.rb-multiselect>summary{list-style:none;cursor:pointer;padding:9px 12px;border:1px solid var(--bd);border-radius:9px;background:var(--bg);color:var(--tx);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
      + '.rb-multiselect>summary::-webkit-details-marker{display:none}.rb-multiselect>summary::after{content:" ▾";color:var(--mu)}'
      + '.rb-multiselect-list{position:absolute;z-index:20;left:0;right:0;top:calc(100% + 4px);max-height:280px;overflow:auto;border:1px solid var(--bd);border-radius:10px;background:var(--bg);box-shadow:0 14px 36px #0004;padding:6px}'
      + '.rb-multiselect-list .rb-multiselect-head{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:4px 6px 6px;border-bottom:1px solid var(--bd);margin-bottom:4px;color:var(--mu)}'
      + '.rb-multiselect-list .rb-multiselect-head button{font-size:11px;padding:2px 7px;border-radius:7px}'
      + '.rb-multiselect-list label{display:flex;align-items:flex-start;gap:7px;padding:5px 6px;border-radius:7px;cursor:pointer;line-height:1.35}'
      + '.rb-multiselect-list label:hover{background:var(--sf)}'
      + '.rb-multiselect-list input{width:16px;height:16px;min-height:0;margin:2px 0 0;padding:0;border:0;background:transparent;box-shadow:none;flex:0 0 auto;accent-color:var(--ac)}'
      + '.rb-multiselect-list label span{flex:1 1 auto;overflow-wrap:anywhere}'
      + '.rb-multiselect-list label small{color:var(--mu);flex:0 0 auto}'
      + '.rb-dialog-scroll{min-height:0;overflow:auto;background:var(--bg);-webkit-overflow-scrolling:touch}'
      + '.rb-dialog-note-fold>summary{display:none}.rb-dialog-note-fold[hidden]{display:none}'
      + '.rb-dialog-note{padding:0 16px;background:var(--bg)}.rb-dialog-note .rb-note{margin:8px 0}'
      + '.rb-dialog-body{min-height:0;overflow:visible;padding:10px clamp(12px,2vw,18px) 18px;background:var(--bg)}'
      + '.rb-mobile-cards{display:none}'
      + '.rb-mobile-card{border:1px solid var(--bd);border-radius:11px;background:var(--sf);padding:10px}'
      + '.rb-mobile-card-head{display:flex;gap:8px;align-items:flex-start;justify-content:space-between}'
      + '.rb-mobile-card-title{min-width:0;flex:1 1 auto;font-size:13.5px;line-height:1.35;font-weight:600;overflow-wrap:anywhere}'
      + '.rb-mobile-card-action{flex:0 0 auto}'
      + '.rb-mobile-card-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px 10px;margin:8px 0 0;padding:0}'
      + '.rb-mobile-card-field{min-width:0}'
      + '.rb-mobile-card-field dt{font-size:10.5px;line-height:1.25;color:var(--mu)}'
      + '.rb-mobile-card-field dd{margin:1px 0 0;font-size:12.5px;line-height:1.35;overflow-wrap:anywhere}'
      + '.rb-mobile-card-more{margin-top:7px}.rb-mobile-card-more>summary{cursor:pointer;font-size:12px;color:var(--ac);padding:3px 0}'
      + '.rb-mobile-card-more .rb-mobile-card-grid{margin-top:2px}'
      + '.rb-dialog-body .rb-scroll{margin-top:0}'
      + '.rb-dialog-body .rb-table{font-size:13px}.rb-dialog-body .rb-table th,.rb-dialog-body .rb-table td{padding:8px 10px}'
      + '.rb-dialog-foot{display:flex;gap:10px;align-items:center;justify-content:space-between;padding:10px 16px;border-top:1px solid var(--bd);background:var(--sf);font-size:12px;color:var(--mu)}'
      + '.rb-dialog-foot button{font-size:12px;padding:7px 12px;border-radius:8px}'
      + '.rb-norm-list{margin:6px 0 0;padding-left:20px;font-size:12px;line-height:1.5}'
      + '.rb-norm-list li{margin:4px 0}'
      + '.rb-norm-list li small{display:block;color:var(--mu);font-size:11px;line-height:1.4}'
      + '.rb-norm-list .rb-missing{color:var(--er)}'
      + '.rb-norm-statusline{border:1px solid var(--bd);border-radius:10px;background:var(--sf);padding:8px 12px;font-size:12.5px;line-height:1.5;color:var(--mu);text-align:left}'
      + '.rb-norm-statusline b{color:var(--tx)}'
      + '.rb-norm-badge{display:inline-block;margin-left:6px;padding:1px 7px;border:1px solid currentColor;border-radius:20px;font-size:11px;font-weight:600;white-space:nowrap}'
      + '.rb-norm-badge-warn{color:var(--wn)}'
      + '.rb-norm-badge-bad{color:var(--er)}'
      + '.rb-norm-sub{margin:10px 0 4px;font-size:12px;font-weight:700;color:var(--tx)}'
      + '.rb-norm-iec{margin-top:8px}.rb-norm-iec .pue-panel{margin:8px 0 0}'
      + '.rb-norm-tables{margin:10px 0 0;border:1px solid var(--bd);border-radius:9px;padding:8px 10px;background:var(--bg)}'
      + '.rb-norm-tables>summary{cursor:pointer;font-size:12.5px;color:var(--tx)}'
      + '.rb-norm-tables-body{font-size:12px;line-height:1.45;margin-top:6px;overflow-x:auto}'
      + '.rb-norm-tables-body p{margin:8px 0 4px}.rb-norm-tables-body ul{padding-left:18px;margin:5px 0}'
      + '@media(max-width:900px), (max-height:560px){.rb-dialog{width:100vw;max-width:100vw;height:100dvh;max-height:100dvh;margin:0;inset:0;border-radius:0;border:0;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px);overflow:hidden}.rb-dialog-shell{max-width:100vw;overflow:hidden}.rb-dialog-head,.rb-dialog-title,.rb-dialog-tools,.rb-dialog-scroll,.rb-dialog-foot{min-width:0;max-width:100%}.rb-dialog-head{padding:10px 12px}.rb-dialog-tools{padding:8px 10px}.rb-dialog-foot{padding:8px 12px}}'
      + '@media(max-width:900px), (max-height:560px){'
      + '.rb-blocks{min-width:0;max-width:100%}.rb-block{max-width:100%;min-width:0}'
      + '.rb-block>summary{flex-wrap:wrap;overflow-wrap:anywhere;padding:9px 10px}'
      + '.rb-body{padding:0 10px 10px;min-width:0}'
      + '.rb-note{font-size:12px;overflow-wrap:anywhere}'
      + '.rb-scroll{max-width:100%;overflow-x:auto;-webkit-overflow-scrolling:touch}'
      + '.rb-scroll .rb-table{min-width:680px}'
      + '.rb-list-foot{gap:6px}.rb-list-foot button,.rb-more{white-space:normal}'
      + '.rb-norm-statusline{display:block;padding:8px 10px;font-size:12px;overflow-wrap:anywhere}'
      + '.rb-norm-badge{display:inline-block;white-space:normal;max-width:100%;margin:4px 4px 0 0;line-height:1.35;white-space:normal}'
      + '.rb-norm-list{padding-left:18px;overflow-wrap:anywhere}.rb-norm-list li{overflow-wrap:anywhere}'
      + '.rb-norm-list li small{overflow-wrap:anywhere}'
      + '.rb-norm-tables{padding:7px 8px}.rb-norm-tables-body{overflow-x:auto;max-width:100%}'
      + '.rb-norm-tables-body .norm-link-table{min-width:520px}'
      + '.rb-dialog-head{padding:8px 10px;gap:8px;align-items:flex-start}'
      + '.rb-dialog-title h2{font-size:16px;line-height:1.2;overflow-wrap:anywhere}'
      + '.rb-dialog-title p{margin-top:2px;font-size:11px;line-height:1.3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
      + '.rb-dialog-close{min-width:34px;min-height:34px;padding:0;font-size:15px}'
      + '.rb-dialog-tools{display:grid;grid-template-columns:minmax(0,1fr);padding:8px 10px;gap:6px;align-items:stretch;min-width:0}'
      + '.rb-dialog-tools>input{grid-column:1/-1;flex:0 0 auto;width:100%;min-width:0;height:40px;min-height:40px;box-sizing:border-box;padding:8px 10px;font-size:13px}'
      + '.rb-multiselect{grid-column:1/-1;flex:0 0 auto;min-width:0;max-width:none;width:100%}'
      + '.rb-multiselect>summary{display:flex;align-items:center;gap:6px;min-height:40px;padding:7px 10px;white-space:normal;overflow:visible;text-overflow:clip;line-height:1.25;overflow-wrap:anywhere}'
      + '.rb-multiselect>summary::after{float:none;flex:0 0 auto;margin-left:auto;padding-left:6px}'
      + '.rb-dialog-tabs{grid-column:1/-1;display:flex;flex-wrap:wrap;gap:6px;overflow:visible;width:100%;min-width:0;padding-bottom:0}'
      + '.rb-dialog-tabs button{flex:1 1 140px;min-width:0;width:auto;white-space:normal;font-size:12px;padding:7px 8px;line-height:1.25;text-align:center}'
      + '.rb-dialog-tabs button[hidden]{display:none}'
      + '.rb-dialog-note-fold>summary{display:block;list-style:none;cursor:pointer;padding:7px 10px;font-size:12px;color:var(--ac);border-bottom:1px solid var(--bd);background:var(--bg)}'
      + '.rb-dialog-note-fold>summary::-webkit-details-marker{display:none}'
      + '.rb-dialog-note-fold>summary::before{content:"▸ ";color:var(--mu)}'
      + '.rb-dialog-note-fold[open]>summary::before{content:"▾ "}'
      + '.rb-dialog-note{padding:0 10px}'
      + '.rb-dialog-scroll{overflow-x:hidden;overflow-y:auto;width:100%;max-width:100%}'
      + '.rb-dialog-body{padding:8px 10px 12px;min-width:0;max-width:100%;overflow-x:hidden}'
      + '.rb-multiselect-list{max-width:100%;left:0;right:0}'
      + '.rb-multiselect-list label{padding:8px 6px;text-align:left}'
      + '.rb-multiselect-list label span{min-width:0}'
      + '.rb-dialog-foot{padding:8px 10px;gap:8px;flex-wrap:nowrap}'
      + '.rb-dialog-foot span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'
      + '.rb-dialog-foot button{flex:0 0 auto}'
      + '.rb-dialog-list>.rb-scroll{display:none}'
      + '.rb-dialog-list>.rb-mobile-cards{display:grid;gap:8px;min-width:0}'
      + '.rb-mobile-card{min-width:0;max-width:100%;overflow:hidden}'
      + '.rb-mobile-card-head{gap:10px}'
      + '.rb-mobile-card-title{font-size:13.5px;line-height:1.35}'
      + '.rb-mobile-card-action button{font-size:12px;padding:6px 9px;border-radius:8px;white-space:nowrap}'
      + '.rb-mobile-card-field-wide{grid-column:1/-1}'
      + '}'
      + '@media(max-width:900px) and (min-width:600px), (max-height:560px) and (min-width:600px){'
      + '.rb-dialog-tools{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}'
      + '.rb-dialog-tools>input{grid-column:1}'
      + '.rb-multiselect{grid-column:2}'
      + '.rb-dialog-tabs{grid-column:1/-1}'
      + '}'
      + '@media(max-height:560px){'
      + '.rb-dialog-head{padding:5px 10px;gap:6px}'
      + '.rb-dialog-title h2{font-size:14.5px}'
      + '.rb-dialog-title p{display:none}'
      + '.rb-dialog-close{min-width:30px;min-height:30px}'
      + '.rb-dialog-tools{padding:5px 10px;gap:4px}'
      + '.rb-dialog-foot{padding:5px 10px}'
      + '}'
      + '@media(max-width:600px){.rb-block>summary{font-size:12.5px}.rb-table th,.rb-table td{padding:5px 6px}}';
    document.head.appendChild(style);
  }

  /* ------------------------------------------------------ нормативная основа */

  function normClassLabel(cls){
    return cls === 'linked' ? 'связан с нормативом'
      : cls === 'norm-free' ? 'нормативно не нормируется'
      : cls === 'gap' ? 'пробел нормативного источника'
      : cls === 'unclassified' ? 'классификация не выполнена' : 'нормативная основа';
  }
  function withProfile(profileId, fn){
    const TP = root.EANormativeToolProfiles;
    if (!profileId || !TP || typeof TP.setActiveProfile !== 'function') return fn();
    TP.setActiveProfile(profileId);
    try { return fn(); } finally { TP.setActiveProfile(null); }
  }
  function tableSummary(t, profileId){
    let links = [];
    try {
      links = withProfile(profileId, () => (root.EANormativeLinks && typeof root.EANormativeLinks.linksFor === 'function' ? root.EANormativeLinks.linksFor(t) : [])) || [];
    } catch (error) { links = []; }
    const tables = [];
    const seen = new Set();
    const push = (standard, table, title) => {
      const key = String(standard || '') + '|' + String(table || '') + '|' + String(title || '');
      if (seen.has(key)) return;
      seen.add(key);
      tables.push({standard: standard || '', table: String(table || ''), title: title || ''});
    };
    for (const l of links) {
      if (!l) continue;
      if (l.kind === 'table' && l.table) push(l.table.standard, l.table.table, l.table.title);
      else if (l.kind === 'ampacity-list') {
        for (const it of (l.items || [])) {
          const id = String(it.id || '').replace(/^PUE-/, '');
          push('ПУЭ, гл. 1.3', id, it.title || '');
        }
      }
    }
    return {links, tables};
  }
  /* Нормативная сводка для блока под результатом и для записи журнала/протокола. */
  function normativeFor(t, v){
    if (!t || t.s === 'faults') return null;
    if (estimateMode(t, v)) {
      return {
        profile: 'Оценочный расчёт', profileId: 'estimate', cls: 'estimate', classLabel: 'оценочный расчёт',
        normFree: {reason: 'estimate', label: 'Нормативные таблицы IEC/ПУЭ не применены.'},
        message: 'Оценочный расчёт выполнен по формулам и явным инженерным допущениям; не является нормативной проверкой.',
        revision: '', mode: 'estimate', manualTable: false, manualCriteria: false, available: true, gap: false,
        requirements: [], standards: [], tables: [], tableCount: 0
      };
    }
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
    const profileId = (status && status.profileId) || (v && v.normProfile) || (N.state && N.state.profile) || '';
    const profile = (status && status.profile && status.profile.label) || '';
    const standards = (status && Array.isArray(status.standards) ? status.standards : []).map(q => ({
      standard: q.standard || '', scope: q.scope || '', clauses: q.clauses || '',
      embedded: q.embedded || '', missing: !!q.missing, url: q.url || ''
    }));
    const requirements = (status && Array.isArray(status.requirements) ? status.requirements : [])
      .map(q => (q && (q.label || q)) || '').filter(Boolean);
    const tableData = tableSummary(t, profileId);
    let normFreeInfo = null;
    if (cls === 'norm-free' && typeof N.normFree === 'function') {
      try { normFreeInfo = N.normFree(t); } catch (_) { normFreeInfo = null; }
    }
    return {
      profile, profileId, cls: cls || '', classLabel: normClassLabel(cls), normFree: normFreeInfo,
      message: (status && status.message) || '',
      revision: (status && status.revision) || '',
      mode: (status && status.mode) || '',
      manualTable: !!(status && status.manualTable),
      manualCriteria: !!(status && status.manualCriteria),
      available: status && status.available !== undefined ? !!status.available : true,
      gap: !!(status && status.gap),
      requirements, standards,
      tables: tableData.tables,
      tableCount: tableData.tables.length
    };
  }
  /* Компактная нормативная сводка для журнала и протокола: только статус,
   * редакция, проверки и пункты ПУЭ (без перечня числовых таблиц и описаний). */
  function normativeForJournal(t, v){
    if (estimateMode(t, v)) {
      return {version: 2, profile: 'Оценочный расчёт', profileId: 'estimate', classLabel: 'оценочный расчёт', revision: '', requirements: [], manualTable: false, manualCriteria: false, notConfirmed: true, standards: []};
    }
    const data = normativeFor(t, v);
    if (!data) return null;
    const pue = data.profileId === 'pue';
    return {
      version: 2,
      profile: data.profile || '',
      profileId: data.profileId || '',
      classLabel: data.classLabel || '',
      revision: data.revision || '',
      requirements: (data.requirements || []).slice(),
      manualTable: !!data.manualTable,
      manualCriteria: !!data.manualCriteria,
      notConfirmed: !data.available || data.gap || (data.standards || []).some(q => q.missing),
      standards: pue ? [] : (data.standards || []).map(q => ({standard: q.standard || '', missing: !!q.missing})).filter(q => q.standard)
    };
  }
  function standardAliases(standard){
    const value = String(standard || '').trim();
    if (!value) return [];
    const prefix = value.split(',')[0].trim();
    return Array.from(new Set([prefix, value].filter(Boolean)));
  }
  function libraryLinkFor(ref, label){
    const reader = root.EALibraryReader;
    return reader && typeof reader.linkHtml === 'function' ? reader.linkHtml(ref, label) : '';
  }
  function normativeBlock(t, v){
    if (estimateMode(t, v)) {
      return {
        cls: 'estimate', classLabel: 'оценочный расчёт', data: normativeFor(t, v),
        html: '<div class="rb-norm-statusline"><b>Режим расчёта:</b> оценочный расчёт — нормативные таблицы IEC/ПУЭ не применены</div><details class="rb-block rb-normative"><summary><b>Оценочный расчёт</b></summary><div class="rb-body"><p class="rb-note">Использованы расчётные формулы и явные оценочные допущения. Нормативные таблицы допустимого тока и поправочных коэффициентов IEC/ПУЭ не применялись; результат не является нормативной проверкой и не заменяет проектный расчёт.</p></div></details>'
      };
    }
    const data = normativeFor(t, v);
    if (!data) return null;
    const badges = [];
    if (data.manualTable || data.manualCriteria) badges.push('<span class="rb-norm-badge rb-norm-badge-warn">ручные данные</span>');
    if (!data.available) badges.push('<span class="rb-norm-badge rb-norm-badge-bad">норматив не реализован</span>');
    const free = data.cls === 'norm-free' ? (data.normFree || (root.EANormative && typeof root.EANormative.normFree === 'function' ? root.EANormative.normFree(t) : null)) : null;
    const freeShort = free ? ({
      coding: 'кодировка/маркировка',
      'pure-formula': 'расчётная формула',
      'unit-conversion': 'пересчёт единиц',
      'measurement-method': 'методика измерения',
      'control-simulation': 'моделирование и настройка',
      'datasheet-formula': 'данные паспорта/изготовителя'
    }[free.reason] || data.classLabel) : data.classLabel;
    const statusText = data.cls === 'norm-free' ? `норматив не применяется · ${freeShort}` : `${data.profile || 'профиль не выбран'} · ${data.classLabel}`;
    const statusLine = `<div class="rb-norm-statusline"><b>Нормативная основа:</b> ${esc(statusText)}${badges.length ? ' ' + badges.join(' ') : ''}</div>`;
    let body = '';
    if (free && free.label) body += `<p class="rb-note">${esc(free.label)}</p>`;
    if (t.thInNormative && t.th) body += `<p class="rb-norm-sub">Методика и нормативная основа</p><p class="rb-note">${esc(t.th)}</p>`;
    if (data.message) body += `<p class="rb-note">${esc(data.message)}</p>`;
    if (data.revision) body += `<p class="rb-note">Редакция встроенных данных: ${esc(data.revision)}.</p>`;
    if (data.mode || data.manualTable || data.manualCriteria) {
      const modeLabel = data.mode === 'database' ? 'автоматически доступные данные' : data.mode === 'manual' ? 'ручной ввод' : data.mode === 'mixed' ? 'смешанный' : '';
      const manual = [data.manualTable ? 'используется ваша таблица допустимого тока' : '', data.manualCriteria ? 'используются ваши дополнительные критерии' : ''].filter(Boolean).join('; ');
      body += `<p class="rb-note">${esc([modeLabel ? 'Режим данных: ' + modeLabel : '', manual].filter(Boolean).join('. ') + '.')}</p>`;
    }
    if (data.requirements.length) {
      body += `<p class="rb-norm-sub">Затрагиваемые проверки</p><p class="rb-note">${esc(data.requirements.join('; '))}.</p>`;
    }
    if (data.standards.length) {
      body += '<p class="rb-norm-sub">Нормативные документы</p><ul class="rb-norm-list">' + data.standards.map(q =>
        `<li><b>${esc(q.standard || '')}</b>${q.scope ? ' — ' + esc(q.scope) : ''}${q.clauses ? '. <span>' + esc(q.clauses) + '</span>' : ''}${q.embedded ? '<br><small>' + esc(q.embedded) + '</small>' : ''}${q.url ? ' <a href="' + esc(q.url) + '" target="_blank" rel="noopener noreferrer">Официальный источник/издатель</a>' : ''}${libraryLinkFor({aliases: standardAliases(q.standard)}, 'Открыть в библиотеке')}</li>`
      ).join('') + '</ul>';
    }
    if (data.profileId === 'iec' && root.EAIecReferenceView && typeof root.EAIecReferenceView.panelHtml === 'function') {
      try {
        const iecHtml = root.EAIecReferenceView.panelHtml(t, 'iec');
        if (iecHtml) body += `<div class="rb-norm-iec">${iecHtml}</div>`;
      } catch (error) { console.error(error); }
    }
    const tableData = tableSummary(t, data.profileId);
    if (tableData.tables.length) {
      let tablesHtml = '';
      try {
        tablesHtml = withProfile(data.profileId, () => (root.EANormativeLinks && typeof root.EANormativeLinks.renderBody === 'function' ? root.EANormativeLinks.renderBody(t) : ''));
      } catch (error) { tablesHtml = ''; }
      if (tablesHtml) {
        body += `<details class="rb-norm-tables"><summary><b>Числовые таблицы, используемые в расчёте</b> (${tableData.tables.length})</summary><div class="rb-norm-tables-body">${tablesHtml}</div></details>`;
      }
    }
    const footerNote = data.cls === 'norm-free' ? 'Нормативный предел для этого расчёта не применяется; справочные значения проверяйте по документации изготовителя.' : 'Нормативная справка приведена для выбранного профиля; перед применением сверяйте действующую редакцию документа, пункт/таблицу и условия конкретной установки.';
    body += `<p class="rb-note">${footerNote}</p>`;
    return {
      cls: data.cls, classLabel: data.classLabel, data,
      html: statusLine + `<details class="rb-block rb-normative"><summary><b>Нормативная справка</b></summary><div class="rb-body">${body}</div></details>`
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
      section = rowNumber(rows, /^Сечение(?: \(оценка\))?$/);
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
    /* Число нагруженных жил, по которому выбирается графа допустимого тока:
     * трёхфазная сеть — 3, однофазная/DC — 2; для комплексного подбора
     * учитывается род тока однофазной сети. */
    let loaded = null;
    if (t.id === 'cable_sizing_full') {
      const ph = String(v.ph == null || v.ph === '' ? '3' : v.ph);
      const target = ph === '3' ? 3 : ph === '1' ? (String(v.currentType || 'ac') === 'dc' ? 0 : 1) : null;
      loaded = target === null ? null : (target === 3 ? 3 : 2);
    } else if (CABLE_ACTION_TOOLS.has(t.id)) {
      loaded = Number(v.ph) === 3 ? 3 : 2;
    }
    let method = '';
    if (t.id === 'cable_sizing_full') method = String(v.normMethod || v.method || '');
    else if (t.id === 'cablebybreaker') method = String(v.install || '') === 'ground' ? 'D2' : '';
    return {
      section, mat, ins, cores, ukv: null, method, toolId: t.id,
      values: v, loaded, estimate: estimateMode(t, v),
      selected: t.selectedCatalogCable || null
    };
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

  function izForResult(candidate, criteria){
    if (!criteria || criteria.estimate) return null;
    const panel = root.EACableCatalogPanel;
    if (!panel || typeof panel.izFor !== 'function') return null;
    try { return panel.izFor(candidate, criteria.method || '', criteria.loaded == null ? undefined : criteria.loaded).value; } catch (_) { return null; }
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
  function cableOpenButton(record, secondary){
    return `<button type="button"${secondary ? ' class="rb-calc-secondary"' : ''} data-rb-open-tool="cable_catalog" data-rb-query="${esc(record.m || '')}">В каталог</button>`;
  }
  function cableRowAction(candidate, criteria){
    const panel = root.EACableCatalogPanel;
    const toolId = criteria && criteria.toolId;
    if (!CABLE_ACTION_TOOLS.has(toolId)) return null;
    if (!panel || typeof panel.cableActionFor !== 'function') return {ok: false, reason: 'модуль кабельного каталога не загружен'};
    try { return panel.cableActionFor(toolId, candidate, criteria.values || {}); }
    catch (_) { return {ok: false, reason: 'не удалось проверить совместимость исполнения'}; }
  }
  function cableActionButton(candidate, criteria, presetAction, secondaryHtml){
    const action = presetAction === undefined ? cableRowAction(candidate, criteria) : presetAction;
    if (!action) return secondaryHtml || cableOpenButton(candidate);
    const catalog = secondaryHtml || cableOpenButton(candidate, true);
    if (!action.ok) {
      return `<div class="rb-calc-actions"><button type="button" class="rb-calc-primary" disabled title="${esc(action.reason || '')}">Рассчитать</button> ${catalog}</div>`
        + `<div class="rb-calc-reason">${esc(action.reason || 'исполнение несовместимо с расчётом')}</div>`;
    }
    const attrs = `data-rb-cable-pid="${esc(candidate.pid || '')}" data-rb-cable-m="${esc(candidate.m || '')}" data-rb-cable-display="${esc(candidate.display || '')}" data-rb-cable-sec="${esc(candidate.sec == null ? '' : String(candidate.sec))}" data-rb-cable-mat="${esc(candidate.mat || '')}" data-rb-cable-ins="${esc(candidate.ins || '')}" data-rb-cable-x="${esc(candidate.x == null ? '' : String(candidate.x))}" data-rb-cable-cores="${esc(candidate.cores == null ? '' : String(candidate.cores))}" data-rb-cable-k="${esc(candidate.k == null ? '' : String(candidate.k))}" data-rb-cable-cat="${esc(candidate.catId || (Array.isArray(candidate.catPath) && candidate.catPath[0]) || '')}" data-rb-cable-inner="${esc(candidate.inner == null ? '' : String(candidate.inner))}" data-rb-cable-odmin="${esc(candidate.odMin == null ? '' : String(candidate.odMin))}" data-rb-cable-odmax="${esc(candidate.odMax == null ? '' : String(candidate.odMax))}" data-rb-cable-c="${esc(candidate.c == null ? '' : String(candidate.c))}" data-rb-cable-pkva="${esc(candidate.power_kva == null ? '' : String(candidate.power_kva))}" data-rb-cable-hvkv="${esc(candidate.hv_kv == null ? '' : String(candidate.hv_kv))}" data-rb-cable-lvkv="${esc(candidate.lv_kv == null ? '' : String(candidate.lv_kv))}" data-rb-cable-uk="${esc(candidate.uk_percent == null ? '' : String(candidate.uk_percent))}" data-rb-cable-p0="${esc(candidate.no_load_loss_w == null ? '' : String(candidate.no_load_loss_w))}" data-rb-cable-pk="${esc(candidate.load_loss_w == null ? '' : String(candidate.load_loss_w))}" data-rb-cable-freq="${esc(candidate.frequency_hz == null ? '' : String(candidate.frequency_hz))}" data-rb-cable-vg="${esc(candidate.vector_group || '')}" data-rb-cable-txcat="${esc(candidate.category || '')}" data-rb-cable-reference="${candidate.reference_only ? '1' : ''}" data-rb-cable-iout="${esc(candidate.rated_output_current_a == null ? '' : String(candidate.rated_output_current_a))}" data-rb-cable-iacc="${esc(candidate.rated_current_a == null ? '' : String(candidate.rated_current_a))}" data-rb-cable-volt="${esc(candidate.supply_voltage_v == null ? '' : String(candidate.supply_voltage_v))}" data-rb-cable-res="${esc(candidate.resistance_ohm == null ? '' : String(candidate.resistance_ohm))}" data-rb-cable-power="${esc(candidate.continuous_power_w == null ? '' : String(candidate.continuous_power_w))}" data-rb-cable-overload="${esc(candidate.overload_mode || '')}" data-rb-cable-kind="${esc(candidate.kind || '')}" data-rb-cable-kindlabel="${esc(candidate.kindLabel || '')}" data-rb-cable-article="${esc(candidate.article || '')}" data-rb-cable-mfr="${esc(candidate.manufacturer || '')}" data-rb-cable-pkw="${esc(candidate.P == null ? '' : String(candidate.P))}" data-rb-cable-rpm="${esc(candidate.n == null ? '' : String(candidate.n))}" data-rb-cable-ia="${esc(candidate.I == null ? '' : String(candidate.I))}" data-rb-cable-uv="${esc(candidate.U == null ? '' : String(candidate.U))}" data-rb-cable-mseries="${esc(candidate.series || candidate.s || '')}"`;
    return `<div class="rb-calc-actions"><button type="button" class="rb-calc-primary" data-rb-calc-cable="${esc(criteria.toolId)}" ${attrs} title="Подставить выбранное изделие в расчёт">Рассчитать</button> ${catalog}</div>`;
  }
  function cableNameHtml(candidate, criteria, action){
    const selected = criteria && criteria.selected;
    const same = !!(selected && selected.m === candidate.m && selected.sec === candidate.sec && selected.mat === candidate.mat
      && (!selected.ins || selected.ins === candidate.ins)
      && (selected.display || '') === (candidate.display || '') && (!selected.pid || !candidate.pid || selected.pid === candidate.pid));
    const badge = same ? (action && !action.ok ? ' <span class="rb-selected-tag rb-selected-tag-warn">выбран · не подходит</span>' : ' <span class="rb-selected-tag">выбран</span>') : '';
    return `<b>${esc(candidate.m)}</b>${candidate.display ? ' ' + esc(candidate.display) : ''}${badge}`;
  }
  function makeBlock(host, className, title, summary, loadingText){
    const details = document.createElement('details');
    details.className = 'rb-block ' + className;
    details.open = true;
    details.dataset.rbCatalog = '1';
    details.innerHTML = `<summary>${esc(title)}<small>${esc(summary || '')}</small></summary>`
      + `<div class="rb-body"><div class="rb-empty">${esc(loadingText || 'Загрузка каталога…')}</div></div>`;
    host.appendChild(details);
    return details.querySelector('.rb-body');
  }
  const STD_SECTIONS = [0.5, 0.75, 1, 1.5, 2.5, 4, 6, 10, 16, 25, 35, 50, 70, 95, 120, 150, 185, 240, 300, 400, 500, 630, 800, 1000];
  function closeSectionBounds(target){
    if (!(target > 0)) return null;
    let i = STD_SECTIONS.findIndex(x => x >= target - 1e-9);
    if (i < 0) i = STD_SECTIONS.length - 1;
    const exact = Math.abs(STD_SECTIONS[i] - target) < 1e-9;
    const lower = STD_SECTIONS[Math.max(0, i - (exact ? 1 : 1))];
    const upper = exact ? STD_SECTIONS[Math.min(STD_SECTIONS.length - 1, i + 1)] : STD_SECTIONS[i];
    return {lower, upper};
  }
  function isCloseSection(sec, target){
    const x = num(sec), t = num(target);
    if (!(x > 0) || !(t > 0)) return false;
    if (Math.abs(x - t) <= 1e-9) return true;
    const b = closeSectionBounds(t);
    return !!b && x >= b.lower - 1e-9 && x <= b.upper + 1e-9;
  }
  function rankRecords(records, opts){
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
        score += o.corePrefer.includes(cores) ? 0 : 1.5;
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
    return scored.map(x => x.c);
  }
  function pickRecords(records, opts){
    const limit = (opts && opts.limit) || 7;
    return rankRecords(records, opts).slice(0, limit);
  }

  /* --------------------- общий список с кнопкой «Показать ещё» ----------- */

  const listBlockStates = new WeakMap();
  let resultDialog = null;
  let resultDialogState = null;
  const PREVIEW_ROWS = 7;

  function normSearch(value){
    return String(value == null ? '' : value).toLocaleLowerCase('ru').replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();
  }
  function facetValue(item, facet){
    if (!facet || typeof facet.valueOf !== 'function') return '';
    try { const value = facet.valueOf(item); return String(value == null ? '' : value); } catch (_) { return ''; }
  }
  function uniqueFacets(items, facet){
    if (!facet) return [];
    const counts = new Map();
    for (const item of items || []) {
      const value = facetValue(item, facet);
      if (!value) continue;
      counts.set(value, (counts.get(value) || 0) + 1);
    }
    return [...counts.entries()].map(([value, count]) => ({value, count}))
      .sort((a, b) => a.value.localeCompare(b.value, 'ru'));
  }
  function filterByFacets(items, facet, selected){
    if (!facet || !selected || !selected.size) return items;
    return items.filter(item => selected.has(facetValue(item, facet)));
  }
  function rowCells(rowHtmlText){
    const html = String(rowHtmlText || '');
    const match = html.match(/<tr\b[^>]*>([\s\S]*?)<\/tr>/i);
    const inner = match ? match[1] : html;
    const cells = [];
    const re = /<td\b[^>]*>([\s\S]*?)<\/td>/gi;
    let cell;
    while ((cell = re.exec(inner))) cells.push(cell[1].trim());
    return cells;
  }
  let pickBlockSeq = 0;
  const pickStatesById = new Map();
  function ensurePickState(state){
    if (!state) return null;
    if (!state._pickBlockId) {
      state._pickBlockId = 'rbb' + (++pickBlockSeq);
      pickStatesById.set(state._pickBlockId, state);
    }
    if (!state._pickIds) { state._pickIds = new Map(); state._pickById = new Map(); state._pickSeq = 0; }
    if (!state._selected) state._selected = new Set();
    return state;
  }
  function pickKeyFor(state, item){
    ensurePickState(state);
    if (state._pickIds.has(item)) return state._pickIds.get(item);
    const key = 'p' + (++state._pickSeq);
    state._pickIds.set(item, key);
    state._pickById.set(key, item);
    return key;
  }
  function pickInputHtml(state, item){
    if (!state) return '';
    const key = pickKeyFor(state, item);
    const checked = state._selected.has(key);
    return `<input type="checkbox" class="rb-pick" data-rb-pick="${esc(key)}" data-rb-pick-block="${esc(state._pickBlockId)}"${checked ? ' checked' : ''} aria-label="Включить строку в журнал и печать" title="Включить строку в журнал и печать">`;
  }
  function rowWithPick(html, state, item){
    if (!state) return html;
    const key = pickKeyFor(state, item);
    const picked = state._selected.has(key);
    let out = String(html || '');
    if (picked) out = out.replace(/<tr\b([^>]*)>/i, (m, attrs) => {
      if (/\bclass\s*=\s*"[^"]*"/.test(attrs)) return `<tr${attrs.replace(/\bclass\s*=\s*"([^"]*)"/, (x, c) => `class="${c} rb-row-picked"`)}>`;
      return `<tr class="rb-row-picked"${attrs}>`;
    });
    return out.replace(/<\/tr>\s*$/i, `<td class="rb-pick-cell">${pickInputHtml(state, item)}</td></tr>`);
  }
  function plainCellText(html){
    const raw = String(html == null ? '' : html);
    if (typeof document !== 'undefined' && document.createElement) {
      const box = document.createElement('div');
      box.innerHTML = raw;
      return String(box.textContent || '').replace(/\s+/g, ' ').trim();
    }
    return raw.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();
  }
  function mobileCardHtml(item, columns, rowHtml, cardFields, cardLimit, pickHtml){
    const cells = rowCells(rowHtml(item));
    if (!columns.length || cells.length !== columns.length) return '';
    const actionIndexes = columns.map((c, i) => (!c.label && cells[i] ? i : -1)).filter(i => i >= 0);
    const action = actionIndexes.map(i => cells[i]).join(' ');
    const skip = new Set([0].concat(actionIndexes));
    const order = [];
    for (const index of Array.isArray(cardFields) ? cardFields : []) {
      if (Number.isInteger(index) && index > 0 && index < columns.length && !skip.has(index) && !order.includes(index)) order.push(index);
    }
    for (let i = 1; i < columns.length; i++) if (!skip.has(i) && !order.includes(i)) order.push(i);
    const fields = order.map(i => ({label: columns[i].label || '', value: cells[i]})).filter(x => x.value && x.value !== '—');
    const limit = Number.isInteger(cardLimit) && cardLimit > 0 ? cardLimit : 4;
    const visible = fields.slice(0, limit), more = fields.slice(limit);
    const fieldHtml = list => '<dl class="rb-mobile-card-grid">' + list.map(f => { const plain = String(f.value).replace(/<[^>]*>/g, '').replace(/&[a-z#0-9]+;/gi, ' '); return `<div class="rb-mobile-card-field${plain.length > 26 ? ' rb-mobile-card-field-wide' : ''}"><dt>${esc(f.label)}</dt><dd>${f.value}</dd></div>`; }).join('') + '</dl>';
    const actions = action + (pickHtml ? `<label class="rb-mobile-pick">${pickHtml} В отчёт</label>` : '');
    return '<article class="rb-mobile-card"><div class="rb-mobile-card-head"><div class="rb-mobile-card-title">' + cells[0] + '</div>'
      + (actions ? '<div class="rb-mobile-card-action">' + actions + '</div>' : '') + '</div>'
      + (visible.length ? fieldHtml(visible) : '')
      + (more.length ? `<details class="rb-mobile-card-more"><summary>Подробнее (${more.length})</summary>${fieldHtml(more)}</details>` : '')
      + '</article>';
  }
  function tableHtml(items, columns, rowHtml, fixed, cardFields, cardLimit, pickState){
    const allColumns = pickState ? columns.concat([{label: 'В отчёт', width: '58px', pick: true}]) : columns;
    const head = allColumns.map(c => {
      const cls = [c.num ? 'rb-num' : '', c.pick ? 'rb-pick-head' : ''].filter(Boolean).join(' ');
      return `<th${cls ? ` class="${cls}"` : ''}${c.pick ? ' title="Включить строку в журнал и печать"' : ''}>${esc(c.label)}</th>`;
    }).join('');
    const cols = allColumns.some(c => c.width) ? '<colgroup>' + allColumns.map(c => '<col' + (c.width ? ` style="width:${esc(c.width)}"` : '') + '>').join('') + '</colgroup>' : '';
    const table = '<div class="rb-scroll"><table class="rb-table' + (fixed ? ' rb-table-fixed' : '') + '">' + cols + '<thead><tr>' + head + '</tr></thead><tbody>'
      + items.map(item => pickState ? rowWithPick(rowHtml(item), pickState, item) : rowHtml(item)).join('') + '</tbody></table></div>';
    const cards = items.map(item => mobileCardHtml(item, columns, rowHtml, cardFields, cardLimit, pickState ? pickInputHtml(pickState, item) : ''));
    if (!cards.length || cards.some(card => !card)) return table;
    return '<div class="rb-dialog-list">' + table + '<div class="rb-mobile-cards">' + cards.join('') + '</div></div>';
  }
  function listCountText(shown, closeTotal, allTotal){
    if (allTotal > closeTotal) return `Показаны ${shown} из ${closeTotal} близких · всего подходящих ${allTotal}`;
    return `Показаны ${shown} из ${closeTotal}`;
  }
  function closeItemsFor(state){
    return state.closeItems && state.closeItems.length ? state.closeItems : state.items;
  }
  function paintListBlock(body, state){
    if (!body) return;
    const details = body.closest ? body.closest('.rb-block') : null;
    if (details) listBlockStates.set(details, state);
    const base = closeItemsFor(state);
    if (!base.length) {
      body.innerHTML = (state.note || '') + `<div class="rb-empty">${esc(state.emptyText || 'Подходящих записей не найдено.')}</div>`;
      return;
    }
    const previewLimit = state.previewLimit || PREVIEW_ROWS;
    const preview = base.slice(0, previewLimit);
    const hasMore = state.items.length > preview.length;
    body.innerHTML = (state.note || '')
      + tableHtml(preview, state.columns, state.rowHtml, state.fixedLayout, state.cardFields, state.cardLimit, state)
      + `<div class="rb-list-foot"><span>${esc(listCountText(preview.length, base.length, state.items.length))}</span>`
      + (hasMore ? '<button type="button" class="rb-more" data-rb-more>Показать ещё</button>' : '') + '</div>';
  }
  function scrollDialogTop(dialog){
    const scroller = dialog && dialog.querySelector ? dialog.querySelector('.rb-dialog-scroll') : null;
    if (scroller) scroller.scrollTop = 0;
  }
  function isMobileDialogViewport(){
    try { return !!(root && typeof root.matchMedia === 'function' && root.matchMedia('(max-width:900px), (max-height:560px)').matches); } catch (_) { return false; }
  }
  function ensureResultDialog(){
    if (typeof document === 'undefined') return null;
    if (resultDialog) return resultDialog;
    resultDialog = document.createElement('dialog');
    resultDialog.id = 'rbResultDialog';
    resultDialog.className = 'rb-dialog';
    resultDialog.innerHTML = '<div class="rb-dialog-shell">'
      + '<div class="rb-dialog-head"><div class="rb-dialog-title"><h2 id="rbDialogTitle"></h2><p id="rbDialogSub"></p></div>'
      + '<button type="button" class="rb-dialog-close" data-rb-dialog-close aria-label="Закрыть окно">✕</button></div>'
      + '<div class="rb-dialog-tools"><input type="search" id="rbDialogSearch" autocomplete="off" aria-label="Поиск по таблице">'
      + '<details class="rb-multiselect" id="rbDialogFacets"><summary id="rbDialogFacetSummary"></summary><div class="rb-multiselect-list" id="rbDialogFacetList"></div></details>'
      + '<div class="rb-dialog-tabs"><button type="button" data-rb-filter="all"></button><button type="button" data-rb-filter="close"></button></div></div>'
      + '<div class="rb-dialog-scroll"><details class="rb-dialog-note-fold" id="rbDialogNoteFold" open><summary>Пояснение к списку</summary><div class="rb-dialog-note" id="rbDialogNote"></div></details>'
      + '<div class="rb-dialog-body" id="rbDialogBody"></div></div>'
      + '<div class="rb-dialog-foot"><span id="rbDialogFoot"></span><button type="button" data-rb-dialog-more>Показать ещё</button></div>'
      + '</div>';
    document.body.appendChild(resultDialog);
    resultDialog.addEventListener('click', event => { if (event.target === resultDialog) resultDialog.close(); });
    resultDialog.querySelector('[data-rb-dialog-close]').addEventListener('click', () => resultDialog.close());
    const search = resultDialog.querySelector('#rbDialogSearch');
    search.addEventListener('input', event => {
      if (!resultDialogState) return;
      resultDialogState.search = event.target.value;
      resultDialogState.limit = resultDialogState.state.chunk || 50;
      scrollDialogTop(resultDialog);
      paintResultDialog();
    });
    resultDialog.querySelectorAll('[data-rb-filter]').forEach(button => button.addEventListener('click', () => {
      if (!resultDialogState) return;
      resultDialogState.filter = button.getAttribute('data-rb-filter') === 'close' ? 'close' : 'all';
      resultDialogState.limit = resultDialogState.state.chunk || 50;
      scrollDialogTop(resultDialog);
      paintResultDialog();
    }));
    resultDialog.querySelector('[data-rb-dialog-more]').addEventListener('click', () => {
      if (!resultDialogState) return;
      resultDialogState.limit += (resultDialogState.state.chunk || 50);
      paintResultDialog();
    });
    const facetList = resultDialog.querySelector('#rbDialogFacetList');
    facetList.addEventListener('change', event => {
      if (!resultDialogState || !event.target || !event.target.matches || !event.target.matches('[data-rb-facet]')) return;
      if (event.target.checked) resultDialogState.facets.add(event.target.value);
      else resultDialogState.facets.delete(event.target.value);
      resultDialogState.limit = resultDialogState.state.chunk || 50;
      scrollDialogTop(resultDialog);
      paintResultDialog();
    });
    facetList.addEventListener('click', event => {
      if (!resultDialogState || !event.target || !event.target.closest) return;
      if (!event.target.closest('[data-rb-facet-reset]')) return;
      resultDialogState.facets.clear();
      facetList.querySelectorAll('[data-rb-facet]').forEach(input => { input.checked = false; });
      resultDialogState.limit = resultDialogState.state.chunk || 50;
      scrollDialogTop(resultDialog);
      paintResultDialog();
    });
    resultDialog.addEventListener('close', () => { resultDialogState = null; });
    return resultDialog;
  }
  function buildFacetControl(dialog, state){
    const wrap = dialog.querySelector('#rbDialogFacets');
    const list = dialog.querySelector('#rbDialogFacetList');
    const summary = dialog.querySelector('#rbDialogFacetSummary');
    if (!wrap || !list || !summary) return;
    const facet = state.facet;
    if (!facet || !facet.label || typeof facet.valueOf !== 'function') {
      wrap.hidden = true;
      list.innerHTML = '';
      summary.textContent = '';
      return;
    }
    wrap.hidden = false;
    wrap.open = false;
    const values = uniqueFacets(state.items, facet);
    list.innerHTML = `<div class="rb-multiselect-head"><span>${esc(facet.label)}</span><button type="button" data-rb-facet-reset>Сбросить</button></div>`
      + values.map(v => `<label><input type="checkbox" data-rb-facet value="${esc(v.value)}"><span>${esc(v.value)}</span><small>${v.count}</small></label>`).join('');
    summary.textContent = `${facet.label}: все`;
    summary.title = `${facet.label}: все`;
  }
  function updateFacetSummary(dialog, state){
    const facet = state.facet;
    const summary = dialog.querySelector('#rbDialogFacetSummary');
    if (!facet || !summary) return;
    const selected = resultDialogState && resultDialogState.facets ? [...resultDialogState.facets] : [];
    const text = !selected.length ? `${facet.label}: все` : selected.length === 1 ? `${facet.label}: ${selected[0]}` : `${facet.label}: выбрано ${selected.length}`;
    summary.textContent = text;
    summary.title = selected.length ? `${facet.label}: ${selected.join('; ')}` : `${facet.label}: все`;
  }
  function dialogItemsFor(tab){
    if (!resultDialogState) return [];
    const st = resultDialogState.state;
    let base = tab === 'close' ? closeItemsFor(st) : st.items;
    base = filterByFacets(base, st.facet, resultDialogState.facets);
    const q = normSearch(resultDialogState.search);
    if (!q) return base;
    const tokens = q.split(' ').filter(Boolean);
    const textFn = st.searchText || (item => String(item || ''));
    return base.filter(item => {
      const hay = normSearch(textFn(item));
      return tokens.every(token => hay.includes(token));
    });
  }
  function filteredDialogItems(){
    return resultDialogState ? dialogItemsFor(resultDialogState.filter) : [];
  }
  function paintResultDialog(){
    if (!resultDialog || !resultDialogState) return;
    const st = resultDialogState.state;
    const found = filteredDialogItems();
    const shown = found.slice(0, resultDialogState.limit);
    const body = resultDialog.querySelector('#rbDialogBody');
    body.innerHTML = shown.length ? tableHtml(shown, st.columns, st.rowHtml, st.fixedLayout, st.cardFields, st.cardLimit, st)
      : '<div class="rb-empty">По этому запросу ничего не найдено. Измените поиск или фильтр.</div>';
    const foot = resultDialog.querySelector('#rbDialogFoot');
    foot.textContent = found.length ? `Показаны ${shown.length} из ${found.length}` : '';
    const more = resultDialog.querySelector('[data-rb-dialog-more]');
    more.hidden = found.length <= shown.length;
    const allButton = resultDialog.querySelector('[data-rb-filter="all"]');
    const closeButton = resultDialog.querySelector('[data-rb-filter="close"]');
    const allCount = dialogItemsFor('all').length;
    const closeBaseCount = dialogItemsFor('close').length;
    const closeTotal = closeItemsFor(st).length;
    allButton.textContent = `Все подходящие (${allCount})`;
    closeButton.textContent = `Только близкие (${closeBaseCount})`;
    allButton.classList.toggle('on', resultDialogState.filter !== 'close');
    closeButton.classList.toggle('on', resultDialogState.filter === 'close');
    closeButton.hidden = closeTotal === st.items.length;
    updateFacetSummary(resultDialog, st);
  }
  function openResultDialog(state){
    const dialog = ensureResultDialog();
    if (!dialog) return;
    resultDialogState = {state, filter: 'all', search: '', limit: state.chunk || 50, facets: new Set()};
    dialog.querySelector('#rbDialogTitle').textContent = state.title || '';
    const sub = dialog.querySelector('#rbDialogSub');
    const subtitle = state.subtitle || state.summary || '';
    sub.textContent = subtitle;
    sub.title = subtitle;
    const note = dialog.querySelector('#rbDialogNote');
    const noteHtml = state.dialogNote || state.note || '';
    const fold = dialog.querySelector('#rbDialogNoteFold');
    note.innerHTML = noteHtml;
    note.hidden = !noteHtml;
    if (fold) { fold.hidden = !noteHtml; fold.open = !!noteHtml && !isMobileDialogViewport(); }
    scrollDialogTop(dialog);
    const search = dialog.querySelector('#rbDialogSearch');
    search.value = '';
    search.placeholder = state.searchPlaceholder || 'Поиск по наименованию, стандарту…';
    buildFacetControl(dialog, state);
    paintResultDialog();
    if (!dialog.open) dialog.showModal();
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

  function rankIndexCables(index, criteria){
    const target = criteria.section;
    const scored = [];
    const seen = new Set();
    for (const c of recordsFromIndex(index)) {
      if (criteria.mat && c.mat !== criteria.mat) continue;
      if (criteria.ins && c.ins !== criteria.ins) continue;
      if (criteria.cores && c.cores !== criteria.cores) continue;
      if (criteria.ukv !== null && criteria.ukv !== undefined && c.ukv !== null && Math.abs(c.ukv - criteria.ukv) > 0.001) continue;
      const key = [c.pid, c.sec, c.cores == null ? '' : c.cores, c.display].join('|');
      if (seen.has(key)) continue;
      seen.add(key);
      scored.push({c, above: c.sec >= target ? 0 : 1, diff: Math.abs(c.sec - target), close: isCloseSection(c.sec, target)});
    }
    scored.sort((a, b) => a.above - b.above || a.diff - b.diff
      || String(a.c.m || '').localeCompare(String(b.c.m || ''), 'ru') || (a.c.cores || 0) - (b.c.cores || 0));
    return scored.map(x => Object.assign({}, x.c, {close: x.close}));
  }
  function fromIndex(index, criteria, limit){
    if (!index || !Array.isArray(index.products) || !Array.isArray(index.variants)) return [];
    return rankIndexCables(index, criteria).slice(0, limit || 6);
  }

  function cableColumns(){
    return [
      {label: 'Наименование'}, {label: 'Семейство'}, {label: 'S, мм²', num: true}, {label: 'U, кВ', num: true},
      {label: 'Ø, мм', num: true}, {label: 'R₂₀, Ом/км', num: true}, {label: 'Rmax₂₀', num: true},
      {label: 'X, Ом/км', num: true}, {label: 'Iz, А', num: true}, {label: 'Стандарт'}, {label: ''}
    ];
  }
  function cableRowHtml(c, criteria){
    const iz = izForResult(c, criteria);
    const action = cableRowAction(c, criteria);
    const izCell = criteria.estimate
      ? '<td class="rb-num" title="Оценочный режим: нормативные таблицы IEC/ПУЭ не применены">—</td>'
      : `<td class="rb-num">${iz == null ? '—' : fmt(iz, 0)}</td>`;
    return `<tr><td>${cableNameHtml(c, criteria, action)}</td><td>${esc(c.fam || '')}</td>`
      + `<td class="rb-num">${fmt(c.sec, 3)}</td><td class="rb-num">${c.ukv == null ? '—' : fmt(c.ukv, 2)}</td>`
      + `<td class="rb-num">${c.od == null ? '—' : fmt(c.od, 1)}</td><td class="rb-num">${c.r20 == null ? '—' : fmt(c.r20, 3)}</td>`
      + `<td class="rb-num">${c.rmax20 == null ? '—' : fmt(c.rmax20, 3)}</td>`
      + `<td class="rb-num">${c.x == null ? '—' : fmt(c.x, 3)}</td>${izCell}`
      + `<td>${esc(c.std || '')}</td><td>${cableActionButton(c, criteria, action)}</td></tr>`;
  }

  function appendCableBlock(host, t, v, rows){
    const criteria = cableCriteria(t, v, rows);
    if (!criteria) return;
    const body = makeBlock(host, 'rb-cables', 'Близкие кабели из каталога', cableSummary(criteria));
    ensureCableIndex(index => {
      if (!body) return;
      if (!index) { body.innerHTML = '<div class="rb-empty">Индекс кабелей не загружен.</div>'; return; }
      const items = rankIndexCables(index, criteria);
      const estimateNote = criteria.estimate ? ' <b>Оценочный режим:</b> нормативные таблицы IEC/ПУЭ не применены; столбец Iz не рассчитывается.' : '';
      const actionNote = CABLE_ACTION_TOOLS.has(criteria.toolId)
        ? (CABLE_LOCAL_ACTION_TOOLS.has(criteria.toolId)
          ? ' Кнопка «Рассчитать» подставляет доступные расчёту данные выбранного исполнения в текущую форму.'
          : ' Кнопка «Рассчитать» открывает «Кабель по заданному сечению» с переносом выбранного исполнения и данных текущего расчёта.')
        : '';
      const note = `<p class="rb-note"><b>Близкие типоразмеры:</b> ${esc(cableSummary(criteria))}. Это справочные варианты из каталога рядом с расчётным сечением, а не автоматический выбор; проверяйте допустимый ток, способ прокладки, напряжение и паспорт изготовителя. Записи каталога — provisional, R₂₀ — расчётная модель, Rmax₂₀ — предел по стандарту.${actionNote}${estimateNote}</p>`;
      paintListBlock(body, {
        title: 'Близкие кабели из каталога', summary: cableSummary(criteria),
        subtitle: `${cableSummary(criteria)} · каталог provisional; R₂₀ — расчётная модель`,
        note, dialogNote: note,
        columns: cableColumns(), rowHtml: c => cableRowHtml(c, criteria),
        items, closeItems: items.filter(c => c.close),
        facet: {label: 'Семейство', valueOf: c => c.fam || 'Не указано'},
        searchText: c => [c.m, c.fam, c.display, c.std, c.mat, c.ins].join(' '),
        chunk: 100, searchPlaceholder: 'Поиск по марке, семейству, стандарту…', cardFields: [1, 2, 3, 5, 8], cardLimit: 5,
        emptyText: 'Подходящих исполнений рядом с расчётным сечением не найдено.'
      });
    });
  }

  /* -------------------------------------------- кабели из каталога под другими расчётами */

  function appendParamBlock(host, t, v){
    if (!t || t.id !== 'cableparams') return;
    const section = num(v.S), mat = v.mat === 'al' ? 'al' : v.mat === 'cu' ? 'cu' : null;
    const ph = Number.isFinite(num(v.ph)) ? num(v.ph) : 3;
    const temp = Number.isFinite(num(v.temp)) ? num(v.temp) : 70;
    const I = num(v.I), U = num(v.U), L = num(v.L);
    if (!(section > 0) || !mat || !(I >= 0) || !(U > 0) || !(L >= 0)) return;
    const cos = ph === 0 ? 1 : (Number.isFinite(num(v.cos)) ? num(v.cos) : 0.9);
    const alpha = mat === 'al' ? 0.00403 : 0.00393;
    const summary = `S = ${fmt(section, 3)} мм² · ${mat === 'cu' ? 'медь' : 'алюминий'} · T = ${fmt(temp, 0)} °C · I = ${fmt(I, 1)} А · L = ${fmt(L, 0)} м`;
    const body = makeBlock(host, 'rb-params', 'Параметры кабелей из каталога', summary);
    ensureCableIndex(index => {
      if (!body) return;
      if (!index) { body.innerHTML = '<div class="rb-empty">Индекс кабелей не загружен.</div>'; return; }
      const items = rankRecords(recordsFromIndex(index), {
        mat, section, hasR20: true,
        categoryRank: ['power_lv', 'sip', 'power_mv', 'power_hv', 'flexible', 'control', 'special_industrial'],
        corePrefer: ph === 3 ? [3, 4] : [2, 3, 1]
      });
      const note = `<p class="rb-note"><b>Сравнение с каталогом:</b> ${esc(summary)}. В расчёте выше используется удельное сопротивление ρ и введённое X = ${esc(fmt(v.X, 3))} Ом/км. В таблице: R₂₀ — расчётная модель каталога, Rmax₂₀ — предел по стандарту (ГОСТ/IEC); R(T) и потери пересчитаны по L и T для одного кабеля. Это справочные варианты, проверяйте паспорт и допустимый ток по таблицам.</p>`;
      paintListBlock(body, {
        title: 'Параметры кабелей из каталога', summary,
        subtitle: `${summary} · каталог provisional; R₂₀ — расчётная модель`,
        note, dialogNote: note,
        columns: [
          {label: 'Наименование'}, {label: 'Семейство'}, {label: 'R₂₀, Ом/км', num: true}, {label: 'Rmax₂₀', num: true},
          {label: 'X, Ом/км', num: true}, {label: 'R(T), Ом', num: true}, {label: 'ΔU, %', num: true},
          {label: 'Потери, Вт', num: true}, {label: 'Стандарт'}, {label: ''}
        ],
        rowHtml: c => {
          const r20 = c.r20 != null ? c.r20 : c.rmax20;
          const rT = r20 != null ? r20 * (1 + alpha * (temp - 20)) * L / 1000 : null;
          const xLine = (c.x || 0) * L / 1000;
          const sin = Math.sqrt(Math.max(0, 1 - cos * cos));
          const factor = ph === 3 ? Math.sqrt(3) : 2;
          const du = rT != null ? factor * I * (rT * cos + xLine * sin) / U * 100 : null;
          const loss = rT != null ? (ph === 3 ? 3 : 2) * I * I * rT : null;
          return `<tr><td><b>${esc(c.m)}</b>${c.display ? ' ' + esc(c.display) : ''}</td><td>${esc(c.fam || '—')}</td>`
            + `<td class="rb-num">${r20 == null ? '—' : fmt(r20, 3)}</td>`
            + `<td class="rb-num">${c.rmax20 == null ? '—' : fmt(c.rmax20, 3)}</td>`
            + `<td class="rb-num">${fmt(c.x || 0, 3)}</td>`
            + `<td class="rb-num">${rT == null ? '—' : fmt(rT, 3)}</td>`
            + `<td class="rb-num">${du == null ? '—' : fmt(du, 2)}</td>`
            + `<td class="rb-num">${loss == null ? '—' : fmt(loss, 2)}</td>`
            + `<td>${esc(c.std || '')}</td><td>${cableActionButton(c, {toolId: 'cableparams', values: v})}</td></tr>`;
        },
        items, closeItems: items.filter(c => isCloseSection(c.sec, section)),
        facet: {label: 'Семейство', valueOf: c => c.fam || 'Не указано'},
        searchText: c => [c.m, c.fam, c.display, c.std, c.mat, c.ins].join(' '),
        chunk: 100, searchPlaceholder: 'Поиск по марке, исполнению, семейству, стандарту…',
        emptyText: 'Подходящих записей каталога при выбранных материале и сечении не найдено.'
      });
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
        scored.push({c, passes, close: passes && isCloseSection(c.sec, section), diff: Math.abs(c.sec - section)});
      }
      scored.sort((a, b) => (a.passes === b.passes ? 0 : a.passes ? -1 : 1)
        || a.diff - b.diff || a.c.sec - b.c.sec
        || String(a.c.m).localeCompare(String(b.c.m), 'ru') || (a.c.cores || 0) - (b.c.cores || 0));
      const items = scored.map(x => x.c);
      const note = `<p class="rb-note"><b>Термическая проверка по каталогу:</b> ${esc(summary)}; введено k = ${esc(fmt(v.k, 0))} А·√с/мм². Сначала показаны проходящие по k·S ≥ Iк·√t, затем остальные; k взят из паспортных пределов материала/изоляции каталога. Условия Ib ≤ In ≤ Iz и Icu ≥ Iкз проверяются отдельно по введённым данным и применимому стандарту.</p>`;
      paintListBlock(body, {
        title: 'Кабели из каталога по термической стойкости', summary,
        subtitle: `${summary} · введено k = ${fmt(v.k, 0)} А·√с/мм²`,
        note, dialogNote: note,
        columns: [
          {label: 'Наименование'}, {label: 'Семейство'}, {label: 'S, мм²', num: true}, {label: 'k', num: true},
          {label: 'k·S, А·√с', num: true}, {label: 'Проверка'}, {label: 'Стандарт'}, {label: ''}
        ],
        rowHtml: c => `<tr><td><b>${esc(c.m)}</b>${c.display ? ' ' + esc(c.display) : ''}</td><td>${esc(c.fam || '—')}</td>`
          + `<td class="rb-num">${fmt(c.sec, 3)}</td><td class="rb-num">${fmt(c.k, 0)}</td>`
          + `<td class="rb-num">${fmt(c.k * c.sec, 0)}</td>`
          + `<td>${c.k * c.sec >= required ? 'выполняется' : 'не выполняется'}</td>`
          + `<td>${esc(c.std || '')}</td><td>${cableActionButton(c, {toolId: 'cable_protect', values: v})}</td></tr>`,
        items, closeItems: scored.filter(x => x.close).map(x => x.c),
        facet: {label: 'Семейство', valueOf: c => c.fam || 'Не указано'},
        searchText: c => [c.m, c.fam, c.display, c.std, c.k].join(' '),
        chunk: 100, searchPlaceholder: 'Поиск по марке, исполнению, стандарту…',
        emptyText: 'В каталоге нет записей с коэффициентом k для выбранного материала.'
      });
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
      const items = rankRecords(recordsFromIndex(index), {
        mat: cr.mat, categories: cr.categories, section: cr.S, hasR20: true,
        categoryRank: cr.categories, screenPrefer: cr.shield, corePrefer: cr.kind === 'TC' ? [2] : [2, 3, 1]
      });
      const note = `<p class="rb-note"><b>Кабели КИПиА:</b> ${esc(summary)}. R петли пересчитано по R₂₀ каталога для двух жил; ΔU — при заданном токе. Признак экрана указан не у всех исполнений каталога; пустое значение означает «не подтверждено». Для энкодера и RS-485 ёмкость приведена справочно, волновое сопротивление и требования интерфейса проверяйте по паспорту и спецификации.</p>`;
      paintListBlock(body, {
        title: 'Кабели КИПиА и сигнальные из каталога', summary,
        subtitle: `${summary} · каталог provisional; R₂₀ — расчётная модель`,
        note, dialogNote: note,
        columns: [
          {label: 'Наименование'}, {label: 'Семейство'}, {label: 'R₂₀, Ом/км', num: true}, {label: 'R петли, Ом', num: true},
          {label: 'ΔU, В', num: true}, {label: 'ΔU, %', num: true}, {label: 'C, нФ/км', num: true},
          {label: 'Экран / броня'}, {label: 'Ø, мм', num: true}, {label: 'Стандарт'}, {label: ''}
        ],
        rowHtml: c => {
          const r20 = c.r20 != null ? c.r20 : c.rmax20;
          const rLoop = r20 != null ? 2 * r20 * cr.L / 1000 : null;
          const du = rLoop != null ? cr.I * rLoop : null;
          const pct = du != null && cr.U > 0 ? du / cr.U * 100 : null;
          return `<tr><td><b>${esc(c.m)}</b>${c.display ? ' ' + esc(c.display) : ''}</td><td>${esc(c.fam || '—')}</td>`
            + `<td class="rb-num">${r20 == null ? '—' : fmt(r20, 3)}</td>`
            + `<td class="rb-num">${rLoop == null ? '—' : fmt(rLoop, 2)}</td>`
            + `<td class="rb-num">${du == null ? '—' : fmt(du, 3)}</td>`
            + `<td class="rb-num">${pct == null ? '—' : fmt(pct, 2)}</td>`
            + `<td class="rb-num">${c.c == null ? '—' : fmt(c.c, 1)}</td>`
            + `<td>${esc(screenLabel(c))}${c.armor && c.armor !== 'none' ? ' / ' + esc(armorLabel(c.armor)) : ''}</td>`
            + `<td class="rb-num">${c.od == null ? '—' : fmt(c.od, 1)}</td>`
            + `<td>${esc(c.std || '')}</td><td>${cableActionButton(c, {toolId: t.id, values: v})}</td></tr>`;
        },
        items, closeItems: items.filter(c => Math.abs(c.sec - cr.S) <= Math.max(cr.S * 0.5, 0.1)),
        facet: {label: 'Семейство', valueOf: c => c.fam || 'Не указано'},
        searchText: c => [c.m, c.fam, c.display, c.std, c.catId].join(' '),
        chunk: 100, searchPlaceholder: 'Поиск по марке, исполнению, стандарту…',
        emptyText: 'Подходящих записей каталога при выбранных материале, сечении и категории не найдено.'
      });
    });
  }

  function routingCriteria(t, v){
    if (!t) return null;
    if (t.id === 'emc_cable_guidance') {
      const signal = String(v.signal || 'analog');
      const shield = String(v.shield || 'both');
      return {kind: signal, route: String(v.route || 'same'), environment: 'normal',
        shield: shield === 'none' ? 'unshielded' : 'appropriate', categories: ['instrumentation', 'control', 'signal', 'special_industrial'], emc: true};
    }
    if (t.id !== 'cable_routing_planner') return null;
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
    const title = cr.emc ? 'Кабели для ЭМС-линий из каталога' : 'Кабели из каталога под условия трассы';
    const summary = cr.emc ? `сигнал ${cr.kind} · трасса ${cr.route} · ${cr.shield === 'unshielded' ? 'без экрана' : 'экран предпочтителен'}`
      : `${cr.kind} · ${cr.route} · ${cr.environment}`;
    const body = makeBlock(host, 'rb-routing', title, summary);
    ensureCableIndex(index => {
      if (!body) return;
      if (!index) { body.innerHTML = '<div class="rb-empty">Индекс кабелей не загружен.</div>'; return; }
      const records = recordsFromIndex(index);
      const base = {
        mat: cr.kind === 'power' ? 'cu' : null, categories: cr.categories,
        categoryRank: cr.categories, screenPrefer: cr.kind === 'vfd' || cr.shield !== 'unshielded',
        armorPrefer: cr.route === 'ground', firePrefer: cr.environment === 'fire', section: 0
      };
      let items = rankRecords(records, base);
      if (cr.environment === 'fire') {
        const withFire = items.filter(c => (c.fire & 3) !== 0);
        if (withFire.length) items = withFire;
      }
      const catLabel = {power_lv: 'силовой НН', power_mv: 'силовой СН', instrumentation: 'КИПиА', signal: 'сигнальный', control: 'контрольный', special_industrial: 'специальный'};
      const envNote = ['wet', 'uv', 'chemical'].includes(cr.environment)
        ? ' Стойкость к влаге, УФ и химической среде не закодирована в признаках каталога — подтверждайте по ТУ/паспорту конкретного кабеля.'
        : (cr.emc ? ' Признак экрана указан не у всех записей каталога; тип экрана, ёмкость и требования ЭМС проверяйте по паспорту и проекту.' : '');
      const note = `<p class="rb-note"><b>${cr.emc ? 'Кабели для ЭМС-линий' : 'Кабели под условия трассы'}:</b> ${esc(summary)}. Показаны исполнения нужного назначения с учётом экрана, брони и пожарных признаков; это справочная выборка, а не подтверждение допустимости прокладки.${envNote}</p>`;
      paintListBlock(body, {
        title, summary,
        subtitle: `${summary} · каталог provisional`,
        note, dialogNote: note,
        columns: [
          {label: 'Наименование'}, {label: 'Семейство'}, {label: 'Категория'}, {label: 'Экран'}, {label: 'Броня'},
          {label: 'Пожарные признаки'}, {label: 'T, °C', num: true}, {label: 'Ø, мм', num: true},
          {label: 'Rизг, мм', num: true}, {label: 'Стандарт'}, {label: ''}
        ],
        rowHtml: c => {
          const temp = c.tmin == null && c.tmaxAmb == null ? '—'
            : `${c.tmin == null ? '—' : fmt(c.tmin, 0)}…${c.tmaxAmb == null ? '—' : fmt(c.tmaxAmb, 0)}`;
          return `<tr><td><b>${esc(c.m)}</b>${c.display ? ' ' + esc(c.display) : ''}</td><td>${esc(c.fam || '—')}</td>`
            + `<td>${esc(catLabel[c.catId] || c.catId || '—')}</td><td>${esc(screenLabel(c))}</td>`
            + `<td>${esc(armorLabel(c.armor))}</td><td>${esc(fireList(c.fire).join(', ') || '—')}</td>`
            + `<td class="rb-num">${esc(temp)}</td><td class="rb-num">${c.od == null ? '—' : fmt(c.od, 1)}</td>`
            + `<td class="rb-num">${c.bend == null ? '—' : fmt(c.bend, 0)}</td>`
            + `<td>${esc(c.std || '')}</td><td>${cableOpenButton(c)}</td></tr>`;
        },
        items, closeItems: items,
        facet: {label: 'Семейство', valueOf: c => c.fam || 'Не указано'},
        searchText: c => [c.m, c.fam, c.display, c.std, catLabel[c.catId] || c.catId, armorLabel(c.armor)].join(' '),
        chunk: 100, searchPlaceholder: 'Поиск по марке, категории, исполнению, стандарту…',
        emptyText: 'Подходящих записей каталога при выбранных условиях не найдено.'
      });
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
      const note = `<p class="rb-note"><b>Кабельные вводы по диаметру:</b> ${esc(summary)}. Найдено ${list.length}. Записи каталога имеют статус provisional; IP и материал заполнены не у всех, стандарт и Ex-исполнение в каталоге не подтверждены — проверяйте по сертификату и паспорту ввода.</p>`;
      paintListBlock(body, {
        title: 'Кабельные вводы из каталога', summary, subtitle: `${summary} · каталог provisional`,
        note, dialogNote: note,
        columns: [
          {label: 'Производитель'}, {label: 'Серия'}, {label: 'Резьба'}, {label: 'Ø кабеля, мм', num: true},
          {label: 'Материал'}, {label: 'IP'}, {label: 'Статус'}, {label: ''}
        ],
        rowHtml: a => {
          const rec = {pid: '', m: [a.mfr, a.series || a.type].filter(Boolean).join(' ') || 'Кабельный ввод', display: `Ø ${fmt(a.odMin, 2)}…${fmt(a.odMax, 2)} мм`, odMin: a.odMin, odMax: a.odMax};
          return `<tr><td>${esc(a.mfr || '')}</td><td>${esc(a.series || a.type || '')}</td><td>${esc(a.thread || '—')}</td>`
            + `<td class="rb-num">${fmt(a.odMin, 2)}…${fmt(a.odMax, 2)}</td><td>${esc(a.material || '—')}</td>`
            + `<td>${a.ip == null ? '—' : esc(String(a.ip))}</td><td>${esc(a.status || '')}</td><td>${cableActionButton(rec, {toolId: 'cable_gland_select', values: v})}</td></tr>`;
        },
        items: list, closeItems: list,
        facet: {label: 'Производитель', valueOf: a => a.mfr || 'Не указано'},
        searchText: a => [a.mfr, a.series, a.type, a.thread, a.material, a.status].join(' '),
        chunk: 50, searchPlaceholder: 'Поиск по производителю, серии, резьбе…',
        emptyText: `Кабельных вводов с диапазоном, включающим ${fmt(d, 2)} мм, в каталоге не найдено.`
      });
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
      const note = `<p class="rb-note"><b>Трубы из каталога:</b> ${esc(summary)}. Показаны трубы с внутренним диаметром не меньше требуемого по заданному пределу заполнения; расчёт заполнения — геометрический, нормативная справка приведена в блоке «Нормативная основа». Записи труб имеют статус provisional, стандарт в каталоге не указан — проверяйте по паспорту изделия.</p>`;
      paintListBlock(body, {
        title: 'Трубы из каталога', summary, subtitle: `${summary} · каталог provisional`,
        note, dialogNote: note,
        columns: [
          {label: 'Производитель'}, {label: 'Тип'}, {label: 'Материал'}, {label: 'Ø наруж., мм', num: true},
          {label: 'Ø внутр., мм', num: true}, {label: 'Заполнение, %', num: true}, {label: 'Статус'}, {label: ''}
        ],
        rowHtml: a => {
          const fill = area / (Math.PI * a.inner * a.inner / 4) * 100;
          const rec = {pid: '', m: [a.mfr, a.type].filter(Boolean).join(' ') || 'Труба', display: `Ø внутр. ${fmt(a.inner, 1)} мм`, inner: a.inner};
          return `<tr><td>${esc(a.mfr || '')}</td><td>${esc(a.type || '—')}</td><td>${esc(a.material || '—')}</td>`
            + `<td class="rb-num">${a.outer == null ? '—' : fmt(a.outer, 1)}</td>`
            + `<td class="rb-num">${fmt(a.inner, 1)}</td><td class="rb-num">${fmt(fill, 1)}</td>`
            + `<td>${esc(a.status || '')}</td><td>${cableActionButton(rec, {toolId: 'conduitfill', values: v})}</td></tr>`;
        },
        items: list, closeItems: list.filter(a => a.inner <= requiredInner * 1.5 + 1e-9),
        facet: {label: 'Производитель / тип', valueOf: a => [a.mfr, a.type].filter(Boolean).join(' · ') || 'Не указано'},
        searchText: a => [a.mfr, a.type, a.material, a.status, a.outer, a.inner].join(' '),
        chunk: 50, searchPlaceholder: 'Поиск по производителю, типу, материалу…',
        emptyText: `Труб с внутренним диаметром не менее ${fmt(requiredInner, 1)} мм в каталоге не найдено.`
      });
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
        .filter(x => x.S > 0 && x.r20 > 0)
        .sort((a, b) => Math.abs(a.S - cr.S) - Math.abs(b.S - cr.S) || a.S - b.S);
      const factor = 1 + cr.alpha * (cr.T - 20);
      const columns = [
        {label: 'S, мм²', num: true}, {label: 'R₂₀max, Ом/км', num: true}, {label: 'R(T)max, Ом/км', num: true},
        cr.tool === 'wirelengthr' ? {label: 'L по R₂₀max, м', num: true} : {label: 'R(T)max расч., Ом', num: true},
        cr.tool === 'wirelengthr' ? {label: 'Δ к геом., м', num: true} : {label: 'Δ к геом., Ом', num: true},
        {label: ''}
      ];
      const wireRefRecord = x => ({pid: '', m: 'IEC 60228 / ГОСТ 22483 (класс 2)', display: `${fmt(x.S, 3)} мм²`, sec: x.S, mat: cr.mat, ins: null, x: null, cores: null, k: null, catId: ''});
      const wireRefAction = x => cableActionButton(wireRefRecord(x), {toolId: cr.tool, values: v});
      const note = cr.tool === 'wiresectionr'
        ? '<p class="rb-note"><b>Сечение по стандарту:</b> показаны все стандартные сечения и их максимальное R₂₀ по IEC 60228 (класс 2); R(T)max — верхний предел сопротивления при заданной температуре и длине. Геометрическая оценка выше остаётся в строке результата. Для гибких жил класса 5 справочник содержит ограниченный набор сечений; для других материалов (серебро, латунь и т. п.) таблица не применяется — используется геометрическая оценка.</p>'
        : '<p class="rb-note"><b>Проверка по стандарту:</b> R₂₀max — максимальное сопротивление жилы при 20 °C по IEC 60228 / ГОСТ 22483 (класс 2); R(T)max — верхний предел при заданной температуре. Сравнение с геометрической оценкой показывает влияние допуска и класса жилы, а не заменяет расчёт. Для гибких жил класса 5 справочник содержит ограниченный набор сечений; для других материалов (серебро, латунь и т. п.) таблица не применяется — используется геометрическая оценка.</p>';
      paintListBlock(body, {
        title: 'Справочник IEC 60228 / ГОСТ 22483 (класс 2)', summary,
        subtitle: `${cr.mat === 'cu' ? 'медь' : 'алюминий'} · IEC 60228 / ГОСТ 22483, класс 2`,
        note, dialogNote: note, columns,
        rowHtml: x => {
          const rT = x.r20 * factor;
          if (cr.tool === 'wirelengthr') {
            const L = (cr.R - cr.Rc) * 1000 * cr.parallel / (x.r20 * factor * cr.path);
            return `<tr><td class="rb-num"><b>${fmt(x.S, 3)}</b></td><td class="rb-num">${fmt(x.r20, 3)}</td>`
              + `<td class="rb-num">${fmt(rT, 3)}</td><td class="rb-num">${fmt(L, 2)}</td>`
              + `<td class="rb-num">${cr.geom == null ? '—' : fmt(L - cr.geom, 2)}</td><td>${wireRefAction(x)}</td></tr>`;
          }
          const rStd = x.r20 * factor / 1000 * cr.L * cr.path / cr.parallel;
          const geom = cr.tool === 'wireRls' ? cr.geom : cr.R - cr.Rc;
          return `<tr><td class="rb-num"><b>${fmt(x.S, 3)}</b></td><td class="rb-num">${fmt(x.r20, 3)}</td>`
            + `<td class="rb-num">${fmt(rT, 3)}</td><td class="rb-num">${fmt(rStd, 4)}</td>`
            + `<td class="rb-num">${geom == null ? '—' : fmt(rStd - geom, 4)}</td><td>${wireRefAction(x)}</td></tr>`;
        },
        items: entries, closeItems: entries.filter(x => isCloseSection(x.S, cr.S)),
        searchText: x => `${fmt(x.S, 3)} мм² ${fmt(x.r20, 3)} Ом/км`,
        chunk: 50, searchPlaceholder: 'Поиск по сечению или сопротивлению…'
      });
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
      const note = `<p class="rb-note"><b>СИП из каталога:</b> минимальное сечение ${esc(fmt(minSection, 2))} мм² определено по ПУЭ (результат выше). Показаны исполнения СИП по ГОСТ 31946-2012 с сечением не менее минимального; записи каталога имеют статус provisional, R₂₀ — расчётная модель, Rmax₂₀ — предел по стандарту.</p>`;
      paintListBlock(body, {
        title: 'Провода СИП из каталога', summary,
        subtitle: `${summary} · каталог provisional; R₂₀ — расчётная модель`,
        note, dialogNote: note,
        columns: [
          {label: 'Наименование'}, {label: 'Семейство'}, {label: 'S, мм²', num: true}, {label: 'R₂₀, Ом/км', num: true},
          {label: 'Rmax₂₀', num: true}, {label: 'X, Ом/км', num: true}, {label: 'Ø, мм', num: true},
          {label: 'Стандарт'}, {label: ''}
        ],
        rowHtml: c => `<tr><td><b>${esc(c.m)}</b>${c.display ? ' ' + esc(c.display) : ''}</td><td>${esc(c.fam || '—')}</td>`
          + `<td class="rb-num">${fmt(c.sec, 2)}</td>`
          + `<td class="rb-num">${c.r20 == null ? '—' : fmt(c.r20, 3)}</td>`
          + `<td class="rb-num">${c.rmax20 == null ? '—' : fmt(c.rmax20, 3)}</td>`
          + `<td class="rb-num">${c.x == null ? '—' : fmt(c.x, 3)}</td>`
          + `<td class="rb-num">${c.od == null ? '—' : fmt(c.od, 1)}</td>`
          + `<td>${esc(c.std || '')}</td><td>${cableActionButton(c, {toolId: 'vl_min_section_pue', values: v})}</td></tr>`,
        items: scored, closeItems: scored.filter(c => c.sec <= minSection * 1.5 + 1e-9),
        facet: {label: 'Семейство', valueOf: c => c.fam || 'Не указано'},
        searchText: c => [c.m, c.fam, c.display, c.std, c.sec].join(' '),
        chunk: 50, searchPlaceholder: 'Поиск по марке, исполнению, стандарту…',
        emptyText: 'Подходящих записей СИП в каталоге не найдено.'
      });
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
    } else if (t.id === 'thermal_relay_select' || t.id === 'motor_mpcb_select' || t.id === 'motor_fuse_select' || t.id === 'motor_star_delta_check') {
      currentA = num(v.I) || rowNumber(rows, /^Ток двигателя/);
      speed = null;
    } else if (t.id === 'motor_coordination_check') {
      currentA = num(v.Ib) || rowNumber(rows, /^Ток/);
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

  function rankRelatedMotorsAll(items, criteria){
    if (!Array.isArray(items) || !criteria) return [];
    const usePower = criteria.powerKw > 0;
    const scored = [];
    for (const item of items) {
      if (!item || !item.m) continue;
      const p = num(item.P), i = num(item.I), n = num(item.n);
      let metric = null;
      if (usePower) {
        if (!(p > 0)) continue;
        metric = Math.abs(p - criteria.powerKw) / Math.max(p, criteria.powerKw);
      } else {
        if (!(i > 0)) continue;
        metric = Math.abs(i - criteria.currentA) / Math.max(i, criteria.currentA);
      }
      if (criteria.speed > 0 && n > 0) metric += Math.min(0.35, Math.abs(n - criteria.speed) / Math.max(n, criteria.speed) * 0.35);
      scored.push({item, metric, p: p || 0, n: n || 0, close: metric <= 0.35});
    }
    scored.sort((a, b) => a.metric - b.metric || a.p - b.p || String(a.item.m).localeCompare(String(b.item.m), 'ru'));
    return scored;
  }
  function rankRelatedMotors(items, criteria, limit){
    return rankRelatedMotorsAll(items, criteria).slice(0, limit || 6).map(x => x.item);
  }

  function motorSummary(criteria){
    const parts = [];
    if (criteria.powerKw) parts.push(`P ≈ ${fmt(criteria.powerKw, 2)} кВт`);
    if (criteria.currentA) parts.push(`I ≈ ${fmt(criteria.currentA, 2)} А`);
    if (criteria.speed) parts.push(`n ≈ ${fmt(criteria.speed, 0)} об/мин`);
    return parts.join(' · ');
  }

  function appendMotorBlock(host, t, v, rows){
    const criteria = motorCriteria(t, v, rows);
    if (!criteria) return;
    const data = motorData();
    const body = makeBlock(host, 'rb-motors', 'Близкие электродвигатели из справочника', motorSummary(criteria), 'Загрузка справочника…');
    if (!data || !Array.isArray(data.items)) {
      if (body) body.innerHTML = '<div class="rb-empty">Справочник двигателей не загружен.</div>';
      return;
    }
    const ranked = rankRelatedMotorsAll(data.items, criteria);
    const seriesMap = new Map(((data && data.series) || []).map(s => [s.id, s.label || s.id]));
    const note = `<p class="rb-note"><b>Похожие двигатели:</b> ${esc(motorSummary(criteria))}. Подбор ориентировочный по каталогу справочника обмотчика; проверяйте мощность, обороты, ток и напряжение по шильдику и паспорту конкретного двигателя.</p>`;
    paintListBlock(body, {
      title: 'Близкие электродвигатели из справочника', summary: motorSummary(criteria),
      subtitle: `${motorSummary(criteria)} · справочник обмотчика`,
      note, dialogNote: note,
      columns: [
        {label: 'Модель'}, {label: 'Серия'}, {label: 'P, кВт', num: true}, {label: 'n, об/мин', num: true},
        {label: 'I, А', num: true}, {label: 'U, В', num: true}, {label: 'Z', num: true}, {label: 'y'},
        {label: 'w', num: true}, {label: 'd, мм', num: true}, {label: ''}
      ],
      rowHtml: x => {
        const item = x.item;
        return `<tr><td><b>${esc(item.m)}</b></td><td>${esc(seriesMap.get(item.s) || item.s || '')}</td>`
          + `<td class="rb-num">${fmt(item.P, 3)}</td><td class="rb-num">${item.n ? fmt(item.n, 0) : '—'}</td>`
          + `<td class="rb-num">${item.I ? fmt(item.I, 2) : '—'}</td><td class="rb-num">${item.U ? fmt(item.U, 0) : '—'}</td>`
          + `<td class="rb-num">${item.Z == null ? '—' : item.Z}</td><td>${esc(item.y || '—')}</td>`
          + `<td class="rb-num">${item.w == null ? '—' : item.w}</td><td class="rb-num">${item.d == null ? '—' : fmt(item.d, 3)}</td>`
          + `<td>${cableActionButton({pid:'', m:item.m || '', display:seriesMap.get(item.s) || item.s || '', P:item.P, n:item.n, I:item.I, U:item.U, s:item.s, series:seriesMap.get(item.s) || item.s || ''}, {toolId: t.id, values: v}, undefined, `<button type="button" class="rb-calc-secondary" data-rb-open-tool="motor_catalog" data-rb-query="${esc(item.m)}">В каталог</button>`)}</td></tr>`;
      },
      items: ranked, closeItems: ranked.filter(x => x.close),
      facet: {label: 'Серия', valueOf: x => seriesMap.get(x.item.s) || x.item.s || 'Не указано'},
      searchText: x => [x.item.m, seriesMap.get(x.item.s) || x.item.s, x.item.P, x.item.I, x.item.U].join(' '),
      chunk: 100, searchPlaceholder: 'Поиск по модели, серии, мощности, току…',
      emptyText: 'Похожих двигателей в каталоге не найдено.'
    });
  }

  /* ------------------------------------- периферия ЧРП (каталог) */

  function vfdAccessoryParamsText(item){
    const parts = [];
    const add = (l, v, u) => { if (v !== null && v !== undefined && v !== '') parts.push(l + ' ' + v + (u ? ' ' + u : '')); };
    if (item.kind === 'brake_resistor') {
      add('R', fmt(item.resistance_ohm, 3), 'Ом'); add('P', fmt(item.continuous_power_w / 1000, 3), 'кВт');
      if (item.voltage) add('U', item.voltage);
    } else if (item.kind === 'brake_selection') {
      if (item.duty) add('режим', item.duty);
      if (item.resistance_ohm != null) add('R рез.', fmt(item.resistance_ohm, 3), 'Ом');
      if (item.continuous_power_w != null) add('P рез.', fmt(item.continuous_power_w / 1000, 3), 'кВт');
      if (item.resistor_qty != null) add('резисторов', item.resistor_qty);
      if (item.rb1_400ohm_200w_qty != null) parts.push('РБ3 ' + (item.light_braking_rb3 || '—') + ' / РБ4 ' + (item.heavy_braking_rb4 || '—'));
    } else if (item.kind === 'sine_filter') {
      add('I50', fmt(item.rated_current_a, 2), 'А'); if (item.typical_drive_kw) add('Pдв', item.typical_drive_kw, 'кВт');
      if (item.min_switching_freq_khz != null) add('fШИМ ≥', item.min_switching_freq_khz, 'кГц');
    } else if (item.kind === 'emc_filter') {
      if (item.rated_current_a != null) add('I', fmt(item.rated_current_a, 1), 'А');
      if (item.voltage_ac) add('U', item.voltage_ac, 'В');
      if (item.leakage_current_ma != null) add('Iут', fmt(item.leakage_current_ma, 3), 'мА');
    } else {
      if (item.inductance_mh != null) add('L', fmt(item.inductance_mh, 4), 'мГн');
      if (item.supply) add('сеть', item.supply); if (item.drive_model) add('привод', item.drive_model);
    }
    return parts.join(' · ') || '—';
  }
  function appendVfdAccessoriesBlock(host, t, v, rows){
    if (!t || !['vfd_filter_select', 'vfd_brake_resistor_select'].includes(t.id)) return;
    for (const row of rows || []) if (row && /^(Ошибка ввода|Расчёт остановлен|Расчёт не выполнен)$/.test(String(row[0] || ''))) return;
    const isFilter = t.id === 'vfd_filter_select';
    const current = isFilter ? (num(v.Idev) || num(v.I)) : NaN;
    const rmin = isFilter ? NaN : num(v.Rmin);
    const pres = isFilter ? NaN : num(v.Pres);
    if (isFilter && !(current > 0)) return;
    if (!isFilter && !(rmin > 0) && !(pres > 0)) return;
    const summary = isFilter ? `I фильтра ≈ ${fmt(current, 2)} А` : `R ≥ ${fmt(rmin, 2)} Ом · P ≥ ${fmt(pres, 0)} Вт`;
    const title = isFilter ? 'Фильтры и дроссели ЧРП из каталога' : 'Тормозные резисторы ЧРП из каталога';
    const body = makeBlock(host, 'rb-vfd-accessories', title, summary);
    ensureProtectionData(api => {
      if (!body) return;
      if (!api) { body.innerHTML = '<div class="rb-empty">Каталог периферии ЧРП не загружен: обновите страницу.</div>'; return; }
      try {
        const layer = isFilter ? 'filters' : 'brakes';
        const all = api.selectVfdAccessories({layer}).items;
        const eligible = item => {
          if (isFilter) return item.rated_current_a != null && item.rated_current_a >= current - 1e-9;
          const rOk = !(rmin > 0) || (item.resistance_ohm != null && item.resistance_ohm >= rmin - 1e-9);
          const pOk = !(pres > 0) || (item.continuous_power_w != null && item.continuous_power_w >= pres - 1e-9);
          return rOk && pOk && (item.resistance_ohm != null || item.continuous_power_w != null);
        };
        const items = all.map(item => Object.assign({}, item, {eligible: eligible(item)}))
          .sort((a, b) => Number(b.eligible) - Number(a.eligible)
            || String(a.manufacturer || '').localeCompare(String(b.manufacturer || ''), 'ru')
            || String(a.model || '').localeCompare(String(b.model || ''), 'ru'));
        const close = items.filter(x => x.eligible);
        const note = `<p class="rb-note"><b>${esc(title)}:</b> ${esc(summary)}. Показаны карточки каталога периферии ЧРП (167 подтверждённых строк: KEB, INSTART, ОВЕН, Schaffner, TDK); для строк подбора INSTART/ОВЕН каталог задаёт готовые сочетания. `
          + (isFilter ? 'Подходящими отмечены фильтры/дроссели с номинальным током не ниже введённого; напряжение, категорию ЭМС, f_ШИМ и длину кабеля проверяйте по паспорту.' : 'Подходящими отмечены резисторы с R ≥ Rmin и длительной мощностью не ниже допустимой; для импульсного режима сверяйте P6/P25/P40 и ПВ по каталогу.')
          + ' Совместимость с конкретным приводом подтверждает только изготовитель.</p>';
        paintListBlock(body, {
          title, summary, subtitle: `${summary} · подходящих ${close.length} из ${items.length}`,
          note, dialogNote: note, fixedLayout: true,
          columns: [
            {label: 'Тип', width: '12%'}, {label: 'Производитель', width: '10%'}, {label: 'Серия / группа', width: '13%'},
            {label: 'Модель / привод', width: '17%'}, {label: 'Параметры', width: '25%'}, {label: 'Подходит', width: '8%'}, {label: 'Статус', width: '9%'}, {label: '', width: '6%'}
          ],
          rowHtml: x => `<tr><td>${esc(x.kindLabel || x.kind)}</td><td>${esc(x.manufacturer || '')}</td><td>${esc(x.series || '')}</td>`
            + `<td><b>${esc(x.model || '')}</b></td><td>${esc(vfdAccessoryParamsText(x))}</td>`
            + `<td>${x.eligible ? 'да' : '—'}</td><td>${esc(api.statusLabel ? api.statusLabel(x.status) : x.status)}</td>`
            + `<td>${cableActionButton({pid: x.id || '', m: x.model || '', display: [x.manufacturer, x.series].filter(Boolean).join(' · '), manufacturer: x.manufacturer || '', series: x.series || '', kind: x.kind || '', kindLabel: x.kindLabel || '', rated_current_a: x.rated_current_a, resistance_ohm: x.resistance_ohm, continuous_power_w: x.continuous_power_w, status: x.status}, {toolId: t.id, values: v}, undefined, `<button type="button" class="rb-calc-secondary" data-rb-open-tool="vfd_accessories" data-rb-query="${esc(x.model || '')}">В каталог</button>`)}</td></tr>`,
          items, closeItems: close.length ? close : items,
          facet: {label: 'Производитель', valueOf: x => x.manufacturer || 'Не указано'},
          searchText: x => [x.kindLabel, x.manufacturer, x.series, x.model, x.drive_model, vfdAccessoryParamsText(x), x.status].join(' '),
          chunk: 50, searchPlaceholder: 'Поиск по типу, производителю, модели, параметрам…',
          emptyText: 'Позиций периферии в каталоге нет.'
        });
      } catch (e) { body.innerHTML = `<div class="rb-empty">Не удалось построить блок периферии: ${esc(e && e.message || e)}</div>`; }
    });
  }

  /* ------------------------------------- ЧРП (каталог) */

  function vfdCriteria(t, v, rows){
    if (!t || !VFD_TOOLS.has(t.id)) return null;
    for (const row of rows || []) {
      if (row && /^(Ошибка ввода|Расчёт остановлен|Расчёт не выполнен)$/.test(String(row[0] || ''))) return null;
    }
    const o = v || {};
    if (t.id === 'vfd') {
      const powerKw = num(o.Pn);
      if (!(powerKw > 0)) return null;
      return {toolId: t.id, powerKw, voltageV: 400, factor: 1.05};
    }
    if (t.id === 'vfdreactor') {
      const motorP = num(o.motorP), motorI = num(o.motorI), U = num(o.U);
      let powerKw = motorP;
      if (!(powerKw > 0) && motorI > 0 && U > 0) powerKw = Math.sqrt(3) * U * motorI * 0.85 / 1000;
      if (!(powerKw > 0)) return null;
      return {toolId: t.id, powerKw, voltageV: U > 0 ? U : 400, factor: 1.05, currentA: motorI > 0 ? motorI : null};
    }
    if (t.id === 'vfd_filter_select') {
      const I = num(o.I);
      if (!(I > 0)) return null;
      return {toolId: t.id, powerKw: null, voltageV: 400, factor: 1, currentA: I};
    }
    return null;
  }
  function appendVfdCatalogBlock(host, t, v, rows){
    const cr = vfdCriteria(t, v, rows);
    if (!cr) return;
    const summaryParts = [];
    if (cr.powerKw > 0) summaryParts.push(`P ≈ ${fmt(cr.powerKw, 2)} кВт`);
    if (cr.currentA > 0) summaryParts.push(`I ≈ ${fmt(cr.currentA, 2)} А`);
    summaryParts.push(`${fmt(cr.voltageV, 0)} В`);
    const summary = summaryParts.join(' · ');
    const body = makeBlock(host, 'rb-vfd-catalog', 'ЧРП из каталога: ориентировочный ток и подтверждённые позиции', summary, 'Загрузка каталога ЧРП…');
    ensureProtectionData(api => {
      if (!body) return;
      if (!api) { body.innerHTML = '<div class="rb-empty">Каталог аппаратов защиты и ЧРП не загружен: обновите страницу.</div>'; return; }
      try {
        let res, items = [], note = '';
        if (cr.powerKw > 0) {
          res = api.selectVfd(cr.powerKw, {voltageV: cr.voltageV, factor: cr.factor, currentA: cr.currentA != null ? cr.currentA : undefined});
        } else {
          const required = cr.currentA * cr.factor;
          const cat = api.selectVfdCatalog({voltageV: cr.voltageV, minCurrent: required, status: 'verified'});
          res = {ok: true, powerKw: null, voltageV: cr.voltageV, factor: cr.factor, motorCurrentA: cr.currentA, requiredCurrentA: required, candidates: cat.candidates, total: cat.total, catalogTotal: cat.totalAll};
        }
        if (!res || !res.ok) {
          body.innerHTML = `<div class="rb-empty">${esc(res && res.error || 'Не удалось выполнить подбор ЧРП')}</div>`;
          return;
        }
        items = res.candidates || [];
        const required = res.requiredCurrentA;
        const families = typeof api.vfdFamilies === 'function' ? api.vfdFamilies() : [];
        const covered = families.filter(f => f.catalog_rows > 0).map(f => f.manufacturer);
        const emptyFamilies = families.filter(f => !f.catalog_rows).map(f => f.manufacturer);
        note = `<p class="rb-note"><b>ЧРП из каталога:</b> ${esc(summary)}. Ориентировочный ток двигателя ${fmt(res.motorCurrentA, 2)} А; с коэффициентом запаса ${fmt(res.factor, 2)} требуемый выходной ток ЧРП ${fmt(required, 2)} А. Найдено подтверждённых позиций: ${res.total} из ${res.catalogTotal} (${esc(covered.join(', ') || 'каталог производителей')}).`
          + (emptyFamilies.length ? ` Без подтверждённых позиционных таблиц остаются: ${esc(emptyFamilies.join(', '))}.` : '')
          + ' Ток по расчётной таблице ориентировочный (cos φ и КПД — инженерные допущения); проверяйте перегрузочный режим, дерейтинг и защиту входной цепи по паспорту привода.</p>';
        if (!items.length) {
          body.innerHTML = note + '<div class="rb-empty">В подтверждённом каталоге нет ЧРП с требуемым током при этом напряжении. Проверьте напряжение, ток и режим перегрузки.</div>';
          return;
        }
        const close = cr.powerKw > 0
          ? items.filter(x => x.rated_power_kw > 0 && Math.abs(x.rated_power_kw - cr.powerKw) / Math.max(x.rated_power_kw, cr.powerKw) <= 0.35)
          : items;
        paintListBlock(body, {
          title: 'ЧРП из каталога: ориентировочный ток и подтверждённые позиции', summary,
          subtitle: `${summary} · требуемый ток ${fmt(required, 2)} А · найдено ${res.total}`,
          note, dialogNote: note, fixedLayout: true,
          columns: [
            {label: 'Производитель', width: '12%'}, {label: 'Серия', width: '14%'}, {label: 'Модель', width: '20%'},
            {label: 'P, кВт', width: '6%', num: true}, {label: 'I вых, А', width: '6%', num: true}, {label: 'U, В', width: '5%', num: true},
            {label: 'Перегрузка', width: '18%'}, {label: 'Артикул', width: '12%'}, {label: 'Статус', width: '7%'}, {label: '', width: '8%'}
          ],
          rowHtml: c => `<tr><td>${esc(c.manufacturer || '')}</td><td>${esc(c.series || '')}</td><td><b>${esc(c.model || '')}</b></td>`
            + `<td class="rb-num">${fmt(c.rated_power_kw, 2)}</td><td class="rb-num">${fmt(c.rated_output_current_a, 1)}</td><td class="rb-num">${fmt(c.supply_voltage_v, 0)}</td>`
            + `<td>${esc(c.overload_mode || '—')}</td><td>${esc(c.article || '—')}</td><td>${esc(api.statusLabel ? api.statusLabel(c.status) : c.status)}</td>`
            + `<td>${cableActionButton({pid: c.article || '', m: c.model || '', display: [c.manufacturer, c.series].filter(Boolean).join(' · '), manufacturer: c.manufacturer || '', series: c.series || '', rated_power_kw: c.rated_power_kw, rated_output_current_a: c.rated_output_current_a, supply_voltage_v: c.supply_voltage_v, overload_mode: c.overload_mode || '', article: c.article || '', status: c.status}, {toolId: t.id, values: v}, undefined, `<button type="button" class="rb-calc-secondary" data-rb-open-tool="vfd_catalog" data-rb-query="${esc(c.model || '')}">В каталог</button>`)}</td></tr>`,
          items, closeItems: close,
          facet: {label: 'Производитель', valueOf: c => c.manufacturer || 'Не указано'},
          searchText: c => [c.manufacturer, c.series, c.model, c.rated_power_kw, c.rated_output_current_a, c.supply_voltage_v, c.overload_mode, c.article, c.status].join(' '),
          chunk: 50, searchPlaceholder: 'Поиск по производителю, серии, модели, артикулу…',
          emptyText: 'Подходящих позиций ЧРП в каталоге нет.'
        });
      } catch (error) {
        body.innerHTML = `<div class="rb-empty">Не удалось построить блок ЧРП: ${esc(error && error.message || error)}</div>`;
      }
    });
  }

  /* ------------------------------------- трансформаторы (справочник) */

  function transformerCriteria(t, v, rows){
    if (!t || !TRANSFORMER_TOOLS.has(t.id)) return null;
    for (const row of rows || []) {
      if (row && /^(Ошибка ввода|Расчёт остановлен|Расчёт не выполнен)$/.test(String(row[0] || ''))) return null;
    }
    const o = v || {};
    let cr = null;
    if (t.id === 'trafo') {
      const S = num(o.S), U1 = num(o.U1), U2 = num(o.U2), uk = num(o.uk);
      if (!(S > 0)) return null;
      cr = {power_kva: S};
      if (U1 > 0) cr.hv_kv = U1;
      if (U2 > 0) cr.lv_kv = U2;
      if (uk > 0) cr.uk_percent = uk;
    } else if (t.id === 'trafoinrush') {
      const S = num(o.S), U = num(o.U);
      if (!(S > 0)) return null;
      cr = {power_kva: S};
      if (U > 0) cr.hv_kv = U > 100 ? U / 1000 : U;
    } else if (t.id === 'trafo_perf') {
      const S = num(o.S), uk = num(o.uk);
      if (!(S > 0)) return null;
      cr = {power_kva: S};
      if (uk > 0) cr.uk_percent = uk;
    } else if (t.id === 'transformer_parallel_compat') {
      const S1 = num(o.S1), S2 = num(o.S2), U1 = num(o.U1), V1 = num(o.V1), uk1 = num(o.uk1), uk2 = num(o.uk2);
      const S = Math.max(S1 || 0, S2 || 0);
      if (!(S > 0)) return null;
      cr = {power_kva: S};
      if (U1 > 0) cr.hv_kv = U1 > 100 ? U1 / 1000 : U1;
      if (V1 > 0) cr.lv_kv = V1 > 100 ? V1 / 1000 : V1;
      if (uk1 > 0 || uk2 > 0) cr.uk_percent = ((uk1 > 0 ? uk1 : 0) + (uk2 > 0 ? uk2 : 0)) / ((uk1 > 0 ? 1 : 0) + (uk2 > 0 ? 1 : 0));
    } else if (t.id === 'control_transformer_select' || t.id === 'transformer_winding' || t.id === 'transformer_turns') {
      /* В справочном реестре специальные трансформаторы представлены
       * шаблонными рядами с другими номиналами, поэтому для этих расчётов
       * показываем категорию целиком (с поиском и фасетом бренда). */
      cr = {category: 'Специальные трансформаторы'};
    }
    if (!cr) return null;
    Object.keys(cr).forEach(k => { if (cr[k] === null || cr[k] === undefined || (typeof cr[k] === 'number' && !Number.isFinite(cr[k]))) delete cr[k]; });
    return cr;
  }

  function transformerSummary(cr){
    const parts = [];
    if (cr.category) parts.push(cr.category);
    if (cr.power_kva > 0) parts.push(`P ≥ ${fmt(cr.power_kva, 3)} кВА`);
    if (cr.hv_kv > 0) parts.push(`ВН ≈ ${fmt(cr.hv_kv, 2)} кВ`);
    if (cr.lv_kv > 0) parts.push(`НН ≈ ${fmt(cr.lv_kv, 3)} кВ`);
    if (cr.uk_percent > 0) parts.push(`uк ≈ ${fmt(cr.uk_percent, 2)} %`);
    if (cr.input_v > 0) parts.push(`${fmt(cr.input_v, 0)} В →`);
    if (cr.output_v > 0) parts.push(`${fmt(cr.output_v, 0)} В`);
    return parts.join(' · ');
  }

  function transformerParamText(m){
    const p = m.parameters || {};
    const parts = [];
    const add = (label, value, digits) => {
      if (value === null || value === undefined || value === '') return;
      parts.push(label + ' ' + (typeof value === 'number' ? fmt(value, digits) : String(value)));
    };
    const cat = String(m.category || '');
    if (cat === 'Силовые и распределительные трансформаторы') {
      add('P', p.power_kva, 3); if (p.power_kva != null) parts.push('кВА');
      if (p.hv_kv != null || p.lv_kv != null) parts.push(`${p.hv_kv != null ? fmt(p.hv_kv, 2) : '—'}/${p.lv_kv != null ? fmt(p.lv_kv, 3) : '—'} кВ`);
      add('гр.', p.vector_group); add('uк', p.uk_percent, 2); if (p.uk_percent != null) parts.push('%');
      add('исп.', p.construction); add('охл.', p.cooling); add('f', p.frequency_hz, 0); if (p.frequency_hz != null) parts.push('Гц');
      add('P₀', p.no_load_loss_w, 0); if (p.no_load_loss_w != null) parts.push('Вт');
      add('Pк', p.load_loss_w, 0); if (p.load_loss_w != null) parts.push('Вт');
      add('i₀', p.no_load_current_percent, 2); if (p.no_load_current_percent != null) parts.push('%');
      add('РПН', p.tap_changer); add('стандарт', p.standard); add('IP', p.ip_rating);
    } else if (cat === 'Трансформаторы тока (CT)') {
      add('I₁', p.primary_current_a, 1); add('I₂', p.secondary_current_a, 1);
      if (p.primary_current_a != null || p.secondary_current_a != null) parts.push('А');
      add('кл.', p.accuracy_class); add('S', p.burden_va, 1); if (p.burden_va != null) parts.push('ВА');
      add('U', p.rated_voltage_kv, 2); if (p.rated_voltage_kv != null) parts.push('кВ');
      add('исп.', p.execution); add('f', p.frequency_hz, 0); add('стандарт', p.standard);
      add('Iтерм', p.thermal_current_ka, 2); if (p.thermal_current_ka != null) parts.push('кА');
      add('Iдин', p.dynamic_current_ka, 2); if (p.dynamic_current_ka != null) parts.push('кА');
      add('изол.', p.insulation_level_kv, 2); if (p.insulation_level_kv != null) parts.push('кВ');
      add('IP', p.ip_rating);
    } else if (cat === 'Трансформаторы напряжения (VT/PT)') {
      add('U₁', p.primary_voltage_kv, 2); if (p.primary_voltage_kv != null) parts.push('кВ');
      add('U₂', p.secondary_voltage_v, 1); if (p.secondary_voltage_v != null) parts.push('В');
      add('кл.', p.accuracy_class); add('S', p.burden_va, 1); if (p.burden_va != null) parts.push('ВА');
      add('тип', p.vt_type); add('схема', p.connection); add('f', p.frequency_hz, 0); add('стандарт', p.standard);
      add('изол.', p.insulation_level_kv, 2); if (p.insulation_level_kv != null) parts.push('кВ'); add('IP', p.ip_rating);
    } else {
      add('подтип', p.subtype); add('P', p.power_kva, 3); if (p.power_kva != null) parts.push('кВА');
      if (p.input_v != null || p.output_v != null) parts.push(`${p.input_v != null ? fmt(p.input_v, 0) : '—'} В → ${p.output_v != null ? fmt(p.output_v, 0) : '—'} В`);
      add('кл. изол.', p.insulation_class); add('IP', p.ip_rating); add('режим', p.duty_cycle);
      add('f', p.frequency_hz, 0); if (p.frequency_hz != null) parts.push('Гц'); add('охл.', p.cooling);
    }
    return parts.join(' · ');
  }

  let transformerWaiters = null;
  function ensureTransformerData(callback){
    const bridge = root.EATransformerCatalog;
    if (bridge && typeof bridge.ready === 'function' && bridge.ready()) { callback(bridge); return; }
    if (typeof require === 'function') {
      let api = bridge;
      try {
        if (!api) api = require('./transformer-catalog.js');
        if (!api || !api.ready || !api.ready()) require('./transformer-catalog-data.js');
        if (!api && root.EATransformerCatalog) api = root.EATransformerCatalog;
        callback(api && api.ready && api.ready() ? api : null);
      } catch (_) { callback(null); }
      return;
    }
    if (typeof document === 'undefined') { callback(null); return; }
    if (transformerWaiters) { transformerWaiters.push(callback); return; }
    transformerWaiters = [callback];
    const finish = ok => {
      const list = transformerWaiters || [];
      transformerWaiters = null;
      const api = ok && root.EATransformerCatalog && root.EATransformerCatalog.ready && root.EATransformerCatalog.ready()
        ? root.EATransformerCatalog : null;
      list.forEach(fn => { try { fn(api); } catch (error) { console.error(error); } });
    };
    const script = document.createElement('script');
    script.src = 'transformer-catalog-data.js';
    script.async = true;
    script.onload = () => finish(true);
    script.onerror = () => finish(false);
    (document.head || document.body || document.documentElement).appendChild(script);
  }

  function transformerActionRecord(item, source){
    const p = item && item.parameters && typeof item.parameters === 'object' ? item.parameters : {};
    const parse = raw => {
      if (raw === null || raw === undefined || raw === '') return null;
      const n = Number(String(raw).replace(',', '.'));
      return Number.isFinite(n) ? n : null;
    };
    let power = parse(p.power_kva);
    if (power === null && item && item.powerValue != null) power = parse(item.powerValue);
    if (power === null) power = parse(p.power_or_class);
    let hv = parse(p.hv_kv);
    if (hv === null) {
      const vk = String(p.voltage_kv == null ? '' : p.voltage_kv).trim();
      if (/^\d+(?:[.,]\d+)?$/.test(vk)) hv = parse(vk);
    }
    return {
      pid: item && item.id || '',
      m: source === 'verified' ? (item && item.designation || '') : (item && item.model || ''),
      display: [item && (item.brand || item.manufacturer), item && item.series].filter(Boolean).join(' · '),
      category: item && item.category || '',
      reference_only: source !== 'verified' || (item && item.status === 'reference_only') || false,
      power_kva: power,
      hv_kv: hv,
      lv_kv: parse(p.lv_kv),
      uk_percent: parse(p.uk_percent),
      no_load_loss_w: parse(p.no_load_loss_w),
      load_loss_w: parse(p.load_loss_w),
      frequency_hz: parse(p.frequency_hz),
      vector_group: p.vector_group || ''
    };
  }

  function appendTransformerBlock(host, t, v, rows){
    const cr = transformerCriteria(t, v, rows);
    if (!cr) return;
    const summary = transformerSummary(cr);
    const verifiedBody = makeBlock(host, 'rb-transformers-verified', 'Трансформаторы из каталога: подтверждённые изделия', summary, 'Загрузка справочника трансформаторов…');
    const referenceBody = makeBlock(host, 'rb-transformers-reference', 'Трансформаторы: серии и модели (справочно)', summary, 'Загрузка справочника трансформаторов…');
    const factsBody = makeBlock(host, 'rb-transformers-facts', 'Трансформаторы: подтверждённые факты по семействам', summary, 'Загрузка справочника трансформаторов…');
    ensureTransformerData(api => {
      if (!api) {
        const msg = '<div class="rb-empty">Справочник трансформаторов не загружен: обновите страницу.</div>';
        if (verifiedBody) verifiedBody.innerHTML = msg;
        if (referenceBody) referenceBody.innerHTML = msg;
        if (factsBody) factsBody.innerHTML = msg;
        return;
      }
      try {
        const status = typeof api.statusLabel === 'function' ? api.statusLabel : s => s;
        /* 1. Подтверждённые изделия из PDF-каталогов. */
        if (verifiedBody) {
          const items = api.rankVerified(cr);
          const note = `<p class="rb-note"><b>Подтверждённые изделия:</b> ${esc(summary)}. Записи перенесены из каталожных PDF со статусом «подтверждено»; указаны только извлечённые обозначение, мощность/класс и напряжение. Перед применением сверяйте полные данные с актуальной редакцией документа. Для отбора по мощности показаны изделия с номиналом не ниже введённого; «только близкие» — ближайшие по мощности и напряжению. <button type="button" data-rb-open-tool="transformer_catalog" data-rb-layer="verified" data-rb-query="">Открыть весь справочник</button></p>`;
          paintListBlock(verifiedBody, {
            title: 'Трансформаторы из каталога: подтверждённые изделия', summary,
            subtitle: `${summary} · подтверждённые изделия (${items.length})`,
            note, dialogNote: note, fixedLayout: true,
            columns: [
              {label: 'Обозначение', width: '15%'}, {label: 'Бренд / изготовитель', width: '16%'}, {label: 'Серия', width: '8%'}, {label: 'Категория', width: '16%'},
              {label: 'Мощность / класс', width: '9%'}, {label: 'Напряжение, кВ', width: '9%'}, {label: 'Статус', width: '13%'}, {label: '', width: '14%'}
            ],
            rowHtml: p => {
              const brand = p.manufacturer || p.brand || '—';
              return `<tr><td><b>${esc(p.designation || '')}</b></td><td>${esc(brand)}${p.standard ? '<br><small>' + esc(p.standard) + '</small>' : ''}</td>`
                + `<td>${esc(p.series || '')}</td><td>${esc(p.category || '')}</td>`
                + `<td class="rb-num">${esc(p.parameters && p.parameters.power_or_class != null ? p.parameters.power_or_class : '—')}</td>`
                + `<td>${esc(p.parameters && p.parameters.voltage_kv ? p.parameters.voltage_kv : '—')}</td>`
                + `<td>${esc(status(p.status))}</td>`
                + `<td>${cableActionButton(transformerActionRecord(p, 'verified'), {toolId: t.id, values: v}, undefined, `<button type="button" class="rb-calc-secondary" data-rb-open-tool="transformer_catalog" data-rb-layer="verified" data-rb-query="${esc(p.designation || '')}">В каталог</button>`)}</td></tr>`;
            },
            items, closeItems: items.filter(x => x.close),
            facet: {label: 'Бренд / изготовитель', valueOf: p => p.manufacturer || p.brand || 'Не указано'},
            searchText: p => [p.designation, p.series, p.brand, p.manufacturer, p.standard, p.category, p.parameters && p.parameters.power_or_class, p.parameters && p.parameters.voltage_kv, status(p.status)].join(' '),
            chunk: 50, searchPlaceholder: 'Поиск по обозначению, серии, бренду…',
            emptyText: 'Среди подтверждённых изделий нет записей под введённые параметры. Реестр серий и моделей приведён в следующем блоке.'
          });
        }
        /* 2. Справочный реестр серий и моделей (типовые шаблоны). */
        if (referenceBody) {
          const items = api.rankModels(cr);
          const note = `<p class="rb-note"><b>Реестр серий и моделей:</b> ${esc(summary)}. Записи имеют статус «справочно»: обозначения сформированы по шаблонам серий, параметры — типовые ориентиры (catalog_template_typical), а не паспортные данные. Отбор по параметрам выполнен по правилам категорий; решение о применении принимает пользователь после сверки с каталогом производителя. <button type="button" data-rb-open-tool="transformer_catalog" data-rb-layer="reference" data-rb-query="">Открыть весь справочник</button></p>`;
          paintListBlock(referenceBody, {
            title: 'Трансформаторы: серии и модели (справочно)', summary,
            subtitle: `${summary} · справочный реестр (${items.length})`,
            note, dialogNote: note, fixedLayout: true,
            columns: [
              {label: 'Обозначение', width: '15%'}, {label: 'Бренд', width: '11%'}, {label: 'Серия', width: '8%'}, {label: 'Категория', width: '14%'},
              {label: 'Параметры (типовой ориентир)', width: '32%'}, {label: 'Статус', width: '12%'}, {label: '', width: '8%'}
            ],
            rowHtml: m => `<tr><td><b>${esc(m.model || '')}</b></td><td>${esc(m.brand || '')}</td>`
              + `<td>${esc(m.series || '')}</td><td>${esc(m.category || '')}</td>`
              + `<td>${esc(transformerParamText(m))}</td>`
              + `<td>${esc(status(m.status))}<br><small>${esc(m.parameter_origin || '')}</small></td>`
              + `<td>${cableActionButton(transformerActionRecord(m, 'reference'), {toolId: t.id, values: v}, undefined, `<button type="button" class="rb-calc-secondary" data-rb-open-tool="transformer_catalog" data-rb-layer="reference" data-rb-query="${esc(m.model || '')}">В каталог</button>`)}</td></tr>`,
            items, closeItems: items.filter(x => x.close),
            facet: {label: 'Бренд', valueOf: m => m.brand || 'Не указано'},
            searchText: m => [m.model, m.brand, m.series, m.category, transformerParamText(m), status(m.status), m.parameter_origin, m.designation_source].join(' '),
            chunk: 50, searchPlaceholder: 'Поиск по обозначению, бренду, серии, параметрам…',
            emptyText: 'В справочном реестре нет записей под введённые параметры.'
          });
        }
        /* 3. Подтверждённые факты по семействам. */
        if (factsBody) {
          const facts = api.facts();
          const note = '<p class="rb-note"><b>Подтверждённые факты по семействам:</b> диапазоны и свойства серий из официальных документов производителей. Факт подтверждает семейство и диапазон, но не конкретный артикул.</p>';
          paintListBlock(factsBody, {
            title: 'Трансформаторы: подтверждённые факты по семействам', summary: `${cr.category || 'все категории'} · фактов: ${facts.length}`,
            subtitle: `${summary} · факты по семействам (${facts.length})`,
            note, dialogNote: note, fixedLayout: true,
            columns: [{label: 'Бренд', width: '12%'}, {label: 'Серия', width: '10%'}, {label: 'Категория', width: '15%'}, {label: 'Факт', width: '37%'}, {label: 'Параметры', width: '16%'}, {label: 'Статус', width: '10%'}],
            rowHtml: f => `<tr><td>${esc(f.brand || '')}</td><td><b>${esc(f.series || '')}</b></td><td>${esc(f.category || '')}</td>`
              + `<td>${esc(f.fact || '')}${f.scope_note ? '<br><small>' + esc(f.scope_note) + '</small>' : ''}</td>`
              + `<td>${esc(Object.entries(f.parameters || {}).map(([k, val]) => k + ': ' + val).join('; '))}</td>`
              + `<td>${esc(status(f.status))}</td></tr>`,
            items: facts, closeItems: facts,
            facet: {label: 'Категория', valueOf: f => f.category || 'Не указано'},
            searchText: f => [f.brand, f.series, f.category, f.fact, f.scope_note, Object.entries(f.parameters || {}).map(([k, val]) => k + ' ' + val).join(' ')].join(' '),
            chunk: 50, searchPlaceholder: 'Поиск по бренду, серии, факту…'
          });
        }
      } catch (error) {
        const msg = `<div class="rb-empty">Не удалось построить справочник трансформаторов: ${esc(error && error.message || error)}</div>`;
        if (verifiedBody) verifiedBody.innerHTML = msg;
        if (referenceBody) referenceBody.innerHTML = msg;
        if (factsBody) factsBody.innerHTML = msg;
      }
    });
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
    if (t.id === 'motor_coordination_check') {
      const current = num(v.Ib);
      if (!(current > 0)) return null;
      return {kind: 'coordination', current, factor: 1.05, setting: Math.round(current * 1.05 * 1000) / 1000, manufacturer: 'all', status: 'verified', toolId: t.id};
    }
    if (t.id === 'overload_relay_iec_60947_4_1') {
      const current = num(v.Ir);
      if (!(current > 0)) return null;
      return {kind: 'overload', current, factor: 1, setting: current, manufacturer: 'all', status: 'verified', toolId: t.id};
    }
    return null;
  }

  function relayCandidates(api, criteria){
    if (!api || typeof api.selectRelays !== 'function' || !criteria) return null;
    const result = api.selectRelays(criteria.current, {
      factor: criteria.factor, manufacturer: criteria.manufacturer || 'all',
      status: criteria.status || 'verified', limit: 0
    });
    return result && result.ok ? result : null;
  }
  function relayRowHtml(candidate, api, rowMap){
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
  }
  function relayTableHtml(result, api, criteria){
    if (!result || !Array.isArray(result.candidates) || !result.candidates.length) {
      const setting = criteria && criteria.setting ? ` для уставки ${fmt(criteria.setting, 3)} А` : '';
      return `<div class="rb-empty">В каталоге нет записей${setting} при выбранном фильтре статуса и производителя. Проверьте фильтр или паспорт реле.</div>`;
    }
    const rowsMeta = typeof api.relayRows === 'function' ? api.relayRows() : [];
    const rowMap = new Map((rowsMeta || []).map(item => [item.id, item]));
    const rows = result.candidates.map(candidate => relayRowHtml(candidate, api, rowMap)).join('');
    const total = result.total > result.candidates.length ? ` Показаны первые ${result.candidates.length} из ${result.total}; уточните производителя или ток.` : '';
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
  function protectionIntroHtml(criteria){
    if (criteria.kind === 'coordination') {
      return `<p class="rb-note"><b>Тепловые реле из каталога:</b> ток двигателя Ib = ${fmt(criteria.current, 2)} А, ориентир уставки ${fmt(criteria.setting, 2)} А (1,05·Ib). Это справочные варианты для проверки цепочки; совместимость с контактором и координация типа 1/2 требуют таблицы изготовителя.</p>`;
    }
    if (criteria.kind === 'overload') {
      return `<p class="rb-note"><b>Тепловые реле из каталога:</b> уставка Ir = ${fmt(criteria.current, 2)} А. Показаны реле, диапазон которых включает эту уставку (близкие — с покрытием уставки); класс расцепления и допуски пуска сверяйте с паспортом выбранного реле.</p>`;
    }
    if (criteria.kind === 'thermal') {
      return `<p class="rb-note"><b>Тепловые реле из каталога:</b> ток двигателя ${fmt(criteria.current, 2)} А, требуемая уставка ${fmt(criteria.setting, 2)} А (${fmt(criteria.factor, 2)}·Iном). Это справочные варианты для повторной проверки, а не автоматический выбор: сверяйте диапазон уставки, класс расцепления и артикул с паспортом реле.</p>`;
    }
    const contactorText = criteria.contactor ? `${fmt(criteria.contactor, 1)} А` : 'не определён';
    const relayText = `ток ${fmt(criteria.current, 2)} А, уставка ${fmt(criteria.setting, 2)} А`
      + (criteria.relayRange ? `, диапазон расчёта ${esc(criteria.relayRange)}` : '')
      + (criteria.tripClass ? `, класс ${esc(criteria.tripClass)}` : '');
    return `<p class="rb-note"><b>Пускатель:</b> предварительный номинал контактора ${esc(contactorText)} по встроенному типовому ряду. Каталожные контакторы IEK (КМИ, ПМ12) приведены в отдельном блоке; совместимость с конкретным тепловым реле и координацию проверяйте по таблицам изготовителя. <b>Тепловое реле:</b> ${esc(relayText)}.</p>`;
  }
  function protectionDisclaimerHtml(){
    return '<p class="rb-note">Каталожные записи приведены со статусом подтверждения; перед применением сверяйте паспорт, схему включения и координацию с пускателем. Подбор не заменяет проверку изготовителя.</p>';
  }
  function protectionBodyHtml(api, criteria){
    const result = relayCandidates(api, criteria);
    return protectionIntroHtml(criteria) + relayTableHtml(result, api, criteria) + protectionDisclaimerHtml();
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

  function mpcbCriteria(t, v, rows){
    if (!t || (t.id !== 'motor_mpcb_select' && t.id !== 'motor_coordination_check')) return null;
    for (const row of rows || []) if (row && /^(Ошибка ввода|Расчёт остановлен|Расчёт не выполнен)$/.test(String(row[0] || ''))) return null;
    const current = t.id === 'motor_coordination_check' ? num(v.Ib) : num(v.I), Isc = num(v.Isc);
    if (!(current > 0)) return null;
    return {current, Isc: Number.isFinite(Isc) ? Isc : null, toolId: t.id};
  }
  function mpcbCandidates(api, criteria){
    if (!api || typeof api.selectMpcb !== 'function' || !criteria) return null;
    const result = api.selectMpcb(criteria.current, criteria.Isc != null ? {icu: criteria.Isc} : {});
    return result && result.ok ? result : null;
  }
  function appendMpcbBlock(host, t, v, rows){
    const cr = mpcbCriteria(t, v, rows);
    if (!cr) return;
    const summary = `I = ${fmt(cr.current, 2)} А${cr.Isc != null ? ' · Iкз = ' + fmt(cr.Isc, 2) + ' кА' : ''}`;
    const body = makeBlock(host, 'rb-mpcb', 'Автоматы защиты двигателя (MPCB) из каталога', summary, 'Загрузка каталога аппаратов защиты…');
    ensureProtectionData(api => {
      if (!body) return;
      if (!api) { body.innerHTML = '<div class="rb-empty">Каталог аппаратов защиты не загружен: откройте подбор MPCB или обновите страницу.</div>'; return; }
      try {
        const result = mpcbCandidates(api, cr);
        if (!result || !result.candidates.length) {
          body.innerHTML = `<p class="rb-note"><b>MPCB из каталога:</b> ${esc(summary)}. В каталоге нет аппарата с диапазоном, включающим этот ток${cr.Isc != null ? ' и отключающей способностью не ниже ' + esc(fmt(cr.Isc, 2)) + ' кА' : ''}. Проверьте ток двигателя и ожидаемый Iкз.</p>`;
          return;
        }
        const items = result.candidates;
        const coordNote = cr.toolId === 'motor_coordination_check'
          ? ' Это предварительный подбор по току двигателя и Icu; координация типа 1/2 не подтверждается без таблицы испытанной комбинации изготовителя.' : '';
        const note = `<p class="rb-note"><b>MPCB из каталога:</b> ${esc(summary)}. Найдено ${result.total}. Показаны аппараты, диапазон уставки которых включает ток двигателя${cr.Isc != null ? '; для Icu проверено требование не ниже ожидаемого Iкз' : ''}. Диапазоны и Icu — из подтверждённых записей MPCB; перед выбором сверяйте магнитный расцепитель, пусковую кривую, координацию типа 1/2 и условный ток КЗ по паспорту изготовителя.${esc(coordNote)}</p>`;
        paintListBlock(body, {
          title: 'Автоматы защиты двигателя (MPCB) из каталога', summary,
          subtitle: `${summary} · каталог MPCB (подтверждённые записи)`,
          note, dialogNote: note,
          columns: [
            {label: 'Производитель'}, {label: 'Серия'}, {label: 'Модель'}, {label: 'Диапазон, А', num: true},
            {label: 'Класс'}, {label: 'Icu, кА', num: true}, {label: 'Артикул'}, {label: 'Статус'}
          ],
          rowHtml: c => {
            const meta = typeof api.statusMeta === 'function' ? api.statusMeta(c.status) : {label: c.status || ''};
            const range = c.range ? `${fmt(c.range[0], 2)}…${fmt(c.range[1], 2)}` : '—';
            return `<tr><td>${esc(c.manufacturer || '')}</td><td>${esc(c.series || '')}</td><td><b>${esc(c.model || '')}</b></td>`
              + `<td class="rb-num">${range}</td><td>${esc(c.tripClass || '—')}</td>`
              + `<td class="rb-num">${c.icu == null ? '—' : fmt(c.icu, 1)}</td>`
              + `<td>${esc(c.article || '—')}</td><td>${esc(meta.label || '')}</td></tr>`;
          },
          items, closeItems: items,
          facet: {label: 'Производитель / серия', valueOf: c => [c.manufacturer, c.series].filter(Boolean).join(' · ') || 'Не указано'},
          searchText: c => [c.manufacturer, c.series, c.model, c.tripClass, c.article, c.range && c.range.join(' ')].join(' '),
          chunk: 50, searchPlaceholder: 'Поиск по производителю, серии, модели, артикулу…'
        });
      } catch (error) { body.innerHTML = `<div class="rb-empty">Не удалось построить подбор MPCB: ${esc(error && error.message || error)}</div>`; }
    });
  }

  const REF_STATUS = {
    verified: 'подтверждено', partially_verified: 'подтверждено частично', reference_only: 'справочно',
    classification_only: 'классификация', engineering_guideline: 'инженерное правило',
    requires_verification: 'требует проверки', transcribed_reference: 'справочник (перенесено)',
    transcribed: 'перенесено из источника'
  };
  function statusText(value){
    const key = String(value || '');
    return REF_STATUS[key] || key || '—';
  }
  function listText(value){
    if (Array.isArray(value)) return value.join(', ');
    if (value && typeof value === 'object') return Object.entries(value).map(([k, v]) => `${k}: ${listText(v)}`).join('; ');
    return String(value == null ? '' : value);
  }
  function appendReferenceBlock(host, t, config){
    if (!t || !config.tools.includes(t.id)) return;
    const summary = typeof config.summary === 'function' ? config.summary(t) : (config.summary || '');
    const body = makeBlock(host, config.className, config.title, summary, 'Загрузка справочных данных…');
    ensureProtectionData(api => {
      if (!body) return;
      if (!api) {
        body.innerHTML = '<div class="rb-empty">База аппаратов защиты не загружена: откройте подбор защиты или обновите страницу.</div>';
        return;
      }
      try {
        const model = config.build(api);
        const items = Array.isArray(model.items) ? model.items : [];
        const note = model.note || '';
        paintListBlock(body, {
          title: config.title, summary, subtitle: model.subtitle || summary,
          note, dialogNote: model.dialogNote || note,
          columns: [
            {label: 'Раздел'}, {label: 'Обозначение'}, {label: 'Значение / требование'},
            {label: 'Примечание'}, {label: 'Статус'}
          ],
          rowHtml: r => `<tr><td>${esc(r.section || '')}</td><td><b>${esc(r.key || '')}</b></td>`
            + `<td>${esc(r.value || '')}</td><td>${esc(r.note || '')}</td><td>${esc(statusText(r.status))}</td></tr>`,
          items, closeItems: items,
          facet: model.facet || {label: 'Раздел', valueOf: r => r.section || 'Не указано'},
          searchText: r => [r.section, r.key, r.value, r.note, statusText(r.status)].join(' '),
          chunk: 50, searchPlaceholder: 'Поиск по разделу, обозначению, тексту…',
          emptyText: model.emptyText || 'Справочных записей не найдено.'
        });
      } catch (error) {
        body.innerHTML = `<div class="rb-empty">Не удалось построить справочную таблицу: ${esc(error && error.message || error)}</div>`;
      }
    });
  }

  function appendCoordinationGuidelinesBlock(host, t){
    appendReferenceBlock(host, t, {
      tools: ['motor_coordination_check'], className: 'rb-coordination-ref',
      title: 'Координация пускателя: справочные правила',
      summary: 'тип 1/2 — только по таблице изготовителя',
      build(api){
        const g = typeof api.coordinationGuidelines === 'function' ? api.coordinationGuidelines() || {} : {};
        const st = g.data_status || 'engineering_guideline';
        const items = [];
        if (g.scpd_definition) items.push({section: 'Координация', key: 'SCPD', value: g.scpd_definition, status: st});
        const cs = g.coordination_status || {};
        if (cs.type_1_type_2) items.push({section: 'Координация', key: 'Типы 1/2', value: cs.type_1_type_2, status: st});
        if (cs.rule) items.push({section: 'Координация', key: 'Правило', value: cs.rule, status: st});
        if (cs.scpd_rule) items.push({section: 'Координация', key: 'SCPD в цепочке', value: cs.scpd_rule, status: st});
        if (Array.isArray(cs.required_record) && cs.required_record.length) items.push({section: 'Координация', key: 'Обязательные данные', value: cs.required_record.join(', '), status: st});
        for (const tpl of g.templates || []) {
          for (const [key, value] of Object.entries(tpl.suggested_protection || {})) {
            items.push({section: 'Шаблоны защиты', key: `${tpl.template_id} · ${key}`, value: String(value), status: tpl.data_status || st});
          }
        }
        if (g.note) items.push({section: 'Координация', key: 'Примечание', value: g.note, status: st});
        return {
          items,
          note: '<p class="rb-note"><b>Справочные правила координации:</b> база не содержит таблиц испытанных комбинаций контактор + реле перегрузки + SCPD; для типа 1/2 нужна таблица или отчёт изготовителя. Показанные правила — инженерные ориентиры, а не подтверждение координации.</p>',
          emptyText: 'Справочных правил координации в базе нет.'
        };
      }
    });
  }

  function appendFuseReferenceBlock(host, t, v){
    appendReferenceBlock(host, t, {
      tools: ['motor_fuse_select'], className: 'rb-fuse-ref',
      title: 'Предохранители gG/aM: справочные данные',
      summary: `Тип ${String(v.kind || '—')} · I = ${fmt(v.I, 1)} А`,
      build(api){
        const f = api.fuses();
        const top = f.dataStatus || 'reference_only';
        const items = [];
        if (f.scope) items.push({section: 'Область', key: 'Назначение', value: f.scope, status: top});
        for (const c of f.classes || []) items.push({
          section: 'Классы', key: c.class || '—',
          value: [c.description, c.breaking_range].filter(Boolean).join(' · '),
          note: c.typical_use || '', status: (c.verification && c.verification.status) || c.data_status || top
        });
        for (const ff of f.formFactors || []) items.push({
          section: 'Форм-факторы', key: ff.family || '—',
          value: `${(ff.sizes || []).join(', ')}${ff.rated_current_span_a ? ' · ' + ff.rated_current_span_a + ' А' : ''}${ff.classes ? ' · ' + ff.classes.join('/') : ''}`,
          note: (ff.verification && ff.verification.evidence) || '',
          status: (ff.verification && ff.verification.status) || top
        });
        for (const r of f.nhRows || []) items.push({
          section: 'Ряды NH gG', key: r.size || '—',
          value: `${Array.isArray(r.rated_current_a) ? r.rated_current_a.join(', ') : (r.rated_current_a || '—')} А${r.uac_v ? ' · ' + r.uac_v + ' В' : ''}`,
          note: r.note || '', status: top
        });
        for (const r of f.nhAmRows || []) items.push({
          section: 'Ряды NH aM', key: `${r.manufacturer || '—'} ${r.size || '—'}`,
          value: `${r.rated_current_a || '—'} А · ${r.uac_v || '—'} В${r.breaking_capacity_ka ? ' · ' + r.breaking_capacity_ka + ' кА' : ''}${r.article ? ' · ' + r.article : ''}`,
          note: [r.item_no ? 'арт. ' + r.item_no : '', r.power_loss_w != null ? 'P ' + r.power_loss_w + ' Вт' : ''].filter(Boolean).join(' · '),
          status: r.status || top
        });
        for (const r of f.nhGGAmRows || []) items.push({
          section: 'NH gG / aM (сводная таблица)', key: r.size || '—',
          value: [r.gg_500_a ? 'gG 500 В: ' + r.gg_500_a : '', r.gg_690_a ? 'gG 690 В: ' + r.gg_690_a : '', r.am_a ? 'aM: ' + r.am_a : ''].filter(Boolean).join(' · '),
          note: [r.examples && r.examples.length ? 'примеры: ' + r.examples.join(', ') : '', r.evidence || ''].filter(Boolean).join(' · '),
          status: r.data_status || 'verified'
        });
        for (const r of f.cylindricalRows || []) items.push({
          section: 'Цилиндрические вставки gG/aM', key: r.size || '—',
          value: [r.gg ? 'gG: ' + r.gg : '', r.am ? 'aM: ' + r.am : '', r.breaking_ka ? r.breaking_ka + ' кА' : ''].filter(Boolean).join(' · '),
          note: [r.series && r.series.length ? r.series.join(', ') : '', r.evidence || ''].filter(Boolean).join(' · '),
          status: r.data_status || 'verified'
        });
        for (const r of f.rules || []) items.push({
          section: 'Правила выбора', key: r.id || '—', value: r.text || '',
          note: r.warning || r.formula || '', status: r.data_status || top
        });
        for (const p of (f.structure && f.structure.parts) || []) items.push({
          section: 'Структура IEC 60269', key: p.part || '—', value: p.scope || '',
          status: (f.structure && f.structure.data_status) || top
        });
        return {
          items, subtitle: `Предохранители gG/aM · ${statusText(top)}`,
          note: `<p class="rb-note"><b>Справочник предохранителей:</b> классы gG/aM/aR, форм-факторы, ряд NH gG и правила выбора. Данные имеют статус «${esc(statusText(top))}»; конкретные модели и времятоковые характеристики проверяйте по каталогу изготовителя.</p>`,
          emptyText: 'Справочных данных по предохранителям нет.'
        };
      }
    });
  }

  function appendMcbReferenceBlock(host, t){
    appendReferenceBlock(host, t, {
      tools: ['mcb'], className: 'rb-mcb-ref',
      title: 'Автоматические выключатели MCB: справочные ряды',
      summary: 'кривые B/C/D/K/Z · IEC 60898-1 / 60947-2',
      build(api){
        const m = api.mcb();
        const st = m.dataStatus || 'requires_verification';
        const items = [];
        if (m.standard || m.applicabilityNotice) items.push({
          section: 'Стандарт', key: 'Основа', value: m.standard || '—',
          note: m.applicabilityNotice || '', status: st
        });
        for (const c of m.curves || []) items.push({
          section: 'Кривые расцепления', key: 'Кривая ' + (c.curve || '—'),
          value: c.min != null && c.max != null ? `${fmt(c.min, 1)}…${fmt(c.max, 1)} × In` : '—',
          note: c.load || '', status: c.status || st
        });
        if ((m.ratedCurrents || []).length) items.push({
          section: 'Номиналы', key: 'Ряд In, А', value: m.ratedCurrents.join(', '),
          note: `Полюса: ${(m.poles || []).join(', ') || '—'}`, status: st
        });
        if ((m.breakingCapacity || []).length) items.push({
          section: 'Отключающая способность', key: 'Icn, кА',
          value: m.breakingCapacity.join(', '), note: 'справочный ряд', status: st
        });
        const ct = m.conventionalTripping;
        if (ct) {
          items.push({section: 'Условное расцепление', key: 'Неотключение', value: ct.non_tripping_current || '—', note: ct.time_limit || '', status: ct.data_status || st});
          items.push({section: 'Условное расцепление', key: 'Отключение', value: ct.tripping_current || '—', note: ct.time_limit || '', status: ct.data_status || st});
        }
        for (const x of m.series || []) items.push({
          section: 'Серии производителей', key: `${x.manufacturer || '—'} ${x.series || ''}`.trim(),
          value: `${(x.curves || []).join('/') || '—'} · In ${x.rated_current_a || '—'} А${x.icn_ka != null ? ' · Icn ' + fmt(x.icn_ka, 1) + ' кА' : ''}${x.icu_415v_ka != null ? ' · Icu(415 В) ' + x.icu_415v_ka + ' кА' : ''}`,
          note: [x.poles ? 'полюса: ' + x.poles.join(', ') : '', x.magnetics || '', x.note || ''].filter(Boolean).join(' · '),
          status: x.status || st
        });
        for (const x of m.mccbSeries || []) items.push({
          section: 'Серии MCCB ABB Tmax XT', key: x.model || '—',
          value: `${x.series || ''} · Iu ${x.iu_40c_a || '—'} А · Icu(415 В) ${x.icu_415v_ka || '—'} кА`,
          note: x.note || '', status: x.status || st
        });
        for (const x of m.acbSeries || []) items.push({
          section: 'Воздушные выключатели (ACB)', key: `${x.manufacturer || '—'} ${x.series || ''}`.trim(),
          value: `In ${(x.rated_currents_in_a || []).join('/') || '—'} А · Icu ${JSON.stringify(x.icu_kn || '—')} кА · ${(x.poles || []).join(', ') || '—'}`,
          note: [x.mounting || '', x.note || ''].filter(Boolean).join(' · '),
          status: x.status || st
        });
        for (const r of m.rules || []) items.push({
          section: 'Правила выбора', key: r.rule_id || '—', value: r.text || '',
          status: r.data_status || 'engineering_guideline'
        });
        return {
          items,
          note: `<p class="rb-note"><b>Справочные ряды MCB:</b> кривые, номиналы и отключающая способность — обобщённый типоряд IEC 60898-1 / IEC 60947-2 и серии Schneider Acti9 iC60 и ABB S200/S200M/S200P со статусом «${esc(statusText(st))}». Для конкретного автомата сверяйте кривую, Icn/Icu и ограничения по паспорту.</p>`,
          emptyText: 'Справочных данных MCB нет.'
        };
      }
    });
  }

  function appendSelectivityReferenceBlock(host, t){
    appendReferenceBlock(host, t, {
      tools: ['selectivity_check'], className: 'rb-selectivity-ref',
      title: 'Селективность защит: методы и критерии',
      summary: 'IEC 60947-2 · инженерные правила',
      build(api){
        const sel = typeof api.selectivity === 'function' ? api.selectivity() || {} : {};
        const st = sel.data_status || 'engineering_guideline';
        const items = [];
        if (sel.scope) items.push({section: 'Область', key: 'Назначение', value: sel.scope, status: st});
        for (const b of sel.normative_basis || []) items.push({
          section: 'Нормативная база', key: b.standard || '—', value: b.role || '',
          status: (b.verification && b.verification.status) || 'requires_verification'
        });
        for (const m of sel.methods || []) items.push({
          section: 'Методы селективности', key: m.method || m.id || '—', value: m.description || '',
          note: m.evidence_source || '', status: m.data_status || st
        });
        for (const c of sel.criteria || []) items.push({
          section: 'Критерии', key: c.parameter || c.id || '—',
          value: [c.recommended, c.applicability].filter(Boolean).join(' · '),
          note: c.warning || '', status: c.data_status || st
        });
        return {
          items,
          note: `<p class="rb-note"><b>Справочные методы селективности:</b> данные имеют статус «${esc(statusText(st))}» и не заменяют таблицы селективности и времятоковые кривые изготовителя; точечная проверка в расчёте не доказывает селективность во всём диапазоне токов.</p>`,
          emptyText: 'Справочных данных по селективности нет.'
        };
      }
    });
  }

  function appendSpdReferenceBlock(host, t){
    appendReferenceBlock(host, t, {
      tools: ['spd_select', 'spd_check'], className: 'rb-spd-ref',
      title: 'УЗИП: справочные типы, параметры и правила',
      summary: 'IEC 61643-11 · справочные данные',
      build(api){
        const d = api.spd();
        const items = [];
        const st = 'requires_verification';
        for (const x of d.types || []) items.push({
          section: 'Типы УЗИП', key: x.code || '—',
          value: `волна ${x.test_wave || '—'} · основной параметр ${x.main_parameter || '—'}`,
          note: x.application || '', status: x.data_status || st
        });
        for (const [key, value] of Object.entries(d.parameters || {})) {
          if (key === 'data_status') continue;
          items.push({section: 'Параметры', key, value: listText(value), status: d.parameters.data_status || 'reference_only'});
        }
        for (const [key, value] of Object.entries(d.ranges || {})) {
          if (key === 'data_status' || key === 'warning') continue;
          items.push({section: 'Справочные ряды', key, value: listText(value), note: d.ranges.warning || '', status: d.ranges.data_status || st});
        }
        for (const x of d.series || []) items.push({
          section: 'Серии УЗИП', key: x.model || '—',
          value: `${x.manufacturer || ''} ${x.type || ''} · ${x.poles || '—'} · Uc ${x.uc_v || '—'} В · Up ${x.up_kv || '—'} кВ${x.iimp_ka ? ' · Iimp ' + x.iimp_ka + ' кА' : ''}${x.imax_ka ? ' · Imax ' + x.imax_ka + ' кА' : ''}${x.in_ka ? ' · In ' + x.in_ka + ' кА' : ''}`,
          note: [x.article ? 'арт. ' + x.article : '', x.un_v ? 'Un ' + x.un_v + ' В' : '', x.note || ''].filter(Boolean).join(' · '),
          status: x.status || st
        });
        for (const x of d.multipoleAssemblies || []) items.push({
          section: 'Многополюсные УЗИП', key: x.model || '—',
          value: [x.iec_class, x.network, x.uc_vac ? 'Uc ' + x.uc_vac + ' В' : '', x.up_kv ? 'Up ' + x.up_kv + ' кВ' : '', x.currents ? JSON.stringify(x.currents) : ''].filter(Boolean).join(' · '),
          note: x.evidence || '', status: x.data_status || 'verified'
        });
        for (const r of d.rules || []) items.push({
          section: 'Правила выбора', key: r.rule_id || '—', value: r.text || '',
          status: r.data_status || 'engineering_guideline'
        });
        return {
          items,
          note: `<p class="rb-note"><b>Справочник УЗИП:</b> типы, параметры и ряды значений — обобщённый типоряд IEC 61643-11; дополнительно показаны модели ABB OVR Type 1/1+2/2 из каталога OVR (статус «перенесено из источника»). Копии и Uc, Up, In/Iimp, схему включения проверяйте по паспорту и проекту.</p>`,
          emptyText: 'Справочных данных по УЗИП нет.'
        };
      }
    });
  }

  function appendRcdReferenceBlock(host, t){
    appendReferenceBlock(host, t, {
      tools: ['rcd_type_select', 'uzosel', 'uzotest'], className: 'rb-rcd-ref',
      title: 'УЗО: справочные типы, уставки и правила',
      summary: 'IEC 61008-1 / 61009-1 · справочные данные',
      build(api){
        const r = api.rcd();
        const items = [];
        for (const x of r.types || []) items.push({
          section: 'Типы УЗО', key: x.code || '—', value: x.detects || '',
          status: x.data_status || 'reference_only'
        });
        for (const x of r.sensitivities || []) items.push({
          section: 'Уставки IΔn', key: `${fmt(x.value_ma, 0)} мА`, value: x.typical_application || '',
          status: x.data_status || 'engineering_guideline'
        });
        for (const a of r.applications || []) items.push({
          section: 'Примеры нагрузок', key: a.type || '—', value: a.loads || '',
          status: a.status || 'transcribed'
        });
        for (const x of r.series || []) items.push({
          section: 'Серии УЗО и дифавтоматов', key: `${x.manufacturer ? x.manufacturer + ' · ' : ''}${x.series || '—'}`,
          value: `${x.type || '—'} · ${(x.poles || []).join(', ') || '—'} · In ${x.rated_current_a || '—'} А · IΔn ${(x.sensitivity_ma || []).join('/') || '—'} мА · тип ${(x.types || []).join('/') || '—'}${x.icn_ka != null ? ' · ' + fmt(x.icn_ka, 1) + ' кА' : ''}`,
          note: x.note || '', status: x.status || 'transcribed'
        });
        for (const rule of r.rules || []) items.push({
          section: 'Правила выбора', key: rule.rule_id || '—', value: rule.text || '',
          note: rule.warning || '', status: rule.data_status || 'engineering_guideline'
        });
        return {
          items,
          note: '<p class="rb-note"><b>Справочник УЗО:</b> типы AC/A/F/B, уставки и правила выбора — обобщённый справочный типоряд; подтверждение типов по каталогам и проверка уставки по конкретной сети обязательны.</p>',
          emptyText: 'Справочных данных по УЗО нет.'
        };
      }
    });
  }

  function appendCableThermalCatalogBlock(host, t, v){
    if (!t || t.id !== 'cablethermal') return;
    const Ik = num(v.Ik), tt = num(v.t), S = num(v.S);
    if (!(Ik > 0) || !(tt > 0) || !(S > 0)) return;
    const required = Ik * 1000 * Math.sqrt(tt);
    const summary = `I·√t = ${fmt(required, 0)} А·√с · S = ${fmt(S, 3)} мм²`;
    const body = makeBlock(host, 'rb-thermal-cables', 'Кабели из каталога по термической стойкости', summary);
    ensureCableIndex(index => {
      if (!body) return;
      if (!index) { body.innerHTML = '<div class="rb-empty">Индекс кабелей не загружен.</div>'; return; }
      const scored = [];
      const seen = new Set();
      for (const c of recordsFromIndex(index)) {
        if (!(c.k > 0)) continue;
        const key = [c.pid, c.sec, c.cores == null ? '' : c.cores, c.display].join('|');
        if (seen.has(key)) continue;
        seen.add(key);
        const passes = c.k * c.sec >= required;
        scored.push({c, passes, close: passes && isCloseSection(c.sec, S), diff: Math.abs(c.sec - S)});
      }
      scored.sort((a, b) => (a.passes === b.passes ? 0 : a.passes ? -1 : 1)
        || a.diff - b.diff || a.c.sec - b.c.sec
        || String(a.c.m).localeCompare(String(b.c.m), 'ru') || (a.c.cores || 0) - (b.c.cores || 0));
      const items = scored.map(x => x.c);
      const note = `<p class="rb-note"><b>Термическая стойкость по каталогу:</b> ${esc(summary)}; введено K = ${esc(fmt(v.K, 0))} А·√с/мм². Сначала показаны кабели, проходящие по k·S ≥ Iк·√t, затем остальные; k берётся из паспортных пределов материала/изоляции каталога. Проверяйте допустимый ток, способ прокладки и паспорт кабеля отдельно.</p>`;
      paintListBlock(body, {
        title: 'Кабели из каталога по термической стойкости', summary,
        subtitle: `${summary} · введено K = ${fmt(v.K, 0)} А·√с/мм²`,
        note, dialogNote: note,
        columns: [
          {label: 'Наименование'}, {label: 'Семейство'}, {label: 'S, мм²', num: true}, {label: 'k', num: true},
          {label: 'k·S, А·√с', num: true}, {label: 'Проверка'}, {label: 'Стандарт'}, {label: ''}
        ],
        rowHtml: c => `<tr><td><b>${esc(c.m)}</b>${c.display ? ' ' + esc(c.display) : ''}</td><td>${esc(c.fam || '—')}</td>`
          + `<td class="rb-num">${fmt(c.sec, 3)}</td><td class="rb-num">${fmt(c.k, 0)}</td>`
          + `<td class="rb-num">${fmt(c.k * c.sec, 0)}</td>`
          + `<td>${c.k * c.sec >= required ? 'выполняется' : 'не выполняется'}</td>`
          + `<td>${esc(c.std || '')}</td><td>${cableActionButton(c, {toolId: 'cablethermal', values: v})}</td></tr>`,
        items, closeItems: scored.filter(x => x.close).map(x => x.c),
        facet: {label: 'Семейство', valueOf: c => c.fam || 'Не указано'},
        searchText: c => [c.m, c.fam, c.display, c.std, c.k].join(' '),
        chunk: 100, searchPlaceholder: 'Поиск по марке, семейству, исполнению…',
        emptyText: 'В каталоге нет записей с коэффициентом k.'
      });
    });
  }

  function appendLoopReferenceBlock(host, t, v){
    if (!t || (t.id !== 'loop' && t.id !== 'loop2')) return;
    const body = makeBlock(host, 'rb-loop-ref', 'Кривые MCB: пороги мгновенного расцепления', 'справочные кривые B/C/D/K/Z', 'Загрузка справочных данных…');
    ensureProtectionData(api => {
      if (!body) return;
      if (!api) { body.innerHTML = '<div class="rb-empty">База аппаратов защиты не загружена: откройте подбор защиты или обновите страницу.</div>'; return; }
      try {
        const m = api.mcb();
        const curves = (m.curves || []).filter(c => c.min != null && c.max != null);
        if (!curves.length) { body.innerHTML = '<div class="rb-empty">Справочных кривых MCB нет.</div>'; return; }
        const st = m.dataStatus || 'requires_verification';
        if (t.id === 'loop') {
          const In = num(v.In), kzRaw = num(v.kz), kz = Number.isFinite(kzRaw) ? kzRaw : 1;
          if (!(In > 0) || !(kz >= 1 && kz <= 5) || !(num(v.Z) > 0) || !(num(v.U) > 0)) {
            body.innerHTML = '<div class="rb-empty">Проверьте исходные данные: для кривых MCB нужны U, Z и In больше нуля, а коэффициент запаса kz — от 1 до 5.</div>';
            return;
          }
          const Ik = num(v.U) / num(v.Z);
          const summary = `In = ${fmt(In, 2)} А · kz = ${fmt(kz, 2)} · Iкз ≈ ${fmt(Ik, 1)} А`;
          const rows = curves.map(c => ({c, min: c.min * kz * In, max: c.max * kz * In})).sort((a, b) => a.max - b.max);
          const close = rows.filter(x => x.max <= Ik);
          const note = `<p class="rb-note"><b>Пороги по кривым MCB:</b> ${esc(summary)}. Порог min/max = множитель кривой × In; с запасом kz (≥ 1) верхняя граница дополнительно умножается: Iпор = kz · n · In. Условие мгновенного отключения — Iкз не меньше верхней границы с запасом. Кривые — справочный типоряд (${esc(statusText(st))}); сверяйте времятоковую характеристику конкретного автомата.</p>`;
          paintListBlock(body, {
            title: 'Кривые MCB: пороги для In и kz', summary,
            subtitle: `${summary} · кривые MCB (${statusText(st)})`,
            note, dialogNote: note,
            columns: [
              {label: 'Кривая'}, {label: 'Множитель ×In'}, {label: 'Порог min, А', num: true},
              {label: 'Порог max, А', num: true}, {label: 'С запасом kz, А', num: true},
              {label: 'Типичная нагрузка'}, {label: 'Статус'}
            ],
            rowHtml: x => `<tr><td><b>${esc(x.c.curve)}</b></td><td>${fmt(x.c.min, 1)}…${fmt(x.c.max, 1)} × In</td>`
              + `<td class="rb-num">${fmt(x.c.min * kz * In, 1)}</td><td class="rb-num">${fmt(x.c.max * In, 1)}</td>`
              + `<td class="rb-num">${fmt(x.max, 1)}</td><td>${esc(x.c.load || '—')}</td><td>${esc(statusText(x.c.status || st))}</td></tr>`,
            items: rows, closeItems: close,
            facet: {label: 'Кривая', valueOf: x => x.c.curve || '—'},
            searchText: x => [x.c.curve, x.c.load, x.c.min, x.c.max, statusText(x.c.status || st)].join(' '),
            chunk: 50, searchPlaceholder: 'Поиск по кривой или нагрузке…',
            emptyText: 'Справочных кривых MCB нет.'
          });
          return;
        }
        const d = num(v.U1) - num(v.U2);
        const Ik = d > 0 && num(v.I) >= 0 ? num(v.U1) * num(v.I) / d : null;
        const ratings = [...new Set((m.ratedCurrents || []).filter(x => Number.isFinite(num(x)) && num(x) > 0).map(x => num(x)))].sort((a, b) => a - b);
        if (!ratings.length) { body.innerHTML = '<div class="rb-empty">Ряд номиналов MCB не заполнен.</div>'; return; }
        const items = [];
        for (const In of ratings) for (const c of curves) {
          items.push({curve: c.curve, load: c.load || '', status: c.status || st, In, min: c.min * In, max: c.max * In});
        }
        const close = Ik != null ? items.filter(x => x.max <= Ik) : [];
        const summary = `Iкз ≈ ${Ik == null ? '—' : fmt(Ik, 1) + ' А'} · номиналы ${fmt(ratings[0], 0)}…${fmt(ratings[ratings.length - 1], 0)} А`;
        const note = `<p class="rb-note"><b>Пороги по кривым MCB для ряда номиналов:</b> ${esc(summary)}. Порог min/max = множитель кривой × In; в колонке «Мгновенно при Iкз» учтено условие Iкз ≥ верхней границы. Кривые — справочный типоряд (${esc(statusText(st))}); сверяйте времятоковую характеристику конкретного автомата.</p>`;
        paintListBlock(body, {
          title: 'Кривые MCB: пороги для ряда номиналов', summary,
          subtitle: `${summary} · кривые MCB (${statusText(st)})`,
          note, dialogNote: note,
          columns: [
            {label: 'Кривая'}, {label: 'In, А', num: true}, {label: 'Множитель ×In'},
            {label: 'Порог min, А', num: true}, {label: 'Порог max, А', num: true},
            {label: 'Мгновенно при Iкз'}, {label: 'Типичная нагрузка'}, {label: 'Статус'}
          ],
          rowHtml: r => `<tr><td><b>${esc(r.curve)}</b></td><td class="rb-num">${fmt(r.In, 0)}</td><td>${esc(r.min / r.In === Math.round(r.min / r.In) ? fmt(r.min / r.In, 0) : fmt(r.min / r.In, 1))}…${fmt(r.max / r.In, 1)} × In</td>`
            + `<td class="rb-num">${fmt(r.min, 0)}</td><td class="rb-num">${fmt(r.max, 0)}</td>`
            + `<td>${Ik == null ? '—' : r.max <= Ik ? 'да' : 'нет'}</td>`
            + `<td>${esc(r.load)}</td><td>${esc(statusText(r.status))}</td></tr>`,
          items, closeItems: close,
          facet: {label: 'Кривая', valueOf: r => r.curve || '—'},
          searchText: r => [r.curve, r.In, r.load, statusText(r.status)].join(' '),
          chunk: 50, searchPlaceholder: 'Поиск по кривой, номиналу, нагрузке…',
          emptyText: 'Справочных кривых MCB нет.'
        });
      } catch (error) { body.innerHTML = `<div class="rb-empty">Не удалось построить таблицу кривых: ${esc(error && error.message || error)}</div>`; }
    });
  }

  function appendAmpacityReferenceBlock(host, t, v){
    if (!t || t.id !== 'cable_ampacity_correct') return;
    const section = num(v.S), mat = v.mat === 'al' ? 'al' : 'cu';
    if (!(section > 0)) return;
    const install = String(v.install || 'air'), cores = Math.max(2, Math.min(4, Math.round(Number(v.cores) || 3)));
    const kt = Number.isFinite(num(v.kt)) ? num(v.kt) : 1;
    const kg = Number.isFinite(num(v.kg)) ? num(v.kg) : 1;
    const ki = Number.isFinite(num(v.ki)) ? num(v.ki) : 1;
    const In = num(v.In);
    const summary = `S = ${fmt(section, 3)} мм² · ${mat === 'cu' ? 'медь' : 'алюминий'} · ${install} · ${cores} нагруж. жил`;
    const body = makeBlock(host, 'rb-ampacity-ref', 'Кабели из каталога и нормативный Iz', summary);
    ensureCableIndex(index => {
      if (!body) return;
      if (!index) { body.innerHTML = '<div class="rb-empty">Индекс кабелей не загружен.</div>'; return; }
      const N = root.EANormative || null;
      const profile = N && N.state ? N.state.profile : '';
      const entries = rankRecords(recordsFromIndex(index), {
        mat, section, hasR20: true, categoryRank: ['power_lv', 'sip', 'power_mv', 'flexible', 'control', 'special_industrial'],
        corePrefer: [cores]
      }).map(c => {
        let iz0 = null, source = '';
        if (N && typeof N.ampacityTable === 'function') {
          const recIns = c.ins === 'xlpe' || c.ins === 'lshz' ? 'XLPE' : (c.ins === 'epr' || c.ins === 'rubber' ? 'EPR' : 'PVC');
          const cc = Math.max(2, Math.min(5, c.cores || cores));
          const loaded = Math.min(cores, cc);
          const method = profile === 'iec' ? ({air: 'C', tray: 'E', pipe: 'B2', ground: 'D1'})[install] || 'C'
            : profile === 'pue' ? ({air: cc >= 3 ? 'pue-air-three-core' : 'pue-air-two-core', tray: 'pue-tray-air', ground: cc >= 3 ? 'pue-ground-three-core' : 'pue-ground-two-core'})[install] || 'pue-air-three-core'
            : install;
          const ctx = {ph: loaded >= 2 ? 3 : 1, install, material: c.mat, insulation: recIns, installMethod: method,
            coreCount: cc, loadedConductors: loaded, cableType: 'multi-core', cableRatedVoltage: '750'};
          try {
            const tab = N.ampacityTable(c.mat, ctx);
            if (tab && Number.isFinite(tab[c.sec])) iz0 = tab[c.sec];
            if (N.ampacitySourceLabel) source = N.ampacitySourceLabel(ctx) || '';
          } catch (_) { iz0 = null; }
        }
        const iz = iz0 != null ? iz0 * kt * kg * ki : null;
        const ok = iz != null && In > 0 ? In <= iz : null;
        return {c, iz0, iz, ok, source};
      });
      const note = `<p class="rb-note"><b>Допустимый ток из каталога и нормативной таблицы:</b> ${esc(summary)}. В таблице для каждого исполнения показан базовый Iz₀ по таблице выбранного профиля (${esc(profile || 'профиль не загружен')}) для его материала/изоляции/жил и способа прокладки «${esc(install)}», затем Iz = Iz₀·kt·kg·ki с вашими коэффициентами (${fmt(kt, 3)}·${fmt(kg, 3)}·${fmt(ki, 3)}). Это справочная проверка; допустимый ток и поправки должны относиться к одной применимой таблице.</p>`;
      paintListBlock(body, {
        title: 'Кабели из каталога и нормативный Iz', summary,
        subtitle: `${summary} · kt·kg·ki = ${fmt(kt * kg * ki, 3)}`,
        note, dialogNote: note,
        columns: [
          {label: 'Наименование'}, {label: 'Семейство'}, {label: 'Изоляция'}, {label: 'S, мм²', num: true},
          {label: 'R₂₀', num: true}, {label: 'X', num: true}, {label: 'Iz₀, А', num: true},
          {label: 'Iz, А', num: true}, {label: 'In ≤ Iz'}, {label: 'Стандарт'}, {label: ''}
        ],
        rowHtml: r => `<tr><td><b>${esc(r.c.m)}</b>${r.c.display ? ' ' + esc(r.c.display) : ''}</td><td>${esc(r.c.fam || '—')}</td>`
          + `<td>${esc(r.c.ins || '—')}</td><td class="rb-num">${fmt(r.c.sec, 3)}</td>`
          + `<td class="rb-num">${r.c.r20 == null ? '—' : fmt(r.c.r20, 3)}</td><td class="rb-num">${r.c.x == null ? '—' : fmt(r.c.x, 3)}</td>`
          + `<td class="rb-num">${r.iz0 == null ? '—' : fmt(r.iz0, 1)}</td><td class="rb-num">${r.iz == null ? '—' : fmt(r.iz, 1)}</td>`
          + `<td>${r.ok == null ? '—' : r.ok ? 'выполняется' : 'не выполняется'}</td>`
          + `<td>${esc(r.c.std || '')}</td><td>${cableActionButton(r.c, {toolId: 'cable_ampacity_correct', values: v})}</td></tr>`,
        items: entries, closeItems: entries.filter(r => isCloseSection(r.c.sec, section)),
        facet: {label: 'Семейство', valueOf: r => r.c.fam || 'Не указано'},
        searchText: r => [r.c.m, r.c.fam, r.c.display, r.c.ins, r.c.std, r.c.sec].join(' '),
        chunk: 100, searchPlaceholder: 'Поиск по марке, семейству, изоляции, стандарту…',
        emptyText: 'Подходящих записей каталога нет.'
      });
    });
  }

  function appendCablescCatalogBlock(host, t, v){
    if (!t || t.id !== 'cablesc') return;
    const S = num(v.S), Sn = num(v.Sn), L = num(v.L), temp = num(v.temp), ph = num(v.ph), U = num(v.U), Zs = num(v.Zs);
    const mat = v.mat === 'al' ? 'al' : 'cu';
    if (!(S > 0) || !(L >= 0) || !(U > 0) || !(Zs >= 0)) return;
    const alpha = mat === 'al' ? 0.00403 : 0.00393;
    const summary = `L = ${fmt(L, 0)} м · S = ${fmt(S, 3)} мм² · ${mat === 'cu' ? 'медь' : 'алюминий'} · T = ${fmt(temp, 0)} °C`;
    const body = makeBlock(host, 'rb-cablesc', 'Кабели из каталога для тока КЗ', summary);
    ensureCableIndex(index => {
      if (!body) return;
      if (!index) { body.innerHTML = '<div class="rb-empty">Индекс кабелей не загружен.</div>'; return; }
      const entries = rankRecords(recordsFromIndex(index), {
        mat, section: S, hasR20: true, categoryRank: ['power_lv', 'sip', 'power_mv', 'flexible', 'control', 'special_industrial'],
        corePrefer: ph === 3 ? [3, 4] : [2, 3, 1]
      }).map(c => {
        const r20 = c.r20 != null ? c.r20 : c.rmax20;
        const rPhase = r20 != null ? r20 * (1 + alpha * (temp - 20)) * L / 1000 : null;
        const R = rPhase != null ? rPhase * (1 + (Sn > 0 ? S / Sn : 1)) : null;
        const xLine = c.x != null ? c.x * L / 1000 * (ph === 3 ? 1 : 2) : null;
        const Z = R != null ? Math.sqrt(Math.pow(Zs + R, 2) + Math.pow(xLine || 0, 2)) : null;
        const Ik = Z ? (ph === 3 ? U / (Math.sqrt(3) * Z) : U / Z) : null;
        return {c, R, xLine, Z, Ik};
      });
      const note = `<p class="rb-note"><b>Кабели из каталога для КЗ:</b> ${esc(summary)}. R₂₀/X — из каталога (R₂₀ — расчётная модель, Rmax₂₀ — предел стандарта), R(T) пересчитано по температуре жилы; X учтено ориентировочно. Полученный Iкз — оценка для сравнения, а не проектная проверка отключения.</p>`;
      paintListBlock(body, {
        title: 'Кабели из каталога для тока КЗ', summary,
        subtitle: `${summary} · каталог provisional`,
        note, dialogNote: note,
        columns: [
          {label: 'Наименование'}, {label: 'Семейство'}, {label: 'R₂₀', num: true}, {label: 'X, Ом/км', num: true},
          {label: 'R(T) петли, Ом', num: true}, {label: 'Z, Ом', num: true}, {label: 'Iкз, А', num: true},
          {label: 'Стандарт'}, {label: ''}
        ],
        rowHtml: r => `<tr><td><b>${esc(r.c.m)}</b>${r.c.display ? ' ' + esc(r.c.display) : ''}</td><td>${esc(r.c.fam || '—')}</td>`
          + `<td class="rb-num">${r.c.r20 == null ? '—' : fmt(r.c.r20, 3)}</td><td class="rb-num">${r.c.x == null ? '—' : fmt(r.c.x, 3)}</td>`
          + `<td class="rb-num">${r.R == null ? '—' : fmt(r.R, 4)}</td><td class="rb-num">${r.Z == null ? '—' : fmt(r.Z, 4)}</td>`
          + `<td class="rb-num">${r.Ik == null ? '—' : fmt(r.Ik, 1)}</td><td>${esc(r.c.std || '')}</td><td>${cableActionButton(r.c, {toolId: 'cablesc', values: v})}</td></tr>`,
        items: entries, closeItems: entries.filter(r => isCloseSection(r.c.sec, S)),
        facet: {label: 'Семейство', valueOf: r => r.c.fam || 'Не указано'},
        searchText: r => [r.c.m, r.c.fam, r.c.display, r.c.std, r.c.sec].join(' '),
        chunk: 100, searchPlaceholder: 'Поиск по марке, семейству, стандарту…',
        emptyText: 'Подходящих записей каталога нет.'
      });
    });
  }

  function appendNetworkScCatalogBlock(host, t, v){
    if (!t || t.id !== 'network_sc' || (v.mode && v.mode !== 'three')) return;
    const U = num(v.U), Ssc = num(v.Ssc), St = num(v.S), uk = num(v.uk), L = num(v.L), Scond = num(v.Scond), loop = num(v.loop);
    if (!(U > 0) || !(Ssc > 0) || !(St > 0) || !(uk > 0) || !(L >= 0) || !(Scond > 0) || !(loop > 0)) return;
    const Uph = U / Math.sqrt(3), Zgrid = U * U / (Ssc * 1e6), Ztr = (uk / 100) * U * U / (St * 1000);
    const summary = `L = ${fmt(L, 0)} м · S = ${fmt(Scond, 3)} мм² · Z сети + трансформатора = ${fmt(Zgrid + Ztr, 4)} Ом`;
    const body = makeBlock(host, 'rb-network-sc', 'Кабели из каталога для расчёта КЗ сети', summary);
    ensureCableIndex(index => {
      if (!body) return;
      if (!index) { body.innerHTML = '<div class="rb-empty">Индекс кабелей не загружен.</div>'; return; }
      const entries = rankRecords(recordsFromIndex(index), {
        section: Scond, hasR20: true, categoryRank: ['power_lv', 'power_mv', 'sip', 'flexible', 'control', 'special_industrial']
      }).map(c => {
        const r20 = c.r20 != null ? c.r20 : c.rmax20;
        const Rc = r20 != null ? r20 * L / 1000 * loop : null;
        const Xc = c.x != null ? c.x * L / 1000 * loop : null;
        const Z = Rc != null ? Math.sqrt(Math.pow(Zgrid + Ztr + Rc, 2) + Math.pow(Xc || 0, 2)) : null;
        const Ik = Z ? Uph / Z : null;
        return {c, Rc, Xc, Z, Ik};
      });
      const note = `<p class="rb-note"><b>Кабели из каталога для сети и трансформатора:</b> ${esc(summary)}. Z сети и трансформатора — по введённым данным; для кабеля взяты R₂₀/X каталога (R₂₀ — расчётная модель). Показанные Iкз — сравнительная оценка; проектный расчёт требует полной схемы и методики стандарта.</p>`;
      paintListBlock(body, {
        title: 'Кабели из каталога для расчёта КЗ сети', summary,
        subtitle: `${summary} · каталог provisional`,
        note, dialogNote: note,
        columns: [
          {label: 'Наименование'}, {label: 'Семейство'}, {label: 'Мат.'}, {label: 'S, мм²', num: true},
          {label: 'Rc, Ом', num: true}, {label: 'X каб., Ом', num: true}, {label: 'Z, Ом', num: true},
          {label: 'Iкз, А', num: true}, {label: 'Iкз, кА', num: true}, {label: 'Стандарт'}, {label: ''}
        ],
        rowHtml: r => `<tr><td><b>${esc(r.c.m)}</b>${r.c.display ? ' ' + esc(r.c.display) : ''}</td><td>${esc(r.c.fam || '—')}</td>`
          + `<td>${esc(r.c.mat || '—')}</td><td class="rb-num">${fmt(r.c.sec, 3)}</td>`
          + `<td class="rb-num">${r.Rc == null ? '—' : fmt(r.Rc, 4)}</td><td class="rb-num">${r.Xc == null ? '—' : fmt(r.Xc, 4)}</td>`
          + `<td class="rb-num">${r.Z == null ? '—' : fmt(r.Z, 4)}</td><td class="rb-num">${r.Ik == null ? '—' : fmt(r.Ik, 1)}</td>`
          + `<td class="rb-num">${r.Ik == null ? '—' : fmt(r.Ik / 1000, 3)}</td>`
          + `<td>${esc(r.c.std || '')}</td><td>${cableActionButton(r.c, {toolId: 'network_sc', values: v})}</td></tr>`,
        items: entries, closeItems: entries.filter(r => isCloseSection(r.c.sec, Scond)),
        facet: {label: 'Семейство', valueOf: r => r.c.fam || 'Не указано'},
        searchText: r => [r.c.m, r.c.fam, r.c.display, r.c.std, r.c.mat, r.c.sec].join(' '),
        chunk: 100, searchPlaceholder: 'Поиск по марке, семейству, материалу…',
        emptyText: 'Подходящих записей каталога нет.'
      });
    });
  }

  function appendMaxLengthCatalogBlock(host, t, v){
    if (!t || t.id !== 'cable_max_length_ik') return;
    const Uph = num(v.Uph), Imin = num(v.Imin), Zup = num(v.Zup), S = num(v.S), loop = num(v.loop);
    if (!(Uph > 0) || !(Imin > 0) || !(Zup >= 0) || !(S > 0) || !(loop > 0)) return;
    const zmax = Uph / Imin, available = zmax - Zup;
    const summary = `Uф = ${fmt(Uph, 0)} В · Imin = ${fmt(Imin, 0)} А · S = ${fmt(S, 3)} мм² · доступно ${fmt(Math.max(0, available), 3)} Ом`;
    const body = makeBlock(host, 'rb-max-length', 'Кабели из каталога: максимальная длина по Imin', summary);
    ensureCableIndex(index => {
      if (!body) return;
      if (!index) { body.innerHTML = '<div class="rb-empty">Индекс кабелей не загружен.</div>'; return; }
      const entries = rankRecords(recordsFromIndex(index), {
        section: S, hasR20: true, categoryRank: ['power_lv', 'sip', 'power_mv', 'flexible', 'control', 'special_industrial']
      }).map(c => {
        const r20 = c.r20 != null ? c.r20 : c.rmax20;
        const perM = r20 != null ? r20 / 1000 * loop : null;
        const Lmax = available > 0 && perM ? available / perM : (available <= 0 ? 0 : null);
        return {c, Lmax};
      });
      const note = `<p class="rb-note"><b>Максимальная длина кабеля:</b> ${esc(summary)}. Lmax = (Zmax − Zист)/R₂₀·kпетли; R₂₀ взято из каталога (расчётная модель), X кабеля не включён. Проверяйте также нагрев, минимальный режим источника и характеристику защиты.</p>`;
      paintListBlock(body, {
        title: 'Кабели из каталога: максимальная длина по Imin', summary,
        subtitle: `${summary} · каталог provisional`,
        note, dialogNote: note,
        columns: [
          {label: 'Наименование'}, {label: 'Семейство'}, {label: 'Мат.'}, {label: 'S, мм²', num: true},
          {label: 'R₂₀', num: true}, {label: 'X, Ом/км', num: true}, {label: 'Lmax, м', num: true},
          {label: 'Стандарт'}, {label: ''}
        ],
        rowHtml: r => `<tr><td><b>${esc(r.c.m)}</b>${r.c.display ? ' ' + esc(r.c.display) : ''}</td><td>${esc(r.c.fam || '—')}</td>`
          + `<td>${esc(r.c.mat || '—')}</td><td class="rb-num">${fmt(r.c.sec, 3)}</td>`
          + `<td class="rb-num">${r.c.r20 == null ? '—' : fmt(r.c.r20, 3)}</td><td class="rb-num">${r.c.x == null ? '—' : fmt(r.c.x, 3)}</td>`
          + `<td class="rb-num">${r.Lmax == null ? '—' : fmt(r.Lmax, 2)}</td><td>${esc(r.c.std || '')}</td><td>${cableActionButton(r.c, {toolId: 'cable_max_length_ik', values: v})}</td></tr>`,
        items: entries, closeItems: entries.filter(r => isCloseSection(r.c.sec, S)),
        facet: {label: 'Семейство', valueOf: r => r.c.fam || 'Не указано'},
        searchText: r => [r.c.m, r.c.fam, r.c.display, r.c.std, r.c.mat, r.c.sec].join(' '),
        chunk: 100, searchPlaceholder: 'Поиск по марке, семейству, стандарту…',
        emptyText: 'Подходящих записей каталога нет.'
      });
    });
  }

  function appendDistributedCatalogBlock(host, t, v){
    if (!t || t.id !== 'distributed') return;
    const mat = v.mat === 'al' ? 'al' : v.mat === 'cu' ? 'cu' : null;
    const S = num(v.S), temp = num(v.temp), U = num(v.U), ph = num(v.ph);
    if (!mat || !(S > 0) || !(U > 0) || !(temp >= -50 && temp <= 250)) return;
    const L = [num(v.L1) || 0, num(v.L2) || 0, num(v.L3) || 0];
    const I = [num(v.I1) || 0, num(v.I2) || 0, num(v.I3) || 0];
    if (L.some(x => x < 0) || I.some(x => x < 0)) return;
    const alpha = mat === 'al' ? 0.00403 : 0.00393;
    const cos = ph === 0 ? 1 : (Number.isFinite(num(v.cos)) ? num(v.cos) : 1);
    const fac = ph === 3 ? Math.sqrt(3) : 2;
    const summary = `S = ${fmt(S, 3)} мм² · ${mat === 'cu' ? 'медь' : 'алюминий'} · T = ${fmt(temp, 0)} °C`;
    const body = makeBlock(host, 'rb-distributed', 'Кабели из каталога для распределённой нагрузки', summary);
    ensureCableIndex(index => {
      if (!body) return;
      if (!index) { body.innerHTML = '<div class="rb-empty">Индекс кабелей не загружен.</div>'; return; }
      const entries = rankRecords(recordsFromIndex(index), {
        mat, section: S, hasR20: true, categoryRank: ['power_lv', 'sip', 'power_mv', 'flexible', 'control', 'special_industrial'],
        corePrefer: ph === 3 ? [3, 4] : [2, 3, 1]
      }).map(c => {
        const r20 = c.r20 != null ? c.r20 : c.rmax20;
        const rT = r20 != null ? r20 * (1 + alpha * (temp - 20)) / 1000 : null;
        let drop = null;
        if (rT != null) {
          const seg = [[L[0], I[0] + I[1] + I[2]], [L[1], I[1] + I[2]], [L[2], I[2]]];
          drop = fac * seg.reduce((sum, [len, cur]) => sum + cur * rT * len * cos, 0);
        }
        const pct = drop != null ? drop / U * 100 : null;
        return {c, rT: rT != null ? rT * 1000 : null, drop, pct};
      });
      const note = `<p class="rb-note"><b>Распределённая нагрузка по каталогу:</b> ${esc(summary)}. R₂₀ из каталога пересчитано на температуру жилы; падение напряжения суммируется по участкам с коэффициентом фазы ${fmt(fac, 2)} и cos φ = ${fmt(cos, 3)}; реактивное сопротивление не учитывается. Сравнивайте с проектным допустимым падением и проверяйте нагрев.</p>`;
      paintListBlock(body, {
        title: 'Кабели из каталога для распределённой нагрузки', summary,
        subtitle: `${summary} · каталог provisional`,
        note, dialogNote: note,
        columns: [
          {label: 'Наименование'}, {label: 'Семейство'}, {label: 'S, мм²', num: true}, {label: 'R₂₀', num: true},
          {label: 'R(T), Ом/км', num: true}, {label: 'ΔU, В', num: true}, {label: 'ΔU, %', num: true},
          {label: 'Стандарт'}, {label: ''}
        ],
        rowHtml: r => `<tr><td><b>${esc(r.c.m)}</b>${r.c.display ? ' ' + esc(r.c.display) : ''}</td><td>${esc(r.c.fam || '—')}</td>`
          + `<td class="rb-num">${fmt(r.c.sec, 3)}</td><td class="rb-num">${r.c.r20 == null ? '—' : fmt(r.c.r20, 3)}</td>`
          + `<td class="rb-num">${r.rT == null ? '—' : fmt(r.rT, 3)}</td><td class="rb-num">${r.drop == null ? '—' : fmt(r.drop, 2)}</td>`
          + `<td class="rb-num">${r.pct == null ? '—' : fmt(r.pct, 2)}</td><td>${esc(r.c.std || '')}</td><td>${cableActionButton(r.c, {toolId: 'distributed', values: v})}</td></tr>`,
        items: entries, closeItems: entries.filter(r => isCloseSection(r.c.sec, S)),
        facet: {label: 'Семейство', valueOf: r => r.c.fam || 'Не указано'},
        searchText: r => [r.c.m, r.c.fam, r.c.display, r.c.std, r.c.sec].join(' '),
        chunk: 100, searchPlaceholder: 'Поиск по марке, семейству, стандарту…',
        emptyText: 'Подходящих записей каталога нет.'
      });
    });
  }

  function appendOpenCapacitanceBlock(host, t, v){
    if (!t || t.id !== 'open') return;
    const cInput = num(v.c);
    if (!(cInput > 0)) return;
    const summary = `Погонная ёмкость расчёта c = ${fmt(cInput, 3)} нФ/м`;
    const body = makeBlock(host, 'rb-open-cap', 'Кабели КИПиА: погонная ёмкость из каталога', summary);
    ensureCableIndex(index => {
      if (!body) return;
      if (!index) { body.innerHTML = '<div class="rb-empty">Индекс кабелей не загружен.</div>'; return; }
      const entries = recordsFromIndex(index).filter(c => c.c > 0)
        .map(c => {
          const perM = c.c / 1000;
          return {c, perM, diffPct: (perM - cInput) / cInput * 100};
        })
        .sort((a, b) => Math.abs(a.diffPct) - Math.abs(b.diffPct) || String(a.c.m).localeCompare(String(b.c.m), 'ru'));
      const note = `<p class="rb-note"><b>Погонная ёмкость из каталога:</b> ${esc(summary)}. C каталога — расчётная модель (нФ/км), пересчитанная в нФ/м; отсортировано по близости к введённой c. Для точного поиска обрыва нужна фактическая ёмкость конкретного кабеля, температура и отсутствие ответвлений.</p>`;
      paintListBlock(body, {
        title: 'Кабели КИПиА: погонная ёмкость из каталога', summary,
        subtitle: `${summary} · каталог provisional`,
        note, dialogNote: note,
        columns: [
          {label: 'Наименование'}, {label: 'Семейство'}, {label: 'C, нФ/км', num: true}, {label: 'c, нФ/м', num: true},
          {label: 'Отклонение, %', num: true}, {label: 'R₂₀', num: true}, {label: 'Ø, мм', num: true},
          {label: 'Стандарт'}, {label: ''}
        ],
        rowHtml: r => `<tr><td><b>${esc(r.c.m)}</b>${r.c.display ? ' ' + esc(r.c.display) : ''}</td><td>${esc(r.c.fam || '—')}</td>`
          + `<td class="rb-num">${fmt(r.c.c, 1)}</td><td class="rb-num">${fmt(r.perM, 3)}</td>`
          + `<td class="rb-num">${fmt(r.diffPct, 1)}</td><td class="rb-num">${r.c.r20 == null ? '—' : fmt(r.c.r20, 3)}</td>`
          + `<td class="rb-num">${r.c.od == null ? '—' : fmt(r.c.od, 1)}</td><td>${esc(r.c.std || '')}</td><td>${cableActionButton(r.c, {toolId: 'open', values: v})}</td></tr>`,
        items: entries, closeItems: entries.filter(r => Math.abs(r.diffPct) <= 25),
        facet: {label: 'Семейство', valueOf: r => r.c.fam || 'Не указано'},
        searchText: r => [r.c.m, r.c.fam, r.c.display, r.c.std, r.perM].join(' '),
        chunk: 100, searchPlaceholder: 'Поиск по марке, семейству, стандарту…',
        emptyText: 'В каталоге нет записей с погонной ёмкостью.'
      });
    });
  }

  function appendContactorCatalogBlock(host, t, v, rows){
    if (!t || !['motor_starter_select', 'motor_reversing_starter', 'motor_coordination_check', 'contactor_test_iec_60947_4'].includes(t.id)) return;
    let required = null;
    if (t.id === 'motor_starter_select') required = rowNumber(rows, /^Предварительно выбранный номинал контактора/) || rowNumber(rows, /^Расчётный номинальный ток/) || num(v.I);
    else if (t.id === 'motor_reversing_starter') required = rowNumber(rows, /^Номинал каждого контактора/) || num(v.I);
    else if (t.id === 'motor_coordination_check') required = num(v.Icont) || num(v.Ib);
    else if (t.id === 'contactor_test_iec_60947_4') required = num(v.Ie);
    if (!(required > 0)) return;
    const summary = `требуемый ток ≥ ${fmt(required, 1)} А · каталог IEK (КМИ / ПМ12), КЭАЗ (OptiStart K) и ABB (AF)`;
    const body = makeBlock(host, 'rb-contactors', 'Контакторы из каталога', summary, 'Загрузка каталога аппаратов защиты…');
    ensureProtectionData(api => {
      if (!body) return;
      if (!api) { body.innerHTML = '<div class="rb-empty">База аппаратов защиты не загружена: откройте подбор защиты или обновите страницу.</div>'; return; }
      try {
        if (typeof api.selectContactors !== 'function') { body.innerHTML = '<div class="rb-empty">В базе нет каталога контакторов.</div>'; return; }
        const result = api.selectContactors(required, {limit: 0});
        const items = result && result.ok ? result.candidates : [];
        const note = `<p class="rb-note"><b>Контакторы из каталога:</b> ${esc(summary)}. Показаны модели с номинальным рабочим током AC-3 не ниже требуемого; в таблице — мощность AC-3 при 400 В, варианты напряжения катушки и артикулы, вспомогательные контакты и условный ток КЗ (где указан). Данные перенесены из каталогов ИЭК (кат. 7: КМИ, ПМ12), КЭАЗ (catalogue-32t: OptiStart K-F и K-AF) и ABB (AF contactors catalog 1SXU100109C0201: AF09…AF370); совместимость с тепловым реле, механическую и электрическую износостойкость проверяйте по паспорту и таблицам изготовителя. Для КЭАЗ в модели объединены исполнения с разными вспомогательными контактами и катушками; номиналы выше 630 А и четырёхполюсные исполнения в подбор не включены.</p>`;
        paintListBlock(body, {
          title: 'Контакторы из каталога', summary,
          subtitle: `${summary} · перенесено из каталога`,
          note, dialogNote: note,
          columns: [
            {label: 'Наименование'}, {label: 'Серия'}, {label: 'I AC-3, А', num: true},
            {label: 'P AC-3 400 В, кВт', num: true}, {label: 'Катушки и артикулы'},
            {label: 'Контакты'}, {label: 'Inc, А', num: true}, {label: 'Статус'}
          ],
          rowHtml: x => {
            const coilText = (x.coil_options || []).map(o => `${o.voltage_v == null ? '—' : fmt(o.voltage_v, 0) + ' В'}: ${o.article}`).join('; ');
            const power400 = x.rated_power_ac3_kw && x.rated_power_ac3_kw['400'] != null ? x.rated_power_ac3_kw['400'] : null;
            return `<tr><td><b>${esc(x.model)}</b></td><td>${esc(x.series)}</td>`
              + `<td class="rb-num">${fmt(x.rated_current_ac3_a, 0)}</td>`
              + `<td class="rb-num">${power400 == null ? '—' : fmt(power400, 2)}</td>`
              + `<td>${esc(coilText || '—')}</td><td>${esc((x.aux_contacts || []).join(', ') || '—')}</td>`
              + `<td class="rb-num">${x.conditional_short_circuit_current_a == null ? '—' : fmt(x.conditional_short_circuit_current_a, 0)}</td>`
              + `<td>${esc(api.statusLabel ? api.statusLabel(x.status) : x.status)}</td></tr>`;
          },
          items, closeItems: items.filter(x => x.rated_current_ac3_a <= required * 1.5 + 1e-9),
          facet: {label: 'Серия', valueOf: x => x.series || 'Не указано'},
          searchText: x => [x.model, x.series, x.rated_current_ac3_a, x.coil_voltages_v && x.coil_voltages_v.join(' '),
            (x.coil_options || []).map(o => o.article).join(' '), (x.aux_contacts || []).join(' ')].join(' '),
          chunk: 50, searchPlaceholder: 'Поиск по модели, серии, артикулу…',
          emptyText: 'Контакторов с подходящим номиналом в каталоге не найдено.'
        });
      } catch (error) { body.innerHTML = `<div class="rb-empty">Не удалось построить подбор контакторов: ${esc(error && error.message || error)}</div>`; }
    });
  }

  function appendCoordinationTableBlock(host, t, v, rows){
    if (!t || !['motor_coordination_check', 'motor_starter_select'].includes(t.id)) return;
    let targetCurrent = null, targetPower = null;
    if (t.id === 'motor_coordination_check') targetCurrent = num(v.Ib);
    else {
      targetPower = num(v.P);
      if (!(targetPower > 0)) targetCurrent = num(v.I) || rowNumber(rows, /^Расчётный номинальный ток/);
    }
    if (!(targetPower > 0) && !(targetCurrent > 0)) return;
    const summary = targetPower > 0 ? `P ≈ ${fmt(targetPower, 2)} кВт` : `I ≈ ${fmt(targetCurrent, 2)} А`;
    const body = makeBlock(host, 'rb-coordination-table', 'Координация Type 2: таблицы производителей', `${summary} · Schneider TeSys и ABB UMC22-FBP`, 'Загрузка справочных данных…');
    ensureProtectionData(api => {
      if (!body) return;
      if (!api) { body.innerHTML = '<div class="rb-empty">База аппаратов защиты не загружена: откройте подбор защиты или обновите страницу.</div>'; return; }
      try {
        if (typeof api.coordinationTables !== 'function') { body.innerHTML = '<div class="rb-empty">В базе нет таблиц координации.</div>'; return; }
        const tables = api.coordinationTables();
        const entries = [];
        for (const table of tables) {
          for (const r of table.rows || []) {
            let metric;
            if (targetPower > 0) metric = Math.abs(num(r.motor_kw) - targetPower) / Math.max(num(r.motor_kw), targetPower, 0.01);
            else metric = Math.abs(num(r.current_a) - targetCurrent) / Math.max(num(r.current_a), targetCurrent, 0.01);
            entries.push(Object.assign({tableId: table.id, tableTitle: table.title, overloadProtection: table.overload_protection, metric}, r));
          }
        }
        entries.sort((a, b) => a.metric - b.metric || num(a.motor_kw) - num(b.motor_kw) || String(a.contactor).localeCompare(String(b.contactor), 'ru'));
        const note = `<p class="rb-note"><b>Таблицы координации Type 1/2 (Schneider Electric TeSys и ABB UMC22-FBP):</b> ${esc(summary)}. Schneider TeSys — 400/415 В, 50/60 Гц, Iq=50 кА (Type 2); ABB UMC22-FBP — DOL 400 В 100 кА и 690 В 75 кА (Type 1/2). В таблицах — аппарат защиты, контактор и тепловое реле/UMC22; условия (напряжение, Iкз, режим нагрузки) указаны в строке и колонке таблицы. Для другого оборудования, напряжения или тока КЗ таблицу нельзя переносить без проверки по документу изготовителя.</p>`;
        paintListBlock(body, {
          title: 'Координация Type 1/2: таблицы производителей', summary,
          subtitle: `${summary} · Schneider TeSys и ABB UMC22-FBP · перенесено из руководств`,
          note, dialogNote: note,
          columns: [
            {label: 'Схема пуска'}, {label: 'P, кВт', num: true}, {label: 'I, А', num: true},
            {label: 'Аппарат защиты'}, {label: 'Контактор'}, {label: 'Тепловое реле'},
            {label: 'Диапазон/уставка, А'}, {label: 'Тип перегрузки'}
          ],
          rowHtml: r => {
            const relayName = r.overload_relay || (r.overloadProtection === 'integrated_breaker' ? 'встроенная защита автомата' : '—');
            const range = r.relay_range_a || r.relay_setting_range_a || '—';
            const overload = r.overloadProtection === 'integrated_breaker' ? 'встроенная в автомат'
              : r.overloadProtection === 'electronic_umc22' ? `UMC22-FBP · ${r.coordination_type || 'Type 1/2'} · ${r.rated_voltage_v || '—'} В · ${r.prospective_short_circuit_current_ka || '—'} кА`
              : 'отдельное тепловое реле';
            return `<tr><td>${esc(r.tableTitle || '')}</td><td class="rb-num">${fmt(r.motor_kw, 2)}</td>`
              + `<td class="rb-num">${fmt(r.current_a, 2)}</td><td>${esc(r.circuit_breaker || '—')}</td>`
              + `<td><b>${esc(r.contactor || '—')}</b></td><td>${esc(relayName)}</td>`
              + `<td>${esc(String(range))}</td><td>${esc(overload)}</td></tr>`;
          },
          items: entries, closeItems: entries.filter(x => x.metric <= 0.35),
          facet: {label: 'Схема пуска', valueOf: r => r.tableTitle || '—'},
          searchText: r => [r.tableTitle, r.motor_kw, r.current_a, r.circuit_breaker, r.contactor, r.overload_relay, r.relay_range_a, r.relay_setting_range_a].join(' '),
          chunk: 50, searchPlaceholder: 'Поиск по мощности, току, аппарату, контактору…',
          emptyText: 'Таблиц координации в базе нет.'
        });
      } catch (error) { body.innerHTML = `<div class="rb-empty">Не удалось построить таблицу координации: ${esc(error && error.message || error)}</div>`; }
    });
  }

  function appendVlConductorsBlock(host, t, v, rows){
    if (!t || !['vl_min_section_pue', 'vl_corona_diameter_pue'].includes(t.id)) return;
    const ref = root.EAVlConductorsReference;
    if (!ref) return;
    const kind = String(v.kind || 'above');
    if (/^vli-(main|branch)/.test(kind) || kind === 'vli-1kv-stress') return;
    let items, title, summary, close;
    if (t.id === 'vl_min_section_pue') {
      const minSection = rowNumber(rows, /^Расчётное минимальное значение|^Наименьшее допустимое сечение/);
      if (!(minSection > 0)) return;
      const norm = String(v.normProfile || 'pue');
      let brands = null;
      if (norm !== 'iec') {
        const wire = String(v.wire || '');
        if (wire === 'AC') brands = ['АС']; else if (wire === 'AJ') brands = ['АЖ'];
        else if (wire === 'A') brands = ['А', 'АН']; else if (wire === 'M') brands = ['М'];
        else if (wire === 'steel') brands = ['ПС'];
      } else {
        const m = String(v.iecMaterial || '');
        if (m === 'al-steel') brands = ['АС']; else if (m === 'al-alloy') brands = ['АЖ', 'АН'];
        else if (m === 'al') brands = ['А']; else if (m === 'copper') brands = ['М'];
        else if (m === 'steel') brands = ['ПС'];
      }
      items = ref.filter({minSection, brands});
      if (!items.length) items = ref.filter({minSection});
      items.sort((a, b) => num(a.section_mm2) - num(b.section_mm2) || String(a.model).localeCompare(String(b.model), 'ru'));
      close = items.filter(x => num(x.section_mm2) <= minSection * 1.5 + 1e-9);
      title = 'Неизолированные провода ВЛ: минимальное сечение';
      summary = `S ≥ ${fmt(minSection, 2)} мм² · ГОСТ 839-2019`;
    } else {
      const minDia = rowNumber(rows, /^Наименьший диаметр провода/);
      if (!(minDia > 0)) return;
      items = ref.filter({minDiameter: minDia});
      items.sort((a, b) => num(a.diameter_mm) - num(b.diameter_mm) || String(a.model).localeCompare(String(b.model), 'ru'));
      close = items.filter(x => num(x.diameter_mm) <= minDia * 1.35 + 1e-9);
      title = 'Неизолированные провода ВЛ по условиям короны';
      summary = `Ø ≥ ${fmt(minDia, 2)} мм · ГОСТ 839-2019`;
    }
    const body = makeBlock(host, 'rb-vl-bare', title, summary);
    const note = `<p class="rb-note"><b>${esc(title)}:</b> ${esc(summary)}. Справочные параметры неизолированных проводов АС, АЖ, АН, А, М и ПС по ГОСТ 839-2019 (Приложение А, таблицы А.1–А.4), ПУЭ и ТУ 14-4-661-91: конструкция, диаметр, R₀ при 20 °C, разрывное усилие, масса и допустимый длительный ток (ПУЭ — при воздухе +25 °C и проводе +70 °C; для А и М столбцы Iдоп не заполнены — уточняйте по ПУЭ и проекту). Для АЖ/АН допустимый ток принимается на 5–7 % ниже провода марки А аналогичного сечения. Применяемость марки и сечения проверяйте по условиям ВЛ и действующей редакции стандарта.</p>`;
    paintListBlock(body, {
      title, summary, subtitle: `${summary} · справочник проводов ВЛ`,
      note, dialogNote: note,
      columns: [
        {label: 'Тип'}, {label: 'Марка'}, {label: 'Конструкция'}, {label: 'S, мм²', num: true},
        {label: 'Ø, мм', num: true}, {label: 'R₀ (20 °C), Ом/км', num: true},
        {label: 'Разрывное усилие, Н', num: true}, {label: 'Масса, кг/км', num: true},
        {label: 'Iдоп улица, А', num: true}, {label: 'Iдоп помещение, А', num: true}, {label: 'Стандарт'}
      ],
      rowHtml: x => `<tr><td>${esc(x.brand || '—')}</td><td><b>${esc(x.model)}</b></td><td>${esc(x.construction || '—')}</td>`
        + `<td class="rb-num">${x.section_mm2 == null ? '—' : fmt(x.section_mm2, 2)}</td>`
        + `<td class="rb-num">${x.diameter_mm == null ? '—' : fmt(x.diameter_mm, 2)}</td>`
        + `<td class="rb-num">${x.r20_ohm_km == null ? '—' : fmt(x.r20_ohm_km, 4)}</td>`
        + `<td class="rb-num">${x.breaking_force_n == null ? '—' : fmt(x.breaking_force_n, 0)}</td>`
        + `<td class="rb-num">${x.mass_kg_km == null ? '—' : fmt(x.mass_kg_km, 1)}</td>`
        + `<td class="rb-num">${x.ampacity_outdoor_a == null ? '—' : fmt(x.ampacity_outdoor_a, 0)}</td>`
        + `<td class="rb-num">${x.ampacity_indoor_a == null ? '—' : fmt(x.ampacity_indoor_a, 0)}</td>`
        + `<td>${esc(x.standard || '')}</td></tr>`,
      items, closeItems: close,
      facet: {label: 'Тип провода', valueOf: x => x.brand || x.kind || 'Не указано'},
      searchText: x => [x.brand, x.model, x.construction, x.standard].join(' '),
      chunk: 50, searchPlaceholder: 'Поиск по марке, типу, конструкции…',
      emptyText: 'Подходящих неизолированных проводов в справочнике нет.'
    });
  }

  function appendGlandIpExBlock(host, t, v){
    if (!t || t.id !== 'cable_gland_select') return;
    const ref = root.EAIPExReference;
    if (!ref) return;
    const req = ref.parseIp(v.ip), rated = ref.parseIp(v.ipRated);
    const summary = `${req ? req.code : 'IP —'} / ввод ${rated ? rated.code : 'IP —'}${v.ex ? ' · Ex требуется' : ''}`;
    const body = makeBlock(host, 'rb-ip-ex', 'IP/Ex: расшифровка и совместимость', summary);
    const items = [];
    const ipText = parsed => !parsed ? 'код не распознан'
      : `первая цифра ${parsed.firstCode}: ${parsed.first ? parsed.first.solids : 'не нормируется'}; вторая цифра ${parsed.secondCode}: ${parsed.second ? parsed.second.condition : 'не нормируется'}${parsed.letters.length ? '; буквы ' + parsed.letters.join('') : ''}`;
    items.push({section: 'Ваш IP', key: 'Требуемый IP', value: req ? ipText(req) : String(v.ip == null ? '—' : v.ip), status: 'reference_only'});
    items.push({section: 'Ваш IP', key: 'IP ввода', value: rated ? ipText(rated) : String(v.ipRated == null ? '—' : v.ipRated), status: 'reference_only'});
    items.push({section: 'Совместимость IP и Ex', key: 'Ex требуется', value: v.ex ? 'да — необходим собственный сертификат Ex кабельного ввода и IP не ниже оболочки' : 'по вводу не требуется; проверяйте зону и оболочку по проекту', status: 'engineering_guideline'});
    for (const rule of ref.compatibility) items.push({section: 'Совместимость IP и Ex', key: rule.id, value: rule.text, status: 'engineering_guideline'});
    for (const x of ref.ipFirst) items.push({section: 'Первая цифра IP', key: 'Код ' + x.code, value: x.people, note: x.solids, status: 'reference_only'});
    for (const x of ref.ipSecond) items.push({section: 'Вторая цифра IP', key: 'Код ' + x.code, value: x.condition, note: x.test, status: 'reference_only'});
    for (const x of ref.exLevels) items.push({section: 'Уровни Ex', key: x.level, value: `EPL ${x.epl}; код РФ ${x.code_ru}`, note: `Среда: ${x.media}; зоны: ${x.zones}`, status: 'reference_only'});
    for (const x of ref.exProtection) items.push({section: 'Виды взрывозащиты Ex', key: x.code, value: x.name, note: x.principle, status: 'reference_only'});
    for (const x of ref.exTemp) items.push({section: 'Температурные классы Ex', key: x.class, value: x.max_temp, note: x.substances, status: 'reference_only'});
    for (const x of (ref.exEnclosures || [])) items.push({section: 'Ex-оболочки ROSE IG', key: x.product_exe, value: `${x.height_mm}×${x.width_mm}×${x.depth_mm} мм · ${x.weight_g} г · IP66 · 316L`, note: `Ex e: ${x.order_no_exe}; Ex empty: ${x.order_no_empty} (${x.product_empty}); Ex i: ${x.order_no_exi} (${x.product_exi})`, status: 'transcribed'});
    for (const x of (ref.exEnclosuresEatonExcell || [])) items.push({section: 'Ex-оболочки Eaton Ex-CELL', key: x.catalog_number, value: `${x.dimensions_mm} мм (${x.dimensions_in} in) · IP66 · 316L`, note: `кабельные пластины 0–4; монтажная пластина ${x.mounting_plate}; ATEX II 2 GD Ex e II T6 / IECEx`, status: 'transcribed'});
    for (const x of (ref.exEnclosuresEatonGhg64 || [])) items.push({section: 'Ex-оболочки Eaton GHG 64', key: `Size ${x.size} · ${x.order_no}`, value: `${x.dimensions_mm} мм · ${x.weight_kg} кг · ${x.ip}`, note: `Ex de IIB/IIB+H2 Gb / Ex tb IIIC Db; Pрас = ${x.dissipation_t6_w} Вт (T6) / ${x.dissipation_t5_w} Вт (T5); PTB 08 ATEX 1042U`, status: 'transcribed'});
    const close = items.filter(x => x.section === 'Ваш IP' || x.section === 'Совместимость IP и Ex');
    const note = `<p class="rb-note"><b>IP и Ex:</b> ${esc(summary)}. Справочник по ГОСТ 14254-2015 (IEC 60529), ГОСТ 31610.0-2019 (IEC 60079-0), ТР ТС 012/2011 и каталогу ROSE Ex (нержавеющие оболочки IG, IP66, −55…+135 °C). Защита IP не заменяет взрывозащиту Ex; кабельный ввод должен иметь собственный сертификат Ex, соответствующий виду защиты оболочки, и IP не ниже IP оболочки. Для пылевых сред Ex t: зоны 20/21 и IIIC — не ниже IP6X, зона 22 (IIIA/IIIB) — не ниже IP5X; для Ex e — IP54/IP44 по условиям.</p>`;
    paintListBlock(body, {
      title: 'IP/Ex: расшифровка и совместимость', summary,
      subtitle: `${summary} · справочные таблицы IP/Ex`,
      note, dialogNote: note,
      columns: [{label: 'Раздел'}, {label: 'Обозначение'}, {label: 'Описание'}, {label: 'Примечание'}, {label: 'Статус'}],
      rowHtml: r => `<tr><td>${esc(r.section)}</td><td><b>${esc(r.key)}</b></td><td>${esc(r.value || '')}</td><td>${esc(r.note || '')}</td><td>${esc(statusText(r.status))}</td></tr>`,
      items, closeItems: close,
      facet: {label: 'Раздел', valueOf: r => r.section || 'Не указано'},
      searchText: r => [r.section, r.key, r.value, r.note, statusText(r.status)].join(' '),
      chunk: 50, searchPlaceholder: 'Поиск по коду IP, Ex, разделу…',
      emptyText: 'Справочных данных IP/Ex нет.'
    });
  }

  function appendCoaxReferenceBlock(host, t, v){
    if (!t || t.id !== 'coax') return;
    const ref = root.EACoaxOpticalReference;
    if (!ref) return;
    const f = Number.isFinite(num(v.f)) && num(v.f) > 0 ? num(v.f) : 100;
    const k = num(v.k), att = num(v.att);
    const items = ref.coax().map(row => {
      const a = ref.attenuationAt(row, f);
      const dv = Number.isFinite(k) && row.vf != null ? Math.abs(row.vf - k) / Math.max(k, 0.01) : 0;
      const da = Number.isFinite(att) && a != null ? Math.abs(a - att) / Math.max(att, 0.1) : 0;
      return {row, a, metric: dv + da};
    }).sort((a, b) => a.metric - b.metric || num(a.row.z0_ohm) - num(b.row.z0_ohm));
    const summary = `f = ${fmt(f, 0)} МГц · VF = ${fmt(v.k, 2)} · введено α = ${fmt(v.att, 1)} дБ/100 м`;
    const body = makeBlock(host, 'rb-coax-ref', 'Коаксиальные кабели: Z₀, VF и затухание', summary);
    const note = `<p class="rb-note"><b>Коаксиальные кабели:</b> ${esc(summary)}. Z₀, VF, погонная ёмкость и затухание на стандартных частотах — справочные данные по ГОСТ 11326 / MIL-C-17; для LMR-300-75 добавлены паспортные значения Times Microwave на 30–2500 МГц. Значение α при частоте вне таблицы получено степенным пересчётом α(f) ≈ α(f₁)·(f/f₁)^0,55 и является оценкой; сверяйте с паспортом конкретного кабеля.</p>`;
    paintListBlock(body, {
      title: 'Коаксиальные кабели: Z₀, VF и затухание', summary,
      subtitle: `${summary} · справочные данные`,
      note, dialogNote: note,
      columns: [
        {label: 'Марка / аналог'}, {label: 'Z₀, Ом', num: true}, {label: 'VF', num: true},
        {label: 'C, пФ/м', num: true}, {label: `α при ${fmt(f, 0)} МГц, дБ/100 м`, num: true},
        {label: '100 МГц', num: true}, {label: '1000 МГц', num: true}, {label: 'Стандарт'}
      ],
      rowHtml: r => `<tr><td><b>${esc(r.row.model)}</b></td><td class="rb-num">${fmt(r.row.z0_ohm, 0)}</td>`
        + `<td class="rb-num">${fmt(r.row.vf, 2)}</td><td class="rb-num">${fmt(r.row.c_pf_m, 1)}</td>`
        + `<td class="rb-num">${r.a == null ? '—' : fmt(r.a, 1)}</td>`
        + `<td class="rb-num">${r.row.attenuation_db_100m['100'] == null ? '—' : fmt(r.row.attenuation_db_100m['100'], 1)}</td>`
        + `<td class="rb-num">${r.row.attenuation_db_100m['1000'] == null ? '—' : fmt(r.row.attenuation_db_100m['1000'], 1)}</td>`
        + `<td>${esc(r.row.standard || '')}</td></tr>`,
      items, closeItems: items.filter(x => x.metric <= 0.5),
      facet: {label: 'Z₀, Ом', valueOf: x => x.row.z0_ohm == null ? '—' : String(x.row.z0_ohm)},
      searchText: x => [x.row.model, x.row.z0_ohm, x.row.vf, x.row.standard].join(' '),
      chunk: 50, searchPlaceholder: 'Поиск по марке, Z₀, VF…',
      emptyText: 'Справочных данных по коаксиальным кабелям нет.'
    });
  }

  function appendOpticalFiberBlock(host, t, v){
    if (!t || !['opt_att', 'opt_loss_total', 'opt_length', 'opt_margin'].includes(t.id)) return;
    const ref = root.EACoaxOpticalReference;
    if (!ref) return;
    const single = ref.singleMode().map(x => ({
      kind: 'Одномодовое', cls: x.class, fiber: '9/125 мкм', alpha: `1310: ${x.alpha_1310_db_km == null ? '—' : fmt(x.alpha_1310_db_km, 2)}; 1383: ${x.alpha_1383_db_km == null ? '—' : fmt(x.alpha_1383_db_km, 2)}; 1550: ${x.alpha_1550_db_km == null ? '—' : fmt(x.alpha_1550_db_km, 2)} дБ/км`,
      bend: x.min_bend_mm == null ? '—' : fmt(x.min_bend_mm, 1) + ' мм', purpose: x.purpose || '', standard: x.standard || ''
    }));
    const multi = ref.multiMode().map(x => ({
      kind: 'Многомодовое', cls: x.class, fiber: x.core_cladding_um || '—',
      alpha: `850: ${x.alpha_850_db_km == null ? '—' : fmt(x.alpha_850_db_km, 2)}; 1300: ${x.alpha_1300_db_km == null ? '—' : fmt(x.alpha_1300_db_km, 2)} дБ/км`,
      bend: '—', purpose: [x.reach_10g_sr ? '10GBASE-SR: ' + x.reach_10g_sr : '', x.reach_100g_sr4 ? '100GBASE-SR4: ' + x.reach_100g_sr4 : ''].filter(Boolean).join('; '), standard: x.standard || ''
    }));
    const vendor = (ref.vendorFibers ? ref.vendorFibers() : []).map(x => ({
      kind: 'Многомодовое (производитель)', cls: `${x.manufacturer} ${x.product}`, fiber: x.core_cladding_um || '—',
      alpha: `850: ${x.alpha_850_db_km == null ? '—' : fmt(x.alpha_850_db_km, 2)}; 1300: ${x.alpha_1300_db_km == null ? '—' : fmt(x.alpha_1300_db_km, 2)} дБ/км`,
      bend: [x.macrobend_15mm_2turn_db ? '15 мм/2 витка: ' + x.macrobend_15mm_2turn_db : '', x.macrobend_7_5mm_2turn_db ? '7,5 мм/2 витка: ' + x.macrobend_7_5mm_2turn_db : ''].filter(Boolean).join('; '),
      purpose: [x.purpose, x.ofl_850_1300_mhz_km ? 'OFL 850/1300: ' + x.ofl_850_1300_mhz_km + ' МГц·км' : '', x.emb_850_mhz_km ? 'EMB 850: ' + x.emb_850_mhz_km : ''].filter(Boolean).join('; '),
      standard: x.standard || ''
    }));
    const items = single.concat(multi, vendor);
    const alphaInput = num(v.a) || num(v.α) || num(v.alpha);
    const summary = alphaInput > 0 ? `введено α = ${fmt(alphaInput, 3)} дБ/км` : 'справочные классы волокон ITU-T / ISO';
    const body = makeBlock(host, 'rb-optical-ref', 'Оптические волокна: затухание и изгиб', summary);
    const norms = ref.lossNorms ? ref.lossNorms() : null;
    const normsText = norms && norms.values && norms.values.length
      ? '<br><b>Ориентиры потерь (инженерное правило, сверять с проектом):</b> ' + norms.values.map(x => `${esc(x.type)} — ${esc(x.calc_reserve_db != null ? fmt(x.calc_reserve_db, 2) : '—')} дБ`).join('; ') + '.'
      : '';
    const note = `<p class="rb-note"><b>Оптические волокна:</b> ${esc(summary)}. Нормативные значения одномодовых (ITU-T G.652/G.655/G.657, OS1/OS2) и многомодовых (OM1–OM5, ITU-T G.651.1) волокон; отдельно показаны паспортные параметры Corning ClearCurve OM2/OM3/OM4 (PI-1468). Значения α — предельные по классу волокна или паспорту производителя, а не паспорт конкретного кабеля; для бюджета линии учитывайте сварки, разъёмы, запас и дисперсию.${normsText}</p>`;
    paintListBlock(body, {
      title: 'Оптические волокна: затухание и изгиб', summary,
      subtitle: `${summary} · справочные данные`,
      note, dialogNote: note,
      columns: [
        {label: 'Тип'}, {label: 'Класс / стандарт'}, {label: 'Волокно'}, {label: 'Затухание, дБ/км'},
        {label: 'Радиус изгиба'}, {label: 'Назначение / дальность'}, {label: 'Стандарт'}
      ],
      rowHtml: x => `<tr><td>${esc(x.kind)}</td><td><b>${esc(x.cls)}</b></td><td>${esc(x.fiber)}</td>`
        + `<td>${esc(x.alpha)}</td><td>${esc(x.bend)}</td><td>${esc(x.purpose || '—')}</td><td>${esc(x.standard)}</td></tr>`,
      items, closeItems: items.filter(x => x.kind === 'Одномодовое'),
      facet: {label: 'Тип волокна', valueOf: x => x.kind},
      searchText: x => [x.kind, x.cls, x.fiber, x.alpha, x.purpose, x.standard].join(' '),
      chunk: 50, searchPlaceholder: 'Поиск по классу, типу волокна, стандарту…',
      emptyText: 'Справочных данных по оптическим волокнам нет.'
    });
  }

  function appendProtectionBlock(host, t, v, rows){
    const criteria = protectionCriteria(t, v, rows);
    if (!criteria) return;
    const title = criteria.kind === 'starter' || criteria.kind === 'reversing' ? 'Пускатель и тепловое реле' : 'Тепловые реле из каталога';
    const body = makeBlock(host, 'rb-protection', title, protectionSummary(criteria), 'Загрузка каталога аппаратов защиты…');
    ensureProtectionData(api => {
      if (!body) return;
      if (!api) {
        body.innerHTML = '<div class="rb-empty">Каталог аппаратов защиты не загружен: откройте подбор теплового реле или обновите страницу.</div>';
        return;
      }
      try {
        const result = relayCandidates(api, criteria);
        const intro = protectionIntroHtml(criteria);
        if (!result || !result.candidates.length) {
          const setting = ` для уставки ${fmt(criteria.setting, 3)} А`;
          body.innerHTML = intro + `<div class="rb-empty">В каталоге нет записей${esc(setting)} при выбранном фильтре статуса и производителя. Проверьте фильтр или паспорт реле.</div>` + protectionDisclaimerHtml();
          return;
        }
        const rowsMeta = typeof api.relayRows === 'function' ? api.relayRows() : [];
        const rowMap = new Map((rowsMeta || []).map(item => [item.id, item]));
        const items = result.candidates;
        paintListBlock(body, {
          title, summary: protectionSummary(criteria),
          subtitle: `${protectionSummary(criteria)} · найдено ${result.total} · уставка ${fmt(result.setting, 3)} А`,
          note: intro, dialogNote: intro + protectionDisclaimerHtml(),
          columns: [
            {label: 'Производитель'}, {label: 'Модель'}, {label: 'Диапазон, А', num: true},
            {label: 'Класс'}, {label: 'Статус'}, {label: 'Артикул'}
          ],
          rowHtml: c => relayRowHtml(c, api, rowMap),
          items, closeItems: items.filter(c => c.covers === 'setting'),
          facet: {label: 'Производитель', valueOf: c => c.manufacturer || 'Не указано'},
          searchText: c => {
            const rowInfo = rowMap.get(c.rowId);
            const trip = c.trippingClass || (rowInfo && Array.isArray(rowInfo.tripClass) ? rowInfo.tripClass.join(' ') : '');
            return [c.manufacturer, c.model, c.range && c.range.join(' '), trip, api.statusLabel ? api.statusLabel(c.status) : c.status, c.article, c.note].join(' ');
          },
          chunk: 50, searchPlaceholder: 'Поиск по производителю, модели, диапазону…'
        });
      }
      catch (error) { body.innerHTML = `<div class="rb-empty">Не удалось построить подбор: ${esc(error && error.message || error)}</div>`; }
    });
  }

  /* ------------------------------------------------- выбор строк каталога */

  function catalogSelection(host){
    const rootEl = host || (typeof document !== 'undefined' ? document.getElementById('res') : null);
    const out = [];
    if (!rootEl || !rootEl.querySelectorAll) return out;
    rootEl.querySelectorAll('.rb-block[data-rb-catalog="1"]').forEach(details => {
      const state = listBlockStates.get(details);
      if (!state || !state._selected || !state._selected.size) return;
      const columns = Array.isArray(state.columns) ? state.columns : [];
      const keep = columns.map((c, i) => /^\s*$/.test(String(c && c.label || '')) ? -1 : i).filter(i => i >= 0);
      if (!keep.length) return;
      const rows = [];
      for (const item of state.items || []) {
        const key = state._pickIds && state._pickIds.get(item);
        if (!key || !state._selected.has(key)) continue;
        const cells = rowCells(state.rowHtml(item)).map(plainCellText);
        rows.push(keep.map(i => cells[i] || ''));
      }
      if (!rows.length) return;
      out.push({
        title: String(state.title || ''),
        summary: String(state.summary || ''),
        columns: keep.map(i => String(columns[i].label || '')),
        rows
      });
    });
    const panelApis = [root.EACableCatalogPanel, root.EAMotorCatalog, root.EATransformerCatalogPanel, root.EAVfdCatalogPanel, root.EAVfdAccessoriesPanel];
    for (const api of panelApis) {
      if (!api || typeof api.selectedCatalog !== 'function') continue;
      try {
        const groups = api.selectedCatalog();
        if (!Array.isArray(groups)) continue;
        groups.forEach(group => {
          if (group && Array.isArray(group.rows) && group.rows.length) out.push(group);
        });
      } catch (_) { /* повреждённое состояние выбора каталога не должно ломать журнал */ }
    }
    return out;
  }
  function applyPickChange(input){
    if (!input || !input.matches || !input.matches('[data-rb-pick]')) return;
    const blockId = input.getAttribute('data-rb-pick-block') || '';
    const key = input.getAttribute('data-rb-pick') || '';
    const state = pickStatesById.get(blockId);
    if (!state || !key) return;
    ensurePickState(state);
    if (input.checked) state._selected.add(key); else state._selected.delete(key);
    if (typeof document === 'undefined' || !document.querySelectorAll) return;
    document.querySelectorAll('[data-rb-pick-block="' + blockId + '"][data-rb-pick="' + key + '"]').forEach(cb => {
      cb.checked = input.checked;
      const row = cb.closest ? cb.closest('tr') : null;
      if (row) row.classList.toggle('rb-row-picked', input.checked);
      const card = cb.closest ? cb.closest('.rb-mobile-card') : null;
      if (card) card.classList.toggle('rb-row-picked', input.checked);
    });
  }

  /* --------------------------------------------------------------- рендер */

  function render(t, v, rows, host){
    if (typeof document === 'undefined' || !host || !t || t.s === 'faults') return;
    ensureStyle();
    if (resultDialog && resultDialog.open) resultDialog.close();
    const old = host.querySelector('.rb-blocks');
    if (old) old.remove();
    const wrap = document.createElement('div');
    wrap.className = 'rb-blocks';
    host.appendChild(wrap);
    try {
      const norm = normativeBlock(t, v);
      if (norm) wrap.insertAdjacentHTML('beforeend', norm.html);
    } catch (error) { console.error(error); }
    if (estimateMode(t, v)) {
      /* В оценочном режиме блок близких типоразмеров доступен только для
       * cablebywire и cable_sizing_full и не показывает Iz из нормативных таблиц. */
      if (t && CABLE_ESTIMATE_ACTION_TOOLS.has(t.id)) {
        try { appendCableBlock(wrap, t, v, rows); } catch (error) { console.error(error); }
      }
      return;
    }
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
    try { appendMpcbBlock(wrap, t, v, rows); } catch (error) { console.error(error); }
    try { appendContactorCatalogBlock(wrap, t, v, rows); } catch (error) { console.error(error); }
    try { appendCoordinationTableBlock(wrap, t, v, rows); } catch (error) { console.error(error); }
    try { appendVlConductorsBlock(wrap, t, v, rows); } catch (error) { console.error(error); }
    try { appendGlandIpExBlock(wrap, t, v); } catch (error) { console.error(error); }
    try { appendCoaxReferenceBlock(wrap, t, v); } catch (error) { console.error(error); }
    try { appendOpticalFiberBlock(wrap, t, v); } catch (error) { console.error(error); }
    try { appendLoopReferenceBlock(wrap, t, v); } catch (error) { console.error(error); }
    try { appendAmpacityReferenceBlock(wrap, t, v); } catch (error) { console.error(error); }
    try { appendCablescCatalogBlock(wrap, t, v); } catch (error) { console.error(error); }
    try { appendNetworkScCatalogBlock(wrap, t, v); } catch (error) { console.error(error); }
    try { appendMaxLengthCatalogBlock(wrap, t, v); } catch (error) { console.error(error); }
    try { appendDistributedCatalogBlock(wrap, t, v); } catch (error) { console.error(error); }
    try { appendOpenCapacitanceBlock(wrap, t, v); } catch (error) { console.error(error); }
    try { appendCoordinationGuidelinesBlock(wrap, t); } catch (error) { console.error(error); }
    try { appendFuseReferenceBlock(wrap, t, v); } catch (error) { console.error(error); }
    try { appendMcbReferenceBlock(wrap, t); } catch (error) { console.error(error); }
    try { appendSelectivityReferenceBlock(wrap, t); } catch (error) { console.error(error); }
    try { appendSpdReferenceBlock(wrap, t); } catch (error) { console.error(error); }
    try { appendRcdReferenceBlock(wrap, t); } catch (error) { console.error(error); }
    try { appendCableThermalCatalogBlock(wrap, t, v); } catch (error) { console.error(error); }
    try { appendMotorBlock(wrap, t, v, rows); } catch (error) { console.error(error); }
    try { appendTransformerBlock(wrap, t, v, rows); } catch (error) { console.error(error); }
    try { appendVfdCatalogBlock(wrap, t, v, rows); } catch (error) { console.error(error); }
    try { appendVfdAccessoriesBlock(wrap, t, v, rows); } catch (error) { console.error(error); }
  }

  if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('click', event => {
      const more = event.target && event.target.closest ? event.target.closest('[data-rb-more]') : null;
      if (more) {
        event.preventDefault();
        const block = more.closest ? more.closest('.rb-block') : null;
        const state = block ? listBlockStates.get(block) : null;
        if (state) openResultDialog(state);
        return;
      }
      const calcButton = event.target && event.target.closest ? event.target.closest('[data-rb-calc-cable]') : null;
      if (calcButton) {
        event.preventDefault();
        if (calcButton.disabled) return;
        const toolId = calcButton.getAttribute('data-rb-calc-cable');
        const readNum = name => {
          const raw = calcButton.getAttribute(name);
          return raw === null || raw === '' ? null : num(raw);
        };
        const record = {
          pid: calcButton.getAttribute('data-rb-cable-pid') || '',
          m: calcButton.getAttribute('data-rb-cable-m') || '',
          display: calcButton.getAttribute('data-rb-cable-display') || '',
          sec: readNum('data-rb-cable-sec'),
          mat: calcButton.getAttribute('data-rb-cable-mat') || null,
          ins: calcButton.getAttribute('data-rb-cable-ins') || null,
          x: readNum('data-rb-cable-x'),
          cores: readNum('data-rb-cable-cores'),
          k: readNum('data-rb-cable-k'),
          catId: calcButton.getAttribute('data-rb-cable-cat') || '',
          inner: readNum('data-rb-cable-inner'),
          odMin: readNum('data-rb-cable-odmin'),
          odMax: readNum('data-rb-cable-odmax'),
          c: readNum('data-rb-cable-c'),
          power_kva: readNum('data-rb-cable-pkva'),
          hv_kv: readNum('data-rb-cable-hvkv'),
          lv_kv: readNum('data-rb-cable-lvkv'),
          uk_percent: readNum('data-rb-cable-uk'),
          no_load_loss_w: readNum('data-rb-cable-p0'),
          load_loss_w: readNum('data-rb-cable-pk'),
          frequency_hz: readNum('data-rb-cable-freq'),
          vector_group: calcButton.getAttribute('data-rb-cable-vg') || '',
          category: calcButton.getAttribute('data-rb-cable-txcat') || '',
          reference_only: calcButton.getAttribute('data-rb-cable-reference') === '1',
          rated_output_current_a: readNum('data-rb-cable-iout'),
          rated_current_a: readNum('data-rb-cable-iacc'),
          supply_voltage_v: readNum('data-rb-cable-volt'),
          resistance_ohm: readNum('data-rb-cable-res'),
          continuous_power_w: readNum('data-rb-cable-power'),
          overload_mode: calcButton.getAttribute('data-rb-cable-overload') || '',
          kind: calcButton.getAttribute('data-rb-cable-kind') || '',
          kindLabel: calcButton.getAttribute('data-rb-cable-kindlabel') || '',
          article: calcButton.getAttribute('data-rb-cable-article') || '',
          manufacturer: calcButton.getAttribute('data-rb-cable-mfr') || '',
          P: readNum('data-rb-cable-pkw'),
          n: readNum('data-rb-cable-rpm'),
          I: readNum('data-rb-cable-ia'),
          U: readNum('data-rb-cable-uv'),
          series: calcButton.getAttribute('data-rb-cable-mseries') || ''
        };
        if (typeof root.runCatalogCableAction === 'function') root.runCatalogCableAction(toolId, record);
        return;
      }
      const button = event.target && event.target.closest ? event.target.closest('[data-rb-open-tool]') : null;
      if (!button) return;
      event.preventDefault();
      const id = button.getAttribute('data-rb-open-tool');
      const query = button.getAttribute('data-rb-query') || '';
      const layer = button.getAttribute('data-rb-layer');
      const pre = {query};
      if (layer) pre.layer = layer;
      if (typeof root.openTool === 'function') root.openTool(id, pre);
    });
    document.addEventListener('change', event => {
      const input = event.target && event.target.closest ? event.target.closest('[data-rb-pick]') : null;
      if (input) applyPickChange(input);
    });
  }


  function chainSummary(entries){
    const list = Array.isArray(entries) ? entries.filter(item => item && typeof item.id === 'string' && Array.isArray(item.rows)) : [];
    if (list.length < 2) return null;
    const byId = {};
    for (const item of list) byId[item.id] = item;
    const getRow = (id, code, labelRe) => {
      const entry = byId[id];
      if (!entry) return null;
      let found = entry.rows.find(row => { const meta = rowMeta(row); return meta && meta.code === code; }) || null;
      if (!found && labelRe) found = entry.rows.find(row => labelRe.test(String(row[0] || ''))) || null;
      return found;
    };
    const rowStatus = row => !row ? 'unverified' : row[3] === 'bad' ? 'bad' : row[3] === 'warn' ? 'unverified' : 'ok';
    const items = [];
    const add = (key, label, status, detail) => items.push({ key, label, status: status === 'warn' ? 'unverified' : status, detail: detail || '' });

    if (byId.cable_sizing_full) {
      const values = byId.cable_sizing_full.values || {};
      const allowed = getRow('cable_sizing_full', 'cable.sizing.allowed_current');
      const section = getRow('cable_sizing_full', 'cable.sizing.selected_section');
      const load = Number(values.I), iz = allowed ? Number(allowed[1]) : NaN;
      if (allowed && Number.isFinite(iz) && Number.isFinite(load) && load > 0) {
        const ok = iz + 1e-9 >= load;
        add('cable_ampacity', 'Кабель: длительно допустимый ток', ok ? 'ok' : 'bad', `Iдоп = ${fmt(iz, 2)} А ${ok ? '≥' : '<'} I = ${fmt(load, 2)} А${section ? `, S = ${fmt(section[1], 2)} ${section[2] || 'мм²'}` : ''}`);
      } else add('cable_ampacity', 'Кабель: длительно допустимый ток', 'unverified', 'нет данных о допустимом токе');
      const drop = getRow('cable_sizing_full', 'cable.sizing.voltage_drop');
      add('cable_drop', 'Кабель: падение напряжения', drop ? (drop[3] === 'bad' ? 'bad' : drop[3] === 'warn' ? 'unverified' : 'ok') : 'unverified', drop ? `ΔU = ${fmt(drop[1], 2)} %` : 'расчёт падения не найден');
      const thermal = getRow('cable_sizing_full', 'cable.sizing.thermal_check');
      add('cable_thermal', 'Кабель: термическая стойкость по I²t', rowStatus(thermal), thermal ? String(thermal[1] || '') : 'термическая проверка не найдена');
      const provenance = getRow('cable_sizing_full', 'cable.sizing.provenance');
      add('cable_provenance', 'Кабель: происхождение Iк/t/k', rowStatus(provenance), provenance && provenance[3] !== 'warn' ? 'источники Iк/t/k указаны' : 'происхождение Iк/t/k не подтверждено');
    } else add('cable_stage', 'Кабель: проверка', 'unverified', 'расчёт кабеля не входил в цепочку');

    if (byId.mcb) {
      const coordination = getRow('mcb', 'protection.mcb.cable_protection');
      add('mcb_coordination', 'Автомат: согласование с кабелем', rowStatus(coordination), coordination ? String(coordination[1] || '') : 'проверка не найдена');
      const start = getRow('mcb', 'protection.mcb.start_check');
      add('mcb_start', 'Автомат: проверка пуска', rowStatus(start), start ? String(start[1] || '').slice(0, 180) : 'проверка пуска не найдена');
      const overload = getRow('mcb', 'protection.mcb.overload_note');
      add('mcb_overload', 'Автомат: проверка перегрузки', rowStatus(overload), overload ? (overload[3] === 'ok' ? 'условие перегрузки выполняется' : 'проверка перегрузки требует подтверждения') : 'проверка перегрузки не найдена');
      const device = getRow('mcb', 'protection.mcb.device_identity') || getRow('loop', 'protection.loop.device_identity');
      if (device) add('mcb_passport', 'Автомат: паспорт и проверяемая кривая', rowStatus(device), String(device[1] || ''));
      else {
        const curve = getRow('mcb', 'protection.mcb.curve');
        add('mcb_passport', 'Автомат: паспорт и проверяемая кривая', 'unverified', `паспорт и проверяемая кривая не заданы — кривая подобрана программой${curve ? ` (${curve[1]})` : ''}`);
      }
      const icu = getRow('mcb', 'protection.mcb.icu_check') || getRow('loop', 'protection.loop.icu_check');
      if (icu) add('mcb_icu', 'Автомат: отключающая способность Icu/Icn', rowStatus(icu), String(icu[1] || ''));
      else {
        const partial = getRow('mcb', 'protection.mcb.icu_partial') || getRow('loop', 'protection.loop.icu_partial');
        add('mcb_icu', 'Автомат: отключающая способность Icu/Icn', 'unverified', partial ? String(partial[1] || '') : 'нужны Icu/Icn и максимальный ожидаемый ток КЗ');
      }
      const selectivity = getRow('mcb', 'protection.mcb.selectivity_manual_check');
      if (selectivity && selectivity[3] === 'ok') add('selectivity', 'Селективность с вышестоящей защитой', 'ok', String(selectivity[1] || 'отмечено пользователем как проверенное'));
      else add('selectivity', 'Селективность с вышестоящей защитой', 'unverified', 'не проверена: нужны характеристики вышестоящего и нижестоящего аппаратов');
      const i2t = getRow('mcb', 'protection.mcb.i2t_manual_check');
      if (i2t && i2t[3] === 'ok') add('mcb_i2t', 'Фактическое I²t аппарата', 'ok', String(i2t[1] || 'отмечено пользователем как проверенное'));
      else add('mcb_i2t', 'Фактическое I²t аппарата', 'unverified', 'не проверено: нужно паспортное I²t и сопоставление с (k·S)² кабеля');
    } else add('mcb_stage', 'Автомат: проверка', 'unverified', 'расчёт автомата не входил в цепочку');

    if (byId.loop) {
      const type = getRow('loop', 'protection.loop.type');
      if (type) {
        const value = String(type[1] || '');
        add('loop_type', 'Петля: тип проверяемой цепи', value === 'L-N' ? 'unverified' : 'ok', value === 'L-N' ? 'L–N не заменяет L–PE/L–PEN для защиты от косвенного прикосновения' : `проверяется петля ${value}`);
      }
      const condition = getRow('loop', 'protection.loop.condition');
      const fault = getRow('loop', 'protection.loop.fault_current');
      const threshold = getRow('loop', 'protection.loop.threshold');
      const conditionDetail = [fault ? `Iкз = ${fmt(fault[1], 2)} А` : '', threshold ? `порог = ${fmt(threshold[1], 2)} А` : '', condition ? String(condition[1] || '') : ''].filter(Boolean).join(', ');
      add('loop_condition', 'Петля: мгновенное отключение', condition ? (condition[3] === 'bad' ? 'bad' : 'ok') : 'unverified', conditionDetail || 'условие не найдено');
      const time = getRow('loop', 'protection.loop.time_check');
      const timeStatus = rowStatus(time);
      add('loop_time', 'Петля: время отключения', timeStatus, timeStatus === 'ok' ? 'подтверждённое время укладывается в норматив' : timeStatus === 'bad' ? 'подтверждённое время превышает норматив' : 'время отключения по паспортной кривой не подтверждено');
      const zSource = getRow('loop', 'protection.loop.provenance');
      add('loop_z_source', 'Петля: происхождение Z', rowStatus(zSource), zSource && zSource[3] !== 'warn' ? String(zSource[1] || '') : 'происхождение Z не подтверждено');
    } else add('loop_stage', 'Петля и отключение при КЗ', 'unverified', 'проверка петли не входила в цепочку');

    const failed = items.filter(item => item.status === 'bad').length;
    const unverified = items.filter(item => item.status === 'unverified').length;
    const confirmed = items.filter(item => item.status === 'ok').length;
    const status = failed ? 'bad' : unverified ? 'warn' : 'ok';
    const label = status === 'bad' ? 'Цепь не проходит проверку' : status === 'warn' ? 'Цепь требует подтверждения' : 'Проверенные критерии цепи выполнены';
    return { status, label, items, confirmed, unverified, failed, counts: `Подтверждено: ${confirmed} · Требует подтверждения: ${unverified} · Ошибок: ${failed}` };
  }

  return {
    render, catalogSelection, resultStatus, resultSource, isNoteRow: resultNoteRow, rowMeta, rowKind: resultKind, rowCode: resultCode, rowPriority, dedupeRows, limitationRows: resultLimitationRows, limitationText, chainSummary, normativeBlock, normativeFor, normativeForJournal, cableCriteria, rankRelatedCables, rankIndexCables, fromIndex,
    isCloseSection, rankRecords, pickRecords, openResultDialog, cableRowAction, cableActionButton,
    motorCriteria, rankRelatedMotors, rankRelatedMotorsAll, protectionCriteria, relayCandidates,
    mpcbCriteria, mpcbCandidates, relayTableHtml, protectionSummary, protectionBodyHtml, ensureProtectionData,
    recordsFromIndex, fireList, armorLabel, screenLabel, facetValue, uniqueFacets, filterByFacets,
    instrumentCriteria, routingCriteria, wireRefCriteria,
    transformerCriteria, transformerParamText, ensureTransformerData, vfdCriteria,
    selectGlands, selectConduits, ensureCableIndex, ensureCableReference, ensureStyle
  };
});
