/* Генератор однолинейных схем щитов: чистая модель, валидация, JSON и SVG.
 * Схема содержит ввод L/N/PE, фазные группы, УГО автоматов по ГОСТ 2.755-87,
 * рамку и основную надпись, а также лист перечня элементов. */
(function(root, factory){
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.EASingleLine = api;
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this), function(){
  'use strict';

  const SCHEMA_VERSION = 2;
  const MAX_GROUPS = 24;
  const MAX_FILE_BYTES = 2 * 1024 * 1024;
  const FORMATS = {
    A4: { w: 297, h: 210, label: 'A4', maxGroups: 18 },
    A3: { w: 420, h: 297, label: 'A3', maxGroups: 24 }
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
  function has(obj, key){
    return !!obj && Object.prototype.hasOwnProperty.call(obj, key);
  }
  function initial(obj, key, fallback){
    return has(obj, key) ? clean(obj[key], 160) : fallback;
  }
  function makeId(index){
    return 'g' + (index + 1);
  }
  function autoPhase(phases, index){
    return Number(phases) === 1 ? 'L1' : PHASES[index % PHASES.length];
  }
  function defaultGroup(index, phases){
    const ph = Number(phases) === 1 ? 1 : 3;
    return {
      id: makeId(index),
      designation: 'QF' + (index + 2),
      type: 'ВА47-29',
      rating: index === 0 ? '16' : '10',
      curve: 'C',
      phase: autoPhase(ph, index),
      cable: index === 0 ? 'ВВГнг(А)-LS 3×2,5' : 'ВВГнг(А)-LS 3×1,5',
      load: 'Группа ' + (index + 1),
      note: ''
    };
  }
  function defaultScheme(){
    return {
      schemaVersion: SCHEMA_VERSION,
      format: 'A4',
      title: 'Щит распределительный. Схема электрическая однолинейная',
      code: 'ЭА.001',
      organization: '',
      litera: '',
      mass: '',
      scale: '',
      input: {
        phases: 3,
        voltage: '400',
        frequency: '50',
        source: 'От ВРУ-1',
        cable: 'ВВГнг(А)-LS 5×6',
        breaker: { designation: 'QF1', type: 'ВА47-29', rating: '25', curve: 'C' }
      },
      groups: [defaultGroup(0, 3), defaultGroup(1, 3), defaultGroup(2, 3)]
    };
  }

  function normalize(raw){
    const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    const inputRaw = src.input && typeof src.input === 'object' && !Array.isArray(src.input) ? src.input : {};
    const breakerRaw = inputRaw.breaker && typeof inputRaw.breaker === 'object' && !Array.isArray(inputRaw.breaker) ? inputRaw.breaker : {};
    const phases = Number(inputRaw.phases) === 1 ? 1 : 3;
    const sourceGroups = Array.isArray(src.groups) ? src.groups.slice(0, MAX_GROUPS) : [];
    const usedIds = new Set();
    const groups = sourceGroups.map(function(item, index){
      const g = item && typeof item === 'object' && !Array.isArray(item) ? item : {};
      let id = clean(g.id, 60) || makeId(index);
      if (usedIds.has(id)) id = makeId(index);
      while (usedIds.has(id)) id = id + '_' + index;
      usedIds.add(id);
      const rawPhase = clean(g.phase, 8);
      return {
        id: id,
        designation: clean(g.designation, 20) || ('QF' + (index + 2)),
        type: initial(g, 'type', 'ВА47-29') || '—',
        rating: clean(g.rating, 12),
        curve: clean(g.curve, 8) || 'C',
        phase: phases === 1 ? 'L1' : (PHASES.indexOf(rawPhase) >= 0 ? rawPhase : autoPhase(phases, index)),
        cable: clean(g.cable, 120),
        load: clean(g.load, 120),
        note: clean(g.note, 120)
      };
    });
    const breaker = {
      designation: clean(breakerRaw.designation, 20) || 'QF1',
      type: initial(breakerRaw, 'type', 'ВА47-29') || '—',
      rating: clean(breakerRaw.rating, 12),
      curve: clean(breakerRaw.curve, 8) || 'C'
    };
    const voltage = clean(inputRaw.voltage, 12) || (phases === 1 ? '230' : '400');
    return {
      schemaVersion: SCHEMA_VERSION,
      format: src.format === 'A3' ? 'A3' : 'A4',
      title: clean(src.title, 160) || 'Схема электрическая однолинейная',
      code: clean(src.code, 60),
      organization: clean(src.organization, 120),
      litera: clean(src.litera, 10),
      mass: clean(src.mass, 20),
      scale: clean(src.scale, 20),
      input: {
        phases: phases,
        voltage: voltage,
        frequency: clean(inputRaw.frequency, 12) || '50',
        source: initial(inputRaw, 'source', 'От ВРУ-1'),
        cable: initial(inputRaw, 'cable', phases === 3 ? 'ВВГнг(А)-LS 5×6' : 'ВВГнг(А)-LS 3×6'),
        breaker: breaker
      },
      groups: groups
    };
  }

  function maxGroups(format){
    return (FORMATS[format] || FORMATS.A4).maxGroups;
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
    if (s.input.phases === 1) return '1NPE~ ' + freq + ' Гц ' + s.input.voltage + ' В';
    return '3NPE~ ' + freq + ' Гц ' + s.input.voltage + '/' + inputPhaseVoltage(s.input.voltage) + ' В';
  }
  function phaseLabel(raw, group){
    const s = normalize(raw);
    if (s.input.phases === 1) return 'L';
    const ch = String(group && group.phase || 'L1');
    return PHASES.indexOf(ch) >= 0 ? ch : 'L1';
  }
  function inputPoles(raw){
    return normalize(raw).input.phases === 3 ? 3 : 1;
  }
  function deviceName(device, kind){
    const type = clean(device && device.type, 60);
    const rating = clean(device && device.rating, 12);
    const curve = clean(device && device.curve, 8);
    const base = kind === 'input' ? 'Автоматический выключатель' : 'Автоматический выключатель';
    const parts = [base];
    if (type && type !== '—') parts.push(type);
    if (rating) parts.push(rating + ' А');
    if (curve) parts.push('хар. ' + curve);
    return parts.join(' ');
  }
  function elementRows(raw){
    const s = normalize(raw);
    const rows = [{
      pos: s.input.breaker.designation,
      name: deviceName(s.input.breaker, 'input'),
      qty: '1',
      note: 'Ввод, ' + inputPoles(s) + 'P'
    }];
    s.groups.forEach(function(g){
      const cable = g.cable || '—';
      rows.push({
        pos: g.designation,
        name: deviceName(g, 'group'),
        qty: '1',
        note: phaseLabel(s, g) + ' · ' + cable
      });
    });
    return rows.sort(function(a, b){
      return String(a.pos).localeCompare(String(b.pos), 'ru', { numeric: true });
    });
  }

  function validate(raw){
    const s = normalize(raw);
    const errors = [];
    if (s.groups.length > maxGroups(s.format)) {
      errors.push('Для формата ' + s.format + ' допускается не более ' + maxGroups(s.format) + ' отходящих групп' +
        (s.format === 'A4' ? '; выберите A3 или сократите список.' : '.'));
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
    s.groups.forEach(function(g, index){
      if (g.rating && !/^\d+(?:[.,]\d+)?$/.test(g.rating)) errors.push('Номинал группы ' + (index + 1) + ' должен быть числом.');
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
  /* Вертикальная линия с небольшими дугами-мостиками в местах пересечения шин без соединения. */
  function vLineWithHops(x, y1, y2, hops, width){
    const active = (hops || []).filter(function(y){ return y > y1 + 1.3 && y < y2 - 1.3; }).sort(function(a, b){ return a - b; });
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
    return '<text ' + attrs + (o.weight ? ' font-weight="' + o.weight + '"' : '') + '>' + esc(value) + '</text>';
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

  function drawTitleBlock(s, x0, y0, options){
    const o = options || {};
    const parts = [];
    const w = 185, h = 55;
    parts.push(rect(x0, y0, w, h, TITLE_W));
    /* Левая часть: таблица изменений 65×55 (7, 10, 23, 15, 10 × 5 строк). */
    const colW = [7, 10, 23, 15, 10];
    let cx = x0;
    for (let i = 0; i < colW.length - 1; i++) {
      cx += colW[i];
      parts.push(line(cx, y0, cx, y0 + h, TITLE_LINE_W));
    }
    const headers = ['Изм.', 'Лист', '№ докум.', 'Подп.', 'Дата'];
    let hx = x0;
    for (let i = 0; i < headers.length; i++) {
      parts.push(text(hx + colW[i] / 2, y0 + 7, headers[i], { size: 2.5 }));
      hx += colW[i];
    }
    for (let r = 1; r < 5; r++) parts.push(line(x0, y0 + r * 11, x0 + 65, y0 + r * 11, TITLE_LINE_W));

    /* Правая часть 120×55. */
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
    parts.push(text(x0 + 172.5, y0 + 50.2, String(o.totalSheets || 2), { size: 5 }));
    return parts.join('');
  }

  /* УГО автоматического выключателя по ГОСТ 2.755-87 (табл. 3, п. 2):
   * неподвижный контакт с крестиком «функция выключателя», подвижный контакт
   * с «ступенькой» автоматического срабатывания. Все линии одной толщины. */
  function breakerSymbol(x, yTop){
    const parts = [];
    parts.push(line(x, yTop, x, yTop + 2.8, LINE_W));
    parts.push(line(x - 1.0, yTop + 0.4, x + 1.0, yTop + 2.2, LINE_W));
    parts.push(line(x + 1.0, yTop + 0.4, x - 1.0, yTop + 2.2, LINE_W));
    parts.push(path('M ' + f(x) + ' ' + f(yTop + 7.0) +
      ' L ' + f(x + 1.7) + ' ' + f(yTop + 3.4) +
      ' L ' + f(x + 2.5) + ' ' + f(yTop + 3.4) +
      ' L ' + f(x + 3.4) + ' ' + f(yTop + 0.6), LINE_W));
    return parts.join('');
  }
  function breakerHeight(){ return 7.0; }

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

  function renderSvg(raw, options){
    const s = normalize(raw);
    const opts = options || {};
    const fmt = FORMATS[s.format] || FORMATS.A4;
    const W = fmt.w, H = fmt.h;
    const fontFamily = opts.fontFamily || "'EA Sans', Arial, sans-serif";
    const fontCss = opts.fontFaceCss ? '<defs><style>' + opts.fontFaceCss + '</style></defs>' : '';
    const parts = frameParts(W, H);
    parts.push(drawTitleBlock(s, W - 5 - 185, H - 5 - 55, { sheet: 1, totalSheets: 2 }));

    const right = W - 15;
    const xL = 30, xN = 34, xPE = 38;
    const busStartX = 42;
    const areaStart = 58, areaEnd = right;
    const inputTop = 9;
    const qfTop = 25;
    const firstBusY = 44;
    const bottomLimit = H - 5 - 55 - 8;
    const busGap = 5.5;
    const groups = s.groups;
    const desc = inputDescriptor(s);
    const poles = inputPoles(s);

    /* Ввод: три фазных проводника (однолинейно), N и PE отдельными линиями. */
    parts.push(text(busStartX + 4, 13, 'Ввод ' + desc, { size: 3.5, anchor: 'start', weight: '600' }));
    parts.push(text(busStartX + 4, 17.6, s.input.source || '—', { size: 2.5, anchor: 'start' }));
    parts.push(text(busStartX + 4, 22.0, s.input.cable || '—', { size: 2.5, anchor: 'start' }));

    let rows = 0, cols = 0, slotW = 0, rowH = 0;
    const maxCols = Math.max(1, Math.min(14, Math.floor((areaEnd - areaStart) / 24)));
    if (groups.length) {
      rows = Math.ceil(groups.length / maxCols);
      cols = Math.ceil(groups.length / rows);
      slotW = (areaEnd - areaStart) / cols;
      rowH = (bottomLimit - firstBusY) / rows;
    }
    const rowCount = rows || 1;
    const rowYs = [];
    for (let r = 0; r < rowCount; r++) rowYs.push(firstBusY + r * (rows ? rowH : 0));
    const lastRowY = rowYs[rowYs.length - 1];

    /* Линия фазы через QF1. */
    parts.push(line(xL, inputTop, xL, qfTop, LINE_W));
    const tickCount = poles;
    for (let i = 0; i < tickCount; i++) {
      const ty = qfTop - 2.0 - i * 2.0;
      parts.push(line(xL - 2, ty + 1.5, xL + 2, ty - 1.5, LINE_W));
    }
    parts.push(breakerSymbol(xL, qfTop));
    parts.push(text(xL + 4.7, qfTop + 2.8, s.input.breaker.designation, { size: 3.5, anchor: 'start', weight: '700' }));
    const inRating = (s.input.breaker.curve || '') + (s.input.breaker.rating || '');
    parts.push(text(xL + 4.7, qfTop + 6.6, poles + 'P' + (inRating ? ' · ' + inRating : ''), { size: 2.5, anchor: 'start' }));
    parts.push(line(xL, qfTop + breakerHeight(), xL, lastRowY, LINE_W));
    /* N и PE идут к своим шинам без коммутационного аппарата. */
    parts.push(line(xN, inputTop, xN, lastRowY + busGap, LINE_W));
    parts.push(line(xPE, inputTop, xPE, lastRowY + busGap * 2, LINE_W));

    if (!groups.length) {
      /* Пустая схема: показываем шины и подсказку. */
      const yL = firstBusY, yN = yL + busGap, yPE = yN + busGap;
      const busEnd = Math.min(areaEnd, 140);
      parts.push(line(xL, yL, busStartX, yL, LINE_W));
      parts.push(line(xN, yN, busStartX, yN, LINE_W));
      parts.push(line(xPE, yPE, busStartX, yPE, LINE_W));
      parts.push(line(busStartX, yL, busEnd, yL, BUS_W));
      parts.push(line(busStartX, yN, busEnd, yN, BUS_W));
      parts.push(line(busStartX, yPE, busEnd, yPE, BUS_W));
      parts.push(text(busStartX + 3, yL - 1.4, s.input.phases === 3 ? 'L1 L2 L3' : 'L', { size: 2.5, anchor: 'start', weight: '600' }));
      parts.push(text(busStartX + 3, yN - 1.4, 'N', { size: 2.5, anchor: 'start', weight: '600' }));
      parts.push(text(busStartX + 3, yPE - 1.4, 'PE', { size: 2.5, anchor: 'start', weight: '600' }));
      parts.push(text(W / 2 + 12, (yPE + bottomLimit) / 2, 'Добавьте отходящие группы', { size: 4, fill: '#555' }));
    } else {
      for (let r = 0; r < rows; r++) {
        const rowGroups = groups.slice(r * cols, r * cols + cols);
        const yL = rowYs[r], yN = yL + busGap, yPE = yN + busGap;
        const lastGroupX = areaStart + (rowGroups.length - 0.5) * slotW;
        const busEnd = Math.min(areaEnd, lastGroupX + Math.min(10, slotW * 0.35));
        const moreRows = r < rows - 1;

        /* Подвод шин от вводных линий; в местах ответвления — точки. */
        parts.push(line(xL, yL, busStartX, yL, LINE_W));
        parts.push(line(xN, yN, busStartX, yN, LINE_W));
        parts.push(line(xPE, yPE, busStartX, yPE, LINE_W));
        if (moreRows) {
          parts.push(dot(xL, yL));
          parts.push(dot(xN, yN));
          parts.push(dot(xPE, yPE));
        }
        parts.push(line(busStartX, yL, busEnd, yL, BUS_W));
        parts.push(line(busStartX, yN, busEnd, yN, BUS_W));
        parts.push(line(busStartX, yPE, busEnd, yPE, BUS_W));
        parts.push(text(busStartX + 3, yL - 1.4, s.input.phases === 3 ? 'L1 L2 L3' : 'L', { size: 2.5, anchor: 'start', weight: '600' }));
        parts.push(text(busStartX + 3, yN - 1.4, 'N', { size: 2.5, anchor: 'start', weight: '600' }));
        parts.push(text(busStartX + 3, yPE - 1.4, 'PE', { size: 2.5, anchor: 'start', weight: '600' }));

        rowGroups.forEach(function(g, colIndex){
          const x = areaStart + (colIndex + 0.5) * slotW;
          const gy = yPE + 6.5;
          const endY = gy + breakerHeight() + 5.2;
          const xNGroup = x - 3.2;
          const xPEgroup = x - 6.2;

          /* Фаза: ответвление от шины L1/L2/L3 через автомат. */
          parts.push(dot(x, yL));
          parts.push(vLineWithHops(x, yL, gy, [yN, yPE], LINE_W));
          parts.push(breakerSymbol(x, gy));
          parts.push(line(x, gy + breakerHeight(), x, endY, LINE_W));
          parts.push(path('M ' + f(x - 1.5) + ' ' + f(endY - 2.4) + ' L ' + f(x) + ' ' + f(endY) + ' L ' + f(x + 1.5) + ' ' + f(endY - 2.4), LINE_W));
          /* N и PE: отдельные жилы к соответствующим шинам. */
          parts.push(dot(xNGroup, yN));
          parts.push(vLineWithHops(xNGroup, yN, endY, [yPE], LINE_W));
          parts.push(circle(xNGroup, endY, 0.55, '#fff', LINE_W));
          parts.push(dot(xPEgroup, yPE));
          parts.push(line(xPEgroup, yPE, xPEgroup, endY, LINE_W));
          parts.push(circle(xPEgroup, endY, 0.55, '#fff', LINE_W));

          const labelX = x + 4.7;
          parts.push(text(labelX, gy - 1.5, phaseLabel(s, g), { size: 2.5, anchor: 'start', weight: '600' }));
          parts.push(text(labelX, gy + 2.7, g.designation, { size: 3.5, anchor: 'start', weight: '700' }));
          const rating = (g.curve || '') + (g.rating || '');
          parts.push(text(labelX, gy + 5.9, '1P' + (rating ? ' · ' + rating : ''), { size: 2.5, anchor: 'start' }));

          let ty = endY + 3.8;
          const maxWidth = Math.max(12, slotW - 2);
          const compact = rowH < 50;
          const cableSize = compact ? 1.9 : 2.5, cableLh = cableSize * 1.18;
          const loadSize = compact ? 2.0 : 2.5, loadLh = loadSize * 1.18;
          const cableLines = wrapText(g.cable, maxWidth, cableSize, compact ? 1 : 2);
          if (cableLines.length) {
            parts.push(textLines(cableLines, x, ty, cableSize, { lineHeight: cableLh }));
            ty += cableLines.length * cableLh + 0.6;
          }
          const loadLines = wrapText(g.load, maxWidth, loadSize, compact ? 1 : 2);
          if (loadLines.length) {
            parts.push(textLines(loadLines, x, ty, loadSize, { lineHeight: loadLh }));
            ty += loadLines.length * loadLh + 0.5;
          }
          if (g.note && !compact) {
            const noteLines = wrapText(g.note, maxWidth, 2.1, 1);
            if (noteLines.length) parts.push(text(x, ty, noteLines[0], { size: 2.1, fill: '#333' }));
          }
        });
      }
    }

    return svgOpen(W, H, s.title, fontFamily, fontCss) + parts.join('') + '</svg>';
  }

  function renderElementListSvg(raw, options){
    const s = normalize(raw);
    const opts = options || {};
    const fmt = FORMATS[s.format] || FORMATS.A4;
    const W = fmt.w, H = fmt.h;
    const fontFamily = opts.fontFamily || "'EA Sans', Arial, sans-serif";
    const fontCss = opts.fontFaceCss ? '<defs><style>' + opts.fontFaceCss + '</style></defs>' : '';
    const parts = frameParts(W, H);
    parts.push(drawTitleBlock(s, W - 5 - 185, H - 5 - 55, { sheet: 2, totalSheets: 2, title: 'Перечень элементов' }));

    const x0 = 27, tableW = W - 54;
    const y0 = 18, headerH = 6, rowH = 5;
    const rows = elementRows(s);
    const bottomLimit = H - 5 - 55 - 10;
    const maxRows = Math.max(0, Math.floor((bottomLimit - y0 - headerH) / rowH));
    const shown = rows.slice(0, maxRows);
    const colPos = Math.max(24, Math.round(tableW * 0.11));
    const colName = Math.round(tableW * 0.49);
    const colQty = Math.max(14, Math.round(tableW * 0.07));
    const colNote = tableW - colPos - colName - colQty;
    const xs = [x0, x0 + colPos, x0 + colPos + colName, x0 + colPos + colName + colQty, x0 + tableW];
    const tableH = headerH + shown.length * rowH;

    parts.push(text(x0, 14, 'Перечень элементов', { size: 3.5, anchor: 'start', weight: '600' }));
    parts.push(rect(x0, y0, tableW, tableH, TITLE_W));
    parts.push(line(x0, y0 + headerH, x0 + tableW, y0 + headerH, TITLE_W));
    for (let i = 1; i < 4; i++) parts.push(line(xs[i], y0, xs[i], y0 + tableH, TITLE_LINE_W));
    for (let r = 1; r <= shown.length; r++) parts.push(line(x0, y0 + headerH + r * rowH, x0 + tableW, y0 + headerH + r * rowH, TITLE_LINE_W));

    const headers = ['Поз. обозначение', 'Наименование', 'Кол.', 'Примечание'];
    const centers = [ (xs[0] + xs[1]) / 2, xs[1] + 2, (xs[2] + xs[3]) / 2, xs[3] + 2 ];
    const anchors = ['middle', 'start', 'middle', 'start'];
    headers.forEach(function(h, i){
      parts.push(text(centers[i], y0 + 4.2, h, { size: 2.5, anchor: anchors[i], weight: '600' }));
    });
    shown.forEach(function(row, i){
      const ty = y0 + headerH + i * rowH + 3.7;
      parts.push(text(centers[0], ty, row.pos, { size: 2.5, anchor: 'middle' }));
      const nameLines = wrapText(row.name, colName - 4, 2.3, 1);
      parts.push(text(centers[1], ty, nameLines[0] || row.name, { size: 2.3, anchor: 'start' }));
      parts.push(text(centers[2], ty, row.qty, { size: 2.5, anchor: 'middle' }));
      const noteLines = wrapText(row.note, colNote - 4, 2.2, 1);
      parts.push(text(centers[3], ty, noteLines[0] || row.note, { size: 2.2, anchor: 'start' }));
    });
    if (rows.length > shown.length) {
      parts.push(text(x0 + tableW, y0 + tableH + 4, 'Не поместилось строк: ' + (rows.length - shown.length), { size: 2.5, anchor: 'end' }));
    }
    return svgOpen(W, H, 'Перечень элементов — ' + s.title, fontFamily, fontCss) + parts.join('') + '</svg>';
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
    phaseLabel: phaseLabel,
    elementRows: elementRows,
    exportJson: exportJson,
    importJson: importJson,
    renderSvg: renderSvg,
    renderElementListSvg: renderElementListSvg,
    wrapText: wrapText
  };
});
