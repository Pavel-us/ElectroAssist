/* ElectroAssist — векторные принципиальные схемы к расчётам.
 * Схемы оригинальные (не сканы ПУЭ/ГОСТ): показывают топологию и текущие
 * параметры расчёта, ссылаются на общие принципы ПУЭ/IEC в подписи.
 * Чистые функции без DOM; подключаются в UI через EASchematics.forTool(). */
(function(root, factory){
  const api = factory(root);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.EASchematics = api;
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this), function(){
  'use strict';

  const TONES = {ok: '#1e8e4e', warn: '#a86a00', bad: '#d0342c', accent: '#2f7de1', muted: '#6b7280'};

  function esc(value){
    return String(value === null || value === undefined ? '' : value)
      .replace(/[&<>"]/g, ch => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[ch]));
  }
  function num(value){
    if (value === null || value === undefined || value === '') return null;
    const n = Number(String(value).replace(',', '.'));
    return Number.isFinite(n) ? n : null;
  }
  function fmt(value, digits){
    if (value === null || value === undefined || !Number.isFinite(Number(value))) return '—';
    const d = digits === undefined ? 1 : digits;
    return Number(value).toLocaleString('ru-RU', {maximumFractionDigits: d});
  }
  function text(x, y, value, opt){
    const o = opt || {};
    return `<text x="${x}" y="${y}" text-anchor="${o.anchor || 'middle'}" font-size="${o.size || 13}" font-weight="${o.weight || 400}" fill="${o.fill || 'currentColor'}"${o.cls ? ` class="${o.cls}"` : ''}>${esc(value)}</text>`;
  }
  /* Оценка ширины строки и многострочные подписи: длинные параметры не
   * должны наезжать на аппараты и соседние линии схемы. */
  function textWidth(value, size){
    return String(value === null || value === undefined ? '' : value).length * (size || 11) * 0.54;
  }
  function wrapText(value, maxWidth, size){
    const raw = String(value === null || value === undefined ? '' : value);
    const bySegment = raw.indexOf(' · ') >= 0;
    const words = bySegment ? raw.split(' · ').filter(Boolean) : raw.split(/\s+/).filter(Boolean);
    const joiner = bySegment ? ' · ' : ' ';
    const lines = [];
    let current = '';
    for (const word of words) {
      const candidate = current ? current + joiner + word : word;
      if (current && textWidth(candidate, size) > maxWidth) {
        lines.push(current);
        current = word;
      } else {
        current = candidate;
      }
    }
    if (current) lines.push(current);
    return lines.length ? lines : [''];
  }
  function linesText(x, y, lines, opt){
    const o = opt || {};
    const size = o.size || 12;
    const lineHeight = o.lineHeight || Math.round(size * 1.3 * 10) / 10;
    return (Array.isArray(lines) ? lines : [String(lines || '')]).map((line, index) =>
      text(x, y + index * lineHeight, line, Object.assign({}, o, {lineHeight: undefined}))
    ).join('');
  }
  function wire(x1, y1, x2, y2, cls){
    return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="${cls || 'schematic-wire'}"/>`;
  }
  function path(d, cls, extra){
    return `<path d="${d}" class="${cls || 'schematic-wire'}"${extra ? ' ' + extra : ''}/>`;
  }
  function dot(x, y, r){
    return `<circle cx="${x}" cy="${y}" r="${r || 2.8}" fill="currentColor"/>`;
  }
  function device(x, y, w, h, code, sub, tone){
    const stroke = tone && TONES[tone] ? ` stroke="${TONES[tone]}"` : '';
    const cls = tone && TONES[tone] ? 'schematic-block schematic-block-accent' : 'schematic-block';
    const subText = sub ? text(x + w / 2, y + h / 2 + 16, sub, {size: 11, fill: TONES.muted}) : '';
    const codeY = sub ? y + h / 2 - 4 : y + h / 2 + 5;
    return `<rect class="${cls}" x="${x}" y="${y}" width="${w}" height="${h}" rx="8"${stroke}/>` +
      text(x + w / 2, codeY, code, {size: 14, weight: 700}) + subText;
  }
  function groundSymbol(x, y){
    return wire(x, y, x, y + 10) +
      `<line x1="${x - 15}" y1="${y + 10}" x2="${x + 15}" y2="${y + 10}" class="schematic-wire"/>` +
      `<line x1="${x - 10}" y1="${y + 16}" x2="${x + 10}" y2="${y + 16}" class="schematic-wire"/>` +
      `<line x1="${x - 5}" y1="${y + 22}" x2="${x + 5}" y2="${y + 22}" class="schematic-wire"/>`;
  }
  function motorCircle(cx, cy, r, label, sub){
    return `<circle cx="${cx}" cy="${cy}" r="${r}" class="schematic-block"/>` +
      text(cx, cy - 5, label, {size: 19, weight: 700}) +
      text(cx, cy + 18, sub, {size: 12});
  }
  function figure(title, aria, body, note, W, H){
    return `<div class="ea-schematic"><h3>${esc(title)}</h3>` +
      `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(aria || title)}">${body}</svg>` +
      (note ? `<p class="schematic-note">${esc(note)}</p>` : '') + '</div>';
  }
  function phaseLabel(v){
    const ph = Number(v && v.ph);
    const U = num(v && v.U);
    const uText = U !== null ? ` ${fmt(U, 0)} В` : '';
    if (ph === 3) return '3~' + uText;
    if (ph === 0) return 'DC' + uText;
    return '1~' + uText;
  }
  function breakerSub(toolId, v){
    const In = num(v.In);
    if (toolId === 'cablebybreaker' && In !== null) return `In = ${fmt(In, 0)} А, ${v.curve || 'C'}`;
    if (toolId === 'cable_protect' && In !== null) return `In = ${fmt(In, 0)} А`;
    if (toolId === 'mcb') {
      const I = num(v.I);
      return I !== null ? `выбор по I = ${fmt(I, 1)} А` : 'выбор по расчёту';
    }
    if (In !== null) return `In = ${fmt(In, 0)} А`;
    return 'защита линии';
  }
  function cableLineSvg(toolId, v){
    const ph = Number(v.ph);
    const mat = v.mat === 'al' ? 'алюминий' : v.mat === 'cu' ? 'медь' : '';
    const ins = v.insul === 'xlpe' ? 'XLPE' : v.insul === 'pvc' ? 'ПВХ' : (v.insul === 'custom' ? `${fmt(num(v.condT) || 20, 0)} °C` : '');
    const S = num(v.S);
    const L = num(v.L);
    const In = num(v.In);
    const Iload = num(v.Ib) !== null ? num(v.Ib) : (num(v.I) !== null ? num(v.I) : In);
    const cableText = `Кабель: ${S !== null ? fmt(S, 2) + ' мм²' : 'сечение по расчёту'}${L !== null ? ' · ' + fmt(L, 1) + ' м' : ''}${mat ? ' · ' + mat : ''}${ins ? ' · ' + ins : ''}`;
    const cableLines = wrapText(cableText, 150, 10);
    const voltage = phaseLabel(v);
    const sourceSub = ph === 3 ? '3~' : ph === 0 ? '=' : '~';
    const peY = 236;
    const mainY = 118;
    let b = `<title>${esc(cableText)}</title>`;
    // Source symbol and labels are left of the PE riser so the wire does not cross them.
    b += `<circle cx="70" cy="${mainY}" r="22" class="schematic-block"/>` +
      text(70, mainY - 3, sourceSub, {size: ph === 3 ? 15 : 20, weight: 700}) +
      text(70, 158, 'Источник', {size: 12.5}) +
      text(70, 173, voltage, {size: 11.5, fill: TONES.muted});
    b += wire(92, mainY, 170, mainY);
    b += device(170, 94, 116, 48, 'QF', breakerSub(toolId, v));
    b += wire(286, mainY, 548, mainY);
    b += `<line x1="286" y1="${mainY}" x2="548" y2="${mainY}" class="schematic-wire schematic-cable"/>` +
      `<line x1="300" y1="${mainY - 8}" x2="300" y2="${mainY + 8}" class="schematic-wire"/>` +
      `<line x1="534" y1="${mainY - 8}" x2="534" y2="${mainY + 8}" class="schematic-wire"/>` +
      linesText(417, 94, cableLines, {size: 12, weight: 600, cls: 'schematic-label'});
    // Load block with its electrical data inside the frame.
    b += `<rect class="schematic-block" x="548" y="86" width="150" height="66" rx="8"/>` +
      text(623, 108, 'Нагрузка', {size: 14, weight: 700}) +
      text(623, 125, Iload !== null ? `I = ${fmt(Iload, 1)} А` : 'приёмник', {size: 11.5, fill: TONES.muted});
    if (v.cos !== undefined && Number(v.ph) !== 0) b += text(623, 141, `cosφ = ${fmt(num(v.cos), 2)}`, {size: 11, fill: TONES.muted});
    // PE bus is routed left of the source caption, then below all apparatus.
    b += wire(48, mainY, 36, mainY) + wire(36, mainY, 36, peY) +
      wire(36, peY, 623, peY) + wire(623, 152, 623, peY) + dot(623, peY) +
      groundSymbol(36, peY) + text(18, peY - 5, 'PE', {size: 11.5, weight: 600, anchor: 'start', fill: TONES.muted});
    // Fault loop passes below the apparatus instead of through QF.
    b += `<path d="M500 ${mainY} V190 H112 V${peY}" class="schematic-wire schematic-fault"/>` +
      `<path d="M495 129 h10 M495 129 l10 10 M505 129 l-10 10" class="schematic-wire schematic-fault"/>` +
      text(306, 181, 'петля «фаза–PE» / Zs', {size: 11.5, weight: 600, fill: TONES.bad, cls: 'schematic-label'});
    b += text(380, 298, 'L — фазный проводник; N — рабочий нуль; PE — защитный проводник', {size: 11.5, fill: TONES.muted});
    return figure('Схема кабельной линии и защиты', 'Принципиальная схема: источник, защитный аппарат QF, кабельная линия, нагрузка и петля фаза–PE',
      b,
      'Принципиальная схема для проверки согласования защиты и кабеля; основа — общие положения ПУЭ 1.7 / IEC 60364-4-41 о защите автоматическим отключением. Не заменяет проектную однолинейную схему и расчёт петли КЗ.',
      760, 320);
  }
  function starterCurrent(v){
    if (v.mode === 'current') return num(v.I);
    const P = num(v.P), U = num(v.U), cos = num(v.cos), eta = num(v.eta), ph = Number(v.ph);
    if (!(P > 0 && U > 0 && cos > 0 && cos <= 1 && eta > 0 && eta <= 1)) return null;
    return P * 1000 / ((ph === 3 ? Math.sqrt(3) : 1) * U * cos * eta);
  }
  function motorStarterSvg(v){
    const ph = Number(v.ph) === 1 ? 1 : 3;
    const xs = ph === 3 ? [250, 330, 410] : [285, 395];
    const x0 = xs[0] - 34, x1 = xs[xs.length - 1] + 34, w = x1 - x0, cx = (x0 + x1) / 2;
    const I = starterCurrent(v);
    const relay = I === null ? null : (v.relayConn === 'delta' ? I / Math.sqrt(3) : I);
    const control = {'24dc': '24 В DC', '12dc': '12 В DC', '48dc': '48 В DC', '24ac': '24 В AC', '110ac': '110 В AC', '230ac': '230 В AC', '400ac': '400 В AC'}[String(v.control || '24dc')] || String(v.control || '');
    let b = '';
    b += wire(82, 64, 678, 64) + text(678, 50, `Главная цепь · ${phaseLabel(v)}`, {size: 12.5, anchor: 'end', fill: TONES.muted});
    const motorY = 306, motorR = 34;
    xs.forEach((x, i) => {
      b += text(x, 47, ph === 3 ? ['L1', 'L2', 'L3'][i] : ['L', 'N'][i], {size: 12.5, weight: 700});
      b += wire(x, 64, x, 88) + wire(x, 132, x, 158) + wire(x, 202, x, 222);
      if (x === cx) {
        b += wire(x, 266, x, motorY - motorR);
      } else {
        const attachX = cx + Math.sign(x - cx) * motorR;
        b += wire(x, 266, x, 276) + wire(x, 276, attachX, motorY);
      }
    });
    b += device(x0, 88, w, 44, 'QF', 'защитный аппарат');
    b += device(x0, 158, w, 44, 'KM', I !== null ? `I ≈ ${fmt(I, 1)} А` : 'контактор', 'accent');
    b += device(x0, 222, w, 44, 'F', relay !== null ? `уставка ≈ ${fmt(relay, 1)} А` : 'тепловое реле');
    b += motorCircle(cx, motorY, motorR, 'M', ph === 3 ? '3~' : '1~');
    const P = num(v.P);
    const labels = [];
    if (P !== null && v.mode !== 'current') labels.push(`P = ${fmt(P, 2)} кВт`);
    if (I !== null) labels.push(`I ≈ ${fmt(I, 1)} А`);
    if (num(v.U) !== null) labels.push(`U = ${fmt(num(v.U), 0)} В`);
    const labelX = Math.max.apply(null, xs) + 18;
    labels.forEach((line, i) => { b += text(labelX, 282 + i * 18, line, {size: 12, anchor: 'start'}); });
    b += `<rect class="schematic-block" x="80" y="292" width="150" height="38" rx="8"/>` +
      text(155, 305, 'Катушка KM', {size: 11, fill: TONES.muted}) +
      text(155, 323, control || '—', {size: 12.5, weight: 600});
    if (v.relayConn === 'delta') b += text(155, 352, 'реле внутри Δ: I/√3', {size: 11.5, fill: TONES.warn});
    return figure('Схема главной цепи пускателя', 'Принципиальная схема пускателя: защитный аппарат QF, контактор KM, тепловое реле F и электродвигатель M',
      b,
      `Главная цепь двигателя: QF → KM → тепловое реле F → M. Цепь управления и блокировки не показаны. Категория ${v.cat || '—'}, пусков ${fmt(num(v.starts), 0)}/ч${v.reverse ? ', предусмотрен реверс' : ''}. Проверяйте совместимость аппаратов по каталогу изготовителя.`,
      760, 360);
  }
  function reversingSvg(v){
    const I = num(v.I), U = num(v.U);
    const interlock = v.interlock !== false, protection = v.protection !== false;
    let b = '';
    b += text(380, 34, `Реверсивный пускатель · 3~ ${fmt(U, 0)} В`, {size: 14.5, weight: 700});
    b += text(380, 52, `I = ${fmt(I, 1)} А · ${v.cat || 'AC-3'}`, {size: 12, fill: TONES.muted});
    b += wire(380, 64, 380, 86);
    b += device(310, 86, 140, 44, 'QF', 'защитный аппарат');
    b += wire(380, 130, 380, 148) + wire(216, 148, 544, 148);
    b += wire(216, 148, 216, 162) + wire(544, 148, 544, 162);
    b += device(140, 162, 152, 46, 'KM1', `«Вперёд» · ${fmt(I, 1)} А`, 'accent');
    b += device(468, 162, 152, 46, 'KM2', `«Реверс» · ${fmt(I, 1)} А`, 'accent');
    b += wire(216, 208, 216, 230) + wire(544, 208, 544, 230) + wire(216, 230, 544, 230) + dot(380, 230);
    b += wire(380, 230, 380, 246);
    b += device(310, 246, 140, 44, 'F', protection ? 'тепловое реле' : 'защита не задана', protection ? '' : 'warn');
    b += wire(380, 290, 380, 300) + motorCircle(380, 332, 32, 'M', '3~');
    b += `<path d="M294 184 H466" class="schematic-wire schematic-dashed schematic-fault"/>` +
      text(380, 176, interlock ? 'механическая +' : 'блокировка', {size: 11, weight: 600, fill: interlock ? TONES.ok : TONES.bad}) +
      text(380, 198, interlock ? 'электрическая блокировка' : 'НЕ предусмотрена', {size: 11, weight: 600, fill: interlock ? TONES.ok : TONES.bad});
    b += text(620, 300, `L1/L2/L3 ↔ L1/L3/L2`, {size: 12, fill: TONES.muted}) +
      text(620, 316, 'реверс переключением двух фаз', {size: 11.5, fill: TONES.muted});
    return figure('Схема реверсивного пускателя', 'Принципиальная схема реверсивного пускателя с двумя контакторами KM1 и KM2, блокировкой, тепловым реле F и двигателем M',
      b,
      'Реверс выполняется переключением двух фаз контакторами KM1/KM2. Между контакторами обязательны механическая и электрическая блокировки, исключающие одновременное включение. Схема принципиальная; цепь управления, кнопки и блок-контакты не показаны.',
      760, 390);
  }
  function windingStar(cx, top){
    const xs = [cx - 60, cx, cx + 60], height = 38, starY = top + 70;
    let out = '';
    xs.forEach((x, i) => {
      out += text(x, top - 10, ['U1', 'V1', 'W1'][i], {size: 11.5, weight: 600});
      out += `<rect class="schematic-block" x="${x - 13}" y="${top}" width="26" height="${height}" rx="5"/>`;
      out += text(x, top + 24, ['U', 'V', 'W'][i], {size: 13, weight: 700});
      out += wire(x, top + height, x, starY) + `<path d="M${x} ${starY} L${cx} ${starY}" class="schematic-wire"/>`;
    });
    out += dot(cx, starY);
    out += text(cx, starY + 17, 'общая точка Y', {size: 11, fill: TONES.muted});
    return out;
  }
  function windingDelta(cx, cy){
    const p1 = [cx - 60, cy + 30], p2 = [cx + 60, cy + 30], p3 = [cx, cy - 44];
    let out = '';
    const side = (a, b, label, offset) => {
      const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
      const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len * offset, ny = dx / len * offset;
      const ang = Math.atan2(dy, dx) * 180 / Math.PI;
      return `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" class="schematic-wire"/>` +
        `<rect class="schematic-block" x="${mx - 18}" y="${my - 10}" width="36" height="20" rx="4" transform="rotate(${ang} ${mx} ${my})"/>` +
        text(mx + nx, my + ny + 3.5, label, {size: 12.5, weight: 700, cls: 'schematic-label'});
    };
    out += side(p1, p2, 'U', 20) + side(p2, p3, 'V', 20) + side(p3, p1, 'W', 20);
    out += dot(p1[0], p1[1]) + dot(p2[0], p2[1]) + dot(p3[0], p3[1]);
    out += text(p1[0] - 10, p1[1] + 16, 'U1/W2', {size: 10.5, fill: TONES.muted}) +
      text(p2[0] + 10, p2[1] + 16, 'V1/U2', {size: 10.5, fill: TONES.muted}) +
      text(p3[0], p3[1] - 12, 'W1/V2', {size: 10.5, fill: TONES.muted});
    return out;
  }
  function starDeltaSvg(v){
    const I = num(v.I), Uline = num(v.Uline), Udelta = num(v.Udelta), timer = num(v.timer), kp = num(v.kp);
    const W = 760, H = 700;
    const cx = 190;
    const Y = [cx - 60, cx, cx + 60];
    const x0 = cx - 114, x1 = cx + 114, w = x1 - x0;
    const rx = 404, rw = 300, rcx = rx + rw / 2;
    let b = '';
    b += text(W / 2, 28, `Пуск «звезда–треугольник» · 3~ ${fmt(Uline, 0)} В`, {size: 14.5, weight: 700});
    b += text(W / 2, 45, `обмотка Δ: ${fmt(Udelta, 0)} В · I = ${fmt(I, 1)} А · Iп/In = ${fmt(kp, 1)}`, {size: 12, fill: TONES.muted});
    // Upper bus extends beyond the QF/KM1/F blocks on both sides of L2.
    b += wire(cx - 142, 64, cx + 142, 64);
    Y.forEach((x, i) => { b += text(x, 57, ['L1', 'L2', 'L3'][i], {size: 12, weight: 700}); b += wire(x, 64, x, 82); });
    b += device(x0, 82, w, 40, 'QF', 'защита');
    Y.forEach(x => { b += wire(x, 122, x, 140); });
    b += device(x0, 140, w, 40, 'KM1', 'линейный', 'accent');
    Y.forEach(x => { b += wire(x, 180, x, 198); });
    b += device(x0, 198, w, 40, 'F', 'перегрузка');
    const motorY = 284, motorR = 32;
    Y.forEach(x => {
      if (x === cx) {
        b += wire(x, 238, x, motorY - motorR);
      } else {
        const attachX = cx + Math.sign(x - cx) * motorR;
        b += wire(x, 238, x, 252) + wire(x, 252, attachX, motorY);
      }
    });
    b += `<circle cx="${cx}" cy="${motorY}" r="${motorR}" class="schematic-block"/>` +
      text(cx, motorY - 5, 'M', {size: 19, weight: 700}) + text(cx, motorY + 18, '3~', {size: 12});
    b += text(cx - 80, 282, `tY = ${fmt(timer, 1)} с`, {size: 12, anchor: 'end'}) +
      text(cx - 80, 298, `Uсети=${fmt(Uline, 0)} В`, {size: 11.5, anchor: 'end', fill: TONES.muted});
    // Right side panels are separated from the power circuit and centered on their own axis.
    b += `<rect class="schematic-block" x="${rx}" y="72" width="${rw}" height="150" rx="10"/>` +
      text(rcx, 92, `Пуск: звезда (KM2) · ${fmt(timer, 1)} с`, {size: 13, weight: 700}) +
      windingStar(rcx, 122);
    b += `<rect class="schematic-block" x="${rx}" y="232" width="${rw}" height="160" rx="10"/>` +
      text(rcx, 252, 'Работа: треугольник (KM3)', {size: 13, weight: 700}) +
      windingDelta(rcx, 330);
    b += text(cx, 350, `пусковой ток линии Y ≈ ${fmt(I * kp / 3, 1)} А; прямой пуск ≈ ${fmt(I * kp, 1)} А`, {size: 11.5, fill: TONES.muted});
    // Terminal box connection diagrams below the main circuit.
    b += text(W / 2, 438, 'Клеммная коробка: положение перемычек', {size: 13, weight: 700});
    const panels = [
      {x: 32, title: 'Звезда (Y)', formula: 'Uф = Uл / √3', note: 'Перемычка: W2–U2–V2', star: true},
      {x: 392, title: 'Треугольник (Δ)', formula: 'Uф = Uл', note: 'Перемычки: W2–U1 · U2–V1 · V2–W1', star: false}
    ];
    panels.forEach(panel => {
      const px = panel.x, pw = 336, pcx = px + pw / 2, py = 452, ph = 230;
      const bx = pcx - 100, by = 512, bw = 200, bh = 68;
      const topY = 530, bottomY = 562;
      const cols = [pcx - 60, pcx, pcx + 60];
      b += `<rect class="schematic-block" x="${px}" y="${py}" width="${pw}" height="${ph}" rx="10"/>` +
        text(pcx, py + 22, panel.title, {size: 14, weight: 700}) +
        text(pcx, py + 39, panel.formula, {size: 11.5, fill: TONES.muted});
      // Terminal block and jumpers.
      b += `<rect class="schematic-block" x="${bx}" y="${by}" width="${bw}" height="${bh}" rx="8"/>`;
      if (panel.star) {
        b += `<rect x="${pcx - 68}" y="${topY - 4}" width="136" height="8" rx="4" fill="none" stroke="${TONES.accent}" stroke-width="4"/>`;
      } else {
        cols.forEach(x => {
          b += `<rect x="${x - 4}" y="${topY - 4}" width="8" height="${bottomY - topY + 8}" rx="4" fill="none" stroke="${TONES.accent}" stroke-width="4"/>`;
        });
      }
      ['W2', 'U2', 'V2'].forEach((label, i) => {
        b += text(cols[i], by - 5, label, {size: 11.5, weight: 600}) +
          `<circle cx="${cols[i]}" cy="${topY}" r="6.5" class="schematic-block"/>` + dot(cols[i], topY, 1.8);
      });
      ['U1', 'V1', 'W1'].forEach((label, i) => {
        const x = cols[i];
        b += `<circle cx="${x}" cy="${bottomY}" r="6.5" class="schematic-block"/>` + dot(x, bottomY, 1.8) +
          wire(x, bottomY + 6, x, 632) +
          `<path d="M${x} 634 l-4 -8 h8 Z" fill="currentColor"/>` +
          text(x, 600, label, {size: 11.5, weight: 600, cls: 'schematic-label'}) +
          text(x, 648, ['L1', 'L2', 'L3'][i], {size: 11.5, weight: 700});
      });
      b += text(pcx, py + 211, panel.note, {size: 11.5, fill: TONES.muted});
    });
    return figure('Схема пуска «звезда–треугольник»', 'Принципиальная схема пуска двигателя звезда–треугольник: QF, KM1, тепловое реле F, двигатель M, контакторы KM2 и KM3, соединения Y и Δ, а также клеммная коробка для звезды и треугольника',
      b,
      'При пуске обмотки соединены звездой (KM2), после разгона — треугольником (KM3). Переход должен быть заблокирован от одновременного включения KM2/KM3. Проверьте 6 выводов, напряжение обмотки при Δ, пусковой момент и настройку таймера по паспорту двигателя. В клеммной коробке для звезды объединяют W2–U2–V2, для треугольника ставят перемычки W2–U1, U2–V1, V2–W1; питание подают на U1, V1, W1.',
      W, H);
  }

  function rcdSvg(toolId, v){
    const U = num(v.U);
    const voltage = U !== null ? `1~ ${fmt(U, 0)} В` : '1~ 230 В';
    const curType = {'ac': 'AC — синусоидальный', 'pulsating': 'A — пульсирующий DC', 'smooth': 'B — сглаженный DC'}[String(v.currentType || '')] || '';
    const purpose = {'people': 'защита людей', 'fire': 'защита от возгорания', 'equipment': 'защита оборудования'}[String(v.purpose || '')] || '';
    const Id = num(v.Id);
    let typeLine = '';
    if (toolId === 'rcd_type_select') typeLine = [curType, purpose].filter(Boolean).join(' · ') || 'тип по форме тока';
    else if (Id !== null) typeLine = `IΔn = ${fmt(Id, 0)} мА`;
    const title = toolId === 'uzotest' ? 'Схема проверки УЗО контрольным резистором' : 'Схема включения УЗО';
    let b = '';
    b += `<circle cx="68" cy="118" r="21" class="schematic-block"/>` + text(68, 115, '~', {size: 20, weight: 700}) +
      text(68, 154, 'Источник', {size: 12.5}) + text(68, 173, voltage, {size: 11.5, fill: TONES.muted});
    // RCD enclosure and conductors through the toroidal current transformer.
    b += `<rect class="schematic-block" x="210" y="48" width="230" height="164" rx="10"/>` +
      text(325, 72, 'УЗО', {size: 14.5, weight: 700}) + text(325, 87, typeLine, {size: 11.5, fill: TONES.muted});
    b += wire(89, 118, 210, 118) + wire(440, 118, 545, 118) +
      wire(89, 166, 210, 166) + wire(440, 166, 545, 166) +
      wire(210, 118, 440, 118) + wire(210, 166, 440, 166);
    b += `<ellipse cx="302" cy="148" rx="28" ry="42" class="schematic-wire" stroke-width="2.4"/>` +
      text(302, 152, 'IΔ', {size: 12, weight: 700, fill: TONES.muted});
    // Test button and resistor from load-side L to PE, bypassing the toroid.
    b += `<circle cx="414" cy="134" r="9" class="schematic-block"/>` + text(414, 138, 'T', {size: 12, weight: 700}) +
      `<path d="M414 143 V166 H428 V166" class="schematic-wire schematic-dashed schematic-fault"/>` +
      `<rect class="schematic-block" x="422" y="166" width="12" height="26" rx="2"/>` +
      `<path d="M414 192 V250 H360" class="schematic-wire schematic-dashed schematic-fault"/>` +
      text(470, 185, 'Rт', {size: 11.5, weight: 600, fill: TONES.bad}) +
      text(505, 203, 'цепь «Тест»', {size: 11, fill: TONES.bad});
    // Load and PE conductor bypassing the RCD.
    b += `<rect class="schematic-block" x="545" y="92" width="140" height="94" rx="8"/>` +
      text(615, 121, 'Нагрузка', {size: 14, weight: 700}) +
      text(615, 139, 'приёмник', {size: 11.5, fill: TONES.muted});
    b += wire(47, 118, 36, 118) + wire(36, 118, 36, 250) + wire(36, 250, 642, 250) + wire(615, 186, 615, 250) + dot(615, 250) + groundSymbol(36, 250) +
      text(18, 243, 'PE', {size: 11.5, weight: 600, anchor: 'start', fill: TONES.muted});
    b += `<path d="M615 186 V250" class="schematic-wire schematic-dashed schematic-fault"/>` +
      text(680, 224, 'Iут → PE', {size: 11.5, weight: 600, fill: TONES.bad}) +
      text(380, 286, 'L и N проходят через сердечник УЗО; PE — мимо сердечника', {size: 12, fill: TONES.muted});
    return figure(title, 'Принципиальная схема включения УЗО: фазный и нейтральный проводники проходят через дифференциальный трансформатор тока, PE подключён к корпусу нагрузки мимо сердечника',
      b,
      'Схема включения УЗО: L и N проходят через дифференциальный трансформатор тока, PE — мимо. Цепь кнопки «Тест» создаёт контролируемую утечку через Rт. Основа: общие требования ПУЭ 1.7 и IEC 60364-4-41 к автоматическому отключению; устройство и уставка — по IEC 61008/61009 и паспорту.',
      760, 310);
  }
  function varistor(x, y1, y2, label, tone){
    const mid = (y1 + y2) / 2;
    const c = tone ? TONES[tone] : 'currentColor';
    const top = y1 < y2 ? y1 : y2, bottom = y1 < y2 ? y2 : y1;
    let out = wire(x, top, x, mid - 14) + wire(x, mid + 14, x, bottom);
    out += `<rect class="schematic-block" x="${x - 9}" y="${mid - 14}" width="18" height="28" rx="3" style="stroke:${c}"/>`;
    out += `<path d="M${x - 7} ${mid + 8} L${x + 7} ${mid - 8}" stroke="${c}" stroke-width="1.6" fill="none"/>`;
    if (label) out += text(x + 16, mid + 3, label, {size: 10.5, anchor: 'start', fill: c});
    return out;
  }
  function sparkGap(x, y1, y2, label){
    const mid = (y1 + y2) / 2;
    return wire(x, y1, x, mid - 8) + wire(x, mid + 8, x, y2) +
      `<path d="M${x - 6} ${mid - 9} L${x + 6} ${mid - 2} L${x - 6} ${mid + 2} L${x + 6} ${mid + 9}" stroke="${TONES.warn}" stroke-width="1.6" fill="none"/>` +
      (label ? text(x + 16, mid + 3, label, {size: 10.5, anchor: 'start', fill: TONES.warn}) : '');
  }
  function spdSignalSvg(v){
    const title = 'Схема включения сигнального УЗИП';
    const lpz = String(v.sigLpz || '1/2'), cat = String(v.sigCat || 'C2');
    let b = '';
    b += text(380, 30, `Сигнальная линия · граница LPZ ${lpz} · категория ${cat}`, {size: 14, weight: 700});
    b += text(80, 104, 'Линия IN', {size: 12, anchor: 'start', fill: TONES.muted}) +
      text(680, 104, 'Линия OUT', {size: 12, anchor: 'end', fill: TONES.muted});
    b += wire(80, 124, 286, 124) + wire(474, 124, 680, 124) +
      wire(80, 166, 286, 166) + wire(474, 166, 680, 166);
    b += text(60, 128, 'A / +', {size: 11.5, weight: 600}) + text(60, 170, 'B / −', {size: 11.5, weight: 600});
    b += `<rect class="schematic-block" x="286" y="92" width="188" height="132" rx="10"/>` +
      text(380, 114, 'УЗИП', {size: 14.5, weight: 700}) +
      text(380, 130, `Uc = ${fmt(num(v.sigUc), 0)} В`, {size: 11, fill: TONES.muted});
    b += varistor(330, 124, 214, '') + varistor(430, 166, 214, '');
    b += text(346, 184, `Up CM ${fmt(num(v.sigUpCM), 0)} В`, {size: 10.5, anchor: 'start', fill: TONES.muted}) +
      text(446, 184, `Up DM ${fmt(num(v.sigUpDM), 0)} В`, {size: 10.5, anchor: 'start', fill: TONES.muted});
    b += wire(80, 214, 680, 214) + text(60, 218, 'Экран / PE', {size: 11.5, weight: 600}) + groundSymbol(380, 214);
    b += text(380, 280, 'Защищаемое оборудование (ОИТ) подключается справа; УЗИП устанавливается на границе зон LPZ', {size: 11.5, fill: TONES.muted});
    return figure(title, 'Принципиальная схема включения сигнального УЗИП между линией связи и защитным проводником на границе LPZ',
      b,
      'Сигнальное УЗИП включается параллельно линии между проводниками A/B и экраном/PE. Проверяются Uc, Up синфазный и дифференциальный относительно импульсной стойкости ОИТ и категория испытаний по ГОСТ IEC 61643-21. Схема принципиальная; конкретная распиновка — по паспорту УЗИП.',
      760, 310);
  }
  function spdSvg(toolId, v){
    if (v.kind === 'signal') return spdSignalSvg(v);
    const phases = String(v.phases || '1P') === '3P' ? ['L1', 'L2', 'L3'] : ['L'];
    const ys = phases.length === 3 ? [86, 122, 158] : [102];
    const nY = phases.length === 3 ? 198 : 166, peY = phases.length === 3 ? 276 : 246;
    const ct = String(v.ct || 'CT1') === 'CT2' ? 'CT2' : 'CT1';
    const system = String(v.system || 'TN-S');
    const U = num(v.U);
    const Uc = num(v.Uc), Up = num(v.Up), Uw = num(v.Uw);
    const In = num(v.In), Iimp = num(v.Iimp), type = String(v.type || '');
    const backup = v.backup === true;
    const title = 'Схема подключения УЗИП';
    const W = 760, H = 360;
    let b = '';
    b += text(W / 2, 28, `Силовая линия · ${system} · ${phases.length === 3 ? '3P' : '1P'}${U !== null ? ' · ' + fmt(U, 0) + ' В' : ''}`, {size: 14, weight: 700});
    b += text(80, 58, 'Сеть', {size: 12, anchor: 'start', fill: TONES.muted});
    // Source lines and backup protection.
    phases.forEach((label, i) => {
      const y = ys[i];
      b += text(58, y + 4, label, {size: 11.5, weight: 700}) +
        wire(76, y, 158, y) + wire(224, y, 650, y);
    });
    const qfTop = ys[0] - 20, qfBottom = ys[ys.length - 1] + 20;
    b += `<rect class="schematic-block" x="158" y="${qfTop}" width="66" height="${qfBottom - qfTop}" rx="8"/>` +
      text(191, (qfTop + qfBottom) / 2 - 2, 'QF/FU', {size: 12.5, weight: 700}) +
      text(191, (qfTop + qfBottom) / 2 + 13, backup ? 'резерв' : 'проверить', {size: 10, fill: backup ? TONES.ok : TONES.warn});
    b += text(58, nY + 4, 'N', {size: 11.5, weight: 700}) + wire(76, nY, 650, nY);
    b += text(58, peY + 4, 'PE', {size: 11.5, weight: 700}) + wire(76, peY, 650, peY);
    // SPD block. The header sits above the tap dots so Uc/Up never overlaps them.
    const spdLeft = 336, spdRight = 504;
    const spdTop = ys[0] - 42;
    b += `<rect class="schematic-block" x="${spdLeft}" y="${spdTop}" width="${spdRight - spdLeft}" height="${peY - ys[0] + 62}" rx="10"/>` +
      text((spdLeft + spdRight) / 2, spdTop + 18, `УЗИП${type ? ' тип ' + type : ''}`, {size: 14, weight: 700}) +
      text((spdLeft + spdRight) / 2, spdTop + 33, `Uc ${fmt(Uc, 0)} В · Up ${fmt(Up, 2)} кВ`, {size: 11, fill: TONES.muted}) +
      text((spdLeft + spdRight) / 2, peY - 16, `${ct} · ${ct === 'CT2' ? '3+1 (N-PE)' : 'соединение 1'}`, {size: 11, fill: TONES.muted});
    // Tap and varistors.
    if (ct === 'CT2') {
      phases.forEach((_, i) => {
        const x = 378 + i * 42;
        b += dot(x, ys[i]) + varistor(x, ys[i], nY, '', 'warn');
      });
      b += dot(462, nY) + sparkGap(462, nY, peY, 'N-PE');
    } else if (String(v.mode || '') === 'L-PE' || String(v.mode || '') === 'N-PE') {
      if (String(v.mode || '') === 'N-PE') b += dot(430, nY) + varistor(430, nY, peY, '', 'warn');
      else phases.forEach((_, i) => { const x = 378 + i * 42; b += dot(x, ys[i]) + varistor(x, ys[i], peY, '', 'warn'); });
    } else {
      phases.forEach((_, i) => {
        const x = 378 + i * 42;
        b += dot(x, ys[i]) + varistor(x, ys[i], nY, '', 'warn');
      });
      if (system !== 'TN-C') b += dot(462, nY) + varistor(462, nY, peY, '', 'warn');
    }
    b += groundSymbol(460, peY) + text(430, peY + 40, 'PE', {size: 11.5, fill: TONES.muted});
    // Protected equipment.
    b += `<rect class="schematic-block" x="566" y="${ys[0] - 26}" width="132" height="${Math.max(120, peY - ys[0] + 26)}" rx="8"/>` +
      text(632, ys[0] - 4, 'Оборудование', {size: 14, weight: 700}) +
      text(632, ys[0] + 14, `Uw = ${fmt(Uw, 2)} кВ`, {size: 11.5, fill: TONES.muted}) +
      text(632, ys[0] + 31, `In = ${fmt(In, 1)} кА`, {size: 11.5, fill: TONES.muted});
    if (Iimp !== null && String(v.type) === '1') b += text(632, ys[0] + 48, `Iimp = ${fmt(Iimp, 1)} кА`, {size: 11.5, fill: TONES.muted});
    b += text(380, H - 16, 'УЗИП подключается параллельно линии; резервная защита QF/FU — перед УЗИП; выводы к PE — минимальной длины', {size: 11.5, fill: TONES.muted});
    return figure(title, 'Принципиальная схема подключения силового УЗИП по системе TN/TT/IT с резервной защитой, защитным проводником PE и защищаемым оборудованием',
      b,
      'Схема подключения УЗИП: типы соединения CT1/CT2 (3+1), резервная защита QF/FU, соединение с PE и защищаемым оборудованием. Основа: ГОСТ IEC 61643-12-2022 / IEC 61643-12 и ГОСТ Р МЭК 62305-4-2016 (координация Up/Uw). Конкретная схема выводов — по паспорту УЗИП.',
      W, H);
  }
  function windingIcon(kind, cx, cy, neutral){
    const k = String(kind || 'Y').toUpperCase() === 'D' ? 'D' : 'Y';
    let out = '';
    if (k === 'Y') {
      out += dot(cx, cy + 16) + wire(cx, cy + 16, cx - 22, cy - 18) + wire(cx, cy + 16, cx + 22, cy - 18) + wire(cx, cy + 16, cx, cy + 28);
      out += `<rect class="schematic-block" x="${cx - 28}" y="${cy - 28}" width="12" height="20" rx="3"/><rect class="schematic-block" x="${cx + 16}" y="${cy - 28}" width="12" height="20" rx="3"/><rect class="schematic-block" x="${cx - 6}" y="${cy + 22}" width="12" height="20" rx="3"/>`;
      if (neutral) out += wire(cx, cy + 42, cx, cy + 56) + text(cx + 8, cy + 56, 'n', {size: 11.5, anchor: 'start', weight: 700});
    } else {
      out += `<path d="M${cx} ${cy - 30} L${cx - 30} ${cy + 24} L${cx + 30} ${cy + 24} Z" class="schematic-wire"/>`;
      out += dot(cx, cy - 30) + dot(cx - 30, cy + 24) + dot(cx + 30, cy + 24);
      out += `<rect class="schematic-block" x="${cx - 33}" y="${cy - 20}" width="12" height="20" rx="3" transform="rotate(-60 ${cx - 27} ${cy - 10})"/><rect class="schematic-block" x="${cx + 21}" y="${cy - 20}" width="12" height="20" rx="3" transform="rotate(60 ${cx + 27} ${cy - 10})"/><rect class="schematic-block" x="${cx - 6}" y="${cy + 26}" width="12" height="20" rx="3"/>`;
    }
    return out;
  }
  function transformerCard(x, y, w, h, label, group, v1, v2, s, uk, suffix){
    const m = String(group || 'Dyn11').match(/^([YyDd])([YyDd])([nN]?)(\d+)$/);
    const hv = m ? m[1] : 'Y', lv = m ? m[2] : 'y', neutral = !!(m && m[3]), clock = m ? Number(m[4]) : 0;
    let b = '';
    b += `<rect class="schematic-block" x="${x}" y="${y}" width="${w}" height="${h}" rx="10"/>`;
    b += text(x + w / 2, y + 24, `${label} · ${group || '—'}`, {size: 14.5, weight: 700});
    const sub = [s !== null ? `${fmt(s, 0)} кВА` : '', v1 !== null && v2 !== null ? `${fmt(v1 / 1000, 2)}/${fmt(v2 / 1000, 2)} кВ` : '', uk !== null ? `uк ${fmt(uk, 1)} %` : ''].filter(Boolean).join(' · ');
    b += text(x + w / 2, y + 42, sub, {size: 11, fill: TONES.muted});
    b += text(x + 72, y + 74, 'ВН', {size: 11.5, fill: TONES.muted}) + windingIcon(hv, x + 72, y + 122, false);
    b += text(x + 160, y + 74, 'НН', {size: 11.5, fill: TONES.muted}) + windingIcon(lv, x + 160, y + 122, neutral);
    // Core lines (between the LV winding and the clock circle).
    b += wire(x + 204, y + 76, x + 204, y + 154) + wire(x + 212, y + 76, x + 212, y + 154);
    // Clock notation.
    const cx = x + w - 72, cy = y + 122, r = 38;
    b += `<circle cx="${cx}" cy="${cy}" r="${r}" class="schematic-block"/>`;
    b += text(cx, cy - r + 13, '12', {size: 10, fill: TONES.muted}) + text(cx + r - 9, cy + 3, '3', {size: 10, fill: TONES.muted}) +
      text(cx, cy + r - 6, '6', {size: 10, fill: TONES.muted}) + text(cx - r + 9, cy + 3, '9', {size: 10, fill: TONES.muted});
    const ang = clock * Math.PI / 6;
    const lx = cx + Math.sin(ang) * (r - 10), ly = cy - Math.cos(ang) * (r - 10);
    b += `<line x1="${cx}" y1="${cy}" x2="${cx}" y2="${cy - r + 10}" stroke="${TONES.accent}" stroke-width="2.2"/>` +
      `<line x1="${cx}" y1="${cy}" x2="${lx}" y2="${ly}" stroke="${TONES.warn}" stroke-width="2.2"/>` +
      dot(cx, cy, 2.4) + dot(lx, ly, 3);
    b += text(cx, y + h - 18, `час ${clock}`, {size: 11.5, weight: 600});
    b += text(x + 16, y + h - 18, `${String(hv).toUpperCase()}${String(lv).toLowerCase()}${neutral ? 'n' : ''}${clock}${suffix || ''}`, {size: 12, anchor: 'start', weight: 600});
    return b;
  }
  function transformerParallelSvg(v){
    const g1 = String(v.g1 || 'Dyn11'), g2 = String(v.g2 || 'Dyn11');
    const U1 = num(v.U1), U2 = num(v.U2), V1 = num(v.V1), V2 = num(v.V2), S1 = num(v.S1), S2 = num(v.S2), uk1 = num(v.uk1), uk2 = num(v.uk2);
    const same = g1 === g2;
    const k1 = U1 && V1 ? U1 / V1 : null, k2 = U2 && V2 ? U2 / V2 : null;
    const ratio = k1 && k2 ? Math.abs(k1 / k2 - 1) * 100 : null;
    let b = '';
    b += text(380, 28, 'Параллельная работа трансформаторов', {size: 13.5, weight: 700});
    b += text(380, 48, `T1: ${g1} · T2: ${g2}${ratio !== null ? ` · расхождение Kтр ≈ ${fmt(ratio, 2)} %` : ''}`, {size: 12, fill: same ? TONES.ok : TONES.bad});
    b += text(380, 64, same ? 'Группы соединения совпадают — проверьте фазировку, Kтр и uк' : 'Группы соединения различаются — параллельная работа без проверки не допускается', {size: 11.5, weight: 600, fill: same ? TONES.ok : TONES.bad});
    b += transformerCard(28, 82, 340, 190, 'T1', g1, U1, V1, S1, uk1, '');
    b += transformerCard(392, 82, 340, 190, 'T2', g2, U2, V2, S2, uk2, '');
    // Bus connection schematic below cards.
    b += text(380, 304, 'Шины ВН и НН соединяются параллельно; допустимость подтверждают одинаковые группа, чередование фаз, Kтр и uк', {size: 11, fill: TONES.muted});
    b += wire(70, 330, 690, 330) + dot(198, 330) + dot(562, 330) +
      wire(198, 272, 198, 330) + wire(562, 272, 562, 330) +
      text(86, 325, 'ВН', {size: 11, fill: TONES.muted}) + text(676, 325, 'НН', {size: 11, anchor: 'end', fill: TONES.muted});
    return figure('Схема групп соединения и параллельной работы трансформаторов', 'Принципиальная схема двух трансформаторов с векторными группами соединения, обозначением часов и сравнением возможности параллельной работы',
      b,
      'Группа соединения задаёт угол сдвига векторов ВН и НН (часовая нотация 0…11). Параллельная работа требует одинаковой группы соединения, согласного чередования фаз, допустимого расхождения коэффициентов трансформации и согласования uк; проверку выполняют по ГОСТ 11677 / IEC 60076-1 и паспортам трансформаторов. Схема принципиальная; реальные выводы и перемычки — по паспорту.',
      760, 362);
  }
  function conduitFillSvg(v){
    const D = num(v.D) || 32;
    const channel = String(v.channel || 'pipe');
    const limit = num(v.limit) || 40;
    const types = [];
    for (let i = 1; i <= 3; i++) {
      const n = Math.max(0, Math.floor(num(v['n' + i]) || 0));
      const d = Math.max(0, num(v['d' + i]) || 0);
      if (n > 0 && d > 0) types.push({n, d, color: [TONES.accent, TONES.warn, TONES.ok][i - 1], label: `Тип ${i}: ${n} × Ø${fmt(d, 1)} мм`});
    }
    let area = 0;
    for (const t of types) area += t.n * Math.PI * t.d * t.d / 4;
    const pipeArea = Math.PI * D * D / 4;
    const pct = pipeArea > 0 ? area / pipeArea * 100 : 0;
    const ok = pct <= limit + 1e-9;
    const isBox = channel !== 'pipe';
    const W = 760, H = 360, cx = 210, cy = 182, R = 124;
    const maxDraw = 80;
    const circles = [];
    for (const t of types) {
      const radius = Math.max(2, R * t.d / D);
      for (let i = 0; i < t.n && circles.length < maxDraw; i++) circles.push({r: radius, color: t.color, d: t.d});
    }
    circles.sort((a, b) => b.r - a.r);
    const placed = [];
    const fits = (x, y, r) => {
      if (isBox) {
        if (Math.abs(x) + r > R || Math.abs(y) + r > R) return false;
      } else if (x * x + y * y > (R - r) * (R - r)) return false;
      for (const p of placed) if (Math.hypot(x - p.x, y - p.y) < r + p.r + 1.5) return false;
      return true;
    };
    for (const c of circles) {
      let found = null;
      const step = Math.max(4, Math.min(c.r, 10));
      outer: for (let y = -R + c.r; y <= R - c.r; y += step) {
        for (let x = -R + c.r; x <= R - c.r; x += step) {
          if (fits(x, y, c.r)) { found = {x, y, r: c.r, color: c.color, d: c.d}; break outer; }
        }
      }
      if (found) placed.push(found);
    }
    let b = '';
    b += text(210, 28, isBox ? 'Кабельный короб / канал' : 'Труба / закрытый канал', {size: 14, weight: 700});
    if (isBox) b += `<rect class="schematic-block" x="${cx - R - 8}" y="${cy - R - 8}" width="${2 * R + 16}" height="${2 * R + 16}" rx="16"/>` + `<rect class="schematic-wire" x="${cx - R}" y="${cy - R}" width="${2 * R}" height="${2 * R}" rx="8" fill="none"/>`;
    else b += `<circle cx="${cx}" cy="${cy}" r="${R + 9}" class="schematic-block"/><circle cx="${cx}" cy="${cy}" r="${R}" class="schematic-wire"/>`;
    placed.forEach(p => {
      b += `<circle cx="${cx + p.x}" cy="${cy + p.y}" r="${p.r}" fill="${p.color}" fill-opacity="0.22" stroke="${p.color}" stroke-width="1.6"/>` +
        (p.r >= 12 ? text(cx + p.x, cy + p.y + 3, fmt(p.d, 0), {size: 10.5, weight: 600, fill: p.color}) : '');
    });
    const unplaced = circles.length - placed.length;
    if (unplaced > 0) b += text(cx, cy + R + 30, `не показано ещё кабелей: ${unplaced}`, {size: 11, fill: TONES.muted});
    // Right summary panel.
    const px = 405, py = 78, pw = 320;
    b += `<rect class="schematic-block" x="${px}" y="${py}" width="${pw}" height="210" rx="10"/>`;
    b += text(px + 18, py + 29, `Заполнение: ${fmt(pct, 1)} %`, {size: 16, weight: 700, anchor: 'start', fill: ok ? TONES.ok : TONES.bad});
    b += text(px + pw - 18, py + 29, `предел ${fmt(limit, 0)} %`, {size: 12, anchor: 'end', fill: TONES.muted});
    b += text(px + 18, py + 53, `Площадь кабелей: ${fmt(area, 1)} мм²`, {size: 11.5, anchor: 'start', fill: TONES.muted}) +
      text(px + 18, py + 69, `Площадь канала: ${fmt(pipeArea, 1)} мм² · D = ${fmt(D, 1)} мм`, {size: 11.5, anchor: 'start', fill: TONES.muted});
    const barX = px + 18, barY = py + 84, barW = pw - 36, barH = 14;
    b += `<rect class="schematic-block" x="${barX}" y="${barY}" width="${barW}" height="${barH}" rx="5"/>` +
      `<rect x="${barX}" y="${barY}" width="${Math.max(0, Math.min(1, pct / 100)) * barW}" height="${barH}" rx="5" fill="${ok ? TONES.ok : TONES.bad}" fill-opacity="0.55"/>`;
    const limX = barX + Math.max(0, Math.min(1, limit / 100)) * barW;
    b += `<line x1="${limX}" y1="${barY - 4}" x2="${limX}" y2="${barY + barH + 4}" stroke="${TONES.bad}" stroke-width="1.6"/>` +
      text(limX, barY + barH + 18, `предел ${fmt(limit, 0)} %`, {size: 10, fill: TONES.bad});
    b += text(px + 18, py + 141, `Тип канала: ${channel === 'box-blind' ? 'глухой короб' : channel === 'box-open' ? 'короб с крышкой' : 'труба / закрытый канал'}`, {size: 11.5, anchor: 'start', fill: TONES.muted});
    types.forEach((t, i) => {
      b += dot(px + 24, py + 162 + i * 17, 4) + text(px + 34, py + 166 + i * 17, t.label, {size: 11, anchor: 'start'}) +
        (i === 0 ? '' : '');
    });
    b += text(px + 18, py + 198, ok ? 'Заполнение не превышает заданный предел' : 'Заполнение превышает заданный предел', {size: 11, anchor: 'start', weight: 600, fill: ok ? TONES.ok : TONES.bad});
    b += text(380, 336, 'Условное поперечное сечение: площадь кабелей / внутренняя площадь канала', {size: 11.5, fill: TONES.muted});
    return figure('Схема заполнения трубы / канала', 'Поперечное сечение трубы или канала с кабелями и индикатором заполнения относительно предела',
      b,
      'Заполнение = суммарная площадь поперечных сечений кабелей / площадь внутреннего сечения трубы или канала. Для глухих коробов и коробов с крышкой учитываются ограничения ПУЭ 2.1.61; для труб — выбранный предел и IEC. Схема условная, без учёта реальной укладки, изгибов и пучков.',
      760, 360);
  }
  function cableGlandSvg(v){
    const d = num(v.d), dmin = num(v.dmin), dmax = num(v.dmax), ip = num(v.ip), ipRated = num(v.ipRated);
    const ex = v.ex === true, exRated = v.exRated === true;
    const fit = d !== null && dmin !== null && dmax !== null && d >= dmin && d <= dmax;
    const ipOk = ip !== null && ipRated !== null && ipRated >= ip;
    const exOk = !ex || exRated;
    const tone = fit && ipOk && exOk ? TONES.ok : TONES.bad;
    let b = '';
    b += text(380, 28, 'Кабельный ввод: кабель — уплотнение — корпус', {size: 14, weight: 700});
    // Wall/enclosure.
    b += `<rect class="schematic-block" x="372" y="70" width="72" height="190" rx="6"/>` +
      `<path d="M392 78 L392 252 M404 78 V252 M416 78 V252 M428 78 V252" class="schematic-wire schematic-muted" opacity="0.35"/>` +
      text(408, 62, 'Стенка шкафа / корпус', {size: 11.5, fill: TONES.muted});
    // Cable sheath.
    b += `<rect class="schematic-block" x="64" y="146" width="500" height="42" rx="10"/>` +
      wire(76, 167, 550, 167) +
      text(104, 136, `Кабель d = ${fmt(d, 1)} мм`, {size: 12.5, weight: 600});
    // Gland body, seal, locknut.
    b += `<path d="M236 136 H352 V198 H236 L214 184 V150 Z" class="schematic-block schematic-block-accent"/>` +
      `<rect class="schematic-block" x="352" y="140" width="22" height="54" rx="4"/>` +
      `<rect class="schematic-block" x="320" y="140" width="32" height="54" rx="4"/>` +
      text(285, 124, 'Кабельный ввод', {size: 12.5, weight: 600});
    // Dimension for cable diameter and clamp range.
    b += `<line x1="180" y1="146" x2="180" y2="188" class="schematic-wire"/>` +
      `<line x1="180" y1="146" x2="174" y2="154" class="schematic-wire"/><line x1="180" y1="146" x2="186" y2="154" class="schematic-wire"/>` +
      `<line x1="180" y1="188" x2="174" y2="180" class="schematic-wire"/><line x1="180" y1="188" x2="186" y2="180" class="schematic-wire"/>` +
      text(180, 210, `d = ${fmt(d, 1)} мм`, {size: 11.5});
    b += `<path d="M236 218 H352" class="schematic-wire"/>` +
      text(294, 234, `зажим ${fmt(dmin, 1)}…${fmt(dmax, 1)} мм`, {size: 11.5});
    // Status badges.
    const badge = (x, label, okFlag) => `<rect class="schematic-block" x="${x}" y="98" width="104" height="32" rx="8" style="stroke:${okFlag ? TONES.ok : TONES.bad}"/>` +
      text(x + 52, 119, label, {size: 13, weight: 700, fill: okFlag ? TONES.ok : TONES.bad});
    b += badge(472, `IP${ipRated !== null ? fmt(ipRated, 0) : '—'} ${ipOk ? '✓' : '✕'}`, ipOk) +
      badge(592, ex ? (exRated ? 'Ex ✓' : 'Ex ✕') : 'Ex не треб.', exOk);
    b += text(380, 286, fit ? `кабель входит в диапазон зажима (${fmt(dmin, 1)}…${fmt(dmax, 1)} мм)` : `кабель ${fmt(d, 1)} мм НЕ входит в диапазон зажима`, {size: 12, weight: 600, fill: fit ? TONES.ok : TONES.bad});
    b += text(380, 306, 'Герметичность и Ex-защита обеспечиваются только сертифицированным вводом с подходящим уплотнением', {size: 11.5, fill: TONES.muted});
    return figure('Схема кабельного ввода', 'Схема кабельного ввода: кабель через уплотнение и стенку корпуса, диапазон зажима, степень защиты IP и маркировка Ex',
      b,
      'Кабельный ввод должен обжимать наружную оболочку кабеля по всему диапазону зажима; IP и Ex-исполнение подтверждаются маркировкой и сертификатом. Основа: ПУЭ 7.3 и ГОСТ IEC 60079-14 для взрывоопасных зон, ГОСТ 14254 для IP. Схема принципиальная; резьба, материал и тип уплотнения — по паспорту ввода.',
      760, 330);
  }

  function earthSvg(v){
    const rho = num(v.rho), L = num(v.L), d = num(v.d), N = Math.max(1, Math.floor(num(v.N) || 1)), eta = num(v.eta), tg = num(v.tg);
    const r1 = rho !== null && L > 0 && d > 0 ? rho / (2 * Math.PI * L) * Math.log(4 * L / (d / 1000)) : null;
    const rn = r1 !== null ? (N > 1 && eta ? r1 / (N * eta) : r1) : null;
    const need = r1 !== null && tg > 0 && eta > 0 ? Math.ceil(r1 / (tg * eta)) : null;
    const ok = rn !== null && tg !== null && rn <= tg + 1e-9;
    const W = 760, H = 350;
    const surfaceY = 96, soilBottom = 292, x0 = 86, x1 = 386;
    let b = '';
    b += text(W / 2, 28, 'Заземлитель: вертикальные электроды в грунте', {size: 14, weight: 700});
    b += `<rect x="${x0}" y="${surfaceY}" width="${x1 - x0}" height="${soilBottom - surfaceY}" fill="${TONES.muted}" fill-opacity="0.07"/>` +
      wire(x0, surfaceY, x1, surfaceY) + text(x0 + 12, surfaceY - 8, 'Поверхность грунта', {size: 11.5, anchor: 'start', fill: TONES.muted});
    for (let x = x0 + 20; x < x1; x += 28) b += `<path d="M${x} ${soilBottom} l14 -12" class="schematic-wire schematic-muted" opacity="0.28"/>`;
    b += text(x1 - 10, surfaceY + 24, `ρ = ${fmt(rho, 0)} Ом·м`, {size: 12, anchor: 'end', weight: 600});
    const shownN = Math.min(N, 5);
    const xs = [];
    if (shownN === 1) xs.push(214);
    else {
      const span = Math.min(240, Math.max(90, (L || 3) * 32));
      for (let i = 0; i < shownN; i++) xs.push(214 - span / 2 + i * span / (shownN - 1));
    }
    const rodPx = Math.max(60, Math.min(170, (L || 3) * 32));
    const stripY = surfaceY + 18;
    // Down conductor / equipotential strip.
    b += wire(232, 54, 232, stripY) + text(232, 46, 'Токоотвод / полоса', {size: 11.5, fill: TONES.muted});
    if (xs.length > 1) b += wire(xs[0], stripY, xs[xs.length - 1], stripY);
    xs.forEach((x, i) => {
      const top = stripY, bottom = Math.min(soilBottom - 12, top + rodPx);
      b += wire(x, top, x, bottom) + `<rect class="schematic-block" x="${x - 3.5}" y="${top}" width="7" height="${bottom - top}" rx="3"/>` +
        `<path d="M${x - 8} ${bottom} h16 l-8 12 Z" class="schematic-block"/>`;
      if (i === 0) {
        if (xs.length > 1) {
          const dimX = Math.max(x0 + 16, x - 18);
          b += wire(dimX, top, dimX, bottom, 'schematic-wire schematic-muted') +
            text(dimX - 4, (top + bottom) / 2, `L = ${fmt(L, 2)} м`, {size: 11.5, anchor: 'end', fill: TONES.muted});
        } else {
          b += wire(x + 26, top, x + 26, bottom, 'schematic-wire schematic-muted') +
            text(x + 30, (top + bottom) / 2, `L = ${fmt(L, 2)} м`, {size: 11.5, anchor: 'start', fill: TONES.muted});
        }
        b += text(x - 10, bottom - 8, `Ø${fmt(d, 0)} мм`, {size: 11, anchor: 'end', fill: TONES.muted, cls: 'schematic-label'});
      }
    });
    if (N > shownN) b += text(xs[xs.length - 1] + 22, stripY + 26, `… ещё ${N - shownN} эл.`, {size: 11, fill: TONES.muted});
    b += text(214, 326, N > 1 ? `Группа из ${N} вертикальных электродов; расстояние между электродами ≥ L` : 'Одиночный вертикальный электрод', {size: 11.5, fill: TONES.muted});
    // Results panel.
    const px = 430, py = 68;
    b += `<rect class="schematic-block" x="${px}" y="${py}" width="292" height="224" rx="10"/>` +
      text(px + 18, py + 28, 'Сопротивление заземлителя', {size: 13, weight: 700, anchor: 'start'}) +
      text(px + 18, py + 54, `R одного электрода: ${r1 !== null ? fmt(r1, 2) + ' Ом' : '—'}`, {size: 12, anchor: 'start'}) +
      text(px + 18, py + 74, N > 1 ? `Группа из ${N} электродов: ${rn !== null ? fmt(rn, 2) + ' Ом' : '—'}` : `Одиночный электрод: ${rn !== null ? fmt(rn, 2) + ' Ом' : '—'}`, {size: 12, anchor: 'start', weight: 700, fill: ok ? TONES.ok : TONES.warn}) +
      text(px + 18, py + 94, `Цель: ≤ ${fmt(tg, 1)} Ом · запас ${rn !== null && tg ? fmt((tg - rn) / tg * 100, 1) + ' %' : '—'}`, {size: 11.5, anchor: 'start', fill: TONES.muted}) +
      text(px + 18, py + 116, `Расчётное число электродов: ${need !== null ? need + ' шт.' : '—'}`, {size: 12, anchor: 'start'}) +
      text(px + 18, py + 138, `η = ${fmt(eta, 2)} · d = ${fmt(d, 0)} мм · ρ = ${fmt(rho, 0)} Ом·м`, {size: 11.5, anchor: 'start', fill: TONES.muted}) +
      text(px + 18, py + 174, r1 !== null ? 'R₁ = ρ/(2πL)·ln(4L/d)' : 'Проверьте исходные данные', {size: 11.5, anchor: 'start', fill: TONES.muted}) +
      text(px + 18, py + 190, 'Rₙ = R₁ / (n·η)', {size: 11.5, anchor: 'start', fill: TONES.muted}) +
      text(px + 18, py + 210, ok ? 'Предварительно выполняется' : 'Требуется больше электродов или снижение ρ', {size: 11.5, anchor: 'start', weight: 600, fill: ok ? TONES.ok : TONES.bad});
    return figure('Схема заземлителя', 'Схема вертикального заземляющего электрода или группы электродов в грунте с токоотводом и расчётом сопротивления',
      b,
      'Сопротивление одиночного стержня R₁ = ρ/(2πL)·ln(4L/d) (верх у поверхности); для группы Rₙ = R₁/(n·η). Расстояние между электродами принимают не менее их длины; η зависит от числа и взаимного расположения электродов. Требования к заземляющим устройствам — ПУЭ 1.7 и СО 153-34.21.122; окончательное сопротивление подтверждают измерением.',
      W, H);
  }
  function lightningSvg(v){
    const cls = String(v.class || 'III'), method = String(v.method || 'sphere');
    const R = ({I: 20, II: 30, III: 45, IV: 60})[cls] || 45;
    const mesh = ({I: 5, II: 10, III: 15, IV: 20})[cls] || 15;
    const W = 760, H = 365;
    let b = '';
    if (method === 'separation') {
      const sepL = num(v.sepL), sepDowns = Math.max(1, Math.floor(num(v.sepDowns) || 1)), km = v.sepKm === 'solid' ? 0.5 : 1;
      const ki = ({I: .08, II: .06, III: .04, IV: .04})[cls] || .04;
      const sepMode = String(v.sepMode || 'simplified');
      const summary = (typeof globalThis !== 'undefined' && typeof globalThis.EALightningSeparationSummary === 'function') ? globalThis.EALightningSeparationSummary(v) : null;
      const tableKc = sepDowns >= 3 ? .44 : sepDowns === 2 ? .66 : 1;
      const kc = summary && summary.kc !== null && Number.isFinite(summary.kc) ? summary.kc : tableKc;
      const s = summary && summary.s !== null && Number.isFinite(summary.s) ? summary.s : (sepL !== null ? ki * kc * sepL / km : null);
      const kcCaption = sepMode === 'simplified'
        ? `n = ${sepDowns} токоотвода: kc = ${fmt(kc, 2)}`
        : `kc (приложение C, ${summary && summary.kcLabel ? summary.kcLabel : sepMode}): ${fmt(kc, 3)}`;
      b += text(W / 2, 28, `Разделительное расстояние · класс ${cls}`, {size: 14, weight: 700});
      // Air termination and down conductor.
      b += wire(210, 74, 210, 298) + dot(210, 74) + `<path d="M210 58 l-8 16 h16 Z" class="schematic-block"/>` +
        text(210, 50, 'Молниеприёмник / токоотвод', {size: 11.5, fill: TONES.muted});
      // Neighbouring metal installation.
      b += wire(300, 112, 300, 298) + `<rect class="schematic-block" x="286" y="112" width="28" height="44" rx="4"/>` +
        text(300, 100, 'Металлическая установка', {size: 11.5, fill: TONES.muted});
      // Equipotential bonding bus.
      b += wire(100, 298, 380, 298) + dot(210, 298) + dot(300, 298) + text(86, 292, 'Шина уравнивания', {size: 11.5, anchor: 'end', fill: TONES.muted});
      // Dimension l and s.
      b += `<line x1="186" y1="112" x2="186" y2="298" class="schematic-wire schematic-muted"/>` +
        text(176, 210, `l = ${fmt(sepL, 1)} м`, {size: 11.5, anchor: 'end', fill: TONES.muted});
      b += `<line x1="210" y1="182" x2="300" y2="182" stroke="${TONES.bad}" stroke-width="2"/>` +
        `<line x1="210" y1="182" x2="218" y2="178" stroke="${TONES.bad}" stroke-width="1.6"/><line x1="210" y1="182" x2="218" y2="186" stroke="${TONES.bad}" stroke-width="1.6"/>` +
        `<line x1="300" y1="182" x2="292" y2="178" stroke="${TONES.bad}" stroke-width="1.6"/><line x1="300" y1="182" x2="292" y2="186" stroke="${TONES.bad}" stroke-width="1.6"/>` +
        text(255, 172, `s = ${fmt(s, 3)} м`, {size: 12, weight: 700, fill: TONES.bad});
      const px = 430, py = 68;
      b += `<rect class="schematic-block" x="${px}" y="${py}" width="292" height="224" rx="10"/>` +
        text(px + 18, py + 28, 's = ki · kc · l / km', {size: 13, weight: 700, anchor: 'start'}) +
        text(px + 18, py + 56, `Класс ${cls}: ki = ${fmt(ki, 2)}`, {size: 12, anchor: 'start'}) +
        text(px + 18, py + 76, kcCaption, {size: 12, anchor: 'start'}) +
        text(px + 18, py + 96, `km = ${fmt(km, 1)} (${v.sepKm === 'solid' ? 'бетон/кирпич/дерево' : 'воздух'})`, {size: 12, anchor: 'start'}) +
        text(px + 18, py + 116, `l = ${fmt(sepL, 1)} м`, {size: 12, anchor: 'start'}) +
        `<rect class="schematic-block" x="${px + 18}" y="${py + 134}" width="256" height="44" rx="8" style="stroke:${TONES.bad}"/>` +
        text(px + 146, py + 161, `s = ${fmt(s, 3)} м`, {size: 17, weight: 700, fill: TONES.bad}) +
        text(px + 18, py + 200, 'Фактическое расстояние должно быть не меньше s', {size: 11, anchor: 'start', fill: TONES.muted});
      return figure('Схема разделительного расстояния молниезащиты', 'Схема расстояния между токоотводом молниеприёмника и металлической установкой с шиной уравнивания потенциалов',
        b,
        'Разделительное расстояние s = ki·kc·l/km по ГОСТ Р 59789-2021 (МЭК 62305-3:2010, MOD), 6.3.1: ki — класс LPS, kc — число токоотводов, km — материал изоляции, l — длина до ближайшей точки уравнивания потенциалов. Схема принципиальная; фактическую трассу и расстояние проверяют по проекту.',
        W, H);
    }
    if (method === 'mesh') {
      const areaL = num(v.areaL), areaW = num(v.areaW), step = num(v.downStep);
      const cellsL = Math.max(1, Math.ceil((areaL || 0) / mesh)), cellsW = Math.max(1, Math.ceil((areaW || 0) / mesh));
      const perimeter = 2 * ((areaL || 0) + (areaW || 0));
      const downs = step > 0 ? Math.ceil(perimeter / step) : 0;
      const x0 = 70, y0 = 90, vw = 320, vh = 180;
      b += text(W / 2, 28, `Сетчатый молниеприёмник · класс ${cls}`, {size: 14, weight: 700});
      b += `<rect class="schematic-block" x="${x0}" y="${y0}" width="${vw}" height="${vh}" rx="4"/>`;
      for (let i = 1; i < Math.min(cellsL, 10); i++) b += wire(x0 + i * vw / Math.min(cellsL, 10), y0, x0 + i * vw / Math.min(cellsL, 10), y0 + vh);
      for (let i = 1; i < Math.min(cellsW, 8); i++) b += wire(x0, y0 + i * vh / Math.min(cellsW, 8), x0 + vw, y0 + i * vh / Math.min(cellsW, 8));
      b += text(x0 + vw / 2, y0 - 10, `кровля ${fmt(areaL, 1)} × ${fmt(areaW, 1)} м · шаг ячейки ≤ ${fmt(mesh, 0)} м`, {size: 12, fill: TONES.muted});
      // Down conductors.
      [[x0, y0 + vh], [x0 + vw, y0 + vh], [x0 + vw / 2, y0 + vh]].forEach(([x, y]) => { b += wire(x, y, x, 310) + dot(x, 310); });
      b += wire(50, 310, 400, 310) + text(50, 304, 'Заземляющий контур', {size: 11.5, anchor: 'start', fill: TONES.muted});
      b += text(x0 + vw / 2, 338, `спуски по периметру с шагом ≤ ${fmt(step, 1)} м: ориентировочно ${downs} шт.`, {size: 11.5, fill: TONES.muted});
      const px = 440, py = 74;
      b += `<rect class="schematic-block" x="${px}" y="${py}" width="284" height="220" rx="10"/>` +
        text(px + 18, py + 28, `Класс LPS ${cls}`, {size: 13, weight: 700, anchor: 'start'}) +
        text(px + 18, py + 56, `Максимальная ячейка: ${fmt(mesh, 0)} × ${fmt(mesh, 0)} м`, {size: 12, anchor: 'start'}) +
        text(px + 18, py + 76, `Ячеек: ${cellsL} × ${cellsW}`, {size: 12, anchor: 'start'}) +
        text(px + 18, py + 96, `Периметр кровли: ${fmt(perimeter, 1)} м`, {size: 12, anchor: 'start'}) +
        text(px + 18, py + 116, `Шаг спусков: ${fmt(step, 1)} м`, {size: 12, anchor: 'start'}) +
        text(px + 18, py + 136, `Оценочно спусков: ${downs} шт.`, {size: 12, anchor: 'start', weight: 700}) +
        text(px + 18, py + 170, 'Сетка укладывается по кровле и соединяется', {size: 11.5, anchor: 'start', fill: TONES.muted}) +
        text(px + 18, py + 186, 'с токоотводами и заземляющим устройством', {size: 11.5, anchor: 'start', fill: TONES.muted}) +
        text(px + 18, py + 206, 'Предварительная геометрическая оценка', {size: 11.5, anchor: 'start', weight: 600, fill: TONES.warn});
      return figure('Схема сетчатого молниеприёмника', 'Схема сетчатого молниеприёмника на кровле с ячейками, токоотводами и заземляющим контуром',
        b,
        'Сетчатый молниеприёмник укладывается по кровле с шагом ячейки по классу LPS (IEC 62305 / ГОСТ Р МЭК 62305-4) и соединяется токоотводами с заземляющим устройством. Число спусков по введённому шагу — предварительная оценка; расположение, разделительные расстояния и риск здания проверяет проект.',
        W, H);
    }
    // Rolling sphere method.
    const h = num(v.h), offset = num(v.offset), areaL = num(v.areaL), areaW = num(v.areaW), step = num(v.downStep);
    const reach = h !== null && h <= R ? Math.sqrt(Math.max(0, 2 * R * h - h * h)) : null;
    const within = reach !== null && offset !== null && h >= 0 && offset <= reach;
    const perimeter = 2 * ((areaL || 0) + (areaW || 0)), downs = step > 0 ? Math.ceil(perimeter / step) : 0;
    b += text(W / 2, 28, `Метод катящегося шара · класс ${cls}`, {size: 14, weight: 700});
    // Building and roof.
    const roofY = 196;
    b += `<rect class="schematic-block" x="112" y="${roofY}" width="300" height="86" rx="4"/>` +
      text(262, roofY + 50, 'Защищаемый объект', {size: 13, fill: TONES.muted}) +
      wire(72, roofY, 452, roofY);
    // Air terminals.
    b += wire(176, roofY, 176, 104) + wire(348, roofY, 348, 104) + dot(176, 104) + dot(348, 104) +
      `<path d="M176 88 l-7 16 h14 Z" class="schematic-block"/><path d="M348 88 l-7 16 h14 Z" class="schematic-block"/>` +
      text(176, 78, 'Молниеприёмник', {size: 11, fill: TONES.muted});
    // Rolling sphere arc touching terminals (schematic).
    b += `<path d="M132 128 Q262 56 392 128" class="schematic-wire schematic-dashed" style="stroke:${TONES.accent}"/>` +
      text(305, 88, `шар R = ${fmt(R, 0)} м`, {size: 12, weight: 600, fill: TONES.accent});
    // Checked point: height h below/above plane of terminals and offset.
    const testX = 300, testY = Math.max(110, Math.min(roofY - 12, 154 + (h || 0) * 3));
    b += `<line x1="${testX}" y1="104" x2="${testX}" y2="${testY}" stroke="${TONES.warn}" stroke-width="1.5" stroke-dasharray="4 3"/>` +
      `<circle cx="${testX}" cy="${testY}" r="6" fill="none" stroke="${within ? TONES.ok : TONES.bad}" stroke-width="2.4"/>` +
      text(testX + 12, testY + 4, `точка ${within ? '✓' : '✕'}`, {size: 11.5, anchor: 'start', weight: 600, fill: within ? TONES.ok : TONES.bad}) +
      text(262, 304, `h = ${fmt(h, 1)} м · offset = ${fmt(offset, 1)} м · x дост. = ${reach !== null ? fmt(reach, 2) + ' м' : '—'}`, {size: 11.5, fill: TONES.muted});
    const px = 452, py = 74;
    b += `<rect class="schematic-block" x="${px}" y="${py}" width="272" height="218" rx="10"/>` +
      text(px + 18, py + 28, `Класс LPS ${cls}`, {size: 13, weight: 700, anchor: 'start'}) +
      text(px + 18, py + 56, `Радиус шара R = ${fmt(R, 0)} м`, {size: 12, anchor: 'start'}) +
      text(px + 18, py + 76, `Высота точки h = ${fmt(h, 1)} м`, {size: 12, anchor: 'start'}) +
      text(px + 18, py + 96, `Горизонтальная досягаемость x = ${reach !== null ? fmt(reach, 2) + ' м' : '—'}`, {size: 12, anchor: 'start'}) +
      text(px + 18, py + 116, `Расстояние offset = ${fmt(offset, 1)} м`, {size: 12, anchor: 'start'}) +
      text(px + 18, py + 136, `Периметр: ${fmt(perimeter, 1)} м · спусков ≈ ${downs}`, {size: 11.5, anchor: 'start', fill: TONES.muted}) +
      text(px + 18, py + 172, within ? 'Точка проходит предварительную проверку' : 'Точка вне предварительной зоны', {size: 12, anchor: 'start', weight: 700, fill: within ? TONES.ok : TONES.bad}) +
      text(px + 18, py + 196, 'Геометрическая оценка, не проект молниезащиты', {size: 11.5, anchor: 'start', fill: TONES.muted});
    return figure('Схема оценки зоны молниезащиты', 'Схема метода катящегося шара: молниеприёмники на кровле, дуга радиуса шара и проверяемая точка',
      b,
      'Метод катящегося шара (IEC 62305 / ГОСТ Р МЭК 62305): радиус шара зависит от класса LPS (I — 20 м, II — 30 м, III — 45 м, IV — 60 м). Геометрическая проверка показывает горизонтальную досягаемость на высоте h; она не заменяет проект молниезащиты, расчёт риска и проверку УЗИП.',
      W, H);
  }

  const RENDERERS = {
    cablebybreaker: v => cableLineSvg('cablebybreaker', v),
    cablebywire: v => cableLineSvg('cablebywire', v),
    cablebydrop: v => cableLineSvg('cablebydrop', v),
    cable_sizing_full: v => cableLineSvg('cable_sizing_full', v),
    cablemulti: v => cableLineSvg('cablemulti', v),
    cable_protect: v => cableLineSvg('cable_protect', v),
    mcb: v => cableLineSvg('mcb', v),
    motor_starter_select: v => motorStarterSvg(v),
    motor_reversing_starter: v => reversingSvg(v),
    motor_star_delta_check: v => starDeltaSvg(v),
    rcd_type_select: v => rcdSvg('rcd_type_select', v),
    uzosel: v => rcdSvg('uzosel', v),
    uzotest: v => rcdSvg('uzotest', v),
    spd_select: v => spdSvg('spd_select', v),
    spd_check: v => spdSvg('spd_check', v),
    transformer_parallel_compat: v => transformerParallelSvg(v),
    conduitfill: v => conduitFillSvg(v),
    cable_gland_select: v => cableGlandSvg(v),
    earth: v => earthSvg(v),
    lightning_protection_screen: v => lightningSvg(v)
  };

  function forTool(toolId, values){
    const renderer = RENDERERS[String(toolId || '')];
    if (!renderer || !values || typeof values !== 'object') return '';
    try { return renderer(values); } catch (_) { return ''; }
  }

  return {forTool, supportedToolIds: Object.keys(RENDERERS), cableLineSvg, motorStarterSvg, reversingSvg, starDeltaSvg};
});
