const {T,runTests}=require('../src/core2.js');
const r=runTests();let bad=0;
for(const x of r){if(!x[3]){bad++;console.log('FAIL',x[0],x[1],'ожидалось',x[2])}}
console.log(`инструментов: ${T.length}, тестов: ${r.length}, ошибок: ${bad}`);
// Regression: R/L/C equivalent network now reports active/reactive power.
const vals = require('../src/core.js').vals;
const get = id => T.find(x => x.id === id);
const combo = get('combo');
const cRows = combo.fn(vals(combo, {t:'r', list:'100 100', U:10, f:50}));
if (Math.abs(cRows.find(x => x[0] === 'Активная мощность при последовательном соединении P = U²/Rэкв')[1] - 0.5) > 1e-9) throw new Error('RLC combo series active power regression');
if (Math.abs(cRows.find(x => x[0] === 'Активная мощность при параллельном соединении P = U²/Rэкв')[1] - 2) > 1e-9) throw new Error('RLC combo parallel active power regression');
const lightning = get('lightning_protection_screen');
if (!lightning) throw new Error('missing lightning protection screening calculator');
const lp = lightning.fn(vals(lightning, {class:'III',method:'sphere',h:5,offset:4,building:12,areaL:20,areaW:10}));
if (Math.abs(lp[1][1] - 45) > 1e-9) throw new Error('lightning sphere radius regression');
if (!get('cable_sizing_full')) throw new Error('missing comprehensive cable sizing calculator');
// Regression: absurd short-circuit current in kA must be rejected before any cable sizing result.
{
  const cable = get('cable_sizing_full');
  const base = {I:32,U:400,ph:'3',L:40,du:3,cos:.9,currentType:'ac',xkm:.08,mat:'cu',install:'',normMethod:'',method:'B2',variant:'',cores:4,loaded:3,insulation:'XLPE',ambientC:30,soilRho:2.5,group:1,parallel:1,kt:1,kg:1,kother:1,Ik:6,t:.2,k:115};
  const absurd = cable.fn(vals(cable,{...base,Ik:600000000000000000}));
  if (!String(absurd[0]?.[1]||'').includes('0…200 кА') || absurd.some(r=>String(r[0]).includes('Минимальное сечение'))) throw new Error('cable_sizing_full must reject extreme Ik (kA) without returning a candidate');
  const missingIk = cable.fn(vals(cable,{...base,Ik:0}));
  const thermal = missingIk.find(r=>r[0]==='Термическая стойкость I·√t ≤ k·S·n');
  if (!thermal || !String(thermal[1]).includes('Не проверена') || thermal[3]!=='warn') throw new Error('missing Ik must be explicitly marked as unverified, never as passed');
  if (!missingIk.some(r=>r[0]==='Статус термической проверки' && String(r[1]).includes('не подтверждён'))) throw new Error('missing Ik must downgrade final result status');
  const tenKa = cable.fn(vals(cable,{...base,Ik:10}));
  if (tenKa.some(r=>String(r[1]).includes('600000000000000000'))) throw new Error('normal 10 kA input should remain calculable');
  // Regression: when no normative installation table is selected, Ik must still constrain the dry sizing;
  // if no candidate passes, the closest candidate must not incorrectly collapse to the smallest section.
  const dryBase = {...base, I:10, L:1, du:10, Ik:0, t:1, k:115, parallel:1, install:'', normMethod:'', variant:'auto'};
  const dryNoIk = cable.fn(vals(cable, dryBase));
  const dryHighIk = cable.fn(vals(cable, {...dryBase, Ik:100}));
  const drySection = rows => rows.find(r => r[0] === 'Предварительное сечение без таблицы допустимого тока')?.[1];
  if (!(drySection(dryHighIk) > drySection(dryNoIk))) throw new Error('Ik must increase dry-calculation section when thermal withstand governs');
  if (drySection(dryHighIk) !== 400) throw new Error('when no listed section withstands Ik, nearest candidate must be the largest tested section, not the smallest');
  const dryThermal = dryHighIk.find(r => r[0] === 'Термическая стойкость I·√t ≤ k·S·n');
  if (!dryThermal || dryThermal[1] !== 'Не выполняется' || dryThermal[3] !== 'bad') throw new Error('high Ik must be explicitly shown as failing the thermal withstand check');
}
const normative = global.EANormative;
// IEC installation catalogue regression: unsupported E/F/G installation variants must not silently fall back to method C.
if (normative) {
  normative.save({profile:'iec', mode:'database'});
  const cable = get('cable_sizing_full');
  const base = {I:32,U:400,L:40,du:3,cos:.9,mat:'cu',ph:'3',install:'air',method:'C',variant:'31-F-touch',cores:3,loaded:3,insulation:'PVC',ambientC:30,group:1,parallel:1,kt:1,kg:1,kother:1,Ik:6,t:.2,k:115};
  const out = cable.fn(vals(cable, base));
  if (!String(out.find(x=>x[0]==='Подбор сечения')?.[1]||'').includes('РАСЧЁТ НЕ ВЫПОЛНЕН')) throw new Error('IEC installation variant 31-F-touch must not silently fall back to method C when F data are absent');
  const supportedVariantOut = cable.fn(vals(cable,{...base,variant:'20-C'}));
  const sourceLabel = String(supportedVariantOut.find(x=>x[0]==='Источник таблицы допустимого тока')?.[1]||'');
  if (!sourceLabel.includes('метод C')) throw new Error('IEC installation variant 20-C must select reference method C table');
  const correctedOut = cable.fn(vals(cable,{...base,variant:'20-C',ambientC:40,group:2}));
  const tf = correctedOut.find(x=>x[0]==='Поправка температуры по IEC')?.[1];
  const gf = correctedOut.find(x=>x[0].startsWith('Поправка группировки по IEC'))?.[1];
  if (tf !== 0.87 || gf !== 0.8) throw new Error(`IEC temperature/grouping corrections expected 0.87 and 0.8; got ${tf} and ${gf}`);
  const noTableOut = cable.fn(vals(cable,{...base,variant:'31-F-touch'}));
  if (!String(noTableOut.find(x=>x[0]==='Подбор сечения')?.[1]||'').includes('Ближайшие варианты')) throw new Error('unsupported IEC method must offer nearby explicit catalogue alternatives');
  // Without a catalogue variant, the broad installation choice must resolve the IEC reference method; the default B2 must not leak into air/tray/ground cases.
  for (const [install, expected] of [['air','метод C'],['pipe','метод B2'],['ground','метод D1']]) {
    const rows = cable.fn(vals(cable,{...base,variant:'auto',install,method:'B2'}));
    const resolved = String(rows.find(x=>x[0]==='Применённый метод IEC')?.[1]||'');
    if (!resolved.includes(expected.replace('метод ',''))) throw new Error(`IEC ${install} installation must resolve to ${expected}; got ${resolved}`);
  }
  normative.save({profile:'iec', mode:'database'});
}
const brake = get('vfd_brake_resistor_select');
if (!brake) throw new Error('missing brake resistor calculator');
const brakeOut = brake.fn(vals(brake,{J:.2,n1:1500,n2:0,t:5,cycles:12,eta:.8,Ubrake:700,IbrakeMax:20,Rmin:30,Pres:1000}));
if (Math.abs(brakeOut.find(x=>x[0]==='Расчётное минимальное сопротивление')[1]-35)>1e-9) throw new Error('brake resistor minimum R must include Ubrake/Imax');
if (Math.abs(brakeOut.find(x=>x[0]==='Пиковая электрическая мощность при заданном U и R')[1]-14000)>1e-9) throw new Error('brake resistor peak power calculation regression');
const coilSuppressor = get('coil_suppressor_select');
const coilRows = coilSuppressor.fn(vals(coilSuppressor,{kind:'dc',U:24,I:.1,P:2.4,L:.1,release:false}));
if (Math.abs(coilRows.find(x=>x[0]==='Запасённая магнитная энергия ½LI²')[1]-.0005)>1e-12) throw new Error('coil suppressor stored-energy calculation regression');
if (coilSuppressor.fn(vals(coilSuppressor,{kind:'dc',U:24,I:.1,P:2.4,L:0,release:false}))[0][3]!=='bad') throw new Error('coil suppressor must require inductance rather than silently assume it');
// Unsupported normative profile must not be mislabeled as a failed section search.
if (normative) {
  normative.save({profile:'vde', mode:'database'});
  const cable = get('cable_sizing_full');
  const out = cable.fn(vals(cable, {I:32,U:400,L:40,du:3,cos:.9,mat:'cu',ph:'3',install:'air',method:'C',cores:3,loaded:3,insulation:'PVC',ambientC:30,group:1,parallel:1,kt:1,kg:1,kother:1,Ik:6,t:.2,k:115}));
  if (!String(out.find(x=>x[0]==='Подбор сечения')?.[1]||'').includes('РАСЧЁТ НЕ ВЫПОЛНЕН')) throw new Error('unsupported normative conditions must not be reported as no suitable cable section');
  normative.save({profile:'iec', mode:'database'});
}

for (const id of ['pipe_sizing_flow','process_step_response','emc_coupling_estimate','transformer_parallel_compat']) if (!get(id)) throw new Error(`missing agreed engineering calculator ${id}`);
for (const id of ['metrology_error_budget_full','signal_scaling_diagnostics','calibration_curve_points','gas_standard_conditions_full']) if (!get(id)) throw new Error(`missing Update 1 instrumentation calculator ${id}`);
const met = get('metrology_error_budget_full').fn(vals(get('metrology_error_budget_full'), {x:48.2,ref:48,lo:0,hi:100,cls:.5,res:.1,uA:.05,uB:.1,k:2}));
if (Math.abs(met[0][1] - .2) > 1e-9 || Math.abs(met[2][1] + .2) > 1e-9) throw new Error('metrology error/correction regression');
const sig = get('signal_scaling_diagnostics').fn(vals(get('signal_scaling_diagnostics'), {mode:'signal_to_eng',type:'4_20',elo:0,ehi:100,x:12,under:3.6,over:21}));
if (Math.abs(sig[0][1] - 50) > 1e-9) throw new Error('signal scaling regression');
const cal = get('calibration_curve_points').fn(vals(get('calibration_curve_points'), {x:12}));
if (Math.abs(cal[0][1] - 52) > 1e-9) throw new Error('calibration curve regression');
const gas = get('gas_standard_conditions_full').fn(vals(get('gas_standard_conditions_full'), {Q:100,P:202.65,T:20,Z:1,Pb:101.325,Tb:20,Zb:1,rhob:1.2}));
if (Math.abs(gas[0][1] - 200) > 1e-9) throw new Error('gas standard conditions regression');
if (Math.abs(gas[1][1] - 240) > 1e-9) throw new Error('gas mass-flow regression when base density is supplied');
const gasCase = get('gas_standard_conditions_full').fn(vals(get('gas_standard_conditions_full'), {Q:100,P:500,T:40,Z:0.98,Pb:101.325,Tb:20,Zb:1,rhob:1.2}));
if (Math.abs(gasCase[0][1] - 471.37) > 0.02 || Math.abs(gasCase[1][1] - gasCase[0][1]*1.2) > 1e-8 || !Number.isFinite(gasCase[2][1])) throw new Error('gas full conditions regression: volume, mass flow and density must all be finite');
console.log('RLC power, lightning-protection screening, cable sizing, metrology, signal scaling, calibration curve, gas correction: PASS');

process.exit(bad?1:0);
