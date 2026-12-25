/* Offline IEC 60364-5-52 reference (Annex B tables): search dialog and the "requirements applicable to this calculation" panel. */
(function(){
'use strict';
const root=typeof window!=='undefined'?window:globalThis;
const esc=s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const R=()=>root.EAIecReference||null;
const toolName=id=>{try{const list=typeof T!=='undefined'?T:(root.T||[]);const t=list.find(x=>x.id===id);return t?t.n:id}catch(e){return id}};
function paragraphsFor(toolId){const r=R();return r?r.paragraphs.filter(p=>p.tools.includes(toolId)):[]}
function tablesFor(toolId){const r=R();return r?r.tables.filter(t=>t.tools.includes(toolId)):[]}
function item(p){const head=p.t.length>150?p.t.slice(0,150).replace(/\s+\S*$/,'')+'…':p.t;
  const num=p.k==='n'?` <span class="pue-num">${esc('числовое требование')}</span>`:'';
  return `<details class="pue-item"><summary><b>${esc(p.n)}</b> ${esc(head)}${num}</summary><p>${esc(p.t)}</p></details>`}
function tableItem(t){return `<details class="pue-item"><summary><b>${esc('Таблица')} ${esc(t.id)}</b> ${esc(t.cap)}${t.impl?` <span class="pue-impl">${esc('реализована в расчёте')}</span>`:''}</summary><pre class="pue-table">${esc(t.rows.join('\n'))}</pre></details>`}
function panelHtml(tool,profile){
  if(profile!=='iec')return '';
  const r=R();if(!r||!tool)return '';
  const ps=paragraphsFor(tool.id),ts=tablesFor(tool.id);if(!ps.length&&!ts.length)return '';
  const sorted=ps.slice().sort((a,b)=>(a.k==='n'?0:1)-(b.k==='n'?0:1)||a.n.localeCompare(b.n,undefined,{numeric:true}));
  const shown=sorted.slice(0,60);
  const more=ps.length>shown.length?`; ${esc('показаны')} ${shown.length} ${esc('из')} ${ps.length}, ${esc('остальные — в справочнике «IEC»')}`:'';
  return `<details class="pue-panel"><summary><b>${esc('Требования IEC, применимые к этому расчёту')}</b> — ${ps.length} ${esc('пунктов')}, ${ts.length} ${esc('таблиц')}</summary>`
   +`<p class="norm-help">${esc(r.note)}</p>`
   +(ts.length?`<p class="pue-sub">${esc('Таблицы')}</p>${ts.slice(0,12).map(tableItem).join('')}`:'')
   +`<p class="pue-sub">${esc('Пункты (числовые — первыми')}${more}</p>${shown.map(item).join('')}</details>`}
function search(q,chapter,onlyNum,onlyBound){
  const r=R();if(!r)return [];const s=String(q||'').trim().toLowerCase();const words=s.split(/\s+/).filter(Boolean);
  let list=r.paragraphs.filter(p=>(!chapter||p.c===chapter)&&(!onlyNum||p.k==='n')&&(!onlyBound||p.tools.length));
  if(words.length)list=list.filter(p=>{const hay=(p.n+' '+p.t).toLowerCase();return words.every(w=>hay.includes(w))});
  return list}
function openIecReference(){
  const r=R();let d=document.getElementById('iecDialog');
  if(!d){d=document.createElement('dialog');d.id='iecDialog';d.className='norm-dialog pue-dialog';document.body.appendChild(d)}
  if(!r){d.innerHTML=`<form method="dialog"><h2>${esc('Справочник IEC')}</h2><p>${esc('Данные справочника не загружены.')}</p><button>${esc('Закрыть')}</button></form>`;d.showModal();return}
  d.innerHTML=`<form method="dialog"><div class="norm-head"><div><h2>${esc('Справочник IEC 60364-5-52, Приложение B')}</h2><p class="norm-help">${esc('Офлайн-сводка требований; рядом с пунктом указаны расчёты, к которым он относится.')} ${esc(r.note)}</p></div><button>${esc('Закрыть')}</button></div></form>
  <div class="pue-tools"><input type="search" id="iecQ" placeholder="${esc('Поиск: номер пункта или слова (например, 523 или «температура»')}"><select id="iecCh"><option value="">${esc('Все главы')}</option>${r.chapters.map(c=>`<option value="${esc(c.id)}">${esc(c.id)} ${esc(c.title)}</option>`).join('')}</select>
  <label><input type="checkbox" id="iecNum"> ${esc('только числовые')}</label><label><input type="checkbox" id="iecBound"> ${esc('только связанные с расчётами')}</label><label><input type="checkbox" id="iecTab"> ${esc('показать таблицы')}</label></div>
  <div id="iecOut"></div>`;
  const out=d.querySelector('#iecOut');
  const render=()=>{
   const q=d.querySelector('#iecQ').value,ch=d.querySelector('#iecCh').value,num=d.querySelector('#iecNum').checked,bound=d.querySelector('#iecBound').checked,tab=d.querySelector('#iecTab').checked;
   if(tab){const ts=r.tables.filter(t=>(!ch||t.c===ch)&&(!q.trim()||(t.id+' '+t.cap+' '+t.rows.join(' ')).toLowerCase().includes(q.trim().toLowerCase())));
    out.innerHTML=`<p class="norm-help">${esc('Таблиц')}: ${ts.length}${ts.length>80?` (${esc('показаны первые 80')})`:''}</p>${ts.slice(0,80).map(t=>tableItem(t)+(t.tools.length?`<p class="pue-tools-line">${esc('Расчёты')}: ${t.tools.map(i=>esc(toolName(i))).join('; ')}</p>`:'')).join('')}`;return}
   const list=search(q,ch,num,bound);
   out.innerHTML=`<p class="norm-help">${esc('Найдено пунктов')}: ${list.length}${list.length>60?` (${esc('показаны первые 60 — уточните запрос')})`:''}</p>`+list.slice(0,60).map(p=>item(p)+(p.tools.length?`<p class="pue-tools-line">${esc('Расчёты')}: ${p.tools.map(i=>esc(toolName(i))).join('; ')}</p>`:`<p class="pue-tools-line">${esc('Справочный пункт: отдельного расчёта нет')}</p>`)).join('')};
  for(const id of ['#iecQ','#iecCh','#iecNum','#iecBound','#iecTab'])d.querySelector(id).addEventListener(id==='#iecQ'?'input':'change',render);
  render();d.showModal();
}
root.EAIecReferenceView={open:openIecReference,panelHtml,search,paragraphsFor,tablesFor};
if(typeof module!=='undefined'&&module.exports)module.exports=root.EAIecReferenceView;
})();