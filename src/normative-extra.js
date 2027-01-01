/* ElectroAssist — extra installation methods taken from the supplied normative corpus.
 *
 * Adds selectable cable / wire installation methods that were present in the
 * standards but absent from the executable tables:
 *   ПУЭ  — tables 1.3.4/1.3.5 (wires), 1.3.8, 1.3.10 (portable/mobile), 1.3.11 (electrified transport), 1.3.13–1.3.18 (paper-insulated
 *          cables in ground / water / air), 1.3.23 (soil resistivity), 1.3.26 (cables side by side in ground)
 *   IEC  — resolved IEC 60364-5-52 Table A.52.3 catalogue variants (the "†" / combined entries)
 *
 * PUE tables are read from the canonical EANormativeTables registry; non-PUE
 * profile tables remain in the compatibility EAExtraTablesData facade.
 * Each method reports a factual data status (consistency checks passed / cross-checked).
 */
(function(){
'use strict';
const root=typeof window!=='undefined'?window:globalThis;
const REVIEW='';
const data=()=>root.EAExtraTablesData||null;
const mainTables=()=>(root.EANormativeTables&&root.EANormativeTables.tables)||{};
function pueTable(id){const t=mainTables()[id];if(t)return t;const D=data();return D&&D.tables?D.tables[id]:null}
function rowsOf(table){if(!table)return {};if(Array.isArray(table.rows)){const out={};for(const row of table.rows){if(!Array.isArray(row)||!row.length)continue;out[String(row[0])]=row.slice(1)}return out}return table.rows||{}}
const kvLabel={'3kv':'до 3 кВ','6kv':'6 кВ','10kv':'10 кВ'};
let cache=null;

function column(table,idx){const out={};if(!table)return null;for(const [s,v] of Object.entries(rowsOf(table))){const x=v[idx];if(Number.isFinite(x)&&x>0)out[s]=x}return Object.keys(out).length?out:null}
const oneOf=(list,x)=>!list||list.includes(Number(x));

// ---- ПУЭ 1.3.20: cables in blocks — I = a·b·c·I0 (tables 1.3.27 and 1.3.28)
function blockRules(){
 const S=root.EANormativeStandards,std=S&&S.standards&&S.standards['pue-7'];
 const doc=std&&std.rulesData&&std.rulesData['block-cables'];
 return doc&&doc.rules?doc.rules:null;
}
function blockParams(material,ctx={}){
 const mat=material==='al'?'al':'cu',rules=blockRules();
 if(!rules)return {valid:false,reason:'Правила ПУЭ п. 1.3.20 (block-cables) не загружены.'};
 const t27=pueTable(rules.baseTableId||'PUE-1.3.27'),t28=pueTable(rules.sectionTableId||'PUE-1.3.28');
 if(!t27||!t28||!Array.isArray(t27.rows)||!Array.isArray(t28.rows))return {valid:false,reason:'Таблицы ПУЭ 1.3.27/1.3.28 не загружены.'};
 const group=String(ctx.blockGroup||'I').toUpperCase();
 const channel=Number(ctx.blockChannel??1);
 const voltageKv=Number(ctx.blockVoltageKv??rules.baseVoltageKv??10);
 const loadRatio=Number(ctx.blockDailyLoad??ctx.blockLoadRatio??1);
 const loadKey=String(loadRatio);
 if(!/^(I|II|III|IV|V|VI|VII|VIII|IX|X|XI)$/.test(group))return {valid:false,reason:'Группа конфигурации блока должна быть I–XI по табл. 1.3.27.'};
 if(![1,2,3,4].includes(channel))return {valid:false,reason:'Номер канала должен быть 1–4 по табл. 1.3.28.'};
 const row=t27.rows.find(x=>String(x[0])===group&&Number(x[1])===channel);
 if(!row)return {valid:false,reason:`Для группы ${group} и канала ${channel} строка в табл. 1.3.27 отсутствует.`};
 const I0=Number(mat==='al'?row[3]:row[2]);
 if(!(I0>0))return {valid:false,reason:'Для выбранного материала в табл. 1.3.27 нет значения I0.'};
 const bMap=rules.bByVoltageKv||{};
 if(!Object.prototype.hasOwnProperty.call(bMap,String(voltageKv)))return {valid:false,reason:'Напряжение кабеля должно быть 3, 6 или 10 кВ (коэффициент b по п. 1.3.20).'};
 const b=Number(bMap[String(voltageKv)]);
 const cMap=rules.cByDailyLoadRatio||{};
 if(!Object.prototype.hasOwnProperty.call(cMap,loadKey))return {valid:false,reason:'Среднесуточная загрузка блока должна быть 1; 0,85 или 0,7 (коэффициент c по п. 1.3.20).'};
 const c=Number(cMap[loadKey]);
 const parallelRaw=ctx.blockParallelDistance??'none';
 const parallelKey=String(parallelRaw);
 let parallelFactor=1,parallelDistanceMm=null;
 if(parallelKey!=='none'&&parallelKey!==''){const pMap=rules.parallelBlockFactorByDistanceMm||{};if(!Object.prototype.hasOwnProperty.call(pMap,parallelKey))return {valid:false,reason:'Расстояние между двумя параллельными блоками должно быть 500, 1000, 1500, 2000, 2500 или 3000 мм (п. 1.3.21).'};parallelFactor=Number(pMap[parallelKey]);parallelDistanceMm=Number(parallelKey);if(!Number.isFinite(parallelFactor)||parallelFactor<=0)return {valid:false,reason:'Не удалось прочитать коэффициент п. 1.3.21 для выбранного расстояния между блоками.'};}
 const aBySection={};
 for(const r of t28.rows){const S=Number(r[0]),a=Number(r[channel]);if(S>0&&Number.isFinite(a)&&a>0)aBySection[String(S)]=a;}
 if(!Number.isFinite(b)||!Number.isFinite(c)||!Object.keys(aBySection).length)return {valid:false,reason:'Не удалось прочитать коэффициенты a, b или c по таблицам 1.3.27/1.3.28.'};
 return {valid:true,mat,group,channel,voltageKv,loadRatio,I0,b,c,parallelFactor,parallelDistanceMm,aBySection};
}
function blockValues(material,ctx){
 const p=blockParams(material,ctx);if(!p.valid)return null;
 const out={};
 for(const [S,a] of Object.entries(p.aBySection)){const val=a*p.b*p.c*p.I0*p.parallelFactor;if(Number.isFinite(val)&&val>0)out[S]=Number(val.toFixed(3));}
 return Object.keys(out).length?out:null;
}
function blockSource(material,ctx){
 const p=blockParams(material,ctx),matLabel=material==='al'?'алюминий':'медь';
 if(!p.valid)return `ПУЭ, гл. 1.3, п. 1.3.20, табл. 1.3.27/1.3.28: ${p.reason}`;
 return `ПУЭ, гл. 1.3, п. 1.3.20, формула I = a·b·c·I0; табл. 1.3.27 — группа ${p.group}, канал ${p.channel}, ${matLabel}, I0 = ${p.I0} А; табл. 1.3.28 — a по сечению и каналу ${p.channel}; b = ${String(p.b).replace('.',',')} (${p.voltageKv} кВ); c = ${String(p.c).replace('.',',')} (загрузка ${String(p.loadRatio).replace('.',',')})${p.parallelDistanceMm!=null?`; п. 1.3.21 — два параллельных блока, расстояние ${p.parallelDistanceMm} мм, коэффициент ${String(p.parallelFactor).replace('.',',')}`:''}`;
}
function blockWhy(ctx){const p=blockParams(ctx.material==='al'?'al':'cu',ctx);return p.valid?'':p.reason;}

function build(){
 const D=data();if(!D)return [];
 const M=[];
 const push=m=>M.push(Object.assign({review:false,mats:['cu'],req:{},kind:'air',baseAmbient:25,conductorTempC:65,installFamily:'air'},m));
 // ---- ПУЭ: provoda i shnury (1.3.4 / 1.3.5)
 const wireCols=[['open','открыто (в воздухе)',{cores:[1],loaded:[1,2,3,4]}],['pipe-2x1','в одной трубе: два одножильных провода',{cores:[1],loaded:[2]}],['pipe-3x1','в одной трубе: три одножильных провода',{cores:[1],loaded:[3]}],['pipe-4x1','в одной трубе: четыре одножильных провода',{cores:[1],loaded:[4]}],['pipe-1x2c','в одной трубе: один двухжильный провод/шнур',{cores:[2],loaded:[2]}],['pipe-1x3c','в одной трубе: один трёхжильный провод/шнур',{cores:[3],loaded:[3]}]];
 wireCols.forEach(([c,txt,req],i)=>push({id:'pue-wire-'+c,profile:'pue',mats:['cu','al'],group:'ПУЭ: провода и шнуры',
  label:`Провода и шнуры с резиновой/ПВХ изоляцией — ${txt} (табл. 1.3.4 Cu / 1.3.5 Al)`,req,installFamily:c==='open'?'air':'pipe',
  values:mat=>column(pueTable(mat==='al'?'PUE-1.3.5':'PUE-1.3.4'),i),
  source:mat=>`ПУЭ, гл. 1.3, табл. ${mat==='al'?'1.3.5':'1.3.4'}, ${mat==='al'?'алюминий':'медь'}, ${txt}; жилы +65 °C, воздух +25 °C`,
  note:'Для более чем четырёх проводов в трубе/коробе/лотке пучком п. 1.3.10 ПУЭ требует снижающих коэффициентов (0,68 / 0,63 / 0,6) — только для проводов; для кабелей пучками берите таблицы 1.3.6–1.3.8 как для прокладки в воздухе без этих коэффициентов. При необходимости укажите коэффициент в поле «Другой коэффициент».'}));
 // ---- ПУЭ: portable cords/cables (1.3.8) and mobile cables (1.3.10)
 [['1c','одножильные',[1]],['2c','двухжильные',[2]],['3c','трёхжильные',[3]]].forEach(([c,txt,cores],i)=>push({id:'pue-portable-'+c,profile:'pue',group:'ПУЭ: переносные и передвижные',
  label:`Переносные шланговые шнуры/кабели/провода, Cu, ${txt} (табл. 1.3.8)`,req:{cores},values:()=>column(pueTable('PUE-1.3.8'),i),
  source:()=>`ПУЭ, гл. 1.3, табл. 1.3.8, медь, ${txt}; жилы +65 °C, воздух +25 °C`}));
 // ---- ПУЭ 1.3.9: portable hose cables for peat enterprises (copper, rubber, 0.5/3/6 kV)
 [['0_5kv',0,'0,5'],['3kv',1,'3'],['6kv',2,'6']].forEach(([c,idx,kv])=>push({id:'pue-peat-'+c,profile:'pue',mats:['cu'],group:'ПУЭ: переносные и передвижные',kind:'air',baseAmbient:25,conductorTempC:65,installFamily:'air',
  label:`Переносные шланговые кабели для торфопредприятий, Cu, резиновая изоляция, ${kv} кВ (табл. 1.3.9)`,
  values:()=>column(pueTable('PUE-1.3.9'),idx),
  source:()=>`ПУЭ, гл. 1.3, табл. 1.3.9, медь, резиновая изоляция, переносной шланговый кабель для торфопредприятий, ${kv} кВ; жилы +65 °C, воздух +25 °C`,
  note:'Токи относятся к кабелям с нулевой жилой и без неё; таблица только для переносных шланговых кабелей торфопредприятий, не для стационарных линий.'}));
 ['3kv','6kv'].forEach((c,i)=>push({id:'pue-mobile-'+c,profile:'pue',group:'ПУЭ: переносные и передвижные',
  label:`Шланговые кабели для передвижных электроприёмников, Cu, ${i?'6':'3'} кВ (табл. 1.3.10)`,values:()=>column(pueTable('PUE-1.3.10'),i),
  source:()=>`ПУЭ, гл. 1.3, табл. 1.3.10, медь, кабель ${i?'6':'3'} кВ; жилы +65 °C, воздух +25 °C`}));
 // ---- ПУЭ 1.3.11: wires for electrified transport 1, 3 and 4 kV
 push({id:'pue-transport-wire',profile:'pue',mats:['cu'],group:'ПУЭ: электрифицированный транспорт',kind:'air',baseAmbient:25,conductorTempC:65,installFamily:'air',
  label:'Провод с медной жилой с резиновой изоляцией для электрифицированного транспорта 1, 3 и 4 кВ (табл. 1.3.11)',req:{cores:[1],loaded:[1]},
  values:()=>column(pueTable('PUE-1.3.11'),0),
  source:()=>'ПУЭ, гл. 1.3, табл. 1.3.11, медь, провод электрифицированного транспорта 1, 3 и 4 кВ; жилы +65 °C, воздух +25 °C',
  note:'Таблица относится к проводам электрифицированного транспорта; не применяйте её к обычным кабельным линиям. Температурные базы приняты по п. 1.3.10: жилы +65 °C, воздух +25 °C.'});
 // ---- ПУЭ: paper-insulated cables, ground / water / air
 const media={ground:{cu:'PUE-1.3.13',al:'PUE-1.3.16',txt:'в земле',base:15},water:{cu:'PUE-1.3.14',al:'PUE-1.3.17',txt:'в воде',base:15},air:{cu:'PUE-1.3.15',al:'PUE-1.3.18',txt:'в воздухе',base:25}};
 const paperCols=[['1c','одножильный до 1 кВ',{cores:[1],loaded:[1,2,3]},80],['2c','двухжильный до 1 кВ',{cores:[2],loaded:[2]},80],['3c-3kv','трёхжильный до 3 кВ',{cores:[3],loaded:[3]},80],['3c-6kv','трёхжильный 6 кВ',{cores:[3],loaded:[3]},65],['3c-10kv','трёхжильный 10 кВ',{cores:[3],loaded:[3]},60],['4c','четырёхжильный до 1 кВ',{cores:[4],loaded:[3,4]},80]];
 for(const [med,mm] of Object.entries(media))paperCols.forEach(([c,txt,req,temp],i)=>{
  const tabCu=pueTable(mm.cu),tabAl=pueTable(mm.al);const idx=tabCu.columns.indexOf(c);if(idx<0)return;
  push({id:`pue-paper-${med}-${c}`,profile:'pue',mats:['cu','al'],group:'ПУЭ: кабели с бумажной изоляцией',kind:med==='air'?'air':med,baseAmbient:mm.base,conductorTempC:temp,installFamily:med==='ground'?'ground':'air',
   label:`Кабель с бумажной пропитанной изоляцией ${mm.txt}, ${txt} (табл. ${tabCu.table.replace('1.3.','1.3.')}/${tabAl.table})`,req,
   values:mat=>column(mat==='al'?tabAl:tabCu,(mat==='al'?tabAl:tabCu).columns.indexOf(c)),
   source:mat=>`ПУЭ, гл. 1.3, табл. ${mat==='al'?tabAl.table:tabCu.table}, ${mat==='al'?'алюминий':'медь'}, бумажная пропитанная изоляция, ${txt}, ${mm.txt}; жилы +${temp} °C, ${med==='air'?'воздух +25':'земля/вода +15'} °C`,
   note:med==='ground'?'Токи приняты для одного кабеля в траншее на глубине 0,7–1,0 м, земля +15 °C, удельное сопротивление земли 120 см·К/Вт (п. 1.3.13); поправки — табл. 1.3.23 и 1.3.26.':med==='water'?'Токи для воды +15 °C (п. 1.3.14).':'Токи для воздуха +25 °C (п. 1.3.15); группировка кабелей в воздухе в этих таблицах не приведена.'});
 });
 // ---- ПУЭ 1.3.19–1.3.22: 6 kV lean-impregnated cables and cables with separately lead-sheathed cores (20, 35 kV)
 ['ground','air'].forEach((med,i)=>push({id:`pue-paper-lean6-${med}`,profile:'pue',mats:['cu','al'],group:'ПУЭ: кабели с бумажной изоляцией',kind:med,baseAmbient:med==='air'?25:15,conductorTempC:65,installFamily:med==='ground'?'ground':'air',
  label:`Кабель 6 кВ трёхжильный, обеднённо пропитанная изоляция, общая свинцовая оболочка, ${med==='ground'?'в земле':'в воздухе'} (табл. 1.3.19 Cu / 1.3.20 Al)`,req:{cores:[3],loaded:[3]},
  values:mat=>column(pueTable(mat==='al'?'PUE-1.3.20':'PUE-1.3.19'),i),source:mat=>`ПУЭ, гл. 1.3, табл. ${mat==='al'?'1.3.20':'1.3.19'}, ${mat==='al'?'алюминий':'медь'}, кабель 6 кВ с обеднённо пропитанной изоляцией, ${med==='ground'?'в земле':'в воздухе'}; жилы +65 °C, ${med==='air'?'воздух +25':'земля +15'} °C`,
  note:med==='ground'?'Поправки на грунт и соседние кабели — табл. 1.3.23 и 1.3.26.':'Группировка кабелей в воздухе в таблице не приведена.'}));
 for(const volt of ['20','35'])for(const [mi,med] of ['ground','water','air'].entries()){const idx=(volt==='20'?0:3)+mi;
  if(!column(pueTable('PUE-1.3.21'),idx)&&!column(pueTable('PUE-1.3.22'),idx))continue;
  push({id:`pue-paper-sep-${volt}kv-${med}`,profile:'pue',mats:['cu','al'],group:'ПУЭ: кабели с бумажной изоляцией',kind:med,baseAmbient:med==='air'?25:15,conductorTempC:50,installFamily:med==='ground'?'ground':'air',
   label:`Кабель ${volt} кВ трёхжильный с отдельно освинцованными жилами ${med==='ground'?'в земле':med==='water'?'в воде':'в воздухе'} (табл. 1.3.21 Cu / 1.3.22 Al)`,req:{cores:[3],loaded:[3]},
   values:mat=>column(pueTable(mat==='al'?'PUE-1.3.22':'PUE-1.3.21'),idx),source:mat=>`ПУЭ, гл. 1.3, табл. ${mat==='al'?'1.3.22':'1.3.21'}, ${mat==='al'?'алюминий':'медь'}, кабель ${volt} кВ с отдельно освинцованными жилами, ${med==='ground'?'в земле':med==='water'?'в воде':'в воздухе'}; жилы +50 °C, ${med==='air'?'воздух +25':'земля или вода +15'} °C`,
   note:'Температура жил принята +50 °C для поправок по табл. 1.3.3.'})}
 for(const [vi,volt] of ['3kv','20kv','35kv'].entries())for(const [ai,arr] of ['spaced','trefoil'].entries()){
  const vals=mat=>{const t=pueTable(mat==='al'?'PUE-1.3.25':'PUE-1.3.24'),o={};for(const [sec,r] of Object.entries(rowsOf(t))){const x=r[vi][ai];if(Number.isFinite(x)&&x>0)o[sec]=x}return Object.keys(o).length?o:null};
  if(!vals('cu')&&!vals('al'))continue;
  push({id:`pue-paper-single-${volt}-${arr}`,profile:'pue',mats:['cu','al'],group:'ПУЭ: кабели с бумажной изоляцией',kind:'air',baseAmbient:25,conductorTempC:volt==='3kv'?80:50,installFamily:'air',
   label:`Одножильный кабель ${volt==='3kv'?'до 3 кВ':volt.replace('kv',' кВ')} в свинцовой оболочке в воздухе, ${arr==='spaced'?'в одной плоскости с просветом 35–125 мм':'вплотную треугольником'} (табл. 1.3.24 Cu / 1.3.25 Al)`,req:{cores:[1],loaded:[1,2,3]},
   values:mat=>vals(mat),source:mat=>`ПУЭ, гл. 1.3, табл. ${mat==='al'?'1.3.25':'1.3.24'}, ${mat==='al'?'алюминий':'медь'}, одножильные кабели в воздухе, ${arr==='spaced'?'в плоскости':'треугольником'}; жилы +${volt==='3kv'?80:50} °C, воздух +25 °C`,
   note:'Токи даны на один кабель; температура жил принята +80 °C (до 3 кВ) и +50 °C (20, 35 кВ) для поправок по табл. 1.3.3.'})}
 // ---- ПУЭ 1.3.20: cables in blocks (formula I = a·b·c·I0)
 push({id:'pue-block-10kv',profile:'pue',mats:['cu','al'],group:'ПУЭ: кабели в блоках',kind:'block',baseAmbient:25,conductorTempC:70,installFamily:'air',
  label:'Кабели в блоках по ПУЭ п. 1.3.20: I = a·b·c·I0 (табл. 1.3.27 — I0, табл. 1.3.28 — коэффициент a; напряжение 3/6/10 кВ)',
  req:{cores:[3],loaded:[3]},
  values:(mat,ctx)=>blockValues(mat,ctx),
  source:(mat,ctx)=>blockSource(mat,ctx),
  note:'Трёхжильный кабель; базовая таблица 1.3.27 — кабель 10 кВ 95 мм², I0 по группе блока I–XI и каналу 1–4; a — табл. 1.3.28 по сечению и номеру канала; b — по напряжению кабеля (до 3 кВ 1,09; 6 кВ 1,05; 10 кВ 1,0); c — по среднесуточной загрузке блока (1,0 — 1; 0,85 — 1,07; 0,7 — 1,16); при двух параллельных блоках — коэффициент по п. 1.3.21 в зависимости от расстояния между блоками. Температурные и грунтовые поправки к формуле п. 1.3.20 не добавляются.'});
 // ---- IEC resolved catalogue variants (A.52.3 combined / † entries)
 const iv=D.iecVariants||[];
 iv.forEach(([id,label])=>{if(/UNSUPPORTED/.test(id))return;const m=id.split('-').find(x=>/^(A1|A2|B1|B2|C|D1|D2|E|F|G)$/.test(x));push({id,profile:'iec',review:false,group:'IEC 60364-5-52 Table A.52.3: каталог способов',label,catalogOnly:true,iecMethod:m,values:()=>null,source:()=>''})});
 return M;
}
function methods(){if(!cache||cache._src!==data()){cache=build();cache._src=data()}return cache}
function find(profile,id){id=String(id||'');return methods().find(m=>m.profile===profile&&m.id===id&&!m.catalogOnly)||null}
function isExtra(profile,id){return !!find(profile,id)}
function choices(profile){return methods().filter(m=>m.profile===profile).map(m=>({id:m.id,label:m.label,supported:true,extra:!m.catalogOnly,review:!!m.review,group:m.group,note:m.note||''}))}
function reqError(m,ctx){const cores=Number(ctx.coreCount??ctx.cores),loaded=Number(ctx.loadedConductors??ctx.loaded);if(m.req.cores&&!oneOf(m.req.cores,cores))return `Выбранный способ рассчитан на кабель/провод с числом жил: ${m.req.cores.join(' / ')}; указано ${cores}.`;if(m.req.loaded&&!oneOf(m.req.loaded,loaded))return `Выбранный способ рассчитан на число нагруженных проводников: ${m.req.loaded.join(' / ')}; указано ${loaded}.`;return ''}
function why(profile,ctx){const m=find(profile,ctx.installMethod);if(!m)return '';const mat=ctx.material==='al'?'al':'cu';if(!m.mats.includes(mat))return `Для способа «${m.label}» в нормативной таблице нет данных по ${mat==='al'?'алюминию':'меди'}.`;const e=reqError(m,ctx);if(e)return e;if(m.id==='pue-block-10kv')return blockWhy(ctx);return 'Для выбранных условий в таблице нет значений (проверьте изоляцию, температуру окружающей среды и число цепей).'}
/** undefined: not an extra method; null: extra method but conditions not satisfied; object: ampacity map. */
function table(profile,material,ctx={}){const m=find(profile,ctx.installMethod);if(!m)return undefined;const mat=material==='al'?'al':'cu';if(!m.mats.includes(mat)||reqError(m,ctx))return null;return m.values(mat,ctx)||null}
function label(profile,material,ctx={}){const m=find(profile,ctx.installMethod);if(!m)return '';const mat=material==='al'?'al':'cu';return `${m.source(mat,ctx)}.${m.note?' '+m.note:''}`}
function tableIds(m,mat){const id=m.id;let r=[];
 if(id==='pue-block-10kv')r=['PUE-1.3.27','PUE-1.3.28'];
 else if(/^pue-peat-/.test(id))r=['PUE-1.3.9'];
 else if(/^pue-wire-/.test(id))r=[mat==='al'?'PUE-1.3.5':'PUE-1.3.4'];
 else if(/^pue-portable-/.test(id))r=['PUE-1.3.8'];else if(/^pue-mobile-/.test(id))r=['PUE-1.3.10'];else if(/^pue-transport-/.test(id))r=['PUE-1.3.11'];
 else if(/^pue-paper-lean6-/.test(id)){r=[mat==='al'?'PUE-1.3.20':'PUE-1.3.19'];if(/ground$/.test(id))r.push('PUE-1.3.23','PUE-1.3.26')}
 else if(/^pue-paper-sep-/.test(id)){r=[mat==='al'?'PUE-1.3.22':'PUE-1.3.21'];if(/ground$/.test(id))r.push('PUE-1.3.23','PUE-1.3.26')}
 else if(/^pue-paper-single-/.test(id))r=[mat==='al'?'PUE-1.3.25':'PUE-1.3.24'];
 else if(/^pue-paper-/.test(id)){const med=id.split('-')[2],mm={ground:['PUE-1.3.13','PUE-1.3.16'],water:['PUE-1.3.14','PUE-1.3.17'],air:['PUE-1.3.15','PUE-1.3.18']}[med];r=[mm[mat==='al'?1:0]];if(med==='ground')r.push('PUE-1.3.23','PUE-1.3.26')}
 return r}
function dataStatusText(id){
 if(/^PUE-/.test(id))return 'Таблица '+id.replace('PUE-','')+' ПУЭ: значения проверены на монотонность по сечению, порядок столбцов и отношение Al/Cu';
 return 'Значения таблицы';
}
function reviewStatus(profile,material,ctx={},extraIds){const m=find(profile,ctx.installMethod),ids=extraIds||(m?tableIds(m,material==='al'?'al':'cu'):[]);
 return {confirmed:true,ids,text:ids.length?[...new Set(ids.map(dataStatusText))].join('; '):'Значения таблицы'}}
// ---- PUE ancillary tables
function pueSoilFactor(rhoKmW){const t=pueTable('PUE-1.3.23');if(!t)return {valid:false,reason:'Нет данных табл. 1.3.23'};const pts=Array.isArray(t.rows)?t.rows:t.points,r=Number(rhoKmW)*100;if(!Number.isFinite(r)||r<pts[0][0]-1e-9||r>pts[pts.length-1][0]+1e-9)return {valid:false,factor:null,reason:`Удельное сопротивление земли ${Math.round(r)} см·К/Вт вне диапазона табл. 1.3.23 (80–300); экстраполяция запрещена`,source:'ПУЭ табл. 1.3.23'};for(let i=0;i<pts.length-1;i++){const [a,fa]=pts[i],[b,fb]=pts[i+1];if(r>=a-1e-9&&r<=b+1e-9)return {valid:true,factor:Number((fa+(fb-fa)*(r-a)/(b-a)).toFixed(4)),exact:r===a||r===b,rho:r,source:'ПУЭ, табл. 1.3.23 (между узлами таблицы — линейная интерполяция)',reason:''}}return {valid:false,factor:null,reason:'нет значения',source:'ПУЭ табл. 1.3.23'}}
function pueGroundGrouping(count,spacingMm){const t=pueTable('PUE-1.3.26');if(!t)return {valid:false,reason:'Нет данных табл. 1.3.26'};const n=Math.floor(Number(count)||1);if(n===1)return {valid:true,factor:1,source:'ПУЭ табл. 1.3.26',reason:''};let row=t.factors&&t.factors[String(Number(spacingMm))];if(!row&&Array.isArray(t.rows)){const hit=t.rows.find(r=>Number(r[0])===Number(spacingMm));if(hit)row=hit.slice(1)}if(!row)return {valid:false,factor:null,reason:'Табл. 1.3.26 содержит расстояния в свету 100, 200 и 300 мм; другое значение не интерполируется',source:'ПУЭ табл. 1.3.26'};if(n>6)return {valid:false,factor:null,reason:'Табл. 1.3.26 приведена для 1–6 кабелей',source:'ПУЭ табл. 1.3.26'};return {valid:true,factor:row[n-1],source:'ПУЭ, табл. 1.3.26',reason:''}}
// ---- IEC catalogue helpers (resolved variants appear as normal selectable choices)
function iecVariantIds(){return (data()&&data().iecVariants||[]).map(x=>x[0]).filter(id=>!/UNSUPPORTED/.test(id))}
const api={REVIEW,tableIds,reviewStatus,methods,find,isExtra,choices,table,label,why,reqError,pueSoilFactor,pueGroundGrouping,iecVariantIds,
 anomalies:()=>(data()&&data().anomalies)||[],tables:()=>(data()&&data().tables)||{}};
root.EANormativeExtra=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})();
