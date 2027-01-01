/* ElectroAssist — numeric normative tables linked to calculations.
 *
 * Links the normative database to the calculation tools:
 *  - every tool gets the list of numeric tables that apply to it (shown on the calculation screen);
 *  - selected tools receive computed "reference from standard" rows (k factor, PE section,
 *    maximum disconnection time, economic current density, voltage factor c);
 *  - cable ampacity tables extracted into normative-extra-data.js are listed for cable tools.
 * Values are extracted from the standards; cross-checked values are labelled as such.
 */
(function(){
'use strict';
const root=typeof window!=='undefined'?window:globalThis;
if(typeof module==='object'&&typeof require==='function'){if(!root.EANormativeRegistry){try{require('./normative-registry.js')}catch(_){}}if(!root.EANormativeTables){try{require('./normative-tables.js')}catch(_){}}}
const REG=root.EANormativeRegistry||{};
const REVIEW='';
const TABLES=(root.EANormativeTables&&root.EANormativeTables.tables)||{};
const CROSS={
 'PUE-1.7.5':{ok:true,text:'значения сверены с независимым справочником — совпадают'},
 'PUE-1.7.7':{ok:true,text:'значения сверены с независимым справочником — совпадают'},
 'PUE-1.7.1':{ok:true,text:'времена 0,8/0,4/0,2/0,1 с совпадают с независимым справочником (ПУЭ 127/220/380 В ↔ IEC 120/230/400 В)'},
 'PUE-1.7.6':{ok:false,text:'сверено с независимым справочником: совпадает, кроме Cu/бутиловая резина — ПУЭ 166, справочник 168'}
};
// ---- lookups (return {value, source, review})
const src=(k,extra)=>`${TABLES[k].standard}, ${/^\d/.test(TABLES[k].table)||/^Table/.test(TABLES[k].table)?'табл. ':''}${TABLES[k].table}${extra?', '+extra:''}`;
function insIndex(ins){const s=String(ins||'PVC').toUpperCase();return s==='PVC'||s==='THERMOPLASTIC'?0:['XLPE','EPR','XLPE/EPR'].includes(s)?1:null}
function normApi(){return root.EANormative||null}
function kProtectiveInCable(mat,ins){const n=normApi();if(n&&typeof n.protectiveConductorK==='function'){const r=n.protectiveConductorK({profile:'pue',material:mat,place:'in',insulation:ins});if(r)return {value:r.value,source:src(r.tableId||'PUE-1.7.7',`${mat==='al'?'алюминий':'медь'}, ${String(ins||'PVC')}`)};if(insIndex(ins)==null)return null;}const i=insIndex(ins);if(i==null)return null;const row=TABLES['PUE-1.7.7'].rows[mat==='al'?1:0];return {value:row[i+1],source:src('PUE-1.7.7',`${mat==='al'?'алюминий':'медь'}, ${String(ins||'PVC')}`)}}
function peMinSection(S){S=Number(S);if(!(S>0))return null;const n=normApi();if(n&&typeof n.protectiveConductorMinSection==='function'){const r=n.protectiveConductorMinSection({profile:'pue',phaseSection:S});if(r)return {value:r.value,source:r.source};}if(S<=16)return {value:S,source:src('PUE-1.7.5','S ≤ 16 мм²: PE = S')};if(S<=35)return {value:16,source:src('PUE-1.7.5','16 < S ≤ 35 мм²: PE = 16 мм²')};return {value:S/2,source:src('PUE-1.7.5','S > 35 мм²: PE = S/2')}}
function tnDisconnectTime(U0){
 U0=Number(U0);if(!(U0>0))return null;
 const n=normApi(),t=n&&n.tableById?n.tableById('PUE-1.7.1'):TABLES['PUE-1.7.1'],r=t.rows,nom=[127,220,380];
 // Rows are nominal phase voltages; real network voltages (e.g. 230 V, 231 V of a 400 V system) are matched to the nominal row with a ±10 % tolerance.
 let i=nom.findIndex(x=>U0<=x*1.1+1e-9);if(i<0)i=3;
 const extra=`U0 = ${Math.round(U0)} В → строка «${r[i][0]}» (допуск ±10 % на номинал)`;
 const source=n&&n.tableSource?n.tableSource('PUE-1.7.1',extra):src('PUE-1.7.1',extra);
 return {value:r[i][1],source};
}
function economicDensity(mat,insClass,hours){
 const h=Number(hours);if(!Number.isFinite(h)||h<=1000)return null;
 const ci=h<=3000?1:h<=5000?2:3,base=insClass==='bare'?0:insClass==='paper'?2:4;
 const n=normApi(),t=n&&n.tableById?n.tableById('PUE-1.3.36'):TABLES['PUE-1.3.36'],row=t.rows[base+(mat==='al'?1:0)];
 const source=n&&n.tableSource?n.tableSource('PUE-1.3.36',row[0]):src('PUE-1.3.36',row[0]);
 return {value:row[ci],source};
}
function voltageFactorC(U,tol){U=Number(U);if(!(U>0))return null;if(U<=1000)return tol==='10'?{cmax:1.10,cmin:0.90,source:src('IEC60909-T1','НН, допуск ±10 %')}:{cmax:1.05,cmin:0.95,source:src('IEC60909-T1','НН, допуск ±6 %')};return {cmax:1.10,cmin:1.00,source:src('IEC60909-T1','ВН')}}

function extraTables(){const x=root.EAExtraTablesData;return x&&x.tables?x.tables:{}}
function ampacityTableList(){
 const p=activeProfile();if(p&&p!=='pue')return [];
 return Object.keys(TABLES).filter(k=>/^PUE-1\.3\./.test(k)&&TABLES[k].status==='transcribed').map(k=>{
  const rows=TABLES[k].rows;const sections=Array.isArray(rows)?rows.length:(rows&&typeof rows==='object'?Object.keys(rows).length:0);
  return {id:k,title:`${TABLES[k].standard} — табл. ${TABLES[k].table}: ${TABLES[k].title}`,sections};
 });
}
function activeProfile(){
 const TP=root.EANormativeToolProfiles;
 if(TP&&TP.activeProfile)return TP.activeProfile;
 const N=root.EANormative;return N&&N.state?N.state.profile:null;
}
const IEC_LIKE=['iec'];
// Tables are shown only for the active normative profile. ПУЭ-specific tables are replaced by the IEC-based equivalents for IEC.
const TABLE_PROFILE_MAP=(root.EANormativeTables&&root.EANormativeTables.profileMap)||{};
const PUE_MIN_USES=TABLE_PROFILE_MAP.pueMinUses||{};
const IEC_MAP=TABLE_PROFILE_MAP.pueToIec||{};
function mapIds(ids){const p=activeProfile(),out=[];for(const tid of ids){if(/^PUE-/.test(tid)){if(!p||p==='pue')out.push(tid);else if(IEC_LIKE.includes(p))out.push(...(IEC_MAP[tid]||[]))}else if(!p||IEC_LIKE.includes(p)||!/^IEC/i.test(tid)){out.push(tid)}}return [...new Set(out)]}
function linksFor(tool){
 const N=root.EANormative;
 if(N&&N.normativeClass){const cls=N.normativeClass(tool);if(cls==='norm-free'||cls==='gap')return []}
 // A standard-specific calculation must not show another standard's numeric
 // tables when the selected profile has no implemented table for it.
 const TP=root.EANormativeToolProfiles;
 if(TP&&TP.configFor&&TP.configFor(tool)){
  const cfg=TP.configFor(tool),id=TP.selectedProfile(tool,tool&&tool.v);
  if(!TP.isSupported(cfg,id))return [];
 }
 const id=String(tool&&tool.id||''),rec=(REG.tools||{})[id]||{},groups=rec.numericGroups||[],out=[];const seen=new Set();
 for(const gid of groups){const group=(REG.numericTableGroups||{})[gid];if(!group)continue;
  for(const tid of mapIds(group.ids||[])){if(seen.has(tid))continue;seen.add(tid);
   if(tid==='EXTRA-AMPACITY'){const items=ampacityTableList();if(items.length)out.push({kind:'ampacity-list',label:group.label,items})}
   else if(TABLES[tid])out.push({kind:'table',label:group.label,id:tid,table:TABLES[tid]})}}
 return out;
}
// ---- computed reference rows appended to selected tools
function noteFor(tid){const c=CROSS[tid];return c?` — ${c.text}`:''}
const IEC_NOTE='';
function kPhaseIEC(mat,ins,S){
 const s=String(ins||'PVC').toUpperCase(),i=s==='PVC'?(Number(S)>300?1:0):['XLPE','EPR','XLPE/EPR'].includes(s)?2:null;
 if(i==null)return null;
 const n=normApi(),t=n&&n.tableById?n.tableById('IEC-K-PHASE'):TABLES['IEC-K-PHASE'],row=t.rows[mat==='al'?1:0];
 const extra=`${mat==='al'?'алюминий':'медь'}, ${s}`;
 return {value:row[1+i],source:n&&n.tableSource?n.tableSource('IEC-K-PHASE',extra):src('IEC-K-PHASE',extra)};
}
function tnDisconnectTimeIEC(U0){
 U0=Number(U0);if(!(U0>0))return null;
 const n=normApi(),t=n&&n.tableById?n.tableById('IEC-TN-TIME'):TABLES['IEC-TN-TIME'],r=t.rows,nom=[120,230,400];
 let i=nom.findIndex(x=>U0<=x*1.1+1e-9);if(i<0)i=3;
 const extra=`U0 = ${Math.round(U0)} В → строка «${r[i][0]}» (допуск ±10 % на номинал)`;
 return {value:r[i][1],source:n&&n.tableSource?n.tableSource('IEC-TN-TIME',extra):src('IEC-TN-TIME',extra)};
}
function peMinSectionIEC(S){S=Number(S);if(!(S>0))return null;const n=normApi();if(n&&typeof n.protectiveConductorMinSection==='function'){const r=n.protectiveConductorMinSection({profile:'iec',phaseSection:S});if(r)return {value:r.value,source:r.source};}const v=S<=16?S:S<=35?16:S/2,d=S<=16?'S ≤ 16 мм²: PE = S':S<=35?'16 < S ≤ 35 мм²: PE = 16 мм²':'S > 35 мм²: PE = S/2';return {value:v,source:src('IEC-PE-SECTION',d)}}
function typedRow(kind,label,value,unit,status,code,extra){
 const API=root.EARow;
 if(API&&typeof API.typed==='function')return API.typed(kind,label,value,unit,status,code,extra||{});
 return [label,value,unit||'',status||'',Object.assign({kind,code:String(code||''),priority:0},extra&&typeof extra==='object'?extra:{})];
}
function extraRows(id,v,res){
 const rows=[],p=activeProfile(),pue=!p||p==='pue',iecLike=IEC_LIKE.includes(p);
 const U0=Number(v.ph)===3?Number(v.U)/Math.sqrt(3):Number(v.U);
 if(id==='cable_sizing_full'&&(pue||iecLike)){
  if(String(v.normMethod||'')==='pue-block-10kv'||/^pue-peat-/.test(String(v.normMethod||'')))return rows;
  const ins=v.insulation||'PVC';
  const sr=(res||[]).find(r=>/^(Выбранное сечение|Рекомендуемое сечение|Минимальное сечение)/.test(String(r[0]))&&typeof r[1]==='number'&&r[1]>0);
  const k=pue?kProtectiveInCable(v.mat,ins):kPhaseIEC(v.mat,ins,sr?sr[1]:0),user=Number(v.k);
  if(k){const diff=Number.isFinite(user)&&user>0&&Math.abs(user-k.value)/k.value>0.05;
   rows.push(typedRow('result',pue?'Справочный k по ПУЭ (жила в многожильном кабеле)':'Справочный k по IEC 60364-4-43',k.value,'А·√с/мм²',diff?'warn':'ok','cable.sizing.reference_k'));
   rows.push(typedRow('source','Источник справочного k',k.source+(pue?noteFor('PUE-1.7.7')+'. Табл. 1.7.7 относится к защитному проводнику, входящему в многожильный кабель; перенос на фазную жилу — по IEC 60364-4-43 / ГОСТ Р 50571.4.43 (начальная и конечная температуры совпадают)':IEC_NOTE)+(diff?`. Введённое вручную k=${user} отличается более чем на 5 %`:''),'',diff?'warn':'','cable.source.reference_k'))}
  const t=pue?tnDisconnectTime(U0):tnDisconnectTimeIEC(U0);
  if(t){rows.push(typedRow('result',pue?'Справочное макс. время отключения TN по ПУЭ':'Справочное макс. время отключения TN по IEC 60364-4-41',t.value,'с','','cable.sizing.tn_time'));rows.push(typedRow('source','Источник времени отключения',t.source+(pue?noteFor('PUE-1.7.1'):IEC_NOTE),'','','cable.source.tn_time'))}
  if(pue&&t)rows.push(typedRow('note','Область применения времени отключения TN','Значение по табл. 1.7.1 при U0 ≈ 230 В (0,4 с) относится к конечным цепям (п. 1.7.79); для распределительных цепей допускается до 5 с. Уточните назначение линии перед применением.','','warn','cable.note.tn_scope'));
  if(pue&&v.pueMinUse&&v.pueMinUse!=='none'&&PUE_MIN_USES[v.pueMinUse]){const minUse=PUE_MIN_USES[v.pueMinUse],row=TABLES['PUE-2.1.1'].rows[minUse[0]],minRef=typeof minUse[2]==='string'&&minUse[2]?minUse[2]:'табл. 2.1.1 (п. 2.1.14)',mn=row[v.mat==='al'?2:1];
   if(typeof mn!=='number')rows.push(typedRow('error','Наименьшее сечение по ПУЭ: '+minRef,'Для выбранного назначения алюминиевые жилы не допускаются (в таблице нет значения)','','bad','cable.sizing.min_section_standard'));
   else{rows.push(typedRow('result','Наименьшее сечение по ПУЭ: '+minRef+' для «'+row[0]+'»',mn,'мм²','','cable.sizing.min_section_standard'));
    if(sr){const ok=sr[1]>=mn;rows.push(typedRow('result','Сечение с учётом наименьшего по ПУЭ',Math.max(sr[1],mn),'мм²',ok?'ok':'warn','cable.sizing.min_section_adjusted'));if(!ok)rows.push(typedRow('result','Проверка наименьшего сечения','Расчётное сечение меньше наименьшего допустимого по ПУЭ: принять не менее '+mn+' мм²','','warn','cable.sizing.min_section_check'))}}}
  const pe=sr?(pue?peMinSection(sr[1]):peMinSectionIEC(sr[1])):null;
  if(pe){rows.push(typedRow('result',pue?'Справочное наименьшее сечение PE по ПУЭ':'Справочное наименьшее сечение PE по IEC 60364-5-54',Number(pe.value.toFixed(2)),'мм²','','cable.sizing.reference_pe'));rows.push(typedRow('source','Источник сечения PE',pe.source+(pue?noteFor('PUE-1.7.5'):IEC_NOTE)+` (для фазного сечения ${sr[1]} мм²)`,'','','cable.source.pe_section'))}
  if(pe&&Number(v.cores)===3)rows.push(typedRow('note','Примечание по PE трёхжильного кабеля',`В трёхжильном кабеле защитный проводник PE выполняется отдельно (отдельной жилой/проводником или бронёй/оболочкой). Справочное сечение PE ${Number(pe.value.toFixed(2))} мм² относится к PE, а не к фазной жиле; проверьте конструкцию кабеля и систему заземления.`,'','warn','cable.note.pe_three_core'));
 }
 if(id==='cable_protect'&&(pue||iecLike)){const k=pue?kProtectiveInCable(v.mat,'PVC'):kPhaseIEC(v.mat,'PVC',0),k2=pue?kProtectiveInCable(v.mat,'XLPE'):kPhaseIEC(v.mat,'XLPE',0);if(k&&k2){rows.push(typedRow('result',pue?'Справочные k по ПУЭ (в кабеле): ПВХ / XLPE-EPR':'Справочные k по IEC 60364-4-43: ПВХ / XLPE-EPR',`${k.value} / ${k2.value}`,'А·√с/мм²','','cable.protect.reference_k'));rows.push(typedRow('source','Источник справочных k',k.source+(pue?noteFor('PUE-1.7.7'):IEC_NOTE),'','','cable.protect.source_k'))}}
 if(id==='cablesc'){if(iecLike){const c=voltageFactorC(v.U,'6');if(c){rows.push(typedRow('result','Справочный коэффициент c по IEC 60909-0: c max / c min',`${c.cmax} / ${c.cmin}`,'','','cable.sc.voltage_factor_c'));rows.push(typedRow('source','Источник c',c.source+`. Применить c max к U для максимального, c min — для минимального тока КЗ`,'','','cable.sc.source_c'))}}
  const t=pue?tnDisconnectTime(v.U):iecLike?tnDisconnectTimeIEC(v.U):null;if(t)rows.push(typedRow('result',pue?'Справочное макс. время отключения TN по ПУЭ':'Справочное макс. время отключения TN по IEC 60364-4-41',t.value,'с','','cable.sc.tn_time'))}
 if((id==='busbar'||id==='busbarcalc')&&pue){const e=economicDensity(v.mat,'bare',4000);if(e){rows.push(typedRow('result','Справочная экономическая плотность тока (более 3000 до 5000 ч/год)',e.value,'А/мм²','','busbar.reference_economic_density'));rows.push(typedRow('source','Источник',e.source,'','','busbar.source_economic_density'))}}
 return rows;
}

function renderTable(t){const hasRowHead=t.rows.some(r=>Array.isArray(r)&&r.length>t.columns.length);const th=`<tr>${hasRowHead?'<th></th>':''}${t.columns.map(c=>`<th>${esc(c)}</th>`).join('')}</tr>`;const tr=t.rows.map(r=>`<tr>${r.map(x=>`<td>${esc(x)}</td>`).join('')}</tr>`).join('');return `<table class="norm-link-table"><thead>${th}</thead><tbody>${tr}</tbody></table>`}
function esc(s){return String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))}
function crossNotes(L){const items=L.filter(l=>l.kind==='table'&&CROSS[l.id]).map(l=>`<li>табл. ${esc(l.table.table)}: ${esc(CROSS[l.id].text)}</li>`);return items.length?`<p><b>Сверка с независимым источником:</b></p><ul>${items.join('')}</ul>`:''}
function libraryTableLink(standard,table){
 const R=root.EALibraryReader;if(!R||typeof R.linkHtml!=='function')return '';
 const value=String(standard||'').trim(),prefix=value.split(',')[0].trim();
 return R.linkHtml({aliases:Array.from(new Set([prefix,value].filter(Boolean))),table},'Открыть таблицу в библиотеке');
}
function renderBody(tool){
 const L=linksFor(tool);if(!L.length)return '';
 const parts=L.map(l=>{if(l.kind==='ampacity-list')return `<p><b>${esc(l.label)}</b> (значения встроены в «Способ прокладки по выбранному нормативу»):</p><ul>${l.items.map(i=>`<li>${esc(i.title)} ${libraryTableLink('ПУЭ',String(i.id||'').replace(/^PUE-/,''))}</li>`).join('')}</ul>`;
  return `<p><b>${esc(l.label)}</b> — ${esc(l.table.standard)}, табл. ${esc(l.table.table)}: ${esc(l.table.title)} ${libraryTableLink(l.table.standard,l.table.table)}</p>${renderTable(l.table)}`}).join('');
 return parts+crossNotes(L);
}
function renderHtml(tool){
 const body=renderBody(tool);if(!body)return '';
 return `<details class="norm-numeric-links"><summary><b>Числовые нормативные таблицы, подключённые к расчёту</b></summary>${body}</details>`;
}
const api={CROSS,kPhaseIEC,tnDisconnectTimeIEC,peMinSectionIEC,TABLES,linksFor,extraRows,renderBody,renderHtml,kProtectiveInCable,peMinSection,tnDisconnectTime,economicDensity,voltageFactorC,ampacityTableList,REVIEW};
root.EANormativeLinks=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})();
