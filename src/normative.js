/* ElectroAssist normative profiles: profile-scoped inputs, criteria and provenance.
 * Local normative ampacity data. */
(function(){
'use strict';
const KEY='ea.normative.v2';
const PROFILES={
 iec:{label:'IEC — международные стандарты',short:'IEC',publisher:'International Electrotechnical Commission',docs:'IEC 60364-5-52:2009, таблицы B.52.2–B.52.21 Приложения B и таблица E.52.1 Приложения E (поддержанные подмножества); AMD1:2024 не включена; остальные серии IEC встроены не полностью'},
 pue:{label:'ПУЭ / ГОСТ — российские нормы',short:'ПУЭ',publisher:'Правила устройства электроустановок и применимые ГОСТ',docs:'ПУЭ 6/7: частичные таблицы 1.3.6/1.3.7; температурные поправки таблицы 1.3.3 и группировка по таблице 1.3.12 для поддержанных условий. Применимые ГОСТ включены в этот российский профиль; индекс 208 таблиц ПУЭ и карта глав остаются в реестре.'},
 vde:{label:'DIN VDE — Германия',short:'VDE',publisher:'DIN Deutsche Industrienorm / VDE',docs:'DIN VDE 0100-430, DIN VDE 0298 part 4, 2013-06, таблица 12-1: допустимые токи кабелей (база +30 °C), таблица 12-2: поправочные коэффициенты для температуры окружающей среды. Значения извлечены из первоисточника Lapp Group T12 Technical Tables.'},
 nf:{label:'NF C 15-100 — Франция',short:'NF',publisher:'Association Française de Normalisation',docs:'NF C 15-100:2002, TITRE 5 Partie 52: таблица 52G (режимы прокладки → метод опорного монтажа и коэффициент k1), таблица 52H (допустимые токи в воздухе для методов B, C, E, F), таблица 52J (допустимые токи заглублённых кабелей, метод D), таблица 52K (поправка на температуру воздуха), таблица 52N (группировка в воздухе), таблица 52R (группировка заглублённых кабелей). Значения извлечены из первоисточника (NF C 15-100, декабрь 2002) и подтверждены независимыми публикациями.'},
 bs7671:{label:'BS 7671 — Великобритания',short:'BS 7671',publisher:'BSI / IET',docs:'Профиль зарегистрирован без встроенных таблиц: BS 7671 и связанные документы в приложение не перенесены. До подтверждения источников любой расчёт по этому профилю останавливается с явным сообщением.'},
 aszns:{label:'AS/NZS 3000 — Австралия и Новая Зеландия',short:'AS/NZS',publisher:'Standards Australia / Standards New Zealand',docs:'Профиль зарегистрирован без встроенных таблиц: AS/NZS 3000 и связанные документы в приложение не перенесены. До подтверждения источников любой расчёт по этому профилю останавливается с явным сообщением.'},
 is:{label:'IS — Индия',short:'IS',publisher:'Bureau of Indian Standards',docs:'Профиль зарегистрирован без встроенных таблиц: индийские стандарты IS в приложение не перенесены. До подтверждения источников любой расчёт по этому профилю останавливается с явным сообщением.'},
 iec60204:{label:'IEC 60204-1 — Электрооборудование машин',short:'IEC 60204-1',publisher:'International Electrotechnical Commission',docs:'IEC 60204-1:2016+AMD1:2021, раздел 12: допустимый ток проводников в электрооборудовании машин. Методы прокладки: в трубе, в лотке, в свободном воздухе. Изоляция: PVC (70°C), XLPE (90°C).'},
 iec61439:{label:'IEC 61439-1 — Низковольтные КРУ',short:'IEC 61439-1',publisher:'International Electrotechnical Commission',docs:'IEC 61439-1:2020, Приложение K (Таблица K.1): шины из чистой меди; Приложение H (Таблица H.1): одножильные кабели с медным проводником. Условия: температура воздуха внутри сборки 55°C, температура проводника 70°C.'},
 hd60364:{label:'HD 60364-5-52 — Евростандарт сетей',short:'HD 60364',publisher:'CENELEC',docs:'HD 60364-5-52:2011+A1:2025, таблица B.52.2: допустимый ток кабелей с изоляцией PVC (70°C). Методы прокладки A1–G. Евроэквивалент IEC 60364-5-52.'},
 manufacturer:{label:'Данные производителя',short:'производителя',publisher:'Производитель оборудования',docs:'Каталог, паспорт, времятоковые кривые и таблицы координации конкретной модели'},
 custom:{label:'Пользовательский профиль',short:'пользователя',publisher:'Пользователь',docs:'Собственные данные с обязательным указанием происхождения'}
};
const SELECTABLE_PROFILE_IDS=['iec','pue'];
const SELECTABLE_PROFILES=Object.fromEntries(SELECTABLE_PROFILE_IDS.map(id=>[id,PROFILES[id]]));
function selectionProfileId(id){return id==='gost'?'pue':SELECTABLE_PROFILE_IDS.includes(id)?id:null}
const FIELDS=['mode','revision','region','ampacityCsv','maxVoltageDrop','tripMultiplier','criteriaCsv','notes'];
const DEFAULT={profile:'iec',mode:'database',revision:'',region:'',ampacityCsv:'',maxVoltageDrop:'',tripMultiplier:'',criteriaCsv:'',notes:'',profileData:{}};
function read(){try{return JSON.parse(localStorage.getItem(KEY)||'{}')}catch(_){return {}}}
function normalize(raw){const x={...DEFAULT,...raw};const selected=selectionProfileId(x.profile);x.profile=selected||'iec';x.profileData=x.profileData&&typeof x.profileData==='object'?x.profileData:{};if(x.profile==='pue'&&raw&&raw.profile==='gost'&&!x.profileData.pue)x.profileData.pue=x.profileData.gost||Object.fromEntries(FIELDS.map(key=>[key,x[key]]));if(!selected){const saved=x.profileData.iec||{};for(const key of FIELDS)x[key]=saved[key]??DEFAULT[key]}return x}
let state=normalize(read());
// Migrate the previous single-profile settings into the profile that was active.
if(!Object.keys(state.profileData).length){state.profileData[state.profile]=Object.fromEntries(FIELDS.map(k=>[k,state[k]]))}
function currentFields(){return Object.fromEntries(FIELDS.map(k=>[k,state[k]]))}
function save(next){
 const oldProfile=state.profile,requested=selectionProfileId(next.profile)||(next.profile&&PROFILES[next.profile]?next.profile:oldProfile);
 const profileData={...state.profileData};
 if(requested!==oldProfile)profileData[oldProfile]=currentFields();
 let base={...DEFAULT,...(profileData[requested]||{})};
 state={...state,...base,...next,profile:requested,profileData};
 // Explicit values supplied with a profile switch belong to the newly selected profile.
 profileData[requested]=currentFields();state.profileData=profileData;
 try{localStorage.setItem(KEY,JSON.stringify(state))}catch(_){}
 return state;
}
function settingsFor(profileId){const id=selectionProfileId(profileId)||profileId;return {...DEFAULT,...(state.profileData[id]||{}),profile:id}}
function saveForProfile(profileId,values={}){const id=selectionProfileId(profileId);if(!id)return state;const profileData={...state.profileData,[id]:{...DEFAULT,...(state.profileData[id]||{}),...values}};state={...state,profileData};if(state.profile===id)state={...state,...profileData[id]};try{localStorage.setItem(KEY,JSON.stringify(state))}catch(_){}return state}
function parseCsv(text,minCols){const rows=[];String(text||'').split(/\r?\n/).forEach(line=>{const s=line.trim();if(!s||s.startsWith('#'))return;const delimiter=s.includes(';')?';':s.includes('\t')?'\t':',';const p=s.split(delimiter).map(x=>x.trim());if(p.length>=minCols)rows.push(p)});return rows}
function table(){const out={cu:{},al:{}};for(const p of parseCsv(state.ampacityCsv,3)){const mat=/^(cu|copper|медь)$/i.test(p[0])?'cu':/^(al|aluminium|алюминий)$/i.test(p[0])?'al':null,sec=Number(p[1].replace(',','.')),amps=Number(p[2].replace(',','.'));if(mat&&sec>0&&amps>0&&Number.isFinite(sec)&&Number.isFinite(amps))out[mat][sec]=amps}return out}
// Встроенная часть ПУЭ 6/7, гл. 1.3, табл. 1.3.6 (медь) и 1.3.7 (алюминий).
// Колонки: 1 жила в воздухе; 2 жилы в воздухе; 2 жилы в земле; 3 жилы в воздухе; 3 жилы в земле.
// Применима только к указанным в исходных таблицах конструкциям кабелей.
const ESTIMATED_AMPACITY={cu:{1.5:19,2.5:27,4:38,6:46,10:70,16:85,25:115,35:135,50:175,70:215,95:260},al:{2.5:20,4:28,6:36,10:50,16:60,25:85,35:100,50:135,70:165,95:200}};
const PUE_AMPACITY={
 // ПУЭ гл. 1.3, табл. 1.3.6 (медь) и 1.3.7 (алюминий), значения сверены с PDF владельца проекта.
 // Порядок колонок: 1 жила/воздух, 2 жилы/воздух, 2 жилы/земля, 3 жилы/воздух, 3 жилы/земля.
 cu:{1.5:[23,19,33,19,27],2.5:[30,27,44,25,38],4:[41,38,55,35,49],6:[50,50,70,42,60],10:[80,70,105,55,90],16:[100,90,135,75,115],25:[140,115,175,95,150],35:[170,140,210,120,180],50:[215,175,265,145,225],70:[270,215,320,180,275],95:[325,260,385,220,330],120:[385,300,445,260,385],150:[440,350,505,305,435],185:[510,405,570,350,500],240:[605,null,null,null,null]},
 al:{2.5:[23,21,34,19,29],4:[31,29,42,27,38],6:[38,38,55,32,46],10:[60,55,80,42,70],16:[75,70,105,60,90],25:[105,90,135,75,115],35:[130,105,160,90,140],50:[165,135,205,110,175],70:[210,165,245,140,210],95:[250,200,295,170,255],120:[295,230,340,200,295],150:[340,270,390,235,335],185:[390,310,440,270,385],240:[465,null,null,null,null]}
};
const PUE_TEMP_C=[-5,0,5,10,15,20,25,30,35,40,45,50];
const PUE_TABLE_13_3=[
 {base:15,conductor:80,factors:[1.14,1.11,1.08,1.04,1,.96,.92,.88,.83,.78,.73,.68]},
 {base:25,conductor:80,factors:[1.24,1.20,1.17,1.13,1.09,1.04,1,.95,.90,.85,.80,.74]},
 {base:25,conductor:70,factors:[1.29,1.24,1.20,1.15,1.11,1.05,1,.94,.88,.81,.74,.67]},
 {base:15,conductor:65,factors:[1.18,1.14,1.10,1.05,1,.95,.89,.84,.77,.71,.63,.55]},
 {base:25,conductor:65,factors:[1.32,1.27,1.22,1.17,1.12,1.06,1,.94,.87,.79,.71,.61]},
 {base:15,conductor:60,factors:[1.20,1.15,1.12,1.06,1,.94,.88,.82,.75,.67,.57,.47]},
 {base:25,conductor:60,factors:[1.36,1.31,1.25,1.20,1.13,1.07,1,.93,.85,.76,.66,.54]},
 {base:15,conductor:55,factors:[1.22,1.17,1.12,1.07,1,.93,.86,.79,.71,.61,.50,.36]},
 {base:25,conductor:55,factors:[1.41,1.35,1.29,1.23,1.15,1.08,1,.91,.82,.71,.58,.41]},
 {base:15,conductor:50,factors:[1.25,1.20,1.14,1.07,1,.93,.84,.76,.66,.54,.37,null]},
 {base:25,conductor:50,factors:[1.48,1.41,1.34,1.26,1.18,1.09,1,.89,.78,.63,.45,null]}
];
const PUE_TABLE_13_12={
 multilayer:{singleCore:[[2,2,.85],[3,9,.75],[10,11,.70],[12,14,.65],[15,18,.60]],multicore:[[1,4,1],[5,6,.85],[7,9,.75],[10,11,.70],[12,14,.65],[15,18,.60]]},
 singleLayer:{min:2,max:4,factor:.67,maxWithFactor5:5,factor5:.60}
};
function pueGroupingFactor(context={}){
 const count=Math.floor(Number(context.groupCount??context.circuits??1));
 if(count===1)return {valid:true,factor:1,source:'ПУЭ гл. 1.3, табл. 1.3.12',reason:'Одна цепь; коэффициент группировки 1.'};
 const method=String(context.installMethod||''),rawLayout=String(context.pueGroupLayout||context.groupLayout||'').toLowerCase(),layout=(rawLayout==='bunched'||rawLayout==='bundle'||rawLayout==='пучками'||rawLayout==='многослойно'||rawLayout==='multilayer')?'multilayer':(rawLayout==='single-layer'||rawLayout==='однослойно'||rawLayout==='single layer')?'single-layer':rawLayout;
 const inBox=method==='pue-tray-air'||method==='pue-box'||context.install==='tray'||context.install==='box';
 if(!inBox)return {valid:false,factor:null,source:'ПУЭ гл. 1.3, п. 1.3.9, табл. 1.3.12',reason:'Таблица 1.3.12 применима к указанной прокладке в коробах/лотках; для другой трассы нужен соответствующий нормативный случай.'};
 const cores=Number(context.coreCount??context.cores??3),singleCore=context.cableType==='single-core'||cores===1;
 if(layout==='single-layer'||layout==='один слой'||layout==='singlelayer'){
   const use=Number(context.utilizationFactor??context.loadUseCoefficient);
   if(!(use>0.7))return {valid:false,factor:null,source:'ПУЭ гл. 1.3, табл. 1.3.12',reason:(use>0?'':'Для однослойной прокладки коэффициент использования не подтверждён или не превышает 0,7: столбец «до 0,7» табл. 1.3.12 приложением не реализован, поэтому снижающий коэффициент без подтверждённого значения более 0,7 не вводится.')};
   if(count>=2&&count<=4)return {valid:true,factor:.67,source:'ПУЭ гл. 1.3, табл. 1.3.12',reason:'Однослойная прокладка, коэффициент использования > 0,7.'};
   if(count===5)return {valid:true,factor:.60,source:'ПУЭ гл. 1.3, табл. 1.3.12',reason:'Однослойная прокладка, 5 кабелей/проводов, коэффициент использования > 0,7.'};
   return {valid:false,factor:null,source:'ПУЭ гл. 1.3, табл. 1.3.12',reason:'Для этого числа цепей в однослойной прокладке нет подтверждённого коэффициента.'};
 }
 if(layout!=='multilayer')return {valid:false,factor:null,source:'ПУЭ гл. 1.3, табл. 1.3.12',reason:'Укажите способ группировки: multilayer или single-layer.'};
 const row=(singleCore?PUE_TABLE_13_12.multilayer.singleCore:PUE_TABLE_13_12.multilayer.multicore).find(r=>count>=r[0]&&count<=r[1]);
 if(!row)return {valid:false,factor:null,source:'ПУЭ гл. 1.3, табл. 1.3.12',reason:'Число кабелей/проводов вне диапазона таблицы 1.3.12.'};
 if(Number(context.loadUseCoefficient??context.utilizationFactor??0.7)>0.7)return {valid:false,factor:null,source:'ПУЭ гл. 1.3, табл. 1.3.12',reason:'Для групп с коэффициентом использования > 0,7 эта строка таблицы не подтверждена.'};
 return {valid:true,factor:row[2],source:'ПУЭ гл. 1.3, п. 1.3.9, табл. 1.3.12',reason:'Многослойная прокладка; коэффициент зависит от числа одножильных/многожильных кабелей.'};
}
function pueTemperatureFactor(ambientC,base,conductorTempC){const i=PUE_TEMP_C.indexOf(Number(ambientC)),row=PUE_TABLE_13_3.find(r=>r.base===base&&r.conductor===conductorTempC);return i<0||!row||row.factors[i]==null?null:row.factors[i]}
function pueExtraCorrections(m,context={}){
 const ex=EX(),kind=m.kind,base=m.baseAmbient,temp=Number(context.ambientC??base),i=PUE_TEMP_C.indexOf(temp),src=`ПУЭ гл. 1.3, табл. 1.3.3 (${m.conductorTempC} °C, база ${base} °C)`;
 if(i<0)return {valid:false,temperature:null,grouping:null,total:null,source:'ПУЭ гл. 1.3, табл. 1.3.3',reason:'Таблица 1.3.3 содержит температуры с шагом 5 °C от −5 до +50 °C; другая температура не интерполируется.',groupingSupported:false,kind};
 const row=PUE_TABLE_13_3.find(r=>r.base===base&&r.conductor===m.conductorTempC),tf=row?row.factors[i]:null;
 if(tf==null)return {valid:false,temperature:null,grouping:null,total:null,source:src,reason:`Для температуры ${temp} °C и жил ${m.conductorTempC} °C в табл. 1.3.3 нет коэффициента.`,groupingSupported:false,kind};
 const count=Math.max(1,Math.floor(Number(context.circuits??context.groupCount??1)));let soil=1,gf=1,reason='',source=src;
 if(kind==='ground'){
  const rho=Number(context.pueSoilRhoCm??120),sf=ex.pueSoilFactor(rho/100);
  if(!sf.valid)return {valid:false,temperature:tf,grouping:null,soil:null,total:null,source:sf.source,reason:sf.reason,groupingSupported:false,kind};
  soil=sf.factor;const g=ex.pueGroundGrouping(count,Number(context.groundSpacingMm??100));
  if(!g.valid)return {valid:false,temperature:tf,grouping:null,soil,total:null,source:g.source,reason:g.reason,groupingSupported:false,kind};
  gf=g.factor;source+=`; грунт ${Math.round(rho)} см·К/Вт — табл. 1.3.23 (${soil})${count>1?'; рядом '+count+' каб. — табл. 1.3.26 ('+gf+')':''}`;
 }else if(count>1){
  return {valid:false,temperature:tf,grouping:null,soil:1,total:null,source:'ПУЭ гл. 1.3',reason:'Для нескольких цепей в выбранном способе прокладки коэффициент группировки в извлечённых таблицах ПУЭ не приведён. Для проводов в трубе/коробе/лотке учтите п. 1.3.10 и табл. 1.3.12 вручную (поле «Другой коэффициент»).',groupingSupported:false,kind};
 }
 return {valid:true,temperature:tf,grouping:gf,soil,total:tf*gf*soil,source,reason,groupingSupported:true,kind,conductorTempC:m.conductorTempC};
}
function vdeTable(material,context={}){
  const D=(typeof window!=='undefined'&&window.EAExtraTablesData)||(typeof global!=='undefined'&&global.EAExtraTablesData)||null;
  if(!D||!D.tables)return null;
  const t=D.tables['VDE-0100-12-1'];if(!t)return null;
  const mat=material==='al'?'al':'cu';
  const mode=context.installMethod||'air';
  const colMap={'air':'A','pipe':'B','ground':'C','buried':'D'};
  const col=colMap[mode]||'A';
  const row=t.rows[String(context.section||context.size||context.S||'')];
  if(!row)return null;
  const val=row[col];
  if(val==null)return null;
  return {size:context.section||context.size||context.S,current:val,source:'DIN VDE 0100, табл. 12-1, колонка '+col};
}
function vdeCorrectionFactors(context={}){
  const D=(typeof window!=='undefined'&&window.EAExtraTablesData)||(typeof global!=='undefined'&&global.EAExtraTablesData)||null;
  if(!D||!D.tables)return null;
  const t=D.tables['VDE-0100-12-2'];if(!t)return null;
  const ambient=Number(context.ambientC||30);
  const insulation=context.insulation||'PVC';
  const tempKey=insulation==='PVC'?('60C'):(insulation==='XLPE'||insulation==='EPR'?('90C'):'70C');
  const row=t.rows.find(r=>Number(r.ambient)===ambient);
  if(!row)return null;
  const factor=row[tempKey];
  if(factor==null)return null;
  return {factor:factor,source:'DIN VDE 0100, табл. 12-2, '+tempKey};
}
// IEC 60204-1:2016+AMD1:2021 — Electrical equipment of machines, conductor current-carrying capacity
function iec60204Table(material,context={}){const D=(typeof window!=='undefined'&&window.EAExtraTablesData)||(typeof global!=='undefined'&&global.EAExtraTablesData)||null;if(!D||!D.tables)return null;const mat=material==='al'?'al':'cu';const method=String(context.installMethod||'').replace('iec60204-','');const tKey={'1c-tube':'IEC-60204-1-Conductors','1c-tray':'IEC-60204-1-Conductors','1c-air':'IEC-60204-1-Conductors','3c-tube':'IEC-60204-1-Conductors','3c-tray':'IEC-60204-1-Conductors','3c-air':'IEC-60204-1-Conductors'}[method];if(!tKey)return null;const t=D.tables[tKey];if(!t)return null;const colMap={'PVC-70C-tube':0,'PVC-70C-tray':1,'PVC-70C-air':2,'XLPE-90C-tube':3,'XLPE-90C-tray':4,'XLPE-90C-air':5};const ins=String(context.insulation||'PVC').toUpperCase();const insKey=ins==='PVC'?('PVC-70C'):(ins==='XLPE'||ins==='EPR'?('XLPE-90C'):null);if(!insKey)return null;const m=String(context.installMethod||'').toLowerCase();const locMap={'tube':'tube','tray':'tray','air':'air','pipe':'tube','conduit':'tube','canal':'tube','open':'air','free-air':'air','свободно':'air'};const loc=locMap[m]||'tube';const colKey=insKey+'-'+loc;const col=colMap[colKey];if(col===undefined)return null;const rows=t.rows[mat]||t.rows;const row=rows[String(context.section||context.size||context.S||'')];if(!row)return null;const val=row[col];if(val==null)return null;return {size:context.section||context.size||context.S,current:val,source:'IEC 60204-1:2016+AMD1:2021, раздел 12, токопроводники электрооборудования машин, изоляция '+insKey+', прокладка '+loc};
}
// IEC 61439-1:2020 — Low-voltage switchgear assemblies, busbars and cables inside assemblies
function iec61439Table(material,context={}){const D=(typeof window!=='undefined'&&window.EAExtraTablesData)||(typeof global!=='undefined'&&global.EAExtraTablesData)||null;if(!D||!D.tables)return null;const mat=material==='al'?'al':'cu';const im=String(context.installMethod||'').toLowerCase();const isBusbar=im.includes('busbar')||im.includes('шина');const tKey=isBusbar?'IEC-61439-1-Busbars-Cu':'IEC-61439-1-Cables-Cu';const t=D.tables[tKey];if(!t)return null;const rows=t.rows[mat]||t.rows;const row=rows[String(context.section||context.size||context.S||'')];if(!row)return null;if(isBusbar){const val=row[2];if(val==null)return null;return {size:context.section||context.size||context.S,current:val,width:row[0],thickness:row[1],area:row[3],source:'IEC 61439-1:2020, Annex K, Table K.1, шины из чистой меди, 55°C внутри сборки, 70°C проводник'};}else{const val=row[1];if(val==null)return null;return {size:context.section||context.size||context.S,current:val,source:'IEC 61439-1:2020, Annex H, Table H.1, одножильные кабели с медным проводником, 55°C внутри сборки, 70°C проводник'};};
}
// HD 60364-5-52 — European harmonised document, equivalent to IEC 60364-5-52
function hd60364Table(material,context={}){const D=(typeof window!=='undefined'&&window.EAExtraTablesData)||(typeof global!=='undefined'&&global.EAExtraTablesData)||null;if(!D||!D.tables)return null;const mat=material==='al'?'al':'cu';const im=String(context.installMethod||'').toLowerCase();const method=im.replace('hd60364-','');const tKey={'b52-2':'HD-60364-5-52-B52-2'}[method];if(!tKey)return null;const t=D.tables[tKey];if(!t)return null;const colMap={'method-A1':0,'method-A2':1,'method-B1':2,'method-B2':3,'method-C':4,'method-D1':5,'method-D2':6,'method-E':7,'method-F':8,'method-G':9};const nm=String(context.normMethod||'method-C');const col=colMap[nm];if(col===undefined)return null;const rows=t.rows[mat]||t.rows;const row=rows[String(context.section||context.size||context.S||'')];if(!row)return null;const val=row[col];if(val==null)return null;return {size:context.section||context.size||context.S,current:val,source:'HD 60364-5-52:2011+A1:2025, таблица B.52.2, евроэквивалент IEC 60364-5-52, колонка '+nm};
}
function bs7671Table(material,context={}){const D=(typeof window!=='undefined'&&window.EAExtraTablesData)||(typeof global!=='undefined'&&global.EAExtraTablesData)||null;if(!D||!D.tables)return null;const mat=material==='al'?'al':'cu';const method=String(context.installMethod||'').replace('bs7671-','');const tKey={'4d1a':'BS-7671-4D1A','4d2a':'BS-7671-4D2A','4e1a':'BS-7671-4E1A','4e2a':'BS-7671-4E2A','4d3a':'BS-7671-4D3A','4d4a':'BS-7671-4D4A','4e3a':'BS-7671-4E3A','4e4a':'BS-7671-4E4A','4f1a':'BS-7671-4F1A','4f2a':'BS-7671-4F2A','4g':'BS-7671-4G','4h1a':'BS-7671-4H1A','4j1a':'BS-7671-4J1A'}[method];if(!tKey)return null;const t=D.tables[tKey];if(!t)return null;const colMap={'method-A':0,'method-B':1,'method-C-clipped':2,'method-E':3,'method-F':4,'method-G':5,'method-C-1ph':0,'method-C-3ph':1,'method-E-1ph':2,'method-E-3ph':3,'method-D1-1ph':4,'method-D1-3ph':5,'method-D2-1ph':6,'method-D2-3ph':7};const defaultMethod={'4d1a':'method-C-clipped','4d2a':'method-C-clipped','4e1a':'method-C-clipped','4e2a':'method-C-clipped','4d3a':'method-C-3ph','4d4a':'method-C-3ph','4e3a':'method-C-3ph','4e4a':'method-C-3ph','4f1a':'method-C-clipped','4f2a':'method-C-clipped','4g':'method-C-clipped','4h1a':'method-C-3ph','4j1a':'method-C-3ph'}[method];const nm=String(context.normMethod||defaultMethod||'');let col=colMap[nm||'method-C-clipped'];if(method==='4f1a'||method==='4f2a'){col={'method-C-clipped':0,'method-E-free-air':1}[nm]||0;}if(col===undefined||col===null)return null;const rows=t.rows[mat]||t.rows;const row=rows[String(context.section||context.size||context.S||'')];if(!row)return null;const val=row[col];if(val==null)return null;return {size:context.section||context.size||context.S,current:val,source:'BS 7671:2018+A4:2026, Appendix 4, табл. '+tKey.replace('BS-7671-','')+', колонка '+(nm||'method-C-clipped')};
}
function asnzsTable(material,context={}){const D=(typeof window!=='undefined'&&window.EAExtraTablesData)||(typeof global!=='undefined'&&global.EAExtraTablesData)||null;if(!D||!D.tables)return null;const mat=material==='al'?'al':'cu';const method=String(context.installMethod||'').replace('asnzs-','');const tKey={'t13':'ASNZS-3008-T13','t14':'ASNZS-3008-T14','t15':'ASNZS-3008-T15'}[method];if(!tKey)return null;const t=D.tables[tKey];if(!t)return null;const colMap={'col6-conduit':0,'col9-clipped':1,'col13-perf-tray':2,'col17-free-air':3,'col-unespaced-air':0,'col-conduit-air':1,'col-underground-duct':2};const defaultMethod={'t13':'col6-conduit','t14':'col6-conduit','t15':'col-unespaced-air'}[method];const nm=String(context.normMethod||defaultMethod||'');const col=colMap[nm||'col6-conduit'];if(col===undefined)return null;const rows=t.rows[mat]||t.rows;const row=rows[String(context.section||context.size||context.S||'')];if(!row)return null;const val=row[col];if(val==null)return null;return {size:context.section||context.size||context.S,current:val,source:'AS/NZS 3008.1.1:2017, таблица '+tKey.replace('ASNZS-3008-','')+', колонка '+(nm||'col6-conduit')};
}
function isTable(material,context={}){const D=(typeof window!=='undefined'&&window.EAExtraTablesData)||(typeof global!=='undefined'&&global.EAExtraTablesData)||null;if(!D||!D.tables)return null;const mat=material==='al'?'al':'cu';const method=String(context.installMethod||'').replace('is-','');const tKey={'3961-cu':'IS-3961-CU','3961-al':'IS-3961-AL'}[method];if(!tKey)return null;const t=D.tables[tKey];if(!t)return null;const colMap={'1c-air':0,'1c-conduit':1,'2c-air':2,'2c-conduit':3,'3/4c-air':4,'3/4c-conduit':5};const defaultMethod={'3961-cu':'1c-air','3961-al':'1c-air'}[method];const nm=String(context.normMethod||defaultMethod||'');const col=colMap[nm||'1c-air'];if(col===undefined)return null;const rows=t.rows[mat]||t.rows;const row=rows[String(context.section||context.size||context.S||'')];if(!row)return null;const val=row[col];if(val==null)return null;return {size:context.section||context.size||context.S,current:val,source:'IS 3961:2024, Bureau of Indian Standards, таблица IS 3961, колонка '+(nm||'1c-air')};
}
// IEC TR 61597:2021 — Overhead electrical conductors, calculation methods for stranded bare conductors.
// Current carrying capacity by heat balance: Pj + Psol = Prad + Pconv.
// Not a lookup table — calculated from conductor diameter, material and ambient conditions.
function iec61597Table(material,context={}){
  const mat=material==='al'?'al':material==='cu'?'cu':'cu';
  const diameterMm=Number(context.diameterMm||context.diameter||context.d||0);
  if(!diameterMm||diameterMm<=0)return null;
  const D=diameterMm/1000; // m
  const T1=Number(context.ambientC??25)+273.15; // K
  const T2=Number(context.maxTempC??80)+273.15; // K, max conductor temperature
  const v=Number(context.windSpeed??0.5); // m/s
  const Si=Number(context.solarRadiation??900); // W/m²
  const Ke=Number(context.emissivity??0.5); // -
  const gamma=Number(context.absorption??0.5); // -
  const s=5.67e-8; // Stefan-Boltzmann W/(m²·K⁴)
  const lambda=0.02585; // W/(m·K) thermal conductivity of air
  // DC resistance at 20 °C, Ω·mm²/m
  const rho20=mat==='cu'?0.01724:(mat==='al'?0.02826:0.137);
  const alpha=mat==='cu'?0.00393:0.00403;
  const S=Math.PI*(diameterMm/2)*(diameterMm/2); // mm²
  const RT2=rho20*(1+alpha*(Number(context.maxTempC??80)-20))/1000; // Ω/m at T2
  // Iterative solution for I
  let I=100;
  for(let iter=0;iter<30;iter++){
    const x=I/S; // A/mm² (simplified skin effect)
    const fx=0.99609+0.018578*x-0.030263*x*x+0.020735*x*x*x;
    const RT=fx*RT2;
    const Re=1.644e9*v*D/Math.pow(T1+0.5*(T2-T1),1.78);
    const Nu=0.65*Math.pow(Re,0.2)+0.23*Math.pow(Re,0.61);
    const Prad=s*Math.PI*D*Ke*(Math.pow(T2,4)-Math.pow(T1,4));
    const Pconv=lambda*Nu*(T2-T1)*Math.PI;
    const Psol=gamma*D*Si;
    const Inew=Math.sqrt((Prad+Pconv-Psol)/RT);
    if(Math.abs(Inew-I)<0.01){I=Inew;break;}
    I=Inew;
  }
  return {size:diameterMm+' мм',current:Math.round(I*10)/10,section:Math.round(S*100)/100,material:mat,source:'IEC TR 61597:2021, clause 5 — heat balance calculation, bare round conductor in air'};
}
// Helper: pass normMethod through context for BS7671/ASNZS/IS column selection
function ampacityTableWithMethod(material,context={}){const ctx={...context};if(ctx.installMethod&&!ctx.normMethod){const m=String(ctx.installMethod);if(m.startsWith('bs7671-'))ctx.normMethod='method-C-clipped';else if(m.startsWith('asnzs-'))ctx.normMethod='col6-conduit';else if(m.startsWith('is-3961-cu'))ctx.normMethod='1c-air';else if(m.startsWith('is-3961-al'))ctx.normMethod='1c-air';}return ampacityTable(material,ctx);}function pueCorrectionFactors(context={}){
 {const ex=EX(),m=ex&&ex.find('pue',context.installMethod);if(m)return pueExtraCorrections(m,context)}
 const method=String(context.installMethod||''),ground=method==='pue-ground-two-core'||method==='pue-ground-three-core'||context.install==='ground',kind=ground?'ground':'air';
 const temp=Number(context.ambientC??(ground?15:25)),i=PUE_TEMP_C.indexOf(temp),material=String(context.material||'cu'),cores=Number(context.coreCount??context.cores??3),loaded=Number(context.loadedConductors??3);
 if(i<0)return {valid:false,temperature:null,grouping:null,source:'ПУЭ гл. 1.3, табл. 1.3.3',reason:'Таблица 1.3.3 содержит дискретные значения температуры с шагом 5 °C; для другой температуры коэффициент не интерполируется.'};
 if(![1,2,3,4,5].includes(cores)||loaded>cores)return {valid:false,temperature:null,grouping:null,source:'ПУЭ гл. 1.3, табл. 1.3.3',reason:'Проверьте число жил и нагруженных проводников.'};
 const conductorTemp=Number(context.conductorTempC??65),baseAmbient=ground?15:25;
 const row=PUE_TABLE_13_3.find(r=>r.base===baseAmbient&&r.conductor===conductorTemp),temperature=row?row.factors[i]:null;
 if(temperature==null)return {valid:false,temperature:null,grouping:null,source:'ПУЭ гл. 1.3, табл. 1.3.3',reason:`Нет подтверждённого коэффициента для базовой температуры ${baseAmbient} °C и температуры жилы ${conductorTemp} °C.`};
 const grouping=pueGroupingFactor(context);
 return {valid:grouping.valid,temperature,grouping:grouping.factor,total:grouping.valid?temperature*grouping.factor:null,source:`ПУЭ гл. 1.3, табл. 1.3.3${Number(context.groupCount??context.circuits??1)>1?' и табл. 1.3.12':''}`,reason:grouping.reason||'',groupingSupported:grouping.valid,kind,groupingDetail:grouping};
}
function pueTable(material,context={}){
 {const x=extraTable('pue',material,context);if(x!==undefined)return x}
 const mat=material==='al'?'al':'cu',install=context.install||'air',ph=Number(context.ph??3),method=String(context.installMethod||''),cores=Number(context.coreCount??context.cores??3),loaded=Number(context.loadedConductors??3);
 const explicit=({'pue-air-single-core':0,'pue-air-two-core':1,'pue-ground-two-core':2,'pue-air-three-core':3,'pue-ground-three-core':4})[method];
 if(method==='pue-tray-air'){
  // ПУЭ п. 1.3.9: кабели в коробах/лотках пучками выбираются по табл. 1.3.6–1.3.8 как проложенные в воздухе.
  if(cores===1)return pueTable(mat,{...context,install:'air',installMethod:'pue-air-single-core'});
  if(cores===2)return pueTable(mat,{...context,install:'air',installMethod:'pue-air-two-core'});
  if(cores===3||cores===4)return pueTable(mat,{...context,install:'air',installMethod:'pue-air-three-core'});
  return null;
 }
 if(explicit==null&&!['air','tray','ground'].includes(install))return null;
 if(['tray','pipe','parallel','B2','A1','A2','B1','C','D1','D2','E','F','G'].includes(method))return null;
 const col=explicit==null?(install==='ground'?(ph===3?4:2):(ph===3?3:1)):explicit,out={};
 for(const [sec,values] of Object.entries(PUE_AMPACITY[mat]))if(values[col]!=null)out[sec]=values[col];
 // ПУЭ, примечание к табл. 1.3.7: четырёхжильные кабели с пластмассовой изоляцией до 1 кВ — 0,92 от значения трёхжильного.
 if(mat==='al'&&cores===4&&loaded===3&&['pue-air-three-core','pue-tray-air'].includes(method))for(const sec of Object.keys(out))out[sec]=Number((out[sec]*0.92).toFixed(3));
 return Object.keys(out).length?out:null;
}
function iecTable(material,context={}){
 const db=typeof window!=='undefined'?window.EAIecAmpacityDB:(typeof global!=='undefined'?global.EAIecAmpacityDB:null);if(!db)return null;
 const mat=material==='al'?'al':'cu',install=context.install||'air',method=context.installMethod||({air:'C',tray:null,pipe:'B2',ground:null})[install];
 if(!method||!['A1','A2','B1','B2','C','D1','D2','E','F','G'].includes(method))return null;
 const cores=Number(context.loadedConductors??context.coreCount??(Number(context.ph??3)===1?2:3));if(cores!==2&&cores!==3)return null;
 const insulation=String(context.insulation||'PVC').toUpperCase();
 const complete=db.iec2009Complete;
 const arrangement=String(context.cableArrangement||context.singleCoreArrangement||'touching').toLowerCase().replace(/[ _-]/g,'');
 const singleCore=context.cableType!=null?context.cableType==='single-core':Number(context.coreCount??0)===1;
 if(method==='E'&&Number(context.coreCount??2)<2)return null;
 if(['F','G'].includes(method)&&Number(context.coreCount??1)!==1)return null;
 const ratedVoltage=String(context.cableRatedVoltage??context.ratedVoltage??'750').replace(/[^0-9]/g,'')||'750';
 if(['E','F','G'].includes(method)){
  let tableNo=null,col=null;
  if(['MINERAL','MINERAL-INSULATED','MI'].includes(insulation)){
   tableNo=mat==='cu'?(Number(context.mineralSheathTempC??70)>=100?9:8):null;
   if(tableNo==null)return null;
   if(method==='E'&&!singleCore)col=cores===2?0:1;
   else if(method==='F'&&singleCore)col=cores===2?0:(['trefoil','triangle','треугольник'].includes(arrangement)?2:null);
   else if(method==='G'&&singleCore&&cores===3)col=(['vertical','вертикально','spacedvertical'].includes(arrangement)?3:4);
   if(col==null)return null;
  } else {
   const pvc=insulation==='PVC'||insulation==='THERMOPLASTIC';
   if(!pvc&&!['XLPE','EPR','XLPE/EPR'].includes(insulation))return null;
   tableNo=pvc?(mat==='cu'?10:11):(mat==='cu'?12:13);
   if(method==='E'&&!singleCore)col=cores===2?0:1;
   else if(method==='F'&&singleCore){if(cores===2)col=2;else if(['trefoil','triangle','треугольник'].includes(arrangement))col=3;else if(['flat','flattouching','плоско','плоскокасание'].includes(arrangement))col=4;}
   else if(method==='G'&&singleCore&&cores===3){if(['horizontal','горизонтально','spacedhorizontal'].includes(arrangement))col=5;else if(['vertical','вертикально','spacedvertical'].includes(arrangement))col=6;}
   if(col==null)return null;
  }
  const t=complete?.tables?.[`B.52.${tableNo}`];if(!t)return null;const out={};
  for(const r of t.rows||[]){if(!Number.isFinite(r.areaMm2)||r.values.length<=col)continue;if(tableNo===8||tableNo===9){if(String(r.group)!==`${ratedVoltage} V`)continue;}const amps=r.values[col];if(Number.isFinite(amps)&&amps>0)out[String(r.areaMm2)]=amps;}
  return Object.keys(out).length?out:null;
 }
 if(['MINERAL','MINERAL-INSULATED','MI'].includes(insulation)){
  if(method!=='C'||mat!=='cu')return null;
  const tableNo=Number(context.mineralSheathTempC??70)>=100?7:6;
  const col=cores===2?0:(String(context.cableArrangement||'trefoil').toLowerCase().includes('flat')?2:1);
  const t=complete?.tables?.[`B.52.${tableNo}`];if(!t)return null;const out={};
  for(const r of t.rows||[]){if(String(r.group)!==`${ratedVoltage} V`||r.values.length<=col)continue;const amps=r.values[col];if(Number.isFinite(amps)&&amps>0)out[String(r.areaMm2)]=amps;}
  return Object.keys(out).length?out:null;
 }
 const tnum=cores===2?(insulation==='XLPE'||insulation==='EPR'||insulation==='XLPE/EPR'?3:2):(insulation==='XLPE'||insulation==='EPR'||insulation==='XLPE/EPR'?5:4);
 const t=db.iec[String(tnum)];if(!t)return null;
 const idx=['A1','A2','B1','B2','C','D1','D2'].indexOf(method),out={};
 // Tables B.52.2–B.52.5: reference conditions 30 °C in air / 20 °C in ground.
 for(const [sec,vals] of Object.entries(t.rows[mat]||{})){if(vals.length>idx&&Number.isFinite(vals[idx]))out[sec]=vals[idx]}
 return Object.keys(out).length?out:null;
}
// Source-traceable IEC 60364-5-52:2009 correction matrices (Annex B).
// Keys/values are transcribed only for rows actually present in the source tables;
// out-of-range values are rejected, never extrapolated.
const IEC_CORRECTIONS={
 airTemperatureC:[10,15,20,25,30,35,40,45,50,55,60,65,70,75,80,85,90,95],
 air:{PVC:[1.22,1.17,1.12,1.06,1,.94,.87,.79,.71,.61,.50,null,null,null,null,null,null,null],XLPE:[1.15,1.12,1.08,1.04,1,.96,.91,.87,.82,.76,.71,.65,.58,.50,.41,null,null,null],MINERAL70:[1.26,1.20,1.14,1.07,1,.93,.85,.78,.67,.57,.45,null,null,null,null,null,null,null],MINERAL105:[1.14,1.11,1.07,1.04,1,.96,.92,.88,.84,.80,.75,.70,.65,.60,.54,.47,.40,.32]},
 groundTemperatureC:[10,15,20,25,30,35,40,45,50,55,60,65,70,75,80],
 ground:{PVC:[1.10,1.05,1,.95,.89,.84,.77,.71,.63,.55,.45,null,null,null,null],XLPE:[1.07,1.04,1,.96,.93,.89,.85,.80,.76,.71,.65,.60,.53,.46,.38]},
 soilResistivity:{duct:{'0.5':1.28,'0.7':1.20,'1':1.18,'1.5':1.10,'2':1.05,'2.5':1,'3':.96},direct:{'0.5':1.88,'0.7':1.62,'1':1.50,'1.5':1.28,'2':1.12,'2.5':1,'3':.90}},
 grouping:{
  bunched:[1,.80,.70,.65,.60,.57,.54,.52,.50,.45,.41,.38],
  wall:[1,.85,.79,.75,.73,.72,.72,.71,.70],
  ceiling:[.95,.81,.72,.68,.66,.64,.63,.62,.61],
  perforated:[1,.88,.82,.77,.75,.73,.73,.72,.72],
  ladder:[1,.87,.82,.80,.80,.79,.79,.78,.78]
 },
 source:'IEC 60364-5-52:2009 Annex B, Tables B.52.14–B.52.17; soil thermal resistivity Table B.52.16'
};
function tableFactorRange(uppers,values,target){const n=Number(target);if(!Number.isFinite(n))return null;const i=uppers.findIndex(u=>n<=u);return i<0?null:(Number.isFinite(values[i])?values[i]:null)}
function tableFactorAt(xs,values,target){const n=Number(target);if(!Number.isFinite(n))return null;const i=xs.indexOf(n);return i<0?null:(Number.isFinite(values[i])?values[i]:null)}
const IEC_SPECIAL_GROUPING={
 source:'IEC 60364-5-52:2009/COR1:2011, Tables B.52.18–B.52.21',
 B52_18:{circuits:[2,3,4,5,6,7,8,9,12,16,20],spacing:['touching','1D','0.125','0.25','0.5'],rows:[[.75,.80,.85,.90,.90],[.65,.70,.75,.80,.85],[.60,.60,.70,.75,.80],[.55,.55,.65,.70,.80],[.50,.55,.60,.70,.80],[.45,.51,.59,.67,.76],[.43,.48,.57,.65,.75],[.41,.46,.55,.63,.74],[.36,.42,.51,.59,.71],[.32,.38,.47,.56,.68],[.29,.35,.44,.53,.66]]},
 B52_19_multicore:{circuits:[2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20],spacing:['touching','0.25','0.5','1.0'],rows:[[.85,.90,.95,.95],[.75,.85,.90,.95],[.70,.80,.85,.90],[.65,.80,.85,.90],[.60,.80,.80,.90],[.57,.76,.80,.88],[.54,.74,.78,.88],[.52,.73,.77,.87],[.49,.72,.76,.86],[.47,.70,.75,.86],[.45,.69,.74,.85],[.44,.68,.73,.85],[.42,.68,.72,.84],[.41,.67,.72,.84],[.39,.66,.71,.83],[.38,.65,.70,.83],[.37,.65,.70,.83],[.35,.64,.69,.82],[.34,.63,.68,.82]]},
 B52_19_singlecore:{circuits:[2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20],spacing:['touching','0.25','0.5','1.0'],rows:[[.80,.90,.90,.95],[.70,.80,.85,.90],[.65,.75,.80,.90],[.60,.70,.80,.90],[.60,.70,.80,.90],[.53,.66,.76,.87],[.50,.63,.74,.87],[.47,.61,.73,.86],[.45,.59,.72,.85],[.43,.57,.70,.85],[.41,.56,.69,.84],[.39,.54,.68,.84],[.37,.53,.68,.83],[.35,.52,.67,.83],[.34,.51,.66,.83],[.33,.50,.65,.82],[.31,.49,.65,.82],[.30,.48,.64,.82],[.29,.47,.63,.81]]},
 B52_20:{cablesPerTray:[1,2,3,4,6,9],trayCount:[1,2,3,6],touching:{perforated:[[1,.88,.82,.79,.76,.73],[1,.87,.80,.77,.73,.68],[1,.86,.79,.76,.71,.66],[1,.84,.77,.73,.68,.64]],verticalPerforated:[[1,.88,.82,.78,.73,.72],[1,.88,.81,.76,.71,.70]],unperforated:[[.97,.84,.78,.75,.71,.68],[.97,.83,.76,.72,.68,.63],[.97,.82,.75,.71,.66,.61],[.97,.81,.73,.69,.63,.58]],ladder:[[1,.87,.82,.80,.79,.78],[1,.86,.80,.78,.76,.73],[1,.85,.79,.76,.73,.70],[1,.84,.77,.73,.68,.64]]},spaced:{perforated:[[1,1,.98,.95,.91,null],[1,.99,.96,.92,.87,null],[1,.98,.95,.91,.85,null]],verticalPerforated:[[1,.91,.89,.88,.87,null],[1,.91,.88,.87,.85,null]],ladder:[[1,1,1,1,1,null],[1,.99,.98,.97,.96,null],[1,.98,.97,.96,.93,null]]}},
 B52_21:{circuitsPerTray:[1,2,3],trayCount:[1,2,3],perforatedTouching:[[.98,.91,.87],[.96,.87,.81],[.95,.85,.78]],verticalPerforatedTouching:[[.96,.86,null],[.95,.84,null]],ladderTouching:[[1,.97,.96],[.98,.93,.89],[.97,.90,.86]],perforatedSpacedFlat:[[1,.98,.96],[.97,.93,.89],[.96,.92,.86]],verticalPerforatedSpacedTrefoil:[[1,.91,.89],[1,.90,.86]],ladderSpacedTrefoil:[[1,1,1],[.97,.95,.93],[.96,.94,.90]]}
};
const IEC_HARMONIC_TABLE={source:'IEC 60364-5-52:2009, Annex E, Table E.52.1',rows:[{max:15,factor:1,basis:'line'},{max:33,factor:.86,basis:'line'},{max:45,factor:.86,basis:'neutral'},{max:Infinity,factor:1,basis:'neutral'}]};
function iecHarmonicFactors(context={}){
 const pct=Number(context.thirdHarmonicPct??0),cores=Number(context.coreCount??0),loaded=Number(context.loadedConductors??0),source=IEC_HARMONIC_TABLE.source;
 if(!Number.isFinite(pct)||pct<0||pct>100)return {valid:false,factor:null,basis:null,neutralCurrentRatio:null,source,reason:'3-я гармоника должна быть от 0 до 100 %'};
 if(pct===0)return {valid:true,factor:1,basis:'line',neutralCurrentRatio:0,source,reason:''};
 if(![4,5].includes(cores)||loaded!==4)return {valid:false,factor:null,basis:null,neutralCurrentRatio:3*pct/100,source,reason:'IEC Table E.52.1 применима к 4- или 5-жильному кабелю с четырьмя нагруженными жилами; задайте число жил и нагруженных проводников корректно'};
 const row=IEC_HARMONIC_TABLE.rows.find(r=>pct<=r.max);
 return {valid:!!row,factor:row?.factor??null,basis:row?.basis??null,neutralCurrentRatio:3*pct/100,source,reason:row?'':'Нет коэффициента для заданной гармоники'};
}
function iecSpecialGroupingFactors(context={}){
 const m=String(context.installMethod||'').toUpperCase(),n=Math.max(1,Math.floor(Number(context.circuits??context.groupCount??1))),spacing=String(context.groupSpacing||'touching'),source=IEC_SPECIAL_GROUPING.source;
 if(['MINERAL','MINERAL-INSULATED','MI'].includes(String(context.insulation||'').toUpperCase())&&Number(context.mineralSheathTempC??70)>=100)return {valid:true,factor:1,source:'IEC 60364-5-52:2009, Tables B.52.7/B.52.9, Note 2',table:['E','F','G'].includes(m)?'B.52.9':'B.52.7',reason:'Для этих таблиц примечание 2 не требует дополнительной поправки на группировку',circuits:n,spacing};
 if(n===1&&['D1','D2','E','F'].includes(m))return {valid:true,factor:1,source,table:m==='D1'?'B.52.19':m==='D2'?'B.52.18':m==='E'?'B.52.20':'B.52.21',reason:'',circuits:1,spacing};
 const find=(xs,v)=>xs.findIndex(x=>x===v),pick=(matrix,rows,cols)=>{const ri=find(rows,n),ci=find(cols,spacing);return ri>=0&&ci>=0?matrix[ri][ci]:null};
 let factor=null,table='';
 if(m==='D2'){const key=spacing==='touching'?'touching':spacing==='1D'?'1D':spacing;factor=pick(IEC_SPECIAL_GROUPING.B52_18.rows,IEC_SPECIAL_GROUPING.B52_18.circuits,IEC_SPECIAL_GROUPING.B52_18.spacing);table='B.52.18';}
 else if(m==='D1'){const single=context.cableType==='single-core',t=single?IEC_SPECIAL_GROUPING.B52_19_singlecore:IEC_SPECIAL_GROUPING.B52_19_multicore;factor=pick(t.rows,t.circuits,t.spacing);table='B.52.19';}
 else if(m==='E'||m==='F'){
  const trays=Math.max(1,Math.floor(Number(context.trayCount??1))),cables=Math.max(1,Math.floor(Number(context.cablesPerTray??n))),ti=find(IEC_SPECIAL_GROUPING.B52_20.trayCount,trays),ci=find(IEC_SPECIAL_GROUPING.B52_20.cablesPerTray,cables),lay=String(context.trayType||'ladder'),sp=spacing==='touching'?'touching':'spaced';
  if(m==='E'){const k=lay==='vertical-perforated'?'verticalPerforated':lay==='perforated'?'perforated':lay==='unperforated'?'unperforated':lay==='ladder'?'ladder':null,mat=k?IEC_SPECIAL_GROUPING.B52_20[sp][k]:null;factor=ti>=0&&ci>=0&&mat&&ti<mat.length?mat[ti][ci]:null;table='B.52.20';}
  else {const arr=String(context.cableArrangement||'flat').toLowerCase(),vertical=lay==='vertical-perforated',isTrefoil=['trefoil','triangle','треугольник'].includes(arr),isFlat=['flat','horizontal','плоско','плоско-касание'].includes(arr);let key=null;if(sp==='touching')key=vertical?'verticalPerforatedTouching':lay==='perforated'?'perforatedTouching':lay==='ladder'?'ladderTouching':null;else if(vertical&&isTrefoil)key='verticalPerforatedSpacedTrefoil';else if(lay==='perforated'&&isFlat)key='perforatedSpacedFlat';else if(lay==='ladder'&&isTrefoil)key='ladderSpacedTrefoil';const mat=key?IEC_SPECIAL_GROUPING.B52_21[key]:null;factor=ti>=0&&mat&&ti<mat.length&&ci>=0?mat[ti][ci]:null;table='B.52.21';}
 }
 if(factor==null)return {valid:false,factor:null,source,table,reason:`Для метода ${m}, числа цепей ${n}, расстояния ${spacing} и выбранной компоновки нет точного коэффициента ${table||'B.52.18–B.52.21'}; интерполяция запрещена.`};
 return {valid:true,factor,source,table,reason:'',circuits:n,spacing};
}
function iecCorrectionFactors(context={}){
 const method=String(context.installMethod||'').toUpperCase(),ins=String(context.insulation||'PVC').toUpperCase(),soil=/^D[12]$/.test(method),temp=Number(context.ambientC??(soil?20:30));
 const mineral=['MINERAL','MINERAL-INSULATED','MI'].includes(ins),mineralBare105=mineral&&Number(context.mineralSheathTempC??70)>=100;
 if(!mineral&&!['PVC','XLPE','EPR','XLPE/EPR'].includes(ins))return {valid:false,temperature:null,grouping:null,soil:null,source:IEC_CORRECTIONS.source,reason:'Тип изоляции отсутствует в матрице IEC'};
 if(mineral&&soil)return {valid:false,temperature:null,grouping:null,soil:null,source:IEC_CORRECTIONS.source,reason:'Таблицы B.52.6–B.52.9 для минеральной изоляции относятся к указанным условиям в воздухе; грунтовые значения не подменяются'};
 const insKey=mineral?(mineralBare105?'MINERAL105':'MINERAL70'):(ins==='PVC'?'PVC':'XLPE');
 const tf=soil?tableFactorAt(IEC_CORRECTIONS.groundTemperatureC,IEC_CORRECTIONS.ground[insKey],temp):tableFactorAt(IEC_CORRECTIONS.airTemperatureC,IEC_CORRECTIONS.air[insKey],temp);
 if(tf==null)return {valid:false,temperature:null,grouping:null,soil:null,source:IEC_CORRECTIONS.source,reason:`Температура ${temp} °C отсутствует в применимой таблице IEC; экстраполяция запрещена`};
 const circuits=Math.max(1,Math.floor(Number(context.circuits??context.groupCount??1)));
 const layout=String(context.groupLayout||'bunched');
 const groupKey=({bunched:'bunched','single-layer-wall':'wall','single-layer-ceiling':'ceiling','single-layer-perforated-tray':'perforated','single-layer-ladder':'ladder'})[layout]||'bunched';
 const gvals=IEC_CORRECTIONS.grouping[groupKey],counts=groupKey==='bunched'?[1,2,3,4,5,6,7,8,9,12,16,20]:[1,2,3,4,5,6,7,8,9];
 const specialGrouping=soil||(['E','F'].includes(method)&&context.install==='tray'),noGrouping=method==='G';const gi=(mineralBare105||specialGrouping||noGrouping)?-1:counts.indexOf(circuits);let gf=(mineralBare105||specialGrouping||noGrouping)?1:(gi>=0?gvals[gi]:null);
 if(gf==null)return {valid:false,temperature:tf,grouping:null,soil:null,source:IEC_CORRECTIONS.source,reason:`Для ${circuits} цепей и выбранной схемы группировки в таблице IEC нет значения`};
 let soilFactor=1;
 if(soil&&context.soilResistivityKmw!=null){const sr=String(Number(context.soilResistivityKmw));const v=IEC_CORRECTIONS.soilResistivity[context.soilInstallation==='direct'?'direct':'duct'][sr];if(!Number.isFinite(v))return {valid:false,temperature:tf,grouping:gf,soil:null,source:IEC_CORRECTIONS.source,reason:'Тепловое сопротивление грунта должно совпадать с точкой таблицы B.52.16 (0,5; 0,7; 1; 1,5; 2; 2,5; 3 K·m/W)'};soilFactor=v;}
 const sheathTouchFactor=mineral&&context.mineralBareExposedTouch===true&&Number(context.mineralSheathTempC??70)<100?.9:1;
 return {valid:true,temperature:tf,grouping:gf,soil:soilFactor,sheathTouchFactor,total:tf*gf*soilFactor*sheathTouchFactor,source:IEC_CORRECTIONS.source,reason:'',groupLayout:groupKey,circuits,tableCircuitColumn:counts[gi]};
}
// Cross-section keys must be canonical ('4', not '4.0'), otherwise lookups by numeric section silently miss.
function canonicalSections(t){if(!t||typeof t!=='object')return t;const out={};for(const [k,v] of Object.entries(t)){const n=Number(String(k).replace(',','.'));out[Number.isFinite(n)&&n>0?String(n):k]=v}return out}
function ampacityTable(material,context={}){return canonicalSections(ampacityTableRaw(material,context))}
function ampacityTableRaw(material,context={}){const mat=material==='al'?'al':'cu';if(['manual','mixed'].includes(state.mode)){const t=table()[mat];if(Object.keys(t).length)return t;if(state.mode==='manual')return {}}if(state.profile==='iec'){if(context.diameterMm||context.diameter||context.d){return iec61597Table(mat,context)||{}}return iecTable(mat,context)||{}}if(state.profile==='pue'){return pueTable(mat,context)||{}}if(state.profile==='nf'){return nfTable(mat,context)||{}}if(state.profile==='bs7671'){return bs7671Table(mat,context)||{}}if(state.profile==='aszns'){return asnzsTable(mat,context)||{}}if(state.profile==='is'){return isTable(mat,context)||{}}if(state.profile==='vde'){return vdeTable(mat,context)||{}}if(state.profile==='iec60204'){return iec60204Table(mat,context)||{}}if(state.profile==='iec61439'){return iec61439Table(mat,context)||{}}if(state.profile==='hd60364'){return hd60364Table(mat,context)||{}}return {}}
function ampacityOrigin(material,context={}){const mat=material==='al'?'al':'cu';if(['manual','mixed'].includes(state.mode)&&Object.keys(table()[mat]).length)return 'manual';if(state.mode==='manual')return 'unsupported';{const x=extraTable(state.profile,mat,context);if(x!==undefined)return x?'extra-table':'unsupported'}if(state.profile==='iec'){if(context.diameterMm||context.diameter||context.d){return iec61597Table(mat,context)?'iec61597-table':'unsupported'}return iecTable(mat,context)?'iec-table':'unsupported'}if(state.profile==='pue')return pueTable(mat,context)?'pue-table':'unsupported';if(state.profile==='nf')return nfTable(mat,context)?'nf-table':'unsupported';if(state.profile==='bs7671')return bs7671Table(mat,context)?'bs7671-table':'unsupported';if(state.profile==='aszns')return asnzsTable(mat,context)?'asnzs-table':'unsupported';if(state.profile==='is')return isTable(mat,context)?'is-table':'unsupported';if(state.profile==='vde')return vdeTable(mat,context)?'vde-table':'unsupported';if(state.profile==='iec60204')return iec60204Table(mat,context)?'iec60204-table':'unsupported';if(state.profile==='iec61439')return iec61439Table(mat,context)?'iec61439-table':'unsupported';if(state.profile==='hd60364')return hd60364Table(mat,context)?'hd60364-table':'unsupported';return 'unsupported'}
function numberField(key,max=1e9){const n=Number(String(state[key]??'').trim().replace(',','.'));return String(state[key]??'').trim()!==''&&Number.isFinite(n)&&n>0&&n<=max?n:null}
function maxVoltageDrop(){return ['manual','mixed'].includes(state.mode)?numberField('maxVoltageDrop',100):null}
function tripMultiplier(){return ['manual','mixed'].includes(state.mode)?numberField('tripMultiplier',50):null}
const CRITERIA={
 conduit_fill_pct:{label:'Допустимое заполнение трубы',unit:'%',max:100,modules:['conduitfill']},
 thd_limit_pct:{label:'Пользовательский порог THD',unit:'%',max:100,modules:['harmonics_thd']},
 voltage_imbalance_pct:{label:'Порог пользовательского критерия несимметрии напряжений',unit:'%',max:100,modules:['voltage_imbalance']},
 current_imbalance_pct:{label:'Порог пользовательского критерия несимметрии токов',unit:'%',max:100,modules:['current_imbalance']},
 emergency_runtime_h:{label:'Минимальная автономность',unit:'ч',max:10000,modules:['emergency_lighting']},
 insulation_min_mohm:{label:'Минимальное сопротивление изоляции',unit:'МОм',max:1e9,modules:['insnorm']},
 selectivity_margin_s:{label:'Минимальный временной запас селективности',unit:'с',max:100,modules:['selectivity_check']}
};
function criteria(){const out={};for(const p of parseCsv(state.criteriaCsv,2)){const key=p[0],value=Number(String(p[1]).replace(',','.'));if(CRITERIA[key]&&Number.isFinite(value)&&value>0&&value<=CRITERIA[key].max)out[key]={value,unit:CRITERIA[key].unit,source:p[2]||state.notes||'Пользовательский критерий'}}return out}
function criterion(key){if(!['manual','mixed'].includes(state.mode))return null;return criteria()[key]||null}
function exportData(){const active=selectionProfileId(state.profile)||'iec';return {schema:'electroassist.normative-profiles',schemaVersion:1,exportedAt:new Date().toISOString(),activeProfile:active,profiles:Object.fromEntries(SELECTABLE_PROFILE_IDS.map(id=>[id,settingsFor(id)]))}}
function importData(data){if(!data||data.schema!=='electroassist.normative-profiles'||data.schemaVersion!==1||!data.profiles||typeof data.profiles!=='object')return {ok:false,error:'Неподдерживаемый формат файла нормативных профилей.'};const nextProfiles={...state.profileData},warnings=[];for(const id of SELECTABLE_PROFILE_IDS){const row=data.profiles[id]||(id==='pue'?data.profiles.gost:null);if(!row)continue;const clean={};for(const k of FIELDS)if(row[k]!==undefined)clean[k]=String(row[k]??'');const check=validate({...DEFAULT,...clean,profile:id});if(!check.valid)return {ok:false,error:`Профиль «${PROFILES[id].label}»: ${check.errors.join(' ')}`};nextProfiles[id]={...DEFAULT,...clean};warnings.push(...check.warnings.map(w=>`${PROFILES[id].label}: ${w}`))}const ignored=Object.keys(data.profiles).filter(id=>!SELECTABLE_PROFILE_IDS.includes(id)&&id!=='gost');if(ignored.length)warnings.push(`Игнорированы недоступные профили: ${ignored.join(', ')}.`);const active=selectionProfileId(data.activeProfile)||selectionProfileId(state.profile)||'iec';state={...state,...(nextProfiles[active]||{}),profile:active,profileData:nextProfiles};try{localStorage.setItem(KEY,JSON.stringify(state))}catch(_){}return {ok:true,warnings}}
function validate(next={}){const x={...state,...next},errors=[],warnings=[];
 if(!['database','manual','mixed'].includes(x.mode))errors.push('Неизвестный режим данных.');
 const drop=String(x.maxVoltageDrop??'').trim(),trip=String(x.tripMultiplier??'').trim();if(drop&&(!Number.isFinite(Number(drop.replace(',','.')))||Number(drop.replace(',','.'))<=0||Number(drop.replace(',','.'))>100))errors.push('Предел падения напряжения должен быть в диапазоне (0; 100] %.');if(trip&&(!Number.isFinite(Number(trip.replace(',','.')))||Number(trip.replace(',','.'))<=0||Number(trip.replace(',','.'))>50))errors.push('Множитель расцепления должен быть в диапазоне (0; 50].');
 String(x.ampacityCsv||'').split(/\r?\n/).forEach((line,i)=>{const q=line.trim();if(!q||q.startsWith('#'))return;const delim=q.includes(';')?';':q.includes('\t')?'\t':',';const a=q.split(delim).map(v=>v.trim());const mat=/^(cu|copper|медь|al|aluminium|алюминий)$/i.test(a[0]||''),sec=Number(String(a[1]||'').replace(',','.')),amps=Number(String(a[2]||'').replace(',','.'));if(a.length<3||!mat||!Number.isFinite(sec)||sec<=0||!Number.isFinite(amps)||amps<=0)errors.push(`Таблица допустимого тока, строка ${i+1}: ожидается материал;сечение;ток с положительными числами.`);if(a.length>=3&&!a[3]&&!x.notes)warnings.push(`Строка таблицы допустимого тока ${i+1} не имеет указанного источника.`)});
 String(x.criteriaCsv||'').split(/\r?\n/).forEach((line,i)=>{const q=line.trim();if(!q||q.startsWith('#'))return;const delim=q.includes(';')?';':q.includes('\t')?'\t':',';const a=q.split(delim).map(v=>v.trim()),def=CRITERIA[a[0]],value=Number(String(a[1]||'').replace(',','.'));if(!def||!Number.isFinite(value)||value<=0||value>def.max)errors.push(`Критерии, строка ${i+1}: неизвестный ключ или значение вне допустимого диапазона.`);else if(!a[2]&&!x.notes)warnings.push(`Критерий ${a[0]} не имеет указанного источника.`)});
 if(x.mode==='manual'&&!String(x.ampacityCsv||'').trim())warnings.push('Ручной режим выбран, но таблица допустимого тока пуста. Кабельные расчёты не будут иметь нормативной таблицы.');
 if(!String(x.revision||'').trim()&&x.profile!=='custom')warnings.push('Редакция стандарта/документа не указана.');
 return {valid:errors.length===0,errors,warnings};
}
const TOPICS={
 ampacity:{label:'Допустимый ток и выбор сечения',ids:['quick','cablemulti','cable_sizing_full','cablebybreaker','cablebywire','cable_ampacity_correct','cable_protect','cable_gland_select','cable_routing_planner','instrument_cable_check','mcb','motor_mpcb_select','motor_fuse_select','motor_coordination_check','motor_select','bare_wire_ampacity_pue','bare_round_misc_ampacity_pue','busbar_package_box_pue','cable_overload_pue','motor_nec_430']},
 voltage_drop:{label:'Падение напряжения',ids:['quick','cablemulti','cable_sizing_full','cablelength','cablebydrop','cableparams','distributed','series_drop','loop_voltage_budget','asu_branch_protection']},
 short_circuit:{label:'Ток КЗ и автоматическое отключение',ids:['trafo','cablemulti','cable_sizing_full','cablesc','network_sc','loop','loop2','cablelength','cable_max_length_ik','cable_protect','cablethermal','motor_coordination_check','motor_mpcb_select','motor_fuse_select','selectivity_check']},
 protection:{label:'Защитные аппараты и координация',ids:['mcb','loop','loop2','uzosel','uzotest','selectivity_check','spd_check','spd_select','earth','insnorm','cable_protect','cable_sizing_full','motor_starter_select','motor_mpcb_select','motor_fuse_select','motor_coordination_check','motor_reversing_starter','motor_star_delta_check','asu_branch_protection','intrinsic_safety_loop_check','mccb_calibration_csa_5_16','contactor_test_iec_60947_4','overload_relay_iec_60947_4_1','motor_nec_430']},
 grounding:{label:'Заземление и защитные проводники',ids:['earth','loop','loop2','insnorm','cable_protect','cable_sizing_full','lightning_protection_screen','spd_select','spd_check','vl_earthing_limit_pue','earth_electrode_min_pue','nec_egc_250_122']},
 installation:{label:'Монтаж и заполнение трасс',ids:['conduitfill','cable_sizing_full','cable_gland_select','cable_routing_planner','instrument_cable_check','emc_cable_guidance']},
 thermal:{label:'Нагрев и термическая стойкость',ids:['busbar','busbarcalc','conductor_heat','cablethermal','cable_sizing_full','motor','motorstart','motor_current_power','motor_measurements','transformer_turns','trafo_perf','transformer_parallel_compat','vfdreactor','vfd_filter_select','vfd_brake_resistor_select','motor_duty_cycle_iec_60034_1','motor_temp_rise_iec_60034_1','motor_losses_iec_60034_2_2','motor_nec_430']},
 power_quality:{label:'Качество электроэнергии',ids:['harmonics_thd','voltage_imbalance','neutral','phasebalance','current_imbalance']},
 emergency_lighting:{label:'Аварийное освещение и автономность',ids:['emergency_lighting']},
 insulation:{label:'Изоляция и критерии испытаний',ids:['insul','insnorm','intrinsic_safety_loop_check']},
 equipment:{label:'Параметры оборудования и данные изготовителя',ids:['motor','start','motorstart','motor_current_power','motor_measurements','motor_speed_torque','motor_select','trafo','trafo_perf','trafoinrush','transformer_winding','transformer_turns','transformer_parallel_compat','vfd','vfdreactor','spd_check','spd_select','selectivity_check','motor_starter_select','motor_mpcb_select','motor_fuse_select','motor_coordination_check','motor_reversing_starter','motor_star_delta_check','control_transformer_select','asu_interposing_relay','asu_psu_select','asu_redundant_psu','asu_dc_ups_select','ssr_select','coil_suppressor_select','vfd_brake_resistor_select','vfd_filter_select','motor_duty_cycle_iec_60034_1','motor_temp_rise_iec_60034_1','motor_losses_iec_60034_2_2','motor_nec_430']},
 instrumentation:{label:'Стандартизованные характеристики датчиков и измерительных цепей',ids:['rtd','tc','pcal','sieres','insnorm','kip_channel_error','metrology_error_budget_full','calibration_curve_points','gas_standard_conditions_full','dpflow_iso5167_equation','loop_voltage_budget','plc_sensor_compat','signal_isolator_select','instrument_cable_check','measurement_circuit_design','emc_coupling_estimate','emc_cable_guidance']},
 signal_loop:{label:'Токовая петля 4–20 мА и диагностика NAMUR NE43',ids:['signal_scaling_diagnostics']},
 metrology:{label:'Метрология и критерии точности',ids:['pcal','vari','redu','rms','tcorr','cal','kip_channel_error','metrology_error_budget_full','calibration_curve_points','temperature_correction_expansion']},
 lightning:{label:'Молниезащита и УЗИП',ids:['lightning_protection_screen','spd_select','spd_check']},
 process:{label:'Технологические расчёты по стандарту',ids:['dpflow_iso5167_equation','gas_standard_conditions_full','pipe_sizing_flow']},
 overhead_line:{label:'Воздушные линии и механическая прочность',ids:['vl_min_section_pue','vl_corona_diameter_pue']},
 enclosure:{label:'Оболочки, степень защиты IP и внешние воздействия',ids:['fire_zone_ip_pue']},
 switchgear_test:{label:'Испытания коммутационных аппаратов',ids:['mccb_calibration_csa_5_16','contactor_test_iec_60947_4','overload_relay_iec_60947_4_1']},
 rotating_machines:{label:'Вращающиеся машины: режимы, нагрев и потери',ids:['motor_duty_cycle_iec_60034_1','motor_temp_rise_iec_60034_1','motor_losses_iec_60034_2_2']}
};
// Explicit dependency registry: selectors appear only when the selected tool uses
// a standard table, correction factor, limit, equipment rule, or acceptance criterion.
// Never infer relevance from display names; pure conversions (e.g. pulse-counter power) stay norm-free.

// Traceable normative dependency registry. References are guidance, not a claim that
// every clause/table is embedded or that the selected jurisdiction adopted this edition.
const NE43_REF={standard:'NAMUR NE43',clauses:'номинальный диапазон 4–20 мА; технически используемый диапазон 3,6–21 мА; зоны отказа, неопределённости и рабочая',scope:'Диагностика токовой петли 4–20 мА',embedded:'Реализован настраиваемый профиль: рабочий диапазон 4…20 мА, аварийные пороги 3,6/21 мА; пороги редактируются и проверяются по документации передатчика.'};
const NORMATIVE_REFERENCES={
 ampacity:{
  iec:{standard:'IEC 60364-5-52:2009',clauses:'Приложение B; таблицы B.52.x; поправочные таблицы и таблицы группировки, где применимо',scope:'Длительно допустимый ток кабелей и выбор системы электропроводки',embedded:'Частично: локальные таблицы соответствуют редакции 2009 г.; AMD1:2024 не включена.'},
  pue:{standard:'ПУЭ, гл. 1.3',clauses:'Таблицы 1.3.6/1.3.7 и применимые поправочные условия',scope:'Длительно допустимый ток кабелей в перечисленных конструкциях',embedded:'Частично: таблицы 1.3.6/1.3.7 встроены выборочно; строки температуры таблицы 1.3.3 и поддержанные условия группировки таблицы 1.3.12 реализованы; остальные таблицы ПУЭ проиндексированы, но полностью не закодированы.'}
 },
 voltage_drop:{iec:{standard:'IEC 60364-5-52:2009',clauses:'Пункт 525 и соответствующие национальные приложения/принятие',scope:'Допустимое падение напряжения и проектирование электропроводки',embedded:'Приложение рассчитывает ΔU, но универсальный допустимый предел не выводится; критерии проекта/юрисдикции должны быть заданы. AMD1:2024 не включена.'},pue:{standard:'ПУЭ и применимые проектные/отраслевые правила',clauses:'Применимые требования к отклонению напряжения и качеству электроснабжения',scope:'Расчёт падения напряжения и приёмка',embedded:'Падение напряжения рассчитывается; единый универсальный процент для всех нагрузок не принимается.'}},
 short_circuit:{iec:{standard:'серия IEC 60909; IEC 60364-4-43 и IEC 60364-5-54',clauses:'Ток КЗ, защита от сверхтока, термическая стойкость и защитные проводники',scope:'Проверка тока КЗ и термической стойкости кабеля',embedded:'Частично: реализованы отдельные формулы; полная модель сети, кривые аппаратов и все проверки для конкретной установки не реализованы.'},pue:{standard:'ПУЭ, гл. 1.4 и применимые главы',clauses:'Токи короткого замыкания и выбор/проверка оборудования',scope:'Ток КЗ и термическая стойкость',embedded:'Доступно только реализованное подмножество расчёта; требуются сопротивление источника и фактические характеристики аппаратов.'}},
 protection:{iec:{standard:'IEC 60364-4-41, IEC 60364-4-43, IEC 60364-5-53',clauses:'Защита от поражения электрическим током, защита от сверхтока, выбор защитных аппаратов',scope:'Автоматическое отключение и координация аппаратов',embedded:'Реализованы только отдельные критерии; времятоковые кривые, селективность и координацию изготовителя нужно проверять отдельно.'},pue:{standard:'ПУЭ, главы 1.7, 3.1 и применимые разделы',clauses:'Защитные меры, заземление и защита от сверхтока',scope:'Защита и автоматическое отключение',embedded:'Результат расчёта сам по себе не подтверждает соответствие всем требованиям к электроустановке.'}},
 grounding:{iec:{standard:'IEC 60364-5-54; IEC 60364-4-41',clauses:'Заземляющие устройства, защитные проводники и защита при повреждении',scope:'Выбор сечения PE-проводника и защита от поражения током',embedded:'Реализованы только отдельные расчёты; проверьте систему заземления, время отключения и принятие нормы в регионе.'},pue:{standard:'ПУЭ, гл. 1.7',clauses:'Заземление и защитные меры',scope:'Заземление и защитные проводники',embedded:'Не все требования к заземлителям, грунту и отключению моделируются.'}},
 installation:{iec:{standard:'IEC 60364-5-52:2009',clauses:'Способы прокладки, группировка, трассировка и системы электропроводки',scope:'Трассировка кабеля и способ прокладки',embedded:'Рассчитываются только методы из каталога и поддержанные таблицы редакции 2009 г.; AMD1:2024 не включена.'},pue:{standard:'ПУЭ, гл. 2.1 и 2.3; применимые разделы о монтаже',clauses:'Способы электропроводки и прокладка кабелей',scope:'Трассировка кабеля',embedded:'Общие обозначения «лоток/труба» не подставляются молча к неподдержанной таблице.'}},
 thermal:{iec:{standard:'IEC 60364-5-52; IEC 60949, где применимо',clauses:'Допустимый ток и термическая стойкость при КЗ',scope:'Нагрев кабеля/проводника и тепловые проверки',embedded:'Тепловые модели упрощены; проверьте фактический материал, изоляцию, окружающую среду и режим работы.'},pue:{standard:'ПУЭ, гл. 1.3 и применимые стандарты на оборудование',clauses:'Допустимый ток и термическая стойкость',scope:'Нагрев кабеля/проводника',embedded:'Доступны только выбранные таблицы и поправочные коэффициенты.'}},
 insulation:{iec:{standard:'IEC 60364-6; серия IEC 61557 и применимые стандарты на продукцию',clauses:'Проверка и измерения сопротивления изоляции',scope:'Испытание и приёмка изоляции',embedded:'Испытательное напряжение и пределы зависят от оборудования и применимого стандарта; не применяйте универсальный порог вслепую.'},pue:{standard:'ПУЭ, применимые главы и документация на испытания оборудования',clauses:'Требования к изоляции и испытания',scope:'Проверки изоляции',embedded:'Представлены только выбранные пределы/указания.'}},
 instrumentation:{iec:{standard:'IEC 60751, серия IEC 60584, IEC 61131-2, серия IEC 61326, где применимо',clauses:'Характеристики датчиков, входы/выходы ПЛК и ЭМС',scope:'Расчёты ТС/термопар и измерительных цепей',embedded:'Зависит от расчёта; стандарты применимы только при совпадении типа прибора и условий измерения.'},pue:{standard:'ПУЭ и применимые ГОСТ/IEC на средства измерений',clauses:'Безопасность монтажа; точность датчика по стандарту на продукцию',scope:'Монтаж измерительных цепей и расчёты датчиков',embedded:'Код монтажа сам по себе не задаёт все метрологические пределы.'}},
 signal_loop:{iec:NE43_REF,pue:NE43_REF,manufacturer:NE43_REF,custom:NE43_REF},
 power_quality:{iec:{standard:'серия IEC 61000; IEC 60364-5-52, если затрагивается выбор кабеля',clauses:'Гармоники, характеристики напряжения и ЭМС',scope:'Показатели качества электроэнергии',embedded:'Показатели рассчитываются, но пределы соответствия зависят от точки сети, оборудования и применимой части стандарта.'},pue:{standard:'ГОСТ 32144 и применимые разделы ПУЭ',clauses:'Показатели и пределы качества электроэнергии',scope:'Качество напряжения и гармоники',embedded:'Нужно подтвердить применимую точку измерения, категорию и редакцию.'}},
 metrology:{iec:{standard:'JCGM 100 (GUM); применимые стандарты по калибровке и датчикам',clauses:'Неопределённость измерений и калибровка',scope:'Бюджет неопределённости и расчёты калибровки',embedded:'Метрологические расчёты требуют заданных распределений, коэффициента охвата и прослеживаемых исходных данных.'}},
 emergency_lighting:{iec:{standard:'Применимые национальные строительные/пожарные правила и стандарты на аварийное освещение',clauses:'Длительность работы и монтаж аварийного освещения',scope:'Оценка автономности',embedded:'Оценка батареи/времени работы не доказывает соответствие нормам; нужны правила юрисдикции и назначения помещения.'}},
 lightning:{iec:{standard:'серия IEC 62305; серия IEC 61643',clauses:'Молниезащита и устройства защиты от импульсных перенапряжений',scope:'Оценка риска молнии и выбор/проверка УЗИП',embedded:'Выбор зависит от системы заземления, подверженности, координации и данных изготовителя.'}},
 equipment:{iec:{standard:'Применимый стандарт IEC/EN на продукцию и паспорт изготовителя',clauses:'Номиналы, координация и рабочие пределы конкретного оборудования',scope:'Подбор и совместимость оборудования',embedded:'Данные конкретного изготовителя/модели имеют приоритет над общими оценками.'}},
 process:{iec:{standard:'серия ISO 5167 для измерения расхода по перепаду давления; применимый стандарт на приведение газа к стандартным условиям',clauses:'Геометрия сужающего устройства, уравнение расхода и условия приведения',scope:'Расчёты измерения расхода',embedded:'Поддерживаются только явно реализованные уравнения и диапазоны входных данных.'}},
 overhead_line:{pue:{standard:'ПУЭ, гл. 2.1, 2.3 и 2.5',clauses:'Наименьшие сечения и диаметры проводов ВЛ; условия короны',scope:'Механическая прочность и корона проводов ВЛ',embedded:'Частично: только реализованные пределы; пролёт, гололёдно-ветровые нагрузки и рельеф не моделируются.'}},
 enclosure:{pue:{standard:'ПУЭ, гл. 7.3 и 7.4',clauses:'Наименьшая степень защиты IP оболочек и светильников в пожароопасных зонах',scope:'Степень защиты оболочек',embedded:'Частично: только реализованная таблица зон/IP; сертификация оборудования не проверяется.'}},
 switchgear_test:{iec:{standard:'IEC 60947-4-1; IEC 60947-4-3',clauses:'Категории применения, испытательные токи включения/отключения и классы расцепления',scope:'Испытания контакторов, пускателей и реле перегрузки',embedded:'Частично: только выбранные категории, испытательные токи и классы.'}},
 rotating_machines:{iec:{standard:'IEC 60034-1; IEC 60034-2-2',clauses:'Режимы работы, пределы превышения температуры, определение потерь и КПД',scope:'Режимы, нагрев, потери и КПД вращающихся машин',embedded:'Частично: только выбранные режимы, температуры и методы определения потерь.'}}
};
// Per-calculation references for tools that are built on one specific standard.
// These take precedence over topic-level references so a PUE overhead-line tool
// never inherits an IEC cable-ampacity clause just because both share a topic.
const TOOL_REFERENCES={
 bare_wire_ampacity_pue:{pue:{standard:'ПУЭ, гл. 1.3',clauses:'Таблицы допустимого длительного тока неизолированных проводов',scope:'Допустимый ток неизолированных проводов',embedded:'Частично: только реализованные строки ПУЭ; материал, сечение и условия прокладки проводника должны соответствовать таблице.'},iec:{standard:'серия IEC 61597',clauses:'Допустимый ток неизолированных проводников и шин',scope:'Допустимый ток неизолированных проводов и шин',embedded:'Реализовано — тепловой баланс по IEC TR 61597:2021, п. 5, для круглых неизолированных проводников (Cu/Al); входные данные: диаметр, температура окружающей среды, скорость ветра, солнечная радиация, излучательная способность, поглощение и максимальная температура проводника.'}},
 bare_round_misc_ampacity_pue:{pue:{standard:'ПУЭ, гл. 1.3',clauses:'Таблицы для круглых шин, бронзовых и стальных проводов',scope:'Допустимый ток шин и нестандартных проводников',embedded:'Частично: только выбранные строки ПУЭ.'},iec:{standard:'серия IEC 61597',clauses:'Допустимый ток неизолированных проводников и шин',scope:'Допустимый ток шин и стальных/бронзовых проводов',embedded:'Реализовано — тепловой баланс по IEC TR 61597:2021, п. 5, для круглых неизолированных проводников (Cu/Al); входные данные: диаметр, температура окружающей среды, скорость ветра, солнечная радиация, излучательная способность, поглощение и максимальная температура проводника.'}},
 busbar_package_box_pue:{pue:{standard:'ПУЭ, гл. 1.3',clauses:'Таблицы для четырёхполосного пакета и коробчатого сечения шин',scope:'Допустимый ток шин',embedded:'Частично: только выбранные строки ПУЭ.'}},
  cable_overload_pue:{
   iec:{standard:'IEC 60364-4-43',clauses:'§433.1: Ib ≤ In ≤ Iz и I2 ≤ 1,45 × Iz с принятой условностью защитного аппарата',scope:'Защита кабеля от перегрузки',embedded:'Не реализовано в cable_overload_pue — проверки перегрузки по IEC в этом расчёте отсутствуют; выбор IEC даёт явный отказ.'},
   pue:{standard:'ПУЭ, гл. 1.3',clauses:'Таблицы 1.3.1 (кратковременная перегрузка) и 1.3.2 (послеаварийная перегрузка) для кабелей до 10 кВ с бумажной пропитанной изоляцией',scope:'Кратковременная и послеаварийная перегрузка кабеля',embedded:'Частично: только реализованные таблицы перегрузки; тип изоляции, класс напряжения и условия предварительной нагрузки должны соответствовать таблице.'}
  },
 vl_min_section_pue:{pue:{standard:'ПУЭ, гл. 2.4 и 2.5',clauses:'Наименьшие сечения проводов ВЛ по механической прочности',scope:'Механическая прочность проводов ВЛ',embedded:'Частично: только реализованные минимальные сечения; пролёт, нагрузки и рельеф не моделируются.'},iec:{standard:'BS EN 50341-2-18:2016, шведские национальные нормативные аспекты (NNA)',clauses:'§9.2.1 / табл. 9.1/SE.1; §9.3.1 / табл. 9.2/SE.1; §9.4 / табл. 9.3/SE.1',scope:'Минимальные сечения проводов ВЛ по материалу и классу наибольшего напряжения системы Us',embedded:'Частично: только шведские таблицы NNA минимальных сечений по материалу проводника и классу Us; это не полный механический расчёт линии, а выбор сечения по радиопомехам выше 84 кВ требует отдельной проверки.'}},
 vl_earthing_limit_pue:{pue:{standard:'ПУЭ, гл. 1.7 и 2.5',clauses:'Наибольшее сопротивление заземляющего устройства опор ВЛ',scope:'Заземление опор ВЛ',embedded:'Частично: только реализованные пределы сопротивления; грунт и геометрия заземлителей моделируются не полностью.'},iec:{standard:'IEC 60364-5-54',clauses:'Заземляющие устройства и защитные проводники',scope:'Заземление опор ВЛ',embedded:'Не реализовано — значения заземления IEC для опор ВЛ не встроены; выбор IEC даёт явный отказ.'}},
 vl_corona_diameter_pue:{pue:{standard:'ПУЭ, гл. 2.5',clauses:'Наименьший диаметр проводов по условиям короны',scope:'Корона проводов ВЛ выше 1 кВ',embedded:'Частично: только реализованные пределы диаметра; высота над уровнем моря и погодные условия не моделируются.'},iec:{standard:'IEC 60826',clauses:'Критерии проектирования короны для воздушных линий электропередачи',scope:'Корона проводов ВЛ выше 1 кВ',embedded:'Не реализовано — значения короны IEC 60826 не встроены; выбор IEC даёт явный отказ.'}},
 fire_zone_ip_pue:{pue:{standard:'ПУЭ, гл. 7.3 и 7.4',clauses:'Наименьшая степень защиты IP оболочек и светильников в пожароопасных зонах',scope:'Степень защиты оболочек',embedded:'Частично: только реализованная таблица зон/IP; сертификация оборудования не проверяется.'},iec:{standard:'серия IEC 60079',clauses:'Взрывоопасные среды — защита оборудования оболочкой (IP)',scope:'Степень защиты IP в пожароопасных зонах',embedded:'Не реализовано — значения IP по IEC 60079 не встроены; выбор IEC даёт явный отказ.'}},
 spd_check:{
  iec:{standard:'IEC 62305-3:2010; IEC 60364-4-44:2007+AMD1:2015',clauses:'6.2.4–6.2.5 (IEC 61643-1/-21; Up ниже импульсной стойкости; координация по IEC 62305-4); 443.3.2 и таблица 44.B (требуемое Uw по категории перенапряжений)',scope:'Проверка параметров УЗИП и требуемого Uw',embedded:'Частично: таблица 44.B встроена; тип УЗИП, Iimp/In/Imax, координация и данные изготовителя не выбираются.'},
  pue:{standard:'ПУЭ, гл. 7.1; ГОСТ Р МЭК 62305-3-2006',clauses:'ПУЭ 7.1.22 (УЗИП при воздушном вводе); 6.2.4–6.2.5 (IEC 61643-12; Up ниже импульсной стойкости; координация по IEC 62305-4)',scope:'Проверка параметров УЗИП по ПУЭ/ГОСТ',embedded:'Частично: требования встроены; числовой таблицы выбора Uc/Up в ПУЭ/ГОСТ нет — таблица 44.B IEC не подставляется.'}
 },
 earth_electrode_min_pue:{pue:{standard:'ПУЭ, гл. 1.7',clauses:'Наименьшие размеры заземлителей и заземляющих проводников в земле',scope:'Заземлители и заземляющие проводники',embedded:'Частично: только реализованные минимальные размеры.'}},
 nec_egc_250_122:{iec:{standard:'IEC 60364-5-54',clauses:'Сечение защитного проводника: таблица 54.2 и адиабатическая проверка',scope:'Сечение защитного проводника (PE)',embedded:'Частично: реализованы таблица 54.2 минимального сечения PE по фазному проводнику и адиабатическая проверка k²S²; материал и условия повреждения должны соответствовать.'}},
 mccb_calibration_csa_5_16:{iec:{standard:'IEC 60947-2',clauses:'Условный ток неотключения 1,05 × In; условный ток отключения 1,3 × In; условное время 1 ч (In ≤ 63 A) / 2 ч (In > 63 A); категории мгновенного расцепления',scope:'Калибровка автоматических выключателей',embedded:'Частично: только условные калибровочные токи и времена; времятоковые кривые и координация зависят от изготовителя.'}},
 motor_nec_430:{iec:{standard:'IEC 60947-4-1',clauses:'Приложение G, таблица G.1; таблица 2; 5.7.4; 5.8; 8.2.5.1; IEC 60364-5-52, 523.1',scope:'Двигатели и их цепи',embedded:'Частично: только ориентировочные токи и классы расцепления; координация при КЗ зависит от изготовителя.'},pue:{standard:'ПУЭ',clauses:'3.1.9, 3.1.12, 5.3.56, 5.3.57',scope:'Двигатели и их цепи',embedded:'Частично: в ПУЭ нет таблицы тока полной нагрузки двигателей; требуется ток с шильдика.'}},
 motor_duty_cycle_iec_60034_1:{iec:{standard:'IEC 60034-1',clauses:'Режимы работы S1–S10 и их обозначения',scope:'Режимы работы вращающихся машин',embedded:'Только определения и обозначения; тепловая проверка выполняется отдельно.'}},
 motor_temp_rise_iec_60034_1:{iec:{standard:'IEC 60034-1',clauses:'Пределы превышения температуры и поправки',scope:'Допустимое превышение температуры обмоток',embedded:'Частично: только выбранные классы изоляции/условия охлаждения.'}},
 contactor_test_iec_60947_4:{iec:{standard:'IEC 60947-4-1; IEC 60947-4-3',clauses:'Категории применения, испытательные токи включения/отключения',scope:'Испытания контакторов и пускателей',embedded:'Частично: только выбранные категории/испытательные токи.'}},
 overload_relay_iec_60947_4_1:{iec:{standard:'IEC 60947-4-1',clauses:'Классы расцепления и допуски пусковых условий',scope:'Реле перегрузки двигателя',embedded:'Частично: только выбранные классы расцепления.'}},
 motor_losses_iec_60034_2_2:{iec:{standard:'IEC 60034-2-2',clauses:'Методы определения потерь для крупных машин',scope:'Потери и КПД крупных машин',embedded:'Частично: только выбранные методы определения потерь.'}}
};
 function selectableRegistry(registry){return Object.fromEntries(Object.entries(registry).map(([key,profiles])=>[key,Object.fromEntries(SELECTABLE_PROFILE_IDS.filter(id=>profiles[id]).map(id=>[id,profiles[id]]))]).filter(([,profiles])=>Object.keys(profiles).length))}
 const SELECTABLE_NORMATIVE_REFERENCES=selectableRegistry(NORMATIVE_REFERENCES);
 const SELECTABLE_TOOL_REFERENCES=selectableRegistry(TOOL_REFERENCES);
// Calculations with no normative table/limit: physics, unit conversions, coding
// and control simulations. Kept explicit so a missing registry entry cannot be
// mistaken for an unimplemented standard.
const NORM_FREE_REASONS={
 'pure-formula':'Физическая или геометрическая формула; нормативный предел не задаётся.',
 'unit-conversion':'Преобразование единиц, номиналов или размерных обозначений.',
 'coding':'Кодировка, маркировка или представление данных; нормативный предел не применяется.',
 'measurement-method':'Метод измерения; результат зависит от методики и приборов, а не от таблицы норматива.',
 'control-simulation':'Моделирование или настройка регулятора; критерий задаётся проектом.',
 'datasheet-formula':'Формула использует введённые данные паспорта или проекта; универсальный нормативный предел не задаётся.'
};
const NORM_FREE_GROUPS={
 'unit-conversion':['cv_temp','cv_len','cv_press','cv_pow','cv_energy','cv_battery','cv_speed','cv_flow','cv_torque','cv_force','cv_mass','cv_vol','cv_time','cv_area','cv_freq','cv_angle','cv_lux','cv_visc','cv_dose','peak_rms','phi_trig','gauss_tesla','rpm_linear','data_units','awg','swg_wire','voltage_dbm','e24','fot_dbm_mw','fot_mw_dbm','fot_nm_pm','fot_pm_nm'],
 'coding':['crc','fl','color','smdr','capcode','indcol','movcode'],
 'measurement-method':['short','open','microohm4w','indmeas','ammeter_burden_resistance','resistance_temperature_correction','resistance_tcr_two_point','winding_temperature_resistance'],
 'control-simulation':['pid_zn_tuning','pid_closed_loop_sim','process_step_response','process_second_order_smith','smith_predictor_sim'],
 'datasheet-formula':['opt_loss_total','opt_budget','opt_splice_loss','opt_length','opt_margin','fbg_temp_wl','fbg_strain_wl','fbg_temp_comp','fbg_temp_sens','fbg_strain_sens','fbg_error','ntc','kty84','ics','motor_catalog','cable_catalog','transformer_catalog','vfd_catalog','vfd_accessories','thermal_relay_select','rcd_type_select','winding_wire_parallel','winding_slot_fill','winding_recalc_voltage','winding_recalc_poles','winding_pitch_layout','winding_length_copper_r20','winding_from_stator_geometry'],
 'pure-formula':['battery_runtime','antenna_length','cctv_storage','coil','ohm','led','rc','lc','div','combo','zener','bridge','current_divider','star_delta_res','passive_component_network_select','joule_heat','voltage_capacitor','coax','heater','power','comp','capacitor_kvar','meter','energy','water','mov','cap1','step','valve','lvlvol','lvlrange','flowpulse','hydro','massflow','wirelengthr','wiresectionr','wireRls','conductor_area_geometry','resconduct','cab','scale']
};
const NORM_FREE={};for(const [reason,ids] of Object.entries(NORM_FREE_GROUPS))for(const id of ids)NORM_FREE[id]=reason;
// Known normative dependence whose verified source is not embedded. The UI must
// say so explicitly instead of showing a value from another standard.
const NORMATIVE_GAPS={
 opt_att:{topic:'instrumentation',standard:'Паспорт оптического кабеля и проектная спецификация',reason:'Предупреждение использует фиксированный порог 20 дБ без указанного источника; допустимые потери и запас должны определяться бюджетом конкретного канала и паспортами оборудования.'},
 mm:{topic:'metrology',standard:'JCGM 100 (GUM); IEC 60051',reason:'Погрешность прибора и бюджет неопределённости требуют паспортных данных и методики; проверенный источник не встроен.'},
 twowatt:{topic:'metrology',standard:'IEC 60051 (приборы); метод двух ваттметров',reason:'Формула реализована, но класс точности приборов и схема включения должны подтверждаться документацией.'},
 dpflow:{topic:'process',standard:'ISO 5167',reason:'Упрощённая формула √ΔP реализована; коэффициенты сужающего устройства и допуски ISO 5167 не встроены.'},
 pump:{topic:'equipment',standard:'ISO 9906 / данные изготовителя',reason:'Мощность на валу рассчитывается по Q, H, η; паспортная кривая и класс точности ISO 9906 не встроены.'},
 terminal_distribution_check:{topic:'equipment',standard:'IEC 60947-7-1 / данные изготовителя',reason:'Номиналы клемм и распределения 24 В требуют таблиц изготовителя; нормативная таблица не встроена.'},
 accel:{topic:'equipment',standard:'Данные изготовителя ЧРП',reason:'Минимальное время разгона зависит от момента, инерции и ограничений привода; нормативного предела нет.'},
 enc:{topic:'equipment',standard:'Данные изготовителя энкодера',reason:'Разрешение и частота импульсов определяются паспортом энкодера; нормативного предела нет.'},
 rs485_modbus_timing:{topic:'instrumentation',standard:'Modbus over Serial Line Specification and Implementation Guide V1.02; TIA/EIA-485-A',reason:'Тайминг кадра и пределы физического слоя заданы документом: приложение считает по его правилам и сверяет значения по реестру источников, но не содержит самих документов.'},
  rs485_termination:{topic:'instrumentation',standard:'TIA/EIA-485-A; RS-485 Design Guide (TI, Analog Devices, Maxim)',reason:'Номиналы терминаторов по ТИА/EIA-485-A: R = Z0 (120 Ω для витой пары) на обоих концах шины; C рассчитывается по длине кабеля и удельной емкости.'}
};
function implementedFlag(embedded){return !/(частично|не реализован|не включ|только|не полн|ограничен|выборочн)/i.test(String(embedded||''))}
function missingReference(profileId,topic,topicLabel){const p=PROFILES[profileId]||{label:profileId};return {standard:'Норматив не реализован',clauses:'—',scope:topicLabel||'Профиль расчёта',embedded:`Для профиля «${p.label}» в этом расчёте нет проверенной таблицы. Данные другого стандарта не подставляются.`,topic,topicLabel,profileId,missing:true,implemented:false}}
function applicableStandardsFor(t,profileId=state.profile){
 const id=t&&t.id||'';
 const toolRefs=TOOL_REFERENCES[id];
 if(toolRefs){const ref=toolRefs[profileId];return ref?[{...ref,topic:'tool',topicLabel:'Профиль расчёта',profileId,implemented:implementedFlag(ref.embedded)}]:[missingReference(profileId,'tool','Профиль расчёта')]}
 const refs=[];
 for(const req of requirementsFor(t)){
  const group=NORMATIVE_REFERENCES[req.key];
  const ref=group&&group[profileId];
  if(ref&&!refs.some(x=>x.standard===ref.standard&&x.scope===ref.scope))refs.push({...ref,topic:req.key,topicLabel:req.label,profileId,implemented:implementedFlag(ref.embedded)});
  else if(group&&!ref)refs.push(missingReference(profileId,req.key,req.label));
 }
 return refs;
}
function normativeClass(t){const id=t&&t.id||'';if(relevant(t))return 'linked';if(NORM_FREE[id])return 'norm-free';if(NORMATIVE_GAPS[id])return 'gap';return 'unclassified'}
function normFree(t){const id=t&&t.id||'';return NORM_FREE[id]?{reason:NORM_FREE[id],label:NORM_FREE_REASONS[NORM_FREE[id]]}:null}
function requirementsFor(t){const id=t&&t.id||'',out=[];for(const [key,item] of Object.entries(TOPICS))if(item.ids.includes(id))out.push({key,label:item.label});return out}
function relevant(t){return requirementsFor(t).length>0}
const PUE_CHAPTERS_BY_TOPIC={ampacity:['1.3','2.1','2.3'],voltage_drop:['1.2','2.1','2.3'],short_circuit:['1.4','3.1','3.2'],protection:['1.4','1.7','3.1','3.2'],grounding:['1.7'],installation:['2.1','2.3'],thermal:['1.3','5.3'],power_quality:['1.2','1.5'],emergency_lighting:['6.1','6.2','6.3'],insulation:['1.8','1.9'],equipment:['5.2','5.3','5.6'],instrumentation:['1.5','1.6','3.4'],lightning:['1.7'],metrology:['1.6'],overhead_line:['2.1','2.3','2.5'],enclosure:['7.3','7.4']};
function pueChaptersForCalculation(t){
 const ids=[...new Set(requirementsFor(t).flatMap(x=>PUE_CHAPTERS_BY_TOPIC[x.key]||[]))];
 const chapters=(typeof window!=='undefined'&&window.EAPueNormativeData&&window.EAPueNormativeData.chapters)||[];
 return ids.map(id=>chapters.find(x=>x.id===id)).filter(Boolean);
}
function profile(){return PROFILES[state.profile]||PROFILES.iec}
function ampacitySourceLabel(context={}){
 const mat=context.material||'cu',origin=ampacityOrigin(mat,context);
 if(origin==='manual')return 'Ваша таблица допустимого тока';
 if(isExtraMethod(state.profile,context.installMethod)){const ex=EX(),m=ex&&ex.find(state.profile,context.installMethod);if(origin==='extra-table'&&m)return ex.label(state.profile,mat,context);return m?`${m.label}: ${ex.why(state.profile,{...context,material:mat})}`:`Для способа «${context.installMethod}» в профиле «${profile().label}» нет подтверждённой таблицы.`}
 if(origin==='nf-table'){
  const info=nfModeInfo(context.installMethod);
  const method=info?info.method:'',mode=context.installMethod||'';
  const table=(method==='D'||info&&info.install==='ground')?'NF C 15-100:2002, табл. 52J (заглублённые кабели, метод D)':'NF C 15-100:2002, табл. 52H (методы B, C, E, F)';
  const material=mat==='al'?'алюминий':'медь';
  const column=(method==='D')?(context.loadedConductors===2?'графа 2 (PVC 2 проводника)':context.loadedConductors===3?'графа 1 (PVC 3 проводника)':'графа по числу нагруженных проводников'):({B:'графа 1 (метод B, 3 нагруженных проводника)',C:'графа 2 (метод C, 3 нагруженных проводника)',E:'графа 3 (метод E, 3 нагруженных проводника)',F:'графа 9 (метод F, одножильные кабели)'}[method]||'графа по методу опорного монтажа');
  return `${table}, ${column} — ${material}; режим прокладки ${mode} по таблице 52G`;
 }
 if(origin==='pue-table'){const method=context.installMethod||'',labels=({'pue-air-single-core':'графа 1 — одножильный кабель в воздухе','pue-air-two-core':'графа 2 — двухжильный кабель в воздухе','pue-ground-two-core':'графа 3 — двухжильный кабель в земле','pue-air-three-core':'графа 4 — трёхжильный кабель в воздухе','pue-ground-three-core':'графа 5 — трёхжильный кабель в земле'}),cond=labels[method]||((context.install||'air')==='ground'?'кабель в земле':'кабель в воздухе');return `ПУЭ, гл. 1.3, табл. ${mat==='al'?'1.3.7':'1.3.6'}, ${cond} — ${mat==='al'?'алюминий':'медь'}; применять только к конструкции и условиям, указанным в таблице`;}
 if(origin==='iec-table'){
  const install=context.install||'air',method=context.installMethod||({air:'C',pipe:'B2',ground:'D1'})[install],loaded=Number(context.loadedConductors??context.coreCount??(Number(context.ph??3)===1?2:3)),ins=String(context.insulation||'PVC').toUpperCase(),isMineral=['MINERAL','MINERAL-INSULATED','MI'].includes(ins),matName=mat==='cu'?'медь':'алюминий';
  const arrangement=String(context.cableArrangement||'touching').toLowerCase();
  if(['E','F','G'].includes(method)){
   let tn,conditions,column;
   if(isMineral){tn=Number(context.mineralSheathTempC??70)>=100?9:8;conditions=`минеральная изоляция, оболочка ${Number(context.mineralSheathTempC??70)} °C, номинальное напряжение ${Number(context.cableRatedVoltage??750)} В`;column=method==='E'?(loaded===2?'E, 2 нагруженные жилы':'E, 3 нагруженные жилы'):method==='F'?(loaded===2?'F, 2 нагруженные проводника':`F, 3 нагруженных проводника, ${arrangement}`):`G, 3 нагруженных проводника, ${arrangement}`;
   }else{
    const pvc=ins==='PVC'||ins==='THERMOPLASTIC';tn=pvc?(mat==='cu'?10:11):(mat==='cu'?12:13);conditions=`изоляция ${pvc?'PVC 70 °C':'XLPE/EPR 90 °C'}, воздух 30 °C`;column=method==='E'?(loaded===2?'E2 — многожильный кабель, 2 нагруженные жилы':'E3 — многожильный кабель, 3 нагруженные жилы'):method==='F'?(loaded===2?'F2 — одножильные, 2 нагруженные проводника':`F3 — одножильные, ${arrangement}`):`G — одножильные с разносом ${arrangement}`;
   }
   return `IEC 60364-5-52:2009, табл. B.52.${tn}, ${matName}, метод ${method}, ${column}; ${conditions}`;
  }
  if(isMineral){const tn=Number(context.mineralSheathTempC??70)>=100?7:6;return `IEC 60364-5-52:2009, табл. B.52.${tn}, медь, минеральная изоляция, оболочка ${Number(context.mineralSheathTempC??70)} °C, метод C, ${loaded} нагруженных проводника, номинальное напряжение ${Number(context.cableRatedVoltage??750)} В; воздух 30 °C`}
  const tn=loaded===2?(ins==='XLPE'||ins==='EPR'||ins==='XLPE/EPR'?3:2):(ins==='XLPE'||ins==='EPR'||ins==='XLPE/EPR'?5:4),temp=tn===2||tn===4?70:90,ref=/^D[12]$/.test(method)?'грунт 20 °C':'воздух 30 °C';
  return `IEC 60364-5-52:2009, табл. B.52.${tn}, ${matName}, метод ${method}, ${loaded} нагруженных проводника, ${ins} ${temp} °C; базовые условия: ${ref}`;
 }
 if(origin==='unsupported'&&'iec'.includes(state.profile))return `${profile().docs}: для выбранных условий применимая таблица/поправки не реализованы; нормативное значение не рассчитано`;
 if(origin==='unsupported'&&state.profile==='pue'){const m=String(context.installMethod||'');const advice=({'tray':'Выберите ближайший доступный вариант ПУЭ по фактической конструкции: кабель в воздухе или в земле; лоток нельзя автоматически приравнять к открытому воздуху.','pipe':'Для трубы/канала текущий набор ПУЭ не подтверждает допустимый ток. Можно выполнить предварительный расчёт падения напряжения и КЗ отдельно, затем сверить ток с таблицей для фактической конструкции.','parallel':'Для параллельных кабелей нужно отдельно проверить допустимый ток и условия прокладки каждого кабеля.'})[m]||'Проверьте соответствие числа жил и нагруженных проводников доступной графе ПУЭ. Ближайшие доступные варианты показаны в поле «Способ прокладки по выбранному нормативу».';return `ПУЭ: для выбранных условий нет подтверждённой строки таблицы. ${advice} Расчёт падения напряжения и термической стойкости может быть использован как предварительная проверка, но не заменяет проверку длительно допустимого тока.`;}
 if(['manual','mixed'].includes(state.mode))return 'Ручная таблица не заполнена; нормативное значение не рассчитано';
 return `Профиль «${profile().label}»: нормативное значение для выбранных условий не рассчитано — отсутствует применимая встроенная таблица`; 
}
// ---- Extra installation methods (src/normative-extra.js)
function EX(){return (typeof window!=='undefined'&&window.EANormativeExtra)||(typeof global!=='undefined'&&global.EANormativeExtra)||null}
function extraTable(profileId,material,context={}){const ex=EX();if(!ex)return undefined;return ex.table(profileId,material,context)}
function isExtraMethod(profileId,id){id=String(id||'');return !!(EX()&&EX().find(profileId,id))}
function extraInstallFamily(profileId,id){id=String(id||'');const m=EX()&&EX().find(profileId,id);return m?m.installFamily:''}
function extraReviewStatus(material,context={}){const ex=EX();if(!ex)return {confirmed:true,text:'',ids:[]};return ex.reviewStatus(state.profile,material,context)}
function mergedChoices(profileId){
 const p=INSTALLATION_PROFILES[profileId];if(!p)return [];
 let base=p.choices.slice();const ex=EX();
 if(profileId==='nf'){
  const D=NF_DATA(),rows=D&&D.tables&&D.tables['NF-52G']&&D.tables['NF-52G'].rows;
  if(rows)base=base.concat(Object.entries(rows).map(([id,r])=>{
    const method=String(r.method||'');
    const methodLabel=method==='E/F'?'E или F':method;
    const factor=r.factor==null?'':('; k1 = '+String(r.factor).replace('.',','));
    return {id,label:'Режим прокладки '+id+' — '+(r.description||'')+' (метод '+methodLabel+factor+')',supported:true};
  }));
 }
 if(ex){const extra=ex.choices(profileId);
  if(profileId==='iec'){const covered=new Set(ex.iecVariantIds().map(id=>String(id).split('-')[0]));base=base.filter(c=>!/^iec-item-/.test(c.id)||!covered.has(c.id.replace('iec-item-','')))}
  base=base.concat(extra)}
 return base;
}
// Explicit, profile-scoped installation choices. These options describe only cases
// that the current local implementation can identify; they do not imply complete
// coverage of a standard or license to redistribute its tables.
const NOT_EMBEDDED='Таблицы этого норматива не встроены в программу: расчёт по выбранной системе норм остановлен, чтобы не подставить данные другого стандарта. Введите исходные данные вручную или выберите другой норматив.';
/* NF C 15-100:2002, TITRE 5 Partie 52 — режимы прокладки, допустимые токи и
 * поправочные коэффициенты. Значения взяты из первоисточника (декабрь 2002). */
const NF_DATA=()=>((typeof window!=='undefined'&&window.EAExtraTablesData)||(typeof global!=='undefined'&&global.EAExtraTablesData)||null);
function nfModeInfo(mode){
  const D=NF_DATA(),rows=D&&D.tables&&D.tables['NF-52G']&&D.tables['NF-52G'].rows;
  const row=rows&&rows[String(mode||'')];if(!row)return null;
  const method=String(row.method||'');
  return {method:method,factor:row.factor==null?null:Number(row.factor),install:method==='D'?'ground':method==='B'?'pipe':'air',description:row.description||''};
}
/* Столбцы таблицы 52H: метод — изоляция — число нагруженных проводников. */
const NF_52H_COLUMN={'B|PVC|3':'1','C|PVC|3':'2','E|PVC|3':'3','C|PVC|2':'4','E|PVC|2':'5','E|PR|3':'6','C|PR|2':'7','E|PR|2':'8','F|PR|2':'9'};
/* Таблица 52N — группировка в воздухе: по расположению кабелей. */
const NF_GROUP_ROWS={
  enclosed:[1,0.80,0.70,0.65,0.60,0.55,0.55,0.50,0.50,0.45,0.40,0.40],
  wall:[1,0.85,0.79,0.75,0.73,0.72,0.72,0.71,0.70],
  ceiling:[1,0.85,0.76,0.72,0.69,0.67,0.66,0.65,0.64],
  tray:[1,0.88,0.82,0.77,0.75,0.73,0.73,0.72,0.72],
  ladder:[1,0.88,0.82,0.80,0.80,0.79,0.79,0.78,0.78]
};
const NF_GROUP_MODES={enclosed:['1','2','3','3A','4','4A','5','5A','18','21','22','22A','23','23A','24','24A','25','31','31A','32','32A','33','33A','34','34A','41','42','43','71','73','74'],wall:['11','12'],ceiling:['11A'],tray:['13'],ladder:['14','16','17']};
/* Таблица 52R — группировка заглублённых кабелей, вплотную (консервативно). */
const NF_52R_TOUCHING={2:0.76,3:0.64,4:0.57,5:0.52,6:0.49};
function nfGroupingRow(mode){
  for(const [row,modes] of Object.entries(NF_GROUP_MODES))if(modes.includes(String(mode)))return row;
  return 'enclosed';
}
function nfTable(material,context={}){
  const D=NF_DATA();if(!D||!D.tables)return null;
  const info=nfModeInfo(context.installMethod);if(!info)return null;
  const mat=material==='al'?'al':'cu';
  const ins=String(context.insulation||'PVC').toUpperCase();
  const insulation=['XLPE','EPR','XLPE/EPR','PR'].includes(ins)?'PR':'PVC';
  const loaded=Number(context.loadedConductors??context.coreCount??3);
  let method=info.method;if(method==='E/F')method=context.cableType==='single-core'?'F':'E';
  const out={};
  if(method==='D'){
    const t=D.tables['NF-52J'],rows=t&&t.rows&&t.rows[mat];if(!rows)return null;
    const col=insulation==='PR'?(loaded===2?3:2):(loaded===2?1:0);
    for(const [size,values] of Object.entries(rows)){const v=values[col];if(Number.isFinite(v))out[size]=v;}
    return Object.keys(out).length?out:null;
  }
  const col=NF_52H_COLUMN[method+'|'+insulation+'|'+loaded];if(!col)return null;
  const t=D.tables['NF-52H'],rows=t&&t.rows&&t.rows[mat];if(!rows)return null;
  for(const [size,values] of Object.entries(rows)){const v=values[col];if(Number.isFinite(v))out[size]=v;}
  return Object.keys(out).length?out:null;
}

function nfCorrectionFactors(context={}){
  const D=NF_DATA();const src='NF C 15-100:2002, TITRE 5 Partie 52';
  const info=nfModeInfo(context.installMethod);
  if(!info)return {valid:false,temperature:null,grouping:null,k1:null,total:null,source:src,reason:'Режим прокладки не выбран или отсутствует в таблице 52G NF C 15-100'};
  const ground=info.method==='D';
  const ambient=Number(context.ambientC??(ground?20:30));
  if(!Number.isFinite(ambient))return {valid:false,temperature:null,grouping:null,k1:null,total:null,source:src,reason:'Недопустимая температура окружающей среды'};
  /* Поправка на температуру: 52K — для воздуха (база 30 °C), 52L — для грунта (база 20 °C). */
  let tf=null,tfSource='';
  if(ground){
    const rows=[[10,1.10,1.07],[15,1.05,1.04],[25,0.95,0.96],[30,0.89,0.93],[35,0.84,0.89],[40,0.77,0.85],[45,0.71,0.80]];
    const row=ambient===20?[20,1,1]:rows.find(r=>r[0]===ambient);
    if(!row)return {valid:false,temperature:null,grouping:null,k1:null,total:null,source:src+' (табл. 52L)',reason:`Для температуры грунта ${ambient} °C в таблице 52L нет значения; экстраполяция запрещена`};
    tf=insulationIsPr(context)?row[2]:row[1];tfSource=src+' (табл. 52L)';
  }else{
    const rows=(D.tables['NF-52K']&&D.tables['NF-52K'].rows)||[];
    /* 30 °C — базовая температура таблицы 52K: коэффициент равен 1. */
    const row=ambient===30?{ambient:30,elastomer:1,pvc:1,pr:1}:rows.find(r=>Number(r.ambient)===ambient);
    if(!row)return {valid:false,temperature:null,grouping:null,k1:null,total:null,source:src+' (табл. 52K)',reason:`Для температуры воздуха ${ambient} °C в таблице 52K нет значения; экстраполяция запрещена`};
    tf=insulationIsPr(context)?row.pr:row.pvc;if(tf==null)return {valid:false,temperature:null,grouping:null,k1:null,total:null,source:src+' (табл. 52K)',reason:`Для изоляции ${insulationIsPr(context)?'PR/EPR':'PVC'} при ${ambient} °C в таблице 52K нет значения`};
    tfSource=src+' (табл. 52K)';
  }
  /* Группировка: 52N — в воздухе, 52R — для заглублённых кабелей вплотную. */
  const nCircuits=Math.max(1,Math.floor(Number(context.circuits??context.loadedConductors??1)));
  let gf=null,gfSource='';
  if(ground){
    /* Одна цепь — группировка не применяется. */
    gf=nCircuits===1?1:(NF_52R_TOUCHING[nCircuits]??null);gfSource=src+' (табл. 52R, кабели вплотную)';
    if(gf==null)return {valid:false,temperature:tf,grouping:null,k1:info.factor,total:null,source:gfSource,reason:`Таблица 52R приведена для 2–6 заглублённых кабелей; для ${nCircuits} кабелей значение не задано`};
  }else{
    const row=NF_GROUP_ROWS[nfGroupingRow(context.installMethod)];
    gf=nCircuits<=row.length?row[nCircuits-1]:null;gfSource=src+' (табл. 52N)';
    if(gf==null)return {valid:false,temperature:tf,grouping:null,k1:info.factor,total:null,source:gfSource,reason:`Таблица 52N приведена для 1–${row.length} цепей; для ${nCircuits} значение не задано`};
  }
  const k1=info.factor==null?1:info.factor;
  return {valid:true,temperature:tf,grouping:gf,k1:k1,total:tf*gf*k1,source:tfSource+' × '+gfSource+(k1!==1?' × табл. 52G (k1 = '+k1+')':''),reason:'',ambientFactor:tf,groupingFactor:gf,k1Factor:k1};
}
function insulationIsPr(context){
  const ins=String(context.insulation||'PVC').toUpperCase();
  return ['XLPE','EPR','XLPE/EPR','PR'].includes(ins);
}
const INSTALLATION_PROFILES={
 vde:{label:'DIN VDE 0100-430 / VDE 0298 part 4, 2013-06 (табл. 12-1 токи, 12-2 поправки Т)',choices:[
 {id:'vde-air-single-core',label:'Табл. 12-1, колонка A — одножильные кабели в воздухе, резиновая/PVC/TPE',supported:true},
 {id:'vde-pipe-multi-core',label:'Табл. 12-1, колонка B — многожильные кабели в трубе, для бытового оборудования',supported:true},
 {id:'vde-air-multi-core',label:'Табл. 12-1, колонка C — многожильные кабели в воздухе (кроме бытовых), резиновая/PVC/TPE, термостойкие',supported:true},
 {id:'vde-buried-rubber',label:'Табл. 12-1, колонка D — многожильные резиновые кабельные шланги min 0.6/1 kV',supported:true}
 ]},
 nf:{label:'NF C 15-100:2002, TITRE 5 Partie 52 (табл. 52G — режимы прокладки)',choices:[]},
 bs7671:{label:'BS 7671:2018+A4:2026, Appendix 4 (табл. 4D1A–4E2A)',choices:[
 {id:'bs7671-4d1a',label:'Табл. 4D1A — одножильные 70°C PVC, небронированные, медь',supported:true},
 {id:'bs7671-4d2a',label:'Табл. 4D2A — многожильные 70°C PVC, небронированные, медь',supported:true},
 {id:'bs7671-4e1a',label:'Табл. 4E1A — одножильные 90°C XLPE/LSF, небронированные, медь',supported:true},
 {id:'bs7671-4e2a',label:'Табл. 4E2A — многожильные 90°C XLPE/LSF, небронированные, медь',supported:true}
 ]},
 aszns:{label:'AS/NZS 3008.1.1:2017 (табл. 13–15)',choices:[
 {id:'asnzs-t13',label:'Табл. 13 — многожильные кабели, медь V-90 (90°C PVC), ref 40°C',supported:true},
 {id:'asnzs-t14',label:'Табл. 14 — одножильные кабели, медь V-90 (90°C PVC), ref 40°C',supported:true}
 ]},
 is:{label:'IS 3961:2024, Bureau of Indian Standards (табл. 11–28)',choices:[
 {id:'is-3961-cu',label:'Табл. IS 3961 — медные жилы, PVC 70°C, ref 30°C воздух',supported:true},
 {id:'is-3961-al',label:'Табл. IS 3961 — алюминиевые жилы, PVC 70°C, ref 30°C воздух',supported:true}
 ]},
 iec:{label:'IEC 60364-5-52:2009, Table A.52.3',choices:[
  ...['A1','A2','B1','B2','C','D1','D2','E','F','G'].map(id=>({id,label:({A1:'A1 — изолированные проводники в трубе в теплоизолированной стене',A2:'A2 — многожильный кабель в трубе в теплоизоляции',B1:'B1 — изолированные проводники/одножильный кабель в трубе или коробе',B2:'B2 — многожильный кабель в трубе или коробе',C:'C — кабель закреплён на поверхности',D1:'D1 — кабель в трубе/канале в грунте',D2:'D2 — кабель непосредственно в грунте',E:'E — многожильный кабель в свободном воздухе',F:'F — одножильные кабели в воздухе: касание/треугольник',G:'G — одножильные кабели с разносом'}[id]),supported:['E','F','G'].includes(id)?true:true})),
  ...((typeof window!=='undefined'&&window.EAIecInstallationCatalog&&window.EAIecInstallationCatalog.items)||[]).filter(q=>!['A1','A2','B1','B2','C','D1','D2','E','F','G'].includes(q.referenceMethod)).map(q=>({id:'iec-item-'+q.id,label:`${q.id} — ${q.description} (${q.referenceMethod})`,supported:false,referenceMethod:q.referenceMethod,reason:'Требуется разрешить условия и связать с точной таблицей тока/поправок'}))
 ]},
 pue:{label:'ПУЭ, гл. 1.3, таблицы 1.3.6/1.3.7',choices:[
 {id:'pue-air-single-core',label:'Табл. 1.3.6/1.3.7, графа 1 — одножильный кабель в воздухе',supported:true},
 {id:'pue-air-two-core',label:'Табл. 1.3.6/1.3.7, графа 2 — двухжильный кабель в воздухе',supported:true},
 {id:'pue-ground-two-core',label:'Табл. 1.3.6/1.3.7, графа 3 — двухжильный кабель в земле',supported:true},
 {id:'pue-air-three-core',label:'Табл. 1.3.6/1.3.7, графа 4 — трёхжильный кабель в воздухе',supported:true},
 {id:'pue-ground-three-core',label:'Табл. 1.3.6/1.3.7, графа 5 — трёхжильный кабель в земле',supported:true},
 {id:'pue-tray-air',label:'Кабель в лотке/коробе: по п. 1.3.9 ПУЭ — таблица кабеля в воздухе; для группировки требуется отдельная проверка',supported:true},
 {id:'tray',label:'Лоток без уточнения типа кабеля/условий — выберите «Кабель в лотке/коробе по п. 1.3.9»',supported:false},
 {id:'pipe',label:'Труба/канал (общий вариант) — выберите конкретный вариант: провода в трубе, табл. 1.3.4/1.3.5',supported:false},
 {id:'parallel',label:'Параллельные кабели — коэффициенты ПУЭ для выбранной конфигурации не подключены',supported:false}
 ]}
};
function installationChoices(profileId=state.profile){const p=INSTALLATION_PROFILES[profileId];return p?{...p,choices:mergedChoices(profileId)}:{label:'Пользовательский профиль',choices:[]}}
// Offer only supported options from the SAME normative profile. This is guidance,
// not an equivalence claim: candidates must still be checked against real geometry.
function recommendCableAlternatives(context={},profileId=state.profile){
 const p=INSTALLATION_PROFILES[profileId];if(!p)return [];
 const selected=String(context.installMethod??context.method??'');
 const family=String(context.install??'');
 const wanted=family==='ground'?['ground','burial','D1','D2','pue-ground']:
   family==='pipe'?['pipe','raceway','A1','A2','B1','B2','pue-air']:
   family==='tray'?['tray','ladder','free-air','E','F','G']:
   ['air','wall','surface','free-air','C','E','F','G','pue-air'];
 return mergedChoices(profileId).filter(x=>x.supported&&x.id!==selected&&!x.extra&&wanted.some(k=>(x.id+' '+x.label).toLowerCase().includes(k.toLowerCase())))
   .slice(0,4).map(x=>({id:x.id,label:x.label,profile:profileId,source:p.label,note:'Ближайший доступный вариант того же профиля; не считается эквивалентным без проверки фактической прокладки.'}));
}
function validateCableContext(context={},profileId=state.profile){
 const errors=[],warnings=[],p=INSTALLATION_PROFILES[profileId];
 if(!p){errors.push('Неизвестный нормативный профиль.');return {valid:false,errors,warnings,sourceStatus:'blocked'}}
 if(p.blocked){errors.push(p.reason||NOT_EMBEDDED);return {valid:false,errors,warnings,sourceStatus:'blocked'}}
 const loaded=Number(context.loadedConductors??context.conductors??3),cores=Number(context.coreCount??context.cores??3);
 const selected=String(context.installMethod||context.method||''),singleCoreCircuit=profileId==='iec'&&['F','G'].includes(selected);
 if(profileId==='pue'){const required=({'pue-air-single-core':1,'pue-air-two-core':2,'pue-ground-two-core':2,'pue-air-three-core':3,'pue-ground-three-core':3})[selected];const fourCoreAl=String(context.material||'cu')==='al'&&cores===4&&loaded===3&&selected==='pue-air-three-core';if(required&&cores!==required&&!fourCoreAl)errors.push(`Выбранная графа ПУЭ рассчитана на ${required} ${required===1?'жилу':required===2?'жилы':'жилы'}; для четырёхжильного алюминиевого кабеля в воздухе доступно примечание к табл. 1.3.7 (коэффициент 0,92).`);if(selected==='pue-tray-air'&&![1,2,3,4].includes(cores))errors.push('Пункт 1.3.9 ПУЭ для лотка/короба требует выбора табличной группы кабеля: 1, 2, 3 или 4 жилы (для 4 жил действует примечание табл. 1.3.7 только для алюминия).');}
 const extraM=isExtraMethod(profileId,selected);
 if(extraM){const exm=EX()&&EX().find(profileId,selected);if(exm){const e=EX().reqError(exm,context);if(e)errors.push(e)}}
 if(!extraM&&![2,3].includes(loaded)&&!(profileId==='pue'&&selected==='pue-air-single-core'&&loaded===1))errors.push('Для встроенных таблиц число одновременно нагруженных проводников должно соответствовать выбранной таблице (обычно 2 или 3; одножильная графа ПУЭ допускает отдельный проводник).');
 if(![1,2,3,4,5].includes(cores))errors.push('Количество жил должно быть 1, 2, 3, 4 или 5+ (значение 5 означает пять и более жил).');
 if(!extraM&&loaded>cores&&!singleCoreCircuit)errors.push('Количество одновременно нагруженных проводников не может превышать количество жил кабеля. Для IEC F/G число жил относится к каждому одножильному кабелю, а нагруженные проводники — ко всей цепи.');
 if(p.blocked){warnings.push(p.reason);return {valid:errors.length===0,errors,warnings,sourceStatus:'blocked'}}
 const method=String(context.installMethod??context.method??'').trim();
 if(method){const choice=mergedChoices(profileId).find(x=>x.id===method);if(!choice)errors.push(`Способ «${method}» не относится к профилю ${p.label}; нормативные профили нельзя смешивать.`);else if(!choice.supported)warnings.push(`Для варианта «${choice.label}» применимая таблица/поправки не встроены. Нормативный допустимый ток не подтверждён.`)}
 if(context.groupCount!=null&&(!Number.isFinite(Number(context.groupCount))||Number(context.groupCount)<1))errors.push('Количество сгруппированных цепей должно быть не менее 1.');
 for(const key of ['temperatureFactor','groupingFactor','otherFactor'])if(context[key]!=null&&(!Number.isFinite(Number(context[key]))||Number(context[key])<=0||Number(context[key])>2))errors.push(`Коэффициент ${key} должен быть положительным и не превышать 2; проверьте источник и единицы.`);
 return {valid:errors.length===0,errors,warnings,sourceStatus:errors.length?'invalid':warnings.length?'partial':'eligible-for-table-lookup',suggestions:recommendCableAlternatives(context,profileId)};
}
function coverageAudit(){return Object.fromEntries(Object.entries(INSTALLATION_PROFILES).map(([id,p])=>[id,{label:p.label,blocked:!!p.blocked,implementedChoices:mergedChoices(id).filter(x=>x.supported).map(x=>x.id),unimplementedChoices:mergedChoices(id).filter(x=>!x.supported).map(x=>x.id),complete:false}]))}
// ПУЭ 1.3.1 — допустимая кратковременная перегрузка кабелей напряжением до 10 кВ с бумажной пропитанной изоляцией
// ПУЭ 1.3.2 — допустимая перегрузка в послеаварийном режиме для тех же кабелей
function pueOverload131(){const D=typeof window!=='undefined'?window.EAExtraTablesData:(typeof global!=='undefined'?global.EAExtraTablesData:null);return D&&D.tables&&D.tables['PUE-1.3.1']?D.tables['PUE-1.3.1']:null}
function pueOverload132(){const D=typeof window!=='undefined'?window.EAExtraTablesData:(typeof global!=='undefined'?global.EAExtraTablesData:null);return D&&D.tables&&D.tables['PUE-1.3.2']?D.tables['PUE-1.3.2']:null}
function status(t){
 if(!relevant(t)){const gap=NORMATIVE_GAPS[t&&t.id];if(!gap)return null;const topic=TOPICS[gap.topic]||{label:gap.topic};return {relevant:false,gap:true,requirements:[{key:gap.topic,label:topic.label}],standards:[],profile:profile(),profileId:state.profile,mode:state.mode,revision:'',region:state.region||'не указан',manualTable:false,pueTable:false,manualCriteria:false,criteria:{},usedCriteria:[],message:`Нормативная зависимость известна: ${gap.standard}. ${gap.reason}`}}
 const c=criteria(),hasManualTable=Object.keys(table().cu).length+Object.keys(table().al).length>0,hasPueTable=state.profile==='pue'&&state.mode!=='manual',usedCriteria=Object.keys(c).filter(k=>CRITERIA[k].modules.includes(t.id));return {relevant:true,requirements:requirementsFor(t),standards:applicableStandardsFor(t,state.profile),profile:profile(),profileId:state.profile,mode:state.mode,revision:state.revision||(state.profile==='pue'?'ПУЭ, гл. 1.3, табл. 1.3.6/1.3.7 (частичный набор)':state.profile==='iec'?'IEC 60364-5-52:2009, таблицы B.52.2–B.52.21 Приложения B (только поддержанные методы и условия; AMD1:2024 не включена)':'не указана'),region:state.region||'не указан',manualTable:hasManualTable,pueTable:hasPueTable,manualCriteria:!!(maxVoltageDrop()||tripMultiplier()||Object.keys(c).length),criteria:c,usedCriteria,message:state.profile==='pue'&&hasPueTable?'Для подбора кабеля встроена часть таблиц ПУЭ. Они применимы не ко всем типам кабелей и способам прокладки; остальные проверки требуют отдельной оценки.':state.mode==='database'?`Профиль «${profile().label}»: используются только реализованные таблицы; если условия не охвачены, нормативный допустимый ток не рассчитывается. Не реализованные поправки требуют отдельной проверки.`:state.mode==='manual'?'Используются введённые вручную значения. Проверьте их перед практическим применением.':'Используются доступные данные и ваши значения. Если данных не хватает, результат предварительный.'}}
window.EANormative={installationProfiles:INSTALLATION_PROFILES,installationChoices,recommendCableAlternatives,validateCableContext,coverageAudit,normativeReferences:SELECTABLE_NORMATIVE_REFERENCES,toolReferences:SELECTABLE_TOOL_REFERENCES,normFree,normFreeReasons:NORM_FREE_REASONS,normativeGaps:NORMATIVE_GAPS,normativeClass,applicableStandardsFor,isExtraMethod,extraInstallFamily,extraReviewStatus,pueTemperatureFactor,pueOverload131,pueOverload132,extraMethods:()=>(EX()?EX().methods():[]),pueExtraCorrections,iecInstallationCatalog:(typeof window!=='undefined'&&window.EAIecInstallationCatalog)||null,profiles:SELECTABLE_PROFILES,selectableProfiles:SELECTABLE_PROFILES,criteriaDefinitions:CRITERIA,topics:TOPICS,requirementsFor,ampacitySourceLabel,ampacityOrigin,iecCorrectionFactors,pueCorrectionFactors,pueGroupingFactor,nfCorrectionFactors,nfModeInfo,nfTable,vdeTable,vdeCorrectionFactors,iec61597Table,pueNormativeData:(typeof window!=='undefined'&&window.EAPueNormativeData)||null,pueChaptersForCalculation,iecHarmonicFactors,iecHarmonicMatrix:IEC_HARMONIC_TABLE,iecSpecialGroupingFactors,iecSpecialGroupingMatrices:IEC_SPECIAL_GROUPING,iecCorrectionMatrices:IEC_CORRECTIONS,get state(){return {...state,profileData:{...state.profileData}}},get profile(){return profile()},save,settingsFor,saveForProfile,exportData,importData,validate,table,ampacityTable,maxVoltageDrop,tripMultiplier,criteria,criterion,relevant,status,openSettings:null};
})();
