'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const links = require('../src/tool-links.js');
const relations = require('../src/catalog-relations.js');
const { T, vals } = require('../src/core2.js');
const src = path.join(__dirname, '..', 'src');

const power = T.find(t => t.id === 'power');
const phase = T.find(t => t.id === 'phasebalance');
assert.ok(power && phase, 'linked calculators must exist');

// Default 3-phase power opens phasebalance with equal phase voltages/currents as a start point.
const base = links.forSource('power', vals(power, {}));
assert.equal(base.length, 1);
assert.equal(base[0].to, 'phasebalance');
assert.equal(base[0].label, 'Проверить перекос фаз');
assert.equal(base[0].prefill.Uph, 230.94, 'фазное напряжение округляется до сотых');
assert.deepEqual([base[0].prefill.U1, base[0].prefill.U2, base[0].prefill.U3], [230.94, 230.94, 230.94]);
assert.ok(!String(base[0].prefill.U1).includes('940107'), 'в поля не попадает длинная дробная часть');
assert.deepEqual([base[0].prefill.I1, base[0].prefill.I2, base[0].prefill.I3], [20, 20, 20]);
assert.deepEqual([base[0].prefill.cos1, base[0].prefill.cos2, base[0].prefill.cos3], [0.8, 0.8, 0.8]);
assert.match(base[0].note, /равные токи L1–L3 = 20 А/);
assert.match(base[0].note, /Замените напряжения и токи на фактические/);
const phaseRows = phase.fn(vals(phase, base[0].prefill));
assert.equal(phaseRows[0][0], 'Средний ток фаз');
assert.equal(phaseRows[0][1], 20);

// N multiplies the starting current; phase voltage and inverse mode are handled.
const many = links.forSource('power', vals(power, { N: 3 }));
assert.equal(many[0].prefill.I1, 60);
assert.match(many[0].note, /N = 3/);
const phaseVoltage = links.forSource('power', vals(power, { Ukind: 'phase', U: 230 }));
assert.ok(Math.abs(phaseVoltage[0].prefill.Uph - 230) < 1e-9);
const inverse = links.forSource('power', vals(power, { mode: 'p', P: 10, U: 400, cos: 0.8 }));
assert.ok(Math.abs(inverse[0].prefill.I1 - 12.5 * 1000 / (Math.sqrt(3) * 400)) < 0.01, 'расчётный ток округлён до сотых');
assert.match(inverse[0].note, /ток рассчитан по активной мощности P и cosφ/);

// Link is offered only for valid 3-phase AC calculations.
assert.deepEqual(links.forSource('power', vals(power, { ph: 1 })), []);
assert.deepEqual(links.forSource('power', vals(power, { ph: 0 })), []);
assert.deepEqual(links.forSource('power', vals(power, { U: 0 })), []);
assert.deepEqual(links.forSource('power', vals(power, { cos: 1.2 })), []);

// General mechanism supports registering another link without UI changes.
assert.equal(links.register({ from: 'power', to: 'demo', transfer: () => ({ values: { X: 1 }, label: 'Демо', note: 'Тест' }) }), true);
const demo = links.forSource('power', vals(power, {})).find(x => x.to === 'demo');
assert.deepEqual(demo.prefill, { X: 1 });
assert.equal(demo.label, 'Демо');

// Separate result row explains which result to use.
const powerRows = power.fn(vals(power, {}));
assert.ok(powerRows.some(r => r[0] === 'Какой итог брать' && /симметричной/.test(r[1]) && /Суммарная/.test(r[1])));
assert.ok(phaseRows.some(r => r[0] === 'Какой итог брать' && /Оценка перекоса/.test(r[1])));

// UI integration: active result link, transfer notice and shared styles.
const ui = fs.readFileSync(path.join(src, 'ui.js'), 'utf8');
const html = fs.readFileSync(path.join(src, 'index.html'), 'utf8');
assert.ok(html.includes('<script src="tool-links.js" defer></script>'), 'tool-links.js is loaded by the page');
assert.ok(ui.includes('function transferNoticeFor(meta)') && ui.includes('cur.transferNotice=transferNoticeFor(meta)'), 'openTool carries transfer notice metadata');
assert.ok(ui.includes('function transferLinksHtml(t,v,rows)') && ui.includes('data-transfer-to="${normEsc(x.to)}"'), 'result renders active related-calculation buttons');
assert.ok(ui.includes('forSource(t.id,v||{},{resultRows:rows||[],tool:t})') && ui.includes('cur.lastResultRows=r'), 'result rows are passed to link rules');
assert.ok(ui.includes('b.dataset.transferTo&&b.dataset.transferFrom') && ui.includes('openTool(link.to,link.prefill,{from:cur.n,fromId:cur.id,note:link.note,transferred:link.transferred,attention:link.attention,limitations:link.limitations,chain})') && ui.includes('cloneTransferChain(cur.transferChain)'), 'clicking the link opens target with prefill, provenance, limitations, chain and notice');
assert.ok(html.includes('.transfer-notice{') && html.includes('.result-transfer{'), 'transfer notice and link block have styles');
assert.ok(ui.includes('function phaseTransitionHtml(t,v)') && ui.includes('id="phaseTransitionHost"') && ui.includes('refreshPhaseTransition(t,v)'), 'power offers a visible transition to phasebalance near the inputs');
assert.ok(ui.includes("t.id!=='power'") && ui.includes("x.to==='phasebalance'") && ui.includes('Несимметричная нагрузка?'), 'the phase transition hint is specific to the three-phase power calculation');
assert.ok(html.includes('.phase-transition{') && html.includes('.phase-transition .transfer-link{'), 'phase transition hint has styles');

// Return navigation: the transfer chain keeps snapshots of the source calc.
assert.ok(ui.includes('let toolReturnStack=[]') && ui.includes('function snapshotToolState(t)') && ui.includes('function restoreToolState(t,snapshot)'), 'tool navigation keeps a return stack with state snapshots');
assert.ok(ui.includes('v:Object.assign({},t.v||{})') && ui.includes('advOpen:!!t.advOpen') && ui.includes('outUnits:t.outUnits?') && ui.includes('transferNotice:t.transferNotice?') && ui.includes('transferHighlight:t.transferHighlight?'), 'snapshot preserves inputs, advanced state, units, notice and transfer highlights');
assert.ok(ui.includes('data-transfer-back') && ui.includes('← Вернуться к «') && ui.includes('const snapshot=toolReturnStack.pop()'), 'transfer notice shows a back action that pops the snapshot');
assert.ok(ui.includes('const isRestore=!!(meta&&meta.restore&&meta.snapshot)') && ui.includes('if(isTransfer&&cur&&cur.id!==id)toolReturnStack.push(snapshotToolState(cur))') && ui.includes('else if(!isRestore)toolReturnStack=[]'), 'normal navigation clears the stack while transfer/restore preserves it');
assert.ok(ui.includes("else if(b.id==='bk'){toolReturnStack=[]"), 'main back-to-catalog action clears the transfer stack');
assert.ok(html.includes('.transfer-back{'), 'return button has styling');

// Возврат переносит обратно совместимые значения, полученные в целевом расчёте.
assert.ok(ui.includes('function returnSyncSnapshot(snapshot,target)') && ui.includes('const RETURN_SYNC_ALIASES='), 'возврат синхронизирует значения из целевого расчёта в исходный');
assert.ok(ui.includes('const synced=returnSyncSnapshot(snapshot,cur)') && ui.includes('openTool(synced.id,synced.v,{restore:true,snapshot:synced})'), 'кнопка «Вернуться» передаёт обогащённый снимок исходного расчёта');
assert.ok(ui.includes('cablebybreaker:{U:\'U\',ph:\'ph\',mat:\'mat\''), 'возврат в cablebybreaker принимает xkm и общие поля линии');
assert.ok(ui.includes("insul:v=>({insulation:String(v).toLowerCase()==='xlpe'?'XLPE':'PVC'})"), 'возврат в cable_sizing_full сопоставляет insul → insulation');
assert.ok(ui.includes("temp:v=>({ambientC:v})") && ui.includes("ph:(v,sv,tv)=>({ph:Number(v)===3?'3':'1',currentType:Number(v)===0?'dc':'ac'})"), 'возврат в cable_sizing_full сопоставляет temp → ambientC и сеть/DC');
assert.ok(ui.includes("currentType:(v,sv,tv)=>({ph:v==='dc'?0:(String(tv.ph)==='3'?3:1)})") && ui.includes("kother:v=>({kt:v})"), 'возврат в quick восстанавливает ph/DC и kt');
assert.ok(ui.includes("install:v=>({install:v==='pipe'?'conduit':v}),du:v=>({drop:v})"), 'возврат в cablemulti сопоставляет pipe → conduit и du → drop');
assert.ok(ui.includes("condT:v=>({T:v})") && ui.includes("T:v=>({condT:v})"), 'возврат между cablebywire и cablebydrop сопоставляет condT ↔ T');
assert.ok(ui.includes('Object.keys(selected.prefill).forEach(key=>keys.add(key))'), 'выбранный из каталога кабель в целевом расчёте участвует в возврате');
assert.ok(ui.includes('function returnSyncNotice(t)') && ui.includes('data-return-sync-dismiss') && ui.includes('returnSyncNotice(t)}'), 'обновлённые при возврате поля показываются с возможностью скрыть уведомление');
assert.ok(ui.includes("if(String(nextV[key])===String(value))return;"), 'неизменившиеся значения не перезаписывают исходный расчёт');
assert.ok(ui.includes('function selectedCableReportText(t)') && ui.includes('function selectedCableLabel(t,sel)') && ui.includes("'Выбранный кабель для расчёта'"), 'выбранный кабель для расчёта формируется для журнала, закрепления и печати');
assert.ok(ui.includes("inputs.push([selectedCableLabel(cur,sel),cableText])"), 'в печатном листе выбранный элемент стоит в начале исходных данных с подписью по типу');
assert.ok(ui.includes("out.push({key:'selected_catalog_cable',label:selectedCableLabel(t,sel)"), 'в закреплённый расчёт выбранный элемент попадает первым полем');
assert.ok(ui.includes("if(kind==='motor')return 'Выбранный двигатель для расчёта'") && ui.includes("if(kind==='transformer')return 'Выбранный трансформатор для расчёта'") && ui.includes("if(kind==='vfd')return 'Выбранный ЧРП для расчёта'") && ui.includes("if(kind==='accessory')return 'Выбранное изделие каталога для расчёта'") && ui.includes("if(kind==='wire')return 'Выбранное стандартное сечение для расчёта'") && ui.includes("if(kind==='sip')return 'Выбранный провод СИП для расчёта'"), 'подпись строки отчёта зависит от типа выбранного изделия');
assert.ok(ui.includes('selectedCable={pid:record.pid') && ui.includes('chain,selectedCable}'), 'переход из каталога сохраняет выбранный кабель для отчёта в целевом расчёте');
assert.ok(ui.includes('calculationCable:cloneSelectedCatalogCable(t.calculationCable)'), 'выбранный кабель для отчёта сохраняется в снимках возврата');
const journalSource = fs.readFileSync(path.join(src, 'journal.js'), 'utf8');
assert.ok(journalSource.includes('function selectedCableReportText(t)') && journalSource.includes('function selectedCableInput(t)'), 'журнал формирует строку выбранного кабеля');
assert.ok(journalSource.includes('return cable?[cable,...items]:items;'), 'в журнале и протоколах выбранный кабель добавляется в начало исходных данных');

// Thematic links without data transfer come from EACatalogRelations.
assert.ok(relations.related('spd_select').includes('spd_check'), 'catalog relations expose thematic pairs');
assert.ok(ui.includes("R.related(t.id)") && ui.includes('data-related-tool="${normEsc(x.id)}"') && ui.includes('Открыть по теме ('), 'result renders a collapsible thematic related-tools block');
assert.ok(ui.includes('else if(b.dataset.relatedTool){if(toolAvailableInCurrentProfile(b.dataset.relatedTool))openTool(b.dataset.relatedTool,{})}'), 'thematic related button opens the tool without prefill and respects the active profile');
assert.ok(html.includes('.result-related{') && html.includes('.result-related-buttons{') && html.includes('.result-related-link{'), 'thematic related block has styles');

// Cable cluster: cable_sizing_full → protect / mcb / loop.
const sizing = T.find(t => t.id === 'cable_sizing_full');
const protect = T.find(t => t.id === 'cable_protect');
const mcb = T.find(t => t.id === 'mcb');
const loop = T.find(t => t.id === 'loop');
const sizingValues = vals(sizing, {});
const sizingRows = sizing.fn(sizingValues);
const sizingLinks = links.forSource('cable_sizing_full', sizingValues, {resultRows: sizingRows, tool: sizing});
assert.deepEqual(sizingLinks.map(x => x.to).sort(), ['cable_protect', 'loop', 'mcb']);
const toProtect = sizingLinks.find(x => x.to === 'cable_protect');
assert.equal(toProtect.prefill.Ib, 32);
assert.equal(toProtect.prefill.S, 25);
assert.equal(toProtect.prefill.Isc, 6000);
assert.equal(toProtect.prefill.Ik, 6000);
assert.equal(toProtect.prefill.mat, 'cu');
assert.equal(toProtect.prefill.insul, 'xlpe');
assert.match(toProtect.note, /Проверьте номинал защиты In/);
assert.ok(Array.isArray(protect.fn(vals(protect, toProtect.prefill))));
const toMcb = sizingLinks.find(x => x.to === 'mcb');
assert.equal(toMcb.prefill.I, 32);
assert.equal(toMcb.prefill.S, 25);
assert.ok(Array.isArray(mcb.fn(vals(mcb, toMcb.prefill))));
const toLoop = sizingLinks.find(x => x.to === 'loop');
assert.ok(Math.abs(toLoop.prefill.U - 400 / Math.sqrt(3)) < 1e-9);
assert.ok(Array.isArray(loop.fn(vals(loop, toLoop.prefill))));
const dcPower = links.forSource('cable_sizing_full', sizingValues, {resultRows: [['Минимальное сечение по расчёту', 16, 'мм²']]});
assert.equal(dcPower.find(x => x.to === 'cable_protect').prefill.S, 16, 'context result rows override transferred section');

// Cable cluster: breaker ↔ wire ↔ drop.
const breaker = T.find(t => t.id === 'cablebybreaker');
const wire = T.find(t => t.id === 'cablebywire');
const drop = T.find(t => t.id === 'cablebydrop');
const breakerValues = vals(breaker, {});
const breakerLinks = links.forSource('cablebybreaker', breakerValues, {resultRows: breaker.fn(breakerValues)});
assert.deepEqual(breakerLinks.map(x => x.to).sort(), ['cablebydrop', 'cablebywire']);
const b2w = breakerLinks.find(x => x.to === 'cablebywire');
assert.equal(b2w.prefill.S, 4);
assert.equal(b2w.prefill.U, 230);
assert.equal(b2w.prefill.mat, 'cu');
assert.ok(Array.isArray(wire.fn(vals(wire, b2w.prefill))));
const b2d = breakerLinks.find(x => x.to === 'cablebydrop');
assert.equal(b2d.prefill.I, 16);
assert.equal(b2d.prefill.S, 4);
assert.ok(Array.isArray(drop.fn(vals(drop, b2d.prefill))));
const wireValues = vals(wire, {});
const wireLinks = links.forSource('cablebywire', wireValues, {resultRows: wire.fn(wireValues)});
assert.deepEqual(wireLinks.map(x => x.to).sort(), ['cablebybreaker', 'cablebydrop']);
assert.ok(Array.isArray(drop.fn(vals(drop, wireLinks.find(x => x.to === 'cablebydrop').prefill))));
const w2b = wireLinks.find(x => x.to === 'cablebybreaker');
assert.equal(w2b.prefill.In, 25);
assert.ok(Array.isArray(breaker.fn(vals(breaker, w2b.prefill))));
const dropValues = vals(drop, {});
const dropLinks = links.forSource('cablebydrop', dropValues, {resultRows: drop.fn(dropValues)});
assert.deepEqual(dropLinks.map(x => x.to).sort(), ['cablebybreaker', 'cablebywire']);
assert.ok(Array.isArray(wire.fn(vals(wire, dropLinks.find(x => x.to === 'cablebywire').prefill))));
const d2b = dropLinks.find(x => x.to === 'cablebybreaker');
assert.equal(d2b.prefill.In, 16);
assert.ok(Array.isArray(breaker.fn(vals(breaker, d2b.prefill))));

// Motor cluster: current/power → motor select, starter, thermal relay, MPCB.
const motorPower = T.find(t => t.id === 'motor_current_power');
const motorSelect = T.find(t => t.id === 'motor_select');
const motorStarter = T.find(t => t.id === 'motor_starter_select');
const thermalRelay = T.find(t => t.id === 'thermal_relay_select');
const mpcb = T.find(t => t.id === 'motor_mpcb_select');
const mpValues = vals(motorPower, {});
const mpLinks = links.forSource('motor_current_power', mpValues, {resultRows: motorPower.fn(mpValues), tool: motorPower});
assert.deepEqual(mpLinks.map(x => x.to).sort(), ['motor_mpcb_select','motor_select','motor_starter_select','thermal_relay_select']);
const m2select = mpLinks.find(x => x.to === 'motor_select');
assert.equal(m2select.prefill.Pload, 15);
assert.equal(m2select.prefill.U, 400);
assert.equal(m2select.prefill.ph, 3);
assert.ok(Array.isArray(motorSelect.fn(vals(motorSelect, m2select.prefill))));
const m2starter = mpLinks.find(x => x.to === 'motor_starter_select');
assert.equal(m2starter.prefill.mode, 'power');
assert.equal(m2starter.prefill.P, 15);
assert.ok(Array.isArray(motorStarter.fn(vals(motorStarter, m2starter.prefill))));
const m2relay = mpLinks.find(x => x.to === 'thermal_relay_select');
assert.ok(Math.abs(m2relay.prefill.I - 27.036257610653056) < 1e-9);
assert.ok(Array.isArray(thermalRelay.fn(vals(thermalRelay, m2relay.prefill))));
const m2mpcb = mpLinks.find(x => x.to === 'motor_mpcb_select');
assert.ok(Math.abs(m2mpcb.prefill.I - 27.036257610653056) < 1e-9);
assert.ok(Array.isArray(mpcb.fn(vals(mpcb, m2mpcb.prefill))));
const motorCurrentValues = vals(motorPower, {mode: 'current', I: 30});
const currentStarter = links.forSource('motor_current_power', motorCurrentValues, {resultRows: motorPower.fn(motorCurrentValues)}).find(x => x.to === 'motor_starter_select');
assert.equal(currentStarter.prefill.mode, 'current');
assert.equal(currentStarter.prefill.I, 30);
assert.deepEqual(links.forSource('motor_current_power', vals(motorPower, { ph: 0 })).filter(x => x.to === 'motor_select' || x.to === 'motor_starter_select'), [], 'DC motor has no AC starter/select transfer');

// Motor select → VFD, VFD subsystem links.
const vfd = T.find(t => t.id === 'vfd');
const vfdReactor = T.find(t => t.id === 'vfdreactor');
const vfdFilter = T.find(t => t.id === 'vfd_filter_select');
const vfdBrake = T.find(t => t.id === 'vfd_brake_resistor_select');
const msValues = vals(motorSelect, {});
const msLinks = links.forSource('motor_select', msValues, {resultRows: motorSelect.fn(msValues), tool: motorSelect});
assert.equal(msLinks.length, 1);
assert.equal(msLinks[0].to, 'vfd');
assert.equal(msLinks[0].prefill.Pn, 15);
assert.equal(msLinks[0].prefill.fn, 50);
assert.equal(msLinks[0].prefill.p, 2);
assert.equal(msLinks[0].prefill.nn, 1470);
assert.ok(Array.isArray(vfd.fn(vals(vfd, msLinks[0].prefill))));
const vfdValues = vals(vfd, {});
const vfdLinks = links.forSource('vfd', vfdValues, {resultRows: vfd.fn(vfdValues), tool: vfd});
assert.deepEqual(vfdLinks.map(x => x.to).sort(), ['vfd_brake_resistor_select','vfd_filter_select','vfdreactor']);
const v2reactor = vfdLinks.find(x => x.to === 'vfdreactor');
assert.equal(v2reactor.prefill.motorP, 15);
assert.equal(v2reactor.prefill.motorF, 50);
assert.ok(Array.isArray(vfdReactor.fn(vals(vfdReactor, v2reactor.prefill))));
const v2brake = vfdLinks.find(x => x.to === 'vfd_brake_resistor_select');
assert.ok(v2brake.prefill.n1 > 0);
assert.ok(Array.isArray(vfdBrake.fn(vals(vfdBrake, v2brake.prefill))));
const reactorValues = vals(vfdReactor, {});
const r2filter = links.forSource('vfdreactor', reactorValues)[0];
assert.equal(r2filter.to, 'vfd_filter_select');
assert.equal(r2filter.prefill.I, 32);
assert.equal(r2filter.prefill.L, 30);
assert.equal(r2filter.prefill.carrier, 4);
assert.ok(Array.isArray(vfdFilter.fn(vals(vfdFilter, r2filter.prefill))));
const filterValues = vals(vfdFilter, {});
const f2reactor = links.forSource('vfd_filter_select', filterValues)[0];
assert.equal(f2reactor.to, 'vfdreactor');
assert.equal(f2reactor.prefill.I, 16);
assert.equal(f2reactor.prefill.cable, 50);
assert.equal(f2reactor.prefill.pwm, 4);
assert.ok(Array.isArray(vfdReactor.fn(vals(vfdReactor, f2reactor.prefill))));

// SPD select ↔ check.
const spdSelect = T.find(t => t.id === 'spd_select');
const spdCheck = T.find(t => t.id === 'spd_check');
const spdSelectValues = vals(spdSelect, {});
const s2check = links.forSource('spd_select', spdSelectValues)[0];
assert.equal(s2check.to, 'spd_check');
assert.equal(s2check.prefill.Uc, 275);
assert.equal(s2check.prefill.Up, 1.5);
assert.equal(s2check.prefill.Uw, 2.5);
assert.equal(s2check.prefill.In, 20);
assert.equal(s2check.prefill.system, 'TN-S');
assert.equal(s2check.prefill.mode, 'L-N');
assert.ok(Array.isArray(spdCheck.fn(vals(spdCheck, s2check.prefill))));
const spdCheckValues = vals(spdCheck, {});
const c2select = links.forSource('spd_check', spdCheckValues)[0];
assert.equal(c2select.to, 'spd_select');
assert.equal(c2select.prefill.U, 230);
assert.equal(c2select.prefill.Uc, 275);
assert.equal(c2select.prefill.In, 20);
assert.ok(Array.isArray(spdSelect.fn(vals(spdSelect, c2select.prefill))));
assert.deepEqual(links.forSource('spd_check', vals(spdCheck, {kind: 'signal'})), [], 'signal SPD check does not transfer to power SPD select');

console.log('Связанные расчёты: power/кабели/двигатель/ЧРП/УЗИП — PASS');
