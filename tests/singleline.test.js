'use strict';
/* Генератор однолинейных схем: модель, JSON, SVG одного листа, таблица потребителей, паспорт, UI и Wiki. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const SL = require('../src/singleline.js');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'src');

/* Геометрия SVG для проверок зазоров. Ширины глифов взяты из встроенного
 * шрифта ГОСТ 2.304-81 Type A (доли кегля). */
const CHAR_EM = {
  '0': 0.4082, '1': 0.2725, '2': 0.4082, '3': 0.3633, '4': 0.4082,
  '5': 0.3633, '6': 0.4082, '7': 0.4082, '8': 0.4541, '9': 0.4082,
  'A': 0.4541, 'B': 0.4082, 'C': 0.3633, 'D': 0.4082, 'E': 0.3633,
  'F': 0.3633, 'G': 0.4082, 'H': 0.4082, 'I': 0.1358, 'J': 0.3174,
  'K': 0.4082, 'L': 0.3174, 'M': 0.5, 'N': 0.4082, 'O': 0.4082,
  'P': 0.4082, 'Q': 0.4219, 'R': 0.4082, 'S': 0.4082, 'T': 0.4082,
  'U': 0.4082, 'V': 0.4541, 'W': 0.6357, 'X': 0.4541, 'Y': 0.4541,
  'Z': 0.4082, '-': 0.3174, '·': 0.0625, '.': 0.1358, '(': 0.1817,
  ')': 0.1817, '—': 0.5, ' ': 0.2725
};
function textWidth(value, size){
  let sum = 0;
  for (const ch of String(value)) sum += (CHAR_EM[ch] !== undefined ? CHAR_EM[ch] : 0.46);
  return sum * size;
}
function decodeSvgText(value){
  return String(value).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
}
function attrsOf(source){
  const out = {};
  for (const m of String(source).matchAll(/([\w:-]+)="([^"]*)"/g)) out[m[1]] = decodeSvgText(m[2]);
  return out;
}
function parsePathSegments(d, sw){
  const tokens = String(d).match(/[MLAZmlaz]|[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/g) || [];
  const segs = [];
  let i = 0, cmd = null, cx = 0, cy = 0;
  while (i < tokens.length) {
    if (/^[A-Za-z]$/.test(tokens[i])) { cmd = tokens[i++]; if (/[Zz]/.test(cmd)) continue; }
    if (cmd === 'M' || cmd === 'L') {
      const x = Number(tokens[i++]), y = Number(tokens[i++]);
      if (cmd === 'L') segs.push({ x1: cx, y1: cy, x2: x, y2: y, sw: sw, kind: 'path' });
      cx = x; cy = y;
      if (cmd === 'M') cmd = 'L';
    } else if (cmd === 'A') {
      const x = Number(tokens[i + 5]), y = Number(tokens[i + 6]);
      i += 7;
      segs.push({ x1: cx, y1: cy, x2: x, y2: y, sw: sw, kind: 'arc' });
      cx = x; cy = y;
    } else if (cmd === 'm' || cmd === 'l') {
      const dx = Number(tokens[i++]), dy = Number(tokens[i++]);
      const x = cx + dx, y = cy + dy;
      if (cmd === 'l') segs.push({ x1: cx, y1: cy, x2: x, y2: y, sw: sw, kind: 'path' });
      cx = x; cy = y;
      if (cmd === 'm') cmd = 'l';
    } else {
      i++;
    }
  }
  return segs;
}
function svgTexts(svg){
  const out = [];
  for (const m of svg.matchAll(/<text\b([^>]*)>([\s\S]*?)<\/text>/g)) {
    const at = attrsOf(m[1]);
    const x = Number(at.x), y = Number(at.y), size = Number(at['font-size'] || 2.5);
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    const value = decodeSvgText(m[2].replace(/<[^>]+>/g, ''));
    const width = textWidth(value, size);
    const anchor = at['text-anchor'] || 'middle';
    const left = anchor === 'middle' ? x - width / 2 : (anchor === 'end' ? x - width : x);
    const top = y - 0.805 * size, bottom = y + 0.23 * size;
    let bbox;
    const rot = String(at.transform || '').match(/rotate\(-90\s+([-0-9.]+)\s+([-0-9.]+)\)/);
    if (rot) {
      /* vText: локальный baseline сдвинут на 0,35 кегля, поворот -90° вокруг (cx, cy). */
      const cx = Number(rot[1]), cy = Number(rot[2]);
      bbox = [cx + top - cy, cy - (left + width - cx), cx + bottom - cy, cy - (left - cx)];
    } else if (/rotate\(/.test(at.transform || '')) {
      bbox = null;
    } else {
      bbox = [left, top, left + width, bottom];
    }
    out.push({ value: value, x: x, y: y, size: size, attrs: at, bbox: bbox, raw: m[0] });
  }
  return out;
}
function svgSegments(svg){
  const segs = [];
  for (const m of svg.matchAll(/<line\b([^>]*?)\/?>/g)) {
    const at = attrsOf(m[1]);
    if (at.x1 === undefined || at.x2 === undefined) continue;
    if (!at.stroke || at.stroke === 'none') continue;
    segs.push({ x1: Number(at.x1), y1: Number(at.y1), x2: Number(at.x2), y2: Number(at.y2), sw: Number(at['stroke-width'] || 0.4), kind: 'line' });
  }
  for (const m of svg.matchAll(/<ellipse\b([^>]*?)\/?>/g)) {
    const at = attrsOf(m[1]);
    const cx = Number(at.cx), cy = Number(at.cy), rx = Number(at.rx), ry = Number(at.ry);
    if (![cx, cy, rx, ry].every(Number.isFinite) || rx <= 0 || ry <= 0) continue;
    const sw = Number(at['stroke-width'] || 0.4);
    const points = [];
    for (let i = 0; i <= 24; i++) {
      const a = i * Math.PI * 2 / 24;
      points.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]);
    }
    for (let i = 1; i < points.length; i++) {
      segs.push({ x1: points[i - 1][0], y1: points[i - 1][1], x2: points[i][0], y2: points[i][1], sw: sw, kind: 'ellipse' });
    }
  }
  for (const m of svg.matchAll(/<rect\b([^>]*?)\/?>/g)) {
    const at = attrsOf(m[1]);
    if (!at.stroke || at.stroke === 'none') continue;
    const x = Number(at.x), y = Number(at.y), w = Number(at.width), h = Number(at.height);
    if (![x, y, w, h].every(Number.isFinite)) continue;
    const sw = Number(at['stroke-width'] || 0.4);
    for (const [x1, y1, x2, y2] of [[x, y, x + w, y], [x + w, y, x + w, y + h], [x + w, y + h, x, y + h], [x, y + h, x, y]]) {
      segs.push({ x1: x1, y1: y1, x2: x2, y2: y2, sw: sw, kind: 'rect' });
    }
  }
  for (const m of svg.matchAll(/<circle\b([^>]*?)\/?>/g)) {
    const at = attrsOf(m[1]);
    const cx = Number(at.cx), cy = Number(at.cy), r = Number(at.r);
    if (![cx, cy, r].every(Number.isFinite) || r <= 0) continue;
    const sw = at.stroke && at.stroke !== 'none' ? Number(at['stroke-width'] || 0.4) : 0;
    /* Залитые точки (ответвления) ограничиваем описанным квадратом: для проверки
     * пересечения с текстом это консервативнее самой окружности. */
    for (const [x1, y1, x2, y2] of [[cx - r, cy - r, cx + r, cy - r], [cx + r, cy - r, cx + r, cy + r], [cx + r, cy + r, cx - r, cy + r], [cx - r, cy + r, cx - r, cy - r]]) {
      segs.push({ x1: x1, y1: y1, x2: x2, y2: y2, sw: sw, kind: 'circle' });
    }
  }
  for (const m of svg.matchAll(/<path\b([^>]*?)\/?>/g)) {
    const at = attrsOf(m[1]);
    if (!at.d || !at.stroke || at.stroke === 'none') continue;
    const sw = Number(at['stroke-width'] || 0.4);
    for (const seg of parsePathSegments(at.d, sw)) segs.push(seg);
  }
  return segs;
}
function pointSegDist(px, py, x1, y1, x2, y2){
  const dx = x2 - x1, dy = y2 - y1;
  if (dx === 0 && dy === 0) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}
function segsIntersect(ax, ay, bx, by, cx, cy, dx, dy){
  const o = (px, py, qx, qy, rx, ry) => (qx - px) * (ry - py) - (qy - py) * (rx - px);
  const o1 = o(ax, ay, bx, by, cx, cy), o2 = o(ax, ay, bx, by, dx, dy);
  const o3 = o(cx, cy, dx, dy, ax, ay), o4 = o(cx, cy, dx, dy, bx, by);
  if (((o1 > 0 && o2 < 0) || (o1 < 0 && o2 > 0)) && ((o3 > 0 && o4 < 0) || (o3 < 0 && o4 > 0))) return true;
  const onSeg = (px, py, qx, qy, rx, ry) => Math.min(px, qx) - 1e-9 <= rx && rx <= Math.max(px, qx) + 1e-9 && Math.min(py, qy) - 1e-9 <= ry && ry <= Math.max(py, qy) + 1e-9;
  if (Math.abs(o1) < 1e-9 && onSeg(ax, ay, bx, by, cx, cy)) return true;
  if (Math.abs(o2) < 1e-9 && onSeg(ax, ay, bx, by, dx, dy)) return true;
  if (Math.abs(o3) < 1e-9 && onSeg(cx, cy, dx, dy, ax, ay)) return true;
  if (Math.abs(o4) < 1e-9 && onSeg(cx, cy, dx, dy, bx, by)) return true;
  return false;
}
function segRectDist(rect, seg){
  const rx0 = rect[0], ry0 = rect[1], rx1 = rect[2], ry1 = rect[3];
  const x1 = seg.x1, y1 = seg.y1, x2 = seg.x2, y2 = seg.y2;
  const inside = (x, y) => rx0 <= x && x <= rx1 && ry0 <= y && y <= ry1;
  if (inside(x1, y1) || inside(x2, y2)) return 0;
  const edges = [
    [rx0, ry0, rx1, ry0], [rx1, ry0, rx1, ry1],
    [rx1, ry1, rx0, ry1], [rx0, ry1, rx0, ry0]
  ];
  for (const e of edges) if (segsIntersect(x1, y1, x2, y2, e[0], e[1], e[2], e[3])) return 0;
  let best = Infinity;
  for (const e of edges) {
    for (const p of [[x1, y1], [x2, y2]]) best = Math.min(best, pointSegDist(p[0], p[1], e[0], e[1], e[2], e[3]));
    for (const p of [[e[0], e[1]], [e[2], e[3]]]) best = Math.min(best, pointSegDist(p[0], p[1], x1, y1, x2, y2));
  }
  return best;
}
function minTextClearance(svg, predicate){
  const texts = svgTexts(svg).filter(t => t.bbox && predicate(t));
  const segs = svgSegments(svg);
  let min = Infinity, detail = null;
  for (const t of texts) {
    for (const seg of segs) {
      const d = segRectDist(t.bbox, seg) - seg.sw / 2;
      if (d < min) { min = d; detail = { text: t.value, bbox: t.bbox, seg: seg }; }
    }
  }
  return { min: min, detail: detail, count: texts.length };
}

function svgRects(svg){
  const out = [];
  for (const m of svg.matchAll(/<rect\b([^>]*?)\/?>/g)) {
    const at = attrsOf(m[1]);
    if (at.x === undefined || at.y === undefined || at.width === undefined || at.height === undefined) continue;
    out.push({ x: Number(at.x), y: Number(at.y), w: Number(at.width), h: Number(at.height), attrs: at });
  }
  return out;
}
function textStrokeOverlapCount(svg){
  const texts = svgTexts(svg).filter(t => t.bbox);
  const segs = svgSegments(svg);
  let count = 0;
  for (const t of texts) {
    for (const seg of segs) {
      if (segRectDist(t.bbox, seg) - seg.sw / 2 <= 1e-6) { count++; break; }
    }
  }
  return count;
}
function textOverlapCount(svg){
  const texts = svgTexts(svg).filter(t => t.bbox);
  let count = 0;
  for (let i = 0; i < texts.length; i++) {
    const a = texts[i].bbox;
    for (let j = i + 1; j < texts.length; j++) {
      const b = texts[j].bbox;
      const ox = Math.min(a[2], b[2]) - Math.max(a[0], b[0]);
      const oy = Math.min(a[3], b[3]) - Math.max(a[1], b[1]);
      if (ox > 0.02 && oy > 0.02) count++;
    }
  }
  return count;
}
function consumerTableRect(svg){
  const W = Number((svg.match(/viewBox="0 0 ([0-9.]+)/) || [])[1]);
  const rects = svgRects(svg);
  if (W === 210) {
    return rects.find(r => Math.abs(r.x - 20) < 0.05 && Math.abs(r.w - 185) < 0.05 && r.h > 20 && r.y > 5 && r.y < 230);
  }
  return rects.find(r => Math.abs(r.x - 25) < 0.05 && Math.abs(r.w - (W - 30)) < 0.05 && r.h > 20);
}
function minParallelWireGap(svg){
  const W = Number((svg.match(/viewBox="0 0 ([0-9.]+)/) || [])[1]);
  const table = consumerTableRect(svg);
  const limit = table ? table.y - 4 : 1e9;
  const verticals = [];
  for (const seg of svgSegments(svg)) {
    if (Math.abs(seg.x1 - seg.x2) > 0.01) continue;
    const lo = Math.min(seg.y1, seg.y2), hi = Math.max(seg.y1, seg.y2);
    if (hi - lo < 3 || lo < 6 || hi > limit) continue;
    if (seg.x1 <= 20.5 || seg.x1 >= W - 5.5) continue;
    verticals.push({ x: Math.round(seg.x1 * 100) / 100, lo: lo, hi: hi });
  }
  let min = Infinity, pair = null;
  for (let i = 0; i < verticals.length; i++) {
    for (let j = i + 1; j < verticals.length; j++) {
      const a = verticals[i], b = verticals[j];
      const overlap = Math.min(a.hi, b.hi) - Math.max(a.lo, b.lo);
      const d = Math.abs(a.x - b.x);
      if (overlap > 3.0 && d > 0.05 && d < min) { min = d; pair = [a.x, b.x]; }
    }
  }
  const xs = [...new Set(verticals.map(v => v.x))].sort((a, b) => a - b);
  return { min: min, pair: pair, xs: xs };
}
function breakerUgoBoxes(svg){
  const rows = new Map();
  for (const m of svg.matchAll(/<path\b([^>]*data-breaker-contact="1"[^>]*)\/?>/g)) {
    const at = attrsOf(m[1]);
    const segs = parsePathSegments(at.d, 0.4);
    const last = segs[segs.length - 1];
    const yTop = last.y2 - 10;
    const key = yTop.toFixed(1);
    if (!rows.has(key)) rows.set(key, []);
    rows.get(key).push(last.x2);
  }
  const boxes = [];
  for (const [key, xs] of rows) {
    const sorted = xs.slice().sort((a, b) => a - b);
    let cluster = [sorted[0]];
    const flush = () => {
      if (!cluster.length) return;
      const minX = Math.min(...cluster), maxX = Math.max(...cluster);
      /* Справа засечка 1P выступает на +2 мм; крестик — на +1,35 мм. */
      boxes.push({ x0: minX - 3.48, y0: Number(key), x1: maxX + (cluster.length === 1 ? 2.0 : 1.35), y1: Number(key) + 10 });
    };
    for (let i = 1; i < sorted.length; i++) {
      if (sorted[i] - sorted[i - 1] <= 7) cluster.push(sorted[i]);
      else { flush(); cluster = [sorted[i]]; }
    }
    flush();
  }
  return boxes;
}
/* Соседние УГО — разные аппараты: полюса одного многополюсного аппарата
 * объединены механической связью и считаются одним УГО. */
function minAdjacentUgoGap(svg){
  const boxes = breakerUgoBoxes(svg);
  let min = Infinity, pair = null;
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i], b = boxes[j];
      const dx = Math.max(0, a.x0 - b.x1, b.x0 - a.x1);
      const dy = Math.max(0, a.y0 - b.y1, b.y0 - a.y1);
      const d = Math.hypot(dx, dy) - 0.4;
      if (d < min) { min = d; pair = [a, b]; }
    }
  }
  return { min: min, pair: pair, count: boxes.length };
}
function assertSvgTextOrder(svg, label){
  const firstText = svg.search(/<text\b/);
  assert.ok(firstText > 0, label + ': text objects exist');
  assert.ok(!/<(?:line|rect|path|circle|polyline|polygon|ellipse)\b/.test(svg.slice(firstText)), label + ': all graphics precede text objects');
  const texts = [...svg.matchAll(/<text\b([^>]*)>([\s\S]*?)<\/text>/g)].map(m => {
    const at = attrsOf(m[1]);
    return { x: Number(at.x), y: Number(at.y), value: decodeSvgText(m[2].replace(/<[^>]+>/g, '')) };
  });
  const cmp = (a, b) => {
    const ba = Math.round(a.y / 0.6), bb = Math.round(b.y / 0.6);
    if (ba !== bb) return ba - bb;
    if (Math.abs(a.x - b.x) > 0.01) return a.x - b.x;
    return a.y - b.y;
  };
  for (let i = 1; i < texts.length; i++) {
    assert.ok(cmp(texts[i - 1], texts[i]) <= 0, label + ': text traversal is row-major');
  }
  return texts;
}
function assertConsumerTableGrid(svg, label, W){
  const table = consumerTableRect(svg);
  assert.ok(table, label + ': consumer table exists');
  const tx0 = table.x, tx1 = table.x + table.w;
  const ys = [table.y];
  for (const m of svg.matchAll(/<line\b([^>]*?)\/?>/g)) {
    const at = attrsOf(m[1]);
    const x1 = Number(at.x1), y1 = Number(at.y1), x2 = Number(at.x2), y2 = Number(at.y2);
    if (Math.abs(y1 - y2) < 0.01 && Math.abs(x1 - tx0) < 0.01 && Math.abs(x2 - tx1) < 0.01 && y1 > table.y + 0.01 && y1 < table.y + table.h - 0.01) ys.push(y1);
  }
  ys.push(table.y + table.h);
  ys.sort((a, b) => a - b);
  const heights = ys.slice(1).map((y, i) => Number((y - ys[i]).toFixed(3)));
  assert.equal(heights.length, 7, label + ': consumer table has seven rows');
  for (const h of heights) {
    assert.ok(h >= 4.8 - 1e-6, label + ': consumer table row is at least 4.8 mm high');
    assert.ok(Math.abs(h / 2.4 - Math.round(h / 2.4)) < 1e-3, label + ': consumer table row height is a multiple of 2.4 mm');
  }
  return heights;
}
function assertListGeometry(svg, label, expectedRows){
  const table = svgRects(svg).find(r => Math.abs(r.x - 107) < 0.01 && Math.abs(r.y - 12) < 0.01 && Math.abs(r.w - 185) < 0.01);
  assert.ok(table, label + ': list table is 185 mm wide at x=107');
  const tb = svgRects(svg).find(r => Math.abs(r.x - 107) < 0.01 && Math.abs(r.y - 190) < 0.01 && Math.abs(r.w - 185) < 0.01 && Math.abs(r.h - 15) < 0.01);
  assert.ok(tb, label + ': form 2a title block is at x=107 y=190 185×15');
  const lines = [...svg.matchAll(/<line\b([^>]*?)\/?>/g)].map(m => attrsOf(m[1])).map(a => ({
    x1: Number(a.x1), y1: Number(a.y1), x2: Number(a.x2), y2: Number(a.y2)
  })).filter(a => Number.isFinite(a.x1));
  const vx = [...new Set(lines.filter(l => Math.abs(l.x1 - l.x2) < 0.01 && Math.abs(l.y1 - 12) < 0.01 && l.y2 > 12).map(l => l.x1))].sort((a, b) => a - b);
  assert.deepEqual(vx.map(v => Number(v.toFixed(2))), [127, 237, 247], label + ': column dividers at 20/110/10/45 mm');
  const xs = [107, ...vx, 292];
  assert.deepEqual(xs.slice(1).map((x, i) => Number((x - xs[i]).toFixed(2))), [20, 110, 10, 45], label + ': PE3 column widths');
  const hys = lines.filter(l => Math.abs(l.y1 - l.y2) < 0.01 && Math.abs(l.x1 - 107) < 0.01 && Math.abs(l.x2 - 292) < 0.01 && l.y1 >= 12 && l.y1 <= table.y + table.h + 0.01).map(l => l.y1).sort((a, b) => a - b);
  assert.ok(hys.length >= 2, label + ': table has header and row rules');
  const diffs = hys.slice(1).map((y, i) => Number((y - hys[i]).toFixed(2)));
  assert.ok(diffs.every(d => d >= 8 - 1e-6), label + ': all table rows are at least 8 mm high');
  const bodyDiffs = diffs.slice(1);
  assert.ok(bodyDiffs.every(d => Math.abs(d - 8) < 0.01), label + ': data rows are 8 mm high');
  assert.ok(Math.abs((hys[0] - 12) - 8) < 0.01, label + ': header row is 8 mm high');
  assert.equal(expectedRows, Math.round((table.h - 8) / 8), label + ': row count matches table height');
  const gap = tb.y - (table.y + table.h);
  assert.ok(gap >= 12 - 1e-6, label + ': at least 12 mm between table and title block');
  return { table: table, tb: tb, gap: gap };
}

function assertPortraitListGeometry(svg, label, expectedRows){
  assert.ok(svg.includes('viewBox="0 0 210 297"') && svg.includes('width="210mm"') && svg.includes('height="297mm"'), label + ': portrait A4 sheet');
  const table = svgRects(svg).find(r => Math.abs(r.x - 20) < 0.01 && Math.abs(r.y - 12) < 0.01 && Math.abs(r.w - 185) < 0.01);
  assert.ok(table, label + ': list table is 185 mm wide at x=20');
  const tb = svgRects(svg).find(r => Math.abs(r.x - 20) < 0.01 && Math.abs(r.y - 252) < 0.01 && Math.abs(r.w - 185) < 0.01 && Math.abs(r.h - 40) < 0.01);
  assert.ok(tb, label + ': first sheet uses form 2 at x=20 y=252 185×40');
  const lines = [...svg.matchAll(/<line\b([^>]*?)\/?>/g)].map(m => attrsOf(m[1])).map(a => ({
    x1: Number(a.x1), y1: Number(a.y1), x2: Number(a.x2), y2: Number(a.y2)
  })).filter(a => Number.isFinite(a.x1));
  const vx = [...new Set(lines.filter(l => Math.abs(l.x1 - l.x2) < 0.01 && Math.abs(l.y1 - 12) < 0.01 && l.y2 > 12).map(l => l.x1))].sort((a, b) => a - b);
  assert.deepEqual(vx.map(v => Number(v.toFixed(2))), [40, 150, 160], label + ': column dividers at 20/110/10/45 mm');
  const xs = [20, ...vx, 205];
  assert.deepEqual(xs.slice(1).map((x, i) => Number((x - xs[i]).toFixed(2))), [20, 110, 10, 45], label + ': PE3 column widths');
  const hys = lines.filter(l => Math.abs(l.y1 - l.y2) < 0.01 && Math.abs(l.x1 - 20) < 0.01 && Math.abs(l.x2 - 205) < 0.01 && l.y1 >= 12 && l.y1 <= table.y + table.h + 0.01).map(l => l.y1).sort((a, b) => a - b);
  assert.ok(hys.length >= 2, label + ': table has header and row rules');
  const diffs = hys.slice(1).map((y, i) => Number((y - hys[i]).toFixed(2)));
  assert.ok(diffs.every(d => d >= 8 - 1e-6), label + ': all table rows are at least 8 mm high');
  assert.ok(diffs.slice(1).every(d => Math.abs(d - 8) < 0.01), label + ': data rows are 8 mm high');
  assert.equal(expectedRows, Math.round((table.h - 8) / 8), label + ': row count matches table height');
  const gap = tb.y - (table.y + table.h);
  assert.ok(gap >= 12 - 1e-6, label + ': at least 12 mm between table and form 2');
  const notes = svgTexts(svg).filter(t => t.attrs['data-list-note'] && t.bbox);
  assert.equal(notes.length, 2, label + ': portrait notes are two full-width lines');
  for (const n of notes) {
    assert.ok(n.bbox[1] > table.y + table.h && n.bbox[3] < tb.y, label + ': notes fit between table and title block');
    assert.ok(n.bbox[0] >= 20 && n.bbox[2] <= 205, label + ': notes fit the frame width');
  }
  assert.equal(textStrokeOverlapCount(svg), 0, label + ': text does not cross list lines');
  assert.equal(textOverlapCount(svg), 0, label + ': list labels do not overlap');
  assert.ok(minTextClearance(svg, () => true).min >= 1.0, label + ': list text keeps 1 mm from lines');
  assertSvgTextOrder(svg, label);
  return { table: table, tb: tb, gap: gap };
}

/* 1. Модель и значения по умолчанию. */
const def = SL.defaultScheme();
assert.equal(def.schemaVersion, 3);
assert.equal(def.format, 'A4');
assert.equal(def.frame, 'compact');
assert.equal(def.elementsSheet, true);
assert.equal(def.panel.show, false, 'panel passport is optional and off by default');
assert.equal(def.input.phases, 3);
assert.equal(def.input.voltage, '400');
assert.equal(def.input.frequency, '50');
assert.equal(def.input.source, 'От ВРУ-1');
assert.equal(def.input.cable, 'ВВГнг(А)-LS 5×6');
assert.equal(def.input.showN, true);
assert.equal(def.input.showPE, true);
assert.equal(def.input.breaker.designation, 'QF1');
assert.equal(def.input.breaker.type, 'ВА47-29');
assert.equal(def.input.breaker.standard, 'ГОСТ IEC 60898-1-2020');
assert.equal(def.input.rcd.show, false, 'RCD/differential device is optional and off by default');
assert.equal(def.input.rcd.designation, 'QD1');
assert.equal(def.input.rcd.type, 'УЗО');
assert.equal(def.input.rcd.rating, '40');
assert.equal(def.input.rcd.leakage, '30');
assert.equal(def.input.rcd.standard, 'ГОСТ IEC 61008-1-2020');
assert.equal(def.input.rcd.showInputBreaker, true, 'input breaker QF1 is shown by default');
assert.equal(def.input.rcd.curve, '', 'УЗО has no overcurrent characteristic');
assert.equal(SL.defaultRcdDesignation('УЗО'), 'QD1');
assert.equal(SL.defaultRcdDesignation('Диф. автомат'), 'QFD1');
assert.equal(SL.normalize({ input: { rcd: { show: true, type: 'Диф. автомат' } } }).input.rcd.designation, 'QFD1', 'differential automaton gets QFD1 default designation');
assert.equal(SL.normalize({ input: { rcd: { show: true, type: 'Диф. автомат' } } }).input.rcd.curve, 'C', 'differential automaton gets C characteristic by default');
assert.equal(SL.normalize({ input: { rcd: { show: true, type: 'УЗО', showInputBreaker: false, curve: 'C' } } }).input.rcd.showInputBreaker, true, 'УЗО always keeps separate QF1');
assert.equal(SL.normalize({ input: { rcd: { show: true, type: 'УЗО', showInputBreaker: false, curve: 'C' } } }).input.rcd.curve, '', 'УЗО drops breaker characteristic');
assert.equal(def.groups[0].standard, 'ГОСТ IEC 60898-1-2020');
assert.equal(SL.defaultStandard('Диф. автомат'), 'ГОСТ IEC 61009-1-2020');
assert.equal(SL.defaultStandard(''), 'ТУ изготовителя');
assert.equal(SL.defaultStandard('Выключатель нагрузки'), 'ТУ изготовителя');
assert.equal(SL.productName('Щит распределительный. Схема электрическая однолинейная'), 'Щит распределительный');
assert.equal(SL.productName('Щит <тест> & проверка'), 'Щит <тест> & проверка');
assert.equal(SL.productName('Щитовая схема управления'), 'Щитовая схема управления', 'word "схема" inside a product phrase is kept');
assert.equal(SL.surnameOnly('Иванов Иван Иванович'), 'Иванов', 'scheme profile uses only surname from full name');
assert.equal(SL.surnameOnly('Петров И.И.'), 'Петров', 'scheme profile drops initials if present');
assert.equal(SL.surnameOnly('  Сидорова  '), 'Сидорова');
assert.equal(SL.surnameOnly(''), '');
assert.match(def.signatures.developer.date, /^\d{2}\.\d{2}\.\d{4}$/, 'developer date is prefilled with the current date');
assert.deepEqual(def.signatures, {
  developer: { surname: '', date: def.signatures.developer.date }, checker: { surname: '', date: '' },
  techControl: { surname: '', date: '' }, normControl: { surname: '', date: '' },
  approver: { surname: '', date: '' }
}, 'only developer date is prefilled; other signature dates stay empty');
assert.ok(!('mass' in def) && !('scale' in def), 'mass and scale are not part of scheme model');
assert.ok(!('mass' in SL.normalize({ mass: '12', scale: '1:2', groups: [] })) && !('scale' in SL.normalize({ mass: '12', scale: '1:2', groups: [] })), 'legacy mass/scale fields are ignored on import');
assert.equal(SL.normalize({ signatures: { developer: { surname: ' Иванов ', date: '30.12.26' }, checker: { surname: 'Петров', date: '31.12.26' } } }).signatures.developer.surname, 'Иванов');
assert.equal(def.groups.length, 3);
assert.deepEqual(def.groups.map(g => g.phase), ['L1', 'L2', 'L3']);
assert.deepEqual(def.groups.map(g => g.planNo), ['1', '2', '3']);
assert.equal(def.groups[0].powerKw, '0.80');
assert.equal(SL.inputDescriptor(def), '3NPE~ 50 Гц 230/400 В');
assert.equal(SL.inputPoles(def), 3);
assert.equal(SL.MAX_GROUPS, 60);
assert.equal(SL.maxGroups('A4', 'compact'), 60);
assert.equal(SL.maxGroups('A4', 'full'), 60);
assert.equal(SL.maxGroups('A3', 'full'), 60);
assert.equal(SL.maxGroups('A3', 'compact'), 60);
assert.equal(SL.FORMATS.A4P.w, 210);
assert.equal(SL.FORMATS.A4P.h, 297);
assert.equal(SL.maxGroups('A4P', 'full'), 60);
assert.equal(SL.maxGroups('A4P', 'compact'), 60);
assert.equal(SL.schemePageCount(SL.normalize({ format: 'A4', groups: Array.from({ length: 10 }, (_, i) => ({ designation: 'QF' + (i + 2) })) })), 2, 'A4 landscape paginates after 9 groups');
assert.equal(SL.schemePageCount(SL.normalize({ format: 'A4P', groups: Array.from({ length: 9 }, (_, i) => ({ designation: 'QF' + (i + 2) })) })), 2, 'book A4 paginates after 8 groups');
assert.equal(SL.schemePageCount(SL.normalize({ format: 'A3', groups: Array.from({ length: 25 }, (_, i) => ({ designation: 'QF' + (i + 2) })) })), 2, 'A3 paginates after 24 groups');
const bookNorm = SL.normalize({ format: 'A4P', frame: 'compact', groups: [] });
assert.equal(bookNorm.format, 'A4P');
assert.equal(bookNorm.frame, 'full', 'book A4 always uses full form 1 title block');
assert.deepEqual(SL.validate(def), []);

assert.equal(SL.normalize({ format: 'A1', groups: [] }).format, 'A4', 'unknown format falls back to A4');
assert.equal(SL.normalize({ frame: 'weird', groups: [] }).frame, 'compact');
const one = SL.normalize({ input: { phases: 1 } });
assert.equal(one.input.voltage, '230', 'single phase gets 230 V by default');
assert.equal(one.input.cable, 'ВВГнг(А)-LS 3×6');
assert.equal(SL.inputDescriptor(one), '1NPE~ 50 Гц 230 В');
assert.equal(SL.inputPoles(one), 1);
assert.equal(SL.inputDescriptor({ input: { phases: 3, voltage: '380', frequency: '50' } }), '3NPE~ 50 Гц 220/380 В');
const noPE = SL.normalize({ input: { phases: 3, showPE: false } });
assert.equal(SL.inputDescriptor(noPE), '3N~ 50 Гц 230/400 В');
assert.equal(SL.inputDescriptor({ input: { phases: 3, showN: false, showPE: false } }), '3~ 50 Гц 400 В');
assert.equal(SL.inputDescriptor({ input: { phases: 1, showPE: false } }), '1N~ 50 Гц 230 В');
assert.equal(SL.normalize({ groups: [{ designation: ' X1 ', rating: ' 16 ', cable: ' 3×2,5  ' }] }).groups[0].designation, 'X1');
assert.equal(SL.normalize({ groups: [{}, {}] }).groups.map(g => g.designation).join(','), 'QF2,QF3', 'empty designations are auto-numbered');
assert.deepEqual(SL.normalize({ groups: [{}, {}, {}, {}] }).groups.map(g => g.phase), ['L1', 'L2', 'L3', 'L1'], 'phases balance automatically');
assert.equal(SL.normalize({ input: { phases: 1 }, groups: [{ phase: 'L3', phases: 3 }] }).groups[0].phase, 'L1', 'single-phase groups are fixed to L1');
assert.equal(SL.normalize({ input: { phases: 1 }, groups: [{ phase: 'L3', phases: 3 }] }).groups[0].phases, 1, 'single-phase input forces 1-phase groups');
assert.equal(SL.normalize({ input: { phases: 3 }, groups: [{ phases: 3, phase: 'L2' }] }).groups[0].phase, 'L1-L3', 'three-phase group gets L1-L3');
assert.equal(SL.phaseLabel({ input: { phases: 3 } }, { phases: 3, phase: 'L1-L3' }), 'L1-L3');
assert.equal(SL.groupPoles({ phases: 3 }), 3);
assert.equal(SL.groupPoles({ phases: 1 }), 1);
const many = SL.normalize({ groups: Array.from({ length: 70 }, (_, i) => ({ load: 'G' + i })) });
assert.equal(many.groups.length, SL.MAX_GROUPS, 'groups are capped at 60');
assert.equal(SL.normalize({ groups: [{ id: 'same' }, { id: 'same' }] }).groups[1].id !== 'same', true, 'duplicate group IDs are repaired');
assert.equal(SL.defaultGroup(4, 3).designation, 'QF6');
assert.equal(SL.defaultGroup(1, 3).phase, 'L2');
assert.equal(SL.defaultGroup(1, 1).phase, 'L1');
assert.equal(SL.nextDesignation([{ designation: 'QF2' }, { designation: 'QF3' }]), 'QF4');
assert.equal(SL.nextDesignation([{ designation: 'QF2' }, { designation: 'QF4' }]), 'QF3');
assert.equal(SL.normalize({ input: { breaker: { designation: '' } } }).input.breaker.designation, 'QF1');

/* 2. Старые схемы без новых полей получают безопасные значения. */
const legacy = SL.normalize({ schemaVersion: 1, input: { phases: 3, voltage: '400', breaker: { designation: 'QF1', rating: '25', curve: 'C' } }, groups: [{ designation: 'QF2', rating: '16', curve: 'C', cable: 'ВВГнг 3×2,5', load: 'Розетки' }] });
assert.equal(legacy.schemaVersion, 3);
assert.deepEqual(legacy.signatures, {
  developer: { surname: '', date: '' }, checker: { surname: '', date: '' },
  techControl: { surname: '', date: '' }, normControl: { surname: '', date: '' },
  approver: { surname: '', date: '' }
}, 'legacy JSON receives empty fields for additional signature rows');
assert.equal(legacy.frame, 'compact');
assert.equal(legacy.elementsSheet, true);
assert.equal(legacy.panel.show, false);
assert.equal(legacy.input.showN, true);
assert.equal(legacy.input.showPE, true);
assert.equal(legacy.input.source, 'От ВРУ-1');
assert.equal(legacy.input.cable, 'ВВГнг(А)-LS 5×6');
assert.equal(legacy.input.breaker.type, 'ВА47-29');
assert.equal(legacy.input.breaker.standard, 'ГОСТ IEC 60898-1-2020');
assert.equal(legacy.input.rcd.show, false, 'legacy schema gets an optional disabled RCD');
assert.equal(legacy.input.rcd.designation, 'QD1');
assert.equal(legacy.input.rcd.showInputBreaker, true);
assert.equal(legacy.input.rcd.curve, '');
assert.equal(legacy.groups[0].standard, 'ГОСТ IEC 60898-1-2020');
assert.equal(legacy.groups[0].type, 'ВА47-29');
assert.equal(legacy.groups[0].phase, 'L1');
assert.equal(legacy.groups[0].planNo, '1');
assert.equal(legacy.groups[0].cosφ, '0.95');

/* 3. Расчёты мощности/тока и паспорт. */
assert.equal(SL.groupPower(def.groups[0]), 0.8);
assert.equal(Math.abs(SL.groupCurrent(def, def.groups[0]) - 3.662) < 0.01, true, 'group current is calculated from P, U and cosφ');
const manual = SL.groupCurrent(def, { powerKw: '0.8', currentA: '5', cosφ: '0.95' });
assert.equal(manual, 5, 'manual group current overrides calculation');
const metrics = SL.panelMetrics(def);
assert.equal(Math.abs(metrics.pu - 2.9) < 1e-9, true);
assert.equal(Math.abs(metrics.pp - 2.697) < 1e-9, true);
const three = SL.normalize({ input: { phases: 3, voltage: '400' }, groups: [{ phases: 3, powerKw: '3', cosφ: '1' }] });
assert.equal(Math.abs(SL.groupCurrent(three, three.groups[0]) - 4.3301) < 0.01, true, 'three-phase current uses sqrt(3)');

/* 4. Валидация: дубли, числа, лимиты формата/рамки. */
const dup = SL.normalize({ input: { breaker: { designation: 'QF1', rating: 'abc' } }, groups: [{ designation: 'QF1', rating: '16' }, { designation: 'QF2', rating: 'x', powerKw: 'abc', cosφ: '2', cableLength: 'x' }] });
const dupErrors = SL.validate(dup);
assert.ok(dupErrors.some(x => x.includes('Повторяются обозначения') && x.includes('QF1')));
assert.ok(dupErrors.some(x => x.includes('вводного автомата')));
assert.ok(dupErrors.some(x => x.includes('группы 2')));
assert.ok(dupErrors.some(x => x.includes('Мощность группы 2')));
assert.ok(dupErrors.some(x => x.includes('cosφ группы 2')));
assert.ok(dupErrors.some(x => x.includes('Длина кабеля группы 2')));
assert.deepEqual(SL.validate({ format: 'A4', frame: 'compact', groups: [{ designation: 'QF2', rating: '16,5', powerKw: '0,8', cosφ: '0.95' }] }), [], 'decimal comma is accepted');
const tenA4 = SL.validate({ format: 'A4', frame: 'compact', groups: Array.from({ length: 10 }, (_, i) => ({ designation: 'QF' + (i + 2), rating: '10' })) });
assert.deepEqual(tenA4, [], 'A4 landscape accepts 10 groups on two sheets');
const fullA4 = SL.validate({ format: 'A4', frame: 'full', groups: Array.from({ length: 9 }, (_, i) => ({ designation: 'QF' + (i + 2), rating: '10' })) });
assert.deepEqual(fullA4, [], 'A4 landscape supports full form 1 and 9 groups on one sheet');
assert.deepEqual(SL.validate({ format: 'A3', frame: 'full', groups: Array.from({ length: 24 }, (_, i) => ({ designation: 'QF' + (i + 2), rating: '10' })) }), [], 'A3 allows 24 groups');
assert.deepEqual(SL.validate({ format: 'A4P', groups: Array.from({ length: 9 }, (_, i) => ({ designation: 'QF' + (i + 2), rating: '10' })) }), [], 'book A4 accepts 9 groups on two sheets');
const badDates = SL.validate({ signatures: {
  developer: { date: '32.13.26' }, checker: { date: '29.02.25' },
  techControl: { date: '1.1.2026' }, normControl: { date: '31.04.2026' }, approver: { date: 'bad' }
} });
assert.ok(badDates.some(x => x.includes('Дата разработавшего') && x.includes('ДД.ММ.ГГ')));
assert.ok(badDates.some(x => x.includes('Дата проверившего') && x.includes('ДД.ММ.ГГ')));
assert.ok(badDates.some(x => x.includes('Дата тех. контроля')));
assert.ok(badDates.some(x => x.includes('Дата нормоконтроля')));
assert.ok(badDates.some(x => x.includes('Дата утвердившего')));
assert.deepEqual(SL.validate({ signatures: {
  developer: { surname: 'Иванов И.И.', date: '29.02.2024' },
  checker: { surname: 'Петров П.П.', date: '01.03.2026' },
  techControl: { surname: '', date: '' }, normControl: { surname: '', date: '' }, approver: { surname: '', date: '' }
} }), [], 'valid leap date with full year and empty optional rows are accepted');
assert.deepEqual(SL.validate({ signatures: { developer: { surname: 'Иванов', date: '29.02.24' }, checker: { surname: '', date: '' } } }), [], 'valid short leap date is still accepted');

/* 5. JSON: экспорт, импорт и ошибки. */
const json = SL.exportJson(def);
assert.equal(JSON.parse(json).schemaVersion, 3);
const imported = SL.importJson(json);
assert.equal(imported.ok, true);
assert.deepEqual(imported.scheme, SL.normalize(def));
assert.equal(SL.importJson('{bad').ok, false);
assert.match(SL.importJson('{bad').error, /JSON/);
assert.equal(SL.importJson('[]').ok, false);
assert.match(SL.importJson(JSON.stringify({ schemaVersion: 1 })).error, /групп/);
assert.equal(SL.importJson(JSON.stringify({ schemaVersion: 99, groups: [] })).ok, false, 'future schema version is rejected');
assert.equal(SL.importJson('x'.repeat(SL.MAX_FILE_BYTES + 1)).ok, false, 'oversized JSON is rejected');
assert.equal(SL.importJson(JSON.stringify({ schemaVersion: 2, groups: [] })).ok, true, 'old JSON is still accepted and migrated');

/* 6. SVG одного листа: рамка, компактная/полная надпись, таблица, паспорт, N/PE, 1–3 фазы. */
const scheme = SL.normalize({
  format: 'A4', frame: 'compact',
  title: 'Щит <тест> & проверка',
  code: 'ЭА-01', organization: 'ООО "Ромашка"', litera: 'О',
  panel: { show: false, designation: 'ЩР-1', type: 'ЩРн-36', demandFactor: '0.93', cosφ: '0.95' },
  input: { phases: 3, voltage: '400', frequency: '50', source: 'От ТП-1', cable: 'ВВГнг 5×10', showN: true, showPE: true, breaker: { designation: 'QF1', type: 'ВА47-29', rating: '25', curve: 'C' } },
  groups: [
    { planNo: '1', designation: 'QF2', type: 'ВА47-29', rating: '16', curve: 'C', phases: 1, phase: 'L1', cable: 'ВВГнг 3×2,5', cableLength: '15', laying: 'В лотке', load: 'Розетки', powerKw: '0.8', cosφ: '0.95', note: 'Кухня' },
    { planNo: '2', designation: 'QF3', type: 'Диф. автомат', rating: '10', curve: 'B', phases: 1, phase: 'L2', cable: 'ВВГнг 3×1,5', load: 'Освещение', powerKw: '0.4', cosφ: '0.95' },
    { planNo: '3', designation: 'QF4', type: 'ВА47-29', rating: '16', curve: 'C', phases: 3, phase: 'L1-L3', cable: 'ВВГнг 5×2,5', load: 'Вентиляция', powerKw: '2.2', cosφ: '0.9' }
  ]
});
const svg = SL.renderSvg(scheme);
assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
assert.ok(svg.includes('viewBox="0 0 297 210"') && svg.includes('width="297mm"') && svg.includes('height="210mm"'));
assert.ok(svg.includes('<rect x="20" y="5" width="272" height="200"'), 'GOST frame with 20 mm left margin exists');
assert.ok(svg.includes('ЭА-01') && svg.includes('Щит распределительный') === false, 'compact title block shows code');
assert.ok(svg.includes('Щит &lt;тест&gt; &amp; проверка'), 'compact title block keeps escaped title');
assert.ok(svg.includes('Изм.') && svg.includes('№ докум.') && svg.includes('Лист'), 'compact title block has change table and sheet');
assert.ok(!svg.includes('Разраб.') && !svg.includes('Пров.'), 'compact form 2a has no signature rows');
assert.ok(!svg.includes('Масштаб') && !svg.includes('ООО &quot;Ромашка&quot;'), 'compact title block omits full-form fields');
assert.ok(svg.includes('Ввод 3NPE~ 50 Гц 230/400 В'), 'input current type and voltage are shown in phase/line order');
assert.ok(svg.includes('От ТП-1') && svg.includes('ВВГнг 5×10'), 'input source and cable are shown');
assert.ok(svg.includes('QF1') && svg.includes('3P · C25'), 'input breaker designation, poles and rating');
assert.ok(svg.includes('>L1<') && svg.includes('>L2<') && svg.includes('>L3<') && svg.includes('>N<') && svg.includes('>PE<'), 'separate L1/L2/L3, N and PE busbars are labeled');
assert.ok(!svg.includes('L1 L2 L3'), 'phase buses are not merged into one line');
assert.ok(svg.includes('QF2') && svg.includes('1P · C16') && svg.includes('L11'), 'single-phase group and outgoing circuit label are rendered');
assert.ok(svg.includes('QF4') && svg.includes('3P · C16') && svg.includes('L1-L3') && svg.includes('L13/L23/L33'), 'three-phase group is rendered as 3P with three outgoing circuit labels');
assert.ok(svg.includes('ВВГнг 3×2,5 · L=15 м · В лотке'), 'cable label includes length and laying');
assert.ok(!svg.includes('NaN') && !svg.includes('undefined'), 'SVG has no invalid coordinates or labels');
/* Основная надпись компактная 185×15 в правом нижнем углу. */
assert.ok(svg.includes('<rect x="107" y="190" width="185" height="15"'), 'compact title block is 185×15 at bottom right');
assert.ok(/<text[^>]*>Листов<\/text>/.test(svg) && svg.includes('<text x="287" y="202.4" font-size="4" text-anchor="middle" fill="#000">1</text>'), 'compact form 2a always shows Лист/Листов with 1 for single sheet');
/* Таблица потребителей внизу листа. */
for (const t of ['Ввод', '№ по плану', 'Аппарат', 'Фаза', 'Потребитель', 'P, кВт', 'I, А']) assert.ok(svg.includes('>' + t + '<'), 'consumer table row missing: ' + t);
assert.ok(svg.includes('Ввод QF1') && svg.includes('ВА47-29'), 'table input row includes QF1 and its type');
const tableRect = svg.match(/<rect x="25" y="([0-9.]+)" width="267" height="([0-9.]+)"/);
assert.ok(tableRect, 'consumer table rectangle exists');
assert.ok(Math.abs((190 - (Number(tableRect[1]) + Number(tableRect[2]))) - 12) < 0.05, 'gap between consumer table and title block is 12 mm');
assert.ok(svg.includes('Розетки') && svg.includes('ВА47-29') && svg.includes('Диф. автомат') && svg.includes('Вентиляция'), 'consumer table contains group data');
assert.ok(svg.includes('data-scheme-note="1"') && svg.includes('ГОСТ 2.709-89') && svg.includes('ГОСТ 21.613-2014') && svg.includes('ЭА-01 ПЭ3'), 'scheme field explains circuit designations, cable journal and PE3 document link');
assert.ok(svg.includes('0,80') && svg.includes('1,50') === false && svg.includes('3,66'), 'consumer table shows power and computed current');
/* Толщины: линии 0,4; шины 0,8; без разнобоя внутри УГО. */
assert.ok(svg.includes('stroke-width="0.4"') && svg.includes('stroke-width="0.8"'));
assert.ok(!svg.includes('stroke-width="1.2"') && !svg.includes('stroke-width="0.55"') && !svg.includes('stroke-width="0.5"'));
/* Точки ответвлений: каждая группа подключена к своей фазной шине, N и PE. */
assert.equal((svg.match(/r="0\.65" fill="#000"/g) || []).length, 11, 'junction dots are drawn on each connected bus');
/* Мостики пересечений на шинах и вводных линиях. */
assert.ok((svg.match(/A 1\.2 1\.2 0 0 1/g) || []).length >= 19, 'bus crossing hops are drawn');
/* УГО автоматов: 3 полюса QF1 + 2 однофазных + 3 полюса трёхфазной группы. */
assert.equal((svg.match(/data-breaker-contact="1"/g) || []).length, 8, 'each breaker pole has a stepped moving contact');
assert.equal((svg.match(/data-breaker-step="1"/g) || []).length, 8, 'the rectangular step is closed by the moving-contact line');
assert.equal((svg.match(/data-pole-link="1"/g) || []).length, 2, 'multi-pole breakers have a mechanical link');
assert.ok(svg.includes('→') && svg.includes('L1 → L11'), 'circuit designations differ before and after the breaker');
assert.ok(svg.includes('ВА47-29') && svg.includes('QF1'), 'input breaker type is shown');
assert.equal((svg.match(/data-pole-tick="1"/g) || []).length, 2, 'pole ticks are drawn only on single-line 1P breakers');
assert.equal((svg.match(/data-pin="1"/g) || []).length, 8, 'breaker pin 1 labels are present');
assert.equal((svg.match(/data-pin="2"/g) || []).length, 8, 'breaker pin 2 labels are present');
/* Механическая связь: штрихи равной длины, концы совпадают с крайними
 * точками контура подвижных контактов, каждый контакт полюса лежит на штрихе. */
const mechLinks = [...svg.matchAll(/<line\b([^>]*data-pole-link="1"[^>]*)\/>/g)].map(m => attrsOf(m[1]));
assert.equal(mechLinks.length, 2, 'multi-pole breakers have a mechanical link');
const contactPoles = [...svg.matchAll(/<path\b([^>]*data-breaker-contact="1"[^>]*)\/>/g)].map(m => {
  const at = attrsOf(m[1]);
  const segs = parsePathSegments(at.d, 0.4);
  const last = segs[segs.length - 1];
  return { x: last.x2, yTop: last.y2 - 10, segs: segs };
});
const stepLines = [...svg.matchAll(/<line\b([^>]*data-breaker-step="1"[^>]*)\/>/g)].map(m => attrsOf(m[1])).map(a => ({
  x1: Number(a.x1), y1: Number(a.y1), x2: Number(a.x2), y2: Number(a.y2)
}));
const poleGroups = new Map();
for (const p of contactPoles) {
  const key = p.yTop.toFixed(2);
  if (!poleGroups.has(key)) poleGroups.set(key, []);
  poleGroups.get(key).push(p.x);
}
const multiPoleGroups = [];
for (const [key, xs] of poleGroups) {
  const sorted = xs.slice().sort((a, b) => a - b);
  let cluster = [sorted[0]];
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] - sorted[i - 1] <= 7) cluster.push(sorted[i]);
    else { if (cluster.length > 1) multiPoleGroups.push({ yTop: Number(key), xs: cluster }); cluster = [sorted[i]]; }
  }
  if (cluster.length > 1) multiPoleGroups.push({ yTop: Number(key), xs: cluster });
}
assert.equal(multiPoleGroups.length, 2, 'QF1 and the 3P group have movable contacts');
function lineCrossX(l, y) {
  if (Math.abs(l.y1 - l.y2) < 1e-9 || (l.y1 - y) * (l.y2 - y) > 0) return null;
  return l.x1 + (l.x2 - l.x1) * (y - l.y1) / (l.y2 - l.y1);
}
for (const { yTop, xs } of multiPoleGroups) {
  const yLink = yTop + 7.0;
  const poles = contactPoles.filter(p => Math.abs(p.yTop - yTop) < 0.02 && xs.some(x => Math.abs(x - p.x) < 0.02));
  const crossings = [];
  for (const p of poles) {
    for (const seg of p.segs) {
      const cx = lineCrossX(seg, yLink);
      if (cx !== null) crossings.push(cx);
    }
  }
  const minPoleX = xs[0], maxPoleX = xs[xs.length - 1];
  for (const l of stepLines) {
    const cx = lineCrossX(l, yLink);
    if (cx !== null && cx >= minPoleX - 4 && cx <= maxPoleX + 1) crossings.push(cx);
  }
  crossings.sort((a, b) => a - b);
  assert.equal(crossings.length, xs.length * 2, 'each pole has two moving-contact crossings with the link line');
  const link = mechLinks.find(l => Math.abs(Number(l.y1) - yLink) < 0.02 && Math.abs(Number(l.y2) - yLink) < 0.02);
  assert.ok(link, 'mechanical link exists for each multi-pole apparatus');
  const lx1 = Number(link.x1), lx2 = Number(link.x2);
  assert.ok(Math.abs(lx1 - crossings[0]) < 0.02 && Math.abs(lx2 - crossings[crossings.length - 1]) < 0.02, 'link spans first-to-last moving-contact crossing without overhang');
  const dashes = String(link['stroke-dasharray'] || '').trim().split(/\s+/).map(Number);
  assert.equal(dashes.length, 2, 'link uses a single repeated dash/gap pair');
  assert.ok(Math.abs(dashes[1] - 0.7) < 1e-6 && dashes[0] >= 0.8, 'link has equal normalized dashes of at least 0.8 mm and 0.7 mm gaps');
  const period = dashes[0] + dashes[1];
  for (const c of crossings) {
    if (Math.abs(c - lx1) < 0.02 || Math.abs(c - lx2) < 0.02) continue;
    const local = ((c - lx1) % period + period) % period;
    assert.ok(local > 0.25 && local < dashes[0] - 0.25, 'every interior moving-contact crossing lands inside a dash, not on a gap');
  }
}
assert.ok(!svg.includes('stroke-dasharray="1.5 1"'), 'old 1.5 mm link dashes are gone');
/* Подписи цепей и N/PE слева от вертикальных линий и выше наконечников стрелок. */
const nText = svg.match(/<text x="([0-9.]+)" y="([0-9.]+)"[^>]*data-wire-label="N"[^>]*>N<\/text>/);
const peText = svg.match(/<text x="([0-9.]+)" y="([0-9.]+)"[^>]*data-wire-label="PE"[^>]*>PE<\/text>/);
const cText = svg.match(/<text x="([0-9.]+)" y="([0-9.]+)"[^>]*data-wire-label="circuit"[^>]*>L11<\/text>/);
assert.ok(nText && peText && cText, 'wire labels are marked for geometry checks');
assert.ok(Number(nText[1]) <= 92.2 - 0.8, 'N label is left of its vertical line');
assert.ok(Number(peText[1]) <= 88.8 - 0.8, 'PE label is left of its vertical line');
assert.ok(Number(cText[1]) <= 97.0 - 0.8, 'circuit label is left of the vertical line');
const arrowTip = svg.match(/<path d="M 95\.5 91\.6 L 97 94 L 98\.5 91\.6"/);
assert.ok(arrowTip, 'phase arrow path exists');
for (const label of [nText, peText, cText]) assert.ok(Number(label[2]) <= 91.6 - 0.5, 'wire label baseline is above the arrowhead top');
assert.ok(nText[0].includes('text-anchor="end"') && peText[0].includes('text-anchor="end"'), 'wire labels are anchored to the left');
const wireTextObjects = svgTexts(svg).filter(t => t.attrs['data-wire-label']);
const wireOffsets = wireTextObjects.map(t => {
  const linesRight = svgSegments(svg).filter(seg => Math.abs(seg.x1 - seg.x2) < 0.01 &&
    seg.x1 >= t.x - 0.01 && Math.min(seg.y1, seg.y2) < t.y + 0.6 && Math.max(seg.y1, seg.y2) > t.y - 1.8);
  return Number(Math.min(...linesRight.map(seg => seg.x1 - t.x)).toFixed(3));
});
assert.ok(wireOffsets.length > 0 && Math.max(...wireOffsets) - Math.min(...wireOffsets) < 0.01, 'PE, N and circuit labels share the same offset from their vertical lines');
/* Вывод 2 автомата подписан ниже ступеньки, чтобы не наезжать на соседний полюс. */
const pin1 = svg.match(/<text x="([0-9.]+)" y="([0-9.]+)"[^>]*data-pin="1">1<\/text>/);
const pin2 = svg.match(/<text x="([0-9.]+)" y="([0-9.]+)"[^>]*data-pin="2">2<\/text>/);
assert.ok(pin1 && pin2 && Number(pin2[2]) - Number(pin1[2]) >= 10, 'pin 2 label sits below the breaker symbol');
assert.ok(Number(pin1[1]) > 31 && Number(pin1[1]) < 33 && Number(pin2[1]) > 31 && Number(pin2[1]) < 33, 'pin labels sit to the right of the first pole line');
const pinTexts = svgTexts(svg).filter(t => t.attrs['data-pin']);
const pinOffsets = pinTexts.map(t => {
  const linesAtY = svgSegments(svg).filter(seg => Math.abs(seg.x1 - seg.x2) < 0.01 &&
    Math.min(seg.y1, seg.y2) < t.y + 0.6 && Math.max(seg.y1, seg.y2) > t.y - 1.8);
  const nearest = Math.min(...linesAtY.map(seg => Math.abs(t.x - seg.x1)));
  return Number(nearest.toFixed(3));
});
assert.ok(pinOffsets.length > 0 && Math.max(...pinOffsets) - Math.min(...pinOffsets) < 0.01, 'pin labels 1 and 2 share the same offset from their pole line');

/* Паспорт щита появляется только по флажку. */
assert.ok(!svg.includes('Паспорт щита'));
const withPassport = SL.normalize(Object.assign({}, scheme, { panel: { show: true, designation: 'ЩР-1', type: 'ЩРн-36', demandFactor: '0.93', cosφ: '0.95' } }));
const pSvg = SL.renderSvg(withPassport);
assert.ok(pSvg.includes('Паспорт щита: ЩР-1 (ЩРн-36)') && pSvg.includes('Pу = 3,40 кВт') && pSvg.includes('Pр = 3,16 кВт') && pSvg.includes('cosφ = 0,95'), 'optional panel passport shows calculated metrics');
assert.ok(pSvg.includes('Iр = 4,8 А'), 'panel current matches Pр, U and cosφ');

/* N/PE по выбору. */
const noPeScheme = SL.normalize(Object.assign({}, scheme, { input: Object.assign({}, scheme.input, { showPE: false }) }));
const noPeSvg = SL.renderSvg(noPeScheme);
assert.ok(noPeSvg.includes('Ввод 3N~ 50 Гц 230/400 В') && noPeSvg.includes('>N<') && !noPeSvg.includes('>PE<'), 'PE can be hidden');
assert.equal((noPeSvg.match(/r="0\.65" fill="#000"/g) || []).length, 8, 'junction dots match the remaining buses when PE is hidden');
const noBarsScheme = SL.normalize(Object.assign({}, scheme, { input: Object.assign({}, scheme.input, { showN: false, showPE: false }) }));
const noBarsSvg = SL.renderSvg(noBarsScheme);
assert.ok(noBarsSvg.includes('Ввод 3~ 50 Гц 400 В') && !noBarsSvg.includes('>N<') && !noBarsSvg.includes('>PE<'), 'N and PE can be hidden together');
assert.equal((noBarsSvg.match(/r="0\.65" fill="#000"/g) || []).length, 5, 'junction dots match phase-only groups');

/* Однофазный ввод. */
const oneSvg = SL.renderSvg(SL.normalize({ input: { phases: 1, voltage: '230' }, groups: [{ designation: 'QF2', rating: '16', curve: 'C', phases: 3, cable: 'ВВГнг 3×1,5', load: 'Свет' }] }));
assert.ok(oneSvg.includes('Ввод 1NPE~ 50 Гц 230 В') && oneSvg.includes('1P · C16'), 'single-phase input and group are 1P');
assert.ok(oneSvg.includes('>L<') && oneSvg.includes('>N<') && oneSvg.includes('>PE<'), 'single-phase bus is L with N and PE');
assert.ok(!oneSvg.includes('>L2<') && !oneSvg.includes('>L3<'), 'single-phase scheme has no L2/L3 busbars');

/* УЗО / дифавтомат после ввода: необязательный аппарат на фазных проводниках. */
const rcdInput = {
  show: true, designation: 'QD1', type: 'УЗО', rating: '40', leakage: '30', standard: 'ГОСТ IEC 61008-1-2020'
};
const rcdScheme = SL.normalize(Object.assign({}, scheme, { input: Object.assign({}, scheme.input, { rcd: rcdInput }) }));
const rcdSvg = SL.renderSvg(rcdScheme);
assert.ok(rcdSvg.includes('>QD1<') && rcdSvg.includes('>УЗО<') && rcdSvg.includes('3P+N · 40 А · IΔn 30 мА'), 'RCD is drawn after input with rating and leakage');
assert.equal((rcdSvg.match(/data-pole-link="1"/g) || []).length, 3, 'RCD gets its own mechanical link on three phase poles');
assert.equal((rcdSvg.match(/data-rcd-oval="1"/g) || []).length, 1, 'RCD/differential device has the differential-current oval');
assert.equal((rcdSvg.match(/data-breaker-contact="1"/g) || []).length, 12, 'RCD switches N as a fourth pole alongside three phases');
const rcdLink = [...rcdSvg.matchAll(/<line\b([^>]*data-pole-link="1"[^>]*)\/>/g)].map(m => attrsOf(m[1])).find(l => Number(l.x1) < 24.5);
assert.ok(rcdLink && Number(rcdLink.x2) > 41, 'RCD mechanical link spans the N pole and all phase poles');
assert.ok(rcdSvg.includes('QD — устройство защитного отключения') && rcdSvg.includes('овал — трансформатор дифференциального тока'), 'scheme explains QD code and oval legend');
assert.ok(rcdSvg.includes('QD1 УЗО 3P+N 40 А IΔn 30 мА'), 'consumer table input row includes RCD designation, rating and leakage');
assert.ok(rcdSvg.indexOf('>QD1<') > 0 && rcdSvg.includes('Ввод'), 'RCD is shown below input');
const rcdRows = SL.elementRows(rcdScheme);
assert.deepEqual(rcdRows.map(r => r.pos), ['QD1', 'QF1', 'QF2', 'QF3', 'QF4'], 'PE3 includes the optional RCD row in position order');
assert.equal(rcdRows.find(r => r.pos === 'QD1').name, 'УЗО 40 А IΔn 30 мА (ГОСТ IEC 61008-1-2020)');
assert.equal(rcdRows.find(r => r.pos === 'QD1').note, 'После ввода, 3P+N');
const diffRcd = Object.assign({}, rcdInput, { designation: 'QFD1', type: 'Диф. автомат', standard: 'ГОСТ IEC 61009-1-2020' });
const diffScheme = SL.normalize(Object.assign({}, rcdScheme, { input: Object.assign({}, rcdScheme.input, { rcd: diffRcd }) }));
const diffRows = SL.elementRows(diffScheme);
assert.equal(diffRows.find(r => r.pos === 'QFD1').name, 'Диф. автомат 40 А C IΔn 30 мА (ГОСТ IEC 61009-1-2020)', 'differential breaker uses the same optional block');
const diffSvg = SL.renderSvg(diffScheme);
assert.ok(diffSvg.includes('>Диф. автомат<') && diffSvg.includes('QFD — дифференциальный автомат') && diffSvg.includes('3P+N · C40 · IΔn 30 мА') && diffSvg.includes('QFD1 Диф. автомат 3P+N 40 А C IΔn 30 мА'), 'differential breaker is shown on scheme, legend and input table row');
assert.ok(diffSvg.includes('>QF1<'), 'by default separate input breaker QF1 remains visible');
const rcdDup = SL.normalize({ input: { rcd: { show: true, designation: 'QF1' } }, groups: [] });
assert.ok(SL.validate(rcdDup).some(e => e.includes('Повторяются обозначения') && e.includes('QF1')), 'duplicate RCD designation is rejected');
const rcdBad = SL.normalize({ input: { rcd: { show: true, rating: 'abc', leakage: 'x' } }, groups: [] });
assert.ok(SL.validate(rcdBad).some(e => e.includes('Номинал УЗО/дифавтомата')) && SL.validate(rcdBad).some(e => e.includes('Дифференциальный ток УЗО/дифавтомата')), 'RCD rating and leakage are validated');
const diffInputRcd = Object.assign({}, diffRcd, { showInputBreaker: false, rating: '32' });
const diffInputScheme = SL.normalize(Object.assign({}, scheme, { input: Object.assign({}, scheme.input, { rcd: diffInputRcd }) }));
assert.equal(SL.rcdReplacesInput(diffInputScheme), true, 'differential breaker can replace input breaker');
assert.equal(SL.rcdReplacesInput(diffScheme), false, 'RCD/diff after QF1 does not replace breaker');
const diffInputSvg = SL.renderSvg(diffInputScheme);
assert.ok(!diffInputSvg.includes('>QF1<') && diffInputSvg.includes('>QFD1<'), 'hidden QF1 is not drawn, QFD1 sits at input');
assert.ok(diffInputSvg.includes('3P+N · C32 · IΔn 30 мА'), 'input differential breaker label includes rating, curve and leakage');
assert.ok(diffInputSvg.includes('Ввод QFD1') && diffInputSvg.includes('Диф. автомат') && !diffInputSvg.includes('Ввод QF1'), 'consumer table input row shows QFD1 instead of QF1');
const diffInputRows = SL.elementRows(diffInputScheme);
assert.ok(!diffInputRows.some(r => r.pos === 'QF1') && diffInputRows.some(r => r.pos === 'QFD1'), 'PE3 omits hidden QF1 and includes QFD1');
assert.equal(diffInputRows.find(r => r.pos === 'QFD1').name, 'Диф. автомат 32 А C IΔn 30 мА (ГОСТ IEC 61009-1-2020)');
assert.equal(diffInputRows.find(r => r.pos === 'QFD1').note, 'Ввод, 3P+N');
assert.equal(textStrokeOverlapCount(diffInputSvg), 0);
assert.equal(textOverlapCount(diffInputSvg), 0);
const hiddenQf1Dup = SL.normalize({ input: { breaker: { designation: 'QF10' }, rcd: { show: true, type: 'Диф. автомат', showInputBreaker: false, designation: 'QFD1' } }, groups: [{ designation: 'QF10' }] });
assert.ok(!SL.validate(hiddenQf1Dup).some(e => e.includes('Повторяются обозначения')), 'hidden QF1 is ignored by duplicate check');
const shownQf1Dup = SL.normalize({ input: { breaker: { designation: 'QF10' }, rcd: { show: true, type: 'Диф. автомат', showInputBreaker: true, designation: 'QFD1' } }, groups: [{ designation: 'QF10' }] });
assert.ok(SL.validate(shownQf1Dup).some(e => e.includes('Повторяются обозначения')), 'shown QF1 still participates in duplicate check');
const rcdListSvg = SL.renderElementListSvg(rcdScheme);
assertListGeometry(rcdListSvg, 'PE3 with RCD', rcdRows.length);
assert.equal(textStrokeOverlapCount(rcdListSvg), 0);
assert.equal(textOverlapCount(rcdListSvg), 0);

/* Полная надпись (форма 1) и A3. */
const fullSvg = SL.renderSvg(SL.normalize(Object.assign({}, scheme, { frame: 'full', format: 'A3' })));
assert.ok(fullSvg.includes('viewBox="0 0 420 297"') && fullSvg.includes('width="420mm"'), 'A3 sheet is supported');
assert.ok(fullSvg.includes('<rect x="230" y="237" width="185" height="55"'), 'full title block is 185×55');
assert.ok(fullSvg.includes('Масштаб') && fullSvg.includes('Лит.') && fullSvg.includes('Листов'), 'full title block has full-form fields');
assert.ok(fullSvg.includes('Масса') && !fullSvg.includes('1:2'), 'mass and scale are not editable and render as dashes');
assert.ok(fullSvg.includes('<text x="402.5" y="287.2" font-size="5" text-anchor="middle" fill="#000">1</text>'), 'single-sheet scheme shows 1 in ЛИСТОВ even when PE3 document is enabled');
assert.ok(fullSvg.includes('ООО &quot;Ромашка&quot;'), 'full title block includes organization');

/* Книжный A4 (210×297): чистый ЕСКД, форма 1 у схемы, форма 2/2а у ПЭ3. */
const bookScheme = SL.normalize(Object.assign({}, scheme, { format: 'A4P', frame: 'compact' }));
const bookSvg = SL.renderSvg(bookScheme);
assert.ok(bookSvg.includes('viewBox="0 0 210 297"') && bookSvg.includes('width="210mm"') && bookSvg.includes('height="297mm"'), 'book A4 sheet is 210×297');
assert.ok(bookSvg.includes('<rect x="20" y="5" width="185" height="287"'), 'book A4 frame has 20/5 margins and 185×287 field');
assert.ok(bookSvg.includes('<rect x="20" y="237" width="185" height="55"'), 'book A4 scheme uses form 1 full width at y=237');
assert.ok(bookSvg.includes('Масштаб') && bookSvg.includes('Листов'), 'book A4 scheme title block is full form 1');
assert.ok(bookSvg.includes('Разраб.') && bookSvg.includes('Пров.') && bookSvg.includes('Т. контр.') && bookSvg.includes('Утв.'), 'form 1 includes standard staff rows');
const sigScheme = SL.normalize(Object.assign({}, bookScheme, {
  signatures: { developer: { surname: 'Иванов', date: '30.12.26' }, checker: { surname: 'Петров', date: '31.12.26' } }
}));
const sigBookSvg = SL.renderSvg(sigScheme);
const sigBookTexts = svgTexts(sigBookSvg).map(t => t.value);
for (const v of ['Иванов', '30.12.26', 'Петров', '31.12.26']) assert.ok(sigBookTexts.includes(v), 'form 1 signature value present: ' + v);
assert.equal(textStrokeOverlapCount(sigBookSvg), 0);
assert.equal(textOverlapCount(sigBookSvg), 0);
const sigListSvg = SL.renderElementListSvg(sigScheme);
assertPortraitListGeometry(sigListSvg, 'PE3 book A4 with signatures', SL.elementRows(sigScheme).length);
const sigListTexts = svgTexts(sigListSvg).map(t => t.value);
for (const v of ['Иванов', '30.12.26', 'Петров', '31.12.26']) assert.ok(sigListTexts.includes(v), 'form 2 PE3 signature value present: ' + v);
assert.ok(sigListSvg.includes('Лист') && sigListSvg.includes('Листов'), 'form 2 has sheet and total sheets fields');
assert.ok(sigListSvg.includes('<text x="177.5" y="275.2" font-size="2.3" text-anchor="middle" fill="#000">1</text>'), 'form 2 shows sheet 1');
assert.ok(sigListSvg.includes('<text x="195" y="275.2" font-size="2.3" text-anchor="middle" fill="#000">1</text>'), 'form 2 shows total sheets 1 even for single sheet');
const bookTable = consumerTableRect(bookSvg);
assert.ok(bookTable && Math.abs(bookTable.x - 20) < 0.01 && Math.abs(bookTable.w - 185) < 0.01, 'book A4 consumer table fills 185 mm field');
assert.ok(Math.abs((bookTable.y + bookTable.h) - 225) < 0.01 && Math.abs(237 - 225 - 12) < 0.01, 'book consumer table keeps 12 mm to form 1');
assertConsumerTableGrid(bookSvg, 'book A4', 210);
const bookNotes = svgTexts(bookSvg).filter(t => t.attrs['data-scheme-note']);
assert.equal(bookNotes.length, 4, 'book A4 scheme notes are placed on free field');
assert.ok(bookNotes.every(t => Math.abs(t.x - 107) < 0.01 && t.bbox && t.bbox[0] >= 20 && t.bbox[2] <= 205), 'book A4 notes stay in the right top zone inside frame');
assert.ok(Math.max(...bookNotes.map(t => t.bbox[3])) < 61.2, 'book A4 notes stay above buses/input zone');
const bookPanelScheme = SL.normalize(Object.assign({}, bookScheme, { panel: { show: true, designation: 'ЩР-1', type: 'ЩРн-36', demandFactor: '0.93', cosφ: '0.95' } }));
const bookPanelSvg = SL.renderSvg(bookPanelScheme);
assert.ok(bookPanelSvg.includes('Паспорт щита: ЩР-1 (ЩРн-36)'));
assert.equal(textStrokeOverlapCount(bookPanelSvg), 0, 'book A4 passport + notes do not cross graphics');
assert.equal(textOverlapCount(bookPanelSvg), 0, 'book A4 passport + notes do not overlap each other');

const book8Groups = Array.from({ length: 8 }, (_, i) => ({
  planNo: String(i + 1), designation: 'QF' + (i + 2), type: 'ВА47-29', rating: '10', curve: 'C',
  phases: 1, phase: ['L1', 'L2', 'L3'][i % 3], cable: 'Кабель 3×1,5', load: 'Нагрузка ' + (i + 1), powerKw: '0.5', cosφ: '0.95'
}));
const book8Scheme = SL.normalize(Object.assign({}, bookScheme, { groups: book8Groups }));
assert.deepEqual(SL.validate(book8Scheme), [], 'book A4 fits 8 groups');
const book8Svg = SL.renderSvg(book8Scheme);
assert.ok(book8Svg.includes('QF9') && !book8Svg.includes('NaN'), 'book A4 renders 8 groups');
assert.ok(consumerTableRect(book8Svg).w === 185, 'book A4 8-group consumer table keeps 185 mm width');

const bookListSvg = SL.renderElementListSvg(bookScheme);
assertPortraitListGeometry(bookListSvg, 'PE3 book A4', SL.elementRows(bookScheme).length);
assert.ok(bookListSvg.includes('ЭА-01 ПЭ3') && bookListSvg.includes('Перечень элементов') && bookListSvg.includes('Щит &lt;тест&gt; &amp; проверка'), 'book PE3 form 2 shows designation and document title');
assert.ok(bookListSvg.includes('ГОСТ 2.709-89') && bookListSvg.includes('ГОСТ 21.613-2014'), 'book PE3 notes present under table');

const bookManyGroups = Array.from({ length: 24 }, (_, i) => ({
  designation: 'QF' + (i + 2), type: 'ВА47-29', rating: '10', curve: 'C', phases: 1,
  phase: ['L1', 'L2', 'L3'][i % 3], cable: 'Кабель 3×1,5', load: 'Нагрузка ' + (i + 1), powerKw: '0.5', cosφ: '0.95'
}));
const bookManyScheme = Object.assign({}, bookScheme, {
  groups: bookManyGroups,
  input: Object.assign({}, bookScheme.input, { rcd: { show: true, designation: 'QD1', type: 'УЗО', rating: '40', leakage: '30', standard: 'ГОСТ IEC 61008-1-2020' } })
});
assert.equal(SL.elementListPageCount(bookManyScheme), 1, 'book A4 PE3 fits 26 rows on one form 2 sheet');
const bookManyList = SL.renderElementListSvg(bookManyScheme);
assertPortraitListGeometry(bookManyList, 'PE3 book A4 26 rows', 26);
assert.ok(bookManyList.includes('QD1') && bookManyList.includes('IΔn 30 мА') && bookManyList.includes('ГОСТ IEC 61008-1-2020'), 'book PE3 identifies RCD with rating, leakage and standard');

/* Пустая схема и плотная схема. */
const emptySvg = SL.renderSvg({ format: 'A4', groups: [] });
assert.ok(emptySvg.includes('Добавьте отходящие группы') && emptySvg.includes('Группы не заданы'), 'empty groups show hints and empty table');
assert.ok(emptySvg.includes('>P, кВт<') && emptySvg.includes('>I, А<'), 'consumer table is present even with no groups');
const crowded = SL.defaultScheme();
for (let i = 3; i < 9; i++) crowded.groups.push({ designation: 'QF' + (i + 2), type: 'ВА47-29', rating: '10', curve: 'C', phases: 1, phase: ['L1', 'L2', 'L3'][i % 3], cable: 'Кабель 3×1,5', load: 'Нагрузка ' + i, powerKw: '0.5', cosφ: '0.95' });
const crowdedSvg = SL.renderSvg(crowded);
assert.ok(crowdedSvg.includes('QF10'), 'A4 renders 9 groups');
assert.ok(!crowdedSvg.includes('NaN'), 'crowded layout has valid coordinates');
const a3Svg = SL.renderSvg(Object.assign({}, crowded, { format: 'A3', frame: 'full', groups: Array.from({ length: 24 }, (_, i) => ({ designation: 'QF' + (i + 2), type: 'ВА47-29', rating: '10', curve: 'C', phases: 1, phase: ['L1', 'L2', 'L3'][i % 3], cable: 'Кабель 3×1,5', load: 'Нагрузка ' + i, powerKw: '0.5', cosφ: '0.95' })) }));
assert.ok(a3Svg.includes('QF25') && !a3Svg.includes('NaN'), 'A3 renders 24 groups');
assert.ok(a3Svg.includes('rotate(-90'), 'narrow consumer table uses vertical text');
/* Перечень элементов: отдельный документ ПЭ3 по ГОСТ 2.701-2008 (A4, форма 2а, своё обозначение). */
const rows = SL.elementRows(scheme);
assert.ok(rows.some(r => r.pos === 'QF1' && r.note === 'Ввод, 3P'), 'element list includes input breaker QF1');
assert.deepEqual(rows.map(r => r.pos), ['QF1', 'QF2', 'QF3', 'QF4'], 'element list is sorted top-down by position designation');
assert.ok(rows.every(r => !r.pos.startsWith('+') && !/^L\d/.test(r.pos) && r.pos !== 'N' && r.pos !== 'PE'), 'busbars are circuit designations, not element positions');
assert.equal(rows.find(r => r.pos === 'QF1').name, 'Автоматический выключатель ВА47-29 25 А C (ГОСТ IEC 60898-1-2020)');
assert.ok(rows.find(r => r.pos === 'QF3').name.includes('(ГОСТ IEC 61009-1-2020)'), 'differential breaker gets profile standard document');
const unknownRows = SL.elementRows(SL.normalize({ groups: [{ designation: 'QF9', type: 'Выключатель нагрузки', rating: '16' }] }));
assert.ok(unknownRows.find(r => r.pos === 'QF9').name.includes('(ТУ изготовителя)'), 'unknown apparatus type falls back to manufacturer TU');
assert.equal(SL.normalize({ input: { breaker: { type: 'Диф. автомат', standard: 'ГОСТ IEC 61009-1-2020' } } }).input.breaker.standard, 'ГОСТ IEC 61009-1-2020', 'standard document can be overridden');
const listSvg = SL.renderElementListSvg(scheme);
for (const h of ['Поз. обозначение', 'Наименование', 'Кол.', 'Примечание']) assert.ok(listSvg.includes('>' + h + '<'), 'element list header missing: ' + h);
assert.ok(listSvg.includes('viewBox="0 0 297 210"') && listSvg.includes('width="297mm"'), 'element list is a separate A4 document');
assert.ok(/<text[^>]*>Листов<\/text>/.test(listSvg), 'PE3 compact title block has Листов field');
assert.ok(listSvg.includes('<text x="277" y="202.4" font-size="4" text-anchor="middle" fill="#000">1</text>'), 'PE3 compact shows sheet 1');
assert.ok(listSvg.includes('<text x="287" y="202.4" font-size="4" text-anchor="middle" fill="#000">1</text>'), 'PE3 compact shows total sheets 1');
assert.ok(!listSvg.includes('Разраб.') && !listSvg.includes('Пров.'), 'landscape PE3 compact form 2a has no signature rows');
assert.ok(listSvg.includes('ЭА-01 ПЭ3') && listSvg.includes('<rect x="107" y="190" width="185" height="15"'), 'element list has own PE3 designation and form 2a title block');
assert.ok(listSvg.includes('Перечень элементов') && listSvg.includes('Щит &lt;тест&gt; &amp; проверка'), 'PE3 title block shows product name and document name');
assert.ok(listSvg.includes('Автоматический выключатель ВА47-29 25 А C (ГОСТ IEC 60898-1-2020)') && listSvg.includes('Ввод, 3P'), 'element list includes apparatus names with standard document');
assert.ok(listSvg.includes('L1 → L11') && listSvg.includes('Освещение'), 'element list note keeps consumer and circuit data');
assert.ok(!listSvg.includes('Лист 2') && listSvg.includes('Листов') && !listSvg.includes('Шина') && !listSvg.includes('>+L1<'), 'element list is standalone PE3 with sheets field and without busbars');
assert.ok(listSvg.includes('ГОСТ 2.709-89') && listSvg.includes('ГОСТ 21.613-2014'), 'element list notes explain circuit designations and cable journal');
assert.ok(!listSvg.includes('NaN') && !listSvg.includes('undefined'));
assert.equal(SL.elementListCode({ code: '' }), 'ПЭ3', 'empty code still gives PE3 designation');
assert.equal(SL.elementListCode({ code: 'ЭА.001' }), 'ЭА.001 ПЭ3', 'PE3 designation includes main document code');
assert.equal(SL.defaultStandard('ВА47-29'), 'ГОСТ IEC 60898-1-2020');
assert.equal(SL.defaultStandard('АВДТ32'), 'ГОСТ IEC 61009-1-2020');
assert.equal(SL.defaultStandard('УЗО'), 'ГОСТ IEC 61008-1-2020');
const numericRows = SL.elementRows(SL.normalize({ groups: [{ designation: 'QF10' }, { designation: 'QF2' }, { designation: 'QF3' }] }));
assert.deepEqual(numericRows.map(r => r.pos), ['QF1', 'QF2', 'QF3', 'QF10'], 'PE3 groups rows alphabetically and numerically (5.7.6)');
const letterRows = SL.elementRows(SL.normalize({ groups: [{ designation: 'XT2' }, { designation: 'A10' }, { designation: 'A2' }, { designation: 'QF10' }, { designation: 'B1' }] }));
assert.deepEqual(letterRows.map(r => r.pos), ['A2', 'A10', 'B1', 'QF1', 'QF10', 'XT2'], 'PE3 sorts by letter designation, then numerically inside the group (5.7.6)');

/* Геометрия таблицы ПЭ3: 185 мм, графы 20/110/10/45, строки 8 мм, зазор до надписи ≥12 мм. */
const listGeom = assertListGeometry(listSvg, 'PE3', rows.length);
assert.ok(listGeom.gap >= 12);
assert.ok(listSvg.includes('data-list-note="1"') && (listSvg.match(/data-list-note="1"/g) || []).length === 4, 'PE3 notes are split into readable lines on the last page');
const listOrdered = assertSvgTextOrder(listSvg, 'PE3');
assert.deepEqual(listOrdered.filter(t => ['Поз. обозначение', 'Наименование', 'Кол.', 'Примечание'].includes(t.value)).map(t => t.value), ['Поз. обозначение', 'Наименование', 'Кол.', 'Примечание'], 'each PE3 header is one text object');
const listPosOrder = listOrdered.map(t => t.value).filter(v => rows.some(r => r.pos === v));
assert.deepEqual(listPosOrder, rows.map(r => r.pos), 'PE3 table text objects follow element row order');
assert.equal(textStrokeOverlapCount(listSvg), 0, 'PE3 text does not cross table lines');
assert.equal(textOverlapCount(listSvg), 0, 'PE3 labels do not overlap each other');
assert.ok(minTextClearance(listSvg, () => true).min >= 1.0, 'PE3 text keeps at least 1 mm from table lines');

const defaultListSvg = SL.renderElementListSvg(def);
assert.ok(defaultListSvg.includes('>Щит распределительный<') && !svgTexts(defaultListSvg).some(t => t.value.includes('Схема электрическая')), 'PE3 title block shows product name without the scheme clause');
const emptyListPages = SL.renderElementListPages({ format: 'A4', groups: [] });
assert.equal(emptyListPages.length, 1, 'PE3 with no outgoing groups still has the input breaker row');
assertListGeometry(emptyListPages[0], 'PE3 empty', 1);
assert.equal(textStrokeOverlapCount(emptyListPages[0]), 0);
assert.equal(textOverlapCount(emptyListPages[0]), 0);

/* 24 отходящие группы + QF1 = 25 строк: 19 на первом листе, 6 на втором. */
const manyGroups = Array.from({ length: 24 }, (_, i) => ({
  designation: 'QF' + (i + 2), type: 'ВА47-29', rating: '10', curve: 'C', phases: 1,
  phase: ['L1', 'L2', 'L3'][i % 3], cable: 'Кабель 3×1,5', load: 'Нагрузка ' + i,
  powerKw: '0.5', cosφ: '0.95'
}));
const manyScheme = Object.assign({}, scheme, { groups: manyGroups });
assert.equal(SL.elementListPageCount(manyScheme), 2, 'PE3 paginates 25 rows across two A4 sheets');
const listPages = SL.renderElementListPages(manyScheme);
assert.equal(listPages.length, 2);
assertListGeometry(listPages[0], 'PE3 page 1', 19);
assertListGeometry(listPages[1], 'PE3 page 2', 6);
for (const [idx, pageSvg] of listPages.entries()) {
  assert.ok(pageSvg.includes('viewBox="0 0 297 210"') && pageSvg.includes('width="297mm"'), 'every PE3 continuation stays A4');
  for (const h of ['Поз. обозначение', 'Наименование', 'Кол.', 'Примечание']) assert.ok(pageSvg.includes('>' + h + '<'), 'PE3 header repeats on page ' + (idx + 1));
  assert.equal(textStrokeOverlapCount(pageSvg), 0, 'PE3 continuation text does not cross lines');
  assert.equal(textOverlapCount(pageSvg), 0, 'PE3 continuation labels do not overlap');
  assertSvgTextOrder(pageSvg, 'PE3 page ' + (idx + 1));
  assert.ok(pageSvg.includes('<text x="277" y="202.4" font-size="4" text-anchor="middle" fill="#000">' + (idx + 1) + '</text>'), 'PE3 title block shows sheet number');
  assert.ok(pageSvg.includes('<text x="287" y="202.4" font-size="4" text-anchor="middle" fill="#000">2</text>'), 'PE3 title block shows total sheets on every sheet');
  assert.ok(pageSvg.includes('ЭА-01 ПЭ3') && pageSvg.includes('Перечень элементов'));
  assert.ok(!pageSvg.includes('NaN') && !pageSvg.includes('undefined'));
  const pagePositions = [...pageSvg.matchAll(/<text\b[^>]*>(QF\d+)<\/text>/g)].map(m => m[1]);
  const expectedStart = idx === 0 ? 1 : 20;
  const expectedCount = idx === 0 ? 19 : 6;
  assert.deepEqual(pagePositions, Array.from({ length: expectedCount }, (_, k) => 'QF' + (expectedStart + k)), 'PE3 page ' + (idx + 1) + ' keeps row order');
}
assert.ok(listPages[0].includes('>QF19<') && !listPages[0].includes('>QF20<') && !listPages[0].includes('data-list-note'), 'first PE3 page ends at row 19 and has no notes');
assert.ok(listPages[1].includes('>QF20<') && listPages[1].includes('>QF25<') && !listPages[1].includes('>QF19<'), 'second PE3 page continues from row 20');
assert.equal((listPages[1].match(/data-list-note="1"/g) || []).length, 4, 'PE3 notes appear only on the last page');
assert.ok(listPages[1].includes('ГОСТ 2.709-89') && listPages[1].includes('ГОСТ 21.613-2014'), 'PE3 notes retain standards wording on continuation');
const listA3Scheme = SL.renderElementListPages(Object.assign({}, manyScheme, { format: 'A3', frame: 'full' }));
assert.equal(listA3Scheme.length, 2);
assert.ok(listA3Scheme.every(p => p.includes('viewBox="0 0 297 210"') && p.includes('width="297mm"')), 'PE3 stays A4 even for an A3 scheme with 24 groups');

/* 6a. Многолистовые схемы: автоматическая разбивка групп по листам. */
function makeSheetGroups(count){
  return Array.from({ length: count }, (_, i) => Object.assign(SL.defaultGroup(i, 3), {
    designation: 'QF' + (i + 2), planNo: String(i + 1), phases: 1,
    phase: ['L1', 'L2', 'L3'][i % 3], load: 'Нагрузка ' + (i + 1),
    powerKw: '0.5', cable: 'Кабель 3×1,5'
  }));
}
assert.equal(SL.schemePageCount(SL.normalize({ format: 'A4', groups: Array.from({ length: 60 }, (_, i) => ({ designation: 'QF' + (i + 2) })) })), 7, '60 groups fit in 7 A4 landscape sheets');
assert.equal(SL.schemePageCount(SL.normalize({ format: 'A4P', groups: Array.from({ length: 60 }, (_, i) => ({ designation: 'QF' + (i + 2) })) })), 8, '60 groups fit in 8 book A4 sheets');
assert.equal(SL.schemePageCount(SL.normalize({ format: 'A3', groups: Array.from({ length: 60 }, (_, i) => ({ designation: 'QF' + (i + 2) })) })), 3, '60 groups fit in 3 A3 sheets');

const multiA4 = SL.normalize(Object.assign({}, scheme, {
  format: 'A4', frame: 'compact',
  panel: { show: true, designation: 'ЩР-1', type: 'ЩРн-36', demandFactor: '0.93', cosφ: '0.95' },
  input: Object.assign({}, scheme.input, { rcd: { show: true, designation: 'QD1', type: 'УЗО', rating: '40', leakage: '30', standard: 'ГОСТ IEC 61008-1-2020' } }),
  groups: makeSheetGroups(20)
}));
assert.equal(SL.schemePageCount(multiA4), 3);
assert.deepEqual(SL.schemeGroupRange(multiA4, 1), { start: 9, count: 9, page: 1, pageCount: 3, capacity: 9 }, 'sheet 2 covers groups 10..18');
assert.deepEqual(SL.schemeGroupRange(multiA4, 2), { start: 18, count: 2, page: 2, pageCount: 3, capacity: 9 }, 'sheet 3 covers groups 19..20');
const multiA4Pages = SL.renderSchemePages(multiA4);
assert.equal(multiA4Pages.length, 3);
assert.equal(SL.renderSvg(multiA4), multiA4Pages[0], 'renderSvg remains first-sheet compatibility wrapper');
assert.ok(multiA4Pages[0].includes('Паспорт щита') && multiA4Pages[0].includes('data-scheme-note="1"') && multiA4Pages[0].includes('data-rcd-oval="1"') && multiA4Pages[0].includes('>QF1<'), 'first sheet keeps input, RCD, panel and notes');
for (let i = 1; i < multiA4Pages.length; i++) {
  const pg = multiA4Pages[i];
  assert.ok(pg.includes('Продолжение схемы') && pg.includes('Ввод — см. лист 1'), 'continuation sheet ' + (i + 1) + ' has continuation header and table note');
  assert.ok(!pg.includes('Паспорт щита') && !pg.includes('data-scheme-note') && !pg.includes('data-rcd-oval') && !pg.includes('>QF1<'), 'continuation sheet ' + (i + 1) + ' does not repeat input, panel, RCD or notes');
  assert.ok(pg.includes('Лист') && pg.includes('Листов'), 'continuation sheet ' + (i + 1) + ' has sheet counters');
}
assert.ok(multiA4Pages[0].includes('>QF10<') && !multiA4Pages[0].includes('>QF11<'), 'A4 page 1 has groups 1..9');
assert.ok(multiA4Pages[1].includes('>QF11<') && multiA4Pages[1].includes('>QF19<') && !multiA4Pages[1].includes('>QF10<') && !multiA4Pages[1].includes('>QF20<'), 'A4 page 2 has groups 10..18');
assert.ok(multiA4Pages[2].includes('>QF20<') && multiA4Pages[2].includes('>QF21<') && !multiA4Pages[2].includes('>QF19<'), 'A4 page 3 has groups 19..20');
for (let i = 0; i < multiA4Pages.length; i++) {
  const pg = multiA4Pages[i];
  assert.ok(pg.includes('viewBox="0 0 297 210"') && pg.includes('width="297mm"'), 'A4 sheet ' + (i + 1) + ' keeps format');
  assert.equal(textStrokeOverlapCount(pg), 0, 'A4 sheet ' + (i + 1) + ' text vs lines clear');
  assert.equal(textOverlapCount(pg), 0, 'A4 sheet ' + (i + 1) + ' text does not overlap');
  const pc = minTextClearance(pg, t => t.attrs['data-pin']);
  const wc = minTextClearance(pg, t => t.attrs['data-wire-label']);
  const phc = minTextClearance(pg, t => t.attrs['data-phase-label']);
  assert.ok(pc.min >= 1.0 && wc.min >= 1.0 && phc.min >= 1.0, 'A4 sheet ' + (i + 1) + ' label clearances');
  assertConsumerTableGrid(pg, 'A4 sheet ' + (i + 1), 297);
  const t = consumerTableRect(pg);
  const tb = svgRects(pg).find(r => Math.abs(r.x - 107) < 0.01 && Math.abs(r.y - 190) < 0.01 && Math.abs(r.w - 185) < 0.01 && Math.abs(r.h - 15) < 0.01);
  assert.ok(t && tb && Math.abs((tb.y - (t.y + t.h)) - 12) < 0.02, 'A4 sheet ' + (i + 1) + ' table gap 12 mm');
  assert.ok(pg.includes('<text x="277" y="202.4" font-size="4" text-anchor="middle" fill="#000">' + (i + 1) + '</text>'), 'A4 sheet ' + (i + 1) + ' sheet number');
  assert.ok(pg.includes('<text x="287" y="202.4" font-size="4" text-anchor="middle" fill="#000">3</text>'), 'A4 sheet ' + (i + 1) + ' total sheets');
  assertSvgTextOrder(pg, 'A4 sheet ' + (i + 1));
  assert.ok(!pg.includes('NaN') && !pg.includes('undefined'));
}

const multiBook = SL.normalize(Object.assign({}, bookScheme, { groups: makeSheetGroups(9) }));
assert.equal(SL.schemePageCount(multiBook), 2);
const multiBookPages = SL.renderSchemePages(multiBook);
assert.equal(multiBookPages.length, 2);
assert.ok(multiBookPages[0].includes('<rect x="20" y="237" width="185" height="55"'), 'book sheet 1 uses form 1');
assert.ok(multiBookPages[1].includes('<rect x="20" y="277" width="185" height="15"'), 'book sheet 2 uses form 2a');
assert.ok(multiBookPages[0].includes('>QF9<') && !multiBookPages[0].includes('>QF10<'), 'book sheet 1 has 8 groups');
assert.ok(multiBookPages[1].includes('>QF10<') && !multiBookPages[1].includes('>QF9<'), 'book sheet 2 has 9th group');
for (let i = 0; i < multiBookPages.length; i++) {
  const pg = multiBookPages[i];
  assert.equal(textStrokeOverlapCount(pg), 0, 'book multi sheet ' + (i + 1) + ' text vs lines');
  assert.equal(textOverlapCount(pg), 0, 'book multi sheet ' + (i + 1) + ' text overlap');
  assertConsumerTableGrid(pg, 'book multi ' + (i + 1), 210);
  const t = consumerTableRect(pg);
  const tbY = i === 0 ? 237 : 277;
  assert.ok(t && Number(t.y + t.h) <= tbY - 12 + 0.01, 'book multi sheet ' + (i + 1) + ' table keeps 12 mm to title block');
  assertSvgTextOrder(pg, 'book multi ' + (i + 1));
}
assert.ok(multiBookPages[0].includes('<text x="167.5" y="287.2" font-size="5" text-anchor="middle" fill="#000">1</text>'), 'book sheet 1 Лист 1');
assert.ok(multiBookPages[0].includes('<text x="192.5" y="287.2" font-size="5" text-anchor="middle" fill="#000">2</text>'), 'book sheet 1 Листов 2');
assert.ok(multiBookPages[1].includes('<text x="190" y="289.4" font-size="4" text-anchor="middle" fill="#000">2</text>'), 'book sheet 2 Лист 2');
assert.ok(multiBookPages[1].includes('<text x="200" y="289.4" font-size="4" text-anchor="middle" fill="#000">2</text>'), 'book sheet 2 Листов 2');

const multiA3 = SL.normalize(Object.assign({}, scheme, { format: 'A3', frame: 'full', groups: makeSheetGroups(25) }));
assert.equal(SL.schemePageCount(multiA3), 2);
const multiA3Pages = SL.renderSchemePages(multiA3);
assert.equal(multiA3Pages.length, 2);
assert.ok(multiA3Pages[0].includes('viewBox="0 0 420 297"') && multiA3Pages[0].includes('>QF25<') && !multiA3Pages[0].includes('>QF26<'), 'A3 sheet 1 has 24 groups');
assert.ok(multiA3Pages[1].includes('viewBox="0 0 420 297"') && multiA3Pages[1].includes('>QF26<') && multiA3Pages[1].includes('<rect x="230" y="277" width="185" height="15"'), 'A3 sheet 2 has remaining group and form 2a');
assert.ok(multiA3Pages[1].includes('<text x="400" y="289.4" font-size="4" text-anchor="middle" fill="#000">2</text>') &&
  multiA3Pages[1].includes('<text x="410" y="289.4" font-size="4" text-anchor="middle" fill="#000">2</text>'), 'A3 sheet 2 has Лист 2 / Листов 2');
assert.equal(textStrokeOverlapCount(multiA3Pages[1]), 0);
assert.equal(textOverlapCount(multiA3Pages[1]), 0);

/* 6a-2. A4 альбомная с полной формой 1 и расширенными подписями. */
const fullA4SignatureSet = {
  developer: { surname: 'Иванов И.И.', date: '15.01.2026' },
  checker: { surname: 'Петров П.П.', date: '16.01.2026' },
  techControl: { surname: 'Сидоров С.С.', date: '17.01.2026' },
  normControl: { surname: 'Кузнецова А.А.', date: '18.01.2026' },
  approver: { surname: 'Козлов К.К.', date: '19.01.2026' }
};
const fullA4Groups = makeSheetGroups(9).map((g, i) => Object.assign({}, g, i % 4 === 0 ? { phases: 3, phase: 'L1-L3' } : {}));
const fullA4Scheme = SL.normalize(Object.assign({}, scheme, {
  format: 'A4', frame: 'full',
  panel: { show: true, designation: 'ЩР-1', type: 'ЩРн-36', demandFactor: '0.93', cosφ: '0.95' },
  input: Object.assign({}, scheme.input, {
    rcd: { show: true, designation: 'QD1', type: 'УЗО', rating: '40', leakage: '30', standard: 'ГОСТ IEC 61008-1-2020' }
  }),
  signatures: fullA4SignatureSet,
  groups: fullA4Groups
}));
assert.deepEqual(SL.validate(fullA4Scheme), [], 'A4 full form 1 with RCD and 9 groups is valid');
assert.equal(SL.schemePageCount(fullA4Scheme), 1);
const fullA4Svg = SL.renderSvg(fullA4Scheme);
assert.ok(fullA4Svg.includes('viewBox="0 0 297 210"') && fullA4Svg.includes('width="297mm"'), 'A4 full form 1 keeps A4 landscape size');
assert.ok(fullA4Svg.includes('<rect x="107" y="150" width="185" height="55"'), 'A4 full form 1 title block is at bottom right');
for (const v of ['Разраб.', 'Пров.', 'Т. контр.', 'Н. контр.', 'Утв.', 'Иванов И.И.', 'Петров П.П.', 'Сидоров С.С.', 'Кузнецова А.А.', 'Козлов К.К.', '15.01.2026', '19.01.2026']) {
  assert.ok(fullA4Svg.includes(v), 'A4 full form 1 renders signature value: ' + v);
}
assert.equal(textStrokeOverlapCount(fullA4Svg), 0, 'A4 full form 1 text does not cross lines');
assert.equal(textOverlapCount(fullA4Svg), 0, 'A4 full form 1 texts do not overlap');
assertConsumerTableGrid(fullA4Svg, 'A4 full form 1', 297);
const fullA4Table = consumerTableRect(fullA4Svg);
assert.ok(fullA4Table && Math.abs((150 - (fullA4Table.y + fullA4Table.h)) - 3.5) < 0.02, 'A4 full form 1 keeps 3.5 mm between compact table and title block');
const fullA4Pins = minTextClearance(fullA4Svg, t => t.attrs['data-pin']);
const fullA4Wires = minTextClearance(fullA4Svg, t => t.attrs['data-wire-label']);
const fullA4Phases = minTextClearance(fullA4Svg, t => t.attrs['data-phase-label']);
assert.ok(fullA4Pins.min >= 1.0 && fullA4Wires.min >= 1.0 && fullA4Phases.min >= 1.0, 'A4 full form 1 label clearances');
for (const t of svgTexts(fullA4Svg).filter(t => t.attrs['data-scheme-note'])) {
  assert.ok(t.bbox[0] >= 20 && t.bbox[2] <= 107 && t.bbox[1] >= 150 && t.bbox[3] <= 205, 'A4 full form 1 notes fit left of title block');
}
assertSvgTextOrder(fullA4Svg, 'A4 full form 1');
assert.ok(!fullA4Svg.includes('NaN') && !fullA4Svg.includes('undefined'));

function rcdOvalToBusGap(svg){
  const ellipse = svg.match(/<ellipse[^>]*data-rcd-oval="1"[^>]*>/);
  assert.ok(ellipse, 'RCD oval exists');
  const at = attrsOf(ellipse[0]);
  const ovalBottom = Number(at.cy) + Number(at.ry);
  const firstBus = Math.min(...svgSegments(svg).filter(seg => seg.kind === 'line' && Math.abs(seg.x1 - 45) < 0.01 && Math.abs(seg.y1 - seg.y2) < 0.01 && Math.abs(seg.x2 - 45) > 10).map(seg => seg.y1));
  return firstBus - ovalBottom;
}
const compactRcdGapSvg = SL.renderSvg(SL.normalize(Object.assign({}, fullA4Scheme, {
  format: 'A4', frame: 'compact', groups: makeSheetGroups(3)
})));
assert.ok(rcdOvalToBusGap(compactRcdGapSvg) >= 4.4, 'compact RCD oval keeps 4.5 mm to the first phase bus');
assert.ok(Math.abs(rcdOvalToBusGap(compactRcdGapSvg) - 4.5) < 0.05, 'compact RCD oval gap is 4.5 mm');
assert.ok(rcdOvalToBusGap(fullA4Svg) >= 2.9, 'dense A4 full form 1 keeps 3 mm from RCD oval to first phase bus');

const fullA4PanelOnly = SL.normalize(Object.assign({}, fullA4Scheme, {
  input: Object.assign({}, fullA4Scheme.input, { rcd: Object.assign({}, fullA4Scheme.input.rcd, { show: false }) }),
  groups: makeSheetGroups(3)
}));
const fullA4PanelSvg = SL.renderSvg(fullA4PanelOnly);
assert.equal(textStrokeOverlapCount(fullA4PanelSvg), 0, 'A4 full form 1 panel does not collide with text');
assert.equal(textOverlapCount(fullA4PanelSvg), 0, 'A4 full form 1 panel does not overlap text');
const fullA4PanelRect = svgRects(fullA4PanelSvg).find(r => Math.abs(r.x - 194) < 0.01 && Math.abs(r.w - 92) < 0.01 && Math.abs(r.y - 8) < 0.01);
const fullA4FirstBusY = Math.min(...svgSegments(fullA4PanelSvg).filter(seg => seg.kind === 'line' && Math.abs(seg.x1 - 45) < 0.01 && Math.abs(seg.y1 - seg.y2) < 0.01 && Math.abs(seg.x2 - 45) > 10).map(seg => seg.y1));
assert.ok(fullA4PanelRect && fullA4FirstBusY >= fullA4PanelRect.y + fullA4PanelRect.h + 4 - 0.01, 'A4 full form 1 buses start below the panel passport');

const fullA4NoExtra = SL.normalize(Object.assign({}, fullA4Scheme, {
  signatures: {
    developer: { surname: 'Иванов И.И.', date: '15.01.2026' },
    checker: { surname: 'Петров П.П.', date: '16.01.2026' },
    techControl: { surname: '', date: '' },
    normControl: { surname: '', date: '' },
    approver: { surname: 'Козлов К.К.', date: '19.01.2026' }
  }
}));
const fullA4NoExtraSvg = SL.renderSvg(fullA4NoExtra);
assert.equal((fullA4NoExtraSvg.match(/>—<\/text>/g) || []).length, 6, 'empty optional T/N rows render dashes in name and date plus mass/scale dashes');
assert.equal(textStrokeOverlapCount(fullA4NoExtraSvg), 0);
assert.equal(textOverlapCount(fullA4NoExtraSvg), 0);
assert.ok(fullA4NoExtraSvg.includes('Т. контр.') && fullA4NoExtraSvg.includes('Н. контр.'), 'optional control rows remain in the stamp');

const fullA4Multi = SL.normalize(Object.assign({}, fullA4Scheme, { groups: makeSheetGroups(10) }));
assert.equal(SL.schemePageCount(fullA4Multi), 2, 'A4 full form 1 paginates after 9 groups');
const fullA4MultiPages = SL.renderSchemePages(fullA4Multi);
assert.ok(fullA4MultiPages[0].includes('>QF10<') && !fullA4MultiPages[0].includes('>QF11<'), 'A4 full form 1 first sheet has 9 groups');
assert.ok(fullA4MultiPages[1].includes('>QF11<') && !fullA4MultiPages[1].includes('>QF10<'), 'A4 full form 1 second sheet has the 10th group');
assert.ok(fullA4MultiPages[1].includes('Продолжение схемы') && fullA4MultiPages[1].includes('<rect x="107" y="190" width="185" height="15"'), 'A4 full form 1 continuation uses compact form 2a');
for (let i = 0; i < fullA4MultiPages.length; i++) {
  assert.equal(textStrokeOverlapCount(fullA4MultiPages[i]), 0, 'A4 full form 1 sheet ' + (i + 1) + ' text vs lines');
  assert.equal(textOverlapCount(fullA4MultiPages[i]), 0, 'A4 full form 1 sheet ' + (i + 1) + ' text overlap');
  assertConsumerTableGrid(fullA4MultiPages[i], 'A4 full form 1 sheet ' + (i + 1), 297);
}

const fullSigBook = SL.normalize(Object.assign({}, bookScheme, { signatures: fullA4SignatureSet, groups: makeSheetGroups(9) }));
assert.equal(SL.schemePageCount(fullSigBook), 2);
const fullSigBookSvg = SL.renderSvg(fullSigBook);
for (const v of ['Иванов И.И.', 'Петров П.П.', 'Сидоров С.С.', 'Кузнецова А.А.', 'Козлов К.К.', '15.01.2026', '19.01.2026']) {
  assert.ok(fullSigBookSvg.includes(v), 'full form 1 signature value present: ' + v);
}
assert.equal(textStrokeOverlapCount(fullSigBookSvg), 0, 'book A4 with all signature rows has no text-line overlaps');
assert.equal(textOverlapCount(fullSigBookSvg), 0, 'book A4 with all signature rows has no text overlaps');
const fullSigListSvg = SL.renderElementListSvg(fullSigBook);
assertPortraitListGeometry(fullSigListSvg, 'PE3 form 2 with all signature rows', SL.elementRows(fullSigBook).length);
for (const v of ['Сидоров С.С.', 'Кузнецова А.А.', 'Козлов К.К.', '15.01.2026', '19.01.2026']) {
  assert.ok(fullSigListSvg.includes(v), 'form 2 signature value present: ' + v);
}
assert.equal(textStrokeOverlapCount(fullSigListSvg), 0, 'form 2 with all signature rows has no text-line overlaps');
assert.equal(textOverlapCount(fullSigListSvg), 0, 'form 2 with all signature rows has no text overlaps');

/* 6a-3. Локальные изображения подписей и печати (не входят в JSON схемы). */
const TEST_SIG_IMG = 'data:image/png;base64,AAAA';
const TEST_STAMP_IMG = 'data:image/png;base64,BBBB';
const assetOpts = {
  signatureImages: { developer: TEST_SIG_IMG, checker: TEST_SIG_IMG, techControl: TEST_SIG_IMG, normControl: TEST_SIG_IMG, approver: TEST_SIG_IMG },
  stampImage: TEST_STAMP_IMG,
  stampAllPages: false
};
const fullAssetsSvg = SL.renderSvg(fullA4Scheme, assetOpts);
assert.equal((fullAssetsSvg.match(/data-signature-image="developer"/g) || []).length, 1, 'developer signature image is placed in form 1');
assert.equal((fullAssetsSvg.match(/data-signature-image="normControl"/g) || []).length, 1, 'optional signature image is placed in form 1');
assert.equal((fullAssetsSvg.match(/data-signature-image="/g) || []).length, 5, 'all five signature images fit signature cells');
assert.equal((fullAssetsSvg.match(/data-stamp-image="1"/g) || []).length, 1, 'stamp image is overlaid once on the first sheet');
assert.ok(fullAssetsSvg.includes('<image x="147.4" y="180.4" width="14.2" height="4.2" href="' + TEST_SIG_IMG + '"'), 'signature image fits the 15×5 mm signature cell');
assert.ok(fullAssetsSvg.includes('<image x="130" y="160.5" width="34" height="34" href="' + TEST_STAMP_IMG + '"'), 'stamp overlay is anchored in the left part of form 1');
assert.equal(textStrokeOverlapCount(fullAssetsSvg), 0);
assert.equal(textOverlapCount(fullAssetsSvg), 0);
assertSvgTextOrder(fullAssetsSvg, 'A4 full form 1 with signature/stamp images');

const assetsMulti = SL.normalize(Object.assign({}, fullA4Scheme, { groups: makeSheetGroups(10) }));
const assetsPagesFirst = SL.renderSchemePages(assetsMulti, assetOpts);
assert.equal((assetsPagesFirst[0].match(/data-signature-image="/g) || []).length, 5, 'first scheme sheet gets signatures');
assert.equal((assetsPagesFirst[0].match(/data-stamp-image="1"/g) || []).length, 1, 'first scheme sheet gets stamp');
assert.equal((assetsPagesFirst[1].match(/data-signature-image="/g) || []).length, 0, 'continuation form 2a has no signature cells');
assert.equal((assetsPagesFirst[1].match(/data-stamp-image="1"/g) || []).length, 0, 'stamp is only on the first sheet by default');
const assetsPagesAll = SL.renderSchemePages(assetsMulti, Object.assign({}, assetOpts, { stampAllPages: true }));
assert.equal((assetsPagesAll[1].match(/data-stamp-image="1"/g) || []).length, 1, 'stamp all pages also marks continuation sheets');
assert.equal((assetsPagesAll[1].match(/data-signature-image="/g) || []).length, 0, 'stamp all pages does not add signatures to form 2a');

const compactAssetSvg = SL.renderSvg(SL.normalize(Object.assign({}, fullA4Scheme, { frame: 'compact' })), assetOpts);
assert.ok(!compactAssetSvg.includes('data-signature-image') && !compactAssetSvg.includes('data-stamp-image'), 'compact form 2a hides signature and stamp images');

const listAssetsSvg = SL.renderElementListSvg(fullSigBook, assetOpts);
assert.equal((listAssetsSvg.match(/data-signature-image="/g) || []).length, 5, 'PE3 form 2 gets five signature images');
assert.equal((listAssetsSvg.match(/data-stamp-image="1"/g) || []).length, 1, 'PE3 form 2 gets stamp overlay');
const assetsMultiBook = SL.normalize(Object.assign({}, fullA4Scheme, { groups: makeSheetGroups(30) }));
const listAssetsPages = SL.renderElementListPages(assetsMultiBook, assetOpts);
assert.equal(listAssetsPages.length, 2, 'PE3 with 30 groups has two pages');
assert.equal((listAssetsPages[1].match(/data-signature-image="/g) || []).length, 0, 'PE3 continuation has no signature cells');
assert.equal((listAssetsPages[1].match(/data-stamp-image="1"/g) || []).length, 0, 'PE3 continuation has no stamp by default');
const listAssetsAll = SL.renderElementListPages(assetsMultiBook, Object.assign({}, assetOpts, { stampAllPages: true }));
assert.equal((listAssetsAll[1].match(/data-stamp-image="1"/g) || []).length, 1, 'PE3 continuation gets stamp with all-pages option');
assert.equal(textStrokeOverlapCount(listAssetsSvg), 0);
assert.equal(textOverlapCount(listAssetsSvg), 0);

const landscapeListAssets = SL.renderElementListSvg(SL.normalize(Object.assign({}, scheme, { format: 'A3', frame: 'full' })), assetOpts);
assert.equal((landscapeListAssets.match(/data-signature-image="/g) || []).length, 0, 'landscape PE3 compact form 2a has no signature cells');
assert.equal((landscapeListAssets.match(/data-stamp-image="1"/g) || []).length, 1, 'landscape PE3 first sheet gets stamp overlay when form 1 is selected');

/* 6b. Автопроверки геометрии схемы: зазоры, УГО, порядок текстовых объектов. */
function makeGroups(count, threeEvery){
  return Array.from({ length: count }, (_, i) => {
    const is3 = !!threeEvery && i % threeEvery === 0;
    return Object.assign(SL.defaultGroup(i, 3), {
      designation: 'QF' + (i + 2), planNo: String(i + 1),
      phases: is3 ? 3 : 1, phase: is3 ? 'L1-L3' : ['L1', 'L2', 'L3'][i % 3],
      load: 'Нагрузка ' + (i + 1), powerKw: '0.5', cable: is3 ? 'Кабель 5×1,5' : 'Кабель 3×1,5'
    });
  });
}
const onePhaseRaw = SL.normalize(Object.assign({}, scheme, {
  input: Object.assign({}, scheme.input, { phases: 1, voltage: '230' }),
  groups: scheme.groups.slice(0, 2).map(g => Object.assign({}, g, { phases: 1, phase: 'L1' }))
}));
const crowded9Raw = SL.normalize(Object.assign({}, scheme, { groups: makeGroups(9, 3) }));
const mixed9Raw = SL.normalize(Object.assign({}, scheme, { groups: makeGroups(9, 2) }));
const all3p9Raw = SL.normalize(Object.assign({}, scheme, { groups: makeGroups(9, 1) }));
const a3MixedRaw = SL.normalize(Object.assign({}, scheme, { format: 'A3', frame: 'full', groups: makeGroups(24, 4) }));
const rcdTestRaw = SL.normalize(Object.assign({}, scheme, { input: Object.assign({}, scheme.input, { rcd: { show: true, designation: 'QD1', type: 'УЗО', rating: '40', leakage: '30', standard: 'ГОСТ IEC 61008-1-2020' } }) }));
const rcdCrowded9Raw = SL.normalize(Object.assign({}, crowded9Raw, { input: Object.assign({}, crowded9Raw.input, { rcd: { show: true, designation: 'QFD1', type: 'Диф. автомат', rating: '40', leakage: '30', standard: 'ГОСТ IEC 61009-1-2020' } }) }));
const rcdOnePhaseRaw = SL.normalize(Object.assign({}, onePhaseRaw, { input: Object.assign({}, onePhaseRaw.input, { rcd: { show: true, designation: 'QD1', type: 'УЗО', rating: '25', leakage: '30', standard: 'ГОСТ IEC 61008-1-2020' } }) }));
const bookGeom8 = SL.normalize(Object.assign({}, bookScheme, { groups: makeGroups(8, 4) }));
const bookGeom8Rcd = SL.normalize(Object.assign({}, bookGeom8, {
  panel: { show: true, designation: 'ЩР-1', type: 'ЩРн-36', demandFactor: '0.93', cosφ: '0.95' },
  input: Object.assign({}, bookGeom8.input, { rcd: { show: true, designation: 'QD1', type: 'УЗО', rating: '40', leakage: '30', standard: 'ГОСТ IEC 61008-1-2020' } })
}));
const bookGeom8DiffInput = SL.normalize(Object.assign({}, bookGeom8, {
  input: Object.assign({}, bookGeom8.input, { rcd: { show: true, designation: 'QFD1', type: 'Диф. автомат', rating: '32', leakage: '30', showInputBreaker: false } })
}));
const bookGeomSigned = SL.normalize(Object.assign({}, bookGeom8, {
  signatures: { developer: { surname: 'Иванов', date: '30.12.26' }, checker: { surname: 'Петров', date: '31.12.26' } }
}));
const geomCases = [
  ['test', scheme], ['default', def], ['onephase', onePhaseRaw], ['crowded9', crowded9Raw],
  ['mixed9', mixed9Raw], ['all3p9', all3p9Raw], ['a3-mixed24', a3MixedRaw],
  ['rcd-test', rcdTestRaw], ['rcd-crowded9', rcdCrowded9Raw], ['rcd-onephase', rcdOnePhaseRaw],
  ['book3', bookScheme], ['book8-mixed', bookGeom8], ['book8-rcd-panel', bookGeom8Rcd],
  ['diff-input', diffInputScheme], ['book8-diff-input', bookGeom8DiffInput], ['book8-signed', bookGeomSigned]
];
for (const [label, raw] of geomCases) {
  const svgCase = SL.renderSvg(raw);
  const norm = SL.normalize(raw);
  const W = SL.FORMATS[norm.format].w;
  assert.equal(textStrokeOverlapCount(svgCase), 0, label + ': no text bbox intersects lines or UGO strokes');
  assert.equal(textOverlapCount(svgCase), 0, label + ': labels do not overlap each other');
  const pinClear = minTextClearance(svgCase, t => t.attrs['data-pin']);
  const wireClear = minTextClearance(svgCase, t => t.attrs['data-wire-label']);
  const phaseClear = minTextClearance(svgCase, t => t.attrs['data-phase-label']);
  assert.ok(pinClear.count > 0 && pinClear.min >= 1.0, label + ': pin labels clear UGO strokes by at least 1 mm');
  assert.ok(wireClear.count > 0 && wireClear.min >= 1.0, label + ': circuit/N/PE labels clear strokes and arrows by at least 1 mm');
  assert.ok(phaseClear.count > 0 && phaseClear.min >= 1.0, label + ': phase labels clear vertical lines by at least 1 mm');
  const wireGap = minParallelWireGap(svgCase);
  assert.ok(wireGap.min >= 3.0 - 1e-6, label + ': parallel wires are at least 3 mm apart (got ' + wireGap.min.toFixed(2) + ' at ' + wireGap.pair + ')');
  const ugoGap = minAdjacentUgoGap(svgCase);
  assert.ok(ugoGap.min >= 2.0 - 1e-6, label + ': adjacent breaker UGOs are at least 2 mm apart (got ' + ugoGap.min.toFixed(2) + ')');
  assertConsumerTableGrid(svgCase, label, W);
  const table = consumerTableRect(svgCase);
  const tbH = norm.frame === 'full' ? 55 : 15;
  const tb = svgRects(svgCase).find(r => Math.abs(r.x - (W - 5 - 185)) < 0.05 && Math.abs(r.w - 185) < 0.05 && Math.abs(r.h - tbH) < 0.05);
  assert.ok(table && tb, label + ': consumer table and title block are present');
  const gap = tb.y - (table.y + table.h);
  assert.ok(gap >= 12 - 1e-6, label + ': consumer table keeps at least 12 mm to title block');
  assert.ok(Math.abs(gap - 12) < 0.02, label + ': gap between table and title block is exactly 12 mm');
  assertSvgTextOrder(svgCase, label);
  const textObjs = svgTexts(svgCase);
  for (const t of textObjs.filter(t => t.attrs['data-pin'])) assert.match(t.value, /^[12]$/, label + ': each pin is its own text object');
  for (const t of textObjs.filter(t => t.attrs['data-wire-label'])) assert.ok(!/\s/.test(t.value) && t.value.length <= 8, label + ': each wire label is one text object');
  assert.ok(!/<tspan\b/.test(svgCase), label + ': no merged spans inside text objects');
  for (const m of svgCase.matchAll(/<text\b[^>]*>([\s\S]*?)<\/text>/g)) {
    assert.ok(!m[1].includes('<') && !m[1].includes('\n'), label + ': every wrapped label line is a separate text object');
  }
  assert.ok(!svgCase.includes('NaN') && !svgCase.includes('undefined'), label + ': valid coordinates and labels');
}
/* Снятие галочки ПЭ3 убирает ссылку на отдельный документ, но схема остаётся однолистовой. */
const noListScheme = SL.normalize(Object.assign({}, scheme, { elementsSheet: false, format: 'A3', frame: 'full' }));
const noListSvg = SL.renderSvg(noListScheme);
assert.ok(!noListSvg.includes('ЭА-01 ПЭ3') && noListSvg.includes('>1</text>'), 'disabled PE3 removes the document reference; scheme still has 1 sheet');

const fontSvg = SL.renderSvg(def, {
  fontFamily: "'EA Scheme Custom', sans-serif",
  fontFaceCss: "@font-face{font-family:'EA Scheme Custom';src:url(data:font/ttf;base64,AAAA)}"
});
assert.ok(fontSvg.includes("@font-face{font-family:'EA Scheme Custom'"), 'export embeds the user-loaded font CSS');
assert.ok(fontSvg.includes("font-family=\"&apos;EA Scheme Custom&apos;, sans-serif\""), 'SVG uses the custom font family');

/* 7. Перенос текста. */
assert.deepEqual(SL.wrapText('короткий текст', 100, 2, 2), ['короткий текст']);
assert.equal(SL.wrapText('очень длинное название группы', 15, 2, 1)[0].endsWith('…'), true, 'clipped lines end with ellipsis');
assert.equal(SL.wrapText('', 20, 2, 2).length, 0);

/* 8. Интерфейс: кнопка, диалог, один лист, поля, экспорт, шрифт, настройки и Wiki. */
const html = fs.readFileSync(path.join(SRC, 'index.html'), 'utf8');
const ui = fs.readFileSync(path.join(SRC, 'ui.js'), 'utf8');
const uiModule = fs.readFileSync(path.join(SRC, 'singleline-dialog.js'), 'utf8');
const protocolsModule = fs.readFileSync(path.join(SRC, 'protocols.js'), 'utf8');
const menu = fs.readFileSync(path.join(SRC, 'menu-settings.js'), 'utf8');
const wiki = fs.readFileSync(path.join(SRC, 'wiki.js'), 'utf8');
const gostData = fs.readFileSync(path.join(SRC, 'gost-font-data.js'), 'utf8');
const css = html.slice(html.indexOf('.scheme-dialog{'));

assert.ok(/id="proto"[^>]*>Протоколы<\/button><button id="sch"[^>]*>Схемы<\/button>/.test(html), 'header has Schemes button after Protocols');
assert.ok(html.indexOf('<script src="singleline.js"') < html.indexOf('<script src="gost-font-data.js"') &&
  html.indexOf('<script src="gost-font-data.js"') < html.indexOf('<script src="singleline-dialog.js"') &&
  html.indexOf('<script src="singleline-dialog.js"') < html.indexOf('<script src="ui.js"'), 'single-line modules load before ui.js');
assert.ok(menu.includes("{id: 'sch', label: 'Схемы'}"), 'Schemes button is configurable in header settings');
assert.ok(ui.includes("if(b.id==='sch'){if(window.EASingleLineUI)window.EASingleLineUI.open()}"), 'Schemes header button opens the generator');
assert.ok(ui.includes("'tpl','proto','sch','jl'"), 'Schemes button respects header visibility setting');

assert.ok(uiModule.includes('className = \'scheme-dialog\'') && uiModule.includes('data-wiki-guide="schemes"'), 'dialog exists and links to the Wiki guide');
assert.ok(uiModule.includes('data-scheme-action="export-json"') && uiModule.includes('data-scheme-action="export-svg"') &&
  uiModule.includes('data-scheme-action="export-png"') && uiModule.includes('data-scheme-action="print"'), 'dialog exposes JSON, SVG, PNG and print actions');
assert.ok(uiModule.includes('id="schemeImportFile"') && uiModule.includes('id="schemeFontFile"'), 'dialog accepts JSON import and local font upload');
assert.ok(uiModule.includes('DRAFT_KEY = \'ea.singleline.draft.v1\'') && uiModule.includes('FONT_KEY = \'ea.singleline.font.v1\'') && uiModule.includes('FONT_MODE_KEY = \'ea.singleline.fontMode.v1\''), 'draft, font and font mode are stored locally');
assert.ok(uiModule.includes('EA GOST') && uiModule.includes('EA_GOST_FONT') && gostData.includes('EA_GOST_FONT') && gostData.length > 100000, 'built-in GOST font data is bundled and used');
assert.ok(html.includes('@font-face{font-family:"EA GOST"') && html.includes('fonts/GOST2.304-81TypeA-Regular.woff') && html.includes('fonts/GOST2.304-81TypeA-Slanted.woff'), 'built-in GOST font styles are declared');
const gostRegular = fs.statSync(path.join(SRC, 'fonts', 'GOST2.304-81TypeA-Regular.woff'));
const gostSlanted = fs.statSync(path.join(SRC, 'fonts', 'GOST2.304-81TypeA-Slanted.woff'));
const gostLicense = fs.readFileSync(path.join(SRC, 'fonts', 'GOST-OFL.txt'), 'utf8');
assert.ok(gostRegular.size > 40000 && gostSlanted.size > 40000, 'GOST WOFF files are present');
assert.ok(gostLicense.includes('SIL Open Font License') && gostLicense.includes('Sergey S. Betke') && gostLicense.includes('Metrolog/Font.GOST2.304-81'), 'GOST font license and source are included');
assert.ok(uiModule.includes('data-scheme-field="frame"') && uiModule.includes('data-scheme-field="panel.show"') && uiModule.includes('data-scheme-field="input.showN"') && uiModule.includes('data-scheme-field="input.showPE"'), 'frame, optional passport and N/PE switches are in form');
assert.ok(uiModule.includes('value="A4P"') && uiModule.includes('A4 книжная — 210×297') && uiModule.includes('Книжная A4: рамка 20/5 мм'), 'book A4 format option and hint are in form');
assert.ok(uiModule.includes("scheme.frame = 'full'") && uiModule.includes('listFmt') && uiModule.includes("scheme.format === 'A4P'"), 'book A4 forces form 1 and portrait PE3/export sizes');
assert.ok(uiModule.includes('data-scheme-field="input.rcd.show"') && uiModule.includes('data-scheme-field="input.rcd.designation"') &&
  uiModule.includes('data-scheme-field="input.rcd.type"') && uiModule.includes('data-scheme-field="input.rcd.rating"') &&
  uiModule.includes('data-scheme-field="input.rcd.leakage"') && uiModule.includes('data-scheme-field="input.rcd.standard"'), 'optional RCD/differential device fields are in form');
assert.ok(uiModule.includes('>УЗО</option>') && uiModule.includes('>Диф. автомат</option>'), 'RCD type can be selected as УЗО or Диф. автомат');
assert.ok(uiModule.includes('data-scheme-field="input.rcd.showInputBreaker"') && uiModule.includes('data-scheme-field="input.rcd.curve"'), 'diff breaker exposes input-breaker visibility and characteristic');
assert.ok(uiModule.includes('scheme-input-breaker-fields') && uiModule.includes('schemeInputRcdHint') && uiModule.includes('scheme-rcd-diff-only'), 'QF1 fields can be hidden when diff breaker replaces input');
assert.ok(uiModule.includes('function updateRcdUi') && uiModule.includes("path.indexOf('input.rcd.') === 0") && uiModule.includes("replaces = !!(rcd.show && isDiff && rcd.showInputBreaker === false)"), 'RCD UI updates dynamically');
const idxDoc = uiModule.indexOf('<h3>Документ</h3>');
const idxSign = uiModule.indexOf('<h3>Подписи</h3>');
const idxPanel = uiModule.indexOf('<h3>Паспорт щита</h3>');
const idxInput = uiModule.indexOf('<h3>Ввод</h3>');
const idxRcd = uiModule.indexOf('<h3>УЗО / дифавтомат</h3>');
const idxGroups = uiModule.indexOf('<h3>Отходящие группы');
assert.ok(idxDoc >= 0 && idxDoc < idxSign && idxSign < idxPanel && idxPanel < idxInput && idxInput < idxRcd && idxRcd < idxGroups, 'form order: signatures, passport before input, RCD section after input before groups');
assert.ok(uiModule.includes("sigRow('developer', 'Разраб.')") && uiModule.includes("sigRow('checker', 'Пров.')") && uiModule.includes("sigRow('techControl', 'Т. контр.')") && uiModule.includes("sigRow('normControl', 'Н. контр.')") && uiModule.includes("sigRow('approver', 'Утв.')"), 'signature rows cover all five GOST form 1 roles');
assert.ok(uiModule.includes("data-scheme-field=\"signatures.' + role + '.surname\"") && uiModule.includes("data-scheme-field=\"signatures.' + role + '.date\""), 'signature fields are generated in form');
assert.ok(uiModule.includes('<details class="scheme-extra-signatures"><summary>Дополнительный контроль (Т. контр., Н. контр.)</summary>'), 'T. control and N. control fields are collapsed into an optional details block');
assert.ok(uiModule.includes('в компактной форме 2а места под ними нет'), 'form explains compact 2a has no signatures');
assert.ok((uiModule.match(/placeholder="Фамилия"/g) || []).length === 1 && uiModule.includes("'placeholder=\"Фамилия\"") === false, 'all surname inputs share the Фамилия placeholder template');
assert.ok(!uiModule.includes('placeholder="Иванов"') && !uiModule.includes('placeholder="Петров"'), 'no personal name placeholders in signature fields');
assert.ok(uiModule.includes("'<label>Дата<input data-scheme-field=\"signatures.' + role + '.date\" maxlength=\"10\" placeholder=\"ДД.ММ.ГГГГ\""), 'all date labels have identical single-line text and accept year');
assert.ok(uiModule.includes('Т. контр., Н. контр. и Утв. необязательны'), 'form explains optional signature rows');
assert.ok(uiModule.includes('data-group-field="phases"') && uiModule.includes('data-group-field="planNo"') && uiModule.includes('data-group-field="powerKw"') && uiModule.includes('data-group-field="currentA"') && uiModule.includes('data-group-field="cableLength"') && uiModule.includes('data-group-field="laying"'), 'group form includes phases, table and cable fields');
assert.ok(uiModule.includes('data-scheme-field="input.breaker.standard"') && uiModule.includes('data-group-field="standard"'), 'form exposes standard document for input and group apparatus');
assert.ok(uiModule.includes('data-scheme-sheet="0"') && uiModule.includes('data-scheme-sheet="1"') && uiModule.includes('renderElementListPages') && uiModule.includes('scheme-list-page'), 'preview switches between scheme and all PE3 pages');
assert.ok(uiModule.includes('renderSchemePages') && uiModule.includes('schemePageCount') && uiModule.includes('data-scheme-page') && uiModule.includes('schemeSheetInfo'), 'preview has automatic scheme sheet tabs and sheet counter');
assert.ok(uiModule.includes('Листов схемы:') && uiModule.includes('групп на лист:'), 'form shows sheet count and capacity hint');
assert.ok(uiModule.includes('schemeSvgs.map') && uiModule.includes('sheet-scheme'), 'print renders all scheme sheets');
assert.ok(uiModule.includes('data-scheme-delete-page') && uiModule.includes('deleteSchemeSheet') && uiModule.includes('schemeGroupRange(scheme, previewPage)') && uiModule.includes('Удалить лист '), 'UI can delete current scheme sheet with its groups');
assert.ok(uiModule.includes('data-scheme-action="reset"') && uiModule.includes('resetScheme') && uiModule.includes('Вернуть схему к значениям по умолчанию') && uiModule.includes("SL().defaultScheme()"), 'UI can reset scheme to defaults with confirmation');
assert.ok(uiModule.includes('scheme = applyProfileDefaults(SL().defaultScheme())') && uiModule.includes('saveDraft()'), 'reset overwrites draft with profile defaults while keeping font and image settings');
assert.ok(css.includes('.scheme-sheet-delete') && css.includes('.scheme-reset'), 'delete-sheet and reset buttons are styled');
assert.ok(css.includes('.scheme-full-fields[hidden],.scheme-signature-fields[hidden],.scheme-advanced-section[hidden]{display:none}') && css.includes('.scheme-extra-signatures>summary') && css.includes('.scheme-advanced-details>summary') && css.includes('.scheme-assets-grid'), 'full-form-only fields, signatures, advanced assets and control details are styled');
assert.ok(!uiModule.includes('Лист 2'), 'element list is not labelled as sheet 2');
assert.ok(uiModule.includes('data-scheme-field="elementsSheet"') && uiModule.includes('ПЭ3'), 'separate PE3 document can be toggled');
assert.ok(!uiModule.includes('data-scheme-field="mass"') && !uiModule.includes('data-scheme-field="scale"'), 'mass and scale fields are removed from the form');
assert.ok(uiModule.includes('scheme-full-fields') && uiModule.includes('updateForm1Ui') && !uiModule.includes('data-scheme-field="mass"'), 'organization and litera are shown only for full form 1');
assert.ok(uiModule.includes('scheme-signature-fields') && uiModule.includes('signatures.hidden = compact'), 'signature fields are hidden in compact form 2a and restored for full form 1');
assert.ok(uiModule.includes('scheme-advanced-section') && uiModule.includes('advanced.hidden = compact'), 'advanced assets section is hidden in compact form 2a');
assert.ok(uiModule.includes('ASSETS_KEY') && uiModule.includes('ea.singleline.assets.v1') && uiModule.includes('data-scheme-asset-file') && uiModule.includes('data-scheme-asset-clear') && uiModule.includes('data-scheme-asset="showSignatures"') && uiModule.includes('data-scheme-asset="showStamp"') && uiModule.includes('data-scheme-asset="stampAllPages"'), 'advanced scheme assets UI and local storage are wired');
assert.ok(uiModule.includes('showSignatures') && uiModule.includes('showStamp') && uiModule.includes('legacyOff') && uiModule.includes('assets.showSignatures = true') && uiModule.includes('assets.showStamp = true'), 'signature and stamp visibility toggles are independent with legacy storage migration');
assert.ok(uiModule.includes('Расширенные: подписи и печать') && uiModule.includes('Очистить все изображения') && uiModule.includes('isAssetDataUrl') && uiModule.includes('resizeAssetFile'), 'asset upload, validation, resizing and clear controls exist');
assert.ok(uiModule.includes('renderOptions(false)') && uiModule.includes('renderOptions(true)') && uiModule.includes('schemeAssetsForRender'), 'preview and export pass local signature/stamp assets to SVG renderers');
assert.ok(!uiModule.includes('assets') || !uiModule.includes("setPath(scheme, 'assets"), 'scheme assets are stored separately from scheme JSON');
assert.ok(uiModule.includes('s.setItem(ASSETS_KEY'), 'assets are persisted in local storage');
assert.ok(uiModule.includes('function activeProfile()') && uiModule.includes('function applyProfileDefaults') && uiModule.includes('profileOrganization') && uiModule.includes('SL().surnameOnly'), 'schemes read organization and surname from active profile');
assert.ok(uiModule.includes('scheme = applyProfileDefaults(loadDraft())') && uiModule.includes('scheme = applyProfileDefaults(res.scheme)'), 'profile defaults apply when opening and importing a scheme');
assert.ok(uiModule.includes('effectiveSignatureSource') && uiModule.includes("profileImage('engineer_signature')") && uiModule.includes('effectiveStampSource') && uiModule.includes("profileImage('stamp_image')"), 'profile signature and stamp are fallback images for schemes');
assert.ok(uiModule.includes('из профиля') && uiModule.includes('используется активный профиль'), 'scheme advanced UI shows profile image source');
assert.ok(protocolsModule.includes('function openMainProfile') && protocolsModule.includes('mainProfileDialog') && protocolsModule.includes('data-mp="lab_name"') && protocolsModule.includes('data-mp="engineer_name"') && protocolsModule.includes('data-mp="engineer_position"') && protocolsModule.includes('data-mp="memo_from"') && protocolsModule.includes("imgField('engineer_signature'") && protocolsModule.includes("imgField('stamp_image'") && protocolsModule.includes("imgField('logo'"), 'main profile dialog edits organization, full name, position, from field, signature, stamp and logo');
assert.ok(protocolsModule.includes('От (для шапки документов)') && protocolsModule.includes('memoFrom') && protocolsModule.includes('placeholder="например: инженера Иванова И.И."'), 'main profile from field is wired into memo/document header');
assert.ok(!protocolsModule.includes('data-mp="chief_position"') && !protocolsModule.includes('data-mp="approver_position"') && !protocolsModule.includes('data-mp="assistant_position"'), 'main profile dialog has no extra signer roles');
assert.ok(ui.includes('id="menuProfileOpen"') && ui.includes('mainProfileSummary') && ui.includes('Открыть профиль…') && ui.includes('EAProtocols.openMainProfile'), 'Settings has Profile section that opens main profile dialog');
assert.equal((uiModule.match(/data-scheme-field="litera"/g) || []).length, 1, 'litera field remains optional in form 1 block');
assert.ok(uiModule.includes('printScheme') && uiModule.includes('svgPagesForExport') && uiModule.includes('sheet-scheme') && uiModule.includes('sheet-list') && uiModule.includes('@page list'), 'print includes scheme and all pages of the separate PE3 document');
assert.ok(uiModule.includes('renderPng') && uiModule.includes('-pe3') && uiModule.includes('svgPagesForExport(1)'), 'SVG/PNG export supports multi-page PE3 files');
assert.ok(uiModule.includes('scheme-groups-foot') && (uiModule.match(/data-group-count/g) || []).length >= 3, 'bottom duplicate add-group bar and counters are in form');
assert.ok(uiModule.includes("querySelectorAll('[data-group-count]')") && uiModule.includes('foot.hidden = !scheme.groups.length'), 'both group counters and footer visibility update together');
assert.ok(css.includes('.scheme-groups-foot[hidden]{display:none}') && css.includes('.scheme-groups-foot{margin:10px 0 0'), 'bottom add-group bar is styled and hidden with no groups');
assert.ok(uiModule.includes('maxGroups(scheme.format, scheme.frame)') && uiModule.includes('Достигнут максимум') && uiModule.includes('schemePageCount'), 'group limit and scheme pagination are wired into UI');
assert.ok(uiModule.includes('MAX_FONT_BYTES') && !uiModule.includes('fetch('), 'font upload is local-only and limited');
assert.ok(!/google|cdn|api\./i.test(uiModule), 'scheme module has no network dependencies');
assert.ok(css.includes('grid-template-columns:minmax(320px,390px) minmax(0,1fr)') && css.includes('@media(max-width:850px)'), 'desktop and mobile layouts exist');
assert.ok(css.includes('.scheme-sheet svg{display:block;width:100%;height:auto'), 'preview scales the SVG to available width');
assert.ok(css.includes('.scheme-head h2{font-size:16px;line-height:1.2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.scheme-head p{display:none}'), 'mobile scheme dialog header is compact with hidden subtitle');
assert.ok(uiModule.includes('scheme-mobile-tabs') && uiModule.includes('data-scheme-mobile-view="preview"') && uiModule.includes('data-scheme-mobile-view="form"') && uiModule.includes('setMobileView') && uiModule.includes('updateMobileTabs'), 'mobile scheme dialog has preview/data tabs');
assert.ok(uiModule.includes('data-scheme-zoom="in"') && uiModule.includes('data-scheme-zoom="out"') && uiModule.includes('applyPreviewZoom') && uiModule.includes('PREVIEW_ZOOMS'), 'mobile preview has zoom controls');
assert.ok(uiModule.includes('const wrapWidth = wrap.clientWidth;') && uiModule.includes('if (!wrapWidth) return;') && uiModule.includes('root.setTimeout(function(){\n        applyPreviewZoom();'), 'preview zoom waits for visible layout and does not use window width');
assert.ok(uiModule.includes('setupMobileSections') && uiModule.includes('mobile-accordion') && uiModule.includes('mobile-collapsed'), 'mobile scheme form sections collapse as accordion');
assert.ok(uiModule.includes('isAndroidApp()') && uiModule.includes('Печать/PDF на Android не поддерживается') && uiModule.includes('scheme-android-note') && uiModule.includes('downloadBlobAnchor') && uiModule.includes('nav.share') && uiModule.includes('canShare'), 'Android hides print and uses graceful share/download save fallback');
assert.ok(uiModule.includes('save_protocol_file') && uiModule.includes('savedMessage') && uiModule.includes('batchSavedMessage') && uiModule.includes('Файл «') && uiModule.includes('сохранён: ') && uiModule.includes('загрузки браузера'), 'native saves show the full saved path and web saves report browser downloads honestly');
assert.ok(fs.readFileSync(path.join(ROOT, 'src-tauri', 'src', 'lib.rs'), 'utf8').includes('app.path().download_dir()') && fs.readFileSync(path.join(ROOT, 'src-tauri', 'src', 'lib.rs'), 'utf8').includes('fn save_protocol_file(app: tauri::AppHandle'), 'native save command resolves the platform download directory');
const savePluginKotlin = fs.readFileSync(path.join(ROOT, 'src-tauri', 'plugins', 'tauri-plugin-save-downloads', 'android', 'src', 'main', 'java', 'SaveDownloadsPlugin.kt'), 'utf8');
assert.ok(savePluginKotlin.includes('MediaStore.Downloads.EXTERNAL_CONTENT_URI') && savePluginKotlin.includes('Environment.DIRECTORY_DOWNLOADS') && savePluginKotlin.includes('IS_PENDING') && savePluginKotlin.includes('Загрузки/'), 'Android save plugin writes files to public Downloads via MediaStore');
assert.ok(fs.readFileSync(path.join(ROOT, 'src-tauri', 'plugins', 'tauri-plugin-save-downloads', 'src', 'lib.rs'), 'utf8').includes('register_android_plugin') && fs.readFileSync(path.join(ROOT, 'src-tauri', 'plugins', 'tauri-plugin-save-downloads', 'src', 'lib.rs'), 'utf8').includes('run_mobile_plugin'), 'local Tauri plugin bridges Rust save command to Android plugin');
assert.ok(uiModule.includes("mime: blob.type || ''") && fs.readFileSync(path.join(ROOT, 'src-tauri', 'src', 'lib.rs'), 'utf8').includes('fn save_file_mime'), 'save command passes MIME type for Android MediaStore');
assert.ok(css.includes('.scheme-mobile-tabs{display:none}') && css.includes('.scheme-mobile-tabs{display:flex;gap:6px') && css.includes('.scheme-shell[data-mobile-view="preview"] .scheme-form{display:none}') && css.includes('.scheme-shell[data-mobile-view="form"] .scheme-preview{display:none}'), 'mobile tabs hide one pane at a time and stay hidden on desktop');
assert.ok(css.includes('.scheme-section.mobile-accordion.mobile-collapsed>*:not(h3):not(.scheme-section-head){display:none}') && css.includes('.scheme-toolbar-group{display:grid'), 'mobile accordion and compact toolbar styles exist');
assert.ok(css.includes('.scheme-check input') && css.includes('.scheme-inline-checks'), 'checkbox styles exist');
const tauri = JSON.parse(fs.readFileSync(path.join(ROOT, 'src-tauri', 'tauri.conf.json'), 'utf8'));
assert.match(tauri.app.security.csp, /font-src[^;]*data:/, 'Tauri CSP allows locally stored data-URL fonts for scheme preview');

assert.ok(wiki.includes('function schemesGuidePage()') && wiki.includes("id==='schemes'?schemesGuidePage()"), 'Wiki has the schemes guide and routes it');
assert.ok(wiki.includes('data-wiki-page=\'{"type":"guide","id":"schemes"}\''), 'Wiki home links to the schemes guide');
for (const text of ['Однолинейные схемы щитов', '3NPE~', 'таблица потребителей', 'паспорт щита', 'форма 2а', 'форма 1', 'показать N', 'показать PE', 'Сохранить JSON', 'Печать / PDF', 'до 9', 'до 24', 'ГОСТ 2.755-87', 'L1/L2/L3', 'L1-L3', 'ПЭ3', 'ГОСТ 2.709-89', 'ГОСТ 21.613-2014', 'ГОСТ IEC 60898-1-2020', 'УЗО', 'дифавтомат', 'A4 книжная', '185×287', 'два ряда', 'форма 2', 'отдельный вводной автомат QF1', 'Подписи', 'Разраб.', 'Пров.', 'ДД.ММ.ГГ', '60 отходящих групп', 'Многолистовые схемы', 'Продолжение схемы', 'Удалить лист', 'Сбросить схему', 'Масса и масштаб', 'ДД.ММ.ГГГГ', 'Т. контр.', 'Н. контр.', 'Утв.', 'Дополнительный контроль', 'прочерк', 'Расширенные: подписи и печать', 'печать на всех листах', 'не входят в JSON схемы', 'показывать подписи', 'показывать печать', 'текущая дата', 'ea.singleline.assets.v1', 'УЗО / дифавтоматы на отходящих группах', '3,5 мм', 'Профиль в настройках', 'только фамилия']) {
  assert.ok(wiki.toLowerCase().includes(text.toLowerCase()), 'Wiki schemes guide missing: ' + text);
}

console.log('Однолинейные схемы щитов: один лист, таблица потребителей, паспорт, N/PE, 1–3 фазы и рамка — PASS');
