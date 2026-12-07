'use strict';
// Offline PUE reference (sections 2–7): integrity, binding to calculations and the per-calculation panel.
const assert=require('node:assert/strict');
global.window=global;
require('../src/pue-reference.js');
const V=require('../src/pue-reference-view.js');
const {T}=require('../src/core2.js');global.T=T;
const R=global.EAPueReference;
assert.ok(R.paragraphs.length>=2000,'sections 2–7 are present: '+R.paragraphs.length);
assert.ok(R.tables.length>=90,'tables are present: '+R.tables.length);
assert.equal(R.chapters.length,33,'33 chapters of sections 2–7');
const ids=new Set(T.map(t=>t.id));
const seen=new Set();
for(const p of R.paragraphs){
 assert.match(p.n,/^[2-7]\.\d+\.\d+$/);assert.ok(p.t.length>10,'paragraph text '+p.n);assert.ok(!seen.has(p.n),'unique '+p.n);seen.add(p.n);
 for(const tid of p.tools)assert.ok(ids.has(tid),`${p.n} bound to unknown calculation ${tid}`);
}
for(const t of R.tables){for(const tid of t.tools)assert.ok(ids.has(tid),`table ${t.id} bound to unknown calculation ${tid}`);if(t.impl)assert.ok(ids.has(t.impl),`table ${t.id} implemented in unknown ${t.impl}`)}
// requirements that are implemented in the calculation core are marked and bound to the right tool
for(const [tab,tool] of [['2.1.1','cable_sizing_full'],['2.4.1','vl_min_section_pue'],['2.5.5','vl_min_section_pue'],['2.5.6','vl_corona_diameter_pue'],['2.5.19','vl_earthing_limit_pue'],['7.4.1','fire_zone_ip_pue'],['7.4.3','fire_zone_ip_pue']]){
 const t=R.tables.find(x=>x.id===tab);assert.ok(t,'table '+tab);assert.equal(t.impl,tool);assert.ok(t.tools.includes(tool))}
// share of bound paragraphs
const bound=R.paragraphs.filter(p=>p.tools.length).length,numeric=R.paragraphs.filter(p=>p.k==='n').length;
assert.ok(bound/R.paragraphs.length>0.6&&numeric>800,`binding coverage ${bound}/${R.paragraphs.length}, numeric ${numeric}`);
// search and panel
assert.ok(V.search('2.3.40').some(p=>p.n==='2.3.40'),'search by number');
assert.ok(V.search('заземл',null,false,false).length>100);
assert.ok(V.search('',  '3.1').length===R.paragraphs.filter(p=>p.c==='3.1').length,'chapter filter');
const html=V.panelHtml(T.find(x=>x.id==='cable_sizing_full'),'pue');
assert.match(html,/Требования ПУЭ, применимые к этому расчёту/);assert.match(html,/Таблица 2\.1\.1/);assert.match(html,/реализована в расчёте/);
assert.equal(V.panelHtml(T.find(x=>x.id==='cable_sizing_full'),'iec'),'','PUE requirements are hidden when IEC is selected');
assert.equal(V.panelHtml(T.find(x=>x.id==='cable_sizing_full'),'vde'),'','PUE requirements are hidden when another profile is selected');
assert.equal(V.panelHtml(T.find(x=>x.id==='indmeas'),'pue'),'','a calculation with no bound requirements shows no panel');
const starter=T.find(x=>x.id==='motor_starter_select');
assert.ok(starter,'magnetic starter calculator is present');
assert.equal(V.panelHtml(starter,'iec'),'','PUE requirements are hidden for magnetic starter when IEC is selected');
assert.match(V.panelHtml(starter,'pue'),/Требования ПУЭ, применимые к этому расчёту/,'PUE requirements remain available when PUE is selected');
const ui= require('node:fs').readFileSync(require('node:path').join(__dirname,'../src/ui.js'),'utf8');
assert.match(ui,/const selectedNormative=toolProfile\|\|\(window\.EANormative&&window\.EANormative\.state&&window\.EANormative\.state\.profile\)/,'the PUE reference uses the effective per-calculation or global profile ID');
assert.match(ui,/selectedNormative==='pue'&&window\.EAPueReferenceView/,'the PUE reference is rendered only for the PUE profile');
// no external links or file references in the reference data
const text=JSON.stringify(R);assert.ok(!/https?:\/\//.test(text)&&!/\.pdf/i.test(text),'reference has no external links');
console.log(`ПУЭ 2–7: ${R.paragraphs.length} пунктов (${numeric} числовых, ${bound} связаны с расчётами), ${R.tables.length} таблиц — PASS`);
