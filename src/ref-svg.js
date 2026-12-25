/* ElectroAssist — векторные схемы для раздела «Справочники».
 * Оригинальные SVG без растровых картинок и внешних ресурсов: цветовая
 * маркировка, кривые автоматов, УЗО, УЗИП, варисторы, диоды, системы
 * заземления, петля фаза-ноль, коаксиальные кабели, маркировка, LED, датчики. */
(function(root, factory){
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.EARefSvg = api;
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this), function(){
  'use strict';

  const MUTED = '#64748b';
  const L_COLOR = '#b45309';
  const N_COLOR = '#2563eb';
  const PE_COLOR = '#16a34a';
  const GOLD = '#d6a11e';
  const GOLD_EDGE = '#8a6410';

  function esc(value){
    return String(value === null || value === undefined ? '' : value)
      .replace(/[&<>"]/g, ch => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[ch]));
  }
  function text(x, y, value, opt){
    const o = opt || {};
    return `<text x="${x}" y="${y}" text-anchor="${o.anchor || 'middle'}" font-size="${o.size || 13}" font-weight="${o.weight || 400}" fill="${o.fill || 'currentColor'}">${esc(value)}</text>`;
  }
  function line(x1, y1, x2, y2, cls, extra){
    return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="${cls || 'ref-line'}"${extra ? ' ' + extra : ''}/>`;
  }
  function rect(x, y, w, h, rx, cls, extra){
    return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx || 0}" class="${cls || 'ref-box'}"${extra ? ' ' + extra : ''}/>`;
  }
  function circle(cx, cy, r, cls, extra){
    return `<circle cx="${cx}" cy="${cy}" r="${r}" class="${cls || 'ref-box'}"${extra ? ' ' + extra : ''}/>`;
  }
  function path(d, cls, extra){
    return `<path d="${d}" class="${cls || 'ref-line'}"${extra ? ' ' + extra : ''}/>`;
  }
  function ground(x, y){
    return line(x, y, x, y + 7) +
      line(x - 14, y + 7, x + 14, y + 7) +
      line(x - 9, y + 13, x + 9, y + 13) +
      line(x - 4, y + 19, x + 4, y + 19);
  }
  function figure(id, title, aria, body, note, W, H){
    return `<div class="ea-ref-figure" data-ref-figure="${esc(id)}"><h3>${esc(title)}</h3>` +
      `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(aria || title)}">` +
      `<title>${esc(title)}</title>${body}</svg>` +
      (note ? `<p class="ref-figure-note">${esc(note)}</p>` : '') + '</div>';
  }

  /* 1. Цветовая маркировка проводников и шин. */
  function wires(){
    const colors = [
      {label: 'L1', name: 'коричневый', fill: '#8b5a2b'},
      {label: 'L2', name: 'чёрный', fill: '#1f2937'},
      {label: 'L3', name: 'серый', fill: '#6b7280'},
      {label: 'N', name: 'синий', fill: '#2563eb'},
      {label: 'PE', name: 'жёлто-зелёный', fill: 'url(#ea-ref-pe)'},
      {label: 'PEN', name: 'жёлто-зелёный', sub: 'с синими метками', fill: 'url(#ea-ref-pe)'}
    ];
    let body = '<defs><pattern id="ea-ref-pe" width="16" height="16" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">' +
      '<rect width="16" height="16" fill="#facc15"/><rect width="6.5" height="16" fill="#16a34a"/></pattern></defs>';
    body += text(380, 24, 'Переменный ток: ГОСТ Р 50462 / IEC 60446', {size: 14.5, weight: 700}) +
      text(380, 42, 'Цвета изоляции проводников', {size: 12.5, fill: MUTED});
    const w = 88, gap = 20, startX = 380 - (6 * w + 5 * gap) / 2;
    colors.forEach((c, i) => {
      const x = startX + i * (w + gap), y = 72;
      body += text(x + w / 2, 62, c.label, {size: 15.5, weight: 700}) +
        rect(x, y, w, 86, 8, 'ref-wire', `fill="${c.fill}" stroke="#475569" stroke-width="1.5"`) +
        text(x + w / 2, 180, c.name, {size: c.name.length > 11 ? 9.6 : 10.8});
      if (c.sub) body += text(x + w / 2, 195, c.sub, {size: 12, fill: MUTED});
      if (c.label === 'PEN') {
        body += rect(x, y, w, 11, 0, 'ref-wire', 'fill="#2563eb" stroke="none"') +
          rect(x, y + 75, w, 11, 0, 'ref-wire', 'fill="#2563eb" stroke="none"');
      }
    });
    body += text(40, 224, 'Постоянный ток (современный IEC 60445): «+» — коричневый, «−» — серый, средний — синий.', {size: 13, anchor: 'start'}) +
      text(40, 246, 'Старые щиты и шины по ПУЭ 1.1.30: + красный, − синий, средний белый; L1 жёлтый, L2 зелёный, L3 красный.', {size: 13, anchor: 'start'}) +
      text(40, 268, 'В США (NEC) нейтраль — белый/серый, заземление — зелёный; в Китае (GB) фазы — жёлтый/зелёный/красный.', {size: 13, anchor: 'start', fill: MUTED});
    return figure('wires', 'Цветовая маркировка проводников и шин',
      'Цветовые образцы проводников L1 коричневый, L2 чёрный, L3 серый, N синий, PE жёлто-зелёный, PEN жёлто-зелёный с синими метками; подписи по постоянному току и стандартам',
      body,
      'В старых щитах и самодельных линиях цвета могут не соответствовать назначению. Перед работой проверяйте индикатором и прибором, а не по цвету. Жёлто-зелёный цвет допустим только для PE и PEN.',
      760, 284);
  }

  /* 2. Зоны мгновенного расцепления автоматических выключателей. */
  function mcbref(){
    const x0 = 125, x1 = 710;
    const sx = v => x0 + (v - 1) / 19 * (x1 - x0);
    const lanes = [
      ['B', 3, 5, '#2563eb', '3–5·Iн'],
      ['C', 5, 10, '#16a34a', '5–10·Iн'],
      ['D', 10, 20, '#dc2626', '10–20·Iн'],
      ['K', 8, 14, '#f97316', '8–14·Iн'],
      ['Z', 2, 3, '#7c3aed', '2–3·Iн'],
      ['MA', 12, 12, '#64748b', '≈12·Iн']
    ];
    let body = text(380, 24, 'Зоны мгновенного расцепления (I / Iн)', {size: 15.5, weight: 700}) +
      text(380, 42, 'Тепловая защита действует отдельно и зависит от времени', {size: 12.5, fill: MUTED});
    for (const v of [1, 2, 3, 5, 10, 20]) {
      const x = sx(v);
      body += path(`M${x} 64 V266`, 'ref-dash', 'opacity=".35"') +
        text(x, 284, String(v), {size: 12.5});
    }
    lanes.forEach(([name, a, b, color, range], i) => {
      const y = 82 + i * 31;
      body += text(42, y + 4, name, {size: 14.5, weight: 700, anchor: 'start'});
      const xa = sx(a), xb = sx(b);
      if (a === b) {
        body += rect(xa - 7, y - 9, 14, 18, 8, 'ref-wire', `fill="${color}" stroke="none"`) +
          text(xa + 12, y + 4, range, {size: 12.5, anchor: 'start'});
      } else {
        body += rect(xa, y - 9, xb - xa, 18, 6, 'ref-wire', `fill="${color}" stroke="none" opacity=".88"`);
        if (xb > 650) body += text(xb - 8, y + 4, range, {size: 12.5, anchor: 'end', fill: '#fff', weight: 700});
        else body += text(xb + 8, y + 4, range, {size: 12.5, anchor: 'start'});
      }
    });
    return figure('mcbref', 'Автоматические выключатели: зоны расцепления',
      'Шкала кратности тока и зоны мгновенного расцепления для кривых B, C, D, K, Z, MA',
      body,
      'B/C/D — по ГОСТ IEC 60898-1; K — по IEC 60947-2; Z и MA — специальные кривые. Тепловая защита: при 1,13·Iн не отключается в течение часа, при 1,45·Iн отключается не позднее чем через час (Iн до 63 А). Точные время-токовые кривые — в документации производителя.',
      760, 300);
  }

  /* 3. Схема включения УЗО. */
  function rcd(){
    const L = 105, N = 150, PE = 225;
    let body = text(380, 24, 'Схема включения УЗО', {size: 15.5, weight: 700}) +
      text(380, 42, 'L и N проходят через сердечник, PE — мимо', {size: 12.5, fill: MUTED});
    body += text(30, 72, 'от сети', {size: 12, fill: MUTED, anchor: 'start'}) +
      text(730, 72, 'к нагрузке', {size: 12, fill: MUTED, anchor: 'end'});
    body += rect(245, 62, 160, 126, 12) +
      text(325, 82, 'УЗО', {size: 15.5, weight: 700}) +
      line(30, L, 600, L, 'ref-line', `stroke="${L_COLOR}" stroke-width="2.4"`) +
      line(30, N, 600, N, 'ref-line', `stroke="${N_COLOR}" stroke-width="2.4"`) +
      line(30, PE, 720, PE, 'ref-line', `stroke="${PE_COLOR}" stroke-width="2.4"`) +
      circle(325, 127, 38, 'ref-ring') +
      text(325, 131, 'IΔ', {size: 15, weight: 700}) +
      text(325, 178, 'сердечник', {size: 11.5, fill: MUTED}) +
      text(36, L - 8, 'L', {size: 13, weight: 700, anchor: 'start', fill: L_COLOR}) +
      text(36, N - 8, 'N', {size: 13, weight: 700, anchor: 'start', fill: N_COLOR}) +
      text(36, PE - 8, 'PE', {size: 13, weight: 700, anchor: 'start', fill: PE_COLOR});
    body += rect(600, 84, 112, 96, 8) +
      text(656, 122, 'Нагрузка', {size: 14, weight: 700}) +
      text(656, 143, 'корпус', {size: 12, fill: MUTED}) +
      line(656, 180, 656, PE, 'ref-line', `stroke="${PE_COLOR}" stroke-width="2.4"`) +
      ground(690, PE) +
      text(450, 199, 'IΔ — ток утечки', {size: 12, fill: MUTED});
    return figure('rcd', 'УЗО: принцип включения в однофазной сети',
      'Схема: L и N проходят через сердечник УЗО, PE идёт мимо, нагрузка подключена после УЗО, корпус соединён с PE',
      body,
      'УЗО не защищает от КЗ и перегрузки: последовательно с ним ставят автомат с номиналом не выше номинала УЗО. N после УЗО не объединяют с PE и N других групп. Кнопка «Тест» проверяет срабатывание.',
      760, 280);
  }

  /* 4. Реле напряжения и классы УЗИП. */
  function surge(){
    let body = text(190, 24, 'Реле контроля напряжения', {size: 15, weight: 700}) +
      path('M380 44 V272', 'ref-dash', 'opacity=".35"');
    // Left: voltage relay.
    body += text(32, 86, 'L', {size: 14, weight: 700, anchor: 'start', fill: L_COLOR}) +
      text(32, 144, 'N', {size: 14, weight: 700, anchor: 'start', fill: N_COLOR}) +
      line(30, 94, 120, 94, 'ref-line', `stroke="${L_COLOR}" stroke-width="2.2"`) +
      line(30, 152, 120, 152, 'ref-line', `stroke="${N_COLOR}" stroke-width="2.2"`) +
      rect(120, 66, 110, 122, 10) +
      text(175, 102, 'РН', {size: 16, weight: 700}) +
      text(175, 122, 'контроль U', {size: 11.5, fill: MUTED}) +
      line(230, 94, 275, 94, 'ref-line', `stroke="${L_COLOR}" stroke-width="2.2"`) +
      line(230, 152, 275, 152, 'ref-line', `stroke="${N_COLOR}" stroke-width="2.2"`) +
      rect(275, 76, 62, 108, 8) +
      text(306, 126, 'Нагрузка', {size: 12.5, weight: 700}) +
      text(190, 214, 'верхний порог 240–270 В', {size: 12, fill: MUTED}) +
      text(190, 232, 'нижний порог 150–200 В', {size: 12, fill: MUTED}) +
      text(190, 250, 'задержка включения', {size: 12, fill: MUTED});
    // Right: SPD classes cascade.
    body += text(570, 24, 'УЗИП: ступени защиты', {size: 15, weight: 700}) +
      text(570, 42, 'чем ближе к вводу, тем больший импульс отводится', {size: 12, fill: MUTED});
    const stage = (y, title, sub) => rect(395, y, 350, 48, 9) +
      text(570, y + 21, title, {size: 13, weight: 700}) +
      text(570, y + 37, sub, {size: 11.5, fill: MUTED});
    body += stage(58, 'Ввод · класс 1 или 1+2', 'Iimp 10/350 мкс · прямой удар молнии') +
      path('M570 107 V120 M563 113 L570 120 L577 113', 'ref-line') +
      stage(122, 'Щит · класс 2 или 2+3', 'In 8/20 мкс · наведённые импульсы') +
      path('M570 171 V184 M563 177 L570 184 L577 177', 'ref-line') +
      stage(186, 'У нагрузки · класс 3', 'остаточные импульсы · минимальный Up') +
      text(570, 252, 'Uc ≥ 275 В для сети 230 В · QF/FU и PE по схеме', {size: 11.5, fill: MUTED}) +
      text(570, 270, '1+2+3 — компактное решение для небольших объектов', {size: 11.5, fill: MUTED});
    return figure('surge', 'Реле напряжения и УЗИП: классы защиты',
      'Слева реле контроля напряжения контролирует L и N и отключает нагрузку; справа ступени УЗИП: класс 1 или 1+2 на вводе, класс 2 или 2+3 в щите, класс 3 у нагрузки',
      body,
      'Реле напряжения защищает от длительных отклонений и обрыва нуля, но не от коротких импульсов. УЗИП ставят параллельно защищаемой цепи после предохранителя/автомата QF/FU; для сети 230 В Uc не менее 275 В, Up — как можно ниже. Ступени 1 → 2 → 3 согласуют по расстоянию или декоплингу; УЗИП не защищает от длительных перенапряжений.',
      760, 282);
  }

  /* 5. Подключение варисторов. */
  function varistor(){
    let body = text(380, 24, 'Подключение варистора', {size: 15.5, weight: 700}) +
      text(380, 42, 'Параллельно защищаемой цепи, после предохранителя', {size: 12.5, fill: MUTED}) +
      text(40, 96, 'L', {size: 13, weight: 700, anchor: 'start', fill: L_COLOR}) +
      text(40, 186, 'N', {size: 13, weight: 700, anchor: 'start', fill: N_COLOR}) +
      line(35, 104, 720, 104, 'ref-line', `stroke="${L_COLOR}" stroke-width="2.4"`) +
      line(35, 196, 720, 196, 'ref-line', `stroke="${N_COLOR}" stroke-width="2.4"`) +
      rect(148, 92, 46, 24, 4) +
      text(171, 85, 'F', {size: 14, weight: 700}) +
      line(360, 104, 360, 128, 'ref-line', `stroke="${L_COLOR}" stroke-width="2.4"`) +
      rect(334, 128, 52, 34, 5) +
      path('M338 160 L382 130', 'ref-line') +
      line(360, 162, 360, 196, 'ref-line', `stroke="${N_COLOR}" stroke-width="2.4"`) +
      text(406, 149, 'RU1', {size: 14, weight: 700, anchor: 'start'}) +
      rect(580, 116, 96, 68, 8) +
      text(628, 154, 'Нагрузка', {size: 13, weight: 700}) +
      line(628, 104, 628, 116, 'ref-line', `stroke="${L_COLOR}" stroke-width="2.4"`) +
      line(628, 184, 628, 196, 'ref-line', `stroke="${N_COLOR}" stroke-width="2.4"`);
    return figure('varistor', 'Варистор: правильное подключение',
      'Варистор RU1 включён параллельно нагрузке между L и N после предохранителя F',
      body,
      'Варистор включается параллельно защищаемой цепи после предохранителя или автомата. При деградации он может нагреваться — применяйте термопредохранитель или модель с тепловой защитой. Несколько варисторов параллельно не ставят из-за неравномерного распределения тока.',
      760, 236);
  }

  /* 6. Диоды, мост, стабилитрон, защита катушки. */
  function diodeSym(cx, cy, angle, scale, zener){
    const s = scale || 1;
    const bar = zener
      ? '<path d="M8 -9 V9 M8 -9 L4 -6 M8 9 L12 12" fill="none" stroke="currentColor" stroke-width="1.9"/>'
      : '<line x1="8" y1="-9" x2="8" y2="9" stroke="currentColor" stroke-width="2"/>';
    return `<g transform="translate(${cx} ${cy}) rotate(${angle || 0}) scale(${s})">` +
      '<path d="M-9 -8 L-9 8 L8 0 Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>' + bar + '</g>';
  }
  function diodes(){
    let body = '';
    // Panel 1: diode.
    body += '<g transform="translate(20 46)">' +
      text(175, 18, 'Диод', {size: 14.5, weight: 700}) +
      line(35, 72, 130, 72) + diodeSym(130, 72, 0, 1.15) + line(138, 72, 230, 72) +
      text(35, 59, 'A (анод)', {size: 12, anchor: 'start'}) +
      text(230, 59, 'K (катод)', {size: 12, anchor: 'end'}) +
      text(175, 105, 'ток: A → K', {size: 12.5}) +
      text(175, 122, 'полоса на корпусе — катод', {size: 12, fill: MUTED}) +
      text(175, 139, 'Si: 0,6–0,7 В; Шоттки: 0,2–0,4 В', {size: 12, fill: MUTED}) +
      '</g>';
    // Panel 2: bridge.
    const bx = 390;
    body += `<g transform="translate(${bx} 46)">` +
      text(175, 12, 'Диодный мост', {size: 14.5, weight: 700}) +
      line(100, 80, 175, 37) + line(175, 37, 250, 80) + line(250, 80, 175, 123) + line(175, 123, 100, 80) +
      diodeSym(137, 58, -36, 0.72) + diodeSym(213, 58, -144, 0.72) +
      diodeSym(137, 102, -144, 0.72) + diodeSym(213, 102, -36, 0.72) +
      text(175, 34, '+', {size: 16, weight: 700}) +
      text(175, 141, '−', {size: 16, weight: 700}) +
      text(88, 84, '~', {size: 15, weight: 700}) +
      text(262, 84, '~', {size: 15, weight: 700}) +
      text(175, 160, 'вход ~, выход + / −', {size: 12, fill: MUTED}) +
      '</g>';
    // Panel 3: zener.
    body += '<g transform="translate(20 212)">' +
      text(175, 18, 'Стабилитрон', {size: 14.5, weight: 700}) +
      line(35, 72, 125, 72) + diodeSym(125, 72, 0, 1.15, true) + line(133, 72, 230, 72) +
      text(35, 59, 'A', {size: 12, anchor: 'start'}) +
      text(230, 59, 'K', {size: 12, anchor: 'end'}) +
      text(175, 105, 'катод к «+», через резистор R', {size: 12.5}) +
      text(175, 123, 'R = (Uвх − Uст) / (Iн + Iст.мин)', {size: 12, fill: MUTED}) +
      text(175, 141, 'параллельно — нельзя, последовательно — можно', {size: 11.5, fill: MUTED}) +
      '</g>';
    // Panel 4: flyback protection.
    body += `<g transform="translate(${bx} 212)">` +
      text(175, 18, 'Защита катушки реле', {size: 14.5, weight: 700}) +
      line(95, 42, 175, 42) + rect(110, 54, 54, 44, 5) + text(137, 80, 'катушка', {size: 12}) +
      line(95, 42, 95, 126) + line(95, 126, 185, 126) + line(185, 126, 185, 42) + line(185, 42, 230, 42) +
      line(210, 54, 210, 114) + diodeSym(210, 84, -90, 0.8) +
      text(176, 154, 'диод параллельно катушке, катод к «+»', {size: 12, fill: MUTED}) +
      text(176, 171, 'для AC: варистор, RC или TVS', {size: 12, fill: MUTED}) +
      '</g>';
    return figure('diodes', 'Диоды, мостовой выключатель, стабилитрон, защита катушки',
      'Четыре схемы: диод и полярность, диодный мост, стабилитрон через резистор, обратный диод параллельно катушке реле',
      body,
      'Полоса на корпусе диода — катод; у светодиода длинная ножка — анод. Для сети 230 В обратное напряжение выпрямительных диодов — не менее 600–1000 В.',
      760, 410);
  }

  /* 7. Системы заземления TN-C, TN-S, TN-C-S, TT, IT. */
  function earthing(){
    const panel = (ox, oy, title, kind) => {
      const W = 236, H = 214;
      const phaseY = [38, 56, 74];
      const nY = 96, peY = 114;
      const loadY = 150;
      const xStar = 18, xLineEnd = 186, xLabel = 190;
      const penColor = MUTED;
      const has = lines => lines;
      let g = `<g transform="translate(${ox} ${oy})">` +
        text(W / 2, 16, `Схема ${title}`, {size: 14, weight: 700});
      // Source windings: three coils from the star point to L1/L2/L3.
      g += line(xStar, phaseY[0], xStar, kind === 'TT' || kind === 'TN-C' || kind === 'TN-S' || kind === 'TN-C-S' ? 124 : 108, 'ref-line');
      phaseY.forEach((y, i) => {
        g += path(`M${xStar} ${y} q6 -10 12 0 q6 -10 12 0 q6 -10 12 0`, 'ref-line') +
          line(xStar + 36, y, xLineEnd, y, 'ref-line') +
          text(xLabel, y + 3.6, `L${i + 1}`, {size: 12.5, weight: 700, anchor: 'start'});
      });

      const taps = (items) => {
        let out = '';
        for (const [x, y, color] of items) {
          out += line(x, y, x, loadY, 'ref-line', color ? `stroke="${color}" stroke-width="1.8"` : '') +
            circle(x, y, 2.2, 'ref-wire', `fill="${color || 'currentColor'}" stroke="none"`);
        }
        return out;
      };
      const loadBox = rect(60, loadY, 116, 36, 5) + text(118, loadY + 22, 'Нагрузка', {size: 12.5, weight: 700});

      if (kind === 'TN-C') {
        // Combined PEN all the way; load enclosure is connected to PEN.
        g += line(xStar, peY, xLineEnd, peY, 'ref-line', `stroke="${penColor}" stroke-width="1.9"`) +
          text(xLabel, peY + 3.6, 'PEN', {size: 12, weight: 700, anchor: 'start', fill: penColor}) +
          ground(xStar, 124) +
          taps([[78, phaseY[0]], [100, phaseY[1]], [122, phaseY[2]], [144, peY, penColor]]);
      } else if (kind === 'TN-S') {
        // N and PE originate at the grounded source star point and stay separate.
        g += line(xStar, nY, xLineEnd, nY, 'ref-line', `stroke="${N_COLOR}" stroke-width="1.9"`) +
          line(xStar, peY, xLineEnd, peY, 'ref-line', `stroke="${PE_COLOR}" stroke-width="1.9"`) +
          text(xLabel, nY + 3.6, 'N', {size: 12.5, weight: 700, anchor: 'start', fill: N_COLOR}) +
          text(xLabel, peY + 3.6, 'PE', {size: 12.5, weight: 700, anchor: 'start', fill: PE_COLOR}) +
          ground(xStar, 124) +
          taps([[78, phaseY[0]], [96, phaseY[1]], [114, phaseY[2]], [132, nY, N_COLOR], [150, peY, PE_COLOR]]);
      } else if (kind === 'TN-C-S') {
        // PEN runs from source to the split point, then splits into N and PE.
        const splitX = 82;
        g += line(xStar, peY, splitX, peY, 'ref-line', `stroke="${penColor}" stroke-width="1.9"`) +
          text(50, peY - 5, 'PEN', {size: 12, weight: 700, fill: penColor}) +
          line(splitX, nY, splitX, peY, 'ref-line') +
          circle(splitX, peY, 2.8, 'ref-wire', 'fill="currentColor" stroke="none"') +
          line(splitX, nY, xLineEnd, nY, 'ref-line', `stroke="${N_COLOR}" stroke-width="1.9"`) +
          line(splitX, peY, xLineEnd, peY, 'ref-line', `stroke="${PE_COLOR}" stroke-width="1.9"`) +
          text(xLabel, nY + 3.6, 'N', {size: 12.5, weight: 700, anchor: 'start', fill: N_COLOR}) +
          text(xLabel, peY + 3.6, 'PE', {size: 12.5, weight: 700, anchor: 'start', fill: PE_COLOR}) +
          ground(xStar, 124) +
          line(splitX, peY, splitX, 124, 'ref-line', `stroke="${PE_COLOR}" stroke-width="1.8"`) +
          ground(splitX, 124) +
          taps([[70, phaseY[0]], [94, phaseY[1]], [112, phaseY[2]], [130, nY, N_COLOR], [148, peY, PE_COLOR]]);
      } else if (kind === 'TT') {
        // Source neutral is grounded; load has its own local earth electrode.
        g += line(xStar, nY, xLineEnd, nY, 'ref-line', `stroke="${N_COLOR}" stroke-width="1.9"`) +
          text(xLabel, nY + 3.6, 'N', {size: 12.5, weight: 700, anchor: 'start', fill: N_COLOR}) +
          ground(xStar, 124) +
          taps([[78, phaseY[0]], [100, phaseY[1]], [122, phaseY[2]], [144, nY, N_COLOR]]) +
          line(176, loadY + 18, 194, loadY + 18, 'ref-line', `stroke="${PE_COLOR}" stroke-width="1.8"`) +
          line(194, loadY + 18, 194, loadY + 28, 'ref-line', `stroke="${PE_COLOR}" stroke-width="1.8"`) +
          ground(194, loadY + 28) +
          text(118, 201, 'своё заземление · нужно УЗО', {size: 11.5, fill: PE_COLOR});
      } else {
        // IT: no N on the source-to-load section; neutral is isolated or via high R.
        g += path(`M${xStar} 108 V116`, 'ref-dash') +
          rect(xStar - 9, 116, 18, 16, 3) + text(xStar, 128, 'R', {size: 10.5, weight: 700}) +
          path(`M${xStar} 132 V138`, 'ref-dash') + ground(xStar, 138) +
          taps([[84, phaseY[0]], [108, phaseY[1]], [132, phaseY[2]]]) +
          line(176, loadY + 18, 194, loadY + 18, 'ref-line', `stroke="${PE_COLOR}" stroke-width="1.8"`) +
          line(194, loadY + 18, 194, loadY + 28, 'ref-line', `stroke="${PE_COLOR}" stroke-width="1.8"`) +
          ground(194, loadY + 28) +
          text(118, 201, 'контроль изоляции · своё заземление', {size: 11, fill: MUTED});
      }
      return g + loadBox + '</g>';
    };
    const body = panel(18, 26, 'TN-C', 'TN-C') +
      panel(262, 26, 'TN-S', 'TN-S') +
      panel(506, 26, 'TN-C-S', 'TN-C-S') +
      panel(140, 250, 'TT', 'TT') +
      panel(384, 250, 'IT', 'IT');
    return figure('earthing', 'Системы заземления: TN-C, TN-S, TN-C-S, TT, IT',
      'Пять схем: TN-C с совмещённым PEN, TN-S с раздельными N и PE, TN-C-S с разделением PEN на вводе, TT с местным заземлением и УЗО, IT с изолированной нейтралью и контролем изоляции',
      body,
      'TN-C: N и PE совмещены в PEN по всей линии — обрыв PEN опасен. TN-S: N и PE раздельны на всём протяжении. TN-C-S: PEN делится на N и PE на вводе, после разделения N и PE не соединять. TT: нейтраль источника заземлена, у потребителя своё заземление, обязательно УЗО. IT: нейтраль изолирована или через большое сопротивление, N на участке источник–потребитель отсутствует, обязателен контроль изоляции. Схемы условные и не заменяют проект.',
      760, 476);
  }

  /* 8. Коаксиальный кабель: конструкция и разъёмы. */
  function coaxref(){
    let body = text(380, 24, 'Коаксиальный кабель: конструкция и подключение', {size: 15.5, weight: 700}) +
      text(380, 42, 'Центральная жила — сигнал, оплётка — экран', {size: 12.5, fill: MUTED}) +
      circle(175, 148, 78) +
      `<circle cx="175" cy="148" r="62" fill="none" stroke="currentColor" stroke-width="8" stroke-dasharray="7 4" opacity=".62"/>` +
      circle(175, 148, 49) +
      `<circle cx="175" cy="148" r="10" fill="${GOLD}" stroke="${GOLD_EDGE}" stroke-width="1.4"/>`;
    const leader = (x1, y1, x2, y2) => line(x1, y1, x2, y2, 'ref-line');
    body += leader(165, 144, 265, 92) + text(270, 96, 'центральная жила — сигнал', {size: 13, anchor: 'start'}) +
      leader(196, 128, 265, 130) + text(270, 134, 'диэлектрик', {size: 13, anchor: 'start'}) +
      leader(222, 178, 265, 170) + text(270, 174, 'оплётка — экран', {size: 13, anchor: 'start'}) +
      leader(218, 208, 265, 210) + text(270, 214, 'наружная оболочка', {size: 13, anchor: 'start'});
    body += text(500, 86, 'Разъёмы', {size: 14, weight: 700, anchor: 'start'}) +
      text(500, 112, 'BNC — байонет, 50/75 Ом', {size: 12.5, anchor: 'start'}) +
      text(500, 134, 'F — резьбовой, 75 Ом', {size: 12.5, anchor: 'start'}) +
      text(500, 156, 'N — резьбовой, 50 Ом', {size: 12.5, anchor: 'start'}) +
      text(500, 178, 'SMA — резьбовой, 50 Ом', {size: 12.5, anchor: 'start'}) +
      text(500, 200, 'PL-259 / SO-239 — UHF', {size: 12.5, anchor: 'start'}) +
      text(500, 230, 'Zв: 50 Ом (RG-58/213) или 75 Ом (RG-6/59)', {size: 12, anchor: 'start', fill: MUTED});
    return figure('coaxref', 'Коаксиальный кабель: конструкция и разъёмы',
      'Поперечное сечение коаксиального кабеля: центральная жила, диэлектрик, оплётка-экран, наружная оболочка; список разъёмов BNC, F, N, SMA, UHF',
      body,
      'Не смешивайте 50- и 75-омные тракты без согласования: растут потери и КСВ. Мультиметр: жила–оплётка должна быть «бесконечность», жила–жила и оплётка–оплётка с двух концов около 0 Ом.',
      760, 262);
  }

  /* 9. Маркировка конденсаторов, SMD-резисторов, диодов и индуктивностей. */
  function markings(){
    let body = text(380, 24, 'Маркировка пассивных элементов и диодов', {size: 15.5, weight: 700});
    // Card 1: capacitor code.
    body += rect(20, 42, 350, 126, 10) + text(36, 66, 'Конденсатор: код 104', {size: 14, weight: 700, anchor: 'start'}) +
      rect(44, 86, 96, 48, 8, 'ref-wire', 'fill="#e8b45a" stroke="#92400e" stroke-width="1.5"') +
      text(92, 117, '104', {size: 18, weight: 700, fill: '#1b1f24'}) +
      text(162, 94, '104 = 10·10⁴ пФ = 100 нФ', {size: 12.5, anchor: 'start'}) +
      text(162, 114, '473 = 47 нФ; 102 = 1 нФ', {size: 12.5, anchor: 'start'}) +
      text(162, 134, '4n7 = 4,7 нФ', {size: 12.5, anchor: 'start'}) +
      text(162, 154, 'допуск: J ±5 %, K ±10 %, M ±20 %', {size: 12, anchor: 'start', fill: MUTED});
    // Card 2: electrolytic polarity.
    body += rect(390, 42, 350, 126, 10) + text(406, 62, 'Электролит: полярность', {size: 14, weight: 700, anchor: 'start'}) +
      rect(420, 90, 94, 52, 12) +
      rect(420, 90, 20, 52, 8, 'ref-wire', 'fill="currentColor" opacity=".22" stroke="none"') +
      line(444, 142, 444, 160, 'ref-line') + line(488, 142, 488, 160, 'ref-line') +
      text(432, 86, '−', {size: 15, weight: 700}) + text(488, 86, '+', {size: 15, weight: 700}) +
      text(528, 106, 'полоса — минус', {size: 12.5, anchor: 'start'}) +
      text(528, 126, 'длинная ножка — плюс', {size: 12.5, anchor: 'start'}) +
      text(528, 146, 'не превышать напряжение', {size: 11.5, anchor: 'start', fill: MUTED});
    // Card 3: SMD resistors.
    body += rect(20, 182, 350, 126, 10) + text(36, 206, 'SMD-резисторы', {size: 14, weight: 700, anchor: 'start'}) +
      rect(44, 226, 112, 44, 5, 'ref-wire', 'fill="#1f2937" stroke="#0f172a" stroke-width="1.4"') +
      text(100, 255, '103', {size: 17, weight: 700, fill: '#ffffff'}) +
      text(170, 234, '103 = 10 кОм', {size: 12.5, anchor: 'start'}) +
      text(170, 254, '1002 = 10 кОм', {size: 12.5, anchor: 'start'}) +
      text(170, 274, '4R7 = 4,7 Ом', {size: 12.5, anchor: 'start'}) +
      text(170, 294, '0R = перемычка', {size: 12.5, anchor: 'start'}) +
      text(36, 300, 'EIA-96: 01C = 10 кОм', {size: 12, anchor: 'start', fill: MUTED});
    // Card 4: diode band and inductor codes.
    body += rect(390, 182, 350, 126, 10) + text(406, 206, 'Диод и индуктивность', {size: 14, weight: 700, anchor: 'start'}) +
      rect(420, 224, 106, 34, 16, 'ref-wire', 'fill="#d99a5e" stroke="#7c2d12" stroke-width="1.4"') +
      rect(496, 224, 11, 34, 0, 'ref-wire', 'fill="#1f2937" stroke="none"') +
      text(473, 246, 'D', {size: 15, weight: 700, fill: '#1b1f24'}) +
      text(538, 234, 'полоса — катод', {size: 12.5, anchor: 'start'}) +
      text(538, 258, '101 = 100 мкГн', {size: 12.5, anchor: 'start'}) +
      text(538, 278, '4R7 = 4,7 мкГн', {size: 12.5, anchor: 'start'}) +
      text(406, 300, 'Цветные коды дросселей: серебро ±10 %, золото ±5 %', {size: 12, anchor: 'start', fill: MUTED});
    return figure('markings', 'Маркировка конденсаторов, резисторов, диодов и индуктивностей',
      'Примеры маркировки: конденсатор 104, электролитический конденсатор с полосой минус, SMD-резисторы 103, диод с полосой катода, коды индуктивностей',
      body,
      'Маркировка зависит от серии и производителя; проверяйте паспорт и измеряйте параметры. У электролита полоса — минус, у диода — катод; цветные коды индуктивностей читаются по той же логике, что и резисторы.',
      760, 326);
  }

  /* 10. Светодиод: полярность, резистор, типичное Uf. */
  function led(){
    let body = text(190, 24, 'Светодиод: полярность и ток', {size: 15, weight: 700}) +
      text(570, 24, 'Типичное прямое напряжение Uf', {size: 15, weight: 700}) +
      line(60, 66, 320, 66, 'ref-line') + line(60, 238, 320, 238, 'ref-line') +
      text(72, 55, '+Uпит', {size: 13, weight: 700, anchor: 'start'}) +
      text(72, 256, 'GND / −', {size: 13, weight: 700, anchor: 'start', fill: MUTED}) +
      line(160, 66, 160, 84, 'ref-line') +
      rect(144, 84, 32, 46, 4) +
      text(124, 112, 'R', {size: 14.5, weight: 700}) +
      line(160, 130, 160, 158, 'ref-line') +
      path('M142 158 H178 L160 184 Z', 'ref-line') +
      line(140, 184, 180, 184, 'ref-line') +
      line(160, 184, 160, 238, 'ref-line') +
      line(178, 170, 198, 158, 'ref-line') + line(178, 178, 198, 166, 'ref-line') +
      text(196, 150, 'анод (+)', {size: 12, anchor: 'start'}) +
      text(196, 198, 'катод (−)', {size: 12, anchor: 'start'}) +
      text(196, 222, 'длинная ножка — анод', {size: 11.5, anchor: 'start', fill: MUTED}) +
      text(190, 286, 'R = (Uпит − Uf) / I', {size: 14.5, weight: 700});
    const rows = [
      ['#dc2626', 'красный', '1,8–2,2 В'],
      ['#f59e0b', 'оранжевый, жёлтый', '2,0–2,2 В'],
      ['#16a34a', 'зелёный', '2,0–3,3 В'],
      ['#2563eb', 'синий, белый', '2,8–3,4 В'],
      ['#7c3aed', 'инфракрасный', '1,2–1,6 В']
    ];
    rows.forEach(([color, name, uf], i) => {
      const y = 80 + i * 36;
      body += `<circle cx="425" cy="${y - 4}" r="8" fill="${color}" stroke="#334155" stroke-width="1"/>` +
        text(444, y + 1, name, {size: 13, anchor: 'start'}) +
        text(700, y + 1, uf, {size: 13, anchor: 'end'});
    });
    return figure('led', 'Светодиоды: подключение и прямое напряжение',
      'Схема включения светодиода через токоограничивающий резистор и таблица типичных прямых напряжений для красного, жёлтого, зелёного, синего, белого и инфракрасного светодиодов',
      body,
      'Резистор обязателен: R = (Uпит − Uf) / I. Длинная ножка — анод. Несколько светодиодов лучше соединять последовательно с одним резистором; при параллельном включении — отдельный резистор на каждую ветку. Рабочий ток индикаторных светодиодов 5–20 мА.',
      760, 302);
  }

  /* 11. Датчики температуры: RTD и термопара. */
  function tempsens(){
    let body = text(190, 24, 'Датчики температуры: подключение', {size: 15, weight: 700}) +
      text(570, 24, 'Термопара: холодный спай', {size: 15, weight: 700}) +
      path('M380 44 V272', 'ref-dash', 'opacity=".35"');
    // Left: 3-wire RTD.
    body += text(190, 52, 'RTD: 3-проводная схема', {size: 14, weight: 700}) +
      rect(68, 112, 66, 46, 5) + text(101, 139, 'Rтд', {size: 13, weight: 700}) +
      rect(275, 92, 76, 106, 8) + text(313, 134, 'вход', {size: 13, weight: 700}) +
      text(313, 152, 'RTD', {size: 12, fill: MUTED}) +
      line(134, 124, 275, 110, 'ref-line') +
      line(134, 146, 160, 146, 'ref-line') +
      line(160, 146, 275, 142, 'ref-line') +
      line(160, 146, 160, 170, 'ref-line') +
      line(160, 170, 275, 172, 'ref-line') +
      `<circle cx="160" cy="146" r="3" fill="currentColor"/>` +
      text(190, 202, 'два провода от одного вывода', {size: 12, fill: MUTED}) +
      text(190, 220, 'компенсируют сопротивление линии', {size: 12, fill: MUTED}) +
      text(190, 248, '2-проводная схема даёт погрешность', {size: 11.5, fill: MUTED});
    // Right: thermocouple.
    body += `<circle cx="410" cy="162" r="4.5" fill="currentColor"/>` +
      text(402, 148, 'Tгор', {size: 12, anchor: 'end', fill: MUTED}) +
      line(414, 162, 510, 126, 'ref-line', 'stroke="#b45309" stroke-width="2.1"') +
      line(414, 162, 510, 202, 'ref-line', 'stroke="#475569" stroke-width="2.1"') +
      line(510, 126, 565, 126, 'ref-line', 'stroke="#b45309" stroke-width="2.1"') +
      line(510, 202, 565, 202, 'ref-line', 'stroke="#475569" stroke-width="2.1"') +
      `<circle cx="510" cy="126" r="3" fill="currentColor"/><circle cx="510" cy="202" r="3" fill="currentColor"/>` +
      rect(565, 104, 124, 118, 9) +
      text(627, 142, 'измеритель', {size: 12.5, weight: 700}) +
      text(627, 162, 'компенсация', {size: 12, fill: MUTED}) +
      text(627, 181, 'холодного спая', {size: 12, fill: MUTED}) +
      text(510, 226, 'Tхол', {size: 12, fill: MUTED}) +
      text(570, 252, 'T = Tгор − Tхол', {size: 14, weight: 700}) +
      text(570, 270, 'тип НСХ должен совпадать с настройкой', {size: 12, fill: MUTED});
    return figure('tempsens', 'Датчики температуры: RTD и термопара',
      'Слева трёхпроводная схема подключения термометра сопротивления RTD, справа термопара с холодным спаем и компенсацией',
      body,
      'Тип НСХ (Pt100/Pt1000/100П/Cu50, тип термопары) должен совпадать с настройкой входа. Трёхпроводная схема RTD компенсирует сопротивление линии; термопара требует компенсации температуры холодного спая.',
      760, 284);
  }

  /* 12. Схемы подключения освещения. */
  function lighting_schemes(){
    const wire = (x1,y1,x2,y2,color,dash) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" fill="none" stroke="${color || 'currentColor'}" stroke-width="2" stroke-linecap="round"${dash ? ' stroke-dasharray="5 4"' : ''}/>`;
    const box = (x,y,w,h,label,sub) => rect(x,y,w,h,7) + text(x+w/2,y+h/2-2,label,{size:12.5,weight:700}) + (sub ? text(x+w/2,y+h/2+16,sub,{size:11,fill:MUTED}) : '');
    const lamp = (cx,cy) => circle(cx,cy,13,'ref-box') + `<path d="M${cx-9} ${cy-9}L${cx+9} ${cy+9}M${cx+9} ${cy-9}L${cx-9} ${cy+9}" fill="none" stroke="currentColor" stroke-width="1.5"/>`;
    const sw = (x,y,closed) => `<circle cx="${x}" cy="${y}" r="3" fill="currentColor"/><circle cx="${x+26}" cy="${y}" r="3" fill="currentColor"/><line x1="${x+3}" y1="${y}" x2="${x+25}" y2="${closed ? y : y-11}" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>`;
    let body = text(380,22,'Схемы подключения освещения: принципиальные схемы',{size:14.5,weight:700}) + text(380,38,'Ноль N и PE не разрываются выключателями; однополюсные выключатели — в цепи L',{size:12,fill:MUTED});
    const P = (x,y,title,inner) => `<g transform="translate(${x},${y})">` + rect(0,0,350,188,8) + text(10,17,title,{size:12.5,weight:700,anchor:'start'}) + inner + '</g>';
    // 1. One-gang switch.
    let one = wire(20,60,72,60,L_COLOR) + sw(72,60,false) + wire(101,60,205,60,L_COLOR) + lamp(220,60) + wire(233,60,326,60,L_COLOR) + wire(326,60,326,132,N_COLOR) + wire(326,132,20,132,N_COLOR) + wire(220,73,220,150,PE_COLOR) + ground(220,150);
    one += text(34,52,'L',{size:12,weight:700,fill:'#b45309'}) + text(34,124,'N',{size:12,weight:700,fill:'#2563eb'}) + text(238,124,'PE',{size:12,weight:700,fill:'#16a34a'}) + text(132,100,'выключатель в L',{size:11,fill:MUTED}) + text(220,48,'светильник',{size:11,fill:MUTED});
    // 2. Two-gang switch.
    let two = wire(20,50,60,50,L_COLOR) + sw(60,50,false) + wire(89,50,198,50,L_COLOR) + lamp(212,50) + wire(225,50,326,50,L_COLOR) + wire(326,50,326,150,N_COLOR) + wire(326,150,20,150,N_COLOR);
    two += wire(20,88,60,88,L_COLOR) + sw(60,88,false) + wire(89,88,198,88,L_COLOR) + lamp(212,88) + wire(225,88,300,88,L_COLOR) + wire(300,88,300,150,N_COLOR);
    two += text(28,43,'L',{size:12,weight:700,fill:'#b45309'}) + text(28,142,'N',{size:12,weight:700,fill:'#2563eb'}) + text(92,118,'две клавиши — две группы',{size:11,fill:MUTED});
    // 3. Pass-through switch.
    let pass = wire(20,70,52,70,L_COLOR) + text(28,62,'L',{size:12,weight:700,fill:'#b45309'}) + rect(52,44,44,66,6) + text(74,82,'S1',{size:12,weight:700});
    pass += wire(52,70,74,70,L_COLOR) + `<circle cx="74" cy="70" r="2.5" fill="currentColor"/>` + wire(74,70,108,52,L_COLOR) + wire(74,70,108,96,L_COLOR);
    pass += rect(246,44,44,66,6) + text(268,82,'S2',{size:12,weight:700}) + wire(108,52,246,96,L_COLOR) + wire(108,96,246,52,L_COLOR) + wire(246,70,284,70,L_COLOR) + lamp(298,70) + wire(311,70,330,70,L_COLOR) + wire(330,70,330,140,N_COLOR) + wire(330,140,20,140,N_COLOR) + text(160,128,'два переключателя на два провода',{size:11,fill:MUTED});
    // 4. Impulse relay.
    let imp = wire(20,54,52,54,L_COLOR) + `<circle cx="52" cy="54" r="3" fill="currentColor"/>` + text(28,46,'L',{size:12,weight:700,fill:'#b45309'}) + box(84,38,86,36,'K1','импульсное реле') + wire(170,54,205,54,L_COLOR) + lamp(218,54) + wire(231,54,326,54,L_COLOR) + wire(326,54,326,140,N_COLOR) + wire(326,140,20,140,N_COLOR);
    imp += wire(92,74,92,112,L_COLOR) + `<circle cx="92" cy="112" r="3" fill="currentColor"/>` + wire(92,112,70,112,L_COLOR) + `<circle cx="70" cy="112" r="3" fill="currentColor"/>` + wire(70,112,70,138,L_COLOR) + text(126,126,'кнопки параллельно, без фиксации',{size:11,fill:MUTED});
    // 5. Motion sensor.
    let sens = wire(20,58,58,58,L_COLOR) + box(58,38,94,40,'датчик движения','PIR / микроволновый') + wire(152,58,198,58,L_COLOR) + lamp(212,58) + wire(225,58,310,58,L_COLOR) + wire(310,58,310,144,N_COLOR) + wire(310,144,20,144,N_COLOR) + wire(212,71,212,150,PE_COLOR) + ground(212,150);
    sens += text(30,50,'L',{size:12,weight:700,fill:'#b45309'}) + text(30,136,'N',{size:12,weight:700,fill:'#2563eb'}) + text(247,116,'PE',{size:11.5,weight:700,fill:'#16a34a'}) + text(180,96,'нагрузка до Iком',{size:11,fill:MUTED});
    // 6. Emergency luminaire.
    let em = wire(20,50,70,50,L_COLOR) + text(28,42,'L',{size:12,weight:700,fill:'#b45309'}) + box(70,26,120,62,'аварийный светильник','АКБ + зарядное устройство') + wire(190,50,284,50,L_COLOR) + text(218,37,'~ / светильник',{size:11,fill:MUTED});
    em += wire(20,104,70,104,L_COLOR) + text(26,96,'L1',{size:12,weight:700,fill:'#b45309'}) + text(70,112,'управление/заряд',{size:10.5,fill:MUTED,anchor:'start'}) + wire(20,144,302,144,N_COLOR) + wire(302,144,302,88,N_COLOR) + wire(302,88,190,88,N_COLOR) + text(30,136,'N',{size:12,weight:700,fill:'#2563eb'}) + text(80,160,'кнопка «Тест» и контроль АКБ',{size:11,fill:MUTED});
    // 7. LED strip.
    let led = wire(20,52,54,52,L_COLOR) + box(54,28,96,64,'БП','230 В → 12/24 В DC') + wire(20,108,54,108,N_COLOR) + text(26,44,'L',{size:12,weight:700,fill:'#b45309'}) + text(26,100,'N',{size:12,weight:700,fill:'#2563eb'}) + wire(150,50,250,50,L_COLOR) + wire(150,78,250,78,N_COLOR) + text(194,42,'+ / −',{size:11,fill:MUTED});
    led += `<rect x="250" y="42" width="82" height="16" rx="4" fill="#facc15" stroke="#92400e" stroke-width="1.2"/>` + `<rect x="250" y="66" width="82" height="16" rx="4" fill="#facc15" stroke="#92400e" stroke-width="1.2"/>` + text(291,34,'LED-лента',{size:12,weight:700}) + text(291,100,'отрезки — параллельно',{size:11,fill:MUTED}) + text(190,130,'каждый отрезок к общему выходу БП;',{size:11,fill:MUTED}) + text(190,146,'не последовательным шлейфом',{size:11,fill:MUTED}) + wire(54,92,54,128,PE_COLOR) + ground(54,128) + text(34,154,'PE',{size:11.5,weight:700,fill:'#16a34a'});
    // 8. PE and class II.
    let pe = box(60,32,120,62,'корпус светильника','класс I: PE обязателен') + wire(120,94,120,132,PE_COLOR) + ground(120,132) + text(20,154,'PE → шина PE / щит',{size:11,fill:MUTED,anchor:'start'});
    pe += box(212,32,112,62,'класс II','двойная изоляция') + text(268,112,'PE не подключается',{size:11,anchor:'middle',fill:MUTED}) + text(268,132,'к корпусу класса II',{size:11,anchor:'middle',fill:MUTED}) + text(268,152,'PE — только к PE-выводам',{size:10,anchor:'middle',fill:MUTED});
    body += P(20,50,'1. Одноклавишный выключатель',one);
    body += P(390,50,'2. Двухклавишный выключатель',two);
    body += P(20,250,'3. Проходной переключатель',pass);
    body += P(390,250,'4. Импульсное реле',imp);
    body += P(20,450,'5. Датчик движения',sens);
    body += P(390,450,'6. Аварийный светильник с АКБ',em);
    body += P(20,650,'7. LED-лента и блок питания',led);
    body += P(390,650,'8. Заземление PE и класс II',pe);
    return figure('lighting_schemes', 'Схемы подключения освещения',
      'Восемь векторных схем: одноклавишный и двухклавишный выключатель, проходной переключатель, импульсное реле, датчик движения, аварийный светильник с аккумулятором, LED-лента с блоком питания и подключение PE',
      body,
      'Выключатели ставят в цепи фазного проводника L, N и PE не разрывают. Для LED-ленты каждый отрезок подключается параллельно к выходу блока питания. Аварийный светильник должен иметь неотключаемую линию зарядки и проверку АКБ. Корпус класса I требует PE, корпус класса II выполняется с двойной изоляцией.',
      760, 852);
  }

  /* 13. Качество электроэнергии: несимметрия, третья гармоника и резонанс. */
  function power_quality(){
    const wire = (x1,y1,x2,y2,color,dash,width) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" fill="none" stroke="${color || 'currentColor'}" stroke-width="${width || 2}" stroke-linecap="round"${dash ? ' stroke-dasharray="5 4"' : ''}/>`;
    let body = text(380,22,'Качество электроэнергии: несимметрия, 3-я гармоника и резонанс',{size:14.5,weight:700}) + text(380,38,'Показатели по ГОСТ 32144-2013; измерения и усреднение — по IEC 61000-4-30 класс A',{size:12,fill:MUTED});
    const P=(x,y,title,inner)=>`<g transform="translate(${x},${y})">`+rect(0,0,350,244,8)+text(10,17,title,{size:12.5,weight:700,anchor:'start'})+inner+'</g>';
    // Panel 1: unbalanced voltage vectors.
    const cx=175,cy=135;
    const vec=(ang,len,color,label)=>{const a=(ang-90)*Math.PI/180,x=cx+Math.cos(a)*len,y=cy+Math.sin(a)*len;return wire(cx,cy,x,y,color,false,2.4)+`<circle cx="${x}" cy="${y}" r="3" fill="${color}"/>`+text(x+(x>cx?8:-8),y+(y>cy?12:-6),label,{size:11,fill:color,anchor:x>cx?'start':'end'});};
    let one=wire(cx-62,cy,cx+62,cy,'currentColor',true,1)+wire(cx,cy-58,cx,cy+58,'currentColor',true,1);
    one+=vec(0,58,'#b45309','Ua')+vec(120,46,'#2563eb','Ub')+vec(240,52,'#16a34a','Uc');
    one+=text(175,205,'Неравные модули и углы дают U₂ и U₀',{size:11,fill:MUTED})+text(175,221,'K₂U = U₂/U₁ ≤ 2 %; K₀U = U₀/U₁ ≤ 2 %',{size:10.5,fill:MUTED});
    // Panel 2: 3rd harmonic neutral.
    let two=text(175,52,'Токи фаз с 3-й гармоникой',{size:11.5,fill:MUTED});
    const phCol=['#b45309','#2563eb','#16a34a'];
    for(let p=0;p<3;p++){let d='';for(let i=0;i<=120;i++){const x=38+i*(274/120),y=100+p*28+13*Math.sin(i/120*6*Math.PI*3+p*2*Math.PI/3);d+=(i?'L':'M')+x.toFixed(1)+' '+y.toFixed(1);}two+=`<path d="${d}" fill="none" stroke="${phCol[p]}" stroke-width="1.8"/>`+text(26,104+p*28,'L'+(p+1),{size:11,fill:phCol[p],anchor:'end'});}
    let dsum='';for(let i=0;i<=120;i++){const x=38+i*(274/120),y=196+22*Math.sin(i/120*6*Math.PI*3);dsum+=(i?'L':'M')+x.toFixed(1)+' '+y.toFixed(1);}two+=`<path d="${dsum}" fill="none" stroke="#dc2626" stroke-width="2"/>`+text(175,228,'В нейтрали 3-я гармоника складывается: I_N3 ≈ 3·I₃',{size:11,fill:'#dc2626'});
    // Panel 3: resonance curve vs harmonic order.
    const x0=48,x1=326,y0=184,y1=52,hres=5.2;
    let three=wire(x0,y0,x1,y0,'currentColor',false,1.4)+wire(x0,y0,x0,y1,'currentColor',false,1.4)+text(175,216,'Порядок гармоники h',{size:11,fill:MUTED})+text(18,128,'Усиление',{size:11,fill:MUTED,anchor:'middle'});
    for(const h of [3,5,7,11,13]){const x=x0+(h/15)*(x1-x0);three+=wire(x,y0,x,y0-4,'currentColor',false,1)+text(x,y0+16,String(h),{size:10.5});}
    let curve='';for(let i=0;i<=160;i++){const h=1+i/160*14,x=x0+(h/15)*(x1-x0),y=y0-((y0-y1)/(1+Math.pow((h-hres)/0.9,2)));curve+=(i?'L':'M')+x.toFixed(1)+' '+y.toFixed(1);}
    three+=`<path d="${curve}" fill="none" stroke="#7c3aed" stroke-width="2"/>`;
    const xr=x0+(hres/15)*(x1-x0);three+=wire(xr,y1,xr,y0,'#dc2626',true,1.5)+text(xr+6,y1+12,'hрез ≈ √(Sk/Qc)',{size:11,fill:'#dc2626',anchor:'start'})+text(175,236,'Резонанс вблизи 5-й/7-й гармоники опасен',{size:10.5,fill:MUTED});
    body+=P(20,50,'1. Несимметрия напряжений',one)+P(390,50,'2. Третья гармоника в нейтрали',two)+P(20,306,'3. Резонанс батареи и сети',three);
    // Legend block for the right lower panel.
    let leg='';
    const items=[
      ['Частота','±0,2 Гц (95 %) / ±0,4 Гц (100 %)'],
      ['Напряжение','±10 % U₀ (10-мин. средние)'],
      ['K₂U / K₀U','≤ 2 % (95 %) / ≤ 4 % (100 %)'],
      ['THDu','0,38 кВ: 8/12 %; 6–25 кВ: 5/8 %'],
      ['Фликер','Pst ≤ 1,38; Plt ≤ 1,0'],
      ['THDi','предел для тока не задан']
    ];
    items.forEach((it,i)=>{const y=46+i*27;leg+=`<circle cx="18" cy="${y-3}" r="3" fill="#2563eb"/>`+text(28,y,it[0],{size:11,weight:700,anchor:'start'})+text(102,y,it[1],{size:10.5,anchor:'start',fill:MUTED});});
    leg+=text(10,226,'Одно измерение не подтверждает соответствие за неделю.',{size:10.5,anchor:'start',fill:'#b45309'});
    body+=P(390,306,'4. Что проверять по ГОСТ 32144-2013',leg);
    return figure('power_quality','Качество электроэнергии: несимметрия, гармоники и резонанс',
      'Три схемы и список норм: векторная диаграмма несимметричных фазных напряжений с U2 и U0, сложение третьих гармоник в нейтрали, резонансная кривая батареи с сетью и основные пределы ГОСТ 32144-2013',
      body,
      'K₂U и K₀U нормируются по 10-минутным средним за неделю; для K₀U нужны фазные напряжения и углы. Третьи гармоники складываются в нейтрали арифметически. Резонансная гармоника hрез = √(Sk/Qc) — упрощённая оценка; при близости к 3, 5, 7, 11, 13-й гармоникам проверьте спектр и рассмотрите защитный дроссель или фильтр по проекту.',
      760,566);
  }

  /* 14. Соединение обмоток трёхфазных двигателей на клеммных панелях. */
  function motor_winding_connections(){
    const W = 760, H = 1804;
    const ACC = '#2563eb', OK = '#16a34a', WARN = '#b45309', RED = '#dc2626';
    let body = text(W / 2, 24, 'Соединение обмоток трёхфазных двигателей на клеммных панелях', {size: 14.5, weight: 700}) +
      text(W / 2, 42, 'Схема обмотки и расположение перемычек на клеммной панели; маркировку сверяйте с паспортом двигателя', {size: 11, fill: MUTED});
    const dot = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r || 1.9}" fill="currentColor"/>`;
    const terminal = (x, y) => circle(x, y, 4.5, 'ref-box') + dot(x, y, 1.5);
    const arrowDown = (x, y, endY) => `<line x1="${x}" y1="${y}" x2="${x}" y2="${endY - 4}" class="ref-line"/>` +
      `<path d="M${x} ${endY} l-3.6 -7 h7.2 Z" fill="currentColor"/>`;
    const coil = (cx, top, bottom, color, w) => {
      const cw = w || 11;
      return rect(cx - cw / 2, top, cw, bottom - top, 2, 'ref-box', color ? `stroke="${color}"` : '');
    };
    const rowPanel = (y, h, title, sub, inner) =>
      rect(20, y, 720, h, 10) +
      text(36, y + 23, title, {size: 12.5, weight: 700, anchor: 'start'}) +
      text(36, y + 41, sub, {size: 10, fill: MUTED, anchor: 'start'}) + inner(y);
    /* Терминальная панель: строки выводов сверху вниз, перемычки и питание. */
    const block3 = (cx, top, rows, opts) => {
      const o = opts || {}, w = o.w || 124, colGap = o.colGap || 34, rowGap = o.rowGap || 25;
      const n = rows.length, rowY = r => top + 15 + r * rowGap;
      const h = 15 + (n - 1) * rowGap + 22;
      let out = rect(cx - w / 2, top, w, h, 8, 'ref-box');
      const jump = (x, y, ww, hh) => `<rect x="${x}" y="${y}" width="${ww}" height="${hh}" rx="${Math.min(ww, hh) / 2}" fill="none" stroke="${o.jumperColor || ACC}" stroke-width="2.4"/>`;
      (o.hBars || []).forEach(r => { out += jump(cx - colGap - 11, rowY(r) - 9, 2 * colGap + 22, 18); });
      (o.vBars || []).forEach(b => {
        const x = cx + (b.col - 1) * colGap;
        out += jump(x - 8, rowY(b.from) - 9, 16, rowY(b.to) - rowY(b.from) + 18);
      });
      rows.forEach((row, r) => row.forEach((label, c) => {
        const x = cx + (c - 1) * colGap, y = rowY(r);
        out += terminal(x, y);
        if (label) {
          if (r === 0 && o.supply !== 'top') out += text(x, y - 8, label, {size: 9.5, weight: 600});
          else out += text(x - 7, y + 3, label, {size: 9.5, weight: 600, anchor: 'end'});
        }
      }));
      if (o.supply === 'bottom') {
        const y = rowY(n - 1);
        [cx - colGap, cx, cx + colGap].forEach((x, i) => {
          out += arrowDown(x, y + 5, top + h + 20) + text(x, top + h + 32, ['L1', 'L2', 'L3'][i], {size: 10, weight: 700});
        });
      } else if (o.supply === 'top') {
        const y = rowY(0);
        [cx - colGap, cx, cx + colGap].forEach((x, i) => {
          out += `<line x1="${x}" y1="${top - 17}" x2="${x}" y2="${y - 6}" class="ref-line"/>` +
            `<path d="M${x} ${y - 4} l-3.6 -7 h7.2 Z" fill="currentColor"/>` +
            text(x, top - 23, ['L1', 'L2', 'L3'][i], {size: 10, weight: 700});
        });
      }
      return out;
    };
    const windingCols = (cx, y, labelsTop, labelsMid, labelsBottom, opts) => {
      const o = opts || {}, colGap = o.colGap || 38, topY = y + 18, bottomY = y + 100;
      const midY = (topY + bottomY) / 2;
      let out = '';
      (labelsTop || []).forEach((label, i) => {
        const x = cx + (i - 1) * colGap;
        out += terminal(x, topY) + text(x, topY - 10, label, {size: 10, weight: 700});
        if (o.double) {
          out += line(x, topY + 5, x, topY + 12) + coil(x, topY + 12, midY - 10, o.colors && o.colors[i]) +
            terminal(x, midY) + text(x - 8, midY + 3, (labelsMid || [])[i] || '', {size: 10, weight: 700, anchor: 'end'}) +
            line(x, midY + 5, x, midY + 12) + coil(x, midY + 12, bottomY - 10, o.colors && o.colors[i]);
        } else {
          out += line(x, topY + 5, x, topY + 12) + coil(x, topY + 12, bottomY - 10, o.colors && o.colors[i]);
        }
        out += line(x, bottomY - 10, x, bottomY) + terminal(x, bottomY);
        if (!o.returnLoop) out += text(x, bottomY + 13, (labelsBottom || [])[i] || '', {size: 10, weight: 700});
      });
      if (o.returnLoop) {
        const xs = [cx - colGap, cx, cx + colGap];
        out += `<path d="M${xs[0]} ${bottomY} H${xs[2]}" class="ref-line"/>` + dot(xs[1], bottomY);
      }
      return out;
    };
    const formula = (x, y, txt, color) => text(x, y, txt, {size: 10.5, weight: 700, fill: color || 'currentColor'});

    // 1. Single-speed Y / Delta / Y-Delta.
    body += rowPanel(56, 250, '1. Односкоростной: Y / Δ / Y–Δ', 'Для односкоростных двигателей с 6 выводами: звезда, треугольник или переключаемые Y–Δ',
      y => text(138, y + 66, 'Схема обмотки', {size: 11, fill: MUTED}) +
        windingCols(138, y + 74, ['U1', 'V1', 'W1'], null, ['U2', 'V2', 'W2'], {colGap: 42}) +
        text(392, y + 66, 'Схема соединений на панели', {size: 11, fill: MUTED}) +
        block3(350, y + 98, [['W2', 'U2', 'V2'], ['U1', 'V1', 'W1']], {hBars: [0], supply: 'bottom'}) +
        block3(580, y + 98, [['W2', 'U2', 'V2'], ['U1', 'V1', 'W1']], {vBars: [{col: 0, from: 0, to: 1}, {col: 1, from: 0, to: 1}, {col: 2, from: 0, to: 1}], supply: 'bottom'}) +
        text(350, y + 86, 'Y', {size: 15.5, weight: 700, fill: ACC}) + text(580, y + 86, 'Δ', {size: 15.5, weight: 700, fill: ACC}) +
        formula(350, y + 224, 'Звезда: W2–U2–V2 · Uф = Uл/√3') +
        formula(580, y + 224, 'Треугольник: W2–U1, U2–V1, V2–W1 · Uф = Uл') +
        text(380, y + 242, 'Y–Δ: 6 выводов на переключатель; пуск в звезде, работа в треугольнике', {size: 10.5, fill: WARN}));

    // 2. Single-speed with series/parallel phase branches Y / YY.
    body += rowPanel(318, 282, '2. Односкоростной с параллельными ветвями: Y / YY', 'Две ветви на фазу: звезда — двойная звезда (Y/YY); переключение перемычками или контакторами',
      y => {
        let left = text(138, y + 66, 'Схема обмотки', {size: 11, fill: MUTED});
        [74, 134, 194].forEach((cx, i) => {
          const labels = [['U1', 'U5'], ['V1', 'V5'], ['W1', 'W5']][i];
          left += coil(cx - 7, y + 112, y + 170, WARN, 10) + coil(cx + 7, y + 112, y + 170, WARN, 10);
          left += terminal(cx - 7, y + 104) + terminal(cx + 7, y + 104) +
            text(cx - 11, y + 92, labels[0], {size: 9.5, anchor: 'end'}) + text(cx + 11, y + 92, labels[1], {size: 9.5, anchor: 'start'});
          left += terminal(cx - 7, y + 178) + terminal(cx + 7, y + 178) + `<line x1="${cx - 7}" y1="${y + 178}" x2="${cx + 7}" y2="${y + 178}" class="ref-line"/>` +
            text(cx, y + 198, ['U2', 'V2', 'W2'][i], {size: 10, weight: 700}) + dot(cx, y + 178);
        });
        return left + text(392, y + 66, 'Схема соединений на панели', {size: 11, fill: MUTED}) +
          text(350, y + 86, 'YY', {size: 15.5, weight: 700, fill: ACC}) + text(580, y + 86, 'Y', {size: 15.5, weight: 700, fill: ACC}) +
          block3(350, y + 100, [['U2', 'V2', 'W2'], ['U5', 'V5', 'W5'], ['U1', 'V1', 'W1']], {hBars: [0], vBars: [{col: 0, from: 1, to: 2}, {col: 1, from: 1, to: 2}, {col: 2, from: 1, to: 2}], supply: 'bottom', rowGap: 22}) +
          block3(580, y + 100, [['U2', 'V2', 'W2'], ['U5', 'V5', 'W5'], ['U1', 'V1', 'W1']], {vBars: [{col: 0, from: 0, to: 1}, {col: 1, from: 0, to: 1}, {col: 2, from: 0, to: 1}], supply: 'bottom', rowGap: 22}) +
          formula(350, y + 232, 'U') + formula(580, y + 232, '2·U') +
          text(380, y + 254, 'Маркировка выводов (1U1/2U1 и т. п.) зависит от двигателя — сверяйте с паспортом', {size: 10, fill: MUTED});
      });

    // 3. Two-speed Dahlander Delta / YY.
    body += rowPanel(612, 278, '3. Двухскоростной Dahlander: Δ / YY', 'Полюсно-переключаемая обмотка статора: треугольник — двойная звезда (Δ/YY)',
      y => text(138, y + 66, 'Схема обмотки', {size: 11, fill: MUTED}) +
        windingCols(138, y + 74, ['1U', '1V', '1W'], ['2U', '2V', '2W'], null, {colGap: 42, double: true, returnLoop: true}) +
        text(392, y + 66, 'Схема соединений на панели', {size: 11, fill: MUTED}) +
        text(350, y + 84, 'Δ · низшая', {size: 12, weight: 700, fill: ACC}) + text(580, y + 84, 'YY · высшая', {size: 12, weight: 700, fill: ACC}) +
        block3(350, y + 126, [['2U', '2V', '2W'], ['1U', '1V', '1W']], {supply: 'bottom'}) +
        block3(580, y + 126, [['2U', '2V', '2W'], ['1U', '1V', '1W']], {hBars: [1], supply: 'top'}) +
        text(350, y + 242, 'Δ · питание 1U–1V–1W', {size: 10, weight: 600}) + text(580, y + 242, 'YY · питание 2U–2V–2W, звезда 1U–1V–1W', {size: 10, weight: 600}) +
        text(380, y + 262, '6 выводов: 1U 1V 1W · 2U 2V 2W; переключение полюсов сохраняет направление вращения', {size: 10, fill: MUTED}));

    // 4. Two-speed YYY / YYY.
    body += rowPanel(902, 286, '4. Двухскоростной YYY / YYY', 'Полюсно-переключаемая обмотка по принципу амплитудно-фазовой модуляции: тройная звезда — тройная звезда',
      y => {
        let left = text(138, y + 66, 'Схема обмотки', {size: 11, fill: MUTED});
        [82, 138, 194].forEach((cx, phase) => {
          [-14, 0, 14].forEach(off => { left += coil(cx + off, y + 104, y + 156, [WARN, ACC, OK][phase], 8); });
          left += `<line x1="${cx - 14}" y1="${y + 98}" x2="${cx + 14}" y2="${y + 98}" class="ref-line"/>` +
            `<line x1="${cx}" y1="${y + 98}" x2="${cx}" y2="${y + 102}" class="ref-line"/>` + terminal(cx, y + 92) +
            text(cx, y + 82, ['1U', '1V', '1W'][phase], {size: 10, weight: 700}) +
            `<line x1="${cx - 14}" y1="${y + 162}" x2="${cx + 14}" y2="${y + 162}" class="ref-line"/>` +
            `<line x1="${cx}" y1="${y + 156}" x2="${cx}" y2="${y + 168}" class="ref-line"/>` + terminal(cx, y + 172) +
            text(cx, y + 188, ['2U', '2V', '2W'][phase], {size: 10, weight: 700});
        });
        return left + text(392, y + 66, 'Схема соединений на панели', {size: 11, fill: MUTED}) +
          text(350, y + 84, 'YYY · низшая', {size: 11.5, weight: 700, fill: ACC}) + text(580, y + 84, 'YYY · высшая', {size: 11.5, weight: 700, fill: ACC}) +
          block3(350, y + 126, [['1U', '1V', '1W'], ['2U', '2V', '2W']], {supply: 'top'}) +
          block3(580, y + 126, [['1U', '1V', '1W'], ['2U', '2V', '2W']], {supply: 'bottom'}) +
          text(380, y + 244, 'Три звезды переключаются между группами выводов; схема и число выводов индивидуальны', {size: 10, fill: MUTED}) +
          text(380, y + 266, 'Перед подключением проверьте паспорт двигателя и схему управления', {size: 10.5, weight: 600, fill: WARN});
      });

    // 5. Three-speed: Delta/YY + Y (two independent windings).
    body += rowPanel(1200, 286, '5. Трёхскоростной: Δ/YY + Y', 'Две независимые обмотки: полюсно-переключаемая Δ/YY и односкоростная Y; обычно 9 выводов',
      y => {
        let left = text(152, y + 66, 'Схема обмотки', {size: 11, fill: MUTED});
        [86, 126, 166].forEach((cx, i) => {
          left += coil(cx, y + 110, y + 138, ACC, 10) + coil(cx, y + 152, y + 180, ACC, 10) +
            terminal(cx, y + 100) + text(cx, y + 89, ['1U', '1V', '1W'][i], {size: 10, weight: 700}) +
            terminal(cx, y + 144) + text(cx - 7, y + 147, ['3U', '3V', '3W'][i], {size: 9.5, weight: 700, anchor: 'end'}) +
            terminal(cx, y + 188);
        });
        left += `<path d="M86 ${y + 188} H166" class="ref-line"/>` + dot(126, y + 188);
        [208, 232, 256].forEach((cx, i) => {
          left += coil(cx, y + 116, y + 170, OK, 9) + terminal(cx, y + 106) + terminal(cx, y + 180) +
            text(cx, y + 198, ['2U', '2V', '2W'][i], {size: 10, weight: 700});
        });
        left += `<line x1="208" y1="${y + 100}" x2="256" y2="${y + 100}" class="ref-line"/>` + dot(232, y + 100);
        return left + text(392, y + 66, 'Схема соединений на панели', {size: 11, fill: MUTED}) +
          text(350, y + 84, 'Δ/YY · обмотка 1', {size: 11.5, weight: 700, fill: ACC}) + text(580, y + 84, 'Y · обмотка 2', {size: 11.5, weight: 700, fill: OK}) +
          block3(350, y + 100, [['2U', '2V', '2W'], ['3U', '3V', '3W']], {supply: 'bottom', w: 112, colGap: 31}) +
          block3(580, y + 100, [['1U', '1V', '1W'], ['2U', '2V', '2W']], {vBars: [{col: 0, from: 0, to: 1}, {col: 1, from: 0, to: 1}, {col: 2, from: 0, to: 1}], supply: 'bottom', w: 112, colGap: 31}) +
          text(350, y + 226, 'Низшая/средняя: Δ/YY; средняя/высшая: Y', {size: 10.5}) +
          text(380, y + 252, 'Расположение 9 выводов на общей панели зависит от двигателя; подавайте питание только на одну скорость', {size: 10, fill: WARN});
      });

    // 6. Four-speed: two independent Delta/YY windings.
    body += rowPanel(1498, 292, '6. Четырёхскоростной: Δ/YY + Δ/YY', 'Две независимые полюсно-переключаемые обмотки; обычно 12 выводов',
      y => {
        let left = text(152, y + 66, 'Схема обмотки', {size: 11, fill: MUTED});
        [80, 118, 156].forEach((cx, i) => {
          left += coil(cx, y + 112, y + 144, ACC, 9) + coil(cx, y + 156, y + 188, ACC, 9) +
            terminal(cx, y + 102) + text(cx, y + 91, ['1U', '1V', '1W'][i], {size: 9.5, weight: 700}) +
            terminal(cx, y + 150) + text(cx - 6, y + 154, ['3U', '3V', '3W'][i], {size: 9.5, weight: 700, anchor: 'end'}) +
            terminal(cx, y + 196) + `<path d="M80 ${y + 196} H156" class="ref-line"/>`;
        });
        [186, 224, 262].forEach((cx, i) => {
          left += coil(cx, y + 112, y + 144, OK, 9) + coil(cx, y + 156, y + 188, OK, 9) +
            terminal(cx, y + 102) + text(cx, y + 91, ['2U', '2V', '2W'][i], {size: 9.5, weight: 700}) +
            terminal(cx, y + 150) + text(cx - 6, y + 154, ['4U', '4V', '4W'][i], {size: 9.5, weight: 700, anchor: 'end'}) +
            terminal(cx, y + 196) + `<path d="M186 ${y + 196} H262" class="ref-line"/>`;
        });
        return left + text(392, y + 66, 'Схема соединений на панели', {size: 11, fill: MUTED}) +
          text(350, y + 84, 'Обмотка 1: Δ/YY', {size: 11.5, weight: 700, fill: ACC}) + text(580, y + 84, 'Обмотка 2: Δ/YY', {size: 11.5, weight: 700, fill: OK}) +
          block3(350, y + 100, [['1U', '1V', '1W'], ['3U', '3V', '3W']], {supply: 'bottom', w: 112, colGap: 31}) +
          block3(580, y + 100, [['2U', '2V', '2W'], ['4U', '4V', '4W']], {supply: 'bottom', w: 112, colGap: 31}) +
          text(350, y + 226, 'Две скорости: Δ и YY', {size: 10.5}) + text(580, y + 226, 'Две скорости: Δ и YY', {size: 10.5}) +
          text(380, y + 250, 'Четыре комбинации скоростей; точные перемычки и обозначения — по паспорту двигателя', {size: 10, fill: MUTED}) +
          text(380, y + 272, 'Перед подключением проверьте сопротивление изоляции и маркировку выводов', {size: 10.5, weight: 600, fill: WARN});
      });

    return figure('motor_winding_connections', 'Соединение обмоток трёхфазных двигателей на клеммных панелях',
      'Схемы обмоток и клеммных панелей: односкоростной звезда, треугольник и Y–Δ, Y/YY с параллельными ветвями, двухскоростной Dahlander, YYY/YYY, трёхскоростной и четырёхскоростной двигатели с независимыми обмотками',
      body,
      'Для односкоростного двигателя с шестью выводами: звезда — перемычка W2–U2–V2, питание на U1, V1, W1 (Uф = Uл/√3); треугольник — перемычки W2–U1, U2–V1, V2–W1, питание на U1, V1, W1 (Uф = Uл). В схемах Y/YY, Dahlander, YYY/YYY и многоскоростных двигателях маркировка выводов и расположение перемычек зависят от конкретного двигателя: сверяйте их с табличкой и паспортом, проверяйте сопротивление изоляции и не переключайте обмотки под нагрузкой без предусмотренной схемы управления.',
      W, H);
  }

  /* 15. Соединение ТЭНов: звезда, треугольник, терморегулятор. */
  function heating_elements(){
    const W = 760, H = 1850;
    const ACC = '#2563eb', OK = '#16a34a', WARN = '#b45309', RED = '#dc2626', VIOLET = '#7c3aed';
    const L1C = L_COLOR, L2C = '#0f766e', L3C = VIOLET, PE_C = PE_COLOR;
    const wire = (x1,y1,x2,y2,color,dash,width) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" fill="none" stroke="${color || 'currentColor'}" stroke-width="${width || 2.4}" stroke-linecap="round"${dash ? ' stroke-dasharray="5 4"' : ''}/>`;
    const dot = (x,y,r,color) => `<circle cx="${x}" cy="${y}" r="${r || 3}" fill="${color || 'currentColor'}"/>`;
    const terminal = (x,y,r,color) => circle(x,y,r || 5.8,'ref-box',color ? `stroke="${color}" stroke-width="2.2"` : '') + dot(x,y,2,color || 'currentColor');
    const panel = (x,y,w,h,title,sub) => rect(x,y,w,h,10) +
      text(x+18,y+26,title,{size:13,weight:700,anchor:'start'}) +
      (sub ? text(x+18,y+46,sub,{size:10,fill:MUTED,anchor:'start'}) : '');
    const uHeater = (cx,top,bottom,label) => {
      const half=24;
      const p1={x:cx-half,y:top}, p2={x:cx+half,y:top};
      const d=`M${p1.x} ${top+16} V${bottom-24} Q${p1.x} ${bottom} ${cx} ${bottom} Q${p2.x} ${bottom} ${p2.x} ${bottom-24} V${top+16}`;
      let out=`<path d="${d}" fill="none" stroke="#8c7b62" stroke-width="10" stroke-linecap="round"/>` +
        `<path d="${d}" fill="none" stroke="#d8c8ad" stroke-width="6.4" stroke-linecap="round"/>` +
        `<path d="${d}" fill="none" stroke="#f5eee0" stroke-width="2" stroke-linecap="round" opacity=".75"/>` +
        line(p1.x,top+16,p1.x,top+5,'ref-line','stroke="#64748b" stroke-width="2"') +
        line(p2.x,top+16,p2.x,top+5,'ref-line','stroke="#64748b" stroke-width="2"') +
        `<circle cx="${p1.x}" cy="${top}" r="5.2" fill="#d6a11e" stroke="#8a6410" stroke-width="1.5"/>` +
        `<circle cx="${p2.x}" cy="${top}" r="5.2" fill="#d6a11e" stroke="#8a6410" stroke-width="1.5"/>` +
        text(p1.x-13,top+4,'1',{size:10.5,weight:700}) + text(p2.x+13,top+4,'2',{size:10.5,weight:700});
      if(label) out+=text(cx,bottom+24,label,{size:11.5,weight:700,fill:WARN});
      return {svg:out,p1,p2};
    };
    const zigzagLink=(x1,y1,x2,y2,color)=>{
      const dx=x2-x1,dy=y2-y1,len=Math.hypot(dx,dy)||1,px=-dy/len,py=dx/len;
      const a=0.18,b=0.82,sx=x1+dx*a,sy=y1+dy*a,ex=x1+dx*b,ey=y1+dy*b,n=6,amp=5;
      let d=`M${x1} ${y1} L${sx.toFixed(1)} ${sy.toFixed(1)} `;
      for(let i=1;i<=n;i++){
        const t=i/n,cx0=sx+(ex-sx)*t,cy0=sy+(ey-sy)*t,off=i===n?0:(i%2?amp:-amp);
        d+=`L${(cx0+px*off).toFixed(1)} ${(cy0+py*off).toFixed(1)} `;
      }
      d+=`L${x2} ${y2}`;
      return `<path d="${d}" fill="none" stroke="${color}" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round"/>`;
    };
    let body = text(W/2,28,'Схемы соединения ТЭНов: «звезда» и «треугольник»',{size:16,weight:700}) +
      text(W/2,50,'Три U-образных ТЭНа, шесть выводов, шины a/b/c, контактор и терморегулятор',{size:11,fill:MUTED});

    /* 1. Устройство ТЭНа. */
    let p1 = panel(20,66,720,236,'1. Как устроен ТЭН и что такое шесть выводов','Трубчатый нагреватель изогнут буквой U; внутри спираль, снаружи оболочка и изоляция');
    const one=uHeater(140,144,244,'');
    p1 += one.svg + text(140,270,'один ТЭН: выводы 1 и 2',{size:10.5,weight:600,fill:WARN});
    const t1=[
      ['У каждого ТЭНа два вывода: 1 (слева) и 2 (справа).',null],
      ['R = Uном² / Pном (Uном — 220 В или 380 В).',ACC],
      ['Три ТЭНа = шесть выводов; пары 1–2, 3–4, 5–6.',null],
      ['Прозвонка: R между выводами 1 и 2 одного ТЭНа.',null],
      ['Между разными ТЭНами цепи быть не должно.',null],
      ['Звезда даёт 220 В на ТЭНе, треугольник — 380 В.',null]
    ];
    t1.forEach((it,i)=>{p1+=text(250,142+i*27,it[0],{size:10.2,fill:it[1]||'currentColor',anchor:'start'});});
    body += p1;

    /* 2. Треугольник. */
    let p2 = panel(20,316,720,344,'2. Треугольник (Δ) в сети 380 В: каждый ТЭН между двумя фазами','Шины a, b, c — три узла треугольника; к ним подключают фазы L1, L2, L3. Точка = соединение.');
    const h1=uHeater(118,480,576,'№1'), h2=uHeater(270,480,576,'№2'), h3=uHeater(422,480,576,'№3');
    // a: 1-1 (heater 1 and 2)
    p2 += wire(h1.p1.x,480,h1.p1.x,442,L1C,false,2.6) + wire(94,442,246,442,L1C,false,2.6) + wire(h2.p1.x,442,h2.p1.x,480,L1C,false,2.6);
    // c: 2-2 (heater 2 and 3)
    p2 += wire(h2.p2.x,480,h2.p2.x,442,L3C,false,2.6) + wire(294,442,446,442,L3C,false,2.6) + wire(h3.p2.x,442,h3.p2.x,480,L3C,false,2.6);
    // b: 2 of #1 to 1 of #3, higher; clear gaps where it crosses a and c
    p2 += line(142,447,142,437,'', 'stroke="var(--sf,#fff)" stroke-width="8"') +
      line(398,447,398,437,'', 'stroke="var(--sf,#fff)" stroke-width="8"') +
      wire(h1.p2.x,480,h1.p2.x,400,L2C,false,2.6) + wire(142,400,398,400,L2C,false,2.6) + wire(h3.p1.x,400,h3.p1.x,480,L2C,false,2.6);
    p2 += h1.svg + h2.svg + h3.svg;
    p2 += text(116,430,'a = L1',{size:11,weight:700,fill:L1C}) +
      text(270,390,'b = L2',{size:11,weight:700,fill:L2C}) +
      text(430,430,'c = L3',{size:11,weight:700,fill:L3C});
    const f2=[
      ['Треугольник (Δ), 380 В',12,700,ACC,386],
      ['Uтэна = Uл = 380 В',10.2,400,null,412],
      ['PΣ = 3 · Uл² / R',10.2,600,null,434],
      ['Iф = Uл / R; Iл = √3·Iф',10.2,400,null,456],
      ['Шины-перемычки:',10.4,600,ACC,482],
      ['a = L1: выв. 1 ТЭН №1 и №2',10,400,null,502],
      ['b = L2: выв. 2 №1 и выв. 1 №3',10,400,null,522],
      ['c = L3: выв. 2 ТЭН №2 и №3',10,400,null,542],
      ['Точка = соединение;',9.8,400,MUTED,566],
      ['пересечение без точки — нет.',9.8,400,MUTED,586],
      ['Только для ТЭНов 380 В!',10.4,700,RED,612],
      ['ТЭНы 220 В в Δ перегреются.',10,500,WARN,634]
    ];
    f2.forEach(([txt,sz,w,fill,y])=>{p2+=text(516,y,txt,{size:sz,weight:w,anchor:'start',fill:fill||'currentColor'});});
    body += p2;

    /* 3. Звезда. */
    let p3 = panel(20,672,720,414,'3. Звезда (Y) в сети 380 В: один вывод каждого ТЭНа — на фазу, вторые — вместе','Один вывод каждого ТЭНа — на свою фазу L1/L2/L3; вторые выводы — вместе (звезда).');
    p3 += text(38,736,'Общая точка соединяется с N; без N симметричная звезда работает, но при обрыве ТЭНа напряжения изменятся.',{size:9.6,fill:MUTED,anchor:'start'});
    const cx=250, cy=900, rT=60;
    const pos=ang=>({x:cx+Math.cos(ang*Math.PI/180)*rT,y:cy+Math.sin(ang*Math.PI/180)*rT});
    const H1f=pos(225), H1p=pos(180), H2p=pos(315), H2f=pos(0), H3f=pos(135), H3p=pos(45);
    p3 += `<rect x="${cx-108}" y="${cy-108}" width="216" height="216" rx="26" class="ref-box" transform="rotate(18 ${cx} ${cy})"/>` +
      circle(cx,cy,92,'ref-ring');
    p3 += zigzagLink(H1p.x,H1p.y,H1f.x,H1f.y,WARN) + zigzagLink(H2p.x,H2p.y,H2f.x,H2f.y,WARN) + zigzagLink(H3f.x,H3f.y,H3p.x,H3p.y,WARN);
    p3 += wire(H1f.x,H1f.y,cx,cy,N_COLOR,false,2.4) + wire(H2f.x,H2f.y,cx,cy,N_COLOR,false,2.4) + wire(H3f.x,H3f.y,cx,cy,N_COLOR,false,2.4) +
      wire(60,H1f.y,H1f.x,H1f.y,N_COLOR,false,2.6) + dot(cx,cy,4.6,N_COLOR) +
      text(64,H1f.y-10,'N (ноль)',{size:11,weight:700,anchor:'start',fill:N_COLOR}) +
      text(cx,cy+22,'звезда',{size:10,weight:700,fill:N_COLOR});
    p3 += wire(60,H1p.y,H1p.x,H1p.y,L1C,false,2.6) + text(64,H1p.y-10,'L1 (фаза A)',{size:11,weight:700,anchor:'start',fill:L1C}) +
      wire(H2p.x,H2p.y,494,H2p.y,L2C,false,2.6) + text(478,H2p.y-10,'L2 (фаза B)',{size:11,weight:700,anchor:'end',fill:L2C}) +
      wire(H3p.x,H3p.y,494,H3p.y,L3C,false,2.6) + text(478,H3p.y-10,'L3 (фаза C)',{size:11,weight:700,anchor:'end',fill:L3C});
    const termStar=(p,col,numx,numy,anchor)=>terminal(p.x,p.y,6.6,col)+text(numx,numy,p===H1p||p===H2p||p===H3p?'1':'2',{size:10.5,weight:700,anchor:anchor||'middle',fill:col});
    p3 += termStar(H1f,N_COLOR,H1f.x-9,H1f.y-14,'end') + termStar(H1p,L1C,H1p.x-14,H1p.y+4,'end') +
      termStar(H2p,L2C,H2p.x+4,H2p.y-14,'start') + termStar(H2f,N_COLOR,H2f.x+14,H2f.y+4,'start') +
      termStar(H3f,N_COLOR,H3f.x-14,H3f.y+4,'end') + termStar(H3p,L3C,H3p.x+14,H3p.y+4,'start');
    p3 += text(174,cy-24,'ТЭН-1',{size:11,weight:700,anchor:'end',fill:WARN}) +
      text(328,cy-24,'ТЭН-2',{size:11,weight:700,anchor:'start',fill:WARN}) +
      text(250,cy+70,'ТЭН-3',{size:11,weight:700,fill:WARN});
    const f3=[
      ['Звезда (Y), 380 В',12,700,ACC,800],
      ['Uтэна = 380 / √3 ≈ 220 В',10.2,600,null,828],
      ['PΣ = 3 · 220² / R = Uл² / R',10.2,400,null,850],
      ['Iл = Iф = Uтэна / R',10.2,400,null,872],
      ['Соединение выводов:',10.4,600,ACC,898],
      ['L1 → вывод 1 ТЭН-1',10.2,400,null,920],
      ['L2 → вывод 1 ТЭН-2',10.2,400,null,942],
      ['L3 → вывод 1 ТЭН-3',10.2,400,null,964],
      ['Выводы 2 всех ТЭНов — вместе',10.2,400,null,986],
      ['в общую точку (звезду) и на N.',10.2,400,null,1008],
      ['Без N (3 провода) симметричная',9.6,400,MUTED,1036],
      ['звезда работает; при обрыве ТЭНа',9.6,400,MUTED,1054],
      ['напряжения перераспределятся.',9.6,400,MUTED,1072]
    ];
    f3.forEach(([txt,sz,w,fill,y])=>{p3+=text(516,y,txt,{size:sz,weight:w,anchor:'start',fill:fill||'currentColor'});});
    body += p3;

    /* 4. Терморегулятор и контактор. */
    let p4 = panel(20,1098,720,480,'4. Подключение ТЭНов через контактор и терморегулятор (3 фазы, 380 В)','QF 3P+N → KM → ТЭНы; фазы A/B/C через контактор, правые выводы ТЭНов — на N.');
    p4 += text(38,1164,'Катушка контактора — A1–A2; контакт терморегулятора K1 — A1–A2; датчик температуры — T1–T2.',{size:9.6,fill:MUTED,anchor:'start'});
    // QF
    p4 += rect(56,1196,112,62,7) + text(112,1222,'QF 3P+N',{size:11,weight:700}) + text(112,1240,'A  B  C  N',{size:9.5,fill:MUTED});
    ['A','B','C','N'].forEach((lbl,i)=>{
      const x=[74,99,124,148][i], col=[L1C,L2C,L3C,N_COLOR][i];
      p4 += wire(x,1188,x,1196,col,false,2.3) + text(x,1182,lbl,{size:10.5,weight:700,fill:col});
      p4 += wire(x,1258,x,1294,col,false,2.3);
    });
    // KM + coil
    p4 += rect(56,1294,112,74,7) + text(104,1324,'KM',{size:12,weight:700}) + text(104,1344,'контактор',{size:9.5,fill:MUTED});
    p4 += rect(184,1306,26,44,5,'ref-box','stroke="#2563eb" stroke-width="1.9"') +
      wire(197,1294,197,1306,ACC,false,2.2) + wire(197,1350,197,1356,ACC,false,2.2) +
      terminal(197,1294,4.8,ACC) + terminal(197,1356,4.8,ACC) +
      text(216,1300,'A1',{size:10,weight:700,anchor:'start',fill:ACC}) + text(216,1364,'A2',{size:10,weight:700,anchor:'start',fill:ACC});
    // N bus
    p4 += wire(148,1258,148,1268,N_COLOR,false,2.4) + wire(148,1268,466,1268,N_COLOR,false,2.4) +
      wire(466,1268,466,1358,N_COLOR,false,2.4) +
      text(460,1296,'N-шина',{size:10,weight:600,anchor:'end',fill:N_COLOR});
    // heaters
    const th1=uHeater(230,1450,1528,'№1'), th2=uHeater(326,1450,1528,'№2'), th3=uHeater(422,1450,1528,'№3');
    // phase wires KM -> heaters
    p4 += wire(74,1368,74,1384,L1C,false,2.3) + wire(74,1384,206,1384,L1C,false,2.3) + wire(206,1384,206,1450,L1C,false,2.3);
    p4 += wire(99,1368,99,1402,L2C,false,2.3) + wire(99,1402,302,1402,L2C,false,2.3) + wire(302,1402,302,1450,L2C,false,2.3);
    p4 += wire(124,1368,124,1420,L3C,false,2.3) + wire(124,1420,398,1420,L3C,false,2.3) + wire(398,1420,398,1450,L3C,false,2.3);
    // N branch drops with background gaps at crossings
    p4 += line(254,1399,254,1405,'','stroke="var(--sf,#fff)" stroke-width="8"') +
      line(254,1417,254,1423,'','stroke="var(--sf,#fff)" stroke-width="8"') +
      line(350,1417,350,1423,'','stroke="var(--sf,#fff)" stroke-width="8"');
    p4 += wire(466,1310,254,1310,N_COLOR,false,2.3) + wire(254,1310,254,1450,N_COLOR,false,2.3);
    p4 += wire(466,1334,350,1334,N_COLOR,false,2.3) + wire(350,1334,350,1450,N_COLOR,false,2.3);
    p4 += wire(466,1358,446,1358,N_COLOR,false,2.3) + wire(446,1358,446,1450,N_COLOR,false,2.3);
    p4 += th1.svg + th2.svg + th3.svg;
    // Thermostat
    p4 += rect(56,1400,112,96,7) + text(112,1424,'Терморегулятор',{size:10.5,weight:700}) +
      text(112,1444,'K1: A1–A2',{size:9.5,fill:MUTED}) + text(112,1462,'датчик: T1–T2',{size:9.5,fill:MUTED});
    p4 += terminal(76,1400,4.8,WARN) + text(70,1392,'A1',{size:10,weight:700,anchor:'end',fill:WARN}) +
      terminal(106,1400,4.8,WARN) + text(112,1392,'A2',{size:10,weight:700,anchor:'start',fill:WARN});
    // phase tap -> thermostat A1
    p4 += dot(74,1276,3.4,L1C) + path('M74 1276 H34 V1394 H76 V1400','',`fill="none" stroke="${L1C}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"`);
    // thermostat A2 -> KM coil A1; gap over L3 vertical
    p4 += line(124,1386,124,1394,'','stroke="var(--sf,#fff)" stroke-width="8"') +
      path('M106 1400 V1390 H210 V1298 H197 V1294','',`fill="none" stroke="${WARN}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"`);
    // KM coil A2 -> N bus
    p4 += path('M197 1356 V1382 H232 V1288 H466','',`fill="none" stroke="${N_COLOR}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"`) + dot(466,1288,3.4,N_COLOR);
    // sensor T1/T2 and probe
    p4 += terminal(90,1496,4.4,RED) + terminal(112,1496,4.4,RED) +
      wire(90,1496,90,1518,RED,false,2) + wire(112,1496,112,1518,RED,false,2) +
      rect(84,1518,34,14,7,'ref-box',`stroke="${RED}" stroke-width="1.8"`) +
      text(101,1552,'датчик T',{size:10,weight:600,fill:RED});
    const n4=[
      ['Как подключено:',11,600,ACC,1188],
      ['• QF 3P+N: фазы A, B, C и N.',10,400,null,1212],
      ['• KM: 3 силовых полюса + катушка A1–A2.',10,400,null,1236],
      ['• фазы A, B, C через KM идут на левые',10,400,null,1260],
      ['  выводы ТЭНов №1, №2, №3;',10,400,null,1282],
      ['• правые выводы ТЭНов соединены вместе',10,400,null,1306],
      ['  и подключены к N-шине;',10,400,null,1328],
      ['• контакт K1 (A1–A2) замыкает катушку KM;',10,400,null,1352],
      ['• датчик T (T1–T2) — на ТЭНе/баке;',10,400,null,1376],
      ['• PE — на корпус и фланец ТЭНов;',10,600,OK,1400],
      ['Для 220 В: L через KM/терморегулятор,',9.8,500,ACC,1428],
      ['N — напрямую к ТЭНам, PE — на корпус;',9.8,500,ACC,1450],
      ['N не разрывают терморегулятором',9.8,500,ACC,1472],
      ['и выключателем.',9.8,500,ACC,1492],
      ['QF 4P отключает все полюса.',9.4,400,MUTED,1514],
      ['После пуска: ток фаз, нагрев клемм, перекос.',9.4,400,MUTED,1540]
    ];
    n4.forEach(([txt,sz,w,fill,y])=>{p4+=text(482,y,txt,{size:sz,weight:w,anchor:'start',fill:fill||'currentColor'});});
    body += p4;

    /* 5. Формулы и проверки. */
    let p5 = panel(20,1590,720,246,'5. Мощность, ток и проверка перед включением','Для одинаковых ТЭНов; при другом напряжении мощность пересчитывают по квадрату напряжения');
    line(382,1652,382,1816,'ref-dash');
    const left=[
      ['R одного ТЭНа = Uном² / Pном',10.1,600,ACC,1664],
      ['Звезда 380 В: Uтэна = 220 В; PΣ = 3·220² / R',10,400,null,1688],
      ['Треугольник 380 В: Uтэна = 380 В; PΣ = 3·380² / R',10,400,null,1712],
      ['При другом напряжении: P = Pном·(U/Uном)²',10,400,null,1736],
      ['Пример: ТЭН 220 В 2 кВт при 380 В даст ≈ 6 кВт',10,500,RED,1760],
      ['— перегрев; применяйте только по номиналу.',10,500,RED,1782],
      ['Iл = PΣ / (√3 · Uл · cosφ); cosφ = 1',10,400,null,1808]
    ];
    left.forEach(([txt,sz,w,fill,y])=>{p5+=text(36,y,txt,{size:sz,weight:w,anchor:'start',fill:fill||'currentColor'});});
    const right=[
      ['Перед включением:',10.2,600,ACC,1664],
      ['• прозвонить пары 1–2, 3–4, 5–6;',10,400,null,1688],
      ['• изоляция вывод–корпус мегомметром;',10,400,null,1712],
      ['• перемычки Y/Δ и номинал 220/380 В;',10,400,null,1736],
      ['• затяжка клемм, сечение и автомат;',10,400,null,1760],
      ['• теплоноситель есть, защита от сухого хода;',10,400,null,1782],
      ['• после пуска — ток фаз и отсутствие перекоса.',10,400,null,1808]
    ];
    right.forEach(([txt,sz,w,fill,y])=>{p5+=text(394,y,txt,{size:sz,weight:w,anchor:'start',fill:fill||'currentColor'});});
    body += p5;

    return figure('heating_elements','Схемы соединения ТЭНов: звезда, треугольник, 380 В и терморегулятор',
      'Наглядные схемы: устройство U-образного ТЭНа, три ТЭНа на шинах a, b и c в треугольнике 380 В, вид со стороны фланца для звезды 220 В с общей точкой на N, подключение через контактор и терморегулятор с клеммами A1, A2, T1, T2, формулы мощности и проверка',
      body,
      'Схемы условные и показывают принцип соединения: у каждого U-образного ТЭНа два вывода (1 и 2); маркировку и паспорт конкретного нагревателя проверяйте перед монтажом. В сети 380 В звезда даёт на каждом ТЭНе 220 В, треугольник — 380 В; схему выбирают по номинальному напряжению ТЭНа (220 В или 380 В). В четырёхпроводной сети 380/220 В общую точку звезды подключают к N; в трёхпроводной сети без N симметричная звезда работает без нуля, но при обрыве ТЭНа напряжения перераспределяются. Мощность при отклонении напряжения пересчитывается пропорционально квадрату напряжения. Подключение выполняет квалифицированный персонал; перед работой отключите и заблокируйте питание, проверьте отсутствие напряжения, сопротивление изоляции, заземление корпуса и защиту от перегрева и сухого хода.',
      W,H);
  }

  /* 16. Тензодатчики и весоизмерительные системы: мост, подключение, шунт, поверка и талевая система. */
  function weighing(){
    const ACC = '#2563eb', WARN = '#b45309', OK = '#16a34a', RED = '#dc2626';
    const wire = (x1, y1, x2, y2, color, dash, width) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" fill="none" stroke="${color || 'currentColor'}" stroke-width="${width || 2}" stroke-linecap="round"${dash ? ' stroke-dasharray="5 4"' : ''}/>`;
    const P = (x, y, title, inner) => `<g transform="translate(${x},${y})">` + rect(0, 0, 350, 236, 8) + text(10, 18, title, {size: 12, weight: 700, anchor: 'start'}) + inner + '</g>';
    let body = text(380, 22, 'Тензодатчики и весоизмерительные системы', {size: 14.5, weight: 700}) +
      text(380, 38, 'Мост Уитстона, 4/6-проводное подключение, шунтовая калибровка, выбор, поверка и талевая система', {size: 11, fill: MUTED});

    /* 1. Мост Уитстона. */
    let p1 = '';
    const top = [175, 62], right = [286, 116], bottom = [175, 170], left = [64, 116];
    p1 += wire(top[0], top[1], right[0], right[1], 'currentColor', false, 2) +
      wire(right[0], right[1], bottom[0], bottom[1], 'currentColor', false, 2) +
      wire(bottom[0], bottom[1], left[0], left[1], 'currentColor', false, 2) +
      wire(left[0], left[1], top[0], top[1], 'currentColor', false, 2);
    p1 += rect(105, 72, 42, 15, 3, 'ref-box', `stroke="${WARN}" stroke-width="2" fill="#fef3c7"`) +
      text(94, 84, 'R1 + ε', {size: 10.5, weight: 700, anchor: 'end', fill: WARN}) +
      rect(205, 74, 38, 15, 3) + text(232, 66, 'R2', {size: 10.5, weight: 700}) +
      rect(88, 148, 38, 15, 3) + text(80, 160, 'R3', {size: 10.5, weight: 700, anchor: 'end'}) +
      rect(224, 148, 38, 15, 3) + text(270, 160, 'R4', {size: 10.5, weight: 700}) +
      circle(top[0], top[1], 3.5, 'ref-box', 'fill="currentColor"') + circle(bottom[0], bottom[1], 3.5, 'ref-box', 'fill="currentColor"') +
      circle(left[0], left[1], 3.5, 'ref-box', 'fill="currentColor"') + circle(right[0], right[1], 3.5, 'ref-box', 'fill="currentColor"');
    p1 += wire(175, 62, 175, 42, WARN, false, 2.4) + text(175, 34, '+ Uпит', {size: 12, weight: 700, fill: WARN}) +
      wire(175, 170, 175, 188, 'currentColor', false, 2.4) + text(175, 203, '− Uпит', {size: 11.5, weight: 700}) +
      wire(64, 116, 24, 116, ACC, false, 2.2) + text(22, 108, 'SIG+', {size: 10.5, weight: 700, anchor: 'start', fill: ACC}) +
      wire(286, 116, 332, 116, ACC, false, 2.2) + text(332, 108, 'SIG−', {size: 10.5, weight: 700, anchor: 'end', fill: ACC}) +
      text(175, 136, 'Vout', {size: 11, weight: 700, fill: ACC}) +
      text(175, 218, 'ΔR/R = K·ε;  y = x/(4+2x) ≈ x/4', {size: 10.5, fill: MUTED});
    body += P(20, 50, '1. Мост Уитстона: одно активное плечо', p1);

    /* 2. 4- и 6-проводное подключение. */
    let p2 = rect(14, 48, 86, 132, 7) + text(57, 96, 'индикатор', {size: 11.5, weight: 700}) +
      text(57, 114, 'вход 4/6', {size: 10, fill: MUTED}) +
      rect(236, 50, 98, 128, 7) + text(285, 94, 'тензодатчик', {size: 11, weight: 700}) +
      text(285, 112, 'мост R1–R4', {size: 10, fill: MUTED}) +
      text(285, 130, 'Sном, Rвх', {size: 10, fill: MUTED});
    const wires = [
      [100, 66, 236, 66, WARN, 'EX+'],
      [100, 156, 236, 156, N_COLOR, 'EX−'],
      [100, 94, 236, 94, OK, 'SIG+'],
      [100, 128, 236, 128, '#7c3aed', 'SIG−'],
      [100, 78, 236, 78, MUTED, 'SENSE+', true],
      [100, 144, 236, 144, MUTED, 'SENSE−', true]
    ];
    wires.forEach(([x1, y1, x2, y2, color, label, dash]) => {
      p2 += wire(x1, y1, x2, y2, color, !!dash, dash ? 1.4 : 2);
      p2 += text(x2 - 4, y2 - 5, label, {size: 8.8, weight: 700, anchor: 'end', fill: color});
    });
    p2 += text(175, 200, '4-проводная: Uб = Uпит·R/(R+2Rлин)', {size: 10.3, fill: MUTED}) +
      text(175, 218, '6-проводная: SENSE компенсирует линию', {size: 10.3, fill: MUTED});
    body += P(390, 50, '2. Подключение датчика: 4 или 6 проводов', p2);

    /* 3. Шунтовая калибровка. */
    let p3 = '';
    const st = [176, 58], sr = [286, 112], sb = [176, 166], sl = [66, 112];
    p3 += wire(st[0], st[1], sr[0], sr[1], 'currentColor', false, 2) + wire(sr[0], sr[1], sb[0], sb[1], 'currentColor', false, 2) +
      wire(sb[0], sb[1], sl[0], sl[1], 'currentColor', false, 2) + wire(sl[0], sl[1], st[0], st[1], 'currentColor', false, 2);
    p3 += rect(103, 69, 38, 14, 3, 'ref-box', `stroke="${WARN}" stroke-width="2" fill="#fef3c7"`) +
      text(92, 80, 'R', {size: 10.5, weight: 700, anchor: 'end', fill: WARN});
    p3 += wire(90, 74, 86, 44, ACC, false, 1.8) + wire(86, 44, 266, 44, ACC, false, 1.8) + wire(266, 44, 266, 86, ACC, false, 1.8) +
      wire(266, 86, 286, 112, ACC, false, 1.8) +
      rect(162, 34, 48, 16, 3, 'ref-box', `stroke="${ACC}" stroke-width="1.8"`) + text(186, 46, 'Rш', {size: 10.5, weight: 700, fill: ACC}) +
      text(186, 28, 'шунт параллельно плечу', {size: 9.5, fill: ACC});
    p3 += wire(176, 58, 176, 40, WARN, false, 2.2) + text(176, 33, 'Uпит', {size: 10, weight: 700, fill: WARN}) +
      wire(66, 112, 24, 112, ACC, false, 2) + text(20, 104, 'SIG+', {size: 10, weight: 700, anchor: 'start', fill: ACC}) +
      wire(286, 112, 332, 112, ACC, false, 2) + text(332, 104, 'SIG−', {size: 10, weight: 700, anchor: 'end', fill: ACC});
    p3 += text(175, 194, 'x = ΔR/R = −R/(R+Rш);  y = x/(4+2x)', {size: 10.2, fill: MUTED}) +
      text(175, 214, 'mэкв = |y|·(Uб/Uпит)/Sном · Emax', {size: 10.2, fill: MUTED});
    body += P(20, 300, '3. Шунтовая калибровка датчика', p3);

    /* 4. Классы, весы и проверка. */
    let p4 = text(14, 42, 'ГОСТ 8.631-2013 (OIML R 60): классы датчиков', {size: 10.5, weight: 700, anchor: 'start', fill: ACC}) +
      text(14, 60, 'A: n = 50 000…∞;  B: 5 000…100 000', {size: 9.8, anchor: 'start', fill: MUTED}) +
      text(14, 76, 'C: 500…10 000;  D: 100…1 000;  n = Emax/v', {size: 9.8, anchor: 'start', fill: MUTED}) +
      text(14, 92, 'MPE = ±pLC·(0,5 / 1,0 / 1,5)·v; pLC = 0,7', {size: 9.8, anchor: 'start', fill: MUTED}) +
      text(14, 116, 'ГОСТ OIML R 76-1-2011: весы I–IV', {size: 10.5, weight: 700, anchor: 'start', fill: WARN}) +
      text(14, 134, 'n = Max/e;  e/d: d ≤ e ≤ 10d;  Min по табл. 3', {size: 9.8, anchor: 'start', fill: MUTED}) +
      text(14, 150, 'MPE = ±0,5e / ±1,0e / ±1,5e; в эксплуатации 2·MPE', {size: 9.8, anchor: 'start', fill: MUTED}) +
      text(14, 166, 'Поверка (ГОСТ 8.453-82): E = I − L, |E| ≤ MPE', {size: 9.8, anchor: 'start', fill: MUTED}) +
      text(14, 182, 'Повторяемость: Imax − Imin ≤ MPE', {size: 9.8, anchor: 'start', fill: MUTED}) +
      text(14, 206, 'Подбор: Emax ≥ Q·Max·R/N; nLC ≥ n;', {size: 9.8, weight: 600, anchor: 'start', fill: OK}) +
      text(14, 222, 'vmin ≤ e·R/√N; Emin ≤ DL·R/N (R 76, прил. F)', {size: 9.8, weight: 600, anchor: 'start', fill: OK});
    body += P(390, 300, '4. Классы датчиков, весы и проверка', p4);

    /* 5. Талевая система. */
    let p5 = '';
    p5 += rect(110, 42, 130, 18, 5) + text(175, 55, 'кронблок (неподвижный)', {size: 9.2, fill: MUTED});
    p5 += rect(120, 112, 110, 22, 5) + text(175, 127, 'талевый блок', {size: 9.5, weight: 700}) +
      circle(175, 158, 12, 'ref-box', `stroke="${WARN}" stroke-width="2"`) + text(175, 162, 'крюк', {size: 9, weight: 700, fill: WARN}) +
      wire(175, 134, 175, 146, WARN, false, 2.2);
    for (let i = 0; i < 6; i++) {
      const x = 132 + i * 17;
      p5 += wire(x, 60, x, 112, i === 0 ? OK : (i === 5 ? RED : 'currentColor'), false, 1.8);
    }
    p5 += wire(132, 60, 132, 196, OK, false, 2) + text(132, 214, 'T_dead → deadline anchor', {size: 9.5, weight: 700, fill: OK}) +
      wire(217, 60, 217, 42, RED, false, 2) + wire(217, 42, 300, 42, RED, false, 2) + text(300, 34, 'T_fast → лебёдка', {size: 9.5, weight: 700, anchor: 'end', fill: RED}) +
      text(175, 194, 'W на крюке', {size: 11, weight: 700, fill: WARN}) +
      text(175, 88, 'n струн', {size: 10, weight: 700, fill: ACC}) +
      text(175, 208, 'SΣ = Ση^k;  T_fast = W/SΣ', {size: 9.8, fill: MUTED}) +
      text(175, 224, 'T_dead = T_fast·η^(n−1)', {size: 9.8, fill: MUTED});
    body += P(20, 550, '5. Талевая система и вес на крюке', p5);

    /* 6. Проверка на объекте. */
    let p6 = '';
    const checks = [
      ['1. Паспорт датчика:', 'Sном, Emax, R, vmin, nmax, Uпит, Imax'],
      ['2. Подключение:', '4/6 проводов, экран, R линии, заземление'],
      ['3. Шунт Rш:', 'ожидаемый мВ/В и эквивалентная масса'],
      ['4. Весы:', 'e/d, n, Min, MPE, повторяемость'],
      ['5. Талевая система:', 'n струн, КПД, T_fast/T_dead, W ≤ Wmax'],
      ['6. Условия:', 'ЭМС ГОСТ 30804.6.2, Ex ГОСТ 31610.0, T/W']
    ];
    checks.forEach(([a, b], i) => {
      const y = 46 + i * 29;
      p6 += text(14, y, a, {size: 10.3, weight: 700, anchor: 'start', fill: ACC}) +
        text(14, y + 14, b, {size: 9.7, anchor: 'start', fill: MUTED});
    });
    p6 += text(175, 224, 'Расчёт не заменяет поверку и паспорт оборудования', {size: 9.5, fill: WARN});
    body += P(390, 550, '6. Что проверить на объекте', p6);

    return figure('weighing', 'Тензодатчики и весоизмерительные системы: схемы и проверка',
      'Шесть панелей: мост Уитстона с активным тензорезистором, 4- и 6-проводное подключение датчика, шунтовая калибровка Rш, классы датчиков и весов с MPE, талевая система с ходовой и неподвижной струнами и список проверок на объекте',
      body,
      'Схемы показывают принцип: мост Уитстона и шунт Rш, sense-жилы 6-проводной схемы, критерии R 76 и R 60, талевую систему с n струнами. Для реального оборудования используйте паспорт датчика, индикатора и талевой системы; поверка весов выполняется по ГОСТ 8.453-82 с применением применимой редакции и поверенных гирь.',
      760, 800);
  }

  const RENDERERS = {wires, mcbref, rcd, surge, varistor, diodes, earthing, coaxref, markings, led, tempsens, lighting_schemes, power_quality, motor_winding_connections, heating_elements, weighing};

  function forRef(id){
    const renderer = RENDERERS[String(id || '')];
    if (!renderer) return '';
    try { return renderer(); } catch (_) { return ''; }
  }

  return {forRef, supportedIds: Object.keys(RENDERERS)};
});
