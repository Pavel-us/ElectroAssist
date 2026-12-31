/* ElectroAssist — генерация отдельных протоколов по DOCX-шаблонам.
 * Профили реквизитов, ручные измерения отдельно от данных расчёта,
 * мягкие предупреждения (без блокировки), экспорт DOCX.
 */
(function(root){
'use strict';
const esc = v => String(v == null ? '' : v).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const ANDROID_APP = () => !!root.EA_ANDROID_APP;
const P = () => root.EAProtocolProfiles;
const D = () => root.EAProtocolDocx;
const T = () => root.EAProtocolTemplates;
const C = () => root.EAProtocolCustomTemplates;
const noProfileId = () => (P() && P().NO_PROFILE) || '__none__';
function allTemplates(){
  const built = (T() && T().templates) || [];
  const custom = (C() && typeof C().allMeta === 'function') ? C().allMeta().filter(t => t.custom) : [];
  return built.concat(custom);
}
function findTemplate(id){ return allTemplates().find(t => t.id === id) || allTemplates()[0] || null; }
function fieldDef(name){
  const m = T();
  if (m && m.fields && m.fields[name]) return m.fields[name];
  if (C()) { const it = C().list().find(x => x.fields && x.fields[name]); if (it) return it.fields[name]; }
  return {label: String(name || '').replace(/_/g, ' '), group: 'manual'};
}
const TABLE_NUM_COLS = new Set(['row_num','bond_num','ins_num','work_num','mat_num','temp_point_no','tcr_point_no']);
function isTableNumCol(c){ return TABLE_NUM_COLS.has(String(c || '')); }
function isTableNoteCol(c){ return /(^|_)(note|comment)$/i.test(String(c || '')); }
function orderedTableColumns(cols){
  const arr = Array.isArray(cols) ? cols.slice() : [];
  const num = arr.filter(isTableNumCol);
  const note = arr.filter(isTableNoteCol);
  const mid = arr.filter(c => !isTableNumCol(c) && !isTableNoteCol(c));
  return num.concat(mid, note);
}
function visibleTableColumns(cols, rows){
  const ordered = orderedTableColumns(cols);
  const list = Array.isArray(rows) ? rows : [];
  const hasVal = (row, c) => !!(row && String(row[c] ?? '').trim() !== '');
  const hasData = list.some(row => ordered.some(c => !isTableNumCol(c) && hasVal(row, c)));
  if (!hasData) return [];
  return ordered.filter(c => isTableNumCol(c) || list.some(row => hasVal(row, c)));
}
function renumberTableRows(spec, rows){
  if (!Array.isArray(rows)) return;
  const numCols = ((spec && spec.columns) || []).filter(isTableNumCol);
  if (!numCols.length) return;
  rows.forEach((row, i) => {
    if (!row || typeof row !== 'object') return;
    numCols.forEach(c => { row[c] = String(i + 1); });
  });
}
const PRESSURE_UNITS = [
  {id: 'kPa', label: 'кПа', factor: 1},
  {id: 'mmHg', label: 'мм рт. ст.', factor: 101.325 / 760},
  {id: 'Pa', label: 'Па', factor: 0.001},
  {id: 'bar', label: 'бар', factor: 100},
  {id: 'atm', label: 'атм', factor: 101.325},
  {id: 'kgfcm2', label: 'кгс/см²', factor: 98.0665},
  {id: 'psi', label: 'psi', factor: 6.894757293168}
];
function pressureUnit(id){ return PRESSURE_UNITS.find(u => u.id === id) || PRESSURE_UNITS[0]; }
function parsePressureNumber(v){
  const s = String(v ?? '').trim().replace(/\s+/g, '').replace(',', '.');
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}
function formatPressureNumber(n){
  if (!Number.isFinite(n)) return '';
  return String(Number(n.toFixed(4))).replace('.', ',');
}
function pressureToKpaString(value, unitId){
  const n = parsePressureNumber(value);
  if (n === null) return value;
  return formatPressureNumber(n * pressureUnit(unitId).factor);
}
function convertPressureValue(value, fromId, toId){
  const n = parsePressureNumber(value);
  if (n === null) return value;
  const kpa = n * pressureUnit(fromId).factor;
  return formatPressureNumber(kpa / (pressureUnit(toId).factor || 1));
}
function smartQuotes(text){
  let open = true;
  return String(text == null ? '' : text).replace(/"/g, () => {
    const ch = open ? '«' : '»';
    open = !open;
    return ch;
  });
}
let dlg = null, pdlg = null, pvdlg = null, edlg = null;
function profileValues(profile){
  const out = {};
  if (!profile) return out;
  for (const f of P().FIELDS) out[f] = profile[f] || '';
  out.contractor_name = profile.contractor_name || profile.lab_name || '';
  out.addressee_organization = profile.addressee_organization || profile.default_customer_name || '';
  return out;
}
function equipmentCards(){
  try { const a = JSON.parse(root.localStorage.getItem('ea_equipment') || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; }
}
function recordDate(entry){
  if (!entry || !entry.ts) return '';
  try { const d = new Date(entry.ts); return d.toLocaleDateString('ru-RU'); } catch (e) { return ''; }
}
const TEMP_RECORD_LABELS = {
  'winding-test': 'Испытание обмотки по сопротивлению',
  'thermal-series': 'Температурный временной ряд (охлаждение)',
  experiment: 'Экспериментальное определение TCR',
  correction: 'Температурная коррекция сопротивления',
  protocol: 'Температурный протокол'
};
const TEMP_STATUS_LABELS = {
  manufacturer: 'Паспорт производителя', normative: 'Нормативный документ',
  reference: 'Технический справочник', experimental: 'Экспериментально определён',
  user: 'Пользовательское значение', preliminary: 'Предварительное, требует проверки'
};
function temperatureTypeLabel(type) { return TEMP_RECORD_LABELS[type] || 'Температурное испытание'; }
function temperatureNumeric(value, digits) {
  if (value === '' || value === null || value === undefined) return '';
  const n = Number(String(value).replace(',', '.'));
  if (!Number.isFinite(n)) return '';
  return String(Number(n.toFixed(digits == null ? 4 : digits)));
}
function temperatureToCelsius(value, unit) {
  const n = Number(String(value ?? '').replace(',', '.'));
  if (!Number.isFinite(n)) return null;
  if (!unit || unit === '°C') return n;
  if (unit === 'K') return n - 273.15;
  return n;
}
function temperatureResistanceToOhm(value, unit) {
  const n = Number(String(value ?? '').replace(',', '.'));
  if (!Number.isFinite(n)) return null;
  const factors = {'Ом':1,'Ω':1,'мОм':1e-3,'mΩ':1e-3,'мкОм':1e-6,'µΩ':1e-6,'кОм':1e3,'kΩ':1e3,'МОм':1e6,'MΩ':1e6};
  return n * (factors[unit || 'Ом'] || 1);
}
function temperatureNormative(type) {
  if (type === 'winding-test' || type === 'thermal-series') return {
    profile: 'IEC / ПУЭ / ГОСТ',
    revision: 'IEC 60034-1 п. 8.6.2.2; ГОСТ 183-74; ПУЭ гл. 1.8 (п. 1.8.4–1.8.5)',
    requirements: ['Метод сопротивления и предельные превышения температуры обмоток']
  };
  if (type === 'experiment') return {
    profile: 'JCGM 100 / ГОСТ 6651-2009',
    revision: 'JCGM 100 (GUM), разд. 5.1; ГОСТ 6651-2009 / IEC 60751',
    requirements: ['Оценивание TCR и неопределённости']
  };
  if (type === 'correction') return {
    profile: 'IEC / ПУЭ / ГОСТ',
    revision: 'IEC 60051-1; ГОСТ 6651-2009 / IEC 60751; ПУЭ гл. 1.8',
    requirements: ['Температурная поправка сопротивления']
  };
  return {};
}
function temperatureSummary(record) {
  const d = (record && record.data) || {}, type = record && record.type;
  if (type === 'correction') {
    const calc = d.calculation || {}, v = d.values || {};
    if (calc.resultOhm !== undefined) return `R = ${temperatureNumeric(calc.resultOhm, 6)} Ом; ΔR/R = ${temperatureNumeric(calc.relativeChangePercent, 4)} %${v.material ? '; ' + v.material : ''}`;
    return 'Коррекция сопротивления';
  }
  if (type === 'experiment') {
    const r = d.result || {};
    if (r.coefficientPpmPerCelsius !== undefined) return `TCR = ${temperatureNumeric(r.coefficientPpmPerCelsius, 4)} ppm/°C; α = ${temperatureNumeric(r.alphaPerCelsius, 8)} 1/°C`;
    return r.error ? 'Ошибка: ' + r.error : 'Эксперимент TCR';
  }
  if (type === 'winding-test' || type === 'thermal-series') {
    const results = Array.isArray(d.phaseResults) ? d.phaseResults : [];
    const phaseText = results.filter(r => r && !r.error && Number.isFinite(Number(r.windingTemperatureCelsius)))
      .map(r => `${r.phase}: ${temperatureNumeric(r.windingTemperatureCelsius, 2)} °C`).join('; ');
    const fits = Object.values(d.fits || {}).filter(f => f && !f.error && Number.isFinite(Number(f.rSquared)));
    const fitText = fits.map(f => `${f.phase || ''} R²=${temperatureNumeric(f.rSquared, 4)}`).join('; ');
    return [phaseText, fitText].filter(Boolean).join('; ') || 'Температурное испытание обмотки';
  }
  return d.name || temperatureTypeLabel(type);
}
function temperatureOutputs(record) {
  const out = [], d = (record && record.data) || {}, type = record && record.type;
  const add = (label, value, unit, status) => { if (value !== '' && value !== null && value !== undefined) out.push({label, value: String(value), unit: unit || '', status: status || ''}); };
  if (type === 'correction') {
    const calc = d.calculation || {}, v = d.values || {}, warning = v.sourceStatus === 'preliminary' ? 'warning' : '';
    add('Сопротивление при целевой температуре', temperatureNumeric(calc.resultOhm, 6), 'Ом', warning);
    add('Абсолютное изменение сопротивления', temperatureNumeric(calc.deltaResistanceOhm, 6), 'Ом', warning);
    add('Относительное изменение сопротивления', temperatureNumeric(calc.relativeChangePercent, 4), '%', warning);
    add('Температурный коэффициент TCR', temperatureNumeric(calc.coefficientPpmPerCelsius, 4), 'ppm/°C', warning);
    if (calc.uncertainty) {
      add('Стандартная неопределённость', temperatureNumeric(calc.uncertainty.standardUncertaintyOhm, 6), 'Ом', warning);
      add('Расширенная неопределённость', temperatureNumeric(calc.uncertainty.expandedUncertaintyOhm ?? calc.uncertainty.expandedUncertainty, 6), 'Ом', warning);
    }
  } else if (type === 'experiment') {
    const r = d.result || {};
    if (r.error) add('Ошибка эксперимента', r.error, '', 'warning');
    else {
      add('TCR', temperatureNumeric(r.coefficientPpmPerCelsius, 4), 'ppm/°C', 'warning');
      add('α', temperatureNumeric(r.alphaPerCelsius, 8), '1/°C', 'warning');
      add('Опорное сопротивление Rref', temperatureNumeric(r.referenceResistanceOhm, 6), 'Ом', 'warning');
      if (r.rSquared !== undefined) add('R²', temperatureNumeric(r.rSquared, 6), '', '');
      if (r.coefficientStandardUncertaintyPpmPerCelsius !== undefined) add('Стандартная неопределённость TCR', temperatureNumeric(r.coefficientStandardUncertaintyPpmPerCelsius, 4), 'ppm/°C', '');
    }
  } else if (type === 'winding-test' || type === 'thermal-series') {
    const results = Array.isArray(d.phaseResults) ? d.phaseResults : [];
    for (const r of results) {
      if (!r) continue;
      if (r.error) add(`Ошибка фазы ${r.phase || ''}`, r.error, '', 'warning');
      else add(`Средняя температура обмотки, фаза ${r.phase || ''}`, temperatureNumeric(r.windingTemperatureCelsius, 3), '°C', 'warning');
    }
    for (const fit of Object.values(d.fits || {})) {
      if (!fit || fit.error) continue;
      add(`Охлаждение ${fit.phase || ''}: R²`, temperatureNumeric(fit.rSquared, 5), '', '');
      add(`Охлаждение ${fit.phase || ''}: T при отключении`, temperatureNumeric(fit.extrapolatedTemperatureCelsius, 3), '°C', 'warning');
    }
  }
  return out;
}
function temperatureRecordFields(record, out) {
  const d = (record && record.data) || {}, p = d.protocol || {}, meta = d.metadata || {}, type = record.type;
  out.record_id = record.id;
  out.test_type = temperatureTypeLabel(type) + (d.name ? ': ' + d.name : '');
  out.object_name = p.object || d.name || meta.name || temperatureTypeLabel(type);
  out.object_address = p.location || out.object_address || '';
  out.equipment_name = p.equipment || out.equipment_name || '';
  out.instrument_name = p.instrument || meta.meter || out.instrument_name || '';
  out.engineer_name = p.operator || out.engineer_name || '';
  out.notes = [p.conditions, p.connection ? 'Схема: ' + p.connection : '', p.measurementCurrentA ? 'Измерительный ток: ' + p.measurementCurrentA + ' А' : ''].filter(Boolean).join('; ');
  out.conclusion_text = p.conclusion || out.conclusion_text || '';
  out.overall_status = 'Предварительно: требуется проверка специалистом';
  if (type === 'winding-test' || type === 'thermal-series') {
    out.method_text = 'T₂ = (R₂/R₁)·(K + T₁) − K; метод сопротивления по IEC 60034-1 п. 8.6.2.2 и ГОСТ 183-74; охлаждение — экспоненциальная аппроксимация.';
    const results = Array.isArray(d.phaseResults) ? d.phaseResults : [];
    const valid = results.filter(r => r && !r.error && Number.isFinite(Number(r.windingTemperatureCelsius)));
    if (valid.length) out.winding_average_temp_c = temperatureNumeric(valid.reduce((sum, r) => sum + Number(r.windingTemperatureCelsius), 0) / valid.length, 3);
    out.winding_summary = results.length ? results.map(r => {
      if (r.error) return `Фаза ${r.phase || ''}: ошибка — ${r.error}`;
      const unc = r.uncertainty ? `; U=${temperatureNumeric(r.uncertainty.expandedUncertaintyCelsius, 3)} °C` : '';
      const src = r.constantSource ? `; источник K: ${r.constantSource}` : '';
      return `Фаза ${r.phase || ''}: ${temperatureNumeric(r.windingTemperatureCelsius, 3)} °C${unc}${src}`;
    }).join('\n') : '';
    const fits = Object.values(d.fits || {}).filter(f => f && typeof f === 'object');
    if (fits.length) {
      out.cooling_model = [...new Set(fits.map(f => f.model || f.modelType).filter(Boolean))].join('; ');
      out.cooling_r2 = fits.map(f => `${f.phase || ''}: ${f.error ? 'ошибка' : temperatureNumeric(f.rSquared, 5)}`).join('; ');
      out.cooling_quality = fits.map(f => `${f.phase || ''}: ${f.qualityLabel || f.quality || (f.error ? 'ошибка' : '')}`).join('; ');
      out.cooling_shutdown_temp_c = fits.filter(f => f.extrapolatedTemperatureCelsius !== undefined).map(f => `${f.phase || ''}: ${temperatureNumeric(f.extrapolatedTemperatureCelsius, 3)}`).join('; ');
    }
  } else if (type === 'experiment') {
    out.method_text = 'α = (R₂ − R₁)/(R₁·(T₂ − T₁)); TCR = α·10⁶; для трёх и более точек — линейная регрессия с проверкой R² и остатков.';
    const r = d.result || {};
    if (r.error) out.tcr_result = 'Ошибка: ' + r.error;
    else if (r.coefficientPpmPerCelsius !== undefined) {
      out.tcr_result = `TCR = ${temperatureNumeric(r.coefficientPpmPerCelsius, 4)} ppm/°C; α = ${temperatureNumeric(r.alphaPerCelsius, 8)} 1/°C; Rref = ${temperatureNumeric(r.referenceResistanceOhm, 6)} Ом при ${temperatureNumeric(r.referenceTemperatureCelsius, 2)} °C`;
      out.tcr_r2 = r.rSquared !== undefined ? temperatureNumeric(r.rSquared, 6) : 'не оценивается (две точки)';
      out.tcr_uncertainty = r.coefficientStandardUncertaintyPpmPerCelsius !== undefined ? `${temperatureNumeric(r.coefficientStandardUncertaintyPpmPerCelsius, 4)} ppm/°C` : 'не определена';
      out.tcr_reference_temp_c = temperatureNumeric(meta.referenceTemperature ?? r.referenceTemperatureCelsius ?? 20, 2);
    }
  } else if (type === 'correction') {
    out.method_text = 'Линейная, полиномиальная или табличная модель R(T) относительно опорной температуры; источник TCR подтверждается по паспорту или нормативу.';
    const v = d.values || {}, calc = d.calculation || {};
    const points = Array.isArray(p.temperaturePoints) ? p.temperaturePoints : [];
    const selectedPoint = points.find(pt => pt && p.selectedTemperaturePointId && pt.id === p.selectedTemperaturePointId);
    if (selectedPoint) out.correction_point = [selectedPoint.name || selectedPoint.category || 'Точка', [selectedPoint.temperature, selectedPoint.unit].filter(Boolean).join(' ')].filter(Boolean).join(' — ');
    else if (v.T !== undefined && String(v.T).trim() !== '') out.correction_point = `T = ${temperatureNumeric(v.T, 3)} °C (${v.point || 'точка измерения'})`;
    out.correction_material = v.material || '';
    out.correction_tcr = [v.tcr, v.tcrUnit].filter(x => x !== '' && x !== undefined && x !== null).join(' ');
    out.correction_source = v.source || '';
    out.correction_status = TEMP_STATUS_LABELS[v.sourceStatus] || v.sourceStatus || '';
    if (calc.resultOhm !== undefined) out.correction_result = `R = ${temperatureNumeric(calc.resultOhm, 6)} Ом; ΔR = ${temperatureNumeric(calc.deltaResistanceOhm, 6)} Ом; ΔR/R = ${temperatureNumeric(calc.relativeChangePercent, 4)} %`;
    if (calc.uncertainty) out.correction_uncertainty = `uc = ${temperatureNumeric(calc.uncertainty.standardUncertaintyOhm, 6)} Ом; U = ${temperatureNumeric(calc.uncertainty.expandedUncertaintyOhm ?? calc.uncertainty.expandedUncertainty, 6)} Ом`;
  } else {
    out.method_text = out.method_text || '';
  }
}
function temperatureEntry(record) {
  const d = (record && record.data) || {};
  const summary = temperatureSummary(record);
  return {
    jid: 'temp:' + record.id, id: 'temperature:' + record.type,
    entryType: 'temperature', temperatureRecord: record,
    n: d.name || d.protocol?.object || d.metadata?.name || temperatureTypeLabel(record.type),
    p: d.protocol?.object || d.name || '',
    ts: record.updatedAt || record.createdAt || '',
    r: summary, outputsDetailed: temperatureOutputs(record),
    normative: temperatureNormative(record.type)
  };
}
function temperatureLibraryEntries() {
  const store = root.EATemperatureData;
  if (!store || typeof store.list !== 'function') return [];
  try { return store.list().map(temperatureEntry); } catch (e) { return []; }
}
function temperatureTemplateRows(spec, entries) {
  const records = (entries || []).map(e => e && e.temperatureRecord).filter(Boolean);
  if (spec.key === 'instruments') {
    const rows = [];
    for (const rec of records) {
      const d = rec.data || {}, p = d.protocol || {}, meta = d.metadata || {};
      const instrument = p.instrument || meta.meter || '';
      if (!String(instrument).trim()) continue;
      rows.push({calibration_due_date: '', instrument_accuracy: '', instrument_name: instrument, instrument_range: '', instrument_serial: ''});
    }
    return rows;
  }
  if (spec.key === 'phases') {
    const rows = [];
    for (const rec of records) {
      if (rec.type !== 'winding-test' && rec.type !== 'thermal-series') continue;
      const d = rec.data || {}, phases = Array.isArray(d.phaseData) ? d.phaseData : [], results = Array.isArray(d.phaseResults) ? d.phaseResults : [];
      for (const p of phases) {
        if (!p || typeof p !== 'object') continue;
        if ([p.coldResistance, p.coldTemperature, p.materialConstantCelsius, p.hotResistance, p.material].every(v => String(v ?? '').trim() === '')) continue;
        const res = results.find(r => r && r.phase === p.phase);
        const coldOhm = temperatureResistanceToOhm(p.coldResistance, p.coldResistanceUnit || 'Ом');
        const hotOhm = temperatureResistanceToOhm(p.hotResistance, p.hotResistanceUnit || 'Ом');
        const coldC = temperatureToCelsius(p.coldTemperature, p.coldTemperatureUnit || '°C');
        rows.push({
          phase_code: p.phase || p.windingId || '',
          phase_material: p.material || p.materialChoice || '',
          r_cold_ohm: coldOhm === null ? '' : temperatureNumeric(coldOhm, 6),
          t_cold_c: coldC === null ? '' : temperatureNumeric(coldC, 3),
          material_k_c: temperatureNumeric(p.materialConstantCelsius, 3),
          r_hot_ohm: hotOhm === null ? '' : temperatureNumeric(hotOhm, 6),
          t_hot_c: res && !res.error ? temperatureNumeric(res.windingTemperatureCelsius, 3) : '',
          temp_uncertainty_c: res && res.uncertainty ? temperatureNumeric(res.uncertainty.expandedUncertaintyCelsius ?? res.uncertainty.standardUncertaintyCelsius, 4) : '',
          phase_measured_at: p.measuredAt || '',
          phase_note: res && res.error ? res.error : (p.constantSource || '')
        });
      }
    }
    return rows;
  }
  if (spec.key === 'cooling') {
    const rows = [];
    for (const rec of records) {
      if (rec.type !== 'winding-test' && rec.type !== 'thermal-series') continue;
      const points = Array.isArray(rec.data?.coolingPoints) ? rec.data.coolingPoints : [];
      for (const p of points) {
        if (!p || [p.timeSeconds, p.resistance, p.temperature].every(v => String(v ?? '').trim() === '')) continue;
        rows.push({
          cooling_phase: p.phase || '', cooling_time_s: p.timeSeconds || '',
          cooling_temperature_c: p.temperature || '', cooling_resistance_ohm: p.resistance || '',
          cooling_note: p.comment || ''
        });
      }
    }
    return rows;
  }
  if (spec.key === 'temperature_points') {
    const rows = [];
    for (const rec of records) {
      const d = rec.data || {}, protocol = d.protocol || {};
      const points = Array.isArray(protocol.temperaturePoints) ? protocol.temperaturePoints : [];
      const selectedId = protocol.selectedTemperaturePointId || '';
      for (const point of points) {
        if (!point || [point.name, point.temperature, point.location, point.uncertainty, point.comment].every(v => String(v ?? '').trim() === '')) continue;
        const tc = temperatureToCelsius(point.temperature, point.unit || '°C');
        rows.push({
          temp_point_no: String(rows.length + 1),
          temp_point_category: point.category || '',
          temp_point_name: point.name || '',
          temp_point_temperature_c: tc === null ? '' : temperatureNumeric(tc, 3),
          temp_point_location: point.location || '',
          temp_point_method: point.method || '',
          temp_point_measured_at: point.measuredAt || '',
          temp_point_instrument: point.instrument || '',
          temp_point_uncertainty_c: point.uncertainty || '',
          temp_point_comment: point.comment || '',
          temp_point_selected: selectedId && point.id === selectedId ? 'да' : ''
        });
      }
    }
    return rows;
  }
  if (spec.key === 'tcr_points') {
    const rows = [];
    for (const rec of records) {
      if (rec.type !== 'experiment') continue;
      const points = Array.isArray(rec.data?.points) ? rec.data.points : [];
      points.forEach((p, index) => {
        if (!p || [p.temperature, p.resistance].every(v => String(v ?? '').trim() === '')) return;
        const tc = temperatureToCelsius(p.temperature, p.temperatureUnit || '°C');
        const ro = temperatureResistanceToOhm(p.resistance, p.resistanceUnit || 'Ом');
        rows.push({
          tcr_point_no: String(rows.length + 1),
          tcr_temperature_c: tc === null ? '' : temperatureNumeric(tc, 3),
          tcr_resistance_ohm: ro === null ? '' : temperatureNumeric(ro, 6),
          tcr_excluded: p.excluded ? 'да' : '',
          tcr_comment: p.exclusionReason || p.comment || ''
        });
      });
    }
    return rows;
  }
  return [];
}
function recordFields(entries, profile){
  const out = {};
  if (!entries || !entries.length) return out;
  const e = entries[0];
  const uniq = arr => { const seen = new Set(), res = []; for (const v of arr) { const s = String(v ?? '').trim(); if (s && !seen.has(s)) { seen.add(s); res.push(s); } } return res; };
  const names = uniq(entries.map(x => x.n));
  const projects = uniq(entries.map(x => x.p));
  out.app_version = (root.APP_CONFIG && root.APP_CONFIG.version) || '';
  out.measurement_date = recordDate(e);
  out.report_date = recordDate(e);
  out.document_date = recordDate(e);
  out.record_id = entries.map(x => x.entryType === 'temperature' && x.temperatureRecord ? x.temperatureRecord.id : x.jid || '').filter(Boolean).join(', ');
  const namesText = names.join('; ');
  out.protocol_custom_title = namesText;
  out.calculator_or_method_name = namesText;
  out.test_type = namesText;
  out.basis_text = namesText;
  out.method_text = namesText;
  // Без проекта объект всё равно заполняем названием расчёта, чтобы данные из журнала не терялись.
  out.object_name = projects.length ? projects.join('; ') : namesText;
  const prof = profile || {};
  if (!out.customer_name && prof.default_customer_name) out.customer_name = prof.default_customer_name;
  if (!out.customer_inn && prof.default_customer_inn) out.customer_inn = prof.default_customer_inn;
  if (!out.contractor_name) out.contractor_name = prof.contractor_name || prof.lab_name || '';
  const eqs = equipmentCards();
  const eqFound = entries.map(x => x.eq ? eqs.find(card => card.id === x.eq) : null).filter(Boolean);
  if (eqFound.length) {
    out.equipment_name = uniq(eqFound.map(card => [card.name, card.model].filter(Boolean).join(' '))).join('; ');
    out.inventory_number = uniq(eqFound.map(card => card.tag)).join(', ');
    out.equipment_id = uniq(eqFound.map(card => card.id)).join(', ');
  } else {
    const ids = uniq(entries.map(x => x.eq));
    if (ids.length) out.equipment_id = ids.join(', ');
  }
  const norms = entries.map(x => x.normative).filter(Boolean);
  const profiles = uniq(norms.map(n => n.profile));
  if (profiles.length) out.normative_profile = profiles.join('; ');
  {
    const basis = [];
    for (const n of norms) {
      if (n.revision) basis.push(n.revision);
      if (Array.isArray(n.requirements) && n.requirements.length) basis.push('Проверки: ' + n.requirements.join('; '));
    }
    const uniqueBasis = uniq(basis);
    if (uniqueBasis.length) out.normative_basis = uniqueBasis.join('. ');
    const memoBasis = uniq(norms.map(n => [n.profile, n.revision].filter(Boolean).join('. ')));
    if (memoBasis.length) out.memo_normative = memoBasis.join('; ');
  }
  if (entries.length === 1) {
    const summary = resultSummaryText(e);
    if (summary) {
      out.result_summary = summary;
      out.memo_results = resultSummaryText(e, true);
    }
    out.memo_body = e.n ? `В связи с выполненным расчётом «${e.n}» прошу согласовать использование его результатов в работе.` : '';
  } else {
    const fullBlocks = [], memoBlocks = [];
    let n = 0;
    entries.forEach((entry, idx) => {
      const full = resultSummaryText(entry);
      if (!full) return;
      n += 1;
      const title = entry.n || ('Запись ' + (idx + 1));
      fullBlocks.push(`${n}. ${title}\n${full}`);
      const brief = resultSummaryText(entry, true);
      if (brief) memoBlocks.push(`${n}. ${title}\n${brief}`);
    });
    if (fullBlocks.length) out.result_summary = fullBlocks.join('\n\n');
    if (memoBlocks.length) out.memo_results = memoBlocks.join('\n\n');
    const quoted = names.map(name => `«${name}»`).join(', ');
    out.memo_body = names.length
      ? `В связи с выполненными расчётами ${quoted}${entries.length > names.length ? ` (${entries.length} записей)` : ''} прошу согласовать использование их результатов в работе.`
      : '';
  }
  const outs = entries.flatMap(entry => entryOutputs(entry));
  const hasWarn = outs.some(o => o.status === 'warning');
  out.overall_status = hasWarn ? 'Требует проверки' : ((e.normative && e.normative.classLabel) || (entries.some(x => x.r) ? 'Расчёт выполнен' : ''));
  if (e.entryType === 'temperature' && e.temperatureRecord) temperatureRecordFields(e.temperatureRecord, out);
  return out;
}
function catalogOutputItems(entry){
  const groups = entry && Array.isArray(entry.catalog) ? entry.catalog : [];
  const out = [];
  for (const group of groups) {
    if (!group || !Array.isArray(group.rows)) continue;
    const cols = Array.isArray(group.columns) ? group.columns : [];
    for (const row of group.rows) {
      if (!Array.isArray(row) || !row.length) continue;
      const text = row.map((value, i) => cols[i] ? `${cols[i]}: ${value}` : String(value)).join('; ');
      if (text) out.push({label: 'Каталог · ' + (group.title || 'данные каталога'), value: text, unit: '', status: ''});
    }
  }
  return out;
}
function resultSummaryText(entry, grouped){
  if (!entry) return '';
  const outs = (Array.isArray(entry.outputsDetailed) ? entry.outputsDetailed : []).concat(catalogOutputItems(entry));
  const lineFor = o => {
    if (!o) return '';
    const label = o.label || 'Результат';
    const value = o.value != null ? String(o.value) : '';
    const unit = o.unit ? ' ' + o.unit : '';
    const warn = o.status === 'warning' ? ' [проверить]' : '';
    return `${label}: ${value}${unit}${warn}`.trim();
  };
  const items = outs.map(o => ({o, line: lineFor(o)})).filter(x => x.line);
  if (!items.length) {
    const legacy = entry.r ? String(entry.r).split(/\r?\n/).map(s => s.trim()).filter(Boolean) : [];
    if (!legacy.length) return '';
    return (grouped ? '' : '   ') + legacy.join('\n');
  }
  if (!grouped) {
    const lines = items.map(x => x.line);
    return '   ' + lines.join('\n');
  }
  const groups = [];
  let current = [], kind = '';
  for (const {o, line} of items) {
    const label = String(o.label || '');
    const isSummary = /^итог\s+расч[её]та$/i.test(label.trim());
    const isNote = o.status === 'warning' || /^(пояснение|примечание|проверка)/i.test(label.trim()) || String(o.value || '').length > 120;
    if (isSummary) {
      if (current.length) { groups.push(current); current = []; }
      groups.push([line]);
      kind = '';
      continue;
    }
    const nextKind = isNote ? 'note' : 'fields';
    if (current.length && nextKind !== kind) { groups.push(current); current = []; }
    current.push(line);
    kind = nextKind;
  }
  if (current.length) groups.push(current);
  return groups.map(group => group.join('\n')).join('\n\n');
}
function entryOutputs(entry){
  if (!entry) return [];
  let base = [];
  if (Array.isArray(entry.outputsDetailed) && entry.outputsDetailed.length) {
    base = entry.outputsDetailed.map(o => ({label: o.label || '', value: o.value != null ? o.value : '', unit: o.unit || '', status: o.status || ''}));
  } else if (Array.isArray(entry.outputs) && entry.outputs.length) {
    base = entry.outputs.map(line => {
      const s = String(line || '');
      const i = s.indexOf(':');
      if (i > 0) return {label: s.slice(0, i).trim(), value: s.slice(i + 1).trim(), unit: '', status: ''};
      return {label: 'Результат', value: s, unit: '', status: ''};
    });
  } else if (entry.r) {
    base = String(entry.r).split(';').map(x => x.trim()).filter(Boolean).map(x => {
      const i = x.indexOf(':');
      return i > 0 ? {label: x.slice(0, i).trim(), value: x.slice(i + 1).trim(), unit: '', status: ''} : {label: 'Результат', value: x, unit: '', status: ''};
    });
  }
  return base.concat(catalogOutputItems(entry));
}
function isCalculationTable(spec){
  const c = spec.columns || [];
  return spec.key === 'results' && (c.includes('measured_value') || c.includes('result_value'));
}
function autoRowsFor(tpl, spec, entries){
  const cols = spec.columns || [];
  if (tpl && tpl.id === 'temperaturnye_ispytaniya') return temperatureTemplateRows(spec, entries);
  if (spec.key === 'results' && isCalculationTable(spec) && entries && entries.length) {
    const rows = [];
    for (const e of entries) {
      const outs = entryOutputs(e);
      for (const o of outs) {
        const row = {};
        if (cols.includes('row_num')) row.row_num = String(rows.length + 1);
        if (cols.includes('result_param')) { row.result_param = o.label; row.result_value = o.value; row.result_unit = o.unit; row.result_note = o.status === 'warning' ? 'требует проверки' : ''; }
        else {
          if (cols.includes('point_or_tag')) row.point_or_tag = e.p || e.eq || e.n || '';
          if (cols.includes('parameter_name')) row.parameter_name = o.label;
          if (cols.includes('unit')) row.unit = o.unit;
          if (cols.includes('measured_value')) row.measured_value = o.value;
          if (cols.includes('normal_limit') || cols.includes('normative_limit')) row.normative_limit = '';
          if (cols.includes('deviation_or_error')) row.deviation_or_error = o.status === 'warning' ? 'требует проверки' : '';
          if (cols.includes('row_status')) row.row_status = o.status === 'warning' ? 'Требует проверки' : '';
        }
        rows.push(row);
      }
    }
    if (rows.length) return rows;
  }
  if (entries && entries.length) {
    return entries.map((e, i) => {
      const row = {};
      for (const c of cols) {
        if (c === 'row_num' || c === 'bond_num' || c === 'ins_num' || c === 'work_num' || c === 'mat_num') row[c] = String(i + 1);
        else if (/^(circuit_name|unit_or_circuit|point_or_tag|unit_name)$/.test(c)) row[c] = e.n || e.p || '';
        else row[c] = '';
      }
      return row;
    });
  }
  return [];
}
function suggestTemplate(entries){
  const id = entries && entries.length ? String(entries[0].id || '') : '';
  if (/^temperature:/.test(id)) return 'temperaturnye_ispytaniya';
  if (/insul|insnorm|izol/i.test(id)) return 'izolyatsiya';
  if (/loop/i.test(id)) return 'petlya_faza_nul';
  if (/uzo|rcd/i.test(id)) return 'uzo_avdt';
  if (/earth|ground/i.test(id)) return 'zazemlenie_metallsvyaz';
  if (/lightning/i.test(id)) return 'molniezashchita';
  if (/trafo/i.test(id)) return 'silovoy_transformator';
  if (/mcb|mccb|selectivity|breaker/i.test(id)) return 'progruzka_avtomatov';
  if (/motor/i.test(id)) return 'elektromekhanika';
  if (/rtd|kty|tc$|pcal|4-20|signal|plc_sensor/i.test(id)) return 'kalibrovka_kipia';
  return 'universalny_protokol';
}
function closeModal(node){ if (node && node.open) { try { node.close(); } catch (e) { node.removeAttribute('open'); } } }
function ensureStyle(){
  if (root.document && root.document.getElementById('protocolUiStyle')) return;
  const st = root.document.createElement('style');
  st.id = 'protocolUiStyle';
  st.textContent = '.proto-dialog{width:min(1180px,97vw);height:min(92vh,940px);max-height:94vh;padding:0;border:1px solid var(--bd);border-radius:15px;background:var(--bg);color:var(--tx);box-shadow:0 24px 90px #0006;overflow:hidden;box-sizing:border-box}'
   + '.proto-dialog::backdrop{background:#101827bb;backdrop-filter:blur(3px)}'
   + '.proto-shell{display:grid;grid-template-rows:auto auto minmax(0,1fr) auto;height:100%;min-height:0;background:var(--bg)}'
   + '.proto-shell.no-toolbar{grid-template-rows:auto minmax(0,1fr) auto}'
   + '.proto-head{display:flex;align-items:center;gap:10px;padding:10px 16px;border-bottom:1px solid var(--bd);background:var(--sf)}'
   + '.proto-head h2{margin:0;font-size:18px;flex:1 1 auto}'
   + '.proto-body{overflow:auto;padding:12px 16px 20px;min-height:0}'
   + '.proto-toolbar{display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:9px 16px;border-bottom:1px solid var(--bd);background:var(--sf)}'
   + '.proto-toolbar select,.proto-toolbar button,.proto-body button,.proto-body input,.proto-body select,.proto-body textarea{font:inherit;font-size:12.5px}'
   + '.proto-toolbar select{flex:1 1 320px;min-width:180px;padding:7px 9px;border:1px solid var(--bd);border-radius:8px;background:var(--bg);color:var(--tx)}'
   + '.proto-toolbar button,.proto-body button{padding:7px 10px;border:1px solid var(--bd);border-radius:8px;background:var(--bg);color:var(--tx);cursor:pointer}'
   + '.proto-toolbar button.p,.proto-body button.p{background:var(--ac);border-color:var(--ac);color:#fff}'
   + '.proto-section{margin:12px 0;border:1px solid var(--bd);border-radius:10px;background:var(--sf);overflow:hidden}'
   + '.proto-section>summary{cursor:pointer;padding:8px 10px;font-weight:600;font-size:13px;background:var(--sf)}'
   + '.proto-section-body{padding:8px 10px 10px;border-top:1px solid var(--bd)}'
   + '.proto-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:8px}'
   + '.proto-field{display:grid;gap:3px;font-size:11.5px;color:var(--mu);min-width:0}'
   + '.proto-field input,.proto-field textarea{width:100%;padding:6px 8px;border:1px solid var(--bd);border-radius:7px;background:var(--bg);color:var(--tx);font-size:12.5px;box-sizing:border-box}'
   + '.proto-field textarea{min-height:60px;resize:vertical}'
   + '.proto-field.wide{grid-column:1/-1}'
   + '.proto-note{font-size:12px;color:var(--mu);margin:6px 0;line-height:1.45}'
   + '.proto-warn{border:1px solid var(--wn);border-radius:8px;padding:7px 10px;margin:8px 0;font-size:12px;color:var(--tx);background:color-mix(in srgb,var(--wn) 8%,var(--sf))}'
   + '.proto-ok{border:1px solid var(--ok);border-radius:8px;padding:7px 10px;margin:8px 0;font-size:12px;background:color-mix(in srgb,var(--ok) 8%,var(--sf))}'
   + '.proto-table-wrap{overflow:auto;border:1px solid var(--bd);border-radius:9px;margin:7px 0;background:var(--bg)}'
   + '.proto-table{border-collapse:collapse;width:100%;min-width:720px;font-size:11.5px}'
   + '.proto-table th,.proto-table td{border:1px solid var(--bd);padding:4px 5px;vertical-align:top;text-align:left}'
   + '.proto-table th{background:var(--sf);color:var(--mu);font-weight:600;white-space:normal}'
   + '.proto-table input{width:100%;min-width:60px;box-sizing:border-box;padding:4px 5px;border:1px solid var(--bd);border-radius:5px;background:var(--sf);color:var(--tx)}'
   + '.proto-table td.act{width:30px;text-align:center}'
   + '.proto-actions{display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:9px 16px;border-top:1px solid var(--bd);background:var(--sf)}'
   + '.proto-actions .sp{flex:1 1 auto}'
   + '.pv-print-opts{display:inline-flex;gap:10px;align-items:center;flex-wrap:wrap}'
   + '.pv-print-opts label{display:inline-flex;align-items:center;gap:4px;font-size:12px;white-space:nowrap;color:var(--tx)}'
   + '.pv-print-opts input[type=checkbox]{width:auto;margin:0}'
   + '.proto-chip{display:inline-block;padding:1px 7px;border-radius:20px;border:1px solid var(--bd);font-size:10.5px;color:var(--mu);margin-left:5px}'
   + '.proto-chip.auto{color:var(--ac);border-color:var(--ac)}.proto-chip.manual{color:var(--wn);border-color:var(--wn)}'
   + '.proto-shell,.proto-head,.proto-toolbar,.proto-body,.proto-actions{min-width:0;max-width:100%}'
   + '@media(max-width:700px){'
   + '.proto-dialog{width:100vw;max-width:100vw;height:100dvh;max-height:100dvh;border-radius:0;border:0;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px);overflow-x:hidden}'
   + '.proto-shell{overflow:hidden}'
   + '.proto-head{padding:8px 10px;gap:6px}'
   + '.proto-head h2{font-size:16px;line-height:1.2;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'
   + '.proto-head .wiki-help{flex:0 0 20px;margin:0}'
   + '.proto-toolbar{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:6px;padding:8px 10px}'
   + '.proto-toolbar select{grid-column:1/-1;width:100%;min-width:0;flex:none;font-size:14px;box-sizing:border-box}'
   + '.proto-toolbar button{padding:7px 8px;font-size:11.5px;white-space:normal;min-width:0}'
   + '.proto-body{padding:10px;overflow-x:hidden}'
   + '.proto-grid{grid-template-columns:minmax(0,1fr)}'
   + '.proto-actions{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:6px;padding:8px 10px}'
   + '.proto-actions .sp{grid-column:1/-1;min-width:0;width:100%;font-size:11px;line-height:1.35}'
   + '.proto-actions button{width:100%;min-width:0;padding:9px 8px;font-size:12px;text-align:center;white-space:normal}'
   + '.pv-print-opts{grid-column:1/-1;display:flex;flex-direction:column;align-items:flex-start;gap:5px}'
   + '.pv-print-opts label{white-space:normal}'
   + '}';
  root.document.head.appendChild(st);
}
function ensureDialog(){
  if (dlg) return dlg;
  ensureStyle();
  dlg = root.document.createElement('dialog');
  dlg.id = 'protocolDialog';
  dlg.className = 'proto-dialog';
  dlg.innerHTML = '<div class="proto-shell"><div class="proto-head"><h2 id="protoTitle">Протокол по шаблону</h2><button type="button" data-proto-close aria-label="Закрыть">✕</button></div>'
    + '<div class="proto-toolbar"><select id="protoTemplate" aria-label="Шаблон"></select><button type="button" id="protoProfiles">Реквизиты профилей…</button><button type="button" id="protoExportTpl" title="Выгрузить выбранный шаблон в DOCX">Экспорт шаблона</button><button type="button" id="protoZipTpl" title="Выгрузить шаблон в ZIP с манифестом">ZIP</button><button type="button" id="protoImportTpl">Импорт шаблона</button><input type="file" id="protoImportFile" accept=".docx,.zip" hidden></div>'
    + '<div class="proto-body" id="protoBody"></div>'
    + '<div class="proto-actions"><button type="button" id="protoBack">← Назад</button><span class="sp" id="protoStatus"></span><button type="button" id="protoPreview">Предпросмотр / Печать / PDF</button><button type="button" id="protoEditView">Просмотр и редактирование</button><button type="button" id="protoDocx" class="p">Сформировать DOCX</button><button type="button" data-proto-close>Закрыть</button></div></div>';
  root.document.body.appendChild(dlg);
  dlg.addEventListener('click', e => { if (e.target === dlg || (e.target.closest && e.target.closest('[data-proto-close]'))) closeModal(dlg); });
  dlg.querySelector('#protoProfiles').addEventListener('click', openProfiles);
  dlg.querySelector('#protoBack').addEventListener('click', () => {
    closeModal(dlg);
    if (context && context.libraryOpts) openLibrary(context.libraryOpts);
  });
  dlg.querySelector('#protoTemplate').addEventListener('change', () => { context.tables = {}; context.fields = {}; context.loadedTemplateId = null; context.pressureUnit = 'kPa'; renderProtocolForm(); });
  dlg.querySelector('#protoDocx').addEventListener('click', generateDocx);
  dlg.querySelector('#protoPreview').addEventListener('click', openPreviewForCurrent);
  dlg.querySelector('#protoEditView').addEventListener('click', openEditForCurrent);
  dlg.querySelector('#protoExportTpl').addEventListener('click', () => {
    const id = dlg.querySelector('#protoTemplate').value;
    const bytes = C() ? C().exportDocx(id) : D().templateBytes(id);
    if (!bytes) return;
    const status = dlg.querySelector('#protoStatus');
    saveProtocolFile(id + '.docx', bytes, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document')
      .then(saved => { if (status) status.textContent = savedFileText(saved, 'Шаблон DOCX'); })
      .catch(err => { if (status) status.textContent = 'Не удалось сохранить шаблон: ' + (err && err.message || err); });
  });
  dlg.querySelector('#protoZipTpl').addEventListener('click', () => {
    const id = dlg.querySelector('#protoTemplate').value;
    let bytes = C() ? C().exportZip(id) : null;
    if (!bytes) {
      try {
        const f = root.fflate || (typeof require === 'function' ? require('./fflate-vendor.js') : null);
        const meta = findTemplate(id);
        const docx = D().templateBytes(id);
        if (f && meta && docx) bytes = f.zipSync({'template.docx': docx, 'manifest.json': f.strToU8(JSON.stringify({schema: 'electroassist.protocol-template', schemaVersion: 1, template: meta, fields: T().fields || {}}, null, 2))}, {level: 6});
      } catch (e) { bytes = null; }
    }
    if (!bytes) { alert('Не удалось сформировать ZIP шаблона.'); return; }
    const status = dlg.querySelector('#protoStatus');
    saveProtocolFile(id + '-template.zip', bytes, 'application/zip')
      .then(saved => { if (status) status.textContent = savedFileText(saved, 'Шаблон ZIP'); })
      .catch(err => { if (status) status.textContent = 'Не удалось сохранить ZIP: ' + (err && err.message || err); });
  });
  dlg.querySelector('#protoImportTpl').addEventListener('click', () => dlg.querySelector('#protoImportFile').click());
  dlg.querySelector('#protoImportFile').addEventListener('change', async e => {
    const file = e.target.files && e.target.files[0]; if (!file) return;
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const meta = C().importFile(file.name, bytes);
      refreshTemplateSelect(meta.id);
      renderProtocolForm();
      const st = dlg.querySelector('#protoStatus');
      if (st) st.innerHTML = `<span class="proto-ok">Шаблон импортирован: ${esc(meta.title)}. Проверьте соответствие полей; предупреждения ГОСТ носят рекомендательный характер.</span>`;
    } catch (err) { alert('Не удалось импортировать шаблон: ' + (err.message || err)); }
    e.target.value = '';
  });
  return dlg;
}
let context = {entries: [], templateId: '', tables: {}, fields: {}};
function fieldGroupLabel(g){
  return g === 'profile' ? 'Реквизиты организации и подписанты (из профиля, можно изменить)'
    : g === 'record' ? 'Данные из расчёта / журнала (автоматически, можно изменить)'
    : g === 'image' ? 'Изображения (из профиля)'
    : g === 'manual' ? 'Ручной ввод' : 'Поля документа';
}
function fieldInput(name, label, value, wide){
  if (name === 'pressure') {
    const unit = (context && context.pressureUnit) || 'kPa';
    const cleanLabel = String(label || 'Атмосферное давление').replace(/,\s*кПа\s*$/i, '');
    return `<label class="proto-field wide"><span>${esc(cleanLabel)}</span><div style="display:flex;gap:6px;align-items:center"><input type="text" data-proto-field="pressure" value="${esc(value || '')}" style="flex:1 1 auto;min-width:0"><select data-proto-pressure-unit aria-label="Единица давления" style="flex:0 0 auto;width:auto">${PRESSURE_UNITS.map(u => `<option value="${esc(u.id)}"${u.id === unit ? ' selected' : ''}>${esc(u.label)}</option>`).join('')}</select></div><span class="proto-note">В документ значение пересчитывается в кПа.</span></label>`;
  }
  const long = /text|notes|summary|basis|recommend|attachments|defect|condition|title|address|body|memo_(?!from_)/i.test(name) || String(value || '').length > 80;
  const placeholder = name === 'memo_from_position' ? 'Если пусто — как «Должность исполнителя»'
    : name === 'memo_from_name' ? 'Если пусто — как «ФИО исполнителя»' : '';
  if (long) return `<label class="proto-field wide"><span>${esc(label)}</span><textarea data-proto-field="${esc(name)}">${esc(value || '')}</textarea></label>`;
  return `<label class="proto-field${wide ? ' wide' : ''}"><span>${esc(label)}</span><input type="text" data-proto-field="${esc(name)}" value="${esc(value || '')}"${placeholder ? ` placeholder="${esc(placeholder)}"` : ''}></label>`;
}
function renderTableSection(tpl, tableStates){
  const m = T();
  const specs = tpl.tables || [];
  if (!specs.length) return '';
  let html = '';
  const TABLE_LABELS = {phases:'Фазы обмотки', cooling:'Охлаждение после отключения', temperature_points:'Температурные точки объекта', tcr_points:'Точки эксперимента TCR'};
  for (const spec of specs) {
    const state = tableStates[spec.key] || (tableStates[spec.key] = []);
    renumberTableRows(spec, state);
    const cols = orderedTableColumns(spec.columns || []);
    const isInstr = spec.key === 'instruments';
    const tempAuto = tpl.id === 'temperaturnye_ispytaniya' && Object.prototype.hasOwnProperty.call(TABLE_LABELS, spec.key);
    let head = cols.map(c => `<th>${esc(fieldDef(c).label || c)}</th>`).join('');
    let rows = state.map((row, ri) => '<tr>' + cols.map(c => `<td>${isTableNumCol(c) ? `<input data-proto-cell="${esc(c)}" value="${esc(String(ri + 1))}" readonly>` : `<input data-proto-cell="${esc(c)}" value="${esc(row[c] != null ? row[c] : '')}">`}</td>`).join('') + `<td class="act"><button type="button" data-proto-delrow="${esc(spec.key)}" data-row="${ri}" title="Удалить строку">×</button></td></tr>`).join('');
    html += `<details class="proto-section" open><summary>${esc(isInstr ? 'Средства измерений' : (TABLE_LABELS[spec.key] || 'Таблица: ' + spec.key))} <span class="proto-chip ${tempAuto ? 'auto' : 'manual'}">${tempAuto ? 'из температурной записи' : 'вручную'}</span></summary><div class="proto-section-body">`
      + `<div class="proto-table-wrap"><table class="proto-table"><thead><tr>${head}<th></th></tr></thead><tbody>${rows || `<tr><td colspan="${cols.length + 1}" class="proto-note">Нет строк — добавьте строку вручную.</td></tr>`}</tbody></table></div>`
      + `<button type="button" data-proto-addrow="${esc(spec.key)}">+ Добавить строку</button>`
      + (isInstr ? ' <span class="proto-note">Заполните приборы вручную; строки можно добавить или удалить.</span>' : (tempAuto ? ' <span class="proto-note">Строки подставлены из выбранных температурных записей; проверьте и при необходимости отредактируйте.</span>' : (isCalculationTable(spec) ? ' <span class="proto-note">Строки и значения из выбранных записей подставлены в колонки, допускающие расчётное значение; проверьте и при необходимости отредактируйте.</span>' : ' <span class="proto-note">Измеряемые значения вводятся вручную; расчётные данные не подставляются в эти колонки автоматически.</span>')))
      + '</div></details>';
  }
  return html;
}
const UNIVERSAL_IDS = ['universalny_protokol', 'universalny_tehotchet', 'universalnaya_zapiska'];
function refreshTemplateSelect(selectedId){
  const sel = dlg && dlg.querySelector('#protoTemplate'); if (!sel) return;
  let list = allTemplates();
  if (context.universalOnly) list = list.filter(t => UNIVERSAL_IDS.includes(t.id));
  sel.innerHTML = list.map(t => `<option value="${esc(t.id)}">${esc(t.title)}${t.custom ? ' (пользовательский)' : t.kind === 'report' ? ' (отчёт)' : t.kind === 'memo' ? ' (записка)' : ''}</option>`).join('');
  if (selectedId) sel.value = selectedId;
  if (!sel.value && list.length) sel.value = list[0].id;
}
function ensurePreviewDialog(){
  if (pvdlg) return pvdlg;
  ensureStyle();
  pvdlg = root.document.createElement('dialog');
  pvdlg.id = 'protoPreviewDialog'; pvdlg.className = 'proto-dialog';
  pvdlg.innerHTML = '<div class="proto-shell no-toolbar"><div class="proto-head"><h2>Предпросмотр документа</h2><button type="button" data-pvclose aria-label="Закрыть">✕</button></div>'
    + '<div class="proto-body" id="pvBody" style="background:#e5e7eb"></div>'
    + '<div class="proto-actions"><span class="pv-print-opts"><label><input type="checkbox" id="pvPageNumbers"> Номера страниц</label><label><input type="checkbox" id="pvDocNumber"> Номер документа</label><label title="Снятый флажок — штамп только на последней странице в блоке подписи"><input type="checkbox" id="pvStampAllPages"> Штамп на всех страницах</label></span><span class="sp" id="pvNote"></span><button type="button" id="pvPng">Сохранить PNG</button><button type="button" id="pvPrint" class="p">Печать / сохранить PDF</button><button type="button" data-pvclose>Закрыть</button></div></div>';
  root.document.body.appendChild(pvdlg);
  pvdlg.addEventListener('click', e => { if (e.target === pvdlg || (e.target.closest && e.target.closest('[data-pvclose]'))) closeModal(pvdlg); });
  pvdlg.addEventListener('close', () => { if (!(edlg && edlg.open)) root.document.body.classList.remove('proto-preview-open'); });
  const prefs0 = loadPreviewPrefs();
  const cbPage = pvdlg.querySelector('#pvPageNumbers'), cbDoc = pvdlg.querySelector('#pvDocNumber'), cbStamp = pvdlg.querySelector('#pvStampAllPages');
  if (cbPage) cbPage.checked = prefs0.pageNumbers !== false;
  if (cbDoc) cbDoc.checked = prefs0.docNumber !== false;
  if (cbStamp) cbStamp.checked = prefs0.stampAllPages !== false;
  const onPrefsChange = () => {
    const prefs = {pageNumbers: !!(cbPage && cbPage.checked), docNumber: !!(cbDoc && cbDoc.checked), stampAllPages: !!(cbStamp && cbStamp.checked)};
    savePreviewPrefs(prefs);
    if (!previewState) return;
    const stampChanged = (previewState.prefs.stampAllPages !== prefs.stampAllPages);
    previewState.prefs = prefs;
    if (stampChanged && previewState.previewHtml) renderPreviewDocument(previewState);
    else updatePreviewFooters(previewState, prefs);
  };
  if (cbPage) cbPage.addEventListener('change', onPrefsChange);
  if (cbDoc) cbDoc.addEventListener('change', onPrefsChange);
  if (cbStamp) cbStamp.addEventListener('change', onPrefsChange);
  const pvPngBtn = pvdlg.querySelector('#pvPng'), pvPrintBtn = pvdlg.querySelector('#pvPrint');
  if (ANDROID_APP()) {
    if (pvPrintBtn) pvPrintBtn.hidden = true;
    if (pvPngBtn) pvPngBtn.classList.add('p');
  }
  pvPngBtn.addEventListener('click', savePreviewPng);
  pvPrintBtn.addEventListener('click', () => {
    if (root.document.getElementById('protoPrintPageStyle')) {
      // стиль уже задан под ориентацию шаблона
    }
    try { root.print(); } catch (e) { alert('Печать недоступна в этом окружении: ' + (e.message || e)); }
  });
  return pvdlg;
}
let previewState = null;
const chartPngCache = new Map();
function loadPreviewPrefs(){
  try {
    const raw = JSON.parse(root.localStorage.getItem('ea.protocolPrintPrefs.v1') || 'null') || {};
    return {pageNumbers: raw.pageNumbers !== false, docNumber: raw.docNumber !== false, stampAllPages: raw.stampAllPages !== false};
  } catch (e) { return {pageNumbers: true, docNumber: true, stampAllPages: true}; }
}
function savePreviewPrefs(prefs){
  try { root.localStorage.setItem('ea.protocolPrintPrefs.v1', JSON.stringify({pageNumbers: prefs.pageNumbers !== false, docNumber: prefs.docNumber !== false, stampAllPages: prefs.stampAllPages !== false})); } catch (e) {}
}
function svgElementToPng(svgEl){
  return new Promise((resolve, reject) => {
    const doc = root.document;
    const vb = (svgEl.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number);
    const rect = svgEl.getBoundingClientRect();
    const w = vb.length === 4 && vb[2] > 0 ? vb[2] : (Number(svgEl.getAttribute('width')) || rect.width || 600);
    const h = vb.length === 4 && vb[3] > 0 ? vb[3] : (Number(svgEl.getAttribute('height')) || rect.height || 360);
    const clone = svgEl.cloneNode(true);
    const origEls = [svgEl, ...svgEl.querySelectorAll('*')];
    const cloneEls = [clone, ...clone.querySelectorAll('*')];
    const props = ['fill','stroke','stroke-width','stroke-dasharray','stroke-linecap','stroke-linejoin','fill-opacity','stroke-opacity','opacity','font-family','font-size','font-weight','font-style','text-anchor','dominant-baseline'];
    for (let i = 0; i < origEls.length && i < cloneEls.length; i++) {
      const cs = root.getComputedStyle(origEls[i]);
      const c = cloneEls[i];
      for (const p of props) {
        const v = cs.getPropertyValue(p);
        if (v) c.style.setProperty(p, v);
      }
    }
    clone.setAttribute('xmlns', 'http' + '://www.w3.org/2000/svg');
    clone.setAttribute('width', String(w));
    clone.setAttribute('height', String(h));
    if (!clone.getAttribute('viewBox')) clone.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
    clone.style.setProperty('color', '#1b1f24');
    clone.style.setProperty('background', '#ffffff');
    const xml = new root.XMLSerializer().serializeToString(clone);
    const url = root.URL.createObjectURL(new root.Blob([xml], {type: 'image/svg+xml;charset=utf-8'}));
    const img = new root.Image();
    img.onload = () => {
      try {
        const scale = Math.min(3, Math.max(2, 1600 / Math.max(w, 1)));
        const cw = Math.max(1, Math.round(w * scale)), ch = Math.max(1, Math.round(h * scale));
        const canvas = doc.createElement('canvas');
        canvas.width = cw; canvas.height = ch;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, cw, ch);
        ctx.drawImage(img, 0, 0, cw, ch);
        root.URL.revokeObjectURL(url);
        resolve(canvas.toDataURL('image/png'));
      } catch (e) { root.URL.revokeObjectURL(url); reject(e); }
    };
    img.onerror = () => { root.URL.revokeObjectURL(url); reject(new Error('SVG не отрисовался')); };
    img.src = url;
  });
}
async function chartHtmlToPngs(chartHtml){
  if (!chartHtml) return [];
  if (chartPngCache.has(chartHtml)) return chartPngCache.get(chartHtml);
  const doc = root.document;
  if (!doc) return [];
  const host = doc.createElement('div');
  host.style.cssText = 'position:absolute;left:-10000px;top:0;width:760px;background:#fff;color:#1b1f24;visibility:hidden;pointer-events:none;--tx:#1b1f24;--mu:#5b6573;--er:#d0342c;--ac:#2f7de1;--bg:#ffffff;--sf:#f4f6f8;--bd:#cbd5e1';
  host.innerHTML = String(chartHtml);
  doc.body.appendChild(host);
  const svgs = Array.from(host.querySelectorAll('svg'));
  const imgs = Array.from(host.querySelectorAll('img')).map(x => x.src).filter(Boolean);
  const out = [];
  try {
    for (const svg of svgs) {
      try { out.push(await svgElementToPng(svg)); } catch (e) { console.warn('Не удалось преобразовать схему расчёта в изображение:', e); }
    }
    if (!out.length && imgs.length) out.push(...imgs);
  } finally { host.remove(); }
  chartPngCache.set(chartHtml, out);
  return out;
}
async function calcImagesFor(entries, include, showCaptions){
  if (include === false) return [];
  const out = [];
  for (const entry of (entries || [])) {
    if (!entry || !entry.chartHtml) continue;
    try {
      const pngs = await chartHtmlToPngs(entry.chartHtml);
      pngs.forEach((dataUrl, i) => {
        const base = entry.n || 'Расчёт';
        out.push({dataUrl, caption: base + (pngs.length > 1 ? ' — иллюстрация ' + (i + 1) : ''), showCaption: showCaptions !== false});
      });
    } catch (e) { console.warn('Не удалось подготовить иллюстрацию расчёта:', e); }
  }
  return out;
}
function calcImagesHtml(calcImages){
  const list = (Array.isArray(calcImages) ? calcImages : []).filter(x => x && x.dataUrl);
  if (!list.length) return '';
  let h = '<h3 class="calc-images-title">Приложение. Графики и схемы расчётов</h3>';
  list.forEach((im, i) => {
    h += `<figure class="calc-figure"><img src="${esc(im.dataUrl)}" alt="">${im.showCaption === false ? '' : `<figcaption>${esc('Рис. ' + (i + 1) + '. ' + (im.caption || 'Иллюстрация расчёта'))}</figcaption>`}</figure>`;
  });
  return h;
}
function previewDocLabel(tpl, fields){
  if (tpl.kind === 'memo') return 'Служебная записка' + (fields.document_number ? ' № ' + fields.document_number : '');
  if (tpl.kind === 'report') return 'Отчёт' + (fields.report_number ? ' № ' + fields.report_number : '');
  return 'Протокол' + (fields.protocol_number ? ' № ' + fields.protocol_number : '');
}
function previewFooterText(tpl, fields, prefs, idx, total){
  const parts = [];
  if (prefs.docNumber !== false) {
    const label = previewDocLabel(tpl, fields);
    if (label) parts.push(label);
  }
  if (prefs.pageNumbers !== false) parts.push('Страница ' + idx + ' из ' + total);
  return parts.join(' · ');
}
function updatePreviewFooters(state, prefs){
  if (!state) return;
  const p = prefs || state.prefs || loadPreviewPrefs();
  state.prefs = p;
  const fill = root => {
    const pages = Array.from(root.querySelectorAll('.proto-print-page'));
    pages.forEach((page, idx) => {
      const footer = page.querySelector('.proto-page-footer');
      if (!footer) return;
      const text = footer.querySelector('.proto-page-footer-text') || footer;
      text.textContent = previewFooterText(state.tpl, state.fields, p, idx + 1, pages.length);
    });
  };
  const pvBody = root.document.getElementById('pvBody');
  if (pvBody) fill(pvBody);
  const printRoot = root.document.getElementById('protoPrintRoot');
  if (printRoot) fill(printRoot);
}
async function stampSpecFor(url){
  if (!url) return null;
  try {
    const dims = await new Promise((resolve, reject) => {
      const img = new root.Image();
      img.onload = () => resolve({w: img.naturalWidth || 1, h: img.naturalHeight || 1});
      img.onerror = () => reject(new Error('stamp'));
      img.src = url;
    });
    const maxPx = 36 * 96 / 25.4;
    const scale = Math.min(1, maxPx / Math.max(dims.w, dims.h));
    return {url, wPx: Math.max(1, Math.round(dims.w * scale)), hPx: Math.max(1, Math.round(dims.h * scale))};
  } catch (e) { return {url, wPx: 136, hPx: 136}; }
}
function makePreviewPage(origClass, stampSpec){
  const page = root.document.createElement('div');
  page.className = 'proto-print-page' + (origClass.includes('landscape') ? ' landscape' : '') + (origClass.includes('memo-page') ? ' memo-page' : '');
  const content = root.document.createElement('div');
  content.className = 'proto-page-content';
  const footer = root.document.createElement('div');
  footer.className = 'proto-page-footer';
  const text = root.document.createElement('span');
  text.className = 'proto-page-footer-text';
  footer.appendChild(text);
  page.appendChild(content);
  page.appendChild(footer);
  if (stampSpec) {
    const stamp = root.document.createElement('img');
    stamp.className = 'proto-page-stamp';
    stamp.src = stampSpec.url;
    stamp.alt = '';
    stamp.style.width = stampSpec.wPx + 'px';
    stamp.style.height = stampSpec.hPx + 'px';
    page.appendChild(stamp);
  }
  return {page, content, footer};
}
function paginatePreview(container, origPage, tpl, fields, prefs, stampSpec){
  const origClass = origPage.className || '';
  const nodes = Array.from(origPage.children);
  origPage.remove();
  const pages = [];
  let cur = null;
  const newPage = () => {
    cur = makePreviewPage(origClass, stampSpec);
    container.appendChild(cur.page);
    pages.push(cur);
    return cur;
  };
  const overflow = () => cur.content.scrollHeight > cur.content.clientHeight + 1;
  const hasContent = () => !!(cur && cur.content.childNodes.length);
  newPage();

  const placeTableBlock = block => {
    const table = block.querySelector('table');
    if (!table) { cur.content.appendChild(block); return; }
    const thead = table.querySelector('thead');
    const tbody = table.querySelector('tbody');
    const rows = tbody ? Array.from(tbody.querySelectorAll('tr')) : Array.from(table.querySelectorAll('tr')).filter(tr => !thead || !thead.contains(tr));
    if (!rows.length) { cur.content.appendChild(block); return; }
    const build = () => {
      const wrap = block.cloneNode(false);
      wrap.innerHTML = '';
      const tbl = table.cloneNode(false);
      if (thead) tbl.appendChild(thead.cloneNode(true));
      const tb = root.document.createElement('tbody');
      tbl.appendChild(tb);
      wrap.appendChild(tbl);
      return {wrap, tb};
    };
    let built = build();
    cur.content.appendChild(built.wrap);
    for (const row of rows) {
      built.tb.appendChild(row);
      if (!overflow()) continue;
      if (built.tb.children.length === 1) {
        built.tb.removeChild(row);
        const pageHasOther = Array.from(cur.content.childNodes).some(n => n !== built.wrap);
        if (pageHasOther) {
          cur.content.removeChild(built.wrap);
          newPage();
          built = build();
          cur.content.appendChild(built.wrap);
          built.tb.appendChild(row);
        } else {
          built.tb.appendChild(row);
        }
      } else {
        built.tb.removeChild(row);
        newPage();
        built = build();
        cur.content.appendChild(built.wrap);
        built.tb.appendChild(row);
      }
    }
  };

  const splitTextBlock = node => {
    const measureFit = (target, boundary) => {
      const range = root.document.createRange();
      range.selectNodeContents(target);
      if (boundary) range.setEnd(boundary.node, boundary.offset);
      const probe = target.cloneNode(false);
      probe.appendChild(range.cloneContents());
      cur.content.appendChild(probe);
      const ok = !overflow();
      cur.content.removeChild(probe);
      return ok;
    };
    const makePart = (target, start, end) => {
      const range = root.document.createRange();
      range.selectNodeContents(target);
      if (start) range.setStart(start.node, start.offset);
      if (end) range.setEnd(end.node, end.offset);
      const el = target.cloneNode(false);
      el.appendChild(range.cloneContents());
      return el;
    };
    const boundaries = target => {
      const res = [];
      const walker = root.document.createTreeWalker(target, root.NodeFilter.SHOW_TEXT);
      let tn, lastNode = null, lastLen = 0;
      while ((tn = walker.nextNode())) {
        const txt = tn.nodeValue || '';
        lastNode = tn; lastLen = txt.length;
        for (let i = 0; i < txt.length; i++) {
          if (/\s/.test(txt[i])) res.push({node: tn, offset: i + 1});
        }
      }
      if (lastNode && lastLen && (!res.length || res[res.length - 1].node !== lastNode || res[res.length - 1].offset !== lastLen)) res.push({node: lastNode, offset: lastLen});
      return res;
    };
    let remaining = node, guard = 0;
    while (remaining && guard++ < 500) {
      cur.content.appendChild(remaining);
      if (!overflow()) break;
      cur.content.removeChild(remaining);
      const bs = boundaries(remaining);
      if (!bs.length) { cur.content.appendChild(remaining); break; }
      let lo = 0, hi = bs.length - 1, best = -1;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        if (measureFit(remaining, bs[mid])) { best = mid; lo = mid + 1; } else hi = mid - 1;
      }
      if (best < 0) {
        if (hasContent()) { newPage(); continue; }
        best = 0;
      }
      const boundary = bs[best];
      const first = makePart(remaining, null, boundary);
      cur.content.appendChild(first);
      const rest = makePart(remaining, boundary, null);
      if (!rest.textContent.trim()) break;
      remaining = rest;
      newPage();
    }
  };

  const placeBlock = node => {
    if (!node) return;
    if (node.nodeType === 3 && !node.textContent.trim()) return;
    if (node.nodeType === 1 && node.classList && node.classList.contains('proto-table-block')) {
      cur.content.appendChild(node);
      if (!overflow()) return;
      cur.content.removeChild(node);
      placeTableBlock(node);
      return;
    }
    cur.content.appendChild(node);
    if (!overflow()) return;
    cur.content.removeChild(node);
    if (node.nodeType === 1 && !node.querySelector('table,img,svg') && node.textContent.trim()) {
      splitTextBlock(node);
      return;
    }
    if (hasContent()) { newPage(); placeBlock(node); return; }
    if (node.nodeType === 1 && node.querySelector && node.querySelector('img') && !node.querySelector('table')) {
      const img = node.querySelector('img');
      const maxH = Math.max(40, cur.content.clientHeight - 24);
      img.style.maxHeight = maxH + 'px';
      img.style.width = 'auto';
      cur.content.appendChild(node);
      return;
    }
    cur.content.appendChild(node);
  };

  for (const node of nodes) placeBlock(node);
  while (pages.length > 1 && !pages[pages.length - 1].content.childNodes.length) pages.pop().page.remove();
  if (stampSpec && pages.length && prefs && prefs.stampAllPages === false) {
    pages.slice(0, -1).forEach(p => {
      const overlay = p.page.querySelector('.proto-page-stamp');
      if (overlay) overlay.remove();
    });
  }
  return pages;
}
function previewResultsHtml(text, kind){
  const raw = String(text == null ? '' : text);
  const lines = raw.replace(/\r\n?/g, '\n').split('\n');
  const hasNumbered = lines.some(line => /^\s*\d+\.\s/.test(line));
  const memo = kind === 'memo';
  if (!hasNumbered) {
    if (memo) {
      const body = lines.map(line => !line.trim() ? '<p class="res-gap">&nbsp;</p>' : `<p class="res-line memo-res-line">${esc(line)}</p>`).join('');
      return `<div class="res-block memo-results-block">${body}</div>`;
    }
    return `<p style="white-space:pre-wrap">${esc(raw)}</p>`;
  }
  const body = lines.map(line => {
    const m = /^\s*(\d+)\.\s+(.*)$/.exec(line);
    if (m) return `<p class="res-num${memo ? ' memo-res-num' : ''}"><span class="res-num-n">${esc(m[1])}.</span>${esc(m[2])}</p>`;
    if (!line.trim()) return '<p class="res-gap">&nbsp;</p>';
    return `<p class="res-line${memo ? ' memo-res-line' : ''}">${esc(line)}</p>`;
  }).join('');
  return `<div class="res-block${memo ? ' memo-results-block' : ''}">${body}</div>`;
}
function previewEditField(k, text, label, cls){
  const multiline = /(body|results|summary|_text|notes|basis|recommend|attachments|subject|conclusion|memo_normative|memo_|method|defects_and_actions)/i.test(String(k));
  return `<span class="proto-edit${multiline ? ' proto-edit-multiline' : ''}${cls ? ' ' + cls : ''}" contenteditable="plaintext-only" data-edit-field="${esc(k)}" data-placeholder="${esc(label || fieldDef(k).label || k)}">${esc(text == null ? '' : text)}</span>`;
}
function previewMetaRow(label, valueHtml){
  if (!valueHtml) return '';
  return `<tr><th style="width:34%;text-align:left;background:#f4f6f8">${esc(label)}</th><td>${valueHtml}</td></tr>`;
}
function previewPageHtml(tpl, fields, tables, profile, calcImages, opts){
  const m = T(); const images = (profile && profile.images) || {};
  const f = fields || {};
  const edit = !!(opts && opts.edit);
  const img = (k, style) => images[k] ? `<img src="${esc(images[k])}" alt="" style="${style || 'max-height:22mm;max-width:48mm'}">` : '';
  const rawVal = k => f[k] != null ? String(f[k]) : '';
  const val = k => esc(rawVal(k));
  const canEdit = k => (tpl.placeholders || []).includes(k);
  const editVal = (k, placeholder, display, cls) => {
    if (!edit) return val(k);
    if (!canEdit(k)) return rawVal(k).trim() ? val(k) : '';
    return previewEditField(k, display !== undefined ? display : rawVal(k), placeholder, cls);
  };
  const part = (k, placeholder, prefix, suffix) => {
    const h = editVal(k, placeholder);
    return h ? (prefix || '') + h + (suffix || '') : '';
  };
  const joinParts = (arr, sep) => arr.filter(Boolean).join(sep == null ? ', ' : sep);
  const calcHtml = calcImagesHtml(calcImages);
  let html = `<div class="proto-print-page ${tpl.orientation === 'landscape' ? 'landscape' : ''}${tpl.kind === 'memo' ? ' memo-page' : ''}">`;
  if (tpl.kind !== 'memo') {
    const headContacts = edit
      ? (canEdit('lab_contacts') ? '<br>' + editVal('lab_contacts', 'Телефон / e-mail') : (f.lab_contacts ? '<br>' + val('lab_contacts') : ''))
      : (f.lab_contacts ? '<br>' + val('lab_contacts') : '');
    const headCert = edit
      ? (canEdit('lab_certificate') ? '<br>Свидетельство ЭТЛ: ' + editVal('lab_certificate', 'Свидетельство ЭТЛ') : (f.lab_certificate ? '<br>Свидетельство ЭТЛ: ' + val('lab_certificate') : ''))
      : (f.lab_certificate ? '<br>Свидетельство ЭТЛ: ' + val('lab_certificate') : '');
    html += `<table class="proto-print-head"><tr><td style="width:42%;vertical-align:top">${img('logo', 'max-height:22mm;max-width:48mm')}</td><td style="vertical-align:top"><b>${edit ? editVal('lab_name', 'Наименование организации') : val('lab_name')}</b><br>${edit ? editVal('lab_address', 'Адрес организации') : val('lab_address')}${headContacts}${headCert}</td></tr></table>`;
  }
  if (tpl.kind === 'memo') {
    const logo = img('logo', 'max-height:18mm;max-width:34mm');
    const hasKey = k => edit && canEdit(k) ? true : !!(f[k] && String(f[k]).trim());
    const sq = k => smartQuotes(f[k] == null ? '' : f[k]);
    const sqDisplay = k => edit && canEdit(k) ? previewEditField(k, sq(k), fieldDef(k).label || k) : (rawVal(k).trim() ? esc(sq(k)) : '');
    const leftHeader = [hasKey('lab_name') ? `<div class="memo-org">${sqDisplay('lab_name')}</div>` : '', hasKey('lab_address') ? `<div class="memo-contacts">${sqDisplay('lab_address')}</div>` : '', hasKey('lab_contacts') ? `<div class="memo-contacts">${sqDisplay('lab_contacts')}</div>` : ''].join('');
    const addrFilled = ['addressee_position', 'addressee_organization', 'addressee_name'].some(k => !!(f[k] && String(f[k]).trim()));
    const memoFrom = rawVal('memo_from').trim().replace(/^от\s+/i, '');
    const memoFromPos = rawVal('memo_from_position').trim() || rawVal('engineer_position').trim();
    const memoFromName = rawVal('memo_from_name').trim() || rawVal('engineer_name').trim();
    const senderDisplay = (overrideKey, fallbackKey, placeholder) => {
      const text = rawVal(overrideKey).trim() || rawVal(fallbackKey).trim();
      if (edit) {
        const key = canEdit(overrideKey) ? overrideKey : (canEdit(fallbackKey) ? fallbackKey : '');
        if (key) return previewEditField(key, smartQuotes(text), placeholder);
      }
      return text ? esc(smartQuotes(text)) : '';
    };
    let rightHeader = '';
    if (edit) {
      rightHeader += ['addressee_position', 'addressee_organization', 'addressee_name'].filter(hasKey).map(k => `<div>${sqDisplay(k)}</div>`).join('');
      if (memoFrom) rightHeader += `<div>от ${previewEditField('memo_from', smartQuotes(memoFrom), 'От (для шапки документов)')}</div>`;
      else {
        const editFromPos = senderDisplay('memo_from_position', 'engineer_position', 'Должность отправителя (родительный падеж)');
        const editFromName = senderDisplay('memo_from_name', 'engineer_name', 'ФИО отправителя (родительный падеж)');
        if (editFromPos) rightHeader += `<div>от ${editFromPos}</div>`;
        if (editFromName) rightHeader += `<div>${editFromName}</div>`;
      }
    } else {
      if (addrFilled) rightHeader += ['addressee_position', 'addressee_organization', 'addressee_name'].filter(hasKey).map(k => `<div>${esc(sq(k))}</div>`).join('');
      else {
        rightHeader += '<div class="memo-head-blank-group with-prefix"><span class="memo-head-prefix">кому</span><span class="memo-blank-line"></span><span class="memo-head-caption">(должность, наименование организации)</span></div>'
          + '<div class="memo-head-blank-group no-prefix"><span class="memo-blank-line"></span><span class="memo-head-caption">(инициалы, фамилия адресата)</span></div>';
      }
      if (memoFrom) rightHeader += `<div>от ${esc(smartQuotes(memoFrom))}</div>`;
      else {
        if (memoFromPos) rightHeader += `<div>от ${senderDisplay('memo_from_position', 'engineer_position', '')}</div>`;
        if (memoFromName) rightHeader += `<div>${senderDisplay('memo_from_name', 'engineer_name', '')}</div>`;
        if (!memoFromPos && !memoFromName) {
          rightHeader += '<div class="memo-head-blank-group with-prefix"><span class="memo-head-prefix">от</span><span class="memo-blank-line"></span><span class="memo-head-caption">(должность, подразделение)</span></div>'
            + '<div class="memo-head-blank-group no-prefix"><span class="memo-blank-line"></span><span class="memo-head-caption">(инициалы, фамилия отправителя)</span></div>';
        }
      }
    }
    const blankSpan = cls => `<span class="memo-date-blank ${cls}"></span>`;
    const datePart = rawVal('document_date').trim() || (edit && canEdit('document_date'))
      ? editVal('document_date', '«___» ______________ 20__ г.')
      : `«${blankSpan('memo-blank-day')}» ${blankSpan('memo-blank-month')} 20${blankSpan('memo-blank-year')} г.`;
    const numberPart = rawVal('document_number').trim() || (edit && canEdit('document_number'))
      ? '№ ' + editVal('document_number', '__________')
      : '№ ' + blankSpan('memo-blank-number');
    const dateNumber = [datePart, numberPart].filter(Boolean).join(' ');
    html += (logo ? `<div class="memo-logo">${logo}</div>` : '') + `<div class="memo-head"><div class="memo-head-left">${leftHeader}</div><div class="memo-head-right">${rightHeader}</div></div>`;
    html += `<h2 class="memo-title">СЛУЖЕБНАЯ ЗАПИСКА</h2>`;
    html += `<p class="memo-date">${dateNumber}</p>`;
    if (edit ? canEdit('subject') : rawVal('subject').trim()) html += `<p class="memo-subject">${edit ? editVal('subject', 'Тема документа') : val('subject')}</p>`;
    if (edit ? canEdit('memo_body') : rawVal('memo_body').trim()) html += `<p class="memo-body">${edit ? editVal('memo_body', 'Текст служебной записки') : val('memo_body')}</p>`;
    if (edit ? canEdit('memo_results') : rawVal('memo_results').trim()) {
      html += `<p class="memo-body"><b>Результаты расчёта и выводы:</b></p>`;
      if (edit) html += `<div class="res-block memo-results-block">${editVal('memo_results', 'Результаты расчёта и выводы', undefined, 'memo-res-edit')}</div>`;
      else html += previewResultsHtml(f.memo_results, 'memo');
    }
    if (edit ? canEdit('conclusion_text') : rawVal('conclusion_text').trim()) html += `<p class="memo-body">${edit ? editVal('conclusion_text', 'Выводы и рекомендации') : val('conclusion_text')}</p>`;
    if (edit ? canEdit('memo_normative') : rawVal('memo_normative').trim()) html += `<p class="memo-body">Нормативная основа: ${edit ? editVal('memo_normative', 'Нормативная основа') : val('memo_normative')}</p>`;
    if (edit ? canEdit('attachments_list') : rawVal('attachments_list').trim()) html += `<p class="memo-plain">Приложение: ${edit ? editVal('attachments_list', 'Приложения') : val('attachments_list')}</p>`;
    if (calcHtml) html += calcHtml;
    const hasSig = !!(profile && profile.images && profile.images.engineer_signature);
    let posHtml, nameHtml;
    if (edit && canEdit('engineer_position')) posHtml = editVal('engineer_position', '(должность)') + (rawVal('engineer_position').trim() ? '' : '<div class="memo-sign-line"></div>');
    else posHtml = rawVal('engineer_position').trim() ? val('engineer_position') : '<div class="memo-sign-line"></div>';
    if (edit && canEdit('engineer_name')) nameHtml = editVal('engineer_name', '(Ф.И.О)') + (rawVal('engineer_name').trim() ? '' : '<div class="memo-sign-line"></div>');
    else nameHtml = rawVal('engineer_name').trim() ? val('engineer_name') : '<div class="memo-sign-line"></div>';
    const signBlock = `<div class="memo-sign"><div class="memo-sign-row"><div class="memo-sign-pos">${posHtml}</div><div class="memo-sign-sig">${img('engineer_signature', 'max-height:9mm;max-width:30mm;display:block;margin:0 auto')}<div class="memo-sign-line"></div></div><div class="memo-sign-center">${nameHtml}</div></div><div class="memo-sign-hints"><div>${rawVal('engineer_position').trim() ? '' : '(должность)'}</div><div>${hasSig ? '' : '(подпись)'}</div><div>${rawVal('engineer_name').trim() ? '' : '(Ф.И.О)'}</div></div></div>`;
    html += signBlock;
    if (f.record_id) html += `<p class="memo-footer">Сформировано в ElectroAssist (v${esc(f.app_version || (root.APP_CONFIG && root.APP_CONFIG.version) || '')}) · Запись журнала: ${esc(f.record_id)}</p>`;
  } else if (tpl.kind === 'report') {
    html += `<h2 style="text-align:center">ТЕХНИЧЕСКИЙ ОТЧЁТ (ЗАКЛЮЧЕНИЕ) № ${edit ? editVal('report_number', 'номер отчёта') : val('report_number')}</h2><p style="text-align:center">Дата: ${edit ? editVal('report_date', 'дата') : val('report_date')} · ${edit ? editVal('city', 'город') : val('city')}</p>`;
    const customer = joinParts([part('customer_name', 'наименование заказчика'), part('customer_inn', 'ИНН', 'ИНН ')], ' ');
    const equipment = joinParts([part('equipment_name', 'оборудование'), part('inventory_number', 'инв. №', 'Инв. № '), part('equipment_id', 'ID', 'ID ')], ' ');
    html += '<table class="proto-print-meta">'
      + previewMetaRow('Заказчик', customer)
      + previewMetaRow('Объект', editVal('object_name', 'объект'))
      + previewMetaRow('Адрес', editVal('object_address', 'адрес'))
      + previewMetaRow('Оборудование', equipment)
      + previewMetaRow('Основание', editVal('basis_text', 'основание'))
      + previewMetaRow('Вид работ', editVal('test_type', 'вид работ'))
      + previewMetaRow('Нормативный профиль', editVal('normative_profile', 'нормативный профиль'))
      + '</table>';
    html += `<p><b>Методика / расчёт:</b></p><p style="white-space:pre-wrap">${edit ? editVal('method_text', 'методика / расчёт') : val('method_text')}</p><p><b>Нормативная основа:</b></p><p style="white-space:pre-wrap">${edit ? editVal('normative_basis', 'нормативная основа') : val('normative_basis')}</p><p><b>Результаты расчёта:</b></p>`;
    html += edit ? `<div class="res-block">${editVal('result_summary', 'результаты расчёта')}</div>` : previewResultsHtml(f.result_summary, 'report');
    html += previewTableFor(tpl, 'results', tables, fields, m, {edit});
    if (edit) {
      html += `<p><b>Выводы и рекомендации:</b></p><p style="white-space:pre-wrap">${editVal('conclusion_text', 'выводы и рекомендации')}\n${editVal('recommendations', 'рекомендации')}\nСтатус: ${editVal('overall_status', 'статус')}</p><p><b>Примечания:</b> ${editVal('notes', 'примечания')}</p><p><b>Приложения:</b> ${editVal('attachments_list', 'приложения')}</p>`;
    } else {
      html += `<p><b>Выводы и рекомендации:</b></p><p style="white-space:pre-wrap">${val('conclusion_text')}\n${val('recommendations')}\nСтатус: ${val('overall_status')}</p><p><b>Примечания:</b> ${val('notes')}</p><p><b>Приложения:</b> ${val('attachments_list')}</p>`;
    }
    if (calcHtml) html += calcHtml;
    if (edit) html += `<div class="sign-area"><p style="margin-top:10mm">${editVal('engineer_position', 'должность')} ${img('engineer_signature', 'max-height:12mm;max-width:32mm;vertical-align:middle')} / ${editVal('engineer_name', 'Ф.И.О.')} /</p><p>${editVal('chief_position', 'должность')} ${img('chief_signature', 'max-height:12mm;max-width:32mm;vertical-align:middle')} / ${editVal('chief_engineer_name', 'Ф.И.О.')} /</p></div>`;
    else html += `<div class="sign-area"><p style="margin-top:10mm">${val('engineer_position')} ${img('engineer_signature', 'max-height:12mm;max-width:32mm;vertical-align:middle')} / ${val('engineer_name')} /</p><p>${val('chief_position')} ${img('chief_signature', 'max-height:12mm;max-width:32mm;vertical-align:middle')} / ${val('chief_engineer_name')} /</p></div>`;
  } else {
    html += `<h2 style="text-align:center">ПРОТОКОЛ № ${edit ? editVal('protocol_number', 'номер протокола') : val('protocol_number')}</h2>`;
    html += `<p style="text-align:center"><b>${edit ? (canEdit('protocol_custom_title') ? editVal('protocol_custom_title', tpl.title) : esc(tpl.title)) : esc(f.protocol_custom_title || tpl.title)}</b></p>`;
    const envParts = [part('ambient_temp', '°C', 'Температура: ', ' °C'), part('humidity', '%', 'Влажность: ', ' %'), part('pressure', 'кПа', 'Давление: ', ' кПа')];
    html += '<table class="proto-print-meta">'
      + previewMetaRow('Дата проведения работ', joinParts([part('measurement_date', 'дата'), part('shift_or_time', 'смена/время', 'Смена/время: ')], ' · '))
      + previewMetaRow('Заказчик и адрес объекта', joinParts([part('customer_name', 'заказчик'), part('object_address', 'адрес объекта')], ', '))
      + previewMetaRow('Наименование и ID оборудования', joinParts([part('equipment_name', 'оборудование'), part('inventory_number', 'инв. №', 'Инв. № '), part('equipment_id', 'ID', 'ID ')], ' '))
      + previewMetaRow('Вид испытаний / норматив', joinParts([part('test_type', 'вид испытаний'), part('normative_profile', 'норматив')], ' / '))
      + previewMetaRow('Условия окружающей среды', joinParts(envParts, '; '))
      + '</table>';
    for (const spec of tpl.tables || []) {
      if (spec.key === 'instruments') html += previewTableFor(tpl, spec.key, tables, fields, m, {edit});
    }
    html += `<p><b>Результаты измерений и расчётов:</b></p>`;
    for (const spec of tpl.tables || []) if (spec.key !== 'instruments') html += previewTableFor(tpl, spec.key, tables, fields, m, {edit});
    if (tpl.id === 'temperaturnye_ispytaniya') {
      const cooling = joinParts([part('cooling_model', 'модель охлаждения'), part('cooling_r2', 'R²', 'R²: '), part('cooling_quality', 'качество охлаждения'), part('cooling_shutdown_temp_c', 'T при отключении', 'T при отключении: ', ' °C')], '; ');
      const tcr = joinParts([part('tcr_result', 'результат TCR'), part('tcr_r2', 'R²', 'R²: '), part('tcr_uncertainty', 'u', 'u: '), part('tcr_reference_temp_c', 'Tref', 'Tref: ', ' °C')], '; ');
      const corr = joinParts([part('correction_point', 'точка коррекции'), part('correction_material', 'материал'), part('correction_tcr', 'ТКС'), part('correction_result', 'результат'), part('correction_uncertainty', 'погрешность')], '; ');
      html += '<table class="proto-print-meta">'
        + previewMetaRow('Объект', joinParts([part('object_name', 'объект'), part('object_address', 'адрес объекта', '· ')], ' '))
        + previewMetaRow('Методика', editVal('method_text', 'методика'))
        + previewMetaRow('Средняя температура обмотки, °C', editVal('winding_average_temp_c', '°C'))
        + previewMetaRow('Сводка по фазам', editVal('winding_summary', 'сводка по фазам'))
        + previewMetaRow('Охлаждение', cooling)
        + previewMetaRow('TCR', tcr)
        + previewMetaRow('Коррекция сопротивления', corr)
        + '</table>';
    }
    const concl = joinParts([part('conclusion_text', 'вывод'), part('overall_status', 'статус', '(Статус: ', ')')], ' ');
    if (concl) html += `<p><b>Заключение:</b> ${concl}</p>`;
    const normProfileH = editVal('normative_profile', 'нормативный профиль');
    const normBasisH = editVal('normative_basis', 'нормативная основа');
    if (normProfileH || normBasisH) html += `<p><b>Нормативная основа:</b> ${normProfileH}${normBasisH ? (normProfileH ? '. ' : '') + normBasisH : ''}</p>`;
    const notesH = joinParts([editVal('notes', 'примечания'), editVal('defects_and_actions', 'дефекты и мероприятия')], ' ');
    if (notesH) html += `<p><b>Примечание / дефекты:</b> ${notesH}</p>`;
    const recH = editVal('recommendations', 'рекомендации');
    if (recH) html += `<p><b>Рекомендации:</b> ${recH}</p>`;
    const attachH = editVal('attachments_list', 'приложения');
    if (attachH) html += `<p><b>Приложения:</b> ${attachH}</p>`;
    if (calcHtml) html += calcHtml;
    const assistantVisible = edit ? (canEdit('assistant_name') || canEdit('assistant_position')) : !!(rawVal('assistant_name') || (profile && profile.assistant_name));
    html += `<table class="proto-print-sign"><tr><td>Испытания/работы провели:</td><td>${editVal('engineer_position', 'должность')} ${img('engineer_signature', 'max-height:11mm;max-width:30mm;vertical-align:middle')} / ${editVal('engineer_name', 'Ф.И.О.')} /</td></tr>${assistantVisible ? `<tr><td></td><td>${editVal('assistant_position', 'должность')} ${img('assistant_signature', 'max-height:11mm;max-width:30mm;vertical-align:middle')} / ${editVal('assistant_name', 'Ф.И.О.')} /</td></tr>` : ''}<tr><td>Проверил / утвердил:</td><td>${editVal('chief_position', 'должность')} ${img('chief_signature', 'max-height:11mm;max-width:30mm;vertical-align:middle')} / ${editVal('chief_engineer_name', 'Ф.И.О.')} /</td></tr></table>`;
  }
  html += '</div>';
  return html;
}
function previewTableFor(tpl, key, tables, fields, m, opts){
  const edit = !!(opts && opts.edit);
  const spec = (tpl.tables || []).find(s => s.key === key); if (!spec) return '';
  let rows = tables[key] || [];
  if (edit && !rows.length) rows = [{}];
  if (!rows.length) return '';
  const cols = edit ? orderedTableColumns(spec.columns || []) : visibleTableColumns(spec.columns || [], rows);
  if (!cols.length) return '';
  let h = '<div class="proto-table-block"><table class="proto-print-table"><thead><tr>' + cols.map(c => `<th>${esc(fieldDef(c).label || c)}</th>`).join('') + '</tr></thead><tbody>';
  rows.forEach((r, ri) => {
    h += '<tr>' + cols.map(c => {
      if (edit && isTableNumCol(c)) return `<td>${esc(String(ri + 1))}</td>`;
      if (edit) {
        const cell = r && r[c] != null ? r[c] : '';
        return `<td><span class="proto-edit" contenteditable="plaintext-only" data-edit-cell="${esc(key)}" data-edit-col="${esc(c)}" data-edit-row="${ri}" data-placeholder="…">${esc(cell)}</span></td>`;
      }
      return `<td>${esc((r && r[c] != null ? r[c] : ''))}</td>`;
    }).join('') + '</tr>';
  });
  return h + '</tbody></table></div>';
}
function ensurePrintRoot(){
  let printRoot = root.document.getElementById('protoPrintRoot');
  if (!printRoot) {
    printRoot = root.document.createElement('div');
    printRoot.id = 'protoPrintRoot';
    printRoot.setAttribute('aria-hidden', 'true');
    root.document.body.appendChild(printRoot);
  }
  return printRoot;
}
async function waitPreviewImages(container){
  const imgs = Array.from(container.querySelectorAll('img'));
  if (!imgs.length) return;
  await Promise.all(imgs.map(img => new Promise(resolve => {
    if (img.complete && img.naturalWidth > 0) { resolve(); return; }
    let done = false;
    const finish = () => { if (!done) { done = true; resolve(); } };
    img.addEventListener('load', finish, {once: true});
    img.addEventListener('error', finish, {once: true});
    root.setTimeout(finish, 1500);
  })));
}
function positionPreviewStamps(container){
  const mmPx = 96 / 25.4;
  const pages = Array.from(container.querySelectorAll('.proto-print-page'));
  pages.forEach(page => {
    const stamp = page.querySelector('.proto-page-stamp');
    if (!stamp) return;
    const content = page.querySelector('.proto-page-content');
    if (!content) return;
    const pageR = page.getBoundingClientRect();
    const contentR = content.getBoundingClientRect();
    const stampH = stamp.getBoundingClientRect().height || parseFloat(stamp.style.height) || 36 * mmPx;
    let lastBottom = contentR.top;
    for (let i = content.children.length - 1; i >= 0; i--) {
      const el = content.children[i];
      const r = el.getBoundingClientRect();
      if (r.height > 1 && (el.textContent.trim() || el.querySelector('img,svg,table'))) {
        lastBottom = r.bottom;
        break;
      }
    }
    const minTop = 4 * mmPx;
    const maxTop = pageR.height - stampH - minTop;
    let top = lastBottom - pageR.top;
    top = Math.max(minTop, Math.min(top, maxTop));
    stamp.style.top = top + 'px';
    stamp.style.bottom = 'auto';
  });
}
async function renderPreviewDocument(state){
  const body = root.document.getElementById('pvBody');
  if (!body) return;
  body.innerHTML = state.previewHtml;
  await waitPreviewImages(body);
  const origPage = body.querySelector('.proto-print-page');
  if (origPage) paginatePreview(body, origPage, state.tpl, state.fields, state.prefs, state.stampSpec || null);
  positionPreviewStamps(body);
  const screenNote = root.document.createElement('p');
  screenNote.className = 'pv-screen-note';
  screenNote.textContent = 'Сформировано в ElectroAssist (v' + ((root.APP_CONFIG && root.APP_CONFIG.version) || '') + ')' + (state.fields.record_id ? ' · Запись журнала: ' + state.fields.record_id : '') + ' · Предпросмотр; итоговый документ — DOCX.';
  body.appendChild(screenNote);
  const printRoot = ensurePrintRoot();
  printRoot.innerHTML = Array.from(body.querySelectorAll('.proto-print-page')).map(p => p.outerHTML).join('');
  await waitPreviewImages(printRoot);
  previewState = state;
  updatePreviewFooters(state, state.prefs);
}
function ensurePreviewPageStyle(tpl){
  const oldStyle = root.document.getElementById('protoPrintPageStyle'); if (oldStyle) oldStyle.remove();
  const st = root.document.createElement('style'); st.id = 'protoPrintPageStyle';
  st.textContent = '#protoPrintRoot{display:none}@page{size:A4 ' + (tpl.orientation === 'landscape' ? 'landscape' : 'portrait') + ';margin:0}'
    + '.proto-print-page{background:#fff;color:#111;font:12px/1.4 "Times New Roman",serif;padding:12mm;margin:10px auto;box-shadow:0 4px 22px #0003;box-sizing:border-box;width:210mm;height:297mm;min-height:297mm;max-height:297mm;overflow:hidden;display:flex;flex-direction:column;position:relative}'
    + '.proto-print-page.landscape{width:297mm;height:210mm;min-height:210mm;max-height:210mm}'
    + '.proto-print-page.memo-page{padding:20mm 10mm 20mm 20mm;font-family:"Times New Roman",serif;font-size:14pt;line-height:1.15}'
    + '.proto-page-content{flex:1 1 auto;min-height:0;overflow:hidden;position:relative;z-index:1}'
    + '.proto-page-footer{flex:0 0 auto;min-height:4mm;margin-top:3mm;display:block;text-align:center;font:8pt/1.2 "Times New Roman",serif;color:#111;position:relative;z-index:2}'
    + '.proto-page-footer-text{display:block;text-align:center}'
    + '.proto-page-stamp{position:absolute;right:8mm;bottom:8mm;display:block;max-width:36mm;max-height:36mm;width:auto;height:auto;z-index:30;pointer-events:none}'
    + '.proto-print-page table{border-collapse:collapse;width:100%;margin:3mm 0}'
    + '.proto-print-page .memo-logo{margin:0 0 1mm}'
    + '.proto-print-page .memo-head{display:flex;justify-content:space-between;align-items:flex-start;gap:6mm;margin:0 0 4mm}'
    + '.proto-print-page .memo-head-left{width:50%;padding-right:5mm;box-sizing:border-box}'
    + '.proto-print-page .memo-head-right{width:45%;text-align:left}'
    + '.proto-print-page .memo-head-blank-group{display:grid;grid-template-columns:auto 1fr;column-gap:2mm;row-gap:0.8mm;align-items:end;margin:0 0 3mm}'
    + '.proto-print-page .memo-head-blank-group.no-prefix{grid-template-columns:1fr}'
    + '.proto-print-page .memo-head-prefix{grid-column:1;grid-row:1;line-height:1.15;white-space:nowrap;align-self:end}'
    + '.proto-print-page .memo-blank-line{grid-column:2;grid-row:1;display:block;height:7.5mm;border-bottom:1px solid #111;align-self:end;box-sizing:border-box;min-width:20mm}'
    + '.proto-print-page .memo-head-blank-group.no-prefix .memo-blank-line{grid-column:1/-1}'
    + '.proto-print-page .memo-head-caption{grid-row:2;font-size:8pt;line-height:1.2;text-align:center;display:block;margin:0}'
    + '.proto-print-page .memo-head-blank-group.with-prefix .memo-head-caption{grid-column:2}'
    + '.proto-print-page .memo-head-blank-group.no-prefix .memo-head-caption{grid-column:1/-1}'
    + '.proto-print-page .memo-org{font-weight:700}.proto-print-page .memo-contacts{font-size:9pt;line-height:1.2}'
    + '.proto-print-page .memo-title{font-weight:700;margin:8mm 0 0;text-align:left;font-size:14pt}'
    + '.proto-print-page .memo-date{margin:2mm 0 0}'
    + '.proto-print-page .memo-date-blank{display:inline-block;height:0;border-bottom:1px solid #111;vertical-align:baseline;transform:translateY(-0.15em);margin:0 1mm}'
    + '.proto-print-page .memo-blank-day{width:7mm}.proto-print-page .memo-blank-month{width:30mm}.proto-print-page .memo-blank-year{width:10mm}.proto-print-page .memo-blank-number{width:35mm}'
    + '.proto-print-page .memo-subject{font-weight:700;margin:3mm 0 0;white-space:pre-wrap;text-align:left}'
    + '.proto-print-page .memo-body{text-align:left;text-indent:1.25cm;white-space:pre-wrap;margin:4mm 0 0}'
    + '.proto-print-page .memo-results{text-align:left;text-indent:1.25cm;white-space:pre-wrap;margin:1mm 0 0}'
    + '.proto-print-page .res-block{margin:1mm 0 0}'
    + '.proto-print-page .res-block p{margin:0;text-align:left}'
    + '.proto-print-page .res-line{white-space:pre-wrap}'
    + '.proto-print-page .memo-res-line{text-indent:1.25cm}'
    + '.proto-print-page .res-gap{height:1.15em;line-height:1.15}'
    + '.proto-print-page .res-num{padding-left:0.65cm;text-indent:-0.65cm}'
    + '.proto-print-page .res-num.memo-res-num{margin-left:1.25cm}'
    + '.proto-print-page .res-num-n{display:inline-block;width:0.65cm;text-indent:0;text-align:left}'
    + '.proto-print-page .memo-plain{white-space:pre-wrap;margin:2mm 0 0;text-indent:1.25cm}'
    + '.proto-print-page .memo-sign{margin-top:8mm}'
    + '.proto-print-page .memo-sign-row,.proto-print-page .memo-sign-hints{display:grid;grid-template-columns:32% 26% 42%;align-items:end}'
    + '.proto-print-page .memo-sign-row>div{font-size:14pt;line-height:1.15}'
    + '.proto-print-page .memo-sign-pos{text-align:left}.proto-print-page .memo-sign-sig,.proto-print-page .memo-sign-center{text-align:center}'
    + '.proto-print-page .memo-sign-row>div:nth-child(3){text-align:right}'
    + '.proto-print-page .memo-sign-sig{display:flex;flex-direction:column;align-items:center;justify-content:flex-end}'
    + '.proto-print-page .memo-sign-line{width:80%;max-width:34mm;height:0;border-bottom:1px solid #111;margin:0 auto}'
    + '.proto-print-page .memo-sign-pos .memo-sign-line{width:34mm;max-width:34mm;margin:0}'
    + '.proto-print-page .memo-sign-row>div:nth-child(3) .memo-sign-line{width:34mm;max-width:34mm;margin:0 0 0 auto}'
    + '.proto-print-page .memo-sign-hints{align-items:start;font-size:8pt;line-height:1;padding-top:1mm;text-align:center}'
    + '.proto-print-page .memo-sign-hints>div:nth-child(1){width:34mm;text-align:center}'
    + '.proto-print-page .memo-sign-hints>div:nth-child(2){text-align:center}'
    + '.proto-print-page .memo-sign-hints>div:nth-child(3){width:34mm;margin-left:auto;text-align:center}'
    + '.proto-print-page .memo-footer{font-size:8pt;margin-top:5mm}'
    + '.proto-print-page .calc-images-title{font-size:1em;font-weight:700;margin:5mm 0 2mm;text-align:left}'
    + '.proto-print-page .calc-figure{margin:3mm 0 4mm;text-align:center}'
    + '.proto-print-page .calc-figure img{display:block;max-width:100%;max-height:190mm;width:auto;height:auto;margin:0 auto 1.5mm}'
    + '.proto-print-page.landscape .calc-figure img{max-height:130mm}'
    + '.proto-print-page .calc-figure figcaption{font-size:9pt;line-height:1.25;color:#111;text-align:center}'
    + '.proto-print-page .proto-table-block{margin:3mm 0;overflow:visible}'
    + '.proto-print-head td,.proto-print-meta th,.proto-print-meta td,.proto-print-table th,.proto-print-table td,.proto-print-sign td{border:1px solid #555;padding:3px 4px;vertical-align:top;text-align:left}'
    + '.proto-print-head td{border:0;padding:0 4px 4px 0}.proto-print-table th{background:#eef1f5;font-weight:600;font-size:11px}'
    + '.proto-print-sign td{padding:6px 4px;height:12mm}'
    + '.proto-print-page .proto-edit{white-space:pre-wrap}'
    + '.proto-print-page .memo-res-edit{text-indent:1.25cm}'
    + '#pvBody .pv-screen-note,#peBody .pv-screen-note{margin:8px auto 16px;max-width:210mm;font-size:11px;color:#555;text-align:center}'
    + '#peBody .proto-edit{outline:1px dashed #8aa4c8;outline-offset:2px;border-radius:2px;cursor:text;min-width:1.2em}'
    + '#peBody .proto-edit:hover{background:#fff5bf}'
    + '#peBody .proto-edit:focus{outline:2px solid #2f7de1;background:#eef6ff}'
    + '#peBody .proto-edit:empty:before{content:attr(data-placeholder);color:#7b8794;font-style:italic;font-weight:400}'
    + '@media print{html,body{background:#fff!important}body.proto-preview-open>*:not(#protoPrintRoot){display:none!important}body.proto-preview-open>#protoPrintRoot{display:block!important;width:auto!important;margin:0!important;padding:0!important;background:#fff!important}body.proto-preview-open #protoPrintRoot .proto-print-page{width:210mm!important;height:296.5mm!important;min-height:0!important;max-height:296.5mm!important;margin:0!important;box-shadow:none!important;overflow:hidden!important;break-inside:avoid;page-break-inside:avoid}body.proto-preview-open #protoPrintRoot .proto-print-page.landscape{width:297mm!important;height:209.5mm!important;min-height:0!important;max-height:209.5mm!important}body.proto-preview-open #protoPrintRoot .proto-print-page+.proto-print-page{break-before:page;page-break-before:always}}';
  root.document.head.appendChild(st);
}
async function openPreviewForCurrent(){
  const tpl = findTemplate(context.templateId);
  if (!tpl) return;
  const profile = P().active();
  const fields = Object.assign({app_version: (root.APP_CONFIG && root.APP_CONFIG.version) || ''}, context.fields);
  // подставляем профильные поля, если пустые
  const pv = profileValues(profile);
  for (const k of Object.keys(pv)) if (!fields[k]) fields[k] = pv[k];
  applySystemFields(fields);
  if (Object.prototype.hasOwnProperty.call(fields, 'pressure')) fields.pressure = pressureToKpaString(fields.pressure, context.pressureUnit || 'kPa');
  ensurePreviewDialog();
  const body = pvdlg.querySelector('#pvBody');
  const note = pvdlg.querySelector('#pvNote');
  if (note) note.textContent = 'Подготовка предпросмотра…';
  root.document.body.classList.add('proto-preview-open');
  if (!pvdlg.open) { try { pvdlg.showModal(); } catch (e) { pvdlg.setAttribute('open', ''); } }
  const wantsCalc = (tpl.placeholders || []).includes('calc_images_block') && context.includeCalcImages !== false;
  const calcImages = wantsCalc ? await calcImagesFor(context.entries, true, context.includeCalcCaptions !== false) : [];
  const previewHtml = previewPageHtml(tpl, fields, context.tables, profile, calcImages);
  body.innerHTML = previewHtml;
  let printRoot = root.document.getElementById('protoPrintRoot');
  if (!printRoot) {
    printRoot = root.document.createElement('div');
    printRoot.id = 'protoPrintRoot';
    printRoot.setAttribute('aria-hidden', 'true');
    root.document.body.appendChild(printRoot);
  }
  ensurePreviewPageStyle(tpl);
  const prefs = loadPreviewPrefs();
  const stampUrl = profile && profile.images && profile.images.stamp_image ? profile.images.stamp_image : '';
  const stampSpec = await stampSpecFor(stampUrl);
  const cbPage = pvdlg.querySelector('#pvPageNumbers'), cbDoc = pvdlg.querySelector('#pvDocNumber'), cbStamp = pvdlg.querySelector('#pvStampAllPages');
  if (cbPage) cbPage.checked = prefs.pageNumbers !== false;
  if (cbDoc) cbDoc.checked = prefs.docNumber !== false;
  if (cbStamp) { cbStamp.checked = prefs.stampAllPages !== false; cbStamp.disabled = !stampSpec; }
  await renderPreviewDocument({tpl, fields, prefs, previewHtml, stampSpec});
  if (note) note.textContent = ANDROID_APP()
    ? 'Сохраните страницы в PNG или сформируйте DOCX. Ориентация: A4 ' + (tpl.orientation === 'landscape' ? 'альбомная' : 'портретная') + '. Файлы сохраняются в папку Download.'
    : 'Печать или «Сохранить как PDF» в диалоге печати; также доступно сохранение PNG. Ориентация: A4 ' + (tpl.orientation === 'landscape' ? 'альбомная' : 'портретная') + '. В диалоге печати браузера отключите его собственные верхние/нижние колонтитулы.';
}
let editState = null, editTimer = null, editComposing = false;
function ensureEditDialog(){
  if (edlg) return edlg;
  ensureStyle();
  edlg = root.document.createElement('dialog');
  edlg.id = 'protoEditDialog'; edlg.className = 'proto-dialog';
  edlg.innerHTML = '<div class="proto-shell no-toolbar"><div class="proto-head"><h2>Просмотр и редактирование</h2><button type="button" data-peclose aria-label="Закрыть">✕</button></div>'
    + '<div class="proto-body" id="peBody" style="background:#e5e7eb"></div>'
    + '<div class="proto-actions"><span class="sp" id="peNote">Кликните по значению поля или ячейке и введите текст. Правки применяются к форме кнопкой «Применить».</span><button type="button" id="peCancel">Отмена</button><button type="button" id="peApply" class="p">Применить</button><button type="button" id="pePng">Сохранить PNG</button><button type="button" id="pePrint">Печать / сохранить PDF</button><button type="button" id="peDocx">Сформировать DOCX</button></div></div>';
  root.document.body.appendChild(edlg);
  edlg.addEventListener('click', e => { if (e.target === edlg || (e.target.closest && e.target.closest('[data-peclose]'))) cancelEdit(); });
  edlg.addEventListener('close', () => {
    if (edlg.open) return;
    if (editTimer) { clearTimeout(editTimer); editTimer = null; }
    editState = null; editComposing = false;
    if (!(pvdlg && pvdlg.open)) root.document.body.classList.remove('proto-preview-open');
  });
  const body = edlg.querySelector('#peBody');
  body.addEventListener('input', e => {
    const el = e.target.closest && e.target.closest('.proto-edit'); if (!el) return;
    updateEditDraftFromEl(el);
    if (!editComposing) scheduleEditRerender();
  });
  body.addEventListener('keydown', e => {
    if (e.key !== 'Enter') return;
    const el = e.target.closest && e.target.closest('.proto-edit'); if (!el) return;
    e.preventDefault();
    if (el.classList.contains('proto-edit-multiline')) {
      insertEditPlainText('\n');
      updateEditDraftFromEl(el);
      scheduleEditRerender();
    } else el.blur();
  });
  body.addEventListener('paste', e => {
    const el = e.target.closest && e.target.closest('.proto-edit'); if (!el) return;
    e.preventDefault();
    const cd = e.clipboardData || root.clipboardData;
    const text = cd ? cd.getData('text/plain') : '';
    if (text) insertEditPlainText(text.replace(/\r\n?/g, '\n'));
    updateEditDraftFromEl(el);
    scheduleEditRerender();
  });
  body.addEventListener('compositionstart', () => { editComposing = true; });
  body.addEventListener('compositionend', e => {
    editComposing = false;
    const el = e.target.closest && e.target.closest('.proto-edit');
    if (el) updateEditDraftFromEl(el);
    scheduleEditRerender();
  });
  edlg.querySelector('#peCancel').addEventListener('click', cancelEdit);
  edlg.querySelector('#peApply').addEventListener('click', applyEdit);
  const pePngBtn = edlg.querySelector('#pePng'), pePrintBtn = edlg.querySelector('#pePrint');
  if (ANDROID_APP()) {
    if (pePrintBtn) pePrintBtn.hidden = true;
    if (pePngBtn) pePngBtn.classList.add('p');
  }
  pePngBtn.addEventListener('click', saveEditPng);
  pePrintBtn.addEventListener('click', printEditDocument);
  edlg.querySelector('#peDocx').addEventListener('click', generateEditDocx);
  return edlg;
}
function editableText(el){
  if (!el) return '';
  let out = '';
  const walk = node => {
    if (node.nodeType === 3) { out += node.nodeValue || ''; return; }
    if (node.nodeType !== 1) return;
    const tag = node.tagName;
    if (tag === 'BR') { out += '\n'; return; }
    const block = /^(DIV|P|LI)$/.test(tag);
    if (block && out && !out.endsWith('\n')) out += '\n';
    for (const ch of Array.from(node.childNodes)) walk(ch);
    if (block && out && !out.endsWith('\n')) out += '\n';
  };
  for (const ch of Array.from(el.childNodes)) walk(ch);
  out = out.replace(/\u00a0/g, ' ').replace(/\u200b/g, '');
  return out.trim() ? out : '';
}
function insertEditPlainText(text){
  const sel = root.getSelection ? root.getSelection() : root.document.getSelection();
  if (!sel || !sel.rangeCount) return;
  const range = sel.getRangeAt(0);
  range.deleteContents();
  const node = root.document.createTextNode(text);
  range.insertNode(node);
  range.setStartAfter(node);
  range.collapse(true);
  sel.removeAllRanges();
  sel.addRange(range);
}
function readEditFieldValue(key, slot){
  const body = edlg && edlg.querySelector('#peBody');
  if (!body) return '';
  return Array.from(body.querySelectorAll('[data-edit-field]'))
    .filter(el => el.getAttribute('data-edit-field') === key && (slot == null || el.getAttribute('data-edit-slot') === slot))
    .map(editableText).join('');
}
function updateEditDraftFromEl(el){
  if (!editState || !el) return;
  if (el.hasAttribute('data-edit-field')) {
    const k = el.getAttribute('data-edit-field');
    editState.fields[k] = readEditFieldValue(k, el.getAttribute('data-edit-slot'));
    return;
  }
  if (el.hasAttribute('data-edit-cell')) {
    const key = el.getAttribute('data-edit-cell'), col = el.getAttribute('data-edit-col'), ri = Number(el.getAttribute('data-edit-row'));
    const arr = editState.tables[key] || (editState.tables[key] = []);
    if (!arr[ri] || typeof arr[ri] !== 'object') arr[ri] = {};
    arr[ri][col] = editableText(el);
  }
}
function syncEditDraftFromDom(){
  if (!editState || !edlg) return;
  const body = edlg.querySelector('#peBody'); if (!body) return;
  const slots = {};
  body.querySelectorAll('[data-edit-field]').forEach(el => {
    const k = el.getAttribute('data-edit-field');
    if (!k) return;
    const s = el.getAttribute('data-edit-slot') || k;
    if (!slots[k]) slots[k] = new Set();
    slots[k].add(s);
  });
  for (const k of Object.keys(slots)) {
    if (slots[k].size === 1) editState.fields[k] = readEditFieldValue(k);
  }
  body.querySelectorAll('[data-edit-cell]').forEach(el => {
    const key = el.getAttribute('data-edit-cell'), col = el.getAttribute('data-edit-col'), ri = Number(el.getAttribute('data-edit-row'));
    const arr = editState.tables[key] || (editState.tables[key] = []);
    if (!arr[ri] || typeof arr[ri] !== 'object') arr[ri] = {};
    arr[ri][col] = editableText(el);
  });
}
function captureEditCaret(){
  if (!editState || !edlg) return null;
  const body = edlg.querySelector('#peBody'); if (!body) return null;
  const sel = root.getSelection ? root.getSelection() : root.document.getSelection();
  if (!sel || !sel.rangeCount) return null;
  const node = sel.anchorNode;
  let el = node && (node.nodeType === 1 ? node : node.parentElement);
  el = el && el.closest ? el.closest('.proto-edit') : null;
  if (!el || !body.contains(el)) return null;
  const info = {field: el.getAttribute('data-edit-field'), slot: el.getAttribute('data-edit-slot'), cell: el.getAttribute('data-edit-cell'), col: el.getAttribute('data-edit-col'), row: el.getAttribute('data-edit-row'), offset: 0};
  const r = root.document.createRange();
  r.selectNodeContents(el);
  try { r.setEnd(sel.anchorNode, sel.anchorOffset); } catch (e) { return null; }
  const local = r.toString().length;
  if (info.field) {
    const frags = Array.from(body.querySelectorAll('[data-edit-field]')).filter(x => x.getAttribute('data-edit-field') === info.field && x.getAttribute('data-edit-slot') === info.slot);
    const idx = frags.indexOf(el);
    let abs = 0;
    for (let i = 0; i < idx; i++) abs += editableText(frags[i]).length;
    info.offset = Math.max(0, abs + local);
  } else if (info.cell) {
    info.offset = local;
  }
  return info;
}
function setEditCaretAt(el, offset){
  const sel = root.getSelection ? root.getSelection() : root.document.getSelection();
  if (!sel) return;
  const range = root.document.createRange();
  let rem = Math.max(0, offset), placed = false;
  const walk = node => {
    if (placed) return;
    if (node.nodeType === 3) {
      const len = (node.nodeValue || '').length;
      if (rem <= len) { range.setStart(node, rem); range.collapse(true); placed = true; return; }
      rem -= len;
      return;
    }
    if (node.nodeType !== 1) return;
    for (const ch of Array.from(node.childNodes)) { if (placed) return; walk(ch); }
  };
  walk(el);
  if (!placed) { range.selectNodeContents(el); range.collapse(false); }
  sel.removeAllRanges();
  sel.addRange(range);
}
function restoreEditCaret(info){
  if (!info || !edlg) return;
  const body = edlg.querySelector('#peBody'); if (!body) return;
  let el = null;
  let off = info.offset || 0;
  if (info.field) {
    const frags = Array.from(body.querySelectorAll('[data-edit-field]')).filter(x => x.getAttribute('data-edit-field') === info.field && (!info.slot || x.getAttribute('data-edit-slot') === info.slot));
    for (let i = 0; i < frags.length; i++) {
      const len = editableText(frags[i]).length;
      if (off <= len || i === frags.length - 1) { el = frags[i]; break; }
      off -= len;
    }
  } else if (info.cell) {
    el = Array.from(body.querySelectorAll('[data-edit-cell]')).find(x => x.getAttribute('data-edit-cell') === info.cell && x.getAttribute('data-edit-col') === info.col && x.getAttribute('data-edit-row') === info.row) || null;
  }
  if (!el) return;
  try { el.focus({preventScroll: true}); } catch (e) { el.focus(); }
  setEditCaretAt(el, off);
}
function scheduleEditRerender(){
  if (editTimer) clearTimeout(editTimer);
  editTimer = setTimeout(() => {
    editTimer = null;
    if (!editState || !edlg || !edlg.open) return;
    if (editComposing) { scheduleEditRerender(); return; }
    rerenderEditDocument(true);
  }, 500);
}
function updateEditFooters(){
  if (!editState || !edlg) return;
  const body = edlg.querySelector('#peBody'); if (!body) return;
  const pages = Array.from(body.querySelectorAll('.proto-print-page'));
  pages.forEach((page, idx) => {
    const footer = page.querySelector('.proto-page-footer'); if (!footer) return;
    const text = footer.querySelector('.proto-page-footer-text') || footer;
    text.textContent = previewFooterText(editState.tpl, editState.fields, editState.prefs, idx + 1, pages.length);
  });
}
async function rerenderEditDocument(restoreFocus){
  if (!editState || !edlg) return;
  const body = edlg.querySelector('#peBody'); if (!body) return;
  const st = editState;
  const caret = restoreFocus ? captureEditCaret() : null;
  const scroll = body.scrollTop;
  body.innerHTML = previewPageHtml(st.tpl, st.fields, st.tables, st.profile, st.calcImages, {edit: true});
  const slotCounts = {};
  body.querySelectorAll('[data-edit-field]').forEach(el => {
    const k = el.getAttribute('data-edit-field');
    const n = slotCounts[k] || 0;
    slotCounts[k] = n + 1;
    el.setAttribute('data-edit-slot', k + '#' + n);
  });
  await waitPreviewImages(body);
  const origPage = body.querySelector('.proto-print-page');
  if (origPage) paginatePreview(body, origPage, st.tpl, st.fields, st.prefs, st.stampSpec || null);
  positionPreviewStamps(body);
  const note = root.document.createElement('p');
  note.className = 'pv-screen-note';
  note.textContent = 'Кликните по значению поля или ячейке и введите текст (перенос строки — Enter). «Применить» переносит правки в форму, «Отмена» — отменяет их.';
  body.appendChild(note);
  updateEditFooters();
  body.scrollTop = scroll;
  if (restoreFocus) restoreEditCaret(caret);
}
async function openEditForCurrent(){
  const tpl = findTemplate(context.templateId);
  if (!tpl) return;
  const profile = P().active();
  const fields = Object.assign({app_version: (root.APP_CONFIG && root.APP_CONFIG.version) || ''}, context.fields);
  const pv = profileValues(profile);
  for (const k of Object.keys(pv)) if (!fields[k]) fields[k] = pv[k];
  applySystemFields(fields);
  const pressureUnit = context.pressureUnit || 'kPa';
  if (Object.prototype.hasOwnProperty.call(fields, 'pressure')) fields.pressure = pressureToKpaString(fields.pressure, pressureUnit);
  const tables = {};
  for (const spec of tpl.tables || []) {
    const rows = (context.tables[spec.key] || []).map(r => Object.assign({}, r || {}));
    renumberTableRows(spec, rows);
    tables[spec.key] = rows;
  }
  ensureEditDialog();
  ensurePreviewPageStyle(tpl);
  const note = edlg.querySelector('#peNote');
  const body = edlg.querySelector('#peBody');
  if (note) note.textContent = 'Подготовка документа…';
  body.innerHTML = '<p class="pv-screen-note">Подготовка документа…</p>';
  root.document.body.classList.add('proto-preview-open');
  if (!edlg.open) { try { edlg.showModal(); } catch (e) { edlg.setAttribute('open', ''); } }
  const wantsCalc = (tpl.placeholders || []).includes('calc_images_block') && context.includeCalcImages !== false;
  const calcImages = wantsCalc ? await calcImagesFor(context.entries, true, context.includeCalcCaptions !== false) : [];
  if (!edlg.open) return;
  const prefs = loadPreviewPrefs();
  const stampUrl = profile && profile.images && profile.images.stamp_image ? profile.images.stamp_image : '';
  const stampSpec = await stampSpecFor(stampUrl);
  if (!edlg.open) return;
  editState = {tpl, profile, fields, pressureUnit, tables, prefs, stampSpec, calcImages};
  await rerenderEditDocument(false);
  if (note) note.textContent = 'Кликните по значению поля или ячейке и введите текст. Правки применяются к форме кнопкой «Применить».';
}
function applyEdit(){
  if (!editState) return;
  if (editTimer) { clearTimeout(editTimer); editTimer = null; }
  syncEditDraftFromDom();
  const st = editState;
  const fields = Object.assign({}, context.fields);
  for (const k of Object.keys(st.fields)) fields[k] = st.fields[k];
  if (Object.prototype.hasOwnProperty.call(fields, 'pressure')) fields.pressure = convertPressureValue(st.fields.pressure, 'kPa', st.pressureUnit || 'kPa');
  context.fields = fields;
  context.tables = context.tables || {};
  for (const spec of st.tpl.tables || []) {
    const rows = (st.tables[spec.key] || []).map(r => Object.assign({}, r || {}));
    renumberTableRows(spec, rows);
    context.tables[spec.key] = rows;
  }
  context.pressureUnit = st.pressureUnit || 'kPa';
  context.loadedTemplateId = st.tpl.id;
  editState = null;
  if (edlg && edlg.open) closeModal(edlg);
  if (!(pvdlg && pvdlg.open)) root.document.body.classList.remove('proto-preview-open');
  renderProtocolForm(true);
  const statusEl = dlg && dlg.querySelector('#protoStatus');
  if (statusEl) statusEl.innerHTML = '<span class="proto-ok">Правки из просмотра применены к форме.</span>';
}
function cancelEdit(){
  if (editTimer) { clearTimeout(editTimer); editTimer = null; }
  editState = null;
  if (edlg && edlg.open) closeModal(edlg);
  if (!(pvdlg && pvdlg.open)) root.document.body.classList.remove('proto-preview-open');
}
async function printEditDocument(){
  if (!editState || !edlg) return;
  if (editTimer) { clearTimeout(editTimer); editTimer = null; await rerenderEditDocument(false); }
  syncEditDraftFromDom();
  const body = edlg.querySelector('#peBody'); if (!body) return;
  const st = editState;
  const printRoot = ensurePrintRoot();
  const pages = Array.from(body.querySelectorAll('.proto-print-page')).map(p => {
    const clone = p.cloneNode(true);
    clone.querySelectorAll('[data-edit-field="protocol_custom_title"]').forEach(el => { if (!editableText(el).trim()) el.textContent = st.tpl.title || ''; });
    clone.querySelectorAll('[data-edit-field="document_date"]').forEach(el => { if (!editableText(el).trim()) el.outerHTML = '«___» ______________ 20__ г.'; });
    clone.querySelectorAll('[data-edit-field="document_number"]').forEach(el => { if (!editableText(el).trim()) el.outerHTML = '__________'; });
    clone.querySelectorAll('[contenteditable]').forEach(el => { el.removeAttribute('contenteditable'); el.removeAttribute('data-placeholder'); });
    return clone.outerHTML;
  }).join('');
  printRoot.innerHTML = pages;
  await waitPreviewImages(printRoot);
  try { root.print(); } catch (e) { alert('Печать недоступна в этом окружении: ' + (e.message || e)); }
}
async function generateEditDocx(){
  if (!editState || !edlg) return;
  if (editTimer) { clearTimeout(editTimer); editTimer = null; }
  syncEditDraftFromDom();
  const st = editState;
  const note = edlg.querySelector('#peNote');
  if (note) note.textContent = 'Формирование DOCX…';
  const prepared = prepareDocxData(st.tpl, st.fields, st.tables, st.profile, 'kPa');
  await exportPreparedDocx(st.tpl, prepared, st.calcImages, note);
}
const SYSTEM_TOKENS = ['calc_summary_block', 'normative_basis_block', 'calc_images_block'];
function applySystemFields(fields){
  const summary = String(fields.result_summary || '').replace(/^[ \t]+/, '');
  const norm = fields.normative_basis || fields.normative_profile || '';
  fields.calc_summary_block = summary ? 'Расчётные данные (справочно):\n   ' + summary : '';
  fields.normative_basis_block = norm ? 'Нормативная основа: ' + norm : '';
  return fields;
}
function libraryEntries(){
  let journal = [];
  try { const a = JSON.parse(root.localStorage.getItem('jr') || '[]'); journal = Array.isArray(a) ? a : []; } catch (e) { journal = []; }
  return journal.concat(temperatureLibraryEntries());
}
function renderProtocolForm(keepScroll){
  const m = T(); const Dd = D();
  const previousScroll = keepScroll && dlg ? (dlg.querySelector('#protoBody')?.scrollTop || 0) : 0;
  const sel = dlg.querySelector('#protoTemplate');
  const tpl = findTemplate(sel.value); if (!tpl) return;
  context.templateId = tpl.id;
  const profile = P().active();
  const pv = profileValues(profile);
  const rf = recordFields(context.entries, profile);
  const images = (profile && profile.images) || {};
  // initialize fields: keep manual edits for the same template, otherwise profile + record prefilled
  const sameTemplate = context.loadedTemplateId === tpl.id && context.fields && typeof context.fields === 'object';
  const values = {};
  for (const name of tpl.placeholders || []) {
    const meta = fieldDef(name);
    if (sameTemplate && Object.prototype.hasOwnProperty.call(context.fields, name)) values[name] = context.fields[name];
    else if (meta.group === 'profile') values[name] = pv[name] || '';
    else if (meta.group === 'record') values[name] = rf[name] != null ? rf[name] : '';
    else values[name] = '';
  }
  if (!sameTemplate) {
    if (!values.protocol_number) values.protocol_number = P().peekNumber(profile && profile.id, 'protocol');
    if (!values.report_number) values.report_number = P().peekNumber(profile && profile.id, 'report');
    if (!values.document_number) values.document_number = P().peekNumber(profile && profile.id, 'memo');
    if (!values.document_date) values.document_date = recordDate(context.entries[0]);
    if (!values.report_date) values.report_date = recordDate(context.entries[0]);
    if ((tpl.placeholders || []).includes('calc_summary_block') || (tpl.placeholders || []).includes('normative_basis_block')) {
      for (const k of ['result_summary', 'normative_basis', 'normative_profile']) if (!values[k] && rf[k]) values[k] = rf[k];
    }
    values.contractor_name = values.contractor_name || (profile && (profile.contractor_name || profile.lab_name)) || '';
    if (tpl.id === 'temperaturnye_ispytaniya') {
      for (const k of ['engineer_name', 'engineer_position', 'contractor_name', 'assistant_name', 'chief_engineer_name', 'supervisor_name']) {
        if (!values[k] && rf[k]) values[k] = rf[k];
      }
    }
  }
  values.app_version = (root.APP_CONFIG && root.APP_CONFIG.version) || values.app_version || '';
  context.fields = values;
  context.profileId = profile ? profile.id : noProfileId();
  context.autoNumbers = {
    protocol_number: profile ? P().peekNumber(profile.id, 'protocol') : '',
    report_number: profile ? P().peekNumber(profile.id, 'report') : '',
    document_number: profile ? P().peekNumber(profile.id, 'memo') : ''
  };
  // tables init if not present
  const tables = {};
  for (const spec of tpl.tables || []) {
    const existing = context.tables[spec.key];
    if (Array.isArray(existing) && existing.length && context.loadedTemplateId === tpl.id) { renumberTableRows(spec, existing); tables[spec.key] = existing; continue; }
    const auto = autoRowsFor(tpl, spec, context.entries);
    if (auto.length) { renumberTableRows(spec, auto); tables[spec.key] = auto; continue; }
    const row = {};
    for (const col of spec.columns) {
      if (isTableNumCol(col)) row[col] = '1';
      else row[col] = '';
    }
    tables[spec.key] = [row];
  }
  context.loadedTemplateId = tpl.id;
  context.tables = tables;
  const tableTokens = new Set();
  for (const spec of tpl.tables || []) for (const c of spec.columns || []) tableTokens.add(c);
  const groups = ['profile', 'record', 'manual'];
  let html = `<p class="proto-note">Шаблон: <b>${esc(tpl.title)}</b> · ${esc(tpl.orientation === 'landscape' ? 'A4 альбомная' : 'A4 портретная')} · ГОСТ: ${esc((tpl.standards || []).join('; '))}. Проверки носят рекомендательный характер и не блокируют формирование.</p>`;
  if (!profile) html += '<div class="proto-warn"><b>Без профиля:</b> реквизиты организации, подписанты, подписи, печать, логотип и нумерация не подставляются. Поля можно заполнить вручную.</div>';
  if (context.entries.length) {
    html += `<div class="proto-ok"><b>Из расчёта (автоматически):</b> ${esc(context.entries.map(e => (e.n || 'запись') + (e.r ? ' — ' + e.r : '')).join('; ').slice(0, 700))}</div>`;
  }
  const byGroup = {profile: [], record: [], manual: []};
  for (const name of tpl.placeholders || []) {
    if (tableTokens.has(name)) continue;
    const meta = fieldDef(name);
    if (meta.group === 'image' || meta.group === 'system') continue;
    const g = byGroup[meta.group] ? meta.group : 'manual';
    byGroup[g].push(name);
  }
  for (const g of groups) {
    const list = byGroup[g];
    if (!list.length) continue;
    const mi = list.indexOf('memo_results'), mn = list.indexOf('memo_normative');
    if (mi > -1 && mn > -1 && mn < mi) { list[mn] = 'memo_results'; list[mi] = 'memo_normative'; }
    html += `<details class="proto-section" ${g === 'profile' ? '' : 'open'}><summary>${esc(fieldGroupLabel(g))} <span class="proto-chip ${g === 'record' ? 'auto' : g === 'manual' ? 'manual' : ''}">${g === 'record' ? 'из расчёта' : g === 'manual' ? 'вручную' : 'профиль'}</span></summary><div class="proto-section-body"><div class="proto-grid">`;
    for (const name of list) html += fieldInput(name, fieldDef(name).label || name, values[name]);
    html += '</div></div></details>';
  }
  const imgInfo = Dd.IMAGE_TOKENS;
  const imgKeys = Object.keys(imgInfo).filter(k => (tpl.placeholders || []).includes(k) || k === 'logo' || k === 'stamp_image');
  if (imgKeys.length) {
    html += `<details class="proto-section"><summary>Изображения из профиля</summary><div class="proto-section-body"><p class="proto-note">${imgKeys.map(k => esc((imgInfo[k] && imgInfo[k].name || k)) + ': ' + (images[k] ? 'задано' : 'не задано')).join(' · ')}. Логотип, подписи и печать настраиваются в «Реквизиты профилей…».</p></div></details>`;
  }
  const chartEntries = (context.entries || []).filter(e => e && e.chartHtml);
  if (chartEntries.length) {
    html += `<details class="proto-section" open><summary>Иллюстрации из расчётов <span class="proto-chip auto">${chartEntries.length}</span></summary><div class="proto-section-body">`
      + `<label class="proto-field" style="display:flex;align-items:center;gap:6px"><input type="checkbox" id="protoCalcImages" ${context.includeCalcImages !== false ? 'checked' : ''} style="width:auto"> Добавить схемы/графики из расчётов</label>`
      + `<label class="proto-field" style="display:flex;align-items:center;gap:6px"><input type="checkbox" id="protoCalcCaptions" ${context.includeCalcCaptions !== false ? 'checked' : ''} style="width:auto"> Подписи к рисункам</label>`
      + `<p class="proto-note">В документ попадут сохранённые в записях журнала схемы и графики: ${chartEntries.length} из ${(context.entries || []).length}. У записей без сохранённого графика иллюстраций нет (отметьте «график в протокол» при записи в журнал).</p>`
      + '</div></details>';
  }
  html += renderTableSection(tpl, context.tables);
  const body = dlg.querySelector('#protoBody'); body.innerHTML = html; body.scrollTop = keepScroll ? previousScroll : 0;
  const calcImagesCb = body.querySelector('#protoCalcImages');
  if (calcImagesCb) calcImagesCb.addEventListener('change', () => { context.includeCalcImages = calcImagesCb.checked; });
  const calcCaptionsCb = body.querySelector('#protoCalcCaptions');
  if (calcCaptionsCb) calcCaptionsCb.addEventListener('change', () => { context.includeCalcCaptions = calcCaptionsCb.checked; });
  const pressureUnitSel = body.querySelector('[data-proto-pressure-unit]');
  if (pressureUnitSel) pressureUnitSel.addEventListener('change', () => {
    const oldUnit = context.pressureUnit || 'kPa';
    const newUnit = pressureUnitSel.value;
    const inp = body.querySelector('[data-proto-field="pressure"]');
    const converted = convertPressureValue(inp ? inp.value : (context.fields.pressure || ''), oldUnit, newUnit);
    context.pressureUnit = newUnit;
    context.fields.pressure = converted;
    if (inp) inp.value = converted;
  });
  // bind field inputs
  body.querySelectorAll('[data-proto-field]').forEach(el => {
    const k = el.getAttribute('data-proto-field');
    el.addEventListener('input', () => { context.fields[k] = el.value; });
  });
  body.querySelectorAll('[data-proto-cell]').forEach(el => {
    const col = el.getAttribute('data-proto-cell');
    const rowEl = el.closest('tr');
    const rows = rowEl.parentNode.querySelectorAll('tr');
    const ri = Array.prototype.indexOf.call(rows, rowEl);
    const key = el.closest('details').querySelector('[data-proto-addrow]').getAttribute('data-proto-addrow');
    el.addEventListener('input', () => {
      const arr = context.tables[key] || (context.tables[key] = []);
      if (!arr[ri]) arr[ri] = {};
      arr[ri][col] = el.value;
    });
  });
  body.querySelectorAll('[data-proto-addrow]').forEach(btn => btn.addEventListener('click', () => {
    const key = btn.getAttribute('data-proto-addrow');
    const spec = (tpl.tables || []).find(s => s.key === key);
    const arr = context.tables[key] || (context.tables[key] = []);
    const row = {};
    (spec ? spec.columns : []).forEach(c => { row[c] = ''; });
    arr.push(row);
    renumberTableRows(spec, arr);
    renderProtocolForm(true);
  }));
  body.querySelectorAll('[data-proto-delrow]').forEach(btn => btn.addEventListener('click', () => {
    const key = btn.getAttribute('data-proto-delrow');
    const ri = Number(btn.getAttribute('data-row'));
    const spec = (tpl.tables || []).find(s => s.key === key);
    if (context.tables[key] && context.tables[key].length > 1) context.tables[key].splice(ri, 1);
    else if (context.tables[key]) context.tables[key] = [{}];
    renumberTableRows(spec, context.tables[key]);
    renderProtocolForm(true);
  }));
}
function warningsFor(tpl, fields, tables){
  const w = [];
  const critical = new Set(['protocol_number','report_number','document_number','measurement_date','report_date','document_date','lab_name','contractor_name','engineer_name']);
  let optionalMissing = 0, tableMissing = 0;
  for (const name of tpl.placeholders || []) {
    const meta = fieldDef(name);
    if (meta.group === 'image' || meta.group === 'system') continue;
    const inTable = (tpl.tables || []).some(s => (s.columns || []).includes(name));
    if (inTable) continue;
    const v = fields[name];
    if (v === undefined || v === null || String(v).trim() === '') {
      if (critical.has(name)) w.push('Не заполнено: ' + (meta.label || name));
      else optionalMissing++;
    }
  }
  for (const spec of tpl.tables || []) {
    for (const row of (tables[spec.key] || [])) {
      for (const c of spec.columns || []) {
        if (isTableNumCol(c)) continue;
        if (row[c] == null || String(row[c]).trim() === '') tableMissing++;
      }
    }
  }
  if (optionalMissing) w.push('Не заполнено необязательных полей: ' + optionalMissing);
  if (tableMissing) w.push('Пустых ячеек в таблицах: ' + tableMissing + ' (можно заполнить вручную в DOCX или в форме)');
  // мягкая проверка единиц по словарю ГОСТ 8.417
  const allowed = new Set(((T() && T().units) || []).map(u => String(u).toLowerCase()));
  const checkUnit = (val, label) => {
    const str = String(val || '');
    // Число и единица не должны быть частью идентификатора/слова (например, jr-...-8cxulj).
    const re = /(?<![A-Za-zА-Яа-яЁё0-9_-])(-?\d+(?:[.,]\d+)?)\s*([A-Za-zА-Яа-яЁё°²]+)(?![A-Za-zА-Яа-яЁё0-9_-])/g;
    let hit;
    while ((hit = re.exec(str))) {
      const u = hit[2].toLowerCase();
      if (!allowed.has(u) && !allowed.has(u.replace('²', '2'))) {
        const msg = 'Единица вне словаря ГОСТ 8.417: «' + hit[2] + '» (' + label + ')';
        if (!w.includes(msg)) w.push(msg);
      }
    }
  };
  const skipUnitField = name => /(summary|body|text|notes|basis|recommend|attachments|conclusion|subject|memo_|_id$|_number$|_date$|serial|address|contacts)/i.test(name);
  for (const name of tpl.placeholders || []) {
    if (!fields[name]) continue;
    if (skipUnitField(name)) continue;
    checkUnit(fields[name], fieldDef(name).label || name);
  }
  for (const spec of tpl.tables || []) for (const row of (tables[spec.key] || [])) for (const c of spec.columns || []) if (row[c]) checkUnit(row[c], fieldDef(c).label || c);
  return w;
}
function downloadBlobFallback(bytes, fileName, mime){
  try {
    const blob = new Blob([bytes], {type: mime || 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'});
    const url = URL.createObjectURL(blob), a = root.document.createElement('a');
    a.href = url; a.download = fileName; root.document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  } catch (e) { console.error(e); }
}
function protocolFileNameBase(tpl, fields){
  const f = fields || {};
  const base = tpl && tpl.kind === 'memo' ? (f.document_number || f.protocol_number || f.report_number || 'document')
    : tpl && tpl.kind === 'report' ? (f.report_number || f.protocol_number || f.document_number || 'document')
    : (f.protocol_number || f.report_number || f.document_number || 'document');
  return String(base || 'document').replace(/[\\/:*?"<>|]+/g, '_').slice(0, 120) || 'document';
}
function saveProtocolFile(fileName, bytes, mime){
  const api = root.EAPagePng;
  if (api && typeof api.saveBytes === 'function') return api.saveBytes(fileName, bytes, mime);
  return new Promise(function(resolve){
    downloadBlobFallback(bytes, fileName, mime);
    resolve({mode: 'download', path: '', fileName: fileName});
  });
}
function savedFileText(result, label){
  const api = root.EAPagePng;
  if (api && typeof api.describeSaved === 'function') return api.describeSaved(Array.isArray(result) ? result : [result], label);
  if (result && result.mode === 'native') return (label || 'Файл') + ' сохранён: ' + (result.path || result.fileName || '');
  return (label || 'Файл') + ' отправлен в загрузки браузера.';
}
function styleTextForPng(){
  const el = root.document && root.document.getElementById('protoPrintPageStyle');
  return el ? String(el.textContent || '') : '';
}
function prepareEditPageClone(clone, st){
  clone.querySelectorAll('[data-edit-field="protocol_custom_title"]').forEach(el => { if (!editableText(el).trim()) el.textContent = st.tpl.title || ''; });
  clone.querySelectorAll('[data-edit-field="document_date"]').forEach(el => { if (!editableText(el).trim()) el.textContent = '«___» ______________ 20__ г.'; });
  clone.querySelectorAll('[data-edit-field="document_number"]').forEach(el => { if (!editableText(el).trim()) el.textContent = '__________'; });
  clone.querySelectorAll('[contenteditable]').forEach(el => { el.removeAttribute('contenteditable'); el.removeAttribute('data-placeholder'); });
  return clone;
}
async function savePreviewPng(){
  if (!previewState || !pvdlg) return;
  const body = pvdlg.querySelector('#pvBody');
  const note = pvdlg.querySelector('#pvNote');
  const pages = body ? Array.from(body.querySelectorAll('.proto-print-page')) : [];
  const api = root.EAPagePng;
  if (!pages.length || !api || typeof api.saveElementsAsPng !== 'function') {
    if (note) note.textContent = 'Сохранение PNG недоступно: страницы предпросмотра не сформированы.';
    return;
  }
  try {
    if (note) note.textContent = 'Формирование PNG…';
    const saved = await api.saveElementsAsPng(pages, {
      fileNameBase: protocolFileNameBase(previewState.tpl, previewState.fields),
      css: styleTextForPng(),
      onProgress: (index, total) => { if (note) note.textContent = 'Формирование PNG: страница ' + index + ' из ' + total + '…'; }
    });
    if (note) note.textContent = savedFileText(saved, 'PNG');
  } catch (error) {
    if (note) note.textContent = 'Не удалось сохранить PNG: ' + (error && error.message || error);
  }
}
async function saveEditPng(){
  if (!editState || !edlg) return;
  if (editTimer) { clearTimeout(editTimer); editTimer = null; await rerenderEditDocument(false); }
  syncEditDraftFromDom();
  const st = editState;
  const body = edlg.querySelector('#peBody');
  const note = edlg.querySelector('#peNote');
  const pages = body ? Array.from(body.querySelectorAll('.proto-print-page')) : [];
  const api = root.EAPagePng;
  if (!pages.length || !api || typeof api.saveElementsAsPng !== 'function') {
    if (note) note.textContent = 'Сохранение PNG недоступно: страницы документа не сформированы.';
    return;
  }
  try {
    if (note) note.textContent = 'Формирование PNG…';
    const saved = await api.saveElementsAsPng(pages, {
      fileNameBase: protocolFileNameBase(st.tpl, st.fields),
      css: styleTextForPng(),
      transformClone: clone => prepareEditPageClone(clone, st),
      onProgress: (index, total) => { if (note) note.textContent = 'Формирование PNG: страница ' + index + ' из ' + total + '…'; }
    });
    if (note) note.textContent = savedFileText(saved, 'PNG');
  } catch (error) {
    if (note) note.textContent = 'Не удалось сохранить PNG: ' + (error && error.message || error);
  }
}
let autoNumberKind = 'protocol';
function prepareDocxData(tpl, fieldsIn, tablesIn, profile, pressureUnit){
  const fields = applySystemFields(Object.assign({app_version: (root.APP_CONFIG && root.APP_CONFIG.version) || ''}, fieldsIn || {}));
  fields.engineer_signature_set = '';
  const pvf = profileValues(profile);
  for (const k of Object.keys(pvf)) {
    if (fields[k] === undefined || fields[k] === null || String(fields[k]).trim() === '') fields[k] = pvf[k] || '';
  }
  if (Object.prototype.hasOwnProperty.call(fields, 'pressure')) fields.pressure = pressureToKpaString(fields.pressure, pressureUnit || 'kPa');
  const tables = {};
  for (const spec of tpl.tables || []) {
    const source = tablesIn && Array.isArray(tablesIn[spec.key]) ? tablesIn[spec.key] : [];
    const rows = source.map(r => Object.assign({}, r || {}));
    renumberTableRows(spec, rows);
    tables[spec.key] = rows;
  }
  return {fields, tables, warnings: warningsFor(tpl, fields, tables)};
}
async function exportPreparedDocx(tpl, prepared, calcImages, status){
  const profile = P().active();
  const fields = prepared.fields;
  let result;
  try {
    result = D().renderDocx(tpl.id, {fields, tables: prepared.tables, images: (profile && profile.images) || {}, calcImages: Array.isArray(calcImages) ? calcImages : []});
  } catch (e) {
    if (status) status.innerHTML = `<span class="proto-warn">Ошибка формирования: ${esc(e.message || e)}</span>`;
    return null;
  }
  const bytes = result.bytes;
  const fileName = protocolFileNameBase(tpl, fields) + '.docx';
  const warnings = prepared.warnings || [];
  const warningsHtml = warnings.length ? `<div class="proto-warn"><b>Предупреждения (не блокируют формирование):</b><br>${warnings.slice(0, 12).map(esc).join('<br>')}${warnings.length > 12 ? '<br>… ещё ' + (warnings.length - 12) : ''}</div>` : '';
  const showOk = savedPath => {
    if (!status) return;
    status.innerHTML = `<div class="proto-ok">${savedPath ? 'DOCX сохранён: <b>' + esc(savedPath) + '</b>' : 'DOCX сформирован: <b>' + esc(fileName) + '</b>'}. Проверьте предупреждения и при необходимости отредактируйте документ в Word/LibreOffice.</div>${warningsHtml}`;
  };
  Promise.resolve(saveProtocolFile(fileName, bytes, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'))
    .then(saved => showOk(saved && saved.mode === 'native' ? (saved.path || fileName) : ''))
    .catch(() => { downloadBlobFallback(bytes, fileName); showOk(''); });
  return {fileName, bytes, warnings};
}
async function generateDocx(){
  const tpl = findTemplate(context.templateId);
  if (!tpl) return;
  const status = dlg.querySelector('#protoStatus');
  if (status) status.textContent = 'Формирование документа…';
  const profile = P().active();
  const prepared = prepareDocxData(tpl, context.fields, context.tables, profile, context.pressureUnit || 'kPa');
  const wantsCalc = (tpl.placeholders || []).includes('calc_images_block') && context.includeCalcImages !== false;
  const calcImages = wantsCalc ? await calcImagesFor(context.entries, true, context.includeCalcCaptions !== false) : [];
  await exportPreparedDocx(tpl, prepared, calcImages, status);
}
function open(opts){
  const o = opts || {};
  ensureTemplateDataThen(() => {
    ensureDialog();
    const entries = o.entries || [];
    context = {entries, templateId: o.templateId || (o.universalOnly ? 'universalny_protokol' : suggestTemplate(entries)), tables: {}, fields: {}, loadedTemplateId: null, universalOnly: !!o.universalOnly, libraryOpts: o.libraryOpts || null, includeCalcImages: true, includeCalcCaptions: true, pressureUnit: 'kPa'};
    const backBtn = dlg.querySelector('#protoBack');
    if (backBtn) backBtn.textContent = context.libraryOpts ? '← Назад к выбору' : '← Назад';
    refreshTemplateSelect(context.templateId);
    const sel = dlg.querySelector('#protoTemplate');
    if (!sel.value) { const list = allTemplates(); if (list.length) sel.value = list[0].id; }
    context.templateId = sel.value;
    if (!dlg.open) { try { dlg.showModal(); } catch (e) { dlg.setAttribute('open', ''); } }
    renderProtocolForm();
  });
}
function ensureTemplateDataThen(cb){
  if (T() && root.EAProtocolTemplateData) { cb(); return; }
  D().ensureTemplateData(ok => {
    if (!ok || !T()) { alert('Не удалось загрузить шаблоны протоколов.'); return; }
    cb();
  });
}
/* ---------- профили ---------- */
function profileFieldLabel(f){
  const m = T();
  const map = {
    name: 'Название профиля (для выбора)', lab_name: 'Наименование организации / лаборатории', contractor_name: 'Подрядчик', default_customer_name: 'Заказчик по умолчанию', default_customer_inn: 'ИНН заказчика по умолчанию', company_name: 'Организация (техосмотр)',
    department_name: 'Подразделение / служба', workshop_or_section: 'Участок / цех', lab_address: 'Адрес организации',
    lab_contacts: 'Телефон / e-mail', lab_certificate: 'Свидетельство о регистрации ЭТЛ', lab_cert_date: 'Дата выдачи свидетельства',
    lab_cert_valid_until: 'Свидетельство действительно до', city: 'Город', engineer_position: 'Должность исполнителя',
    engineer_name: 'ФИО исполнителя', assistant_position: 'Должность помощника', assistant_name: 'ФИО помощника / второго исполнителя',
    chief_position: 'Должность утверждающего', chief_engineer_name: 'ФИО утверждающего / главного инженера',
    supervisor_position: 'Должность руководителя / мастера', supervisor_name: 'ФИО руководителя / мастера',
    approver_position: 'Должность согласующего', approver_name: 'ФИО согласующего', addressee_position: 'Должность адресата (в дательном падеже)',
    addressee_organization: 'Организация адресата (если пусто — из профиля)', addressee_name: 'ФИО адресата',
    memo_from: 'От (для шапки документов)', memo_from_position: 'Должность отправителя в шапке записки (родительный падеж)', memo_from_name: 'ФИО отправителя в шапке записки (родительный падеж)'
  };
  return map[f] || (m && m.fields[f] && m.fields[f].label) || f;
}
function resizeImage(file, maxDim){
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onerror = () => reject(new Error('Не удалось прочитать файл изображения.'));
    fr.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Файл не является изображением.'));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale)), h = Math.max(1, Math.round(img.height * scale));
        const cv = root.document.createElement('canvas'); cv.width = w; cv.height = h;
        const ctx = cv.getContext('2d'); ctx.drawImage(img, 0, 0, w, h);
        const isPng = /png|webp/i.test(file.type || '');
        resolve(cv.toDataURL(isPng ? 'image/png' : 'image/jpeg', 0.86));
      };
      img.src = fr.result;
    };
    fr.readAsDataURL(file);
  });
}
function refreshFormAfterProfileDialog(){
  if (!dlg || !dlg.open || !context || !context.templateId) return;
  const tpl = findTemplate(context.templateId); if (!tpl) return;
  const nextProfile = P().active();
  const nextId = nextProfile ? nextProfile.id : noProfileId();
  if ((context.profileId || '') === nextId) return;
  const prevId = context.profileId || '';
  const prevProfile = prevId && prevId !== noProfileId() ? P().get(prevId) : null;
  const prevRf = recordFields(context.entries, prevProfile);
  const nextRf = recordFields(context.entries, nextProfile);
  const nextPv = profileValues(nextProfile);
  const fields = Object.assign({}, context.fields || {});
  const placeholders = tpl.placeholders || [];
  for (const name of placeholders) {
    if (fieldDef(name).group === 'profile') fields[name] = nextPv[name] || '';
  }
  for (const k of ['customer_name', 'customer_inn', 'contractor_name']) {
    if (!placeholders.includes(k)) continue;
    const cur = String(fields[k] || '').trim();
    const oldVal = String(prevRf[k] || '').trim();
    if (!cur || cur === oldVal) fields[k] = nextRf[k] || '';
  }
  const auto = context.autoNumbers || {};
  for (const [k, kind] of [['protocol_number', 'protocol'], ['report_number', 'report'], ['document_number', 'memo']]) {
    if (!placeholders.includes(k)) continue;
    const cur = String(fields[k] || '').trim();
    const oldAuto = String(auto[k] || '').trim();
    if (!cur || cur === oldAuto) fields[k] = nextProfile ? P().peekNumber(nextProfile.id, kind) : '';
  }
  context.fields = fields;
  context.loadedTemplateId = tpl.id;
  renderProtocolForm(true);
}
let mpdlg = null;
function mainProfileForEdit(){
  const active = P().active();
  return active || (P().list()[0] || null);
}
function ensureMainProfileDialog(){
  if (mpdlg) return mpdlg;
  ensureStyle();
  mpdlg = root.document.createElement('dialog');
  mpdlg.id = 'mainProfileDialog'; mpdlg.className = 'proto-dialog';
  mpdlg.innerHTML = '<div class="proto-shell"><div class="proto-head"><h2>Профиль</h2><button type="button" data-mpclose aria-label="Закрыть">✕</button></div>'
    + '<div class="proto-body" id="mpBody"></div>'
    + '<div class="proto-actions"><span class="sp" id="mpStatus"></span><button type="button" id="mpSave" class="p">Сохранить профиль</button><button type="button" data-mpclose>Закрыть</button></div></div>';
  root.document.body.appendChild(mpdlg);
  mpdlg.addEventListener('click', e => { if (e.target === mpdlg || (e.target.closest && e.target.closest('[data-mpclose]'))) closeModal(mpdlg); });
  mpdlg.querySelector('#mpSave').addEventListener('click', saveMainProfileForm);
  return mpdlg;
}
function renderMainProfileForm(){
  if (!mpdlg) return;
  const p = mainProfileForEdit();
  const body = mpdlg.querySelector('#mpBody');
  const saveBtn = mpdlg.querySelector('#mpSave');
  const statusEl = mpdlg.querySelector('#mpStatus');
  if (saveBtn) saveBtn.disabled = !p;
  if (statusEl) statusEl.textContent = '';
  if (!p) {
    body.innerHTML = '<div class="proto-note" style="padding:12px">Основной профиль не найден.</div>';
    return;
  }
  const imgField = function(key, label){
    const src = p.images && p.images[key] ? p.images[key] : '';
    return '<div class="proto-field"><span>' + esc(label) + '</span>'
      + '<input type="file" accept="image/png,image/jpeg,image/webp" data-mp-img="' + esc(key) + '">'
      + (src
        ? '<div style="display:flex;align-items:center;gap:8px;margin-top:6px"><img src="' + esc(src) + '" alt="" style="max-width:80px;max-height:40px;border:1px solid currentColor;border-radius:4px;background:#fff;padding:2px"><button type="button" data-mp-imgclear="' + esc(key) + '">Очистить</button></div>'
        : '<span class="proto-note">не задано</span>')
      + '</div>';
  };
  body.innerHTML = '<p class="proto-note" style="margin-top:0">Основной пользователь и организация. Эти данные подставляются в протоколы, служебные записки и схемы. В схемах из ФИО используется только фамилия (первое слово), а также организация, подпись и печать.</p>'
    + '<div class="proto-grid">'
      + '<label class="proto-field wide"><span>Организация</span><input data-mp="lab_name" maxlength="160" value="' + esc(p.lab_name || '') + '"></label>'
      + '<label class="proto-field wide"><span>ФИО</span><input data-mp="engineer_name" maxlength="120" value="' + esc(p.engineer_name || '') + '"></label>'
      + '<label class="proto-field wide"><span>Должность</span><input data-mp="engineer_position" maxlength="120" value="' + esc(p.engineer_position || '') + '"></label>'
      + '<label class="proto-field wide"><span>От (для шапки документов)</span><input data-mp="memo_from" maxlength="160" placeholder="например: инженера Иванова И.И." value="' + esc(p.memo_from || '') + '"></label>'
    + '</div>'
    + '<p class="proto-note">Поле «От» выводится в шапке служебной записки и документов после слова «от»; если оно пустое, используются должность и ФИО из профиля.</p>'
    + '<div class="proto-grid">' + imgField('engineer_signature', 'Подпись') + imgField('stamp_image', 'Печать') + imgField('logo', 'Логотип') + '</div>'
    + '<p class="proto-note">Дополнительные подписанты и остальные реквизиты протоколов остаются в «Реквизиты профилей…».</p>';
  body.querySelectorAll('[data-mp-img]').forEach(inp => inp.addEventListener('change', async () => {
    const key = inp.getAttribute('data-mp-img'); const file = inp.files && inp.files[0]; if (!file) return;
    try {
      const dataUrl = await resizeImage(file, key === 'stamp_image' ? 520 : 420);
      const cur = mainProfileForEdit(); if (!cur) return;
      const next = JSON.parse(JSON.stringify(cur));
      next.images = next.images || {};
      next.images[key] = dataUrl;
      P().save(next);
      renderMainProfileForm();
      const st = mpdlg.querySelector('#mpStatus'); if (st) st.textContent = 'Изображение сохранено';
    } catch (err) { alert(err.message || err); }
  }));
  body.querySelectorAll('[data-mp-imgclear]').forEach(btn => btn.addEventListener('click', () => {
    const key = btn.getAttribute('data-mp-imgclear');
    const cur = mainProfileForEdit(); if (!cur) return;
    const next = JSON.parse(JSON.stringify(cur));
    if (next.images) delete next.images[key];
    P().save(next);
    renderMainProfileForm();
  }));
  body.scrollTop = 0;
}
function saveMainProfileForm(){
  if (!mpdlg) return;
  const cur = mainProfileForEdit(); if (!cur) return;
  const next = JSON.parse(JSON.stringify(cur));
  mpdlg.querySelectorAll('[data-mp]').forEach(el => { next[el.getAttribute('data-mp')] = el.value; });
  const saved = P().save(next);
  if (!P().active()) P().setActive(saved.id);
  renderMainProfileForm();
  const st = mpdlg.querySelector('#mpStatus'); if (st) st.textContent = 'Профиль сохранён';
}
function openMainProfile(){
  ensureMainProfileDialog(); renderMainProfileForm();
  if (!mpdlg.open) { try { mpdlg.showModal(); } catch (e) { mpdlg.setAttribute('open', ''); } }
}
function ensureProfileDialog(){
  if (pdlg) return pdlg;
  ensureStyle();
  pdlg = root.document.createElement('dialog');
  pdlg.id = 'protocolProfilesDialog'; pdlg.className = 'proto-dialog';
  pdlg.innerHTML = '<div class="proto-shell"><div class="proto-head"><h2>Реквизиты профилей для протоколов</h2><button type="button" data-pclose aria-label="Закрыть">✕</button></div>'
    + '<div class="proto-toolbar"><select id="ppSelect" aria-label="Профиль"></select><button type="button" id="ppNew">+ Новый профиль</button><button type="button" id="ppDelete">Удалить</button><button type="button" id="ppExport">Экспорт JSON</button><button type="button" id="ppImport">Импорт JSON</button><input type="file" id="ppFile" accept="application/json,.json" hidden></div>'
    + '<div class="proto-body" id="ppBody"></div>'
    + '<div class="proto-actions"><span class="sp" id="ppStatus"></span><button type="button" id="ppSave" class="p">Сохранить профиль</button><button type="button" data-pclose>Закрыть</button></div></div>';
  root.document.body.appendChild(pdlg);
  pdlg.addEventListener('click', e => { if (e.target === pdlg || (e.target.closest && e.target.closest('[data-pclose]'))) closeModal(pdlg); });
  pdlg.addEventListener('close', () => {
    refreshFormAfterProfileDialog();
    if (libdlg && libdlg.open) renderLibraryBody();
  });
  pdlg.querySelector('#ppSelect').addEventListener('change', () => { P().setActive(pdlg.querySelector('#ppSelect').value); renderProfileForm(); });
  pdlg.querySelector('#ppNew').addEventListener('click', () => { const p = P().create('Новый профиль'); P().setActive(p.id); renderProfileForm(); });
  pdlg.querySelector('#ppDelete').addEventListener('click', () => {
    const p = P().active(); if (!p) return;
    if (!confirm('Удалить профиль «' + p.name + '»?')) return;
    if (!P().remove(p.id)) { alert('Нельзя удалить единственный профиль.'); return; }
    renderProfileForm();
  });
  pdlg.querySelector('#ppExport').addEventListener('click', () => {
    const status = pdlg.querySelector('#ppStatus');
    const bytes = new TextEncoder().encode(JSON.stringify(P().exportData(), null, 2));
    saveProtocolFile('electroassist-protocol-profiles.json', bytes, 'application/json')
      .then(saved => { if (status) status.textContent = savedFileText(saved, 'Профили JSON'); })
      .catch(err => { if (status) status.textContent = 'Не удалось сохранить JSON: ' + (err && err.message || err); });
  });
  pdlg.querySelector('#ppImport').addEventListener('click', () => pdlg.querySelector('#ppFile').click());
  pdlg.querySelector('#ppFile').addEventListener('change', async e => {
    const file = e.target.files && e.target.files[0]; if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      const res = P().importData(data);
      if (!res.ok) { alert(res.error); return; }
      renderProfileForm(); const st = pdlg.querySelector('#ppStatus'); if (st) st.textContent = 'Импортировано профилей: ' + res.count;
    } catch (err) { alert('Не удалось прочитать JSON: ' + err.message); }
    e.target.value = '';
  });
  pdlg.querySelector('#ppSave').addEventListener('click', saveProfileForm);
  return pdlg;
}
function fillSelect(){
  const sel = pdlg.querySelector('#ppSelect'); const list = P().list(); const act = P().active(); const none = noProfileId();
  sel.innerHTML = `<option value="${esc(none)}">Без профиля</option>` + list.map(p => `<option value="${esc(p.id)}">${esc(p.name || 'Профиль')}</option>`).join('');
  sel.value = act ? act.id : none;
}
function renderProfileForm(){
  const p = P().active();
  fillSelect();
  const body = pdlg.querySelector('#ppBody');
  const saveBtn = pdlg.querySelector('#ppSave');
  const delBtn = pdlg.querySelector('#ppDelete');
  const statusEl = pdlg.querySelector('#ppStatus');
  if (saveBtn) saveBtn.disabled = !p;
  if (delBtn) delBtn.disabled = !p;
  if (!p) {
    if (statusEl) statusEl.textContent = 'Режим без профиля: реквизиты не подставляются.';
    body.innerHTML = '<div class="proto-note" style="padding:12px"><b>Без профиля.</b> Реквизиты организации, подписанты, подписи, печать, логотип и нумерация не подставляются в документы — поля формы останутся пустыми, пока вы не выберете профиль или не заполните их вручную. Сохранённые профили остаются в списке выше.</div>';
    body.scrollTop = 0;
    return;
  }
  if (statusEl) statusEl.textContent = '';
  const m = T();
  const groups = [
    ['Организация / лаборатория', ['name','lab_name','contractor_name','default_customer_name','default_customer_inn','company_name','department_name','workshop_or_section','lab_address','lab_contacts','lab_certificate','lab_cert_date','lab_cert_valid_until','city']],
    ['Подписанты', ['engineer_position','engineer_name','assistant_position','assistant_name','chief_position','chief_engineer_name','supervisor_position','supervisor_name','approver_position','approver_name','addressee_position','addressee_organization','addressee_name']],
    ['От для шапки документов', ['memo_from'], 'Если поле заполнено, в шапке служебной записки выводится одной строкой после «от». Если пусто — используются поля ниже или подписант.'],
    ['Шапка служебной записки «от» (необязательно)', ['memo_from_position','memo_from_name'], 'Указываются в родительном падеже для строки «от …» в шапке записки. Если поле пустое, подставляется должность или ФИО исполнителя из блока подписи.']
  ];
  let html = '';
  for (const [title, fields, note] of groups) {
    html += `<details class="proto-section" open><summary>${esc(title)}</summary><div class="proto-section-body">${note ? `<p class="proto-note">${esc(note)}</p>` : ''}<div class="proto-grid">`;
    for (const f of fields) html += `<label class="proto-field${f === 'name' || /address|contacts/.test(f) ? ' wide' : ''}"><span>${esc(profileFieldLabel(f))}</span><input type="text" data-pp="${f}" value="${esc(p[f] || '')}"></label>`;
    html += '</div></div></details>';
  }
  html += '<details class="proto-section" open><summary>Логотип, подписи и печать</summary><div class="proto-section-body"><p class="proto-note">Изображения сохраняются локально в профиле; можно загрузить PNG/JPG. Если изображение не задано, соответствующее место в документе остаётся пустым. Подпись каждого подписанта задаётся отдельно.</p>'
    + '<div class="proto-grid">' + P().IMAGE_KEYS.map(k => `<div class="proto-field"><span>${esc((D().IMAGE_TOKENS[k] && D().IMAGE_TOKENS[k].name === 'signature' ? 'Подпись' : D().IMAGE_TOKENS[k] && D().IMAGE_TOKENS[k].name === 'stamp' ? 'Печать' : D().IMAGE_TOKENS[k] && D().IMAGE_TOKENS[k].name === 'logo' ? 'Логотип' : k) + ' — ' + (profileFieldLabel(k) || k))}</span><input type="file" accept="image/png,image/jpeg,image/webp" data-pp-img="${esc(k)}"><span class="proto-note">${p.images && p.images[k] ? 'задано ✓ ' : 'не задано '}<button type="button" data-pp-imgclear="${esc(k)}">Очистить</button></span></div>`).join('') + '</div></div></details>';
  const num = p.numbering || {};
  html += '<details class="proto-section"><summary>Нумерация</summary><div class="proto-section-body"><div class="proto-grid">'
    + ['protocol','report','memo'].map(kind => `<div class="proto-field"><span>${kind === 'protocol' ? 'Протоколы' : kind === 'report' ? 'Отчёты' : 'Служебные записки'} — префикс / следующий номер</span><div style="display:flex;gap:6px"><input type="text" data-pp-num="${kind}:prefix" value="${esc((num[kind] && num[kind].prefix) || 'EA')}"><input type="number" min="1" data-pp-num="${kind}:next" value="${esc((num[kind] && num[kind].next) || 1)}"></div></div>`).join('')
    + '</div></div></details>';
  body.innerHTML = html; body.scrollTop = 0;
  // image previews simple clear/upload
  body.querySelectorAll('[data-pp-img]').forEach(inp => inp.addEventListener('change', async () => {
    const k = inp.getAttribute('data-pp-img'); const file = inp.files && inp.files[0]; if (!file) return;
    try {
      const dataUrl = await resizeImage(file, k === 'logo' ? 700 : 420);
      const cur = P().active(); cur.images = cur.images || {}; cur.images[k] = dataUrl; P().save(cur); renderProfileForm();
    } catch (e) { alert(e.message || e); }
  }));
  body.querySelectorAll('[data-pp-imgclear]').forEach(btn => btn.addEventListener('click', () => {
    const k = btn.getAttribute('data-pp-imgclear'); const cur = P().active(); if (cur.images) delete cur.images[k]; P().save(cur); renderProfileForm();
  }));
}
function saveProfileForm(){
  const p = P().active(); if (!p) return;
  const next = JSON.parse(JSON.stringify(p));
  pdlg.querySelectorAll('[data-pp]').forEach(el => { next[el.getAttribute('data-pp')] = el.value; });
  pdlg.querySelectorAll('[data-pp-num]').forEach(el => {
    const [kind, key] = el.getAttribute('data-pp-num').split(':');
    next.numbering = next.numbering || {}; next.numbering[kind] = next.numbering[kind] || {prefix: 'EA', next: 1};
    next.numbering[kind][key] = key === 'next' ? Math.max(1, Math.floor(Number(el.value) || 1)) : el.value;
  });
  P().save(next);
  const st = pdlg.querySelector('#ppStatus'); if (st) st.textContent = 'Профиль сохранён';
  fillSelect();
}
let libdlg = null;
function ensureLibraryDialog(){
  if (libdlg) return libdlg;
  ensureStyle();
  libdlg = root.document.createElement('dialog');
  libdlg.id = 'protocolLibraryDialog'; libdlg.className = 'proto-dialog';
  libdlg.innerHTML = '<div class="proto-shell"><div class="proto-head"><h2>Протоколы и документы</h2><button type="button" class="wiki-help" data-wiki-guide="protocols" aria-label="Справка по журналу, протоколам и документам" title="Как работает журнал, протоколы и шаблоны">?</button><button type="button" data-libclose aria-label="Закрыть">✕</button></div>'
    + '<div class="proto-toolbar"><select id="libProfile" aria-label="Профиль реквизитов"></select><button type="button" id="libProfiles">Реквизиты профилей…</button></div>'
    + '<div class="proto-body" id="libBody"></div>'
    + '<div class="proto-actions"><button type="button" id="libBack">← Назад</button><span class="sp" id="libStatus">Выберите форму документа. Проверки ГОСТ носят рекомендательный характер.</span><button type="button" data-libclose>Закрыть</button></div></div>';
  root.document.body.appendChild(libdlg);
  libdlg.addEventListener('click', e => { if (e.target === libdlg || (e.target.closest && e.target.closest('[data-libclose]'))) closeModal(libdlg); });
  libdlg.querySelector('#libProfiles').addEventListener('click', openProfiles);
  libdlg.querySelector('#libBack').addEventListener('click', () => {
    const fromJournal = !!(libContext.opts && (libContext.opts.fromJournal || libContext.opts.universalOnly));
    closeModal(libdlg);
    if (fromJournal) {
      const jl = root.document.getElementById('jl');
      if (jl) jl.click();
    }
  });
  libdlg.querySelector('#libProfile').addEventListener('change', () => { P().setActive(libdlg.querySelector('#libProfile').value); renderLibraryBody(); });
  libdlg.addEventListener('click', e => {
    const card = e.target.closest && e.target.closest('[data-lib-template]');
    if (!card) return;
    const id = card.getAttribute('data-lib-template');
    const entries = selectedLibraryEntries();
    const universalOnly = !!libContext.opts.universalOnly;
    const libraryOpts = libContext.opts;
    closeModal(libdlg);
    open({entries, templateId: id, universalOnly, libraryOpts});
  });
  return libdlg;
}
let libContext = {opts: {}, entries: []};
function selectedLibraryEntries(){
  if (libContext.opts.entries && libContext.opts.entries.length) return libContext.opts.entries;
  const ids = [...libdlg.querySelectorAll('[data-lib-record]:checked')].map(x => x.getAttribute('data-lib-record')).filter(Boolean);
  if (!ids.length) return [];
  return libraryEntries().filter(e => ids.includes(String(e.jid ?? '')));
}
function renderLibraryBody(){
  const body = libdlg.querySelector('#libBody');
  const list = P().list(), act = P().active(), none = noProfileId();
  const sel = libdlg.querySelector('#libProfile');
  sel.innerHTML = `<option value="${esc(none)}">Без профиля</option>` + list.map(p => `<option value="${esc(p.id)}">${esc(p.name || 'Профиль')}</option>`).join('');
  sel.value = act ? act.id : none;
  const opts = libContext.opts || {};
  const backBtn = libdlg.querySelector('#libBack');
  if (backBtn) backBtn.textContent = (opts.fromJournal || opts.universalOnly) ? '← Назад в журнал' : '← Назад';
  const entries = opts.entries || [];
  const universal = [
    ['universalny_protokol', 'Универсальный протокол', 'Подтверждение расчёта и ручные измерения: таблица результатов, приборы, подписи.'],
    ['universalny_tehotchet', 'Технический отчёт / заключение', 'Обоснование расчёта и вывода: исходные данные, нормативная основа, результаты, рекомендации.'],
    ['universalnaya_zapiska', 'Служебная записка', 'Краткая внутренняя записка: кому, от кого, тема, результаты расчёта и вывод.']
  ];
  let html = act
    ? `<p class="proto-note">Все формы — A4, с логотипом, подписями всех подписантов и печатью из профиля. Предупреждения по ГОСТ не блокируют формирование.</p>`
    : `<p class="proto-note"><b>Без профиля.</b> Реквизиты организации, подписанты, подписи, печать и логотип не подставляются — поля документа останутся пустыми, пока вы не заполните их вручную или не выберете профиль.</p>`;
  if (entries.length) {
    html += `<div class="proto-ok"><b>Выбранные записи журнала (${entries.length}):</b> ${esc(entries.map(e => e.n || 'запись').join('; ').slice(0, 700))}</div>`;
  } else if (!opts.fromJournal) {
    const all = libraryEntries();
    if (all.length) {
      html += `<details class="proto-section"><summary>Заполнить из записей журнала и температурных испытаний (необязательно) <span class="proto-chip auto">из расчёта</span></summary><div class="proto-section-body"><p class="proto-note">Можно отметить одну или несколько записей — общие поля, результаты расчёта и таблицы температурного протокола подставятся автоматически; проверьте данные перед формированием.</p><div style="max-height:190px;overflow:auto;border:1px solid var(--bd);border-radius:8px;padding:6px">`
        + all.slice(0, 100).map(e => `<label style="display:flex;gap:7px;align-items:flex-start;padding:4px 2px;font-size:12px"><input type="checkbox" data-lib-record="${esc(String(e.jid ?? ''))}"><span><b>${esc(e.n || 'запись')}</b>${e.entryType === 'temperature' ? ' <small style="color:var(--ac)">· температурное испытание</small>' : ''}${e.r ? '<br><small style="color:var(--mu)">' + esc(String(e.r).slice(0, 180)) + '</small>' : ''}</span></label>`).join('')
        + `</div>${all.length > 100 ? '<p class="proto-note">Показаны первые 100 записей; для остальных используйте журнал.</p>' : ''}</div></details>`;
    } else {
      html += '<p class="proto-note">Журнал пока пуст — можно заполнить документ вручную.</p>';
    }
  }
  html += '<h3 style="margin:12px 0 6px">Универсальные документы</h3><div class="proto-grid">';
  for (const [id, title, desc] of universal) html += `<button type="button" data-lib-template="${id}" style="text-align:left;padding:12px;border:1px solid var(--bd);border-radius:10px;background:var(--bg);color:var(--tx);cursor:pointer"><b>${esc(title)}</b><br><small style="color:var(--mu)">${esc(desc)}</small></button>`;
  html += '</div>';
  const built = allTemplates().filter(t => !UNIVERSAL_IDS.includes(t.id));
  if (!opts.universalOnly && built.length) {
    const special = built.filter(t => !t.custom), custom = built.filter(t => t.custom);
    html += `<details class="proto-section"><summary>Специальные протоколы (${special.length}) <span class="proto-chip manual">ручные измерения</span></summary><div class="proto-section-body"><p class="proto-note">Специализированные ГОСТ-формы. Для температурных записей протокол температурных испытаний заполняет таблицы фаз, охлаждения и TCR автоматически; остальные измерения вводятся вручную.</p><div class="proto-grid">`;
    for (const t of special) html += `<button type="button" data-lib-template="${esc(t.id)}" style="text-align:left;padding:8px 10px;border:1px solid var(--bd);border-radius:8px;background:var(--bg);color:var(--tx);cursor:pointer;font-size:12px">${esc(t.title)}<br><small style="color:var(--mu)">${esc(t.orientation === 'landscape' ? 'A4 альбомная' : 'A4 портретная')}</small></button>`;
    html += '</div></div></details>';
    if (custom.length) {
      html += `<details class="proto-section"><summary>Пользовательские шаблоны (${custom.length})</summary><div class="proto-section-body"><div class="proto-grid">`;
      for (const t of custom) html += `<button type="button" data-lib-template="${esc(t.id)}" style="text-align:left;padding:8px 10px;border:1px solid var(--bd);border-radius:8px;background:var(--bg);color:var(--tx);cursor:pointer;font-size:12px">${esc(t.title)}</button>`;
      html += '</div></div></details>';
    }
  } else if (opts.universalOnly) {
    html += '<p class="proto-note">Специальные протоколы доступны через кнопку «Протоколы» в шапке приложения.</p>';
  }
  body.innerHTML = html; body.scrollTop = 0;
}
function openLibrary(opts){
  const o = opts || {};
  ensureTemplateDataThen(() => {
    ensureLibraryDialog();
    libContext = {opts: o, entries: o.entries || []};
    renderLibraryBody();
    if (!libdlg.open) { try { libdlg.showModal(); } catch (e) { libdlg.setAttribute('open', ''); } }
  });
}
function openProfiles(){
  ensureTemplateDataThen(() => {
    ensureProfileDialog(); renderProfileForm();
    if (!pdlg.open) { try { pdlg.showModal(); } catch (e) { pdlg.setAttribute('open', ''); } }
  });
}
function closeAll(){ closeModal(dlg); closeModal(pdlg); closeModal(mpdlg); closeModal(pvdlg); closeModal(edlg); closeModal(libdlg); }
function openTemperatureRecord(record){
  if (!record) return;
  closeAll();
  open({entries: [temperatureEntry(record)], templateId: 'temperaturnye_ispytaniya'});
}
const api = {open, openLibrary, openProfiles, openMainProfile, closeAll, suggestTemplate, recordFields, entryOutputs, autoRowsFor, isCalculationTable, profileValues, applySystemFields, warningsFor, temperatureEntry, openTemperatureRecord, renderDocx: (id, data) => D().renderDocx(id, data), previewPageHtml, pressureUnits: PRESSURE_UNITS, pressureToKpaString, convertPressureValue, smartQuotes};
root.EAProtocols = api;
if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
