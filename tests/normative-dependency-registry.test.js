const assert=require('node:assert/strict');
const store=new Map();
global.localStorage={getItem:k=>store.has(k)?store.get(k):null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)};
global.window=global;
require('../src/iec-ampacity-db.js');
require('../src/iec-installation-catalog.js');
require('../src/iec-reference.js');
require('../src/iec-reference-view.js');
require('../src/normative.js');
require('../src/normative-tool-profiles.js');
const N=global.EANormative;
const TP=global.EANormativeToolProfiles;
assert.match(global.EAIecReference.note,/IEC 60364-5-52:2009\/COR1:2011/,'IEC reference identifies the corrigendum using the official IEC designation');
assert.doesNotMatch(global.EAIecReference.note,/AC1:2011/,'IEC reference does not use the incorrect AC1 designation');
assert.match(global.EAIecReferenceView.panelHtml({id:'cable_sizing_full'},'iec'),/IEC 60364-5-52:2009\/COR1:2011/,'IEC calculation panel displays the verified corrigendum designation');
assert.equal(typeof N.applicableStandardsFor,'function');
assert.equal(typeof N.normativeClass,'function');
assert.equal(typeof N.normFree,'function');
assert.ok(N.normativeReferences.ampacity.iec,'ampacity standards have an explicit registry entry');
assert.match(N.profiles.iec.docs,/B\.52\.2–B\.52\.21/,'IEC profile metadata lists the embedded table range');
assert.match(N.profiles.iec.docs,/AMD1:2024 не включена/,'IEC profile metadata identifies the excluded amendment');
for(const [id,key,expected] of [
 ['cablemulti','ampacity','IEC 60364-5-52:2009'],
 ['cablebydrop','voltage_drop','IEC 60364-5-52:2009'],
 ['cablesc','short_circuit','серия IEC 60909; IEC 60364-4-43 и IEC 60364-5-54'],
 ['earth','grounding','IEC 60364-5-54; IEC 60364-4-41'],
 ['insnorm','insulation','IEC 60364-6; серия IEC 61557 и применимые стандарты на продукцию'],
 ['spd_select','lightning','серия IEC 62305; серия IEC 61643']
]){
 const refs=N.applicableStandardsFor({id});
 assert.ok(refs.some(r=>r.topic===key&&r.standard===expected),`${id} is linked to ${expected}`);
 for(const r of refs){assert.ok(!r.url,`${id} reference carries no external link`);assert.ok(r.scope&&r.clauses&&r.embedded,`${id} reference discloses scope and implementation limits`)}
}
for(const topic of ['ampacity','voltage_drop','installation']){
 const ref=N.normativeReferences[topic].iec;
 assert.equal(ref.standard,'IEC 60364-5-52:2009',`${topic} metadata matches the local source edition`);
 assert.match(ref.embedded,/AMD1:2024 не включена/,`${topic} does not imply AMD1:2024 is applied`);
}
assert.ok(N.requirementsFor({id:'cablebydrop'}).some(x=>x.key==='voltage_drop'));

// Every per-calculation profile must be registered in TOPICS and expose its own
// standard, not a topic-level substitute.
const perTool=['mccb_calibration_csa_5_16','motor_nec_430','bare_wire_ampacity_pue','bare_round_misc_ampacity_pue','busbar_package_box_pue','vl_min_section_pue','vl_earthing_limit_pue','vl_corona_diameter_pue','fire_zone_ip_pue','earth_electrode_min_pue','motor_duty_cycle_iec_60034_1','motor_temp_rise_iec_60034_1','contactor_test_iec_60947_4','overload_relay_iec_60947_4_1','motor_losses_iec_60034_2_2','spd_check'];
for(const id of perTool){
 const t={id};
 assert.equal(N.normativeClass(t),'linked',`${id} is registered as normative-dependent`);
 assert.ok(N.requirementsFor(t).length>0,`${id} has a topic`);
 const cfg=TP.configFor(t);
 assert.ok(cfg,`${id} has a per-tool profile`);
 const profile=TP.nativeProfile(t);
 const refs=N.applicableStandardsFor(t,profile);
 assert.ok(refs.length&&!refs[0].missing,`${id} has a reference for its native profile ${profile}`);
 assert.equal(TP.defaultProfile(t),N.selectableProfiles[N.state.profile]?N.state.profile:'iec',`${id} follows the selected IEC/PUE profile instead of silently switching to ${profile}`);
}
const coronaIecRefs=N.applicableStandardsFor({id:'vl_corona_diameter_pue'},'iec');
assert.ok(coronaIecRefs.some(r=>/CISPR TR 18-1/.test(r.standard)&&/CISPR TR 18-3/.test(r.standard)&&!r.missing),'corona IEC is linked to CISPR TR 18-1/18-3');
const coronaPueRefs=N.applicableStandardsFor({id:'vl_corona_diameter_pue'},'pue');
assert.ok(coronaPueRefs.some(r=>/ПУЭ/.test(r.standard)&&/2\.5\.6/.test(r.clauses)&&!r.missing),'corona PUE references table 2.5.6');
assert.equal(typeof N.selectableProfiles,'object','selectable profiles object exists');
assert.ok(N.selectableProfiles.iec,'IEC is selectable');
assert.ok(N.selectableProfiles.pue,'PUE is selectable');
console.log('Normative dependency registry — PASS');