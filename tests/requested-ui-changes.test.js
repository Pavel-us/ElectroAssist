const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'..','src');
const core=require(path.join(root,'core2.js'));
const T=core.T;
const get=id=>T.find(x=>x.id===id);
assert.ok(core.SEC.kip && !core.SEC.tmp && !core.SEC.lvl,'temperature, level and flow no longer occupy separate categories');
assert.equal(get('rtd').s,'kip');
assert.equal(core.SEC.drv,undefined,'the obsolete Drives subsection is removed from the catalog');
for(const id of ['vfd','accel','vfdreactor','vfd_brake_resistor_select','vfd_filter_select','start'])assert.equal(get(id).s,'mot',`${id} should be in Motors and electric drives`);
assert.equal(get('enc').s,'asu','encoder calculation belongs to ASU TP');
for(const id of ['trafo','trafoinrush','trafo_perf','transformer_winding','transformer_turns'])assert.equal(get(id).s,'trafo',`${id} should be in Transformers`);
for(const id of ['cablebybreaker','cablebywire','cablebydrop','cablemulti','cablelength','distributed'])assert.equal(get(id).s,'cab',`${id} should be in Cables`);
for(const id of ['cable_protect','cable_max_length_ik','network_sc','cablesc','cablethermal','cableparams','conduitfill'])assert.equal(get(id).s,'cab',`${id} should be in Cable lines`);
assert.equal(get('selectivity_check').s,'prot','general protection selectivity remains in Electrical protection');
assert.equal(core.SEC.cab[0],'Кабели, провода и шины','cable category uses the approved Stage 2A title');
assert.equal(T.filter(t=>t.s==='mot').length,33,'motor section includes drives, starters, motor calculations and the winder reference after Stage 2A');
assert.equal(get('motor_select').s,'mot','motor selector must be in motor section');
assert.equal(get('motor_starter_select').s,'mot','contactor/magnetic starter and overload relay selection belongs to motor section');
const starter=get('motor_starter_select').fn({mode:'power',P:7.5,I:0,U:400,ph:3,cos:.84,eta:.89,cat:'AC-3',starts:6,reverse:false});
assert.ok(starter.some(x=>x[0]==='Предварительно выбранный номинал контактора'&&x[1]===18),'starter selection provides a preliminary contactor rating');
assert.ok(starter.some(x=>x[0]==='Подходящий диапазон регулировки теплового реле'&&x[1]==='12…18 А'),'starter selector calculates a thermal relay adjustment range that contains the motor current');
assert.ok(Math.abs(starter.find(x=>x[0]==='Расчётная установка шкалы')[1]-7.5*1000/(Math.sqrt(3)*400*.84*.89))<1e-9,'starter selector calculates a numeric preliminary relay setting');
assert.ok(starter.some(x=>x[0]==='Напряжение катушки контактора'&&x[1]==='24 В DC'),'contactor coil voltage is selected separately from motor voltage');
const deltaStarter=get('motor_starter_select').fn({mode:'current',P:7.5,I:18,U:400,ph:3,cos:.84,eta:.89,cat:'AC-3',starts:6,reverse:false,control:'230ac',relayConn:'delta',tripClass:'10A',Isc:8,Icu:10});
assert.ok(Math.abs(deltaStarter.find(x=>x[0]==='Расчётная уставка теплового реле')[1]-18/Math.sqrt(3))<1e-9,'inside-delta relay setting uses phase current');
assert.ok(deltaStarter.some(x=>x[0]==='Напряжение катушки контактора'&&x[1]==='230 В AC'),'coil voltage selection is independent');
const badCoord=get('motor_starter_select').fn({mode:'current',P:7.5,I:18,U:400,ph:3,cos:.84,eta:.89,cat:'AC-3',starts:6,reverse:false,control:'24dc',relayConn:'line',tripClass:'10A',Isc:16,Icu:10});
assert.ok(badCoord.some(x=>x[0]==='Проверка Icu ≥ Iкз'&&x[3]==='bad'),'starter selector detects insufficient breaking capacity');
assert.equal(get('asu_interposing_relay').s,'asu','interposing relay selector belongs to ASU TP');
const relay=get('asu_interposing_relay').fn({control:'24dc',plcMax:.01,coil:1.2,loadType:'dc-ind',loadU:24,loadI:.5,contactA:1,contactB:1,safety:false});
assert.ok(relay.some(x=>x[0]==='Проверка выхода ПЛК'&&x[3]==='bad'),'relay selector warns when PLC output current is insufficient');
assert.equal(get('asu_psu_select').s,'asu','24 V DC PSU selector belongs to ASU TP');
const psu=get('asu_psu_select').fn({U:24,Iplc:1.2,Isens:1.8,Irelay:1.5,Iother:.5,reserve:25,derate:10,startup:1.2});
assert.equal(psu.find(x=>x[0]==='Предварительный номинал блока из типового ряда')[1],240,'PSU selector rounds up after reserve and derating');
assert.equal(get('control_transformer_select').s,'asu','control transformer selector belongs to ASU TP');

const msel=get('motor_select').fn({Pload:11,sf:1.15,margin:10,f:50,poles:4,U:400,ph:3,cos:.84,eta:.9,duty:'S1',mount:'любое',frame:0,shaft:0,mass:0});
assert.equal(msel.find(x=>x[0]==='Ближайшая стандартная мощность не ниже расчётной')[1],15,'motor selection chooses next standard power after service factor and reserve');
assert.ok(msel.some(x=>x[0]==='Оценочный номинальный ток'),'motor selection reports estimated current');
for(const id of ['motor_current_power','motor_measurements','motor_speed_torque'])assert.equal(get(id).s,'mot',`${id} must be available in the motor section`);
const mc=get('motor_current_power').fn({mode:'shaft',ph:3,P:15,U:400,cos:1,eta:1});
assert.ok(Math.abs(mc[0][1]-21.650635)<0.001,'motor current calculation should use 3-phase formula');
const mm=get('motor_measurements').fn({ph:3,U:400,I:27,P:15000,Pout:13.5});
assert.ok(Math.abs(mm.find(x=>x[0]==='Коэффициент мощности cosφ')[1]-.80188)<0.001,'measured power factor calculation');
assert.ok(Math.abs(mm.find(x=>x[0]==='Оценка КПД')[1]-90)<0.001,'measured efficiency calculation');
const ms=get('motor_speed_torque').fn({f:50,poles:4,n:1470,P:15});
assert.equal(ms[0][1],1500,'synchronous speed');
assert.ok(Math.abs(ms[3][1]-97.44898)<0.01,'shaft torque calculation');
assert.equal(get('cablebybreaker').n,'Кабель по автомату');
assert.ok(get('cablebybreaker').f.find(x=>x[0]==='ph')[4].some(x=>x[0]===0),'cable by breaker has DC mode');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
assert.ok(!html.includes('id="vibration"'),'vibration shortcut is removed from header');
assert.equal(get('vibration'),undefined,'vibration diagnostics calculator is removed from the registry');
assert.ok(!html.includes('vibration.js'),'vibration diagnostics module is not loaded');
const ui=fs.readFileSync(path.join(root,'ui.js'),'utf8');
assert.ok(ui.includes("typeof d==='boolean'")&&ui.includes('>Да</option>')&&ui.includes('>Нет</option>'),'boolean inputs use explicit Yes/No selectors instead of typing true/false');
assert.ok(ui.includes('Не все результаты определены')&&ui.includes('недостаточно данных'),'non-finite results are explained instead of displaying NaN/Infinity');
const baseCore=require(path.join(root,'core.js'));
for(const tool of [...baseCore.T,...T])for(const field of tool.f||[])if(typeof field[2]==='boolean')assert.equal(baseCore.vals(tool)[field[0]],field[2],`${tool.id}: boolean default ${field[0]} is preserved`);
assert.equal(baseCore.fm(NaN),'—','NaN formatter returns a readable dash');
assert.equal(baseCore.fm(Infinity),'—','Infinity formatter returns a readable dash');
assert.ok(!ui.includes("else if(b.id==='vibration')"),'removed header button handler');
assert.ok(ui.includes("t.id==='rtd'&&['R','Rl'].includes(k)"),'RTD resistance fields suppress unit dropdown');
const pilot=fs.readFileSync(path.join(root,'pilot.js'),'utf8');
assert.ok(!/пилот/i.test(pilot),'about window does not call the program a pilot');
assert.match(pilot,/ElectroAssist '\+esc\(C\.version\)/,'about window shows only the program name and version');
assert.match(pilot,/id="abWiki"/,'about window offers the program Wiki');
assert.match(pilot,/EAWiki\.open/,'about window opens the offline Wiki');
assert.match(html,/<button[^>]*id="home"[^>]*class="brand"/,'header logo is a real home button');
assert.match(html,/class="brand-name">ElectroAssist/,'header logo keeps the program name');
assert.match(html,/class="brand-icon"[^>]*src="src-web-extra\/icon-48\.png"/,'header uses the application icon from src-web-extra');
assert.match(html,/\.brand-name\{display:inline;font-size:15px\}/,'mobile header keeps the program name visible next to the logo');
assert.ok(!/\.brand-name\{display:none\}/.test(html),'program name is not hidden on mobile');
assert.match(ui,/function goHome\(\)/,'home handler exists');
assert.match(ui,/e\.target\.closest\('#home'\)/,'clicking the header logo returns to the main list');
assert.ok(ui.includes("const p=$('#panel');if(p)p.innerHTML='';"),'home handler clears the open panel so the Journal does not stay on screen on wide layouts');
assert.match(ui,/function goHome\(\)\{[\s\S]*?accordionState=\{\};[\s\S]*?list\(\)/,'home handler resets opened catalog cards to the initial collapsed state');
assert.ok(ui.includes("renderHome();")&&ui.includes("function renderHome()"),'home handler renders the start page in the right panel');
assert.ok(ui.includes("RECENT_KEY='ea.recentTools.v1'")&&ui.includes("RECENT_LIMIT_KEY='ea.recentToolsLimit.v1'")&&ui.includes('RECENT_DEFAULT_LIMIT=12')&&ui.includes('RECENT_HISTORY_LIMIT=300')&&ui.includes('rememberRecent(tool.id)'),'recent calculation tools are stored locally and updated when a tool opens');
assert.ok(ui.includes('data-home-section="recent"')&&ui.includes('data-home-section="favorites"')&&ui.includes('home-card-badge')&&ui.includes('Последние расчёты')&&ui.includes('★ Избранное'),'start page shows recent tools and favorites as cards');
assert.ok(ui.includes('id="recentLimit"')&&ui.includes('Сколько последних расчётов показывать на главной')&&ui.includes('saveRecentLimit')&&ui.includes('if(recent.length>=recentLimit)break'),'settings let the user choose how many recent cards to show, default 12');
assert.ok(ui.includes('id="recentClear"')&&ui.includes('Очистить последние')&&ui.includes('clearRecentTools()'),'settings offer clearing the recent tools list');
assert.ok(html.includes('.home-grid{display:grid')&&html.includes('.home-empty{'),'start page cards have responsive grid styles');
assert.ok(ui.includes('class="home-panels"'),'recent and favorites are wrapped as two separate home windows');
assert.ok(ui.includes('const section=SEC[t.s]?SEC[t.s][0]:subgroup(t);') && ui.includes("<small>${normEsc(section)}</small>"),'home cards show only the tool name and one short section line instead of tags');
assert.ok(!ui.split('function homeCardHtml')[1].split('function startPageHtml')[0].includes('catalogTagSummary'),'home cards no longer repeat catalog tags');
assert.ok(html.includes('.home-grid .card small{display:block;max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'),'home card subtitle stays on one clean line');
assert.ok(html.includes('.home-panels{display:grid')&&html.includes('grid-template-columns:minmax(0,1fr)')&&html.includes('.home-section{margin:0;padding:14px;border:1px solid var(--bd)'),'home windows have separate bordered panels stacked vertically');
const wiki=fs.readFileSync(path.join(root,'wiki.js'),'utf8');
assert.ok(wiki.includes("b.hasAttribute('data-wiki-home')")&&wiki.includes("b.hasAttribute('data-wiki-close')"),'Wiki home and close are handled by the capture-phase click listener');
assert.ok(wiki.includes('content.scrollTop=0'),'Wiki home resets the content scroll position');
const journal=fs.readFileSync(path.join(root,'journal.js'),'utf8');
assert.ok(journal.includes('data-jdelete')&&journal.includes('JR.splice(ix,1)'),'journal supports deleting one entry');
const configSrc=fs.readFileSync(path.join(root,'config.js'),'utf8');
const protoSrc=fs.readFileSync(path.join(root,'protocols.js'),'utf8');
const rhoSrc=fs.readFileSync(path.join(root,'resistivity-reference.js'),'utf8');
assert.ok(configSrc.includes('EA_ANDROID_APP')&&configSrc.includes("classList.add('android-app')"),'Android app mode is detected and marked');
assert.ok(!html.includes('.android-app #proto{display:none!important}'),'Android app keeps the Протоколы entry in the header');
assert.ok(!protoSrc.includes('if (ANDROID_APP()) return;')&&!protoSrc.includes('if (!record || ANDROID_APP()) return;'),'Android app no longer blocks template protocol dialogs');
assert.ok(protoSrc.includes('id="pvPng"')&&protoSrc.includes('id="pePng"')&&protoSrc.includes('savePreviewPng')&&protoSrc.includes('saveEditPng'),'protocol preview/editor expose PNG saving on Android');
assert.ok(!journal.includes('Шаблонные протоколы и DOCX-документы формируются на компьютере')&&journal.includes('id="jpngnow"')&&journal.includes('id="jprot"')&&journal.includes('data-jmake'),'Android journal shows template documents and PNG saving');
assert.ok(ui.includes("const ANDROID_APP=!!window.EA_ANDROID_APP")&&!ui.includes("Протоколы по ГОСТ формируются на компьютере")&&ui.includes('data-temp-protocol')&&ui.includes('id="temperatureTcrProtocol"'),'Android shows temperature GOST protocol buttons');
assert.ok(protoSrc.includes(".proto-toolbar{display:grid;grid-template-columns:minmax(0,1fr) auto")&&protoSrc.includes(".proto-actions{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr)"),'mobile protocol dialogs wrap toolbar and actions without clipping');
assert.ok(rhoSrc.includes('rho-table-wrap')&&html.includes('.rho-table-wrap{overflow-x:auto'),'wide resistivity tables scroll inside their own container on mobile');
const phaseLinesSrc=fs.readFileSync(path.join(root,'phase-lines.js'),'utf8');
assert.ok(phaseLinesSrc.includes('.phase-lines-head select{width:100%;min-width:0;height:42px;padding:0 32px 0 10px;margin:0;border:1px solid var(--bd);border-radius:8px;background:var(--bg);color:var(--tx);font:inherit;font-size:13px;line-height:normal;box-sizing:border-box}'),'phase source select uses the standard 42px field style');
assert.ok(!fs.existsSync(path.join(root,'vibration.js')),'vibration diagnostics implementation is removed');

const voltageSym=get('voltage_imbalance');
assert.ok(voltageSym && voltageSym.n.includes('напряжений'), 'voltage symmetry calculator is available');
const vs=voltageSym.fn({Uab:400,Ubc:400,Uca:400,a1:0,a2:-120,a3:120,norm:'iec',limit:2});
assert.ok(Math.abs(vs.find(x=>x[0]==='Коэффициент обратной последовательности U₂/U₁')[1])<1e-8,'balanced voltage phasors have near-zero negative sequence');
assert.equal(vs.find(x=>x[0]==='Сравнение с выбранным критерием')[1],'Предел не превышен','voltage result is compared with selected IEC/EN criterion');
const currentSym=get('current_imbalance');
assert.ok(currentSym, 'current symmetry calculator is available');
const cs=currentSym.fn({Ia:20,Ib:18,Ic:22,a1:0,a2:-120,a3:120,limit:10});
assert.ok(Math.abs(cs.find(x=>x[0]==='Максимальное отклонение тока')[1]-10)<1e-8,'current deviation percentage is computed');
assert.equal(cs.find(x=>x[0]==='Сравнение с порогом')[1],'Порог не превышен','current result is compared with user-configured screening threshold');


// r21: the complete component-selection batch is integrated into the appropriate categories.
const componentCategories={
 motor_mpcb_select:'prot',motor_fuse_select:'prot',motor_coordination_check:'prot',
 motor_reversing_starter:'mot',motor_star_delta_check:'mot',ssr_select:'asu',coil_suppressor_select:'asu',
 asu_redundant_psu:'asu',asu_dc_ups_select:'asu',asu_branch_protection:'asu',plc_sensor_compat:'kip',
 loop_voltage_budget:'kip',signal_isolator_select:'kip',intrinsic_safety_loop_check:'kip',spd_select:'prot',
 terminal_distribution_check:'asu',instrument_cable_check:'cab',cable_gland_select:'cab',
 vfd_brake_resistor_select:'mot',vfd_filter_select:'mot'
};
for(const [id,section] of Object.entries(componentCategories))assert.equal(get(id)?.s,section,`${id} belongs to ${section}`);
assert.ok(get('motor_coordination_check').fn({Ib:18,In:20,Iz:25,Icont:25,Isc:8,Icu:10,coord:false,type:'2'}).some(r=>r[0]==='Координация типа 2'&&r[3]==='bad'),'coordination tool does not claim unverified manufacturer coordination');
assert.ok(get('intrinsic_safety_loop_check').fn({Uo:28,Io:93,Po:.65,Ui:30,Ii:100,Pi:.75,Co:.08,Ci:.03,Lo:4,Li:1}).some(r=>r[0]==='Статус'&&r[3]==='warn'),'Ex i check reports a preliminary pass and still requires certification');
assert.ok(get('loop_voltage_budget').fn(core.vals(get('loop_voltage_budget'),{Vs:12,I:20,Rtx:100,Rin:500,Rbar:3,L:100,S:.75,mat:'cu',Vmin:10,margin:0})).some(r=>r[0]==='Напряжение, остающееся передатчику (упрощённо)'&&r[3]==='bad'),'4–20 mA loop voltage budget flags insufficient transmitter voltage');

console.log('Requested UI changes, motor and phase symmetry regression tests — PASS');
