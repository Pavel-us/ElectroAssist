'use strict';
// Extra installation methods and numeric table links (r100).
const assert=require('node:assert/strict');
const store=new Map();
global.localStorage={getItem:k=>store.has(k)?store.get(k):null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)};
global.window=global;
for(const f of ['iec-ampacity-db','normative-extra-data','normative-extra','normative-links','iec-installation-catalog','pue-normative-data','normative'])require('../src/'+f+'.js');
const N=global.EANormative,X=global.EANormativeExtra,L=global.EANormativeLinks;
const {T}=require('../src/core2.js');const {vals}=require('../src/core.js');
const cable=T.find(x=>x.id==='cable_sizing_full');

// --- 1. extracted data integrity (spot checks against the source PDF text)
const D=global.EAExtraTablesData;
assert.equal(D.anomalies.length,0,'extraction self-check (monotonic / 3>2 loaded) must report no anomalies');
const TABS=global.EANormativeTables.tables;
const pueRow=(id,section)=>{const table=TABS[id],row=table&&Array.isArray(table.rows)?table.rows.find(item=>String(item[0])===String(section)):null;return row?row.slice(1):null};
assert.equal(pueRow('PUE-1.3.4','2.5')[0],30,'ПУЭ 1.3.4: 2,5 мм² Cu открыто = 30 А');
assert.equal(pueRow('PUE-1.3.4','10')[2],60,'ПУЭ 1.3.4: 10 мм² три одножильных в трубе = 60 А');
assert.equal(pueRow('PUE-1.3.5','16')[0],75,'ПУЭ 1.3.5: 16 мм² Al открыто = 75 А');
assert.equal(pueRow('PUE-1.3.13','35')[2],190,'ПУЭ 1.3.13: 35 мм² Cu 3-жильный до 3 кВ в земле = 190 А');
assert.equal(pueRow('PUE-1.3.18','70')[2],155,'ПУЭ 1.3.18: 70 мм² Al 3-жильный до 3 кВ в воздухе = 155 А');
assert.equal(pueRow('PUE-1.3.14','50')[1],255,'ПУЭ 1.3.14: 50 мм² Cu 6 кВ в воде = 255 А');
assert.equal(pueRow('PUE-1.3.11','1')[0],20,'ПУЭ 1.3.11: 1 мм² Cu провод электрифицированного транспорта = 20 А');
assert.equal(pueRow('PUE-1.3.11','10')[0],90,'ПУЭ 1.3.11: 10 мм² Cu = 90 А');
assert.equal(pueRow('PUE-1.3.11','95')[0],340,'ПУЭ 1.3.11: 95 мм² Cu = 340 А');
assert.equal(pueRow('PUE-1.3.11','350')[0],745,'ПУЭ 1.3.11: 350 мм² Cu = 745 А');
/* Every resolved IEC catalogue variant maps to a non-empty table for a suitable context. */
N.save({profile:'iec',mode:'database'});
const iecVariants=require('../data/normative/legacy-extra-tables.json').iecVariants.map(x=>x[0]);
for(const id of iecVariants){
 if(/UNSUPPORTED/.test(id))continue;
 const parts=id.split('-'),method=parts.find(x=>/^(A1|A2|B1|B2|C|D1|D2|E|F|G)$/.test(x));
 assert.ok(method,`${id}: resolves a reference method`);
 const single=method==='F'||method==='G';
 const arrangement=/trefoil/.test(id)?'trefoil':/G-V/.test(id)?'vertical':/G-H/.test(id)?'horizontal':/F-touch/.test(id)?'flat':undefined;
 const mapped=N.ampacityTable('cu',{installMethod:method,install:/D[12]/.test(method)?'ground':/^[EFG]$/.test(method)?'tray':undefined,coreCount:single?1:3,loadedConductors:3,insulation:'XLPE',cableArrangement:arrangement,ph:3});
 assert.ok(mapped&&Object.keys(mapped).length>0,`${id}: resolved variant has a non-empty IEC table lookup`);
}
N.save({profile:'pue',mode:'database'});

// --- 2. every profile exposes the new selectable methods
const counts={};
for(const p of ['pue','iec']){N.save({profile:p,mode:'database'});counts[p]=N.installationChoices(p).choices.filter(c=>c.extra||c.group).length;assert.ok(counts[p]>0,`${p}: extra choices`)}
assert.ok(counts.pue>=27,'expected PUE extra method counts');
assert.ok(!N.installationChoices('iec').choices.some(c=>c.id==='iec-item-24'),'resolved IEC catalogue variants replace unsupported placeholder');

// --- 3. table lookups
N.save({profile:'pue',mode:'database'});
assert.equal(N.ampacityTable('cu',{installMethod:'pue-wire-pipe-3x1',coreCount:1,loadedConductors:3})['10'],60);
assert.equal(N.ampacityOrigin('cu',{installMethod:'pue-wire-pipe-3x1',coreCount:1,loadedConductors:3}),'extra-table');
assert.equal(N.ampacityOrigin('cu',{installMethod:'pue-wire-pipe-3x1',coreCount:3,loadedConductors:3}),'unsupported','core count mismatch is never guessed');
assert.ok(N.installationChoices('pue').choices.some(c=>c.id==='pue-transport-wire'),'PUE 1.3.11 is exposed as a selectable transport-wire method');
assert.equal(N.ampacityTable('cu',{installMethod:'pue-transport-wire',coreCount:1,loadedConductors:1})['10'],90,'PUE 1.3.11 transport wire lookup');
assert.match(N.ampacitySourceLabel({material:'cu',installMethod:'pue-transport-wire',coreCount:1,loadedConductors:1}),/табл\. 1\.3\.11/,'PUE 1.3.11 source label names the table');
assert.equal(N.ampacityOrigin('al',{installMethod:'pue-transport-wire',coreCount:1,loadedConductors:1}),'unsupported','PUE 1.3.11 is copper-only and does not accept aluminium');
const cableForTables=T.find(x=>x.id==='cable_sizing_full');
assert.ok(L.linksFor(cableForTables).some(x=>x.kind==='ampacity-list'&&x.items.some(i=>i.id==='PUE-1.3.11')),'numeric table list includes PUE 1.3.11');
assert.match(N.ampacitySourceLabel({material:'cu',installMethod:'pue-wire-pipe-3x1',coreCount:3,loadedConductors:3}),/числом жил/,'mismatch is explained');
assert.match(N.ampacitySourceLabel({material:'cu',installMethod:'pue-paper-ground-3c-3kv',coreCount:3,loadedConductors:3}),/ПУЭ, гл\. 1\.3, табл\. 1\.3\.13/,'source label names the table');
assert.ok(!/требует проверки/.test(N.ampacitySourceLabel({material:'cu',installMethod:'pue-paper-ground-3c-3kv',coreCount:3,loadedConductors:3})),'no review marker in source label');
assert.equal(N.ampacityTable('al',{installMethod:'pue-portable-3c',coreCount:3,loadedConductors:3}).hasOwnProperty('10'),false,'PUE 1.3.8 is copper only');
// PUE corrections: soil 1.3.23 + side by side 1.3.26, temperature 1.3.3
const c=N.pueCorrectionFactors({installMethod:'pue-paper-ground-3c-3kv',coreCount:3,loadedConductors:3,ambientC:15,circuits:3,groundSpacingMm:200,pueSoilRhoCm:200});
assert.equal(c.valid,true);assert.equal(c.soil,0.87);assert.equal(c.grouping,0.87);assert.equal(c.temperature,1);
assert.equal(N.pueCorrectionFactors({installMethod:'pue-paper-ground-3c-3kv',coreCount:3,loadedConductors:3,ambientC:15,pueSoilRhoCm:400}).valid,false,'no extrapolation outside 80–300');
assert.equal(N.pueCorrectionFactors({installMethod:'pue-paper-air-3c-3kv',coreCount:3,loadedConductors:3,circuits:2}).valid,false,'unavailable grouping is not invented');

// --- 4. validation never mixes profiles
assert.equal(N.validateCableContext({installMethod:'pue-wire-open',coreCount:1,loadedConductors:3},'iec').valid,false,'PUE method rejected under IEC');

// --- 5. end-to-end calculation
const base={I:32,U:400,ph:'3',L:40,du:3,cos:.9,currentType:'ac',xkm:.08,mat:'cu',install:'',normMethod:'',method:'B2',variant:'',cores:3,loaded:3,insulation:'PVC',ambientC:25,soilRho:2.5,group:1,parallel:1,kt:1,kg:1,Ik:6,t:.2,k:115,kother:1};
function run(profile,over){N.save({profile,mode:'database'});return cable.fn(vals(cable,{...base,...over}))}
for(const [profile,over] of [['pue',{normMethod:'pue-wire-pipe-3x1',cores:1}],['pue',{normMethod:'pue-transport-wire',cores:1,loaded:1}],['pue',{normMethod:'pue-paper-ground-3c-3kv',ambientC:15,pueSoilRho:200,group:2,groundSpacing:200}]]){
  const r=run(profile,over);const src=r.find(x=>x[0]==='Источник таблицы допустимого тока');
  assert.ok(src&&src[3]==='ok',`${profile}/${over.normMethod}: table source resolved`);
  assert.ok(r.some(x=>x[0]==='Статус данных'&&x[3]==='ok'&&!/требует проверки/.test(x[1])),`${profile}/${over.normMethod}: factual data status row`);
  assert.ok(r.some(x=>x[0]==='Базовый допустимый ток цепи/кабеля по таблице'&&x[1]>0),`${profile}/${over.normMethod}: ampacity used`);
  assert.ok(!r.some(x=>typeof x[1]==='number'&&!Number.isFinite(x[1])),'finite results');
}
// unsupported combination must not fall back silently
const bad=run('pue',{normMethod:'pue-wire-pipe-3x1',cores:3});
assert.ok(bad.some(x=>x[0]==='Источник таблицы допустимого тока'&&x[3]==='bad'),'wrong core count is reported, not guessed');

// --- 6. links to all calculations
assert.equal(L.kProtectiveInCable('cu','XLPE').value,143);assert.equal(L.kProtectiveInCable('al','PVC').value,76);
assert.equal(L.peMinSection(10).value,10);assert.equal(L.peMinSection(25).value,16);assert.equal(L.peMinSection(70).value,35);
assert.equal(L.tnDisconnectTime(230).value,0.4);assert.equal(L.tnDisconnectTime(400/Math.sqrt(3)).value,0.4);
assert.equal(L.economicDensity('cu','plastic',4000).value,3.1);
assert.equal(L.economicDensity('cu','bare',1000),null,'ПУЭ 1.3.36 starts above 1000 h/year');
assert.equal(L.economicDensity('cu','bare',1000.01).value,2.5);
assert.equal(L.economicDensity('cu','bare',3000).value,2.5);
assert.equal(L.economicDensity('cu','bare',3000.01).value,2.1);
assert.equal(L.economicDensity('cu','bare',5000).value,2.1);
assert.equal(L.economicDensity('cu','bare',5000.01).value,1.8);
assert.deepEqual(L.TABLES['PUE-1.3.23'].rows,[[80,1.05],[120,1],[200,0.87],[300,0.75]],'PUE 1.3.23 must match the source PDF');
assert.deepEqual(L.TABLES['PUE-1.3.36'].columns,['более 1000 до 3000 ч/год','более 3000 до 5000 ч/год','более 5000 ч/год']);
assert.equal(L.voltageFactorC(400,'6').cmax,1.05);
const r=run('pue',{normMethod:'pue-wire-pipe-3x1',cores:1});
assert.ok(r.some(x=>x[0].startsWith('Справочный k по ПУЭ')),'cable sizing shows ПУЭ k reference');
assert.ok(r.some(x=>x[0].startsWith('Справочное наименьшее сечение PE')),'cable sizing shows PE section reference');
let linked=0;for(const tool of T){const l=L.linksFor(tool);if(l.length)linked++}
assert.ok(linked>=40,`numeric tables linked to many calculations, got ${linked}`);
const html=L.renderHtml(cable);assert.match(html,/Числовые нормативные таблицы/);assert.match(html,/1\.7\.5/);
const cs=T.find(x=>x.id==='cablesc');
N.save({profile:'iec',mode:'database'});
assert.ok(cs.fn(vals(cs,{})).some(x=>/IEC 60909/.test(String(x[0]))),'cablesc shows the IEC 60909 c factor in the IEC profile');
N.save({profile:'pue',mode:'database'});
assert.ok(!cs.fn(vals(cs,{})).some(x=>/IEC 60909/.test(String(x[0])+' '+String(x[1]))),'cablesc does not show the IEC 60909 c factor in the PUE profile');
// ПУЭ reference rows never appear under another normative profile
for(const prof of ['iec']){const rr=run(prof,{normMethod:'B2',conductorTemp:75});assert.ok(!rr.some(q=>/ПУЭ/.test(String(q[0])+' '+String(q[1]))),`${prof}: no ПУЭ rows`);}
assert.ok(!L.renderHtml(cable).includes('1.7.5'),'ПУЭ tables hidden in panel under non-ПУЭ profile (active: '+N.state.profile+')');
// --- factual data status (no review marker)
N.save({profile:'pue',mode:'database'});
const ctxP={installMethod:'pue-wire-pipe-3x1',coreCount:1,loadedConductors:3,material:'cu'};
const okRow=run('pue',{normMethod:'pue-wire-pipe-3x1',cores:1}).find(q=>q[0]==='Статус данных');
assert.equal(okRow[3],'ok');assert.match(okRow[1],/монотонность/);assert.ok(!/требует проверки/.test(okRow[1]));
assert.equal(N.extraReviewStatus('cu',ctxP).confirmed,true);
// --- ПУЭ 1.3.19–1.3.25 cable tables (values read back from the extracted rows)
assert.equal(N.ampacityTable('cu',{installMethod:'pue-paper-lean6-ground',coreCount:3,loadedConductors:3})['35'],145);
assert.equal(N.ampacityTable('al',{installMethod:'pue-paper-lean6-air',coreCount:3,loadedConductors:3})['120'],190);
assert.equal(N.ampacityTable('cu',{installMethod:'pue-paper-sep-20kv-water',coreCount:3,loadedConductors:3})['70'],225);
assert.equal(N.ampacityTable('al',{installMethod:'pue-paper-sep-35kv-ground',coreCount:3,loadedConductors:3})['120'],210);
assert.equal(N.ampacityTable('cu',{installMethod:'pue-paper-single-20kv-trefoil',coreCount:1,loadedConductors:3})['120'],290);
assert.equal(N.ampacityTable('al',{installMethod:'pue-paper-single-3kv-spaced',coreCount:1,loadedConductors:3})['25'],110);
assert.equal(N.ampacityOrigin('cu',{installMethod:'pue-paper-lean6-ground',coreCount:4,loadedConductors:3}),'unsupported','lean-impregnated table is for three-core cables only');
// --- ABB references (IEC-based)
assert.equal(L.kPhaseIEC('cu','XLPE',50).value,143);assert.equal(L.kPhaseIEC('al','PVC',400).value,68);assert.equal(L.tnDisconnectTimeIEC(231).value,0.4);assert.equal(L.peMinSectionIEC(95).value,47.5);
assert.ok(L.CROSS['PUE-1.7.7'].ok&&!L.CROSS['PUE-1.7.6'].ok,'ПУЭ 1.7.6 cross-check records the 166/168 difference');
console.log(`Extra installation methods: PUE ${counts.pue}, IEC ${counts.iec} catalogue variants; numeric table links on ${linked} of ${T.length} calculations — PASS`);