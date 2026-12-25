'use strict';
/* Векторные иллюстрации распиновок: модульные разъёмы и витая пара. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

require('../src/pinout-data.js');
const P = require('../src/pinout-svg.js');
const list = globalThis.EAPinoutData.pinouts;

assert.deepEqual(P.supportedKinds.slice().sort(), ['circular', 'dsub', 'header', 'linear', 'rj', 'twisted-pairs']);
const byId = id => list.find(x => x.id === id);
const rjIds = ['rj45-t568b', 'rj45-t568a', 'rj11-6p2c', 'rj14-6p4c', 'rj12-6p6c', 'rj25-6p6c', 'rj9-4p4c', 'rj45s-keyed', 'rj48c', 'rj61-8p8c', 'rj50-10p10c'];
for (const id of rjIds) {
  const entry = byId(id);
  assert.ok(entry, `${id}: pinout exists`);
  assert.equal(entry.diagram && entry.diagram.kind, 'rj', `${id}: has RJ diagram data`);
  const html = P.forPinout(entry);
  assert.match(html, /^<div class="ea-pinout"/, `${id}: wrapper`);
  assert.match(html, /<svg viewBox="0 0 760 \d+" role="img" aria-label="[^"]+">/, `${id}: accessible SVG shell`);
  assert.match(html, /<title>.+<\/title>/, `${id}: SVG title`);
  assert.ok(!/NaN|undefined|Infinity/.test(html), `${id}: no invalid numeric/string values`);
  assert.ok(!/https?:\/\//.test(html), `${id}: no external links`);
  assert.ok(!/<image|<use|<script/i.test(html), `${id}: no embedded raster or scripts`);
  assert.equal((html.match(/<svg/g) || []).length, 1, `${id}: one SVG`);
  for (const pin of entry.pins) assert.ok(html.includes(`>${pin[0]}<`), `${id}: pin ${pin[0]} is numbered`);
}

/* T568B: all eight positions, explicit colours and striped two-colour wires. */
{
  const b = P.forPinout(byId('rj45-t568b'));
  assert.match(b, />T568B</);
  assert.match(b, /1 → 8/);
  for (const n of [1,2,3,4,5,6,7,8]) assert.ok(b.includes(`>${n}</text>`), `T568B: position ${n}`);
  assert.match(b, /1 · б\/оранж · пара 2/);
  assert.match(b, /5 · б\/син · пара 1/);
  assert.match(b, /4 · синий · пара 1/);
  assert.match(b, /7 · б\/кор · пара 4/);
  assert.ok((b.match(/<pattern /g) || []).length >= 4, 'T568B: four two-colour patterns');
  for (const hex of ['#f97316', '#16a34a', '#2563eb', '#8b5a2b']) assert.ok(b.includes(`fill="${hex}"`), `T568B: colour ${hex}`);
  assert.match(b, /fill="#ffffff"/, 'T568B: white base is explicit');
  assert.match(b, /fill="#e2e8f0"|fill="#ffffff"/, 'T568B: neutral/white swatches');
  assert.match(b, /T568A: пары 2 и 3/);

  const a = P.forPinout(byId('rj45-t568a'));
  assert.match(a, />T568A</);
  assert.match(a, /1 · б\/зел · пара 3/);
  assert.match(a, /3 · б\/оранж · пара 2/);
  assert.match(a, /6 · оранж · пара 2/);
  assert.notEqual(a, b, 'T568A and T568B diagrams differ');
}

/* 6P/4P variants: all positions are shown, unused positions are dashed, not invented. */
{
  const rj11 = P.forPinout(byId('rj11-6p2c'));
  assert.match(rj11, />RJ11 · 6P2C</);
  assert.match(rj11, /1 → 6/);
  assert.equal((rj11.match(/class="pinout-slot pinout-slot-empty"/g) || []).length, 4, 'RJ11: four unused positions');
  assert.match(rj11, /3 · синий · пара 1/);
  assert.match(rj11, /4 · б\/син · пара 1/);
  assert.ok(!rj11.includes('>1 · '), 'RJ11: no invented pin 1 wire');

  const rj14 = P.forPinout(byId('rj14-6p4c'));
  assert.equal((rj14.match(/class="pinout-slot pinout-slot-empty"/g) || []).length, 2, 'RJ14: two outer positions unused');
  assert.match(rj14, /2 · б\/оранж · пара 2/);
  assert.match(rj14, /5 · оранж · пара 2/);

  const rj25 = P.forPinout(byId('rj25-6p6c'));
  assert.equal((rj25.match(/class="pinout-slot pinout-slot-empty"/g) || []).length, 0, 'RJ25: all six positions wired');
  assert.match(rj25, /1 · б\/зел · пара 3/);
  assert.match(rj25, /6 · зел · пара 3/);

  const rj9 = P.forPinout(byId('rj9-4p4c'));
  assert.match(rj9, />4P4C · «RJ9»</);
  assert.match(rj9, /1 → 4/);
  assert.match(rj9, /Цвета и назначение жил зависят/);
  assert.ok(!/<pattern /.test(rj9), '4P4C: no invented wire colours (neutral only)');

  const rj45s = P.forPinout(byId('rj45s-keyed'));
  assert.match(rj45s, />RJ45S · ключевой 8P</);
  assert.match(rj45s, /4 · R/);
  assert.match(rj45s, /5 · T/);
  assert.match(rj45s, /7 · PR/);
  assert.match(rj45s, /8 · PR/);

  const rj48 = P.forPinout(byId('rj48c'));
  assert.match(rj48, /1 · оранж\/бел · пара 1/);
  assert.match(rj48, /7 · б\/кор · пара 4/);
  assert.match(rj48, /8 · кор\/бел · пара 4/);

  const rj61 = P.forPinout(byId('rj61-8p8c'));
  assert.match(rj61, /1 · б\/кор · пара 4/);
  assert.match(rj61, /4 · син\/бел · пара 1/);
  assert.match(rj61, /8 · кор\/бел · пара 4/);

  const rj50 = P.forPinout(byId('rj50-10p10c'));
  assert.match(rj50, />RJ50 · 10P10C</);
  assert.match(rj50, /1 → 10/);
  assert.equal((rj50.match(/class="pinout-slot"/g) || []).length, 10, 'RJ50: all ten positions are drawn');
  assert.equal((rj50.match(/class="pinout-slot pinout-slot-empty"/g) || []).length, 0, 'RJ50: no empty positions');
  assert.match(rj50, /10 · контакт 10/);
  assert.match(rj50, /Единой распиновки RJ50 нет/);
  assert.ok(!/NaN|undefined|Infinity|https?:\/\//.test(rj50));
}

/* Twisted pair overview: four twisted pairs, both T568A/B pin mappings. */
{
  const tp = P.forPinout(byId('twisted-pair-4pairs'));
  assert.match(tp, /^<div class="ea-pinout"/);
  assert.match(tp, />Витая пара 4×2</);
  for (const pair of ['Пара 1 · синяя', 'Пара 2 · оранжевая', 'Пара 3 · зелёная', 'Пара 4 · коричневая']) assert.ok(tp.includes(pair), `twisted pair: ${pair}`);
  assert.match(tp, /T568A и T568B: контакты 4–5/);
  assert.match(tp, /T568A и T568B: контакты 7–8/);
  assert.match(tp, /T568B: контакты 1–2/);
  assert.match(tp, /T568A: контакты 3–6/);
  assert.ok((tp.match(/<pattern /g) || []).length >= 3, 'twisted pair: striped conductors are drawn');
  assert.ok(!/NaN|undefined|Infinity|https?:\/\//.test(tp));
}

/* All remaining reference pinouts have vector diagrams built from their data. */
{
  const diagramIds = list.filter(x => x.diagram).map(x => x.id);
  assert.equal(diagramIds.length, list.length, 'every pinout has diagram data');
  for (const id of diagramIds) {
    const html = P.forPinout(byId(id));
    assert.match(html, /^<div class="ea-pinout"/, `${id}: wrapper exists`);
    assert.match(html, /<svg viewBox="0 0 760 \d+" role="img" aria-label="[^"]+">/, `${id}: valid SVG shell`);
    assert.ok(!/NaN|undefined|Infinity/.test(html), `${id}: no invalid values`);
    assert.ok(!/https?:\/\//.test(html), `${id}: offline`);
    assert.ok(!/<image|<script/i.test(html), `${id}: no raster/script`);
  }

  const usb = P.forPinout(byId('usb-a-2'));
  assert.match(usb, />USB 2\.0 Type-A</);
  assert.match(usb, /1 · \+5 В · красный/);
  assert.match(usb, /4 · GND · чёрный/);
  for (const hex of ['#dc2626', '#16a34a', '#1f2937', '#ffffff']) assert.ok(usb.includes(`fill="${hex}"`), `USB: wire colour ${hex}`);

  const sata = P.forPinout(byId('sata-data'));
  assert.match(sata, />SATA data · 7-pin</);
  assert.match(sata, /2 · A\+/);
  assert.match(sata, /5 · B−/);
  for (const n of [1,2,3,4,5,6,7]) assert.ok(sata.includes(`>${n}</text>`), `SATA: pin ${n}`);

  const hdmi = P.forPinout(byId('hdmi-a'));
  assert.match(hdmi, />HDMI Type A · 19-pin</);
  assert.match(hdmi, /10 · Clock\+/);
  assert.match(hdmi, /19 · HPD\/HEAC−/);
  for (const n of [1,9,12,18,19]) assert.ok(hdmi.includes(`>${n}</text>`), `HDMI: pin ${n}`);

  const db9 = P.forPinout(byId('db9-rs232-dte'));
  assert.match(db9, />DE-9 \/ DB9 · RS-232 DTE</);
  assert.match(db9, /class="pinout-body" d="M/);
  assert.match(db9, /2 · RXD/);
  assert.match(db9, /5 · GND/);
  assert.match(db9, /9 · RI/);
  for (const n of [1,5,9]) assert.ok(db9.includes(`>${n}</text>`), `DB9: pin ${n}`);

  const obd = P.forPinout(byId('obd2-j1962'));
  assert.match(obd, />OBD-II \/ SAE J1962 · 16-pin</);
  assert.match(obd, /6 · CAN-H/);
  assert.match(obd, /14 · CAN-L/);
  assert.match(obd, /16 · Battery \+/);
  assert.match(obd, /только описанные в справочнике контакты/);
  assert.ok(obd.includes('>16</text>'), 'OBD: position 16 is shown');

  const m12 = P.forPinout(byId('io-link-m12'));
  assert.match(m12, />M12 A-coded · 4-pin</);
  assert.match(m12, /1 · L\+ \(24 В DC\)/);
  assert.match(m12, /4 · C\/Q \(IO-Link\)/);
  assert.match(m12, /<circle class="pinout-body" cx="380" cy="190" r="100"\/>/);

  const xlr3 = P.forPinout(byId('xlr3-audio'));
  assert.match(xlr3, />XLR-3 · balanced audio</);
  assert.match(xlr3, /2 · hot \(\+\)/);
  assert.match(xlr3, /3 · cold \(−\)/);

  const xlr5 = P.forPinout(byId('dmx-xlr5'));
  assert.match(xlr5, />XLR-5 · DMX512-A</);
  assert.match(xlr5, /4 · Data 2−/);
  assert.match(xlr5, /5 · Data 2\+/);

  const rpi = P.forPinout(byId('rpi-40pin'));
  assert.match(rpi, />Raspberry Pi GPIO · 40-pin</);
  assert.match(rpi, /1 · 3V3/);
  assert.match(rpi, /40 · GPIO21\/PCM_DOUT/);
  assert.match(rpi, /нечётные слева/);
  assert.equal((rpi.match(/<circle cx="(?:180|280)"/g) || []).length, 40, 'RPi: all 40 physical pins are drawn');
}

/* Graceful fallback for missing/unsupported data. */
assert.equal(P.forPinout(null), '');
assert.equal(P.forPinout({id: 'no-diagram', name: 'x'}), '');
assert.equal(P.forPinout({id: 'bad-kind', name: 'x', diagram: {kind: 'unknown'}}), '');
assert.equal(P.forPinout({id: 'broken', name: 'x', diagram: {kind: 'rj', positions: 8, wires: 'nope'}}).includes('<svg'), true, 'malformed wires fall back to an empty 8P diagram');
assert.ok(!/NaN|undefined|Infinity/.test(P.forPinout({id: 'broken', name: 'x', diagram: {kind: 'rj', positions: 8, wires: 'nope'}})));

/* Integration: the single reference hub shows the illustration above the table. */
{
  const ref = fs.readFileSync(path.join(__dirname, '../src/ref.js'), 'utf8');
  const hub = fs.readFileSync(path.join(__dirname, '../src/pinout-hub.js'), 'utf8');
  const html = fs.readFileSync(path.join(__dirname, '../src/index.html'), 'utf8');
  assert.match(hub, /const api = pinoutSvg\(\);\s*const fig = api \? api\.forPinout\(e\) : '';/, 'hub calls EAPinoutSvg.forPinout');
  assert.match(hub, /<h4>Контакты<\/h4><div class="ref-table-wrap"><table>/, 'diagram is placed above the pin table');
  assert.match(ref, /window\.EAPinoutHub&&typeof window\.EAPinoutHub\.entry==='function'/, 'ref.js adds the unified pinout hub');
  assert.match(ref, /window\.EAPinoutHub\.mount\(p,window\.__refQuery/, 'ref.js mounts hub selection from search query');
  assert.match(html, /<script src="pinout-svg\.js" defer><\/script>/, 'index.html loads the pinout SVG module');
  assert.match(html, /<script src="pinout-hub\.js" defer><\/script>/, 'index.html loads the pinout hub module');
  assert.ok(html.indexOf('pinout-svg.js') < html.indexOf('pinout-hub.js') && html.indexOf('pinout-hub.js') < html.indexOf('ref.js'), 'pinout modules are loaded before ref.js');
  assert.match(html, /\.ea-pinout\{/, 'index.html has pinout illustration styles');
  assert.match(html, /\.ea-pinout \.pinout-body\{/, 'pinout body inherits theme surface');
  assert.match(html, /\.pinout-hub-controls\{/, 'index.html has pinout hub selector styles');
  assert.match(html, /\.pinout-view\{/, 'index.html has pinout hub view styles');
}

console.log('Распиновки: RJ, витая пара, USB, D-sub, HDMI, SATA, M12, XLR и Raspberry Pi — PASS');
