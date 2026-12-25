'use strict';
// Regression: ampacity tables must be keyed by canonical sections ('4', not '4.0'),
// otherwise the section search misses every integer size and recommends the largest cable.
const assert=require('node:assert/strict');
const store=new Map();
global.localStorage={getItem:k=>store.has(k)?store.get(k):null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)};
global.window=global;
for(const f of ['iec-ampacity-db','motor-data','normative-extra-data','normative-extra','normative-links','iec-installation-catalog','pue-normative-data','normative'])require('../src/'+f+'.js');
const N=global.EANormative;
const {T}=require('../src/core2.js');const {vals}=require('../src/core.js');
const cable=T.find(x=>x.id==='cable_sizing_full');
const base={I:32,U:400,ph:'3',L:40,du:3,cos:.9,currentType:'ac',xkm:.08,mat:'cu',install:'',normMethod:'',method:'B2',variant:'',cores:3,loaded:3,insulation:'PVC',ambientC:30,soilRho:2.5,group:1,parallel:1,kt:1,kg:1,kother:1,Ik:6,t:.2,k:115,conductorTemp:75};
let checked=0;
function run(profile,over){N.save({profile,mode:'database'});return cable.fn(vals(cable,{...base,...over}))}
function assertSized(profile,over,label){
 const rows=run(profile,over);
 assert.ok(!rows.some(r=>r[0]==='Подбор сечения'&&/Подходящего сечения/.test(String(r[1]))),`${label}: fallback "no suitable section" for 32 A / 40 m`);
 const sec=rows.find(r=>r[0]==='Минимальное сечение по расчёту');
 assert.ok(sec&&sec[1]<=25,`${label}: expected a modest section for 32 A, got ${sec&&sec[1]}`);
 checked++;
}
// IEC: every reference method, both insulations, both materials
for(const method of ['A1','A2','B1','B2','C','D1','D2'])for(const insulation of ['PVC','XLPE'])for(const mat of ['cu','al']){
 N.save({profile:'iec',mode:'database'});
 const keys=Object.keys(N.ampacityTable(mat,{installMethod:method,install:method.startsWith('D')?'ground':'air',insulation,loadedConductors:3,coreCount:3}));
 for(const k of keys)assert.equal(k,String(Number(k)),`IEC ${method}/${insulation}/${mat}: non-canonical key ${k}`);
 if(keys.length)assertSized('iec',{normMethod:method,method,insulation,mat,cores:3},`IEC ${method} ${insulation} ${mat}`);
}
// the reported case: catalogue variant 20-C, 4-core EPR cable
assertSized('iec',{normMethod:'20-C',method:'B2',insulation:'EPR',cores:4,ambientC:30,Ik:0.06},'IEC 20-C EPR 4 cores');
assert.equal(run('iec',{normMethod:'20-C',insulation:'EPR',cores:4,Ik:0.06}).find(r=>r[0]==='Минимальное сечение по расчёту')[1],4,'32 A on method C (EPR) → 4 mm²');
// other profiles: canonical keys everywhere
for(const [profile,over] of [['pue',{normMethod:'pue-wire-pipe-3x1',cores:1}]]){
 N.save({profile,mode:'database'});
 for(const mat of ['cu','al']){const t=N.ampacityTable(mat,{installMethod:over.normMethod,install:'pipe',insulation:'PVC',loadedConductors:3,coreCount:over.cores||3,conductorTemp:75});for(const k of Object.keys(t))assert.equal(k,String(Number(k)),`${profile}: non-canonical key ${k}`)}
}
console.log(`Section keys canonical for all norms; ${checked} sizing scenarios pick a realistic section for 32 A — PASS`);
