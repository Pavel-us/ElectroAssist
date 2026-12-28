const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const core = require('../src/core.js');
require('../src/core2.js');
const src = path.join(__dirname, '..', 'src');
const ui = fs.readFileSync(path.join(src, 'ui.js'), 'utf8');
const journal = fs.readFileSync(path.join(src, 'journal.js'), 'utf8');
const byId = id => core.T.find(t => t.id === id);

// User feedback: resistance/conductance must infer direction from the selected unit,
// not ask an extra "what to calculate" question; only one calculator should be listed.
assert.equal(core.T.filter(t => t.id === 'resconduct').length, 1, 'single resistance/conductance calculator');
assert.equal(core.T.some(t => t.id === 'cv_rg'), false, 'legacy duplicate calculator removed');
const rc = byId('resconduct');
assert.ok(rc, 'resconduct calculator exists');
assert.equal(rc.f.some(f => /что считаем|направление расчёта/i.test(f[1])), false, 'no redundant direction selector');
assert.equal(rc.f.some(f => f[0] === 'unit'), true, 'input unit determines whether input is resistance or conductance');
assert.equal(rc.fn({x: 1, unit: 'Mohm'}).find(r => r[0] === 'Проводимость')[1], 1e-6);
assert.equal(rc.fn({x: 1, unit: 'uS'}).find(r => r[0] === 'Сопротивление')[1], 1e6);

// User feedback: tank calculator offers metric, US customary and Imperial choices.
const tank = byId('lvlvol');
assert.ok(tank, 'tank level/volume calculator exists');
const fields = Object.fromEntries(tank.f.map(f => [f[0], f]));
for (const key of ['du', 'hu', 'vu']) assert.ok(fields[key], `tank field ${key} exists`);
for (const label of ['in','ft']) assert.ok(fields.du[4].some(o => o[0] === label), `tank dimensions support ${label}`);
for (const label of ['usgal','ukgal','ft3','in3']) assert.ok(fields.vu[4].some(o => o[0] === label), `tank volume supports ${label}`);
const tankBase = {sh:'vc',D:2,a:4,b:2,H:2,du:'m',hu:'m',mode:'h',x:1.5,vu:'m3'};
const volumeM3 = tank.fn(tankBase).find(r => r[0] === 'Объём' && r[2] === 'м³')[1];
const volumeUs = tank.fn({...tankBase, vu:'usgal'}).find(r => r[0] === 'Объём' && r[2] === 'US gal')[1];
const volumeUk = tank.fn({...tankBase, vu:'ukgal'}).find(r => r[0] === 'Объём' && r[2] === 'UK gal')[1];
assert.ok(Math.abs(volumeUs * .003785411784 - volumeM3) < 1e-9, 'US gallon conversion consistent');
assert.ok(Math.abs(volumeUk * .00454609 - volumeM3) < 1e-9, 'UK gallon conversion consistent');
const tankRows = tank.fn(tankBase);
assert.equal(tankRows.filter(r => r[0] === 'Уровень в выбранной единице' && r[2] === 'м').length, 1, 'tank level unit is displayed in Russian');
assert.equal(tankRows.filter(r => r[0] === 'Объём' && r[2] === 'м³').length, 1, 'selected tank volume is not duplicated');
assert.ok(tankRows.some(r => r[0] === 'Объём в US gal' && r[2] === 'US gal'), 'US gallon reference row has a distinct label');
assert.ok(tankRows.some(r => r[0] === 'Ограничение' && /днищ/.test(String(r[1])) && r[3] === 'warn'), 'tank calculation discloses ideal geometry limits');
const tankWithHiddenNaNs = tank.fn({...tankBase, a: NaN, b: NaN});
assert.deepEqual(tankWithHiddenNaNs.map(r => [r[0], r[1], r[2], r[3]]), tankRows.map(r => [r[0], r[1], r[2], r[3]]), 'hidden fields do not block vertical cylinder calculation');
const tankChart = tank.chart({...tankBase, sh:'hc', D:4, a:4, H:2, mode:'i', x:12});
assert.ok(Math.abs(tankChart.series[0].current.x - 1) < 1e-9, 'tank chart uses the same 4–20 mA range H as the calculation');

// User feedback: no empty equipment identification section; TSV copy and CSV download remain separate.
assert.ok(journal.includes("const equipmentSection=equipment?"), 'empty equipment section omitted from protocol');
assert.ok(journal.includes("function exportTsv()") && journal.includes("function exportCsv()"), 'TSV and CSV exports are separate');
assert.ok(journal.includes("else if(b.id==='jcp')") && journal.includes("else if(b.id==='jcsv')"), 'separate copy and download actions');

assert.ok(ui.includes('UNIT_GROUPS') && ui.includes('unitSelect'), 'shared unit-selection architecture still present');


// User feedback: one resistor-marking calculator supports both 4 and 5 bands and renders dynamic SVGs.
const color = byId('color');
assert.ok(color, 'combined resistor colour-code calculator exists');
assert.equal(core.T.some(t=>t.id==='color5'), false, 'standalone 5-band duplicate removed; 4/5 bands use the combined calculator');
assert.equal(color.fn({bands:4,a:1,b:0,c:0,m:100,tol:5}).find(r=>r[0]==='Сопротивление')[1], 1000, '4-band resistor result');
assert.equal(color.fn({bands:5,a:1,b:0,c:0,m:100,tol:1}).find(r=>r[0]==='Сопротивление')[1], 10000, '5-band resistor result');
assert.ok(ui.includes('Динамическая цветовая маркировка ${bands}-полосного резистора'), 'resistor SVG changes with selected bands');
assert.ok(ui.includes('Динамическая цветовая маркировка индуктивности'), 'inductor SVG is dynamically rendered');

const awg = byId('awg');
assert.ok(awg.f.some(f=>f[0]==='series'), 'wire size calculator offers AWG/kcmil series');
assert.equal(awg.fn({mode:'awg',series:'kcmil',inputVal:250}).find(r=>r[0]==='Площадь сечения')[1], 250*0.5067074791, 'kcmil to mm²');
assert.equal(awg.fn({mode:'rev',series:'kcmil',basis:'s',inputVal:250*0.5067074791}).find(r=>r[0]==='Ближайший стандартный размер')[1], '250 kcmil', 'reverse kcmil selection');

assert.ok(ui.includes("(['color','cap_marking','indcol'].includes(t.id))?markingFieldVisible(t,k)") && ui.includes('colorDropdownControl') && ui.includes('data-color-toggle') && ui.includes('color-select-menu'), 'colour marking forms render only active fields and use colour dropdowns');
assert.ok(ui.includes("t.id==='vfdreactor'?(['U','I','f','drop','type'].includes(k)||(t.v.type!=='line'&&['pwm','cable','motorU','motorI','motorP','motorF','insul'].includes(k)))"), 'VFD output filter fields shown only for output filter types');
const vfd = byId('vfdreactor');
assert.ok(vfd.f.some(f=>f[0]==='pwm') && vfd.f.some(f=>f[0]==='cable') && vfd.f.some(f=>f[0]==='motorI'), 'VFD filter inputs include PWM, cable and motor data');
assert.ok(vfd.fn({U:400,I:32,f:50,drop:3,type:'dudt',pwm:4,cable:80,motorU:400,motorI:28,motorP:15,motorF:50,insul:'old'}).some(r=>r[0]==='Длина кабеля до двигателя' && r[1]===80) && vfd.fn({U:400,I:32,f:50,drop:3,type:'dudt',pwm:4,cable:80,motorU:400,motorI:28,motorP:15,motorF:50,insul:'old'}).some(r=>r[0]==='Предварительная оценка' && String(r[1]).includes('изоляция старая')), 'du/dt assessment uses cable length and motor insulation inputs');
assert.ok(vfd.fn({U:400,I:32,f:50,drop:3,type:'line',pwm:4,cable:30,motorU:400,motorI:28,motorP:15,motorF:50,insul:'modern'}).some(r=>r[0]==='Расчётная индуктивность на фазу'), 'line reactor calculation remains available');
const html = fs.readFileSync(path.join(src, 'index.html'), 'utf8');
assert.ok(html.includes('.fields label.has-unit{grid-template-rows:minmax(2.8em,auto) 42px 42px}'), 'input and unit selectors align on a dedicated responsive row');


// Report usability: report fields are editable before printing and the print action
// must transfer edited preview markup into the print-only document.
assert.ok(journal.includes('data-report-edit="ambient-temp"'), 'report has editable test-condition fields');
assert.ok(journal.includes('data-report-edit="instrument"'), 'report has editable instrument fields');
assert.ok(journal.includes('data-report-edit="conclusion"'), 'report has an editable conclusion field');
assert.ok(journal.includes('data-report-conformity') && journal.includes('toggleAttribute'), 'report conformity status is selectable and preserved in print/PDF');
assert.ok(journal.includes("printRoot.innerHTML=preview.innerHTML"), 'print/PDF uses the edited report preview');
assert.ok(journal.includes('report-brand') && journal.includes('src-web-extra/icon-180.png'), 'report uses the app icon logo');
assert.ok(journal.includes('display:table-header-group') && journal.includes('page-break-inside:avoid'), 'report tables support repeated headers and row-break avoidance');
assert.ok(journal.includes('date.getMonth()+1') && journal.includes('date.getHours()'), 'report number timestamp uses local time consistently');
console.log('Отзывы тестирования: дубликат resconduct, единицы резервуара, протокол/экспорты, 4/5-полосный резистор, динамическая маркировка индуктивности и выравнивание полей проверены.');

// Regression: selected result-unit <select> must not serialize every option into the report.
assert.ok(journal.includes('function readResultRows()'), 'journal extracts structured result rows');
assert.ok(journal.includes("clone.querySelectorAll('select').forEach(sel=>"), 'all nested unit selectors are removed before reading numeric result');
assert.ok(journal.includes("row.querySelector(':scope > .result-value > strong')") && journal.includes("[...clone.childNodes].map(n=>n.textContent||'')"), 'numeric output is read from the current result markup, never from option labels');
assert.ok(journal.includes("document.querySelector('#res .dry-result')") && journal.includes("label:'Итог расчёта'"), 'primary dry result is included in journal records');
assert.ok(journal.includes('select.result-unit, select[data-out-unit]'), 'selected result units are extracted from the live unit selector');
assert.ok(journal.includes('!saveJr()') && journal.includes('Запись не сохранена'), 'journal reports storage failures instead of claiming a successful save');
assert.ok(journal.includes('function hasCorruptOutputs(x)') && journal.includes('hasCorruptOutputs(x)'), 'legacy corruption is checked before rendering structured results');
assert.ok(journal.includes('outputsDetailed'), 'journal stores structured result label/value/unit');
assert.ok(journal.includes('report-result-card') && journal.includes('report-result-grid'), 'protocol uses separate readable calculation cards instead of giant result cells');
assert.ok(journal.includes('повреждённым отображением единиц'), 'legacy corrupted results are explicitly flagged instead of printing unit-option garbage');
assert.ok(journal.includes("el.textContent=el.dataset.placeholder||'Не указано'"), 'empty unknown report fields are explicitly marked in print/PDF');

// Regression: analog scaling must use configured signal and engineering spans, and flag out-of-range values.
const analog = byId('signal_scaling_diagnostics');
assert.ok(analog, 'generic analog input scaling calculator exists');
const a50 = analog.fn({mode:'signal_to_eng',type:'4_20',slo:4,shi:20,elo:0,ehi:100,x:12,under:3.6,over:21});
assert.equal(a50.find(r=>r[0]==='Доля диапазона')[1], 50, '12 mA on 4–20 mA range is 50%');
assert.equal(a50.find(r=>r[0]==='Результат преобразования')[1], 50, '12 mA maps to the engineering midpoint');
assert.equal(analog.fn({mode:'signal_to_eng',type:'0_10',slo:0,shi:10,elo:-50,ehi:150,x:5,under:3.6,over:21}).find(r=>r[0]==='Результат преобразования')[1], 50, 'voltage scaling supports engineering ranges with negative lower bound');
assert.equal(analog.fn({mode:'signal_to_eng',type:'4_20',slo:4,shi:20,elo:0,ehi:100,x:2,under:3.6,over:21}).find(r=>r[0]==='Зона сигнала')[3], 'bad', 'below-range signal is flagged');
assert.equal(analog.fn({mode:'signal_to_eng',type:'custom',slo:20,shi:4,elo:0,ehi:100,x:12,under:3.6,over:21})[0][3], 'bad', 'invalid electrical span is rejected');
assert.ok((journal.indexOf('function hasCorruptOutputs(x)') < journal.indexOf('function renderOutputList(x)')) && journal.includes('if(hasCorruptOutputs(x))return'), 'corrupt legacy rows are flagged before structured output rendering');

// Cable voltage-drop model: temperature correction, optional reactance and guard rails.
const cableDrop = byId('cablebydrop');
assert.ok(cableDrop.f.some(f => f[0] === 'T') && cableDrop.f.some(f => f[0] === 'xkm'), 'cable drop calculator exposes conductor temperature and cable reactance');
const cableBase = {I:16,U:230,ph:1,S:2.5,mat:'cu',L:30,du:3,cos:.95,T:20,xkm:0};
const dropPct = rows => rows.find(r => /^Падение напряжения при /.test(r[0]) && r[2] === '%')[1];
const duBase = dropPct(cableDrop.fn(cableBase));
const duHot = dropPct(cableDrop.fn({...cableBase,T:70}));
const duReactive = dropPct(cableDrop.fn({...cableBase,xkm:.08}));
assert.ok(duHot > duBase, 'conductor heating increases estimated voltage drop');
assert.ok(duReactive > duBase, 'AC cable reactance increases estimated voltage drop when cosφ < 1');
assert.equal(cableDrop.fn({...cableBase,U:0})[0][3], 'bad', 'invalid voltage is rejected');
const dcReactance = dropPct(cableDrop.fn({...cableBase,ph:0,xkm:0}));
assert.equal(dcReactance, dropPct(cableDrop.fn({...cableBase,ph:0,xkm:.5})), 'DC model ignores AC reactance');

// Transformer inrush: frequency affects only the explicitly labelled V/f flux estimate.
const inrush = byId('trafoinrush');
assert.ok(inrush.f.some(f => f[0] === 'fr'), 'transformer inrush calculator includes rated frequency');
const normalFlux = inrush.fn({S:630,U:10,ph:3,k:8,f:50,fr:50}).find(r => r[0] === 'Отношение V/f к номинальному (оценка потока)');
const overFlux = inrush.fn({S:630,U:10,ph:3,k:8,f:40,fr:50}).find(r => r[0] === 'Отношение V/f к номинальному (оценка потока)');
assert.equal(normalFlux[1], 1, 'rated frequency gives nominal relative flux');
assert.equal(overFlux[1], 1.25, 'lower frequency at the same voltage increases estimated relative flux');
assert.equal(overFlux[3], 'bad', 'significant over-flux condition is flagged');
assert.equal(inrush.fn({S:630,U:10,ph:3,k:8,f:0,fr:50})[0][3], 'bad', 'zero frequency is rejected');

console.log('Дополнительные проверки: температурная поправка и X кабеля, ограничения ввода, V/f трансформатора — PASS.');


// Two-wattmeter method for three-phase power measurements.
const twoWatt = byId('twowatt');
assert.ok(twoWatt, 'two-wattmeter three-phase power calculator exists');
const tw = twoWatt.fn({method:'wattmeters',W1:1000,W2:500,mode:'standard'});
assert.equal(tw.find(r=>r[0]==='Активная мощность P')[1], 1500, 'active power is the algebraic sum of wattmeter readings');
assert.ok(Math.abs(tw.find(r=>r[0]==='Реактивная мощность Q')[1]-Math.sqrt(3)*500)<1e-9, 'reactive power uses √3 times the difference');
assert.ok(Math.abs(tw.find(r=>r[0]==='Полная мощность S')[1]-Math.hypot(1500,Math.sqrt(3)*500))<1e-9, 'apparent power follows P/Q vector sum');
assert.equal(twoWatt.fn({method:'wattmeters',W1:1000,W2:500,mode:'reverse'}).find(r=>r[0]==='Реактивная мощность Q')[1], -Math.sqrt(3)*500, 'connection convention changes reactive-power sign');
assert.equal(twoWatt.fn({method:'wattmeters',W1:NaN,W2:500,mode:'standard'})[0][3], 'bad', 'non-finite wattmeter readings are rejected');
const byCurrent = twoWatt.fn({method:'ui',U:400,I:10,cos:.8,mode:'standard'});
assert.ok(Math.abs(byCurrent.find(r=>r[0]==='Активная мощность P')[1]-Math.sqrt(3)*400*10*.8)<1e-9, 'the U·I·cosφ mode is calculated from the linear values');
assert.equal(twoWatt.fn({method:'wattmeters',W1:1000,W2:'',U:400,I:10,cos:.8})[0][3], 'bad', 'one wattmeter field cannot be left blank on the two-wattmeter method');
const thd = byId('harmonics_thd');
assert.ok(Math.abs(thd.fn({H:'3,4',H1:100,mode:'percent'})[0][1]-5)<1e-12, 'THD comma-separated input remains text and parses every harmonic');
console.log('Дополнительные проверки: метод двух ваттметров для трёхфазной мощности — PASS.');


// Cable-by-section calculator keeps ampacity derating separate from conductor-temperature voltage-drop correction.
const cableByWire = byId('cablebywire');
assert.ok(cableByWire.f.some(f=>f[0]==='condT') && cableByWire.f.some(f=>f[0]==='xkm'), 'cable-by-section includes conductor temperature and optional reactance');
const cbw = {S:2.5,mat:'cu',U:230,ph:1,L:30,cos:.95,du:3,temp:30,condT:20,xkm:0,group:1,install:'air'};
const wirePct = rows => rows.find(r=>r[0].startsWith('Падение напряжения при Iдоп'))[1];
const drop20 = wirePct(cableByWire.fn(cbw));
const drop70 = wirePct(cableByWire.fn({...cbw,condT:70}));
const dropX = wirePct(cableByWire.fn({...cbw,xkm:.08}));
assert.ok(drop70>drop20, 'conductor temperature increases calculated voltage drop');
assert.ok(dropX>drop20, 'reactance increases AC voltage drop when cosφ < 1');
console.log('Дополнительные проверки: кабель по сечению, температурная поправка и реактивная составляющая — PASS.');
