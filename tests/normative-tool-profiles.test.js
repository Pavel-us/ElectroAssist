'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');

const store=new Map();
global.localStorage={getItem:k=>store.has(k)?store.get(k):null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)};
global.window=global;
require('../src/iec-ampacity-db.js');
const {T,vals}=require('../src/core2.js');
require('../src/normative.js');
require('../src/normative-tool-profiles.js');

const TP=global.EANormativeToolProfiles;
assert.ok(TP,'per-calculation normative profile module is exposed');
assert.equal(typeof TP.configFor,'function');
assert.equal(typeof TP.statusFor,'function');
assert.equal(typeof TP.defaultProfile,'function');
assert.deepEqual(Object.keys(global.EANormative.profiles),['iec','pue'],'per-calculation normative choices contain only IEC and PUE/GOST');
assert.deepEqual(Object.keys(global.EANormative.normativeReferences.ampacity),['iec','pue'],'public normative registry contains only IEC and PUE/GOST');

// Every section that used to carry a standard in its title must be registered
// and must no longer show the standard in the title.
const standardRe=/(ПУЭ|IEC|CSA|UL\b|ГОСТ|EN\s?\d|IEEE)/;
const aliasRe=/(ПУЭ|IEC|CSA|UL\b|ГОСТ|EN\s?\d|IEEE)/i;
const registered=Object.keys(TP.tools);
assert.equal(registered.length,25,`expected 25 standard-specific sections, got ${registered.length}`);
for(const id of registered){
 const t=T.find(x=>x.id===id);
 assert.ok(t,`registered tool ${id} exists`);
 assert.ok(!standardRe.test(t.n),`${id} title must not hardcode a standard: ${t.n}`);
 assert.ok(t.y&&aliasRe.test(t.y),`${id} keeps standard names in search aliases`);
}

// The default follows the profile chosen in «Нормы», even when the calculation
// has no table for it. It must not silently fall back to its native standard.
const pueTool=T.find(t=>t.id==='vl_min_section_pue');
const overloadTool=T.find(t=>t.id==='cable_overload_pue');
assert.equal(TP.nativeProfile(overloadTool),'pue','cable overload keeps PUE as its native table branch');
assert.deepEqual(TP.configFor(overloadTool).supported,['pue','iec'],'IEC overload protection is advertised');
const overloadIecStatus=TP.statusFor(overloadTool,{normProfile:'iec'});
assert.equal(overloadIecStatus.available,true,'IEC overload protection is implemented in this calculation');
const overloadIec=overloadTool.fn(vals(overloadTool,{normProfile:'iec'}));
assert.ok(!overloadIec.some(r=>r[3]==='bad'),'IEC overload selection calculates by 433.1 instead of using PUE tables');
assert.ok(overloadIec.some(r=>/IEC 60364-4-43/.test(String(r[1]))),'IEC overload branch cites IEC 60364-4-43');
const fireZoneTool=T.find(t=>t.id==='fire_zone_ip_pue');
assert.equal(TP.statusFor(fireZoneTool,{normProfile:'iec'}).available,true,'IEC fire-protection checks are implemented in this calculation');
const fireIec=fireZoneTool.fn(vals(fireZoneTool,{normProfile:'iec'}));
assert.ok(fireIec.some(r=>/ГОСТ Р 50571\.17-2000/.test(String(r[1]))),'IEC fire branch cites ГОСТ Р 50571.17-2000');
assert.equal(TP.defaultProfile(pueTool),'iec','PUE-only section follows the global IEC selection');
assert.equal(TP.nativeProfile(pueTool),'pue','PUE remains the native profile of the section');
const dutyTool=T.find(t=>t.id==='motor_duty_cycle_iec_60034_1');
assert.equal(TP.defaultProfile(dutyTool),'iec','IEC section defaults to the global IEC selection');
assert.equal(TP.nativeProfile(dutyTool),'iec','IEC is the native profile of the section');
const mccbTool=T.find(t=>t.id==='mccb_calibration_csa_5_16');
assert.equal(TP.defaultProfile(mccbTool),'iec','breaker section follows the global IEC selection');
assert.equal(TP.nativeProfile(mccbTool),'iec','IEC is the native profile of the breaker section');

// The IEC profile uses the material-specific Swedish NNA tables in BS EN 50341-2-18:2016.
const iecResult=pueTool.fn({normProfile:'iec',iecVoltage:'55',iecMaterial:'al-steel'});
assert.ok(!iecResult.some(r=>r[3]==='bad'),'explicit normProfile=iec does not refuse the calculation');
assert.equal(iecResult.find(r=>r[0]==='Наименьшее допустимое сечение')?.[1],62,'reinforced aluminium conductor requires 62 mm² in the selected voltage class');
assert.match(String(iecResult.find(r=>r[0]==='Основание')?.[1]),/BS EN 50341-2-18:2016.*9\.1\/SE\.1/);

// Complete tables 9.1/SE.1–9.3/SE.1 of the Swedish NNA checked against the source copy.
const nnaTables={
 'al-steel':{'24':[62,'9.1/SE.1'],'55':[62,'9.1/SE.1'],'84':[99,'9.1/SE.1'],above84:[157,'9.1/SE.1']},
 'al-alloy':{'24':[99,'9.1/SE.1'],'55':[99,'9.1/SE.1'],'84':[157,'9.1/SE.1'],above84:[241,'9.1/SE.1']},
 al:{'24':[157,'9.1/SE.1'],'55':[157,'9.1/SE.1'],'84':[241,'9.1/SE.1'],above84:[329,'9.1/SE.1']},
 steel:{'24':[33,'9.2/SE.1'],'55':[33,'9.2/SE.1'],'84':[33,'9.2/SE.1'],above84:[52,'9.2/SE.1']},
 copper:{'24':[25,'9.3/SE.1'],'55':[35,'9.3/SE.1'],'84':[50,'9.3/SE.1'],above84:[120,'9.3/SE.1']}
};
for(const [iecMaterial,voltageRows] of Object.entries(nnaTables)){
 for(const [iecVoltage,[area,table]] of Object.entries(voltageRows)){
  const result=pueTool.fn({normProfile:'iec',iecVoltage,iecMaterial});
  assert.equal(result.find(r=>r[0]==='Наименьшее допустимое сечение')?.[1],area,`${iecMaterial}/${iecVoltage}: minimum section`);
  assert.match(String(result.find(r=>r[0]==='Основание')?.[1]),new RegExp('9\\.\\d/SE\\.1'),`${iecMaterial}/${iecVoltage}: source table`);
  assert.match(String(result.find(r=>r[0]==='Основание')?.[1]),new RegExp(table.replace('/','\\/')),`${iecMaterial}/${iecVoltage}: table ${table}`);
  assert.match(String(result.find(r=>r[0]==='Статус данных')?.[1]),/сверены с таблицами 9\.1\/SE\.1–9\.3\/SE\.1/,'source verification status');
 }
}

// Global IEC without an explicit per-section override: the calculation now runs
// the IEC branch instead of producing a silent fallback.
const autoRun=pueTool.fn({});
assert.ok(!autoRun.some(r=>r[3]==='bad'),'global IEC runs the IEC calculation instead of refusing');
assert.equal(autoRun.find(r=>r[0]==='Наименьшее допустимое сечение')?.[1],62,'global IEC uses the default reinforced-aluminium material and voltage class');

// An explicit supported profile runs the real calculation.
const pueResult=pueTool.fn({kind:'vli-branch',ice:'10',wire:'AC',cross:'none',S:0,normProfile:'pue'});
assert.ok(pueResult.some(r=>String(r[1]).includes('16 мм²')),'explicit PUE profile calculates the branch minimum section');

// Obsolete per-calculation choices are ignored; only selectable IEC/PUE profiles resolve.
assert.equal(TP.selectedProfile(pueTool,{normProfile:'vde'}),'iec','legacy non-selectable override resolves to global IEC');

// Switching the global profile back to PUE makes the calculation use PUE data again.
global.EANormative.save({profile:'pue'});
const pueAgain=pueTool.fn({kind:'vli-branch',ice:'10',wire:'AC',cross:'none',S:0});
assert.ok(pueAgain.some(r=>String(r[1]).includes('16 мм²')),'global PUE selection restores the PUE calculation');
global.EANormative.save({profile:'iec'});

// Status object reflects the per-section choice.
const stPue=TP.statusFor(pueTool,{normProfile:'pue'});
assert.equal(stPue.profileId,'pue');
assert.equal(stPue.available,true);
assert.match(stPue.message,/ПУЭ/);
const stIec=TP.statusFor(pueTool,{normProfile:'iec'});
assert.equal(stIec.available,true);
assert.match(stIec.message,/BS EN 50341-2-18:2016/);

// Duty-cycle definitions are available in both profiles; PUE/GOST uses ГОСТ IEC 60034-1-2024.
const dutyOk=dutyTool.fn(vals(dutyTool,{duty:'S1'}));
assert.ok(dutyOk.some(r=>/S1/.test(String(r[1]))),'IEC duty cycle is calculated for IEC profile');
const dutyPue=dutyTool.fn(vals(dutyTool,{duty:'S1',normProfile:'pue'}));
assert.ok(dutyPue.some(r=>/S1/.test(String(r[1]))),'duty cycle is calculated for PUE/GOST profile');
assert.ok(dutyPue.some(r=>/ГОСТ IEC 60034-1-2024/.test(String(r[1]))),'PUE/GOST duty cycle cites ГОСТ IEC 60034-1-2024');

// UI wiring: no header PUE button, always-visible Norms button, no duplicate
// per-calculation selector; the profile is chosen once in «Нормы».
const ui=fs.readFileSync(path.join(__dirname,'..','src','ui.js'),'utf8');
assert.ok(!/b\.id==='pueRef'/.test(ui),'header PUE button handler is removed');
assert.ok(!/normButton\.hidden/.test(ui),'Norms button is never hidden by the list or render code');
assert.ok(!/toolNormBlock\(t\)/.test(ui),'calculation panel does not duplicate the normative selector');
assert.ok(!/data-k="normProfile"/.test(ui),'profile is chosen only in «Нормы»');
assert.ok(!/id="normPueRef"/.test(ui),'PUE reference button is removed from the Norms dialog');
assert.match(ui,/function updateNormButton\(\)/,'header Norms button reflects the applied standard');
assert.match(ui,/b\.textContent='Норматив '\+short/,'header label uses the short profile name');
assert.match(ui,/updateNormButton\(\);\s*list\(\)/,'header label is initialized on startup');
assert.match(ui,/function refreshAfterNormChange\(\)\{[^}]*updateNormButton\(\)/,'header label refreshes after a profile change');
for(const [id,short] of [['iec','IEC'],['pue','ПУЭ']]){
 assert.equal(global.EANormative.profiles[id].short,short,`${id} profile exposes the short header label ${short}`);
}
assert.match(global.EANormative.profiles.pue.label,/ГОСТ/,'ГОСТ is part of the PUE selector entry');
const html=fs.readFileSync(path.join(__dirname,'..','src','index.html'),'utf8');
assert.ok(!/id="pueRef"/.test(html),'header PUE button is removed from markup');
assert.match(html,/id="norm"/,'Norms button stays in the header');
assert.match(html,/normative-tool-profiles\.js/,'per-tool profile module is loaded');

console.log('Per-calculation normative profiles: neutral titles, explicit refusal, UI wiring — PASS');
