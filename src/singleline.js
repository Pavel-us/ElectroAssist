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
  const MAX_GROUPS = 24;
  const MAX_FILE_BYTES = 2 * 1024 * 1024;
  const FORMATS = {
    A4: { w: 297, h: 210, label: 'A4' },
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
      mass: '',
      scale: '',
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
        breaker: { designation: 'QF1', type: 'ВА47-29', rating: '25', curve: 'C' }
      },
      groups: [defaultGroup(0, 3), defaultGroup(1, 3), defaultGroup(2, 3)]
    };
  }

  function normalize(raw){
    const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    const inputRaw = src.input && typeof src.input === 'object' && !Array.isArray(src.input) ? src.input : {};
    const breakerRaw = inputRaw.breaker && typeof inputRaw.breaker === 'object' && !Array.isArray(inputRaw.breaker) ? inputRaw.breaker : {};
    const panelRaw = src.panel && typeof src.panel === 'object' && !Array.isArray(src.panel) ? src.panel : {};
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
      return {
        id: id,
        planNo: initial(g, 'planNo', String(index + 1)),
        designation: clean(g.designation, 20) || ('QF' + (index + 2)),
        type: initial(g, 'type', 'ВА47-29') || '—',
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
    return {
      schemaVersion: SCHEMA_VERSION,
      format: src.format === 'A3' ? 'A3' : 'A4',
      frame: src.frame === 'full' ? 'full' : 'compact',
      elementsSheet: src.elementsSheet !== false,
      title: clean(src.title, 160) || 'Схема электрическая однолинейная',
      code: clean(src.code, 60),
      organization: clean(src.organization, 120),
      litera: clean(src.litera, 10),
      mass: clean(src.mass, 20),
      scale: clean(src.scale, 20),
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
          type: initial(breakerRaw, 'type', 'ВА47-29') || '—',
          rating: clean(breakerRaw.rating, 12),
          curve: clean(breakerRaw.curve, 8) || 'C'
        }
      },
      groups: groups
    };
  }

  function maxGroups(format, frame){
    if (format === 'A3') return MAX_GROUPS;
    return frame === 'full' ? 0 : 9;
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

  function validate(raw){
    const s = normalize(raw);
    const errors = [];
    const limit = maxGroups(s.format, s.frame);
    if (s.format === 'A4' && s.frame === 'full') {
      errors.push('Полная основная надпись (форма 1) на A4 не оставляет места для схемы с таблицей; выберите A3 или компактную надпись.');
    } else if (s.groups.length > limit) {
      errors.push('Для формата ' + s.format + ' допускается не более ' + limit + ' отходящих групп' +
        (s.format === 'A4' ? '; выберите A3 для большего числа.' : '.'));
    }
    const seen = new Map();
    [s.input.breaker.designation].concat(s.groups.map(function(g){ return g.designation; })).forEach(function(d){
      if (!d) return;
      seen.set(d, (seen.get(d) || 0) + 1);
    });
    const dup = [];
    seen.forEach(function(count, designation){ if (count > 1) dup.push(designation); });
    if (dup.length) errors.push('Повторяются обозначения аппаратов: ' + dup.join(', ') + '.');
    if (s.input.breaker.rating && !/^\d+(?:[.,]\d+)?$/.test(s.input.breaker.rating)) errors.push('Номинал вводного автомата должен быть числом.');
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

  /* Основная надпись: компактная форма 2а (185×15) или полная форма 1 (185×55). */
  function drawTitleBlock(s, x0, y0, options){
    const o = options || {};
    const parts = [];
    if (o.compact) {
      const w = 185, h = 15;
      parts.push(rect(x0, y0, w, h, TITLE_W));
      const colW = [7, 10, 23, 15, 10];
      let cx = x0;
      for (let i = 0; i < colW.length - 1; i++) { cx += colW[i]; parts.push(line(cx, y0, cx, y0 + h, TITLE_LINE_W)); }
      parts.push(line(x0, y0 + 5, x0 + 65, y0 + 5, TITLE_LINE_W));
      parts.push(line(x0, y0 + 10, x0 + 65, y0 + 10, TITLE_LINE_W));
      const headers = ['Изм.', 'Лист', '№ докум.', 'Подп.', 'Дата'];
      let hx = x0;
      for (let i = 0; i < headers.length; i++) {
        parts.push(text(hx + colW[i] / 2, y0 + 13.6, headers[i], { size: 2.0 }));
        hx += colW[i];
      }
      const rx = x0 + 65;
      parts.push(line(rx, y0, rx, y0 + h, TITLE_W));
      parts.push(line(x0 + 175, y0, x0 + 175, y0 + h, TITLE_W));
      parts.push(text(rx + 55, y0 + 6.5, s.code || '—', { size: 4.5, weight: '700' }));
      const titleLines = wrapText(o.title || s.title, 102, 2.2, 1);
      if (titleLines.length) parts.push(text(rx + 55, y0 + 12.2, titleLines[0], { size: 2.2 }));
      parts.push(text(x0 + 180, y0 + 3.6, 'Лист', { size: 1.7 }));
      parts.push(text(x0 + 180, y0 + 12.4, String(o.sheet || 1), { size: 4.5 }));
      return parts.join('');
    }
    const w = 185, h = 55;
    parts.push(rect(x0, y0, w, h, TITLE_W));
    const colW = [7, 10, 23, 15, 10];
    let cx = x0;
    for (let i = 0; i < colW.length - 1; i++) { cx += colW[i]; parts.push(line(cx, y0, cx, y0 + h, TITLE_LINE_W)); }
    const headers = ['Изм.', 'Лист', '№ докум.', 'Подп.', 'Дата'];
    let hx = x0;
    for (let i = 0; i < headers.length; i++) {
      parts.push(text(hx + colW[i] / 2, y0 + 7, headers[i], { size: 2.5 }));
      hx += colW[i];
    }
    for (let r = 1; r < 5; r++) parts.push(line(x0, y0 + r * 11, x0 + 65, y0 + r * 11, TITLE_LINE_W));
    const rx = x0 + 65;
    parts.push(line(rx, y0, rx, y0 + h, TITLE_W));
    parts.push(line(rx, y0 + 15, x0 + w, y0 + 15, TITLE_LINE_W));
    parts.push(text(rx + 60, y0 + 10.4, s.code || '—', { size: 5, weight: '700' }));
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
    parts.push(text(x0 + 152.5, y0 + 28.3, s.mass || '—', { size: 3.5 }));
    parts.push(text(x0 + 172.5, y0 + 28.3, s.scale || '—', { size: 3.5 }));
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
     * чтобы не наезжать на подвижный контакт и ступеньку слева. */
    parts.push(text(x + 0.75, yTop + 1.1, '1', { size: 1.6, anchor: 'start', extra: 'data-pin="1"' }));
    /* Вывод 2 — справа от исходящей линии ниже ступеньки, иначе у многополюсных
     * аппаратов соседний полюс перекрывает цифру. */
    parts.push(text(x + 0.75, yTop + 11.2, '2', { size: 1.6, anchor: 'start', extra: 'data-pin="2"' }));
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

  function tableLayout(s, W){
    const n = s.groups.length;
    const x0 = 25, tableW = W - 30;
    const labelW = Math.min(50, Math.max(34, tableW * 0.16));
    const colW = n ? (tableW - labelW) / n : (tableW - labelW);
    const narrow = n > 0 && colW < 24;
    /* Ввод + строки: № по плану, Аппарат, Фаза, Потребитель, P, I. */
    const heights = [4.8, 5.6, 7.8, 4.8, narrow ? 20.5 : 9.6, 4.8, 4.8];
    const total = heights.reduce(function(a, b){ return a + b; }, 0);
    return { n: n, x0: x0, tableW: tableW, labelW: labelW, colW: colW, narrow: narrow, heights: heights, total: total };
  }
  function drawConsumerTable(s, topY, lay){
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
    const inText = (s.input.source || '—') + ' · Ввод ' + br.designation + ' · ' + (br.type || '—') + ' · ' + inputPoles(s) + 'P' +
      (br.rating ? ' · ' + br.rating + ' А' : '') + (br.curve ? ' · ' + br.curve : '') + ' · ' + (s.input.cable || '—');
    const inLines = wrapText(inText, tableW - labelW - 4, 2.3, 1);
    parts.push(text(x0 + labelW + 2, topY + inputH / 2 + 0.85, inLines[0] || inText, { size: 2.3, anchor: 'start' }));
    if (!lay.n) {
      const cy = (inputBottom + topY + total) / 2;
      parts.push(text(x0 + labelW + (tableW - labelW) / 2, cy + 1, 'Группы не заданы', { size: 3, fill: '#555' }));
      return parts.join('');
    }
    s.groups.forEach(function(g, i){
      const cx = x0 + labelW + (i + 0.5) * colW;
      let ry = inputBottom;
      parts.push(text(cx, ry + lay.heights[1] / 2 + 0.85, g.planNo || '—', { size: 2.5 }));
      ry += lay.heights[1];
      const devH = lay.heights[2];
      const maxW = Math.max(6, colW - 1.2);
      const dLines = wrapText(g.designation, maxW, 2.3, 1);
      parts.push(text(cx, ry + 2.7, dLines[0] || g.designation, { size: 2.3, weight: '700' }));
      const tLines = wrapText(g.type || '—', maxW, 1.7, 1);
      parts.push(text(cx, ry + 4.9, tLines[0] || '—', { size: 1.7 }));
      const rText = (g.curve || '') + (g.rating || '') + (g.rating ? ' А' : '');
      const rLines = wrapText(rText || '—', maxW, 1.75, 1);
      parts.push(text(cx, ry + 7.0, rLines[0] || '—', { size: 1.75 }));
      ry += devH;
      const phaseText = phaseLabel(s, g) + ' → ' + circuitLabel(s, g, i);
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
    rows.push({
      pos: br.designation,
      name: ('Автоматический выключатель ' + (br.type || '') + ' ' + (br.rating ? br.rating + ' А' : '') + ' ' + (br.curve || '')).replace(/\s+/g, ' ').trim(),
      qty: '1',
      note: 'Ввод, ' + inputPoles(s) + 'P'
    });
    s.groups.forEach(function(g, i){
      const name = ('Автоматический выключатель ' + (g.type || '') + ' ' + (g.rating ? g.rating + ' А' : '') + ' ' + (g.curve || '') + (Number(g.phases) === 3 ? ', 3P' : '')).replace(/\s+/g, ' ').trim();
      const note = phaseLabel(s, g) + ' → ' + circuitLabel(s, g, i) + '; ' + (g.load || '—') + '; ' + fmtNumber(groupPower(g)) + ' кВт; ' + fmtNumber(groupCurrent(s, g)) + ' А';
      rows.push({ pos: g.designation, name: name, qty: '1', note: note });
    });
    const buses = s.input.phases === 3 ? [['+L1', 'Шина L1'], ['+L2', 'Шина L2'], ['+L3', 'Шина L3']] : [['+L', 'Шина L']];
    if (s.input.showN) buses.push(['+N', 'Шина N']);
    if (s.input.showPE) buses.push(['+PE', 'Шина PE']);
    buses.forEach(function(b){ rows.push({ pos: b[0], name: b[1], qty: '1', note: 'Шина' }); });
    return rows.sort(function(a, b){ return String(a.pos).localeCompare(String(b.pos), 'ru', { numeric: true }); });
  }

  function renderElementListSvg(raw, options){
    const s = normalize(raw);
    const opts = options || {};
    const fmt = FORMATS[s.format] || FORMATS.A4;
    const W = fmt.w, H = fmt.h;
    const fontFamily = opts.fontFamily || "'EA Sans', Arial, sans-serif";
    const fontCss = opts.fontFaceCss ? '<defs><style>' + opts.fontFaceCss + '</style></defs>' : '';
    const parts = frameParts(W, H);
    const compact = s.frame !== 'full';
    const titleH = compact ? 15 : 55;
    const tbY = H - 5 - titleH;
    parts.push(drawTitleBlock(s, W - 5 - 185, tbY, { compact: compact, sheet: 2, totalSheets: 2, title: 'Перечень элементов' }));

    const x0 = 25, tableW = W - 30;
    const y0 = 18, headerH = 6, rowH = 5.0;
    const rows = elementRows(s);
    const bottomLimit = tbY - 12;
    const maxRows = Math.max(0, Math.floor((bottomLimit - y0 - headerH) / rowH));
    const shown = rows.slice(0, maxRows);
    const colPos = Math.max(26, Math.round(tableW * 0.11));
    const colName = Math.round(tableW * 0.47);
    const colQty = Math.max(16, Math.round(tableW * 0.07));
    const colNote = tableW - colPos - colName - colQty;
    const xs = [x0, x0 + colPos, x0 + colPos + colName, x0 + colPos + colName + colQty, x0 + tableW];
    const tableH = headerH + shown.length * rowH;
    parts.push(rect(x0, y0, tableW, tableH, TITLE_W));
    parts.push(line(x0, y0 + headerH, x0 + tableW, y0 + headerH, TITLE_W));
    for (let i = 1; i < 4; i++) parts.push(line(xs[i], y0, xs[i], y0 + tableH, TITLE_LINE_W));
    for (let r = 1; r <= shown.length; r++) parts.push(line(x0, y0 + headerH + r * rowH, x0 + tableW, y0 + headerH + r * rowH, TITLE_LINE_W));
    const headers = ['Поз. обозначение', 'Наименование', 'Кол.', 'Примечание'];
    const centers = [(xs[0] + xs[1]) / 2, xs[1] + 2, (xs[2] + xs[3]) / 2, xs[3] + 2];
    const anchors = ['middle', 'start', 'middle', 'start'];
    headers.forEach(function(h, i){ parts.push(text(centers[i], y0 + 4.2, h, { size: 2.4, anchor: anchors[i], weight: '600' })); });
    shown.forEach(function(row, i){
      const ty = y0 + headerH + i * rowH + 3.6;
      parts.push(text(centers[0], ty, row.pos, { size: 2.3, anchor: 'middle' }));
      const nameLines = wrapText(row.name, colName - 4, 2.2, 1);
      parts.push(text(centers[1], ty, nameLines[0] || row.name, { size: 2.2, anchor: 'start' }));
      parts.push(text(centers[2], ty, row.qty, { size: 2.3, anchor: 'middle' }));
      const noteLines = wrapText(row.note, colNote - 4, 2.1, 1);
      parts.push(text(centers[3], ty, noteLines[0] || row.note, { size: 2.1, anchor: 'start' }));
    });
    if (rows.length > shown.length) {
      parts.push(text(x0 + tableW, y0 + tableH + 4, 'Не поместилось строк: ' + (rows.length - shown.length), { size: 2.5, anchor: 'end' }));
    }
    return svgOpen(W, H, 'Перечень элементов — ' + s.title, fontFamily, fontCss) + parts.join('') + '</svg>';
  }

  function renderSvg(raw, options){
    const s = normalize(raw);
    const opts = options || {};
    const fmt = FORMATS[s.format] || FORMATS.A4;
    const W = fmt.w, H = fmt.h;
    const fontFamily = opts.fontFamily || "'EA Sans', Arial, sans-serif";
    const fontCss = opts.fontFaceCss ? '<defs><style>' + opts.fontFaceCss + '</style></defs>' : '';
    const parts = frameParts(W, H);

    const compact = s.frame !== 'full';
    const titleH = compact ? 15 : 55;
    const tbY = H - 5 - titleH;
    const totalSheets = s.elementsSheet ? 2 : 1;
    parts.push(drawTitleBlock(s, W - 5 - 185, tbY, { compact: compact, sheet: 1, totalSheets: totalSheets }));

    /* Таблица потребителей внизу листа; отступ до основной надписи — 12 мм. */
    const lay = tableLayout(s, W);
    const tableBottom = tbY - 12;
    const tableTop = tableBottom - lay.total;
    parts.push(drawConsumerTable(s, tableTop, lay));
    const bottomLimit = tableTop - 4;

    const right = W - 15;
    const busStartX = 45;
    const areaStart = 60, areaEnd = right;
    const inputTop = 8, qfTop = 23;
    const firstBusY = 40;
    const busGap = 5.0;
    const groups = s.groups;
    const showN = s.input.showN, showPE = s.input.showPE;
    const phaseXs = s.input.phases === 3 ? [31, 35, 39] : [31];
    const levelDefs = [];
    phaseXs.forEach(function(x, i){
      levelDefs.push({ kind: s.input.phases === 3 ? PHASES[i] : 'L', x: x, level: i, startY: qfTop + BREAKER_H });
    });
    let nextLevel = s.input.phases;
    const xPE = showPE ? 22.5 : null;
    const xN = showN ? (showPE ? 26.0 : 22.5) : null;
    if (showN) { levelDefs.push({ kind: 'N', x: xN, level: nextLevel, startY: inputTop }); nextLevel += 1; }
    if (showPE) { levelDefs.push({ kind: 'PE', x: xPE, level: nextLevel, startY: inputTop }); nextLevel += 1; }
    const busLevels = nextLevel;

    /* Описание ввода. */
    const textX = busStartX + 4;
    parts.push(text(textX, 11.5, 'Ввод ' + inputDescriptor(s), { size: 3.5, anchor: 'start', weight: '600' }));
    parts.push(text(textX, 15.2, s.input.source || '—', { size: 2.5, anchor: 'start' }));
    parts.push(text(textX, 18.9, s.input.cable || '—', { size: 2.5, anchor: 'start' }));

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

    /* QF1: для 3 фаз — три полюса с механической связью; для 1 фазы — один. */
    const qfLabelX = s.input.phases === 3 ? 49 : 36.5;
    phaseXs.forEach(function(x){
      parts.push(line(x, inputTop, x, qfTop, LINE_W));
      parts.push(breakerSymbol(x, qfTop, 1, true));
    });
    if (s.input.phases === 3) {
      parts.push(line(phaseXs[0] - 1.4, qfTop + 7.0, phaseXs[phaseXs.length - 1] + 1.4, qfTop + 7.0, LINE_W, 'stroke-dasharray="3 1" data-pole-link="1"'));
    }
    parts.push(text(qfLabelX, qfTop + 2.6, s.input.breaker.designation, { size: 3.5, anchor: 'start', weight: '700' }));
    parts.push(text(qfLabelX, qfTop + 6.2, s.input.breaker.type || '—', { size: 2.5, anchor: 'start' }));
    const inRating = (s.input.breaker.curve || '') + (s.input.breaker.rating || '');
    parts.push(text(qfLabelX, qfTop + 9.8, inputPoles(s) + 'P' + (inRating ? ' · ' + inRating : ''), { size: 2.5, anchor: 'start' }));

    let rows = 0, cols = 0, slotW = 0, rowH = 0;
    const maxCols = Math.max(1, Math.min(14, Math.floor((areaEnd - areaStart) / 24)));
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

    for (let r = 0; r < rowCount; r++) {
      const rowBase = rowBases[r];
      const rowGroups = rows ? groups.slice(r * cols, r * cols + cols) : [];
      const moreRows = r < rows - 1;
      const lastGroupX = rowGroups.length ? areaStart + (rowGroups.length - 0.5) * slotW : busStartX + 80;
      const has3phGroup = rowGroups.some(function(g){ return Number(g.phases) === 3; });
      const busEnd = Math.min(areaEnd, lastGroupX + (has3phGroup ? 14 : 10));

      levelDefs.forEach(function(def){
        const by = rowBase + def.level * busGap;
        parts.push(line(def.x, by, busStartX, by, LINE_W));
        if (moreRows) parts.push(dot(def.x, by));
        parts.push(line(busStartX, by, busEnd, by, BUS_W));
        parts.push(text(busStartX + 2, by - 1.4, def.kind, { size: 2.5, anchor: 'start', weight: '600' }));
      });

      if (!rows) {
        const lastY = rowBase + (busLevels - 1) * busGap;
        parts.push(text(W / 2 + 12, (lastY + bottomLimit) / 2, 'Добавьте отходящие группы', { size: 4, fill: '#555' }));
        continue;
      }

      rowGroups.forEach(function(g, colIndex){
        const index = r * cols + colIndex;
        const x = areaStart + (colIndex + 0.5) * slotW;
        const is3 = s.input.phases === 3 && Number(g.phases) === 3;
        const phaseOffsets = is3 ? [-4.0, 0, 4.0] : [0];
        const groupKinds = is3 ? ['L1', 'L2', 'L3'] : [s.input.phases === 3 ? (PHASES.indexOf(g.phase) >= 0 ? g.phase : 'L1') : 'L'];
        const lastBusY = rowBase + (busLevels - 1) * busGap;
        const gy = lastBusY + 11;
        const endY = gy + BREAKER_H + 13;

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
          parts.push(text(xp - 0.9, endY - (is3 ? 3.4 : 3.6), phLab, { size: is3 ? 1.5 : 2.0, anchor: 'end', extra: 'data-wire-label="circuit"' }));
        });
        if (is3) {
          parts.push(line(x - 4.0 - 1.4, gy + 7.0, x + 4.0 + 1.4, gy + 7.0, LINE_W, 'stroke-dasharray="3 1" data-pole-link="1"'));
        }

        const offsetN = showN ? (is3 ? -8.2 : -4.8) : null;
        const offsetPE = showPE ? (showN ? (is3 ? -11.4 : -8.2) : (is3 ? -8.2 : -4.8)) : null;
        if (showN) {
          const xNg = x + offsetN;
          const defN = levelDefs.filter(function(d){ return d.kind === 'N'; })[0];
          const yN = rowBase + defN.level * busGap;
          const hopsN = levelDefs.filter(function(d){ return d.level > defN.level; }).map(function(d){ return rowBase + d.level * busGap; });
          parts.push(dot(xNg, yN));
          parts.push(vLineWithHops(xNg, yN, endY, hopsN, LINE_W));
          parts.push(arrow(xNg, endY));
          if (!is3) parts.push(text(xNg - 0.9, endY - 3.6, 'N', { size: 1.8, anchor: 'end', extra: 'data-wire-label="N"' }));
        }
        if (showPE) {
          const xPg = x + offsetPE;
          const defP = levelDefs.filter(function(d){ return d.kind === 'PE'; })[0];
          const yP = rowBase + defP.level * busGap;
          parts.push(dot(xPg, yP));
          parts.push(line(xPg, yP, xPg, endY, LINE_W));
          parts.push(arrow(xPg, endY));
          if (!is3) parts.push(text(xPg - 0.9, endY - 3.6, 'PE', { size: 1.8, anchor: 'end', extra: 'data-wire-label="PE"' }));
        }

        const labelX = x + (is3 ? 9.0 : 4.7);
        parts.push(text(labelX, gy - 1.5, phaseLabel(s, g), { size: 2.5, anchor: 'start', weight: '600' }));
        parts.push(text(labelX, gy + 2.7, g.designation, { size: 3.5, anchor: 'start', weight: '700' }));
        const rating = (g.curve || '') + (g.rating || '');
        parts.push(text(labelX, gy + 5.9, groupPoles(g) + 'P' + (rating ? ' · ' + rating : ''), { size: 2.5, anchor: 'start' }));

        let ty = endY + 4.2;
        const maxWidth = Math.max(12, slotW - 2);
        const compactLabel = rowH < 72;
        const cableSize = compactLabel ? 1.9 : 2.5, cableLh = cableSize * 1.18;
        const loadSize = compactLabel ? 2.0 : 2.5, loadLh = loadSize * 1.18;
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

    return svgOpen(W, H, s.title, fontFamily, fontCss) + parts.join('') + '</svg>';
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
    phaseLabel: phaseLabel,
    groupPower: groupPower,
    groupCurrent: groupCurrent,
    circuitLabel: circuitLabel,
    elementRows: elementRows,
    panelMetrics: panelMetrics,
    exportJson: exportJson,
    importJson: importJson,
    renderSvg: renderSvg,
    renderElementListSvg: renderElementListSvg,
    wrapText: wrapText
  };
});
