/* Таблица отходящих линий и автобалансировка фаз для расчёта «Перекос фаз».
 * Показывается только в phasebalance. Токи фаз считаются по таблице только в
 * режиме «по таблице линий»; в ручном режиме поля I1–I3 остаются источником.
 * Автобалансировка лишь предлагает переносы. Фазы меняются только по кнопке
 * «Применить»; одноступенчатая отмена хранит снимок таблицы. */
(function(){
 const ESC={'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'};
 const esc=value=>String(value??'').replace(/[&<>"]/g,ch=>ESC[ch]);
 const PHASES=[['L1','L1'],['L2','L2'],['L3','L3'],['3','3ф']];
 const style=document.createElement('style');
 style.textContent='.phase-lines{margin-top:14px;border:1px solid var(--bd);border-radius:10px;padding:12px}.phase-lines-head{display:grid;gap:4px;margin-bottom:8px}.phase-lines-head label{display:grid;gap:4px;font-size:13px;color:var(--mu)}.phase-lines-head select{width:100%;min-width:0;height:42px;padding:0 32px 0 10px;margin:0;border:1px solid var(--bd);border-radius:8px;background:var(--bg);color:var(--tx);font:inherit;font-size:13px;line-height:normal;box-sizing:border-box}.phase-lines-head .th{margin:0}.phase-lines-scroll{overflow-x:auto;margin:8px 0;border:1px solid var(--bd);border-radius:8px}.phase-lines-table{border-collapse:collapse;font-size:12px;min-width:720px;width:100%}.phase-lines-table th,.phase-lines-table td{border-bottom:1px solid var(--bd);padding:4px 5px;text-align:left;vertical-align:middle}.phase-lines-table thead th{background:var(--bg);font-weight:600;color:var(--mu);white-space:nowrap}.phase-lines-table tbody tr:last-child td{border-bottom:0}.phase-lines-table input,.phase-lines-table select{height:32px;padding:4px 6px;margin:0;border:1px solid var(--bd);border-radius:6px;background:var(--bg);color:var(--tx);font:inherit;width:100%;min-width:0}.phase-lines-table input[type="checkbox"]{width:auto;height:auto}.phase-lines-table tr.active{background:color-mix(in srgb,var(--ac) 8%,var(--sf))}.phase-lines-table tr.bad{background:color-mix(in srgb,var(--er) 9%,var(--sf))}.pl-num{color:var(--mu);text-align:right}.pl-calc{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}.pl-lock{text-align:center}.phase-lines-actions{display:flex;gap:8px;flex-wrap:wrap;margin:10px 0}.phase-lines-plan{margin:10px 0;border:1px solid var(--bd);border-left:4px solid var(--bd);border-radius:8px;padding:10px}.phase-lines-plan.warn{border-left-color:var(--wn)}.phase-lines-plan.ok{border-left-color:var(--ok)}.phase-lines-plan.bad{border-left-color:var(--er)}.phase-lines-plan .row{background:none;border:0;border-bottom:1px dashed var(--bd);padding:4px 0}.phase-lines-plan .row:last-of-type{border-bottom:0}.phase-lines-transfers{margin:6px 0 0;padding-left:18px;font-size:13px}.phase-lines-transfers li{margin:3px 0}.phase-lines-help{margin-top:12px;border:1px solid var(--bd);border-radius:10px;padding:8px 12px;font-size:13px}.phase-lines-help summary{cursor:pointer;color:var(--ac)}.phase-lines-help ul{margin:8px 0 0;padding-left:18px}.phase-lines-help li{margin:5px 0;color:var(--mu)}.phase-lines-help li b{color:var(--tx)}';
 document.head.appendChild(style);
 const state={activeId:'',pending:null,undo:null,lastToolId:''};
 let serial=0;
 const num=(v,d=2)=>typeof v==='number'&&Number.isFinite(v)?v.toLocaleString('ru',{maximumFractionDigits:d}):'—';
 const fmt=(v,d=2)=>num(Number(v),d);
 const parseNumber=text=>{const raw=String(text??'').trim();if(raw==='')return '';const value=Number(raw.replace(',','.'));return Number.isFinite(value)?value:raw};
 const showValue=value=>typeof value==='number'?String(value).replace('.',','):String(value??'');
 function applies(tool){return !!tool&&tool.id==='phasebalance'}
 function linesOf(tool){
  if(!Array.isArray(tool.v.lines))tool.v.lines=[];
  return tool.v.lines;
 }
 function newLine(){
  serial+=1;
  return{id:`line-${Date.now().toString(36)}-${serial}`,name:'',P:'',Ks:1,cos:0.95,ph:'L1',locked:false};
 }
 function activeIndex(tool){
  const lines=linesOf(tool);
  const index=lines.findIndex(line=>line.id===state.activeId);
  return index>=0?index:0;
 }
 function Uph(tool){
  const field=document.querySelector('#panel [data-k="Uph"]');
  const fromField=field?Number(String(field.value).replace(',','.')):NaN;
  if(Number.isFinite(fromField)&&fromField>0)return fromField;
  const fromState=Number(String(tool.v.Uph??'').replace(',','.'));
  return Number.isFinite(fromState)&&fromState>0?fromState:230;
 }
 function metricsFor(tool,lines=linesOf(tool)){
  return typeof phaseLinesMetrics==='function'?phaseLinesMetrics(lines,Uph(tool)):{error:'Расчётная функция линий недоступна.'};
 }
 function lineCurrent(line,UphValue){
  return typeof phaseLineMetrics==='function'?phaseLineMetrics(line,UphValue):{error:'Расчётная функция линии недоступна.'};
 }
 function rowClass(tool,index,result){
  const classes=[];
  if(index===activeIndex(tool))classes.push('active');
  if(result&&result.error)classes.push('bad');
  return classes.length?` class="${classes.join(' ')}"`:'';
 }
 function rowHtml(tool,line,index){
  const result=lineCurrent(line,Uph(tool)),isThree=String(line.ph)==='3';
  return `<tr data-phase-line data-line-id="${esc(line.id)}" data-line-index="${index}" data-line-number="${index+1}"${rowClass(tool,index,result)}>
   <td class="pl-num">${index+1}</td>
   <td><input type="text" data-line-field="name" autocomplete="off" value="${esc(line.name)}" aria-label="Назначение линии ${index+1}" placeholder="Например, розетки кухни"></td>
   <td><input type="text" inputmode="decimal" data-line-field="P" autocomplete="off" value="${esc(showValue(line.P))}" aria-label="Установленная мощность линии ${index+1}, кВт" placeholder="0"></td>
   <td><input type="text" inputmode="decimal" data-line-field="Ks" autocomplete="off" value="${esc(showValue(line.Ks))}" aria-label="Кс линии ${index+1}" title="Коэффициент спроса; можно ввести своё значение"></td>
   <td><input type="text" inputmode="decimal" data-line-field="cos" autocomplete="off" value="${esc(showValue(line.cos))}" aria-label="cosφ линии ${index+1}"></td>
   <td><select data-line-field="ph" aria-label="Фаза линии ${index+1}">${PHASES.map(([value,label])=>`<option value="${value}"${String(line.ph)===value?' selected':''}>${label}</option>`).join('')}</select></td>
   <td class="pl-calc" data-line-pcalc>${result.error?'—':fmt(result.Pcalc,3)+' кВт'}</td>
   <td class="pl-calc" data-line-current>${result.error?'—':fmt(result.I,2)+' А'}</td>
   <td class="pl-lock">${isThree?'<span title="Трёхфазная линия делится поровну и не переносится">—</span>':`<input type="checkbox" data-line-field="locked"${line.locked?' checked':''} aria-label="Не переносить линию ${index+1}" title="Заблокировать линию при автобалансировке">`}</td>
   <td><button type="button" data-line-remove="${esc(line.id)}" aria-label="Удалить линию ${index+1}" title="Удалить линию">×</button></td>
  </tr>`;
 }
 function tableHtml(tool){
  const lines=linesOf(tool);
  if(!lines.length)return '<p class="th">Линий пока нет. Нажмите «Добавить линию»: в строках задаются назначение, Pуст, Кс, cosφ и фаза.</p>';
  return `<div class="phase-lines-scroll"><table class="phase-lines-table"><thead><tr><th>№</th><th>Назначение</th><th>Pуст, кВт</th><th>Кс</th><th>cosφ</th><th>Фаза</th><th>Pрасч</th><th>Iрасч</th><th title="Заблокировать линию при автобалансировке">Не менять</th><th></th></tr></thead><tbody>${lines.map((line,index)=>rowHtml(tool,line,index)).join('')}</tbody></table></div>`;
 }
 function totalsHtml(tool){
  const lines=linesOf(tool),metrics=metricsFor(tool,lines);
  if(!lines.length)return'';
  if(metrics.error)return`<div class="row bad" role="alert"><span>Проверьте таблицу линий</span><b>${esc(metrics.error)}</b></div>`;
  return `<div class="row"><span>Линий: ${metrics.count} · ΣPуст · ΣPрасч · ΣQрасч</span><b>${fmt(metrics.Pinst,3)} кВт · ${fmt(metrics.P,3)} кВт · ${fmt(metrics.Q,3)} квар</b></div><div class="row"><span>Токи фаз по таблице</span><b>L1 ${fmt(metrics.I[0],2)} А · L2 ${fmt(metrics.I[1],2)} А · L3 ${fmt(metrics.I[2],2)} А</b></div>`;
 }
 function modeHint(tool){
  return String(tool.v.src||'manual')==='lines'
   ?'Токи фаз рассчитываются по таблице линий. Поля I1–I3 и cosφ скрыты.'
   :'Перекос считается по полям I1–I3 и cosφ. Таблица линий на результат не влияет.';
 }
 function planHtml(tool){
  if(!state.pending||state.pending.toolId!==tool.id)return'';
  const plan=state.pending.plan;
  if(plan.error)return`<div class="phase-lines-plan bad"><b>Балансировка не выполнена</b><div>${esc(plan.error)}</div></div>`;
  const row=(label,a,b)=>`<div class="row"><span>${esc(label)}</span><b>${esc(a)} → ${esc(b)}</b></div>`;
  const transfers=plan.transfers.length?`<ul class="phase-lines-transfers">${plan.transfers.map(item=>`<li><b>${esc(item.name)}</b>: ${esc(item.from)} → ${esc(item.to)}</li>`).join('')}</ul>`:'';
  const body=plan.improved
   ?row('Перекос до / после',fmt(plan.before.pct,1)+' %',fmt(plan.after.pct,1)+' %')+
    row('Токи фаз до',plan.before.I.map(x=>fmt(x,2)).join(' / ')+' А',plan.after.I.map(x=>fmt(x,2)).join(' / ')+' А')+
    row('Ток нейтрали',fmt(plan.before.IN,2)+' А',fmt(plan.after.IN,2)+' А')+
    `<div class="th">Предложено переносов: ${plan.transfers.length}. ${esc(plan.note)}</div>`+transfers
   :`<div class="row ok"><span>Распределение уже близко к оптимальному</span><b>переносы не предлагаются</b></div><div class="th">${esc(plan.note)}${plan.movableCount?' Заблокированные и трёхфазные линии остаются на месте.':''}</div>`;
  const actions=plan.improved?'<div class="phase-lines-actions"><button type="button" class="p" id="phaseBalanceApply">Применить переносы</button><button type="button" id="phaseBalanceCancel">Отменить</button></div>':'<div class="phase-lines-actions"><button type="button" id="phaseBalanceCancel">Понятно</button></div>';
  return `<div class="phase-lines-plan ${plan.improved?'warn':'ok'}"><b>Предложение балансировки</b>${body}${actions}</div>`;
 }
 function undoHtml(){return state.undo?'<div class="phase-lines-actions"><button type="button" id="phaseBalanceUndo">Вернуть фазы как было</button></div>':''}
 function helpHtml(){
  return `<details class="phase-lines-help"><summary>Как считается таблица линий</summary><ul><li><b>Pрасч = Pуст·Кс.</b> Кс — коэффициент спроса (для промышленности Ки·Км), проектный или справочный; универсальной нормы нет.</li><li><b>Qрасч = Pрасч·tg(arccos(cosφ)).</b></li><li><b>Однофазная линия:</b> I = Pрасч·1000/(Uф·cosφ).</li><li><b>Трёхфазная линия:</b> I = Pрасч·1000/(3·Uф·cosφ); мощность делится по 1/3 на фазы.</li><li><b>По фазам</b> суммируются P и Q, затем S = √(P² + Q²), I = S·1000/Uф, cosφ = P/S. Поэтому токи линий с разным cosφ нельзя просто складывать.</li><li>Автобалансировка минимизирует максимальный фазный ток. Точный перебор — до 12 однофазных незаблокированных линий; больше — жадный алгоритм с локальными перестановками и предупреждением.</li></ul><p class="th">Гармоники, импульсные блоки питания и пусковые токи отдельных линий в этой таблице не моделируются. Номиналы автоматов и кабелей не подбираются.</p></details>`;
 }
 function panel(tool){
  const lines=linesOf(tool),mode=String(tool.v.src||'manual');
  return `<section class="phase-lines" data-phase-lines><div class="phase-lines-head"><label>Источник токов фаз<select id="phaseLinesMode"><option value="manual"${mode==='manual'?' selected':''}>Вручную I1–I3</option><option value="lines"${mode==='lines'?' selected':''}>По таблице линий</option></select></label><p class="th">${esc(modeHint(tool))}</p></div><div class="phase-lines-totals" id="phaseLinesTotals">${totalsHtml(tool)}</div><div id="phaseLinesHost">${tableHtml(tool)}</div><div class="phase-lines-actions"><button type="button" id="phaseLineAdd">+ Добавить линию</button><button type="button" id="phaseBalancePropose"${lines.length?'':' disabled'}>Предложить распределение</button></div><div id="phaseLinesNotice" class="row" role="status" aria-live="polite">${lines.length?'':'Добавьте отходящие линии, чтобы рассчитать токи фаз и перекос.'}</div><div id="phaseBalanceResult">${planHtml(tool)}${undoHtml()}</div>${window.EADemandFactorReference?window.EADemandFactorReference.panel():''}${helpHtml()}</section>`;
 }
 function applyFieldVisibility(){
  if(typeof refreshFieldVisibility==='function')refreshFieldVisibility();
 }
 function mount(tool){
  if(!applies(tool))return;
  if(state.lastToolId!==tool.id){state.pending=null;state.undo=null;state.lastToolId=tool.id;state.activeId=''}
  const old=document.querySelector('#panel .phase-lines');
  if(old)old.remove();
  const results=document.querySelector('#res');
  if(!results)return;
  results.insertAdjacentHTML('afterend',panel(tool));
  applyFieldVisibility();
 }
 function renderTable(tool){
  const host=document.querySelector('#phaseLinesHost');
  if(host)host.innerHTML=tableHtml(tool);
  const totals=document.querySelector('#phaseLinesTotals');
  if(totals)totals.innerHTML=totalsHtml(tool);
 }
 function renderPlan(tool){
  const host=document.querySelector('#phaseBalanceResult');
  if(host)host.innerHTML=planHtml(tool)+undoHtml();
 }
 function notice(tool,message,kind=''){
  const el=document.querySelector('#phaseLinesNotice');
  if(!el)return;
  el.textContent=message;
  el.className='row'+(kind?' '+kind:'');
 }
 function collectLine(row){
  const get=name=>row.querySelector(`[data-line-field="${name}"]`);
  return{id:row.dataset.lineId,name:String(get('name')?.value||'').trim(),P:parseNumber(get('P')?.value),Ks:parseNumber(get('Ks')?.value),cos:parseNumber(get('cos')?.value),ph:String(get('ph')?.value||'L1'),locked:!!get('locked')?.checked};
 }
 function readRow(tool,row){
  const index=Number(row.dataset.lineIndex),line=collectLine(row);
  if(!Number.isInteger(index)||index<0||index>=linesOf(tool).length)return null;
  linesOf(tool)[index]=line;
  return line;
 }
 function updateRow(tool,row){
  const line=readRow(tool,row);
  if(!line)return;
  const result=lineCurrent(line,Uph(tool));
  const pcalc=row.querySelector('[data-line-pcalc]'),current=row.querySelector('[data-line-current]');
  if(pcalc)pcalc.textContent=result.error?'—':fmt(result.Pcalc,3)+' кВт';
  if(current)current.textContent=result.error?'—':fmt(result.I,2)+' А';
  row.classList.toggle('bad',!!result.error);
  const totals=document.querySelector('#phaseLinesTotals');
  if(totals)totals.innerHTML=totalsHtml(tool);
 }
 function refresh(tool){renderTable(tool);renderPlan(tool);applyFieldVisibility();const propose=document.querySelector('#phaseBalancePropose');if(propose)propose.disabled=!linesOf(tool).length;if(typeof window.calc==='function')window.calc()}
 function propose(tool){
  const lines=linesOf(tool);
  if(!lines.length){notice(tool,'Нет линий для балансировки.','warn');return}
  const plan=typeof balancePhaseLines==='function'?balancePhaseLines(lines,{Uph:Uph(tool)}):{error:'Расчётная функция балансировки недоступна.'};
  state.pending={toolId:tool.id,signature:JSON.stringify(lines),plan};
  renderPlan(tool);
  if(plan.error)notice(tool,plan.error,'bad');
  else if(plan.improved)notice(tool,`Предложение готово: ${plan.transfers.length} перенос(ов). Фазы не изменены до нажатия «Применить переносы».`,'warn');
  else notice(tool,'Распределение уже близко к оптимальному: переносы не предлагаются.','ok');
 }
 function applyPlan(tool){
  const pending=state.pending;
  if(!pending||pending.toolId!==tool.id){notice(tool,'Предложение устарело: нажмите «Предложить распределение» заново.','bad');return}
  if(pending.signature!==JSON.stringify(linesOf(tool))){state.pending=null;renderPlan(tool);notice(tool,'Таблица изменилась после расчёта предложения. Нажмите «Предложить распределение» заново.','bad');return}
  const plan=pending.plan;
  if(!plan.ok||!plan.improved||!plan.transfers.length){notice(tool,'Нет подтверждённых переносов для применения.','warn');return}
  state.undo=JSON.parse(JSON.stringify(linesOf(tool)));
  for(const line of linesOf(tool))if(plan.assignment[line.id])line.ph=plan.assignment[line.id];
  state.pending=null;
  refresh(tool);
  notice(tool,`Применено переносов: ${plan.transfers.length}. Фазы в таблице обновлены; при необходимости верните их кнопкой отмены.`,'ok');
 }
 function undo(tool){
  if(!state.undo){notice(tool,'Нет сохранённого предыдущего распределения.','warn');return}
  tool.v.lines=state.undo;
  state.undo=null;
  state.pending=null;
  refresh(tool);
  notice(tool,'Фазы возвращены к состоянию до применения переносов.','ok');
 }
 function removeLine(tool,id){
  const lines=linesOf(tool),index=lines.findIndex(line=>line.id===id);
  if(index<0)return;
  lines.splice(index,1);
  if(state.activeId===id)state.activeId=lines[0]?.id||'';
  state.pending=null;
  state.undo=null;
  refresh(tool);
 }
 document.addEventListener('click',event=>{
  if(!applies(cur))return;
  const tool=cur;
  const target=event.target;
  const remove=target.closest&&target.closest('[data-line-remove]');
  if(remove){event.preventDefault();removeLine(tool,remove.getAttribute('data-line-remove'));return}
  const row=target.closest&&target.closest('[data-phase-line]');
  if(row){state.activeId=row.dataset.lineId;document.querySelectorAll('#phaseLinesHost [data-phase-line]').forEach(item=>item.classList.toggle('active',item===row));return}
  const button=target.closest&&target.closest('button');
  if(!button)return;
  if(button.id==='phaseLineAdd'){
   event.preventDefault();
   const line=newLine();linesOf(tool).push(line);state.activeId=line.id;state.pending=null;state.undo=null;
   refresh(tool);
   notice(tool,'Линия добавлена. Заполните назначение, мощность, Кс, cosφ и фазу.','');
   const input=document.querySelector(`[data-line-id="${line.id}"] [data-line-field="P"]`);
   if(input)input.focus();
  }else if(button.id==='phaseBalancePropose'){event.preventDefault();propose(tool)}
  else if(button.id==='phaseBalanceApply'){event.preventDefault();applyPlan(tool)}
  else if(button.id==='phaseBalanceCancel'){event.preventDefault();state.pending=null;renderPlan(tool);notice(tool,'Предложение отменено; фазы не изменялись.','')}
  else if(button.id==='phaseBalanceUndo'){event.preventDefault();undo(tool)}
 });
 document.addEventListener('input',event=>{
  if(!applies(cur))return;
  const row=event.target.closest&&event.target.closest('[data-phase-line]');
  if(!row||!event.target.matches('[data-line-field]'))return;
  const tool=cur;
  if(event.target.matches('[data-line-field="locked"]'))return;
  updateRow(tool,row);
  if(String(tool.v.src||'manual')==='lines'&&typeof window.calc==='function')window.calc();
 });
 document.addEventListener('change',event=>{
  if(!applies(cur))return;
  const tool=cur;
  if(event.target.id==='phaseLinesMode'){
   tool.v.src=event.target.value==='lines'?'lines':'manual';
   if(tool.v.src==='lines'&&!linesOf(tool).length){const line=newLine();linesOf(tool).push(line);state.activeId=line.id}
   state.pending=null;
   refresh(tool);
   if(tool.v.src==='lines')notice(tool,'Токи фаз считаются по таблице линий.','');
   return;
  }
  const row=event.target.closest&&event.target.closest('[data-phase-line]');
  if(!row||!event.target.matches('[data-line-field]'))return;
  readRow(tool,row);
  if(event.target.matches('[data-line-field="ph"],[data-line-field="locked"]')){
   state.pending=null;
   const lock=row.querySelector('.pl-lock');
   if(lock)lock.innerHTML=String(row.querySelector('[data-line-field="ph"]')?.value)==='3'?'<span title="Трёхфазная линия делится поровну и не переносится">—</span>':`<input type="checkbox" data-line-field="locked"${row.querySelector('[data-line-field="locked"]')?.checked?' checked':''} aria-label="Не переносить линию" title="Заблокировать линию при автобалансировке">`;
   const totals=document.querySelector('#phaseLinesTotals');
   if(totals)totals.innerHTML=totalsHtml(tool);
   if(typeof window.calc==='function')window.calc();
  }
 });
 window.EAPhaseLines={applies,mount,panel,state};
})();
