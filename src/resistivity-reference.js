/* Справочник удельного сопротивления при 20 °C.
 * Панель показывается только в расчётах, где есть поле ρ в Ом·мм²/м.
 * Клик по материалу или значению подставляет ρ (а для известных металлов — α)
 * в поля текущей формы; значения не подменяют паспорт конкретного материала. */
(function(){
 const UNIT='Ом·мм²/м';
 const ESC={'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'};
 const esc=value=>String(value??'').replace(/[&<>"]/g,ch=>ESC[ch]);
 const GROUPS=[
  {title:'1. Чистые и технические металлы',rows:[
   {name:'Серебро',vals:[['0,0159','0.0159'],['0,0164','0.0164']],pick:'0.0159',alpha:'0.0038',note:'Наивысшая электропроводность среди обычных металлов'},
   {name:'Медь отожжённая',vals:[['0,0172','0.0172'],['0,0175','0.0175']],pick:'0.01724',pickLabel:'0,01724',alpha:'0.00393',note:'Эталон для расчётов медных проводников'},
   {name:'Медь твёрдотянутая',vals:[['0,0177','0.0177'],['0,0180','0.0180']],pick:'0.0177',alpha:'0.00393',note:'Сопротивление выше, чем у отожжённой меди'},
   {name:'Золото',vals:[['0,022','0.022'],['0,024','0.024']],pick:'0.024',alpha:'0.0034',note:'Контактные покрытия'},
   {name:'Алюминий',vals:[['0,0265','0.0265'],['0,0283','0.0283']],pick:'0.0280',pickLabel:'0,0280',alpha:'0.00403',note:'Зависит от чистоты и состояния'},
   {name:'Магний',vals:[['0,044','0.044'],['0,046','0.046']],pick:'0.044',note:'Лёгкий конструкционный металл'},
   {name:'Вольфрам',vals:[['0,052','0.052'],['0,056','0.056']],pick:'0.056',alpha:'0.0045',note:'Высокотемпературные элементы'},
   {name:'Молибден',vals:[['0,053','0.053'],['0,057','0.057']],pick:'0.053',note:'Электроды и высокотемпературные детали'},
   {name:'Цинк',vals:[['0,059','0.059'],['0,062','0.062']],pick:'0.059',note:'Покрытия и сплавы'},
   {name:'Никель',vals:[['0,069','0.069'],['0,100','0.100']],pick:'0.07',pickLabel:'0,07',alpha:'0.006',note:'Зависит от чистоты'},
   {name:'Железо',vals:[['0,097','0.097'],['0,100','0.100']],pick:'0.1',alpha:'0.005',note:'Чистое железо'},
   {name:'Платина',vals:[['0,105','0.105'],['0,110','0.110']],pick:'0.106',alpha:'0.00392',note:'Термометрия и электроды'},
   {name:'Олово',vals:[['0,110','0.110'],['0,120','0.120']],pick:'0.11',note:'Припои и покрытия'},
   {name:'Тантал',vals:[['0,13','0.13'],['0,16','0.16']],pick:'0.13',note:'Специальные коррозионностойкие детали'},
   {name:'Свинец',vals:[['0,20','0.20'],['0,22','0.22']],pick:'0.20',note:'Аккумуляторные материалы'},
   {name:'Родий',vals:[['0,044','0.044'],['0,047','0.047']],pick:'0.044',note:'Специальные покрытия'},
   {name:'Иридий',vals:[['0,05','0.05'],['0,06','0.06']],pick:'0.05',note:'Редкий металл'},
   {name:'Палладий',vals:[['0,10','0.10'],['0,11','0.11']],pick:'0.10',note:'Контактные материалы'},
   {name:'Хром',vals:[['0,13','0.13'],['0,20','0.20']],pick:'0.13',note:'Зависит от состояния и чистоты'},
   {name:'Ртуть (жидкая)',vals:[['≈0,96','0.96']],pick:'0.96',note:'Токсичный металл; справочное значение'}
  ]},
  {title:'2. Конструкционные и электротехнические сплавы',rows:[
   {name:'Латунь',vals:[['0,06','0.06'],['0,08','0.08']],pick:'0.07',alpha:'0.0015',note:'Медь и цинк'},
   {name:'Бронза',vals:[['0,035','0.035'],['0,10','0.10']],pick:'0.035',note:'Различные составы бронз'},
   {name:'Фосфористая бронза',vals:[['0,08','0.08'],['0,12','0.12']],pick:'0.08',note:'Пружинящие контакты'},
   {name:'Мельхиор',vals:[['0,30','0.30'],['0,50','0.50']],pick:'0.30',note:'Медно-никелевые сплавы'},
   {name:'Никелин',vals:[['0,39','0.39'],['0,45','0.45']],pick:'0.39',note:'Резистивный сплав'},
   {name:'Манганин',vals:[['0,42','0.42'],['0,48','0.48']],pick:'0.43',alpha:'0.000002',note:'Шунты и точные резисторы'},
   {name:'Константан',vals:[['0,45','0.45'],['0,52','0.52']],pick:'0.49',alpha:'0.00002',note:'Резисторы и термопары'},
   {name:'Нихром общий',vals:[['1,0','1.0'],['1,4','1.4']],pick:'1.1',note:'Нагревательные элементы'},
   {name:'Нихром Х20Н80',vals:[['1,08','1.08'],['1,13','1.13']],pick:'1.10',pickLabel:'1,10',alpha:'0.0004',note:'Нагревательные элементы'},
   {name:'Фехраль Х23Ю5',vals:[['1,30','1.30'],['1,40','1.40']],pick:'1.30',note:'Жаростойкий нагрев'},
   {name:'Фехраль Х23Ю5Т',vals:[['1,34','1.34'],['1,45','1.45']],pick:'1.34',note:'Жаростойкий нагрев'},
   {name:'Хромаль',vals:[['1,3','1.3'],['1,5','1.5']],pick:'1.3',note:'Жаростойкие сплавы'},
   {name:'Нержавеющая сталь',vals:[['0,60','0.60'],['0,80','0.80']],pick:'0.70',note:'Зависит от марки'},
   {name:'Углеродистая сталь',vals:[['0,10','0.10'],['0,20','0.20']],pick:'0.15',alpha:'0.004',note:'Зависит от состава и обработки'}
  ]},
  {title:'3. Специальные и экзотические материалы',rows:[
   {name:'Платинородий PtRh 90/10',vals:[['≈0,18','0.18'],['0,20','0.20']],pick:'0.18',note:'Термопары типа S'},
   {name:'Платинородий PtRh 87/13',vals:[['≈0,19','0.19'],['0,21','0.21']],pick:'0.19',note:'Термопары типа R'},
   {name:'Платинородий PtRh 70/30',vals:[['≈0,30','0.30'],['0,35','0.35']],pick:'0.30',note:'Термопары типа B'},
   {name:'Хромель',vals:[['≈0,65','0.65'],['0,75','0.75']],pick:'0.65',note:'Положительный электрод термопары K'},
   {name:'Алюмель',vals:[['≈0,29','0.29'],['0,33','0.33']],pick:'0.29',note:'Отрицательный электрод термопары K'},
   {name:'Графит',vals:[['10','10'],['60','60']],pick:'10',note:'Сильно зависит от сорта и направления'},
   {name:'Электродный углерод',vals:[['5','5'],['100','100']],pick:'5',note:'Зависит от структуры и плотности'},
   {name:'Кремний',vals:[],note:'Не фиксировано: зависит от легирования и температуры'},
   {name:'Германий',vals:[],note:'Не фиксировано: полупроводниковый материал'},
   {name:'Сверхпроводники',vals:[],note:'ρ → 0 ниже Tc; нужны критическая температура, поле и плотность тока'}
  ]},
  {title:'4. Расчётные значения для проводников',rows:[
   {name:'Медь мягкая ММ',vals:[['0,01724','0.01724']],pick:'0.01724',alpha:'0.00393',note:'Расчётное значение'},
   {name:'Медь твёрдая МТ',vals:[['0,0177','0.0177'],['0,0180','0.0180']],pick:'0.0177',alpha:'0.00393',note:'Твёрдотянутая проволока'},
   {name:'Алюминий мягкий АМ',vals:[['0,0280','0.0280']],pick:'0.0280',alpha:'0.00403',note:'Расчётный ориентир'},
   {name:'Алюминий твёрдый АТ',vals:[['0,0283','0.0283']],pick:'0.0283',alpha:'0.00403',note:'Твёрдая проволока'},
   {name:'Алюминий для ВЛ',vals:[['≤0,028264','0.028264']],pick:'0.028264',note:'Верхняя граница из исходника со ссылкой на ГОСТ 839-2019'},
   {name:'Алюминиевый сплав Aldrey',vals:[['≈0,0325','0.0325'],['0,0335','0.0335']],pick:'0.0325',note:'Зависит от состава'},
   {name:'CCA',vals:[],note:'Нет универсального значения: нужно знать состав и геометрию жилы'}
  ]}
 ];
 function fieldWithUnit(tool){return Array.isArray(tool&&tool.f)?tool.f.find(field=>field[3]===UNIT):null}
 function applies(tool){return !!fieldWithUnit(tool)}
 function customOption(tool){
  const mat=Array.isArray(tool&&tool.f)?tool.f.find(field=>field[0]==='mat'):null;
  return !!(mat&&Array.isArray(mat[4])&&mat[4].some(opt=>opt[0]==='custom'));
 }
 function valueButton(row,text,value,display){
  const alpha=row.alpha?` data-rho-alpha="${row.alpha}"`:'';
  return `<button type="button" class="rho-pick" data-rho-insert="${value}" data-rho-label="${esc(row.name)}" data-rho-display="${esc(display??text)}"${alpha}>${esc(text)}</button>`;
 }
 function rowHtml(row){
  const name=row.pick?valueButton(row,row.name,row.pick,row.pickLabel||String(row.pick).replace('.',',')):esc(row.name);
  const values=(row.vals||[]).length?row.vals.map(([label,value])=>valueButton(row,label,value)).join(' – '):'—';
  return `<tr><td>${name}</td><td class="rho-values">${values}</td><td>${esc(row.note)}</td></tr>`;
 }
 function panel(tool){
  const field=fieldWithUnit(tool);
  if(!field)return'';
  const label=field[1]||'Удельное сопротивление';
  const hasAlpha=Array.isArray(tool.f)&&tool.f.some(item=>item[0]==='alpha');
  const workTemp=/рабочей температуре/.test(String(label));
  const groups=GROUPS.map(group=>`<h4>${esc(group.title)}</h4><div class="rho-table-wrap"><table><tr><th>Материал</th><th>ρ, ${UNIT}</th><th>Примечание</th></tr>${group.rows.map(rowHtml).join('')}</table></div>`).join('');
  return `<details class="rho-ref" id="rhoReference"><summary>Справочник удельного сопротивления (20 °C): подставить в «${esc(label)}»</summary><p class="th">Нажмите материал или значение, чтобы подставить ρ в поле «${esc(label)}»${customOption(tool)?'; материал переключится на «Свой материал»':''}. ${hasAlpha?'Для известных металлов вместе с ρ подставляется α; если α отсутствует, задайте TCR по проверенному источнику.':'Поле α в этом расчёте не используется.'}${workTemp?' Поле задаёт ρ при рабочей температуре: значение 20 °C при необходимости пересчитайте по температурному коэффициенту.':''}</p><div id="rhoInsertNotice" class="row" role="status" aria-live="polite"></div>${groups}<p class="th">Значения приведены при 20 °C, единица 1 Ом·мм²/м = 1 мкОм·м. Диапазоны с «≈» ориентировочные. Если поле требует ρ при рабочей температуре, примените температурную поправку. Справочник не заменяет паспорт конкретной марки и действующие нормативы.</p></details>`;
 }
 function apply(button){
  const panelEl=document.querySelector('#panel');
  if(!panelEl)return;
  const rho=panelEl.querySelector('[data-k="rho"]');
  if(!rho)return;
  const value=button.getAttribute('data-rho-insert');
  if(!value)return;
  const mat=panelEl.querySelector('[data-k="mat"]');
  let matSwitched=false;
  if(mat&&[...mat.options].some(option=>option.value==='custom')&&mat.value!=='custom'){
   mat.value='custom';
   mat.dispatchEvent(new Event('change',{bubbles:true}));
   matSwitched=true;
  }
  const alpha=button.getAttribute('data-rho-alpha'),alphaField=panelEl.querySelector('[data-k="alpha"]');
  let alphaApplied=false;
  if(alpha&&alphaField){alphaField.value=alpha;alphaField.dispatchEvent(new Event('input',{bubbles:true}));alphaApplied=true}
  rho.value=value;
  rho.dispatchEvent(new Event('input',{bubbles:true}));
  const notice=panelEl.querySelector('#rhoInsertNotice');
  if(notice){
   const name=button.getAttribute('data-rho-label')||'материал',shown=button.getAttribute('data-rho-display')||value;
   let message=`Подставлено: ${name}, ρ = ${shown} ${UNIT}`;
   if(alphaApplied)message+=`, α = ${alpha.replace('.',',')} 1/°C`;
   else if(alphaField)message+='; α не изменён — проверьте TCR по источнику';
   if(matSwitched)message+='. Материал переключён на «Свой материал»';
   notice.textContent=message+'.';
   notice.className='row ok';
  }
 }
 const style=document.createElement('style');
 style.textContent='.rho-ref{margin:14px 0;border:1px solid var(--bd);border-radius:10px;padding:10px}.rho-ref summary{cursor:pointer;font-weight:600}.rho-ref table{width:100%;border-collapse:collapse;font-size:13px;margin:6px 0 10px}.rho-ref td,.rho-ref th{border:1px solid var(--bd);padding:5px 7px;text-align:left;vertical-align:top}.rho-ref h4{font-size:14px;margin:12px 0 4px}.rho-values{white-space:nowrap}.rho-pick{background:none;border:0;padding:0;margin:0;color:#2563eb;text-decoration:underline;cursor:pointer;font:inherit}.rho-pick:hover,.rho-pick:focus-visible{color:#1d4ed8}';
 document.head.appendChild(style);
 document.addEventListener('click',event=>{const button=event.target.closest&&event.target.closest('[data-rho-insert]');if(!button)return;event.preventDefault();apply(button)});
 window.EAResistivityReference={applies,panel,groups:GROUPS};
})();
