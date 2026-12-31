const fs=require('fs');const assert=require('assert');
const vm=require('vm');
const cat=JSON.parse(fs.readFileSync('src/iec-installation-catalog.json','utf8'));
const catalogueRuntime={};
vm.runInNewContext(fs.readFileSync('src/iec-installation-catalog.js','utf8'),{window:catalogueRuntime});
assert.equal(JSON.stringify(catalogueRuntime.EAIecInstallationCatalog),JSON.stringify(cat),'browser catalogue must stay synchronized with its JSON source');
assert.match(cat.standard,/IEC 60364-5-52:2009\/COR1:2011/,'catalogue uses the official IEC corrigendum designation');
assert.doesNotMatch(cat.standard,/AC1:2011/,'catalogue does not use the incorrect AC1 designation');
assert(cat.items.length>=50,'installation catalogue should include the main numbered IEC installation cases');
const ids=new Set(cat.items.map(x=>x.id));for(const id of [1,2,3,4,5,10,11,20,30,31,32,33,34,35,36,40,50,59,60,70,71,72,73,80])assert(ids.has(id),`missing IEC item ${id}`);
for(const x of cat.items){assert(x.description&&x.referenceMethod,`incomplete catalogue item ${x.id}`)}
const statuses=cat.items.reduce((acc,x)=>{const k=x.currentTableStatus||'not-mapped';acc[k]=(acc[k]||0)+1;return acc;},{});
assert.equal(statuses['requires-normative-table-check'],undefined,'catalogue must not keep blanket requires-check placeholders');
assert.equal(statuses['unsupported-water'],1,'only item 80 (water) is unsupported for the transferred IEC table set');
assert.equal(statuses.mapped+statuses['mapped-resolved'],56,'all other catalogue items are mapped to transferred tables or resolved variants');
for(const x of cat.items){
 if(x.currentTableStatus==='unsupported-water'){assert.equal(x.id,80);assert.equal(x.resolvedVariants.length,0);continue;}
 assert.match(x.currentTableStatus,/^mapped(?:-resolved)?$/);
 assert.ok(Array.isArray(x.resolvedVariants)&&x.resolvedVariants.length>0,`${x.id}: resolvedVariants present`);
 assert.ok(x.tableRef&&/B\.52\./.test(x.tableRef),`${x.id}: tableRef names the source tables`);
}
for(const id of [7,9,13,14])assert(cat.items.find(x=>x.id===id).resolvedVariants.length===1,`item ${id} has an explicit resolved variant after stage 2`);
const ui=fs.readFileSync('src/ui.js','utf8');assert(ui.includes('window.EAIecInstallationCatalog.items.map'),'UI must render catalogue choices dynamically');
assert(ui.includes("!['install','method','variant'].includes(k)"),'cable UI must hide legacy generic and IEC-only selectors beside the profile-specific normative method selector');
assert(ui.includes("k==='normMethod'"),'all normative profiles must use the profile-specific installation-method selector');
assert(ui.includes("!['install','method','variant'].includes(k)"),'legacy IEC-specific method and catalogue fields are hidden for every profile');
assert(ui.includes("Способ прокладки по"),'installation selector label must name the selected normative profile');
const norm=fs.readFileSync('src/normative.js','utf8');assert(norm.includes('db.iec2009Complete'),'IEC lookup must use the complete source-table dataset, not only the former B.52.12/13 subset');
console.log(`IEC installation catalogue: ${cat.items.length} numbered entries, UI integration and no-fallback checks PASS`);
// Dry cable calculation: installation starts unselected; voltage-drop and adiabatic checks remain available without claiming an ampacity pass.
{
 const {T}=require('../src/core2.js');
 const cable=T.find(x=>x.id==='cable_sizing_full');
 const base={I:32,U:400,L:40,du:3,cos:.9,mat:'cu',ph:'3',install:'',method:'B2',variant:'',cores:4,loaded:3,insulation:'XLPE',ambientC:30,group:1,parallel:1,kt:1,kg:1,kother:1,Ik:6,t:.2,k:115};
 const out=cable.fn(base);
 if(!out.some(x=>x[0]==='Проверка длительно допустимого тока' && String(x[1]).includes('не выбран'))) throw new Error('empty installation must use dry calculation status');
 if(!out.some(x=>x[0]==='Расчётное падение напряжения')) throw new Error('dry calculation must retain voltage-drop result');
 if(out.some(x=>x[0]==='Источник таблицы допустимого тока')) throw new Error('dry calculation must not claim normative ampacity table selection');
}
// Regression: UI variant keys are codes like "1-A1" and "31-F-touch", not raw catalogue IDs.
{
 const {T}=require('../src/core2.js');
 const cable=T.find(x=>x.id==='cable_sizing_full');
 const oldWindow=global.window;let seen=null;
 global.window={EAIecInstallationCatalog:cat,EANormative:{state:{profile:'iec'},ampacityTable:(mat,ctx)=>{seen=ctx;return ctx.installMethod==='A1'?{16:100}:null},ampacityOrigin:(mat,ctx)=>ctx.installMethod==='A1'?'iec-table':'unsupported',ampacitySourceLabel:()=> 'IEC test table'}};
 const base={I:32,U:400,L:40,du:3,cos:.9,mat:'cu',ph:'3',install:'',method:'B2',variant:'1-A1',cores:4,loaded:3,insulation:'XLPE',ambientC:30,group:1,parallel:1,kt:1,kg:1,kother:1,Ik:6,t:.2,k:115};
 const out=cable.fn(base);
 assert.equal(seen.installMethod,'A1','variant 1-A1 must resolve to A1');
 assert.equal(seen.install,'pipe','A1 must resolve to its conduit installation family');
 // Regression for the actual UI: its select values are plain numeric catalogue IDs.
 const uiIdOut=cable.fn({...base,variant:'1'});
 assert.equal(seen.installMethod,'A1','numeric catalogue ID 1 must resolve through EAIecInstallationCatalog');
 assert.equal(seen.install,'pipe','catalogue item 1 must map to the IEC A1 installation family');
 assert.ok(uiIdOut.some(r=>r[0]==='Источник таблицы допустимого тока'),'numeric UI catalogue selection must reach the table lookup');
 const trayIdOut=cable.fn({...base,variant:'31'});
 assert.equal(seen.installMethod,'UNSUPPORTED','combined E/F† catalogue item must not be guessed as E or F');
 assert.ok(trayIdOut.some(r=>r[0]==='Проверка допустимого тока'&&String(r[1]).includes('Не подтверждена')),'ambiguous E/F catalogue item must not claim normative ampacity');assert.ok(trayIdOut.some(r=>r[0]==='Предварительное сечение без таблицы допустимого тока'),'unsupported catalogue item should still provide a separate preliminary section estimate');
 const autoOut=cable.fn({...base,variant:'auto',method:'B2'});
 assert.equal(seen.installMethod,'B2','auto variant must use the base IEC method selector');
 assert.ok(autoOut.some(r=>r[0]==='Источник таблицы допустимого тока'),'auto variant should query the selected base method');
 assert.ok(out.some(r=>r[0]==='Источник таблицы допустимого тока'),'supported variant should query its actual table');
 seen=null;
 const unsupported=cable.fn({...base,variant:'31-F-touch'});
 assert.equal(seen.installMethod,'F','variant 31-F-touch must resolve to F, not catalogue id 31');
 assert.ok(unsupported.some(r=>r[0]==='Источник таблицы допустимого тока'),'F table variant must use the dedicated IEC E/F/G dataset when the conductor configuration is defined');
 if(oldWindow===undefined)delete global.window;else global.window=oldWindow;
}
