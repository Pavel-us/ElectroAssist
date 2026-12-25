const assert=require('node:assert/strict');const fs=require('node:fs');const vm=require('node:vm');const path=require('node:path');
const panel={innerHTML:''},app={classList:{add(){}}},head={appendChild(){}};let clickHandler,refFigure='';const scrollCalls=[];const hubSelect={value:'',addEventListener(){}},hubView={innerHTML:''};const refBody={querySelectorAll(){return []},insertAdjacentHTML(pos,html){if(pos==='afterbegin')refFigure=html;}};panel.querySelector=sel=>sel==='.ref'?refBody:sel==='#pinoutSelect'?hubSelect:sel==='#pinoutView'?hubView:null;
const document={head,createElement(){return {textContent:''}},querySelector(s){return s==='#panel'?panel:s==='#app'?app:null},addEventListener(type,fn){if(type==='click')clickHandler=fn}};
const window={};const ctx={window,document,console,Math,Array,scrollTo(...args){scrollCalls.push(args)}};
for(const name of ['pinout-data.js','pinout-svg.js','pinout-hub.js','ref-svg.js']){vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../src',name),'utf8'),ctx);if(name==='pinout-data.js')ctx.EAPinoutData=window.EAPinoutData;if(name==='ref-svg.js')window.EARefSvg=ctx.EARefSvg;}
window.EAPinoutSvg=ctx.EAPinoutSvg;window.EAPinoutHub=ctx.EAPinoutHub;ctx.EAPinoutSvg=ctx.EAPinoutSvg||window.EAPinoutSvg;
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../src/ref.js'),'utf8'),ctx);
assert.ok(window.REF.length>=11);const ids=window.REF.map(r=>r.id);assert.equal(new Set(ids).size,ids.length);
const hub=window.REF.find(r=>r.id==='pinout');assert.ok(hub,'single pinout hub entry exists');assert.match(hub.b,/id="pinoutSelect"/);assert.match(hub.b,/id="pinoutView"/);assert.match(hub.b,/RJ45 8P8C — T568B/);
assert.ok(!window.REF.some(r=>r.id==='rj45-t568b'),'individual pinout cards are merged into the hub');
for(const x of ctx.EAPinoutData.pinouts)for(const k of ['revision','source','orientation','levels','warning','pins'])assert.ok(x[k],`${x.id} missing ${k}`);
for(const q of ['rj12','rj45','rj50','10p10c','rs-485','3.5','jtag','uart','3,5 мм']){const listed=window.refList(q);assert.match(listed,/data-r="pinout"/,`search ${q} finds the pinout hub`);assert.ok(!/data-r="rj12-6p6c"/.test(listed),'no duplicate pinout cards in search');assert.equal(window.__refQuery,q,'query is remembered for hub selection');}
window.refList('rj12');clickHandler({target:{closest(){return {dataset:{r:'pinout'}}}}});assert.equal(hubSelect.value,'rj12-6p6c','search query selects the matching pinout on open');assert.match(hubView.innerHTML,/RJ12 — 6P6C/,'hub view is updated by openRef integration');
assert.deepEqual(scrollCalls.at(-1),[0,0],'opening a reference must scroll the page to the top');
assert.match(panel.innerHTML,/class="ea-pinout"/,'pinout hub includes the vector illustration');
assert.match(panel.innerHTML,/T568B/,'default pinout view is rendered');
assert.ok(!panel.innerHTML.includes('Источник')&&!/https?:/.test(panel.innerHTML),'pinout hub shows no external source or link');
for(const text of ['Разъём или интерфейс','Версия / стандарт','Ориентация','Электрические уровни','Предупреждение'])assert.ok(panel.innerHTML.includes(text),`pinout hub missing ${text}`);
clickHandler({target:{closest(){return {dataset:{r:'earthing'}}}}});
assert.deepEqual(scrollCalls.at(-1),[0,0],'opening another reference also scrolls to top');
assert.match(refFigure,/data-ref-figure="earthing"/,'earthing reference receives its vector figure');
assert.match(refFigure,/TN-S/);assert.match(refFigure,/TN-C-S/);assert.match(refFigure,/TT/);assert.match(refFigure,/IT/);
clickHandler({target:{closest(){return {dataset:{r:'wires'}}}}});
assert.match(refFigure,/data-ref-figure="wires"/,'wires reference receives its vector colour figure');
console.log(`Справочники: ${window.REF.length} записей; единый справочник распиновок объединяет ${ctx.EAPinoutData.pinouts.length} позиций и текстовые интерфейсы — PASS`);
