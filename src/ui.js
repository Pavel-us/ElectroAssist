const ANDROID_APP=!!window.EA_ANDROID_APP;
const $=s=>document.querySelector(s);let cur=null,favs=[],accordionState={},searchSnapshot=null,lastQuery='';let favoritesOnly=false;let printTablesChoice=false,printTablesCur=null;let toolReturnStack=[];
let catalogFilters={section:'',subsection:'',tags:[]};
const EA_TEMP_UI={tcrPoints:[{id:'p1'},{id:'p2'}],phaseNames:['U','V','W'],coolingPoints:[],coolingModel:'fixed',coolingMinimumR2:.95,coolingMaxExtrapolationRatio:1,coolingAmbientCelsius:'',acceptLowCooling:{},acceptLowCoolingReason:{},windingUncertaintyMethod:'auto',windingUncertaintyIterations:100000,windingUncertaintySeed:1,windingCoverageFactor:2,windingCoverageProbability:.95,temperaturePoints:[],selectedTemperaturePointId:'',chartMetric:'temperature',chartStart:'',chartEnd:'',message:'',messageError:false,chartRecordIds:[],applyPhase:'U',covariances:{},uncertaintyMethod:'auto',uncertaintyIterations:100000,uncertaintySeed:1,coverageProbability:.95,distributions:{},draftRestored:'',tcrUnits:{}};
try{favs=JSON.parse(localStorage.getItem('fav')||'[]')}catch(e){}
let JR=[];try{JR=JSON.parse(localStorage.getItem('jr')||'[]')}catch(e){}
const saveJr=()=>{try{localStorage.setItem('jr',JSON.stringify(JR));return true}catch(e){return false}};
const saveFav=()=>{try{localStorage.setItem('fav',JSON.stringify(favs))}catch(e){}};
const PINS_KEY=(window.EACompare&&window.EACompare.PIN_KEY)||'ea.pinnedCalculations.v1';
let PINS=[];try{PINS=window.EACompare?window.EACompare.normalizePinnedList(JSON.parse(localStorage.getItem(PINS_KEY)||'[]')):[];}catch(e){PINS=[]}
const savePins=()=>{try{localStorage.setItem(PINS_KEY,JSON.stringify(PINS));return true}catch(e){return false}};
let compareState={aId:'',bId:'',onlyDiff:false};
try{const A=window.EAToolAliases;if(A){const f=A.migrateFavorites(favs),j=A.migrateJournal(JR);if(JSON.stringify(f)!==JSON.stringify(favs)){favs=f;saveFav()}if(JSON.stringify(j)!==JSON.stringify(JR)){JR=j;saveJr()}}}catch(e){}
const ESTIMATE_MODE_KEY='ea.estimateMode.v1';
let estimateModeGlobal=false;try{estimateModeGlobal=localStorage.getItem(ESTIMATE_MODE_KEY)==='1'}catch(e){}
if(typeof window!=='undefined')window.EAEstimateProfileActive=estimateModeGlobal;
function estimateModeEnabled(){return estimateModeGlobal}
function setEstimateModeEnabled(value){estimateModeGlobal=!!value;if(typeof window!=='undefined')window.EAEstimateProfileActive=estimateModeGlobal;try{localStorage.setItem(ESTIMATE_MODE_KEY,estimateModeGlobal?'1':'0')}catch(e){}}
const RECENT_KEY='ea.recentTools.v1',RECENT_LIMIT_KEY='ea.recentToolsLimit.v1',RECENT_DEFAULT_LIMIT=12,RECENT_HISTORY_LIMIT=300;
function normalizeRecentLimit(value){const n=Math.floor(Number(value));return Number.isFinite(n)&&n>=1?Math.min(n,RECENT_HISTORY_LIMIT):RECENT_DEFAULT_LIMIT}
let recentTools=[];try{recentTools=JSON.parse(localStorage.getItem(RECENT_KEY)||'[]')}catch(e){recentTools=[]}
if(!Array.isArray(recentTools))recentTools=[];
recentTools=recentTools.filter(x=>typeof x==='string'&&x).slice(0,RECENT_HISTORY_LIMIT);
let recentLimit=RECENT_DEFAULT_LIMIT;try{recentLimit=normalizeRecentLimit(localStorage.getItem(RECENT_LIMIT_KEY))}catch(e){recentLimit=RECENT_DEFAULT_LIMIT}
try{const A=window.EAToolAliases;if(A&&A.migrateIdList){const m=A.migrateIdList(recentTools).slice(0,RECENT_HISTORY_LIMIT);if(JSON.stringify(m)!==JSON.stringify(recentTools)){recentTools=m;localStorage.setItem(RECENT_KEY,JSON.stringify(recentTools))}}}catch(e){}
function normEsc(x){return String(x??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')}
function normStatusFor(t){const TP=window.EANormativeToolProfiles;const s=TP&&TP.statusFor?TP.statusFor(t,t&&t.v):null;return s||(window.EANormative&&window.EANormative.status(t))}
function highlightInvalidInput(t,r){
 const panel=$('#panel');if(!panel)return;
 panel.querySelectorAll('.fields label.input-error').forEach(el=>el.classList.remove('input-error'));
 const errRow=(r||[]).find(row=>row[3]==='bad'&&/^(Ошибка|Ошибка ввода|Проверка исходных данных|Расчёт остановлен)/i.test(String(row[0]||'')));
 if(!errRow)return;
 const norm=s=>String(s||'').toLowerCase().replace(/ё/g,'е').replace(/[^a-zа-я0-9]+/g,' ').trim();
 const msg=norm(errRow[1]),matches=[];
 for(const label of panel.querySelectorAll('.fields label')){
  const input=label.querySelector('[data-k]');if(!input||!fieldVisible(t,input.dataset.k))continue;
  const text=norm((label.querySelector('.field-label')||label).textContent||'');if(text.length<4)continue;
  if(msg.includes(text))matches.push({label,input});
 }
 if(matches.length!==1)return;
 const m=matches[0];m.label.classList.add('input-error');
 const focus=(m.input.closest('label')||m.label).querySelector('input,select,textarea')||m.input;
 try{if(focus&&typeof focus.scrollIntoView==='function')focus.scrollIntoView({block:'nearest',behavior:'smooth'})}catch(_){try{focus&&focus.scrollIntoView&&focus.scrollIntoView(false)}catch(__){}}
}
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
 if(estimateModeEnabled()){
  b.textContent='Профиль Оценка без таблиц';
  b.title='Сейчас для расчётов выбран оценочный профиль: нормативные таблицы IEC/ПУЭ не применяются. Нажмите, чтобы изменить профиль.';
  return;
 }
 const p=N.profile||{};
 const short=p.short||p.label||'не выбрано';
 b.textContent='Норматив '+short;
 b.title='Сейчас для расчётов выбран: '+(p.label||short)+'. Нажмите, чтобы выбрать другую систему норм.';
}
function refreshAfterNormChange(){if(cur&&cur.v)delete cur.v.normProfile;updateNormButton();if(cur)render();else{list();const P=$('#panel');if(P&&P.querySelector('.home-page'))renderHome()}}
function goHome(){
 if(window.EARefHub&&typeof window.EARefHub.reset==='function')window.EARefHub.reset();
 cur=null;favoritesOnly=false;searchSnapshot=null;lastQuery='';catalogFilters={section:'',subsection:'',tags:[]};accordionState={};
 const q=$('#q');if(q)q.value='';
 const fav=$('#favnav');if(fav)fav.textContent='★ Избранное';
 list();
 // On wide screens the panel is always visible next to the list, so removing
 // only the "open" class would leave the Journal or a calculator on screen and
 // the logo would look unresponsive. Clear the panel explicitly.
 const p=$('#panel');if(p)p.innerHTML='';
 renderHome();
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
 const estimateSelected=estimateModeEnabled();
 const profileOptions=Object.entries(profiles).map(([k,v])=>`<option value="${k}"${!estimateSelected&&x.profile===k?' selected':''}>${normEsc(v.label)}</option>`).join('')+`<option value="estimate"${estimateSelected?' selected':''}>Оценочный расчёт (без таблиц)</option>`;
 const activeProfileForDescription=estimateSelected?'estimate':x.profile;
 profileDescriptions.estimate='Оценочный расчёт без нормативных таблиц IEC/ПУЭ: формулы и явные инженерные допущения. Для поддерживаемых инструментов считает без таблиц, а инструменты без оценочной ветки скрывает и не подставляет нормативные данные.';
 d.innerHTML=`<form method="dialog" id="normForm"><div class="norm-head"><div><h2>Настройки расчётов</h2><p>Выберите систему норм, по которой будут выполняться расчёты.</p></div><div class="norm-head-actions"><button type="button" class="wiki-help norm-help" data-wiki-guide="norms" aria-label="Справка по нормам и профилям" title="Как выбрать систему норм">?</button><button type="button" id="normClose" aria-label="Закрыть">✕</button></div></div>
 <section class="norm-simple"><label class="norm-main-label" for="normProfile">Какие нормы использовать?</label><select name="profile" id="normProfile" class="norm-profile-select">${profileOptions}</select><p id="normProfileDescription" class="norm-friendly-help">${normEsc(profileDescriptions[activeProfileForDescription]||'Выберите подходящую систему норм.')}</p>
 <div class="norm-friendly-note"><b>Важно</b><span>Программа использует доступные данные. Если проверенной таблицы для выбранной нормы нет, она предупредит об этом — выбирать редакцию или искать документы вручную не требуется.</span></div>
 <div class="norm-simple-actions"><button type="button" class="p" id="normApply">Применить выбор</button></div></section></form>`;
 if(!d.open)d.showModal();
 const form=d.querySelector('#normForm'),profileSelect=d.querySelector('#normProfile');
 profileSelect.onchange=e=>{const id=e.target.value;d.querySelector('#normProfileDescription').textContent=profileDescriptions[id]||'Выбранный профиль нормативных требований.'};
 d.querySelector('#normApply').onclick=()=>{const profile=profileSelect.value;if(profile==='estimate'){setEstimateModeEnabled(true)}else{setEstimateModeEnabled(false);N.save({profile,...N.settingsFor(profile)})}d.close();refreshAfterNormChange()};
 d.querySelector('#normClose').onclick=()=>d.close();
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
function resolveTool(id){
 const A=window.EAToolAliases;
 return (A&&A.resolve&&A.resolve(id,T))||T.find(t=>t.id===id)||null;
}
function rememberRecent(id){
 const A=window.EAToolAliases;
 const rid=String(A&&A.resolveId?A.resolveId(id):id);
 if(!rid||!T.some(t=>t.id===rid))return;
 recentTools=[rid].concat(recentTools.filter(x=>x!==rid)).slice(0,RECENT_HISTORY_LIMIT);
 try{localStorage.setItem(RECENT_KEY,JSON.stringify(recentTools))}catch(e){}
}
function saveRecentLimit(value){
 recentLimit=normalizeRecentLimit(value);
 try{localStorage.setItem(RECENT_LIMIT_KEY,String(recentLimit))}catch(e){}
 return recentLimit;
}
function clearRecentTools(){
 recentTools=[];
 try{localStorage.removeItem(RECENT_KEY)}catch(e){}
}
function recentSettingsStatus(){
 if(!recentTools.length)return'Список пуст';
 const shown=Math.min(recentTools.length,recentLimit);
 return `Показывается: ${shown} из ${recentTools.length}`;
}
function homeCardHtml(t,badge){
 const section=SEC[t.s]?SEC[t.s][0]:subgroup(t);
 return `<button type="button" class="card home-card" style="--c:${SEC[t.s][1]}" data-o="${normEsc(t.id)}" title="${normEsc(t.n)}"><span>${badge?`<b class="home-card-badge">${normEsc(badge)}</b>`:''}${favs.includes(t.id)?'★ ':''}${normEsc(t.n)}<small>${normEsc(section)}</small></span></button>`;
}
function startPageHtml(){
 const recent=[];
 for(const id of recentTools){
  const t=resolveTool(id);
  if(t&&toolAvailableInCurrentProfile(t)&&!recent.some(x=>x.id===t.id))recent.push(t);
  if(recent.length>=recentLimit)break;
 }
 const favorites=T.filter(t=>favs.includes(t.id)&&toolAvailableInCurrentProfile(t));
 let html='<div class="home-page">';
 html+='<div class="home-head"><div><h2>Последние и избранное</h2><p>Быстрый доступ к расчётам без поиска по каталогу.</p></div></div>';
 html+='<div class="home-panels">';
 html+='<section class="home-section" data-home-section="recent"><div class="home-section-head"><h3>Последние расчёты</h3>'+(recent.length?`<span class="home-count">${recent.length}</span>`:'')+'</div>';
 html+=recent.length?`<div class="home-grid">${recent.map((t,i)=>homeCardHtml(t,i===0?'последний':'')).join('')}</div>`:'<p class="home-empty">Здесь появятся расчёты, которые вы открывали. Откройте любой инструмент — он автоматически попадёт в этот список.</p>';
 html+='</section>';
 html+='<section class="home-section" data-home-section="favorites"><div class="home-section-head"><h3>★ Избранное</h3>'+(favorites.length?`<span class="home-count">${favorites.length}</span>`:'')+'</div>';
 html+=favorites.length?`<div class="home-grid">${favorites.map(t=>homeCardHtml(t)).join('')}</div>`:'<p class="home-empty">Пока пусто. Откройте расчёт и нажмите ☆ в его заголовке, чтобы добавить инструмент сюда.</p>';
 html+='</section></div></div>';
 return html;
}
function renderHome(){
 const P=$('#panel');if(!P)return;
 P.innerHTML=startPageHtml();
}
function catalogFilterActive(){return !!(catalogFilters.section||catalogFilters.subsection||catalogFilters.tags.length)}
function filterControlsHtml(){
 const S=window.EACatalogStructure,G=window.EAToolTags;if(!S||!G)return'';
 const active=catalogFilterActive();
 const sectionOptions=S.SECTIONS.map(section=>`<option value="${section.key}"${section.key===catalogFilters.section?' selected':''}>${normEsc(section.title)}</option>`).join('');
 const subsectionOptions=(catalogFilters.section?S.subsectionsFor(catalogFilters.section):[]).map(sub=>`<option value="${normEsc(sub.name)}"${sub.name===catalogFilters.subsection?' selected':''}>${normEsc(sub.name)}</option>`).join('');
 const tagButtons=G.TAGS.map(tag=>`<button type="button" class="tag-chip${catalogFilters.tags.includes(tag.id)?' on':''}" data-filter-tag="${tag.id}" aria-pressed="${catalogFilters.tags.includes(tag.id)}" title="${normEsc(tag.label)}">${normEsc(tag.label)}</button>`).join('');
 return `<div class="filter-row"><label>Раздел<select data-filter="section"><option value="">Все разделы</option>${sectionOptions}</select></label><label>Подраздел<select data-filter="subsection"${catalogFilters.section?'':' disabled'}><option value="">Все подразделы</option>${subsectionOptions}</select></label><button type="button" class="filter-reset" data-filter-reset${active?'':' disabled'}>Сбросить</button></div><div class="tag-filter"><span>Теги</span><div class="tag-chips">${tagButtons}</div></div>`;
}
function catalogFilterBar(q){
 const S=window.EACatalogStructure,G=window.EAToolTags;if(!S||!G)return'';
 if(menuSettings()&&menuSettings().filtersHidden())return'';
 const active=catalogFilterActive();
 const summary=active?`Фильтры: ${catalogFilters.tags.length?catalogFilters.tags.length+' тег(ов)':''}${catalogFilters.tags.length&&(catalogFilters.section||catalogFilters.subsection)?' · ':''}${catalogFilters.section?(S.sectionTitle(catalogFilters.section)||catalogFilters.section):''}${catalogFilters.subsection?' / '+catalogFilters.subsection:''}`:'Фильтры: раздел, подраздел, теги';
 return `<details class="catalog-filters"${active?' open':''}><summary>${normEsc(summary)}<span>${active?'Активны':'32 тега'}</span></summary>${filterControlsHtml()}</details>`;
}
function toolRefButton(t){
 const H=window.EARefHub;if(!H||typeof H.refsForTool!=='function'||!t)return'';
 const refs=H.refsForTool(t.id);if(!refs.length)return'';
 const label=refs.length===1?'📖 Справочник по теме':'📖 Справочник по теме ('+refs.length+')';
 return `<button type="button" class="tool-ref-btn" data-tool-refs="${normEsc(t.id)}" title="Открыть справочник по теме расчёта">${normEsc(label)}</button>`;
}
function toolTagsBlock(t){
 const G=window.EAToolTags;if(!G)return'';
 const labels=G.labelsFor(t.id);if(!labels.length)return'';
 return `<div class="tool-tags"><span>Теги:</span>${labels.map(label=>`<span class="tag-chip static">${normEsc(label)}</span>`).join('')}</div>`;
}
function menuSettings(){return window.EAMenuSettings||null}
function menuHiddenNotice(t){
 const M=menuSettings();if(!M||!t)return'';
 const c=M.hiddenContext(t.id);if(!c)return'';
 const label=c.level==='section'?`Показывать раздел «${c.title}» в меню`:c.level==='subsection'?`Показывать подраздел «${c.title}» в меню`:'Показывать этот инструмент в меню';
 const reason=c.level==='section'?'Раздел скрыт в меню.':c.level==='subsection'?'Подраздел скрыт в меню.':'Инструмент скрыт в меню.';
 return `<div class="menu-hidden-note" id="menuHiddenNotice"><span>${normEsc(reason)}</span><label><input type="checkbox" data-menu-show-kind="${normEsc(c.level)}" data-menu-show-key="${normEsc(c.key)}" data-menu-show-sub="${normEsc(c.sub||'')}"> ${normEsc(label)}</label></div>`;
}
function updateMenuHiddenNotice(){
 const P=$('#panel');if(!P||!cur)return;
 const old=P.querySelector('#menuHiddenNotice');if(old)old.remove();
 const html=menuHiddenNotice(cur);if(!html)return;
 const head=P.querySelector('.tool-head');
 if(head)head.insertAdjacentHTML('beforebegin',html);else P.insertAdjacentHTML('afterbegin',html);
}
function refreshMenuAfterVisibilityChange(){
 list();
 updateMenuHiddenNotice();
}
function menuFooterHtml(){
 const M=menuSettings();if(!M)return'';
 const hidden=M.hiddenCount(),backup=M.restoreInfo();
 if(hidden)return `<div class="menu-footer"><span class="menu-footer-hint">Скрыто инструментов: ${hidden}</span><button type="button" class="menu-footer-btn" data-menu-action="show-all">Показать все</button></div>`;
 if(backup)return `<div class="menu-footer"><span class="menu-footer-hint">Показаны все разделы</span><button type="button" class="menu-footer-btn" data-menu-action="restore-menu">Вернуть как было${backup.tools?' ('+backup.tools+')':''}</button></div>`;
 return '';
}
function menuTreeForCurrentProfile(M){
 if(!M||typeof M.tree!=='function')return[];
 const stateFor=list=>{const total=list.length;let visible=0;for(const t of list)if(M.isVisible(t.id))visible++;return{total,visible,checked:total>0&&visible===total,indeterminate:visible>0&&visible<total,hidden:total>0&&visible===0}};
 return M.tree().map(sec=>{
  const subsections=(sec.subsections||[]).map(sub=>{
   const tools=(sub.tools||[]).filter(t=>toolAvailableInCurrentProfile(t.id));
   if(!tools.length)return null;
   return Object.assign({},sub,{tools},stateFor(tools));
  }).filter(Boolean);
  if(!subsections.length)return null;
  const all=subsections.reduce((list,sub)=>list.concat(sub.tools),[]);
  return Object.assign({},sec,{subsections},stateFor(all));
 }).filter(Boolean);
}
function menuTreeIdsForNode(M,kind,key,sub){
 const tree=menuTreeForCurrentProfile(M);
 if(kind==='tool')return [key];
 if(kind==='section'){const sec=tree.find(x=>x.key===key);return sec?sec.subsections.reduce((ids,x)=>ids.concat(x.tools.map(t=>t.id)),[]):[]}
 if(kind==='subsection'){const sec=tree.find(x=>x.key===key);const item=sec&&sec.subsections.find(x=>x.name===sub);return item?item.tools.map(t=>t.id):[]}
 return [];
}
function menuTreeHtml(filter){
 const M=menuSettings();if(!M)return'';
 const norm=s=>String(s||'').toLocaleLowerCase('ru').replace(/ё/g,'е');
 const query=norm(filter).trim();
 const matches=text=>!query||norm(text).includes(query);
 let out='';
 const mobileFilters=typeof window!=='undefined'&&typeof window.matchMedia==='function'&&window.matchMedia('(max-width:760px), (max-height:560px) and (max-width:1024px) and (orientation:landscape)').matches;
 const filtersOn=!M.filtersHidden();
 if(!mobileFilters&&(!query||matches('фильтры раздел подраздел теги фильтр')))out+=`<details class="menu-tree-section menu-tree-ui-section" data-menu-section="filters" open><summary><span class="menu-tree-label"><input type="checkbox" data-menu-kind="filters"${filtersOn?' checked':''}><span>Фильтры</span></span><span class="menu-tree-count" data-menu-count-kind="filters">${filtersOn?'показаны':'скрыты'}</span></summary><div class="menu-tree-body"><p class="menu-settings-hint" style="margin:4px 0 2px">Панель над списком: раздел, подраздел, теги.</p></div></details>`;
 for(const sec of menuTreeForCurrentProfile(M)){
  const secMatch=matches(sec.title+' '+sec.key);
  const blocks=[];
  for(const sub of sec.subsections){
   const subMatch=secMatch||matches(sub.name);
   const tools=subMatch?sub.tools:sub.tools.filter(t=>matches(t.title+' '+t.id));
   if(!tools.length)continue;
   const st=sub;
   blocks.push(`<div class="menu-tree-subhead"><label><input type="checkbox" data-menu-kind="subsection" data-menu-key="${normEsc(sec.key)}" data-menu-sub="${normEsc(sub.name)}"${st.checked?' checked':''}${st.indeterminate?' data-indeterminate="1"':''}><span>${normEsc(sub.name)}</span></label><span class="menu-tree-count" data-menu-count-kind="subsection" data-menu-count-key="${normEsc(sec.key)}" data-menu-count-sub="${normEsc(sub.name)}">${st.visible}/${st.total}</span></div><div class="menu-tree-tools">${tools.map(t=>`<label class="menu-tree-tool"><input type="checkbox" data-menu-kind="tool" data-menu-key="${normEsc(t.id)}"${t.visible?' checked':''}><span>${normEsc(t.title)}</span></label>`).join('')}</div>`);
  }
  if(!blocks.length)continue;
  const st=sec;
  out+=`<details class="menu-tree-section" data-menu-section="${normEsc(sec.key)}"${query?' open':''}><summary><span class="menu-tree-label"><input type="checkbox" data-menu-kind="section" data-menu-key="${normEsc(sec.key)}"${st.checked?' checked':''}${st.indeterminate?' data-indeterminate="1"':''}><span>${normEsc(sec.title)}</span></span><span class="menu-tree-count" data-menu-count-kind="section" data-menu-count-key="${normEsc(sec.key)}">${st.visible}/${st.total}</span></summary><div class="menu-tree-body">${blocks.join('')}</div></details>`;
 }
 return out||'<p class="th">Ничего не найдено.</p>';
}
function syncMenuTreeStates(d){
 const M=menuSettings();if(!M||!d)return;
 const tree=menuTreeForCurrentProfile(M),sections=new Map(tree.map(sec=>[sec.key,sec]));
 const findSub=(key,sub)=>{const sec=sections.get(key);return sec&&sec.subsections.find(x=>x.name===sub)};
 d.querySelectorAll('input[data-menu-kind]').forEach(inp=>{
  const kind=inp.dataset.menuKind,key=inp.dataset.menuKey||'',sub=inp.dataset.menuSub||'';
  const st=kind==='filters'?{checked:!M.filtersHidden(),indeterminate:false}:kind==='section'?(sections.get(key)||{checked:false,indeterminate:false}):kind==='subsection'?(findSub(key,sub)||{checked:false,indeterminate:false}):M.toolState(key);
  inp.checked=!!st.checked;inp.indeterminate=!!st.indeterminate;
 });
 d.querySelectorAll('[data-menu-count-kind]').forEach(el=>{
  const kind=el.dataset.menuCountKind,key=el.dataset.menuCountKey||'',sub=el.dataset.menuCountSub||'';
  if(kind==='filters'){el.textContent=M.filtersHidden()?'скрыты':'показаны';return}
  const st=kind==='section'?sections.get(key):findSub(key,sub);
  el.textContent=st?st.visible+'/'+st.total:'0/0';
 });
 const counter=d.querySelector('#menuHiddenCount');
 if(counter)counter.textContent=M.hiddenCount()?'Скрыто инструментов: '+M.hiddenCount():'Все разделы показаны';
 const restoreBtn=d.querySelector('#menuRestoreAll');
 if(restoreBtn){const info=M.restoreInfo();restoreBtn.hidden=!(info&&(info.tools>0||info.filters));restoreBtn.textContent=info&&info.tools?'Вернуть как было ('+info.tools+')':'Вернуть как было'}
}
function setMenuNodeFromCheckbox(M,inp){
 const kind=inp.dataset.menuKind,key=inp.dataset.menuKey||'',sub=inp.dataset.menuSub||'',hide=!inp.checked;
 if(kind==='filters'){M.setFiltersHidden(hide);if(hide)catalogFilters={section:'',subsection:'',tags:[]}}
 else if(kind==='tool')M.setToolHidden(key,hide);
 else menuTreeIdsForNode(M,kind,key,sub).forEach(id=>M.setToolHidden(id,hide));
}
function refreshHeaderVisibility(){
 const M=menuSettings();
 for(const id of ['tpl','proto','sch','jl','cmp','favnav','norm']){
  const btn=document.getElementById(id);if(!btn)continue;
  const visible=!M||typeof M.isHeaderButtonVisible!=='function'||M.isHeaderButtonVisible(id);
  btn.hidden=!visible;
 }
 refreshLibraryEntry();
}
function refreshLibraryEntry(){
 const btn=document.getElementById('lib');if(!btn)return;
 const M=menuSettings();
 const allowed=!M||typeof M.isHeaderButtonVisible!=='function'||M.isHeaderButtonVisible('lib');
 const has=!!(window.EALibraryReader&&typeof window.EALibraryReader.hasContent==='function'&&window.EALibraryReader.hasContent());
 btn.hidden=!(has&&allowed);
}
function pluginSettingsHtml(){
 const P=window.EAPlugins;
 if(!P||typeof P.listPlugins!=='function')return '<p class="plugin-empty">Модуль плагинов не загружен.</p>';
 const list=P.listPlugins();
 if(!list.length)return '<p class="plugin-empty">Плагины не установлены. Импортируйте файл .eaplug.json.</p>';
 return list.map(p=>{
  const caps=Array.isArray(p.capabilities)?p.capabilities.join(', '):'';
  const library=Array.isArray(p.capabilities)&&p.capabilities.includes('library')&&p.enabled&&p.documentsCount>0;
  return `<div class="plugin-row" data-plugin-id="${normEsc(p.id)}"><div><b>${normEsc(p.name)}</b> <small>v${normEsc(p.version)} · ${normEsc(p.id)}</small>${p.description?`<div class="plugin-meta">${normEsc(p.description)}</div>`:''}<div class="plugin-meta">Возможности: ${normEsc(caps||'—')} · документов: ${Number(p.documentsCount)||0}${p.author?` · автор: ${normEsc(p.author)}`:''}</div></div><div class="plugin-actions"><label><input type="checkbox" data-plugin-toggle="${normEsc(p.id)}"${p.enabled?' checked':''}> включён</label>${library?`<button type="button" class="p" data-plugin-open-library="${normEsc(p.id)}">Открыть библиотеку</button>`:''}<button type="button" data-plugin-remove="${normEsc(p.id)}">Удалить</button></div></div>`;
 }).join('');
}
function renderPluginSettings(d,message,isError){
 const host=d.querySelector('#pluginsList');if(host)host.innerHTML=pluginSettingsHtml();
 const count=d.querySelector('#pluginsCount');
 if(count){const n=window.EAPlugins&&typeof window.EAPlugins.listPlugins==='function'?window.EAPlugins.listPlugins().length:0;count.textContent=n?`Установлено: ${n}`:'';}
 const msg=d.querySelector('#pluginsMessage');if(msg){msg.textContent=message||'';msg.className='plugin-message'+(isError?' bad':message?' ok':'');}
 refreshLibraryEntry();
}
function mainProfileSummary(){
 const PP=window.EAProtocolProfiles;
 const p=PP&&typeof PP.active==='function'?PP.active():null;
 if(!p)return 'Профиль не выбран — данные в документы не подставляются.';
 const parts=[p.engineer_name,p.engineer_position,p.lab_name].filter(Boolean);
 return parts.length?'Активный профиль: '+parts.join(' · '):'Активный профиль не заполнен.';
}
function openMenuSettings(){
 const M=menuSettings();if(!M)return;
 let d=document.getElementById('menuSettingsDialog');
 if(!d){d=document.createElement('dialog');d.id='menuSettingsDialog';d.className='menu-settings-dialog';document.body.appendChild(d)}
 const theme=M.getTheme();
 const headerButtons=typeof M.headerButtons==='function'?M.headerButtons():[];
 d.innerHTML=`<form method="dialog" id="menuSettingsForm"><div class="norm-head"><div><h2>Настройки</h2><p>Профиль, тема оформления, главная страница, кнопки шапки, разделы меню и плагины.</p></div><button type="button" id="menuSettingsClose" aria-label="Закрыть">✕</button></div>
 <section class="menu-settings-section"><h3>Профиль</h3><p class="menu-settings-hint" id="menuProfileSummary">${normEsc(mainProfileSummary())}</p><div class="menu-tree-actions"><button type="button" id="menuProfileOpen">Открыть профиль…</button></div><p class="menu-settings-hint">Организация, ФИО, должность, подпись, печать и логотип основного пользователя. Применяются к протоколам, служебным запискам и схемам.</p></section>
 <section class="menu-settings-section"><h3>Тема оформления</h3><div class="theme-options" role="radiogroup" aria-label="Тема оформления">${[['system','Системная'],['light','Светлая'],['dark','Тёмная']].map(([v,l])=>`<label class="theme-option"><input type="radio" name="menuTheme" value="${v}"${theme===v?' checked':''}><span>${l}</span></label>`).join('')}</div></section>
 <section class="menu-settings-section"><div class="menu-settings-toolbar"><h3>Главная страница</h3><span class="menu-hidden-count" id="recentToolsCount"></span></div><p class="menu-settings-hint">На стартовой странице в правой панели показываются последние открытые расчёты и избранное. История открытий сохраняется, поэтому увеличение количества сразу покажет и более ранние расчёты. Очистка последних не удаляет избранное и сами инструменты.</p><div class="recent-limit-row"><label for="recentLimit">Сколько последних расчётов показывать на главной</label><input type="number" id="recentLimit" min="1" max="${RECENT_HISTORY_LIMIT}" step="1" inputmode="numeric" value="${recentLimit}"></div><div class="menu-tree-actions"><button type="button" id="recentClear">Очистить последние</button></div></section>
 <section class="menu-settings-section"><div class="menu-settings-toolbar"><h3>Кнопки в шапке</h3><span class="menu-hidden-count" id="headerButtonsCount"></span></div><p class="menu-settings-hint">Отметьте кнопки, которые показывать в шапке. «О программе / справка» и «Настройки» остаются всегда; скрытые кнопки можно вернуть здесь же, данные не удаляются.</p><div id="headerButtonsList" class="header-buttons-list">${headerButtons.map(b=>`<label class="header-button-option"><input type="checkbox" data-header-button="${normEsc(b.id)}"${b.visible?' checked':''}><span>${normEsc(b.label)}</span></label>`).join('')}</div><div class="menu-tree-actions"><button type="button" id="headerButtonsAll">Показать все кнопки</button></div></section>
 <section class="menu-settings-section"><div class="menu-settings-toolbar"><h3>Разделы меню</h3><span class="menu-hidden-count" id="menuHiddenCount"></span></div><p class="menu-settings-hint">Отметьте разделы, подразделы и инструменты, которые должны быть в меню. Скрытые инструменты по-прежнему находятся через поиск.</p><input type="search" id="menuSettingsSearch" class="menu-settings-search" placeholder="Найти раздел, подраздел или инструмент…" aria-label="Поиск по разделам и инструментам"><div class="menu-tree-actions"><button type="button" id="menuShowAll">Показать все</button><button type="button" id="menuRestoreAll" hidden>Вернуть как было</button></div><div id="menuTree" class="menu-tree"></div></section>
 <section class="menu-settings-section"><div class="menu-settings-toolbar"><h3>Плагины</h3><span class="menu-hidden-count" id="pluginsCount"></span></div><p class="menu-settings-hint">Подключение библиотек документов и схем в формате .eaplug.json. Плагины содержат только данные и не исполняют код.</p><div class="menu-tree-actions"><button type="button" id="pluginImport">Импортировать плагин</button><input type="file" id="pluginImportFile" accept=".json,application/json" hidden></div><div id="pluginsMessage" class="plugin-message" role="status"></div><div id="pluginsList" class="plugins-list"></div></section>
 <div class="menu-settings-actions"><button type="button" class="p" id="menuSettingsDone">Готово</button></div></form>`;
 if(!d.open)d.showModal();
 const treeEl=d.querySelector('#menuTree'),searchEl=d.querySelector('#menuSettingsSearch');
 const renderTree=()=>{treeEl.innerHTML=menuTreeHtml(searchEl.value);syncMenuTreeStates(d)};
 renderTree();
 searchEl.addEventListener('input',renderTree);
 treeEl.addEventListener('click',e=>{
  const inp=e.target.closest&&e.target.closest('input[data-menu-kind]');
  if(inp)e.stopPropagation();
 });
 treeEl.addEventListener('change',e=>{
  const inp=e.target.closest&&e.target.closest('input[data-menu-kind]');if(!inp)return;
  setMenuNodeFromCheckbox(M,inp);syncMenuTreeStates(d);refreshMenuAfterVisibilityChange();
 });
 d.querySelector('#menuSettingsForm').addEventListener('submit',e=>e.preventDefault());
 d.querySelector('#menuShowAll').addEventListener('click',()=>{M.showAll();syncMenuTreeStates(d);refreshMenuAfterVisibilityChange()});
 d.querySelector('#menuRestoreAll').addEventListener('click',()=>{if(M.restoreAll()){syncMenuTreeStates(d);refreshMenuAfterVisibilityChange()}});
 const updateRecent=()=>{const c=d.querySelector('#recentToolsCount');if(c)c.textContent=recentSettingsStatus();const btn=d.querySelector('#recentClear');if(btn)btn.disabled=!recentTools.length};
 updateRecent();
 const recentLimitInput=d.querySelector('#recentLimit');
 const applyRecentLimit=()=>{if(!recentLimitInput)return;recentLimitInput.value=String(saveRecentLimit(recentLimitInput.value));updateRecent();const P=$('#panel');if(P&&P.querySelector('.home-page'))renderHome()};
 if(recentLimitInput){
  recentLimitInput.addEventListener('change',applyRecentLimit);
  recentLimitInput.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();applyRecentLimit();recentLimitInput.blur()}});
 }
 const recentClearBtn=d.querySelector('#recentClear');
 if(recentClearBtn)recentClearBtn.addEventListener('click',()=>{clearRecentTools();updateRecent();const P=$('#panel');if(P&&P.querySelector('.home-page'))renderHome()});
 d.querySelector('#menuSettingsClose').addEventListener('click',()=>d.close());
 d.querySelector('#menuSettingsDone').addEventListener('click',()=>d.close());
 const profileOpen=d.querySelector('#menuProfileOpen');
 if(profileOpen)profileOpen.addEventListener('click',()=>{d.close();if(window.EAProtocols&&typeof window.EAProtocols.openMainProfile==='function')window.EAProtocols.openMainProfile()});
 d.querySelectorAll('input[name="menuTheme"]').forEach(r=>r.addEventListener('change',()=>{if(r.checked)M.applyTheme(r.value)}));
 const headerList=d.querySelector('#headerButtonsList');
 const updateHeaderButtonsCount=()=>{const c=d.querySelector('#headerButtonsCount');if(c)c.textContent=typeof M.hiddenHeaderCount==='function'&&M.hiddenHeaderCount()?`Скрыто: ${M.hiddenHeaderCount()}`:''};
 if(headerList)headerList.addEventListener('change',e=>{
  const inp=e.target.closest&&e.target.closest('[data-header-button]');if(!inp||typeof M.setHeaderButtonHidden!=='function')return;
  M.setHeaderButtonHidden(inp.getAttribute('data-header-button'),!inp.checked);
  refreshHeaderVisibility();updateHeaderButtonsCount();
 });
 const headerAll=d.querySelector('#headerButtonsAll');
 if(headerAll)headerAll.addEventListener('click',()=>{
  if(typeof M.showAllHeaderButtons==='function')M.showAllHeaderButtons();
  if(headerList)headerList.querySelectorAll('[data-header-button]').forEach(x=>{x.checked=true});
  refreshHeaderVisibility();updateHeaderButtonsCount();
 });
 updateHeaderButtonsCount();
 renderPluginSettings(d);
 const pluginImportBtn=d.querySelector('#pluginImport'),pluginImportFile=d.querySelector('#pluginImportFile'),pluginsList=d.querySelector('#pluginsList');
 if(pluginImportBtn&&pluginImportFile)pluginImportBtn.addEventListener('click',()=>pluginImportFile.click());
 if(pluginImportFile)pluginImportFile.addEventListener('change',async e=>{
  const file=e.target.files&&e.target.files[0];if(!file)return;
  try{
   if(!window.EAPlugins){renderPluginSettings(d,'Модуль плагинов не загружен.',true);return}
   if(file.size>window.EAPlugins.MAX_FILE_BYTES){renderPluginSettings(d,`Файл плагина слишком большой (максимум ${Math.round(window.EAPlugins.MAX_FILE_BYTES/1024/1024*10)/10} МБ).`,true);return}
   const result=window.EAPlugins.installJson(await file.text());
   if(!result.ok){renderPluginSettings(d,(result.errors||['Не удалось установить плагин']).join(' '),true);return}
   renderPluginSettings(d,`Плагин «${result.plugin.name}» установлен и включён.`);
  }catch(error){renderPluginSettings(d,'Не удалось импортировать плагин: '+(error&&error.message?error.message:String(error)),true)}
  finally{e.target.value=''}
 });
 if(pluginsList)pluginsList.addEventListener('change',e=>{
  const inp=e.target.closest&&e.target.closest('[data-plugin-toggle]');if(!inp||!window.EAPlugins)return;
  const enabled=!!inp.checked;window.EAPlugins.setEnabled(inp.getAttribute('data-plugin-toggle'),enabled);
  renderPluginSettings(d,enabled?'Плагин включён.':'Плагин отключён.');
 });
 if(pluginsList)pluginsList.addEventListener('click',e=>{
  const b=e.target.closest&&e.target.closest('button');if(!b||!window.EAPlugins)return;
  const removeId=b.getAttribute('data-plugin-remove');
  if(removeId){if(!window.confirm('Удалить плагин и его локальные данные?'))return;window.EAPlugins.remove(removeId);renderPluginSettings(d,'Плагин удалён.');return}
  const openId=b.getAttribute('data-plugin-open-library');
  if(openId){d.close();if(window.EALibraryReader)window.EALibraryReader.openLibrary({pluginId:openId})}
 });
 if(!d.dataset.bound){d.dataset.bound='1';d.addEventListener('click',e=>{if(e.target===d)d.close()})}
}
function list(){
 const raw=$('#q').value.trim().toLowerCase(),q=favoritesOnly?'':raw,L=$('#list');
 if(!lastQuery&&raw){searchSnapshot={...accordionState};L.querySelectorAll('details[data-ak]').forEach(d=>{searchSnapshot[d.dataset.ak]=d.open})}
 if(lastQuery&&!raw&&searchSnapshot){accordionState={...searchSnapshot};searchSnapshot=null}
 lastQuery=raw;let h=catalogFilterBar(q);
 const MS=menuSettings();
 const showHiddenSearch=!!q||catalogFilterActive();
 const hideForMenu=!!MS&&!favoritesOnly&&!showHiddenSearch;
 const profileVisible=t=>toolAvailableInCurrentProfile(t);
 const menuVisible=t=>profileVisible(t)&&(!hideForMenu||MS.isVisible(t.id));
 const hiddenBadge=id=>(MS&&!MS.isVisible(id)&&(q||catalogFilterActive()||favoritesOnly))?' <em class="menu-hidden-badge">скрыт</em>':'';
 const m=q.match(/(\d+(?:[.,]\d+)?)\s*(?:квт|kw)\D*?(\d{2,3})\s*(?:в|v)?/i);
 if(m&&!favoritesOnly){const t=T[0],U=N(m[2]),v=vals(t,{P:N(m[1]),U,ph:U>=380?3:1}),r=t.fn(v);h+=`<div class="quick"><b>Быстрый ответ:</b> ${r.map(x=>x[0]+' '+fm(x[1])+' '+x[2]).join(' · ')}<br><button class="p" data-o="quick" data-P="${m[1]}" data-U="${U}">Открыть расчёт</button></div>`}
 const match=t=>{const S=window.EACatalogSearch;return S?S.matches(t,q,catalogFilters):(!q||(t.n+' '+t.y+' '+SEC[t.s][0]+' '+subgroup(t)).toLowerCase().includes(q))};
 const matchMenu=t=>match(t)&&menuVisible(t);
 const card=t=>{const tags=catalogTagSummary(t.id);return `<button class="card ${cur&&cur.id===t.id?'on':''}" style="--c:${SEC[t.s][1]}" data-o="${t.id}"><span>${favs.includes(t.id)?'★ ':''}${t.n}${hiddenBadge(t.id)}<small>${subgroup(t)}${tags?' · '+tags:''}</small></span></button>`};
 if(favoritesOnly){const fv=T.filter(t=>favs.includes(t.id)&&profileVisible(t));h+=`<details class="category" data-ak="fav" open><summary>★ Избранное <span>${fv.length}</span></summary>${fv.map(card).join('')||'<p class="th" style="padding:12px">Пока пусто. Откройте расчёт и нажмите ☆, чтобы добавить его сюда.</p>'}</details>`+menuFooterHtml();L.innerHTML=h;return}
 const fv=T.filter(t=>favs.includes(t.id)&&profileVisible(t)&&match(t));if(fv.length&&!q)h+='<details class="category" data-ak="fav" open><summary>★ Избранное <span>'+fv.length+'</span></summary>'+fv.map(card).join('')+'</details>';
 const renderToolGroups=(ts,s)=>{const groups={};for(const t of ts){const g=subgroup(t);(groups[g]||(groups[g]=[])).push(t)}let out='';const order=window.EACatalogStructure?window.EACatalogStructure.subsectionNames(s):[];const rank=g=>{const i=order.indexOf(g);return i<0?1e9:i};const gnames=Object.keys(groups).sort((a,b)=>rank(a)-rank(b));for(const g of gnames){const cards=groups[g].map(card).join('');if(gnames.length===1){out+=cards}else{out+=`<details class="subcategory" data-ak="sub:${s}:${g.replace(/&/g,'&amp;').replace(/"/g,'&quot;')}"><summary>${g}<span>${groups[g].length}</span></summary>${cards}</details>`}}return out};
 const sectionKeys=window.EACatalogStructure?(window.EACatalogStructure.ALL||window.EACatalogStructure.SECTIONS).map(x=>x.key):Object.keys(SEC);for(const s of sectionKeys){if(SEC[s][2])continue;const own=T.filter(t=>t.s===s&&matchMenu(t)).sort((a,b)=>(a.w||50)-(b.w||50)||a.n.localeCompare(b.n,'ru'));const children=Object.keys(SEC).filter(k=>SEC[k][2]===s).map(k=>({key:k,tools:T.filter(t=>t.s===k&&matchMenu(t)).sort((a,b)=>(a.w||50)-(b.w||50)||a.n.localeCompare(b.n,'ru'))})).filter(x=>x.tools.length);const count=own.length+children.reduce((n,x)=>n+x.tools.length,0);if(!count)continue;const open=q?' open':'';const secHidden=MS&&MS.sectionState(s).hidden&&(q||catalogFilterActive())?' <em class="menu-hidden-badge">скрыт</em>':'';h+=`<details class="category" data-ak="cat:${s}"${open} style="--c:${SEC[s][1]}"><summary>${SEC[s][0]}${secHidden} <span>${count}</span></summary>${renderToolGroups(own,s)}`;for(const child of children){h+=`<details class="subcategory" data-ak="subcat:${child.key}"${open}><summary>${SEC[child.key][0]}<span>${child.tools.length}</span></summary>${renderToolGroups(child.tools,child.key)}</details>`}h+='</details>'}
 const refs=!catalogFilterActive()&&typeof refList==='function'?refList(q):'';
 const refCount=typeof window.refCount==='function'?window.refCount(q):(window.REF||[]).filter(r=>!q||(r.t+' '+r.y).toLowerCase().includes(q)).length;
 if(refs)h+=`<details class="category references" data-ak="refs"${q?' open':''}><summary>Справочники <span>${refCount}</span></summary>${refs.replace('<div class="sec">Справочник</div>','')}</details>`;
 const visibleCount=MS?T.filter(t=>profileVisible(t)&&MS.isVisible(t.id)).length:T.filter(profileVisible).length;
 if(MS&&!favoritesOnly&&!q&&!catalogFilterActive()&&visibleCount===0)h+='<div class="menu-empty-note">В меню не выбрано ни одного раздела.<br><button type="button" class="menu-footer-btn" data-menu-action="show-all">Показать все разделы</button></div>';
 else if(MS&&!favoritesOnly&&visibleCount>0)h+=menuFooterHtml();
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
function transferNoticeFor(meta){return meta&&meta.from?{from:String(meta.from),note:String(meta.note||''),limitations:Array.isArray(meta.limitations)?meta.limitations.slice():[]}:null}
function transferHighlightFor(meta,pre){
 if(!meta||!meta.from)return null;
 const transferred=Array.isArray(meta.transferred)?meta.transferred.slice():Object.keys(pre||{});
 const attention=Array.isArray(meta.attention)?meta.attention.slice():[];
 return {transferred,attention};
}
function clearTransferHighlightForField(target){
 if(!cur||!cur.transferHighlight||!target||!target.dataset||!target.dataset.k)return;
 const k=target.dataset.k,label=target.closest&&target.closest('.fields label');
 if(label)label.classList.remove('input-transferred','input-attention');
 cur.transferHighlight.transferred=(cur.transferHighlight.transferred||[]).filter(key=>key!==k);
 cur.transferHighlight.attention=(cur.transferHighlight.attention||[]).filter(key=>key!==k);
}
function cloneTransferChain(chain){
 return Array.isArray(chain)?chain.map(entry=>({id:String(entry.id||''),title:String(entry.title||''),rows:Array.isArray(entry.rows)?entry.rows.map(row=>Array.isArray(row)?row.slice():row):[],values:entry.values&&typeof entry.values==='object'?Object.assign({},entry.values):{}})):null;
}
/* Возврат в исходный расчёт: переносим обратно только те поля, которые были
 * переданы вперёд (или выбраны из каталога в целевом расчёте), и только если
 * они существуют в исходном инструменте с совместимыми вариантами. */
const RETURN_SYNC_ALIASES={
 cablebybreaker:{U:'U',ph:'ph',mat:'mat',L:'L',cos:'cos',du:'du',insul:'insul',xkm:'xkm',temp:'temp',group:'group',install:'install',condT:'condT'},
 cablebywire:{U:'U',ph:'ph',mat:'mat',L:'L',cos:'cos',du:'du',insul:'insul',xkm:'xkm',temp:'temp',group:'group',install:'install',condT:'condT',S:'S',T:v=>({condT:v})},
 cablebydrop:{U:'U',ph:'ph',mat:'mat',L:'L',cos:'cos',du:'du',insul:'insul',xkm:'xkm',S:'S',condT:v=>({T:v})},
 cable_sizing_full:{U:'U',mat:'mat',L:'L',du:'du',cos:'cos',xkm:'xkm',group:'group',install:'install',t:'t',k:'k',
  ph:(v,sv,tv)=>({ph:Number(v)===3?'3':'1',currentType:Number(v)===0?'dc':'ac'}),
  insul:v=>({insulation:String(v).toLowerCase()==='xlpe'?'XLPE':'PVC'}),
  temp:v=>({ambientC:v}),
  cores:v=>({loaded:v})},
 cable_protect:{mat:'mat',install:'install',t:'t',k:'k',
  insul:v=>({insulation:String(v).toLowerCase()==='xlpe'?'XLPE':'PVC'}),
  cores:v=>({loaded:v})},
 quick:{U:'U',cos:'cos',L:'L',mat:'mat',
  ph:(v,sv,tv)=>({ph:String(v)==='3'?3:(String(tv.currentType||'ac')==='dc'?0:1)}),
  currentType:(v,sv,tv)=>({ph:v==='dc'?0:(String(tv.ph)==='3'?3:1)}),
  insulation:v=>({insul:String(v).toLowerCase()==='xlpe'?'xlpe':'pvc'}),
  kother:v=>({kt:v})},
 cablemulti:{U:'U',ph:'ph',cos:'cos',L:'L',mat:'mat',insul:'insul',
  install:v=>({install:v==='pipe'?'conduit':v}),du:v=>({drop:v})},
 wiresectionr:{mat:'mat',L:'L',T:'T',parallel:'parallel',path:'path',rho:'rho',alpha:'alpha'},
 wirelengthr:{S:'S',mat:'mat',L:'L',T:'T',parallel:'parallel',path:'path',rho:'rho',alpha:'alpha'},
 wireRls:{S:'S',mat:'mat',L:'L',T:'T',parallel:'parallel',path:'path',rho:'rho',alpha:'alpha'}
};
function returnSyncSnapshot(snapshot,target){
 const source=resolveTool(snapshot&&snapshot.id);
 if(!source||!target||source.id===target.id)return snapshot;
 const keys=new Set();
 const th=target.transferHighlight;
 if(th&&Array.isArray(th.transferred))th.transferred.forEach(key=>keys.add(key));
 const selected=target.selectedCatalogCable;
 if(selected&&selected.prefill&&typeof selected.prefill==='object')Object.keys(selected.prefill).forEach(key=>keys.add(key));
 if(!keys.size)return snapshot;
 const sourceFields=new Map(source.f.map(field=>[field[0],field]));
 const targetFields=new Map(target.f.map(field=>[field[0],field]));
 const aliases=RETURN_SYNC_ALIASES[source.id]||{};
 const tv=target.v||{}, nextV=Object.assign({},snapshot.v||{}), changes=[];
 const apply=(key,value)=>{
  if(key===null||key===undefined)return;
  const def=sourceFields.get(key);
  if(!def||value===undefined||value===null||value==='')return;
  if(Array.isArray(def[4])&&def[4].length&&!def[4].some(opt=>String(opt[0])===String(value)))return;
  if(typeof def[2]==='boolean'&&typeof value!=='boolean')return;
  if(typeof value==='number'&&!Number.isFinite(value))return;
  if(String(nextV[key])===String(value))return;
  nextV[key]=value;
  const existing=changes.find(item=>item.key===key);
  if(existing)existing.value=value;
  else changes.push({key,label:def[1]||key,value});
 };
 for(const targetKey of keys){
  if(!Object.prototype.hasOwnProperty.call(tv,targetKey))continue;
  const value=tv[targetKey];
  if(Object.prototype.hasOwnProperty.call(aliases,targetKey)){
   const rule=aliases[targetKey];
   if(rule===null)continue;
   if(typeof rule==='function'){
    const result=rule(value,Object.assign({},snapshot.v||{}),tv);
    if(result&&typeof result==='object')for(const [key,val] of Object.entries(result))apply(key,val);
   }else apply(rule,value);
   continue;
  }
  const sdef=sourceFields.get(targetKey),tdef=targetFields.get(targetKey);
  if(sdef&&tdef&&String(sdef[1]||'').trim()===String(tdef[1]||'').trim())apply(targetKey,value);
 }
 const targetCable=target&&(target.selectedCatalogCable||target.calculationCable);
 const cablePatch=targetCable?{calculationCable:cloneSelectedCatalogCable(targetCable)}:{};
 if(!changes.length)return Object.assign({},snapshot,{returnSync:null},cablePatch);
 return Object.assign({},snapshot,{v:nextV,returnSync:{from:target.n||target.id,fields:changes}},cablePatch);
}
function snapshotToolState(t){
 if(!t)return null;
 return {id:t.id,title:t.n,v:Object.assign({},t.v||{}),advOpen:!!t.advOpen,units:t.units?Object.assign({},t.units):null,outUnits:t.outUnits?Object.assign({},t.outUnits):null,transferNotice:t.transferNotice?Object.assign({},t.transferNotice):null,transferHighlight:t.transferHighlight?{transferred:(t.transferHighlight.transferred||[]).slice(),attention:(t.transferHighlight.attention||[]).slice()}:null,transferChain:cloneTransferChain(t.transferChain),selectedCatalogCable:cloneSelectedCatalogCable(t.selectedCatalogCable),calculationCable:cloneSelectedCatalogCable(t.calculationCable),returnSync:t.returnSync?{from:String(t.returnSync.from||''),fields:Array.isArray(t.returnSync.fields)?t.returnSync.fields.map(item=>Object.assign({},item)):[]}:null,scrollY:(typeof window!=='undefined'&&Number.isFinite(window.scrollY))?window.scrollY:0};
}
function restoreToolState(t,snapshot){
 t.v=vals(t,snapshot&&snapshot.v||{});
 t.advOpen=!!(snapshot&&snapshot.advOpen);
 if(snapshot&&snapshot.units)t.units=Object.assign({},snapshot.units);else delete t.units;
 if(snapshot&&snapshot.outUnits)t.outUnits=Object.assign({},snapshot.outUnits);else delete t.outUnits;
 t.transferNotice=snapshot&&snapshot.transferNotice?Object.assign({},snapshot.transferNotice):null;
 t.transferHighlight=snapshot&&snapshot.transferHighlight?{transferred:(snapshot.transferHighlight.transferred||[]).slice(),attention:(snapshot.transferHighlight.attention||[]).slice()}:null;
 t.transferChain=cloneTransferChain(snapshot&&snapshot.transferChain);
 t.selectedCatalogCable=snapshot&&snapshot.selectedCatalogCable?cloneSelectedCatalogCable(snapshot.selectedCatalogCable):null;
 t.calculationCable=snapshot&&snapshot.calculationCable?cloneSelectedCatalogCable(snapshot.calculationCable):null;
 t.returnSync=snapshot&&snapshot.returnSync?{from:String(snapshot.returnSync.from||''),fields:Array.isArray(snapshot.returnSync.fields)?snapshot.returnSync.fields.map(item=>Object.assign({},item)):[]}:null;
}
function returnSyncNotice(t){
 const sync=t&&t.returnSync;
 if(!sync||!Array.isArray(sync.fields)||!sync.fields.length)return '';
 const list=sync.fields.map(item=>`${normEsc(item.label||item.key)} = ${normEsc(typeof item.value==='number'?fm(item.value,4):String(item.value))}`).join(', ');
 return `<div class="transfer-notice return-sync-notice" role="status"><b>При возврате из «${normEsc(sync.from||'')}» перенесены значения:</b> ${list}. <button type="button" class="transfer-back" data-return-sync-dismiss>Скрыть</button></div>`;
}
function toolTransferNotice(t){
 const n=t&&t.transferNotice,prev=toolReturnStack.length?toolReturnStack[toolReturnStack.length-1]:null;
 const back=prev?`<button type="button" class="transfer-back" data-transfer-back>← Вернуться к «${normEsc(prev.title||prev.id)}»</button>`:'';
 if(n){
  const limitations=Array.isArray(n.limitations)&&n.limitations.length?`<div class="transfer-source-limitations"><b>Ограничения исходного расчёта:</b><ul>${n.limitations.map(text=>`<li>${normEsc(text)}</li>`).join('')}</ul></div>`:'';
  const clear=t.transferHighlight&&((t.transferHighlight.transferred||[]).length||(t.transferHighlight.attention||[]).length)?'<button type="button" class="transfer-clear" id="transferClearHighlight">Снять подсветку</button>':'',clearBlock=clear?`<div class="transfer-clear-row">${clear}</div>`:'';
  return `<div class="transfer-notice" role="status"><b>Перенесено из «${normEsc(n.from)}».</b> ${normEsc(n.note)}${limitations}<div class="transfer-legend"><span class="tl transferred">синяя рамка — значение перенесено</span><span class="tl attention">красная рамка — поле требует подтверждения</span></div>${clearBlock}${back}</div>`;
 }
 return back?`<div class="transfer-notice" role="status">${back}</div>`:'';
}
function cloneSelectedCatalogCable(value){
 if(!value||typeof value!=='object')return null;
 return Object.assign({},value,{limitations:Array.isArray(value.limitations)?value.limitations.slice():[],notes:Array.isArray(value.notes)?value.notes.slice():[],prefill:value.prefill&&typeof value.prefill==='object'?Object.assign({},value.prefill):null,previous:value.previous?{values:Object.assign({},value.previous.values||{}),advOpen:!!value.previous.advOpen}:null});
}
function selectedCableLabel(t,sel){
 const kind=String(sel&&sel.kind||'');
 if(kind==='motor')return 'Выбранный двигатель для расчёта';
 if(kind==='transformer')return 'Выбранный трансформатор для расчёта';
 if(kind==='vfd')return 'Выбранный ЧРП для расчёта';
 if(kind==='accessory')return 'Выбранное изделие каталога для расчёта';
 if(kind==='wire')return 'Выбранное стандартное сечение для расчёта';
 if(kind==='sip')return 'Выбранный провод СИП для расчёта';
 return 'Выбранный кабель для расчёта';
}
function selectedCableReportText(t){
 const sel=t&&(t.selectedCatalogCable||t.calculationCable);if(!sel)return '';
 const name=String(sel.m||'')+(sel.display?' '+sel.display:'');
 let details=String(sel.details||'');
 if(!details){
  const parts=[];
  if(sel.sec!=null&&sel.sec!=='')parts.push(`S = ${fm(sel.sec,3)} мм²`);
  if(sel.mat)parts.push(sel.mat==='al'?'алюминий':'медь');
  if(sel.ins)parts.push(`изоляция ${sel.ins==='xlpe'?'XLPE':'ПВХ (lshz учитывается как ПВХ)'}`);
  if(sel.x!=null&&sel.x!=='')parts.push(`X = ${fm(sel.x,3)} Ом/км`);
  if(sel.cores!=null)parts.push(`жил: ${sel.cores}`);
  details=parts.join(', ');
 }
 return [name?`«${name}»`:'',details].filter(Boolean).join(' — ');
}
function cableSelectionNotice(t){
 const sel=t&&t.selectedCatalogCable;
 if(!sel)return '';
 const limitations=Array.isArray(sel.limitations)&&sel.limitations.length?`<div class="transfer-source-limitations"><b>Ограничения:</b><ul>${sel.limitations.map(text=>`<li>${normEsc(text)}</li>`).join('')}</ul></div>`:'';
 let coreNotice='';
 const panel=window.EACableCatalogPanel;
 if(sel.cores!=null&&panel&&typeof panel.requiredLoadedFor==='function'){
  const required=panel.requiredLoadedFor(t.id||'cablebywire',t.v||{});
  if(required&&Number(sel.cores)<required)coreNotice=`<div class="transfer-source-limitations"><b>Предупреждение:</b> выбранный кабель имеет ${sel.cores} жил(ы), а для текущей линии требуется ${required} нагруженных жил; выберите исполнение с большим числом жил или сбросьте выбор.</div>`;
  else if(required&&Number(sel.cores)>required){const signal=cur&&(cur.id==='instrument_cable_check'||cur.id==='loop_voltage_budget');coreNotice=`<div class="transfer-source-limitations"><b>Примечание:</b> в исполнении ${sel.cores} жил; для расчёта используется ${required}, остальные ${Number(sel.cores)-required} ${signal?'жилы могут быть резервными или использоваться для экранирования.':'могут быть PE/резервом.'}</div>`;}
 }
 const otherNotes=Array.isArray(sel.notes)?sel.notes.filter(text=>!coreNotice||!/^в исполнении /.test(String(text))):[];
 const notes=otherNotes.length?`<div class="transfer-source-limitations"><b>Примечания:</b><ul>${otherNotes.map(text=>`<li>${normEsc(text)}</li>`).join('')}</ul></div>`:'';
 const name=String(sel.m||'')+(sel.display?' '+sel.display:'');
 let details=String(sel.details||'');
 if(!details){
  const parts=[];
  if(sel.sec!=null&&sel.sec!=='')parts.push(`Сечение ${fm(sel.sec,3)} мм²`);
  if(sel.mat)parts.push(sel.mat==='al'?'алюминий':'медь');
  if(sel.ins)parts.push(`изоляция ${String(sel.ins)==='xlpe'?'XLPE':'ПВХ (lshz учитывается как ПВХ)'}`);
  if(sel.x!=null&&sel.x!=='')parts.push(`X = ${fm(sel.x,3)} Ом/км`);
  if(sel.cores!=null)parts.push(`жил: ${sel.cores}`);
  details=parts.join(', ');
 }
 if(details&&!/[.!?]$/.test(details))details+='.';
 const kind=String(sel.kind||'');
 const entity=kind==='motor'?'электродвигатель':kind==='transformer'?'трансформатор':kind==='vfd'?'ЧРП':kind==='accessory'?'элемент каталога':kind==='wire'?'стандартное сечение':kind==='sip'?'провод СИП':'кабель';
 const resetLabel=kind==='cable'||!kind?'Сбросить выбранный кабель':'Сбросить выбранное изделие';
 return `<div class="transfer-notice cable-selection-notice" role="status"><b>Выбран ${entity} из каталога: «${normEsc(name)}».</b> ${normEsc(details)}${limitations}${coreNotice}${notes}<button type="button" class="transfer-back" data-cable-selection-reset>${resetLabel}</button></div>`;
}
function applyCatalogCable(record){
 if(!cur||!window.EACableCatalogPanel)return false;
 const action=window.EACableCatalogPanel.cableActionFor(cur.id,record,cur.v||{});
 if(!action||!action.ok||!action.local)return false;
 const keys=Object.keys(action.prefill||{});
 if(!keys.length)return false;
 const previous=cur.selectedCatalogCable&&cur.selectedCatalogCable.previous?cur.selectedCatalogCable.previous:null;
 const snapshot={values:{},advOpen:!!cur.advOpen};
 for(const key of keys)snapshot.values[key]=cur.v[key];
 cur.v=vals(cur,Object.assign({},cur.v,action.prefill));
 if(action.prefill.xkm!=null)cur.advOpen=true;
 const hasField=key=>Object.prototype.hasOwnProperty.call(action.prefill,key);
 cur.selectedCatalogCable={pid:record.pid||'',m:record.m||'',display:record.display||'',sec:record.sec,mat:record.mat,ins:hasField('insul')?record.ins:null,x:(hasField('xkm')||hasField('X'))?record.x:null,details:action.details||'',kind:action.kind||'cable',cores:record.cores,required:action.required,limitations:action.limitations||[],notes:action.notes||[],prefill:action.prefill,previous:previous||snapshot};
 render();
 return true;
}
function resetCatalogCable(){
 if(!cur||!cur.selectedCatalogCable)return;
 const prev=cur.selectedCatalogCable.previous||{values:{},advOpen:false};
 cur.v=vals(cur,Object.assign({},cur.v,prev.values||{}));
 cur.advOpen=!!prev.advOpen;
 delete cur.selectedCatalogCable;
 render();
}
function runCatalogCableAction(toolId,record){
 if(!cur||cur.id!==toolId||!window.EACableCatalogPanel)return;
 const action=window.EACableCatalogPanel.cableActionFor(toolId,record,cur.v||{});
 if(!action||!action.ok)return;
 if(action.local){applyCatalogCable(record);return;}
 if(action.target){
  const chain=cloneTransferChain(cur.transferChain)||[];
  chain.push({id:cur.id,title:cur.n,rows:(cur.lastResultRows||[]).map(row=>Array.isArray(row)?row.slice():row),values:Object.assign({},cur.v||{})});
  const hasField=key=>Object.prototype.hasOwnProperty.call(action.prefill||{},key);
  const selectedCable={pid:record.pid||'',m:record.m||'',display:record.display||'',sec:record.sec,mat:record.mat,ins:hasField('insul')?record.ins:null,x:(hasField('xkm')||hasField('X'))?record.x:null,cores:record.cores,details:action.details||'',kind:action.kind||'cable'};
  openTool(action.target,action.prefill,{from:cur.n,fromId:cur.id,note:action.note||'',transferred:action.transferred,attention:action.attention,limitations:action.limitations,chain,selectedCable});
 }
}
window.runCatalogCableAction=runCatalogCableAction;
function phaseTransitionHtml(t,v){
 if(!t||t.id!=='power')return '';
 const L=window.EAToolLinks;
 const links=L&&typeof L.forSource==='function'?L.forSource(t.id,v||{},{tool:t,resultRows:[]}).filter(x=>toolAvailableInCurrentProfile(x.to)):[];
 const link=links.find(x=>x.to==='phasebalance');
 if(!link)return '';
 return `<div class="phase-transition" role="note"><div><b>Несимметричная нагрузка?</b><span>P, Q, S этого расчёта — для симметричной трёхфазной нагрузки. Если токи, cosφ или напряжения по фазам различаются, откройте расчёт по фазам: равные значения подставятся как стартовая точка.</span></div><button type="button" class="transfer-link" data-transfer-to="${normEsc(link.to)}" data-transfer-from="${normEsc(t.id)}" title="${normEsc(link.note)}">${normEsc(link.label)} →</button></div>`;
}
function refreshPhaseTransition(t,v){const host=$('#phaseTransitionHost');if(host)host.innerHTML=phaseTransitionHtml(t,v);}
function transferLinksHtml(t,v,rows){
 const L=window.EAToolLinks;
 const links=(L&&typeof L.forSource==='function'?L.forSource(t.id,v||{},{resultRows:rows||[],tool:t}):[]).filter(x=>toolAvailableInCurrentProfile(x.to));
 const transferred=links.map(x=>x.to);
 const R=window.EACatalogRelations;
 const related=R&&typeof R.related==='function'?R.related(t.id).map(id=>resolveTool(id)).filter(x=>x&&x.id!==t.id&&!transferred.includes(x.id)&&toolAvailableInCurrentProfile(x.id)):[];
 const parts=[];
 if(links.length)parts.push('<div class="result-transfer" aria-label="Связанные расчёты"><b>Связанные расчёты</b>'+links.map(x=>`<button type="button" class="transfer-link" data-transfer-to="${normEsc(x.to)}" data-transfer-from="${normEsc(t.id)}">${normEsc(x.label)} →</button><span class="transfer-note">${normEsc(x.note)}</span>`).join('')+'</div>');
 const RH=window.EARefHub;const refs=RH&&typeof RH.refsForTool==='function'?RH.refsForTool(t.id):[];
 if(refs.length)parts.push('<div class="result-refs" aria-label="Справочник по теме"><b>По теме в справочнике:</b> '+refs.map(r=>`<button type="button" class="result-ref-link" data-ref-open="${normEsc(r.id)}">${normEsc(r.title||r.t)}</button>`).join('')+'</div>');
 if(related.length)parts.push('<details class="result-related"><summary>Открыть по теме ('+related.length+')</summary><div class="result-related-buttons">'+related.map(x=>`<button type="button" class="result-related-link" data-related-tool="${normEsc(x.id)}">${normEsc(x.n)}</button>`).join('')+'</div></details>');
 return parts.join('');
}
function openTool(id,pre,meta){
 const tool=resolveTool(id);if(!tool)return;
 if(window.EARefHub&&typeof window.EARefHub.reset==='function')window.EARefHub.reset();
 printTablesChoice=false;printTablesCur=null;
 rememberRecent(tool.id);
 const isRestore=!!(meta&&meta.restore&&meta.snapshot),isTransfer=!!(meta&&meta.fromId&&!isRestore);
 const returnSnapshot=meta&&meta.returnSnapshot&&typeof meta.returnSnapshot==='object'?meta.returnSnapshot:null;
 const clearReturnStack=!!(meta&&meta.clearReturnStack);
 const restoreScroll=isRestore&&meta.snapshot&&Number.isFinite(meta.snapshot.scrollY)?meta.snapshot.scrollY:0;
 if(returnSnapshot)toolReturnStack=[returnSnapshot];
 else if(clearReturnStack)toolReturnStack=[];
 else if(isTransfer&&cur&&cur.id!==id)toolReturnStack.push(snapshotToolState(cur));
 else if(!isRestore)toolReturnStack=[];
 const applyState=()=>{
  if(isRestore){cur=tool;restoreToolState(cur,meta.snapshot);cur.templateNotice=meta&&meta.templateNotice?Object.assign({},meta.templateNotice):null;cur.templateLoadedName=cur.templateNotice&&cur.templateNotice.name?cur.templateNotice.name:'';}
  else{cur=tool;cur.v=vals(cur,pre);cur.transferNotice=transferNoticeFor(meta);cur.transferHighlight=transferHighlightFor(meta,pre);cur.transferChain=meta&&Array.isArray(meta.chain)?cloneTransferChain(meta.chain):null;cur.selectedCatalogCable=null;cur.calculationCable=meta&&meta.selectedCable?cloneSelectedCatalogCable(meta.selectedCable):null;cur.returnSync=null;cur.templateNotice=null;cur.templateLoadedName='';}
  temperatureRestoreDraft(cur,pre||{});
 };
 const spec=tool.lazyData;
 if(spec&&spec.script&&typeof document!=='undefined'&&typeof require!=='function'&&!(spec.global&&window[spec.global])){
  applyState();
  const P=document.querySelector('#panel');
  if(P){P.innerHTML=`<div class="tool-head"><button class="back" id="bk">←</button><h2 style="margin:0;font-size:18px;flex:1 1 150px;min-width:0;overflow-wrap:anywhere">${normEsc(tool.n)}</h2></div>${menuHiddenNotice(tool)}<p class="th" id="lazyDataState">Загрузка базы данных…</p>`;const back=P.querySelector('#bk');if(back)back.addEventListener('click',()=>{toolReturnStack=[];cur=null;document.querySelector('#app').classList.remove('open');list()});}
  const app=document.querySelector('#app');if(app)app.classList.add('open');list();scrollTo(0,restoreScroll);
  ensureLazyData(spec,ok=>{if(cur!==tool)return;if(!ok){const host=document.querySelector('#panel');if(host)host.innerHTML='<div class="row bad"><span>Не удалось загрузить данные</span><b>Проверьте файл '+normEsc(spec.script)+'</b></div>';return;}render();});
  return;
 }
 applyState();render();$('#app').classList.add('open');list();scrollTo(0,restoreScroll)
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
 'мкОм/м':[['мкОм/м',1],['мОм/м',1000],['Ом/м',1e6],['Ом/км',1000],['мОм/км',1]],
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
 '1/с':[['1/с',1],['1/мин',1/60]], 'ед./°C':[['ед./°C',1]], 'ед.·с':[['ед.·с',1]],
 'вит':[['вит',1]], 'пазов':[['пазов',1]],
 'пФ':[['пФ',1],['нФ',1000],['мкФ',1e6]],
 'Гн':[['Гн',1],['мГн',.001],['мкГн',1e-6]],
 'В RMS':[['В RMS',1],['мВ RMS',.001],['кВ RMS',1000]],
 'А RMS':[['А RMS',1],['мА RMS',.001],['кА RMS',1000]],
 'бар':[['бар',1],['Па',1e-5],['кПа',.01],['МПа',10],['psi',.06894757293168]],
 'м/с':[['м/с',1],['км/ч',1/3.6],['миля/ч',.44704],['узел',.514444],['фут/с',.3048]],
 'Вт/м²':[['Вт/м²',1]],
 'Вт/м':[['Вт/м',1]],
 'К·м/Вт':[['К·м/Вт',1]],
 'лм':[['лм',1]],
  'кд':[['кд',1],['мкд',1e-6],['ккд',1000]],
  'лм/Вт':[['лм/Вт',1]],
 'лк':[['лк',1],['фут-кандела',10.7639104]],
 'м³/с':[['м³/с',1],['л/с',.001],['м³/ч',1/3600],['л/мин',1/60000]],
 'кДж/(кг·К)':[['кДж/(кг·К)',1],['Дж/(кг·К)',.001]],
 'об/мин/с':[['об/мин/с',1],['об/с²',60]],
 'л/мин':[['л/мин',1],['л/с',60],['м³/ч',60/1000],['US gal/min',3.785411784]],
 'нФ':[['нФ',1],['пФ',.001],['мкФ',1000]], 'мкФ':[['мкФ',1],['нФ',.001],['пФ',1e-6]],
 'мкГн':[['мкГн',1],['мГн',1000],['Гн',1e6]], 'мГн':[['мГн',1],['мкГн',.001],['Гн',1000]],
 'дБ':[['дБ',1]], 'дБ(мкВ/м)':[['дБ(мкВ/м)',1]], 'dBm':[['dBm',1]], // логарифмический уровень; линейное преобразование единиц не применяется
 'об/мин':[['об/мин',1],['об/с',1/60]], 'пуск/ч':[['пуск/ч',1]],
 'мм рт. ст.':[['мм рт. ст.',1],['Па',.00750061683],['кПа',7.50061683],['psi',.0193368]],
 'кПа':[['кПа',1],['Па',.001],['МПа',1000],['бар',100]],
 'мН·м':[['мН·м',1],['Н·м',1000]],
 'нФ/м':[['нФ/м',1],['пФ/м',.001],['мкФ/км',1]],
 'пФ/м':[['пФ/м',1],['нФ/м',1000],['мкФ/км',1000]],
 'мкГн/м':[['мкГн/м',1],['мГн/км',1]],
 'мкм':[['мкм',1],['мм',1000],['м',1e6]],
 'мкм/м':[['мкм/м',1],['µin/in',1.0]],
 'мА/мА':[['мА/мА',1]], 'мВ/В':[['мВ/В',1],['В/В',1000]], 'мВ':[['мВ',1],['В',1000],['мкВ',.001]],
 '%':[['%',1],['‰',.1],['ppm',1e-4]], 'мкОм':[['мкОм',1],['мОм',1000],['Ом',1e6]],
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
 'ед.':[['ед.',1]],
 'см':[['см',1],['мм',.1],['м',100]],
 'ч':[['ч',1],['мин',1/60],['с',1/3600],['сут',24]],
 'МВА':[['МВА',1],['кВА',.001],['ВА',1e-6]], 'кА':[['кА',1],['А',.001],['мА',1e-6]],
 'шт':[['шт',1]], 'К/Вт':[['К/Вт',1]], 'Дж/(кг·К)':[['Дж/(кг·К)',1]],
 'квар':[['квар',1],['вар',.001],['Мвар',1000]], 'Мбит/с':[['Мбит/с',1],['кбит/с',.001],['Гбит/с',1000]],
 'МБ/с':[['МБ/с',1],['кБ/с',.001],['ГБ/с',1000]], 'ТБ':[['ТБ',1],['ГБ',.001],['ПБ',1000]],
 'сут':[['сут',1],['ч',1/24],['мин',1/1440]], 'А/мм²':[['А/мм²',1]],
 'кН':[['кН',1],['Н',.001]], 'кВт·ч':[['кВт·ч',1],['Вт·ч',.001],['МВт·ч',1000]],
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
  if(window.EAFieldApplicability&&typeof window.EAFieldApplicability.isStaticActive==='function'&&!window.EAFieldApplicability.isStaticActive(t,t.v||{},k))return false;
  if(String(t&&t.v&&t.v.calcMode||'')==='estimate'){
    if(t.estimate){
      if(Array.isArray(t.estimateFields)&&!t.estimateFields.includes(k))return false;
      if(Array.isArray(t.estimateAdvanced)&&t.estimateAdvanced.includes(k)&&!t.advOpen)return false;
    }
    else if(window.EAEstimate&&typeof window.EAEstimate.isTableTool==='function'&&window.EAEstimate.isTableTool(t.id))return false;
  }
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
     if(String(t.v&&t.v.calcMode||'')==='estimate')fallback='iec';
     else{const own=String(t.v&&t.v.normProfile||'');const globalProfile=String((window.EANormative&&window.EANormative.state&&window.EANormative.state.profile)||'');fallback=own||globalProfile}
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
function markingFieldVisible(t,k){
 const spec=t.show&&t.show[k];
 if(!spec)return true;
 const check=s=>{
  if(!s)return true;
  if(s.always===false)return false;
  if(s.field!==undefined){
   const actual=String(t.v[s.field]??'');
   if(actual==='')return true;
   if(s.equals!==undefined&&actual!==String(s.equals))return false;
   if(s.notEquals!==undefined&&actual===String(s.notEquals))return false;
   if(s.in!==undefined&&!s.in.map(String).includes(actual))return false;
  }
  return true;
 };
 return Array.isArray(spec)?spec.every(check):check(spec);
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
const RES_SWATCH_HEX={
 a:{'0':'#111111','1':'#7b3f20','2':'#d62828','3':'#ef7d00','4':'#f2c94c','5':'#238636','6':'#1769aa','7':'#7545a5','8':'#8a8a8a','9':'#f4f4f4'},
 b:{'0':'#111111','1':'#7b3f20','2':'#d62828','3':'#ef7d00','4':'#f2c94c','5':'#238636','6':'#1769aa','7':'#7545a5','8':'#8a8a8a','9':'#f4f4f4'},
 c:{'0':'#111111','1':'#7b3f20','2':'#d62828','3':'#ef7d00','4':'#f2c94c','5':'#238636','6':'#1769aa','7':'#7545a5','8':'#8a8a8a','9':'#f4f4f4'},
 m:{'0.01':'#c0c0c0','0.1':'#d4af37','1':'#111111','10':'#7b3f20','100':'#d62828','1000':'#ef7d00','10000':'#f2c94c','100000':'#238636','1000000':'#1769aa','10000000':'#7545a5','100000000':'#8a8a8a','1000000000':'#f4f4f4'},
 tol:{'0.05':'#ef7d00','0.1':'#7545a5','0.25':'#1769aa','0.5':'#238636','1':'#7b3f20','2':'#d62828','5':'#d4af37','10':'#c0c0c0','20':'repeating-linear-gradient(45deg,#8a8a8a 0 2px,transparent 2px 5px)'},
 tcr:{'1':'#8a8a8a','5':'#7545a5','10':'#1769aa','15':'#ef7d00','20':'#238636','25':'#f2c94c','50':'#d62828','100':'#7b3f20','250':'#111111'}
};
const CAP_COLOR_SWATCH_HEX={black:'#111111',brown:'#7b3f20',red:'#d62828',orange:'#ef7d00',yellow:'#f2c94c',green:'#238636',blue:'#1769aa',violet:'#7545a5',gray:'#8a8a8a',white:'#f4f4f4',gold:'#d4af37',silver:'#c0c0c0'};
function swatchHexMap(k,toolId){if(toolId==='indcol'&&k==='tol')return {'5':'#d4af37','10':'#c0c0c0','20':'#111111'};if(RES_SWATCH_HEX[k])return RES_SWATCH_HEX[k];if(['ca','cb','cm','ct','ctc'].includes(k))return CAP_COLOR_SWATCH_HEX;return {}}
function colorContrastText(hex){
 if(!/^#[0-9a-f]{6}$/i.test(String(hex)))return hex==='var(--bg)'?'var(--tx)':'#111111';
 const r=parseInt(hex.slice(1,3),16),g=parseInt(hex.slice(3,5),16),b=parseInt(hex.slice(5,7),16);
 return (0.299*r+0.587*g+0.114*b)/255>0.56?'#111111':'#ffffff';
}
function colorOptionLabel(k,value,label){return label}
function colorDropdownControl(k,op,val,toolId){
 const map=swatchHexMap(k,toolId),resolveBg=value=>{const key=String(value);return map[key]||(key===''?'var(--bg)':'#d4af37')};
 const selected=op.find(([value])=>String(value)===String(val))||op[0]||['',''];
 const selectedBg=resolveBg(selected[0]),selectedFg=colorContrastText(selectedBg);
 const items=op.map(([value,label])=>{const on=String(value)===String(val),bg=resolveBg(value),fg=colorContrastText(bg);return `<button type="button" class="color-option${on?' on':''}" data-color-k="${k}" data-color-value="${normEsc(String(value))}" style="background:${bg};color:${fg}" role="option" aria-selected="${on}"><span class="color-option-label">${normEsc(colorOptionLabel(k,value,label))}</span></button>`}).join('');
 return `<input type="hidden" data-k="${k}" value="${normEsc(val)}"><div class="color-select" data-color-select="${k}"><button type="button" class="color-select-button" data-color-toggle="${k}" aria-haspopup="listbox" aria-expanded="false" style="background:${selectedBg};color:${selectedFg};border-color:${selectedBg}"><span class="color-select-text">${normEsc(colorOptionLabel(k,selected[0],selected[1]))}</span><span class="color-select-caret" aria-hidden="true">▾</span></button><div class="color-select-menu" role="listbox" hidden>${items}</div></div>`;
}
function resistorPreviewHtml(t){
 const preview=typeof t.preview==='function'?t.preview(t.v):null;
 if(!preview||!Array.isArray(preview.variants)||!preview.variants.length)return '';
 const svgFor=variant=>{
  const bands=variant.bandList.length;
  const positions=({3:[165,245,325],4:[150,225,300,405],5:[140,190,240,290,405],6:[125,170,215,260,305,410]})[bands]||[150,225,300,405];
  const bandWidth=bands===6?20:22,colors=variant.bandList.map(b=>b.hex);
  const labels=variant.bandList.map(b=>b.role==='digit'?'цифра':b.role==='mult'?'множ.':b.role==='tol'?'допуск':'ТКС');
  return `<svg viewBox="0 0 560 180" role="img" aria-label="Динамическая цветовая маркировка ${bands}-полосного резистора"><path d="M18 88H112 M448 88H542" stroke="currentColor" stroke-width="5"/><rect x="108" y="52" width="344" height="72" rx="34" fill="#ead8b7" stroke="#9c8054" stroke-width="2"/>${positions.map((x,i)=>`<rect x="${x}" y="53" width="${bandWidth}" height="70" fill="${colors[i]||'#d4af37'}" stroke="#000" stroke-opacity=".2"/>`).join('')}<text x="280" y="24" text-anchor="middle" font-size="15" font-weight="700" fill="currentColor">${normEsc(variant.title||'')}</text>${positions.map((x,i)=>`<text x="${x+bandWidth/2}" y="148" text-anchor="middle" font-size="9.5" fill="currentColor">${labels[i]||''}</text>`).join('')}</svg>`;
 };
 const many=preview.variants.length>1;
 const caption=preview.mode==='encode'
  ?(many?'Точного совпадения со стандартным номиналом выбранного ряда нет — показаны два ближайших варианта. Проверьте допуск, ТКС и паспорт детали.':(preview.exact?'Точное совпадение со стандартным номиналом выбранного ряда. Проверьте допуск, ТКС и паспорт детали.':'Показан ближайший стандартный номинал. Проверьте допуск, ТКС и паспорт детали.'))
  :'Сверяйте маркировку с паспортом детали; цвета и допуски — по ГОСТ IEC 60062-2014.';
 return `<div class="component-visual"><h3>Маркировка резистора</h3>${preview.variants.map(svgFor).join('')}<p class="th">${caption}</p></div>`;
}
function capacitorPreviewHtml(t){
 const preview=typeof t.preview==='function'?t.preview(t.v):null;
 if(!preview||preview.mode!=='color'||!Array.isArray(preview.variants)||!preview.variants.length)return '';
 const roleText={A:'цифра A',B:'цифра B',D:'множ.',T:'допуск',TC:'ТКС'};
 const svgFor=variant=>{
  const bandList=variant.bandList||[],bands=bandList.length;
  const positions=({3:[180,240,300],4:[150,210,270,330],5:[140,195,250,305,360]})[bands]||[150,210,270,330];
  const colors=bandList.map(b=>b.hex);
  return `<svg viewBox="0 0 560 180" role="img" aria-label="Динамическая цветовая маркировка конденсатора (справочно)"><path d="M18 95H112 M448 95H542" stroke="currentColor" stroke-width="5"/><rect x="108" y="52" width="344" height="86" rx="18" fill="#d9dce2" stroke="#747b86" stroke-width="2"/>${positions.map((x,i)=>`<rect x="${x}" y="53" width="22" height="84" rx="4" fill="${colors[i]||'#d4af37'}" stroke="#000" stroke-opacity=".2"/>`).join('')}<text x="280" y="24" text-anchor="middle" font-size="15" font-weight="700" fill="currentColor">${normEsc(variant.title||'')}</text>${positions.map((x,i)=>`<text x="${x+11}" y="156" text-anchor="middle" font-size="10" fill="currentColor">${roleText[bandList[i]&&bandList[i].role]||''}</text>`).join('')}</svg>`;
 };
 const many=preview.variants.length>1;
 const caption=preview.exact?'Точное совпадение с введённой ёмкостью. Цветовой код конденсаторов справочный: проверьте паспорт серии и измерьте ёмкость.':(many?'Точного совпадения нет — показаны два ближайших варианта по справочной таблице. Проверьте паспорт серии и измерьте ёмкость.':'Показан ближайший вариант по справочной таблице. Проверьте паспорт серии и измерьте ёмкость.');
 return `<div class="component-visual"><h3>Цветовая маркировка конденсатора (справочно)</h3>${preview.variants.map(svgFor).join('')}<p class="th">${caption}</p></div>`;
}
function inductorPreviewHtml(t){
 const preview=typeof t.preview==='function'?t.preview(t.v):null;
 if(!preview||!Array.isArray(preview.variants)||!preview.variants.length)return '';
 const roleText={digit:'цифра',mult:'множ.',tol:'допуск'};
 const svgFor=variant=>{
  const bandList=variant.bandList||[],bands=bandList.length;
  const positions=bands===3?[165,265,365]:[150,230,310,405];
  const colors=bandList.map(b=>b.hex);
  return `<svg viewBox="0 0 560 180" role="img" aria-label="Динамическая цветовая маркировка индуктивности"><path d="M18 88H112 M448 88H542" stroke="currentColor" stroke-width="5"/><rect x="108" y="52" width="344" height="72" rx="24" fill="#d9dce2" stroke="#747b86" stroke-width="2"/>${positions.map((x,i)=>`<rect x="${x}" y="53" width="20" height="70" fill="${colors[i]||'#d4af37'}" stroke="#000" stroke-opacity=".2"/>`).join('')}<text x="280" y="24" text-anchor="middle" font-size="15" font-weight="700" fill="currentColor">${normEsc(variant.title||'')}</text>${positions.map((x,i)=>`<text x="${x+10}" y="148" text-anchor="middle" font-size="9.5" fill="currentColor">${roleText[bandList[i]&&bandList[i].role]||''}</text>`).join('')}</svg>`;
 };
 const many=preview.variants.length>1;
 const caption=preview.mode==='encode'
  ?(many?'Точного совпадения с цветовым кодом нет — показаны два ближайших варианта. Проверьте паспорт серии.':(preview.exact?'Точное совпадение с введённой индуктивностью. Проверьте паспорт серии.':'Показан ближайший вариант цветового кода. Проверьте паспорт серии.'))
  :'Цветовой код индуктивностей справочный: сверяйте маркировку с паспортом серии; ГОСТ IEC 60062-2014 устанавливает цветовой код только для резисторов.';
 return `<div class="component-visual"><h3>Маркировка индуктивности</h3>${preview.variants.map(svgFor).join('')}<p class="th">${caption}</p></div>`;
}
function componentVisual(t){
 if(typeof t.visual==='function'){const html=t.visual(t.v);if(html)return `<div class="component-visual">${html}</div>`;}
 if(window.EASchematics&&typeof window.EASchematics.forTool==='function'){const html=window.EASchematics.forTool(t.id,t.v);if(html)return `<div class="component-visual">${html}</div>`;}
 if(t.id==='color')return resistorPreviewHtml(t);
 if(t.id==='cap_marking')return capacitorPreviewHtml(t);
 if(t.id==='indcol')return inductorPreviewHtml(t);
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
 const W=760,H=360,padL=62,padR=30,plotTop=50,plotBottom=H-88,plotLeft=padL,plotRight=W-padR,plotW=plotRight-plotLeft,plotH=plotBottom-plotTop;
 const xLog=/^log/i.test(String(chart.xScale||'')),yLog=/^log/i.test(String(chart.yScale||''));
 const rawSeries=chart.series.map(s=>({...s,points:(Array.isArray(s.points)?s.points:[]).map(p=>p?{...p,x:Number(p.x),y:Number(p.y)}:null).filter(p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&(!xLog||p.x>0)&&(!yLog||p.y>0))})).filter(s=>s.points.length);
 if(!rawSeries.length)return '';
 const refs=(Array.isArray(chart.refs)?chart.refs:[]).filter(r=>r&&Number.isFinite(Number(r.value))).map(r=>({...r,value:Number(r.value)}));
 const zones=(Array.isArray(chart.zones)?chart.zones:[]).filter(Boolean);
 const xVals=rawSeries.flatMap(s=>s.points.map(p=>p.x)),yVals=rawSeries.flatMap(s=>s.points.map(p=>p.y));
 for(const r of refs){if(r.include===false)continue;if(r.type==='vline'||r.axis==='x')xVals.push(r.value);else yVals.push(r.value);}
 for(const z of zones){if(z.include===true){if(z.axis==='x'){if(Number.isFinite(Number(z.from)))xVals.push(Number(z.from));if(Number.isFinite(Number(z.to)))xVals.push(Number(z.to));}else{if(Number.isFinite(Number(z.from)))yVals.push(Number(z.from));if(Number.isFinite(Number(z.to)))yVals.push(Number(z.to));}}}
 const domain=(vals,log,minOpt,maxOpt)=>{
  const hasMin=minOpt!==undefined&&minOpt!==null&&minOpt!==''&&Number.isFinite(Number(minOpt)),hasMax=maxOpt!==undefined&&maxOpt!==null&&maxOpt!==''&&Number.isFinite(Number(maxOpt));
  const clean=vals.filter(v=>Number.isFinite(v)&&(!log||v>0));
  let min=clean.length?Math.min(...clean):(log?0.1:0),max=clean.length?Math.max(...clean):1;
  if(hasMin)min=Number(minOpt);if(hasMax)max=Number(maxOpt);
  if(log){if(!(min>0)){const pos=clean.filter(v=>v>0);min=pos.length?Math.min(...pos):0.1;}if(!(max>0)||max<=min)max=min*10;return{min,max,log:true};}
  if(max===min){const d=Math.abs(min)>1e-9?Math.abs(min)*0.1:1;if(!hasMin)min-=d;if(!hasMax)max+=d;if(max===min)max=min+1;}
  else{const span=max-min;if(!hasMin)min-=span*0.05;if(!hasMax)max+=span*0.08;}
  return{min,max,log:false};
 };
 const xd=domain(xVals,xLog,chart.xMin,chart.xMax),yd=domain(yVals,yLog,chart.yMin,chart.yMax);
 const dval=(dom,v)=>dom.log?Math.log10(Math.max(v,1e-30)):v;
 const scale=(dom,v,start,size)=>{const a=dval(dom,dom.min),b=dval(dom,dom.max),c=dval(dom,v);return start+(((c-a)/((b-a)||1))*size);};
 const xScale=v=>scale(xd,v,plotLeft,plotW),yScale=v=>scale(yd,v,plotBottom,-plotH);
 const tones={ok:'#1e8e4e',warn:'#a86a00',bad:'#d0342c',muted:'#6b7280',accent:'#2f7de1'};
 const colorOf=t=>tones[String(t||'')]||String(t||'')||'#d0342c';
 const tickValues=(dom,count)=>{if(dom.log){const a=Math.log10(dom.min),b=Math.log10(dom.max);return Array.from({length:count+1},(_,i)=>Math.pow(10,a+i*(b-a)/count));}return Array.from({length:count+1},(_,i)=>dom.min+i*(dom.max-dom.min)/count);};
 const fmtTick=(v,log,dom)=>{if(log){const a=Math.abs(v);if(a>=1e4||a<1e-3)return a.toExponential(1).replace('.',',').replace('e+','e');return fm(v,3);}const range=Math.abs(dom.max-dom.min),abs=Math.abs(v),dec=range>=100?0:range>=10?1:range>=1?2:range>=0.1?3:4;return fm(v,dec);};
 const xTicks=tickValues(xd,5),yTicks=tickValues(yd,5);
 const zoneSvg=zones.map(z=>{
  const tone=colorOf(z.tone||'muted'),opacity=z.opacity!=null?Number(z.opacity):0.10;
  if(z.axis==='x'){
   const a=Number.isFinite(Number(z.from))?Number(z.from):xd.min,b=Number.isFinite(Number(z.to))?Number(z.to):xd.max;
   if(xLog&&(a<=0||b<=0))return '';
   const x1=Math.min(xScale(a),xScale(b)),x2=Math.max(xScale(a),xScale(b));
   const label=z.label?`<text x="${Math.max(plotLeft+2,x1+4)}" y="${plotTop+12}" font-size="9" fill="${tone}">${normEsc(z.label)}</text>`:'';
   return `<rect x="${x1}" y="${plotTop}" width="${Math.max(0,x2-x1)}" height="${plotH}" fill="${tone}" opacity="${opacity}"/>${label}`;
  }
  const a=Number.isFinite(Number(z.from))?Number(z.from):yd.min,b=Number.isFinite(Number(z.to))?Number(z.to):yd.max;
  if(yLog&&(a<=0||b<=0))return '';
  const y1=Math.min(yScale(a),yScale(b)),y2=Math.max(yScale(a),yScale(b));
  const label=z.label?`<text x="${plotRight-4}" y="${Math.max(plotTop+11,y1+11)}" text-anchor="end" font-size="9" fill="${tone}">${normEsc(z.label)}</text>`:'';
  return `<rect x="${plotLeft}" y="${y1}" width="${plotW}" height="${Math.max(0,y2-y1)}" fill="${tone}" opacity="${opacity}"/>${label}`;
 }).join('');
 const vGrid=xTicks.map(v=>`<line x1="${xScale(v)}" y1="${plotTop}" x2="${xScale(v)}" y2="${plotBottom}" stroke="currentColor" opacity="0.13" stroke-dasharray="2 3"/>`).join('');
 const hGrid=yTicks.map(v=>`<line x1="${plotLeft}" y1="${yScale(v)}" x2="${plotRight}" y2="${yScale(v)}" stroke="currentColor" opacity="0.13" stroke-dasharray="2 3"/>`).join('');
 const refSvg=refs.map((r,ri)=>{
  const tone=colorOf(r.tone||'warn'),dash=r.dash||'6 4',v=r.value;
  if(r.type==='vline'||r.axis==='x'){
   if(xLog&&v<=0)return '';
   const x=xScale(v);if(!Number.isFinite(x))return '';
   const label=r.label?`<text x="${Math.min(plotRight-4,x+4)}" y="${plotTop+12+(ri%4)*12}" font-size="9" font-weight="600" fill="${tone}">${normEsc(r.label)}</text>`:'';
   return `<line x1="${x}" y1="${plotTop}" x2="${x}" y2="${plotBottom}" stroke="${tone}" stroke-width="1.3" stroke-dasharray="${dash}"/>${label}`;
  }
  if(yLog&&v<=0)return '';
  const y=yScale(v);if(!Number.isFinite(y))return '';
  const label=r.label?`<text x="${plotRight-4}" y="${Math.max(plotTop+10,y-4)}" text-anchor="end" font-size="9" font-weight="600" fill="${tone}">${normEsc(r.label)}</text>`:'';
  return `<line x1="${plotLeft}" y1="${y}" x2="${plotRight}" y2="${y}" stroke="${tone}" stroke-width="1.3" stroke-dasharray="${dash}"/>${label}`;
 }).join('');
 const colors=['#2f7de1','#d0342c','#1e8e4e','#a86a00','#7545a5','#00838f'];
 const showDots=chart.dots!==false;
 const seriesData=rawSeries.map(s=>{
  const pts=s.points.map(p=>({...p})),marked=[],curRaw=s.current;
  if(curRaw&&Number.isFinite(Number(curRaw.x))&&Number.isFinite(Number(curRaw.y))&&(!xLog||Number(curRaw.x)>0)&&(!yLog||Number(curRaw.y)>0)){
   const cx=Number(curRaw.x),cy=Number(curRaw.y),hit=pts.find(p=>Math.abs(p.x-cx)<1e-12&&Math.abs(p.y-cy)<1e-12);
   if(hit){hit.current=true;if(!hit.label&&curRaw.label)hit.label=String(curRaw.label);marked.push(hit);}
   else marked.push({...curRaw,x:cx,y:cy,current:true});
  }
  for(const p of pts)if(p.current&&!marked.includes(p))marked.push(p);
  return {...s,points:pts,marked};
 });
 const axisUnit=lbl=>{const m=String(lbl||'').match(/,\s*([^,]+)$/);return m?m[1].trim():'';};
 const autoPointLabel=p=>{const xu=axisUnit(chart.xLabel),yu=axisUnit(chart.yLabel);return `${fmtTick(p.x,xLog,xd)}${xu?' '+xu:''}: ${fmtTick(p.y,yLog,yd)}${yu?' '+yu:''}`;};
 const labelSpecs=[];
 seriesData.forEach((s,si)=>{
  const c=s.color||colors[si%colors.length],seen=new Set();
  for(const p of s.points){if(seen.has(p))continue;seen.add(p);if(p.current||p.label)labelSpecs.push({x:xScale(p.x),y:yScale(p.y),px:p.x,py:p.y,text:p.label?String(p.label):'',color:c,current:!!p.current,size:p.current?9.5:8.5,order:p.current?0:1});}
  for(const p of s.marked){if(seen.has(p))continue;seen.add(p);labelSpecs.push({x:xScale(p.x),y:yScale(p.y),px:p.x,py:p.y,text:p.label?String(p.label):'',color:c,current:true,size:9.5,order:0});}
 });
 const labelSvg=(()=>{
  const boxes=[],obstacles=seriesData.flatMap(s=>s.marked.map(p=>{const cx=xScale(p.x),cy=yScale(p.y);return {left:cx-7,right:cx+7,top:cy-7,bottom:cy+7};})),segments=[];
  seriesData.forEach(s=>{for(let i=1;i<s.points.length;i++){const a=s.points[i-1],b=s.points[i];segments.push([xScale(a.x),yScale(a.y),xScale(b.x),yScale(b.y)]);}});
  const hitsBox=(x1,y1,x2,y2,b)=>{const dx=x2-x1,dy=y2-y1;let t0=0,t1=1;const clip=(p,q)=>{if(p===0)return q>=0;const r=q/p;if(p<0){if(r>t1)return false;if(r>t0)t0=r;}else{if(r<t0)return false;if(r<t1)t1=r;}return true;};return clip(-dx,x1-b.left)&&clip(dx,b.right-x1)&&clip(-dy,y1-b.top)&&clip(dy,b.bottom-y1);};
  let out='';
  for(const spec of labelSpecs.slice().sort((a,b)=>a.order-b.order)){
   const text=spec.text||autoPointLabel({x:spec.px,y:spec.py});if(!text)continue;
   const fs=spec.size,w=text.length*fs*0.56+2;
   const offsets=spec.current?[[10,-10,'start'],[10,18,'start'],[-10,-10,'end'],[-10,18,'end'],[0,-14,'middle'],[0,22,'middle']]:[[8,-8,'start'],[8,14,'start'],[-8,-8,'end'],[-8,14,'end'],[0,-11,'middle'],[0,17,'middle']];
   let best=null;
   for(let ci=0;ci<offsets.length;ci++){
    const [dx,dy,anchor]=offsets[ci];let tx=spec.x+dx,left,right;
    if(anchor==='start'){left=tx;right=tx+w;}else if(anchor==='end'){right=tx;left=tx-w;}else{left=tx-w/2;right=tx+w/2;}
    if(left<plotLeft+2){const sh=plotLeft+2-left;tx+=sh;left+=sh;right+=sh;}
    if(right>plotRight-2){const sh=right-(plotRight-2);tx-=sh;left-=sh;right-=sh;}
    const ty=Math.max(plotTop+fs+1,Math.min(plotBottom-2,spec.y+dy)),top=ty-fs,bottom=ty+2,box={left,right,top,bottom};
    let overlap=0;
    for(const b of boxes.concat(obstacles)){const ox=Math.min(right,b.right)-Math.max(left,b.left),oy=Math.min(bottom,b.bottom)-Math.max(top,b.top);if(ox>0&&oy>0)overlap+=ox*oy;}
    const lineHits=segments.reduce((n,sg)=>n+(hitsBox(sg[0],sg[1],sg[2],sg[3],box)?1:0),0);
    const score=overlap*1000+lineHits*300+ci;
    if(!best||score<best.score)best={tx,ty,anchor,top,bottom,left,right,score};
    if(overlap===0&&lineHits===0)break;
   }
   boxes.push(best);
   out+=`<text x="${best.tx}" y="${best.ty}" text-anchor="${best.anchor}" font-size="${fs}" font-weight="${spec.current?'600':'500'}" fill="${spec.color}" stroke="none" class="chart-point-label" style="paint-order:stroke;stroke:var(--sf,#fff);stroke-width:3.4px;stroke-linejoin:round">${normEsc(text)}</text>`;
  }
  return out;
 })();
 const seriesSvg=seriesData.map((s,si)=>{
  const c=s.color||colors[si%colors.length],pts=s.points;
  const path=pts.length>1?`<path d="${pts.map((p,i)=>`${i===0?'M':'L'}${xScale(p.x)} ${yScale(p.y)}`).join(' ')}" fill="none"/>`:'';
  const dots=(showDots&&pts.length<=30)?pts.map(p=>`<circle cx="${xScale(p.x)}" cy="${yScale(p.y)}" r="2.8" fill="${c}"><title>${normEsc(s.name||'')}: x=${fmtTick(p.x,xLog,xd)}, y=${fmtTick(p.y,yLog,yd)}${p.label?' — '+normEsc(p.label):''}</title></circle>`).join(''):'';
  const currentSvg=s.marked.map(p=>`<circle cx="${xScale(p.x)}" cy="${yScale(p.y)}" r="6" fill="#fff" stroke="${c}" stroke-width="3"><title>Текущая точка: x=${fmtTick(p.x,xLog,xd)}, y=${fmtTick(p.y,yLog,yd)}${p.label?' — '+normEsc(p.label):''}</title></circle>`).join('');
  let trendSvg='';
  if(chart.trend!==false&&s.trend!==false&&!xLog&&!yLog&&pts.length>=3){
   const n=pts.length,sx=pts.reduce((a,p)=>a+p.x,0),sy=pts.reduce((a,p)=>a+p.y,0),mx=sx/n,my=sy/n,sxx=pts.reduce((a,p)=>a+(p.x-mx)**2,0),sxy=pts.reduce((a,p)=>a+(p.x-mx)*(p.y-my),0),slope=sxx?sxy/sxx:0,intercept=my-slope*mx,clamp=y=>Math.max(plotTop,Math.min(plotBottom,y));
   trendSvg=`<line x1="${plotLeft}" y1="${clamp(yScale(intercept+slope*xd.min))}" x2="${plotRight}" y2="${clamp(yScale(intercept+slope*xd.max))}" stroke="${c}" stroke-width="1.5" stroke-dasharray="5 4" opacity="0.65"/>`;
  }
  return `<g stroke="${c}" stroke-width="2" fill="none" stroke-linejoin="round" stroke-linecap="round">${path}${trendSvg}${dots}${currentSvg}</g>`;
 }).join('');
 const legendSvg=rawSeries.map((s,si)=>{const c=s.color||colors[si%colors.length],tx=plotLeft+(si%3)*220,ty=H-22+Math.floor(si/3)*14;return `<g transform="translate(${tx},${ty})"><line x1="0" y1="-3" x2="14" y2="-3" stroke="${c}" stroke-width="2"/><rect x="2" y="-6" width="10" height="6" fill="${c}"/><text x="18" y="1" font-size="9" fill="currentColor">${normEsc(s.name||'')}</text></g>`;}).join('');
 const xTickSvg=xTicks.map(v=>`<text x="${xScale(v)}" y="${plotBottom+16}" text-anchor="middle" font-size="8.5" fill="currentColor">${fmtTick(v,xLog,xd)}</text>`).join('');
 const yTickSvg=yTicks.map(v=>`<text x="${plotLeft-8}" y="${yScale(v)+3}" text-anchor="end" font-size="8.5" fill="currentColor">${fmtTick(v,yLog,yd)}</text>`).join('');
 const title=chart.title?`<text x="${W/2}" y="22" text-anchor="middle" font-size="14" font-weight="700" fill="currentColor">${normEsc(chart.title)}</text>`:'';
 const note=chart.note?`<div class="chart-note">${normEsc(chart.note)}</div>`:'';
 return `<div class="tool-chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${normEsc(chart.title||'График')}">${title}${zoneSvg}${vGrid}${hGrid}<path d="M${plotLeft} ${plotTop}V${plotBottom}H${plotRight}" fill="none" stroke="currentColor"/>${refSvg}${seriesSvg}${labelSvg}<text x="${(plotLeft+plotRight)/2}" y="${plotBottom+40}" text-anchor="middle" font-size="11" fill="currentColor">${normEsc(chart.xLabel||'X')}</text><text x="17" y="${plotTop+plotH/2}" transform="rotate(-90 17 ${plotTop+plotH/2})" text-anchor="middle" font-size="11" fill="currentColor">${normEsc(chart.yLabel||'Y')}</text>${xTickSvg}${yTickSvg}${legendSvg}</svg>${note}</div>`;
}
function inputGuidance(t,v,r=[],normStatus=null){
 const items=[],fields=t.f||[];
 for(const [k,label,def,unit,op] of fields){
  const el=document.querySelector('#panel [data-k="'+k+'"]');if(!el||!fieldVisible(t,k))continue;
  const raw=String(el.value??'').trim(),isChoice=(Array.isArray(op)||typeof def==='boolean')&&!(t.id==='winding_temperature_resistance'&&k==='K');
  if(raw===''){
   if((t.id==='mcb'||t.id==='cable_protect')&&k==='Iz'||(t.id==='cable_ampacity_correct'&&k==='Iz0'))continue;
   items.push({kind:'warn',title:`Заполните поле «${label}»`,detail:`Для расчёта требуется исходное значение${unit?' ('+unit+')':''}.`});continue;
  }
  if(!isChoice&&op!=='t'){
   const n=Number(raw.replace(',','.'));
   if(!Number.isFinite(n)){items.push({kind:'bad',title:`«${label}»: нужно число`,detail:`Введите конечное числовое значение${unit?' в '+unit:''}; не используйте текст или единицы внутри поля.`});continue;}
   if(n<0&&!/(температур|коэффициент|угол|фаз|мощност|напряжени|сопротивлени)/i.test(label))items.push({kind:'warn',title:`Проверьте знак поля «${label}»`,detail:'Отрицательное значение может быть допустимо только для отдельных физических величин; проверьте направление, знак и единицы.'});
   if(n===0&&/(напряжени|частот|сечени|длина|мощност|сопротивлени|кратност|количество)/i.test(label)&&!(t.id==='phasebalance'&&/^(U1|U2|U3|UL12|UL23|UL31)$/.test(k)))items.push({kind:'warn',title:`Проверьте нулевое значение «${label}»`,detail:'Для выбранного режима ноль может сделать расчёт неопределённым или физически неприменимым.'});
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
function normalizeTemperatureFieldLabels(root){
 if(!root||typeof document==='undefined')return;
 for(const label of root.querySelectorAll('.fields > label')){
  if(Array.from(label.children).some(child=>child.classList&&child.classList.contains('field-label')))continue;
  const first=label.firstChild;
  if(first&&first.nodeType===3&&first.textContent.trim()){
   const span=document.createElement('span');span.className='field-label';span.textContent=first.textContent.trim();
   label.replaceChild(span,first);
  }
 }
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
 return `<details class="temperature-material-library temperature-panel"${state.open?' open':''}><summary><b>Библиотека материалов и TCR</b> <span class="temperature-summary-status">необязательно</span></summary><p class="th">Данные пользовательские и хранятся только на устройстве. Каталог ниже содержит незаполненные шаблоны материалов без коэффициентов: указывайте TCR только по проверенному источнику.</p><div class="fields"><label><span class="field-label">Шаблон материала (без встроенного TCR)</span><select id="temperatureMaterialTemplate"><option value="">Не выбран</option>${templateOptions}</select></label><label><span class="field-label">Найти сохранённую запись</span><select id="temperatureMaterialSelect"><option value="">Новая запись</option>${materials.map(x=>`<option value="${normEsc(x.id)}"${x.id===state.selectedId?' selected':''}>${normEsc(x.category?x.category+' — ':'')+normEsc(x.name)}${x.grade?' / '+normEsc(x.grade):''} — ${x.coefficient===null?'без TCR':normEsc(String(x.coefficient)+' '+x.unit)}</option>`).join('')}</select></label></div>${notice}<div class="fields"><label>Материал / название<input id="temperatureMaterialName" type="text" maxlength="120" value="${normEsc(selected?.name||'')}"></label><label>Класс материала<select id="temperatureMaterialFamily">${familyOptions}</select></label><label>Категория / подгруппа<input id="temperatureMaterialCategory" type="text" maxlength="120" value="${normEsc(selected?.category||'')}"></label><label>Марка<input id="temperatureMaterialGrade" type="text" maxlength="120" value="${normEsc(selected?.grade||'')}"></label><label>Состояние / термообработка<input id="temperatureMaterialState" type="text" maxlength="120" value="${normEsc(selected?.materialState||'')}"></label><label>Производитель<input id="temperatureMaterialManufacturer" type="text" maxlength="160" value="${normEsc(selected?.manufacturer||'')}"></label><label>Состав<textarea id="temperatureMaterialComposition" maxlength="500" rows="2">${normEsc(selected?.composition||'')}</textarea></label><label>Удельное сопротивление<input id="temperatureMaterialResistivity" type="text" inputmode="decimal" value="${selected?.resistivityValue===null||!selected?'':normEsc(String(selected.resistivityValue))}"></label><label>Единица удельного сопротивления<select id="temperatureMaterialResistivityUnit">${library.resistivityUnits.map(unit=>`<option value="${normEsc(unit)}"${unit===(selected?.resistivityUnit||'Ω·m')?' selected':''}>${normEsc(unit)}</option>`).join('')}</select></label><label>Модель зависимости<select id="temperatureMaterialModel">${[['linear','Линейная'],['polynomial','Полином 3-й степени'],['table','Табличная интерполяция']].map(([value,label])=>`<option value="${value}"${value===model?' selected':''}>${label}</option>`).join('')}</select></label><label>TCR α<input id="temperatureMaterialCoefficient" type="text" inputmode="decimal" value="${selected?.coefficient===null||!selected?'':normEsc(String(selected.coefficient))}"></label><label>Единица TCR<select id="temperatureMaterialUnit">${library.units.map(unit=>`<option value="${normEsc(unit)}"${unit===(selected?.unit||'ppm/°C')?' selected':''}>${normEsc(unit)}</option>`).join('')}</select></label><label>Опорная температура модели и TCR α (°C)<input id="temperatureMaterialReference" type="text" inputmode="decimal" value="${normEsc(String(selected?.referenceTemperatureC??20))}"></label><label>Коэффициент β (1/°C²)<input id="temperatureMaterialBeta" type="text" inputmode="decimal" value="${normEsc(String(selected?.beta??0))}"></label><label>Коэффициент γ (1/°C³)<input id="temperatureMaterialGamma" type="text" inputmode="decimal" value="${normEsc(String(selected?.gamma??0))}"></label><label>Кривая: строки температура °C, R/Rref<textarea id="temperatureMaterialCurve" rows="3" placeholder="Например: 20, 1">${selected?.tablePoints?.map(point=>`${point.temperature}, ${point.resistanceRatio}`).join('\\n')||''}</textarea></label><label>Константа обмотки K (°C), если источник подтверждён<input id="temperatureMaterialWindingK" type="text" inputmode="decimal" value="${selected?.windingConstantCelsius===null||!selected?'':normEsc(String(selected.windingConstantCelsius))}"></label><label>Точность / неопределённость коэффициента<input id="temperatureMaterialAccuracy" type="text" maxlength="120" value="${normEsc(selected?.accuracy||'')}"></label><label>Дата проверки источника<input id="temperatureMaterialVerificationDate" type="date" value="${normEsc(selected?.verificationDate||'')}"></label><label>Статус достоверности<select id="temperatureMaterialStatus">${library.statuses.map(status=>`<option value="${status}"${status===(selected?.status||'user')?' selected':''}>${statuses[status]}</option>`).join('')}</select></label><label>Источник / библиографическое описание<input id="temperatureMaterialSource" type="text" maxlength="500" value="${normEsc(selected?.source||'')}"></label><label>Редакция источника<input id="temperatureMaterialRevision" type="text" maxlength="120" value="${normEsc(selected?.sourceRevision||'')}"></label><label>Нижняя граница применимости (°C)<input id="temperatureMaterialMin" type="text" inputmode="decimal" value="${selected?.minTemperatureC===null||!selected?'':normEsc(String(selected.minTemperatureC))}"></label><label>Верхняя граница применимости (°C)<input id="temperatureMaterialMax" type="text" inputmode="decimal" value="${selected?.maxTemperatureC===null||!selected?'':normEsc(String(selected.maxTemperatureC))}"></label><label>Примечание<textarea id="temperatureMaterialNote" maxlength="500" rows="2">${normEsc(selected?.note||'')}</textarea></label></div>${temperatureMaterialApplyTarget(t)}<div class="temperature-actions"><button type="button" id="temperatureMaterialNew">Новая запись</button><button type="button" class="p" id="temperatureMaterialSave">${state.selectedId?'Сохранить изменения':'Сохранить запись'}</button><button type="button" id="temperatureMaterialApply"${selected?'':' disabled'}>Применить к расчёту</button><button type="button" id="temperatureMaterialDelete"${selected?'':' disabled'}>Удалить запись</button></div><p class="th">${selected?`Основание записи — ${normEsc(selected.source+revision)}; статус: ${normEsc(statuses[selected.status])}${normEsc(rangeText)}.`:'Для новой записи обязательно укажите материал, модель, источник и температурный диапазон.'}</p></details>`;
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
  return `<label class="temperature-tcr-material-choice" title="Справочные значения ориентировочные; сверяйте точную марку, температурный диапазон и паспорт источника."><span class="field-label">Материал из справочника / библиотеки</span><select id="temperatureTcrMaterialSelect" aria-label="Выбрать материал для температурного коэффициента"><option value="">Не выбрано</option><option value="manual"${selected==='manual'?' selected':''}>Ручной ввод материала и TCR</option><optgroup label="Ориентировочная справочная таблица TCR">${referenceOptions}</optgroup>${savedOptions?`<optgroup label="Сохранённые материалы библиотеки">${savedOptions}</optgroup>`:''}</select></label>`;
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
function temperatureSetFieldValue(el,value){
 if(!el)return;
 const text=String(value??'');
 if(el.tagName==='SELECT'&&!Array.from(el.options).some(option=>option.value===text)){
  const option=document.createElement('option');option.value=text;option.textContent=text;el.appendChild(option);
 }
 el.value=text;
}
function temperatureApplyWindingCoreMethod(method){
 const k=$('#panel [data-k="K"]'),source=$('#panel [data-k="source"]');
 cur.v.windingMethod=method;
 if(method==='typical-copper'){
  const material=$('#panel [data-k="material"]'),choice=$('#temperatureWindingMaterialChoice');
  temperatureSetFieldValue(material,'Медь');
  if(choice)choice.value='ref:copper';
  temperatureSetFieldValue(k,'235');
  temperatureSetFieldValue(source,'Типовое справочное значение K=235 °C; требуется сверка с принятой методикой и маркой проводника.');
 }else if(method==='typical-aluminum'){
  const material=$('#panel [data-k="material"]'),choice=$('#temperatureWindingMaterialChoice');
  temperatureSetFieldValue(material,'Алюминий');
  if(choice)choice.value='ref:aluminum';
  temperatureSetFieldValue(k,'225');
  temperatureSetFieldValue(source,'Типовое справочное значение K=225 °C; требуется сверка с принятой методикой и маркой проводника.');
 }else if(method&&source&&!source.value){
  const label={standard:'Норматив / утверждённая методика (укажите документ)',manufacturer:'Паспорт / документация производителя (укажите документ)',measured:'Экспериментально определено (укажите методику)',other:'Другое основание (уточните вручную)'}[method];
  if(label)temperatureSetFieldValue(source,label);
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
 if(material&&input){
  if(value==='ref:copper')temperatureSetFieldValue(input,'Медь');
  else if(value==='ref:aluminum')temperatureSetFieldValue(input,'Алюминий');
  else temperatureSetFieldValue(input,material.grade?`${material.name} / ${material.grade}`:material.name);
 }
 if(value==='ref:copper')temperatureApplyWindingCoreMethod('typical-copper');
 else if(value==='ref:aluminum')temperatureApplyWindingCoreMethod('typical-aluminum');
 else if(value.startsWith('lib:')&&material?.windingConstantCelsius!==null&&material?.windingConstantCelsius!==undefined){
  const k=$('#panel [data-k="K"]'),source=$('#panel [data-k="source"]');
  temperatureSetFieldValue(k,String(material.windingConstantCelsius));
  temperatureSetFieldValue(source,`${material.source}${material.sourceRevision?` (${material.sourceRevision})`:''}`);
  cur.v.windingMethod='library';
 }else if(cur?.v?.windingConstantPreset){
  const k=$('#panel [data-k="K"]'),source=$('#panel [data-k="source"]');
  temperatureSetFieldValue(k,'0');
  temperatureSetFieldValue(source,'');
  cur.v.windingMethod='';
 }
 cur.v.windingConstantPreset=value==='ref:copper'||value==='ref:aluminum'?value:'';
 const methodSelect=$('#temperatureWindingMethod');
 if(methodSelect)methodSelect.value=cur.v.windingMethod||'';
}
function temperatureMaterialApplyTarget(t){
 if(t.id!=='winding_temperature_resistance')return '';
 return `<div class="fields temperature-apply-target"><label><span class="field-label">Фаза для применения материала</span><select id="temperatureMaterialPhase">${EA_TEMP_UI.phaseNames.map(phase=>`<option value="${normEsc(phase)}"${phase===EA_TEMP_UI.applyPhase?' selected':''}>${normEsc(phase)}</option>`).join('')}</select></label></div>`;
}
function temperatureMaterialApplyAvailability(){
 const button=$('#temperatureMaterialApply');
 if(button&&cur?.id==='resistance_tcr_two_point'){button.disabled=true;button.title='Экспериментальный TCR не изменяет выбранную запись библиотеки.'}
}
function temperatureMaterialTransferPanel(t){
 if(!['resistance_temperature_correction','resistance_tcr_two_point'].includes(t.id))return '';
 return '<div class="temperature-actions"><button type="button" id="temperatureMaterialExport">Экспорт библиотеки JSON</button><button type="button" id="temperatureMaterialImport">Импорт библиотеки JSON</button><input id="temperatureMaterialFile" type="file" accept="application/json,.json" style="display:none"></div>';
}
function temperatureMaterialRefresh(state={}){
 const host=$('#temperatureMaterialsHost');if(!host||!cur)return;
 host.innerHTML=temperatureMaterialsPanel(cur,state)+temperatureMaterialTransferPanel(cur);normalizeTemperatureFieldLabels(host);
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
 const field=(label,control)=>`<label><span class="field-label">${label}</span>${control}</label>`;
 return `<div class="temperature-cards">${rows.map((point,index)=>{
  const n=index+1,p=normEsc(point.id);
  return `<article class="temperature-subcard" data-temperature-point="${p}"><div class="temperature-subcard-head"><h4>Температурная точка ${n}</h4><button type="button" data-temperature-point-remove="${p}" aria-label="Удалить температурную точку ${n}">Удалить</button></div><div class="fields">
   ${field('Категория точки',`<select data-temperature-point-field="category" aria-label="Категория температурной точки ${n}">${categories.map(([id,label])=>`<option value="${id}"${(point.category||'custom')===id?' selected':''}>${label}</option>`).join('')}</select>`)}
   ${field('Название',`<input data-temperature-point-field="name" value="${normEsc(point.name||'')}" aria-label="Название точки ${n}">`)}
   ${field('Температура',`<input data-temperature-point-field="temperature" type="text" inputmode="decimal" value="${normEsc(point.temperature||'')}" aria-label="Температура точки ${n}">`)}
   ${field('Единица температуры',`<select data-temperature-point-field="unit" aria-label="Единица температуры точки ${n}"><option${(point.unit||'°C')==='°C'?' selected':''}>°C</option><option${point.unit==='K'?' selected':''}>K</option></select>`)}
   ${field('Место измерения',`<input data-temperature-point-field="location" value="${normEsc(point.location||'')}" aria-label="Место измерения точки ${n}">`)}
   ${field('Метод измерения',`<input data-temperature-point-field="method" value="${normEsc(point.method||'')}" aria-label="Метод измерения точки ${n}">`)}
   ${field('Дата и время',`<input data-temperature-point-field="measuredAt" type="datetime-local" value="${normEsc(point.measuredAt||'')}" aria-label="Дата и время точки ${n}">`)}
   ${field('Прибор',`<input data-temperature-point-field="instrument" value="${normEsc(point.instrument||'')}" aria-label="Прибор точки ${n}">`)}
   ${field('u(T), °C',`<input data-temperature-point-field="uncertainty" type="text" inputmode="decimal" value="${normEsc(point.uncertainty||'')}" aria-label="Неопределённость температуры точки ${n}">`)}
   ${field('Комментарий',`<input data-temperature-point-field="comment" value="${normEsc(point.comment||'')}" aria-label="Комментарий точки ${n}">`)}
  </div></article>`;
 }).join('')}</div>`;
}
function temperaturePointSelector(){
 const points=EA_TEMP_UI.temperaturePoints.filter(point=>String(point.temperature||'').trim()!=='');
 return `<div class="temperature-point-selector"><div class="fields"><label><span class="field-label">Температурная точка для коррекции</span><select id="temperatureCorrectionPoint"><option value="">Не выбрана</option>${points.map(point=>`<option value="${normEsc(point.id)}"${EA_TEMP_UI.selectedTemperaturePointId===point.id?' selected':''}>${normEsc(point.name||point.category)} — ${normEsc(point.temperature)} ${normEsc(point.unit)}</option>`).join('')}</select></label></div><div class="temperature-actions"><button type="button" class="p" id="temperaturePointApply">Применить выбранную точку</button></div><p class="th">Поверхность, корпус и окружающий воздух не считаются температурой проводника автоматически. При применении точки её тип будет явно перенесён в расчёт.</p></div>`;
}
function temperaturePointRefreshSelector(){
 const host=$('#temperaturePointSelectorHost');
 if(host&&cur?.id==='resistance_temperature_correction')host.innerHTML=temperaturePointSelector();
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
 return `<details class="temperature-panel"><summary><b>Данные протокола и испытания</b> <span class="temperature-summary-status">необязательно</span></summary><div class="fields"><label>Объект / оборудование<input id="temperatureObject" type="text" value="${value('temperatureObject')}"></label><label>Производитель / марка<input id="temperatureEquipment" type="text" value="${value('temperatureEquipment')}"></label><label>Место измерения<input id="temperatureLocation" type="text" value="${value('temperatureLocation')}"></label><label>Исполнитель<input id="temperatureOperator" type="text" value="${value('temperatureOperator')}"></label><label>Дата и время испытания<input id="temperatureDate" type="datetime-local" value="${value('temperatureDate')||new Date().toISOString().slice(0,16)}"></label><label>Прибор<input id="temperatureInstrument" type="text" value="${value('temperatureInstrument')}"></label><label>Схема подключения<input id="temperatureConnection" type="text" value="${value('temperatureConnection')}"></label><label>Измерительный ток (А)<input id="temperatureCurrent" type="text" inputmode="decimal" value="${value('temperatureCurrent')}"></label><label>Условия и комментарии<textarea id="temperatureConditions" rows="2">${value('temperatureConditions')}</textarea></label><label>Заключение<textarea id="temperatureConclusion" rows="2">${value('temperatureConclusion')}</textarea></label></div><h4>Температурные точки объекта</h4><p class="th">Добавляйте известные точки отдельно: поверхность не заменяет температуру проводника. Неизвестные сведения оставляйте пустыми.</p><div id="temperaturePointsHost">${temperaturePointTable()}</div><div class="temperature-actions"><button type="button" id="temperaturePointAdd">Добавить температурную точку</button></div>${cur?.id==='resistance_temperature_correction'?`<div id="temperaturePointSelectorHost">${temperaturePointSelector()}</div>`:''}</details>`;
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
 if(notice){notice.textContent=message;notice.className=`row ${error?'bad':'ok'}`;notice.setAttribute('role',error?'alert':'status');if(error){try{notice.scrollIntoView({block:'nearest',behavior:'smooth'})}catch(e){}}}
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
 return record;
}
function temperatureOpenProtocol(record){
 if(!record)return;
 if(!window.EAProtocols||typeof window.EAProtocols.openTemperatureRecord!=='function')throw new Error('Модуль протоколов не загружен.');
 window.EAProtocols.openTemperatureRecord(record);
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
  EA_TEMP_UI.coolingPoints=(record.data.coolingPoints||[]).map((point,index)=>({...point,id:point.id||`c${index+1}`}));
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
 return `<details class="temperature-history temperature-panel"><summary><b>Сохранённые испытания и протоколы (${records.length})</b></summary>${records.length?records.map(record=>{const canCompare=record.type==='thermal-series'||record.type==='winding-test',selected=EA_TEMP_UI.chartRecordIds.includes(record.id),status=temperatureRecordStatus(record);return `<article class="row"><span><b>${normEsc(record.data.name||record.data.protocol?.object||record.type)}</b><br><small>${normEsc(record.updatedAt)} · ${record.data.points?.length||record.data.coolingPoints?.length||0} измерений</small><br><small class="${status.level==='bad'?'bad':status.level==='warn'?'warn':'ok'}">${normEsc(status.label)}${status.warnings.length?`: ${normEsc(status.warnings.join(' '))}`:''}</small></span><span style="display:flex;gap:4px;flex-wrap:wrap"><button type="button" data-temp-load="${normEsc(record.id)}">Загрузить</button>${canCompare?`<button type="button" data-temp-compare="${normEsc(record.id)}" aria-pressed="${selected}">${selected?'Убрать с графика':'Сравнить на графике'}</button>`:''}<button type="button" data-temp-csv="${normEsc(record.id)}">CSV</button>${ANDROID_APP?'':`<button type="button" data-temp-print="${normEsc(record.id)}">Протокол / PDF</button>`}<button type="button" data-temp-protocol="${normEsc(record.id)}">Протокол по ГОСТ</button><button type="button" data-temp-delete="${normEsc(record.id)}" aria-label="Удалить ${normEsc(record.data.name||record.id)}">Удалить</button></span></article>`}).join(''):'<p class="th">Сохранённых записей пока нет.</p>'}<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px"><button type="button" id="temperatureDataExport">Экспортировать все данные JSON</button><button type="button" id="temperatureDataImport">Импортировать данные JSON</button><input id="temperatureDataFile" type="file" accept="application/json,.json" style="display:none"></div></details>`;
}
function temperatureInlineUnitSelect(attribute,value,options,ariaLabel){
 return `<select class="temperature-inline-select" ${attribute} aria-label="${normEsc(ariaLabel)}">${options.map(unit=>`<option${unit===value?' selected':''}>${normEsc(unit)}</option>`).join('')}</select>`;
}
function temperatureTcrTable(){
 const field=(label,control)=>`<label><span class="field-label">${label}</span>${control}</label>`;
 const defaults=EA_TEMP_UI.tcrUnits||{},temperatureUnits=['°C','K'],resistanceUnits=['мкОм','мОм','Ом','кОм','МОм'];
 return `<div class="temperature-cards">${EA_TEMP_UI.tcrPoints.map((row,index)=>{
  const n=index+1,r=normEsc(row.id),tUnit=row.temperatureUnit||defaults.temperatureUnit||'°C',rUnit=row.resistanceUnit||defaults.resistanceUnit||'Ом';
  return `<article class="temperature-subcard" data-temp-row="${r}"><div class="temperature-subcard-head"><h4>Измерение ${n}</h4><button type="button" data-temp-remove="${r}" aria-label="Удалить измерение ${n}">Удалить</button></div><div class="fields">
   ${field('Температура',`<div class="temperature-inline-unit"><input data-temp-field="temperature" type="text" inputmode="decimal" value="${normEsc(row.temperature||'')}" aria-label="Температура точки ${n}">${temperatureInlineUnitSelect('data-temp-field="temperatureUnit"',tUnit,temperatureUnits,`Единица температуры точки ${n}`)}</div>`)}
   ${field('Сопротивление',`<div class="temperature-inline-unit"><input data-temp-field="resistance" type="text" inputmode="decimal" value="${normEsc(row.resistance||'')}" aria-label="Сопротивление точки ${n}">${temperatureInlineUnitSelect('data-temp-field="resistanceUnit"',rUnit,resistanceUnits,`Единица сопротивления точки ${n}`)}</div>`)}
  </div><details class="temperature-advanced"><summary>Дополнительно</summary><div class="fields">
   ${field('Время измерения',`<input data-temp-field="measuredAt" type="datetime-local" value="${normEsc(row.measuredAt||'')}" aria-label="Время точки ${n}">`)}
   ${field('Комментарий',`<input data-temp-field="comment" type="text" value="${normEsc(row.comment||'')}" aria-label="Комментарий к точке ${n}">`)}
   ${field('Состояние образца',`<input data-temp-field="sampleState" type="text" placeholder="Состояние образца" value="${normEsc(row.sampleState||'')}" aria-label="Состояние образца ${n}">`)}
   ${field('Причина исключения',`<input data-temp-field="exclusionReason" type="text" value="${normEsc(row.exclusionReason||'')}" placeholder="Обязательно при исключении" aria-label="Причина исключения точки ${n}">`)}
  </div><label class="temperature-check"><input data-temp-field="excluded" type="checkbox"${row.excluded?' checked':''} aria-label="Исключить точку ${n}"><span>Исключить измерение из регрессии</span></label></details></article>`;
 }).join('')}</div>`;
}
function temperatureTcrMeta(){
 const value=id=>normEsc($('#'+id)?.value||'');
 const selected=cur?.v?.experimentMaterialChoice||'';
 const selectedMethod=cur?.v?.experimentMethod||'';
 const methodOptions=[['','Не указана'],['two-wire','Двухпроводное измерение'],['four-wire','Четырёхпроводное измерение (Кельвина)'],['bridge','Мостовой метод'],['controlled','Температурная камера / термостатирование'],['other','Другое']];
 return `<details class="temperature-panel"><summary><b>Образец и условия эксперимента (дополнительные сведения)</b></summary><p class="th">Заполняйте только известные параметры. Тип измерения, источник и условия полезны для воспроизводимости, но не обязательны для расчёта по введённым точкам.</p><div class="fields"><label>Название эксперимента<input id="temperatureExperimentName" type="text" value="${value('temperatureExperimentName')}"></label><label>Материал / образец<select id="temperatureExperimentMaterialSelect">${temperatureMaterialChoices(selected)}</select><input id="temperatureExperimentMaterial" type="text" value="${value('temperatureExperimentMaterial')}" placeholder="Выбор или ручной ввод"></label><label>Марка<input id="temperatureExperimentGrade" type="text" value="${value('temperatureExperimentGrade')}"></label><label>Производитель<input id="temperatureExperimentMaker" type="text" value="${value('temperatureExperimentMaker')}"></label><label>Геометрия образца<input id="temperatureExperimentGeometry" type="text" value="${value('temperatureExperimentGeometry')}"></label><label>Метод измерения<select id="temperatureExperimentMethod">${methodOptions.map(([id,label])=>`<option value="${id}"${selectedMethod===id?' selected':''}>${label}</option>`).join('')}</select></label><label>Прибор / источник сведений<input id="temperatureExperimentMeter" type="text" value="${value('temperatureExperimentMeter')}" placeholder="Необязательно: тип, модель или документ"></label><label>Измерительный ток (А)<input id="temperatureExperimentCurrent" type="text" inputmode="decimal" value="${value('temperatureExperimentCurrent')}"></label><label>Дополнительные условия / комментарий<input id="temperatureExperimentConditions" type="text" value="${value('temperatureExperimentConditions')}" placeholder="Необязательно"></label><label>Опорная температура Tref (°C)<input id="temperatureTcrReference" type="text" inputmode="decimal" value="${value('temperatureTcrReference')||'20'}"></label></div></details>`;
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
 const field=(label,control)=>`<label><span class="field-label">${label}</span>${control}</label>`;
 const resistanceUnits=['Ом','мОм','мкОм','кОм','МОм'],temperatureUnits=['°C','K'];
 const cards=EA_TEMP_UI.phaseNames.map(phase=>{
  const data=EA_TEMP_UI.phaseData?.[phase]||{},choice=data.materialChoice||'',p=normEsc(phase);
  const rColdUnit=data.coldResistanceUnit||'Ом',tColdUnit=data.coldTemperatureUnit||'°C',rHotUnit=data.hotResistanceUnit||'Ом';
  return `<section class="temperature-subcard" data-temp-phase="${p}"><div class="temperature-subcard-head"><h4>Обмотка / фаза ${p}</h4><div class="temperature-phase-presets" role="group" aria-label="Пресеты K для фазы ${p}">${temperatureWindingPresetButtons(phase)}</div></div><div class="fields">
   ${field('R холодной обмотки',`<div class="temperature-inline-unit"><input data-phase-field="coldResistance" type="text" inputmode="decimal" value="${normEsc(data.coldResistance||'')}" aria-label="R холодное фазы ${p}">${temperatureInlineUnitSelect('data-phase-unit="coldResistance"',rColdUnit,resistanceUnits,`Единица R холодной фазы ${p}`)}</div>`)}
   ${field('T холодной обмотки',`<div class="temperature-inline-unit"><input data-phase-field="coldTemperature" type="text" inputmode="decimal" value="${normEsc(data.coldTemperature||'')}" aria-label="T холодное фазы ${p}">${temperatureInlineUnitSelect('data-phase-unit="coldTemperature"',tColdUnit,temperatureUnits,`Единица T холодной фазы ${p}`)}</div>`)}
   ${field('K (константа материала)',`<div class="temperature-inline-unit"><input data-phase-field="materialConstantCelsius" type="text" inputmode="decimal" value="${normEsc(data.materialConstantCelsius||'')}" aria-label="K фазы ${p}"><span class="temperature-static-unit">°C</span></div>`)}
   ${field('R горячей обмотки',`<div class="temperature-inline-unit"><input data-phase-field="hotResistance" type="text" inputmode="decimal" value="${normEsc(data.hotResistance||'')}" aria-label="R горячее фазы ${p}">${temperatureInlineUnitSelect('data-phase-unit="hotResistance"',rHotUnit,resistanceUnits,`Единица R горячей фазы ${p}`)}</div>`)}
  </div><details class="temperature-advanced"><summary>Дополнительно для фазы ${p}</summary><div class="fields">
   ${field('Идентификатор',`<input data-phase-field="windingId" value="${normEsc(data.windingId||phase)}" aria-label="Идентификатор фазы ${p}">`)}
   ${field('Материал из справочника',`<select data-phase-field="materialChoice" aria-label="Материал обмотки ${p}">${temperatureMaterialChoices(choice)}</select>`)}
   ${field('Материал / тип (ручной ввод)',`<input data-phase-field="material" value="${normEsc(data.material||'')}" placeholder="Выбор или ручной ввод" aria-label="Материал обмотки ${p} вручную">`)}
   ${field('Основание константы K',`<select data-phase-field="constantMethod" aria-label="Основание константы K для фазы ${p}">${temperatureWindingMethodOptions(data.constantMethod||'')}</select>`)}
   ${field('Источник / методика K',`<input data-phase-field="constantSource" value="${normEsc(data.constantSource||'')}" placeholder="Документ, пункт или причина" aria-label="Источник K фазы ${p}">`)}
   ${field('u(R холодной), Ом',`<input data-phase-field="uColdResistance" type="text" inputmode="decimal" value="${normEsc(data.uColdResistance||'')}" aria-label="u(Rхол) фазы ${p}">`)}
   ${field('u(R горячей), Ом',`<input data-phase-field="uHotResistance" type="text" inputmode="decimal" value="${normEsc(data.uHotResistance||'')}" aria-label="u(Rгор) фазы ${p}">`)}
   ${field('u(T холодной), °C',`<input data-phase-field="uColdTemperature" type="text" inputmode="decimal" value="${normEsc(data.uColdTemperature||'')}" aria-label="u(Tхол) фазы ${p}">`)}
   ${field('u(K), °C',`<input data-phase-field="uMaterialConstant" type="text" inputmode="decimal" value="${normEsc(data.uMaterialConstant||'')}" aria-label="u(K) фазы ${p}">`)}
   ${field('Время измерения',`<input data-phase-field="measuredAt" type="datetime-local" value="${normEsc(data.measuredAt||'')}" aria-label="Время измерения фазы ${p}">`)}
  </div><p class="th">Неопределённости u вводятся в Ом и °C независимо от выбранных единиц R и T.</p></details></section>`;
 }).join('');
 return `<div class="temperature-cards">${cards}</div><details class="temperature-panel"><summary><b>Настройки неопределённости обмотки</b> <span class="temperature-summary-status">необязательно</span></summary><div class="fields"><label><span class="field-label">Метод неопределённости обмотки</span><select id="temperatureWindingUncertaintyMethod"><option value="auto"${EA_TEMP_UI.windingUncertaintyMethod==='auto'?' selected':''}>Автоматический (Монте-Карло для нелинейной формулы)</option><option value="monte-carlo"${EA_TEMP_UI.windingUncertaintyMethod==='monte-carlo'?' selected':''}>Монте-Карло</option><option value="gum"${EA_TEMP_UI.windingUncertaintyMethod==='gum'?' selected':''}>GUM (линеаризация)</option></select></label><label><span class="field-label">Число итераций Монте-Карло</span><input id="temperatureWindingUncertaintyIterations" type="number" min="10000" max="1000000" step="10000" value="${EA_TEMP_UI.windingUncertaintyIterations}"></label><label><span class="field-label">Seed Монте-Карло</span><input id="temperatureWindingUncertaintySeed" type="number" min="0" step="1" value="${EA_TEMP_UI.windingUncertaintySeed}"></label><label><span class="field-label">Коэффициент охвата k</span><input id="temperatureWindingCoverageFactor" type="number" min="0.1" step="0.1" value="${EA_TEMP_UI.windingCoverageFactor}"></label><label><span class="field-label">Вероятность охвата (Монте-Карло)</span><input id="temperatureWindingCoverageProbability" type="number" min="0.5" max="0.999" step="0.01" value="${EA_TEMP_UI.windingCoverageProbability}"></label></div><p class="th">K можно ввести вручную или выбрать типовое значение для меди/алюминия. Типовые значения предварительные; указывайте источник. Неопределённости u вводятся как стандартные значения; метод Монте-Карло воспроизводим по seed, GUM — линейное распространение с ковариациями, если они заданы через API.</p></details>`;
}
function temperatureCoolingTable(){
 const field=(label,control)=>`<label><span class="field-label">${label}</span>${control}</label>`;
 if(!EA_TEMP_UI.coolingPoints.length)return '<p class="th temperature-empty">Точки охлаждения не добавлены. Нажмите «Добавить точку охлаждения».</p>';
 return `<div class="temperature-cards">${EA_TEMP_UI.coolingPoints.map((point,index)=>{
  const n=index+1;
  return `<article class="temperature-subcard" data-temp-cooling="${normEsc(point.id)}"><div class="temperature-subcard-head"><h4>Точка охлаждения ${n}</h4><button type="button" data-cooling-remove="${normEsc(point.id)}" aria-label="Удалить точку охлаждения ${n}">Удалить</button></div><div class="fields">
   ${field('Фаза',`<select data-cooling-field="phase" aria-label="Фаза точки охлаждения ${n}">${EA_TEMP_UI.phaseNames.map(phase=>`<option${(point.phase||'U')===phase?' selected':''}>${normEsc(phase)}</option>`).join('')}</select>`)}
   ${field('Время после отключения, с',`<input data-cooling-field="timeSeconds" type="text" inputmode="decimal" value="${normEsc(point.timeSeconds||'')}" aria-label="Время после отключения ${n}">`)}
   ${field('Температура, °C (необязательно)',`<input data-cooling-field="temperature" type="text" inputmode="decimal" value="${normEsc(point.temperature||'')}" aria-label="Температура точки охлаждения ${n}">`)}
   ${field('Сопротивление, Ом',`<input data-cooling-field="resistance" type="text" inputmode="decimal" value="${normEsc(point.resistance||'')}" aria-label="Сопротивление точки охлаждения ${n}">`)}
  </div><details class="temperature-advanced"><summary>Дополнительно</summary><div class="fields">
   ${field('Временная метка',`<input data-cooling-field="measuredAt" type="datetime-local" value="${normEsc(point.measuredAt||'')}" aria-label="Временная метка ${n}">`)}
   ${field('Комментарий',`<input data-cooling-field="comment" value="${normEsc(point.comment||'')}" aria-label="Комментарий точки охлаждения ${n}">`)}
  </div></details></article>`;
 }).join('')}</div>`;
}
function temperatureCoolingData(includeEmpty=false){
 return [...document.querySelectorAll('#temperatureCoolingTable [data-temp-cooling]')].map(tr=>{const get=field=>tr.querySelector(`[data-cooling-field="${field}"]`);return{id:tr.dataset.tempCooling,phase:get('phase').value,timeSeconds:get('timeSeconds').value,temperature:get('temperature').value,resistance:get('resistance').value,measuredAt:get('measuredAt').value,comment:get('comment').value}}).filter(row=>includeEmpty||String(row.timeSeconds).trim()!==''||String(row.temperature).trim()!==''||String(row.resistance).trim()!=='')}
function temperatureWindingPhaseData(){
 return [...document.querySelectorAll('#temperatureWindingTable [data-temp-phase]')].map(row=>{
  const get=field=>{const el=row.querySelector(`[data-phase-field="${field}"]`);return el?el.value:''};
  const unit=field=>{const el=row.querySelector(`[data-phase-unit="${field}"]`);return el&&el.value?el.value:(field==='coldTemperature'?'°C':'Ом')};
  return {phase:row.dataset.tempPhase,...Object.fromEntries(['windingId','materialChoice','material','coldResistance','coldTemperature','materialConstantCelsius','constantMethod','constantSource','hotResistance','uColdResistance','uHotResistance','uColdTemperature','uMaterialConstant','measuredAt'].map(field=>[field,get(field)])),coldResistanceUnit:unit('coldResistance'),coldTemperatureUnit:unit('coldTemperature'),hotResistanceUnit:unit('hotResistance')};
 });
}
function temperatureCanonicalWindingPhase(row){
 const api=window.EATemperatureResistance;
 if(!api)throw new Error('Модуль температурных расчётов не загружен.');
 return {
  coldResistanceOhm:api.resistanceToOhm(row.coldResistance,row.coldResistanceUnit||'Ом'),
  hotResistanceOhm:api.resistanceToOhm(row.hotResistance,row.hotResistanceUnit||'Ом'),
  coldTemperatureC:api.temperatureToCelsius(row.coldTemperature,row.coldTemperatureUnit||'°C'),
  materialConstantCelsius:Number(row.materialConstantCelsius)
 };
}
function temperatureCanonicalPhaseOrNull(row){
 if(!row||[row.coldResistance,row.coldTemperature,row.materialConstantCelsius,row.hotResistance].some(value=>String(value??'').trim()===''))return null;
 try{return temperatureCanonicalWindingPhase(row)}catch(error){return null}
}
function temperatureUncertaintySummaryHtml(){
 const uncertainty=EA_TEMP_UI.uncertainty||{},covariances=EA_TEMP_UI.covariances||{};
 const filled=Object.entries(uncertainty).some(([key,value])=>key!=='coverageFactor'&&Number(value)>0)||Object.values(covariances).some(value=>Number(value)!==0);
 return filled?'заполнено':'необязательно';
}
function temperatureCoolingSummaryHtml(){
 const count=(EA_TEMP_UI.coolingPoints||[]).length;
 return count?`заполнено: ${count}`:'необязательно';
}
function temperatureRefreshPanelSummaries(){
 const uncertainty=$('#temperatureUncertaintySummary');if(uncertainty)uncertainty.textContent=temperatureUncertaintySummaryHtml();
 const cooling=$('#temperatureCoolingSummary');if(cooling)cooling.textContent=temperatureCoolingSummaryHtml();
}
function temperatureUncertaintyPanel(covariances){
 const uncertaintyFields=[['uResistanceOhm','Стандартная неопределённость сопротивления (Ом)'],['uMeasuredCelsius','Стандартная неопределённость температуры измерения (°C)'],['uReferenceCelsius','Стандартная неопределённость опорной температуры (°C)'],['uCoefficient','Стандартная неопределённость α/TCR (в единице коэффициента)'],['uBeta','Стандартная неопределённость β (1/°C²)'],['uGamma','Стандартная неопределённость γ (1/°C³)']];
 const distributionFields=[['resistance','R'],['measuredTemperature','Tизм'],['referenceTemperature','Tref'],['alpha','α/TCR'],['beta','β'],['gamma','γ']];
 const distribution=key=>EA_TEMP_UI.distributions[key]||'normal';
 const distributions=distributionFields.map(([key,label])=>`<label>Распределение ${label}<select data-temperature-distribution="${key}">${[['normal','Нормальное'],['uniform','Равномерное'],['rectangular','Прямоугольное']].map(([value,title])=>`<option value="${value}"${distribution(key)===value?' selected':''}>${title}</option>`).join('')}</select></label>`).join('');
 return `<details class="temperature-panel"><summary><b>Бюджет неопределённости (необязательно)</b> <span id="temperatureUncertaintySummary" class="temperature-summary-status">${temperatureUncertaintySummaryHtml()}</span></summary><p class="th">Компоненты вводятся как стандартные неопределённости. Автоматический режим применяет аналитическое распространение GUM для линейной модели и Монте-Карло для нелинейных; метод можно переключить вручную. Не вводите одну составляющую дважды.</p><div class="fields"><label>Метод расчёта<select id="temperatureUncertaintyMethod"><option value="auto"${EA_TEMP_UI.uncertaintyMethod==='auto'?' selected':''}>Автоматически по модели</option><option value="gum"${EA_TEMP_UI.uncertaintyMethod==='gum'?' selected':''}>Аналитический GUM</option><option value="monte-carlo"${EA_TEMP_UI.uncertaintyMethod==='monte-carlo'?' selected':''}>Монте-Карло</option></select></label><label>Итерации Монте-Карло (10 000–1 000 000)<input id="temperatureUncertaintyIterations" type="number" min="10000" max="1000000" step="1000" value="${EA_TEMP_UI.uncertaintyIterations}"></label><label>Seed (0…4 294 967 295)<input id="temperatureUncertaintySeed" type="number" min="0" max="4294967295" step="1" value="${EA_TEMP_UI.uncertaintySeed}"></label><label>Вероятность интервала охвата<input id="temperatureCoverageProbability" type="number" min="0.5" max="0.9999" step="0.01" value="${EA_TEMP_UI.coverageProbability}"></label>${uncertaintyFields.map(([key,label])=>`<label>${label}<input type="text" inputmode="decimal" data-temperature-uncertainty="${key}" value="${EA_TEMP_UI.uncertainty?.[key]??0}"></label>`).join('')}<label>Коэффициент охвата k для U<input type="text" inputmode="decimal" data-temperature-uncertainty="coverageFactor" value="${EA_TEMP_UI.uncertainty?.coverageFactor??2}"></label>${distributions}</div><details><summary>Ковариации входов (единицы — произведение единиц входов)</summary><div class="fields">${covariances.map(([key,label])=>`<label>${label}<input type="text" inputmode="decimal" data-temperature-covariance="${key}" value="${EA_TEMP_UI.covariances?.[key]??0}"></label>`).join('')}</div><p class="th">Ковариационная матрица проверяется на симметричность, допустимые парные ковариации и положительную полуопределённость. Для Монте-Карло корреляции строятся из этих ковариаций и стандартных неопределённостей.</p></details><p class="th">Результат включает uc, U=k·uc, относительную неопределённость и 95%-й интервал Монте-Карло. Сходимость проверяется по пакетам и не предполагается только на основании числа итераций.</p></details>`;
}
function temperatureWorkflowPanel(t){
 if(t.id==='resistance_tcr_two_point')return `<section id="temperatureTcrWorkflow" style="border-top:1px solid var(--bd);margin-top:14px;padding-top:12px"><h3>Многоточечный эксперимент и проверка линейности</h3><p class="th">Все исходные точки сохраняются. Исключённые точки не удаляются и требуют причины. Две точки дают только коэффициент без статистической оценки.</p>${temperatureTcrMeta()}<div class="temperature-actions"><button type="button" id="temperatureTcrAdd">Добавить измерение</button><button type="button" class="p" id="temperatureTcrSave">Сохранить эксперимент и протокол</button><button type="button" id="temperatureTcrProtocol">Открыть протокол по ГОСТ</button><button type="button" id="temperatureTcrCsv">Экспорт измерений CSV</button></div><div id="temperatureTcrTable">${temperatureTcrTable()}</div><details class="temperature-panel temperature-paste"><summary><b>Вставка строк из буфера (T;R)</b></summary><div class="fields"><label><span class="field-label">Строки: температура;сопротивление</span><textarea id="temperatureTcrPaste" rows="3" placeholder="20; 100&#10;50; 111,79"></textarea></label></div><p class="th">Разделитель — «;» или табуляция; дробная часть — точка или запятая. Строки добавляются в таблицу измерений.</p><div class="temperature-actions"><button type="button" id="temperatureTcrPasteApply">Добавить строки в таблицу</button></div></details><div id="temperatureTcrResult" aria-live="polite"></div></section>${temperatureCommonProtocolPanel()}${temperatureSavedRecordsPanel(['experiment'])}`;
 if(t.id==='winding_temperature_resistance')return `<section id="temperatureWindingWorkflow" style="border-top:1px solid var(--bd);margin-top:14px;padding-top:12px"><h3>Фазы обмотки и охлаждение после отключения</h3><p class="th">Введите отдельные холодные/горячие сопротивления для каждой фазы и документированную константу K. Не используйте одно среднее значение вместо измерений фаз.</p><div id="temperatureWindingTable">${temperaturePhaseTable()}</div><div class="temperature-actions"><button type="button" class="p" id="temperatureWindingSave">Сохранить испытание и протокол</button><button type="button" id="temperatureWindingProtocol">Открыть протокол по ГОСТ</button><button type="button" id="temperatureWindingCopyU">Скопировать фазу U в V и W</button><button type="button" id="temperatureWindingFillShared">Заполнить K и T холодное из фазы U</button></div><div id="temperatureWindingResult" aria-live="polite"></div><details class="temperature-panel temperature-cooling-panel"><summary><b>Охлаждение (необязательно)</b> <span id="temperatureCoolingSummary" class="temperature-summary-status">${temperatureCoolingSummaryHtml()}</span></summary><h4>Параметры испытания и охлаждения</h4><div class="fields"><label><span class="field-label">Отключение, дата и время</span><input id="temperatureShutdownAt" type="datetime-local" value="${normEsc(EA_TEMP_UI.shutdownAt||'')}"></label><label><span class="field-label">Порог температуры, °C</span><input id="temperatureThreshold" type="text" inputmode="decimal" value="${normEsc(EA_TEMP_UI.threshold||'')}"></label><label><span class="field-label">Температура окружающей среды, °C (необязательно)</span><input id="temperatureCoolingAmbient" type="text" inputmode="decimal" value="${normEsc(EA_TEMP_UI.coolingAmbientCelsius||'')}" placeholder="Необязательно"></label><label><span class="field-label">Модель охлаждения</span><select id="temperatureCoolingModel"><option value="fixed"${EA_TEMP_UI.coolingModel==='fixed'?' selected':''}>Фиксированное холодное сопротивление</option><option value="free-asymptote"${EA_TEMP_UI.coolingModel==='free-asymptote'?' selected':''}>Свободная асимптота R∞ + A·exp(−k·t)</option></select></label><label><span class="field-label">Минимальный порог R²</span><input id="temperatureCoolingMinimumR2" type="number" min="0.9" max="1" step="0.01" value="${normEsc(EA_TEMP_UI.coolingMinimumR2)}"></label></div><details class="temperature-panel"><summary><b>Расширенные настройки охлаждения</b></summary><div class="fields"><label>Максимальное отношение расстояния экстраполяции<input id="temperatureCoolingMaxExtrapolationRatio" type="number" min="0" max="10" step="0.05" value="${normEsc(EA_TEMP_UI.coolingMaxExtrapolationRatio)}"></label></div><p class="th">Порог задаёт допустимое отношение расстояния от первой точки до момента отключения к длительности измеренного участка. Значение по умолчанию — 1; это инженерный критерий проекта, а не универсальный нормативный предел. Оценка u(R₀) учитывает только остатки регрессии: неопределённости прибора, холодного сопротивления, температуры и тепловой модели в неё не входят.</p></details><p class="th">Фиксированная модель требует минимум 4 точки; свободная асимптота — минимум 5 точек на фазу. Автоматическое принятие экстраполяции возможно только при R² не ниже заданного порога (по умолчанию 0,95), не менее 5 точках, физически достоверных параметрах, отсутствии критических остатков, оценённой неопределённости и допустимом расстоянии экстраполяции. Иначе результат показывается с причиной отказа, а принять его можно только вручную.</p><div id="temperatureCoolingTable">${temperatureCoolingTable()}</div><div class="temperature-actions"><button type="button" id="temperatureCoolingAdd">Добавить точку охлаждения</button></div><details class="temperature-panel temperature-paste"><summary><b>Вставка строк из буфера (время;R)</b></summary><div class="fields"><label><span class="field-label">Строки: время;сопротивление[;температура]</span><textarea id="temperatureCoolingPaste" rows="3" placeholder="0; 1,25&#10;30; 1,18; 65"></textarea></label></div><p class="th">Разделитель — «;» или табуляция. Время в секундах, сопротивление в Ом, температура в °C необязательна.</p><div class="temperature-actions"><button type="button" id="temperatureCoolingPasteApply">Добавить строки в таблицу</button></div></details><div id="temperatureCoolingResult" aria-live="polite"></div><h4>Графики временного ряда и фаз</h4><div class="fields"><label><span class="field-label">Параметр графика</span><select id="temperatureChartMetric"><option value="temperature"${EA_TEMP_UI.chartMetric==='temperature'?' selected':''}>Температура</option><option value="resistance"${EA_TEMP_UI.chartMetric==='resistance'?' selected':''}>Сопротивление</option><option value="normalized"${EA_TEMP_UI.chartMetric==='normalized'?' selected':''}>Сопротивление, приведённое к холодной температуре</option></select></label><label><span class="field-label">Начало диапазона, с</span><input id="temperatureChartStart" type="text" inputmode="decimal" value="${normEsc(EA_TEMP_UI.chartStart)}"></label><label><span class="field-label">Конец диапазона, с</span><input id="temperatureChartEnd" type="text" inputmode="decimal" value="${normEsc(EA_TEMP_UI.chartEnd)}"></label></div><div id="temperatureThermalChart" aria-live="polite"></div><div id="temperatureThermalAnalysis" aria-live="polite"></div><div class="temperature-actions"><button type="button" class="p" id="temperatureThermalSave">Сохранить временной ряд</button><button type="button" id="temperatureThermalProtocol">Открыть протокол по ГОСТ</button><button type="button" id="temperatureThermalCsv">Экспорт временного ряда CSV</button><button type="button" id="temperatureThermalSvg">Экспорт графика SVG</button></div></details></section>${temperatureCommonProtocolPanel()}${temperatureSavedRecordsPanel(['winding-test','thermal-series'])}`;
 if(t.id==='resistance_temperature_correction'){
  const covariances=[['resistanceMeasuredTemperature','Cov(R,Tизм.), Ом·°C'],['resistanceReferenceTemperature','Cov(R,Tref), Ом·°C'],['resistanceAlpha','Cov(R,α), Ом/°C'],['resistanceBeta','Cov(R,β), Ом/°C²'],['resistanceGamma','Cov(R,γ), Ом/°C³'],['measuredReferenceTemperature','Cov(Tизм.,Tref), °C²'],['measuredTemperatureAlpha','Cov(Tизм.,α), 1'],['measuredTemperatureBeta','Cov(Tизм.,β), 1/°C'],['measuredTemperatureGamma','Cov(Tизм.,γ), 1/°C²'],['referenceTemperatureAlpha','Cov(Tref,α), 1'],['referenceTemperatureBeta','Cov(Tref,β), 1/°C'],['referenceTemperatureGamma','Cov(Tref,γ), 1/°C²'],['alphaBeta','Cov(α,β), 1/°C³'],['alphaGamma','Cov(α,γ), 1/°C⁴'],['betaGamma','Cov(β,γ), 1/°C⁵']];
  return `${temperatureUncertaintyPanel(covariances)}${temperatureCommonProtocolPanel()}<div class="temperature-actions"><button type="button" class="p" id="temperatureCorrectionSave">Сохранить снимок коррекции и протокол</button><button type="button" id="temperatureCorrectionProtocol">Открыть протокол по ГОСТ</button></div>${temperatureSavedRecordsPanel(['correction'])}`;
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
 temperatureRefreshPanelSummaries();
 if(t.id==='resistance_tcr_two_point'){temperatureTcrResultUpdate();return}
 if(t.id==='resistance_temperature_correction'){
  const host=$('#temperatureCorrectionUncertaintyResult');if(host)host.remove();
  if(t.v?.temperatureUncertaintyInvalid){const details=$('#temperatureMaterialsHost');if(details)details.insertAdjacentHTML('beforeend',`<p id="temperatureCorrectionUncertaintyResult" class="row bad">${normEsc('Проверьте диапазоны, seed и параметры неопределённости.')}</p>`);return}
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
 for(const rawPhase of phaseRows){
  if([rawPhase.coldResistance,rawPhase.coldTemperature,rawPhase.materialConstantCelsius,rawPhase.hotResistance].some(value=>String(value??'').trim()===''))continue;
  try{
   const phase=temperatureCanonicalWindingPhase(rawPhase);
   const uncertaintyInputs=[rawPhase.uColdResistance,rawPhase.uHotResistance,rawPhase.uColdTemperature,rawPhase.uMaterialConstant];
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
   const output=window.EATemperatureResistance.windingTemperature({coldResistance:phase.coldResistanceOhm,hotResistance:phase.hotResistanceOhm,resistanceUnit:'Ом',coldTemperature:phase.coldTemperatureC,temperatureUnit:'°C',materialConstantCelsius:phase.materialConstantCelsius,uncertainty});
   results.push({...rawPhase,...output});
  }catch(error){results.push({...rawPhase,error:error.message})}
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
   const rawPhaseInfo=phaseRows.find(row=>row.phase===phase),canonicalPhaseInfo=temperatureCanonicalPhaseOrNull(rawPhaseInfo);
   const phaseInfo=canonicalPhaseInfo?{...rawPhaseInfo,coldResistance:canonicalPhaseInfo.coldResistanceOhm,coldTemperature:canonicalPhaseInfo.coldTemperatureC,materialConstantCelsius:canonicalPhaseInfo.materialConstantCelsius,hotResistance:canonicalPhaseInfo.hotResistanceOhm}:rawPhaseInfo;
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
 if(thermalRows.length)for(const point of thermalRows)if(point.normalizedResistance===null){const rawPhaseInfo=phaseRows.find(row=>row.phase===point.phase),canonicalPhaseInfo=temperatureCanonicalPhaseOrNull(rawPhaseInfo);const phaseInfo=canonicalPhaseInfo?{...rawPhaseInfo,coldResistance:canonicalPhaseInfo.coldResistanceOhm,coldTemperature:canonicalPhaseInfo.coldTemperatureC,materialConstantCelsius:canonicalPhaseInfo.materialConstantCelsius,hotResistance:canonicalPhaseInfo.hotResistanceOhm}:rawPhaseInfo;if(phaseInfo&&Number(phaseInfo.coldResistance)>0){const k=Number(phaseInfo.materialConstantCelsius),t0=Number(phaseInfo.coldTemperature),t=Number.isFinite(point.temperature)?point.temperature:t0,factor=1+(t-t0)/(k+t0);if(Number.isFinite(factor)&&factor>0&&Number.isFinite(point.resistance))point.normalizedResistance=point.resistance/factor}}
 for(const id of EA_TEMP_UI.chartRecordIds){
  try{
   const record=window.EATemperatureData.get(id);if(!record)continue;
   const name=record.data.name||record.data.protocol?.object||record.id;
   const oldPoints=record.data.plotPoints||record.data.coolingPoints||[];
   const oldPhases=record.data.phaseData||[];
   for(const point of oldPoints){
    const phase=point.phase||'U',oldPhaseInfo=oldPhases.find(item=>item.phase===phase),oldCanonical=temperatureCanonicalPhaseOrNull(oldPhaseInfo),phaseInfo=oldCanonical?{...oldPhaseInfo,coldResistance:oldCanonical.coldResistanceOhm,coldTemperature:oldCanonical.coldTemperatureC,materialConstantCelsius:oldCanonical.materialConstantCelsius,hotResistance:oldCanonical.hotResistanceOhm}:oldPhaseInfo;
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
function renderToolField(t,k,l,d,u,op,profileFieldLabels,fieldOptionsFor){
 if(t.id==='resistance_temperature_correction'&&k==='tcrUnit')return '';
 if(profileFieldLabels&&profileFieldLabels[k])l=profileFieldLabels[k];
 if(t.s==='faults'&&k==='code')l=t.v.searchMode==='maker'?'Код ошибки (необязательно, если просматриваете каталог)':'Код ошибки / сообщение';
 if(t.id==='awg'&&k==='inputVal')l=t.v.mode==='rev'?(t.v.basis==='s'?'Введите площадь сечения (мм²)':'Введите диаметр (мм)'):'Размер kcmil';
 if(t.id==='cablebywire'&&k==='U')l=Number(t.v.ph)===3?'Напряжение сети (линейное междуфазное)':'Напряжение сети (фазное L–N)';
 if((t.id==='mcb'||t.id==='loop')&&k==='Icu')l=String(t.v.breakType||'icu')==='icn'?'Отключающая способность Icn, кА (необязательно)':'Отключающая способность Icu, кА (необязательно)';
 if((t.id==='mcb'||t.id==='loop')&&k==='IkMax')l=String(t.v.breakType||'icu')==='icn'?'Максимальный ожидаемый ток КЗ для сравнения с Icn, кА (необязательно)':'Максимальный ожидаемый ток КЗ для сравнения с Icu, кА (необязательно)';
 const us=cur.units||(cur.units={}),sel=(t.id==='rtd'&&['R','Rl'].includes(k))?u:(us[k]||u),fac=unitFactor(u,sel),shown=typeof t.v[k]==='number'?(Number.isFinite(t.v[k])?(t.v[k]-((fac[2]||0)))/(fac[1]||1):''):t.v[k];
 const isColorSwatch=(t.id==='color'&&['a','b','c','m','tol','tcr'].includes(k))||(t.id==='cap_marking'&&['ca','cb','cm','ct','ctc'].includes(k))||(t.id==='indcol'&&['a','b','m','tol'].includes(k));
 let unitHtml=u&&!isColorSwatch&&!(t.id==='rtd'&&['R','Rl'].includes(k))?unitSelect(k,u,sel):'';
 if(t.id==='cable_sizing_full'&&k==='variant'&&window.EAIecInstallationCatalog){l='Конкретный вариант прокладки IEC (каталог)';op=[['','Не выбрано'],...window.EAIecInstallationCatalog.items.map(q=>[String(q.id),`${q.id} — ${q.description} (метод ${q.referenceMethod})`])];if(!op.some(a=>String(a[0])===String(t.v.variant)))t.v.variant=''}
 if(t.id==='cable_sizing_full'&&k==='thirdHarmonicPct'&&window.EANormative&&window.EANormative.state.profile!=='iec'&&Number(t.v[k]||0)!==0)t.v[k]=0;
 if(t.id==='cable_sizing_full'&&k==='normMethod'){const N=window.EANormative,profile=N&&N.state.profile,cat=N&&N.installationChoices(profile);l='Способ прокладки по '+(cat?cat.label:'выбранному нормативу');op=[['','Способ прокладки не выбран'],...((cat&&cat.choices)||[]).map(q=>[q.id,q.label+(q.supported?'':' — см. ближайшие поддерживаемые варианты')])];if(!op.some(a=>String(a[0])===String(t.v[k])))t.v[k]='';}
 if(t.id==='cable_sizing_full'&&k==='install'){l='Способ прокладки по выбранному нормативу';const profile=window.EANormative&&window.EANormative.state.profile;op=[['','Не выбрано'],['air','На воздухе / открытая прокладка'],['tray','Лоток / кабельная лестница'],['pipe','Труба / канал / короб'],['ground','В земле / непосредственное заглубление']];}
 if(t.s==='faults'&&window.EADiagnostics&&(k==='maker'||k==='model')){op=window.EADiagnostics.options(t.id,k,t.v.maker);if(!op.some(a=>String(a[0])===String(t.v[k])))t.v[k]=''}
 if(t.id==='winding_temperature_resistance'&&['material','source'].includes(k)&&Array.isArray(op)&&t.v[k]!==undefined&&!op.some(option=>String(option[0])===String(t.v[k])))op=[...op,[String(t.v[k]),String(t.v[k])]];
 let control;
 if(t.id==='winding_temperature_resistance'&&k==='K'){control=`<input data-k="${k}" type="text" inputmode="decimal" autocomplete="off" value="${normEsc(shown)}" aria-label="${l}" placeholder="Введите число">`}
 else if(isColorSwatch){control=colorDropdownControl(k,op,t.v[k],t.id)}
 else if(typeof d==='boolean'){control=`<select data-k="${k}" aria-label="${l}"><option value="true"${t.v[k]===true?' selected':''}>Да</option><option value="false"${t.v[k]===false?' selected':''}>Нет</option></select>`}
 else if(Array.isArray(op)){control=selH(k,fieldOptionsFor(k)||op,t.v[k])}
 else if(op==='t'){control=`<input data-k="${k}" type="text" autocomplete="off" value="${normEsc(t.v[k])}" aria-label="${l}" placeholder="Введите значение">`}
 else{const placeholder=((t.id==='mcb'||t.id==='cable_protect')&&k==='Iz'||(t.id==='cable_ampacity_correct'&&k==='Iz0'))?'Пусто — по таблице профиля':'Введите число';control=`<input data-k="${k}" type="text" inputmode="decimal" autocomplete="off" value="${normEsc(shown)}" aria-label="${l}" placeholder="${placeholder}">`}
 let inlineUnit=false;
 if(t.id==='resistance_temperature_correction'&&k==='tcr'){
  const unitDef=t.f.find(field=>field[0]==='tcrUnit'),unitOptions=(unitDef&&Array.isArray(unitDef[4])?unitDef[4]:[['ppm/°C','ppm/°C'],['1/°C','1/°C']]),currentUnit=String(t.v.tcrUnit||(unitDef&&unitDef[2])||'ppm/°C');
  unitHtml=`<select class="temperature-inline-select" data-k="tcrUnit" aria-label="Единица TCR">${unitOptions.map(([value,label])=>`<option value="${normEsc(String(value))}"${String(value)===currentUnit?' selected':''}>${normEsc(String(label))}</option>`).join('')}</select>`;
  inlineUnit=true;
 }else if(((t.id==='resistance_temperature_correction'&&k==='R')||(t.id==='winding_temperature_resistance'&&['R1','R2','T1','K'].includes(k)))&&unitHtml){
  inlineUnit=true;
 }
 if(inlineUnit){control=`<div class="temperature-inline-unit">${control}${unitHtml}</div>`;unitHtml=''}
 const isVisible=((['color','cap_marking','indcol'].includes(t.id))?markingFieldVisible(t,k):fieldVisible(t,k));
 const transfer=cur&&cur.id===t.id&&cur.transferHighlight?cur.transferHighlight:null;
 const transferClasses=[];
 if(transfer&&isVisible){
  const moved=Array.isArray(transfer.transferred)&&transfer.transferred.includes(k);
  const needsAttention=Array.isArray(transfer.attention)&&transfer.attention.includes(k);
  if(moved)transferClasses.push('input-transferred');
  if(needsAttention)transferClasses.push('input-attention');
 }
 const labelClass=[unitHtml?'has-unit':'',isColorSwatch?'has-swatches':'',inlineUnit?'temperature-inline-field':'',...transferClasses].filter(Boolean).join(' ');
 return `<label ${t.s==='faults'&&['maker','model'].includes(k)?`data-diagnostic-selector style="${(t.v.searchMode==='maker'||String(t.v.code||'').trim())?'':'display:none'}" `:''}${isVisible?'':' style="display:none"'}class="${labelClass}" title="${(l+(u?', '+u:'')+': '+hp(t,k,l,u)).replace(/"/g,'')}"><span class="field-label">${l}</span>${t.id==='resistance_temperature_correction'&&k==='material'?temperatureTcrMaterialSelector(t):''}${control}${unitHtml}</label>`;
}
function temperatureTcrPresetList(){
 const helpers=window.EATemperatureUIHelpers;if(!helpers)return [];
 const library=window.EATemperatureMaterials;let reference=[];
 if(library){try{reference=library.referenceTcr()}catch(error){reference=[]}}
 return typeof helpers.buildTcrPresets==='function'?helpers.buildTcrPresets(reference):[];
}
function temperatureReferenceTcrTableHtml(){
 const library=window.EATemperatureMaterials;if(!library)return '';
 let items=[];try{items=library.referenceTcr()}catch(error){return ''}
 if(!items.length)return '';
 const rows=items.map(item=>`<tr><td>${normEsc(item.name)}</td><td>${normEsc(item.category||'')}</td><td align="right">${normEsc(String(item.coefficient))}</td></tr>`).join('');
 return `<details class="temperature-panel temperature-tcr-reference"><summary><b>Справочная таблица TCR (${items.length} материалов, предварительно)</b></summary><div class="temperature-table-scroll"><table class="wiki-table"><thead><tr><th align="left">Материал</th><th align="left">Категория</th><th align="right">TCR, ppm/°C</th></tr></thead><tbody>${rows}</tbody></table></div><p class="th">${normEsc(items[0].source)}; опорная температура ${normEsc(String(items[0].coefficientReferenceTemperatureC??20))} °C. Диапазон и соответствие конкретной марке не подтверждены — проверьте паспорт. Pt100/Pt1000 в таблицу не входят: для них отдельный пресет задаёт α₀ при 0 °C.</p></details>`;
}
function temperatureTcrPresetRow(){
 const presets=temperatureTcrPresetList();
 if(!presets.length)return '';
 return `<div class="temperature-preset-row" role="group" aria-label="Быстрые пресеты TCR"><span class="temperature-preset-title">Быстрый выбор TCR:</span>${presets.map(preset=>`<button type="button" class="temperature-preset" data-tcr-preset="${normEsc(preset.id)}" title="${normEsc(preset.source)}">${normEsc(preset.label)}</button>`).join('')}<span class="temperature-preset-note">предварительно · проверьте паспорт</span></div>`;
}
function temperatureWindingPresetButtons(phase=''){
 const presets=(window.EATemperatureUIHelpers&&window.EATemperatureUIHelpers.WINDING_PRESETS)||[];
 return presets.map(preset=>`<button type="button" class="temperature-preset" data-winding-preset="${normEsc(preset.id)}"${phase?` data-winding-phase="${normEsc(phase)}"`:''} title="${normEsc(preset.source)}">${normEsc(preset.label)}</button>`).join('');
}
function temperatureCorrectionSecondaryPanel(t,htmlFor){
 const keys=['material','source','sourceStatus','point'];
 const items=keys.map(k=>{const field=t.f.find(item=>item[0]===k);return field?htmlFor(field):''}).join('');
 if(!items)return '';
 return `<details class="temperature-panel temperature-secondary"><summary><b>Материал и источник TCR</b><span class="temperature-summary-status">обязательно для расчёта</span></summary><p class="th">Материал, источник, статус и точка измерения нужны для провенанса. Пресет — только черновик: подтвердите коэффициент по паспорту или нормативу.</p><div class="fields">${items}</div>${temperatureReferenceTcrTableHtml()}</details>`;
}
function temperatureWindingSecondaryPanel(t,htmlFor){
 const keys=['material','source'];
 const items=keys.map(k=>{const field=t.f.find(item=>item[0]===k);return field?htmlFor(field):''}).join('');
 if(!items)return '';
 return `<details class="temperature-panel temperature-secondary"><summary><b>Материал и основание K</b><span class="temperature-summary-status">провенанс константы</span></summary><div class="fields">${items}</div></details>`;
}
function temperatureDraftNoticeHtml(t){
 if(EA_TEMP_UI.draftRestored!==t.id)return '';
 return `<div class="row temperature-draft-notice" id="temperatureDraftNotice" role="status"><span>Восстановлены последние введённые материал, TCR/K, источник, статус и единицы (черновик на этом устройстве).</span><button type="button" id="temperatureDraftReset">Сбросить</button></div>`;
}
const TEMPERATURE_DRAFT_FIELDS={
 resistance_temperature_correction:['material','tcr','tcrUnit','source','sourceStatus','temperatureTcrMaterialId','temperatureMaterialModel','temperatureMaterialRange'],
 resistance_tcr_two_point:['material','source','experimentMaterialChoice','experimentMethod'],
 winding_temperature_resistance:['material','K','source','windingMaterialChoice','windingMethod','windingConstantPreset']
};
function temperatureRestoreDraft(tool,pre){
 EA_TEMP_UI.draftRestored='';
 if(!tool||!TEMPERATURE_DRAFT_FIELDS[tool.id])return;
 if(pre&&Object.keys(pre).length)return;
 const helpers=window.EATemperatureUIHelpers;if(!helpers)return;
 const draft=helpers.loadDraft(tool.id);if(!draft||typeof draft!=='object')return;
 let applied=false;
 const fields=draft.fields&&typeof draft.fields==='object'?draft.fields:{};
 for(const key of TEMPERATURE_DRAFT_FIELDS[tool.id]){
  if(!Object.prototype.hasOwnProperty.call(fields,key)||fields[key]===undefined)continue;
  if((key==='temperatureMaterialModel'||key==='temperatureMaterialRange')&&fields[key]===null)continue;
  tool.v[key]=fields[key];applied=true;
 }
 if(draft.units&&typeof draft.units==='object'&&!Array.isArray(draft.units)){
  tool.units={...(tool.units||{})};
  for(const [key,value] of Object.entries(draft.units))if(typeof value==='string')tool.units[key]=value;
  if(Object.keys(draft.units).length)applied=true;
 }
 if(tool.id==='winding_temperature_resistance'&&draft.phaseUnits&&typeof draft.phaseUnits==='object'){
  const phases={...(EA_TEMP_UI.phaseData||{})};
  for(const phase of EA_TEMP_UI.phaseNames){
   const units=draft.phaseUnits[phase];if(!units||typeof units!=='object')continue;
   phases[phase]={...(phases[phase]||{phase}),phase,coldResistanceUnit:String(units.coldResistanceUnit||'Ом'),coldTemperatureUnit:String(units.coldTemperatureUnit||'°C'),hotResistanceUnit:String(units.hotResistanceUnit||'Ом')};
   applied=true;
  }
  EA_TEMP_UI.phaseData=phases;
 }
 if(tool.id==='resistance_tcr_two_point'&&draft.tableUnits&&typeof draft.tableUnits==='object'){
  EA_TEMP_UI.tcrUnits={temperatureUnit:String(draft.tableUnits.temperatureUnit||'°C'),resistanceUnit:String(draft.tableUnits.resistanceUnit||'Ом')};
  EA_TEMP_UI.tcrPoints=(EA_TEMP_UI.tcrPoints||[]).map(point=>({...point,temperatureUnit:point.temperatureUnit||EA_TEMP_UI.tcrUnits.temperatureUnit,resistanceUnit:point.resistanceUnit||EA_TEMP_UI.tcrUnits.resistanceUnit}));
  applied=true;
 }
 if(applied)EA_TEMP_UI.draftRestored=tool.id;else EA_TEMP_UI.draftRestored='';
}
function temperaturePersistDraft(tool=cur){
 if(!tool||!TEMPERATURE_DRAFT_FIELDS[tool.id])return false;
 const helpers=window.EATemperatureUIHelpers;if(!helpers)return false;
 const fields={};
 for(const key of TEMPERATURE_DRAFT_FIELDS[tool.id]){
  if(Object.prototype.hasOwnProperty.call(tool.v||{},key))fields[key]=tool.v[key];
 }
 const draft={fields};
 if(tool.units&&Object.keys(tool.units).length)draft.units={...tool.units};
 if(tool.id==='winding_temperature_resistance'){
  const phaseUnits={};
  for(const row of temperatureWindingPhaseData())phaseUnits[row.phase]={coldResistanceUnit:row.coldResistanceUnit,coldTemperatureUnit:row.coldTemperatureUnit,hotResistanceUnit:row.hotResistanceUnit};
  if(Object.keys(phaseUnits).length)draft.phaseUnits=phaseUnits;
 }
 if(tool.id==='resistance_tcr_two_point'){
  const points=temperatureTcrPointData(true),first=points.find(point=>point.temperatureUnit||point.resistanceUnit)||points[0];
  const tableUnits={temperatureUnit:first&&first.temperatureUnit?first.temperatureUnit:(EA_TEMP_UI.tcrUnits?.temperatureUnit||'°C'),resistanceUnit:first&&first.resistanceUnit?first.resistanceUnit:(EA_TEMP_UI.tcrUnits?.resistanceUnit||'Ом')};
  draft.tableUnits=tableUnits;EA_TEMP_UI.tcrUnits=tableUnits;
 }
 return helpers.saveDraft(tool.id,draft);
}
function temperatureRememberedTarget(tool,target){
 if(!tool||!target||!target.matches)return false;
 if(target.matches('[data-unit-k]'))return true;
 if(tool.id==='resistance_temperature_correction')return target.matches('#panel [data-k="material"],#panel [data-k="tcr"],#panel [data-k="tcrUnit"],#panel [data-k="source"],#panel [data-k="sourceStatus"]')||target.id==='temperatureTcrMaterialSelect';
 if(tool.id==='winding_temperature_resistance')return target.matches('#panel [data-k="material"],#panel [data-k="K"],#panel [data-k="source"],#temperatureWindingMaterialChoice,#temperatureWindingMethod,[data-phase-field],[data-phase-unit]');
 if(tool.id==='resistance_tcr_two_point')return target.matches('#panel [data-k="material"],#panel [data-k="source"],#temperatureExperimentMaterialSelect,#temperatureExperimentMethod,[data-temp-field="temperatureUnit"],[data-temp-field="resistanceUnit"]');
 return false;
}
function temperatureResetWindingPhaseUnits(){
 const rows=temperatureWindingPhaseData(),next=Object.fromEntries(rows.map(row=>{
  const copy={...row,coldResistanceUnit:'Ом',coldTemperatureUnit:'°C',hotResistanceUnit:'Ом'};
  try{if(String(row.coldResistance).trim()!=='')copy.coldResistance=String(window.EATemperatureResistance.resistanceToOhm(row.coldResistance,row.coldResistanceUnit||'Ом'))}catch(error){}
  try{if(String(row.hotResistance).trim()!=='')copy.hotResistance=String(window.EATemperatureResistance.resistanceToOhm(row.hotResistance,row.hotResistanceUnit||'Ом'))}catch(error){}
  try{if(String(row.coldTemperature).trim()!=='')copy.coldTemperature=String(window.EATemperatureResistance.temperatureToCelsius(row.coldTemperature,row.coldTemperatureUnit||'°C'))}catch(error){}
  return [row.phase,copy];
 }));
 EA_TEMP_UI.phaseData=next;
}
function temperatureResetTcrTableUnits(){
 const rows=temperatureTcrPointData(true);
 EA_TEMP_UI.tcrPoints=rows.map(row=>{
  const copy={...row,temperatureUnit:'°C',resistanceUnit:'Ом'};
  try{if(String(row.temperature).trim()!=='')copy.temperature=String(window.EATemperatureResistance.temperatureToCelsius(row.temperature,row.temperatureUnit||'°C'))}catch(error){}
  try{if(String(row.resistance).trim()!=='')copy.resistance=String(window.EATemperatureResistance.resistanceToOhm(row.resistance,row.resistanceUnit||'Ом'))}catch(error){}
  return copy;
 });
}
function temperatureResetDraft(){
 if(!cur)return;
 const helpers=window.EATemperatureUIHelpers;
 if(helpers)helpers.clearDraft(cur.id);
 const defaults=vals(cur);
 if(cur.id==='resistance_temperature_correction'){
  for(const key of TEMPERATURE_DRAFT_FIELDS[cur.id]){
   if(key==='temperatureTcrMaterialId'){cur.v[key]='';continue}
   if(key==='temperatureMaterialModel'||key==='temperatureMaterialRange'){delete cur.v[key];continue}
   cur.v[key]=defaults[key];
  }
  cur.units={};
 }else if(cur.id==='winding_temperature_resistance'){
  for(const key of ['material','K','source']){cur.v[key]=defaults[key]}
  cur.v.windingMaterialChoice='';cur.v.windingMethod='';delete cur.v.windingConstantPreset;
  cur.units={};temperatureResetWindingPhaseUnits();
 }else if(cur.id==='resistance_tcr_two_point'){
  for(const key of ['material','source']){cur.v[key]=defaults[key]}
  cur.v.experimentMaterialChoice='';cur.v.experimentMethod='';
  cur.units={};EA_TEMP_UI.tcrUnits={};temperatureResetTcrTableUnits();
 }
 EA_TEMP_UI.draftRestored='';
 render();
 temperatureWorkflowNotice('Черновик последних введённых данных сброшен.');
}
function temperatureApplyTcrPreset(id){
 if(!cur||cur.id!=='resistance_temperature_correction')return;
 const preset=temperatureTcrPresetList().find(item=>item.id===id);
 if(!preset)throw new Error('Пресет TCR не найден.');
 const values={material:preset.material,tcr:preset.tcr,tcrUnit:preset.tcrUnit,source:preset.source,sourceStatus:preset.sourceStatus};
 for(const [key,value] of Object.entries(values)){
  cur.v[key]=value;
  const field=$(`#panel [data-k="${key}"]`);
  if(field)field.value=String(value);
 }
 cur.v.temperatureTcrMaterialId='manual';
 delete cur.v.temperatureMaterialModel;delete cur.v.temperatureMaterialRange;
 const select=$('#temperatureTcrMaterialSelect');if(select)select.value='manual';
 calc();temperaturePersistDraft(cur);
}
function temperatureApplyWindingPreset(button){
 if(!cur||cur.id!=='winding_temperature_resistance')return;
 const helpers=window.EATemperatureUIHelpers,preset=helpers&&helpers.WINDING_PRESETS.find(item=>item.id===button.dataset.windingPreset);
 if(!preset)throw new Error('Пресет материала обмотки не найден.');
 const phase=button.dataset.windingPhase;
 if(phase){
  const row=button.closest('[data-temp-phase]')||document.querySelector(`#temperatureWindingTable [data-temp-phase="${phase}"]`);
  if(!row)return;
  temperatureApplyWindingMaterialChoice(row,preset.choice);
  EA_TEMP_UI.phaseData=Object.fromEntries(temperatureWindingPhaseData().map(item=>[item.phase,item]));
  temperatureWorkflowUpdate(cur);temperaturePersistDraft(cur);
 }else{
  temperatureApplyWindingCoreMaterial(preset.choice);
  calc();temperaturePersistDraft(cur);
 }
}
function temperatureCopyWindingPhase(keys=null){
 if(!cur||cur.id!=='winding_temperature_resistance')return;
 const rows=temperatureWindingPhaseData(),source=rows.find(row=>row.phase==='U');
 if(!source)throw new Error('Фаза U не найдена.');
 const data=Object.fromEntries(rows.map(row=>[row.phase,{...row}]));
 const copied=keys||Object.keys(source).filter(key=>!['phase','windingId'].includes(key));
 for(const target of ['V','W']){
  const current=data[target]||{phase:target,windingId:target};
  for(const key of copied)current[key]=source[key];
  data[target]=current;
 }
 EA_TEMP_UI.phaseData=data;
 const table=$('#temperatureWindingTable');if(table)table.innerHTML=temperaturePhaseTable();
 temperatureWorkflowUpdate(cur);temperaturePersistDraft(cur);
 temperatureWorkflowNotice(keys?'K, T холодное и материал фазы U перенесены на V и W. Проверьте сопротивления и температуры фаз.':'Фаза U скопирована в V и W. Проверьте сопротивления, времена и материал фаз.');
}
function temperatureApplyTcrPaste(){
 if(!cur||cur.id!=='resistance_tcr_two_point')return;
 const helpers=window.EATemperatureUIHelpers;if(!helpers)throw new Error('Модуль вставки строк не загружен.');
 const values=helpers.parseTcrRows($('#temperatureTcrPaste')?.value||'');
 const rows=temperatureTcrPointData(true),next=rows.map(row=>({...row}));
 const units={temperatureUnit:EA_TEMP_UI.tcrUnits?.temperatureUnit||'°C',resistanceUnit:EA_TEMP_UI.tcrUnits?.resistanceUnit||'Ом'};
 let cursor=0;
 for(let index=0;index<next.length&&cursor<values.length;index++){
  const row=next[index];
  if(String(row.temperature).trim()===''&&String(row.resistance).trim()===''){
   next[index]={...row,...values[cursor],temperatureUnit:row.temperatureUnit||units.temperatureUnit,resistanceUnit:row.resistanceUnit||units.resistanceUnit};cursor++;
  }
 }
 while(cursor<values.length){
  next.push({id:`p-${Date.now()}-${cursor}`,...values[cursor],temperatureUnit:units.temperatureUnit,resistanceUnit:units.resistanceUnit,measuredAt:'',comment:'',sampleState:'',excluded:false,exclusionReason:''});cursor++;
 }
 EA_TEMP_UI.tcrPoints=next;
 const table=$('#temperatureTcrTable');if(table)table.innerHTML=temperatureTcrTable();
 const paste=$('#temperatureTcrPaste');if(paste)paste.value='';
 temperatureWorkflowUpdate(cur);
}
function temperatureApplyCoolingPaste(){
 if(!cur||cur.id!=='winding_temperature_resistance')return;
 const helpers=window.EATemperatureUIHelpers;if(!helpers)throw new Error('Модуль вставки строк не загружен.');
 const values=helpers.parseCoolingRows($('#temperatureCoolingPaste')?.value||'');
 const rows=temperatureCoolingData(true),next=rows.map(row=>({...row}));
 let cursor=0;
 for(let index=0;index<next.length&&cursor<values.length;index++){
  const row=next[index];
  if(String(row.timeSeconds).trim()===''&&String(row.resistance).trim()===''&&String(row.temperature).trim()===''){
   next[index]={...row,...values[cursor],phase:row.phase||'U'};cursor++;
  }
 }
 while(cursor<values.length){next.push({id:`c-${Date.now()}-${cursor}`,phase:'U',...values[cursor],measuredAt:'',comment:''});cursor++}
 EA_TEMP_UI.coolingPoints=next;
 const table=$('#temperatureCoolingTable');if(table)table.innerHTML=temperatureCoolingTable();
 const paste=$('#temperatureCoolingPaste');if(paste)paste.value='';
 temperatureWorkflowUpdate(cur);
}
function advancedFieldsChanged(t){
 if(!t)return false;
 const api=window.EAAdvancedFields||window.EAFieldApplicability;
 const fn=api&&(api.changed||api.advancedFieldsChanged);
 return !!(typeof fn==='function'&&fn(t,t.v||{}));
}
function advToggleTitle(changed){
 return changed?'В расширенных полях есть значения, отличные от исходных':'Показать второстепенные и справочные поля';
}
function advToggleHtml(t){
 const changed=advancedFieldsChanged(t);
 return `<button type="button" class="adv-toggle${changed?' has-changes':''}" id="advToggle" aria-expanded="${t.advOpen?'true':'false'}" title="${advToggleTitle(changed)}">${t.advOpen?'Скрыть дополнительные поля':'Расширенные поля'}${!t.advOpen&&changed?' · изменены':''}</button>`;
}
function syncAdvToggle(t){
 const b=$('#advToggle');
 if(!b||!t||!Array.isArray(t.adv)||!t.adv.length)return;
 const changed=advancedFieldsChanged(t);
 b.classList.toggle('has-changes',changed);
 b.textContent=(t.advOpen?'Скрыть дополнительные поля':'Расширенные поля')+(!t.advOpen&&changed?' · изменены':'');
 b.title=advToggleTitle(changed);
}
function estimateAppliesToTool(t){
 return !!(t&&t.s!=='faults'&&(t.estimate||(window.EAEstimate&&typeof window.EAEstimate.isTableTool==='function'&&window.EAEstimate.isTableTool(t.id))));
}
function estimateModeActive(t){
 return !!(t&&t.s!=='faults'&&estimateModeEnabled());
}
function toolAvailableInCurrentProfile(tOrId){
 const E=window.EAEstimate;
 return !E||typeof E.isAvailable!=='function'||E.isAvailable(tOrId);
}
function advFieldsAvailable(t){
 if(!t)return false;
 const keys=(Array.isArray(t.adv)?t.adv:[]).concat(estimateModeActive(t)&&Array.isArray(t.estimateAdvanced)?t.estimateAdvanced:[]);
 if(!keys.length)return false;
 const previous=t.advOpen;t.advOpen=true;
 try{return keys.some(key=>fieldVisible(t,key));}finally{t.advOpen=previous;}
}
function estimateUnavailableHtml(t){
 if(t&&t.estimateRefusal){
  const reason=String(t.estimateRefusal);
  return `<div class="estimate-unavailable" role="note"><b>Расчёт недоступен в оценочном профиле.</b> ${normEsc(reason.charAt(0).toUpperCase()+reason.slice(1))}. Переключитесь на IEC или ПУЭ/ГОСТ в «Настройках расчётов».</div>`;
 }
 return '<div class="estimate-unavailable" role="note"><b>Оценочный профиль для этого расчёта пока не реализован.</b> Поля ввода скрыты, чтобы не использовать нормативные таблицы. Выберите профиль IEC или ПУЭ/ГОСТ либо один из поддерживаемых оценочных расчётов: «Быстрый расчёт», «Кабель по автомату», «Кабель по падению напряжения».</div>';
}
function render(){const t=cur,P=$('#panel'),H=(window.HELP||{})[t.id]||{};EA_TEMP_UI.deferTcrMaterialSelector=true;
 if(t&&t.v){if(estimateAppliesToTool(t)&&estimateModeEnabled())t.v.calcMode='estimate';else delete t.v.calcMode;}
 const estimateBlocked=!!(t&&estimateModeEnabled()&&!t.estimate&&window.EAEstimate&&typeof window.EAEstimate.isTableTool==='function'&&window.EAEstimate.isTableTool(t.id));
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
  const allowedFields=t.f.filter(([k])=>(['color','cap_marking','indcol'].includes(t.id))?markingFieldVisible(t,k):t.id==='kty84'?true:t.id==='ntc'?(t.v.m==='tr'?['m','R0','T0','B','T'].includes(k):['m','R0','T0','B','R'].includes(k)):t.id==='awg'?(t.v.mode==='rev'?['mode','series','inputVal','basis'].includes(k):['mode','series',t.v.series==='kcmil'?'inputVal':'n'].includes(k)):t.id==='vfdreactor'?(['U','I','f','drop','type'].includes(k)||(t.v.type!=='line'&&['pwm','cable','motorU','motorI','motorP','motorF','insul'].includes(k))):t.id==='motor_nec_430'?motorFieldVisible(t,k):t.id==='motor_current_power'?(t.v.mode==='current'?['mode','ph','I','U','cos','eta'].includes(k):['mode','ph','P','U','cos','eta'].includes(k)):t.id==='cable_sizing_full'?(!['install','method','variant'].includes(k)&&(k!=='currentType'||t.v.ph!=='3')&&(k!=='xkm'||t.v.currentType!=='dc')&&(!(k==='groupLayout')||!window.EANormative||window.EANormative.state.profile==='iec')&&((k!=='groupSpacing'&&!['trayCount','cablesPerTray','trayType'].includes(k))||!window.EANormative||(k==='groupSpacing'?window.EANormative.state.profile==='iec':k==='trayCount'?window.EANormative.state.profile==='iec':k==='trayType'?window.EANormative.state.profile==='iec':window.EANormative.state.profile==='iec'))&&(k!=='cableArrangement'||!window.EANormative||window.EANormative.state.profile==='iec')&&(k!=='thirdHarmonicPct'||!window.EANormative||window.EANormative.state.profile==='iec')&&(!['pueSoilRho','groundSpacing','pueMinUse'].includes(k)||!window.EANormative||window.EANormative.state.profile==='pue')):true).sort((a,b)=>{if(t.s!=='faults')return 0;const order=t.v.searchMode==='maker'?['searchMode','maker','model','code','symptom']:['searchMode','code','maker','model','symptom'];return order.indexOf(a[0])-order.indexOf(b[0])});
 const fieldHtmlFor=field=>renderToolField(t,field[0],field[1],field[2],field[3],field[4],profileFieldLabels,fieldOptionsFor);
 let mainFieldsHtml='',secondaryHtml='';
 if(t.id==='resistance_temperature_correction'){
  mainFieldsHtml=['mode','R','T','Tref','tcr'].map(k=>{const field=t.f.find(item=>item[0]===k);if(!field)return '';return (k==='tcr'?temperatureTcrPresetRow():'')+fieldHtmlFor(field)}).join('');
  secondaryHtml=temperatureCorrectionSecondaryPanel(t,fieldHtmlFor);
 }else if(t.id==='winding_temperature_resistance'){
  mainFieldsHtml=['R1','R2','T1','K'].map(k=>{const field=t.f.find(item=>item[0]===k);if(!field)return '';return (k==='K'?`<div class="temperature-preset-row" role="group" aria-label="Быстрые пресеты K"><span class="temperature-preset-title">Быстрый выбор K:</span>${temperatureWindingPresetButtons()}</div>`:'')+fieldHtmlFor(field)}).join('');
  secondaryHtml=temperatureWindingSecondaryPanel(t,fieldHtmlFor);
 }else{
  mainFieldsHtml=allowedFields.map(fieldHtmlFor).join('');
 }
 P.innerHTML=`<div class="tool-head"><button class="back" id="bk">←</button><h2 style="margin:0;font-size:18px;flex:1 1 150px;min-width:0;overflow-wrap:anywhere">${t.n}</h2><div class="tool-actions"><button type="button" class="wiki-help wiki-tool-help" data-wiki-tool="${t.id}" aria-label="Подробная справка по ${t.n}" title="Подробная справка по расчёту">?</button>${toolRefButton(t)}<button id="rp" title="Сообщить об ошибке в расчёте">⚑</button>${typeof t.chart==='function'||typeof t.visual==='function'?'<label style="display:inline-flex;align-items:center;gap:4px;font-size:12px;white-space:nowrap" title="Добавить график и схему в запись журнала и в протокол"><input type="checkbox" id="chartInJournal">график/схема в протокол</label>':''}<button id="jr">В журнал</button><button id="fv">${favs.includes(t.id)?'★':'☆'}</button></div></div>${menuHiddenNotice(t)}${toolTagsBlock(t)}${toolTransferNotice(t)}${returnSyncNotice(t)}${cableSelectionNotice(t)}${toolTemplateNotice(t)}${estimateBlocked?estimateUnavailableHtml(t):`<div class="fields">${mainFieldsHtml}</div>${secondaryHtml}`}${temperatureDraftNoticeHtml(t)}<div id="phaseTransitionHost">${phaseTransitionHtml(t,t.v||{})}</div>${!estimateBlocked&&advFieldsAvailable(t)?advToggleHtml(t):''}${t.s==='faults'?`<div class="diagnostic-actions" style="display:flex;gap:8px;flex-wrap:wrap;margin:10px 0 14px"><button type="button" id="diagSearch">${t.v.searchMode==='maker'?'Найти по выбранному оборудованию':'Найти ошибку'}</button><button type="button" id="diagAll" ${t.v.maker&&t.v.model?'':'disabled'}>Все ошибки выбранной модели</button>${t.v.catalog==='all'?'<button type="button" id="diagBack">Вернуться к поиску</button>':''}</div>`:''}<div id="inputGuidance"></div>${!estimateModeActive(t)&&normStatusFor(t)?(()=>{const ns=normStatusFor(t);return `<div class="norm-context norm-context-compact"><span><b>Нормы:</b> ${normEsc(ns.profile.label)}</span><button type="button" id="normInline" title="Настройки нормативных профилей и источников">Изменить нормы</button></div>`})():''}<div class="res" id="res"></div><div id="temperatureMaterialsHost">${temperatureMaterialsPanel(t)}${temperatureMaterialTransferPanel(t)}</div>${window.EAResistivityReference?window.EAResistivityReference.panel(t):''}<details class="help"><summary>Справка: что означает каждое поле</summary><ul>${t.f.map(([k,l,d,u])=>`<li><b>${l}</b>${u?' ('+u+')':''}: ${hp(t,k,l,u)}</li>`).join('')}${H._r?`<li><b>Результат</b>: ${H._r}</li>`:''}</ul></details><div class="th">${t.thInNormative?'':t.th+'<br>'}Результат ориентировочный и требует проверки специалистом.</div>`;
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
 const host=$('#temperatureMaterialsHost');if(host){host.insertAdjacentHTML('afterend',temperatureWorkflowPanel(t))}
 normalizeTemperatureFieldLabels(P);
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
function parseNumericField(raw){const text=String(raw??'').trim();if(!text)return null;return N(text)}
function calc(){const t=cur,v={...t.v};
 for(const[k,,d,u,op]of t.f){const e=$('#panel [data-k="'+k+'"]');if(!e)continue;let raw=typeof d==='boolean'?e.value==='true':op==='t'?e.value:(Array.isArray(op)&&typeof op[0][0]==='string'?e.value:parseNumericField(e.value));if(typeof d!=='boolean'&&!Array.isArray(op)&&typeof raw==='number'&&u&&!(t.id==='rtd'&&['R','Rl'].includes(k))){const sel=(t.units||{})[k]||u,fac=unitFactor(u,sel);raw=raw*(fac[1]||1)+(fac[2]||0)}v[k]=raw}
 if(t.id==='resistance_temperature_correction'){
  const uncertainty={};for(const input of document.querySelectorAll('[data-temperature-uncertainty]')){const value=Number(input.value),key=input.dataset.temperatureUncertainty;if(!Number.isFinite(value)||value<0||(key==='coverageFactor'&&value<=0)){uncertainty.invalid=true;break}uncertainty[key]=value}
  const iterations=Number($('#temperatureUncertaintyIterations')?.value??100000),seed=Number($('#temperatureUncertaintySeed')?.value??1),coverageProbability=Number($('#temperatureCoverageProbability')?.value??.95);
  if(!Number.isInteger(iterations)||iterations<10000||iterations>1000000||!Number.isInteger(seed)||seed<0||seed>0xffffffff||!Number.isFinite(coverageProbability)||coverageProbability<=0||coverageProbability>=1)uncertainty.invalid=true;
  const method=$('#temperatureUncertaintyMethod')?.value||'auto',distributions={};
  for(const select of document.querySelectorAll('[data-temperature-distribution]'))distributions[select.dataset.temperatureDistribution]={type:select.value};
  const covariances={};for(const input of document.querySelectorAll('[data-temperature-covariance]')){const value=Number(input.value),key=input.dataset.temperatureCovariance;if(!Number.isFinite(value)){uncertainty.invalid=true;break}EA_TEMP_UI.covariances[key]=value;if(value!==0)covariances[key]=value}
  if(uncertainty.invalid)v.temperatureUncertaintyInvalid=true;
  else{delete v.temperatureUncertaintyInvalid;EA_TEMP_UI.uncertainty=uncertainty;EA_TEMP_UI.uncertaintyMethod=method;EA_TEMP_UI.uncertaintyIterations=iterations;EA_TEMP_UI.uncertaintySeed=seed;EA_TEMP_UI.coverageProbability=coverageProbability;EA_TEMP_UI.distributions=Object.fromEntries(Object.entries(distributions).map(([key,value])=>[key,value.type]));if(Object.keys(uncertainty).some(key=>key!=='coverageFactor'&&uncertainty[key]>0)||Object.keys(covariances).length)v.uncertainty={method,iterations,seed,coverageProbability,distributions,uResistanceOhm:uncertainty.uResistanceOhm||0,uMeasuredCelsius:uncertainty.uMeasuredCelsius||0,uReferenceCelsius:uncertainty.uReferenceCelsius||0,uAlphaPerCelsius:window.EATemperatureResistance.coefficientPerCelsius(uncertainty.uCoefficient||0,v.temperatureMaterialModel?.coefficientUnit||v.tcrUnit),uBeta:uncertainty.uBeta||0,uGamma:uncertainty.uGamma||0,covariances,coverageFactor:uncertainty.coverageFactor||2};else delete v.uncertainty}
 }
 if(t.advOpen)v.advOpen=true;else delete v.advOpen;
 if(estimateAppliesToTool(t)&&estimateModeEnabled())v.calcMode='estimate';else delete v.calcMode;
 t.v=v;if(t.s==='faults'&&!v.catalogDismissed&&v.searchMode==='maker'&&!String(v.code||'').trim()&&!String(v.symptom||'').trim()&&v.maker&&v.model){v.catalog='all';t.v.catalog='all'}let r;try{
  if(t.id==='resistance_temperature_correction'&&v.temperatureUncertaintyInvalid){t.v.temperatureUncertaintyResult=null;r=[['Некорректная неопределённость','Компоненты неопределённости, seed, число итераций и вероятность охвата должны быть допустимы. Расчёт остановлен.','','bad']]}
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
  if(!Array.isArray(r))throw new Error('Расчётная функция вернула результат неверного формата');r=r.filter(row=>Array.isArray(row)&&row.length>=2).map(row=>{const q=[row[0]??'Результат',row[1]??'—',row[2]??'',row[3]??''];if(row[4]&&typeof row[4]==='object')q[4]=row[4];return q});const RB0=window.EAResultBlocks;if(RB0&&typeof RB0.dedupeRows==='function')r=RB0.dedupeRows(r);if(!r.length)throw new Error('Расчётная функция не вернула ни одного результата')
 }catch(e){r=[['Ошибка расчёта',String(e&&e.message||'Проверьте исходные данные'),'','bad']]}
 if(cur&&cur.transferNotice&&Array.isArray(cur.transferNotice.limitations)){
  cur.transferNotice.limitations.forEach((text,index)=>{const message=String(text||'').trim();if(!message)return;r.push(['Ограничение исходного расчёта',message,'','warn',{kind:'limitation',code:'transfer.source_limitation_'+(index+1),priority:80,limitationText:message}]);});
 }
 const invalidOutput=r.some(row=>typeof row[1]==='number'&&!Number.isFinite(row[1])||(typeof row[1]==='string'&&/\b(?:NaN|Infinity|-Infinity)\b/.test(row[1])));r=r.map(row=>{const q=[...row];if(typeof q[1]==='number'&&!Number.isFinite(q[1])){q[1]='— (недостаточно данных)';q[3]=q[3]==='bad'?'bad':'warn'}else if(typeof q[1]==='string'&&/\b(?:NaN|Infinity|-Infinity)\b/.test(q[1])){q[1]=q[1].replace(/-?Infinity|NaN/g,'— (недостаточно данных)');q[3]=q[3]==='bad'?'bad':'warn'}return q});
 const normStatus=estimateModeActive(t)?null:normStatusFor(t);
 const materialRange=t.v.temperatureMaterialRange;
 if(materialRange&&materialRange.min!==null&&materialRange.max!==null){
  const temperatures=t.id==='resistance_tcr_two_point'?[v.T1,v.T2]:[v.T,v.Tref];
  if(temperatures.some(value=>Number.isFinite(Number(value))&&(Number(value)<materialRange.min||Number(value)>materialRange.max)))r.push(['Материал вне указанного диапазона','Одна или несколько температур расчёта находятся вне диапазона, указанного для выбранного источника TCR. Экстраполяция не подтверждена.','','warn']);
 }

 // Единый итог расчёта: краткий результат и все существенные оговорки в одном месте.
 const summaryRow=r.find(([l])=>/^(итог|результат|заключение|вывод|проверка соответствия|соответствие)$/i.test(String(l||'').trim()));
 const caveatRows=r.filter(row=>/оговорк|ограничени(?:е|я|й) (?:оценки|расч[её]та|применимости)|не заменяет данные/i.test(String(row[0]||'')) && String(row[1]||'').trim());
 const caveats=[...new Set(caveatRows.map(row=>String(row[1]).trim()))];
 const visibleRows=r.filter(row=>row!==summaryRow&&!caveatRows.includes(row));
 const badRows=r.filter(row=>row[3]==='bad'),warnRows=r.filter(row=>row[3]==='warn');
 const dryValue=row=>{const x=row&&row[1];if(typeof x==='number'&&Number.isFinite(x))return fm(x)+(row[2]?' '+row[2]:'');return String(x??'')};
 const resultApi=window.EAResultBlocks||{},resultMeta=resultApi.resultStatus?resultApi.resultStatus(r,{invalidOutput}):(()=>{const errors=badRows.length,warnings=warnRows.length+(invalidOutput?1:0),status=errors?'bad':warnings?'warn':'ok';return{status,label:status==='bad'?'✕ Не проходит':status==='warn'?'! Есть замечания':'✓ Проходит',errors,warnings,counts:`Ошибок: ${errors} · Замечаний: ${warnings}`}})();
 const limitationRows=resultApi.limitationRows?resultApi.limitationRows(r):warnRows.filter(row=>!(resultApi.isNoteRow&&resultApi.isNoteRow(row)));
 const limitations=[...new Set(limitationRows.map(row=>resultApi.limitationText?resultApi.limitationText(row):String(row&&row[0]||'').trim()).filter(Boolean))];
 let dryTitle='',dryText='',showSummary=false;
 if(summaryRow){dryTitle='Итог расчёта';dryText=dryValue(summaryRow);showSummary=true;}
 else if(badRows.length){dryTitle='Требуется действие';dryText=String(badRows[0][0])+': '+dryValue(badRows[0]);showSummary=true;}
 else if(limitations.length){dryTitle='Расчёт с ограничениями';dryText=limitations.join('; ');showSummary=true;}
 else if(invalidOutput){dryTitle='Не все результаты определены';dryText='Проверьте исходные данные; неопределённые величины не заменяются нулями.';showSummary=true;}
 if(showSummary&&caveats.length){const caveatText=caveats.filter(c=>!dryText.includes(c)).join(' ');if(caveatText)dryText+=(dryText?' ':'')+caveatText;}
 const dryClass=resultMeta.status,sourceMeta=resultApi.resultSource?resultApi.resultSource(t,normStatus):{text:'Инженерный расчёт',tone:'muted',title:''};
 const summaryHtml=showSummary?`<div class="result-summary"><strong>${normEsc(dryTitle)}:</strong> ${normEsc(dryText)}</div>`:'';
 const resultHeaderHtml=`<div class="result-head ${dryClass}" data-result-status="${dryClass}" data-result-errors="${resultMeta.errors}" data-result-warnings="${resultMeta.warnings}"><div class="dry-result ${dryClass}"><div class="result-status-line"><span class="result-status-badge ${dryClass}">${normEsc(resultMeta.label)}</span><span class="result-counts">${normEsc(resultMeta.counts)}</span><span class="result-source-badge ${sourceMeta.tone||''}" title="${normEsc(sourceMeta.title||'')}">${normEsc(sourceMeta.text)}</span></div>${summaryHtml}</div><div class="result-actions"><button type="button" id="resCopy" class="result-copy" aria-label="Скопировать результат расчёта">Скопировать результат</button><button type="button" id="resPin" class="result-copy" aria-label="Закрепить расчёт для сравнения" aria-pressed="false" title="Сохранить текущий расчёт для сравнения">Закрепить</button><button type="button" id="resCompare" class="result-copy" aria-label="Сравнить закреплённые расчёты" hidden>Сравнить</button><label class="result-print-option" id="resPrintTablesWrap" hidden title="Включить числовые таблицы нормативов в печатный лист и PDF"><input type="checkbox" id="resPrintTables" aria-label="Включить числовые таблицы нормативов в PDF"${printTablesCur===cur&&printTablesChoice?' checked':''}> Таблицы в PDF</label><button type="button" id="resPrint" class="result-copy" aria-label="Печать или сохранить результат в PDF">Печать / PDF</button></div></div>`;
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
 const detailRowRe=/^(?:Норматив|Нормативная основа|Основание|Справочная основа|Методика|Метод$|Источник|Статус данных|Область применения|Границ|Условия применения|Ограничени|Оговорка|Пояснение|Заключение|Модель$|Условие$|Нормативный статус|Справочная|Проверка (?:отключения при КЗ|плавления при пуске|пускового провала))/i;
 const renderedRows=visibleRows.map((raw,i)=>{const [l,x,u,w]=raw,meta=raw[4]&&typeof raw[4]==='object'?raw[4]:null,digits=meta&&Number.isInteger(meta.digits)?meta.digits:2,opts=UNIT_GROUPS[u],outs=t.outUnits||(t.outUnits={}),sel=outs[i]||u,fac=unitFactor(u,sel),shown=typeof x==='number'&&opts&&opts.length>1?(x-(fac[2]||0))/(fac[1]||1):x,row=[l,x,u,w],realWarning=w==='warn'&&!(resultApi.isNoteRow&&resultApi.isNoteRow(row)),advanced=!!(meta&&meta.advanced),detail=!advanced&&detailRowRe.test(String(l||''))&&w!=='bad'&&!realWarning,rowKind=/^(?:Причина|Примечание|Отклонённые)/i.test(String(l||''))?'reason':w==='bad'?'error':w==='warn'?'warning':'result',statusWord=w==='ok'?'норма':w==='warn'?'замечание':w==='bad'?'ошибка':'',rowAria=w?` role="group" aria-label="${statusWord}: ${normEsc(String(l||''))}"`:'';return{html:`<div class="row ${w||''}${rowKind==='reason'?' row-reason':''}" data-status="${w||'none'}" data-row-kind="${rowKind}"${rowAria}><span class="result-label">${l}</span><div class="result-value"><strong>${fm(shown,digits)} ${opts&&opts.length>1?'':(u||'')}</strong>${opts&&opts.length>1?`<select class="unit-select result-unit" data-out-unit="${i}" aria-label="Единица результата">${opts.map(a=>`<option value="${a[0]}"${a[0]===sel?' selected':''}>${a[0]}</option>`).join('')}</select>`:''}</div></div>`,detail,advanced,status:w};});
 const mainRowsHtml=renderedRows.filter(r=>!r.detail&&!r.advanced).map(r=>r.html).join(''),advancedRows=renderedRows.filter(r=>r.advanced),advancedHasBad=advancedRows.some(r=>r.status==='bad'),advancedHtml=advancedRows.length?`<details class="result-details result-advanced"${advancedHasBad?' open':''}><summary>Дополнительные проверки и границы <span class="result-details-count">${advancedRows.length}</span></summary><div class="result-details-body">${advancedRows.map(r=>r.html).join('')}</div></details>`:'',detailRows=renderedRows.filter(r=>r.detail),resultDetailsHtml=detailRows.length?`<details class="result-details"><summary>Методика, источники и ограничения <span class="result-details-count">${detailRows.length}</span></summary><div class="result-details-body">${detailRows.map(r=>r.html).join('')}</div></details>`:'';
 let chainHtml='';
 if(cur&&Array.isArray(cur.transferChain)&&cur.transferChain.length&&resultApi&&typeof resultApi.chainSummary==='function'){
  const entries=cloneTransferChain(cur.transferChain)||[];entries.push({id:t.id,title:t.n,rows:r,values:Object.assign({},v)});
  const summary=resultApi.chainSummary(entries);
  if(summary){const statusLabels={ok:'подтверждено',bad:'не выполняется',unverified:'требует подтверждения'};chainHtml=`<details class="chain-summary" open><summary><b>Сводное заключение по цепочке</b> — ${normEsc(summary.label)} <span class="chain-counts">${normEsc(summary.counts)}</span></summary><ul>${summary.items.map(item=>`<li class="chain-item ${item.status}"><b>${normEsc(item.label)}</b><span>${normEsc(item.detail)}</span><em>${normEsc(statusLabels[item.status]||item.status)}</em></li>`).join('')}</ul></details>`;}
 }
 const resultBodyHtml=resultHeaderHtml+(invalidOutput?'<div class="row warn"><span>Не все результаты определены</span><b>Проверьте пустые поля и исходные данные</b></div>':'')+mainRowsHtml+advancedHtml+chainHtml+transferLinksHtml(t,t.v,r)+resultDetailsHtml+toolAdvice+cableAdvice+componentVisual(t)+(typeof t.chart==='function'?toolChartSvg(t.chart(t.v)):'');if(cur)cur.lastResultRows=r;$('#res').innerHTML=resultBodyHtml;if(t.s==='faults'&&t.v.catalog==='all'){const area=t.id==='fault_vfd'?'drv':t.id==='fault_plc'?'plc':t.id==='fault_kip'?'kip':t.id==='fault_network'?'net':null;const catalog=window.EADiagnostics.modelCatalog(t.v.maker,t.v.model,area);const rows=catalog.records;const host=$('#res');if(host){const listHtml=rows.map(d=>'<article class="diagnostic-record" style="border:1px solid var(--border,#888);border-radius:10px;padding:12px;margin:10px 0"><h3 style="margin:0 0 8px">'+normEsc(d.code)+' — '+normEsc(d.title)+'</h3><p><b>Критичность:</b> <span>'+normEsc(d.severityLabel||'НЕИЗВЕСТНО')+'</span></p><p><b>Причина:</b> <span>'+normEsc(d.cause||'НЕИЗВЕСТНО: причина не заполнена в исходной записи.')+'</span></p><p><b>Проверки:</b></p><ul>'+((d.checks||[]).length?d.checks.map(x=>'<li>'+normEsc(x)+'</li>').join(''):'<li>НЕИЗВЕСТНО: список проверок отсутствует в исходной записи.</li>')+'</ul><p><b>Что измерить/считать:</b> <span>'+normEsc(d.measure||'НЕИЗВЕСТНО: измерения не указаны.')+'</span></p><p><b>Безопасность:</b> <span>'+normEsc(d.safety||'НЕИЗВЕСТНО: меры безопасности не указаны.')+'</span></p></article>').join('');host.innerHTML='<div class="dry-result warn"><b>Каталог ошибок: '+normEsc(catalog.maker+' '+catalog.model)+'</b><div>'+rows.length+' подтверждённых записей. <b>Полнота полного заводского перечня не подтверждена.</b></div><p><b>Статус:</b> <span>'+normEsc(catalog.status)+'</span></p><p><b>Для закрытия пробела нужен документ:</b> <span>'+normEsc(catalog.requiredDocument)+'</span></p></div>'+(rows.length?listHtml:'<div class="row warn"><b>НЕИЗВЕСТНО: модельная база ошибок не заполнена.</b><p>Программа не подставляет коды другой модели и не считает общие карты неисправностей заводскими кодами.</p></div>');}} if(window.EAResultBlocks)window.EAResultBlocks.render(t,v,r,$('#res'));syncResultPrintOption();syncResultPinButton();refreshPhaseTransition(t,v);syncAdvToggle(t);highlightInvalidInput(t,r);}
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
  calc();temperaturePersistDraft(cur);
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
document.addEventListener('focusin',e=>{if(cur&&e.target&&e.target.dataset&&e.target.dataset.k)clearTransferHighlightForField(e.target)});
document.addEventListener('input',e=>{if(e.target.dataset.k){clearTransferHighlightForField(e.target);if(cur&&cur.selectedCatalogCable&&['S','mat','insul','xkm','X','K','k'].includes(e.target.dataset.k)){delete cur.selectedCatalogCable;const notice=document.querySelector('.cable-selection-notice');if(notice)notice.remove()}if(cur&&cur.s==='faults'){cur.v.catalog='';cur.v.catalogDismissed=false}calc();refreshFieldVisibility()}if(e.target.dataset.k==='code'&&cur&&cur.s==='faults'){document.querySelectorAll('#panel [data-diagnostic-selector]').forEach(x=>x.style.display=e.target.value.trim()?'':'none')}if(e.target.id==='q'){if(e.target.value.trim()&&favoritesOnly){favoritesOnly=false;accordionState={};searchSnapshot=null;lastQuery=''}$('#favnav').textContent=favoritesOnly?'← Все расчёты':'★ Избранное';list()}});
document.addEventListener('change',e=>{if(e.target.id==='temperatureMaterialSelect'){const id=e.target.value;if(!id){temperatureMaterialRefresh({open:true});return}try{const material=window.EATemperatureMaterials.get(id);if(!material)throw new Error('Выбранный материал больше не существует');temperatureMaterialRefresh({selectedId:id,open:true});temperatureMaterialFillForm(material)}catch(error){temperatureMaterialRefresh({message:error.message,error:true,open:true})}return}if(e.target.dataset.unitK){if(cur){cur.units=cur.units||{};cur.units[e.target.dataset.unitK]=e.target.value;render()}return}if(e.target.dataset.outUnit!==undefined){if(cur){cur.outUnits=cur.outUnits||{};cur.outUnits[e.target.dataset.outUnit]=e.target.value;calc()}return}if(e.target.dataset.k){clearTransferHighlightForField(e.target);if(cur&&cur.selectedCatalogCable&&['S','mat','insul','xkm','X','K','k'].includes(e.target.dataset.k)){delete cur.selectedCatalogCable;const notice=document.querySelector('.cable-selection-notice');if(notice)notice.remove()}if(cur&&cur.selectedCatalogCable&&cur.id==='instrument_cable_check'&&e.target.dataset.k==='kind'){delete cur.selectedCatalogCable;const notice=document.querySelector('.cable-selection-notice');if(notice)notice.remove()}if(cur&&cur.s==='faults'){cur.v.catalogDismissed=false;cur.v.catalog=''}calc();if(cur&&((cur.kindOptions&&e.target.dataset.k===(cur.kindKey||'kind'))||(cur.s==='faults'&&['maker','model','searchMode'].includes(e.target.dataset.k))||(cur.id==='awg'&&['mode','basis','series'].includes(e.target.dataset.k))||(cur.id==='kty84'&&e.target.dataset.k==='mod')||(cur.id==='ntc'&&e.target.dataset.k==='m')||(cur.id==='color'&&['bands','mode'].includes(e.target.dataset.k))||(cur.id==='cap_marking'&&e.target.dataset.k==='mode')||(cur.id==='indcol'&&['mode','bands'].includes(e.target.dataset.k))||(cur.id==='vfdreactor'&&e.target.dataset.k==='type')||(cur.id==='cable_sizing_full'&&['ph','currentType','mat','insulation','normMethod','cores','loaded','group','parallel'].includes(e.target.dataset.k))||((cur.id==='mcb'||cur.id==='loop')&&e.target.dataset.k==='breakType')||(cur.id==='cablebywire'&&e.target.dataset.k==='ph')||((cur.id==='cablebydrop'||cur.id==='cablelength')&&e.target.dataset.k==='ph'&&cur.selectedCatalogCable)||(cur.selectedCatalogCable&&((cur.id==='cableparams'&&e.target.dataset.k==='ph')||(cur.id==='cable_protect'&&e.target.dataset.k==='cores')))))render()}});
document.addEventListener('change',e=>{if(cur?.id==='bare_wire_ampacity_pue'&&['S','kind'].includes(e.target.dataset.k))render()},true);
document.addEventListener('keydown',e=>{if(e.target.id==='home'&&(e.key==='Enter'||e.key===' ')){e.preventDefault();goHome()}});
function temperatureHandleAction(button){
 try{
  if(button.id==='temperatureDraftReset'){temperatureResetDraft();return true}
  if(button.dataset.tcrPreset){temperatureApplyTcrPreset(button.dataset.tcrPreset);return true}
  if(button.dataset.windingPreset){temperatureApplyWindingPreset(button);return true}
  if(button.id==='temperatureWindingCopyU'){temperatureCopyWindingPhase();return true}
  if(button.id==='temperatureWindingFillShared'){temperatureCopyWindingPhase(['materialChoice','material','coldTemperature','materialConstantCelsius','constantMethod','constantSource','coldTemperatureUnit']);return true}
  if(button.id==='temperatureTcrPasteApply'){temperatureApplyTcrPaste();return true}
  if(button.id==='temperatureCoolingPasteApply'){temperatureApplyCoolingPaste();return true}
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
   EA_TEMP_UI.tcrPoints=temperatureTcrPointData(true);
   EA_TEMP_UI.tcrPoints.push({id:`p-${Date.now()}`,temperatureUnit:EA_TEMP_UI.tcrUnits?.temperatureUnit||'°C',resistanceUnit:EA_TEMP_UI.tcrUnits?.resistanceUnit||'Ом'});
   const table=$('#temperatureTcrTable');if(table)table.innerHTML=temperatureTcrTable();temperatureWorkflowUpdate(cur);return true;
  }
  if(button.dataset.tempRemove){
   EA_TEMP_UI.tcrPoints=temperatureTcrPointData(true).filter(point=>point.id!==button.dataset.tempRemove);
   const tUnit=EA_TEMP_UI.tcrUnits?.temperatureUnit||'°C',rUnit=EA_TEMP_UI.tcrUnits?.resistanceUnit||'Ом';
   while(EA_TEMP_UI.tcrPoints.length<2)EA_TEMP_UI.tcrPoints.push({id:`p-${Date.now()}-${EA_TEMP_UI.tcrPoints.length}`,temperatureUnit:tUnit,resistanceUnit:rUnit});
   const table=$('#temperatureTcrTable');if(table)table.innerHTML=temperatureTcrTable();temperatureWorkflowUpdate(cur);return true;
  }
  if(button.id==='temperatureTcrSave'){temperatureSaveRecord('experiment');return true}
  if(button.id==='temperatureTcrProtocol'){temperatureOpenProtocol(temperatureSaveRecord('experiment'));return true}
  if(button.id==='temperatureTcrCsv'){const points=temperatureTcrPointData();if(!points.length)throw new RangeError('Нет точек для экспорта.');const keys=Object.keys(points[0]);temperatureDownload('electroassist-temperature-tcr.csv',temperatureCsv([keys,...points.map(point=>keys.map(key=>point[key]))]),'text/csv;charset=utf-8');return true}
  if(button.id==='temperatureTcrSvg'){const svg=$('#temperatureTcrChart');if(!svg)throw new Error('Сначала введите достаточные корректные точки для построения графика.');temperatureDownload('electroassist-temperature-tcr.svg',svg.outerHTML.replace('<svg ','<svg xmlns="http://www.w3.org/2000/svg" '),'image/svg+xml');return true}
  if(button.id==='temperatureWindingSave'){temperatureSaveRecord('winding-test');return true}
  if(button.id==='temperatureWindingProtocol'){temperatureOpenProtocol(temperatureSaveRecord('winding-test'));return true}
  if(button.id==='temperatureCoolingAdd'){
   EA_TEMP_UI.coolingPoints=temperatureCoolingData(true);EA_TEMP_UI.coolingPoints.push({id:`c-${Date.now()}`,phase:'U'});
   const table=$('#temperatureCoolingTable');if(table)table.innerHTML=temperatureCoolingTable();temperatureWorkflowUpdate(cur);return true;
  }
  if(button.dataset.coolingRemove){
   EA_TEMP_UI.coolingPoints=temperatureCoolingData(true).filter(point=>point.id!==button.dataset.coolingRemove);
   const table=$('#temperatureCoolingTable');if(table)table.innerHTML=temperatureCoolingTable();temperatureWorkflowUpdate(cur);return true;
  }
  if(button.id==='temperatureThermalSave'){temperatureSaveRecord('thermal-series');return true}
  if(button.id==='temperatureThermalProtocol'){temperatureOpenProtocol(temperatureSaveRecord('winding-test'));return true}
  if(button.id==='temperatureCorrectionSave'){temperatureSaveRecord('correction');return true}
  if(button.id==='temperatureCorrectionProtocol'){temperatureOpenProtocol(temperatureSaveRecord('correction'));return true}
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
  if(button.dataset.tempProtocol){const record=window.EATemperatureData.get(button.dataset.tempProtocol);if(!record)throw new Error('Запись больше не существует.');temperatureOpenProtocol(record);return true}
  if(button.dataset.tempCompare){
   const id=button.dataset.tempCompare;
   EA_TEMP_UI.chartRecordIds=EA_TEMP_UI.chartRecordIds.includes(id)?EA_TEMP_UI.chartRecordIds.filter(item=>item!==id):[...EA_TEMP_UI.chartRecordIds,id];
   temperatureRefreshHistory();temperatureWorkflowUpdate(cur);return true;
  }
 }catch(error){temperatureWorkflowNotice(error.message,true);return true}
 return false;
}
document.addEventListener('click',e=>{
 const toggle=e.target.closest&&e.target.closest('#panel [data-color-toggle]');
 if(toggle){
  if(!cur||!['color','cap_marking','indcol'].includes(cur.id))return;
  const box=toggle.closest('.color-select'),menu=box&&box.querySelector('.color-select-menu');
  if(!box||!menu)return;
  const willOpen=menu.hidden;
  document.querySelectorAll('#panel .color-select').forEach(s=>{
   if(s!==box){s.classList.remove('open');const m=s.querySelector('.color-select-menu');if(m)m.hidden=true;const t=s.querySelector('[data-color-toggle]');if(t)t.setAttribute('aria-expanded','false')}
  });
  menu.hidden=!willOpen;box.classList.toggle('open',willOpen);toggle.setAttribute('aria-expanded',willOpen?'true':'false');
  return;
 }
 const opt=e.target.closest&&e.target.closest('#panel [data-color-value]');
 if(opt){
  if(!cur||!['color','cap_marking','indcol'].includes(cur.id))return;
  const k=opt.dataset.colorK,val=opt.dataset.colorValue,input=$('#panel [data-k="'+k+'"]');
  if(!input)return;
  input.value=val;
  const box=opt.closest('.color-select'),menu=box&&box.querySelector('.color-select-menu'),button=box&&box.querySelector('.color-select-button'),label=opt.querySelector('.color-option-label');
  if(button&&label){
   button.style.background=opt.style.background;button.style.color=opt.style.color;button.style.borderColor=opt.style.background;
   const btnText=button.querySelector('.color-select-text');if(btnText)btnText.textContent=label.textContent;
  }
  if(box)box.querySelectorAll('.color-option').forEach(x=>{const on=x===opt;x.classList.toggle('on',on);x.setAttribute('aria-selected',on?'true':'false')});
  if(menu)menu.hidden=true;if(box)box.classList.remove('open');if(button)button.setAttribute('aria-expanded','false');
  calc();
  return;
 }
 const inside=e.target.closest&&e.target.closest('#panel .color-select');
 if(!inside)document.querySelectorAll('#panel .color-select.open').forEach(s=>{s.classList.remove('open');const m=s.querySelector('.color-select-menu');if(m)m.hidden=true;const t=s.querySelector('[data-color-toggle]');if(t)t.setAttribute('aria-expanded','false')});
});
document.addEventListener('click',e=>{
 if(e.target.closest('#home')){goHome();return}
 const b=e.target.closest('button');if(!b)return;
 if(b.dataset.menuAction==='settings'){openMenuSettings();return}
 if(b.dataset.menuAction==='show-all'){const M=menuSettings();if(M){M.showAll();refreshMenuAfterVisibilityChange()}return}
 if(b.dataset.menuAction==='restore-menu'){const M=menuSettings();if(M&&M.restoreAll())refreshMenuAfterVisibilityChange();return}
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
   cur.v.temperatureMaterialRange={min:material.minTemperatureC,max:material.maxTemperatureC};calc();temperaturePersistDraft(cur);
   temperatureMaterialRefresh({selectedId:id,open:true,message:'Модель, источник и материал применены. Проверьте диапазон и область действия.'});
  }else if(cur.id==='winding_temperature_resistance'){
   const phase=$('#temperatureMaterialPhase')?.value||'U';EA_TEMP_UI.applyPhase=phase;
   const phaseData=Object.fromEntries(temperatureWindingPhaseData().map(item=>[item.phase,item]));
   const target=phaseData[phase]||{phase,windingId:phase};
   target.material=material.name;
   if(material.windingConstantCelsius!==null)target.materialConstantCelsius=String(material.windingConstantCelsius);
   phaseData[phase]=target;EA_TEMP_UI.phaseData=phaseData;
   const table=$('#temperatureWindingTable');if(table)table.innerHTML=temperaturePhaseTable();
   temperatureWorkflowUpdate(cur);temperaturePersistDraft(cur);
   temperatureMaterialRefresh({selectedId:id,open:true,message:material.windingConstantCelsius===null?'Материал применён к выбранной фазе; документированная константа K отсутствует и не подставлена.':'Материал и документированная константа K применены только к выбранной фазе.'});
  }else throw new Error('Библиотеку материалов можно применять к коррекции сопротивления или фазе обмотки.');
 }catch(error){const notice=$('#temperatureMaterialNotice');if(notice){notice.textContent=error.message;notice.className='row bad';notice.setAttribute('role','alert')}}}
 else if(b.dataset.transferTo&&b.dataset.transferFrom){
  if(!cur)return;
  const L=window.EAToolLinks,links=L&&typeof L.forSource==='function'?L.forSource(b.dataset.transferFrom,cur.v||{},{resultRows:cur.lastResultRows||[],tool:cur}):[];
  const link=links.find(x=>x.to===b.dataset.transferTo);
  if(link&&toolAvailableInCurrentProfile(link.to)){const chain=cloneTransferChain(cur.transferChain)||[];chain.push({id:cur.id,title:cur.n,rows:(cur.lastResultRows||[]).map(row=>Array.isArray(row)?row.slice():row),values:Object.assign({},cur.v||{})});openTool(link.to,link.prefill,{from:cur.n,fromId:cur.id,note:link.note,transferred:link.transferred,attention:link.attention,limitations:link.limitations,chain});}
 }
 else if(b.hasAttribute('data-transfer-back')){
  if(!toolReturnStack.length)return;
  const snapshot=toolReturnStack.pop();
  const synced=returnSyncSnapshot(snapshot,cur);
  openTool(synced.id,synced.v,{restore:true,snapshot:synced});
 }
 else if(b.dataset.relatedTool){if(toolAvailableInCurrentProfile(b.dataset.relatedTool))openTool(b.dataset.relatedTool,{})}
 else if(b.dataset.o)openTool(b.dataset.o,b.dataset.p?{P:N(b.dataset.p),U:N(b.dataset.u),ph:N(b.dataset.u)>=380?3:1}:{});
 else if(b.id==='diagAll'){if(cur&&cur.s==='faults'&&cur.v.maker&&cur.v.model){cur.v.catalog='all';cur.v.catalogDismissed=false;render()} }
 else if(b.id==='diagBack'){if(cur&&cur.s==='faults'){cur.v.catalog='';cur.v.catalogDismissed=true;render()}}
 else if(b.id==='diagSearch'){if(cur&&cur.s==='faults'){cur.v.catalogDismissed=false;cur.v.catalog=(cur.v.searchMode==='maker'&&!String(cur.v.code||'').trim()&&!String(cur.v.symptom||'').trim()&&cur.v.maker&&cur.v.model)?'all':'';render()}}
 else if(b.id==='advToggle'){if(cur){cur.advOpen=!cur.advOpen;render()}}
 else if(b.id==='transferClearHighlight'){if(cur&&cur.transferHighlight){cur.transferHighlight=null;render()}}
 else if(b.hasAttribute('data-cable-selection-reset')){resetCatalogCable()}
 else if(b.hasAttribute('data-return-sync-dismiss')){if(cur&&cur.returnSync){cur.returnSync=null;render()}}
 else if(b.id==='resPrint'){printResult(b)}
 else if(b.id==='resPin'){toggleCurrentPin(b)}
 else if(b.id==='resCompare'||b.id==='cmp'){openCompareDialog()}
 else if(b.id==='bk'){toolReturnStack=[];$('#app').classList.remove('open')}
 else if(b.id==='tpl'){openTemplatesDialog()}
 else if(b.id==='templateNoticeClose'){if(cur){cur.templateNotice=null;cur.templateLoadedName='';render()}}
 else if(b.id==='norm'||b.id==='normInline'){openNormSettings()}
 else if(b.id==='sch'){if(window.EASingleLineUI)window.EASingleLineUI.open()}
 else if(b.id==='proto'){if(window.EAProtocols){if(window.EAProtocols.closeAll)window.EAProtocols.closeAll();window.EAProtocols.openLibrary({})}}
 else if(b.id==='lib'){if(window.EALibraryReader)window.EALibraryReader.openLibrary()}
 else if(b.id==='favnav'){favoritesOnly=!favoritesOnly;$('#q').value='';lastQuery='';searchSnapshot=null;$('#favnav').textContent=favoritesOnly?'← Все расчёты':'★ Избранное';list();$('#app').classList.remove('open')}
 else if(b.id==='fv'){const i=favs.indexOf(cur.id);i<0?favs.push(cur.id):favs.splice(i,1);saveFav();render();list()}
 else if(b.id==='settings'){openMenuSettings()}
 else if(b.id==='st'){const r=runTests(),ok=r.filter(x=>x[3]).length;$('#panel').innerHTML=`<h2 style="margin-top:0;font-size:18px">Самотест: ${ok} из ${r.length}</h2><div class="res">${r.map(x=>`<div class="row ${x[3]?'ok':'bad'}"><span>${x[3]?'✓':'✗'} ${x[0]}</span><b>${fm(x[1],4)} (ожид. ${x[2]})</b></div>`).join('')}</div><div class="th">Эталонные примеры из реестра тестов ТЗ (раздел 32).</div>`;$('#app').classList.add('open')}});
 document.addEventListener('input',e=>{if(cur?.id==='resistance_temperature_correction'&&e.target.matches('[data-temperature-uncertainty],[data-temperature-covariance],[data-temperature-distribution],#temperatureUncertaintyIterations,#temperatureUncertaintySeed,#temperatureCoverageProbability'))calc()},true);
 document.addEventListener('change',e=>{if(cur?.id==='resistance_temperature_correction'&&e.target.matches('[data-temperature-uncertainty],[data-temperature-covariance],[data-temperature-distribution],#temperatureUncertaintyMethod,#temperatureUncertaintyIterations,#temperatureUncertaintySeed,#temperatureCoverageProbability'))calc()},true);
 document.addEventListener('change',e=>{if(e.target.id==='temperatureMaterialResistivityUnit'){const value=$('#temperatureMaterialResistivity')?.value||'',oldUnit=EA_TEMP_UI.materialResistivityUnit||'Ω·m',newUnit=e.target.value;if(value.trim()){try{const base=window.EATemperatureMaterials.resistivityToOhmMeter(value,oldUnit);$('#temperatureMaterialResistivity').value=String(window.EATemperatureMaterials.ohmMeterToResistivity(base,newUnit))}catch(error){e.target.value=oldUnit;const notice=$('#temperatureMaterialNotice');if(notice){notice.textContent=`Не удалось преобразовать удельное сопротивление: ${error.message}`;notice.className='row bad';notice.setAttribute('role','alert')}return}}EA_TEMP_UI.materialResistivityUnit=newUnit;return}if(e.target.id!=='temperatureMaterialTemplate'||!e.target.value)return;try{const item=window.EATemperatureMaterials.getTemplate(e.target.value);if(!item)throw new Error('Шаблон материала больше не существует.');$('#temperatureMaterialName').value=item.name;$('#temperatureMaterialCategory').value=item.category;$('#temperatureMaterialFamily').value=item.family||'user';const notice=$('#temperatureMaterialNotice');if(notice){notice.textContent='Заполнен только шаблон названия и категории. TCR, источник и температурный диапазон необходимо внести по проверенным данным.';notice.className='row warn';notice.setAttribute('role','status')}}catch(error){temperatureMaterialRefresh({message:error.message,error:true,open:true})}});
 document.addEventListener('change',async e=>{if(!['temperatureMaterialFile','temperatureDataFile'].includes(e.target.id))return;const input=e.target,file=input.files&&input.files[0];if(!file)return;const isData=input.id==='temperatureDataFile';try{const limit=isData?10*1024*1024:2*1024*1024;if(file.size>limit)throw new Error(`Файл превышает ограничение ${Math.round(limit/1024/1024)} МБ`);const data=JSON.parse(await file.text());if(isData){const result=window.EATemperatureData.importData(data);temperatureWorkflowNotice(`Импорт завершён: добавлено ${result.added}, без изменений ${result.skipped}.`);temperatureRefreshHistory()}else{const result=window.EATemperatureMaterials.importData(data);temperatureMaterialRefresh({message:`Импорт завершён: добавлено ${result.added}, без изменений ${result.skipped}.`,open:true})}}catch(error){if(isData)temperatureWorkflowNotice(`Импорт отменён: ${error.message}`,true);else temperatureMaterialRefresh({message:`Импорт отменён: ${error.message}`,error:true,open:true})}finally{input.value=''}});
 document.addEventListener('change',e=>{const f=e.target.closest&&e.target.closest('[data-filter]');if(!f)return;if(f.dataset.filter==='section'){catalogFilters.section=f.value;catalogFilters.subsection=''}else if(f.dataset.filter==='subsection')catalogFilters.subsection=f.value;list()});
 document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-filter-tag],[data-filter-reset]');if(!b)return;e.preventDefault();if(b.hasAttribute('data-filter-reset')){catalogFilters={section:'',subsection:'',tags:[]}}else{const tag=b.dataset.filterTag;catalogFilters.tags=catalogFilters.tags.includes(tag)?catalogFilters.tags.filter(x=>x!==tag):catalogFilters.tags.concat(tag)}list()});
 document.addEventListener('toggle',e=>{const d=e.target;if(d.matches&&d.matches('details[data-ak]')&&!$('#q').value.trim()&&!favoritesOnly)accordionState[d.dataset.ak]=d.open},true);
document.addEventListener('change',e=>{
 const inp=e.target;
 if(!inp||!inp.matches||!inp.matches('[data-menu-show-kind]'))return;
 const M=menuSettings();if(!M)return;
 const hide=!inp.checked,kind=inp.dataset.menuShowKind,key=inp.dataset.menuShowKey||'',sub=inp.dataset.menuShowSub||'';
 if(kind==='section')M.setSectionHidden(key,hide);
 else if(kind==='subsection')M.setSubsectionHidden(key,sub,hide);
 else M.setToolHidden(key,hide);
 refreshMenuAfterVisibilityChange();
});
document.addEventListener('input',e=>{if(cur&&temperatureRememberedTarget(cur,e.target))temperaturePersistDraft(cur);},false);
document.addEventListener('change',e=>{if(cur&&temperatureRememberedTarget(cur,e.target))temperaturePersistDraft(cur);},false);
if(menuSettings())menuSettings().applyTheme(menuSettings().getTheme());
function pinnedInputsFor(t){
 const out=[];if(!t||!Array.isArray(t.f))return out;
 const cableText=selectedCableReportText(t);
 if(cableText){const sel=t&&(t.selectedCatalogCable||t.calculationCable);out.push({key:'selected_catalog_cable',label:selectedCableLabel(t,sel),value:cableText,display:cableText,unit:''});}
 const defs=new Map(t.f.map(def=>[def[0],def]));
 for(const label of document.querySelectorAll('#panel .fields label')){
  const field=label.querySelector('[data-k]');if(!field)continue;
  const key=field.dataset.k;if(!fieldVisible(t,key))continue;
  if(window.EAFieldApplicability&&typeof window.EAFieldApplicability.isActive==='function'&&!window.EAFieldApplicability.isActive(t,t.v||{},key))continue;
  const def=defs.get(key)||[];
  const name=((label.querySelector('.field-label')||label).textContent||'').trim()||def[1]||key;
  let display=field.type==='checkbox'?(field.checked?'да':'нет'):String(field.value??'');
  if(field.tagName==='SELECT'){const opt=field.options&&field.options[field.selectedIndex];if(opt)display=opt.textContent||display;}
  const unitSel=label.querySelector('select.unit-select,[data-unit-k],select[data-k$="Unit"]');
  let unit='';
  if(unitSel){const opt=unitSel.options&&unitSel.options[unitSel.selectedIndex];unit=opt?String(opt.textContent||opt.value||'').trim():String(unitSel.value||'').trim();}
  let value=display;
  if(def[2]!==undefined&&!Array.isArray(def[4])&&typeof def[2]!=='boolean'&&field.value!==''){const parsed=N(field.value);if(Number.isFinite(parsed))value=parsed;}
  out.push({key,label:name,value,display,unit});
 }
 return out;
}
function pinnedOutputs(){
 const out=[];
 const dry=document.querySelector('#res .dry-result');
 if(dry){
  const line=dry.querySelector('.result-summary');
  const value=line?String(line.textContent||'').replace(/\s+/g,' ').trim():'';
  if(value)out.push({label:'Итог расчёта',value,unit:'',status:dry.classList.contains('bad')?'bad':dry.classList.contains('warn')?'warn':'ok'});
 }
 for(const row of document.querySelectorAll('#res .row')){
  const label=row.querySelector(':scope > span')?.textContent?.trim()||'Результат';
  const valueEl=row.querySelector(':scope > .result-value > strong')||row.querySelector(':scope > b')||row.querySelector('strong');
  const status=row.classList.contains('bad')?'bad':row.classList.contains('warn')?'warn':row.classList.contains('ok')?'ok':'';
  if(!valueEl){const value=row.textContent.replace(label,'').replace(/\s+/g,' ').trim();if(value)out.push({label,value,unit:'',status});continue;}
  const unitSelect=row.querySelector('select.result-unit, select[data-out-unit]');
  const unit=unitSelect?String(unitSelect.value||unitSelect.options?.[unitSelect.selectedIndex]?.textContent||'').trim():'';
  const clone=valueEl.cloneNode(true);clone.querySelectorAll('select').forEach(sel=>sel.remove());
  const value=[...clone.childNodes].map(n=>n.textContent||'').join(' ').replace(/\s+/g,' ').trim();
  if(value)out.push({label,value,unit,status});
 }
 return out;
}
function buildCurrentPin(){
 const CMP=window.EACompare;if(!CMP||!cur||!document.querySelector('#res .dry-result'))return null;
 const head=document.querySelector('#res .result-head');
 const status=head?.dataset.resultStatus||'';
 const statusEl=document.querySelector('#res .result-status-badge');
 const sourceEl=document.querySelector('#res .result-source-badge');
 const summaryEl=document.querySelector('#res .result-summary');
 const now=new Date(),ts=now.toISOString();
 const tText=window.EAFormat?window.EAFormat.dateTime(now):now.toLocaleString('ru-RU');
 return CMP.makeSnapshot({id:'pin-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,7),ts,t:tText,toolId:cur.id,n:cur.n,status,
  statusLabel:statusEl?String(statusEl.textContent||'').trim():'',source:sourceEl?String(sourceEl.textContent||'').trim():'',
  summary:summaryEl?String(summaryEl.textContent||'').replace(/\s+/g,' ').trim():'',inputs:pinnedInputsFor(cur),outputs:pinnedOutputs()});
}
function syncCompareButtons(){
 const btn=document.getElementById('cmp');if(btn){const n=PINS.length;btn.textContent='Сравнить'+(n?' ('+n+')':'');btn.title=n?`Сравнение закреплённых расчётов (${n})`:'Сравнение закреплённых расчётов';}
 const inRes=document.getElementById('resCompare');if(inRes){inRes.hidden=PINS.length<2;inRes.textContent='Сравнить'+(PINS.length?' ('+PINS.length+')':'');}
}
function syncResultPinButton(){
 syncCompareButtons();
 const btn=document.getElementById('resPin');if(!btn)return;
 const CMP=window.EACompare,snap=CMP?buildCurrentPin():null;
 const pinned=!!snap&&PINS.some(p=>CMP.signature(p)===CMP.signature(snap));
 btn.textContent=pinned?'Закреплено ✓':'Закрепить';
 btn.setAttribute('aria-pressed',pinned?'true':'false');
 btn.title=pinned?'Нажмите, чтобы снять закрепление текущего расчёта':'Сохранить текущий расчёт для сравнения';
 btn.classList.toggle('pinned',pinned);
}
function toggleCurrentPin(){
 const CMP=window.EACompare;if(!CMP||!cur)return;
 const snap=buildCurrentPin();if(!snap)return;
 const dup=CMP.findDuplicateIndex(PINS,snap),prev=PINS.slice();
 if(dup>=0)PINS.splice(dup,1);
 else{PINS.unshift(snap);if(PINS.length>CMP.MAX_PINS)PINS.length=CMP.MAX_PINS;}
 if(!savePins()){PINS=prev;alert('Не удалось сохранить закреплённый расчёт: хранилище браузера недоступно или заполнено.');return;}
 syncResultPinButton();
}
function comparePinLabel(pin){
 const when=pin.t||pin.ts||'';
 return [pin.n,when,pin.statusLabel||''].filter(Boolean).join(' — ');
}
function comparePinCard(side,pin,CMP){
 const status=pin.status||'';
 const label=pin.statusLabel||CMP.statusLabel(status);
 return `<article class="compare-card"><div class="compare-card-head"><span class="compare-side">${side}</span><b>${normEsc(pin.n)}</b></div><div class="compare-meta">${normEsc(pin.t||pin.ts||'')}${pin.source?' · '+normEsc(pin.source):''}</div>${label?`<div class="compare-status-line"><span class="result-status-badge ${status}">${normEsc(label)}</span></div>`:''}${pin.summary?`<div class="compare-summary-text">${normEsc(pin.summary)}</div>`:''}</article>`;
}
function compareTableHtml(title,rows,onlyDiff,type){
 const changed=rows.filter(row=>row.changed).length;
 const visible=onlyDiff?rows.filter(row=>row.changed):rows;
 if(!rows.length)return `<section class="compare-section"><h3>${normEsc(title)}</h3><p class="compare-empty">Нет данных для сравнения.</p></section>`;
 if(!visible.length)return `<section class="compare-section"><h3>${normEsc(title)}<span class="compare-count">изменено ${changed} из ${rows.length}</span></h3><p class="compare-empty">Отличий нет.</p></section>`;
 const body=visible.map(row=>{
  const diffParts=[];
  if(row.deltaText&&row.deltaText!=='—')diffParts.push(row.deltaText);
  if(row.statusChanged&&row.statusChangeText)diffParts.push(row.statusChangeText);
  const diff=diffParts.join(' · ')||'—';
  return `<tr class="${row.changed?'changed':''}"><td>${normEsc(row.label)}</td><td title="${row.a&&row.a.status?normEsc(row.a.status):''}">${normEsc(row.aText)}</td><td title="${row.b&&row.b.status?normEsc(row.b.status):''}">${normEsc(row.bText)}</td><td class="compare-diff">${normEsc(diff)}</td></tr>`;
 }).join('');
 return `<section class="compare-section"><h3>${normEsc(title)}<span class="compare-count">изменено ${changed} из ${rows.length}</span></h3><div class="compare-table-wrap"><table class="compare-table"><thead><tr><th>${type==='input'?'Параметр':'Показатель'}</th><th>A</th><th>B</th><th>Разница</th></tr></thead><tbody>${body}</tbody></table></div></section>`;
}
function renderCompareContent(a,b,onlyDiff){
 const CMP=window.EACompare,cmp=CMP&&CMP.compareSnapshots(a,b);
 if(!cmp)return '<p class="compare-empty">Не удалось построить сравнение.</p>';
 const overview=[`Исходные данные: изменено ${cmp.changedInputs} из ${cmp.totalInputs}`,`Результаты: изменено ${cmp.changedOutputs} из ${cmp.totalOutputs}`];
 if(cmp.statusChanged)overview.push('Статус: '+cmp.statusChangeText);
 return `<div class="compare-cards">${comparePinCard('A',cmp.a,CMP)}${comparePinCard('B',cmp.b,CMP)}</div>`
  +`<div class="compare-overview"><b>${normEsc(overview.join(' · '))}</b>${cmp.sameTool?'':'<span>Сравниваются разные инструменты — строки сопоставлены по названиям.</span>'}</div>`
  +compareTableHtml('Исходные данные',cmp.inputs,onlyDiff,'input')
  +compareTableHtml('Результаты расчёта',cmp.outputs,onlyDiff,'output');
}
function ensureCompareDialog(){
 let d=document.getElementById('compareDialog');
 if(!d){d=document.createElement('dialog');d.id='compareDialog';d.className='compare-dialog';document.body.appendChild(d);d.addEventListener('click',event=>{if(event.target===d)d.close()});}
 return d;
}
function closeCompareDialog(){
 const d=document.getElementById('compareDialog');if(d&&d.open)d.close();
}
function bindCompareClose(d){
 const close=d.querySelector('[data-compare-close]');if(close)close.addEventListener('click',closeCompareDialog);
}
function openCompareDialog(){
 const CMP=window.EACompare,d=ensureCompareDialog();
 const closeBtn='<div class="compare-head-actions"><button type="button" class="wiki-help compare-help" data-wiki-guide="compare" aria-label="Справка по сравнению расчётов" title="Как сравнивать закреплённые расчёты">?</button><button type="button" class="compare-close" data-compare-close aria-label="Закрыть">✕</button></div>';
 if(!CMP){d.innerHTML=`<div class="compare-shell"><div class="compare-head"><div><h2>Сравнение закреплённых расчётов</h2><p>Модуль сравнения не загружен.</p></div>${closeBtn}</div></div>`;bindCompareClose(d);if(!d.open)d.showModal();return;}
 if(!PINS.length){
  d.innerHTML=`<div class="compare-shell"><div class="compare-head"><div><h2>Сравнение закреплённых расчётов</h2><p>Пока ничего не закреплено.</p></div>${closeBtn}</div><div class="compare-body"><p class="compare-empty">Откройте расчёт и нажмите «Закрепить» в шапке результата. Закрепите два расчёта с разными исходными данными — здесь появится таблица отличий.</p></div></div>`;
  bindCompareClose(d);if(!d.open)d.showModal();return;
 }
 if(PINS.length===1){
  d.innerHTML=`<div class="compare-shell"><div class="compare-head"><div><h2>Сравнение закреплённых расчётов</h2><p>Закреплён один расчёт.</p></div>${closeBtn}</div><div class="compare-body"><p class="compare-empty">Закрепите ещё один расчёт с другими исходными данными или настройками — после этого здесь появится сравнение A/B.</p><div class="compare-cards" style="margin-top:10px">${comparePinCard('A',PINS[0],CMP)}</div><div class="compare-control-actions"><button type="button" id="cmpClear">Очистить закреплённые</button></div></div></div>`;
  bindCompareClose(d);d.querySelector('#cmpClear').addEventListener('click',()=>{if(window.confirm('Удалить закреплённые расчёты?')){PINS=[];savePins();d.close();syncResultPinButton();}});if(!d.open)d.showModal();return;
 }
 let aId=compareState.aId,bId=compareState.bId;
 if(!PINS.some(p=>p.id===aId)||!PINS.some(p=>p.id===bId)||aId===bId){aId=PINS[1].id;bId=PINS[0].id;}
 compareState.aId=aId;compareState.bId=bId;
 const options=sel=>PINS.map(pin=>`<option value="${normEsc(pin.id)}"${pin.id===sel?' selected':''}>${normEsc(comparePinLabel(pin))}</option>`).join('');
 d.innerHTML=`<div class="compare-shell"><div class="compare-head"><div><h2>Сравнение закреплённых расчётов</h2><p>A — базовый расчёт, B — сравниваемый. Разница показана как B − A.</p></div>${closeBtn}</div><div class="compare-body"><div class="compare-controls"><label>A — базовый<select id="cmpA">${options(aId)}</select></label><label>B — сравниваемый<select id="cmpB">${options(bId)}</select></label><div class="compare-control-actions"><button type="button" id="cmpSwap">Поменять A ↔ B</button><label class="compare-diff-only"><input type="checkbox" id="cmpOnlyDiff"${compareState.onlyDiff?' checked':''}> Только отличия</label><button type="button" id="cmpClear">Очистить закреплённые</button></div></div><div id="compareResult"></div></div></div>`;
 bindCompareClose(d);
 const result=d.querySelector('#compareResult'),selA=d.querySelector('#cmpA'),selB=d.querySelector('#cmpB');
 const update=()=>{
  compareState.aId=selA.value;compareState.bId=selB.value;
  const a=PINS.find(pin=>pin.id===compareState.aId),b=PINS.find(pin=>pin.id===compareState.bId);
  result.innerHTML=!a||!b?'<p class="compare-empty">Выберите два закреплённых расчёта.</p>':a.id===b.id?'<p class="compare-empty">В A и B выбран один и тот же закреплённый расчёт. Выберите разные записи.</p>':renderCompareContent(a,b,compareState.onlyDiff);
 };
 selA.addEventListener('change',update);selB.addEventListener('change',update);
 d.querySelector('#cmpSwap').addEventListener('click',()=>{const a=selA.value;selA.value=selB.value;selB.value=a;update()});
 d.querySelector('#cmpOnlyDiff').addEventListener('change',event=>{compareState.onlyDiff=!!event.target.checked;update()});
 d.querySelector('#cmpClear').addEventListener('click',()=>{if(window.confirm('Удалить все закреплённые расчёты?')){PINS=[];savePins();d.close();syncResultPinButton();}});
 update();if(!d.open)d.showModal();
}
function syncResultPrintOption(){
 const wrap=document.getElementById('resPrintTablesWrap');if(!wrap)return;
 const hasTables=!!document.querySelector('#res .rb-norm-tables');
 wrap.hidden=!hasTables;
 const cb=document.getElementById('resPrintTables');
 if(cb)cb.checked=hasTables&&printTablesCur===cur&&printTablesChoice;
 if(!hasTables){printTablesChoice=false;printTablesCur=null;}
}
document.addEventListener('change',e=>{if(e.target&&e.target.id==='resPrintTables'){printTablesChoice=!!e.target.checked;printTablesCur=cur;}});
function resultPrintShellHtml(){
 const res=$('#res');if(!res||typeof cur==='undefined'||!cur)return '';
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const includeTables=!!(document.getElementById('resPrintTables')&&document.getElementById('resPrintTables').checked);
 const clone=res.cloneNode(true);
 let selectedCatalog=[];
 try{const rb=window.EAResultBlocks;if(rb&&typeof rb.catalogSelection==='function')selectedCatalog=rb.catalogSelection(res)||[]}catch(_){}
 clone.querySelectorAll('.result-actions,button').forEach(el=>el.remove());
 clone.querySelectorAll('.rb-blocks .pue-panel').forEach(el=>el.remove());
 clone.querySelectorAll('.rb-blocks .rb-norm-iec').forEach(el=>{if(!String(el.textContent||'').trim())el.remove()});
 clone.querySelectorAll('.rb-blocks .rb-block[data-rb-catalog="1"]').forEach(el=>el.remove());
 if(!includeTables)clone.querySelectorAll('.rb-norm-tables').forEach(el=>el.remove());
 clone.querySelectorAll('select').forEach(sel=>{const span=document.createElement('span');span.className='print-selected-value';const opt=sel.options&&sel.options[sel.selectedIndex]||sel.options&&sel.options[0];span.textContent=opt?(opt.textContent||opt.value||''):'';if(sel.parentNode)sel.parentNode.replaceChild(span,sel);});
 clone.querySelectorAll('details').forEach(d=>{d.open=true});
 if(selectedCatalog.length){
  const catalogHtml=selectedCatalog.map(group=>{
   const cols=Array.isArray(group.columns)?group.columns:[];
   const rows=Array.isArray(group.rows)?group.rows:[];
   return `<details class="rb-block print-catalog-block" open><summary>${esc(group.title||'Данные каталога')}${group.summary?`<small>${esc(group.summary)}</small>`:''}</summary><div class="rb-body"><div class="rb-scroll"><table class="rb-table"><thead><tr>${cols.map(c=>`<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${(Array.isArray(r)?r:[]).map(v=>`<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></div></details>`;
  }).join('');
  let catalogHost=clone.querySelector('.rb-blocks');
  if(!catalogHost){catalogHost=document.createElement('div');catalogHost.className='rb-blocks';clone.appendChild(catalogHost)}
  catalogHost.insertAdjacentHTML('beforeend',catalogHtml);
 }
 const inputs=[];
 const cableText=selectedCableReportText(cur);
 if(cableText){const sel=cur&&(cur.selectedCatalogCable||cur.calculationCable);inputs.push([selectedCableLabel(cur,sel),cableText]);}
 document.querySelectorAll('#panel .fields label').forEach(label=>{
  const field=label.querySelector('[data-k]');if(!field||!fieldVisible(cur,field.dataset.k))return;
  if(window.EAFieldApplicability&&typeof window.EAFieldApplicability.isActive==='function'&&!window.EAFieldApplicability.isActive(cur,cur.v||{},field.dataset.k))return;
  const name=((label.querySelector('.field-label')||label).textContent||'').trim();
  let value=field.type==='checkbox'?(field.checked?'да':'нет'):String(field.value??'');
  if(field.tagName==='SELECT'){const opt=field.options&&field.options[field.selectedIndex];if(opt)value=opt.textContent||value;}
  if(name)inputs.push([name,value]);
 });
 const now=new Date(),dateText=now.toLocaleDateString('ru-RU')+' '+now.toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'}),version=(window.APP_CONFIG&&window.APP_CONFIG.version)||'';
 return `<article class="print-result-sheet"><header class="print-result-head"><div><div class="print-app-name">ElectroAssist ${esc(version)}</div><h1>${esc(cur.n||cur.id||'Расчёт')}</h1><div class="print-tool-meta">${esc(cur.id||'')}</div></div><div class="print-date">${esc(dateText)}</div></header><section><h2>Исходные данные</h2><table class="print-input-table"><tbody>${inputs.map(([k,v])=>`<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join('')||'<tr><td colspan="2">Исходные данные не заданы</td></tr>'}</tbody></table></section><section><h2>Результат расчёта</h2><div class="res print-res">${clone.innerHTML}</div></section><footer class="print-result-footer">Результат носит расчётный/справочный характер и требует проверки специалистом. Сформировано в ElectroAssist ${esc(version)} ${esc(dateText)}.</footer></article>`;
}
function prepareResultForPrint(){
 if(typeof cur==='undefined'||!cur||!document.querySelector('#res'))return false;
 document.querySelectorAll('#res details, #res details.result-details').forEach(d=>{if(!d.open){d.open=true;d.dataset.printOpened='1'}});
 let root=document.getElementById('print');if(!root){root=document.createElement('div');root.id='print';document.body.appendChild(root)}
 root.innerHTML=resultPrintShellHtml();
 return true;
}
function printResult(b){
 if(!prepareResultForPrint())return;
 if(window.__TAURI__&&/Android/i.test(navigator.userAgent)&&window.eaShareReport){window.eaShareReport(document.getElementById('print'),b);return}
 window.print();
}
function expandResultDetailsForPrint(){if(typeof cur!=='undefined'&&cur&&document.querySelector('#res')&&!document.querySelector('#report-preview'))prepareResultForPrint();document.querySelectorAll('#res details.result-details').forEach(d=>{if(!d.open){d.open=true;d.dataset.printOpened='1'}})}
function restoreResultDetailsAfterPrint(){document.querySelectorAll('#res details.result-details[data-print-opened]').forEach(d=>{d.open=false;delete d.dataset.printOpened})}
try{window.addEventListener('beforeprint',expandResultDetailsForPrint);window.addEventListener('afterprint',restoreResultDetailsAfterPrint)}catch(_){}
let tplState={search:'',toolFilter:'',message:'',error:false,nameDraft:'',nameEdited:false};
function currentNormProfileId(){const N=window.EANormative;return String(N&&((N.state&&N.state.profile)||(N.profile&&N.profile.id))||'')}
function currentNormProfileLabel(id){
 const key=String(id||'');if(!key)return '';
 const N=window.EANormative,p=N&&((N.profiles&&N.profiles[key])||(N.selectableProfiles&&N.selectableProfiles[key]));
 return p&&(p.short||p.label)?String(p.short||p.label):key;
}
function templateScreenContext(){
 if(!cur)return null;
 const panel=$('#panel');
 if(!panel||!panel.querySelector('.fields [data-k]'))return null;
 const H=window.EARefHub;
 if(H&&typeof H.currentView==='function'){
  try{const v=H.currentView();if(v&&v.view&&v.view!=='none')return null}catch(_){}
 }
 return cur;
}
function autoTemplateName(tool){
 const now=new Date();let when='';
 try{when=now.toLocaleDateString('ru-RU')+' '+now.toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'})}catch(_){when=now.toISOString().slice(0,16).replace('T',' ')}
 return String(tool&&(tool.n||tool.id)||'Расчёт')+' — '+when;
}
function currentTemplatePayload(tool){
 const raw=Object.assign({},tool.v||{});
 delete raw.advOpen;delete raw.calcMode;delete raw.temperatureUncertaintyResult;delete raw.catalog;delete raw.catalogDismissed;
 let values;try{values=JSON.parse(JSON.stringify(raw))}catch(_){return null}
 if(!values||typeof values!=='object'||Array.isArray(values))values={};
 return {toolId:tool.id,toolTitle:tool.n||tool.id,values,units:tool.units?Object.assign({},tool.units):{},outUnits:tool.outUnits?Object.assign({},tool.outUnits):{},advOpen:!!tool.advOpen,normProfile:currentNormProfileId()};
}
function templateSnapshotPayload(tool,tpl){
 return {id:tool.id,title:tool.n,v:Object.assign({},tpl.values||{}),advOpen:!!tpl.advOpen,units:tpl.units?Object.assign({},tpl.units):null,outUnits:tpl.outUnits?Object.assign({},tpl.outUnits):null,transferNotice:null,transferHighlight:null,transferChain:null,scrollY:0};
}
function formatTplDate(iso){
 if(!iso)return '';const d=new Date(iso);if(Number.isNaN(d.getTime()))return String(iso);
 try{return d.toLocaleString('ru-RU',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'})}catch(_){return d.toISOString().slice(0,16).replace('T',' ')}
}
function toolTemplateNotice(t){
 const n=t&&t.templateNotice;if(!n)return '';
 const warn=n.profileMismatch?` <span class="tpl-profile-warn">Шаблон сохранён для профиля ${normEsc(n.savedProfile||'—')}, сейчас выбран ${normEsc(n.currentProfile||'—')} — проверьте нормы.</span>`:'';
 return `<div class="transfer-notice template-notice" role="status"><b>Загружен шаблон «${normEsc(n.name)}».</b>${warn}<div class="transfer-clear-row"><button type="button" class="transfer-clear" id="templateNoticeClose">Скрыть</button></div></div>`;
}
function renderTemplatesList(d){
 const host=d&&d.querySelector('#tplList');if(!host)return;
 const T=window.EATemplates;const all=T?T.list():[];
 const expBtn=d&&d.querySelector('#tplExport');if(expBtn)expBtn.disabled=!all.length;
 const q=String(tplState.search||'').trim().toLowerCase();
 const filtered=all.filter(tpl=>{
  if(tplState.toolFilter&&tpl.toolId!==tplState.toolFilter)return false;
  if(!q)return true;
  const title=tpl.toolTitle||(resolveTool(tpl.toolId)?.n)||'';
  return (tpl.name+' '+title+' '+tpl.toolId).toLowerCase().includes(q);
 });
 if(!filtered.length){host.innerHTML=`<div class="tpl-empty">${all.length?'Ничего не найдено. Измените запрос или фильтр.':'Шаблонов пока нет. Откройте расчёт и сохраните его данные.'}</div>`;return;}
 host.innerHTML=filtered.map(tpl=>{
  const tool=resolveTool(tpl.toolId),title=tpl.toolTitle||(tool&&tool.n)||tpl.toolId,when=formatTplDate(tpl.updatedAt||tpl.createdAt),count=Object.keys(tpl.values||{}).length;
  const profile=tpl.normProfile?` · профиль ${normEsc(currentNormProfileLabel(tpl.normProfile))}`:'';
  return `<article class="tpl-item"><div class="tpl-item-main"><b>${normEsc(tpl.name)}</b><small>${normEsc(title)}${when?` · ${normEsc(when)}`:''}${profile} · полей: ${count}</small></div><div class="tpl-item-actions"><button type="button" class="p" data-tpl-open="${normEsc(tpl.id)}"${tool?'':' disabled'}>Открыть</button><button type="button" data-tpl-rename="${normEsc(tpl.id)}">Переименовать</button><button type="button" data-tpl-delete="${normEsc(tpl.id)}">Удалить</button></div></article>`;
 }).join('');
}
function renderTemplatesDialog(d){
 const T=window.EATemplates,list=T?T.list():[],tool=templateScreenContext(),profile=currentNormProfileLabel(currentNormProfileId());
 const saveHtml=tool
  ?`<div class="tpl-save"><div class="tpl-save-title">Текущий расчёт: <b>${normEsc(tool.n||tool.id)}</b>${profile?` · профиль ${normEsc(profile)}`:''}</div><div class="tpl-save-row"><input id="tplName" maxlength="120" value="${normEsc(tplState.nameDraft||'')}" placeholder="Название шаблона" aria-label="Название шаблона"><button type="button" class="p" id="tplSave">Сохранить шаблон</button></div><div class="tpl-save-hint">Сохраняются введённые значения, единицы и состояние расширенных полей. Результат при открытии пересчитается заново.</div></div>`
  :`<div class="tpl-save"><div class="tpl-save-title"><b>Сохранение недоступно</b></div><div class="tpl-save-row"><input id="tplName" disabled value="" placeholder="Откройте расчёт, чтобы сохранить данные"><button type="button" id="tplSave" disabled>Сохранить шаблон</button></div><div class="tpl-save-hint">Шаблон можно сохранить только из открытого расчёта. В справочнике, журнале или на главной выберите сохранённый шаблон ниже.</div></div>`;
 const msg=tplState.message?`<div class="tpl-message ${tplState.error?'bad':'ok'}" role="status">${normEsc(tplState.message)}</div>`:'';
 const toolsMap=new Map();
 for(const tpl of list){const title=tpl.toolTitle||(resolveTool(tpl.toolId)?.n)||tpl.toolId;if(!toolsMap.has(tpl.toolId))toolsMap.set(tpl.toolId,title);}
 if(tplState.toolFilter&&!toolsMap.has(tplState.toolFilter))tplState.toolFilter='';
 const toolOptions=[...toolsMap.entries()].sort((a,b)=>String(a[1]).localeCompare(String(b[1]),'ru')).map(([id,title])=>`<option value="${normEsc(id)}"${id===tplState.toolFilter?' selected':''}>${normEsc(title)}</option>`).join('');
 const ioHtml=`<div class="tpl-io"><button type="button" id="tplExport"${list.length?'':' disabled'}>Экспорт JSON</button><button type="button" id="tplImport">Импорт JSON</button><input type="file" id="tplImportFile" accept=".json,application/json" hidden></div>`;
 d.innerHTML=`<div class="tpl-shell"><div class="tpl-head"><div><h2>Шаблоны исходных данных</h2><p>Сохранённые данные расчётов можно открыть из любого экрана.</p></div><div class="tpl-head-actions"><button type="button" class="wiki-help tpl-help" data-wiki-guide="templates" aria-label="Справка по шаблонам исходных данных" title="Как работают шаблоны исходных данных">?</button><button type="button" class="tpl-close" data-tpl-close aria-label="Закрыть">✕</button></div></div><div class="tpl-body">${saveHtml}${msg}<div class="tpl-tools"><input id="tplSearch" type="search" placeholder="Поиск по названию или инструменту…" value="${normEsc(tplState.search)}" aria-label="Поиск шаблонов"><select id="tplToolFilter" aria-label="Фильтр по инструменту"><option value="">Все инструменты</option>${toolOptions}</select></div><div id="tplList" class="tpl-list"></div>${ioHtml}</div></div>`;
 renderTemplatesList(d);
}
function exportTemplatesFile(d){
 const T=window.EATemplates;if(!T)return;
 try{
  const json=T.exportJson(),blob=new Blob([json],{type:'application/json;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');
  const now=new Date(),stamp=[now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-');
  a.href=url;a.download='electroassist-templates-'+stamp+'.json';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
 }catch(error){tplState.message='Не удалось экспортировать шаблоны: '+String(error&&error.message||error);tplState.error=true;const dlg=d||document.getElementById('templatesDialog');if(dlg)renderTemplatesDialog(dlg);}
}
async function importTemplatesFile(file,d){
 const T=window.EATemplates;if(!T||!file)return;
 if(Number(file.size)>2000000){tplState.message='Файл слишком большой для импорта шаблонов.';tplState.error=true;renderTemplatesDialog(d);return;}
 let text;try{text=await file.text()}catch(_){tplState.message='Не удалось прочитать выбранный файл.';tplState.error=true;renderTemplatesDialog(d);return;}
 const res=T.importJson(text);
 if(!res.ok){tplState.message=res.error||'Не удалось импортировать шаблоны.';tplState.error=true;}
 else{tplState.message=`Импортировано: ${res.added} · Обновлено: ${res.updated} · Пропущено: ${res.skipped}`;tplState.error=false;tplState.search='';tplState.toolFilter='';}
 renderTemplatesDialog(d);
}
function saveTemplateFromDialog(d){
 const T=window.EATemplates;if(!T)return;
 const tool=templateScreenContext();if(!tool){tplState.message='Сохранение доступно только в открытом расчёте.';tplState.error=true;renderTemplatesDialog(d);return;}
 const input=d.querySelector('#tplName');
 let name=String(input?input.value:'').trim()||autoTemplateName(tool);
 if(name.length>120)name=name.slice(0,120);
 const data=currentTemplatePayload(tool);
 if(!data){tplState.message='Не удалось подготовить данные шаблона.';tplState.error=true;renderTemplatesDialog(d);return;}
 data.name=name;
 const existing=T.list().find(t=>t.toolId===tool.id&&t.name.toLowerCase()===name.toLowerCase());
 const res=existing?T.update(existing.id,data):T.create(data);
 if(!res.ok){tplState.message=res.error||'Не удалось сохранить шаблон.';tplState.error=true;}
 else{tplState.message=existing?`Шаблон «${res.item.name}» обновлён.`:`Шаблон «${res.item.name}» сохранён.`;tplState.error=false;tplState.nameDraft=res.item.name;if(cur)cur.templateLoadedName=res.item.name;}
 renderTemplatesDialog(d);
}
function loadTemplate(tpl,d){
 const tool=resolveTool(tpl.toolId);
 if(!tool){tplState.message='Инструмент шаблона не найден: '+tpl.toolId;tplState.error=true;renderTemplatesList(d);return;}
 const current=templateScreenContext(),currentSnap=current?snapshotToolState(current):null;
 const normNow=currentNormProfileId(),saved=tpl.normProfile||'';
 const notice={id:tpl.id,name:tpl.name,profileMismatch:!!(saved&&normNow&&saved!==normNow),savedProfile:currentNormProfileLabel(saved),currentProfile:currentNormProfileLabel(normNow)};
 const snap=templateSnapshotPayload(tool,tpl);
 if(d&&d.open)d.close();
 openTool(tool.id,snap.v,{restore:true,snapshot:snap,returnSnapshot:currentSnap,clearReturnStack:!currentSnap,templateNotice:notice});
}
function ensureTemplatesDialog(){
 let d=document.getElementById('templatesDialog');
 if(!d){
  d=document.createElement('dialog');d.id='templatesDialog';d.className='templates-dialog';document.body.appendChild(d);
  d.addEventListener('click',e=>{
   if(e.target===d){d.close();return;}
   const b=e.target.closest&&e.target.closest('button');if(!b)return;
   if(b.hasAttribute('data-tpl-close')){d.close();return;}
   if(b.id==='tplSave'){saveTemplateFromDialog(d);return;}
   if(b.id==='tplExport'){exportTemplatesFile(d);return;}
   if(b.id==='tplImport'){const f=d.querySelector('#tplImportFile');if(f){f.value='';f.click();}return;}
   if(b.dataset.tplOpen){const tpl=window.EATemplates&&window.EATemplates.get(b.dataset.tplOpen);if(tpl)loadTemplate(tpl,d);return;}
   if(b.dataset.tplRename){
    const tpl=window.EATemplates&&window.EATemplates.get(b.dataset.tplRename);if(!tpl)return;
    const next=window.prompt('Новое название шаблона:',tpl.name);if(next===null)return;
    const name=String(next).trim();if(!name){tplState.message='Название не может быть пустым.';tplState.error=true;renderTemplatesDialog(d);return;}
    const res=window.EATemplates.update(tpl.id,{name});
    if(!res.ok){tplState.message=res.error||'Не удалось переименовать шаблон.';tplState.error=true;}else{tplState.message='Шаблон переименован.';tplState.error=false;}
    renderTemplatesDialog(d);return;
   }
   if(b.dataset.tplDelete){
    const tpl=window.EATemplates&&window.EATemplates.get(b.dataset.tplDelete);if(!tpl)return;
    if(!window.confirm(`Удалить шаблон «${tpl.name}»?`))return;
    const res=window.EATemplates.remove(tpl.id);
    if(!res.ok){tplState.message=res.error||'Не удалось удалить шаблон.';tplState.error=true;}else{tplState.message='Шаблон удалён.';tplState.error=false;}
    renderTemplatesDialog(d);return;
   }
  });
  d.addEventListener('input',e=>{
   if(e.target.id==='tplSearch'){tplState.search=e.target.value;renderTemplatesList(d);}
   else if(e.target.id==='tplName'){tplState.nameDraft=e.target.value;tplState.nameEdited=true;}
  });
  d.addEventListener('change',e=>{
   if(e.target.id==='tplToolFilter'){tplState.toolFilter=e.target.value;renderTemplatesList(d);return;}
   if(e.target.id==='tplImportFile'){const file=e.target.files&&e.target.files[0];e.target.value='';if(file)importTemplatesFile(file,d);}
  });
 }
 return d;
}
function openTemplatesDialog(){
 const T=window.EATemplates;if(!T){alert('Модуль шаблонов не загружен. Обновите страницу.');return;}
 const d=ensureTemplatesDialog(),tool=templateScreenContext();
 tplState={search:'',toolFilter:'',message:'',error:false,nameDraft:tool?(cur.templateLoadedName||autoTemplateName(tool)):'',nameEdited:false};
 renderTemplatesDialog(d);
 if(!d.open)d.showModal();
 const name=d.querySelector('#tplName');if(name&&tool){try{name.focus();if(name.select)name.select()}catch(_){}}
}
window.EAUi={
 currentToolSnapshot(){return cur?snapshotToolState(cur):null},
 restoreToolSnapshot(snapshot){if(snapshot)openTool(snapshot.id,snapshot.v,{restore:true,snapshot})},
 openTemplates(){openTemplatesDialog()},
 closeReference(){if(window.EARefHub&&typeof window.EARefHub.reset==='function')window.EARefHub.reset();toolReturnStack=[];cur=null;const app=document.querySelector('#app');if(app)app.classList.remove('open');const p=document.querySelector('#panel');if(p)p.innerHTML=startPageHtml();list();scrollTo(0,0)}
};
updateNormButton();
list();
renderHome();
syncCompareButtons();
refreshHeaderVisibility();
