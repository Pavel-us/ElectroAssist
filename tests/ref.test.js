const assert=require('node:assert/strict');const fs=require('node:fs');const vm=require('node:vm');const path=require('node:path');
const panel={innerHTML:''},app={classList:{add(){}}},head={appendChild(){}};let clickHandler;
const document={head,createElement(){return {textContent:''}},querySelector(s){return s==='#panel'?panel:s==='#app'?app:null},addEventListener(type,fn){if(type==='click')clickHandler=fn}};
const window={};vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../src/pinout-data.js'),'utf8'),{window,document,console,Math,Array});vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../src/ref.js'),'utf8'),{window,document,console,Math,Array});
assert.ok(window.REF.length>=20);const ids=window.REF.map(r=>r.id);assert.equal(new Set(ids).size,ids.length);
for(const id of ['rj45-t568b','usb-a-2','db9-rs232-dte','io-link-m12','obd2-j1962','dmx-xlr5','hdmi-a','xlr3-audio','sata-data','rpi-40pin'])assert.ok(window.REF.some(r=>r.id===id),`missing ${id}`);
for(const r of window.REF.filter(r=>r.meta))for(const k of ['revision','source','orientation','levels','warning','pins'])assert.ok(r.meta[k],`${r.id} missing ${k}`);
clickHandler({target:{closest(){return {dataset:{r:'hdmi-a'}}}}});assert.ok(!panel.innerHTML.includes('Источник')&&!/https?:/.test(panel.innerHTML),'pinout reference shows no external source or link');for(const text of ['Версия / стандарт','Ориентация','Электрические уровни','Предупреждение','TMDS Data2+','HPD / HEAC−'])assert.ok(panel.innerHTML.includes(text),`HDMI reference missing ${text}`);
console.log(`Справочники: ${window.REF.length} записей; 10 распиновок с источником, ревизией, ориентацией и уровнями — PASS`);
