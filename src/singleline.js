/* Генератор однолинейных схем щитов: чистая модель, валидация, JSON и SVG.
 * Один лист: схема сверху, таблица потребителей снизу, основная надпись
 * компактная (ГОСТ 2.104 форма 2а) или полная (форма 1). */
(function(root, factory){
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.EASingleLine = api;
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this), function(){
  'use strict';

  const SCHEMA_VERSION = 3;
  const MAX_GROUPS = 60;
  const MAX_FILE_BYTES = 2 * 1024 * 1024;
  const FORMATS = {
    A4: { w: 297, h: 210, label: 'A4' },
    A4P: { w: 210, h: 297, label: 'A4' },
    A3: { w: 420, h: 297, label: 'A3' }
  };
  const PHASES = ['L1', 'L2', 'L3'];
  const LINE_W = 0.4;
  const BUS_W = 0.8;
  const TITLE_W = 0.7;
  const TITLE_LINE_W = 0.35;

  function clean(value, max){
    return String(value === null || value === undefined ? '' : value)
      .replace(/[\u0000-\u001f\u007f]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, max || 120);
  }
  function has(obj, key){ return !!obj && Object.prototype.hasOwnProperty.call(obj, key); }
  function initial(obj, key, fallback){ return has(obj, key) ? clean(obj[key], 160) : fallback; }
  function parseNumber(value){
    const raw = String(value === null || value === undefined ? '' : value).replace(/\s+/g, '').replace(',', '.').trim();
    if (!raw || !/^[-+]?\d+(?:\.\d+)?$/.test(raw)) return null;
    const n = Number(raw);
    return Number.isFinite(n) ? n : null;
  }
  function fmtNumber(value, digits){
    if (value === null || value === undefined || !Number.isFinite(Number(value))) return '—';
    return Number(value).toFixed(digits === undefined ? 2 : digits).replace('.', ',');
  }
  function makeId(index){ return 'g' + (index + 1); }
  function autoPhase(phases, index){
    return Number(phases) === 1 ? 'L1' : PHASES[index % PHASES.length];
  }
  function defaultGroup(index, phases){
    const inputPhases = Number(phases) === 1 ? 1 : 3;
    const presets = [
      { load: 'Освещение', powerKw: '0.80', cosφ: '0.95', cable: 'ВВГнг(А)-LS 3×2,5' },
      { load: 'Розетки', powerKw: '1.50', cosφ: '0.95', cable: 'ВВГнг(А)-LS 3×2,5' },
      { load: 'Кондиционер', powerKw: '0.60', cosφ: '0.90', cable: 'ВВГнг(А)-LS 3×1,5' }
    ];
    const preset = presets[index] || { load: 'Группа ' + (index + 1), powerKw: '', cosφ: '0.95', cable: '' };
    return {
      id: makeId(index),
      planNo: String(index + 1),
      designation: 'QF' + (index + 2),
      type: 'ВА47-29',
      standard: 'ГОСТ IEC 60898-1-2020',
      rating: index === 0 ? '16' : '10',
      curve: 'C',
      phases: 1,
      phase: autoPhase(inputPhases, index),
      cable: preset.cable,
      cableLength: index === 0 ? '15' : (index === 1 ? '25' : '12'),
      laying: 'В лотке',
      load: preset.load,
      powerKw: preset.powerKw,
      cosφ: preset.cosφ,
      currentA: '',
      note: ''
    };
  }
  function todayDate(){
    const d = new Date();
    const p = function(n){ return String(n).padStart(2, '0'); };
    return p(d.getDate()) + '.' + p(d.getMonth() + 1) + '.' + d.getFullYear();
  }
  function defaultScheme(){
    return {
      schemaVersion: SCHEMA_VERSION,
      format: 'A4',
      frame: 'compact',
      elementsSheet: true,
      title: 'Щит распределительный. Схема электрическая однолинейная',
      code: 'ЭА.001',
      organization: '',
      litera: '',
      signatures: {
        developer: { surname: '', date: todayDate() },
        checker: { surname: '', date: '' },
        techControl: { surname: '', date: '' },
        normControl: { surname: '', date: '' },
        approver: { surname: '', date: '' }
      },
      panel: {
        show: false,
        designation: 'ЩР-1',
        type: '',
        demandFactor: '0.93',
        cosφ: '0.95'
      },
      input: {
        phases: 3,
        voltage: '400',
        frequency: '50',
        source: 'От ВРУ-1',
        cable: 'ВВГнг(А)-LS 5×6',
        showN: true,
        showPE: true,
        breaker: { designation: 'QF1', type: 'ВА47-29', standard: 'ГОСТ IEC 60898-1-2020', rating: '25', curve: 'C' },
        rcd: { show: false, designation: 'QD1', type: 'УЗО', standard: 'ГОСТ IEC 61008-1-2020', rating: '40', leakage: '30', showInputBreaker: true, curve: '' }
      },
      groups: [defaultGroup(0, 3), defaultGroup(1, 3), defaultGroup(2, 3)]
    };
  }

  function normalize(raw){
    const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    const inputRaw = src.input && typeof src.input === 'object' && !Array.isArray(src.input) ? src.input : {};
    const breakerRaw = inputRaw.breaker && typeof inputRaw.breaker === 'object' && !Array.isArray(inputRaw.breaker) ? inputRaw.breaker : {};
    const rcdRaw = inputRaw.rcd && typeof inputRaw.rcd === 'object' && !Array.isArray(inputRaw.rcd) ? inputRaw.rcd : {};
    const panelRaw = src.panel && typeof src.panel === 'object' && !Array.isArray(src.panel) ? src.panel : {};
    const sigRaw = src.signatures && typeof src.signatures === 'object' && !Array.isArray(src.signatures) ? src.signatures : {};
    function sigRole(raw, key){
      const item = raw[key] && typeof raw[key] === 'object' && !Array.isArray(raw[key]) ? raw[key] : {};
      return { surname: clean(item.surname, 40), date: clean(item.date, 10) };
    }
    const phases = Number(inputRaw.phases) === 1 ? 1 : 3;
    const showN = inputRaw.showN === false ? false : true;
    const showPE = inputRaw.showPE === false ? false : true;
    const sourceGroups = Array.isArray(src.groups) ? src.groups.slice(0, MAX_GROUPS) : [];
    const usedIds = new Set();
    const groups = sourceGroups.map(function(item, index){
      const g = item && typeof item === 'object' && !Array.isArray(item) ? item : {};
      let id = clean(g.id, 60) || makeId(index);
      if (usedIds.has(id)) id = makeId(index);
      while (usedIds.has(id)) id = id + '_' + index;
      usedIds.add(id);
      const gPhases = phases === 1 ? 1 : (Number(g.phases) === 3 ? 3 : 1);
      const rawPhase = clean(g.phase, 8);
      const phase = gPhases === 3 ? 'L1-L3' : (phases === 1 ? 'L1' : (PHASES.indexOf(rawPhase) >= 0 ? rawPhase : autoPhase(phases, index)));
      const gType = initial(g, 'type', 'ВА47-29') || '—';
      return {
        id: id,
        planNo: initial(g, 'planNo', String(index + 1)),
        designation: clean(g.designation, 20) || ('QF' + (index + 2)),
        type: gType,
        standard: initial(g, 'standard', defaultStandard(gType)) || defaultStandard(gType),
        rating: clean(g.rating, 12),
        curve: clean(g.curve, 8) || 'C',
        phases: gPhases,
        phase: phase,
        cable: clean(g.cable, 120),
        cableLength: clean(g.cableLength, 12),
        laying: clean(g.laying, 60),
        load: clean(g.load, 120),
        powerKw: clean(g.powerKw, 12),
        cosφ: initial(g, 'cosφ', '0.95') || '0.95',
        currentA: clean(g.currentA, 12),
        note: clean(g.note, 120)
      };
    });
    const frequency = clean(inputRaw.frequency, 12) || '50';
    const voltage = clean(inputRaw.voltage, 12) || (phases === 1 ? '230' : '400');
    const brType = initial(breakerRaw, 'type', 'ВА47-29') || '—';
    const rcdType = initial(rcdRaw, 'type', 'УЗО') || 'УЗО';
    const rcdDefaultDesignation = defaultRcdDesignation(rcdType);
    const rcdIsDiff = /диф/i.test(rcdType);
    const format = src.format === 'A3' ? 'A3' : (src.format === 'A4P' ? 'A4P' : 'A4');
    return {
      schemaVersion: SCHEMA_VERSION,
      format: format,
      frame: format === 'A4P' ? 'full' : (src.frame === 'full' ? 'full' : 'compact'),
      elementsSheet: src.elementsSheet !== false,
      title: clean(src.title, 160) || 'Схема электрическая однолинейная',
      code: clean(src.code, 60),
      organization: clean(src.organization, 120),
      litera: clean(src.litera, 10),
      signatures: {
        developer: sigRole(sigRaw, 'developer'),
        checker: sigRole(sigRaw, 'checker'),
        techControl: sigRole(sigRaw, 'techControl'),
        normControl: sigRole(sigRaw, 'normControl'),
        approver: sigRole(sigRaw, 'approver')
      },
      panel: {
        show: panelRaw.show === true,
        designation: initial(panelRaw, 'designation', 'ЩР-1'),
        type: clean(panelRaw.type, 80),
        demandFactor: initial(panelRaw, 'demandFactor', '0.93') || '0.93',
        cosφ: initial(panelRaw, 'cosφ', '0.95') || '0.95'
      },
      input: {
        phases: phases,
        voltage: voltage,
        frequency: frequency,
        source: initial(inputRaw, 'source', 'От ВРУ-1'),
        cable: initial(inputRaw, 'cable', phases === 3 ? 'ВВГнг(А)-LS 5×6' : 'ВВГнг(А)-LS 3×6'),
        showN: showN,
        showPE: showPE,
        breaker: {
          designation: clean(breakerRaw.designation, 20) || 'QF1',
          type: brType,
          standard: initial(breakerRaw, 'standard', defaultStandard(brType)) || defaultStandard(brType),
          rating: clean(breakerRaw.rating, 12),
          curve: clean(breakerRaw.curve, 8) || 'C'
        },
        rcd: {
          show: rcdRaw.show === true,
          designation: clean(rcdRaw.designation, 20) || rcdDefaultDesignation,
          type: rcdType,
          standard: initial(rcdRaw, 'standard', defaultStandard(rcdType)) || defaultStandard(rcdType),
          rating: clean(rcdRaw.rating, 12),
          leakage: clean(rcdRaw.leakage, 12),
          showInputBreaker: rcdIsDiff ? (rcdRaw.showInputBreaker !== false) : true,
          curve: rcdIsDiff ? (clean(rcdRaw.curve, 8) || 'C') : ''
        }
      },
      groups: groups
    };
  }

  function maxGroups(format, frame){
    return MAX_GROUPS;
  }
  function schemeCapacity(format){
    if (format === 'A3') return 24;
    if (format === 'A4P') return 8;
    return 9;
  }
  function nextDesignation(groups, prefix){
    const used = new Set();
    if (prefix !== 'QF') used.add('QF1');
    (groups || []).forEach(function(g){
      const d = clean(g && g.designation, 20);
      if (d) used.add(d);
    });
    let n = 2;
    while (used.has('QF' + n)) n += 1;
    return 'QF' + n;
  }
  function inputPhaseVoltage(voltage){
    const v = String(voltage || '').replace(',', '.').trim();
    if (v === '400') return '230';
    if (v === '380') return '220';
    if (v === '230') return '230';
    const n = Number(v);
    if (Number.isFinite(n) && n > 0) return String(Math.round(n / Math.sqrt(3)));
    return '230';
  }
  function inputDescriptor(raw){
    const s = normalize(raw);
    const freq = s.input.frequency || '50';
    const code = (s.input.phases === 1 ? '1' : '3') + (s.input.showN ? 'N' : '') + (s.input.showPE ? 'PE' : '') + '~';
    if (s.input.phases === 1) return code + ' ' + freq + ' Гц ' + s.input.voltage + ' В';
    const volt = s.input.showN ? (inputPhaseVoltage(s.input.voltage) + '/' + s.input.voltage) : s.input.voltage;
    return code + ' ' + freq + ' Гц ' + volt + ' В';
  }
  function phaseLabel(raw, group){
    const s = normalize(raw);
    if (s.input.phases === 1) return 'L';
    if (Number(group && group.phases) === 3) return 'L1-L3';
    const ch = String(group && group.phase || 'L1');
    return PHASES.indexOf(ch) >= 0 ? ch : 'L1';
  }
  function circuitLabel(raw, group, index){
    const s = normalize(raw);
    const g = group || {};
    const digits = String(g.planNo || '').replace(/\D/g, '');
    const num = digits || String((index || 0) + 1);
    if (s.input.phases === 1) return 'L' + num;
    if (Number(g.phases) === 3) return 'L1' + num + '/L2' + num + '/L3' + num;
    const ph = PHASES.indexOf(g.phase) >= 0 ? g.phase : 'L1';
    return ph + num;
  }
  function inputPoles(raw){ return normalize(raw).input.phases === 3 ? 3 : 1; }
  function groupPoles(group){ return Number(group && group.phases) === 3 ? 3 : 1; }
  function defaultStandard(type){
    const t = clean(type, 120).toLowerCase();
    if (!t || t === '—') return 'ТУ изготовителя';
    if (/диф|авдт/.test(t)) return 'ГОСТ IEC 61009-1-2020';
    if (/узо|вдт/.test(t)) return 'ГОСТ IEC 61008-1-2020';
    if (/^ва\s*\d|автомат|автоматическ/.test(t)) return 'ГОСТ IEC 60898-1-2020';
    return 'ТУ изготовителя';
  }
  function defaultRcdDesignation(type){
    return /диф/i.test(clean(type, 120)) ? 'QFD1' : 'QD1';
  }
  function rcdReplacesInputValue(s){
    return !!(s && s.input && s.input.rcd && s.input.rcd.show &&
      /диф/i.test(clean(s.input.rcd.type, 120)) && s.input.rcd.showInputBreaker === false);
  }
  function rcdReplacesInput(raw){
    return rcdReplacesInputValue(normalize(raw));
  }
  function apparatusName(item){
    const type = clean(item && item.type, 120);
    const base = (!type || type === '—') ? 'Автоматический выключатель' :
      (/автомат|выключател|узо/i.test(type) ? type : 'Автоматический выключатель ' + type);
    const parts = [base];
    if (item && item.rating) parts.push(clean(item.rating, 12) + ' А');
    if (item && item.curve) parts.push(clean(item.curve, 8));
    if (item && item.leakage) parts.push('IΔn ' + clean(item.leakage, 12) + ' мА');
    const standard = clean(item && item.standard, 120);
    if (standard) parts.push('(' + standard + ')');
    return parts.join(' ').replace(/\s+/g, ' ').trim();
  }
  function elementListCode(raw){
    const s = normalize(raw);
    return (s.code ? s.code + ' ' : '') + 'ПЭ3';
  }
  function surnameOnly(name){
    const raw = clean(name, 120);
    if (!raw) return '';
    const first = raw.split(/\s+/)[0] || '';
    return first.replace(/^[.,;:]+|[.,;:]+$/g, '').slice(0, 40);
  }
  function productName(title){
    const full = clean(title, 160);
    /* Отдельное предложение «. Схема …» — название документа, а не изделия;
     * внутри фразы вроде «Щитовая схема управления» слово не отрезаем. */
    const cut = full.replace(/\s*[.,;]\s*Схема(?=\s|[.,;]|$)[\s\S]*$/, '').trim();
    return cut || full;
  }

  function groupPower(g){ return parseNumber(g && g.powerKw); }
  function groupCurrent(raw, g){
    const s = normalize(raw);
    const group = g || {};
    const manual = parseNumber(group.currentA);
    if (manual !== null) return manual;
    const p = parseNumber(group.powerKw);
    if (p === null) return null;
    const cos = Math.min(1, Math.max(0.01, parseNumber(group.cosφ) === null ? 0.95 : parseNumber(group.cosφ)));
    if (s.input.phases === 3 && Number(group.phases) === 3) {
      const u = parseNumber(s.input.voltage) || 400;
      return p * 1000 / (Math.sqrt(3) * u * cos);
    }
    const u = s.input.phases === 3 ? (parseNumber(inputPhaseVoltage(s.input.voltage)) || 230) : (parseNumber(s.input.voltage) || 230);
    return p * 1000 / (u * cos);
  }
  function panelMetrics(raw){
    const s = normalize(raw);
    let pu = null;
    s.groups.forEach(function(g){
      const p = groupPower(g);
      if (p !== null) pu = (pu === null ? 0 : pu) + p;
    });
    const kc = parseNumber(s.panel.demandFactor) === null ? 1 : parseNumber(s.panel.demandFactor);
    const cos = Math.min(1, Math.max(0.01, parseNumber(s.panel.cosφ) === null ? 0.95 : parseNumber(s.panel.cosφ)));
    const pp = pu === null ? null : pu * kc;
    let ir = null;
    if (pp !== null) {
      const u = s.input.phases === 3 ? (parseNumber(s.input.voltage) || 400) : (parseNumber(s.input.voltage) || 230);
      ir = pp * 1000 / ((s.input.phases === 3 ? Math.sqrt(3) : 1) * u * cos);
    }
    return { pu: pu, pp: pp, ir: ir, kc: kc, cos: cos };
  }

  function validShortDate(value){
    if (!value) return true;
    const m = /^(\d{2})\.(\d{2})\.(\d{2}|\d{4})$/.exec(value);
    if (!m) return false;
    const d = Number(m[1]), mo = Number(m[2]), y = Number(m[3]);
    if (mo < 1 || mo > 12 || d < 1) return false;
    const leap = (y % 4) === 0;
    const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    return d <= days[mo - 1];
  }
  function validate(raw){
    const s = normalize(raw);
    const errors = [];
    const limit = maxGroups(s.format, s.frame);
    if (s.groups.length > limit) {
      errors.push('Допускается не более ' + limit + ' отходящих групп на схему.');
    }
    const seen = new Map();
    const designations = [];
    if (!rcdReplacesInputValue(s)) designations.push(s.input.breaker.designation);
    if (s.input.rcd.show) designations.push(s.input.rcd.designation);
    designations.concat(s.groups.map(function(g){ return g.designation; })).forEach(function(d){
      if (!d) return;
      seen.set(d, (seen.get(d) || 0) + 1);
    });
    const dup = [];
    seen.forEach(function(count, designation){ if (count > 1) dup.push(designation); });
    if (dup.length) errors.push('Повторяются обозначения аппаратов: ' + dup.join(', ') + '.');
    if (!rcdReplacesInputValue(s) && s.input.breaker.rating && !/^\d+(?:[.,]\d+)?$/.test(s.input.breaker.rating)) errors.push('Номинал вводного автомата должен быть числом.');
    if (s.input.rcd.rating && !/^\d+(?:[.,]\d+)?$/.test(s.input.rcd.rating)) errors.push('Номинал УЗО/дифавтомата должен быть числом.');
    if (s.input.rcd.leakage && !/^\d+(?:[.,]\d+)?$/.test(s.input.rcd.leakage)) errors.push('Дифференциальный ток УЗО/дифавтомата должен быть числом.');
    [
      ['developer', 'Дата разработавшего'],
      ['checker', 'Дата проверившего'],
      ['techControl', 'Дата тех. контроля'],
      ['normControl', 'Дата нормоконтроля'],
      ['approver', 'Дата утвердившего']
    ].forEach(function(item){
      if (!validShortDate(s.signatures[item[0]].date)) errors.push(item[1] + ' должна быть в формате ДД.ММ.ГГ или ДД.ММ.ГГГГ.');
    });
    if (parseNumber(s.input.voltage) === null) errors.push('Напряжение ввода должно быть числом.');
    if (parseNumber(s.panel.demandFactor) === null) errors.push('Коэффициент спроса Кс должен быть числом.');
    if (parseNumber(s.panel.cosφ) === null || parseNumber(s.panel.cosφ) <= 0 || parseNumber(s.panel.cosφ) > 1) errors.push('cosφ щита должен быть числом от 0 до 1.');
    s.groups.forEach(function(g, index){
      if (g.rating && !/^\d+(?:[.,]\d+)?$/.test(g.rating)) errors.push('Номинал группы ' + (index + 1) + ' должен быть числом.');
      if (g.powerKw && parseNumber(g.powerKw) === null) errors.push('Мощность группы ' + (index + 1) + ' должна быть числом.');
      if (parseNumber(g.cosφ) === null || parseNumber(g.cosφ) <= 0 || parseNumber(g.cosφ) > 1) errors.push('cosφ группы ' + (index + 1) + ' должен быть числом от 0 до 1.');
      if (g.currentA && parseNumber(g.currentA) === null) errors.push('Ток группы ' + (index + 1) + ' должен быть числом.');
      if (g.cableLength && parseNumber(g.cableLength) === null) errors.push('Длина кабеля группы ' + (index + 1) + ' должна быть числом.');
    });
    return errors;
  }

  function exportJson(raw){
    return JSON.stringify(normalize(raw), null, 2) + '\n';
  }
  function importJson(text){
    try {
      if (typeof text !== 'string') throw new Error('Файл схемы пуст.');
      if (text.length > MAX_FILE_BYTES) throw new Error('Файл схемы слишком большой (максимум 2 МБ).');
      let parsed;
      try { parsed = JSON.parse(text); } catch (_) { throw new Error('Файл не является корректным JSON.'); }
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Ожидается объект схемы.');
      if (parsed.schemaVersion !== undefined && Number(parsed.schemaVersion) > SCHEMA_VERSION) {
        throw new Error('Версия файла схемы не поддерживается этой версией приложения.');
      }
      if (!Array.isArray(parsed.groups)) throw new Error('В файле нет списка отходящих групп.');
      const scheme = normalize(parsed);
      return { ok: true, scheme: scheme, errors: validate(scheme) };
    } catch (error) {
      return { ok: false, error: error && error.message ? error.message : String(error) };
    }
  }

  function esc(value){
    return String(value === null || value === undefined ? '' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
  }
  function f(n){
    const r = Math.round(Number(n) * 100) / 100;
    return String(Object.is(r, -0) ? 0 : r);
  }
  function line(x1, y1, x2, y2, width, extra){
    return '<line x1="' + f(x1) + '" y1="' + f(y1) + '" x2="' + f(x2) + '" y2="' + f(y2) + '" stroke="#000" stroke-width="' + f(width || LINE_W) + '"' + (extra ? ' ' + extra : '') + '/>';
  }
  function rect(x, y, w, h, width, fill){
    return '<rect x="' + f(x) + '" y="' + f(y) + '" width="' + f(w) + '" height="' + f(h) + '" fill="' + (fill || 'none') + '" stroke="#000" stroke-width="' + f(width || LINE_W) + '"/>';
  }
  function circle(x, y, r, fill, width){
    return '<circle cx="' + f(x) + '" cy="' + f(y) + '" r="' + f(r) + '" fill="' + (fill || 'none') + '" stroke="#000" stroke-width="' + f(width || LINE_W) + '"/>';
  }
  function ellipse(cx, cy, rx, ry, width, extra){
    return '<ellipse cx="' + f(cx) + '" cy="' + f(cy) + '" rx="' + f(rx) + '" ry="' + f(ry) + '" fill="none" stroke="#000" stroke-width="' + f(width || LINE_W) + '"' + (extra ? ' ' + extra : '') + '/>';
  }
  function isImageDataUrl(value){
    return typeof value === 'string' && /^data:image\/(?:png|jpe?g|webp);base64,[A-Za-z0-9+/=\s]+$/i.test(value);
  }
  function imageEl(x, y, w, h, href, extra){
    if (!isImageDataUrl(href)) return '';
    return '<image x="' + f(x) + '" y="' + f(y) + '" width="' + f(w) + '" height="' + f(h) + '" href="' + esc(href) + '" preserveAspectRatio="xMidYMid meet"' + (extra ? ' ' + extra : '') + '/>';
  }
  function stampOverlay(x0, y0, titleH, compact, href){
    if (!isImageDataUrl(href)) return '';
    const size = 34;
    const cx = x0 + 40;
    const cy = compact ? (y0 + titleH - size / 2) : (y0 + titleH / 2);
    return imageEl(cx - size / 2, cy - size / 2, size, size, href, 'data-stamp-image="1"');
  }
  function dot(x, y){
    return '<circle cx="' + f(x) + '" cy="' + f(y) + '" r="0.65" fill="#000"/>';
  }
  function path(d, width, extra){
    return '<path d="' + d + '" fill="none" stroke="#000" stroke-width="' + f(width || LINE_W) + '" stroke-linecap="round" stroke-linejoin="round"' + (extra ? ' ' + extra : '') + '/>';
  }
  function vLineWithHops(x, y1, y2, hops, width){
    const active = (hops || []).filter(function(y){ return y !== null && y > y1 + 1.3 && y < y2 - 1.3; }).sort(function(a, b){ return a - b; });
    const parts = [];
    let cur = y1;
    active.forEach(function(hy){
      parts.push(line(x, cur, x, hy - 1.2, width || LINE_W));
      parts.push(path('M ' + f(x) + ' ' + f(hy - 1.2) + ' A 1.2 1.2 0 0 1 ' + f(x) + ' ' + f(hy + 1.2), width || LINE_W));
      cur = hy + 1.2;
    });
    parts.push(line(x, cur, x, y2, width || LINE_W));
    return parts.join('');
  }
  function textCoord(part){
    const mx = part.match(/\bx="([-0-9.]+)"/), my = part.match(/\by="([-0-9.]+)"/);
    return mx && my ? { x: Number(mx[1]), y: Number(my[1]) } : null;
  }
  /* Текстовые объекты выносятся после графики и упорядочиваются по строкам
   * сверху вниз и слева направо: один <text> на подпись, читаемый порядок
   * в текстовом слое PDF. Разбираем уже собранную строку, чтобы захватить
   * тексты внутри составных фрагментов (основная надпись, таблица, УГО). */
  function orderSvgParts(parts){
    const source = parts.join('');
    const re = /<text\b[^>]*>[\s\S]*?<\/text>/g;
    const texts = [];
    let match;
    while ((match = re.exec(source))) texts.push(match[0]);
    const graphics = source.replace(re, '');
    texts.sort(function(a, b){
      const ka = textCoord(a), kb = textCoord(b);
      if (!ka || !kb) return 0;
      const bandA = Math.round(ka.y / 0.6), bandB = Math.round(kb.y / 0.6);
      if (bandA !== bandB) return bandA - bandB;
      if (Math.abs(ka.x - kb.x) > 0.01) return ka.x - kb.x;
      return ka.y - kb.y;
    });
    return graphics + texts.join('');
  }
  function text(x, y, value, opt){
    const o = opt || {};
    const attrs = 'x="' + f(x) + '" y="' + f(y) + '" font-size="' + f(o.size || 2.5) + '" text-anchor="' + (o.anchor || 'middle') + '" fill="' + (o.fill || '#000') + '"';
    return '<text ' + attrs + (o.weight ? ' font-weight="' + o.weight + '"' : '') + (o.extra ? ' ' + o.extra : '') + '>' + esc(value) + '</text>';
  }
  function vText(cx, cy, value, size){
    return '<text x="' + f(cx + size * 0.35) + '" y="' + f(cy) + '" font-size="' + f(size) + '" text-anchor="middle" fill="#000" transform="rotate(-90 ' + f(cx) + ' ' + f(cy) + ')">' + esc(value) + '</text>';
  }
  function wrapText(value, maxWidth, size, maxLines){
    const raw = clean(value, 200);
    if (!raw) return [];
    const charW = size * 0.52;
    const maxChars = Math.max(3, Math.floor(maxWidth / charW));
    const words = raw.split(' ');
    const lines = [];
    let current = '';
    function pushLong(word){
      while (word.length > maxChars) {
        if (current) { lines.push(current); current = ''; }
        lines.push(word.slice(0, maxChars));
        word = word.slice(maxChars);
      }
      current = word;
    }
    words.forEach(function(word){
      if (!current) { pushLong(word); return; }
      if ((current + ' ' + word).length <= maxChars) { current += ' ' + word; return; }
      lines.push(current);
      current = '';
      pushLong(word);
    });
    if (current) lines.push(current);
    const limit = Math.max(1, maxLines || 3);
    if (lines.length > limit) {
      const out = lines.slice(0, limit);
      out[out.length - 1] = out[out.length - 1].replace(/[.,;: ]+$/, '') + '…';
      return out;
    }
    return lines;
  }
  function textLines(lines, x, y, size, opt){
    const o = opt || {};
    const lh = o.lineHeight || size * 1.18;
    return lines.map(function(row, i){
      return text(x, y + i * lh, row, { size: size, anchor: o.anchor, weight: o.weight, fill: o.fill });
    }).join('');
  }

  /* Основные надписи по ГОСТ 2.104:
   * форма 1 — 185×55, форма 2 — 185×40, форма 2а — 185×15.
   * В формах 1 и 2 слева размещены таблица изменений и строки подписей
   * «Разраб.», «Пров.», «Т. контр.», «Н. контр.», «Утв.»;
   * в компактной форме 2а строк подписей нет. */
  function drawTitleBlock(s, x0, y0, options){
    const o = options || {};
    const displayCode = o.code !== undefined ? o.code : (s.code || '—');
    const parts = [];
    const sig = s.signatures || {};
    const dev = sig.developer || {};
    const chk = sig.checker || {};
    const tech = sig.techControl || {};
    const norm = sig.normControl || {};
    const appr = sig.approver || {};
    const staff = [
      ['Разраб.', dev.surname || '', dev.date || '', false, 'developer'],
      ['Пров.', chk.surname || '', chk.date || '', false, 'checker'],
      ['Т. контр.', tech.surname || '', tech.date || '', true, 'techControl'],
      ['Н. контр.', norm.surname || '', norm.date || '', true, 'normControl'],
      ['Утв.', appr.surname || '', appr.date || '', false, 'approver']
    ];
    const signatureImages = o.signatureImages || {};
    function changeHeader(rowTop){
      const headers = ['Изм.', 'Лист', '№ докум.', 'Подп.', 'Дата'];
      const centers = [3.5, 12.0, 28.5, 47.5, 60.0];
      const by = rowTop + 2.5 + 1.9 * 0.26;
      headers.forEach(function(h, i){
        parts.push(text(x0 + centers[i], by, h, { size: 1.9 }));
      });
    }
    function staffRow(rowTop, item){
      const by = rowTop + 2.5 + 2.2 * 0.26;
      parts.push(text(x0 + 1.5, by, item[0], { size: 2.2, anchor: 'start' }));
      if (item[1]) {
        const surnameLines = wrapText(item[1], 20.5, 2.2, 1);
        if (surnameLines.length) parts.push(text(x0 + 28.5, by, surnameLines[0], { size: 2.2 }));
      } else if (item[3]) {
        /* Необязательные строки контроля без данных показываем с прочерком. */
        parts.push(text(x0 + 28.5, by, '—', { size: 2.2 }));
      }
      if (item[2]) parts.push(text(x0 + 60.0, by, item[2], { size: 1.8 }));
      else if (item[3]) parts.push(text(x0 + 60.0, by, '—', { size: 1.8 }));
      const roleKey = item[4];
      if (roleKey && isImageDataUrl(signatureImages[roleKey])) {
        /* Подпись вписывается в графу «Подп.» (15×5 мм) без искажения пропорций. */
        parts.push(imageEl(x0 + 40.4, rowTop + 0.4, 14.2, 4.2, signatureImages[roleKey], 'data-signature-image="' + esc(roleKey) + '"'));
      }
    }

    if (o.form2) {
      /* ГОСТ 2.104, форма 2: первый лист текстового документа (185×40). */
      const w = 185, h = 40;
      parts.push(rect(x0, y0, w, h, TITLE_W));
      /* Левая часть: изменение (15 мм) + подписи (25 мм). */
      parts.push(line(x0 + 7, y0, x0 + 7, y0 + 15, TITLE_LINE_W));
      [17, 40, 55].forEach(function(dx){ parts.push(line(x0 + dx, y0, x0 + dx, y0 + 40, TITLE_LINE_W)); });
      parts.push(line(x0 + 65, y0, x0 + 65, y0 + 40, TITLE_W));
      [5, 10].forEach(function(dy){ parts.push(line(x0, y0 + dy, x0 + 65, y0 + dy, TITLE_LINE_W)); });
      parts.push(line(x0, y0 + 15, x0 + w, y0 + 15, TITLE_LINE_W));
      [20, 25, 30, 35].forEach(function(dy){ parts.push(line(x0, y0 + dy, x0 + 65, y0 + dy, TITLE_LINE_W)); });
      changeHeader(y0);
      staff.forEach(function(item, i){ staffRow(y0 + 15 + i * 5, item); });

      /* Правая часть: обозначение, название/организация, лит., лист, листов. */
      parts.push(line(x0 + 135, y0 + 15, x0 + 135, y0 + 40, TITLE_LINE_W));
      parts.push(line(x0 + 150, y0 + 15, x0 + 150, y0 + 25, TITLE_LINE_W));
      parts.push(line(x0 + 165, y0 + 15, x0 + 165, y0 + 25, TITLE_LINE_W));
      parts.push(line(x0 + 140, y0 + 20, x0 + 140, y0 + 25, TITLE_LINE_W));
      parts.push(line(x0 + 145, y0 + 20, x0 + 145, y0 + 25, TITLE_LINE_W));
      parts.push(line(x0 + 135, y0 + 20, x0 + 185, y0 + 20, TITLE_LINE_W));
      parts.push(line(x0 + 135, y0 + 25, x0 + 185, y0 + 25, TITLE_LINE_W));
      const codeLines = wrapText(displayCode, 110, 4.5, 1);
      parts.push(text(x0 + 125, y0 + 9.5, codeLines[0] || displayCode, { size: 4.5, weight: '700' }));
      parts.push(text(x0 + 142.5, y0 + 18.2, 'Лит.', { size: 2.1 }));
      parts.push(text(x0 + 157.5, y0 + 18.2, 'Лист', { size: 2.1 }));
      parts.push(text(x0 + 175.0, y0 + 18.2, 'Листов', { size: 2.1 }));
      parts.push(text(x0 + 142.5, y0 + 23.2, s.litera || '', { size: 2.3 }));
      parts.push(text(x0 + 157.5, y0 + 23.2, String(o.sheet || 1), { size: 2.3 }));
      parts.push(text(x0 + 175.0, y0 + 23.2, String(o.totalSheets || o.sheet || 1), { size: 2.3 }));
      const titleLines = wrapText(o.title || s.title, 62, 2.5, 2);
      const titleStart = titleLines.length > 1 ? y0 + 30.0 : y0 + 32.2;
      titleLines.forEach(function(lineText, i){ parts.push(text(x0 + 100, titleStart + i * 2.8, lineText, { size: 2.5 })); });
      const subLines = wrapText(o.subtitle || '', 62, 2.5, 1);
      if (subLines.length) parts.push(text(x0 + 100, y0 + 37.3, subLines[0], { size: 2.5, weight: '600' }));
      const orgLines = wrapText(s.organization || '', 46, 3.0, 2);
      if (orgLines.length) {
        const orgStart = orgLines.length > 1 ? y0 + 30.2 : y0 + 32.6;
        orgLines.forEach(function(lineText, i){ parts.push(text(x0 + 160, orgStart + i * 3.3, lineText, { size: 3.0 })); });
      }
      return parts.join('');
    }
    if (o.compact) {
      const w = 185, h = 15;
      const textDoc = true; /* Лист и Листов выводятся на каждом листе, включая форму 2а */
      parts.push(rect(x0, y0, w, h, TITLE_W));
      const colW = [7, 10, 23, 15, 10];
      let cx = x0;
      for (let i = 0; i < colW.length - 1; i++) { cx += colW[i]; parts.push(line(cx, y0, cx, y0 + h, TITLE_LINE_W)); }
      parts.push(line(x0, y0 + 5, x0 + 65, y0 + 5, TITLE_LINE_W));
      parts.push(line(x0, y0 + 10, x0 + 65, y0 + 10, TITLE_LINE_W));
      const headers = ['Изм.', 'Лист', '№ докум.', 'Подп.', 'Дата'];
      let hx = x0;
      for (let i = 0; i < headers.length; i++) {
        parts.push(text(hx + colW[i] / 2, y0 + 13.1, headers[i], { size: 2.0 }));
        hx += colW[i];
      }
      const rx = x0 + 65;
      parts.push(line(rx, y0, rx, y0 + h, TITLE_W));
      if (textDoc) parts.push(line(x0 + 165, y0, x0 + 165, y0 + h, TITLE_LINE_W));
      parts.push(line(x0 + 175, y0, x0 + 175, y0 + h, TITLE_W));
      const centerX = textDoc ? rx + 50 : rx + 55;
      const centerW = textDoc ? 92 : 102;
      if (o.subtitle) {
        parts.push(text(centerX, y0 + 5.3, displayCode, { size: textDoc ? 3.6 : 4.0, weight: '700' }));
        const titleLines = wrapText(o.title || s.title, centerW, textDoc ? 1.6 : 1.7, 1);
        if (titleLines.length) parts.push(text(centerX, y0 + 9.0, titleLines[0], { size: textDoc ? 1.6 : 1.7 }));
        const subLines = wrapText(o.subtitle, centerW, 2.1, 1);
        if (subLines.length) parts.push(text(centerX, y0 + 12.6, subLines[0], { size: textDoc ? 2.1 : 2.2, weight: '600' }));
      } else {
        parts.push(text(centerX, y0 + 6.5, displayCode, { size: 4.5, weight: '700' }));
        const titleLines = wrapText(o.title || s.title, centerW, 2.2, 1);
        if (titleLines.length) parts.push(text(centerX, y0 + 12.2, titleLines[0], { size: 2.2 }));
      }
      if (textDoc) {
        /* Текстовый документ: «Лист» и «Листов» на каждом листе (ГОСТ 2.104). */
        parts.push(text(x0 + 170, y0 + 3.6, 'Лист', { size: 1.7 }));
        parts.push(text(x0 + 170, y0 + 12.4, String(o.sheet || 1), { size: 4.0 }));
        parts.push(text(x0 + 180, y0 + 3.6, 'Листов', { size: 1.7 }));
        parts.push(text(x0 + 180, y0 + 12.4, String(o.totalSheets || o.sheet || 1), { size: 4.0 }));
      } else {
        parts.push(text(x0 + 180, y0 + 3.6, 'Лист', { size: 1.7 }));
        parts.push(text(x0 + 180, y0 + 12.4, String(o.sheet || 1), { size: 4.5 }));
      }
      return parts.join('');
    }

    /* ГОСТ 2.104, форма 1 (185×55). */
    const w = 185, h = 55;
    parts.push(rect(x0, y0, w, h, TITLE_W));
    parts.push(line(x0 + 7, y0, x0 + 7, y0 + 30, TITLE_LINE_W));
    [17, 40, 55].forEach(function(dx){ parts.push(line(x0 + dx, y0, x0 + dx, y0 + 55, TITLE_LINE_W)); });
    [5, 10, 15, 20, 25, 30, 35, 40, 45, 50].forEach(function(dy){ parts.push(line(x0, y0 + dy, x0 + 65, y0 + dy, TITLE_LINE_W)); });
    changeHeader(y0);
    staff.forEach(function(item, i){ staffRow(y0 + 30 + i * 5, item); });

    const rx = x0 + 65;
    parts.push(line(rx, y0, rx, y0 + h, TITLE_W));
    parts.push(line(rx, y0 + 15, x0 + w, y0 + 15, TITLE_LINE_W));
    parts.push(text(rx + 60, y0 + 10.4, displayCode, { size: 5, weight: '700' }));
    parts.push(line(rx, y0 + 35, x0 + w, y0 + 35, TITLE_LINE_W));
    parts.push(line(x0 + 135, y0 + 15, x0 + 135, y0 + 35, TITLE_LINE_W));
    parts.push(line(x0 + 145, y0 + 15, x0 + 145, y0 + 35, TITLE_LINE_W));
    parts.push(line(x0 + 160, y0 + 15, x0 + 160, y0 + 35, TITLE_LINE_W));
    parts.push(line(x0 + 135, y0 + 20, x0 + 185, y0 + 20, TITLE_LINE_W));
    const title = o.title || s.title;
    const titleLines = wrapText(title, 64, 3.5, 3);
    const titleStart = y0 + 25 - (titleLines.length - 1) * 1.9;
    parts.push(textLines(titleLines, x0 + 100, titleStart, 3.5));
    parts.push(text(x0 + 140, y0 + 18.6, 'Лит.', { size: 2.5 }));
    parts.push(text(x0 + 152.5, y0 + 18.6, 'Масса', { size: 2.5 }));
    parts.push(text(x0 + 172.5, y0 + 18.6, 'Масштаб', { size: 2.5 }));
    parts.push(text(x0 + 140, y0 + 28.3, s.litera || '—', { size: 3.5 }));
    /* Масса и масштаб для электрических схем не задаются — в штампе всегда «—». */
    parts.push(text(x0 + 152.5, y0 + 28.3, '—', { size: 3.5 }));
    parts.push(text(x0 + 172.5, y0 + 28.3, '—', { size: 3.5 }));
    parts.push(line(x0 + 135, y0 + 35, x0 + 135, y0 + 55, TITLE_LINE_W));
    parts.push(line(x0 + 160, y0 + 35, x0 + 160, y0 + 55, TITLE_LINE_W));
    parts.push(line(x0 + 135, y0 + 40, x0 + 185, y0 + 40, TITLE_LINE_W));
    const orgLines = wrapText(s.organization || '', 64, 3.5, 2);
    if (orgLines.length) {
      const orgStart = y0 + 46.5 - (orgLines.length - 1) * 1.8;
      parts.push(textLines(orgLines, x0 + 100, orgStart, 3.5));
    }
    parts.push(text(x0 + 147.5, y0 + 38.6, 'Лист', { size: 2.5 }));
    parts.push(text(x0 + 172.5, y0 + 38.6, 'Листов', { size: 2.5 }));
    parts.push(text(x0 + 147.5, y0 + 50.2, String(o.sheet || 1), { size: 5 }));
    parts.push(text(x0 + 172.5, y0 + 50.2, String(o.totalSheets || 1), { size: 5 }));
    return parts.join('');
  }

  /* УГО автоматического выключателя по ГОСТ 2.755-87 (табл. 3, п. 2):
   * неподвижный контакт с крестиком «функция выключателя», подвижный контакт
   * с «ступенькой» автоматического срабатывания. Все линии одной толщины. */
  function breakerSymbol(x, yTop, poles, noTicks){
    const parts = [];
    const count = noTicks ? 0 : Math.max(1, Math.min(4, Number(poles) || 1));
    /* Засечки числа полюсов на верхнем проводнике (1P…4P) по ГОСТ 2.755-87.
     * В многолинейном изображении (QF1, 3-фазная группа) засечки не нужны. */
    for (let i = 0; i < count; i++) {
      const ty = yTop - 2.0 - i * 1.7;
      parts.push(line(x - 2.0, ty + 1.5, x + 2.0, ty - 1.5, LINE_W, 'data-pole-tick="1"'));
    }
    /* Обозначения выводов аппарата 1 и 2 — справа от линии вывода,
     * чтобы не наезжать на подвижный контакт и ступеньку слева; отступ
     * подобран под зазор не менее 1 мм до штрихов УГО и соседних полюсов. */
    parts.push(text(x + 1.95, yTop - 0.25, '1', { size: 1.6, anchor: 'start', extra: 'data-pin="1"' }));
    /* Вывод 2 — справа от исходящей линии ниже ступеньки: у многополюсных
     * аппаратов отводим цифру вниз, чтобы она не сближалась с подвижным
     * контактом соседнего полюса. */
    parts.push(text(x + 1.95, yTop + 12.0, '2', { size: 1.6, anchor: 'start', extra: 'data-pin="2"' }));
    /* Неподвижный контакт с крестиком внизу. */
    parts.push(line(x, yTop, x, yTop + 3.0, LINE_W));
    parts.push(line(x - 1.35, yTop + 1.65, x + 1.35, yTop + 4.35, LINE_W));
    parts.push(line(x + 1.35, yTop + 1.65, x - 1.35, yTop + 4.35, LINE_W));
    /* Подвижный контакт слева: наклонная линия с прямоугольной ступенькой. */
    parts.push(line(x - 2.55, yTop + 5.95, x - 1.16, yTop + 8.15, LINE_W, 'data-breaker-step="1"'));
    parts.push(path('M ' + f(x - 3.4) + ' ' + f(yTop + 4.6) +
      ' L ' + f(x - 2.55) + ' ' + f(yTop + 5.95) +
      ' L ' + f(x - 3.48) + ' ' + f(yTop + 6.54) +
      ' L ' + f(x - 2.09) + ' ' + f(yTop + 8.74) +
      ' L ' + f(x - 1.16) + ' ' + f(yTop + 8.15) +
      ' L ' + f(x) + ' ' + f(yTop + 10.0), LINE_W, 'data-breaker-contact="1"'));
    return parts.join('');
  }
  const BREAKER_H = 10.0;
  const BREAKER_LINK_SLOPE = 1.39 / 2.2;
  /* Точки пересечения связи с контуром подвижного контакта: наклонная ступень
   * (data-breaker-step) и левая грань выступа (data-breaker-contact). Штрих
   * должен касаться обеих линий каждого полюса. */
  function breakerMovingContactXs(x, yTop, yLink){
    const dy = yLink - yTop;
    return [
      x - 3.48 + (dy - 6.54) * BREAKER_LINK_SLOPE,
      x - 2.55 + (dy - 5.95) * BREAKER_LINK_SLOPE
    ];
  }
  /* Штриховая связь от первого до последнего подвижного контакта: длина и шаг
   * подобраны так, чтобы все точки контактов полюсов попадали на штрихи, а концы
   * совпадали с крайними контактами. */
  function mechLink(xs, yTop, yLink){
    if (!xs || xs.length < 2) return '';
    const contactXs = [];
    xs.forEach(function(x){
      breakerMovingContactXs(x, yTop, yLink).forEach(function(cx){ contactXs.push(cx); });
    });
    contactXs.sort(function(a, b){ return a - b; });
    const xa = contactXs[0], xb = contactXs[contactXs.length - 1];
    const L = xb - xa;
    if (!(L > 0)) return '';
    const gap = 0.7;
    const rel = contactXs.map(function(x){ return x - xa; });
    let best = null;
    for (let n = 2; n <= Math.max(2, Math.floor(L / 0.9)); n++) {
      const dash = (L - (n - 1) * gap) / n;
      if (dash < 0.8) continue;
      const period = dash + gap;
      let ok = true;
      for (let i = 1; i < rel.length - 1; i++) {
        const local = rel[i] % period;
        /* Внутренний контакт должен попадать в тело штриха с запасом,
         * а не на границу штриха/промежутка (0,1 мм > допуск линтера 0,05). */
        if (local < 0.1 || local > dash - 0.1) { ok = false; break; }
      }
      if (!ok) continue;
      const score = Math.abs(dash - 2.2);
      if (!best || score < best.score) best = { dash: dash, score: score };
    }
    if (!best) {
      let n = Math.max(2, Math.round((L + gap) / (2.2 + gap)));
      let dash = (L - (n - 1) * gap) / n;
      while (dash < 0.8 && n > 2) { n -= 1; dash = (L - (n - 1) * gap) / n; }
      best = { dash: dash };
    }
    return line(xa, yLink, xb, yLink, LINE_W, 'stroke-dasharray="' + f(best.dash) + ' ' + f(gap) + '" data-pole-link="1"');
  }

  function frameParts(W, H){
    const parts = [];
    parts.push('<rect x="0" y="0" width="' + W + '" height="' + H + '" fill="#fff"/>');
    /* Рамка по ГОСТ 2.301: слева 20 мм, остальные поля 5 мм. */
    parts.push(rect(20, 5, W - 25, H - 10, TITLE_W));
    return parts;
  }
  function svgOpen(W, H, title, fontFamily, fontCss){
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" width="' + W + 'mm" height="' + H + 'mm" role="img" aria-label="' + esc(title) + '" font-family="' + esc(fontFamily) + '" style="background:#fff;color:#000" shape-rendering="geometricPrecision">' +
      fontCss + '<title>' + esc(title) + '</title>';
  }

  function tableLayout(s, W, dense){
    const n = s.groups.length;
    const portrait = s.format === 'A4P';
    /* Книжный A4: таблица занимает всю ширину поля 185 мм (20…205),
     * левая графа параметров 35 мм; при 3 группах получается ровно по 50 мм. */
    const x0 = portrait ? 20 : 25;
    const tableW = portrait ? 185 : W - 30;
    const labelW = portrait ? 35 : Math.min(50, Math.max(34, tableW * 0.16));
    const colW = n ? (tableW - labelW) / n : (tableW - labelW);
    const narrow = n > 0 && colW < 24;
    /* Ввод + строки: № по плану, Аппарат, Фаза, Потребитель, P, I. */
    /* Высоты строк кратны модулю 2,4 мм (минимум 4,8 мм). */
    const heights = [4.8, 4.8, 9.6, 4.8, narrow ? (portrait ? 14.4 : 21.6) : (dense ? 7.2 : 9.6), 4.8, 4.8];
    const total = heights.reduce(function(a, b){ return a + b; }, 0);
    return { n: n, x0: x0, tableW: tableW, labelW: labelW, colW: colW, narrow: narrow, heights: heights, total: total };
  }
  function drawConsumerTable(s, topY, lay, options){
    const o = options || {};
    const parts = [];
    const x0 = lay.x0, tableW = lay.tableW, labelW = lay.labelW, colW = lay.colW;
    const total = lay.total;
    const inputH = lay.heights[0];
    const inputBottom = topY + inputH;
    parts.push(rect(x0, topY, tableW, total, TITLE_W));
    parts.push(line(x0 + labelW, topY, x0 + labelW, topY + total, TITLE_W));
    let y = topY;
    lay.heights.forEach(function(h, idx){
      y += h;
      if (idx < lay.heights.length - 1) parts.push(line(x0, y, x0 + tableW, y, TITLE_LINE_W));
    });
    for (let i = 1; i < lay.n; i++) parts.push(line(x0 + labelW + i * colW, inputBottom, x0 + labelW + i * colW, topY + total, TITLE_LINE_W));
    const labels = ['Ввод', '№ по плану', 'Аппарат', 'Фаза', 'Потребитель', 'P, кВт', 'I, А'];
    let rowY = topY;
    lay.heights.forEach(function(h, idx){
      parts.push(text(x0 + 2, rowY + h / 2 + 0.85, labels[idx], { size: 2.25, anchor: 'start', weight: '600' }));
      rowY += h;
    });
    const br = s.input.breaker;
    const rcd = s.input.rcd;
    const rcdAsInput = rcdReplacesInputValue(s);
    let inText;
    if (o.continuation) {
      inText = 'Ввод — см. лист 1';
    } else if (rcdAsInput) {
      inText = (s.input.source || '—') + ' · Ввод ' + rcd.designation + ' · ' + (rcd.type || 'Диф. автомат') + ' · ' +
        inputPoles(s) + 'P' + (s.input.showN ? '+N' : '') +
        (rcd.rating ? ' · ' + rcd.rating + ' А' : '') + (rcd.curve ? ' · ' + rcd.curve : '') +
        (rcd.leakage ? ' · IΔn ' + rcd.leakage + ' мА' : '') + ' · ' + (s.input.cable || '—');
    } else {
      inText = (s.input.source || '—') + ' · Ввод ' + br.designation + ' · ' + (br.type || '—') + ' · ' + inputPoles(s) + 'P' +
        (br.rating ? ' · ' + br.rating + ' А' : '') + (br.curve ? ' · ' + br.curve : '') + ' · ' + (s.input.cable || '—');
      if (s.input.rcd.show) {
        inText += ' · ' + rcd.designation + ' ' + (rcd.type || 'УЗО') + ' ' + inputPoles(s) + 'P' + (s.input.showN ? '+N' : '') +
          (rcd.rating ? ' ' + rcd.rating + ' А' : '') + (rcd.curve ? ' ' + rcd.curve : '') + (rcd.leakage ? ' IΔn ' + rcd.leakage + ' мА' : '');
      }
    }
    const inLines = wrapText(inText, tableW - labelW - 4, 2.3, 1);
    parts.push(text(x0 + labelW + 2, topY + inputH / 2 + 0.85, inLines[0] || inText, { size: 2.3, anchor: 'start' }));
    if (!lay.n) {
      const cy = (inputBottom + topY + total) / 2;
      parts.push(text(x0 + labelW + (tableW - labelW) / 2, cy + 1, 'Группы не заданы', { size: 3, fill: '#555' }));
      return parts.join('');
    }
    const groupOffset = o.groupOffset || 0;
    s.groups.forEach(function(g, i){
      const cx = x0 + labelW + (i + 0.5) * colW;
      let ry = inputBottom;
      parts.push(text(cx, ry + lay.heights[1] / 2 + 0.85, g.planNo || '—', { size: 2.5 }));
      ry += lay.heights[1];
      const devH = lay.heights[2];
      const maxW = Math.max(6, colW - 1.2);
      const dLines = wrapText(g.designation, maxW, 2.3, 1);
      parts.push(text(cx, ry + 3.3, dLines[0] || g.designation, { size: 2.3, weight: '700' }));
      const tLines = wrapText(g.type || '—', maxW, 1.7, 1);
      parts.push(text(cx, ry + 5.4, tLines[0] || '—', { size: 1.7 }));
      const rText = (g.curve || '') + (g.rating || '') + (g.rating ? ' А' : '');
      const rLines = wrapText(rText || '—', maxW, 1.75, 1);
      parts.push(text(cx, ry + 7.5, rLines[0] || '—', { size: 1.75 }));
      ry += devH;
      const phaseText = phaseLabel(s, g) + ' → ' + circuitLabel(s, g, groupOffset + i);
      const phaseLines = wrapText(phaseText, maxW, 2.0, 1);
      parts.push(text(cx, ry + lay.heights[3] / 2 + 0.85, phaseLines[0] || phaseText, { size: 2.0 }));
      ry += lay.heights[3];
      const loadH = lay.heights[4];
      if (lay.narrow) {
        const maxChars = Math.max(4, Math.floor((loadH - 2) / (2.1 * 0.52)));
        let label = clean(g.load, 200);
        if (label.length > maxChars) label = label.slice(0, Math.max(1, maxChars - 1)) + '…';
        parts.push(vText(cx, ry + loadH / 2, label || '—', 2.1));
      } else {
        const lLines = wrapText(g.load || '—', maxW, 2.15, 2);
        const startY = ry + loadH / 2 - (lLines.length - 1) * 1.25 + 0.75;
        parts.push(textLines(lLines, cx, startY, 2.15, { lineHeight: 2.5 }));
      }
      ry += loadH;
      parts.push(text(cx, ry + lay.heights[5] / 2 + 0.85, fmtNumber(groupPower(g)), { size: 2.25 }));
      ry += lay.heights[5];
      parts.push(text(cx, ry + lay.heights[6] / 2 + 0.85, fmtNumber(groupCurrent(s, g)), { size: 2.25 }));
    });
    return parts.join('');
  }

  function elementRows(raw){
    const s = normalize(raw);
    const rows = [];
    const br = s.input.breaker;
    const rcdAsInput = rcdReplacesInputValue(s);
    if (!rcdAsInput) {
      rows.push({
        pos: br.designation,
        name: apparatusName(br),
        qty: '1',
        note: 'Ввод, ' + inputPoles(s) + 'P'
      });
    }
    if (s.input.rcd.show) {
      rows.push({
        pos: s.input.rcd.designation,
        name: apparatusName(s.input.rcd),
        qty: '1',
        note: (rcdAsInput ? 'Ввод, ' : 'После ввода, ') + inputPoles(s) + 'P' + (s.input.showN ? '+N' : '')
      });
    }
    s.groups.forEach(function(g, i){
      rows.push({
        pos: g.designation,
        name: apparatusName(g),
        qty: '1',
        note: phaseLabel(s, g) + ' → ' + circuitLabel(s, g, i) + '; ' + (g.load || '—') + '; ' + fmtNumber(groupPower(g)) + ' кВт; ' + fmtNumber(groupCurrent(s, g)) + ' А'
      });
    });
    return rows.sort(function(a, b){ return String(a.pos).localeCompare(String(b.pos), 'ru', { numeric: true }); });
  }

  const LIST_TOP = 12;
  const LIST_HEADER_H = 8;
  const LIST_ROW_H = 8;
  const LIST_TITLE_H = 15;
  const LIST_COL_W = [20, 110, 10, 45];

  function elementListLayout(raw){
    const s = normalize(raw);
    const portrait = s.format === 'A4P';
    const fmt = portrait ? FORMATS.A4P : FORMATS.A4;
    const W = fmt.w, H = fmt.h;
    const x0 = portrait ? 20 : W - 5 - 185;
    const rows = elementRows(s);
    if (!portrait) {
      const tbY = H - 5 - LIST_TITLE_H;
      const bottomLimit = tbY - 12;
      const maxRows = Math.max(1, Math.floor((bottomLimit - LIST_TOP - LIST_HEADER_H) / LIST_ROW_H));
      return {
        s: s, W: W, H: H, portrait: false, tbY: tbY, x0: x0,
        maxRows: maxRows, nextMaxRows: maxRows, rows: rows,
        pageCount: Math.max(1, Math.ceil(rows.length / maxRows))
      };
    }
    /* Книжный A4: первый лист — форма 2 (40 мм), продолжения — форма 2а (15 мм). */
    const tbY1 = H - 5 - 40;
    const tbY2 = H - 5 - LIST_TITLE_H;
    const maxRows = Math.max(1, Math.floor((tbY1 - 12 - LIST_TOP - LIST_HEADER_H) / LIST_ROW_H));
    const nextMaxRows = Math.max(1, Math.floor((tbY2 - 12 - LIST_TOP - LIST_HEADER_H) / LIST_ROW_H));
    const pageCount = rows.length <= maxRows ? 1 : 1 + Math.ceil((rows.length - maxRows) / nextMaxRows);
    return {
      s: s, W: W, H: H, portrait: true, tbY: tbY1, tbY1: tbY1, tbY2: tbY2, x0: x0,
      maxRows: maxRows, nextMaxRows: nextMaxRows, rows: rows, pageCount: pageCount
    };
  }
  function elementListPageCount(raw){ return elementListLayout(raw).pageCount; }

  function listCellBaselines(lines, size, rowTop, rowH){
    if (lines.length <= 1) return [rowTop + rowH / 2 + size * 0.26];
    const lineH = size * 1.12;
    const first = rowTop + rowH / 2 + size * 0.26 - lineH * (lines.length - 1) / 2;
    return lines.map(function(_, i){ return first + i * lineH; });
  }

  /* Перечень элементов — отдельный документ ПЭ3 (ГОСТ 2.701-2008 п. 5.7.1,
   * 5.7.4): таблица 185 мм с графами 20/110/10/45 и строкой 8 мм.
   * Альбомный A4 — справа по штампу, книжный A4 — на всю ширину поля 20…205,
   * первый лист с формой 2 (40 мм), продолжения — с формой 2а (15 мм). */
  function renderElementListPage(raw, pageIndex, options){
    const opts = options || {};
    const lay = elementListLayout(raw);
    const s = lay.s;
    const page = Math.max(0, Math.min(lay.pageCount - 1, Number(pageIndex) || 0));
    const W = lay.W, H = lay.H, x0 = lay.x0;
    const fontFamily = opts.fontFamily || "'EA Sans', Arial, sans-serif";
    const fontCss = opts.fontFaceCss ? '<defs><style>' + opts.fontFaceCss + '</style></defs>' : '';
    const parts = frameParts(W, H);
    let start = 0, count = 0, tbY = lay.tbY;
    let titleCompact = true, titleH = LIST_TITLE_H;
    const signatureImages = opts.signatureImages || {};
    if (lay.portrait) {
      if (page === 0) {
        start = 0;
        count = Math.min(lay.rows.length, lay.maxRows);
        tbY = lay.tbY1;
        titleCompact = false;
        titleH = 40;
        parts.push(drawTitleBlock(s, x0, tbY, {
          form2: true,
          code: elementListCode(s),
          title: productName(s.title),
          subtitle: 'Перечень элементов',
          sheet: 1,
          totalSheets: lay.pageCount,
          signatureImages: signatureImages
        }));
      } else {
        start = lay.maxRows + (page - 1) * lay.nextMaxRows;
        count = Math.min(lay.nextMaxRows, lay.rows.length - start);
        tbY = lay.tbY2;
        parts.push(drawTitleBlock(s, x0, tbY, {
          compact: true,
          textDoc: true,
          code: elementListCode(s),
          title: productName(s.title),
          subtitle: 'Перечень элементов',
          sheet: page + 1,
          totalSheets: lay.pageCount,
          signatureImages: signatureImages
        }));
      }
    } else {
      start = page * lay.maxRows;
      count = Math.min(lay.maxRows, lay.rows.length - start);
      tbY = lay.tbY;
      parts.push(drawTitleBlock(s, x0, tbY, {
        compact: true,
        textDoc: true,
        code: elementListCode(s),
        title: productName(s.title),
        subtitle: 'Перечень элементов',
        sheet: page + 1,
        totalSheets: lay.pageCount,
        signatureImages: signatureImages
      }));
    }
    if (s.frame === 'full' && (page === 0 || opts.stampAllPages)) {
      const stampSvg = stampOverlay(x0, tbY, titleH, titleCompact, opts.stampImage);
      if (stampSvg) parts.push(stampSvg);
    }

    const shown = lay.rows.slice(start, start + count);
    const xs = [x0];
    LIST_COL_W.forEach(function(w){ xs.push(xs[xs.length - 1] + w); });
    const tableH = LIST_HEADER_H + shown.length * LIST_ROW_H;
    const top = LIST_TOP;
    parts.push(rect(x0, top, 185, tableH, TITLE_W));
    parts.push(line(x0, top + LIST_HEADER_H, x0 + 185, top + LIST_HEADER_H, TITLE_W));
    for (let i = 1; i < 4; i++) parts.push(line(xs[i], top, xs[i], top + tableH, TITLE_LINE_W));
    for (let r = 1; r <= shown.length; r++) parts.push(line(x0, top + LIST_HEADER_H + r * LIST_ROW_H, x0 + 185, top + LIST_HEADER_H + r * LIST_ROW_H, TITLE_LINE_W));

    const headers = ['Поз. обозначение', 'Наименование', 'Кол.', 'Примечание'];
    headers.forEach(function(h, i){
      const colW = LIST_COL_W[i];
      const lines = wrapText(h, colW - 2.4, 2.0, 1);
      const ys = listCellBaselines(lines, 2.0, top, LIST_HEADER_H);
      lines.forEach(function(lineText, li){
        parts.push(text((xs[i] + xs[i + 1]) / 2, ys[li], lineText, { size: 2.0, anchor: 'middle', weight: '600' }));
      });
    });
    shown.forEach(function(row, i){
      const rowTop = top + LIST_HEADER_H + i * LIST_ROW_H;
      const specs = [
        { value: row.pos, size: 2.6, anchor: 'middle', max: 1, col: 0 },
        { value: row.name, size: 2.5, anchor: 'start', max: 2, col: 1 },
        { value: row.qty, size: 2.6, anchor: 'middle', max: 1, col: 2 },
        { value: row.note, size: 2.3, anchor: 'start', max: 2, col: 3 }
      ];
      specs.forEach(function(sp){
        const colW = LIST_COL_W[sp.col];
        const pad = sp.anchor === 'middle' ? 1.2 : 2.0;
        const lines = wrapText(sp.value, colW - pad * 2, sp.size, sp.max);
        const ys = listCellBaselines(lines, sp.size, rowTop, LIST_ROW_H);
        const tx = sp.anchor === 'middle' ? (xs[sp.col] + xs[sp.col + 1]) / 2 : xs[sp.col] + pad;
        lines.forEach(function(lineText, li){
          parts.push(text(tx, ys[li], lineText, { size: sp.size, anchor: sp.anchor }));
        });
      });
    });

    if (page === lay.pageCount - 1) {
      if (lay.portrait) {
        const noteX = x0 + 2;
        const noteY = top + tableH + 4.2;
        const noteLines = [
          'L1, L2, L3, N, PE — обозначения участков цепей по ГОСТ 2.709-89; в перечень элементов не входят.',
          'Кабельные линии (марки, сечения, длины) — в кабельном журнале по ГОСТ 21.613-2014.'
        ];
        noteLines.forEach(function(lineText, i){
          parts.push(text(noteX, noteY + i * 3.2, lineText, { size: 2.1, anchor: 'start', extra: 'data-list-note="1"' }));
        });
      } else {
        const noteX = 25;
        const noteLines = [
          'L1, L2, L3, N, PE — обозначения участков цепей по ГОСТ 2.709-89;',
          'в перечень элементов не входят.',
          'Кабельные линии (марки, сечения, длины) — в кабельном журнале',
          'по ГОСТ 21.613-2014.'
        ];
        let ny = 15;
        noteLines.forEach(function(lineText, idx){
          parts.push(text(noteX, ny, lineText, { size: 2.1, anchor: 'start', extra: 'data-list-note="1"' }));
          ny += 3.0;
          if (idx === 1) ny += 1.8;
        });
      }
    }
    return svgOpen(W, H, 'Перечень элементов — ' + s.title, fontFamily, fontCss) + orderSvgParts(parts) + '</svg>';
  }
  function renderElementListSvg(raw, options){
    const opts = options || {};
    return renderElementListPage(raw, opts.page || 0, opts);
  }
  function renderElementListPages(raw, options){
    const opts = options || {};
    const count = elementListPageCount(raw);
    const pages = [];
    for (let i = 0; i < count; i++) pages.push(renderElementListPage(raw, i, opts));
    return pages;
  }

  function renderSchemePage(raw, pageIndex, options){
    const s = normalize(raw);
    const opts = options || {};
    const fmt = FORMATS[s.format] || FORMATS.A4;
    const W = fmt.w, H = fmt.h;
    const fontFamily = opts.fontFamily || "'EA Sans', Arial, sans-serif";
    const fontCss = opts.fontFaceCss ? '<defs><style>' + opts.fontFaceCss + '</style></defs>' : '';
    const parts = frameParts(W, H);

    const capacity = schemeCapacity(s.format);
    const pageCount = Math.max(1, Math.ceil(s.groups.length / capacity));
    const page = Math.max(0, Math.min(pageCount - 1, Number(pageIndex) || 0));
    const firstPage = page === 0;
    const pageStart = page * capacity;
    const pageGroups = s.groups.slice(pageStart, pageStart + capacity);
    const pageS = Object.assign({}, s, { groups: pageGroups });

    const portrait = s.format === 'A4P';
    const compact = portrait ? false : s.frame !== 'full';
    /* Плотный первый лист A4 альбомной с полной формой 1: штамп 55 мм
     * оставляет мало высоты, поэтому схема и таблица уплотняются. */
    const denseFull = s.format === 'A4' && !compact && firstPage;
    const rcdShow = !!s.input.rcd.show;
    /* Продолжения схемы выполняются на форме 2а (15 мм). */
    const titleH = firstPage ? (compact ? 15 : 55) : 15;
    const tbY = H - 5 - titleH;
    const titleX = W - 5 - 185;
    const titleCompact = firstPage ? compact : true;
    if (firstPage) {
      parts.push(drawTitleBlock(s, titleX, tbY, { compact: compact, sheet: 1, totalSheets: pageCount, signatureImages: opts.signatureImages || {} }));
    } else {
      parts.push(drawTitleBlock(s, titleX, tbY, { compact: true, sheet: page + 1, totalSheets: pageCount, signatureImages: opts.signatureImages || {} }));
    }
    if (s.frame === 'full' && (firstPage || opts.stampAllPages)) {
      const stampSvg = stampOverlay(titleX, tbY, titleH, titleCompact, opts.stampImage);
      if (stampSvg) parts.push(stampSvg);
    }

    /* Таблица потребителей внизу листа; в плотной форме 1 зазор 3,5 мм,
     * чтобы уместить ввод, шины и группы над таблицей. */
    const lay = tableLayout(pageS, W, denseFull);
    const tableBottom = tbY - (denseFull ? 3.5 : 12);
    const tableTop = tableBottom - lay.total;
    parts.push(drawConsumerTable(pageS, tableTop, lay, { continuation: !firstPage, groupOffset: pageStart }));
    const bottomLimit = tableTop - 4;

    /* Примечания на поле схемы: обозначения участков цепей, кабельные линии и ссылка на ПЭ3. */
    if (firstPage) {
      const noteX = portrait ? 107 : 25;
      const noteLines = [
        'Примечание. L1, L2, L3, N, PE — обозначения участков цепей',
        'по ГОСТ 2.709-89.',
        'Кабельные линии — кабельный журнал по ГОСТ 21.613-2014.'
      ];
      if (s.elementsSheet) noteLines.push('Перечень элементов — ' + elementListCode(s) + ' (отдельный документ, A4).');
      if (rcdShow) {
        noteLines.push(/диф/i.test(s.input.rcd.type)
          ? 'QFD — дифференциальный автомат; овал — трансформатор дифференциального тока.'
          : 'QD — устройство защитного отключения; овал — трансформатор дифференциального тока.');
      }
      if (denseFull) {
        /* В форме 1 на A4 примечания уходят в свободное поле слева от штампа. */
        let ny = 158;
        noteLines.forEach(function(lineText){
          wrapText(lineText, 78, 1.8, 2).forEach(function(row){
            parts.push(text(25, ny, row, { size: 1.8, anchor: 'start', extra: 'data-scheme-note="1"' }));
            ny += 3.0;
          });
        });
      } else {
        const noteBaseY = portrait ? (s.panel.show ? 41 : 12) : tableBottom + 4.8;
        noteLines.forEach(function(lineText, idx){
          parts.push(text(noteX, noteBaseY + idx * 3.4, lineText, { size: 1.9, anchor: 'start', extra: 'data-scheme-note="1"' }));
        });
      }
    }

    const right = portrait ? W - 10 : W - 15;
    const busStartX = 45;
    const areaStart = portrait ? 50 : 60, areaEnd = right;
    const inputTop = 8, qfTop = denseFull ? 21 : 23;
    const rcdAsInput = rcdReplacesInputValue(s);
    const inputBreakerShown = !rcdAsInput;
    const rcdTop = rcdAsInput ? qfTop : qfTop + BREAKER_H + (denseFull ? 4.2 : 6);
    const RCD_OVAL_RY = 2.0;
    const rcdOvalCy = rcdTop + BREAKER_H + (denseFull ? 5.8 : 7.3);
    /* В книжном A4 верхняя зона 61,2 мм резервируется под ввод, QF1/УЗО,
     * паспорт и примечания; ниже — шины и до двух рядов групп. */
    const ovalBottom = rcdShow ? rcdOvalCy + RCD_OVAL_RY : 0;
    const afterOvalGap = denseFull ? 3.0 : 4.5;
    const baseFirstBusY = portrait
      ? Math.max(61.2, ovalBottom ? ovalBottom + afterOvalGap : 0)
      : (rcdShow
        ? ovalBottom + afterOvalGap
        : (denseFull ? qfTop + BREAKER_H + 4.5 : 40));
    /* Паспорт щита занимает верхнюю правую зону (6 строк по 4 мм + рамка);
     * шины не должны проходить через него, особенно в плотной форме 1. */
    const panelBottom = s.panel.show ? 8 + 4 + 6 * 4.0 : 0;
    const firstBusY = Math.max(baseFirstBusY, panelBottom ? panelBottom + 4 : 0);
    const busGap = portrait ? 4.0 : (denseFull ? 3.8 : 5.0);
    const groups = pageGroups;
    const showN = s.input.showN, showPE = s.input.showPE;
    /* При включённом УЗО/диф с полюсом N все четыре полюса ставим с шагом 6 мм:
     * 27 / 33 / 39 / 45 (для 1 фазы — 27 / 33). */
    const phaseXs = (rcdShow && showN)
      ? (s.input.phases === 3 ? [33, 39, 45] : [33])
      : (s.input.phases === 3 ? [31, 37, 43] : [31]);
    const levelDefs = [];
    const phaseStartY = firstPage ? (rcdShow ? rcdTop : qfTop) + BREAKER_H : inputTop;
    phaseXs.forEach(function(x, i){
      levelDefs.push({ kind: s.input.phases === 3 ? PHASES[i] : 'L', x: x, level: i, startY: phaseStartY });
    });
    let nextLevel = s.input.phases;
    const xPE = showPE ? (rcdShow && showN ? 22.0 : 22.5) : null;
    const xN = showN ? (rcdShow ? 27.0 : (showPE ? 26.0 : 22.5)) : null;
    if (showN) { levelDefs.push({ kind: 'N', x: xN, level: nextLevel, startY: (firstPage && rcdShow) ? rcdTop + BREAKER_H : inputTop }); nextLevel += 1; }
    if (showPE) { levelDefs.push({ kind: 'PE', x: xPE, level: nextLevel, startY: inputTop }); nextLevel += 1; }
    const busLevels = nextLevel;

    /* Описание ввода / заголовок продолжения. */
    const textX = busStartX + 4;
    if (!firstPage) {
      const contText = 'Продолжение схемы. Шины — с листа 1.';
      const contLines = wrapText(contText, portrait ? 145 : 200, 3.2, 1);
      parts.push(text(textX, 11.5, contLines[0] || contText, { size: 3.2, anchor: 'start', weight: '600' }));
    }
    if (firstPage) {
    const inputDesc = 'Ввод ' + inputDescriptor(s);
    if (portrait) {
      const inputMaxW = 57;
      const dLines = wrapText(inputDesc, inputMaxW, 3.5, 1);
      const sLines = wrapText(s.input.source || '—', inputMaxW, 2.5, 1);
      const cLines = wrapText(s.input.cable || '—', inputMaxW, 2.5, 1);
      parts.push(text(textX, 11.5, dLines[0] || inputDesc, { size: 3.5, anchor: 'start', weight: '600' }));
      parts.push(text(textX, 15.2, sLines[0] || '—', { size: 2.5, anchor: 'start' }));
      parts.push(text(textX, 18.9, cLines[0] || '—', { size: 2.5, anchor: 'start' }));
    } else {
      parts.push(text(textX, 11.5, inputDesc, { size: 3.5, anchor: 'start', weight: '600' }));
      parts.push(text(textX, 15.2, s.input.source || '—', { size: 2.5, anchor: 'start' }));
      parts.push(text(textX, 18.9, s.input.cable || '—', { size: 2.5, anchor: 'start' }));
    }

    /* Паспорт щита (необязательный блок). */
    if (s.panel.show) {
      const m = panelMetrics(s);
      const px = W - 5 - 98, py = 8, pw = 92;
      const pLines = [];
      const titleText = 'Паспорт щита' + (s.panel.designation ? ': ' + s.panel.designation : '') + (s.panel.type ? ' (' + s.panel.type + ')' : '');
      pLines.push(titleText);
      pLines.push('Pу = ' + fmtNumber(m.pu) + ' кВт');
      pLines.push('Кс = ' + fmtNumber(m.kc, 2));
      pLines.push('Pр = ' + fmtNumber(m.pp) + ' кВт');
      pLines.push('Iр = ' + fmtNumber(m.ir, 1) + ' А');
      pLines.push('cosφ = ' + fmtNumber(m.cos, 2));
      const ph = 4 + pLines.length * 4.0;
      parts.push(rect(px, py, pw, ph, 0.4));
      pLines.forEach(function(txt, idx){
        parts.push(text(px + 3, py + 5.0 + idx * 4.0, txt, { size: idx === 0 ? 2.8 : 2.5, anchor: 'start', weight: idx === 0 ? '600' : '' }));
      });
    }

    /* QF1: для 3 фаз — три полюса с механической связью; для 1 фазы — один.
     * При включённом УЗО/дифавтомате он ставится последовательно после QF1
     * на фазных проводниках, до разделения на отходящие группы. */
    const qfLabelX = s.input.phases === 3 ? 49 : 36.5;
    phaseXs.forEach(function(x){
      parts.push(line(x, inputTop, x, qfTop, LINE_W));
      if (inputBreakerShown) {
        parts.push(breakerSymbol(x, qfTop, 1, true));
        if (rcdShow) {
          parts.push(line(x, qfTop + BREAKER_H, x, rcdTop, LINE_W));
          parts.push(breakerSymbol(x, rcdTop, 1, true));
        }
      } else if (rcdShow) {
        parts.push(breakerSymbol(x, rcdTop, 1, true));
      }
    });
    const rcdPoleXs = phaseXs.concat(showN ? [xN] : []).sort(function(a, b){ return a - b; });
    if (rcdShow && showN) {
      parts.push(line(xN, inputTop, xN, rcdTop, LINE_W));
      parts.push(breakerSymbol(xN, rcdTop, 1, true));
    }
    if (inputBreakerShown && s.input.phases === 3) parts.push(mechLink(phaseXs, qfTop, qfTop + 7.0));
    if (rcdShow) parts.push(mechLink(rcdPoleXs, rcdTop, rcdTop + 7.0));
    if (inputBreakerShown) {
      parts.push(text(qfLabelX, qfTop + 2.6, s.input.breaker.designation, { size: 3.5, anchor: 'start', weight: '700' }));
      parts.push(text(qfLabelX, qfTop + 6.2, s.input.breaker.type || '—', { size: 2.5, anchor: 'start' }));
      const inRating = (s.input.breaker.curve || '') + (s.input.breaker.rating || '');
      parts.push(text(qfLabelX, qfTop + 9.8, inputPoles(s) + 'P' + (inRating ? ' · ' + inRating : ''), { size: 2.5, anchor: 'start' }));
    }
    if (rcdShow) {
      const rcd = s.input.rcd;
      /* УЗО/дифавтомат: обозначение выключателя по ГОСТ 2.755 дополняется
       * овалом дифференциального трансформатора тока вокруг фазных
       * проводников и N (если нейтраль показана); PE в овал не входит. */
      const minOvalX = Math.min.apply(null, rcdPoleXs);
      const maxOvalX = Math.max.apply(null, rcdPoleXs);
      const leftX = Math.max(21.2, minOvalX - 2.3);
      const rightX = maxOvalX + 2.3;
      const ovalCx = (leftX + rightX) / 2;
      const ovalRx = (rightX - leftX) / 2;
      parts.push(ellipse(ovalCx, rcdOvalCy, ovalRx, RCD_OVAL_RY, LINE_W, 'data-rcd-oval="1"'));
      parts.push(text(qfLabelX, rcdTop + 2.6, rcd.designation, { size: 3.5, anchor: 'start', weight: '700' }));
      parts.push(text(qfLabelX, rcdTop + 6.2, rcd.type || 'УЗО', { size: 2.5, anchor: 'start' }));
      const rcdPolesLabel = inputPoles(s) + 'P' + (showN ? '+N' : '');
      const rcdDiff = /диф/i.test(rcd.type || '');
      const rcdRatingPart = rcdDiff ? ((rcd.curve || '') + (rcd.rating || '')) : (rcd.rating ? rcd.rating + ' А' : '');
      const rcdRating = rcdPolesLabel + (rcdRatingPart ? ' · ' + rcdRatingPart : '') + (rcd.leakage ? ' · IΔn ' + rcd.leakage + ' мА' : '');
      parts.push(text(qfLabelX, rcdTop + 9.8, rcdRating, { size: 2.5, anchor: 'start' }));
    }
    }

    let rows = 0, cols = 0, slotW = 0, rowH = 0;
    const maxCols = Math.max(1, Math.min(portrait ? 6 : 14, Math.floor((areaEnd - areaStart) / 24)));
    if (groups.length) {
      rows = Math.ceil(groups.length / maxCols);
      cols = Math.ceil(groups.length / rows);
      slotW = (areaEnd - areaStart) / cols;
      rowH = (bottomLimit - firstBusY) / rows;
    }
    const rowCount = rows || 1;
    const rowBases = [];
    for (let r = 0; r < rowCount; r++) rowBases.push(firstBusY + r * (rows ? rowH : 0));
    const lastRowBase = rowBases[rowBases.length - 1];

    /* Вертикальные вводные линии к шинам с мостиками на пересечениях. */
    levelDefs.forEach(function(def){
      const endY = lastRowBase + def.level * busGap;
      const hops = [];
      levelDefs.forEach(function(other){
        if (other === def || other.x >= def.x) return;
        for (let r = 0; r < rowCount; r++) {
          const hy = rowBases[r] + other.level * busGap;
          if (hy > def.startY + 1.3 && hy < endY - 1.3) hops.push(hy);
        }
      });
      parts.push(vLineWithHops(def.x, def.startY, endY, hops, LINE_W));
    });

    function arrow(x, y){
      return path('M ' + f(x - 1.5) + ' ' + f(y - 2.4) + ' L ' + f(x) + ' ' + f(y) + ' L ' + f(x + 1.5) + ' ' + f(y - 2.4), LINE_W);
    }

    const denseGroups = slotW > 0 && slotW < 27;
    const group3pHalfSpan = 5.0;
    const tight3P = slotW > 0 && slotW < 30 && (showN || showPE);
    for (let r = 0; r < rowCount; r++) {
      const rowBase = rowBases[r];
      const rowGroups = rows ? groups.slice(r * cols, r * cols + cols) : [];
      const moreRows = r < rows - 1;
      const lastGroupX = rowGroups.length ? areaStart + (rowGroups.length - 0.5) * slotW : busStartX + 80;
      const has3phGroup = rowGroups.some(function(g){ return Number(g.phases) === 3; });
      const busEnd = Math.min(areaEnd, lastGroupX + (has3phGroup ? 14 : 10));

      levelDefs.forEach(function(def){
        const by = rowBase + def.level * busGap;
        if (Math.abs(def.x - busStartX) > 0.01) parts.push(line(def.x, by, busStartX, by, LINE_W));
        if (moreRows) parts.push(dot(def.x, by));
        parts.push(line(busStartX, by, busEnd, by, BUS_W));
        parts.push(text(busStartX + (denseFull ? 3.8 : 2), by - 1.4, def.kind, { size: denseFull ? 1.7 : 2.5, anchor: 'start', weight: '600' }));
      });

      if (!rows) {
        const lastY = rowBase + (busLevels - 1) * busGap;
        parts.push(text(W / 2 + 12, (lastY + bottomLimit) / 2, 'Добавьте отходящие группы', { size: 4, fill: '#555' }));
        continue;
      }

      rowGroups.forEach(function(g, colIndex){
        const index = pageStart + r * cols + colIndex;
        const x = areaStart + (colIndex + 0.5) * slotW;
        const is3 = s.input.phases === 3 && Number(g.phases) === 3;
        const phaseOffsets = is3 ? [-group3pHalfSpan, 0, group3pHalfSpan] : [0];
        const groupKinds = is3 ? ['L1', 'L2', 'L3'] : [s.input.phases === 3 ? (PHASES.indexOf(g.phase) >= 0 ? g.phase : 'L1') : 'L'];
        const lastBusY = rowBase + (busLevels - 1) * busGap;
        const gy = lastBusY + (portrait ? 9 : (denseFull ? 5 : 11));
        const endY = gy + BREAKER_H + (portrait ? 10 : (denseFull ? 9.5 : 13));

        groupKinds.forEach(function(kind, k){
          const xp = x + phaseOffsets[k];
          const def = levelDefs.filter(function(d){ return d.kind === kind; })[0];
          if (!def) return;
          const yBus = rowBase + def.level * busGap;
          const hops = levelDefs.filter(function(d){ return d.level > def.level; }).map(function(d){ return rowBase + d.level * busGap; });
          parts.push(dot(xp, yBus));
          parts.push(vLineWithHops(xp, yBus, gy, hops, LINE_W));
          parts.push(breakerSymbol(xp, gy, 1, is3));
          parts.push(line(xp, gy + BREAKER_H, xp, endY, LINE_W));
          parts.push(arrow(xp, endY));
          /* Обозначение цепи — слева от вертикальной линии (2.709-89 п. 5.13)
           * и выше наконечника стрелки, чтобы не пересекаться с соседними линиями. */
          const digits = String(g.planNo || '').replace(/\D/g, '') || String(index + 1);
          const phLab = is3 ? kind + digits : circuitLabel(s, g, index);
          parts.push(text(xp - 1.6, endY - 4.6, phLab, { size: is3 ? 1.5 : 2.0, anchor: 'end', extra: 'data-wire-label="circuit"' }));
        });
        if (is3) parts.push(mechLink(phaseOffsets.map(function(dx){ return x + dx; }), gy, gy + 7.0));

        const offsetN = showN ? (is3 ? -11.1 : -6.4) : null;
        const offsetPE = showPE ? (showN ? (is3 ? -14.3 : -11.4) : (is3 ? -11.1 : -6.4)) : null;
        if (showN) {
          const xNg = x + offsetN;
          const defN = levelDefs.filter(function(d){ return d.kind === 'N'; })[0];
          const yN = rowBase + defN.level * busGap;
          const hopsN = levelDefs.filter(function(d){ return d.level > defN.level; }).map(function(d){ return rowBase + d.level * busGap; });
          parts.push(dot(xNg, yN));
          parts.push(vLineWithHops(xNg, yN, endY, hopsN, LINE_W));
          parts.push(arrow(xNg, endY));
          if (!is3) parts.push(text(xNg - 1.6, endY - 4.6, 'N', { size: 1.8, anchor: 'end', extra: 'data-wire-label="N"' }));
        }
        if (showPE) {
          const xPg = x + offsetPE;
          const defP = levelDefs.filter(function(d){ return d.kind === 'PE'; })[0];
          const yP = rowBase + defP.level * busGap;
          parts.push(dot(xPg, yP));
          parts.push(line(xPg, yP, xPg, endY, LINE_W));
          parts.push(arrow(xPg, endY));
          if (!is3) parts.push(text(xPg - 1.6, endY - 4.6, 'PE', { size: 1.8, anchor: 'end', extra: 'data-wire-label="PE"' }));
        }

        /* Обозначение фазы — слева от вертикальной линии цепи (ГОСТ 2.709-89 п. 5.13)
         * и выше засечек полюсов, чтобы не пересекать УГО автомата. */
        if (is3) {
          parts.push(text(x - group3pHalfSpan - (denseFull ? 1.4 : 1.8), gy - (denseFull ? 1.3 : 5.6), phaseLabel(s, g), { size: denseFull ? 1.8 : 1.9, anchor: 'end', weight: '600', extra: 'data-phase-label="1"' }));
        } else {
          parts.push(text(x - (denseFull ? 3.2 : 1.8), gy - (denseFull ? 1.3 : 5.6), phaseLabel(s, g), { size: denseFull ? 1.8 : 2.3, anchor: 'end', weight: '600', extra: 'data-phase-label="1"' }));
        }
        const rating = (g.curve || '') + (g.rating || '');
        let labelX, desigSize, ratingSize, ratingText;
        let desigY = gy + 2.7, ratingY = gy + 5.9;
        if (is3 && tight3P) {
          /* Плотная трёхфазная группа: справа от L3 остаётся узкий коридор
           * до линий N/PE соседней группы. Ниже креста неподвижного контакта
           * (yTop+4.35) место шире, поэтому подпись прижата к L3 и опущена. */
          labelX = x + group3pHalfSpan + 0.5;
          const nextLeft = x + slotW - (showN && showPE ? 14.3 : 11.1);
          const avail = Math.max(1.5, nextLeft - 1.2 - labelX);
          desigSize = Math.min(2.2, avail / Math.max(1, String(g.designation).length * 0.39));
          ratingText = groupPoles(g) + 'P' + (rating ? '·' + rating : '');
          ratingSize = Math.min(1.8, avail / Math.max(1, ratingText.length * 0.32));
          desigY = gy + 7.0;
          ratingY = gy + 9.2;
        } else {
          labelX = x + (is3 ? (denseGroups ? 8.4 : 9.0) : (denseGroups ? 4.0 : 4.7));
          desigSize = denseGroups ? 2.8 : 3.5;
          ratingSize = denseGroups ? (is3 ? 2.05 : 2.1) : 2.5;
          ratingText = groupPoles(g) + 'P' + (rating ? ' · ' + rating : '');
        }
        parts.push(text(labelX, desigY, g.designation, { size: desigSize, anchor: 'start', weight: '700' }));
        parts.push(text(labelX, ratingY, ratingText, { size: ratingSize, anchor: 'start' }));

        let ty = endY + (denseFull ? 2.6 : 4.2);
        const maxWidth = Math.max(12, slotW - 2);
        const compactLabel = rowH < 72;
        const cableSize = compactLabel ? (denseFull ? 1.8 : 1.9) : 2.5, cableLh = cableSize * 1.18;
        const loadSize = compactLabel ? (denseFull ? 1.8 : 2.0) : 2.5, loadLh = loadSize * 1.18;
        let cableText = g.cable || '';
        if (g.cableLength) cableText += (cableText ? ' · ' : '') + 'L=' + g.cableLength + ' м';
        if (g.laying) cableText += (cableText ? ' · ' : '') + g.laying;
        const cableLines = wrapText(cableText, maxWidth, cableSize, compactLabel ? 1 : 2);
        if (cableLines.length) {
          parts.push(textLines(cableLines, x, ty, cableSize, { lineHeight: cableLh }));
          ty += cableLines.length * cableLh + 0.6;
        }
        const loadLines = wrapText(g.load, maxWidth, loadSize, compactLabel ? 1 : 2);
        if (loadLines.length) {
          parts.push(textLines(loadLines, x, ty, loadSize, { lineHeight: loadLh }));
          ty += loadLines.length * loadLh + 0.5;
        }
        if (g.note && !compactLabel) {
          const noteLines = wrapText(g.note, maxWidth, 2.1, 1);
          if (noteLines.length) parts.push(text(x, ty, noteLines[0], { size: 2.1, fill: '#333' }));
        }
      });
    }

    return svgOpen(W, H, s.title, fontFamily, fontCss) + orderSvgParts(parts) + '</svg>';
  }
  function schemePageCount(raw){
    const s = normalize(raw);
    return Math.max(1, Math.ceil(s.groups.length / schemeCapacity(s.format)));
  }
  function schemeGroupRange(raw, pageIndex){
    const s = normalize(raw);
    const cap = schemeCapacity(s.format);
    const pageCount = Math.max(1, Math.ceil(s.groups.length / cap));
    const page = Math.max(0, Math.min(pageCount - 1, Number(pageIndex) || 0));
    const start = page * cap;
    const count = Math.max(0, Math.min(cap, s.groups.length - start));
    return { start: start, count: count, page: page, pageCount: pageCount, capacity: cap };
  }
  function renderSchemePages(raw, options){
    const count = schemePageCount(raw);
    const pages = [];
    for (let i = 0; i < count; i++) pages.push(renderSchemePage(raw, i, options));
    return pages;
  }
  function renderSvg(raw, options){
    return renderSchemePage(raw, 0, options);
  }

  return {
    SCHEMA_VERSION: SCHEMA_VERSION,
    MAX_GROUPS: MAX_GROUPS,
    MAX_FILE_BYTES: MAX_FILE_BYTES,
    FORMATS: FORMATS,
    PHASES: PHASES,
    defaultScheme: defaultScheme,
    defaultGroup: defaultGroup,
    normalize: normalize,
    validate: validate,
    nextDesignation: nextDesignation,
    maxGroups: maxGroups,
    autoPhase: autoPhase,
    inputDescriptor: inputDescriptor,
    inputPoles: inputPoles,
    groupPoles: groupPoles,
    defaultStandard: defaultStandard,
    defaultRcdDesignation: defaultRcdDesignation,
    rcdReplacesInput: rcdReplacesInput,
    apparatusName: apparatusName,
    elementListCode: elementListCode,
    productName: productName,
    surnameOnly: surnameOnly,
    phaseLabel: phaseLabel,
    groupPower: groupPower,
    groupCurrent: groupCurrent,
    circuitLabel: circuitLabel,
    elementRows: elementRows,
    panelMetrics: panelMetrics,
    exportJson: exportJson,
    importJson: importJson,
    schemePageCount: schemePageCount,
    schemeGroupRange: schemeGroupRange,
    renderSchemePages: renderSchemePages,
    renderSvg: renderSvg,
    renderElementListSvg: renderElementListSvg,
    renderElementListPages: renderElementListPages,
    elementListPageCount: elementListPageCount,
    wrapText: wrapText
  };
});
