/* Генератор однолинейных схем щитов: чистая модель, валидация, JSON и SVG.
 * Модуль не зависит от DOM и используется интерфейсом singleline-dialog.js. */
(function(root, factory){
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.EASingleLine = api;
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this), function(){
  'use strict';

  const SCHEMA_VERSION = 1;
  const MAX_GROUPS = 24;
  const MAX_FILE_BYTES = 2 * 1024 * 1024;
  const FORMATS = {
    A4: { w: 297, h: 210, label: 'A4' },
    A3: { w: 420, h: 297, label: 'A3' }
  };

  function clean(value, max){
    return String(value === null || value === undefined ? '' : value)
      .replace(/[\u0000-\u001f\u007f]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, max || 120);
  }
  function makeId(index){
    return 'g' + (index + 1);
  }
  function defaultGroup(index){
    return {
      id: makeId(index),
      designation: 'QF' + (index + 2),
      rating: index === 0 ? '16' : '10',
      curve: 'C',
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
        breaker: { designation: 'QF1', rating: '25', curve: 'C' }
      },
      groups: [defaultGroup(0), defaultGroup(1), defaultGroup(2)]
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
      return {
        id: id,
        designation: clean(g.designation, 20) || ('QF' + (index + 2)),
        rating: clean(g.rating, 12),
        curve: clean(g.curve, 8) || 'C',
        cable: clean(g.cable, 120),
        load: clean(g.load, 120),
        note: clean(g.note, 120)
      };
    });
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
        voltage: clean(inputRaw.voltage, 12) || (phases === 1 ? '230' : '400'),
        breaker: {
          designation: clean(breakerRaw.designation, 20) || 'QF1',
          rating: clean(breakerRaw.rating, 12),
          curve: clean(breakerRaw.curve, 8) || 'C'
        }
      },
      groups: groups
    };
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

  function validate(raw){
    const s = normalize(raw);
    const errors = [];
    if (s.groups.length > MAX_GROUPS) errors.push('На одной схеме допускается не более ' + MAX_GROUPS + ' отходящих групп.');
    const seen = new Map();
    [s.input.breaker.designation].concat(s.groups.map(function(g){ return g.designation; })).forEach(function(d){
      if (!d) return;
      seen.set(d, (seen.get(d) || 0) + 1);
    });
    const dup = [];
    seen.forEach(function(count, designation){ if (count > 1) dup.push(designation); });
    if (dup.length) errors.push('Повторяются обозначения аппаратов: ' + dup.join(', ') + '.');
    ['rating'].forEach(function(field){
      if (s.input.breaker[field] && !/^\d+(?:[.,]\d+)?$/.test(s.input.breaker[field])) errors.push('Номинал вводного автомата должен быть числом.');
    });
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
    return '<line x1="' + f(x1) + '" y1="' + f(y1) + '" x2="' + f(x2) + '" y2="' + f(y2) + '" stroke="#000" stroke-width="' + f(width || 0.5) + '"' + (extra ? ' ' + extra : '') + '/>';
  }
  function rect(x, y, w, h, width, fill){
    return '<rect x="' + f(x) + '" y="' + f(y) + '" width="' + f(w) + '" height="' + f(h) + '" fill="' + (fill || 'none') + '" stroke="#000" stroke-width="' + f(width || 0.5) + '"/>';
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

  function drawTitleBlock(s, x0, y0){
    const parts = [];
    const w = 185, h = 55;
    parts.push(rect(x0, y0, w, h, 0.7));
    /* Левая часть: таблица изменений 65×55 (7, 10, 23, 15, 10 × 5 строк). */
    const colW = [7, 10, 23, 15, 10];
    let cx = x0;
    for (let i = 0; i < colW.length - 1; i++) {
      cx += colW[i];
      parts.push(line(cx, y0, cx, y0 + h, 0.35));
    }
    const headers = ['Изм.', 'Лист', '№ докум.', 'Подп.', 'Дата'];
    let hx = x0;
    for (let i = 0; i < headers.length; i++) {
      parts.push(text(hx + colW[i] / 2, y0 + 7, headers[i], { size: 2.5 }));
      hx += colW[i];
    }
    for (let r = 1; r < 5; r++) parts.push(line(x0, y0 + r * 11, x0 + 65, y0 + r * 11, 0.35));

    /* Правая часть 120×55. */
    const rx = x0 + 65;
    parts.push(line(rx, y0, rx, y0 + h, 0.7));
    /* Обозначение документа. */
    parts.push(line(rx, y0 + 15, x0 + w, y0 + 15, 0.35));
    parts.push(text(rx + 60, y0 + 10.4, s.code || '—', { size: 5, weight: '700' }));
    /* Наименование + Лит./Масса/Масштаб. */
    parts.push(line(rx, y0 + 35, x0 + w, y0 + 35, 0.35));
    parts.push(line(x0 + 135, y0 + 15, x0 + 135, y0 + 35, 0.35));
    parts.push(line(x0 + 145, y0 + 15, x0 + 145, y0 + 35, 0.35));
    parts.push(line(x0 + 160, y0 + 15, x0 + 160, y0 + 35, 0.35));
    parts.push(line(x0 + 135, y0 + 20, x0 + 185, y0 + 20, 0.35));
    const titleLines = wrapText(s.title, 64, 3.5, 3);
    const titleStart = y0 + 25 - (titleLines.length - 1) * 1.9;
    parts.push(textLines(titleLines, x0 + 100, titleStart, 3.5));
    parts.push(text(x0 + 140, y0 + 18.6, 'Лит.', { size: 2.5 }));
    parts.push(text(x0 + 152.5, y0 + 18.6, 'Масса', { size: 2.5 }));
    parts.push(text(x0 + 172.5, y0 + 18.6, 'Масштаб', { size: 2.5 }));
    parts.push(text(x0 + 140, y0 + 28.3, s.litera || '—', { size: 3.5 }));
    parts.push(text(x0 + 152.5, y0 + 28.3, s.mass || '—', { size: 3.5 }));
    parts.push(text(x0 + 172.5, y0 + 28.3, s.scale || '—', { size: 3.5 }));
    /* Организация + Лист/Листов. */
    parts.push(line(x0 + 135, y0 + 35, x0 + 135, y0 + 55, 0.35));
    parts.push(line(x0 + 160, y0 + 35, x0 + 160, y0 + 55, 0.35));
    parts.push(line(x0 + 135, y0 + 40, x0 + 185, y0 + 40, 0.35));
    const orgLines = wrapText(s.organization || '', 64, 3.5, 2);
    if (orgLines.length) {
      const orgStart = y0 + 46.5 - (orgLines.length - 1) * 1.8;
      parts.push(textLines(orgLines, x0 + 100, orgStart, 3.5));
    }
    parts.push(text(x0 + 147.5, y0 + 38.6, 'Лист', { size: 2.5 }));
    parts.push(text(x0 + 172.5, y0 + 38.6, 'Листов', { size: 2.5 }));
    parts.push(text(x0 + 147.5, y0 + 50.2, '1', { size: 5 }));
    parts.push(text(x0 + 172.5, y0 + 50.2, '1', { size: 5 }));
    return parts.join('');
  }

  function breaker(x, yTop){
    /* Упрощённый однолинейный знак автоматического выключателя:
     * размыкающий контакт с крестиком на неподвижном контакте. */
    const parts = [];
    parts.push(line(x, yTop, x, yTop + 0.8, 0.5));
    parts.push(line(x, yTop + 0.8, x + 4.2, yTop + 6.4, 0.55));
    parts.push(line(x + 0.4, yTop + 4.2, x + 2.4, yTop + 6.2, 0.35));
    parts.push(line(x + 2.4, yTop + 4.2, x + 0.4, yTop + 6.2, 0.35));
    parts.push('<circle cx="' + f(x) + '" cy="' + f(yTop) + '" r="0.55" fill="#000"/>');
    parts.push('<circle cx="' + f(x) + '" cy="' + f(yTop + 6.8) + '" r="0.55" fill="#000"/>');
    return parts.join('');
  }

  function renderSvg(raw, options){
    const s = normalize(raw);
    const opts = options || {};
    const fmt = FORMATS[s.format] || FORMATS.A4;
    const W = fmt.w, H = fmt.h;
    const fontFamily = opts.fontFamily || "'EA Sans', Arial, sans-serif";
    const fontCss = opts.fontFaceCss ? '<defs><style>' + opts.fontFaceCss + '</style></defs>' : '';
    const parts = [];
    parts.push('<rect x="0" y="0" width="' + W + '" height="' + H + '" fill="#fff"/>');
    /* Рамка по ГОСТ 2.301: слева 20 мм, остальные поля 5 мм. */
    parts.push(rect(20, 5, W - 25, H - 10, 0.7));
    parts.push(drawTitleBlock(s, W - 5 - 185, H - 5 - 55));

    const left = 30, right = W - 15;
    const feedX = 38;
    const topY = 18;
    const qfTop = topY + 6;
    const busTop = topY + 28;
    const bottomLimit = H - 5 - 55 - 8;
    const phasesLabel = (s.input.phases === 3 ? '3~' : '1~') + ' ' + s.input.voltage + ' В';

    /* Ввод. */
    parts.push(text(feedX + 4, topY - 1, 'Ввод ' + phasesLabel, { size: 3.5, anchor: 'start', weight: '600' }));
    parts.push(line(feedX, topY, feedX, qfTop, 0.5));
    const tickCount = s.input.phases === 3 ? 3 : 1;
    for (let i = 0; i < tickCount; i++) {
      const ty = qfTop - 2.2 - i * 2.2;
      parts.push(line(feedX - 2, ty + 1.6, feedX + 2, ty - 1.6, 0.45));
    }
    parts.push(breaker(feedX, qfTop));
    const inLabelX = feedX + 7;
    parts.push(text(inLabelX, qfTop + 3.2, s.input.breaker.designation, { size: 3.5, anchor: 'start', weight: '700' }));
    const inRating = (s.input.breaker.curve || '') + (s.input.breaker.rating || '');
    if (inRating) parts.push(text(inLabelX, qfTop + 7.2, inRating, { size: 2.5, anchor: 'start' }));

    const groups = s.groups;
    if (!groups.length) {
      parts.push(line(feedX, qfTop + 6.8, feedX, busTop + 12, 0.5));
      parts.push(text(W / 2 + 12, (busTop + bottomLimit) / 2, 'Добавьте отходящие группы', { size: 4, fill: '#555' }));
    } else {
      const areaStart = feedX + 16, areaEnd = right;
      const maxCols = Math.max(1, Math.min(14, Math.floor((areaEnd - areaStart) / 24)));
      const rows = Math.ceil(groups.length / maxCols);
      const cols = Math.ceil(groups.length / rows);
      const slotW = (areaEnd - areaStart) / cols;
      const availH = bottomLimit - busTop;
      const rowH = Math.min(56, availH / rows);
      const busYs = [];
      for (let r = 0; r < rows; r++) busYs.push(busTop + r * rowH);
      const lastBusY = busYs[busYs.length - 1];

      /* Общий ввод до последней шины. */
      parts.push(line(feedX, qfTop + 6.8, feedX, lastBusY, 0.5));

      for (let r = 0; r < rows; r++) {
        const rowGroups = groups.slice(r * cols, r * cols + cols);
        const busY = busYs[r];
        const lastX = areaStart + (rowGroups.length - 0.5) * slotW;
        const busEnd = Math.min(areaEnd, lastX + Math.min(8, slotW * 0.32));
        parts.push(line(feedX, busY, busEnd, busY, 1.2));
        parts.push('<circle cx="' + f(feedX) + '" cy="' + f(busY) + '" r="0.75" fill="#000"/>');
        parts.push(text(feedX + 2.5, busY - 1.4, r === 0 ? 'Шина' : 'Шина (продолжение)', { size: 2.5, anchor: 'start', fill: '#333' }));

        rowGroups.forEach(function(g, colIndex){
          const index = r * cols + colIndex;
          const x = areaStart + (colIndex + 0.5) * slotW;
          const gy = busY + 5;
          const endY = gy + 6.8 + 5.2;
          parts.push(line(x, busY, x, gy, 0.5));
          parts.push(breaker(x, gy));
          parts.push(line(x, endY - 5.2, x, endY, 0.5));
          parts.push('<path d="M ' + f(x - 1.5) + ' ' + f(endY - 2.4) + ' L ' + f(x) + ' ' + f(endY) + ' L ' + f(x + 1.5) + ' ' + f(endY - 2.4) + '" fill="none" stroke="#000" stroke-width="0.5" stroke-linecap="round" stroke-linejoin="round"/>');

          parts.push(text(x + 5.3, gy + 2.8, g.designation, { size: 3.5, anchor: 'start', weight: '700' }));
          const rating = (g.curve || '') + (g.rating || '');
          if (rating) parts.push(text(x + 5.3, gy + 6.0, rating, { size: 2.5, anchor: 'start' }));

          let ty = endY + 3.8;
          const maxWidth = Math.max(12, slotW - 2);
          const compact = rowH < 40;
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
          if (g.note && rowH >= 42) {
            const noteLines = wrapText(g.note, maxWidth, 2.1, 1);
            if (noteLines.length) parts.push(text(x, ty, noteLines[0], { size: 2.1, fill: '#333' }));
          }
          if (index === groups.length - 1) { /* последний элемент — просто ориентир для сетки */ }
        });
      }
    }

    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" width="' + W + 'mm" height="' + H + 'mm" role="img" aria-label="' + esc(s.title) + '" font-family="' + esc(fontFamily) + '" style="background:#fff;color:#000" shape-rendering="geometricPrecision">' +
      fontCss + '<title>' + esc(s.title) + '</title>' + parts.join('') + '</svg>';
  }

  return {
    SCHEMA_VERSION: SCHEMA_VERSION,
    MAX_GROUPS: MAX_GROUPS,
    MAX_FILE_BYTES: MAX_FILE_BYTES,
    FORMATS: FORMATS,
    defaultScheme: defaultScheme,
    defaultGroup: defaultGroup,
    normalize: normalize,
    validate: validate,
    nextDesignation: nextDesignation,
    exportJson: exportJson,
    importJson: importJson,
    renderSvg: renderSvg,
    wrapText: wrapText
  };
});
