/* ElectroAssist — оригинальные векторные иллюстрации распиновок.
 * Рисуются по данным EAPinoutData (src/pinout-data.js), без растровых
 * изображений и внешних ресурсов. Цвета жил заданы явно, чтобы двухцветные
 * проводники читались одинаково в светлой/тёмной теме и при печати. */
(function(root, factory){
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.EAPinoutSvg = api;
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this), function(){
  'use strict';

  const COLORS = {
    white: {fill: '#ffffff', edge: '#7c8798', ru: 'белый'},
    orange: {fill: '#f97316', edge: '#c2410c', ru: 'оранжевый'},
    green: {fill: '#16a34a', edge: '#166534', ru: 'зелёный'},
    blue: {fill: '#2563eb', edge: '#1d4ed8', ru: 'синий'},
    brown: {fill: '#8b5a2b', edge: '#5c3a1a', ru: 'коричневый'},
    red: {fill: '#dc2626', edge: '#991b1b', ru: 'красный'},
    black: {fill: '#1f2937', edge: '#0f172a', ru: 'чёрный'},
    neutral: {fill: '#e2e8f0', edge: '#64748b', ru: 'нейтральный'}
  };
  const MUTED = '#64748b';
  const GOLD = '#d6a11e';
  const GOLD_EDGE = '#8a6410';

  function esc(value){
    return String(value === null || value === undefined ? '' : value)
      .replace(/[&<>"]/g, ch => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[ch]));
  }
  function slug(value){
    return String(value || 'pinout').replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '') || 'pinout';
  }
  function text(x, y, value, opt){
    const o = opt || {};
    return `<text x="${x}" y="${y}" text-anchor="${o.anchor || 'middle'}" font-size="${o.size || 12}" font-weight="${o.weight || 400}" fill="${o.fill || 'currentColor'}"${o.cls ? ` class="${o.cls}"` : ''}>${esc(value)}</text>`;
  }
  function colorOf(name){
    return COLORS[String(name || 'neutral')] || COLORS.neutral;
  }
  function createDefs(entryId){
    const defs = [];
    const seen = new Set();
    function wireFill(baseName, stripeName){
      const base = COLORS[baseName] ? baseName : 'neutral';
      const stripe = COLORS[stripeName] ? stripeName : null;
      if (!stripe || stripe === base) return {fill: colorOf(base).fill, edge: colorOf(base).edge, solid: true};
      const id = `ea-pinout-${slug(entryId)}-${base}-${stripe}`;
      if (!seen.has(id)) {
        seen.add(id);
        defs.push(`<pattern id="${id}" width="16" height="16" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">` +
          `<rect width="16" height="16" fill="${colorOf(base).fill}"/>` +
          `<rect width="6.5" height="16" fill="${colorOf(stripe).fill}"/></pattern>`);
      }
      return {fill: `url(#${id})`, edge: colorOf(base).edge, solid: false};
    }
    return {defs, wireFill};
  }
  function wireMarkup(x, y, w, h, colors, rounded){
    const rx = rounded === undefined ? 4 : rounded;
    const fill = colors.fill;
    return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}" stroke="${colors.edge}" stroke-width="1.4"/>` +
      `<rect x="${x + 5}" y="${y + 4}" width="${Math.max(3, w * 0.17)}" height="${Math.max(4, h - 8)}" rx="2" fill="#ffffff" opacity="0.22"/>`;
  }
  function wrapper(entry, title, aria, svgBody, H, note){
    return `<div class="ea-pinout" data-pinout="${esc(entry.id || '')}">` +
      `<svg viewBox="0 0 760 ${H}" role="img" aria-label="${esc(aria || title)}">` +
      `<title>${esc(title)}</title>${svgBody}</svg>` +
      (note ? `<p class="pinout-note">${esc(note)}</p>` : '') + '</div>';
  }

  /* Модульные разъёмы 4P/6P/8P: вид со стороны контактов. */
  function rjSvg(entry){
    const d = entry.diagram || {};
    const positions = Math.max(4, Math.min(10, Number(d.positions) || 8));
    const pitch = positions > 8 ? 54 : 62;
    const slotW = positions > 8 ? 40 : 44;
    const bodyW = positions * pitch + 64;
    const bodyX = 380 - bodyW / 2;
    const bodyY = 80, bodyH = 132;
    const wires = Array.isArray(d.wires) ? d.wires.filter(w => w && Number.isFinite(Number(w.pin))) : [];
    const byPin = new Map(wires.map(w => [Number(w.pin), w]));
    const {defs, wireFill} = createDefs(`${entry.id || 'rj'}-${d.label || ''}`);
    let body = '';
    const titleText = d.label || entry.name || 'Разъём';
    const subtitle = d.subtitle || `Вид со стороны контактов · нумерация слева направо: 1 → ${positions}`;
    body += text(380, 25, titleText, {size: 16, weight: 700}) +
      text(380, 45, subtitle, {size: 10.8, fill: MUTED});

    body += `<rect class="pinout-body" x="${bodyX}" y="${bodyY}" width="${bodyW}" height="${bodyH}" rx="12"/>`;
    body += `<line x1="${bodyX + 18}" y1="${bodyY + 8}" x2="${bodyX + bodyW - 18}" y2="${bodyY + 8}" class="pinout-rim"/>`;

    const centerX = pos => 380 + (pos - (positions + 1) / 2) * pitch;
    const contacts = [];
    for (let pos = 1; pos <= positions; pos++) {
      const cx = centerX(pos);
      const sx = cx - slotW / 2;
      const w = byPin.get(pos);
      contacts.push(w ? (w.short || w.label || String(pos)) : '—');
      body += text(cx, 68, String(pos), {size: 13.5, weight: 700});
      if (!w) {
        body += `<rect class="pinout-slot pinout-slot-empty" x="${sx}" y="88" width="${slotW}" height="116" rx="6"/>` +
          text(cx, 157, '—', {size: 16, fill: MUTED});
        body += `<rect x="${cx - 12}" y="166" width="24" height="30" rx="3" fill="none" stroke="${MUTED}" stroke-opacity=".35" stroke-width="1.2"/>`;
        continue;
      }
      const colors = wireFill(w.base, w.stripe);
      body += `<rect class="pinout-slot" x="${sx}" y="88" width="${slotW}" height="116" rx="6"/>`;
      body += wireMarkup(cx - slotW * 0.39, 93, slotW * 0.78, 60, colors, 4);
      body += `<rect x="${cx - 14}" y="158" width="28" height="38" rx="3" fill="${GOLD}" stroke="${GOLD_EDGE}" stroke-width="1.2"/>` +
        `<line x1="${cx - 8}" y1="164" x2="${cx - 8}" y2="190" stroke="#fff3bf" stroke-width="2" opacity=".75"/>` +
        `<line x1="${cx - 14}" y1="176" x2="${cx + 14}" y2="176" stroke="${GOLD_EDGE}" stroke-width="0.9" opacity=".65"/>`;
    }

    let y = 232;
    const sorted = wires.slice().sort((a, b) => Number(a.pin) - Number(b.pin));
    const cols = sorted.length <= 4 ? Math.max(1, sorted.length) : sorted.length <= 6 ? 3 : 4;
    const rows = Math.max(1, Math.ceil(sorted.length / cols));
    const itemW = Math.min(178, 728 / cols);
    const legendX = 380 - (cols * itemW) / 2;
    for (let i = 0; i < sorted.length; i++) {
      const w = sorted[i];
      const col = i % cols, row = Math.floor(i / cols);
      const x = legendX + col * itemW;
      const ly = y + row * 28;
      const colors = wireFill(w.base, w.stripe);
      body += wireMarkup(x + 2, ly - 13, 16, 20, colors, 3);
      const main = w.short || w.label || '';
      const pair = w.pair && w.base !== 'neutral' ? ` · пара ${w.pair}` : '';
      const legendText = `${w.pin} · ${main}${pair}`;
      body += text(x + 25, ly + 2, legendText, {size: 11.5, anchor: 'start'});
    }
    const H = Math.max(276, y + rows * 28 + 8);
    const ariaParts = [`Распиновка ${titleText}`, `позиций: ${positions}`, `контакты слева направо: ${wires.slice().sort((a, b) => a.pin - b.pin).map(w => `${w.pin} — ${w.label || w.short || ''}`).join('; ')}`];
    const aria = ariaParts.join('. ');
    const defsHtml = defs.length ? `<defs>${defs.join('')}</defs>` : '';
    return {svg: defsHtml + body, H, title: entry.name || `Распиновка ${titleText}`, aria, note: d.note || ''};
  }

  /* Четыре витые пары: цвет жил и номера контактов для T568B/T568A. */
  function twistedPairsSvg(entry){
    const d = entry.diagram || {};
    const pairs = Array.isArray(d.pairs) ? d.pairs : [];
    const {defs, wireFill} = createDefs(entry.id || 'twisted-pairs');
    let body = text(380, 25, d.label || 'Витая пара 4×2', {size: 16, weight: 700}) +
      text(380, 45, 'Цвета пар и номера контактов T568B / T568A', {size: 10.8, fill: MUTED});
    const cards = pairs.slice(0, 4);
    const cardW = 350, cardH = 102, gapX = 24, gapY = 10;
    const startX = 380 - (2 * cardW + gapX) / 2, startY = 62;
    cards.forEach((pair, idx) => {
      const col = idx % 2, row = Math.floor(idx / 2);
      const x = startX + col * (cardW + gapX), y = startY + row * (cardH + gapY);
      body += `<rect class="pinout-body pinout-pair-card" x="${x}" y="${y}" width="${cardW}" height="${cardH}" rx="10"/>`;
      const base = pair.base || 'neutral';
      const baseInfo = colorOf(base);
      const solid = wireFill(base, null);
      const striped = wireFill('white', base === 'white' ? 'neutral' : base);
      const x0 = x + 20, x1 = x + 160, cy = y + cardH / 2;
      const pathFor = sign => {
        let path = '';
        for (let i = 0; i <= 24; i++) {
          const px = x0 + (x1 - x0) * i / 24;
          const py = cy + sign * 10 * Math.sin((i / 24) * Math.PI * 3);
          path += `${i ? 'L' : 'M'}${px.toFixed(1)} ${py.toFixed(1)}`;
        }
        return path;
      };
      const p1 = pathFor(1), p2 = pathFor(-1);
      body += `<path d="${p1}" fill="none" stroke="#475569" stroke-width="9" stroke-linecap="round" opacity=".55"/>` +
        `<path d="${p2}" fill="none" stroke="#475569" stroke-width="9" stroke-linecap="round" opacity=".55"/>` +
        `<path d="${p1}" fill="none" stroke="${solid.fill}" stroke-width="6.5" stroke-linecap="round"/>` +
        `<path d="${p2}" fill="none" stroke="${striped.fill}" stroke-width="6.5" stroke-linecap="round"/>`;
      const tx = x + 184;
      body += text(tx, y + 25, `Пара ${pair.pair} · ${pair.label || baseInfo.ru}`, {size: 12.8, weight: 700, anchor: 'start'}) +
        text(tx, y + 43, `бело-${baseInfo.ru} / ${baseInfo.ru}`, {size: 10.5, fill: MUTED, anchor: 'start'});
      if (pair.pinsB === pair.pinsA) {
        body += text(tx, y + 65, `T568A и T568B: контакты ${pair.pinsB}`, {size: 11.2, anchor: 'start'});
      } else {
        body += text(tx, y + 62, `T568B: контакты ${pair.pinsB || '—'}`, {size: 11.2, anchor: 'start'}) +
          text(tx, y + 80, `T568A: контакты ${pair.pinsA || '—'}`, {size: 11.2, anchor: 'start'});
      }
    });
    const H = Math.max(292, startY + Math.ceil(cards.length / 2) * (cardH + gapY) + 8);
    const aria = `Витая пара 4×2. ${cards.map(p => `Пара ${p.pair} ${p.label || ''}: T568A ${p.pinsA || '—'}, T568B ${p.pinsB || '—'}`).join('; ')}`;
    const note = d.note || 'В T568A и T568B синяя (4–5) и коричневая (7–8) пары совпадают, а оранжевая и зелёная пары меняются местами (1–2 ↔ 3–6).';
    return {svg: (defs.length ? `<defs>${defs.join('')}</defs>` : '') + body, H, title: entry.name || 'Витая пара', aria, note};
  }

  /* Линейные разъёмы: USB-A, SATA, HDMI. Контакты нумеруются слева направо. */
  function linearSvg(entry){
    const d = entry.diagram || {};
    const pins = Array.isArray(d.pins) ? d.pins.filter(p => p && Number.isFinite(Number(p.pin))) : [];
    const positions = Math.max(1, Math.min(24, Number(d.positions) || pins.length || 4));
    const {defs, wireFill} = createDefs(`${entry.id || 'linear'}-${d.label || ''}`);
    let pitch = positions > 12 ? 32 : positions > 6 ? 68 : 88;
    let slotW = positions > 12 ? 18 : positions > 6 ? 44 : 54;
    let bodyW = positions * pitch + (positions > 12 ? 60 : 72);
    if (bodyW > 700) {
      bodyW = 700;
      pitch = (bodyW - 60) / positions;
      slotW = Math.max(12, Math.min(slotW, pitch - 8));
    }
    const bodyX = 380 - bodyW / 2, bodyY = 80, bodyH = 126;
    const byPin = new Map(pins.map(p => [Number(p.pin), p]));
    const titleText = d.label || entry.name || 'Разъём';
    const subtitle = d.subtitle || 'Вид со стороны контактов · нумерация слева направо';
    let body = text(380, 25, titleText, {size: 16, weight: 700}) + text(380, 45, subtitle, {size: 10.8, fill: MUTED});
    body += `<rect class="pinout-body" x="${bodyX}" y="${bodyY}" width="${bodyW}" height="${bodyH}" rx="12"/>` +
      `<line x1="${bodyX + 18}" y1="${bodyY + 8}" x2="${bodyX + bodyW - 18}" y2="${bodyY + 8}" class="pinout-rim"/>`;
    const centerX = pos => 380 + (pos - (positions + 1) / 2) * pitch;
    const contactW = Math.max(8, Math.min(28, slotW * 0.68));
    for (let pos = 1; pos <= positions; pos++) {
      const cx = centerX(pos), sx = cx - slotW / 2;
      const item = byPin.get(pos);
      body += text(cx, 68, String(pos), {size: positions > 12 ? 10.5 : 13.5, weight: 700});
      if (!item) {
        body += `<rect class="pinout-slot pinout-slot-empty" x="${sx}" y="88" width="${slotW}" height="116" rx="5"/>` +
          `<rect x="${cx - contactW / 2}" y="${110}" width="${contactW}" height="66" rx="3" fill="none" stroke="${MUTED}" stroke-opacity=".35" stroke-width="1.2"/>`;
        continue;
      }
      body += `<rect class="pinout-slot" x="${sx}" y="88" width="${slotW}" height="116" rx="5"/>`;
      if (item.base) {
        const colors = wireFill(item.base, item.stripe);
        const wireW = Math.max(9, slotW * 0.76);
        body += wireMarkup(cx - wireW / 2, 93, wireW, 58, colors, 3);
        body += `<rect x="${cx - contactW / 2}" y="156" width="${contactW}" height="36" rx="3" fill="${GOLD}" stroke="${GOLD_EDGE}" stroke-width="1.2"/>` +
          `<line x1="${cx - contactW / 4}" y1="162" x2="${cx - contactW / 4}" y2="186" stroke="#fff3bf" stroke-width="1.6" opacity=".75"/>`;
      } else {
        body += `<rect x="${cx - contactW / 2}" y="108" width="${contactW}" height="70" rx="3" fill="${GOLD}" stroke="${GOLD_EDGE}" stroke-width="1.2"/>` +
          `<line x1="${cx - contactW / 4}" y1="115" x2="${cx - contactW / 4}" y2="171" stroke="#fff3bf" stroke-width="1.6" opacity=".75"/>` +
          `<line x1="${cx - contactW / 2}" y1="143" x2="${cx + contactW / 2}" y2="143" stroke="${GOLD_EDGE}" stroke-width="0.9" opacity=".65"/>`;
      }
    }
    const sorted = pins.slice().sort((a, b) => Number(a.pin) - Number(b.pin));
    const cols = sorted.length <= 4 ? Math.max(1, sorted.length) : sorted.length <= 8 ? 4 : 5;
    const rows = Math.max(1, Math.ceil(sorted.length / cols));
    const itemW = 728 / cols;
    const legendX = 380 - (cols * itemW) / 2;
    const startY = 232;
    const fontSize = positions > 12 ? 9.4 : 11.2;
    sorted.forEach((item, i) => {
      const col = i % cols, row = Math.floor(i / cols), x = legendX + col * itemW, ly = startY + row * 28;
      if (item.base) {
        body += wireMarkup(x + 2, ly - 13, 16, 20, wireFill(item.base, item.stripe), 3);
        body += text(x + 25, ly + 2, `${item.pin} · ${item.short || item.name || item.label || ''}`, {size: fontSize, anchor: 'start'});
      } else {
        body += `<circle cx="${x + 8}" cy="${ly - 3}" r="4.5" fill="${GOLD}" stroke="${GOLD_EDGE}" stroke-width="1"/>` +
          text(x + 20, ly + 2, `${item.pin} · ${item.short || item.name || ''}`, {size: fontSize, anchor: 'start'});
      }
    });
    const H = Math.max(276, startY + rows * 28 + 8);
    const aria = `Распиновка ${titleText}. Контакты: ${sorted.map(p => `${p.pin} — ${p.name || p.short || ''}`).join('; ')}`;
    return {svg: (defs.length ? `<defs>${defs.join('')}</defs>` : '') + body, H, title: entry.name || titleText, aria, note: d.note || ''};
  }

  /* D-sub: DE-9 (RS-232) и OBD-II / J1962. */
  function dsubSvg(entry){
    const d = entry.diagram || {};
    const positions = Math.max(4, Number(d.positions) || 9);
    const top = Math.max(1, Math.min(positions - 1, Number(d.top) || Math.ceil(positions / 2)));
    const bottom = positions - top;
    const pins = Array.isArray(d.pins) ? d.pins.filter(p => p && Number.isFinite(Number(p.pin))) : [];
    const byPin = new Map(pins.map(p => [Number(p.pin), p]));
    const titleText = d.label || entry.name || 'D-sub';
    const bodyW = Math.min(640, Math.max(380, top * 76 + 60));
    const x0 = 380 - bodyW / 2, x1 = 380 + bodyW / 2;
    const topY = 86, botY = 230, off = 22;
    let body = text(380, 25, titleText, {size: 16, weight: 700}) +
      text(380, 45, d.subtitle || 'Вид со стороны контактов · нумерация по разъёму', {size: 10.8, fill: MUTED}) +
      `<path class="pinout-body" d="M${x0} ${topY} H${x1} L${x1 - off} ${botY} H${x0 + off} Z"/>`;
    const r = positions > 12 ? 13.5 : 15;
    const topStart = x0 + 60, topSpan = bodyW - 120;
    const botStart = x0 + off + 60, botSpan = bodyW - 2 * off - 120;
    const put = (pin, cx, cy) => {
      const item = byPin.get(pin), active = !!item;
      if (active) body += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${GOLD}" stroke="${GOLD_EDGE}" stroke-width="1.4"/>`;
      else body += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${MUTED}" stroke-opacity=".55" stroke-width="1.5" stroke-dasharray="3 3"/>`;
      body += `<text x="${cx}" y="${cy + 3.7}" text-anchor="middle" font-size="${positions > 12 ? 9.4 : 10.5}" font-weight="700" fill="${active ? '#1b1f24' : MUTED}">${pin}</text>`;
    };
    for (let i = 0; i < top; i++) {
      const cx = top === 1 ? 380 : topStart + topSpan * i / (top - 1);
      put(i + 1, cx, 128);
    }
    for (let i = 0; i < bottom; i++) {
      const cx = bottom === 1 ? 380 : botStart + botSpan * i / (bottom - 1);
      put(top + i + 1, cx, 190);
    }
    const sorted = pins.slice().sort((a, b) => Number(a.pin) - Number(b.pin));
    const cols = sorted.length <= 4 ? Math.max(1, sorted.length) : 3;
    const rows = Math.max(1, Math.ceil(sorted.length / cols));
    const itemW = 728 / cols, legendX = 380 - (cols * itemW) / 2, startY = 276;
    sorted.forEach((item, i) => {
      const col = i % cols, row = Math.floor(i / cols), x = legendX + col * itemW, ly = startY + row * 28;
      body += `<circle cx="${x + 8}" cy="${ly - 3}" r="4.5" fill="${GOLD}" stroke="${GOLD_EDGE}" stroke-width="1"/>` +
        text(x + 20, ly + 2, `${item.pin} · ${item.short || item.name || ''}`, {size: 11.2, anchor: 'start'});
    });
    const H = Math.max(310, startY + rows * 28 + 8);
    const aria = `Распиновка ${titleText}. ${sorted.map(p => `${p.pin} — ${p.name || p.short || ''}`).join('; ')}`;
    return {svg: body, H, title: entry.name || titleText, aria, note: d.note || ''};
  }

  /* Круглые разъёмы: M12, XLR-3, XLR-5. Показана нумерация, не геометрия ключа. */
  function circularSvg(entry){
    const d = entry.diagram || {};
    const pins = Array.isArray(d.pins) ? d.pins.filter(p => p && Number.isFinite(Number(p.pin))) : [];
    const positions = Math.max(3, Number(d.positions) || pins.length || 4);
    const byPin = new Map(pins.map(p => [Number(p.pin), p]));
    const titleText = d.label || entry.name || 'Круглый разъём';
    let body = text(380, 25, titleText, {size: 16, weight: 700}) +
      text(380, 45, d.subtitle || 'Вид со стороны контактов · нумерация по разъёму', {size: 10.8, fill: MUTED}) +
      `<circle class="pinout-body" cx="380" cy="190" r="100"/>` +
      `<circle class="pinout-rim" cx="380" cy="190" r="80"/>`;
    const orbit = 56;
    for (let i = 0; i < positions; i++) {
      const angle = -Math.PI / 2 + i * 2 * Math.PI / positions;
      const cx = 380 + orbit * Math.cos(angle), cy = 190 + orbit * Math.sin(angle);
      const item = byPin.get(i + 1), active = !!item;
      body += active
        ? `<circle cx="${cx}" cy="${cy}" r="16" fill="${GOLD}" stroke="${GOLD_EDGE}" stroke-width="1.4"/>`
        : `<circle cx="${cx}" cy="${cy}" r="16" fill="none" stroke="${MUTED}" stroke-opacity=".55" stroke-width="1.5" stroke-dasharray="3 3"/>`;
      body += `<text x="${cx}" y="${cy + 3.8}" text-anchor="middle" font-size="10.6" font-weight="700" fill="${active ? '#1b1f24' : MUTED}">${i + 1}</text>`;
    }
    const sorted = pins.slice().sort((a, b) => Number(a.pin) - Number(b.pin));
    const cols = sorted.length <= 4 ? Math.max(1, sorted.length) : 3;
    const rows = Math.max(1, Math.ceil(sorted.length / cols));
    const itemW = 728 / cols, legendX = 380 - (cols * itemW) / 2, startY = 326;
    sorted.forEach((item, i) => {
      const col = i % cols, row = Math.floor(i / cols), x = legendX + col * itemW, ly = startY + row * 28;
      body += `<circle cx="${x + 8}" cy="${ly - 3}" r="4.5" fill="${GOLD}" stroke="${GOLD_EDGE}" stroke-width="1"/>` +
        text(x + 20, ly + 2, `${item.pin} · ${item.short || item.name || ''}`, {size: 11.2, anchor: 'start'});
    });
    const H = Math.max(330, startY + rows * 28 + 8);
    const aria = `Распиновка ${titleText}. ${sorted.map(p => `${p.pin} — ${p.name || p.short || ''}`).join('; ')}`;
    return {svg: body, H, title: entry.name || titleText, aria, note: d.note || ''};
  }

  /* Штыревой разъём 2×N: Raspberry Pi 40-pin (выделены описанные контакты). */
  function headerSvg(entry){
    const d = entry.diagram || {};
    const positions = Math.max(4, Number(d.positions) || 40);
    const rowsN = Math.ceil(positions / 2);
    const pins = Array.isArray(d.pins) ? d.pins.filter(p => p && Number.isFinite(Number(p.pin))) : [];
    const byPin = new Map(pins.map(p => [Number(p.pin), p]));
    const titleText = d.label || entry.name || 'Штыревой разъём';
    const bodyY = 66, rowH = 25, topY = 86;
    const gridH = rowsN * rowH + 20;
    let body = text(380, 25, titleText, {size: 16, weight: 700}) +
      text(380, 45, d.subtitle || 'Физическая нумерация: нечётные слева, чётные справа', {size: 10.8, fill: MUTED}) +
      `<rect class="pinout-body" x="122" y="${bodyY}" width="196" height="${gridH}" rx="12"/>`;
    for (let r = 0; r < rowsN; r++) {
      const y = topY + r * rowH;
      [r * 2 + 1, r * 2 + 2].forEach((pin, col) => {
        if (pin > positions) return;
        const x = col === 0 ? 180 : 280, item = byPin.get(pin), active = !!item;
        body += active
          ? `<circle cx="${x}" cy="${y}" r="10.5" fill="${GOLD}" stroke="${GOLD_EDGE}" stroke-width="1.2"/>`
          : `<circle cx="${x}" cy="${y}" r="10.5" fill="none" stroke="${MUTED}" stroke-opacity=".5" stroke-width="1.3" stroke-dasharray="3 3"/>`;
        body += `<text x="${x}" y="${y + 3.3}" text-anchor="middle" font-size="9.2" font-weight="700" fill="${active ? '#1b1f24' : MUTED}">${pin}</text>`;
      });
    }
    const sorted = pins.slice().sort((a, b) => Number(a.pin) - Number(b.pin));
    const cols = 2, itemW = 190, legendX = 350, startY = 98;
    const rowsL = Math.max(1, Math.ceil(sorted.length / cols));
    sorted.forEach((item, i) => {
      const col = i % cols, row = Math.floor(i / cols), x = legendX + col * itemW, ly = startY + row * 26;
      body += `<circle cx="${x + 8}" cy="${ly - 3}" r="4.5" fill="${GOLD}" stroke="${GOLD_EDGE}" stroke-width="1"/>` +
        text(x + 20, ly + 2, `${item.pin} · ${item.short || item.name || ''}`, {size: 9.8, anchor: 'start'});
    });
    const H = Math.max(gridH + bodyY + 16, startY + rowsL * 26 + 8);
    const aria = `Распиновка ${titleText}. ${sorted.map(p => `${p.pin} — ${p.name || p.short || ''}`).join('; ')}`;
    return {svg: body, H, title: entry.name || titleText, aria, note: d.note || ''};
  }

  const RENDERERS = {
    rj: rjSvg,
    'twisted-pairs': twistedPairsSvg,
    linear: linearSvg,
    dsub: dsubSvg,
    circular: circularSvg,
    header: headerSvg
  };

  function render(entry){
    if (!entry || !entry.diagram || typeof entry.diagram !== 'object') return '';
    const renderer = RENDERERS[String(entry.diagram.kind || '')];
    if (!renderer) return '';
    try {
      const out = renderer(entry);
      return wrapper(entry, out.title, out.aria, out.svg, out.H, out.note);
    } catch (_) {
      return '';
    }
  }

  return {forPinout: render, render, supportedKinds: Object.keys(RENDERERS), colors: COLORS};
});
