const $=s=>document.querySelector(s);let cur=null,favs=[],accordionState={},searchSnapshot=null,lastQuery='';let favoritesOnly=false;
let catalogFilters={section:'',subsection:'',tags:[]};
const EA_TEMP_UI={tcrPoints:[{id:'p1'},{id:'p2'},{id:'p3'}],phaseNames:['U','V','W'],coolingPoints:Array.from({length:5},(_,i)=>({id:`c${i+1}`})),coolingModel:'fixed',coolingMinimumR2:.95,coolingMaxExtrapolationRatio:1,coolingAmbientCelsius:'',acceptLowCooling:{},acceptLowCoolingReason:{},windingUncertaintyMethod:'auto',windingUncertaintyIterations:100000,windingUncertaintySeed:1,windingCoverageFactor:2,windingCoverageProbability:.95,temperaturePoints:[],selectedTemperaturePointId:'',chartMetric:'temperature',chartStart:'',chartEnd:'',message:'',messageError:false,chartRecordIds:[],applyPhase:'U',covariances:{},uncertaintyMethod:'auto',uncertaintyIterations:100000,uncertaintySeed:1,coverageProbability:.95,distributions:{}};
try{favs=JSON.parse(localStorage.getItem('fav')||'[]')}catch(e){}
let JR=[];try{JR=JSON.parse(localStorage.getItem('jr')||'[]')}catch(e){}
const saveJr=()=>{try{localStorage.setItem('jr',JSON.stringify(JR));return true}catch(e){return false}};
const saveFav=()=>{try{localStorage.setItem('fav',JSON.stringify(favs))}catch(e){}};
try{const A=window.EAToolAliases;if(A){const f=A.migrateFavorites(favs),j=A.migrateJournal(JR);if(JSON.stringify(f)!==JSON.stringify(favs)){favs=f;saveFav()}if(JSON.stringify(j)!==JSON.stringify(JR)){JR=j;saveJr()}}}catch(e){}
function normEsc(x){return String(x??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')}
function normStatusFor(t){const TP=window.EANormativeToolProfiles;const s=TP&&TP.statusFor?TP.statusFor(t,t&&t.v):null;return s||(window.EANormative&&window.EANormative.status(t))}
function motorProfile(t){const TP=window.EANormativeToolProfiles;return (TP&&TP.selectedProfile)?TP.selectedProfile(t,t.v):((window.EANormative&&window.EANormative.state&&window.EANormative.state.profile)||'iec')}
function motorFieldVisible(t,k){
 const p=motorProfile(t);
 if(k==='pf')return ph==='3s';
 if(k==='sf'||k==='dev'||k==='start'||k==='syncLowTorque')return false;
 if(k==='hp'||k==='V')return p!=='pue';
 if(k==='LRC')return p==='pue'&&String(t.v.pueTrip||'fuse')==='fuse';
 if(k==='tripClass'||k==='coord')return p==='iec';
 if(k==='pueZone'||k==='pueStart'||k==='pueTrip'||k==='pueProtI')return p==='pue';
 return true;
}
// A profile change in «Нормы» must also drop a stale per-calculation override,
// so an open calculation follows the newly selected standard instead of keeping
// a value saved earlier in the session or in a journal entry.
function updateNormButton(){
 const N=window.EANormative,b=document.getElementById('norm');if(!N||!b)return;
 const p=N.profile||{};
 const short=p.short||p.label||'не выбрано';
 b.textContent='Норматив '+short;
 b.title='Сейчас для расчётов выбран: '+(p.label||short)+'. Нажмите, чтобы выбрать другую систему норм.';
}
function refreshAfterNormChange(){if(cur&&cur.v)delete cur.v.normProfile;updateNormButton();if(cur)render();else list()}
function goHome(){
 if(window.EAPueReader&&typeof window.EAPueReader.closeScreen==='function')window.EAPueReader.closeScreen();
 cur=null;favoritesOnly=false;searchSnapshot=null;lastQuery='';catalogFilters={section:'',subsection:'',tags:[]};
 const q=$('#q');if(q)q.value='';
 const fav=$('#favnav');if(fav)fav.textContent='★ Избранное';
 list();
 // On wide screens the panel is always visible next to the list, so removing
 // only the "open" class would leave the Journal or a calculator on screen and
 // the logo would look unresponsive. Clear the panel explicitly.
 const p=$('#panel');if(p)p.innerHTML='';
 $('#app').classList.remove('open');scrollTo(0,0);
}
function openNormSettings(){
 const N=window.EANormative;if(!N)return;
 let d=document.getElementById('normDialog');if(!d){d=document.createElement('dialog');d.id='normDialog';d.className='norm-dialog';document.body.appendChild(d)}
 const x=N.state,profiles=N.selectableProfiles||N.profiles;
 const profileDescriptions={
  iec:'Международные стандарты. Подходит как отправная точка для проектов, ориентированных на IEC.',
 pue:'Российский профиль: ПУЭ и применимые ГОСТ. Учитывайте действующие редакции и область применения каждого документа.'
 };
 const profileOptions=Object.entries(profiles).map(([k,v])=>`<option value="${k}"${x.profile===k?' selected':''}>${normEsc(v.label)}</option>`).join('');
 d.innerHTML=`<form method="dialog" id="normForm"><div class="norm-head"><div><h2>Настройки расчётов</h2><p>Выберите систему норм. Остальные технические параметры можно не заполнять.</p></div><button type="button" id="normClose" aria-label="Закрыть">✕</button></div>
 <section class="norm-simple"><label class="norm-main-label" for="normProfile">Какие нормы использовать?</label><select name="profile" id="normProfile" class="norm-profile-select">${profileOptions}</select><p id="normProfileDescription" class="norm-friendly-help">${normEsc(profileDescriptions[x.profile]||'Выберите подходящую систему норм.')}</p>
 <div class="norm-friendly-note"><b>Важно</b><span>Программа использует доступные данные. Если проверенной таблицы для выбранной нормы нет, она предупредит об этом — выбирать редакцию или искать документы вручную не требуется.</span></div>
 <div class="norm-simple-actions"><button type="button" class="p" id="normApply">Применить выбор</button><button type="button" id="normShowAdvanced">Дополнительные настройки</button></div></section>
 <details id="normAdvanced" class="norm-advanced"><summary>Для специалистов: источники и ручные параметры</summary><p class="norm-friendly-help">Эти поля необязательны. Если вы не знаете значение или источник, оставьте поле пустым.</p>
 <div class="norm-grid"><label>Режим данных<select name="mode"><option value="database"${x.mode==='database'?' selected':''}>Автоматически доступные данные</option><option value="manual"${x.mode==='manual'?' selected':''}>Только ручные данные</option><option value="mixed"${x.mode==='mixed'?' selected':''}>Смешанный режим</option></select></label>
 <label>Год или редакция документа<input name="revision" value="${normEsc(x.revision)}" placeholder="Необязательно"></label><label>Региональные требования<input name="region" value="${normEsc(x.region)}" placeholder="Штат, провинция, регион (если нужно)"></label>
 <label>Допустимое падение напряжения, %<input name="maxVoltageDrop" inputmode="decimal" value="${normEsc(x.maxVoltageDrop)}" placeholder="Оставьте пустым, если не задано"></label><label>Множитель срабатывания автомата, ×In<input name="tripMultiplier" inputmode="decimal" value="${normEsc(x.tripMultiplier)}" placeholder="По подтверждённой характеристике"></label>
 <label class="norm-wide">Таблица допустимого тока кабелей <span class="norm-hint">Для подготовленных пользователей. Одна строка: материал;сечение в мм²;допустимый ток в А. Значения должны соответствовать условиям прокладки.</span><textarea name="ampacityCsv" rows="4" placeholder="# материал;сечение;ток
Cu;2.5;введите подтверждённое значение
Al;16;введите подтверждённое значение">${normEsc(x.ampacityCsv)}</textarea></label>
 <label class="norm-wide">Дополнительные критерии <span class="norm-hint">Одна строка: ключ;значение;источник. Например, критерии THD, заполнения трубы, автономности или сопротивления изоляции.</span><textarea name="criteriaCsv" rows="3" placeholder="Ключ;значение;источник">${normEsc(x.criteriaCsv||'')}</textarea></label>
 <label class="norm-wide">Примечания к источнику и условиям применения<textarea name="notes" rows="2" placeholder="Например: тип кабеля, температура, число нагруженных жил, модель аппарата">${normEsc(x.notes)}</textarea></label></div>
 
 <div class="norm-actions"><button type="button" id="normReset">Очистить ручные данные</button><button type="button" id="normExport">Экспорт настроек</button><button type="button" id="normImport">Импорт настроек</button><input type="file" id="normImportFile" accept="application/json,.json" hidden><span></span><button type="button" id="normCancelAdvanced">Отмена</button><button type="button" class="p" id="normSave">Сохранить настройки</button></div></details></form>`;
 if(!d.open)d.showModal();
 const form=d.querySelector('#normForm'), advanced=d.querySelector('#normAdvanced');
 if(x.mode!=='database'||x.revision||x.region||x.ampacityCsv||x.maxVoltageDrop||x.tripMultiplier||x.criteriaCsv||x.notes)advanced.open=false;
 const readForm=()=>{const f=new FormData(form);return {mode:String(f.get('mode')||'database'),revision:String(f.get('revision')||'').trim(),region:String(f.get('region')||'').trim(),ampacityCsv:String(f.get('ampacityCsv')||''),maxVoltageDrop:String(f.get('maxVoltageDrop')||'').trim().replace(',','.'),tripMultiplier:String(f.get('tripMultiplier')||'').trim().replace(',','.'),criteriaCsv:String(f.get('criteriaCsv')||''),notes:String(f.get('notes')||'').trim()}};
 const loadProfile=id=>{const next=N.settingsFor(id);for(const k of ['mode','revision','region','ampacityCsv','maxVoltageDrop','tripMultiplier','criteriaCsv','notes']){const el=form.querySelector(`[name="${k}"]`);if(el)el.value=next[k]??''}d.querySelector('#normProfileDescription').textContent=profileDescriptions[id]||'Выбранный профиль нормативных требований.'};
 d.querySelector('#normProfile').onchange=e=>{const old=form.querySelector('[name="profile"]').dataset.active||x.profile;N.saveForProfile(old,readForm());form.querySelector('[name="profile"]').dataset.active=e.target.value;loadProfile(e.target.value)};
 form.querySelector('[name="profile"]').dataset.active=x.profile;
 d.querySelector('#normShowAdvanced').onclick=()=>{advanced.open=true;advanced.scrollIntoView({behavior:'smooth',block:'start'})};
 const applyProfile=()=>{const profile=form.querySelector('[name="profile"]').value;N.save({profile,...N.settingsFor(profile)});d.close();refreshAfterNormChange()};
 d.querySelector('#normApply').onclick=applyProfile;
 d.querySelector('#normClose').onclick=()=>d.close();d.querySelector('#normCancelAdvanced').onclick=()=>d.close();
 d.querySelector('#normExport').onclick=()=>{const blob=new Blob([JSON.stringify(N.exportData(),null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='electroassist-normative-profiles.json';a.click();URL.revokeObjectURL(url)};
 d.querySelector('#normImport').onclick=()=>d.querySelector('#normImportFile').click();
 d.querySelector('#normImportFile').onchange=async e=>{const file=e.target.files&&e.target.files[0];if(!file)return;try{const data=JSON.parse(await file.text()),result=N.importData(data);if(!result.ok){alert(result.error);return}if(result.warnings.length)alert('Настройки импортированы с предупреждениями:\n\n'+result.warnings.join('\n'));d.close();refreshAfterNormChange();alert('Настройки импортированы. Проверьте пользовательские данные, если они используются в расчётах.')}catch(err){alert('Не удалось прочитать JSON: '+err.message)}finally{e.target.value=''}};
 d.querySelector('#normReset').onclick=()=>{if(confirm('Очистить ручные таблицы, критерии и дополнительные параметры текущего профиля?')){for(const k of ['revision','region','ampacityCsv','maxVoltageDrop','tripMultiplier','criteriaCsv','notes']){const el=form.querySelector(`[name="${k}"]`);if(el)el.value=''}form.querySelector('[name="mode"]').value='database'}};
 d.querySelector('#normSave').onclick=()=>{const profile=form.querySelector('[name="profile"]').value,payload={profile,...readForm()};const check=N.validate(payload);if(!check.valid){alert('Проверьте введённые значения:\n\n'+check.errors.join('\n'));return}if(check.warnings.length&&!confirm('Есть предупреждения по полноте данных:\n\n'+check.warnings.join('\n')+'\n\nСохранить настройки?'))return;N.save(payload);d.close();refreshAfterNormChange()};
}
if(window.EANormative)window.EANormative.openSettings=openNormSettings;

function subgroup(t){
 const S=window.EACatalogStructure;
 const name=S&&S.subsectionOf(t.id);
 if(name)return name;
 return t.s==='faults'?'Поиск неисправностей':'Прочее';}
function catalogTagSummary(id){
 const G=window.EAToolTags;if(!G)return'';
 const labels=G.labelsFor(id);
 return labels.slice(0,3).join(' · ')+(labels.length>3?` +${labels.length-3}`:'');
}
function catalogFilterActive(){return !!(catalogFilters.section||catalogFilters.subsection||catalogFilters.tags.length)}
function catalogFilterBar(){
 const S=window.EACatalogStructure,G=window.EAToolTags;if(!S||!G)return'';
 const active=catalogFilterActive();
 const sectionOptions=S.SECTIONS.map(section=>`<option value="${section.key}"${section.key===catalogFilters.section?' selected':''}>${normEsc(section.title)}</option>`).join('');
 const subsectionOptions=(catalogFilters.section?S.subsectionsFor(catalogFilters.section):[]).map(sub=>`<option value="${normEsc(sub.name)}"${sub.name===catalogFilters.subsection?' selected':''}>${normEsc(sub.name)}</option>`).join('');
 const tagButtons=G.TAGS.map(tag=>`<button type="button" class="tag-chip${catalogFilters.tags.includes(tag.id)?' on':''}" data-filter-tag="${tag.id}" aria-pressed="${catalogFilters.tags.includes(tag.id)}" title="${normEsc(tag.label)}">${normEsc(tag.label)}</button>`).join('');
 const summary=active?`Фильтры: ${catalogFilters.tags.length?catalogFilters.tags.length+' тег(ов)':''}${catalogFilters.tags.length&&(catalogFilters.section||catalogFilters.subsection)?' · ':''}${catalogFilters.section?(S.sectionTitle(catalogFilters.section)||catalogFilters.section):''}${catalogFilters.subsection?' / '+catalogFilters.subsection:''}`:'Фильтры: раздел, подраздел, теги';
 return `<details class="catalog-filters"${active?' open':''}><summary>${normEsc(summary)}<span>${active?'Активны':'32 тега'}</span></summary><div class="filter-row"><label>Раздел<select data-filter="section"><option value="">Все разделы</option>${sectionOptions}</select></label><label>Подраздел<select data-filter="subsection"${catalogFilters.section?'':' disabled'}><option value="">Все подразделы</option>${subsectionOptions}</select></label><button type="button" class="filter-reset" data-filter-reset${active?'':' disabled'}>Сбросить</button></div><div class="tag-filter"><span>Теги</span><div class="tag-chips">${tagButtons}</div></div></details>`;
}
function toolTagsBlock(t){
 const G=window.EAToolTags;if(!G)return'';
 const labels=G.labelsFor(t.id);if(!labels.length)return'';
 return `<div class="tool-tags"><span>Теги:</span>${labels.map(label=>`<span class="tag-chip static">${normEsc(label)}</span>`).join('')}</div>`;
}
function list(){
 const raw=$('#q').value.trim().toLowerCase(),q=favoritesOnly?'':raw,L=$('#list');
 if(!lastQuery&&raw){searchSnapshot={...accordionState};L.querySelectorAll('details[data-ak]').forEach(d=>{searchSnapshot[d.dataset.ak]=d.open})}
 if(lastQuery&&!raw&&searchSnapshot){accordionState={...searchSnapshot};searchSnapshot=null}
 lastQuery=raw;let h=catalogFilterBar();
 const m=q.match(/(\d+(?:[.,]\d+)?)\s*(?:квт|kw)\D*?(\d{2,3})\s*(?:в|v)?/i);
 if(m&&!favoritesOnly){const t=T[0],U=N(m[2]),v=vals(t,{P:N(m[1]),U,ph:U>=380?3:1}),r=t.fn(v);h+=`<div class="quick"><b>Быстрый ответ:</b> ${r.map(x=>x[0]+' '+fm(x[1])+' '+x[2]).join(' · ')}<br><button class="p" data-o="quick" data-P="${m[1]}" data-U="${U}">Открыть расчёт</button></div>`}
 const match=t=>{const S=window.EACatalogSearch;return S?S.matches(t,q,catalogFilters):(!q||(t.n+' '+t.y+' '+SEC[t.s][0]+' '+subgroup(t)).toLowerCase().includes(q))};
 const card=t=>{const tags=catalogTagSummary(t.id);return `<button class="card ${cur&&cur.id===t.id?'on':''}" style="--c:${SEC[t.s][1]}" data-o="${t.id}"><span>${favs.includes(t.id)?'★ ':''}${t.n}<small>${subgroup(t)}${tags?' · '+tags:''}</small></span></button>`};
 if(favoritesOnly){const fv=T.filter(t=>favs.includes(t.id));h+=`<details class="category" data-ak="fav" open><summary>★ Избранное <span>${fv.length}</span></summary>${fv.map(card).join('')||'<p class="th" style="padding:12px">Пока пусто. Откройте расчёт и нажмите ☆, чтобы добавить его сюда.</p>'}</details>`;L.innerHTML=h;return}
 const fv=T.filter(t=>favs.includes(t.id)&&match(t));if(fv.length&&!q)h+='<details class="category" data-ak="fav" open><summary>★ Избранное <span>'+fv.length+'</span></summary>'+fv.map(card).join('')+'</details>';
 const renderToolGroups=(ts,s)=>{const groups={};for(const t of ts){const g=subgroup(t);(groups[g]||(groups[g]=[])).push(t)}let out='';const order=window.EACatalogStructure?window.EACatalogStructure.subsectionNames(s):[];const rank=g=>{const i=order.indexOf(g);return i<0?1e9:i};const gnames=Object.keys(groups).sort((a,b)=>rank(a)-rank(b));for(const g of gnames){const cards=groups[g].map(card).join('');if(gnames.length===1){out+=cards}else{out+=`<details class="subcategory" data-ak="sub:${s}:${g.replace(/&/g,'&amp;').replace(/"/g,'&quot;')}"><summary>${g}<span>${groups[g].length}</span></summary>${cards}</details>`}}return out};
 const sectionKeys=window.EACatalogStructure?window.EACatalogStructure.SECTIONS.map(x=>x.key):Object.keys(SEC);for(const s of sectionKeys){if(SEC[s][2]||s==='faults')continue;const own=T.filter(t=>t.s===s&&match(t)).sort((a,b)=>(a.w||50)-(b.w||50)||a.n.localeCompare(b.n,'ru'));const children=Object.keys(SEC).filter(k=>SEC[k][2]===s).map(k=>({key:k,tools:T.filter(t=>t.s===k&&match(t)).sort((a,b)=>(a.w||50)-(b.w||50)||a.n.localeCompare(b.n,'ru'))})).filter(x=>x.tools.length);const count=own.length+children.reduce((n,x)=>n+x.tools.length,0);if(!count)continue;const open=q?' open':'';h+=`<details class="category" data-ak="cat:${s}"${open} style="--c:${SEC[s][1]}"><summary>${SEC[s][0]} <span>${count}</span></summary>${renderToolGroups(own,s)}`;for(const child of children){h+=`<details class="subcategory" data-ak="subcat:${child.key}"${open}><summary>${SEC[child.key][0]}<span>${child.tools.length}</span></summary>${renderToolGroups(child.tools,child.key)}</details>`}h+='</details>'}
 const refs=!catalogFilterActive()&&typeof refList==='function'?refList(q):'';
 const faultTools=catalogFilterActive()?[]:T.filter(t=>t.s==='faults'&&match(t)).sort((a,b)=>(a.w||50)-(b.w||50)||a.n.localeCompare(b.n,'ru'));
 let faultSection='';
 if(faultTools.length){const open=q?' open':'';faultSection=`<details class="category" data-ak="cat:faults"${open} style="--c:${SEC.faults[1]}"><summary>${SEC.faults[0]} <span>${faultTools.length}</span></summary>${renderToolGroups(faultTools,'faults')}</details>`}
 const refCount=typeof window.refCount==='function'?window.refCount(q):(window.REF||[]).filter(r=>!q||(r.t+' '+r.y).toLowerCase().includes(q)).length;
 if(refs||faultSection)h+=`<details class="category references" data-ak="refs"${q?' open':''}><summary>Справочники <span>${refCount+faultTools.length}</span></summary>${refs.replace('<div class="sec">Справочник</div>','')}${faultSection}</details>`;
 L.innerHTML=h||'<p class="th">Ничего не найдено.</p><p><button id="ms">Сообщить, что тема нужна</button></p>';
 L.querySelectorAll('details[data-ak]').forEach(d=>{if(!raw&&Object.prototype.hasOwnProperty.call(accordionState,d.dataset.ak))d.open=accordionState[d.dataset.ak]});
}

const LAZY_LOADING={};
function ensureLazyData(spec,done){
 if(!spec||!spec.script||typeof document==='undefined'||typeof require==='function'){done(true);return}
 if(spec.global&&window[spec.global]){done(true);return}
 if(LAZY_LOADING[spec.script]){LAZY_LOADING[spec.script].push(done);return}
 LAZY_LOADING[spec.script]=[done];
 const script=document.createElement('script');script.src=spec.script;script.async=true;
 const finish=ok=>{const list=LAZY_LOADING[spec.script]||[];delete LAZY_LOADING[spec.script];list.forEach(fn=>{try{fn(ok)}catch(error){console.error(error)}})};
 script.onload=()=>finish(true);script.onerror=()=>finish(false);
 (document.head||document.body||document.documentElement).appendChild(script);
}
function openTool(id,pre){
 const A=window.EAToolAliases,tool=(A&&A.resolve(id,T))||T.find(t=>t.id===id);if(!tool)return;
 const spec=tool.lazyData;
 if(spec&&spec.script&&typeof document!=='undefined'&&typeof require!=='function'&&!(spec.global&&window[spec.global])){
  cur=tool;cur.v=vals(cur,pre);
  const P=document.querySelector('#panel');
  if(P){P.innerHTML=`<div class="tool-head"><button class="back" id="bk">←</button><h2 style="margin:0;font-size:18px;flex:1 1 150px;min-width:0;overflow-wrap:anywhere">${normEsc(tool.n)}</h2></div><p class="th" id="lazyDataState">Загрузка базы данных…</p>`;const back=P.querySelector('#bk');if(back)back.addEventListener('click',()=>{cur=null;document.querySelector('#app').classList.remove('open');list()});}
  const app=document.querySelector('#app');if(app)app.classList.add('open');list();scrollTo(0,0);
  ensureLazyData(spec,ok=>{if(cur!==tool)return;if(!ok){const host=document.querySelector('#panel');if(host)host.innerHTML='<div class="row bad"><span>Не удалось загрузить данные</span><b>Проверьте файл '+normEsc(spec.script)+'</b></div>';return;}render();});
  return;
 }
 cur=tool;cur.v=vals(cur,pre);render();$('#app').classList.add('open');list();scrollTo(0,0)
}
/* Справочник обмотчика открывает калькуляторы из таблицы каталога: обработчик
 * клика по карточке остаётся внутренним, наружу отдаётся только открытие. */
window.openTool=openTool;
function selH(k,op,val){let h='',g=null;for(const[a,b,gr]of op){const G=gr||null;if(G!==g){if(g)h+='</optgroup>';if(G)h+=`<optgroup label="${G}">`;g=G}h+=`<option value="${a}"${a==val?' selected':''}>${b}</option>`}if(g)h+='</optgroup>';return`<select data-k="${k}">${h}</select>`}
function hp(t,k,l,u){const H=(window.HELP||{})[t.id]||{},K=window.KEYHELP||{};return H[k]||K[k]||('Вводится'+(u?' в '+u:'')+'; источник: паспорт, шильдик или замер')}
// Общий реестр единиц для числовых полей. Коэффициент и смещение переводят выбранную
// единицу в ту единицу, в которой исторически работает формула калькулятора.
const UNIT_GROUPS={
 'м':[['м',1],['мм',.001],['см',.01],['км',1000],['мкм',1e-6],['дюйм',.0254],['фут',.3048],['ярд',.9144],['миля',1609.344]],
 'мм':[['мм',1],['см',10],['м',1000],['дюйм',25.4],['фут',304.8]],
 'мм²':[['мм²',1],['см²',100],['м²',1e6],['дюйм²',645.16],['фут²',92903.04]],
 'м²':[['м²',1],['см²',1e-4],['мм²',1e-6],['фут²',.09290304],['дюйм²',.00064516],['акр',4046.8564224]],
 'Ом':[['Ом',1],['мОм',.001],['мкОм',1e-6],['кОм',1000],['МОм',1e6]],
 'Ω':[['Ω',1],['Ом',1],['мОм',.001],['кОм',1000],['МОм',1e6]],
 'Ом/км':[['Ом/км',1],['мОм/м',1],['Ом/м',1000]],
 'Ом/м':[['Ом/м',1],['Ом/км',.001],['мОм/м',.001]],
 'Ом·мм²/м':[['Ом·мм²/м',1],['мкОм·м',1]],
 'А':[['А',1],['мА',.001],['мкА',1e-6],['кА',1000]],
 'А·ч':[['А·ч',1],['мА·ч',.001],['кА·ч',1000]],
 'А·√с/мм²':[['А·√с/мм²',1]], 'А²·с':[['А²·с',1],['кА²·с',1e6]],
 'Вт·ч':[['Вт·ч',1],['кВт·ч',1000],['МВт·ч',1e6],['Дж',1/3600]],
 'мА':[['мА',1],['А',1000],['мкА',.001]],
 'В':[['В',1],['мВ',.001],['мкВ',1e-6],['кВ',1000]],
 'кВ':[['кВ',1],['В',.001],['мВ',1e-6]],
 'Вт':[['Вт',1],['мВт',.001],['кВт',1000],['МВт',1e6],['л.с. (метрическая)',735.49875],['hp (mechanical)',745.69987158]],
 'кВт':[['кВт',1],['Вт',.001],['МВт',1000],['л.с. (метрическая)',.73549875],['hp (mechanical)',.74569987158]],
 'ВА':[['ВА',1],['кВА',1000],['МВА',1e6]], 'кВА':[['кВА',1],['ВА',.001],['МВА',1000]],
 'Гц':[['Гц',1],['мГц',.001],['кГц',1000],['МГц',1e6],['ГГц',1e9]],
 'мГц':[['мГц',1],['Гц',1000],['кГц',1e6]],
 'с':[['с',1],['мс',.001],['мкс',1e-6],['мин',60],['ч',3600],['сут',86400]],
 'мс':[['мс',1],['с',1000],['мкс',1000]],
 'мин':[['мин',1],['с',1/60],['ч',60],['сут',1440]],
 '°C':[['°C',1,0],['°F',5/9,-32*5/9],['K',1,-273.15]],
 'л':[['л',1],['мл',.001],['м³',1000],['см³',.001],['US gal',3.785411784],['UK gal',4.54609],['ft³',28.316846592],['in³',.016387064]],
 'м³':[['м³',1],['л',.001],['US gal',.003785411784],['UK gal',.00454609],['ft³',.028316846592],['in³',.000016387064]],
 'кг':[['кг',1],['г',.001],['мг',1e-6],['т',1000],['lb',.45359237],['oz',.028349523125]],
 'Н·м':[['Н·м',1],['Н·см',.01],['кгс·м',9.80665],['lbf·ft',1.3558179483],['lbf·in',.112984829]],
 'Па':[['Па',1],['кПа',1000],['МПа',1e6],['бар',1e5],['psi',6894.757293168]],
 'Па·с':[['Па·с',1],['мПа·с',.001],['мкПа·с',1e-6]],
 '1/с':[['1/с',1],['1/мин',1/60]], '1/°C':[['1/°C',1]], 'ед./°C':[['ед./°C',1]], 'ед.·с':[['ед.·с',1]],
 'вит':[['вит',1]], 'пазов':[['пазов',1]],
 'пФ':[['пФ',1],['нФ',1000],['мкФ',1e6]],
 'Гн':[['Гн',1],['мГн',.001],['мкГн',1e-6]],
 'В RMS':[['В RMS',1],['мВ RMS',.001],['кВ RMS',1000]],
 'А RMS':[['А RMS',1],['мА RMS',.001],['кА RMS',1000]],
 'бар':[['бар',1],['Па',1e-5],['кПа',.01],['МПа',10],['psi',.06894757293168]],
 'м/с':[['м/с',1],['км/ч',1/3.6],['миля/ч',.44704],['узел',.514444],['фут/с',.3048]],
 'Вт/м²':[['Вт/м²',1]],
 'м³/с':[['м³/с',1],['л/с',.001],['м³/ч',1/3600],['л/мин',1/60000]],
 'кДж/(кг·К)':[['кДж/(кг·К)',1],['Дж/(кг·К)',.001]],
 'об/мин/с':[['об/мин/с',1],['об/с²',60]],
 'л/мин':[['л/мин',1],['л/с',60],['м³/ч',60/1000],['US gal/min',3.785411784]],
 'нФ':[['нФ',1],['пФ',.001],['мкФ',1000]], 'мкФ':[['мкФ',1],['нФ',.001],['пФ',1e-6]],
 'мкГн':[['мкГн',1],['мГн',1000],['Гн',1e6]], 'мГн':[['мГн',1],['мкГн',.001],['Гн',1000]],
 'дБ':[['дБ',1]], 'dBm':[['dBm',1]], // логарифмический уровень; линейное преобразование единиц не применяется
 '%':[['%',1]], 'об/мин':[['об/мин',1],['об/с',1/60]], 'пуск/ч':[['пуск/ч',1]],
 'мм рт. ст.':[['мм рт. ст.',1],['Па',.00750061683],['кПа',7.50061683],['psi',.0193368]],
 'кПа':[['кПа',1],['Па',.001],['МПа',1000],['бар',100]],
 'мН·м':[['мН·м',1],['Н·м',1000]],
 'нФ/м':[['нФ/м',1],['пФ/м',.001],['мкФ/км',1]],
 'пФ/м':[['пФ/м',1],['нФ/м',1000],['мкФ/км',1000]],
 'мкГн/м':[['мкГн/м',1],['мГн/км',1]],
 'мкм':[['мкм',1],['мм',1000],['м',1e6]],
 'мкм/м':[['мкм/м',1],['µin/in',1.0]],
 'мА/мА':[['мА/мА',1]], 'мВ':[['мВ',1],['В',1000],['мкВ',.001]],
 '%':[['%',1],['‰',.1],['ppm',1e-4]], 'мкОм':[['мкОм',1],['мОм',1000],['Ом',1e6]],
 'нФ':[['нФ',1],['пФ',.001],['мкФ',1000]],
 'К':[['К',1,0],['°C',1,273.15],['°F',5/9,255.3722222222]],
 'K':[['K',1,0],['°C',1,273.15],['°F',5/9,255.3722222222]],
 'кОм':[['кОм',1],['Ом',.001],['МОм',1000]],
 'МОм':[['МОм',1],['кОм',.001],['Ом',1e-6]],
 'мкВ':[['мкВ',1],['мВ',1000],['В',1e6]],
 'кГц':[['кГц',1],['Гц',.001],['МГц',1000]],
 'МГц':[['МГц',1],['кГц',.001],['Гц',1e-6]],
 'Ом·м':[['Ом·м',1],['мкОм·м',1e-6],['Ом·мм²/м',1e-6]],
 'кг/м³':[['кг/м³',1],['г/см³',1000],['lb/ft³',16.01846337]],
 'кг·м²':[['кг·м²',1],['lb·ft²',.0421401101]],
 'м³/ч':[['м³/ч',1],['л/мин',.06],['л/с',3.6],['US gal/min',.003785411784*60]],
 'дБ/100 м':[['дБ/100 м',1],['дБ/км',.1]],
 'имп/с':[['имп/с',1],['имп/мин',1/60],['Гц',1]],
 'имп/кВт·ч':[['имп/кВт·ч',1],['имп/МВт·ч',.001]],
 'руб/кВт·ч':[['руб/кВт·ч',1],['руб/МВт·ч',.001]],
 'мес':[['мес',1],['год',12],['сут',1/30.4375]],
 '1/°C':[['1/°C',1],['1/K',1],['ppm/K',1e-6]],
 '°':[['°',1],['рад',180/Math.PI],['град',.9]],
 '×Iном':[['×Iном',1],['%',.01]],
 'Ом·мм²/м':[['Ом·мм²/м',1],['мкОм·м',1]],
 'ед.':[['ед.',1]], 'имп/с':[['имп/с',1],['Гц',1]],
 'мГн':[['мГн',1],['мкГн',.001],['Гн',1000]],
 'см':[['см',1],['мм',.1],['м',100]],
 'ч':[['ч',1],['мин',1/60],['с',1/3600],['сут',24]],
 'МВА':[['МВА',1],['кВА',.001],['ВА',1e-6]], 'кА':[['кА',1],['А',.001],['мА',1e-6]],
 'шт':[['шт',1]], 'К/Вт':[['К/Вт',1]], 'Дж/(кг·К)':[['Дж/(кг·К)',1]],
 'квар':[['квар',1],['вар',.001],['Мвар',1000]], 'Мбит/с':[['Мбит/с',1],['кбит/с',.001],['Гбит/с',1000]],
 'МБ/с':[['МБ/с',1],['кБ/с',.001],['ГБ/с',1000]], 'ТБ':[['ТБ',1],['ГБ',.001],['ПБ',1000]],
 'сут':[['сут',1],['ч',1/24],['мин',1/1440]], 'А/мм²':[['А/мм²',1]], 'мм':[['мм',1],['см',10],['м',1000],['дюйм',25.4],['фут',304.8]],
 'мм²':[['мм²',1],['см²',100],['м²',1e6],['дюйм²',645.16],['фут²',92903.04]], 'кг':[['кг',1],['г',.001],['т',1000]],
 'А·√с/мм²':[['А·√с/мм²',1]], 'А²·с':[['А²·с',1],['кА²·с',1e6]], 'кН':[['кН',1],['Н',.001]], 'кВт·ч':[['кВт·ч',1],['Вт·ч',.001],['МВт·ч',1000]],
 'Гс':[['Гс',1],['Тл',1e4]], 'Тл':[['Тл',1],['Гс',1e-4]], 'см²':[['см²',1],['мм²',.01],['м²',10000]],
 'дБ/км':[['дБ/км',1],['дБ/100 м',10]],
 'км':[['км',1],['м',.001],['мм',1e-6]],
 'дБм':[['дБм',1]], 'мВт':[['мВт',1],['Вт',1000],['кВт',1e6]],
 'нм':[['нм',1],['мкм',1000],['мм',1e6],['м',1e9]],
 'пм':[['пм',1],['нм',1000],['мкм',1e6],['мм',1e9]],
 '°С':[['°С',1,0],['°F',5/9,-32*5/9],['K',1,-273.15]],
 'пм/°С':[['пм/°С',1],['пм/K',1]],
 'мε':[['мε',1],['мкм/м',1],['µin/in',1]],
 'пм/мε':[['пм/мε',1],['пм/µin/in',1]],
 'µε':[['µε',1],['мε',1000],['мкм/м',1],['µin/in',1]],
 'пм/µε':[['пм/µε',1],['нм/µε',.001],['пм/мε',1000],['пм/µin/in',1]],
 'мкФ/км':[['мкФ/км',1],['нФ/м',1],['пФ/м',.001]],
 'мГн/км':[['мГн/км',1],['мкГн/м',1]],
};
function unitFactor(u,sel){const a=(UNIT_GROUPS[u]||[[u,1]]).find(x=>x[0]===sel)||[u,1];return a}
/* Декларативная видимость полей (п. 4.1 и 4.3 ТЗ): инструмент объявляет в
 * `show` условие для каждого поля, и поле показывается только при его
 * выполнении. Условия: {field:'ключ',equals:'значение'} — значение другого
 * поля; {notEquals:'значение'}; {field:'ключ',in:['значение','…']} — один из
 * перечисленных режимов; {profile:['iec','pue']} — нормативный профиль;
 * {always:false} — поле скрыто всегда. */
function fieldVisible(t,k){
  /* Дополнительные поля скрыты, пока пользователь не раскрыл блок
   * «Расширенные»: значения при этом сохраняются в состоянии расчёта. */
  if(Array.isArray(t.adv)&&t.adv.includes(k)&&!t.advOpen)return false;
  /* В режиме «по таблице линий» токи фаз берутся из неё, поэтому ручные
   * поля I1–I3 и cosφ не должны участвовать в вводе. */
  if(t.id==='phasebalance'&&String(t.v&&t.v.src||'manual')==='lines'&&['I1','I2','I3','cos1','cos2','cos3'].includes(k))return false;
  const spec=t.show&&t.show[k];
  if(!spec)return true;
  /* Несколько условий: поле показывается, только если выполнены все. */
  if(Array.isArray(spec))return spec.every(item=>fieldSpecVisible(t,item));
  return fieldSpecVisible(t,spec);
}
/* Проверка одного условия видимости поля. */
function fieldSpecVisible(t,spec){
  if(!spec)return true;
  if(spec.always===false)return false;
  if(spec.field!==undefined){
    /* The value is taken from the live control: the tool state is filled at
     * calculation time, but the field set has to follow the choice at once. */
    const control=document.querySelector('#panel [data-k="'+spec.field+'"]');
    /* Нормативного селектора в панели больше нет: профиль берётся из
     * сохранённого значения расчёта или из общего выбора в «Нормах». */
    let fallback=t.v[spec.field]??'';
    if(spec.field==='normProfile'){
     const own=String(t.v&&t.v.normProfile||'');
     const globalProfile=String((window.EANormative&&window.EANormative.state&&window.EANormative.state.profile)||'');
     fallback=own||globalProfile;
    }
    const actual=String(control?control.value:fallback);
    /* The mode was not chosen explicitly: nothing is hidden, because the
     * calculation then uses the default of the instrument. */
    if(actual==='')return true;
    if(spec.equals!==undefined&&actual!==String(spec.equals))return false;
    if(spec.notEquals!==undefined&&actual===String(spec.notEquals))return false;
    if(spec.in!==undefined&&!spec.in.map(String).includes(actual))return false;
  }
  if(spec.profile!==undefined){
    /* The field rule follows the profile of this calculation, including a
     * per-calculation override; the global profile is only the fallback. */
    const TP=window.EANormativeToolProfiles;
    const profile=TP&&typeof TP.selectedProfile==='function'?TP.selectedProfile(t,t.v||{}):((window.EANormative&&window.EANormative.state&&window.EANormative.state.profile)||'');
    if(!spec.profile.includes(profile))return false;
  }
  return true;
}
/* Пересчитать видимость полей после смены режима или профиля: набор полей
 * зависит от выбранного режима (п. 4.3 ТЗ). */
function refreshFieldVisibility(){
  if(!cur||!cur.show)return;
  const labels=document.querySelectorAll('#panel .fields label');
  for(const label of labels){
    const input=label.querySelector('[data-k]');
    if(!input)continue;
    label.style.display=fieldVisible(cur,input.dataset.k)?'':'none';
  }
}
function unitSelect(k,u,val){const opts=UNIT_GROUPS[u];if(!opts||opts.length<2)return '';return `<select class="unit-select" data-unit-k="${k}" aria-label="Единица измерения">${opts.map(a=>`<option value="${a[0]}"${a[0]===(val||u)?' selected':''}>${a[0]}</option>`).join('')}</select>`}
const BAND_COLORS=['#111111','#7b3f20','#d62828','#ef7d00','#f2c94c','#238636','#1769aa','#7545a5','#8a8a8a','#f4f4f4'];
function bandColor(n){return BAND_COLORS[Math.max(0,Math.min(9,Number(n)||0))]}
function componentVisual(t){
 if(typeof t.visual==='function'){const html=t.visual(t.v);if(html)return `<div class="component-visual">${html}</div>`;}
 if(t.id==='color'){
  const v=t.v,bands=Number(v.bands)===5?5:4,positions=bands===5?[145,195,245,295,405]:[165,235,305,405],colors=[bandColor(v.a),bandColor(v.b),...(bands===5?[bandColor(v.c)]:[]),({1:'#111111',10:'#7b3f20',100:'#d62828',1000:'#ef7d00',10000:'#f2c94c',100000:'#238636',1000000:'#1769aa',10000000:'#7545a5',100000000:'#8a8a8a',.1:'#d4af37',.01:'#c0c0c0'})[v.m]||'#d4af37',({.5:'#238636',1:'#7b3f20',2:'#d62828',5:'#d4af37',10:'#c0c0c0'})[v.tol]||'#d4af37'];
  const labels=bands===5?['1-я цифра','2-я цифра','3-я цифра','множитель','допуск']:['1-я цифра','2-я цифра','множитель','допуск'];
  return `<div class="component-visual"><h3>Маркировка резистора</h3><svg viewBox="0 0 560 180" role="img" aria-label="Динамическая цветовая маркировка ${bands}-полосного резистора"><path d="M18 88H112 M448 88H542" stroke="currentColor" stroke-width="5"/><rect x="108" y="52" width="344" height="72" rx="34" fill="#ead8b7" stroke="#9c8054" stroke-width="2"/>${positions.map((x,i)=>`<rect x="${x}" y="53" width="18" height="70" fill="${colors[i]||'#d4af37'}" stroke="#000" stroke-opacity=".18"/>`).join('')}<text x="280" y="24" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">${fm((bands===5?100*v.a+10*v.b+v.c:10*v.a+v.b)*Number(v.m),4)} Ω · ${bands} полос</text>${positions.map((x,i)=>`<text x="${x+9}" y="148" text-anchor="middle" font-size="10" fill="currentColor">${labels[i]||''}</text>`).join('')}</svg></div>`;
 }
 if(t.id==='indcol'){
  const v=t.v,positions=[165,235,305,405],mult=({1:'#111111',10:'#7b3f20',100:'#d62828',1000:'#ef7d00',10000:'#f2c94c',100000:'#238636',1000000:'#1769aa',10000000:'#7545a5',100000000:'#8a8a8a',.1:'#d4af37',.01:'#c0c0c0'})[v.m]||'#d4af37',tol=({5:'#d4af37',10:'#c0c0c0',20:'#ead8b7'})[v.tol]||'#c0c0c0';
  return `<div class="component-visual"><h3>Маркировка индуктивности</h3><svg viewBox="0 0 560 180" role="img" aria-label="Динамическая цветовая маркировка индуктивности"><path d="M18 88H112 M448 88H542" stroke="currentColor" stroke-width="5"/><rect x="108" y="52" width="344" height="72" rx="24" fill="#d9dce2" stroke="#747b86" stroke-width="2"/>${[bandColor(v.a),bandColor(v.b),mult,tol].map((c,i)=>`<rect x="${positions[i]}" y="53" width="18" height="70" fill="${c}" stroke="#000" stroke-opacity=".18"/>`).join('')}<text x="280" y="24" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">${fm((10*v.a+v.b)*Number(v.m),4)} µH</text><text x="174" y="148" text-anchor="middle" font-size="10" fill="currentColor">1-я цифра</text><text x="244" y="148" text-anchor="middle" font-size="10" fill="currentColor">2-я цифра</text><text x="314" y="148" text-anchor="middle" font-size="10" fill="currentColor">множитель</text><text x="414" y="148" text-anchor="middle" font-size="10" fill="currentColor">допуск</text></svg></div>`;
 }
 if(t.id==='conductor_area_geometry'){
  const form=String(t.v.form||'circle'),num=(x,d=1)=>{const n=Number(x);return Number.isFinite(n)&&n>0?n:d},label=(name,x)=>`${name} = ${fm(x,2)} мм`;
  const dimH=(x1,x2,y,text)=>`<path d="M${x1} ${y}H${x2}" stroke="currentColor" stroke-width="1" fill="none"/><path d="M${x1} ${y}l7 -4M${x1} ${y}l7 4M${x2} ${y}l-7 -4M${x2} ${y}l-7 4" stroke="currentColor" stroke-width="1" fill="none"/><text x="${(x1+x2)/2}" y="${y-7}" text-anchor="middle" font-size="12" fill="currentColor">${text}</text>`;
  const dimV=(x,y1,y2,text)=>`<path d="M${x} ${y1}V${y2}" stroke="currentColor" stroke-width="1" fill="none"/><path d="M${x} ${y1}l-4 7M${x} ${y1}l4 7M${x} ${y2}l-4 -7M${x} ${y2}l4 -7" stroke="currentColor" stroke-width="1" fill="none"/><text x="${x-8}" y="${(y1+y2)/2}" text-anchor="middle" font-size="12" fill="currentColor" transform="rotate(-90 ${x-8} ${(y1+y2)/2})">${text}</text>`;
  let shape='',caption='';
  if(form==='circle'){const d=num(t.v.d);caption='круг';shape=`<circle cx="280" cy="130" r="80" fill="none" stroke="currentColor" stroke-width="2"/>${dimH(200,360,130,label('d',d))}`;}
  else if(form==='ring'){const D=num(t.v.D),di=num(t.v.di),r=85,ri=Math.max(12,Math.min(78,r*Math.min(di,D)/Math.max(di,D)));caption='кольцо (полый проводник)';shape=`<circle cx="280" cy="140" r="${r}" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="280" cy="140" r="${ri}" fill="none" stroke="currentColor" stroke-width="2"/>${dimH(195,365,42,label('D',D))}${dimH(240,320,140,label('d',di))}`;}
  else if(form==='rectangle'){const w=num(t.v.w),h=num(t.v.h),k=Math.min(320/w,130/h),rw=Math.max(30,w*k),rh=Math.max(18,h*k),x=280-rw/2,y=130-rh/2;caption='прямоугольник';shape=`<rect x="${x}" y="${y}" width="${rw}" height="${rh}" fill="none" stroke="currentColor" stroke-width="2"/>${dimH(x,x+rw,y+rh+18,label('w',w))}${dimV(x-20,y,y+rh,label('h',h))}`;}
  else if(form==='triangle'){const b=num(t.v.b),h=num(t.v.h),k=Math.min(320/b,140/h),bb=Math.max(60,b*k),hh=Math.max(30,h*k),x0=280-bb/2,x1=280+bb/2,y0=150,y1=y0-hh;caption='треугольник по основанию и высоте';shape=`<path d="M${x0} ${y0}H${x1}L280 ${y1}Z" fill="none" stroke="currentColor" stroke-width="2"/>${dimH(x0,x1,y0+18,label('b',b))}${dimV(280,y1,y0,label('h',h))}`;}
  else if(form==='trapezoid'){const a=num(t.v.a),b=num(t.v.b),h=num(t.v.h),k=Math.min(300/Math.max(a,b),130/h),top=Math.max(40,a*k),bot=Math.max(60,b*k),hh=Math.max(30,h*k),y0=150,y1=y0-hh;caption='трапеция';shape=`<path d="M${280-bot/2} ${y0}H${280+bot/2}L${280+top/2} ${y1}H${280-top/2}Z" fill="none" stroke="currentColor" stroke-width="2"/>${dimH(280-top/2,280+top/2,y1-14,label('a',a))}${dimH(280-bot/2,280+bot/2,y0+18,label('b',b))}${dimV(280,y1,y0,label('h',h))}`;}
  else if(form==='triangle3'){const a=num(t.v.s1),b=num(t.v.s2),c=num(t.v.s3);let ax=0,ay=0,bx=c,by=0,cx=(a*a+c*c-b*b)/(2*c),cy=Math.sqrt(Math.max(0,a*a-cx*cx));if(!(c>0)||!Number.isFinite(cy)||cy<=0){cx=c/2;cy=Math.sqrt(Math.max(0,a*a-cx*cx))||Math.max(a,b,c);}const minX=Math.min(ax,bx,cx),maxX=Math.max(ax,bx,cx),minY=Math.min(ay,by,cy),maxY=Math.max(ay,by,cy),k=Math.min(330/((maxX-minX)||1),150/((maxY-minY)||1)),X=x=>280+(x-(minX+maxX)/2)*k,Y=y=>135-(y-(minY+maxY)/2)*k;caption='произвольный треугольник по трём сторонам';shape=`<path d="M${X(ax)} ${Y(ay)}L${X(bx)} ${Y(by)}L${X(cx)} ${Y(cy)}Z" fill="none" stroke="currentColor" stroke-width="2"/>`+
   `<text x="${(X(ax)+X(bx))/2}" y="${Y(0)+16}" text-anchor="middle" font-size="12" fill="currentColor">${label('s3',c)}</text>`+
   `<text x="${(X(ax)+X(cx))/2-42}" y="${(Y(ay)+Y(cy))/2+4}" text-anchor="middle" font-size="12" fill="currentColor">${label('s2',b)}</text>`+
   `<text x="${(X(bx)+X(cx))/2+42}" y="${(Y(by)+Y(cy))/2+4}" text-anchor="middle" font-size="12" fill="currentColor">${label('s1',a)}</text>`;}
  return `<div class="component-visual"><h3>Схема сечения: ${caption}</h3><svg viewBox="0 0 560 280" role="img" aria-label="Схема формы сечения ${caption} с обозначением измеряемых размеров">${shape}</svg></div>`;
 }
  return '';
}
function toolChartSvg(chart){
 if(!chart||!Array.isArray(chart.series)||!chart.series.length)return '';
 const allPoints=chart.series.flatMap(s=>Array.isArray(s.points)?s.points:[]);
 if(!allPoints.length)return '';
 const W=720,H=300,pad=50,plotTop=48,plotBottom=H-90,plotH=plotBottom-plotTop;
 const xVals=allPoints.map(p=>Number(p.x)),yVals=allPoints.map(p=>Number(p.y));
 const xmin=Math.min(...xVals),xmax=Math.max(...xVals),ymin=Math.min(...yVals),ymax=Math.max(...yVals);
 const dx=xmax-xmin||1,dy=ymax-ymin||1;
 const xScale=v=>pad+(v-xmin)/dx*(W-2*pad),yScale=v=>plotBottom-(v-ymin)/dy*plotH;
 const colors=['#2f7de1','#d0342c','#1e8e4e','#a86a00','#7545a5','#00838f'];
 const seriesSvg=chart.series.map((s,si)=>{
  const c=colors[si%colors.length],pts=s.points||[];
  if(pts.length<2)return '';
  const path=pts.map((p,i)=>`${i===0?'M':'L'}${xScale(Number(p.x))} ${yScale(Number(p.y))}`).join(' ');
  const current=pts.find(p=>p.current);
  const currentSvg=current?`<circle cx="${xScale(Number(current.x))}" cy="${yScale(Number(current.y))}" r="6" fill="none" stroke="${c}" stroke-width="3"><title>Текущая точка: x=${Number(current.x)}, y=${Number(current.y)}</title></circle>`:'';
  const dots=pts.map(p=>`<circle cx="${xScale(Number(p.x))}" cy="${yScale(Number(p.y))}" r="3" fill="${c}"><title>${normEsc(s.name||'')}: x=${Number(p.x)}, y=${Number(p.y)}${p.label?' — '+normEsc(p.label):''}</title></circle>`).join('');
  const nPts=pts.length,sx=pts.reduce((a,p)=>a+Number(p.x),0),sy=pts.reduce((a,p)=>a+Number(p.y),0),mx=sx/nPts,my=sy/nPts,sxx=pts.reduce((a,p)=>a+(Number(p.x)-mx)**2,0),sxy=pts.reduce((a,p)=>a+(Number(p.x)-mx)*(Number(p.y)-my),0),slope=sxx?sxy/sxx:0,intercept=my-slope*mx,trendY=f=>intercept+slope*f;
  const clampY=y=>Math.max(plotTop,Math.min(plotBottom,y));
  const trendPath=`<line x1="${xScale(xmin)}" y1="${clampY(yScale(trendY(xmin)))}" x2="${xScale(xmax)}" y2="${clampY(yScale(trendY(xmax)))}" stroke="${c}" stroke-width="1.5" stroke-dasharray="5 4" opacity="0.7"/>`;
  return `<g stroke="${c}" stroke-width="2" fill="none"><path d="${path}"/>${trendPath}${dots}${currentSvg}</g>`;
 }).join('');
 const legendSvg=chart.series.map((s,si)=>{
  const c=colors[si%colors.length];
  const tx=pad+(si%4)*170,ty=H-10+Math.floor(si/4)*14;
  return `<g transform="translate(${tx},${ty})"><rect x="0" y="-7" width="10" height="10" fill="${c}"/><text x="14" y="2" font-size="9.5" fill="currentColor">${normEsc(s.name||'')}</text></g>`;
 }).join('');
const xTickSvg=[...Array(6)].map((_,i)=>{const v=xmin+i*(xmax-xmin)/5;return `<text x="${xScale(v)}" y="${plotBottom+16}" text-anchor="middle" font-size="8" fill="currentColor">${fm(v,4)}</text>`;}).join('');
  const yTickSvg=[...Array(6)].map((_,i)=>{const v=ymin+i*(ymax-ymin)/5;return `<text x="${pad-8}" y="${yScale(v)+4}" text-anchor="end" font-size="8" fill="currentColor">${fm(v,4)}</text>`;}).join('');
const gridSvg=[...Array(6)].map((_,i)=>`<line x1="${pad+i*dx/(5)*(W-2*pad)}" y1="${plotTop}" x2="${pad+i*dx/(5)*(W-2*pad)}" y2="${plotBottom}" stroke="#eee" stroke-dasharray="2 2"/>`).join('');
  const hGridSvg=[...Array(6)].map((_,i)=>{const y=plotTop+i*plotH/5;return `<line x1="${pad}" y1="${y}" x2="${W-pad}" y2="${y}" stroke="#999" stroke-dasharray="2 2"/>`;}).join('');
 const title=chart.title?`<text x="${W/2}" y="22" text-anchor="middle" font-size="14" font-weight="700" fill="currentColor">${normEsc(chart.title)}</text>`:'';
 return `<div class="tool-chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${normEsc(chart.title||'График')}">${title}${gridSvg}${hGridSvg}<path d="M${pad} ${plotTop}V${plotBottom}H${W-pad}" fill="none" stroke="currentColor"/><text x="${W/2}" y="${plotBottom+34}" text-anchor="middle" font-size="11" fill="currentColor">${normEsc(chart.xLabel||'X')}</text><text x="12" y="${plotTop+plotH/2}" transform="rotate(-90 12 ${plotTop+plotH/2})" text-anchor="middle" fill="currentColor">${normEsc(chart.yLabel||'Y')}</text>${seriesSvg}${legendSvg}${xTickSvg}${yTickSvg}</svg></div>`;
 }
function inputGuidance(t,v,r=[],normStatus=null){
 const items=[],fields=t.f||[];
 for(const [k,label,def,unit,op] of fields){
  const el=document.querySelector('#panel [data-k="'+k+'"]');if(!el||!fieldVisible(t,k))continue;
  const raw=String(el.value??'').trim(),isChoice=Array.isArray(op)||typeof def==='boolean';
  if(raw===''){
   items.push({kind:'warn',title:`Заполните поле «${label}»`,detail:`Для расчёта требуется исходное значение${unit?' ('+unit+')':''}.`});continue;
  }
  if(!isChoice&&op!=='t'){
   const n=Number(raw.replace(',','.'));
   if(!Number.isFinite(n)){items.push({kind:'bad',title:`«${label}»: нужно число`,detail:`Введите конечное числовое значение${unit?' в '+unit:''}; не используйте текст или единицы внутри поля.`});continue;}
   if(n<0&&!/(температур|коэффициент|угол|фаз|мощност|напряжени|сопротивлени)/i.test(label))items.push({kind:'warn',title:`Проверьте знак поля «${label}»`,detail:'Отрицательное значение может быть допустимо только для отдельных физических величин; проверьте направление, знак и единицы.'});
   if(n===0&&/(напряжени|частот|сечени|длина|мощност|сопротивлени|кратност|количество)/i.test(label))items.push({kind:'warn',title:`Проверьте нулевое значение «${label}»`,detail:'Для выбранного режима ноль может сделать расчёт неопределённым или физически неприменимым.'});
   if(Number.isFinite(Number(def))&&Number(def)!==n)items.push({kind:'info',title:`Исходное значение «${label}» отличается от примера`,detail:`В справочном примере калькулятора: ${def}${unit?' '+unit:''}. Это значение по умолчанию, а не нормативное требование; используйте фактические данные оборудования или измерения.`});
  } else if(Array.isArray(op)){
   const options=typeof t.optionsForField==='function'?t.optionsForField(v,k):null;
   const opts=(options||op).map(a=>String(a[0])===raw?a[1]:null).filter(Boolean);
   if(!opts.length)items.push({kind:'warn',title:`Выберите допустимый вариант для «${label}»`,detail:'Используйте один из вариантов списка, чтобы расчёт применил соответствующую модель.'});
  }
 }
 if(normStatus){
  const checks=(normStatus.requirements||[]).map(x=>x.label);
  if(checks.length)items.push({kind:'norm',title:`Нормативные проверки: ${normStatus.profile.label}`,detail:`Для этого инструмента релевантны: ${checks.join('; ')}. Выбирайте только фактические условия установки и применимую редакцию; программа не должна подменять отсутствующие нормативные таблицы предположительными коэффициентами.`});
 }
 const bad=r.some(x=>x[3]==='bad'),warn=r.some(x=>x[3]==='warn');
 if(bad)items.unshift({kind:'bad',title:'Есть непрошедшая проверка',detail:'Исправьте отмеченные исходные данные или условия установки. Если результат зависит от нормы, используйте только рекомендации с указанным нормативным профилем и источником.'});
 else if(warn)items.unshift({kind:'warn',title:'Результат требует дополнительной проверки',detail:'Проверьте допущения, паспортные данные, измерения и применимые нормативные критерии. Предупреждение не следует трактовать как автоматическое подтверждение соответствия.'});
 if(!items.length)items.push({kind:'ok',title:'Ввод проверен на базовые ошибки',detail:'Сверьте исходные данные с шильдиком, паспортом, измерениями и фактическими условиями объекта.'});
 return `<details class="input-guidance"><summary>Подсказки по вводу и выбору результата <span class="guidance-count">${items.length}</span></summary><div class="input-guidance-body" aria-live="polite"><ul>${items.slice(0,9).map(x=>`<li class="${x.kind}"><strong>${normEsc(x.title)}</strong><span>${normEsc(x.detail)}</span></li>`).join('')}</ul></div></details>`;
}
function temperatureMaterialsPanel(t,state={}){
 if(!['resistance_temperature_correction','resistance_tcr_two_point','winding_temperature_resistance'].includes(t.id))return '';
 const library=window.EATemperatureMaterials;
 if(!library)return '<div class="row bad" role="alert">Библиотека материалов недоступна: модуль не загружен.</div>';
 let materials;
 try{materials=library.list()}catch(error){return `<div class="row bad" role="alert">Ошибка чтения библиотеки материалов: ${normEsc(error.message)}</div>`}
 const selected=materials.find(x=>x.id===state.selectedId);
 EA_TEMP_UI.materialResistivityUnit=selected?.resistivityUnit||'Ω·m';
 const statuses={manufacturer:'Паспорт производителя',normative:'Нормативный документ',reference:'Технический справочник',experimental:'Экспериментально определён',user:'Пользовательское значение',preliminary:'Предварительное'};
 const rangeText=selected&&selected.minTemperatureC!==null?`; диапазон ${selected.minTemperatureC}…${selected.maxTemperatureC} °C`:'';
 const revision=selected&&selected.sourceRevision?` (${selected.sourceRevision})`:'';
 const notice=state.message?`<p id="temperatureMaterialNotice" class="row ${state.error?'bad':'ok'}" role="${state.error?'alert':'status'}">${normEsc(state.message)}</p>`:'<p id="temperatureMaterialNotice" aria-live="polite"></p>';
 const templates=library.templates||[];
 const model=selected?.modelType||'linear';
 const family=selected?.family||'user';
 const familyOptions=library.families.map(item=>`<option value="${item}"${item===family?' selected':''}>${normEsc(library.familyLabels[item])}</option>`).join('');
 const templateOptions=templates.map(item=>`<option value="${normEsc(item.id)}">${normEsc(item.category)} — ${normEsc(item.name)}</option>`).join('');
 return `<details class="temperature-material-library"${state.open?' open':''} style="margin:12px 0;border:1px solid var(--bd);border-radius:10px;padding:10px"><summary><b>Библиотека материалов и TCR</b></summary><p class="th">Данные пользовательские и хранятся только на устройстве. Каталог ниже содержит незаполненные шаблоны материалов без коэффициентов: указывайте TCR только по проверенному источнику.</p><label>Шаблон материала (без встроенного TCR)<select id="temperatureMaterialTemplate"><option value="">Не выбран</option>${templateOptions}</select></label><label>Найти сохранённую запись<select id="temperatureMaterialSelect"><option value="">Новая запись</option>${materials.map(x=>`<option value="${normEsc(x.id)}"${x.id===state.selectedId?' selected':''}>${normEsc(x.category?x.category+' — ':'')+normEsc(x.name)}${x.grade?' / '+normEsc(x.grade):''} — ${x.coefficient===null?'без TCR':normEsc(String(x.coefficient)+' '+x.unit)}</option>`).join('')}</select></label>${notice}<div class="fields"><label>Материал / название<input id="temperatureMaterialName" type="text" maxlength="120" value="${normEsc(selected?.name||'')}"></label><label>Класс материала<select id="temperatureMaterialFamily">${familyOptions}</select></label><label>Категория / подгруппа<input id="temperatureMaterialCategory" type="text" maxlength="120" value="${normEsc(selected?.category||'')}"></label><label>Марка<input id="temperatureMaterialGrade" type="text" maxlength="120" value="${normEsc(selected?.grade||'')}"></label><label>Состояние / термообработка<input id="temperatureMaterialState" type="text" maxlength="120" value="${normEsc(selected?.materialState||'')}"></label><label>Производитель<input id="temperatureMaterialManufacturer" type="text" maxlength="160" value="${normEsc(selected?.manufacturer||'')}"></label><label>Состав<textarea id="temperatureMaterialComposition" maxlength="500" rows="2">${normEsc(selected?.composition||'')}</textarea></label><label>Удельное сопротивление<input id="temperatureMaterialResistivity" type="text" inputmode="decimal" value="${selected?.resistivityValue===null||!selected?'':normEsc(String(selected.resistivityValue))}"></label><label>Единица удельного сопротивления<select id="temperatureMaterialResistivityUnit">${library.resistivityUnits.map(unit=>`<option value="${normEsc(unit)}"${unit===(selected?.resistivityUnit||'Ω·m')?' selected':''}>${normEsc(unit)}</option>`).join('')}</select></label><label>Модель зависимости<select id="temperatureMaterialModel">${[['linear','Линейная'],['polynomial','Полином 3-й степени'],['table','Табличная интерполяция']].map(([value,label])=>`<option value="${value}"${value===model?' selected':''}>${label}</option>`).join('')}</select></label><label>TCR α<input id="temperatureMaterialCoefficient" type="text" inputmode="decimal" value="${selected?.coefficient===null||!selected?'':normEsc(String(selected.coefficient))}"></label><label>Единица TCR<select id="temperatureMaterialUnit">${library.units.map(unit=>`<option value="${normEsc(unit)}"${unit===(selected?.unit||'ppm/°C')?' selected':''}>${normEsc(unit)}</option>`).join('')}</select></label><label>Опорная температура модели и TCR α (°C)<input id="temperatureMaterialReference" type="text" inputmode="decimal" value="${normEsc(String(selected?.referenceTemperatureC??20))}"></label><label>Коэффициент β (1/°C²)<input id="temperatureMaterialBeta" type="text" inputmode="decimal" value="${normEsc(String(selected?.beta??0))}"></label><label>Коэффициент γ (1/°C³)<input id="temperatureMaterialGamma" type="text" inputmode="decimal" value="${normEsc(String(selected?.gamma??0))}"></label><label>Кривая: строки температура °C, R/Rref<textarea id="temperatureMaterialCurve" rows="3" placeholder="Например: 20, 1">${selected?.tablePoints?.map(point=>`${point.temperature}, ${point.resistanceRatio}`).join('\\n')||''}</textarea></label><label>Константа обмотки K (°C), если источник подтверждён<input id="temperatureMaterialWindingK" type="text" inputmode="decimal" value="${selected?.windingConstantCelsius===null||!selected?'':normEsc(String(selected.windingConstantCelsius))}"></label><label>Точность / неопределённость коэффициента<input id="temperatureMaterialAccuracy" type="text" maxlength="120" value="${normEsc(selected?.accuracy||'')}"></label><label>Дата проверки источника<input id="temperatureMaterialVerificationDate" type="date" value="${normEsc(selected?.verificationDate||'')}"></label><label>Статус достоверности<select id="temperatureMaterialStatus">${library.statuses.map(status=>`<option value="${status}"${status===(selected?.status||'user')?' selected':''}>${statuses[status]}</option>`).join('')}</select></label><label>Источник / библиографическое описание<input id="temperatureMaterialSource" type="text" maxlength="500" value="${normEsc(selected?.source||'')}"></label><label>Редакция источника<input id="temperatureMaterialRevision" type="text" maxlength="120" value="${normEsc(selected?.sourceRevision||'')}"></label><label>Нижняя граница применимости (°C)<input id="temperatureMaterialMin" type="text" inputmode="decimal" value="${selected?.minTemperatureC===null||!selected?'':normEsc(String(selected.minTemperatureC))}"></label><label>Верхняя граница применимости (°C)<input id="temperatureMaterialMax" type="text" inputmode="decimal" value="${selected?.maxTemperatureC===null||!selected?'':normEsc(String(selected.maxTemperatureC))}"></label><label>Примечание<textarea id="temperatureMaterialNote" maxlength="500" rows="2">${normEsc(selected?.note||'')}</textarea></label></div><div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px"><button type="button" id="temperatureMaterialNew">Новая запись</button><button type="button" class="p" id="temperatureMaterialSave">${state.selectedId?'Сохранить изменения':'Сохранить запись'}</button><button type="button" id="temperatureMaterialApply"${selected?'':' disabled'}>Применить к расчёту</button><button type="button" id="temperatureMaterialDelete"${selected?'':' disabled'}>Удалить запись</button></div><p class="th">${selected?`Основание записи — ${normEsc(selected.source+revision)}; статус: ${normEsc(statuses[selected.status])}${normEsc(rangeText)}.`:'Для новой записи обязательно укажите материал, модель, источник и температурный диапазон.'}</p></details>`;
}
function temperatureTcrMaterialSelector(t){
 if(EA_TEMP_UI.deferTcrMaterialSelector)return '';
 const library=window.EATemperatureMaterials;
 if(!library)return '<div class="row bad" role="alert">Каталог TCR недоступен: библиотека материалов не загружена.</div>';
 try{
  const selected=t.v.temperatureTcrMaterialId||'';
  const referenceOptions=library.referenceTcr().map(item=>`<option value="ref:${normEsc(item.id)}"${selected===`ref:${item.id}`?' selected':''}>${normEsc(item.category)} — ${normEsc(item.name)} · ${item.coefficient} ppm/°C · предварительно</option>`).join('');
  const savedOptions=library.list().map(item=>{
   const model=item.modelType==='table'?`таблица, ${item.tablePoints.length} точек`:item.modelType==='polynomial'?'полиномиальная модель':`${item.coefficient} ${item.unit}`;
   return `<option value="lib:${normEsc(item.id)}"${selected===`lib:${item.id}`?' selected':''}>${normEsc(item.category?item.category+' — ':'')}${normEsc(item.name)}${item.grade?' / '+normEsc(item.grade):''} · ${normEsc(model)}</option>`;
  }).join('');
  return `<label class="temperature-tcr-material-choice"><span>Материал из справочного списка или библиотеки (значение можно исправить вручную)</span><select id="temperatureTcrMaterialSelect" aria-label="Выбрать материал для температурного коэффициента"><option value="">Не выбрано</option><option value="manual"${selected==='manual'?' selected':''}>Ручной ввод материала и TCR</option><optgroup label="Ориентировочная справочная таблица TCR">${referenceOptions}</optgroup>${savedOptions?`<optgroup label="Сохранённые материалы библиотеки">${savedOptions}</optgroup>`:''}</select><small>Справочные значения ориентировочные; сверяйте точную марку, температурный диапазон и паспорт источника.</small></label>`;
 }catch(error){
  return `<div class="row bad" role="alert">Не удалось загрузить список материалов TCR: ${normEsc(error.message)}</div>`;
 }
}
function temperatureMaterialChoices(selected=''){
 const library=window.EATemperatureMaterials;
 if(!library)return '<option value="manual">Ручной ввод</option>';
 let options='';
 try{
  options+=`<option value="manual"${selected==='manual'?' selected':''}>Другое / ручной ввод</option>`;
  options+=`<optgroup label="Справочная таблица TCR">${library.referenceTcr().map(item=>`<option value="ref:${normEsc(item.id)}"${selected===`ref:${item.id}`?' selected':''}>${normEsc(item.category)} — ${normEsc(item.name)}</option>`).join('')}</optgroup>`;
  options+=`<optgroup label="Шаблоны материалов">${library.templates.map(item=>`<option value="template:${normEsc(item.id)}"${selected===`template:${item.id}`?' selected':''}>${normEsc(item.category)} — ${normEsc(item.name)}</option>`).join('')}</optgroup>`;
  const saved=library.list();
  if(saved.length)options+=`<optgroup label="Сохранённые материалы">${saved.map(item=>`<option value="lib:${normEsc(item.id)}"${selected===`lib:${item.id}`?' selected':''}>${normEsc(item.category?item.category+' — ':'')}${normEsc(item.name)}${item.grade?' / '+normEsc(item.grade):''}</option>`).join('')}</optgroup>`;
  return `<option value="">Не выбрано</option>${options}`;
 }catch(error){
  return `<option value="">Ошибка загрузки каталога: ${normEsc(error.message)}</option>${options}`;
 }
}
function temperatureResolveMaterialChoice(value){
 const [kind,id]=String(value||'').split(':',2);
 if(kind==='ref')return window.EATemperatureMaterials.referenceTcr().find(item=>item.id===id)||null;
 if(kind==='template')return window.EATemperatureMaterials.templates.find(item=>item.id===id)||null;
 if(kind==='lib')return window.EATemperatureMaterials.get(id);
 return null;
}
function temperatureWindingMethodOptions(selected=''){
 const options=[
  ['', 'Не указана'],
  ['typical-copper','Типовое значение для меди K = 235 °C (предварительно)'],
  ['typical-aluminum','Типовое значение для алюминия K = 225 °C (предварительно)'],
  ['standard','Норматив / утверждённая методика'],
  ['manufacturer','Паспорт / документация производителя'],
  ['measured','Экспериментально определено'],
  ['library','Сохранённая запись библиотеки'],
  ['other','Другое / ручной ввод']
 ];
 return options.map(([value,label])=>`<option value="${value}"${selected===value?' selected':''}>${label}</option>`).join('');
}
function temperatureApplyWindingMethod(row,method){
 const k=row.querySelector('[data-phase-field="materialConstantCelsius"]');
 const material=row.querySelector('[data-phase-field="material"]');
 const materialChoice=row.querySelector('[data-phase-field="materialChoice"]');
 const source=row.querySelector('[data-phase-field="constantSource"]');
 if(method==='typical-copper'){
  if(material)material.value='Медь';
  if(materialChoice)materialChoice.value='ref:copper';
  if(k)k.value='235';
  if(source)source.value='Типовое справочное значение K=235 °C; требуется сверка с принятой методикой и маркой проводника.';
 }else if(method==='typical-aluminum'){
  if(material)material.value='Алюминий';
  if(materialChoice)materialChoice.value='ref:aluminum';
  if(k)k.value='225';
  if(source)source.value='Типовое справочное значение K=225 °C; требуется сверка с принятой методикой и маркой проводника.';
 }
}
function temperatureApplyWindingCoreMethod(method){
 const k=$('#panel [data-k="K"]'),source=$('#panel [data-k="source"]');
 cur.v.windingMethod=method;
 if(method==='typical-copper'){
  const material=$('#panel [data-k="material"]'),choice=$('#temperatureWindingMaterialChoice');
  if(material)material.value='Медь';
  if(choice)choice.value='ref:copper';
  if(k)k.value='235';
  if(source)source.value='Типовое справочное значение K=235 °C; требуется сверка с принятой методикой и маркой проводника.';
 }else if(method==='typical-aluminum'){
  const material=$('#panel [data-k="material"]'),choice=$('#temperatureWindingMaterialChoice');
  if(material)material.value='Алюминий';
  if(choice)choice.value='ref:aluminum';
  if(k)k.value='225';
  if(source)source.value='Типовое справочное значение K=225 °C; требуется сверка с принятой методикой и маркой проводника.';
 }else if(method&&source&&!source.value){
  const label={standard:'Норматив / утверждённая методика (укажите документ)',manufacturer:'Паспорт / документация производителя (укажите документ)',measured:'Экспериментально определено (укажите методику)',other:'Другое основание (уточните вручную)'}[method];
  if(label)source.value=label;
 }
}
function temperatureApplyWindingMaterialChoice(row,value){
 const material=temperatureResolveMaterialChoice(value);
 const name=row.querySelector('[data-phase-field="material"]');
 const k=row.querySelector('[data-phase-field="materialConstantCelsius"]');
 const method=row.querySelector('[data-phase-field="constantMethod"]');
 const source=row.querySelector('[data-phase-field="constantSource"]');
 if(value==='manual')return;
 if(!material){
  if(name)name.value='';
  return;
 }
 if(name)name.value=material.grade?`${material.name} / ${material.grade}`:material.name;
 if(value==='ref:copper'||value==='ref:aluminum'){
  const selectedMethod=value==='ref:copper'?'typical-copper':'typical-aluminum';
  if(method)method.value=selectedMethod;
  temperatureApplyWindingMethod(row,selectedMethod);
 }else if(value.startsWith('lib:')&&material.windingConstantCelsius!==null&&material.windingConstantCelsius!==undefined){
  if(k)k.value=String(material.windingConstantCelsius);
  if(method)method.value='library';
  if(source)source.value=`${material.source}${material.sourceRevision?` (${material.sourceRevision})`:''}`;
 }else if(method&&['typical-copper','typical-aluminum','library'].includes(method.value)){
  if(k)k.value='';
  if(source)source.value='';
  method.value='';
 }
}
function temperatureApplyWindingCoreMaterial(value){
 const material=temperatureResolveMaterialChoice(value),input=$('#panel [data-k="material"]');
 cur.v.windingMaterialChoice=value||'';
 if(value==='manual')return;
 if(material&&input)input.value=material.grade?`${material.name} / ${material.grade}`:material.name;
 if(value==='ref:copper')temperatureApplyWindingCoreMethod('typical-copper');
 else if(value==='ref:aluminum')temperatureApplyWindingCoreMethod('typical-aluminum');
 else if(value.startsWith('lib:')&&material?.windingConstantCelsius!==null&&material?.windingConstantCelsius!==undefined){
  const k=$('#panel [data-k="K"]'),source=$('#panel [data-k="source"]');
  if(k)k.value=String(material.windingConstantCelsius);
  if(source)source.value=`${material.source}${material.sourceRevision?` (${material.sourceRevision})`:''}`;
  cur.v.windingMethod='library';
 }else if(cur?.v?.windingConstantPreset){
  const k=$('#panel [data-k="K"]'),source=$('#panel [data-k="source"]');
  if(k)k.value='0';
  if(source)source.value='';
  cur.v.windingMethod='';
 }
 cur.v.windingConstantPreset=value==='ref:copper'||value==='ref:aluminum'?value:'';
 const methodSelect=$('#temperatureWindingMethod');
 if(methodSelect)methodSelect.value=cur.v.windingMethod||'';
}
function temperatureMaterialApplyTarget(t){
 if(t.id!=='winding_temperature_resistance')return '';
 return `<label>Фаза для применения материала<select id="temperatureMaterialPhase">${EA_TEMP_UI.phaseNames.map(phase=>`<option value="${normEsc(phase)}"${phase===EA_TEMP_UI.applyPhase?' selected':''}>${normEsc(phase)}</option>`).join('')}</select></label>`;
}
function temperatureMaterialApplyAvailability(){
 const button=$('#temperatureMaterialApply');
 if(button&&cur?.id==='resistance_tcr_two_point'){button.disabled=true;button.title='Экспериментальный TCR не изменяет выбранную запись библиотеки.'}
}
function temperatureMaterialTransferPanel(t){
 if(!['resistance_temperature_correction','resistance_tcr_two_point'].includes(t.id))return '';
 return '<div style="display:flex;gap:8px;flex-wrap:wrap;margin:8px 0 14px"><button type="button" id="temperatureMaterialExport">Экспорт библиотеки JSON</button><button type="button" id="temperatureMaterialImport">Импорт библиотеки JSON</button><input id="temperatureMaterialFile" type="file" accept="application/json,.json" style="display:none"></div>';
}
function temperatureMaterialRefresh(state={}){
 const host=$('#temperatureMaterialsHost');if(!host||!cur)return;
 host.innerHTML=temperatureMaterialsPanel(cur,state)+temperatureMaterialApplyTarget(cur)+temperatureMaterialTransferPanel(cur);
 const details=host.querySelector('details');if(details&&(state.open||state.message||state.selectedId))details.open=true;
 temperatureMaterialApplyAvailability();
}
function temperatureMaterialForm(){
 const curve=String($('#temperatureMaterialCurve')?.value||'').trim();
 const tablePoints=curve?curve.split(/\r?\n/).map((line,index)=>{const pair=line.split(/[;,]/).map(value=>value.trim());if(pair.length!==2)throw new RangeError(`Строка кривой ${index+1}: нужны температура и отношение сопротивлений`);return{temperature:pair[0],resistanceRatio:pair[1]}}):[];
 return {
  name:$('#temperatureMaterialName')?.value||'',
  family:$('#temperatureMaterialFamily')?.value||'user',
  category:$('#temperatureMaterialCategory')?.value||'',
  grade:$('#temperatureMaterialGrade')?.value||'',
  materialState:$('#temperatureMaterialState')?.value||'',
  manufacturer:$('#temperatureMaterialManufacturer')?.value||'',
  composition:$('#temperatureMaterialComposition')?.value||'',
  resistivityValue:$('#temperatureMaterialResistivity')?.value??'',
  resistivityUnit:$('#temperatureMaterialResistivityUnit')?.value||'Ω·m',
  modelType:$('#temperatureMaterialModel')?.value||'linear',
  coefficient:$('#temperatureMaterialCoefficient')?.value??'',
  unit:$('#temperatureMaterialUnit')?.value||'',
  referenceTemperatureC:$('#temperatureMaterialReference')?.value??20,
  coefficientReferenceTemperatureC:$('#temperatureMaterialReference')?.value??20,
  beta:$('#temperatureMaterialBeta')?.value??0,
  gamma:$('#temperatureMaterialGamma')?.value??0,
  tablePoints,
  windingConstantCelsius:$('#temperatureMaterialWindingK')?.value??'',
  accuracy:$('#temperatureMaterialAccuracy')?.value||'',
  verificationDate:$('#temperatureMaterialVerificationDate')?.value||'',
  status:$('#temperatureMaterialStatus')?.value||'',
  source:$('#temperatureMaterialSource')?.value||'',
  sourceRevision:$('#temperatureMaterialRevision')?.value||'',
  minTemperatureC:$('#temperatureMaterialMin')?.value??'',
  maxTemperatureC:$('#temperatureMaterialMax')?.value??'',
  note:$('#temperatureMaterialNote')?.value||''
 };
}
function temperatureMaterialFillForm(material){
 const fields={temperatureMaterialName:material.name,temperatureMaterialFamily:material.family||'user',temperatureMaterialCategory:material.category||'',temperatureMaterialGrade:material.grade||'',temperatureMaterialState:material.materialState||'',temperatureMaterialManufacturer:material.manufacturer||'',temperatureMaterialComposition:material.composition||'',temperatureMaterialResistivity:material.resistivityValue??'',temperatureMaterialResistivityUnit:material.resistivityUnit||'Ω·m',temperatureMaterialModel:material.modelType||'linear',temperatureMaterialCoefficient:material.coefficient??'',temperatureMaterialUnit:material.unit,temperatureMaterialReference:material.referenceTemperatureC??20,temperatureMaterialBeta:material.beta??0,temperatureMaterialGamma:material.gamma??0,temperatureMaterialCurve:(material.tablePoints||[]).map(point=>`${point.temperature}, ${point.resistanceRatio}`).join('\n'),temperatureMaterialWindingK:material.windingConstantCelsius??'',temperatureMaterialAccuracy:material.accuracy||'',temperatureMaterialVerificationDate:material.verificationDate||'',temperatureMaterialStatus:material.status,temperatureMaterialSource:material.source,temperatureMaterialRevision:material.sourceRevision,temperatureMaterialMin:material.minTemperatureC??'',temperatureMaterialMax:material.maxTemperatureC??'',temperatureMaterialNote:material.note};
 for(const[id,value]of Object.entries(fields)){const field=$('#'+id);if(field)field.value=String(value)}
}
function temperaturePointData(includeEmpty=false){
 const rows=[...document.querySelectorAll('#temperaturePointsHost [data-temperature-point]')].map(row=>{const get=field=>row.querySelector(`[data-temperature-point-field="${field}"]`);return{id:row.dataset.temperaturePoint,category:get('category').value,name:get('name').value,temperature:get('temperature').value,unit:get('unit').value,location:get('location').value,method:get('method').value,measuredAt:get('measuredAt').value,instrument:get('instrument').value,uncertainty:get('uncertainty').value,comment:get('comment').value}});
 return rows.filter(point=>includeEmpty||['name','temperature','location','method','measuredAt','instrument','uncertainty','comment'].some(key=>String(point[key]||'').trim()!==''));
}
function temperaturePointTable(){
 const rows=EA_TEMP_UI.temperaturePoints.length?EA_TEMP_UI.temperaturePoints:[{id:'temperature-point-1'}];
 const categories=[['ambient','Окружающая среда'],['housing','Корпус'],['surface','Поверхность'],['conductor','Проводник'],['winding','Обмотка'],['contact','Контакт'],['terminal','Клемма'],['busbar','Шина'],['insulation','Изоляция'],['custom','Пользовательская']];
 return `<div style="overflow:auto"><table class="temperature-table" style="width:100%;min-width:1050px;border-collapse:collapse"><thead><tr><th>Точка</th><th>Название</th><th>T</th><th>Ед.</th><th>Место</th><th>Метод</th><th>Дата и время</th><th>Прибор</th><th>u(T)</th><th>Комментарий</th><th></th></tr></thead><tbody>${rows.map((point,index)=>`<tr data-temperature-point="${normEsc(point.id)}"><td><select data-temperature-point-field="category" aria-label="Категория температурной точки ${index+1}">${categories.map(([id,label])=>`<option value="${id}"${(point.category||'custom')===id?' selected':''}>${label}</option>`).join('')}</select></td><td><input data-temperature-point-field="name" value="${normEsc(point.name||'')}" aria-label="Название точки ${index+1}"></td><td><input data-temperature-point-field="temperature" inputmode="decimal" value="${normEsc(point.temperature||'')}" aria-label="Температура точки ${index+1}"></td><td><select data-temperature-point-field="unit"><option${(point.unit||'°C')==='°C'?' selected':''}>°C</option><option${point.unit==='K'?' selected':''}>K</option></select></td><td><input data-temperature-point-field="location" value="${normEsc(point.location||'')}"></td><td><input data-temperature-point-field="method" value="${normEsc(point.method||'')}"></td><td><input data-temperature-point-field="measuredAt" type="datetime-local" value="${normEsc(point.measuredAt||'')}"></td><td><input data-temperature-point-field="instrument" value="${normEsc(point.instrument||'')}"></td><td><input data-temperature-point-field="uncertainty" inputmode="decimal" value="${normEsc(point.uncertainty||'')}"></td><td><input data-temperature-point-field="comment" value="${normEsc(point.comment||'')}"></td><td><button type="button" data-temperature-point-remove="${normEsc(point.id)}" aria-label="Удалить температурную точку ${index+1}">×</button></td></tr>`).join('')}</tbody></table></div>`;
}
function temperaturePointSelector(){
 const points=EA_TEMP_UI.temperaturePoints.filter(point=>String(point.temperature||'').trim()!=='');
 return `<label>Температурная точка, используемая в коррекции<select id="temperatureCorrectionPoint"><option value="">Не выбрана</option>${points.map(point=>`<option value="${normEsc(point.id)}"${EA_TEMP_UI.selectedTemperaturePointId===point.id?' selected':''}>${normEsc(point.name||point.category)} — ${normEsc(point.temperature)} ${normEsc(point.unit)}</option>`).join('')}</select></label><button type="button" id="temperaturePointApply">Применить выбранную точку</button><p class="th">Поверхность, корпус и окружающий воздух не считаются температурой проводника автоматически. При применении точки её тип будет явно перенесён в расчёт.</p>`;
}
function temperaturePointRefreshSelector(){
 const host=$('#temperatureCorrectionPoint')?.parentElement?.parentElement;
 if(host&&cur?.id==='resistance_temperature_correction')host.innerHTML=`${temperaturePointSelector()}`;
}
function temperaturePointApply(){
 const point=temperaturePointData().find(item=>item.id===EA_TEMP_UI.selectedTemperaturePointId);
 if(!point)throw new RangeError('Сначала выберите измеренную температурную точку.');
 const value=Number(point.temperature);
 if(!Number.isFinite(value))throw new RangeError('Температура выбранной точки должна быть числом.');
 const celsius=window.EATemperatureResistance.temperatureToCelsius(value,point.unit);
 const typeMap={conductor:'conductor',winding:'winding',surface:'surface',housing:'surface',ambient:'ambient'};
 const type=typeMap[point.category]||'custom';
 cur.v.T=celsius;cur.v.point=type;
 const temperatureField=$('#panel [data-k="T"]'),typeField=$('#panel [data-k="point"]');
 if(temperatureField)temperatureField.value=String(cur.units?.T==='K'?celsius+273.15:celsius);
 if(typeField)typeField.value=type;
 calc();
}
function temperatureCommonProtocolPanel(){
 const value=id=>normEsc($('#'+id)?.value||'');
 return `<details style="margin:10px 0"><summary><b>Данные протокола и испытания</b></summary><div class="fields"><label>Объект / оборудование<input id="temperatureObject" type="text" value="${value('temperatureObject')}"></label><label>Производитель / марка<input id="temperatureEquipment" type="text" value="${value('temperatureEquipment')}"></label><label>Место измерения<input id="temperatureLocation" type="text" value="${value('temperatureLocation')}"></label><label>Исполнитель<input id="temperatureOperator" type="text" value="${value('temperatureOperator')}"></label><label>Дата и время испытания<input id="temperatureDate" type="datetime-local" value="${value('temperatureDate')||new Date().toISOString().slice(0,16)}"></label><label>Прибор<input id="temperatureInstrument" type="text" value="${value('temperatureInstrument')}"></label><label>Схема подключения<input id="temperatureConnection" type="text" value="${value('temperatureConnection')}"></label><label>Измерительный ток (А)<input id="temperatureCurrent" type="text" inputmode="decimal" value="${value('temperatureCurrent')}"></label><label>Условия и комментарии<textarea id="temperatureConditions" rows="2">${value('temperatureConditions')}</textarea></label><label>Заключение<textarea id="temperatureConclusion" rows="2">${value('temperatureConclusion')}</textarea></label></div><h4>Температурные точки объекта</h4><p class="th">Добавляйте известные точки отдельно: поверхность не заменяет температуру проводника. Неизвестные сведения оставляйте пустыми.</p><div id="temperaturePointsHost">${temperaturePointTable()}</div><div style="display:flex;gap:8px;align-items:end;flex-wrap:wrap"><button type="button" id="temperaturePointAdd">Добавить температурную точку</button>${cur?.id==='resistance_temperature_correction'?temperaturePointSelector():''}</div></details>`;
}
function temperatureProtocolData(){
 return {object:$('#temperatureObject')?.value||'',equipment:$('#temperatureEquipment')?.value||'',location:$('#temperatureLocation')?.value||'',operator:$('#temperatureOperator')?.value||'',date:$('#temperatureDate')?.value||new Date().toISOString(),instrument:$('#temperatureInstrument')?.value||'',connection:$('#temperatureConnection')?.value||'',measurementCurrentA:$('#temperatureCurrent')?.value||'',conditions:$('#temperatureConditions')?.value||'',conclusion:$('#temperatureConclusion')?.value||'',temperaturePoints:temperaturePointData(),selectedTemperaturePointId:EA_TEMP_UI.selectedTemperaturePointId||''};
}
function temperatureSetProtocol(protocol={}){
 EA_TEMP_UI.temperaturePoints=Array.isArray(protocol.temperaturePoints)?protocol.temperaturePoints.map((point,index)=>({...point,id:point.id||`tp-${index+1}`})):[];
 EA_TEMP_UI.selectedTemperaturePointId=protocol.selectedTemperaturePointId||'';
 const fields={temperatureObject:'object',temperatureEquipment:'equipment',temperatureLocation:'location',temperatureOperator:'operator',temperatureDate:'date',temperatureInstrument:'instrument',temperatureConnection:'connection',temperatureCurrent:'measurementCurrentA',temperatureConditions:'conditions',temperatureConclusion:'conclusion'};
 for(const[id,key]of Object.entries(fields)){const input=$('#'+id);if(input&&protocol[key]!==undefined)input.value=String(protocol[key]??'')}
}
function temperatureWorkflowNotice(message,error=false){
 let notice=$('#temperatureWorkflowNotice');
 if(!notice){notice=document.createElement('p');notice.id='temperatureWorkflowNotice';notice.setAttribute('role','status');const host=$('#temperatureMaterialsHost')||$('#panel');host?.insertAdjacentElement('afterend',notice)}
 if(notice){notice.textContent=message;notice.className=`row ${error?'bad':'ok'}`;notice.setAttribute('role',error?'alert':'status')}
}
function temperatureWorkflowTypes(){
 if(cur?.id==='resistance_tcr_two_point')return['experiment'];
 if(cur?.id==='winding_temperature_resistance')return['winding-test','thermal-series'];
 if(cur?.id==='resistance_temperature_correction')return['correction'];
 return[];
}
function temperatureRecordData(type){
 const protocol=temperatureProtocolData();
 if(type==='experiment'){
  const points=temperatureTcrPointData();
  if(!points.length)throw new RangeError('Добавьте хотя бы одну точку измерения перед сохранением.');
  const metadata={name:$('#temperatureExperimentName')?.value||'',material:$('#temperatureExperimentMaterial')?.value||'',materialChoice:$('#temperatureExperimentMaterialSelect')?.value||'',grade:$('#temperatureExperimentGrade')?.value||'',manufacturer:$('#temperatureExperimentMaker')?.value||'',geometry:$('#temperatureExperimentGeometry')?.value||'',method:$('#temperatureExperimentMethod')?.value||'',source:$('#panel [data-k="source"]')?.value||'',meter:$('#temperatureExperimentMeter')?.value||'',currentA:$('#temperatureExperimentCurrent')?.value||'',conditions:$('#temperatureExperimentConditions')?.value||'',referenceTemperature:$('#temperatureTcrReference')?.value||'20'};
  let result=null;
  try{result=temperatureRegression(points,metadata.referenceTemperature).result}catch(error){result={error:error.message}}
  return{name:metadata.name||metadata.material||'Эксперимент TCR',metadata,protocol,points,result};
 }
 if(type==='winding-test'||type==='thermal-series'){
  const phaseData=temperatureWindingPhaseData(),coolingPoints=temperatureCoolingData();
  const hasPhaseData=phaseData.some(phase=>['materialChoice','material','coldResistance','coldTemperature','materialConstantCelsius','constantMethod','constantSource','hotResistance','measuredAt'].some(key=>String(phase[key]||'').trim()!==''));
  if(type==='thermal-series'&&!coolingPoints.length)throw new RangeError('Введите хотя бы одну точку охлаждения перед сохранением временного ряда.');
  if(type==='winding-test'&&!hasPhaseData&&!coolingPoints.length)throw new RangeError('Введите данные хотя бы одной фазы или точки охлаждения перед сохранением.');
  const chart={metric:$('#temperatureChartMetric')?.value||'temperature',start:$('#temperatureChartStart')?.value||'',end:$('#temperatureChartEnd')?.value||''};
  const common={name:protocol.object||'Испытание обмотки',protocol,phaseData,coolingPoints,plotPoints:EA_TEMP_UI.lastThermalRows||[],shutdownAt:$('#temperatureShutdownAt')?.value||'',threshold:$('#temperatureThreshold')?.value||'',coolingModel:$('#temperatureCoolingModel')?.value||EA_TEMP_UI.coolingModel,coolingMinimumR2:$('#temperatureCoolingMinimumR2')?.value||EA_TEMP_UI.coolingMinimumR2,coolingMaxExtrapolationRatio:$('#temperatureCoolingMaxExtrapolationRatio')?.value||EA_TEMP_UI.coolingMaxExtrapolationRatio,coolingAmbientCelsius:$('#temperatureCoolingAmbient')?.value??EA_TEMP_UI.coolingAmbientCelsius,acceptLowCooling:EA_TEMP_UI.acceptLowCooling||{},acceptLowCoolingReason:EA_TEMP_UI.acceptLowCoolingReason||{},windingUncertainty:{method:$('#temperatureWindingUncertaintyMethod')?.value||EA_TEMP_UI.windingUncertaintyMethod,iterations:$('#temperatureWindingUncertaintyIterations')?.value||EA_TEMP_UI.windingUncertaintyIterations,seed:$('#temperatureWindingUncertaintySeed')?.value??EA_TEMP_UI.windingUncertaintySeed,coverageFactor:$('#temperatureWindingCoverageFactor')?.value||EA_TEMP_UI.windingCoverageFactor,coverageProbability:$('#temperatureWindingCoverageProbability')?.value||EA_TEMP_UI.windingCoverageProbability},chart,fits:EA_TEMP_UI.coolingFits||{}};
  return type==='winding-test'?{...common,phaseResults:EA_TEMP_UI.lastPhaseResults||[]}:common;
 }
 if(type==='correction'){
  const values={...cur.v};
  const results=[...document.querySelectorAll('#res .row')].map(row=>row.innerText.trim()).filter(Boolean);
  return{name:protocol.object||'Коррекция сопротивления',protocol,values,results,calculation:EA_TEMP_UI.lastCorrectionResult||null};
 }
 throw new RangeError('Неизвестный тип температурной записи.');
}
function temperatureSaveRecord(type){
 const record=window.EATemperatureData.save(type,temperatureRecordData(type));
 temperatureWorkflowNotice(`Запись «${record.data.name}» сохранена на этом устройстве.`);
 temperatureRefreshHistory();
}
function temperatureRefreshHistory(){
 const old=document.querySelector('.temperature-history');
 if(old){const html=temperatureSavedRecordsPanel(temperatureWorkflowTypes());if(html)old.outerHTML=html}
}
function temperatureLoadRecord(record){
 if(record.type==='correction'){
  if(cur.id!=='resistance_temperature_correction')throw new Error('Эта запись относится к другому расчёту.');
  if(!record.data.values||typeof record.data.values!=='object'||Array.isArray(record.data.values))throw new Error('В записи отсутствует снимок входных данных коррекции.');
  cur.v={...cur.v,...record.data.values};
  for(const[key,value]of Object.entries(record.data.values||{})){const field=$(`#panel [data-k="${key}"]`);if(field)field.value=String(value??'')}
 }else if(record.type==='experiment'){
  if(cur.id!=='resistance_tcr_two_point')throw new Error('Эта запись относится к другому расчёту.');
  if(!Array.isArray(record.data.points))throw new Error('В записи отсутствуют точки TCR.');
  EA_TEMP_UI.tcrPoints=(record.data.points||[]).map((point,index)=>({...point,id:point.id||`p${index+1}`}));if(!EA_TEMP_UI.tcrPoints.length)EA_TEMP_UI.tcrPoints=[{id:'p1'},{id:'p2'}];
  const metadata=record.data.metadata||{};
  cur.v.material=metadata.material||'';
  cur.v.source=metadata.source||'';
  const fields={temperatureExperimentName:'name',temperatureExperimentMaterial:'material',temperatureExperimentGrade:'grade',temperatureExperimentMaker:'manufacturer',temperatureExperimentGeometry:'geometry',temperatureExperimentMeter:'meter',temperatureExperimentCurrent:'currentA',temperatureExperimentConditions:'conditions',temperatureTcrReference:'referenceTemperature'};
  for(const[id,key]of Object.entries(fields)){const input=$('#'+id);if(input)input.value=String(metadata[key]??'')}
  cur.v.experimentMaterialChoice=metadata.materialChoice||'';
  cur.v.experimentMethod=metadata.method||'';
 }else if(record.type==='winding-test'||record.type==='thermal-series'){
  if(cur.id!=='winding_temperature_resistance')throw new Error('Эта запись относится к другому расчёту.');
  if(!Array.isArray(record.data.phaseData)||!Array.isArray(record.data.coolingPoints))throw new Error('В записи отсутствуют фазовые данные или точки охлаждения.');
  EA_TEMP_UI.phaseData=Object.fromEntries((record.data.phaseData||[]).map(phase=>[phase.phase,phase]));
  EA_TEMP_UI.coolingPoints=(record.data.coolingPoints||[]).map((point,index)=>({...point,id:point.id||`c${index+1}`}));if(!EA_TEMP_UI.coolingPoints.length)EA_TEMP_UI.coolingPoints=Array.from({length:5},(_,i)=>({id:`c${i+1}`}));
  EA_TEMP_UI.shutdownAt=record.data.shutdownAt||'';EA_TEMP_UI.threshold=record.data.threshold||'';
  EA_TEMP_UI.coolingModel=record.data.coolingModel||'fixed';EA_TEMP_UI.coolingMinimumR2=record.data.coolingMinimumR2??.95;EA_TEMP_UI.coolingMaxExtrapolationRatio=record.data.coolingMaxExtrapolationRatio??1;EA_TEMP_UI.coolingAmbientCelsius=record.data.coolingAmbientCelsius||'';EA_TEMP_UI.acceptLowCooling=record.data.acceptLowCooling||{};EA_TEMP_UI.acceptLowCoolingReason=record.data.acceptLowCoolingReason||{};
  EA_TEMP_UI.windingUncertaintyMethod=record.data.windingUncertainty?.method||'auto';EA_TEMP_UI.windingUncertaintyIterations=record.data.windingUncertainty?.iterations||100000;EA_TEMP_UI.windingUncertaintySeed=record.data.windingUncertainty?.seed??1;EA_TEMP_UI.windingCoverageFactor=record.data.windingUncertainty?.coverageFactor??2;EA_TEMP_UI.windingCoverageProbability=record.data.windingUncertainty?.coverageProbability??.95;
  EA_TEMP_UI.chartMetric=record.data.chart?.metric||'temperature';EA_TEMP_UI.chartStart=record.data.chart?.start||'';EA_TEMP_UI.chartEnd=record.data.chart?.end||'';
 }else throw new Error('Тип этой записи не поддерживается в текущем расчёте.');
 temperatureSetProtocol(record.data.protocol);
 render();
 temperatureWorkflowNotice(`Загружена запись «${record.data.name||record.type}».`);
}
function temperatureRecordStatus(record){
 const data=record.data||{},warnings=[];
 let level='ok';
 const add=(message,severity='warn')=>{if(!message)return;warnings.push(message);if(severity==='bad')level='bad';else if(level==='ok')level='warn'};
 if(record.type==='correction'&&data.calculation){
  const calc=data.calculation;
  if(calc.materialRangeStatus==='unverified')add('Диапазон применимости материала не подтверждён.');
  if(calc.materialRangeStatus==='outside-confirmed-range')add('Материал вне подтверждённого температурного диапазона; применена экстраполяция.');
  (calc.materialRangeWarnings||[]).forEach(message=>add(message));
  if(calc.materialTableAssumption==='exact-values')add('Табличные значения приняты точными; неопределённость материала не задана.');
  if(calc.uncertainty?.method==='monte-carlo'){
   if(!calc.uncertainty.converged)add('Сходимость Монте-Карло не подтверждена.','bad');
   (calc.uncertainty.correlationWarnings||[]).forEach(message=>add(message));
  }
 }
 if(record.type==='winding-test'||record.type==='thermal-series'){
  Object.values(data.fits||{}).forEach(fit=>{
   if(!fit||typeof fit!=='object')return;
   const phase=fit.phase?`Охлаждение ${fit.phase}: `:'Охлаждение: ';
   if(fit.error){add(`${phase}${fit.error}`);return}
   if(fit.acceptedAutomatically===false){
    add(`${phase}автоматическое принятие запрещено${fit.refusalReasons?.length?` (${fit.refusalReasons.join(' ')})`:''}`,'bad');
   }else if(fit.quality&&fit.quality!=='good'){
    add(`${phase}качество ${fit.qualityLabel||fit.quality}.`);
   }
  });
 }
 if(record.type==='experiment'&&data.result?.error)add(`Эксперимент: ${data.result.error}`,'bad');
 return{level,label:level==='ok'?'Проверено':level==='bad'?'Есть предупреждения':'Требует проверки',warnings};
}
function temperatureSavedRecordsPanel(types){
 const store=window.EATemperatureData;if(!store)return '';
 let records;
 try{records=types.flatMap(type=>store.list(type)).sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt))}catch(error){return `<p class="row bad" role="alert">Ошибка чтения истории: ${normEsc(error.message)}</p>`}
 return `<details class="temperature-history"><summary><b>Сохранённые испытания и протоколы (${records.length})</b></summary>${records.length?records.map(record=>{const canCompare=record.type==='thermal-series'||record.type==='winding-test',selected=EA_TEMP_UI.chartRecordIds.includes(record.id),status=temperatureRecordStatus(record);return `<article class="row"><span><b>${normEsc(record.data.name||record.data.protocol?.object||record.type)}</b><br><small>${normEsc(record.updatedAt)} · ${record.data.points?.length||record.data.coolingPoints?.length||0} измерений</small><br><small class="${status.level==='bad'?'bad':status.level==='warn'?'warn':'ok'}">${normEsc(status.label)}${status.warnings.length?`: ${normEsc(status.warnings.join(' '))}`:''}</small></span><span style="display:flex;gap:4px;flex-wrap:wrap"><button type="button" data-temp-load="${normEsc(record.id)}">Загрузить</button>${canCompare?`<button type="button" data-temp-compare="${normEsc(record.id)}" aria-pressed="${selected}">${selected?'Убрать с графика':'Сравнить на графике'}</button>`:''}<button type="button" data-temp-csv="${normEsc(record.id)}">CSV</button><button type="button" data-temp-print="${normEsc(record.id)}">Протокол / PDF</button><button type="button" data-temp-delete="${normEsc(record.id)}" aria-label="Удалить ${normEsc(record.data.name||record.id)}">Удалить</button></span></article>`}).join(''):'<p class="th">Сохранённых записей пока нет.</p>'}<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px"><button type="button" id="temperatureDataExport">Экспортировать все данные JSON</button><button type="button" id="temperatureDataImport">Импортировать данные JSON</button><input id="temperatureDataFile" type="file" accept="application/json,.json" style="display:none"></div></details>`;
}
function temperatureTcrTable(){
 const rows=EA_TEMP_UI.tcrPoints;
 return `<div style="overflow:auto"><table class="temperature-table" style="width:100%;min-width:880px;border-collapse:collapse"><thead><tr><th>№</th><th>T</th><th>Ед.</th><th>R</th><th>Ед.</th><th>Время</th><th>Состояние / комментарий</th><th>Исключить</th><th>Причина исключения</th><th></th></tr></thead><tbody>${rows.map((row,index)=>`<tr data-temp-row="${normEsc(row.id)}"><td>${index+1}</td><td><input data-temp-field="temperature" type="text" inputmode="decimal" value="${normEsc(row.temperature||'')}" aria-label="Температура точки ${index+1}"></td><td><select data-temp-field="temperatureUnit" aria-label="Единица температуры точки ${index+1}"><option${(row.temperatureUnit||'°C')==='°C'?' selected':''}>°C</option><option${row.temperatureUnit==='K'?' selected':''}>K</option></select></td><td><input data-temp-field="resistance" type="text" inputmode="decimal" value="${normEsc(row.resistance||'')}" aria-label="Сопротивление точки ${index+1}"></td><td><select data-temp-field="resistanceUnit" aria-label="Единица сопротивления точки ${index+1}">${['мкОм','мОм','Ом','кОм','МОм'].map(unit=>`<option${(row.resistanceUnit||'Ом')===unit?' selected':''}>${unit}</option>`).join('')}</select></td><td><input data-temp-field="measuredAt" type="datetime-local" value="${normEsc(row.measuredAt||'')}" aria-label="Время точки ${index+1}"></td><td><input data-temp-field="comment" type="text" value="${normEsc(row.comment||'')}" aria-label="Комментарий к точке ${index+1}"><input data-temp-field="sampleState" type="text" placeholder="Состояние образца" value="${normEsc(row.sampleState||'')}" aria-label="Состояние образца ${index+1}"></td><td><input data-temp-field="excluded" type="checkbox"${row.excluded?' checked':''} aria-label="Исключить точку ${index+1}"></td><td><input data-temp-field="exclusionReason" type="text" value="${normEsc(row.exclusionReason||'')}" placeholder="Обязательно при исключении" aria-label="Причина исключения точки ${index+1}"></td><td><button type="button" data-temp-remove="${normEsc(row.id)}" aria-label="Удалить измерение ${index+1}">×</button></td></tr>`).join('')}</tbody></table></div>`;
}
function temperatureTcrMeta(){
 const value=id=>normEsc($('#'+id)?.value||'');
 const selected=cur?.v?.experimentMaterialChoice||'';
 const selectedMethod=cur?.v?.experimentMethod||'';
 const methodOptions=[['','Не указана'],['two-wire','Двухпроводное измерение'],['four-wire','Четырёхпроводное измерение (Кельвина)'],['bridge','Мостовой метод'],['controlled','Температурная камера / термостатирование'],['other','Другое']];
 return `<details style="margin:10px 0"><summary><b>Образец и условия эксперимента (дополнительные сведения)</b></summary><p class="th">Заполняйте только известные параметры. Тип измерения, источник и условия полезны для воспроизводимости, но не обязательны для расчёта по введённым точкам.</p><div class="fields"><label>Название эксперимента<input id="temperatureExperimentName" type="text" value="${value('temperatureExperimentName')}"></label><label>Материал / образец<select id="temperatureExperimentMaterialSelect">${temperatureMaterialChoices(selected)}</select><input id="temperatureExperimentMaterial" type="text" value="${value('temperatureExperimentMaterial')}" placeholder="Выбор или ручной ввод"></label><label>Марка<input id="temperatureExperimentGrade" type="text" value="${value('temperatureExperimentGrade')}"></label><label>Производитель<input id="temperatureExperimentMaker" type="text" value="${value('temperatureExperimentMaker')}"></label><label>Геометрия образца<input id="temperatureExperimentGeometry" type="text" value="${value('temperatureExperimentGeometry')}"></label><label>Метод измерения<select id="temperatureExperimentMethod">${methodOptions.map(([id,label])=>`<option value="${id}"${selectedMethod===id?' selected':''}>${label}</option>`).join('')}</select></label><label>Прибор / источник сведений<input id="temperatureExperimentMeter" type="text" value="${value('temperatureExperimentMeter')}" placeholder="Необязательно: тип, модель или документ"></label><label>Измерительный ток (А)<input id="temperatureExperimentCurrent" type="text" inputmode="decimal" value="${value('temperatureExperimentCurrent')}"></label><label>Дополнительные условия / комментарий<input id="temperatureExperimentConditions" type="text" value="${value('temperatureExperimentConditions')}" placeholder="Необязательно"></label><label>Опорная температура Tref (°C)<input id="temperatureTcrReference" type="text" inputmode="decimal" value="${value('temperatureTcrReference')||'20'}"></label></div></details>`;
}
function temperatureTcrPointData(includeEmpty=false){
 return [...document.querySelectorAll('#temperatureTcrTable [data-temp-row]')].map(tr=>{const get=field=>tr.querySelector(`[data-temp-field="${field}"]`);return{id:tr.dataset.tempRow,temperature:get('temperature').value,temperatureUnit:get('temperatureUnit').value,resistance:get('resistance').value,resistanceUnit:get('resistanceUnit').value,measuredAt:get('measuredAt').value,comment:get('comment').value,sampleState:get('sampleState').value,excluded:get('excluded').checked,exclusionReason:get('exclusionReason').value}}).filter(row=>includeEmpty||String(row.temperature).trim()!==''||String(row.resistance).trim()!=='')}
function temperatureRegression(points, referenceTemperature){
 const valid=points.filter(point=>String(point.temperature).trim()!==''&&String(point.resistance).trim()!=='');
 if(valid.length!==points.length)throw new RangeError('Заполните и температуру, и сопротивление в каждой начатой строке.');
 if(valid.some(point=>point.excluded&&!point.exclusionReason.trim()))throw new RangeError('Для каждой исключённой точки укажите причину; исходная точка остаётся в протоколе.');
 const converted=valid.map(point=>({...point,temperature:Number(point.temperature),resistance:Number(point.resistance)}));
 const included=converted.filter(point=>!point.excluded);
 if(included.length===2)return{type:'two-point',result:window.EATemperatureResistance.twoPointTcr(included),points:converted};
 if(included.length<3)throw new RangeError('Нужно не менее двух включённых точек; для регрессии — не менее трёх.');
 const excludedIds=converted.filter(point=>point.excluded).map(point=>point.id);
 return{type:'regression',result:window.EATemperatureResistance.multiPointTcr(converted,Number(referenceTemperature),excludedIds),points:converted};
}
function temperatureRegressionChart(points,result){
 const included=points.filter(point=>!point.excluded);
 if(included.length<2)return '';
 const W=720,H=280,pad=40,ts=included.map(point=>window.EATemperatureResistance.temperatureToCelsius(point.temperature,point.temperatureUnit)),rs=included.map(point=>window.EATemperatureResistance.resistanceToOhm(point.resistance,point.resistanceUnit)),tmin=Math.min(...ts),tmax=Math.max(...ts),rmin=Math.min(...rs),rmax=Math.max(...rs),spanT=tmax-tmin||1,spanR=rmax-rmin||1;
 const x=t=>pad+(t-tmin)/spanT*(W-2*pad),y=r=>H-pad-(r-rmin)/spanR*(H-2*pad);
 const regression=result.type==='regression'?result.result:null;
 const line=regression?`<line x1="${x(tmin)}" y1="${y(regression.referenceResistanceOhm+regression.slopeOhmPerCelsius*(tmin-regression.referenceTemperatureCelsius))}" x2="${x(tmax)}" y2="${y(regression.referenceResistanceOhm+regression.slopeOhmPerCelsius*(tmax-regression.referenceTemperatureCelsius))}" stroke="#2f7de1" stroke-width="2"/>`:`<line x1="${x(ts[0])}" y1="${y(rs[0])}" x2="${x(ts[1])}" y2="${y(rs[1])}" stroke="#2f7de1" stroke-width="2"/>`;
 return `<div class="temperature-chart"><svg id="temperatureTcrChart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Экспериментальные точки и линейная аппроксимация"><path d="M${pad} ${pad}V${H-pad}H${W-pad}" fill="none" stroke="currentColor"/><text x="${W/2}" y="${H-6}" text-anchor="middle" fill="currentColor">Температура, °C</text><text x="12" y="${H/2}" transform="rotate(-90 12 ${H/2})" text-anchor="middle" fill="currentColor">Сопротивление, Ом</text>${line}${points.map(point=>{const temp=window.EATemperatureResistance.temperatureToCelsius(point.temperature,point.temperatureUnit),resistance=window.EATemperatureResistance.resistanceToOhm(point.resistance,point.resistanceUnit);return `<circle cx="${x(temp)}" cy="${y(resistance)}" r="5" fill="${point.excluded?'#d0342c':'#2f7de1'}"><title>${normEsc(point.id)}: ${temp} °C, ${resistance} Ω${point.excluded?' — исключена, сохранена':''}</title></circle>`}).join('')}</svg><button type="button" id="temperatureTcrSvg">Экспорт графика SVG</button></div>`;
}
function temperaturePhaseTable(){
 return `<div style="overflow:auto"><table class="temperature-table" style="width:100%;min-width:1300px;border-collapse:collapse"><thead><tr><th>Обмотка / фаза</th><th>Идентификатор</th><th>Материал / тип</th><th>R холодное, Ом</th><th>T холодное, °C</th><th>K, °C</th><th>Основание K</th><th>Источник / методика K</th><th>R горячее, Ом</th><th>u(Rхол), Ом</th><th>u(Rгор), Ом</th><th>u(Tхол), °C</th><th>u(K), °C</th><th>Время измерения</th></tr></thead><tbody>${EA_TEMP_UI.phaseNames.map(phase=>{const data=EA_TEMP_UI.phaseData?.[phase]||{},choice=data.materialChoice||'';return `<tr data-temp-phase="${normEsc(phase)}"><th>${normEsc(phase)}</th><td><input data-phase-field="windingId" value="${normEsc(data.windingId||phase)}"></td><td><select data-phase-field="materialChoice" aria-label="Материал обмотки ${normEsc(phase)}">${temperatureMaterialChoices(choice)}</select><input data-phase-field="material" value="${normEsc(data.material||'')}" placeholder="Выбор или ручной ввод"></td><td><input data-phase-field="coldResistance" type="text" inputmode="decimal" value="${normEsc(data.coldResistance||'')}"></td><td><input data-phase-field="coldTemperature" type="text" inputmode="decimal" value="${normEsc(data.coldTemperature||'')}"></td><td><input data-phase-field="materialConstantCelsius" type="text" inputmode="decimal" value="${normEsc(data.materialConstantCelsius||'')}"></td><td><select data-phase-field="constantMethod" aria-label="Основание константы K для фазы ${normEsc(phase)}">${temperatureWindingMethodOptions(data.constantMethod||'')}</select></td><td><input data-phase-field="constantSource" value="${normEsc(data.constantSource||'')}" placeholder="Документ, пункт или причина"></td><td><input data-phase-field="hotResistance" type="text" inputmode="decimal" value="${normEsc(data.hotResistance||'')}"></td>${[['uColdResistance','u(Rхол)'],['uHotResistance','u(Rгор)'],['uColdTemperature','u(Tхол)'],['uMaterialConstant','u(K)']].map(([field,label])=>`<td><input data-phase-field="${field}" type="text" inputmode="decimal" value="${normEsc(data[field]||'')}" aria-label="${label} фазы ${normEsc(phase)}"></td>`).join('')}<td><input data-phase-field="measuredAt" type="datetime-local" value="${normEsc(data.measuredAt||'')}"></td></tr>`}).join('')}</tbody></table></div><div class="fields"><label>Метод неопределённости обмотки<select id="temperatureWindingUncertaintyMethod"><option value="auto"${EA_TEMP_UI.windingUncertaintyMethod==='auto'?' selected':''}>Автоматический (Монте-Карло для нелинейной формулы)</option><option value="monte-carlo"${EA_TEMP_UI.windingUncertaintyMethod==='monte-carlo'?' selected':''}>Монте-Карло</option><option value="gum"${EA_TEMP_UI.windingUncertaintyMethod==='gum'?' selected':''}>GUM (линеаризация)</option></select></label><label>Число итераций Монте-Карло<input id="temperatureWindingUncertaintyIterations" type="number" min="10000" max="1000000" step="10000" value="${EA_TEMP_UI.windingUncertaintyIterations}"></label><label>Seed Монте-Карло<input id="temperatureWindingUncertaintySeed" type="number" min="0" step="1" value="${EA_TEMP_UI.windingUncertaintySeed}"></label><label>Коэффициент охвата k<input id="temperatureWindingCoverageFactor" type="number" min="0.1" step="0.1" value="${EA_TEMP_UI.windingCoverageFactor}"></label><label>Вероятность охвата (Монте-Карло)<input id="temperatureWindingCoverageProbability" type="number" min="0.5" max="0.999" step="0.01" value="${EA_TEMP_UI.windingCoverageProbability}"></label></div><p class="th">K можно ввести вручную или выбрать типовое значение для меди/алюминия. Типовые значения предварительные; указывайте источник. Неопределённости u вводятся как стандартные значения; метод Монте-Карло воспроизводим по seed, GUM — линейное распространение с ковариациями, если они заданы через API.</p>`;
}
function temperatureCoolingTable(){
 return `<div style="overflow:auto"><table class="temperature-table" style="width:100%;min-width:780px;border-collapse:collapse"><thead><tr><th>Фаза / точка</th><th>Время после отключения, с</th><th>Температура, °C (необязательно)</th><th>Сопротивление, Ом</th><th>Временная метка</th><th>Комментарий</th><th></th></tr></thead><tbody>${EA_TEMP_UI.coolingPoints.map((point,index)=>`<tr data-temp-cooling="${normEsc(point.id)}"><td><select data-cooling-field="phase" aria-label="Фаза точки охлаждения">${EA_TEMP_UI.phaseNames.map(phase=>`<option${(point.phase||'U')===phase?' selected':''}>${normEsc(phase)}</option>`).join('')}</select></td><td><input data-cooling-field="timeSeconds" type="text" inputmode="decimal" value="${normEsc(point.timeSeconds||'')}" aria-label="Время после отключения ${index+1}"></td><td><input data-cooling-field="temperature" type="text" inputmode="decimal" value="${normEsc(point.temperature||'')}" aria-label="Температура точки охлаждения ${index+1}"></td><td><input data-cooling-field="resistance" type="text" inputmode="decimal" value="${normEsc(point.resistance||'')}" aria-label="Сопротивление точки охлаждения ${index+1}"></td><td><input data-cooling-field="measuredAt" type="datetime-local" value="${normEsc(point.measuredAt||'')}" aria-label="Временная метка ${index+1}"></td><td><input data-cooling-field="comment" value="${normEsc(point.comment||'')}" aria-label="Комментарий точки охлаждения ${index+1}"></td><td><button type="button" data-cooling-remove="${normEsc(point.id)}" aria-label="Удалить точку охлаждения ${index+1}">×</button></td></tr>`).join('')}</tbody></table></div>`;
}
function temperatureCoolingData(includeEmpty=false){
 return [...document.querySelectorAll('#temperatureCoolingTable [data-temp-cooling]')].map(tr=>{const get=field=>tr.querySelector(`[data-cooling-field="${field}"]`);return{id:tr.dataset.tempCooling,phase:get('phase').value,timeSeconds:get('timeSeconds').value,temperature:get('temperature').value,resistance:get('resistance').value,measuredAt:get('measuredAt').value,comment:get('comment').value}}).filter(row=>includeEmpty||String(row.timeSeconds).trim()!==''||String(row.temperature).trim()!==''||String(row.resistance).trim()!=='')}
function temperatureWindingPhaseData(){
 return [...document.querySelectorAll('#temperatureWindingTable [data-temp-phase]')].map(tr=>{const get=field=>tr.querySelector(`[data-phase-field="${field}"]`);return{phase:tr.dataset.tempPhase,...Object.fromEntries(['windingId','materialChoice','material','coldResistance','coldTemperature','materialConstantCelsius','constantMethod','constantSource','hotResistance','uColdResistance','uHotResistance','uColdTemperature','uMaterialConstant','measuredAt'].map(field=>[field,get(field).value]))}})
}
function temperatureUncertaintyPanel(covariances){
 const uncertaintyFields=[['uResistanceOhm','Стандартная неопределённость сопротивления (Ом)'],['uMeasuredCelsius','Стандартная неопределённость температуры измерения (°C)'],['uReferenceCelsius','Стандартная неопределённость опорной температуры (°C)'],['uCoefficient','Стандартная неопределённость α/TCR (в единице коэффициента)'],['uBeta','Стандартная неопределённость β (1/°C²)'],['uGamma','Стандартная неопределённость γ (1/°C³)']];
 const distributionFields=[['resistance','R'],['measuredTemperature','Tизм'],['referenceTemperature','Tref'],['alpha','α/TCR'],['beta','β'],['gamma','γ']];
 const distribution=key=>EA_TEMP_UI.distributions[key]||'normal';
 const distributions=distributionFields.map(([key,label])=>`<label>Распределение ${label}<select data-temperature-distribution="${key}">${[['normal','Нормальное'],['uniform','Равномерное'],['rectangular','Прямоугольное'],['custom','Пользовательское']].map(([value,title])=>`<option value="${value}"${distribution(key)===value?' selected':''}>${title}</option>`).join('')}</select></label>`).join('');
 return `<details style="margin:12px 0"><summary><b>Бюджет неопределённости</b> — расширенные входы</summary><p class="th">Компоненты вводятся как стандартные неопределённости. Автоматический режим применяет аналитическое распространение GUM для линейной модели и Монте-Карло для нелинейных; метод можно переключить вручную. Не вводите одну составляющую дважды.</p><div class="fields"><label>Метод расчёта<select id="temperatureUncertaintyMethod"><option value="auto"${EA_TEMP_UI.uncertaintyMethod==='auto'?' selected':''}>Автоматически по модели</option><option value="gum"${EA_TEMP_UI.uncertaintyMethod==='gum'?' selected':''}>Аналитический GUM</option><option value="monte-carlo"${EA_TEMP_UI.uncertaintyMethod==='monte-carlo'?' selected':''}>Монте-Карло</option></select></label><label>Итерации Монте-Карло (10 000–1 000 000)<input id="temperatureUncertaintyIterations" type="number" min="10000" max="1000000" step="1000" value="${EA_TEMP_UI.uncertaintyIterations}"></label><label>Seed (0…4 294 967 295)<input id="temperatureUncertaintySeed" type="number" min="0" max="4294967295" step="1" value="${EA_TEMP_UI.uncertaintySeed}"></label><label>Вероятность интервала охвата<input id="temperatureCoverageProbability" type="number" min="0.5" max="0.9999" step="0.01" value="${EA_TEMP_UI.coverageProbability}"></label>${uncertaintyFields.map(([key,label])=>`<label>${label}<input type="text" inputmode="decimal" data-temperature-uncertainty="${key}" value="${EA_TEMP_UI.uncertainty?.[key]??0}"></label>`).join('')}<label>Коэффициент охвата k для U<input type="text" inputmode="decimal" data-temperature-uncertainty="coverageFactor" value="${EA_TEMP_UI.uncertainty?.coverageFactor??2}"></label>${distributions}</div><label>Пользовательские распределения (JSON; по умолчанию value — стандартизованное смещение в единицах стандартной неопределённости, weight — вероятность, сумма весов = 1; для абсолютных значений задайте "mode":"physical")<textarea id="temperatureCustomDistributions" rows="3" placeholder='{"resistance":[{"value":-1,"weight":0.5},{"value":1,"weight":0.5}]}'></textarea></label><details><summary>Ковариации входов (единицы — произведение единиц входов)</summary><div class="fields">${covariances.map(([key,label])=>`<label>${label}<input type="text" inputmode="decimal" data-temperature-covariance="${key}" value="${EA_TEMP_UI.covariances?.[key]??0}"></label>`).join('')}</div><p class="th">Ковариационная матрица проверяется на симметричность, допустимые парные ковариации и положительную полуопределённость. Для Монте-Карло корреляции строятся из этих ковариаций и стандартных неопределённостей.</p></details><p class="th">Результат включает uc, U=k·uc, относительную неопределённость и 95%-й интервал Монте-Карло. Сходимость проверяется по пакетам и не предполагается только на основании числа итераций.</p></details>`;
}
function temperatureWorkflowPanel(t){
 if(t.id==='resistance_tcr_two_point')return `<section id="temperatureTcrWorkflow" style="border-top:1px solid var(--bd);margin-top:14px;padding-top:12px"><h3>Многоточечный эксперимент и проверка линейности</h3><p class="th">Все исходные точки сохраняются. Исключённые точки не удаляются и требуют причины. Две точки дают только коэффициент без статистической оценки.</p>${temperatureTcrMeta()}<div style="display:flex;gap:8px;flex-wrap:wrap;margin:8px 0"><button type="button" id="temperatureTcrAdd">Добавить измерение</button><button type="button" class="p" id="temperatureTcrSave">Сохранить эксперимент и протокол</button><button type="button" id="temperatureTcrCsv">Экспорт измерений CSV</button></div><div id="temperatureTcrTable">${temperatureTcrTable()}</div><div id="temperatureTcrResult" aria-live="polite"></div></section>${temperatureCommonProtocolPanel()}${temperatureSavedRecordsPanel(['experiment'])}`;
 if(t.id==='winding_temperature_resistance')return `<section id="temperatureWindingWorkflow" style="border-top:1px solid var(--bd);margin-top:14px;padding-top:12px"><h3>Фазы обмотки и охлаждение после отключения</h3><p class="th">Введите отдельные холодные/горячие сопротивления для каждой фазы и документированную константу K. Не используйте одно среднее значение вместо измерений фаз.</p><div id="temperatureWindingTable">${temperaturePhaseTable()}</div><div style="display:flex;gap:8px;flex-wrap:wrap;margin:8px 0"><button type="button" class="p" id="temperatureWindingSave">Сохранить испытание и протокол</button><label>Отключение, дата/время<input id="temperatureShutdownAt" type="datetime-local" value="${normEsc(EA_TEMP_UI.shutdownAt||'')}"></label><label>Порог температуры, °C<input id="temperatureThreshold" type="text" inputmode="decimal" value="${normEsc(EA_TEMP_UI.threshold||'')}"></label><label>Температура окружающей среды, °C<input id="temperatureCoolingAmbient" type="text" inputmode="decimal" value="${normEsc(EA_TEMP_UI.coolingAmbientCelsius||'')}" placeholder="Необязательно"></label></div><h4>Измерения при охлаждении (время в секундах от отключения)</h4><div class="fields"><label>Модель охлаждения<select id="temperatureCoolingModel"><option value="fixed"${EA_TEMP_UI.coolingModel==='fixed'?' selected':''}>Фиксированное холодное сопротивление</option><option value="free-asymptote"${EA_TEMP_UI.coolingModel==='free-asymptote'?' selected':''}>Свободная асимптота R∞ + A·exp(−k·t)</option></select></label><label>Минимальный порог R²<input id="temperatureCoolingMinimumR2" type="number" min="0.9" max="1" step="0.01" value="${normEsc(EA_TEMP_UI.coolingMinimumR2)}"></label></div><details style="margin:8px 0"><summary><b>Расширенные настройки охлаждения</b></summary><div class="fields"><label>Максимальное отношение расстояния экстраполяции<input id="temperatureCoolingMaxExtrapolationRatio" type="number" min="0" max="10" step="0.05" value="${normEsc(EA_TEMP_UI.coolingMaxExtrapolationRatio)}"></label></div><p class="th">Порог задаёт допустимое отношение расстояния от первой точки до момента отключения к длительности измеренного участка. Значение по умолчанию — 1; это инженерный критерий проекта, а не универсальный нормативный предел. Оценка u(R₀) учитывает только остатки регрессии: неопределённости прибора, холодного сопротивления, температуры и тепловой модели в неё не входят.</p></details><p class="th">Фиксированная модель требует минимум 4 точки; свободная асимптота — минимум 5 точек на фазу. Автоматическое принятие экстраполяции возможно только при R² не ниже заданного порога (по умолчанию 0,95), не менее 5 точках, физически достоверных параметрах, отсутствии критических остатков, оценённой неопределённости и допустимом расстоянии экстраполяции. Иначе результат показывается с причиной отказа, а принять его можно только вручную.</p><div id="temperatureCoolingTable">${temperatureCoolingTable()}</div><button type="button" id="temperatureCoolingAdd">Добавить точку охлаждения</button><div id="temperatureCoolingResult" aria-live="polite"></div><h4>Графики временного ряда и фаз</h4><label>Параметр графика<select id="temperatureChartMetric"><option value="temperature"${EA_TEMP_UI.chartMetric==='temperature'?' selected':''}>Температура</option><option value="resistance"${EA_TEMP_UI.chartMetric==='resistance'?' selected':''}>Сопротивление</option><option value="normalized"${EA_TEMP_UI.chartMetric==='normalized'?' selected':''}>Сопротивление, приведённое к холодной температуре</option></select></label><label>Начало диапазона, с<input id="temperatureChartStart" type="text" inputmode="decimal" value="${normEsc(EA_TEMP_UI.chartStart)}"></label><label>Конец диапазона, с<input id="temperatureChartEnd" type="text" inputmode="decimal" value="${normEsc(EA_TEMP_UI.chartEnd)}"></label><div id="temperatureThermalChart" aria-live="polite"></div><div id="temperatureThermalAnalysis" aria-live="polite"></div><div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="p" id="temperatureThermalSave">Сохранить временной ряд</button><button type="button" id="temperatureThermalCsv">Экспорт временного ряда CSV</button><button type="button" id="temperatureThermalSvg">Экспорт графика SVG</button></div></section>${temperatureCommonProtocolPanel()}${temperatureSavedRecordsPanel(['winding-test','thermal-series'])}`;
 if(t.id==='resistance_temperature_correction'){
  const covariances=[['resistanceMeasuredTemperature','Cov(R,Tизм.), Ом·°C'],['resistanceReferenceTemperature','Cov(R,Tref), Ом·°C'],['resistanceAlpha','Cov(R,α), Ом/°C'],['resistanceBeta','Cov(R,β), Ом/°C²'],['resistanceGamma','Cov(R,γ), Ом/°C³'],['measuredReferenceTemperature','Cov(Tизм.,Tref), °C²'],['measuredTemperatureAlpha','Cov(Tизм.,α), 1'],['measuredTemperatureBeta','Cov(Tизм.,β), 1/°C'],['measuredTemperatureGamma','Cov(Tизм.,γ), 1/°C²'],['referenceTemperatureAlpha','Cov(Tref,α), 1'],['referenceTemperatureBeta','Cov(Tref,β), 1/°C'],['referenceTemperatureGamma','Cov(Tref,γ), 1/°C²'],['alphaBeta','Cov(α,β), 1/°C³'],['alphaGamma','Cov(α,γ), 1/°C⁴'],['betaGamma','Cov(β,γ), 1/°C⁵']];
  return `${temperatureUncertaintyPanel(covariances)}${temperatureCommonProtocolPanel()}<div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="p" id="temperatureCorrectionSave">Сохранить снимок коррекции и протокол</button></div>${temperatureSavedRecordsPanel(['correction'])}`;
 }
 return '';
}
function temperatureDownload(name,content,type){
 const blob=new Blob([content],{type}),url=URL.createObjectURL(blob),anchor=document.createElement('a');anchor.href=url;anchor.download=name;document.body.appendChild(anchor);anchor.click();anchor.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function temperatureCsv(rows){
 const quote=value=>'"'+String(value??'').replace(/"/g,'""')+'"';
 return '\uFEFF'+rows.map(row=>row.map(quote).join(';')).join('\r\n');
}
function temperatureRecordCsv(record){
 const data=record.data,protocol=data.protocol||{};
 const points=data.points||data.plotPoints||data.coolingPoints||data.measurements||[];
 const keys=[...new Set(points.flatMap(point=>Object.keys(point)))];
 const status=temperatureRecordStatus(record);
 const diagnostics=[];
 if(record.type==='correction'&&data.calculation){
  const calc=data.calculation;
  diagnostics.push(['calculation_model',calc.modelType]);
  diagnostics.push(['material_range_status',calc.materialRangeStatus]);
  diagnostics.push(['material_range_source',calc.materialRange?.source]);
  diagnostics.push(['material_range_min_C',calc.materialRange?.minTemperatureC]);
  diagnostics.push(['material_range_max_C',calc.materialRange?.maxTemperatureC]);
  diagnostics.push(['material_table_assumption',calc.materialTableAssumption]);
  (calc.materialRangeWarnings||[]).forEach((message,index)=>diagnostics.push([`material_range_warning_${index+1}`,message]));
  if(calc.uncertainty){
   const u=calc.uncertainty;
   diagnostics.push(['uncertainty_method',u.method]);
   diagnostics.push(['standard_uncertainty_ohm',u.standardUncertaintyOhm]);
   diagnostics.push(['expanded_uncertainty_ohm',u.expandedUncertaintyOhm??u.expandedUncertainty]);
   if(u.method==='monte-carlo'){
    diagnostics.push(['monte_carlo_iterations',u.iterations]);
    diagnostics.push(['monte_carlo_seed',u.seed]);
    diagnostics.push(['monte_carlo_rejected_samples',u.rejectedSamples]);
    diagnostics.push(['monte_carlo_rejected_fraction',u.rejectedFraction]);
    diagnostics.push(['monte_carlo_converged',u.converged]);
    diagnostics.push(['correlation_method',u.correlationMethod]);
    diagnostics.push(['target_correlations',JSON.stringify(u.targetCorrelations)]);
    diagnostics.push(['actual_correlations',JSON.stringify(u.actualCorrelations)]);
    (u.correlationWarnings||[]).forEach((message,index)=>diagnostics.push([`correlation_warning_${index+1}`,message]));
    (u.distributions||[]).forEach((distribution,index)=>diagnostics.push([`distribution_${index+1}`,JSON.stringify(distribution)]));
   }
  }
 }
 if(record.type==='winding-test'||record.type==='thermal-series'){
  Object.values(data.fits||{}).forEach(fit=>{
   if(!fit||typeof fit!=='object')return;
   const prefix=`cooling_${fit.phase||'unknown'}`;
   if(fit.error){diagnostics.push([`${prefix}_error`,fit.error]);return}
   diagnostics.push([`${prefix}_model`,fit.modelType]);
   diagnostics.push([`${prefix}_r_squared`,fit.rSquared]);
   diagnostics.push([`${prefix}_minimum_r_squared`,fit.minimumR2]);
   diagnostics.push([`${prefix}_quality`,fit.quality]);
   diagnostics.push([`${prefix}_quality_label`,fit.qualityLabel]);
   diagnostics.push([`${prefix}_accepted_automatically`,fit.acceptedAutomatically]);
   diagnostics.push([`${prefix}_accepted_by_user`,fit.acceptedByUser]);
   diagnostics.push([`${prefix}_acceptance_justification`,fit.acceptanceJustification]);
   diagnostics.push([`${prefix}_acceptance_justification_missing`,fit.acceptanceJustificationMissing]);
   diagnostics.push([`${prefix}_uncertainty_basis`,fit.uncertaintyBasis]);
   diagnostics.push([`${prefix}_uncertainty_basis_note`,fit.uncertaintyBasisNote]);
   diagnostics.push([`${prefix}_extrapolation_distance_ratio`,fit.extrapolationDistanceRatio]);
   diagnostics.push([`${prefix}_max_extrapolation_ratio`,fit.maxExtrapolationRatio]);
   diagnostics.push([`${prefix}_standard_uncertainty_ohm`,fit.standardUncertaintyOhm]);
   (fit.refusalReasons||[]).forEach((message,index)=>diagnostics.push([`${prefix}_refusal_reason_${index+1}`,message]));
   (fit.qualityWarnings||[]).forEach((message,index)=>diagnostics.push([`${prefix}_warning_${index+1}`,message]));
   if(fit.residualDiagnostics)diagnostics.push([`${prefix}_residual_diagnostics`,JSON.stringify(fit.residualDiagnostics)]);
   if(fit.acceptanceGates)diagnostics.push([`${prefix}_acceptance_gates`,JSON.stringify(fit.acceptanceGates)]);
  });
 }
 diagnostics.push(['status_level',status.level]);
 diagnostics.push(['status_label',status.label]);
 (status.warnings||[]).forEach((message,index)=>diagnostics.push([`status_warning_${index+1}`,message]));
 return temperatureCsv([['record_id',record.id],['record_type',record.type],['created_at',record.createdAt],['object',protocol.object||''],[],['diagnostics'],...diagnostics,[],keys,...points.map(point=>keys.map(key=>point[key]))]);
}
function temperaturePrintRecord(record){
 const esc=normEsc,protocol=record.data.protocol||{},data=record.data,points=data.points||data.coolingPoints||data.measurements||[];
 const renderValue=(value,depth=0)=>{if(value===null||value===undefined)return '';if(typeof value!=='object')return esc(value);if(Array.isArray(value))return '<ul>'+value.map(item=>'<li>'+renderValue(item,depth+1)+'</li>').join('')+'</ul>';return '<table><tbody>'+Object.entries(value).map(([key,item])=>'<tr><th>'+esc(key)+'</th><td>'+renderValue(item,depth+1)+'</td></tr>').join('')+'</tbody></table>'};
 let graphHtml='';
 try{
  if(record.type==='experiment'&&Array.isArray(data.points)&&data.points.length>=2){
   const fit=temperatureRegression(data.points,data.metadata?.referenceTemperature||20);
   graphHtml=temperatureRegressionChart(fit.points,fit);
  }else if(Array.isArray(data.plotPoints)&&data.plotPoints.length>=2){
   graphHtml=temperatureChartSvg(data.chart?.metric||'temperature',data.plotPoints,data.chart?.start||'',data.chart?.end||'');
  }
 }catch(error){graphHtml=`<p class="warn">График не сформирован: ${esc(error.message)}</p>`}
 const popup=window.open('','_blank');if(!popup)throw new Error('Браузер заблокировал окно протокола; разрешите всплывающие окна для печати/PDF.');
 const popupHtml=`<!doctype html><html lang="ru"><meta charset="utf-8"><title>Протокол температурных измерений</title><style>body{font:14px/1.45 system-ui,sans-serif;max-width:900px;margin:24px auto;color:#111;overflow-wrap:anywhere}h1,h2{margin-bottom:8px}table{width:100%;border-collapse:collapse;margin:10px 0;table-layout:fixed}td,th{border:1px solid #999;padding:5px;text-align:left;vertical-align:top;overflow-wrap:anywhere}th{background:#eee}svg{display:block;width:100%;height:auto;max-height:70vh}button{padding:8px 14px}.warn{color:#8a4b00}@media print{button{display:none}body{margin:0;max-width:none}tr{break-inside:avoid}svg{max-height:240mm}}</style><h1>Протокол температурных измерений</h1><p>Запись ${esc(record.id)} · ${esc(record.createdAt)} · тип ${esc(record.type)}</p><h2>Объект и условия</h2>${renderValue(protocol)}<h2>Снимок эксперимента и расчёта</h2>${renderValue(data)}<h2>График</h2>${graphHtml||'<p>Для этой записи графические данные отсутствуют.</p>'}<h2>Исходные измерения (${points.length})</h2>${renderValue(points)}<button type="button" id="thermalPrint">Печать / сохранить в PDF</button></html>`;
 popup.document.write(popupHtml);
 popup.document.close();
 const printButton=popup.document.getElementById('thermalPrint');
 if(printButton)printButton.addEventListener('click',()=>popup.print());
 popup.setTimeout(()=>popup.print(),0);
}
function temperatureChartSvg(metric,rows,start='',end=''){
 const value=point=>{const raw=metric==='temperature'?point.temperature:metric==='normalized'?point.normalizedResistance:point.resistance;return raw===null||raw===undefined||String(raw).trim()===''?NaN:Number(raw)};
 if((start!==''&&!Number.isFinite(Number(start)))||(end!==''&&!Number.isFinite(Number(end)))||(start!==''&&end!==''&&Number(start)>Number(end)))return '<p class="row bad">Диапазон графика должен содержать конечные значения, начало не может быть позже конца.</p>';
 const filtered=rows.filter(point=>Number.isFinite(Number(point.timeSeconds))&&Number.isFinite(value(point))&&(start===''||Number(point.timeSeconds)>=Number(start))&&(end===''||Number(point.timeSeconds)<=Number(end)));
 if(filtered.length<2)return '<p class="th">Для выбранного графика нужно не менее двух корректных точек в диапазоне.</p>';
 const W=760,H=300,p=44,times=filtered.map(point=>Number(point.timeSeconds)),values=filtered.map(value),xmin=Math.min(...times),xmax=Math.max(...times),ymin=Math.min(...values),ymax=Math.max(...values),dx=xmax-xmin||1,dy=ymax-ymin||1;
 const x=time=>p+(time-xmin)/dx*(W-2*p),y=n=>H-p-(n-ymin)/dy*(H-2*p);
 const series=[...new Set(filtered.map(point=>point.series||point.phase||point.experiment||'Измерения'))];
 const colors=['#2f7de1','#d0342c','#1e8e4e','#a86a00','#7545a5','#00838f'];
 return `<svg id="temperatureThermalSvgView" viewBox="0 0 ${W} ${H}" role="img" aria-label="${metric==='temperature'?'Температура':metric==='normalized'?'Приведённое сопротивление':'Сопротивление'} от времени">${series.map((name,index)=>`<g transform="translate(${p+(index%4)*175},${14+Math.floor(index/4)*16})"><circle r="4" fill="${colors[index%colors.length]}"/><text x="8" y="4" fill="currentColor" font-size="11">${normEsc(name)}</text></g>`).join('')}<path d="M${p} ${p}V${H-p}H${W-p}" fill="none" stroke="currentColor"/><text x="${W/2}" y="${H-6}" text-anchor="middle" fill="currentColor">Время после отключения, с</text><text x="12" y="${H/2}" transform="rotate(-90 12 ${H/2})" text-anchor="middle" fill="currentColor">${metric==='temperature'?'Температура, °C':'Сопротивление, Ом'}</text>${series.map((name,index)=>{const subset=filtered.filter(point=>(point.series||point.phase||point.experiment||'Измерения')===name).sort((a,b)=>a.timeSeconds-b.timeSeconds),fitted=subset.some(point=>point.kind==='fit');return `<polyline points="${subset.map(point=>`${x(Number(point.timeSeconds))},${y(value(point))}`).join(' ')}" fill="none" stroke="${colors[index%colors.length]}" stroke-width="2"${fitted?' stroke-dasharray="6 4"':''}/>${subset.map(point=>`<circle cx="${x(Number(point.timeSeconds))}" cy="${y(value(point))}" r="${point.kind==='fit'?2:4}" fill="${point.kind==='extrapolated'?'#d0342c':colors[index%colors.length]}" stroke="${point.kind==='extrapolated'?'#d0342c':'none'}" stroke-dasharray="${point.kind==='extrapolated'?'2 2':'none'}"><title>${normEsc(name)} · ${point.timeSeconds} с · ${value(point)}${metric==='temperature'?' °C':' Ом'}${point.kind==='extrapolated'?' · экстраполяция':''}${point.kind==='fit'?' · расчётная кривая':''}</title></circle>`).join('')}`}).join('')}</svg><p class="th">Измерения показаны сплошными линиями; расчётная кривая охлаждения — пунктиром, экстраполяция к отключению — отдельным маркером. Интерполяция не подставляется в исходные данные.</p>`;
}
function temperatureTcrResultUpdate(){
 const host=$('#temperatureTcrResult');if(!host)return;
 try{
  const points=temperatureTcrPointData(),reference=$('#temperatureTcrReference')?.value||'20';
  if(points.length<2){host.innerHTML='<p class="th">Введите минимум две полные точки для расчёта.</p>';return}
  const fit=temperatureRegression(points,reference),result=fit.result,units=`${result.coefficientPpmPerCelsius.toPrecision(7)} ppm/°C (${result.alphaPerCelsius.toPrecision(7)} 1/°C)`;
  const warnings=fit.type==='two-point'?'<p class="row warn">Две точки: статистически оценить линейность, остатки и неопределённость коэффициента невозможно.</p>':(result.qualityWarnings||[]).map(message=>`<p class="row warn">${normEsc(message)}</p>`).join('');
  const stats=fit.type==='regression'?`<div class="res"><div class="row"><span>R²</span><b>${result.rSquared.toPrecision(6)}</b></div><div class="row"><span>RMSE</span><b>${result.rmseOhm.toPrecision(6)} Ω</b></div><div class="row"><span>Максимальный остаток</span><b>${result.maxAbsoluteResidualOhm.toPrecision(6)} Ω</b></div><div class="row"><span>Стандартная неопределённость TCR</span><b>${result.coefficientStandardUncertaintyPpmPerCelsius?.toPrecision(6)??'не определена'} ppm/°C</b></div><div class="row"><span>Степени свободы</span><b>${result.degreesOfFreedom}</b></div></div><details><summary>Остатки и исходные точки (исключённые сохранены)</summary><pre>${normEsc(JSON.stringify({residuals:result.residuals,excludedPointIds:result.excludedPointIds,points:fit.points},null,2))}</pre></details>`:'';
  host.innerHTML=`<div class="dry-result ok"><b>Экспериментальная оценка TCR</b><div>TCR = ${units}; Rref = ${result.referenceResistanceOhm.toPrecision(8)} Ω при ${result.referenceTemperatureCelsius} °C.</div></div>${warnings}${stats}${temperatureRegressionChart(fit.points,fit)}`;
 }catch(error){host.innerHTML=`<p class="row warn" role="status">${normEsc(error.message)}</p>`}
}
function temperatureWorkflowUpdate(t=cur){
 if(!t)return;
 if(t.id==='resistance_tcr_two_point'){temperatureTcrResultUpdate();return}
 if(t.id==='resistance_temperature_correction'){
  const host=$('#temperatureCorrectionUncertaintyResult');if(host)host.remove();
  if(t.v?.temperatureUncertaintyInvalid){const details=$('#temperatureMaterialsHost');if(details)details.insertAdjacentHTML('beforeend',`<p id="temperatureCorrectionUncertaintyResult" class="row bad">${normEsc(EA_TEMP_UI.customDistributionError||'Проверьте диапазоны, seed и параметры неопределённости.')}</p>`);return}
  const result=t.v?.temperatureUncertaintyResult;
  if(!result)return;
  try{
   const resultHost=$('#temperatureMaterialsHost');if(!resultHost)return;
   const interval=result.coverageInterval?`; 95%: ${result.coverageInterval.lower.toPrecision(6)}…${result.coverageInterval.upper.toPrecision(6)} Ω`:'';
   const diagnostics=result.method==='monte-carlo'?`; ${result.iterations} итераций, seed ${result.seed}, отклонено ${result.rejectedSamples}, ${result.converged?'сходимость подтверждена пакетами':'сходимость не подтверждена'}`:'';
   resultHost.insertAdjacentHTML('beforeend',`<p id="temperatureCorrectionUncertaintyResult" class="row ${result.method==='monte-carlo'&&!result.converged?'warn':'ok'}"><span>Оценка неопределённости: ${result.method==='gum'?'аналитический GUM':'Монте-Карло'}${diagnostics}</span><b>uc = ${result.standardUncertaintyOhm.toPrecision(6)} Ω; U = ${(result.expandedUncertaintyOhm??result.expandedUncertainty).toPrecision(6)} Ω${interval}</b></p>`);
  }catch(error){const resultHost=$('#temperatureMaterialsHost');if(resultHost)resultHost.insertAdjacentHTML('beforeend',`<p id="temperatureCorrectionUncertaintyResult" class="row bad" role="alert">Бюджет неопределённости: ${normEsc(error.message)}</p>`)}
  return;
 }
 if(t.id!=='winding_temperature_resistance')return;
 const phaseRows=temperatureWindingPhaseData(),results=[];
 for(const phase of phaseRows){
  if([phase.coldResistance,phase.coldTemperature,phase.materialConstantCelsius,phase.hotResistance].some(value=>String(value).trim()===''))continue;
  try{
   const uncertaintyInputs=[phase.uColdResistance,phase.uHotResistance,phase.uColdTemperature,phase.uMaterialConstant];
   const uncertaintyValues=uncertaintyInputs.map(value=>Number(value||0));
   const uncertainty=uncertaintyValues.some(value=>value!==0)?{
    method:$('#temperatureWindingUncertaintyMethod')?.value||EA_TEMP_UI.windingUncertaintyMethod,
    iterations:Number($('#temperatureWindingUncertaintyIterations')?.value||EA_TEMP_UI.windingUncertaintyIterations),
    seed:Number($('#temperatureWindingUncertaintySeed')?.value??EA_TEMP_UI.windingUncertaintySeed),
    coverageProbability:Number($('#temperatureWindingCoverageProbability')?.value||EA_TEMP_UI.windingCoverageProbability),
    coverageFactor:Number($('#temperatureWindingCoverageFactor')?.value||EA_TEMP_UI.windingCoverageFactor),
    uColdResistanceOhm:uncertaintyValues[0],
    uHotResistanceOhm:uncertaintyValues[1],
    uColdTemperatureCelsius:uncertaintyValues[2],
    uMaterialConstantCelsius:uncertaintyValues[3]
   }:null;
   const output=window.EATemperatureResistance.windingTemperature({coldResistance:Number(phase.coldResistance),hotResistance:Number(phase.hotResistance),resistanceUnit:'Ом',coldTemperature:Number(phase.coldTemperature),temperatureUnit:'°C',materialConstantCelsius:Number(phase.materialConstantCelsius),uncertainty});
   results.push({...phase,...output});
  }catch(error){results.push({...phase,error:error.message})}
 }
 const phasesHost=$('#temperatureWindingResult');
 if(phasesHost){
  if(!results.length)phasesHost.innerHTML='<p class="th">Заполните Rхол, Tхол, K и Rгор хотя бы для одной фазы.</p>';
  else{const valid=results.filter(item=>!item.error),temps=valid.map(item=>item.windingTemperatureCelsius);phasesHost.innerHTML=`<div class="res">${results.map(item=>item.error?`<div class="row bad"><span>Фаза ${normEsc(item.phase)}</span><b>${normEsc(item.error)}</b></div>`:`<div class="row"><span>Фаза ${normEsc(item.phase)} / ${normEsc(item.windingId)} — ${normEsc(item.material||'материал не указан')}</span><b>${item.windingTemperatureCelsius.toFixed(3)} °C${item.uncertainty?` · uc=${item.uncertainty.standardUncertaintyCelsius.toPrecision(5)} °C; U=${item.uncertainty.expandedUncertaintyCelsius.toPrecision(5)} °C (${item.uncertainty.method==='gum'?'GUM':'Монте-Карло'})`:''}</b></div>`).join('')}${valid.length>1?`<div class="row"><span>Средняя температура (только по введённым фазам)</span><b>${(temps.reduce((a,b)=>a+b,0)/temps.length).toFixed(3)} °C</b></div><div class="row"><span>Максимум / минимум / разброс</span><b>${Math.max(...temps).toFixed(3)} / ${Math.min(...temps).toFixed(3)} / ${(Math.max(...temps)-Math.min(...temps)).toFixed(3)} °C</b></div>`:''}</div><p class="row warn">Оценивается средняя температура проводника, не hotspot. Проверьте охлаждение, контактное сопротивление, схему измерения и точность прибора.</p>${valid.filter(item=>!item.constantSource||!item.constantMethod||item.constantMethod.startsWith('typical-')).map(item=>`<p class="row warn">Фаза ${normEsc(item.phase)}: источник K не указан или выбрано предварительное типовое значение. При наличии укажите методику, норму или документ производителя; расчёт не блокируется.</p>`).join('')}`}
 }
 const cooling=temperatureCoolingData(),coolHost=$('#temperatureCoolingResult'),thermalRows=[];
 const coolingModel=$('#temperatureCoolingModel')?.value||EA_TEMP_UI.coolingModel||'fixed';
 const minimumR2=Number($('#temperatureCoolingMinimumR2')?.value??EA_TEMP_UI.coolingMinimumR2);
 const maxRatioRaw=$('#temperatureCoolingMaxExtrapolationRatio')?.value??EA_TEMP_UI.coolingMaxExtrapolationRatio;
 const maxExtrapolationRatio=String(maxRatioRaw).trim()!==''&&Number.isFinite(Number(maxRatioRaw))?Number(maxRatioRaw):1;
 const ambientValue=$('#temperatureCoolingAmbient')?.value??EA_TEMP_UI.coolingAmbientCelsius;
 EA_TEMP_UI.coolingModel=coolingModel;EA_TEMP_UI.coolingMinimumR2=minimumR2;EA_TEMP_UI.coolingMaxExtrapolationRatio=maxExtrapolationRatio;EA_TEMP_UI.coolingAmbientCelsius=ambientValue;
 EA_TEMP_UI.coolingFits={};EA_TEMP_UI.lastThermalRows=[];
 for(const phase of EA_TEMP_UI.phaseNames){
  const phasePoints=cooling.filter(point=>point.phase===phase&&String(point.timeSeconds).trim()!==''&&(String(point.resistance).trim()!==''||String(point.temperature).trim()!==''));
  const points=phasePoints.filter(point=>String(point.resistance).trim()!=='');
  for(const point of phasePoints)thermalRows.push({...point,phase,series:`Текущая · ${phase}`,resistance:String(point.resistance).trim()===''?null:Number(point.resistance),temperature:String(point.temperature).trim()===''?null:Number(point.temperature),timeSeconds:Number(point.timeSeconds),normalizedResistance:null,kind:'measured'});
  const requiredPoints=coolingModel==='free-asymptote'?5:4;
  if(points.length>=requiredPoints){
   const phaseInfo=phaseRows.find(row=>row.phase===phase);
   try{
    const fit=coolingModel==='free-asymptote'
      ?window.EATemperatureResistance.fitCoolingExponential(points.map(point=>({id:point.id,timeSeconds:Number(point.timeSeconds),resistance:Number(point.resistance),resistanceUnit:'Ом'})),null,'Ом',{model:'free-asymptote',minimumR2,maxExtrapolationRatio,acceptLowQuality:Boolean(EA_TEMP_UI.acceptLowCooling[phase]),acceptJustification:EA_TEMP_UI.acceptLowCoolingReason[phase]||''})
      :window.EATemperatureResistance.fitCoolingExponential(points.map(point=>({id:point.id,timeSeconds:Number(point.timeSeconds),resistance:Number(point.resistance),resistanceUnit:'Ом'})),Number(phaseInfo?.coldResistance),'Ом',{minimumR2,maxExtrapolationRatio,acceptLowQuality:Boolean(EA_TEMP_UI.acceptLowCooling[phase]),acceptJustification:EA_TEMP_UI.acceptLowCoolingReason[phase]||''});
    fit.phase=phase;
    const phaseReady=phaseInfo&&[phaseInfo.coldResistance,phaseInfo.coldTemperature,phaseInfo.materialConstantCelsius].every(value=>String(value).trim()!=='');
    const modelPoints=coolingModel==='free-asymptote'
      ?fit.residuals.map(item=>({timeSeconds:item.timeSeconds,resistance:item.fittedResistanceOhm}))
      :fit.measuredPoints.map(point=>({timeSeconds:point.timeSeconds,resistance:Number(phaseInfo.coldResistance)+(fit.extrapolatedResistanceAtShutdownOhm-Number(phaseInfo.coldResistance))*Math.exp(-fit.coolingRatePerSecond*point.timeSeconds)}));
    if(fit.extrapolatedResistanceAtShutdownOhm!==null){
     if(phaseReady){
      const temperature=window.EATemperatureResistance.windingTemperature({coldResistance:Number(phaseInfo.coldResistance),hotResistance:fit.extrapolatedResistanceAtShutdownOhm,resistanceUnit:'Ом',coldTemperature:Number(phaseInfo.coldTemperature),temperatureUnit:'°C',materialConstantCelsius:Number(phaseInfo.materialConstantCelsius)});
      fit.extrapolatedTemperatureCelsius=temperature.windingTemperatureCelsius;
     }
     thermalRows.push({id:`${phase}-shutdown-fit`,phase,series:`Расчётная модель · ${phase}`,timeSeconds:0,resistance:fit.extrapolatedResistanceAtShutdownOhm,temperature:fit.extrapolatedTemperatureCelsius??null,normalizedResistance:phaseReady?Number(phaseInfo.coldResistance):null,kind:'extrapolated'});
     for(const [index,point]of modelPoints.entries()){
      let temperature=null;
      if(phaseReady)temperature=window.EATemperatureResistance.windingTemperature({coldResistance:Number(phaseInfo.coldResistance),hotResistance:point.resistance,resistanceUnit:'Ом',coldTemperature:Number(phaseInfo.coldTemperature),temperatureUnit:'°C',materialConstantCelsius:Number(phaseInfo.materialConstantCelsius)}).windingTemperatureCelsius;
      thermalRows.push({id:`${phase}-fit-${index}`,phase,series:`Расчётная модель · ${phase}`,timeSeconds:point.timeSeconds,resistance:point.resistance,temperature,normalizedResistance:phaseReady?Number(phaseInfo.coldResistance):null,kind:'fit'});
     }
    }
    if(ambientValue!==''&&phaseReady&&Number.isFinite(Number(ambientValue))){
     fit.asymptoticTemperatureCelsius=window.EATemperatureResistance.windingTemperature({coldResistance:Number(phaseInfo.coldResistance),hotResistance:coolingModel==='free-asymptote'?fit.asymptoticResistanceOhm:Number(phaseInfo.coldResistance),resistanceUnit:'Ом',coldTemperature:Number(phaseInfo.coldTemperature),temperatureUnit:'°C',materialConstantCelsius:Number(phaseInfo.materialConstantCelsius)}).windingTemperatureCelsius;
     fit.ambientDifferenceCelsius=fit.asymptoticTemperatureCelsius-Number(ambientValue);
    }
    EA_TEMP_UI.coolingFits[phase]=fit;
   }catch(error){EA_TEMP_UI.coolingFits[phase]={error:error.message,phase}}
  }else if(points.length)EA_TEMP_UI.coolingFits[phase]={error:`Нужно минимум ${requiredPoints} корректных точек; введено ${points.length}. Экстраполяция не выполняется.`,phase};
 }
 if(coolHost){
  const fits=Object.values(EA_TEMP_UI.coolingFits||{});
  coolHost.innerHTML=`<div class="res">${fits.map(fit=>fit.error?`<div class="row warn"><span>Охлаждение ${normEsc(fit.phase)}</span><b>${normEsc(fit.error)}</b></div>`:`<div class="row ${fit.quality==='insufficient'?'bad':fit.quality==='good'?'ok':'warn'}"><span>${normEsc(fit.model)} (${normEsc(fit.phase)}); R²=${fit.rSquared.toFixed(5)}${fit.quality?`; качество: ${normEsc(fit.quality)}${fit.qualityLabel?` (${normEsc(fit.qualityLabel)})`:''}`:''}</span><b>${coolingModel==='free-asymptote'?`R∞=${fit.asymptoticResistanceOhm.toPrecision(7)} Ω; A=${fit.amplitudeOhm.toPrecision(7)} Ω; k=${fit.coolingRatePerSecond.toPrecision(6)} 1/с; u(R₀)=${fit.standardUncertaintyOhm?.toPrecision(5)??'не оценена'} Ω`:`R₀=${fit.extrapolatedResistanceAtShutdownOhm.toPrecision(7)} Ω; A=${fit.amplitudeOhm.toPrecision(7)} Ω; k=${fit.coolingRatePerSecond.toPrecision(6)} 1/с; u(R₀)=${fit.standardUncertaintyOhm?.toPrecision(5)??'не оценена'} Ω`}${fit.extrapolatedResistanceAtShutdownOhm===null?`; оценка R₀=${fit.estimatedResistanceAtShutdownOhm.toPrecision(7)} Ω не применена`:fit.extrapolatedTemperatureCelsius===undefined?'':`; T₀=${fit.extrapolatedTemperatureCelsius.toFixed(3)} °C`}${fit.ambientDifferenceCelsius===undefined?'':`; асимптотическая T−Tокр=${fit.ambientDifferenceCelsius.toFixed(3)} °C`}</b>${(fit.refusalReasons||[]).map(message=>`<div class="row bad">${normEsc(message)}</div>`).join('')}${fit.residualDiagnostics?`<div class="row ${fit.residualDiagnostics.criticalIssues?.length?'bad':'th'}">Остатки: RMSE=${fit.residualDiagnostics.rmse?.toPrecision(5)} Ом; max|r|=${fit.residualDiagnostics.maxAbsoluteResidual?.toPrecision(5)} Ом; max|r|/RMSE=${fit.residualDiagnostics.maxStandardizedResidual?.toFixed(2)}${fit.residualDiagnostics.criticalIssues?.length?`; критические: ${normEsc(fit.residualDiagnostics.criticalIssues.join('; '))}`:''}</div>`:''}${fit.acceptanceGates?`<div class="row th">Критерии автоматического принятия: R² ≥ ${normEsc(String(fit.minimumR2))} — ${fit.acceptanceGates.rSquared?'да':'нет'}; не менее 5 точек — ${fit.acceptanceGates.pointCount?'да':'нет'}; физические параметры — ${fit.acceptanceGates.physicalParameters?'да':'нет'}; остатки без критических проблем — ${fit.acceptanceGates.residualDiagnostics?'да':'нет'}; неопределённость оценена — ${fit.acceptanceGates.uncertaintyEstimated?'да':'нет'}; расстояние экстраполяции допустимо — ${fit.acceptanceGates.extrapolationDistance?'да':'нет'}${fit.maxExtrapolationRatio!==undefined?` (≤ ${normEsc(String(fit.maxExtrapolationRatio))})`:''}.</div>`:''}${fit.uncertaintyBasisNote?`<div class="row th">Неопределённость R₀: ${normEsc(fit.uncertaintyBasisNote)}</div>`:''}${fit.qualityWarnings?.map(message=>`<div class="row warn">${normEsc(message)}</div>`).join('')||''}${!fit.acceptedAutomatically?`<div class="row warn"><label><input type="checkbox" data-cooling-accept-low="${normEsc(fit.phase)}"${fit.acceptedByUser?' checked':''}>Принять низкокачественную экстраполяцию вручную для фазы ${normEsc(fit.phase)}</label><label style="display:block;margin-top:6px">Обоснование ручного принятия (необязательно)<input type="text" data-cooling-accept-reason="${normEsc(fit.phase)}" value="${normEsc(EA_TEMP_UI.acceptLowCoolingReason?.[fit.phase]||'')}"></label>${fit.acceptanceJustificationMissing?'<div class="row bad">Обоснование не указано.</div>':''}</div>`:''}<details><summary>Остатки и измеренные/расчётные точки</summary><pre>${normEsc(JSON.stringify({residuals:fit.residuals,points:fit.measuredPoints},null,2))}</pre></details></div>`).join('')}</div>${coolingModel==='free-asymptote'&&cooling.length<5?'<p class="th">Свободная асимптота не рассчитывается без пяти сопротивлений на одну фазу.</p>':''}`;
 }
 if(thermalRows.length)for(const point of thermalRows)if(point.normalizedResistance===null){const phaseInfo=phaseRows.find(row=>row.phase===point.phase);if(phaseInfo&&Number(phaseInfo.coldResistance)>0){const k=Number(phaseInfo.materialConstantCelsius),t0=Number(phaseInfo.coldTemperature),t=Number.isFinite(point.temperature)?point.temperature:t0,factor=1+(t-t0)/(k+t0);if(Number.isFinite(factor)&&factor>0&&Number.isFinite(point.resistance))point.normalizedResistance=point.resistance/factor}}
 for(const id of EA_TEMP_UI.chartRecordIds){
  try{
   const record=window.EATemperatureData.get(id);if(!record)continue;
   const name=record.data.name||record.data.protocol?.object||record.id;
   const oldPoints=record.data.plotPoints||record.data.coolingPoints||[];
   const oldPhases=record.data.phaseData||[];
   for(const point of oldPoints){
    const phase=point.phase||'U',phaseInfo=oldPhases.find(item=>item.phase===phase);
    let normalizedResistance=Number(point.normalizedResistance);
    if(!Number.isFinite(normalizedResistance)&&phaseInfo&&Number(phaseInfo.coldResistance)>0){
     const k=Number(phaseInfo.materialConstantCelsius),t0=Number(phaseInfo.coldTemperature),temp=Number.isFinite(Number(point.temperature))?Number(point.temperature):t0,factor=1+(temp-t0)/(k+t0);
     normalizedResistance=Number.isFinite(factor)&&factor>0?Number(point.resistance)/factor:null;
    }
    thermalRows.push({...point,phase,series:`${name} · ${phase}`,timeSeconds:Number(point.timeSeconds),temperature:point.temperature===null?null:Number(point.temperature),resistance:Number(point.resistance),normalizedResistance:Number.isFinite(normalizedResistance)?normalizedResistance:null,kind:point.kind||'measured'});
   }
  }catch(error){temperatureWorkflowNotice(`Не удалось загрузить серию для сравнения: ${error.message}`,true)}
 }
 EA_TEMP_UI.lastPhaseResults=results;
 if(thermalRows.length){
  const metric=$('#temperatureChartMetric')?.value||EA_TEMP_UI.chartMetric;EA_TEMP_UI.chartMetric=metric;EA_TEMP_UI.chartStart=$('#temperatureChartStart')?.value||'';EA_TEMP_UI.chartEnd=$('#temperatureChartEnd')?.value||'';
  const plot=$('#temperatureThermalChart');if(plot)plot.innerHTML=temperatureChartSvg(metric,thermalRows,EA_TEMP_UI.chartStart,EA_TEMP_UI.chartEnd);
  const analysis=$('#temperatureThermalAnalysis');
  if(analysis){const groups=EA_TEMP_UI.phaseNames.map(phase=>{const series=thermalRows.filter(point=>point.phase===phase&&point.kind==='measured'&&String(point.series||'').startsWith('Текущая ·')).sort((a,b)=>a.timeSeconds-b.timeSeconds);if(series.length<2)return null;try{return{phase,result:window.EATemperatureResistance.analyzeThermalSeries(series.map(point=>({id:point.id,timeSeconds:point.timeSeconds,temperature:point.temperature,resistance:point.resistance,resistanceUnit:'Ом'})),$('#temperatureThreshold')?.value||null)}}catch(error){return{phase,error:error.message}}}).filter(Boolean);analysis.innerHTML=`<details><summary>Анализ временных рядов и производных по реальным интервалам</summary>${groups.map(group=>group.error?`<p class="row warn">${normEsc(group.phase)}: ${normEsc(group.error)}</p>`:`<div class="row"><span>${normEsc(group.phase)}: ΔT / начальная / максимум / конечная</span><b>${group.result.temperatureChangeCelsius?.toFixed(3)??'—'} / ${group.result.initialTemperatureCelsius?.toFixed(3)??'—'} / ${group.result.maximumTemperatureCelsius?.toFixed(3)??'—'} / ${group.result.finalTemperatureCelsius?.toFixed(3)??'—'} °C</b></div>${group.result.intervals.map(interval=>`<div class="row"><span>${interval.timeSeconds} с · скорость по фактическому интервалу</span><b>${interval.temperatureRateCelsiusPerMinute?.toFixed(5)??'—'} °C/мин; ΔR=${interval.resistanceChangeOhm?.toPrecision(5)??'—'} Ω</b></div>`).join('')}${group.result.timeToThresholdSeconds===null?'':`<div class="row"><span>Время достижения порога</span><b>${group.result.timeToThresholdSeconds.toFixed(2)} с (линейная интерполяция внутри измеренного интервала)</b></div>`}`).join('')}</details>`}
  EA_TEMP_UI.lastThermalRows=thermalRows.filter(point=>String(point.series||'').startsWith('Текущая ·'));
 }else{
  const plot=$('#temperatureThermalChart');if(plot)plot.innerHTML='<p class="th">Добавьте измерения охлаждения, чтобы построить график.</p>';
  const analysis=$('#temperatureThermalAnalysis');if(analysis)analysis.innerHTML='';
 }
}
function render(){const t=cur,P=$('#panel'),H=(window.HELP||{})[t.id]||{};EA_TEMP_UI.deferTcrMaterialSelector=true;
 /* Набор вариантов поля может зависеть от выбранного норматива:
  * tool.profileOptions[профиль][поле] заменяет общий список вариантов, а
  * tool.profileDefaults[профиль][поле] — значение поля для этого профиля
  * (если прежнее значение не входит в новый набор вариантов). */
 const toolProfileId=String(t.v&&t.v.normProfile||((window.EANormative&&window.EANormative.state&&window.EANormative.state.profile)||''));
 const profileFieldOptions=(t.profileOptions&&t.profileOptions[toolProfileId])||null;
 const profileFieldLabels=(t.profileLabels&&t.profileLabels[toolProfileId])||null;
 /* Набор вариантов поля может зависеть и от режима расчёта:
  * tool.kindOptions[режим][поле]. */
 const toolKindId=String((t.v&&t.v[(t.kindKey||'kind')])??'');
 const kindFieldOptions=(t.kindOptions&&t.kindOptions[toolKindId])||null;
 const fieldOptionsFor=key=>(typeof t.optionsForField==='function'&&t.optionsForField(t.v,key))||(profileFieldOptions&&profileFieldOptions[key])||(kindFieldOptions&&kindFieldOptions[key])||null;
 if(profileFieldOptions&&t.profileDefaults&&t.profileDefaults[toolProfileId]){
  for(const key of Object.keys(profileFieldOptions)){
   const list=profileFieldOptions[key],value=t.profileDefaults[toolProfileId][key];
   if(value===undefined)continue;
   if(!list.some(option=>String(option[0])===String(t.v[key])))t.v[key]=value;
  }
 }
 /* Значения полей режима: прежнее значение заменяется, если оно не входит
  * в новый набор вариантов. */
 if(kindFieldOptions&&t.kindDefaults&&t.kindDefaults[toolKindId]){
  for(const key of Object.keys(kindFieldOptions)){
   const list=kindFieldOptions[key],value=t.kindDefaults[toolKindId][key];
   if(value===undefined)continue;
   if(!list.some(option=>String(option[0])===String(t.v[key])))t.v[key]=value;
  }
 }
 P.innerHTML=`<div class="tool-head"><button class="back" id="bk">←</button><h2 style="margin:0;font-size:18px;flex:1 1 150px;min-width:0;overflow-wrap:anywhere">${t.n}</h2><button type="button" class="wiki-help wiki-tool-help" data-wiki-tool="${t.id}" aria-label="Подробная справка по ${t.n}" title="Подробная справка по расчёту">?</button><button id="rp" title="Сообщить об ошибке в расчёте">⚑</button>${typeof t.chart==='function'||typeof t.visual==='function'?'<label style="display:inline-flex;align-items:center;gap:4px;font-size:12px;white-space:nowrap" title="Добавить график или схему в запись журнала и в протокол"><input type="checkbox" id="chartInJournal">график в протокол</label>':''}<button id="jr">В журнал</button><button id="fv">${favs.includes(t.id)?'★':'☆'}</button></div>${toolTagsBlock(t)}<div id="temperatureMaterialsHost">${temperatureMaterialsPanel(t)}${temperatureMaterialTransferPanel(t)}</div><div class="fields">${t.f.filter(([k])=>t.id==='kty84'?true:t.id==='ntc'?(t.v.m==='tr'?['m','R0','T0','B','T'].includes(k):['m','R0','T0','B','R'].includes(k)):t.id==='awg'?(t.v.mode==='rev'?['mode','series','inputVal','basis'].includes(k):['mode','series',t.v.series==='kcmil'?'inputVal':'n'].includes(k)):t.id==='color'?(Number(t.v.bands)===5||k!=='c'):t.id==='vfdreactor'?(['U','I','f','drop','type'].includes(k)||(t.v.type!=='line'&&['pwm','cable','motorU','motorI','motorP','motorF','insul'].includes(k))):t.id==='motor_nec_430'?motorFieldVisible(t,k):t.id==='motor_current_power'?(t.v.mode==='current'?['mode','ph','I','U','cos','eta'].includes(k):['mode','ph','P','U','cos','eta'].includes(k)):t.id==='cable_sizing_full'?(!['install','method','variant'].includes(k)&&(k!=='currentType'||t.v.ph!=='3')&&(k!=='xkm'||(t.v.ph!=='3'&&t.v.currentType!=='dc'))&&(!(k==='groupLayout')||!window.EANormative||window.EANormative.state.profile==='iec')&&((k!=='groupSpacing'&&!['trayCount','cablesPerTray','trayType'].includes(k))||!window.EANormative||(k==='groupSpacing'?window.EANormative.state.profile==='iec':k==='trayCount'?window.EANormative.state.profile==='iec':k==='trayType'?window.EANormative.state.profile==='iec':window.EANormative.state.profile==='iec'))&&(k!=='cableArrangement'||!window.EANormative||window.EANormative.state.profile==='iec')&&(k!=='thirdHarmonicPct'||!window.EANormative||window.EANormative.state.profile==='iec')&&(!['pueSoilRho','groundSpacing','pueMinUse'].includes(k)||!window.EANormative||window.EANormative.state.profile==='pue')):true).sort((a,b)=>{if(t.s!=='faults')return 0;const order=t.v.searchMode==='maker'?['searchMode','maker','model','code','symptom']:['searchMode','code','maker','model','symptom'];return order.indexOf(a[0])-order.indexOf(b[0])}).map(([k,l,d,u,op])=>{if(profileFieldLabels&&profileFieldLabels[k])l=profileFieldLabels[k];if(t.s==='faults'&&k==='code')l=t.v.searchMode==='maker'?'Код ошибки (необязательно, если просматриваете каталог)':'Код ошибки / сообщение';if(t.id==='awg'&&k==='inputVal')l=t.v.mode==='rev'?(t.v.basis==='s'?'Введите площадь сечения (мм²)':'Введите диаметр (мм)'):'Размер kcmil';const us=cur.units||(cur.units={}),sel=(t.id==='rtd'&&['R','Rl'].includes(k))?u:(us[k]||u),fac=unitFactor(u,sel),shown=typeof t.v[k]==='number'?(t.v[k]-((fac[2]||0)))/(fac[1]||1):t.v[k]; const unitHtml=u&&!(t.id==='rtd'&&['R','Rl'].includes(k))?unitSelect(k,u,sel):'';if(t.id==='cable_sizing_full'&&k==='variant'&&window.EAIecInstallationCatalog){l='Конкретный вариант прокладки IEC (каталог)';op=[['','Не выбрано'],...window.EAIecInstallationCatalog.items.map(q=>[String(q.id),`${q.id} — ${q.description} (метод ${q.referenceMethod})`])];if(!op.some(a=>String(a[0])===String(t.v.variant)))t.v.variant=''}if(t.id==='cable_sizing_full'&&k==='thirdHarmonicPct'&&window.EANormative&&window.EANormative.state.profile!=='iec'&&Number(t.v[k]||0)!==0)t.v[k]=0;if(t.id==='cable_sizing_full'&&k==='normMethod'){const N=window.EANormative,profile=N&&N.state.profile,cat=N&&N.installationChoices(profile);l='Способ прокладки по '+(cat?cat.label:'выбранному нормативу');op=[['','Выберите способ прокладки из выбранной нормы'],...((cat&&cat.choices)||[]).map(q=>[q.id,q.label+(q.supported?'':' — см. ближайшие поддерживаемые варианты')])];if(!op.some(a=>String(a[0])===String(t.v[k])))t.v[k]='';}if(t.id==='cable_sizing_full'&&k==='install'){l='Способ прокладки по выбранному нормативу';const profile=window.EANormative&&window.EANormative.state.profile;op=[['','Не выбрано'],['air','На воздухе / открытая прокладка'],['tray','Лоток / кабельная лестница'],['pipe','Труба / канал / короб'],['ground','В земле / непосредственное заглубление']];}if(t.s==='faults'&&window.EADiagnostics&&(k==='maker'||k==='model')){op=window.EADiagnostics.options(t.id,k,t.v.maker);if(!op.some(a=>String(a[0])===String(t.v[k])))t.v[k]=''}let control;if(typeof d==='boolean'){control=`<select data-k="${k}" aria-label="${l}"><option value="true"${t.v[k]===true?' selected':''}>Да</option><option value="false"${t.v[k]===false?' selected':''}>Нет</option></select>`}else if(Array.isArray(op)){control=selH(k,fieldOptionsFor(k)||op,t.v[k])}else if(op==='t'){control=`<input data-k="${k}" type="text" autocomplete="off" value="${normEsc(t.v[k])}" aria-label="${l}" placeholder="Введите значение">`}else{control=`<input data-k="${k}" type="text" inputmode="decimal" autocomplete="off" value="${normEsc(shown)}" aria-label="${l}" placeholder="Введите число">`}return `<label ${t.s==='faults'&&['maker','model'].includes(k)?`data-diagnostic-selector style="${(t.v.searchMode==='maker'||String(t.v.code||'').trim())?'':'display:none'}" `:''}${fieldVisible(t,k)?'':' style="display:none"'}class="${unitHtml?'has-unit':''}" title="${(l+(u?', '+u:'')+': '+hp(t,k,l,u)).replace(/"/g,'')}"><span class="field-label">${l}</span>${t.id==='resistance_temperature_correction'&&k==='material'?temperatureTcrMaterialSelector(t):''}${control}${unitHtml}</label>`}).join('')}</div>${Array.isArray(t.adv)&&t.adv.length?`<button type="button" class="adv-toggle" id="advToggle" aria-expanded="${t.advOpen?'true':'false'}">${t.advOpen?'Скрыть дополнительные поля':'Расширенные поля'}</button>`:''}${t.s==='faults'?`<div class="diagnostic-actions" style="display:flex;gap:8px;flex-wrap:wrap;margin:10px 0 14px"><button type="button" id="diagSearch">${t.v.searchMode==='maker'?'Найти по выбранному оборудованию':'Найти ошибку'}</button><button type="button" id="diagAll" ${t.v.maker&&t.v.model?'':'disabled'}>Все ошибки выбранной модели</button>${t.v.catalog==='all'?'<button type="button" id="diagBack">Вернуться к поиску</button>':''}</div>`:''}<div id="inputGuidance"></div>${normStatusFor(t)?(()=>{const ns=normStatusFor(t);return `<div class="norm-context"><div><b>Выбранные нормы:</b> ${normEsc(ns.profile.label)}</div><p>${normEsc(ns.message)}</p>${ns.standards&&ns.standards.length?`<details><summary>Нормативы, относящиеся к этому расчёту (${ns.standards.length})</summary><ul>${ns.standards.map(q=>q.missing?`<li class="bad"><b>${normEsc(q.standard)}</b> — ${normEsc(q.scope)}. <span>${normEsc(q.clauses)}</span><br><small>${normEsc(q.embedded)}</small></li>`:`<li><b>${normEsc(q.standard)}</b> — ${normEsc(q.scope)}. <span>${normEsc(q.clauses)}.</span> <a href="${normEsc(q.url)}" target="_blank" rel="noopener noreferrer">Официальный источник/издатель</a><br><small>${normEsc(q.embedded)}</small></li>`).join('')}</ul></details>`:''}<details><summary>Технические подробности</summary><p>Режим: ${ns.mode==='database'?'автоматически доступные данные':ns.mode==='manual'?'ручной ввод':'смешанный'}. Редакция встроенных данных: ${normEsc(ns.revision||'не указана')}. ${ns.requirements&&ns.requirements.length?'Затрагиваемые проверки: '+normEsc(ns.requirements.map(q=>q.label).join('; '))+'.':''}</p></details><button type="button" id="normInline">${window.EANormativeToolProfiles&&window.EANormativeToolProfiles.configFor(t)?'Все нормы и источники':'Изменить нормы'}</button></div>`})():''}<div class="res" id="res"></div>${window.EAResistivityReference?window.EAResistivityReference.panel(t):''}<details class="help"><summary>Справка: что означает каждое поле</summary><ul>${t.f.map(([k,l,d,u])=>`<li><b>${l}</b>${u?' ('+u+')':''}: ${hp(t,k,l,u)}</li>`).join('')}${H._r?`<li><b>Результат</b>: ${H._r}</li>`:''}</ul></details><div class="th">${t.th}<br>Результат ориентировочный и требует проверки специалистом.</div>`;
 EA_TEMP_UI.deferTcrMaterialSelector=false;
 if(t.id==='resistance_temperature_correction'){
  const materialField=[...P.querySelectorAll('.fields>label')].find(field=>field.querySelector('[data-k="material"]'));
  if(materialField)materialField.insertAdjacentHTML('afterend',temperatureTcrMaterialSelector(t));
 }
 if(t.id==='winding_temperature_resistance'){
  const materialField=[...P.querySelectorAll('.fields>label')].find(field=>field.querySelector('[data-k="material"]'));
  if(materialField)materialField.insertAdjacentHTML('afterend',`<label><span class="field-label">Выбрать материал / тип обмотки</span><select id="temperatureWindingMaterialChoice" aria-label="Выбрать материал или тип обмотки">${temperatureMaterialChoices(cur.v.windingMaterialChoice||'')}</select></label>`);
  const sourceField=[...P.querySelectorAll('.fields>label')].find(field=>field.querySelector('[data-k="source"]'));
  if(sourceField)sourceField.insertAdjacentHTML('afterend',`<label><span class="field-label">Основание константы K</span><select id="temperatureWindingMethod">${temperatureWindingMethodOptions(cur.v.windingMethod||'')}</select><small>Типовое K для меди/алюминия — только ориентир; сверяйте применяемую методику.</small></label>`);
 }
 const host=$('#temperatureMaterialsHost');if(host){host.insertAdjacentHTML('beforeend',temperatureMaterialApplyTarget(t));host.insertAdjacentHTML('afterend',temperatureWorkflowPanel(t))}
 const windingTable=$('#temperatureWindingTable');if(windingTable)windingTable.insertAdjacentHTML('afterend','<div id="temperatureWindingResult" aria-live="polite"></div>');
 temperatureMaterialApplyAvailability();
 /* Видимость пересчитывается по уже построенным элементам управления: до
  * перестроения панели в них могли остаться значения прежнего норматива. */
 refreshFieldVisibility();
 calc();
 if(window.EAPhaseLines)window.EAPhaseLines.mount(t);
 if(window.EAMotorCatalog)window.EAMotorCatalog.mount(t);
 if(window.EACableCatalogPanel)window.EACableCatalogPanel.mount(t)
if(window.EATransformerCatalogPanel)window.EATransformerCatalogPanel.mount(t)
if(window.EAVfdCatalogPanel)window.EAVfdCatalogPanel.mount(t)
if(window.EAVfdAccessoriesPanel)window.EAVfdAccessoriesPanel.mount(t)}
function calc(){const t=cur,v={...t.v};
 for(const[k,,d,u,op]of t.f){const e=$('#panel [data-k="'+k+'"]');if(!e)continue;let raw=typeof d==='boolean'?e.value==='true':op==='t'?e.value:(Array.isArray(op)&&typeof op[0][0]==='string'?e.value:N(e.value));if(typeof d!=='boolean'&&!Array.isArray(op)&&typeof raw==='number'&&u&&!(t.id==='rtd'&&['R','Rl'].includes(k))){const sel=(t.units||{})[k]||u,fac=unitFactor(u,sel);raw=raw*(fac[1]||1)+(fac[2]||0)}v[k]=raw}
 if(t.id==='resistance_temperature_correction'){
  const uncertainty={};for(const input of document.querySelectorAll('[data-temperature-uncertainty]')){const value=Number(input.value),key=input.dataset.temperatureUncertainty;if(!Number.isFinite(value)||value<0||(key==='coverageFactor'&&value<=0)){uncertainty.invalid=true;break}uncertainty[key]=value}
  const iterations=Number($('#temperatureUncertaintyIterations')?.value??100000),seed=Number($('#temperatureUncertaintySeed')?.value??1),coverageProbability=Number($('#temperatureCoverageProbability')?.value??.95);
  if(!Number.isInteger(iterations)||iterations<10000||iterations>1000000||!Number.isInteger(seed)||seed<0||seed>0xffffffff||!Number.isFinite(coverageProbability)||coverageProbability<=0||coverageProbability>=1)uncertainty.invalid=true;
  const method=$('#temperatureUncertaintyMethod')?.value||'auto',distributions={};
  for(const select of document.querySelectorAll('[data-temperature-distribution]'))distributions[select.dataset.temperatureDistribution]={type:select.value};
  let customDistributions={};const customText=$('#temperatureCustomDistributions')?.value.trim()||'';
  if(customText){try{customDistributions=JSON.parse(customText);if(!customDistributions||typeof customDistributions!=='object'||Array.isArray(customDistributions))throw new Error('Ожидается объект JSON');delete EA_TEMP_UI.customDistributionError}catch(error){uncertainty.invalid=true;EA_TEMP_UI.customDistributionError=error.message}}
  else delete EA_TEMP_UI.customDistributionError;
  for(const[key,value]of Object.entries(distributions))if(value.type==='custom')distributions[key]={type:'custom',values:customDistributions[key]};
  const covariances={};for(const input of document.querySelectorAll('[data-temperature-covariance]')){const value=Number(input.value),key=input.dataset.temperatureCovariance;if(!Number.isFinite(value)){uncertainty.invalid=true;break}EA_TEMP_UI.covariances[key]=value;if(value!==0)covariances[key]=value}
  if(uncertainty.invalid)v.temperatureUncertaintyInvalid=true;
  else{delete v.temperatureUncertaintyInvalid;EA_TEMP_UI.uncertainty=uncertainty;EA_TEMP_UI.uncertaintyMethod=method;EA_TEMP_UI.uncertaintyIterations=iterations;EA_TEMP_UI.uncertaintySeed=seed;EA_TEMP_UI.coverageProbability=coverageProbability;EA_TEMP_UI.distributions=Object.fromEntries(Object.entries(distributions).map(([key,value])=>[key,value.type]));if(Object.keys(uncertainty).some(key=>key!=='coverageFactor'&&uncertainty[key]>0)||Object.keys(covariances).length)v.uncertainty={method,iterations,seed,coverageProbability,distributions,uResistanceOhm:uncertainty.uResistanceOhm||0,uMeasuredCelsius:uncertainty.uMeasuredCelsius||0,uReferenceCelsius:uncertainty.uReferenceCelsius||0,uAlphaPerCelsius:window.EATemperatureResistance.coefficientPerCelsius(uncertainty.uCoefficient||0,v.temperatureMaterialModel?.coefficientUnit||v.tcrUnit),uBeta:uncertainty.uBeta||0,uGamma:uncertainty.uGamma||0,covariances,coverageFactor:uncertainty.coverageFactor||2};else delete v.uncertainty}
 }
 if(t.advOpen)v.advOpen=true;else delete v.advOpen;
 t.v=v;if(t.s==='faults'&&!v.catalogDismissed&&v.searchMode==='maker'&&!String(v.code||'').trim()&&!String(v.symptom||'').trim()&&v.maker&&v.model){v.catalog='all';t.v.catalog='all'}let r;try{
  if(t.id==='resistance_temperature_correction'&&v.temperatureUncertaintyInvalid){t.v.temperatureUncertaintyResult=null;r=[['Некорректная неопределённость',EA_TEMP_UI.customDistributionError||'Компоненты неопределённости, seed, число итераций и вероятность охвата должны быть допустимы. Расчёт остановлен.','','bad']]}
  else if(t.id==='resistance_temperature_correction'){
   EA_TEMP_UI.lastCorrectionResult=null;
   const baseInput={...v,temperatureMaterialModel:null,uncertainty:null};
   if(v.temperatureMaterialModel?.type==='table')baseInput.tcr=0;
   const base=t.fn(baseInput);
   const provenanceError=base.find(row=>String(row[0])==='Не хватает происхождения данных');
   if(provenanceError)r=base;
   else{
    const model=v.temperatureMaterialModel||{type:'linear',alpha:v.tcr,coefficientUnit:v.tcrUnit,referenceTemperature:Number(v.Tref)};
    const out=window.EATemperatureResistance.linearResistanceCorrection({resistance:v.R,resistanceUnit:'Ом',measuredTemperature:v.T,measuredTemperatureUnit:'°C',referenceTemperature:v.Tref,referenceTemperatureUnit:'°C',coefficient:v.tcr,coefficientUnit:v.tcrUnit,direction:v.mode,model,uncertainty:v.uncertainty});
    EA_TEMP_UI.lastCorrectionResult=out;
    t.v.temperatureUncertaintyResult=out.uncertainty;
    const removeLabels=new Set(['Сопротивление при целевой температуре','Абсолютное изменение сопротивления','Относительное изменение сопротивления','Температурный коэффициент α','Температурный коэффициент TCR','Применённая формула']);
    r=[['Сопротивление при целевой температуре',out.resultOhm,'Ом'],['Абсолютное изменение сопротивления',out.deltaResistanceOhm,'Ом'],['Относительное изменение сопротивления',out.relativeChangePercent,'%'],['Применённая модель',out.modelType,''],['Модель отношения',model.type==='table'?'Линейная интерполяция внутри таблицы; за пределами диапазона — линейная экстраполяция по крайним точкам с предупреждением.':`Модель коэффициентов относительно ${model.referenceTemperature} °C.`,''],...base.filter(row=>!removeLabels.has(String(row[0]))&&String(row[0])!=='Ограничение модели')];
    if(out.coefficientPpmPerCelsius!==null)r.splice(3,0,['Температурный коэффициент TCR',out.coefficientPpmPerCelsius,'ppm/°C']);
    if(out.materialRangeStatus==='unverified')r.push(['Диапазон применимости не подтверждён','Расчёт выполнен, но материалу не задан проверенный температурный диапазон; проверьте применимость модели к обеим температурам.','','warn']);
    if(out.materialRangeStatus==='outside-confirmed-range')r.push(['Материал вне подтверждённого диапазона',(out.materialRangeWarnings||[]).join(' ')||'Одна или несколько температур вне подтверждённого диапазона; применена экстраполяция.','','warn']);
    if(out.materialRangeStatus==='bounded-by-table')r.push(['Диапазон табличной модели',`Расчёт внутри диапазона таблицы ${out.materialRange.minTemperatureC}…${out.materialRange.maxTemperatureC} °C.`,'']);
    if(out.materialTableAssumption)r.push(['Допущение табличной модели',out.materialTableUncertainty?.note||'',out.materialTableAssumption==='exact-values'?'':'']);
    if(model.type==='polynomial')r.push(['Ограничение модели','Полиномиальные коэффициенты и диапазон действия должны быть подтверждены указанным источником.','','warn']);
    if(model.type==='table'&&out.materialRangeStatus==='outside-confirmed-range')r.push(['Ограничение табличной модели','За пределами таблицы применена линейная экстраполяция по крайним точкам; это не подтверждённая интерполяция.','','warn']);
    if(out.uncertainty){
     const u=out.uncertainty;
     r.push(['Метод оценки неопределённости',u.method==='gum'?'Аналитическое распространение GUM':'Монте-Карло','']);
     r.push(['Комбинированная стандартная неопределённость uc',u.standardUncertaintyOhm,'Ом']);
     r.push(['Расширенная неопределённость U = k·uc',u.expandedUncertaintyOhm??u.expandedUncertainty,'Ом']);
     r.push(['Относительная стандартная неопределённость',out.relativeStandardUncertaintyPercent,'%']);
     r.push(['Относительная расширенная неопределённость',out.relativeExpandedUncertaintyPercent,'%']);
     if(u.method==='monte-carlo'){
      r.push(['Интервал охвата 95%',`${u.coverageInterval.lower.toPrecision(7)}…${u.coverageInterval.upper.toPrecision(7)} Ом`,'']);
      r.push(['Монте-Карло: параметры',`${u.iterations} выборок; seed ${u.seed}; отклонено ${u.rejectedSamples} (${((u.rejectedFraction??0)*100).toFixed(3)}%); сходимость ${u.converged?'подтверждена по среднему, неопределённости и интервалу охвата':'не подтверждена'}`,'']);
      if(!u.converged)r.push(['Сходимость Монте-Карло','Пакетная проверка не подтвердила стабильность среднего, стандартной неопределённости и интервала охвата; увеличьте итерации или проверьте распределения.','','warn']);
      r.push(['Распределения',JSON.stringify(u.distributions),'']);
      r.push(['Корреляции: метод',`${u.correlationMethod||'gaussian-copula'}; заданные и фактические коэффициенты Пирсона.`,'']);
      r.push(['Корреляции: заданные / фактические',JSON.stringify({target:u.targetCorrelations,actual:u.actualCorrelations}),'']);
      (u.correlationWarnings||[]).forEach(message=>r.push(['Ограничение корреляций',message,'','warn']));
     }
    }
   }
  }else r=t.fn(v);
  if(!Array.isArray(r))throw new Error('Расчётная функция вернула результат неверного формата');r=r.filter(row=>Array.isArray(row)&&row.length>=2).map(row=>[row[0]??'Результат',row[1]??'—',row[2]??'',row[3]??'']);if(!r.length)throw new Error('Расчётная функция не вернула ни одного результата')
 }catch(e){r=[['Ошибка расчёта',String(e&&e.message||'Проверьте исходные данные'),'','bad']]}
 const invalidOutput=r.some(row=>typeof row[1]==='number'&&!Number.isFinite(row[1])||(typeof row[1]==='string'&&/\b(?:NaN|Infinity|-Infinity)\b/.test(row[1])));r=r.map(row=>{const q=[...row];if(typeof q[1]==='number'&&!Number.isFinite(q[1])){q[1]='— (недостаточно данных)';q[3]=q[3]==='bad'?'bad':'warn'}else if(typeof q[1]==='string'&&/\b(?:NaN|Infinity|-Infinity)\b/.test(q[1])){q[1]=q[1].replace(/-?Infinity|NaN/g,'— (недостаточно данных)');q[3]=q[3]==='bad'?'bad':'warn'}return q});
 const normStatus=normStatusFor(t);
 const materialRange=t.v.temperatureMaterialRange;
 if(materialRange&&materialRange.min!==null&&materialRange.max!==null){
  const temperatures=t.id==='resistance_tcr_two_point'?[v.T1,v.T2]:[v.T,v.Tref];
  if(temperatures.some(value=>Number.isFinite(Number(value))&&(Number(value)<materialRange.min||Number(value)>materialRange.max)))r.push(['Материал вне указанного диапазона','Одна или несколько температур расчёта находятся вне диапазона, указанного для выбранного источника TCR. Экстраполяция не подтверждена.','','warn']);
 }
 const TP=window.EANormativeToolProfiles,toolProfile=TP&&TP.configFor&&TP.configFor(t)?TP.selectedProfile(t,v):null;
 const withToolProfile=fn=>{if(!toolProfile||!TP||!TP.setActiveProfile)return fn();TP.setActiveProfile(toolProfile);try{return fn()}finally{TP.setActiveProfile(null)}};
 const numericLinksHtml=withToolProfile(()=>window.EANormativeLinks&&window.EANormativeLinks.renderHtml?window.EANormativeLinks.renderHtml(t):'');
 const selectedNormative=toolProfile||(window.EANormative&&window.EANormative.state&&window.EANormative.state.profile);
const pueReqHtml=selectedNormative==='pue'&&window.EAPueReferenceView&&window.EAPueReferenceView.panelHtml?window.EAPueReferenceView.panelHtml(t,selectedNormative):'';
  const iecReqHtml=selectedNormative==='iec'&&window.EAIecReferenceView&&window.EAIecReferenceView.panelHtml?window.EAIecReferenceView.panelHtml(t,selectedNormative):'';
  const tableBindingHtml=numericLinksHtml+pueReqHtml+iecReqHtml;
 // Единый итог расчёта: краткий результат и все существенные оговорки в одном месте.
 const summaryRow=r.find(([l])=>/^(итог|результат|заключение|вывод|проверка соответствия|соответствие)$/i.test(String(l||'').trim()));
 const caveatRows=r.filter(row=>/оговорк|ограничени(?:е|я|й) (?:оценки|расч[её]та|применимости)|не заменяет данные/i.test(String(row[0]||'')) && String(row[1]||'').trim());
 const caveats=[...new Set(caveatRows.map(row=>String(row[1]).trim()))];
 const visibleRows=r.filter(row=>row!==summaryRow&&!caveatRows.includes(row));
 const badRows=r.filter(row=>row[3]==='bad'),warnRows=r.filter(row=>row[3]==='warn');
 let dryTitle='Расчёт выполнен',dryText='';
 if(summaryRow){dryTitle='Итог расчёта';dryText=String(summaryRow[1]??'');}
 else if(badRows.length){dryTitle='Требуется действие';dryText=String(badRows[0][0])+': '+String(badRows[0][1]??'проверка не пройдена');}
 else if(warnRows.length){dryTitle='Расчёт с ограничениями';dryText=String(warnRows[0][0])+': '+String(warnRows[0][1]??'требуется дополнительная проверка');}
 else if(invalidOutput){dryTitle='Не все результаты определены';dryText='Проверьте исходные данные; неопределённые величины не заменяются нулями.';}
 else {const firstNumeric=r.find(row=>typeof row[1]==='number'&&Number.isFinite(row[1]));dryText=firstNumeric?`${firstNumeric[0]} — ${fm(firstNumeric[1])} ${firstNumeric[2]||''}.`:'Результаты приведены ниже.';}
 if(caveats.length){const caveatText=caveats.filter(c=>!dryText.includes(c)).join(' ');if(caveatText)dryText+=(dryText?' ':'')+caveatText;}
 const dryClass=badRows.length?'bad':warnRows.length||invalidOutput?'warn':'ok';
 const guidance=$('#inputGuidance');if(guidance)guidance.innerHTML=inputGuidance(t,v,r,normStatus);
 let cableAdvice='';
 if(t.id==='cable_sizing_full'&&window.EANormative&&normStatus&&(badRows.length||r.some(row=>/не найден|не выполнен|отсутствует|недостаточно данных/i.test(String(row[1]||''))))){
   const N=window.EANormative,profile=N.state.profile,ctx={...v,installMethod:v.normMethod||v.method,method:v.normMethod||v.method,loadedConductors:v.loaded,coreCount:v.cores};
   const advice=N.recommendCableAlternatives(ctx,profile);
   if(advice.length)cableAdvice='<div class="norm-advice"><b>Возможные варианты в рамках выбранной нормы</b><p>Это варианты для повторного расчёта, а не автоматически подтверждённая замена. Фактическая прокладка и все поправки должны соответствовать выбранному варианту.</p><ul>'+advice.map(a=>`<li><b>${normEsc(a.label)}</b><br><span>${normEsc(a.note)}</span></li>`).join('')+'</ul></div>';
 }
 let toolAdvice='';
 if(typeof t.advice==='function'){
  try{toolAdvice=t.advice(t.v)||''}
  catch(error){toolAdvice=`<div class="row bad" role="alert">Не удалось построить рекомендации: ${normEsc(error.message)}</div>`}
 }
 $('#res').innerHTML=`<div class="dry-result ${dryClass}"><b>Итог расчёта</b><div><strong>${normEsc(dryTitle)}:</strong> ${normEsc(dryText)}</div></div>`+(invalidOutput?'<div class="row warn"><span>Не все результаты определены</span><b>Проверьте пустые поля и исходные данные</b></div>':'')+visibleRows.map(([l,x,u,w],i)=>{const opts=UNIT_GROUPS[u],outs=t.outUnits||(t.outUnits={}),sel=outs[i]||u,fac=unitFactor(u,sel),shown=typeof x==='number'&&opts&&opts.length>1?(x-(fac[2]||0))/(fac[1]||1):x;return `<div class="row ${w||''}"><span class="result-label">${l}</span><div class="result-value"><strong>${fm(shown)} ${opts&&opts.length>1?'':(u||'')}</strong>${opts&&opts.length>1?`<select class="unit-select result-unit" data-out-unit="${i}" aria-label="Единица результата">${opts.map(a=>`<option value="${a[0]}"${a[0]===sel?' selected':''}>${a[0]}</option>`).join('')}</select>`:''}</div></div>`}).join('')+toolAdvice+(normStatus?`<details class="norm-result-warning"><summary><b>О статусе нормативных данных</b></summary><p>${normEsc(normStatus.profile.label)}. ${normEsc(normStatus.message)}</p><p>Редакция: ${normEsc(normStatus.revision)}. ${normStatus.manualTable?'В этом расчёте используется ваша таблица допустимого тока.':''}${normStatus.manualCriteria?' В некоторых расчётах используются ваши дополнительные критерии.':''}${normStatus.requirements&&normStatus.requirements.length?' Затрагиваемые проверки: '+normEsc(normStatus.requirements.map(q=>q.label).join('; '))+'.':''} ${normStatus.standards&&normStatus.standards.length?'Нормативные ссылки: '+normEsc(normStatus.standards.map(q=>q.standard+' — '+q.scope).join('; '))+'.':''}</p>${normStatus.standards&&normStatus.standards.length?`<ul>${normStatus.standards.map(q=>`<li><b>${normEsc(q.standard)}</b>: ${normEsc(q.embedded)}</li>`).join('')}</ul>`:''}</details>`:'')+cableAdvice+tableBindingHtml+componentVisual(t)+(typeof t.chart==='function'?toolChartSvg(t.chart(t.v)):'');if(t.s==='faults'&&t.v.catalog==='all'){const area=t.id==='fault_vfd'?'drv':t.id==='fault_plc'?'plc':t.id==='fault_kip'?'kip':t.id==='fault_network'?'net':null;const catalog=window.EADiagnostics.modelCatalog(t.v.maker,t.v.model,area);const rows=catalog.records;const host=$('#res');if(host){const listHtml=rows.map(d=>'<article class="diagnostic-record" style="border:1px solid var(--border,#888);border-radius:10px;padding:12px;margin:10px 0"><h3 style="margin:0 0 8px">'+normEsc(d.code)+' — '+normEsc(d.title)+'</h3><p><b>Критичность:</b> <span>'+normEsc(d.severityLabel||'НЕИЗВЕСТНО')+'</span></p><p><b>Причина:</b> <span>'+normEsc(d.cause||'НЕИЗВЕСТНО: причина не заполнена в исходной записи.')+'</span></p><p><b>Проверки:</b></p><ul>'+((d.checks||[]).length?d.checks.map(x=>'<li>'+normEsc(x)+'</li>').join(''):'<li>НЕИЗВЕСТНО: список проверок отсутствует в исходной записи.</li>')+'</ul><p><b>Что измерить/считать:</b> <span>'+normEsc(d.measure||'НЕИЗВЕСТНО: измерения не указаны.')+'</span></p><p><b>Безопасность:</b> <span>'+normEsc(d.safety||'НЕИЗВЕСТНО: меры безопасности не указаны.')+'</span></p></article>').join('');host.innerHTML='<div class="dry-result warn"><b>Каталог ошибок: '+normEsc(catalog.maker+' '+catalog.model)+'</b><div>'+rows.length+' подтверждённых записей. <b>Полнота полного заводского перечня не подтверждена.</b></div><p><b>Статус:</b> <span>'+normEsc(catalog.status)+'</span></p><p><b>Для закрытия пробела нужен документ:</b> <span>'+normEsc(catalog.requiredDocument)+'</span></p></div>'+(rows.length?listHtml:'<div class="row warn"><b>НЕИЗВЕСТНО: модельная база ошибок не заполнена.</b><p>Программа не подставляет коды другой модели и не считает общие карты неисправностей заводскими кодами.</p></div>');}} if(window.EAResultBlocks)window.EAResultBlocks.render(t,v,r,$('#res'));}
const temperatureBaseCalc=calc;
calc=function(){temperatureBaseCalc();temperatureWorkflowUpdate(cur)};
document.addEventListener('input',e=>{
 if(!cur)return;
 const target=e.target;
 if(cur.id==='resistance_tcr_two_point'&&(target.matches('[data-temp-field]')||target.id==='temperatureTcrReference')){EA_TEMP_UI.tcrPoints=temperatureTcrPointData(true);temperatureWorkflowUpdate(cur)}
 if(cur.id==='winding_temperature_resistance'){
  if(target.matches('[data-phase-field="materialChoice"]')){
   const row=target.closest('[data-temp-phase]');
   if(row)temperatureApplyWindingMaterialChoice(row,target.value);
  }
  if(target.matches('[data-phase-field="constantMethod"]')){
   const row=target.closest('[data-temp-phase]');
   if(row)temperatureApplyWindingMethod(row,target.value);
  }
  if(target.matches('[data-phase-field]'))EA_TEMP_UI.phaseData=Object.fromEntries(temperatureWindingPhaseData().map(item=>[item.phase,item]));
  if(target.matches('[data-cooling-field]'))EA_TEMP_UI.coolingPoints=temperatureCoolingData(true);
  if(target.id==='temperatureThreshold')EA_TEMP_UI.threshold=target.value;
  if(target.id==='temperatureCoolingModel')EA_TEMP_UI.coolingModel=target.value;
  if(target.id==='temperatureCoolingMinimumR2')EA_TEMP_UI.coolingMinimumR2=target.value;
  if(target.id==='temperatureCoolingMaxExtrapolationRatio')EA_TEMP_UI.coolingMaxExtrapolationRatio=target.value;
  if(target.matches('[data-cooling-accept-reason]'))EA_TEMP_UI.acceptLowCoolingReason[target.dataset.coolingAcceptReason]=target.value;
  if(target.id==='temperatureCoolingAmbient')EA_TEMP_UI.coolingAmbientCelsius=target.value;
  if(target.id==='temperatureWindingUncertaintyMethod')EA_TEMP_UI.windingUncertaintyMethod=target.value;
  if(target.id==='temperatureWindingUncertaintyIterations')EA_TEMP_UI.windingUncertaintyIterations=target.value;
  if(target.id==='temperatureWindingUncertaintySeed')EA_TEMP_UI.windingUncertaintySeed=target.value;
  if(target.id==='temperatureWindingCoverageFactor')EA_TEMP_UI.windingCoverageFactor=target.value;
  if(target.id==='temperatureWindingCoverageProbability')EA_TEMP_UI.windingCoverageProbability=target.value;
  if(target.matches('[data-phase-field],[data-cooling-field],#temperatureThreshold,#temperatureChartStart,#temperatureChartEnd,#temperatureCoolingModel,#temperatureCoolingMinimumR2,#temperatureCoolingMaxExtrapolationRatio,#temperatureCoolingAmbient,#temperatureWindingUncertaintyMethod,#temperatureWindingUncertaintyIterations,#temperatureWindingUncertaintySeed,#temperatureWindingCoverageFactor,#temperatureWindingCoverageProbability'))temperatureWorkflowUpdate(cur);
  if(target.id==='temperatureShutdownAt')EA_TEMP_UI.shutdownAt=target.value;
 }
 if(cur.id==='resistance_temperature_correction'&&target.matches('[data-temperature-uncertainty]'))calc();
},true);
document.addEventListener('change',e=>{
 if(!cur)return;
 const target=e.target;
 if(cur.id==='resistance_tcr_two_point'&&(target.matches('[data-temp-field]')||target.id==='temperatureTcrReference')){EA_TEMP_UI.tcrPoints=temperatureTcrPointData(true);temperatureWorkflowUpdate(cur)}
 if(cur.id==='winding_temperature_resistance'){
  if(target.matches('[data-phase-field="materialChoice"]')){
   const row=target.closest('[data-temp-phase]');
   if(row)temperatureApplyWindingMaterialChoice(row,target.value);
  }
  if(target.matches('[data-phase-field="constantMethod"]')){
   const row=target.closest('[data-temp-phase]');
   if(row)temperatureApplyWindingMethod(row,target.value);
  }
  if(target.matches('[data-phase-field]'))EA_TEMP_UI.phaseData=Object.fromEntries(temperatureWindingPhaseData().map(item=>[item.phase,item]));
  if(target.matches('[data-cooling-field]'))EA_TEMP_UI.coolingPoints=temperatureCoolingData(true);
  if(target.id==='temperatureThreshold')EA_TEMP_UI.threshold=target.value;
  if(target.id==='temperatureCoolingModel')EA_TEMP_UI.coolingModel=target.value;
  if(target.id==='temperatureCoolingMinimumR2')EA_TEMP_UI.coolingMinimumR2=target.value;
  if(target.id==='temperatureCoolingMaxExtrapolationRatio')EA_TEMP_UI.coolingMaxExtrapolationRatio=target.value;
  if(target.matches('[data-cooling-accept-reason]'))EA_TEMP_UI.acceptLowCoolingReason[target.dataset.coolingAcceptReason]=target.value;
  if(target.id==='temperatureCoolingAmbient')EA_TEMP_UI.coolingAmbientCelsius=target.value;
  if(target.id==='temperatureWindingUncertaintyMethod')EA_TEMP_UI.windingUncertaintyMethod=target.value;
  if(target.id==='temperatureWindingUncertaintyIterations')EA_TEMP_UI.windingUncertaintyIterations=target.value;
  if(target.id==='temperatureWindingUncertaintySeed')EA_TEMP_UI.windingUncertaintySeed=target.value;
  if(target.id==='temperatureWindingCoverageFactor')EA_TEMP_UI.windingCoverageFactor=target.value;
  if(target.id==='temperatureWindingCoverageProbability')EA_TEMP_UI.windingCoverageProbability=target.value;
  if(target.matches('[data-cooling-accept-low]'))EA_TEMP_UI.acceptLowCooling[target.dataset.coolingAcceptLow]=target.checked;
  if(target.matches('[data-phase-field],[data-cooling-field],#temperatureThreshold,#temperatureChartStart,#temperatureChartEnd,#temperatureChartMetric,#temperatureCoolingModel,#temperatureCoolingMinimumR2,#temperatureCoolingMaxExtrapolationRatio,#temperatureCoolingAmbient,#temperatureWindingUncertaintyMethod,#temperatureWindingUncertaintyIterations,#temperatureWindingUncertaintySeed,#temperatureWindingCoverageFactor,#temperatureWindingCoverageProbability,[data-cooling-accept-low],[data-cooling-accept-reason]'))temperatureWorkflowUpdate(cur);
  if(target.id==='temperatureShutdownAt')EA_TEMP_UI.shutdownAt=target.value;
 }
 if(target.id==='temperatureMaterialPhase')EA_TEMP_UI.applyPhase=target.value;
 if(cur.id==='winding_temperature_resistance'&&target.id==='temperatureWindingMaterialChoice'){
  temperatureApplyWindingCoreMaterial(target.value);
  calc();
 }
 if(cur.id==='winding_temperature_resistance'&&target.id==='temperatureWindingMethod'){
  temperatureApplyWindingCoreMethod(target.value);
  calc();
 }
 if(cur.id==='resistance_tcr_two_point'&&target.id==='temperatureExperimentMethod'){
  cur.v.experimentMethod=target.value;
  const label=target.selectedOptions[0]?.textContent||'';
  const source=$('#panel [data-k="source"]');
  if(source&&!source.value&&target.value)source.value=`Метод измерения: ${label}`;
  calc();
 }
 if(cur.id==='resistance_tcr_two_point'&&target.id==='temperatureExperimentMaterialSelect'){
  const selected=target.value;
  cur.v.experimentMaterialChoice=selected;
  const material=temperatureResolveMaterialChoice(selected);
  if(material){
   const name=material.grade?`${material.name} / ${material.grade}`:material.name;
   const input=$('#temperatureExperimentMaterial');
   const calculatorInput=$('#panel [data-k="material"]');
   if(input)input.value=name;
   if(calculatorInput)calculatorInput.value=name;
  }
  calc();
 }
},true);
function temperatureApplyTcrMaterialSelection(value){
 if(!cur||cur.id!=='resistance_temperature_correction')return;
 cur.v.temperatureTcrMaterialId=value||'';
 if(!value||value==='manual'){
  delete cur.v.temperatureMaterialRange;
  delete cur.v.temperatureMaterialModel;
  return;
 }
 const [kind,id]=value.split(':',2);
 let material,model;
 if(kind==='ref'){
  material=window.EATemperatureMaterials.referenceTcr().find(item=>item.id===id);
  if(material)model={type:'linear',alpha:material.coefficient,coefficientUnit:material.unit,referenceTemperature:material.referenceTemperatureC};
 }else if(kind==='lib'){
  material=window.EATemperatureMaterials.get(id);
  if(material)model=window.EATemperatureMaterials.calculationModel(material);
 }
 if(!material||!model)throw new Error('Выбранный материал TCR не найден.');
 if(material.minTemperatureC!==null&&material.minTemperatureC!==undefined&&
    material.maxTemperatureC!==null&&material.maxTemperatureC!==undefined){
  model={...model,minTemperatureC:material.minTemperatureC,maxTemperatureC:material.maxTemperatureC};
 }
 const values={
  material:material.grade?`${material.name} / ${material.grade}`:material.name,
  tcr:material.coefficient??0,
  tcrUnit:material.unit||'ppm/°C',
  source:material.source||'',
  sourceStatus:material.status||'preliminary'
 };
 for(const[key,value]of Object.entries(values)){
  cur.v[key]=value;
  const field=$(`#panel [data-k="${key}"]`);
  if(field)field.value=String(value);
 }
 cur.v.temperatureMaterialModel=model;
 if(material.minTemperatureC!==null&&material.minTemperatureC!==undefined&&material.maxTemperatureC!==null&&material.maxTemperatureC!==undefined){
  cur.v.temperatureMaterialRange={min:material.minTemperatureC,max:material.maxTemperatureC};
 }else delete cur.v.temperatureMaterialRange;
}
document.addEventListener('change',e=>{
 if(e.target.id!=='temperatureTcrMaterialSelect')return;
 const notice=$('#temperatureTcrMaterialNotice');
 if(notice)notice.remove();
 try{
  temperatureApplyTcrMaterialSelection(e.target.value);
  calc();
 }catch(error){
  const message=document.createElement('p');
  message.id='temperatureTcrMaterialNotice';
  message.className='row bad';
  message.setAttribute('role','alert');
  message.textContent=`Не удалось выбрать материал TCR: ${error.message}`;
  e.target.insertAdjacentElement('afterend',message);
 }
},true);
document.addEventListener('input',e=>{if(cur&&cur.id==='resistance_temperature_correction'&&e.target.matches('#panel [data-k="material"],#panel [data-k="source"],#panel [data-k="tcr"],#panel [data-k="tcrUnit"]')){delete cur.v.temperatureMaterialRange;delete cur.v.temperatureMaterialModel;cur.v.temperatureTcrMaterialId='manual';const select=$('#temperatureTcrMaterialSelect');if(select)select.value='manual'}},true);
document.addEventListener('change',e=>{if(cur&&cur.id==='resistance_temperature_correction'&&e.target.matches('#panel [data-k="material"],#panel [data-k="source"],#panel [data-k="tcr"],#panel [data-k="tcrUnit"]')){delete cur.v.temperatureMaterialRange;delete cur.v.temperatureMaterialModel;cur.v.temperatureTcrMaterialId='manual';const select=$('#temperatureTcrMaterialSelect');if(select)select.value='manual'}},true);
document.addEventListener('input',e=>{if(e.target.matches('[data-temperature-point-field]')){EA_TEMP_UI.temperaturePoints=temperaturePointData(true);temperaturePointRefreshSelector()}},true);
document.addEventListener('change',e=>{if(e.target.matches('[data-temperature-point-field]')){EA_TEMP_UI.temperaturePoints=temperaturePointData(true);temperaturePointRefreshSelector()}if(e.target.id==='temperatureCorrectionPoint')EA_TEMP_UI.selectedTemperaturePointId=e.target.value},true);
document.addEventListener('input',e=>{if(e.target.dataset.k){if(cur&&cur.s==='faults'){cur.v.catalog='';cur.v.catalogDismissed=false}calc();refreshFieldVisibility()}if(e.target.dataset.k==='code'&&cur&&cur.s==='faults'){document.querySelectorAll('#panel [data-diagnostic-selector]').forEach(x=>x.style.display=e.target.value.trim()?'':'none')}if(e.target.id==='q'){if(e.target.value.trim()&&favoritesOnly){favoritesOnly=false;accordionState={};searchSnapshot=null;lastQuery=''}$('#favnav').textContent=favoritesOnly?'← Все расчёты':'★ Избранное';list()}});
document.addEventListener('change',e=>{if(e.target.id==='temperatureMaterialSelect'){const id=e.target.value;if(!id){temperatureMaterialRefresh({open:true});return}try{const material=window.EATemperatureMaterials.get(id);if(!material)throw new Error('Выбранный материал больше не существует');temperatureMaterialRefresh({selectedId:id,open:true});temperatureMaterialFillForm(material)}catch(error){temperatureMaterialRefresh({message:error.message,error:true,open:true})}return}if(e.target.dataset.unitK){if(cur){cur.units=cur.units||{};cur.units[e.target.dataset.unitK]=e.target.value;render()}return}if(e.target.dataset.outUnit!==undefined){if(cur){cur.outUnits=cur.outUnits||{};cur.outUnits[e.target.dataset.outUnit]=e.target.value;calc()}return}if(e.target.dataset.k){if(cur&&cur.s==='faults'){cur.v.catalogDismissed=false;cur.v.catalog=''}calc();if(cur&&((cur.kindOptions&&e.target.dataset.k===(cur.kindKey||'kind'))||(cur.s==='faults'&&['maker','model','searchMode'].includes(e.target.dataset.k))||(cur.id==='awg'&&['mode','basis','series'].includes(e.target.dataset.k))||(cur.id==='kty84'&&e.target.dataset.k==='mod')||(cur.id==='ntc'&&e.target.dataset.k==='m')||(cur.id==='color'&&e.target.dataset.k==='bands')||(cur.id==='vfdreactor'&&e.target.dataset.k==='type')||(cur.id==='cable_sizing_full'&&['ph','currentType'].includes(e.target.dataset.k))))render()}});
document.addEventListener('change',e=>{if(cur?.id==='bare_wire_ampacity_pue'&&['S','kind'].includes(e.target.dataset.k))render()},true);
document.addEventListener('keydown',e=>{if(e.target.id==='home'&&(e.key==='Enter'||e.key===' ')){e.preventDefault();goHome()}});
function temperatureHandleAction(button){
 try{
  if(button.id==='temperaturePointAdd'){
   EA_TEMP_UI.temperaturePoints=temperaturePointData();EA_TEMP_UI.temperaturePoints.push({id:`tp-${Date.now()}`,category:'custom',unit:'°C'});
   const host=$('#temperaturePointsHost');if(host)host.innerHTML=temperaturePointTable();temperaturePointRefreshSelector();return true;
  }
  if(button.dataset.temperaturePointRemove){
   EA_TEMP_UI.temperaturePoints=temperaturePointData().filter(point=>point.id!==button.dataset.temperaturePointRemove);
   const host=$('#temperaturePointsHost');if(host)host.innerHTML=temperaturePointTable();temperaturePointRefreshSelector();return true;
  }
  if(button.id==='temperaturePointApply'){
   EA_TEMP_UI.selectedTemperaturePointId=$('#temperatureCorrectionPoint')?.value||'';
   temperaturePointApply();return true;
  }
  if(button.id==='temperatureTcrAdd'){
   EA_TEMP_UI.tcrPoints=temperatureTcrPointData(true);EA_TEMP_UI.tcrPoints.push({id:`p-${Date.now()}`});
   const table=$('#temperatureTcrTable');if(table)table.innerHTML=temperatureTcrTable();temperatureWorkflowUpdate(cur);return true;
  }
  if(button.dataset.tempRemove){
   EA_TEMP_UI.tcrPoints=temperatureTcrPointData(true).filter(point=>point.id!==button.dataset.tempRemove);
   if(!EA_TEMP_UI.tcrPoints.length)EA_TEMP_UI.tcrPoints=[{id:`p-${Date.now()}`}];
   const table=$('#temperatureTcrTable');if(table)table.innerHTML=temperatureTcrTable();temperatureWorkflowUpdate(cur);return true;
  }
  if(button.id==='temperatureTcrSave'){temperatureSaveRecord('experiment');return true}
  if(button.id==='temperatureTcrCsv'){const points=temperatureTcrPointData();if(!points.length)throw new RangeError('Нет точек для экспорта.');const keys=Object.keys(points[0]);temperatureDownload('electroassist-temperature-tcr.csv',temperatureCsv([keys,...points.map(point=>keys.map(key=>point[key]))]),'text/csv;charset=utf-8');return true}
  if(button.id==='temperatureTcrSvg'){const svg=$('#temperatureTcrChart');if(!svg)throw new Error('Сначала введите достаточные корректные точки для построения графика.');temperatureDownload('electroassist-temperature-tcr.svg',svg.outerHTML.replace('<svg ','<svg xmlns="http://www.w3.org/2000/svg" '),'image/svg+xml');return true}
  if(button.id==='temperatureWindingSave'){temperatureSaveRecord('winding-test');return true}
  if(button.id==='temperatureCoolingAdd'){
   EA_TEMP_UI.coolingPoints=temperatureCoolingData(true);EA_TEMP_UI.coolingPoints.push({id:`c-${Date.now()}`,phase:'U'});
   const table=$('#temperatureCoolingTable');if(table)table.innerHTML=temperatureCoolingTable();temperatureWorkflowUpdate(cur);return true;
  }
  if(button.dataset.coolingRemove){
   EA_TEMP_UI.coolingPoints=temperatureCoolingData(true).filter(point=>point.id!==button.dataset.coolingRemove);
   if(!EA_TEMP_UI.coolingPoints.length)EA_TEMP_UI.coolingPoints=[{id:`c-${Date.now()}`}];
   const table=$('#temperatureCoolingTable');if(table)table.innerHTML=temperatureCoolingTable();temperatureWorkflowUpdate(cur);return true;
  }
  if(button.id==='temperatureThermalSave'){temperatureSaveRecord('thermal-series');return true}
  if(button.id==='temperatureCorrectionSave'){temperatureSaveRecord('correction');return true}
  if(button.id==='temperatureThermalCsv'){
   const points=EA_TEMP_UI.lastThermalRows||[];if(!points.length)throw new RangeError('Нет данных временного ряда для экспорта.');
   const keys=[...new Set(points.flatMap(point=>Object.keys(point)))];
   temperatureDownload('electroassist-temperature-series.csv',temperatureCsv([keys,...points.map(point=>keys.map(key=>point[key]))]),'text/csv;charset=utf-8');return true;
  }
  if(button.id==='temperatureThermalSvg'){
   const svg=$('#temperatureThermalSvgView');if(!svg)throw new Error('Сначала введите не менее двух корректных точек для построения графика.');
   temperatureDownload('electroassist-temperature-series.svg',svg.outerHTML.replace('<svg ','<svg xmlns="http://www.w3.org/2000/svg" '),'image/svg+xml');return true;
  }
  if(button.id==='temperatureDataExport'){
   const data=window.EATemperatureData.exportData();temperatureDownload('electroassist-temperature-data.json',JSON.stringify(data,null,2),'application/json');return true;
  }
  if(button.id==='temperatureDataImport'){$('#temperatureDataFile')?.click();return true}
  if(button.dataset.tempLoad){const record=window.EATemperatureData.get(button.dataset.tempLoad);if(!record)throw new Error('Запись больше не существует.');temperatureLoadRecord(record);return true}
  if(button.dataset.tempDelete){
   if(window.confirm('Удалить сохранённую запись с этого устройства?')){window.EATemperatureData.remove(button.dataset.tempDelete);EA_TEMP_UI.chartRecordIds=EA_TEMP_UI.chartRecordIds.filter(id=>id!==button.dataset.tempDelete);temperatureRefreshHistory();temperatureWorkflowUpdate(cur)}
   return true;
  }
  if(button.dataset.tempCsv){const record=window.EATemperatureData.get(button.dataset.tempCsv);if(!record)throw new Error('Запись больше не существует.');temperatureDownload(`electroassist-${record.type}-${record.id}.csv`,temperatureRecordCsv(record),'text/csv;charset=utf-8');return true}
  if(button.dataset.tempPrint){const record=window.EATemperatureData.get(button.dataset.tempPrint);if(!record)throw new Error('Запись больше не существует.');temperaturePrintRecord(record);return true}
  if(button.dataset.tempCompare){
   const id=button.dataset.tempCompare;
   EA_TEMP_UI.chartRecordIds=EA_TEMP_UI.chartRecordIds.includes(id)?EA_TEMP_UI.chartRecordIds.filter(item=>item!==id):[...EA_TEMP_UI.chartRecordIds,id];
   temperatureRefreshHistory();temperatureWorkflowUpdate(cur);return true;
  }
 }catch(error){temperatureWorkflowNotice(error.message,true);return true}
 return false;
}
document.addEventListener('click',e=>{
 if(e.target.closest('#home')){goHome();return}
 const b=e.target.closest('button');if(!b)return;
 if(temperatureHandleAction(b))return;
 if(b.id==='temperatureMaterialExport'){try{const blob=new Blob([JSON.stringify(window.EATemperatureMaterials.exportData(),null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='electroassist-temperature-materials.json';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)}catch(error){temperatureMaterialRefresh({message:`Экспорт не выполнен: ${error.message}`,error:true,open:true})}}
 else if(b.id==='temperatureMaterialImport'){$('#temperatureMaterialFile')?.click()}
 else if(b.id==='temperatureMaterialNew'){temperatureMaterialRefresh({open:true});return}
 else if(b.id==='temperatureMaterialSave'){try{const selectedId=$('#temperatureMaterialSelect')?.value||'',saved=window.EATemperatureMaterials.save(temperatureMaterialForm(),selectedId);temperatureMaterialRefresh({selectedId:saved.id,message:'Запись сохранена на этом устройстве.',open:true})}catch(error){const notice=$('#temperatureMaterialNotice');if(notice){notice.textContent=error.message;notice.className='row bad';notice.setAttribute('role','alert')}}}
 else if(b.id==='temperatureMaterialDelete'){const id=$('#temperatureMaterialSelect')?.value||'';if(!id)return;if(window.confirm('Удалить выбранную запись из локальной библиотеки?')){try{window.EATemperatureMaterials.remove(id);temperatureMaterialRefresh({message:'Запись удалена.',open:true})}catch(error){const notice=$('#temperatureMaterialNotice');if(notice){notice.textContent=error.message;notice.className='row bad';notice.setAttribute('role','alert')}}}}
 else if(b.id==='temperatureMaterialApply'){try{
  const id=$('#temperatureMaterialSelect')?.value||'',material=window.EATemperatureMaterials.get(id);if(!material)throw new Error('Сначала выберите сохранённую запись');
  if(cur.id==='resistance_temperature_correction'){
   const source=material.source+(material.sourceRevision?' ('+material.sourceRevision+')':'');
   const values={material:material.name,source,tcr:material.coefficient??'',tcrUnit:material.unit,sourceStatus:material.status};
   for(const[key,value]of Object.entries(values)){cur.v[key]=value;const field=$(`#panel [data-k="${key}"]`);if(field)field.value=String(value)}
   cur.v.temperatureMaterialModel=window.EATemperatureMaterials.calculationModel(material);
   cur.v.temperatureMaterialRange={min:material.minTemperatureC,max:material.maxTemperatureC};calc();
   temperatureMaterialRefresh({selectedId:id,open:true,message:'Модель, источник и материал применены. Проверьте диапазон и область действия.'});
  }else if(cur.id==='winding_temperature_resistance'){
   const phase=$('#temperatureMaterialPhase')?.value||'U';EA_TEMP_UI.applyPhase=phase;
   const phaseData=Object.fromEntries(temperatureWindingPhaseData().map(item=>[item.phase,item]));
   const target=phaseData[phase]||{phase,windingId:phase};
   target.material=material.name;
   if(material.windingConstantCelsius!==null)target.materialConstantCelsius=String(material.windingConstantCelsius);
   phaseData[phase]=target;EA_TEMP_UI.phaseData=phaseData;
   const table=$('#temperatureWindingTable');if(table)table.innerHTML=temperaturePhaseTable();
   temperatureWorkflowUpdate(cur);
   temperatureMaterialRefresh({selectedId:id,open:true,message:material.windingConstantCelsius===null?'Материал применён к выбранной фазе; документированная константа K отсутствует и не подставлена.':'Материал и документированная константа K применены только к выбранной фазе.'});
  }else throw new Error('Библиотеку материалов можно применять к коррекции сопротивления или фазе обмотки.');
 }catch(error){const notice=$('#temperatureMaterialNotice');if(notice){notice.textContent=error.message;notice.className='row bad';notice.setAttribute('role','alert')}}}
 else if(b.dataset.o)openTool(b.dataset.o,b.dataset.p?{P:N(b.dataset.p),U:N(b.dataset.u),ph:N(b.dataset.u)>=380?3:1}:{});
 else if(b.id==='diagAll'){if(cur&&cur.s==='faults'&&cur.v.maker&&cur.v.model){cur.v.catalog='all';cur.v.catalogDismissed=false;render()} }
 else if(b.id==='diagBack'){if(cur&&cur.s==='faults'){cur.v.catalog='';cur.v.catalogDismissed=true;render()}}
 else if(b.id==='diagSearch'){if(cur&&cur.s==='faults'){cur.v.catalogDismissed=false;cur.v.catalog=(cur.v.searchMode==='maker'&&!String(cur.v.code||'').trim()&&!String(cur.v.symptom||'').trim()&&cur.v.maker&&cur.v.model)?'all':'';render()}}
 else if(b.id==='advToggle'){if(cur){cur.advOpen=!cur.advOpen;render()}}
 else if(b.id==='bk'){$('#app').classList.remove('open')}
 else if(b.id==='norm'||b.id==='normInline'){openNormSettings()}
 else if(b.id==='favnav'){favoritesOnly=!favoritesOnly;$('#q').value='';lastQuery='';searchSnapshot=null;$('#favnav').textContent=favoritesOnly?'← Все расчёты':'★ Избранное';list();$('#app').classList.remove('open')}
 else if(b.id==='fv'){const i=favs.indexOf(cur.id);i<0?favs.push(cur.id):favs.splice(i,1);saveFav();render();list()}
 else if(b.id==='th'){const r=document.documentElement,d=r.dataset.theme==='dark'||(!r.dataset.theme&&matchMedia('(prefers-color-scheme:dark)').matches);r.dataset.theme=d?'light':'dark'}
 else if(b.id==='st'){const r=runTests(),ok=r.filter(x=>x[3]).length;$('#panel').innerHTML=`<h2 style="margin-top:0;font-size:18px">Самотест: ${ok} из ${r.length}</h2><div class="res">${r.map(x=>`<div class="row ${x[3]?'ok':'bad'}"><span>${x[3]?'✓':'✗'} ${x[0]}</span><b>${fm(x[1],4)} (ожид. ${x[2]})</b></div>`).join('')}</div><div class="th">Эталонные примеры из реестра тестов ТЗ (раздел 32).</div>`;$('#app').classList.add('open')}});
 document.addEventListener('input',e=>{if(cur?.id==='resistance_temperature_correction'&&e.target.matches('[data-temperature-uncertainty],[data-temperature-covariance],[data-temperature-distribution],#temperatureUncertaintyIterations,#temperatureUncertaintySeed,#temperatureCoverageProbability,#temperatureCustomDistributions'))calc()},true);
 document.addEventListener('change',e=>{if(cur?.id==='resistance_temperature_correction'&&e.target.matches('[data-temperature-uncertainty],[data-temperature-covariance],[data-temperature-distribution],#temperatureUncertaintyMethod,#temperatureUncertaintyIterations,#temperatureUncertaintySeed,#temperatureCoverageProbability,#temperatureCustomDistributions'))calc()},true);
 document.addEventListener('change',e=>{if(e.target.id==='temperatureMaterialResistivityUnit'){const value=$('#temperatureMaterialResistivity')?.value||'',oldUnit=EA_TEMP_UI.materialResistivityUnit||'Ω·m',newUnit=e.target.value;if(value.trim()){try{const base=window.EATemperatureMaterials.resistivityToOhmMeter(value,oldUnit);$('#temperatureMaterialResistivity').value=String(window.EATemperatureMaterials.ohmMeterToResistivity(base,newUnit))}catch(error){e.target.value=oldUnit;const notice=$('#temperatureMaterialNotice');if(notice){notice.textContent=`Не удалось преобразовать удельное сопротивление: ${error.message}`;notice.className='row bad';notice.setAttribute('role','alert')}return}}EA_TEMP_UI.materialResistivityUnit=newUnit;return}if(e.target.id!=='temperatureMaterialTemplate'||!e.target.value)return;try{const item=window.EATemperatureMaterials.getTemplate(e.target.value);if(!item)throw new Error('Шаблон материала больше не существует.');$('#temperatureMaterialName').value=item.name;$('#temperatureMaterialCategory').value=item.category;$('#temperatureMaterialFamily').value=item.family||'user';const notice=$('#temperatureMaterialNotice');if(notice){notice.textContent='Заполнен только шаблон названия и категории. TCR, источник и температурный диапазон необходимо внести по проверенным данным.';notice.className='row warn';notice.setAttribute('role','status')}}catch(error){temperatureMaterialRefresh({message:error.message,error:true,open:true})}});
 document.addEventListener('change',async e=>{if(!['temperatureMaterialFile','temperatureDataFile'].includes(e.target.id))return;const input=e.target,file=input.files&&input.files[0];if(!file)return;const isData=input.id==='temperatureDataFile';try{const limit=isData?10*1024*1024:2*1024*1024;if(file.size>limit)throw new Error(`Файл превышает ограничение ${Math.round(limit/1024/1024)} МБ`);const data=JSON.parse(await file.text());if(isData){const result=window.EATemperatureData.importData(data);temperatureWorkflowNotice(`Импорт завершён: добавлено ${result.added}, без изменений ${result.skipped}.`);temperatureRefreshHistory()}else{const result=window.EATemperatureMaterials.importData(data);temperatureMaterialRefresh({message:`Импорт завершён: добавлено ${result.added}, без изменений ${result.skipped}.`,open:true})}}catch(error){if(isData)temperatureWorkflowNotice(`Импорт отменён: ${error.message}`,true);else temperatureMaterialRefresh({message:`Импорт отменён: ${error.message}`,error:true,open:true})}finally{input.value=''}});
 document.addEventListener('change',e=>{const f=e.target.closest&&e.target.closest('#list [data-filter]');if(!f)return;if(f.dataset.filter==='section'){catalogFilters.section=f.value;catalogFilters.subsection=''}else if(f.dataset.filter==='subsection')catalogFilters.subsection=f.value;list()});
 document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('#list [data-filter-tag],#list [data-filter-reset]');if(!b)return;e.preventDefault();if(b.hasAttribute('data-filter-reset')){catalogFilters={section:'',subsection:'',tags:[]}}else{const tag=b.dataset.filterTag;catalogFilters.tags=catalogFilters.tags.includes(tag)?catalogFilters.tags.filter(x=>x!==tag):catalogFilters.tags.concat(tag)}list()});
 document.addEventListener('toggle',e=>{const d=e.target;if(d.matches&&d.matches('details[data-ak]')&&!$('#q').value.trim()&&!favoritesOnly)accordionState[d.dataset.ak]=d.open},true);
updateNormButton();
list();
