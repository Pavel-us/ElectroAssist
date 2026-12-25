const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert');
const root=path.resolve(__dirname,'..');
const core=fs.readFileSync(path.join(root,'src/core.js'),'utf8');
const lightingData=fs.readFileSync(path.join(root,'src/lighting-data.js'),'utf8');
const core2=fs.readFileSync(path.join(root,'src/core2.js'),'utf8');
const diag=fs.readFileSync(path.join(root,'src/diagnostics.js'),'utf8');
const diagData=fs.readFileSync(path.join(root,'src/diagnostics-data.js'),'utf8');
const diagAll=diag+'\n'+diagData;
const html=fs.readFileSync(path.join(root,'src/index.html'),'utf8');
const wiki=fs.readFileSync(path.join(root,'src/wiki.js'),'utf8');
assert(/<script src="diagnostics\.js"[^>]*><\/script>/.test(html),'diagnostic database must load locally');
assert(!/https?:\/\//i.test(diag),'diagnostics source must not embed external URLs');
const sandbox={window:{},console};vm.createContext(sandbox);vm.runInContext(core+'\n'+lightingData+'\n'+core2+'\n'+diagData+'\n'+diag+'\nwindow.__T=T;window.__SEC=SEC;',sandbox);
const tools=sandbox.window.__T.filter(t=>t.s==='faults');
assert.equal(tools.length,5,'five diagnostic workflows should be registered');
assert(sandbox.window.__SEC.faults,'diagnostics section metadata must remain registered');
for(const t of tools){assert(t.f.some(f=>f[0]==='code'),'each diagnostic search needs code field');assert(t.f.some(f=>f[0]==='model'),'each diagnostic search needs model field');const r=t.fn({maker:'',model:'',code:'',symptom:'перегрев'});assert(Array.isArray(r)&&r.length>1,'symptom search should return a guided diagnostic result');}
const vfdSymptom=tools.find(t=>t.id==='fault_vfd');
const modelSymptom=vfdSymptom.fn({searchMode:'maker',maker:'Siemens',model:'SINAMICS G120',code:'',symptom:'перегрев'});
assert(!modelSymptom.some(r=>String(r[0]).startsWith('Каталог ошибок')),'symptom input must not be swallowed by the full model catalog');
assert(modelSymptom.some(r=>String(r[0]).startsWith('КАРТА:')&&String(r[0]).includes('Перегрев')),'symptom search must surface model-specific overheating cards');
assert(modelSymptom.some(r=>String(r[0]).includes('F30004')),'symptom search card must show the fault code of the matched model record');
assert(!modelSymptom.some(r=>String(r[0])==='Найдено локальных диагностических карт'&&String(r[1])==='21'),'symptom search must narrow the model catalog, not list every record');
const fullCatalog=vfdSymptom.fn({searchMode:'maker',maker:'Siemens',model:'SINAMICS G120',code:'',symptom:''});
assert(fullCatalog.some(r=>String(r[0]).startsWith('Каталог ошибок')),'empty symptom still opens the full model catalog');
const backToSearch=vfdSymptom.fn({searchMode:'maker',maker:'Siemens',model:'SINAMICS G120',code:'',symptom:'',catalogDismissed:true});
assert(!backToSearch.some(r=>String(r[0]).startsWith('Каталог ошибок')),'after back-to-search the full model catalog must stay closed');
const exact=tools.find(t=>t.id==='fault_vfd').fn({maker:'',model:'',code:'F999999',symptom:''});
assert(exact.some(r=>r.join(' ').includes('Точной записи')),'unknown code must not be guessed');
assert(wiki.includes('faults:{lead:'),'Wiki must document the new diagnostic section');
assert(wiki.includes('fault_vfd'),'Wiki must include the diagnostic workflow');
const ui=fs.readFileSync(path.join(root,'src/ui.js'),'utf8');
assert(ui.includes("EACatalogStructure.ALL")&&!ui.includes('faultSection'),'diagnostic section is rendered in the main ordered section list, not inside references');
assert.equal(require('../src/catalog-structure.js').ALL.findIndex(x=>x.key==='faults'),require('../src/catalog-structure.js').ALL.findIndex(x=>x.key==='asu')+1,'diagnostics section is placed right after АСУ ТП и автоматизация and before Электроника и электрические цепи');
assert(diag.includes('function options(id,field,maker)'),'diagnostic database must provide offline manufacturer/model dropdown options');
assert(diag.includes("['searchMode','Способ поиска','code'"),'diagnostic workflow must default to code-first search mode');
assert(diag.includes('function modelRecords(maker,model,area)'),'diagnostics must provide a model-scoped code catalog');
assert(ui.includes('Все ошибки выбранной модели'),'UI must expose a full model error catalog action');
assert(ui.includes("cur.v.catalog='';cur.v.catalogDismissed=true;render()"),'back-to-search action must remember the dismissed catalog and rebuild the panel');
assert(ui.includes('diagnostic-record')&&ui.includes('Причина:')&&ui.includes('Проверки:')&&ui.includes('Безопасность:')&&!ui.includes('Источник:'),'full model catalog must render complete error cards with cause, checks and safety, without external source citations');
assert(ui.includes("t.v.searchMode==='maker'"),'manufacturer-first mode must reveal equipment selectors without requiring a code');
assert(diag.indexOf("['code','Код ошибки / сообщение'") < diag.indexOf("['maker','Производитель'"),'error code must be entered before equipment selectors');
assert(diagAll.includes('SINAMICS G120')&&diagAll.includes('Altivar ATV320')&&diagAll.includes('SIMATIC S7-1500'),'equipment selector should include offline manufacturer/model families');
assert(ui.includes("(t.v.searchMode==='maker'||String(t.v.code||'').trim())?'':'display:none'"),'manufacturer/model dropdown visibility must persist after rerender when code is present');
assert(ui.includes("e.target.dataset.k==='code'&&cur&&cur.s==='faults'"),'entering an error code should reveal equipment selectors');

const db=sandbox.window.EADiagnostics.records;
const exactRecords=db.filter(x=>x.verified);
assert(exactRecords.length>=35,'expanded database should contain a substantial set of model-specific records');
for(const d of exactRecords){assert(d.maker&&d.models&&d.models.length&&d.code&&d.source,'model-specific code must retain maker, model, code and source identifier');assert(!/https?:\/\//i.test(d.source),'source identifiers remain offline text, not links');}
const runCode=(maker,model,code)=>tools.find(t=>t.id==='fault_vfd').fn({maker,model,code,symptom:''});
assert(runCode('Siemens','SINAMICS G120','F30001').some(r=>r.join(' ').includes('Сверхток силового блока')),'Siemens G120 exact code lookup');
assert(runCode('INVT','GD20','OL2').some(r=>r.join(' ').includes('Перегрузка преобразователя')),'INVT GD20 exact code lookup');
assert(runCode('Delta','MS300','ocA').some(r=>r.join(' ').includes('Сверхток при разгоне')),'Delta MS300 exact code lookup');
assert(runCode('ОВЕН','ОВЕН ПЧВ3','13').some(r=>r.join(' ').includes('Сверхток')),'OVEN PCHV3 exact code lookup');
assert(runCode('Schneider Electric','Altivar ATV320','USF').some(r=>r.join(' ').includes('Пониженное напряжение питания')),'Altivar ATV320 exact code lookup');
assert(runCode('Schneider Electric','Altivar ATV320','F30001').some(r=>r.join(' ').includes('не подтверждён')),'cross-manufacturer code must not be guessed');
assert(runCode('','', 'F30001').some(r=>r.join(' ').includes('выберите производителя')),'model-specific code requires equipment selection');
const vfdMakers=sandbox.window.EADiagnostics.options('fault_vfd','maker','').map(x=>x[0]);
assert(vfdMakers.includes('INVT')&&vfdMakers.includes('ОВЕН')&&vfdMakers.includes('Delta'),'Chinese and Russian VFD manufacturers are available offline');


const abbModels=sandbox.window.EADiagnostics.options('fault_plc','model','ABB').map(x=>x[0]);
assert(abbModels.includes('AC800M')&&abbModels.includes('AC800PEC'),'ABB AC800 controller families must be selectable offline');
const modelCatalog=tools.find(t=>t.id==='fault_vfd').fn({maker:'Siemens',model:'SINAMICS G120',code:'',symptom:'',catalog:'all'});
assert(modelCatalog.some(r=>String(r[0]).includes('F30001')),'model catalog should list exact codes for selected model');
assert(!modelCatalog.some(r=>String(r[0]).includes('F30001')&&String(r[1]).includes('Altivar')),'model catalog must not mix other manufacturers');
const severityResult=runCode('Siemens','SINAMICS G120','F30001');
assert(severityResult.some(r=>r[0]==='Статус ошибки'&&String(r[1]).includes('Критическая')),'diagnostic result must include an explicit severity status');
assert(severityResult.some(r=>r[0].startsWith('КАРТА:')&&r[3]==='bad'),'critical diagnostic card must use red severity styling');
assert(sandbox.window.EADiagnostics.records.some(r=>r.severity==='warning'||r.severity==='critical'||r.severity==='info'),'diagnostic records must expose severity metadata');

console.log('Offline diagnostics: section registration, severity classification, expanded equipment catalog, local-only lookup and Wiki PASS');

const abbCatalog=tools.find(t=>t.id==='fault_vfd').fn({searchMode:'maker',maker:'ABB',model:'ACS800',code:'',symptom:''});
assert(abbCatalog.some(r=>String(r[0]).includes('2310')),'manufacturer-first search without a code must show the selected model catalog');
assert(abbCatalog.some(r=>String(r[0]).includes('3210')),'ABB ACS800 catalog must include documented DC overvoltage code');
assert(abbCatalog.some(r=>String(r[0]).includes('FF52')),'ABB ACS800 catalog must include documented missing motor data code');
assert(ui.includes("cur.v.catalog=(cur.v.searchMode==='maker'&&!String(cur.v.code||'').trim()&&!String(cur.v.symptom||'').trim()&&cur.v.maker&&cur.v.model)?'all':''"),'maker-first search action must open the selected model catalog without requiring a code or symptom');
const acs880Catalog=tools.find(t=>t.id==='fault_vfd').fn({searchMode:'maker',maker:'ABB',model:'ACS880',code:'',symptom:''});
assert(acs880Catalog.some(r=>String(r[0]).includes('2310')),'ABB ACS880 manufacturer-first lookup without a code must return documented catalog entries');
assert(acs880Catalog.some(r=>String(r[0]).includes('3210')),'ABB ACS880 catalog must include documented DC-link overvoltage code');
assert(acs880Catalog.some(r=>String(r[0]).includes('5091')),'ABB ACS880 catalog must include STO status code');
assert(ui.includes("v.searchMode==='maker'&&!String(v.code||'').trim()&&!String(v.symptom||'').trim()&&v.maker&&v.model"),'UI calc must persist maker-first catalog mode before rendering results and respect a symptom query');
const lenzeCatalog=tools.find(t=>t.id==='fault_vfd').fn({searchMode:'maker',maker:'Lenze',model:'i550',code:'',symptom:''});
assert(lenzeCatalog.some(r=>String(r[0]).includes('2250')),'Lenze i550 model-first lookup must show documented overcurrent code');
assert(lenzeCatalog.some(r=>String(r[0]).includes('8116')),'Lenze i550 catalog must include documented Modbus TCP timeout');
assert(lenzeCatalog.some(r=>String(r[0]).includes('FF05')),'Lenze i550 catalog must include STO status/fault code');
assert(lenzeCatalog.filter(r=>String(r[0]).startsWith('КОД:')).length>=100,'Lenze i550 catalog should contain the expanded manual-derived code set');
const lenzeHex=tools.find(t=>t.id==='fault_vfd').fn({maker:'Lenze',model:'i550',code:'0x2250',symptom:''});
assert(lenzeHex.some(r=>r.join(' ').includes('Непрерывный сверхток')),'Lenze i550 code lookup must accept 0x-prefixed manual representation');
const lenzeDecimal=tools.find(t=>t.id==='fault_vfd').fn({maker:'Lenze',model:'i550',code:'8784',symptom:''});
assert(lenzeDecimal.some(r=>r.join(' ').includes('Непрерывный сверхток')),'Lenze i550 code lookup must accept decimal error-code representation');

// r82 coverage additions: sourced drive, PLC and EtherCAT entries remain model-scoped.
const r82find=(tool,maker,model,code)=>tools.find(t=>t.id===tool).fn({maker,model,code,symptom:''});
assert(r82find('fault_vfd','ABB','ACS580','2310').some(r=>r.join(' ').includes('Сверхток')),'ABB ACS580 exact code lookup');
assert(r82find('fault_vfd','Yaskawa','GA500','oC').some(r=>r.join(' ').includes('Сверхток')),'Yaskawa GA500 display code lookup');
assert(r82find('fault_vfd','Yaskawa','GA500','0001').some(r=>r.join(' ').includes('Сверхток')),'Yaskawa GA500 Modbus code alias lookup');
assert(r82find('fault_vfd','Schneider Electric','Altivar ATV320','USF').some(r=>r.join(' ').includes('Пониженное напряжение питания')),'Schneider ATV320 exact code lookup');
assert(r82find('fault_plc','Siemens','S7-1200','1804').some(r=>r.join(' ').includes('Короткое замыкание на линии процесса')),'Siemens S7-1200 diagnostic event lookup');
assert(r82find('fault_network','Beckhoff','EtherCAT','0x0002').some(r=>r.join(' ').includes('Недостаточно памяти')),'Beckhoff EtherCAT AL status lookup');
assert(r82find('fault_vfd','Mitsubishi Electric','FR-E800','E.OC1').some(r=>r.join(' ').includes('Сверхток при разгоне')),'Mitsubishi FR-E800 exact display lookup');
assert(r82find('fault_vfd','Rockwell Automation','PowerFlex 525','F005').some(r=>r.join(' ').includes('Перенапряжение')),'Rockwell PowerFlex 525 fault lookup');
assert(r82find('fault_vfd','WEG','CFW300','F021').some(r=>r.join(' ').includes('Пониженное напряжение DC-link')),'WEG CFW300 fault lookup');
assert(r82find('fault_kip','ABB','TTH300','36').some(r=>r.join(' ').includes('Обрыв датчика 1')),'ABB TTH300 diagnostic number lookup');
assert(r82find('fault_kip','ABB','TTH300','65').some(r=>r.join(' ').includes('Ошибка конфигурации')),'ABB TTH300 configuration diagnostic lookup');

// r83 expansion: Siemens SINAMICS V20 complete documented code-list subset and Emerson Rosemount 3051 NE107 status tokens.
assert(r82find('fault_vfd','Siemens','SINAMICS V20','F1').some(r=>r.join(' ').includes('Сверхток')),'Siemens V20 F1 overcurrent lookup');
assert(r82find('fault_vfd','Siemens','SINAMICS V20','F452').some(r=>r.join(' ').includes('Ошибка защиты ремня')),'Siemens V20 F452 belt fault lookup');
const v20Catalog=tools.find(t=>t.id==='fault_vfd').fn({searchMode:'maker',maker:'Siemens',model:'SINAMICS V20',code:'',symptom:''});
assert(v20Catalog.filter(r=>String(r[0]).startsWith('КОД:')).length>=25,'SINAMICS V20 catalog should expose documented code list');
assert(r82find('fault_kip','Emerson','Rosemount 3051','FD_FAIL_ACTIVE').some(r=>r.join(' ').includes('статус отказа')),'Rosemount 3051 NE107 fail status lookup');
assert(r82find('fault_kip','Emerson','Rosemount 3051','FD_OFFSPEC_ACTIVE').some(r=>r.join(' ').includes('вне спецификации')),'Rosemount 3051 NE107 off-spec status lookup');

// r84: additional source-backed records across drive, instrumentation and industrial-network sections.
assert(r82find('fault_vfd','ABB','ACS355','0001').some(r=>r.join(' ').includes('Сверхток')),'ABB ACS355 documented fault 0001 lookup');
assert(r82find('fault_vfd','ABB','ACS355','0028').some(r=>r.join(' ').includes('последовательной связи')),'ABB ACS355 documented fieldbus fault lookup');
assert(r82find('fault_kip','Emerson','Rosemount 644','ALARM DEVICE ALARM FAIL').some(r=>r.join(' ').includes('Отказ электроники')),'Rosemount 644 documented electronics failure message lookup');
assert(r82find('fault_kip','Emerson','Rosemount 644','CONFIGURATION ERROR').some(r=>r.join(' ').includes('Ошибка конфигурации')),'Rosemount 644 configuration message lookup');
assert(r82find('fault_kip','VEGA','VEGABAR 82','F264').some(r=>r.join(' ').includes('Ошибка установки/настройки')),'VEGABAR 82 F264 lookup');
assert(r82find('fault_kip','VEGA','VEGABAR 82','C700').some(r=>r.join(' ').includes('симуляция')),'VEGABAR 82 C700 simulation lookup');
assert(r82find('fault_network','Beckhoff','EtherCAT','0x001B').some(r=>r.join(' ').includes('watchdog Sync Manager')),'Beckhoff EtherCAT Sync Manager watchdog lookup');
assert(r82find('fault_network','Beckhoff','EtherCAT','0x001C').some(r=>r.join(' ').includes('Sync Manager')),'Beckhoff EtherCAT Sync Manager type lookup');
assert(r82find('fault_plc','Siemens','SIMATIC S7-1500','0x10').some(r=>r.join(' ').includes('Ошибка параметрирования канала')),'S7-1500 module-specific diagnostic code lookup');
assert(r82find('fault_plc','Siemens','SIMATIC S7-1500','0x11').some(r=>r.join(' ').includes('Отсутствует напряжение питания')),'S7-1500 module load-supply diagnostic lookup');


// r85: manufacturer-sourced PLC/I/O expansion, with module scope preserved.
assert(tools.find(t=>t.id==='fault_plc').fn({searchMode:'maker',maker:'ОВЕН',model:'ПЛК110',code:'',symptom:''}).some(r=>r.join(' ').includes('Перегрузка центрального процессора')),'OWEN PLC110(M02) CPU overload LED catalog');
assert(tools.find(t=>t.id==='fault_plc').fn({searchMode:'maker',maker:'ОВЕН',model:'ПЛК110',code:'',symptom:''}).some(r=>r.join(' ').includes('Требуется замена батареи')),'OWEN PLC110(M02) battery LED catalog');
assert(r82find('fault_plc','Siemens','S7-1200','0x0001').some(r=>r.join(' ').includes('fail-safe цифрового выходного модуля')),'S7-1200 fail-safe event ID 0x0001 lookup');
assert(r82find('fault_plc','Siemens','S7-1200','0x004D').some(r=>r.join(' ').includes('CRC')),'S7-1200 PROFIsafe CRC event lookup');
