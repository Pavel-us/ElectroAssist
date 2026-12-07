const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {T,vals}=require('../src/core2.js');
const get=id=>T.find(t=>t.id===id);
const required={
  '1. Погрешности и метрология':['metrology_error_budget_full','kip_channel_error','pcal','vari'],
  '2. Электрические измерительные цепи':['measurement_circuit_design','ammeter_burden_resistance','loop_voltage_budget','resconduct'],
  '3. Градуировка и масштабирование':['signal_scaling_diagnostics','calibration_curve_points'],
  '4. Расход по перепаду давления':['dpflow','dpflow_iso5167_equation','massflow','gas_standard_conditions_full'],
  '5. ПИД-регулирование':['pid_zn_tuning','pid_closed_loop_sim','process_step_response','process_second_order_smith','smith_predictor_sim'],
  '6. Поправки на условия измерения':['gas_standard_conditions_full','temperature_correction_expansion','rtd'],
  '7. Трубопроводы и поток':['pipe_sizing_flow','dpflow_iso5167_equation'],
  '8. Динамика процессов':['process_step_response','process_second_order_smith','smith_predictor_sim','pid_closed_loop_sim'],
  '9. Помехи и измерительные линии':['emc_coupling_estimate','emc_cable_guidance','cable_routing_planner','loop_voltage_budget','measurement_circuit_design']
};
for(const [section,ids] of Object.entries(required))for(const id of ids)assert.ok(get(id),`${section}: missing ${id}`);

const routing=get('cable_routing_planner');
const routeRows=routing.fn(vals(routing,{kind:'analog',route:'tray',nearPower:'yes',parallel:20,cross:'parallel',environment:'normal',access:'good',shield:'unknown',bond:'unverified'}));
assert.ok(routeRows.some(r=>r[0]==='Совместная прокладка'&&String(r[1]).includes('Не прокладывайте параллельно')),'cable routing planner should flag signal cables alongside power/VFD cables');
assert.ok(routeRows.some(r=>r[0]==='Обязательные проверки перед выпуском'),'cable routing planner should provide a pre-installation checklist');

const flow=get('dpflow_iso5167_equation');
const fr=flow.fn(vals(flow,{D:.1,d:.05,dp:10000,rho:1000,C:.61,eps:1,mu:.001}));
assert.ok(Math.abs(fr.find(r=>r[0]==='Массовый расход по уравнению сужающего устройства')[1]-5.532088060914365)<1e-9);
assert.ok(fr.some(r=>r[0]==='Нормативный статус'&&String(r[1]).includes('НЕ полностью автоматическая')),'ISO calculator must not claim full normative verification');
const loop=get('loop_voltage_budget');
const lr=loop.fn(vals(loop,{Vs:30,I:20,Rtx:250,Rin:100,Rbar:20,L:100,S:.75,Vmin:12,margin:2}));
assert.ok(lr.some(r=>r[0]==='Максимальная длина линии по напряжению'&&r[1]>0));
const temp=get('temperature_correction_expansion');
assert.ok(Math.abs(temp.fn(vals(temp,{mode:'resistance',R0:100,T0:20,T:80,alpha:.00393}))[0][1]-123.58)<1e-9);
const smith=get('smith_predictor_sim');
assert.ok(smith.fn(vals(smith,{duration:10,dt:.1})).some(r=>r[0]==='О модели'));
const ui=fs.readFileSync(path.join(__dirname,'../src/ui.js'),'utf8');
assert.ok(ui.includes('t.fn(v)'),'UI renderer uses calculator registry functions');
console.log(`Update 1 nine-section coverage audit: ${Object.keys(required).length} sections, ${Object.values(required).flat().length} required tool references present; regression checks PASS.`);
console.log('Note: registry/formula tests do not equal manual GUI/Tauri verification; ISO 5167 coefficient selection remains user-supplied and is explicitly marked non-automatic.');
