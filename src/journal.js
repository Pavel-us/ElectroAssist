(function(){
const $=s=>document.querySelector(s);
const ANDROID_APP=!!window.EA_ANDROID_APP;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const dateTime=s=>window.EAFormat?window.EAFormat.dateTime(s):String(s??'');
const entryTime=x=>x&&x.ts?dateTime(x.ts):(x&&x.t?x.t:'');
let PROJ='',FILT='',EFILT='',armed=null,MODE='journal',ACTIVE_EQ='';
try{PROJ=localStorage.getItem('proj')||'';ACTIVE_EQ=localStorage.getItem('ea_active_equipment')||''}catch(e){}
let EQ=[];try{EQ=JSON.parse(localStorage.getItem('ea_equipment')||'[]');if(!Array.isArray(EQ))EQ=[]}catch(e){}
// Give legacy journal entries stable IDs so individual deletion never targets an arbitrary record.
JR.forEach((entry,i)=>{if(!entry.jid)entry.jid='jr-legacy-'+i+'-'+String(entry.t||'').replace(/\W/g,'').slice(-12)});try{localStorage.setItem('jr',JSON.stringify(JR))}catch(e){}
const st=document.createElement('style');
st.textContent='#print{display:none}.report-sheet{--tx:#1b1f24;--mu:#5b6573;--er:#d0342c;--ac:#2f7de1;background:#fff;color:#17202a;border:1px solid #cbd2da;border-radius:8px;padding:22px;max-width:100%;font:12px/1.45 Arial,sans-serif}.report-sheet h2,.report-sheet h3{margin:0 0 8px}.report-sheet .report-title{text-align:center;border-bottom:2px solid #243447;padding-bottom:12px;margin-bottom:14px}.report-sheet .report-meta{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px 14px;margin:12px 0}.report-sheet .report-field{border-bottom:1px dotted #aab3bd;min-height:23px;padding:2px 0}.report-sheet table{width:100%;border-collapse:collapse;margin:8px 0 14px}.report-sheet td,.report-sheet th{border:1px solid #8793a1;padding:5px 6px;text-align:left;vertical-align:top}.report-sheet th{background:#edf1f5}.report-actions{display:flex;gap:8px;flex-wrap:wrap;margin:10px 0}.report-muted{font-size:11px;color:#56616e}.report-edit{display:inline-block;min-width:90px;min-height:1.2em;padding:0 3px;border-bottom:1px dotted #8793a1;outline-offset:2px}.report-edit:empty:before{content:attr(data-placeholder);color:#77818d;font-style:italic}.report-edit:empty{background:#f8fafc}.report-sign{min-height:52px}.report-conformity{font:inherit;padding:4px 7px;border:1px solid #8793a1;border-radius:4px;background:#fff;color:#17202a}.report-sheet .report-muted{line-height:1.4}.report-sheet .report-table-wrap{overflow-wrap:anywhere}.report-sheet thead{display:table-header-group}.report-sheet tr{break-inside:avoid;page-break-inside:avoid}.report-sheet h3{break-after:avoid-page;page-break-after:avoid}.report-brand{display:flex;align-items:center;justify-content:center;gap:10px}.report-brand svg,.report-brand img{width:38px;height:38px;flex:none;display:block;border-radius:8px;object-fit:contain}@media print{body>*:not(#print){display:none!important}#print{display:block!important;color:#000;background:#fff;font:11px/1.35 Arial,sans-serif;padding:0}#print table{width:100%;border-collapse:collapse}#print td,#print th{border:1px solid #000;padding:4px 5px;text-align:left;vertical-align:top}#print .report-sheet{border:0;padding:0;max-width:none}#print .report-title{break-inside:avoid}#print h3{break-after:avoid}#print .report-edit{border-bottom:1px dotted #555;color:#000}#print .report-edit:empty:before{content:\"________________\";color:#555}#print .report-actions{display:none}}.j-tabs{display:flex;gap:8px;flex-wrap:wrap;margin:0 0 12px}.j-tabs button.active{background:var(--ac);color:white;border-color:var(--ac)}.eq-card{border:1px solid var(--bd);border-radius:10px;padding:10px 12px;margin:8px 0}.eq-card p{margin:3px 0}.j-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:8px}.j-grid label{display:block;font-size:13px;color:var(--mu)}.j-grid input,.j-grid textarea,.j-grid select{width:100%;padding:9px;margin-top:3px;border:1px solid var(--bd);border-radius:8px;background:var(--bg);color:var(--tx);font:inherit}.j-grid textarea{min-height:70px}.report-result-list{display:grid;gap:10px}.report-result-card{border:1px solid #cbd5e1;border-radius:8px;overflow:hidden;break-inside:avoid;page-break-inside:avoid}.report-result-card>header{display:flex;align-items:flex-start;gap:9px;background:#edf3fa;padding:9px 11px;border-bottom:1px solid #cbd5e1}.report-result-number{display:grid;place-items:center;width:25px;height:25px;flex:none;border-radius:6px;background:#244b76;color:#fff;font-weight:700}.report-result-heading{display:grid;gap:3px;min-width:0}.report-result-heading>span{font-size:10px;color:#536274}.report-result-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:14px;padding:10px 12px}.report-result-grid>div{min-width:0}.report-result-grid h4{margin:0 0 5px;font-size:11px;text-transform:uppercase;letter-spacing:.04em;color:#244b76}.report-empty{padding:12px;border:1px dashed #94a3b8;border-radius:8px;color:#64748b}.report-result-card .report-data-list li{grid-template-columns:minmax(0,1fr) auto}.report-result-card .report-data-list li b{max-width:180px}.report-result-chart{border-top:1px solid #cbd5e1;padding:8px 12px 12px;break-inside:avoid;page-break-inside:avoid}.report-result-chart h4{margin:0 0 5px;font-size:11px;text-transform:uppercase;letter-spacing:.04em;color:#244b76}.report-result-chart svg{width:100%;height:auto;max-width:140mm;max-height:none;display:block;margin:0 auto}.report-sheet .report-results{width:100%;table-layout:fixed}.report-sheet .report-results th:nth-child(1){width:36px}.report-sheet .report-results th:nth-child(2){width:130px}.report-sheet .report-results th:nth-child(3){width:190px}.report-sheet .report-results td{overflow-wrap:anywhere}.report-data-list{list-style:none;margin:0;padding:0;display:grid;gap:3px}.report-data-list li{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:10px;border-bottom:1px dotted #d8dee6;padding:3px 0}.report-data-list li span{color:#455468}.report-data-list li b{text-align:right;font-weight:600;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}.report-output-list{border-left:3px solid #2f7de1;padding-left:9px}.report-output-list .result-warning{color:#a33}.report-result-text{white-space:normal;overflow-wrap:anywhere}.report-section-note{margin:-3px 0 8px;color:#64748b;font-size:10px}.report-sheet h3{color:#183153;border-bottom:1px solid #dbe3ec;padding-bottom:5px;margin-top:18px}.report-sheet .report-meta{grid-template-columns:repeat(2,minmax(0,1fr))}.report-sheet .report-field b{color:#344256}.report-sheet .report-data-list li:last-child{border-bottom:0}@media(max-width:700px){.report-result-grid{grid-template-columns:1fr;gap:12px}.report-sheet{padding:12px!important}.report-sheet .report-results th:nth-child(2){width:94px}.report-sheet .report-results th:nth-child(3){width:135px}.report-data-list li{grid-template-columns:1fr;gap:1px}.report-data-list li b{text-align:left}}@media print{#print .report-result-grid{grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px}#print .report-result-card{break-inside:avoid;page-break-inside:avoid}#print .report-result-chart{break-inside:avoid;page-break-inside:avoid}#print .report-result-heading>span{font-size:9px}#print .report-results{font-size:9px;table-layout:fixed}#print .report-results th:nth-child(1){width:28px}#print .report-results th:nth-child(2){width:95px}#print .report-results th:nth-child(3){width:145px}#print .report-data-list li{break-inside:avoid;page-break-inside:avoid}#print .report-sheet h3{color:#000;border-color:#777}}';st.textContent+='.report-normative{margin:0;border-top:1px solid #cbd5e1;padding:8px 12px 10px;break-inside:avoid;page-break-inside:avoid}.report-normative h4{margin:0 0 5px;font-size:11px;text-transform:uppercase;letter-spacing:.04em;color:#244b76}.report-normative .report-data-list li{grid-template-columns:minmax(0,1fr) minmax(0,1.4fr)}.report-normative .report-data-list li b{text-align:left;font-weight:500}.report-norm-list li{display:block!important}.report-norm-list li span{display:block;font-weight:600;font-size:10px;text-transform:uppercase;letter-spacing:.03em}.report-norm-list li b{display:block;font-weight:500;max-width:none!important}@media print{#print .report-normative{break-inside:avoid;page-break-inside:avoid}#print .report-normative h4{color:#000}}';st.textContent+='.report-catalog{margin:0;border-top:1px solid #cbd5e1;padding:8px 12px 10px;break-inside:avoid;page-break-inside:avoid}.report-catalog h4{margin:0 0 5px;font-size:11px;text-transform:uppercase;letter-spacing:.04em;color:#244b76}.report-catalog-block{margin:0 0 8px}.report-catalog-block:last-child{margin-bottom:0}.report-catalog h5{margin:0 0 4px;font-size:10px;color:#244b76}.report-catalog-table{width:100%;border-collapse:collapse;font-size:9px;table-layout:fixed}.report-catalog-table th,.report-catalog-table td{border:1px solid #cbd5e1;padding:3px 4px;text-align:left;vertical-align:top;overflow-wrap:anywhere}.report-catalog-table th{background:#edf3fa;font-weight:600}@media print{#print .report-catalog{break-inside:avoid;page-break-inside:avoid}#print .report-catalog h4,#print .report-catalog h5{color:#000}#print .report-catalog-table th,#print .report-catalog-table td{border-color:#777;background:#fff;color:#000}}';st.id='journalReportStyle';document.head.appendChild(st);
const nm=p=>p||'без проекта';
const saveEq=()=>{try{localStorage.setItem('ea_equipment',JSON.stringify(EQ));localStorage.setItem('ea_active_equipment',ACTIVE_EQ)}catch(e){}};
const eqById=id=>EQ.find(x=>x.id===id);
const eqName=id=>{const e=eqById(id);return e?[e.tag,e.name].filter(Boolean).join(' — '):'не привязано'};
function readResultRows(){
 const out=[];
 // The primary result is rendered in .dry-result, not .row. Include it explicitly
 // so the journal never saves only secondary figures or warnings.
 const dry=document.querySelector('#res .dry-result');
 if(dry){const line=dry.querySelector('.result-summary');const value=line?String(line.textContent||'').replace(/\s+/g,' ').trim():'';if(value)out.push({label:'Итог расчёта',value,unit:'',status:dry.classList.contains('bad')?'warning':dry.classList.contains('warn')?'warning':'ok'});}
 for(const row of document.querySelectorAll('#res .row')){
  const label=row.querySelector(':scope > span')?.textContent?.trim()||'Результат';
  const valueEl=row.querySelector(':scope > .result-value > strong')||row.querySelector(':scope > b')||row.querySelector('strong');
  if(!valueEl){const value=row.textContent.replace(label,'').replace(/\s+/g,' ').trim();if(value)out.push({label,value,unit:'',status:row.classList.contains('bad')?'warning':row.classList.contains('ok')?'ok':''});continue;}
  const unitSelect=row.querySelector('select.result-unit, select[data-out-unit]');
  const unit=unitSelect?String(unitSelect.value||unitSelect.options?.[unitSelect.selectedIndex]?.textContent||'').trim():'';
  const clone=valueEl.cloneNode(true);clone.querySelectorAll('select').forEach(sel=>sel.remove());
  const value=[...clone.childNodes].map(n=>n.textContent||'').join(' ').replace(/\s+/g,' ').trim();
  if(value)out.push({label,value,unit,status:row.classList.contains('bad')?'warning':row.classList.contains('ok')?'ok':''});
 }
 return out;
}
const CORRUPT_UNIT_TEXT=/АмАмкАкА|мВАмВАМВА|ВАмкВА|‰ppm|мммсмкммкмдюйм|%‰ppm/i;
function hasCorruptOutputs(x){return Boolean(x?.legacyResultCorrupt||CORRUPT_UNIT_TEXT.test(String(x?.r||''))||CORRUPT_UNIT_TEXT.test((x?.outputsDetailed||[]).map(o=>`${o?.value||''} ${o?.unit||''}`).join(' ')))}
function resText(){return readResultRows().map(x=>`${x.label}: ${x.value}${x.unit?' '+x.unit:''}${x.status==='warning'?' [проверить]':''}`).join('; ')}
function formatInput(a){return `${a.label}${a.unit?' ('+a.unit+')':''}: ${a.value}`}
function selectedCableReportText(t){
 const sel=t&&(t.selectedCatalogCable||t.calculationCable);if(!sel)return '';
 const fmtNum=(n,d=3)=>typeof window.EAFormat!=='undefined'&&window.EAFormat&&typeof window.EAFormat.number==='function'?window.EAFormat.number(n,d):Number(n).toLocaleString('ru',{maximumFractionDigits:d});
 const name=String(sel.m||'')+(sel.display?' '+sel.display:'');
 let details=String(sel.details||'');
 if(!details){
  const parts=[];
  if(sel.sec!=null&&sel.sec!=='')parts.push('S = '+fmtNum(sel.sec,3)+' мм²');
  if(sel.mat)parts.push(sel.mat==='al'?'алюминий':'медь');
  if(sel.ins)parts.push('изоляция '+(sel.ins==='xlpe'?'XLPE':'ПВХ (lshz учитывается как ПВХ)'));
  if(sel.x!=null&&sel.x!=='')parts.push('X = '+fmtNum(sel.x,3)+' Ом/км');
  if(sel.cores!=null)parts.push('жил: '+sel.cores);
  details=parts.join(', ');
 }
 return [name?'«'+name+'»':'',details].filter(Boolean).join(' — ');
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
function selectedCableInput(t){
 const value=selectedCableReportText(t);
 if(!value)return null;
 const sel=t&&(t.selectedCatalogCable||t.calculationCable);
 return {key:'selected_catalog_cable',label:selectedCableLabel(t,sel),unit:'',value};
}
function activeInputItems(t){
 const v=(t&&t.v)||{},API=window.EAFieldApplicability;
 const defs=API&&typeof API.activeFields==='function'?API.activeFields(t,v):(t&&Array.isArray(t.f)?t.f:[]).filter(([k])=>typeof fieldVisible==='function'?fieldVisible(t,k):true);
 const items=defs.filter(([k])=>v[k]!==undefined&&v[k]!==null&&v[k]!==''&&!(typeof v[k]==='number'&&!Number.isFinite(v[k]))).map(([k,l,,u])=>{
  const label=API&&typeof API.labelFor==='function'?API.labelFor(t,k):(l||k);
  const value=API&&typeof API.displayValue==='function'?API.displayValue(t,v,k):v[k];
  return {key:k,label,unit:u||'',value};
 });
 const cable=selectedCableInput(t);
 return cable?[cable,...items]:items;
}
function renderInputList(inputs){if(!inputs?.length)return '<span class="report-muted">Исходные данные не сохранены в этой записи.</span>';return `<ul class="report-data-list">${inputs.map(a=>`<li><span>${esc(a.label)}</span><b>${esc(a.value)}${a.unit?' '+esc(a.unit):''}</b></li>`).join('')}</ul>`}
function renderOutputList(x){if(hasCorruptOutputs(x))return '<span class="report-muted">Эта запись сохранена с повреждённым отображением единиц в старой версии. Для достоверного протокола повторите расчёт и добавьте запись заново.</span>';if(Array.isArray(x.outputsDetailed)&&x.outputsDetailed.length)return `<ul class="report-data-list report-output-list">${x.outputsDetailed.map(o=>`<li class="${o.status==='warning'?'result-warning':''}"><span>${esc(o.label)}</span><b>${esc(o.value)}${o.unit?' '+esc(o.unit):''}</b></li>`).join('')}</ul>`;return `<div class="report-result-text">${esc(x.r||'Результат отсутствует')}</div>`}
function catalogGroups(x){return Array.isArray(x?.catalog)?x.catalog.filter(g=>g&&Array.isArray(g.rows)&&g.rows.length):[]}
function catalogCount(x){return catalogGroups(x).reduce((n,g)=>n+g.rows.length,0)}
function catalogText(x){return catalogGroups(x).map(g=>`${g.title||'Каталог'}: ${g.rows.map(r=>Array.isArray(r)?r.join(' / '):String(r)).join('; ')}`).join(' | ')}
function renderCatalog(x){
 const groups=catalogGroups(x);if(!groups.length)return '';
 return groups.map(g=>{
  const cols=Array.isArray(g.columns)?g.columns:[],rows=g.rows;
  const table=cols.length?`<table class="report-catalog-table"><thead><tr>${cols.map(c=>`<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${cols.map((c,i)=>`<td>${esc(Array.isArray(r)?(r[i]??''):(i===0?r:''))}</td>`).join('')}</tr>`).join('')}</tbody></table>`:`<ul class="report-data-list">${rows.map(r=>`<li><span>${esc(String(r))}</span></li>`).join('')}</ul>`;
  return `<div class="report-catalog-block"><h5>${esc(g.title||'Данные каталога')}</h5>${g.summary?`<p class="report-muted">${esc(g.summary)}</p>`:''}${table}</div>`;
 }).join('');
}
function normativeShortText(n){
 if(!n)return '';
 return [n.profile||'—',n.classLabel].filter(Boolean).join(' · ');
}
function normativeSummaryText(n){
 if(!n)return '';
 const out=[];
 out.push([n.profile||'—',n.classLabel].filter(Boolean).join(' · '));
 if(n.revision)out.push('редакция: '+n.revision);
 if(Array.isArray(n.requirements)&&n.requirements.length)out.push('проверки: '+n.requirements.join('; '));
 const stds=(Array.isArray(n.standards)?n.standards:[]).filter(st=>st&&st.standard&&(!n.profileId||n.profileId!=='pue'));
 if(stds.length)out.push('документы: '+stds.map(st=>st.standard).join('; '));
 if(n.manualTable||n.manualCriteria)out.push('ручные данные');
 return out.filter(Boolean).join(' · ');
}
function renderNormative(x){
 const n=x&&x.normative;
 if(!n)return '<span class="report-muted">Нормативная основа не сохранена в этой записи.</span>';
 const rows=[];
 rows.push(`<li><span>Профиль и статус</span><b>${esc([n.profile||'—',n.classLabel].filter(Boolean).join(' · '))}</b></li>`);
 if(n.revision)rows.push(`<li><span>Редакция встроенных данных</span><b>${esc(n.revision)}</b></li>`);
 const manual=[n.manualTable?'таблица допустимого тока пользователя':'',n.manualCriteria?'дополнительные критерии пользователя':''].filter(Boolean).join('; ');
 if(manual)rows.push(`<li><span>Пользовательские данные</span><b>${esc(manual)}</b></li>`);
 if(Array.isArray(n.requirements)&&n.requirements.length)rows.push(`<li><span>Затрагиваемые проверки</span><b>${esc(n.requirements.join('; '))}</b></li>`);
 const stds=(Array.isArray(n.standards)?n.standards:[]).filter(st=>st&&st.standard&&(!n.profileId||n.profileId!=='pue'));
 if(stds.length)rows.push(`<li><span>Нормативные документы</span><b>${esc(stds.map(st=>st.standard).join('; '))}</b></li>`);
 return `<ul class="report-data-list report-norm-list">${rows.join('')}</ul>`;
}
function tabs(){return `<div class="j-tabs"><button id="jtj" class="${MODE==='journal'?'active':''}">Журнал расчётов (${JR.length})</button><button id="jte" class="${MODE==='equipment'?'active':''}">Оборудование (${EQ.length})</button></div>`}
function view(){const panel=$('#panel');if(!panel)return;$('#app').classList.add('open');if(MODE==='equipment'){viewEquipment();return}const projs=[...new Set(JR.map(x=>nm(x.p)))],list=JR.filter(x=>(!FILT||nm(x.p)===FILT)&&(!EFILT||x.eq===EFILT));
panel.innerHTML=`${tabs()}<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:0 0 10px"><h2 style="margin:0;font-size:18px">Журнал расчётов и замеров (${list.length})</h2><button type="button" class="wiki-help" data-wiki-guide="protocols" aria-label="Справка по журналу, протоколам и документам" title="Как работает журнал, протоколы и шаблоны">?</button></div>
<div class="j-grid"><label>Проект или объект для новых записей<input id="jpn" value="${esc(PROJ)}" placeholder="Насосная №3, шкаф ШУ-1"></label><label>Привязать новые записи к оборудованию<select id="jeq"><option value="">Без привязки</option>${EQ.map(e=>`<option value="${esc(e.id)}"${e.id===ACTIVE_EQ?' selected':''}>${esc(eqName(e.id))}</option>`).join('')}</select></label><label>Фильтр по проекту<select id="jfl"><option value="">Все проекты</option>${projs.map(p=>`<option value="${esc(p)}"${p===FILT?' selected':''}>${esc(p)}</option>`).join('')}</select></label><label>Фильтр по оборудованию<select id="jfeq"><option value="">Все оборудование</option>${EQ.map(e=>`<option value="${esc(e.id)}"${e.id===EFILT?' selected':''}>${esc(eqName(e.id))}</option>`).join('')}</select></label></div>
<p style="display:flex;gap:8px;flex-wrap:wrap"><button class="p" id="jprot" title="Сформировать универсальный документ по выбранным записям">Документ по расчёту…</button><button id="jprof" title="Реквизиты организации, подписанты, подписи, печать и логотип">Реквизиты протоколов…</button></p>
<div class="res" style="margin-top:10px">${list.map(x=>`<div class="row"><span><input type="checkbox" data-jpick="${esc(String(x.jid??''))}" aria-label="Выбрать запись для протокола" style="margin-right:6px">${esc(entryTime(x))}<br><b>${esc(x.n)}</b><br><small><span>${esc(nm(x.p))}${x.eq?` · ${esc(eqName(x.eq))}`:''}</span></small></span><span style="text-align:right;max-width:48%">${esc(x.r)}${x.normative?`<br><small>Норматив: ${esc(normativeShortText(x.normative))}</small>`:''}${x.chartHtml?'<br><small>в протоколе с графиком/схемой</small>':''}${x.catalog?`<br><small>Каталог: ${catalogCount(x)} поз.</small>`:''}<br><button data-jmake="${esc(String(x.jid??''))}" style="margin-top:6px">Документ</button> <button data-jdelete="${esc(String(x.jid??''))}" style="margin-top:6px">Удалить запись</button></span></div>`).join('')||`<div class="row">Пока пусто: откройте расчёт и нажмите «В журнал»</div>`}</div>
<p style="display:flex;gap:8px;flex-wrap:wrap"><button class="p" id="jpr">${list.length&&list.every(isWindingRecord)?(ANDROID_APP?'Паспорт перемотки: предпросмотр и PNG':'Паспорт перемотки: печать или PDF'):(ANDROID_APP?'Протокол: предпросмотр и PNG':'Протокол: печать или PDF')}</button><button id="jcp">Копировать таблицу</button><button id="jcsv">Скачать CSV</button><button id="jc">Очистить журнал</button></p>
<div class="th">Записи хранятся локально в этом браузере/приложении. ${ANDROID_APP?'Шаблонные протоколы и DOCX-документы доступны по кнопке «Документ». В простом протоколе можно сохранить страницы в PNG или передать текст через «Поделиться».':'Для PDF выберите «Сохранить как PDF» в диалоге печати; доступны также PNG и DOCX.'} «Копировать таблицу» вставляет данные в отдельные столбцы Excel/LibreOffice; CSV можно скачать отдельным файлом.</div>`}
function viewEquipment(){const panel=$('#panel');panel.innerHTML=`${tabs()}<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:0 0 10px"><h2 style="margin:0;font-size:18px">Карточки оборудования</h2><button type="button" class="wiki-help" data-wiki-guide="protocols" aria-label="Справка по журналу, протоколам и документам" title="Как работает журнал, протоколы и шаблоны">?</button></div><p class="th">Локальный справочник оборудования: записи остаются на этом устройстве и доступны без интернета.</p>
<form id="eqform"><div class="j-grid"><label>Наименование *<input name="name" required placeholder="Насос P-101"></label><label>Тег / инвентарный номер<input name="tag" placeholder="P-101"></label><label>Тип оборудования<input name="type" placeholder="Электродвигатель, ПЧ, датчик"></label><label>Производитель и модель<input name="model" placeholder="ABB ACS580, Siemens S7-1200"></label><label>Серийный номер<input name="serial"></label><label>Место установки<input name="location" placeholder="Цех, шкаф, агрегат"></label><label style="grid-column:1/-1">Примечания<textarea name="notes" placeholder="Шильдик, схема, особенности обслуживания"></textarea></label></div><p><button class="p" type="submit">Добавить оборудование</button></p></form>
<div class="res">${EQ.map(e=>`<div class="eq-card"><b>${esc(eqName(e.id))}</b><p>${esc([e.type,e.model,e.serial?'№ '+e.serial:'',e.location].filter(Boolean).join(' · '))}</p>${e.notes?`<p>${esc(e.notes)}</p>`:''}<p style="display:flex;gap:8px;flex-wrap:wrap"><button data-eqactive="${esc(e.id)}">${ACTIVE_EQ===e.id?'✓ Выбрано':'Использовать для новых записей'}</button><button data-eqhistory="${esc(e.id)}">История замеров</button><button data-eqdelete="${esc(e.id)}">Удалить</button></p></div>`).join('')||'<div class="row">Карточек пока нет. Добавьте оборудование выше.</div>'}</div>
<div class="th">Удаление карточки не удаляет старые записи журнала; они сохранят исходный идентификатор и будут отображаться как запись без доступной карточки.</div>`;
const form=$('#eqform');form.addEventListener('submit',e=>{e.preventDefault();const d=new FormData(form),name=String(d.get('name')||'').trim();if(!name)return;const obj={id:'eq-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,7),name,tag:String(d.get('tag')||'').trim(),type:String(d.get('type')||'').trim(),model:String(d.get('model')||'').trim(),serial:String(d.get('serial')||'').trim(),location:String(d.get('location')||'').trim(),notes:String(d.get('notes')||'').trim(),created:new Date().toISOString()};EQ.unshift(obj);ACTIVE_EQ=obj.id;saveEq();viewEquipment()});
}
const WINDING_TOOL_IDS=new Set(['motor_catalog','winding_wire_parallel','winding_slot_fill','winding_recalc_voltage','winding_recalc_poles','winding_pitch_layout','winding_length_copper_r20','winding_from_stator_geometry']);
const isWindingRecord=x=>WINDING_TOOL_IDS.has(String(x&&x.id||''));
/* Паспорт перемотки ЭД: отдельная форма для результатов справочника обмотчика.
 * Отличается от протокола измерений назначением: фиксирует паспорт двигателя и
 * обмоточные данные (витки, провод, пазы, шаг), а не условия испытаний. */
function buildWindingPassport(ctx){
 const list=ctx.list||[],eq=ctx.eq,cfg=ctx.cfg||{};
 const dateText=ctx.dateText||'',timeText=ctx.timeText||'',reportNo=ctx.reportNo||'';
 const edit=(key,placeholder,value)=>`<span contenteditable="true" class="report-edit" data-placeholder="${esc(placeholder)}" data-report-edit="${esc(key)}">${esc(value||'')}</span>`;
 const field=(label,value)=>`<div class="report-field"><b>${esc(label)}:</b> ${esc(value)}</div>`;
 const valueOf=(record,key)=>{const item=(record.inputs||[]).find(x=>x.key===key);return item?item.value:''};
 const modelOf=record=>valueOf(record,'m')||valueOf(record,'model')||'';
 /* Модель попадает в шапку паспорта только если она однозначна: в выборке
  * может быть несколько разных двигателей. */
 const models=[...new Set(list.map(modelOf).filter(Boolean))];
 const passportModel=models.length===1?models[0]:'';
 const eqFields=eq?[['Объект / Equipment',[eq.tag,eq.name].filter(Boolean).join(' — ')],['Тип оборудования',eq.type],['Производитель / модель',eq.model],['Серийный номер / Serial No.',eq.serial],['Место / Location',eq.location]].filter(([,v])=>v!==undefined&&v!==null&&String(v).trim()!==''):[];
 const equipment=eqFields.map(([label,value])=>field(label,value)).join('');
 const equipmentSection=equipment?`<h3>1. Идентификация оборудования / Equipment identification</h3><div class="report-meta">${equipment}</div>`:'';
 const cards=list.map((x,i)=>{
  const passport=(x.inputs||[]).map(item=>`<li><span>${esc(item.label)}${item.unit?' ('+esc(item.unit)+')':''}</span><b>${esc(item.value)}</b></li>`).join('');
  const results=Array.isArray(x.outputsDetailed)&&x.outputsDetailed.length
   ?x.outputsDetailed.map(o=>`<li class="${o.status==='warning'?'result-warning':''}"><span>${esc(o.label)}</span><b>${esc(o.value)}${o.unit?' '+esc(o.unit):''}</b></li>`).join('')
   :`<li><span>Результат</span><b>${esc(x.r||'—')}</b></li>`;
  const motor=modelOf(x);
  return `<section class="report-result-card"><header><span class="report-result-number">${i+1}</span><div class="report-result-heading"><b>${esc(motor?motor+' — ':'')}${esc(x.n||'Расчёт без названия')}</b><span>${esc(entryTime(x)||'Дата не сохранена')} · <span>${esc(nm(x.p))}${x.eq?' · '+esc(eqName(x.eq)):''}</span></span></div></header><div class="report-result-grid"><div><h4>Паспорт и обмоточные данные</h4>${passport?`<ul class="report-data-list">${passport}</ul>`:'<span class="report-muted">Исходные данные не сохранены в этой записи.</span>'}</div><div><h4>Результаты расчёта</h4>${results?`<ul class="report-data-list report-output-list">${results}</ul>`:'<span class="report-muted">Результаты не сохранены.</span>'}</div></div>${x.catalog?`<div class="report-catalog"><h4>Выбранные данные каталога</h4>${renderCatalog(x)}</div>`:''}${x.normative?`<div class="report-normative"><h4>Нормативная основа</h4>${renderNormative(x)}</div>`:''}</section>`}).join('');
 return `<article class="report-sheet"><div class="report-title"><div class="report-brand"><img src="src-web-extra/icon-180.png" alt="Логотип ElectroAssist"><div style="font-size:15px;font-weight:700;letter-spacing:.08em">ELECTROASSIST</div></div><h2 style="font-size:20px;margin-top:6px">ПАСПОРТ ПЕРЕМОТКИ ЭД</h2><div style="font-size:12px;font-weight:600">ОБМОТОЧНЫЕ ДАННЫЕ И РАСЧЁТЫ</div><div class="report-muted" style="margin-top:6px">Инженерная форма записи результатов справочника обмотчика</div></div>
 <div class="report-meta"><div class="report-field"><b>Номер записи / Record No.:</b> ${esc(reportNo)}</div><div class="report-field"><b>Дата и время / Date &amp; time:</b> ${esc(dateText)} ${esc(timeText)}</div><div class="report-field"><b>Проект / Project:</b> ${esc(ctx.project||'—')}</div><div class="report-field"><b>Записей в паспорте / Records:</b> ${list.length}</div></div>
 ${equipmentSection}
 <h3>${equipmentSection?'2':'1'}. Паспорт двигателя / Motor nameplate</h3><div class="report-meta"><div class="report-field"><b>Модель / Model:</b> ${edit('motor-model','модель по шильдику',passportModel)}</div><div class="report-field"><b>Заводской номер / Serial No.:</b> ${edit('motor-serial','заводской номер')}</div><div class="report-field"><b>Мощность, скорость, напряжение / Rating:</b> ${edit('motor-rating','P, n, U по шильдику')}</div><div class="report-field"><b>Схема соединения / Connection:</b> ${edit('motor-connection','Y / Δ, число параллельных ветвей')}</div></div>
 <h3>${equipmentSection?'3':'2'}. Обмоточные данные / Winding data</h3><div class="report-meta"><div class="report-field"><b>Число пазов и полюсов / Slots and poles:</b> ${edit('winding-slots','Z, 2p')}</div><div class="report-field"><b>Шаг и число витков / Pitch and turns:</b> ${edit('winding-turns','y, w_ф')}</div><div class="report-field"><b>Провод / Wire:</b> ${edit('winding-wire','d, число параллельных жил')}</div><div class="report-field"><b>Сопротивление фазы / Phase resistance:</b> ${edit('winding-resistance','R_ф при 20 °C')}</div></div>
 <h3>${equipmentSection?'4':'3'}. Результаты расчётов / Calculation results</h3><p class="report-section-note">Каждый расчёт оформлен отдельным блоком: слева исходные данные и обмоточные параметры, справа результаты.</p><div class="report-result-list">${cards||'<p class="report-empty">Нет записей, соответствующих выбранным фильтрам / No records match current filters.</p>'}</div>
 <h3>${equipmentSection?'5':'4'}. Примечания / Notes</h3><div class="report-field" style="min-height:48px"><b>Отклонения, замеры и рекомендации / Deviations, measurements and recommendations:</b><div contenteditable="true" class="report-edit report-sign" style="display:block;margin-top:5px" data-placeholder="Введите отклонения, замеры и рекомендации" data-report-edit="conclusion"></div></div>
 <h3>${equipmentSection?'6':'5'}. Ответственные лица / Sign-off</h3><table><tr><th>Выполнил / Performed by</th><th>Проверил / Reviewed by</th><th>Дата / Date</th></tr><tr><td class="report-sign"><span contenteditable="true" class="report-edit" data-placeholder="ФИО, подпись" data-report-edit="performed-by"></span></td><td class="report-sign"><span contenteditable="true" class="report-edit" data-placeholder="ФИО, подпись" data-report-edit="reviewed-by"></span></td><td class="report-sign"><span contenteditable="true" class="report-edit" data-placeholder="дата" data-report-edit="sign-date"></span></td></tr></table>
 <p class="report-muted">ElectroAssist ${esc(cfg.version||'1.2.12')} (${esc(cfg.year||2026)}). Форма фиксирует введённые и рассчитанные значения, но не заменяет заводской паспорт и протокол испытаний. Обмоточные данные и совпадение модели с шильдиком проверяет специалист.</p></article>`;
}
function buildReport(){
 const list=JR.filter(x=>(!FILT||nm(x.p)===FILT)&&(!EFILT||x.eq===EFILT));
 const ids=[...new Set(list.map(x=>x.eq).filter(Boolean))];
 const eq=eqById(EFILT)||((ids.length===1)?eqById(ids[0]):eqById(ACTIVE_EQ));
 const cfg=window.APP_CONFIG||{},date=new Date(),F=window.EAFormat,dateText=F?F.date(date):date.toLocaleDateString('ru-RU'),timeText=F?F.time(date):date.toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'});
 const stamp=[date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0'),String(date.getHours()).padStart(2,'0'),String(date.getMinutes()).padStart(2,'0'),String(date.getSeconds()).padStart(2,'0')].join('');const reportNo='EA-'+date.getFullYear()+'-'+stamp+'-'+String(list.length).padStart(3,'0');
 /* Журнал смешанный: паспорт перемотки формируется только когда в выборке
  * одни записи справочника обмотчика, иначе печатается протокол измерений. */
 if(list.length&&list.every(isWindingRecord))return buildWindingPassport({list,eq,cfg,dateText,timeText,reportNo,project:FILT||PROJ});
 const rows=list.map((x,i)=>`<section class="report-result-card"><header><span class="report-result-number">${i+1}</span><div class="report-result-heading"><b>${esc(x.n||'Расчёт без названия')}</b><span>${esc(entryTime(x)||'Дата не сохранена')} · <span>${esc(nm(x.p))}${x.eq?' · '+esc(eqName(x.eq)):''}</span></span></div></header><div class="report-result-grid"><div><h4>Исходные данные</h4>${renderInputList(x.inputs)}</div><div><h4>Результаты расчёта</h4>${renderOutputList(x)}</div></div>${x.catalog?`<div class="report-catalog"><h4>Выбранные данные каталога</h4>${renderCatalog(x)}</div>`:''}<div class="report-normative"><h4>Нормативная основа</h4>${renderNormative(x)}</div>${x.chartHtml?`<div class="report-result-chart"><h4>График</h4>${x.chartHtml}</div>`:''}</section>`).join('');
 const eqFields=eq?[['Объект / Equipment',[eq.tag,eq.name].filter(Boolean).join(' — ')],['Тип оборудования',eq.type],['Производитель / модель',eq.model],['Серийный номер / Serial No.',eq.serial],['Место / Location',eq.location],['Примечания',eq.notes]].filter(([,v])=>v!==undefined&&v!==null&&String(v).trim()!==''):[];
 const equipment=eqFields.map(([label,value])=>`<div class="report-field"><b>${esc(label)}:</b> ${esc(value)}</div>`).join('');
 const equipmentSection=equipment?`<h3>1. Идентификация оборудования / Equipment identification</h3><div class="report-meta">${equipment}</div>`:'';
 return `<article class="report-sheet"><div class="report-title"><div class="report-brand"><img src="src-web-extra/icon-180.png" alt="Логотип ElectroAssist"><div style="font-size:15px;font-weight:700;letter-spacing:.08em">ELECTROASSIST</div></div><h2 style="font-size:20px;margin-top:6px">ПРОТОКОЛ ИЗМЕРЕНИЙ И ИСПЫТАНИЙ</h2><div style="font-size:12px;font-weight:600">ИЗМЕРЕНИЯ И ИСПЫТАНИЯ</div><div class="report-muted" style="margin-top:6px">Инженерная форма отчёта</div></div>
 <div class="report-meta"><div class="report-field"><b>Номер протокола / Report No.:</b> ${esc(reportNo)}</div><div class="report-field"><b>Дата и время / Date &amp; time:</b> ${esc(dateText)} ${esc(timeText)}</div><div class="report-field"><b>Проект / Project:</b> ${esc(FILT||PROJ||'—')}</div><div class="report-field"><b>Записей в отчёте / Records:</b> ${list.length}</div></div>
 ${equipmentSection}
 <h3>2. Условия измерения / Test conditions</h3><div class="report-meta"><div class="report-field"><b>Температура окружающей среды / Ambient temperature:</b> <span contenteditable="true" class="report-edit" data-placeholder="введите значение" data-report-edit="ambient-temp"></span> °C</div><div class="report-field"><b>Температура оборудования / Equipment temperature:</b> <span contenteditable="true" class="report-edit" data-placeholder="введите значение" data-report-edit="equipment-temp"></span> °C</div><div class="report-field"><b>Относительная влажность / Relative humidity:</b> <span contenteditable="true" class="report-edit" data-placeholder="введите значение" data-report-edit="humidity"></span> %</div><div class="report-field"><b>Состояние оборудования / Equipment condition:</b> <span contenteditable="true" class="report-edit" data-placeholder="описание состояния" data-report-edit="condition"></span></div></div>
 <h3>3. Приборы / Test equipment</h3><div class="report-meta"><div class="report-field"><b>Прибор, модель, ID / Instrument:</b> <span contenteditable="true" class="report-edit" data-placeholder="модель и ID" data-report-edit="instrument"></span></div><div class="report-field"><b>Серийный номер / Serial No.:</b> <span contenteditable="true" class="report-edit" data-placeholder="серийный номер" data-report-edit="serial"></span></div><div class="report-field"><b>Калибровка / Calibration due or date:</b> <span contenteditable="true" class="report-edit" data-placeholder="дата/срок калибровки" data-report-edit="calibration"></span></div><div class="report-field"><b>Вспомогательные приборы / Other equipment:</b> <span contenteditable="true" class="report-edit" data-placeholder="приборы" data-report-edit="other-equipment"></span></div></div>
 <h3>4. Методика и критерии / Method and acceptance criteria</h3><div class="report-meta"><div class="report-field"><b>Методика / Procedure:</b> <span contenteditable="true" class="report-edit" data-placeholder="методика" data-report-edit="procedure"></span></div><div class="report-field"><b>Стандарт и редакция / Standard &amp; edition:</b> <span contenteditable="true" class="report-edit" data-placeholder="стандарт и редакция" data-report-edit="standard"></span></div><div class="report-field"><b>Критерий приёмки / Acceptance criterion:</b> <span contenteditable="true" class="report-edit" data-placeholder="критерий" data-report-edit="criterion"></span></div><div class="report-field"><b>Поправки / Corrections:</b> <span contenteditable="true" class="report-edit" data-placeholder="поправки и условия" data-report-edit="corrections"></span></div></div>
 <h3>5. Результаты измерений / Measurement results</h3><p class="report-section-note">Каждый расчёт оформлен отдельным блоком: параметры слева, результаты справа. Единицы отображаются однократно.</p><div class="report-result-list">${rows||'<p class="report-empty">Нет записей, соответствующих выбранным фильтрам / No records match current filters.</p>'}</div>
 <h3>6. Оценка и заключение / Evaluation and conclusion</h3><div class="report-field"><b>Оценка соответствия / Conformity:</b> <select class="report-conformity" data-report-conformity aria-label="Оценка соответствия"><option value="not-assessed" selected>Не оценивалось / Not assessed</option><option value="pass">Соответствует / Pass</option><option value="fail">Не соответствует / Fail</option></select><p class="report-muted">Выбирайте «Соответствует» или «Не соответствует» только при наличии утверждённых критериев приёмки и подтверждённых результатов.</p></div><div class="report-field" style="min-height:48px"><b>Заключение, отклонения и рекомендации / Conclusion, deviations and recommendations:</b><div contenteditable="true" class="report-edit report-sign" style="display:block;margin-top:5px" data-placeholder="Введите вывод, отклонения и рекомендации" data-report-edit="conclusion"></div></div>
 <h3>7. Ответственные лица / Sign-off</h3><table><tr><th>Выполнил / Performed by</th><th>Проверил / Reviewed by</th><th>Дата / Date</th></tr><tr><td class="report-sign"><span contenteditable="true" class="report-edit" data-placeholder="ФИО, подпись" data-report-edit="performed-by"></span></td><td class="report-sign"><span contenteditable="true" class="report-edit" data-placeholder="ФИО, подпись" data-report-edit="reviewed-by"></span></td><td class="report-sign"><span contenteditable="true" class="report-edit" data-placeholder="дата" data-report-edit="sign-date"></span></td></tr></table>
 <p class="report-muted">ElectroAssist ${esc(cfg.version||'1.2.12')} (${esc(cfg.year||2026)}). Данный документ — инженерный шаблон, а не официальный бланк IEC/ISO. Оценка соответствия действительна только при наличии применимого критерия, утверждённой методики и подтверждённых данных. Расчётные результаты не заменяют испытания, требуемые стандартом или производителем.</p></article>`;
}
function printProto(){
 const panel=$('#panel'); if(!panel)return;
 const html=buildReport(); const winding=filteredJournal().length>0&&filteredJournal().every(isWindingRecord); let d=document.getElementById('print');if(!d){d=document.createElement('div');d.id='print';document.body.appendChild(d)}d.innerHTML=html;
 panel.innerHTML=`<div class="report-actions"><button id="jback">← Вернуться в журнал</button><button class="p" id="jpngnow">Сохранить PNG</button><button id="jprintnow"${ANDROID_APP?' hidden':''}>Печать / сохранить PDF</button>${ANDROID_APP?'<button id="jsharenow">Поделиться текстом</button>':''}</div><div class="th">Предварительный просмотр ${winding?'паспорта перемотки: заполните модель, обмоточные данные, замеры и подписи':'протокола: заполните условия, приборы, методику, заключение и подписи'}. ${ANDROID_APP?'Можно сохранить страницы в PNG (папка Download) или передать заполненный текст через «Поделиться».':'Заполненный текст переносится в печатную форму / PDF; доступно сохранение PNG.'}</div><div id="jreport-note" class="th" role="status"></div><div id="report-preview">${html}</div>`;
}
function filteredJournal(){return JR.filter(x=>(!FILT||nm(x.p)===FILT)&&(!EFILT||x.eq===EFILT))}
function journalHeaders(){return ['Дата и время','Проект','Оборудование','Расчёт','Исходные данные','Результат','Нормативная основа']}
function journalRow(x){return [entryTime(x),nm(x.p),eqName(x.eq),x.n,(x.inputs||[]).map(a=>`${a.label}${a.unit?' ('+a.unit+')':''}: ${a.value}`).join(' | '),x.r+(x.catalog?' | Каталог: '+catalogText(x):''),normativeSummaryText(x.normative)]}
function exportCsv(){const list=filteredJournal();const q=x=>'"'+String(x??'').replace(/"/g,'""')+'"';return '\uFEFF'+[journalHeaders().map(q).join(';'),...list.map(x=>journalRow(x).map(q).join(';'))].join('\r\n')}
function exportTsv(){const list=filteredJournal(),q=x=>String(x??'').replace(/[\t\r\n]+/g,' ').trim();return [journalHeaders(),...list.map(journalRow)].map(row=>row.map(q).join('\t')).join('\r\n')}
function downloadCsv(){const blob=new Blob([exportCsv()],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='electroassist-journal.csv';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)}
function prepareReportExportRoot(){
 const preview=$('#report-preview'),printRoot=$('#print');
 if(!preview||!printRoot)return null;
 printRoot.innerHTML=preview.innerHTML;
 printRoot.querySelectorAll('[contenteditable]').forEach(el=>{
  if(el.matches('[data-report-edit]')&&!el.textContent.trim())el.textContent=el.dataset.placeholder||'Не указано';
  el.removeAttribute('contenteditable');el.removeAttribute('data-placeholder');el.style.outline='none';
 });
 return printRoot;
}
function journalReportCss(){
 const el=document.getElementById('journalReportStyle');
 return el?String(el.textContent||''):'';
}
function journalPngStamp(){
 const d=new Date(),p=n=>String(n).padStart(2,'0');
 return d.getFullYear()+p(d.getMonth()+1)+p(d.getDate())+'-'+p(d.getHours())+p(d.getMinutes())+p(d.getSeconds());
}
function buildReportPngPages(sourceSheet,container){
 const A4_W=794,A4_H=1123;
 const pages=[];
 function newPage(){
  const page=document.createElement('article');
  page.className='report-sheet report-png-page';
  page.style.cssText='width:'+A4_W+'px!important;max-width:none!important;min-height:'+A4_H+'px;box-sizing:border-box;margin:0;padding:28px!important;border:0!important;border-radius:0!important;background:#fff;color:#17202a;font:12px/1.45 Arial,sans-serif';
  container.appendChild(page);pages.push(page);return page;
 }
 let page=newPage();
 const blocks=[];
 Array.from(sourceSheet.children).forEach(child=>{
  if(child.classList&&child.classList.contains('report-result-list')){
   const items=Array.from(child.children);
   if(items.length)items.forEach(item=>blocks.push(item));else blocks.push(child);
  }else blocks.push(child);
 });
 blocks.forEach(block=>{
  const clone=block.cloneNode(true);
  page.appendChild(clone);
  if(page.scrollHeight>A4_H&&page.children.length>1){
   page.removeChild(clone);
   let carry=null;
   const last=page.lastElementChild;
   if(last&&last.tagName==='H3'){carry=last.cloneNode(true);page.removeChild(last);}
   page=newPage();
   if(carry)page.appendChild(carry);
   page.appendChild(clone);
  }
 });
 return pages;
}
async function saveJournalReportPng(btn){
 const preview=$('#report-preview'),note=$('#jreport-note');
 const api=window.EAPagePng;
 const source=preview?preview.querySelector('.report-sheet'):null;
 if(!source||!api||typeof api.saveElementsAsPng!=='function'){if(note)note.textContent='Сохранение PNG недоступно.';return}
 if(btn){btn.disabled=true;btn.textContent='Формирование PNG…'}
 if(note)note.textContent='Подготовка страниц…';
 const stage=document.createElement('div');
 stage.style.cssText='position:fixed;left:-20000px;top:0;width:794px;background:#fff;pointer-events:none;z-index:-1';
 document.body.appendChild(stage);
 try{
  const exportRoot=prepareReportExportRoot();
  const finalized=exportRoot?exportRoot.querySelector('.report-sheet'):source;
  const pages=buildReportPngPages(finalized,stage);
  const winding=/ПАСПОРТ ПЕРЕМОТКИ/i.test(source.textContent||'');
  const base=(winding?'electroassist-winding-passport-':'electroassist-protocol-')+journalPngStamp();
  const saved=await api.saveElementsAsPng(pages,{
   fileNameBase:base,
   css:journalReportCss(),
   transformClone:clone=>{
    clone.querySelectorAll('select').forEach(sel=>{
     const opt=sel.options&&sel.options[sel.selectedIndex],span=document.createElement('span');
     span.textContent=opt?String(opt.textContent||'').trim():'';
     span.style.cssText='display:inline-block;padding:4px 7px;border:1px solid #8793a1;border-radius:4px;background:#fff;color:#17202a';
     sel.replaceWith(span);
    });
    return clone;
   },
   onProgress:(i,total)=>{if(note)note.textContent='Формирование PNG: страница '+i+' из '+total+'…'}
  });
  if(note)note.textContent=api.describeSaved(saved,'Протокол PNG');
 }catch(err){if(note)note.textContent='Не удалось сохранить PNG: '+(err&&err.message||err)}
 finally{stage.remove();if(btn){btn.disabled=false;btn.textContent='Сохранить PNG'}}
}
document.addEventListener('change',e=>{if(e.target.matches('[data-report-conformity]')){e.target.querySelectorAll('option').forEach(o=>o.toggleAttribute('selected',o.value===e.target.value));}});
document.addEventListener('input',e=>{if(e.target.id==='jpn'){PROJ=e.target.value;try{localStorage.setItem('proj',PROJ)}catch(x){}}});
document.addEventListener('change',e=>{if(e.target.id==='jfl'){FILT=e.target.value;view()}else if(e.target.id==='jfeq'){EFILT=e.target.value;view()}else if(e.target.id==='jeq'){ACTIVE_EQ=e.target.value;saveEq();view()}});
document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;
if(b.id==='jr'){if(!cur||!document.querySelector('#res .dry-result')){alert('Сначала выполните расчёт и убедитесь, что результат отображён.');return}const outputsDetailed=readResultRows();let catalog=[];try{const C=window.EAResultBlocks;if(C&&typeof C.catalogSelection==='function')catalog=C.catalogSelection(document.querySelector('#res'));}catch(e){}let normative=null;try{const B=window.EAResultBlocks;normative=B?(typeof B.normativeForJournal==='function'?B.normativeForJournal(cur,cur.v):(typeof B.normativeFor==='function'?B.normativeFor(cur,cur.v):null)):null}catch(e){}const now=new Date(),entry={jid:'jr-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8),t:window.EAFormat?window.EAFormat.dateTime(now):now.toLocaleString('ru'),ts:now.toISOString(),n:cur.n,p:PROJ,r:resText(),eq:ACTIVE_EQ||'',id:cur.id,inputs:activeInputItems(cur),outputs:outputsDetailed.map(x=>`${x.label}: ${x.value}${x.unit?' '+x.unit:''}`),outputsDetailed,normative};if(catalog.length)entry.catalog=catalog;const chartBox=document.querySelector('#res .tool-chart'),visualBox=document.querySelector('#res .component-visual');if((chartBox||visualBox)&&document.getElementById('chartInJournal')?.checked){const parts=[];if(visualBox)parts.push(visualBox.outerHTML);if(chartBox)parts.push(chartBox.outerHTML);if(parts.length)entry.chartHtml=parts.join('');}JR.unshift(entry);if(!saveJr()){JR.shift();alert('Запись не сохранена: хранилище браузера недоступно или заполнено. Экспортируйте журнал и освободите место.');b.textContent='Не сохранено';return}b.textContent='Записано ✓'}
else if(b.id==='jl'){MODE='journal';view()}
else if(b.id==='jtj'){MODE='journal';view()}
else if(b.id==='jte'){MODE='equipment';view()}
else if(b.id==='jpr')printProto()
else if(b.id==='jprintnow'){const printRoot=prepareReportExportRoot();if(window.__TAURI__&&/Android/i.test(navigator.userAgent)&&window.eaShareReport){window.eaShareReport(printRoot,b)}else{window.print()}}
else if(b.id==='jsharenow'){const printRoot=prepareReportExportRoot();if(window.eaShareReport){window.eaShareReport(printRoot,b)}}
else if(b.id==='jpngnow'){saveJournalReportPng(b)}
else if(b.id==='jback'){view()}
else if(b.id==='jcp'){const t=exportTsv();if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(t).then(()=>b.textContent='Таблица скопирована ✓').catch(()=>showCsvFallback(t));else showCsvFallback(t)}
else if(b.id==='jcsv'){downloadCsv()}
else if(b.id==='jprof'){if(window.EAProtocols)window.EAProtocols.openProfiles()}
else if(b.id==='jprot'){const ids=[...document.querySelectorAll('[data-jpick]:checked')].map(x=>x.dataset.jpick);const entries=JR.filter(x=>ids.includes(String(x.jid??'')));if(!entries.length){alert('Отметьте одну или несколько записей журнала.');return}if(window.EAProtocols){if(window.EAProtocols.closeAll)window.EAProtocols.closeAll();window.EAProtocols.openLibrary({entries,universalOnly:true,fromJournal:true})}}
else if(b.dataset.jmake){const x=JR.find(e=>String(e.jid??'')===b.dataset.jmake);if(x&&window.EAProtocols){if(window.EAProtocols.closeAll)window.EAProtocols.closeAll();window.EAProtocols.openLibrary({entries:[x],universalOnly:true,fromJournal:true})}}
else if(b.dataset.jdelete!==undefined){const ix=JR.findIndex(x=>String(x.jid??'')===b.dataset.jdelete);if(ix<0){alert('Не удалось определить запись. Обновите журнал и повторите.');return}if(!confirm('Удалить только эту запись журнала?'))return;JR.splice(ix,1);saveJr();view()}
else if(b.id==='jc'){if(!armed){armed=setTimeout(()=>{armed=null;b.textContent='Очистить журнал'},4000);b.textContent='Точно очистить?'}else{clearTimeout(armed);armed=null;JR=[];saveJr();view()}}
else if(b.dataset.eqactive){ACTIVE_EQ=b.dataset.eqactive;saveEq();viewEquipment()}
else if(b.dataset.eqhistory){EFILT=b.dataset.eqhistory;FILT='';MODE='journal';view()}
else if(b.dataset.eqdelete){if(!confirm('Удалить карточку оборудования? Записи журнала сохранятся.'))return;EQ=EQ.filter(x=>x.id!==b.dataset.eqdelete);if(ACTIVE_EQ===b.dataset.eqdelete)ACTIVE_EQ='';saveEq();viewEquipment()}
});
function showCsvFallback(t){const old=$('#csvfallback');if(old)old.remove();const d=document.createElement('div');d.id='csvfallback';d.innerHTML='<p class="th">Скопируйте таблицу вручную (столбцы разделены табуляцией):</p><textarea readonly style="width:100%;height:180px"></textarea>';d.querySelector('textarea').value=t;$('#panel').appendChild(d)}
})();

/* Android WebView не умеет window.print(): протокол отдаём текстом через «Поделиться» / буфер обмена */
window.eaReportText=function(root){var out=[];(function walk(n){if(n.nodeType===3){var s=n.textContent.replace(/\s+/g,' ');if(s.trim())out.push(s);return}if(n.nodeType!==1)return;var tg=n.tagName.toUpperCase();if(tg==='SCRIPT'||tg==='STYLE'||tg==='SVG')return;if(tg==='TR'){var cells=[].slice.call(n.children).map(function(c){return c.textContent.replace(/\s+/g,' ').trim()}).filter(Boolean);if(cells.length)out.push('\u0001'+cells.join(' | ')+'\u0001');return}var big=/^(H[1-6]|SECTION|TABLE)$/.test(tg),line=/^(DIV|P|UL|OL|LI|HEADER|ARTICLE)$/.test(tg),m=big?'\u0002':line?'\u0001':' ';out.push(m);if(tg==='LI')out.push('• ');[].slice.call(n.childNodes).forEach(walk);out.push(m)})(root);return out.join('').replace(/[\u0001\u0002 \t]*[\u0001\u0002]+[\u0001\u0002 \t]*/g,function(x){return x.indexOf('\u0002')>=0?'\n\n':'\n'}).replace(/ {2,}/g,' ').replace(/ +([,.:;)%])/g,'$1').replace(/[ \t]*\n[ \t]*/g,'\n').trim()};
window.eaShareReport=async function(root,btn){var h=root.querySelector('h1,h2'),title=(h&&h.textContent.trim())||'Протокол ElectroAssist',text=window.eaReportText(root),note=document.getElementById('jshare-note');if(!note){note=document.createElement('div');note.id='jshare-note';note.className='th';var host=btn.closest('.report-actions')||btn.parentNode;host.insertAdjacentElement('afterend',note)}function say(m){note.textContent=m}try{if(navigator.share){await navigator.share({title:title,text:text});say('Готово: протокол передан в выбранное приложение.');return}}catch(e){if(e&&e.name==='AbortError')return}try{if(navigator.clipboard&&navigator.clipboard.writeText){await navigator.clipboard.writeText(text);say('Протокол скопирован в буфер обмена как текст. Вставьте его в заметки, почту или мессенджер.');return}}catch(e){}note.textContent='';var ta=document.createElement('textarea');ta.readOnly=true;ta.value=text;ta.rows=10;ta.style.cssText='width:100%;margin-top:8px';note.appendChild(document.createTextNode('Скопируйте текст протокола вручную (долгое нажатие, «Выбрать всё»):'));note.appendChild(ta);ta.focus();ta.select()};
