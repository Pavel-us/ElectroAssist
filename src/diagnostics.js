/* ElectroAssist offline industrial diagnostics (logic + lazy data).
 * Data lives in diagnostics-data.js (EADiagnosticsData), generated from
 * data/diagnostics/diagnostics_db.json. No network calls and no external URLs. */
(function(){
'use strict';
const G=typeof globalThis!=='undefined'?globalThis:(typeof window!=='undefined'?window:this);
SEC.faults=['Диагностика приводов, ПЛК, КИПиА и промышленных сетей','#0f8b8d'];

let DATA=null,DB=[],EXACT=[],EQUIPMENT={};

function severityFor(title,cause,code){
 const z=(String(title||'')+' '+String(cause||'')+' '+String(code||'')).toLowerCase();
 if(/информац|статусн|состояние|информирован|режим работы|готовност|предупреждение снято/.test(z))return 'info';
 if(/коротк|замыкани.*земл|сверхток|перегрузка силового|cpu в stop|cpu stop|отказ|trip|fault|аварийн|потеря фазы|обрыв фазы|пожар|дугов|критическ/.test(z))return 'critical';
 return 'warning';
}
const SEVERITY_LABEL={info:'Некритическая — информационная / статусная',warning:'Средняя — предупреждение / alarm',critical:'Критическая — авария / отказ / trip'};

function load(data){
 if(!data)throw new Error('Diagnostics: данные не переданы');
 const d=data.dictionaries||{};
 const pick=(pool,idx)=>(idx==null||idx<0||!pool?undefined:pool[idx]);
 const levelPool=d.levels||[];
 const rows=(data.model_faults||[]).map(r=>{
  const area=pick(d.areas,r[0]),maker=pick(d.makers,r[1]),models=pick(d.model_groups,r[2]);
  const level=r[13]>=0?levelPool[r[13]]:undefined;
  const out={
   area,maker,models:models||[],code:r[3],aliases:r[4]||[],key:r[5],title:r[6],cause:r[7],
   checks:pick(d.checks_groups,r[8])||[],measure:pick(d.measures,r[9]),safety:pick(d.safeties,r[10]),
   source:pick(d.sources,r[11]),verified:!!r[12],severity:pick(d.severities,r[14]),
   severityLabel:pick(d.severity_labels,r[15])
  };
  if(level!==undefined)out.level=level;
  return out;
 });
 DATA=data; DB=(data.generic_faults||[]).slice(); EXACT=rows; EQUIPMENT=data.equipment||{};
 return data;
}
function ensure(){
 if(DATA)return DATA;
 let d=G.EADiagnosticsData||(typeof window!=='undefined'?window.EADiagnosticsData:null);
 if(!d&&typeof require==='function'){
  try{require('./diagnostics-data.js');d=G.EADiagnosticsData||(typeof window!=='undefined'?window.EADiagnosticsData:null)}catch(_){}
 }
 if(d)load(d);
 return DATA;
}
function ready(){return !!ensure()}

const aliases={drv:['Частотные приводы'],plc:['ПЛК и удалённый ввод/вывод'],kip:['КИПиА и измерительные цепи'],net:['Промышленные сети'],all:[]};
function text(v){return String(v??'').trim().toLowerCase()}
/* Поиск по симптому должен переживать разные падежные формы и «ё/е»:
 * «связь» и «связи», «перегрева» и «перегрев», «фазы» и «фаза». Для этого
 * запрос и содержимое карты приводятся к нижнему регистру и короткой основе. */
const RU_ENDINGS=/(иями|ями|ами|ого|его|ому|ему|ыми|ими|ой|ей|ий|ый|ая|ое|ые|ых|ую|юю|ам|ям|ах|ях|ия|ию|ие|ов|ев|и|ы|а|е|о|у|ю|я|ь)$/;
function searchStem(word){
 const w=String(word??'').toLowerCase().replace(/ё/g,'е');
 if(w.length<=3||!/[а-я]/.test(w))return w;
 const stem=w.replace(RU_ENDINGS,'');
 return stem.length>=3?stem:w;
}
function searchText(value){
 return String(value??'').toLowerCase().replace(/ё/g,'е').replace(/[–—−]/g,'-');
}
function searchScore(d,stems,shortTokens){
 if(!stems.length&&!shortTokens.length)return 0;
 const hay=searchText(d.key+' '+d.title+' '+d.area+' '+d.cause);
 let score=0;
 for(const stem of stems)if(hay.includes(stem))score++;
 if(shortTokens.length){
   /* Короткие обозначения (КЗ, AI, IO, ПЧ) сравниваются только как целые
    * слова, иначе «не» совпадало бы с «неисправность». */
   const words=hay.split(/[^a-zа-я0-9-]+/);
   for(const token of shortTokens)if(words.includes(token))score++;
 }
 return score;
}
function normalizeCode(v){return String(v??'').trim().toUpperCase().replace(/[\s_]+/g,'').replace(/–|—/g,'-')}
function find(v,area){
 if(!ensure())return [['База кодов ошибок загружается','Локальная база диагностических кодов ещё не загружена; откройте раздел ещё раз после загрузки.','','warn']];
 /* Каталог всей модели открывается только для пустого запроса. Если введён
  * симптом, он должен фильтровать записи, а не теряться за полным каталогом. */
 if(v.searchMode==='maker'&&!normalizeCode(v.code)&&!text(v.symptom)&&!v.catalogDismissed&&v.maker&&v.model)v.catalog='all';
 if(v.catalog==='all'){const catalog=modelCatalog(v.maker,v.model,area);const list=catalog.records;if(!v.maker||!v.model)return [['Каталог ошибок','Сначала выберите производителя и модель/серию.','','warn']];const out=[...(list.some(x=>x.level==='draft')?[['⚠ ЧЕРНОВИКИ В КАТАЛОГЕ','Записи с пометкой «ЧЕРНОВИК» не сверены с заводским руководством; используйте как подсказку и подтверждайте по документации модели.','','bad']]:[]),['Каталог ошибок выбранной модели',list.length+' записей ('+list.filter(x=>x.verified).length+' сверено по заводскому документу, '+list.filter(x=>x.level==='secondary').length+' подтверждено вторичными источниками, '+list.filter(x=>x.level==='draft').length+' черновиков); полнота не подтверждена','','warn'],['Оборудование',(v.maker+' '+v.model).trim(),'',''],['Статус покрытия',catalog.status,'','warn'],['Нужный документ',catalog.requiredDocument,'','warn']];for(const d of list)out.push(['КОД: '+d.code,d.title+' | Причина: '+d.cause+' | Проверки: '+(d.checks||[]).join(' / ')+' | Измерения: '+d.measure+' | Безопасность: '+d.safety+' | '+d.severityLabel,'',d.severity==='critical'?'bad':d.severity==='warning'?'warn':'ok']);return out;}
 const code=normalizeCode(v.code),maker=String(v.maker||'').trim(),model=String(v.model||'').trim();
 const selected=aliases[area]||[];
 const matchesArea=d=>(!selected.length||selected.includes(d.area));
 const matchesScope=d=>matchesArea(d)&&(!d.maker||(!maker||d.maker===maker)&&(!model||(d.models||[]).includes(model)));
 const codeCandidates=code?EXACT.filter(d=>(normalizeCode(d.code)===code||(d.aliases||[]).some(a=>normalizeCode(a)===code))&&matchesArea(d)):[];
 if(codeCandidates.length&&(!maker||!model)){
   const makers=[...new Set(codeCandidates.map(d=>d.maker))].sort();
   const models=maker?[...new Set(codeCandidates.filter(d=>d.maker===maker).flatMap(d=>d.models))].sort():[];
   const out=[['Введённый код',v.code,'',''],['Выберите оборудование','Для точной расшифровки сначала выберите производителя и конкретную модель/серию. Код не будет автоматически приписан одному из нескольких производителей.','','warn']];
   if(!maker)out.push(['Производители с такой записью в базе',makers.join(', '),'','']);
   if(maker)out.push(['Модели с такой записью в базе',models.join(', ')||'Для выбранного производителя точной записи нет','','']);
   return out;
 }
 const exactCode=code?EXACT.filter(d=>(normalizeCode(d.code)===code||(d.aliases||[]).some(a=>normalizeCode(a)===code))&&matchesScope(d)):[];
 let rows=[];
 if(exactCode.length){rows=exactCode;}
 else {
   /* Свободный текст отделён от выбора оборудования: слова из полей «Код
    * ошибки / сообщение» и «Симптомы и условия появления» сравниваются с
    * содержимым карты. Иначе название выбранной серии совпадало бы со всеми
    * её записями и симптом не сужал бы результат. */
   const q=[v.code,v.symptom].map(text).filter(Boolean).join(' ');
   const tokens=q.split(/\s+/).filter(Boolean);
   const stems=[...new Set(tokens.filter(w=>w.length>2).map(searchStem).filter(Boolean))];
   const shortTokens=[...new Set(tokens.filter(w=>w.length<=2).map(searchText).filter(Boolean))];
   const hasQuery=tokens.length>0;
   const collect=(list,modelPriority)=>{
     const scored=[];
     for(const d of list){
       const score=searchScore(d,stems,shortTokens);
       if(hasQuery&&!score)continue;
       scored.push({d,score,modelPriority,order:scored.length});
     }
     return scored;
   };
   /* Сначала карточки с наибольшим числом совпавших слов; при равном счёте
    * модельная запись выбранной серии идёт раньше общей инженерной карты. */
   rows=[...collect(EXACT.filter(d=>(!selected.length||selected.includes(d.area))&&hasQuery&&(maker||model)&&(!maker||d.maker===maker)&&(!model||(d.models||[]).includes(model))),1),
         ...collect(DB.filter(d=>!selected.length||selected.includes(d.area)),0)]
     .sort((a,b)=>b.score-a.score||b.modelPriority-a.modelPriority||a.order-b.order)
     .map(x=>x.d);
   if(code){
     const knownElsewhere=EXACT.filter(d=>(normalizeCode(d.code)===code||(d.aliases||[]).some(a=>normalizeCode(a)===code))&&(!selected.length||selected.includes(d.area)));
     if(knownElsewhere.length){
       const msg='Код присутствует в локальной базе, но не подтверждён для выбранного производителя/модели. Выберите точную серию или проверьте код по руководству устройства.';
       const out=[['Введённый код',v.code,'',''],['Оборудование',(maker+' '+model).trim()||'Не выбрано','',''],['Статус','Код не подтверждён для выбранной модели; расшифровка не переносится с другой серии.','','warn'],['Рекомендация',msg,'','warn']];
       out.push(['Первичная проверка','Сохраните журнал аварии, полное сообщение, модель/ревизию и версию ПО. Далее выполняйте только проверки, безопасные для данного узла.','','']);
       return out;
     }
   }
 }
 const out=[];out.push(['Найдено локальных диагностических карт',rows.length,'шт',rows.length?'ok':'warn']);if(v.code)out.push(['Введённый код',v.code,'','']);if(maker||model)out.push(['Оборудование',(maker+' '+model).trim(),'','']);
 if(exactCode.length){const lv=d=>d.level||(d.verified?'verified':'draft'),allDraft=exactCode.every(d=>lv(d)==='draft'),anyDraft=exactCode.some(d=>lv(d)==='draft'),anySec=exactCode.some(d=>lv(d)==='secondary');out.push(allDraft?['⚠ ЧЕРНОВИК — НЕ СВЕРЕНО С ЗАВОДСКИМ РУКОВОДСТВОМ','Запись внесена без проверки по документации производителя: используйте только как подсказку и подтвердите код, причину и действия по руководству точной модели и версии ПО до любых действий. Обобщённые метки (ОБЩ-…, LED-…, NE43) — не заводские коды.','','bad']:(anySec&&!anyDraft)?['ПОДТВЕРЖДЕНО ВТОРИЧНЫМИ ИСТОЧНИКАМИ — НЕ ЗАВОДСКОЙ ДОКУМЕНТ','Код и смысл совпали минимум в двух независимых неофициальных источниках. Это надёжнее черновика, но не заменяет руководство производителя: перед изменением параметров, обходом защит и сбросом аварии сверьтесь с документацией точной модели и версии ПО.','','warn']:['Статус записи',anyDraft?'Часть найденных карт — черновики, не сверенные с руководством. Сверьте полную модификацию и версию ПО.':'Код привязан к выбранной серии оборудования. Сверьте полную модификацию и версию ПО.','',anyDraft?'warn':'ok']);}
 if(v.code&&!exactCode.length)out.push(['Точность расшифровки','Подтверждённой модельной записи по этому коду не найдено. Карты ниже — только общий порядок проверки, не заводская расшифровка кода.','','warn']);
 if(!rows.length){out.push(['Результат','Точной записи в локальной базе по этому запросу нет. Код не расшифрован и не подменён догадкой.','','warn']);out.push(['Следующий шаг','Уточните полное обозначение модели, поколение/ревизию, версию ПО и полный текст сообщения. Ищите по симптомам и проверьте локальную документацию именно этой модели.','','']);out.push(['Первичная фиксация','Сохраните журнал событий, время появления, режим работы и параметры до сброса ошибки/питания.','','']);return out}
 for(const d of rows.slice(0,5)){const sev=d.severity||severityFor(d.title,d.cause,d.key),sevLabel=d.severityLabel||SEVERITY_LABEL[sev],sevClass=sev==='critical'?'bad':sev==='warning'?'warn':'ok';out.push(['КАРТА: '+(d.code?d.code+' — ':'')+d.title,d.area,'',sevClass]);out.push(['Статус ошибки',sevLabel,'',sevClass]);out.push(['Возможные причины',d.cause,'','']);out.push(['Порядок проверок',d.checks.map((x,i)=>(i+1)+'. '+x).join('\n'),'','']);out.push(['Что измерить',d.measure,'','']);out.push(['Безопасность',d.safety,'','warn']);out.push(['Статус данных',d.source,'','']);}
 out.push(['Важно','Перед изменением параметров, заменой узлов или сбросом повторяющейся аварии сверяйтесь с полной моделью и редакцией руководства. Не обходите защитные функции.','','warn']);return out
}
// GE Fanuc Series 90-30: model-bound fault-group catalog transcribed as original summaries
// from Series 90-30 System Manual GFK-1411C (May 2000), Ch. 3 and Appendix B,
// and CPU Instruction Set Reference Manual GFK-0467M (May 2002), Appendix B.
// Group identifiers are explicitly labelled as fault-group IDs, not misrepresented as standalone alarm codes.

function scopeArea(area){return area==='drv'?'Частотные приводы':area==='plc'?'ПЛК и удалённый ввод/вывод':area==='kip'?'КИПиА и измерительные цепи':area==='net'?'Промышленные сети':null}
function modelRecords(maker,model,area){if(!ensure())return[];const scope=scopeArea(area)||area;return EXACT.filter(d=>d.maker===maker&&(d.models||[]).includes(model)&&(!scope||scope==='all'||d.area===scope)).sort((a,b)=>String(a.code).localeCompare(String(b.code),undefined,{numeric:true,sensitivity:'base'}));}
function requiredDocument(area,maker,model){
 if(!ensure())return 'База диагностических кодов ещё не загружена; повторите после загрузки.';
 const a=scopeArea(area)||area;
 if(a==='all' && maker==='GE Fanuc' && model==='Series 90-30')return 'GE Fanuc Series 90-30 System Manual GFK-1411C (May 2000), Chapter 3 and Appendix B; Series 90-30/20/Micro CPU Instruction Set Reference Manual GFK-0467M (May 2002), Appendix B; plus the exact CPU and installed I/O module manuals for subcodes and fault extra data.';
 let resolved=a;
 if(a==='all'){
  const areas=Object.entries(EQUIPMENT).filter(([name,catalog])=>(catalog[maker]||[]).includes(model)).map(([name])=>name);
  resolved=areas.length===1?areas[0]:null;
  const known=EXACT.filter(d=>d.maker===maker&&(d.models||[]).includes(model));
  if(known.length){const refs=[...new Set(known.map(d=>d.source.replace(/^Заводская расшифровка:\s*/,'')))].slice(0,4);return `Источники уже внесённых записей: ${refs.join(' | ')}. Для завершения сверки нужен полный официальный перечень ${maker} ${model}: все коды/состояния, аппаратные исполнения, модули/опции и версии ПО; имеющиеся записи не означают полноту.`;}
 }
 if(resolved==='Частотные приводы')return `Официальное руководство ${maker} ${model}: разделы Fault/Alarm/Warning/Error list и Troubleshooting; нужна редакция для точного исполнения, опций и версии ПО.`;
 if(resolved==='ПЛК и удалённый ввод/вывод')return `Официальное системное/CPU-руководство ${maker} ${model} и руководства установленных модулей I/O: диагностический буфер, event IDs, LED states и таблицы ошибок для аппаратной ревизии и firmware.`;
 if(resolved==='КИПиА и измерительные цепи')return `Официальное руководство по эксплуатации/сервису ${maker} ${model}: полный перечень диагностических сообщений, кодов неисправностей, LED/дисплейных статусов и применимость по исполнению/firmware.`;
 if(resolved==='Промышленные сети')return `Официальное руководство ${maker} ${model} или спецификация используемого протокола: полный список диагностических кодов/состояний, причины и восстановление для точной ревизии/firmware.`;
 return `Нужно определить точное семейство ${maker} ${model} и получить официальный системный/сервисный документ: полный перечень кодов/состояний, причины, действия и применимость по аппаратной ревизии/firmware.`;
}
function modelCatalog(maker,model,area){
 if(!ensure())return {maker:maker||'',model:model||'',area:'',records:[],recordCount:0,status:'База диагностических кодов ещё не загружена.',requiredDocument:'Повторите после загрузки базы.'};
 const scope=scopeArea(area)||area;
 if(!maker||!model)return {maker:maker||'',model:model||'',area:scope||'',records:[],recordCount:0,status:'НЕИЗВЕСТНО: выберите производителя и модель.',requiredDocument:'Нужны точное обозначение оборудования и официальное руководство производителя.'};
 const records=modelRecords(maker,model,scope);
 return {maker,model,area:scope,records,recordCount:records.length,status:!records.length?'НЕИЗВЕСТНО: нет подтверждённых модельных записей.':records.every(r=>r.level==='draft')?'ЧЕРНОВИК: записи внесены по общеизвестной таблице кодов семейства и ещё не сверены с заводским руководством точной модели.':records.some(r=>!r.verified)?'ЧАСТИЧНО: записи сверены по заводскому документу и/или подтверждены вторичными источниками ('+records.filter(r=>r.level==='secondary').length+' шт.), остальные — черновики или требуют проверки.':'ПОДТВЕРЖДЕНО: записи есть в загруженной локальной базе; полнота заводского перечня не подтверждена.',requiredDocument:requiredDocument(area,maker,model)};
}
function options(id,field,maker){
 if(!ensure())return field==='maker'?[['','Выберите производителя']]:field==='model'?[['','Сначала выберите производителя']]:[];
 const tool=T.find(x=>x.id===id),area=scopeArea(tool&&tool.id==='fault_vfd'?'drv':tool&&tool.id==='fault_plc'?'plc':tool&&tool.id==='fault_kip'?'kip':tool&&tool.id==='fault_network'?'net':null);const catalog=area?EQUIPMENT[area]:Object.values(EQUIPMENT).reduce((a,b)=>Object.assign(a,b),{});if(field==='maker')return [['','Выберите производителя'],...Object.keys(catalog).sort().map(x=>[x,x])];const models=(catalog&&catalog[maker])||[];return [['','Выберите модель / серию'],...models.map(x=>[x,x])];
}
function fields(area){return [
['searchMode','Способ поиска','code','', [['code','По коду ошибки'],['maker','По производителю / модели']]],
['code','Код ошибки / сообщение','', '', 't'],['maker','Производитель','', '', [['','Выберите производителя']]],['model','Модель / серия','', '', [['','Сначала выберите производителя']]],['symptom','Симптомы и условия появления','', '', 't']
]}
function tool(id,name,area,keywords){return {id,s:'faults',n:name,y:keywords+' диагностика авария ошибка неисправность код офлайн',w:2,f:fields(area),fn:v=>find(v,area),th:'Локальный поиск по встроенным диагностическим картам. Код ошибки не расшифровывается по аналогии с другой серией; при отсутствии точной записи программа предлагает проверяемый порядок диагностики. Все данные доступны без сети.',t:[],lazyData:{script:'diagnostics-data.js',global:'EADiagnosticsData'}}}
T.push(
tool('fault_vfd','Частотные приводы: поиск аварий и проверок','drv','ЧРП частотник SINAMICS Altivar ACS VLT перегрузка перенапряжение'),
tool('fault_plc','ПЛК и удалённый ввод/вывод: диагностика ошибок','plc','PLC CPU STOP watchdog Siemens SIMATIC Modicon S7 I/O'),
tool('fault_kip','КИПиА: диагностика датчиков и измерительных цепей','kip','4-20 мА обрыв петли датчик аналоговый вход RTD термопара барьер'),
tool('fault_network','Промышленные сети: поиск потери связи','net','Modbus RTU TCP PROFINET PROFIBUS Ethernet CRC timeout'),
tool('fault_all','Универсальный поиск неисправности по симптомам','all','поиск неисправности оборудование привод ПЛК КИПиА сеть')
);

function recordFor(api){return {area:api.area,key:api.key,title:api.title,source:api.source,maker:api.maker,models:api.models,code:api.code,aliases:api.aliases||[],verified:!!api.verified,level:api.level||(api.verified?'verified':'draft'),severity:api.severity||severityFor(api.title,'',api.code),severityLabel:api.severityLabel||SEVERITY_LABEL[api.severity||severityFor(api.title,'',api.code)]}}
const api={load,ready,modelRecords,modelCatalog,requiredDocument,search:find,options,
 get records(){if(!ensure())return[];return DB.concat(EXACT).map(recordFor)}
};
if(typeof window!=='undefined')window.EADiagnostics=api;
G.EADiagnostics=api;
})();
