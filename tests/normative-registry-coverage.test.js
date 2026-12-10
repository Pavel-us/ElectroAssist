const assert=require('node:assert/strict');
const store=new Map();
global.localStorage={getItem:k=>store.has(k)?store.get(k):null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)};
global.window=global;
for(const f of ['iec-ampacity-db','iec-installation-catalog','pue-normative-data','motor-data','normative-extra-data','normative-extra','normative-links','pue-reference']) require('../src/'+f+'.js');
const {T}=require('../src/core2.js');
require('../src/normative.js');
require('../src/normative-tool-profiles.js');
const N=global.EANormative,L=global.EANormativeLinks,TP=global.EANormativeToolProfiles;

assert.equal(T.length,230,'the tool registry is complete');
const ids=new Set(T.map(t=>t.id));
const counts={linked:0,'norm-free':0,gap:0,unclassified:0};
for(const t of T){
 const cls=N.normativeClass(t);
 assert.ok(Object.hasOwn(counts,cls),`${t.id} has a known normative class`);
 counts[cls]++;
}
assert.deepEqual(counts,{linked:113,'norm-free':107,gap:10,unclassified:0},'every calculation is linked, explicitly norm-free or an explicit gap');
assert.equal(N.normativeClass({id:'signal_scaling_diagnostics'}),'linked','signal scaling diagnostics are linked to NAMUR NE43');
// NTC and KTY84 use manufacturer B/R-T data; IEC 60751/60584 must not be shown for them.
assert.equal(N.normativeClass({id:'ntc'}),'norm-free','NTC is a datasheet formula, not an IEC 60751/60584 calculation');
assert.deepEqual(N.applicableStandardsFor({id:'ntc'},'iec'),[],'NTC does not inherit RTD/thermocouple standards');
assert.equal(N.normFree({id:'ntc'}).reason,'datasheet-formula','NTC reason names manufacturer data');
for(const id of ['kty84','ics']){
 assert.equal(N.normativeClass({id}),'norm-free',`${id} is a datasheet formula`);
 assert.equal(N.normFree({id}).reason,'datasheet-formula',`${id} reason names manufacturer data`);
}
assert.equal(N.normativeClass({id:'conductor_area_geometry'}),'norm-free','conductor geometry is a pure formula');
assert.equal(N.normFree({id:'conductor_area_geometry'}).reason,'pure-formula','conductor geometry has no normative limit');
assert.equal(N.normativeClass({id:'opt_att'}),'gap','the unreferenced 20 dB optical warning is an explicit source gap');
assert.match(N.status({id:'opt_att'}).message,/20 дБ/,'the optical threshold gap is visible in the result status');
for(const id of ['opt_loss_total','opt_budget','opt_splice_loss','opt_length','opt_margin','fot_dbm_mw','fot_mw_dbm','fot_nm_pm','fot_pm_nm','fbg_temp_wl','fbg_strain_wl','fbg_temp_comp','fbg_temp_sens','fbg_strain_sens','fbg_error']){
 assert.equal(N.normativeClass({id}),'norm-free',`${id} uses user-supplied data or unit conversion without a universal normative limit`);
}

// Topic registry integrity.
for(const [key,item] of Object.entries(N.topics)){
 assert.ok(item.label,`${key} has a label`);
 const seen=new Set();
 for(const id of item.ids){
  assert.ok(ids.has(id),`${key} references an existing tool: ${id}`);
  assert.ok(!seen.has(id),`${key} has no duplicate tool id: ${id}`);
  seen.add(id);
 }
}

// Every selectable per-tool profile is registered and resolves to its own reference.
for(const [id,refs] of Object.entries(N.toolReferences)){
 assert.ok(ids.has(id),`per-tool reference points to an existing tool: ${id}`);
 assert.equal(N.normativeClass({id}),'linked',`${id} is in TOPICS`);
 assert.ok(TP.configFor({id}),`${id} has a per-tool profile config`);
 for(const profile of Object.keys(refs)){
  assert.ok(N.selectableProfiles[profile],`${id} reference profile ${profile} is selectable`);
  const resolved=N.applicableStandardsFor({id},profile);
  assert.ok(resolved.length&&!resolved[0].missing,`${id} resolves its selectable profile ${profile}`);
  assert.equal(resolved[0].standard,refs[profile].standard,`${id} resolves the declared ${profile} reference`);
  assert.ok(resolved[0].clauses&&resolved[0].scope&&resolved[0].embedded,`${id} reference is traceable`);
 }
 assert.equal(TP.defaultProfile({id}),N.state.profile,`${id} follows the global profile, not a silent native fallback`);
 const nativeProfile=TP.nativeProfile({id});
 if(N.selectableProfiles[nativeProfile])assert.ok(Object.hasOwn(refs,nativeProfile),`${id} declares its selectable native profile`);
}

// Gap entries are explicit and never masquerade as a linked calculation.
for(const [id,gap] of Object.entries(N.normativeGaps)){
 assert.ok(ids.has(id),`gap points to an existing tool: ${id}`);
 assert.ok(N.topics[gap.topic],`gap topic exists: ${gap.topic}`);
 assert.equal(N.normativeClass({id}),'gap',`${id} is classified as a gap`);
 assert.equal(N.status({id}).gap,true,`${id} status surfaces the gap`);
}

// Norm-free and gap tools must not receive keyword-matched normative tables.
for(const t of T){
 const cls=N.normativeClass(t);
 if(cls==='norm-free'||cls==='gap') assert.equal(L.linksFor(t).length,0,`${t.id} shows no unverified normative table`);
}
console.log('Normative registry coverage: 230 tools classified, per-tool profiles registered, no silent substitution — PASS');
