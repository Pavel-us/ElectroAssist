const N=x=>parseFloat(String(x).replace(',','.'));
const fm=(n,d=2)=>typeof n==='number'&&isFinite(n)?(typeof EAFormat!=='undefined'&&EAFormat?EAFormat.number(n,d):n.toLocaleString('ru',{maximumFractionDigits:d})):(typeof n==='number'&&!isFinite(n)?'—':String(n));
const ROW_PRIORITY={result:10,source:20,note:40,assumption:60,limitation:80,error:100};
function resultRowWith(kind,label,value,unit,status,code,extra){
 const k=kind||'result',meta=Object.assign({},extra&&typeof extra==='object'?extra:{});
 meta.kind=k;
 meta.code=String(code||meta.code||'');
 meta.priority=Number.isFinite(Number(meta.priority))?Number(meta.priority):(ROW_PRIORITY[k]||0);
 return [label,value,unit||'',status||'',meta];
}
const ROW={
 result:(label,value,unit='',status='',code='',extra={})=>resultRowWith('result',label,value,unit,status,code,extra),
 note:(label,value,unit='',code='',extra={},status='warn')=>resultRowWith('note',label,value,unit,status,code,extra),
 assumption:(label,value,unit='',code='',extra={},status='warn')=>resultRowWith('assumption',label,value,unit,status,code,extra),
 limitation:(label,value,unit='',code='',extra={},status='warn')=>resultRowWith('limitation',label,value,unit,status,code,extra),
 source:(label,value,unit='',code='',extra={},status='')=>resultRowWith('source',label,value,unit,status,code,extra),
 error:(label,value,unit='',code='',extra={})=>resultRowWith('error',label,value,unit,'bad',code,extra)
};
ROW.typed=(kind,label,value,unit='',status='',code='',extra={})=>resultRowWith(kind,label,value,unit,status,code,extra);
ROW.tag=(rows,specs)=>{
 if(!Array.isArray(rows))return rows;
 return rows.map(row=>{
  if(!Array.isArray(row))return row;
  const meta=row[4];
  if(meta&&typeof meta==='object'&&meta.kind)return row;
  const label=String(row[0]==null?'':row[0]);
  const spec=(specs||[]).find(item=>{
   if(item&&item.label!==undefined)return label===item.label;
   if(item&&item.match instanceof RegExp)return item.match.test(label);
   return false;
  });
  return spec?resultRowWith(spec.kind,label,row[1],row[2]||'',row[3]||'',spec.code,spec.extra||{}):row;
 });
};
if(typeof globalThis!=='undefined')globalThis.EARow=ROW;
const marginText=(actual,limit,mode)=>{const a=Number(actual),l=Number(limit);if(!Number.isFinite(a)||!Number.isFinite(l)||l===0)return '';const pct=(mode==='max'?(1-a/l):(a/l-1))*100;return pct>=0?`запас ${fm(pct,1)} %`:`${mode==='max'?'превышение':'дефицит'} ${fm(Math.abs(pct),1)} %`};
const SQ=[1.5,2.5,4,6,10,16,25,35,50,70,95],CU={1.5:19,2.5:27,4:38,6:46,10:70,16:85,25:115,35:135,50:175,70:215,95:260},AL={2.5:20,4:28,6:36,10:50,16:60,25:85,35:100,50:135,70:165,95:200},AU=[6,10,16,20,25,32,40,50,63,80,100,125,160,200,250];
const SEC={sil:['Силовая электрика','#e8890c'],mot:['Двигатели и электроприводы','#d9691f'],trafo:['Трансформаторы','#bc6b36'],cab:['Кабели, провода и шины','#c58b24'],prot:['Электрическая защита и безопасность','#d94c4c'],kip:['КИПиА — датчики и измерения','#2f7de1'],asu:['АСУ ТП и автоматизация','#2eaa5c'],el:['Электроника и электрические цепи','#8e5bd6'],dg:['Поиск повреждений и изоляция','#b54b4b'],met:['Метрология','#0f9d9a'],cv:['Конвертеры и прикладные пересчёты','#64748b'],fot:['Волоконно-оптические технологии','#1a6fd4']};
const r3=Math.sqrt(3);
const RHO20={cu:0.01724,al:0.0282},ALPHA={cu:0.00393,al:0.00403};
const earho=(mat,T=20)=>{const m=mat==='al'?'al':'cu';return RHO20[m]*(1+ALPHA[m]*(T-20))};
const cableProfile=()=>typeof window!=='undefined'&&window.EANormative&&window.EANormative.state?window.EANormative.state.profile:'';
function coreNormativeApi(){
 const w=typeof window!=='undefined'?window:null,g=typeof globalThis!=='undefined'?globalThis:null;
 const cur=(w&&w.EANormative)||(g&&g.EANormative);if(cur)return cur;
 if(typeof require==='function'){try{return require('./normative.js')}catch(_){return null}}
 return null;
}
const cableConductorTemp=(insul,profile,customT)=>insul==='pvc'?(profile==='pue'?65:70):insul==='xlpe'?90:Number(customT);
const cableTempLabel=(insul,T)=>insul==='pvc'?`${fm(Number(T),0)} °C (ПВХ)`:insul==='xlpe'?`${fm(Number(T),0)} °C (XLPE)`:`${Number(T)} °C (вручную)`;
if(typeof module!=='undefined'&&typeof require==='function'){try{require('./normative-standards.js')}catch(e){}}
function coreStandardRules(ref){
 const S=typeof globalThis!=='undefined'?globalThis.EANormativeStandards:null;
 if(S&&S.standards)for(const std of Object.values(S.standards)){
  if(!std||std.profile!=='pue')continue;
  const doc=std.rulesData&&std.rulesData[ref];
  if(doc&&doc.rules)return doc.rules;
 }
 return {};
}
const MARKING_RULES=coreStandardRules('marking');
const OPTICAL_RULES=coreStandardRules('optical-losses');
const NONADIABATIC_RULES=coreStandardRules('nonadiabatic');
const OVERLOAD_RULE_FALLBACK={
 pue:{standard:'ПУЭ гл. 3.1, п. 3.1.11',clause:'п. 3.1.11',conductorFactor:1.25},
 modularBreaker:{standard:'ГОСТ IEC 60898-1',tripFactor:1.45,conductorLimitFactor:1.45,altStandard:'IEC 60947-2'}
};
function overloadRules(){
 const S=typeof globalThis!=='undefined'?globalThis.EANormativeStandards:null;
 const doc=S&&S.standards&&S.standards['pue-7']&&S.standards['pue-7'].rulesData&&S.standards['pue-7'].rulesData.overload;
 const r=doc&&doc.rules||{};
 return {
  pue:Object.assign({},OVERLOAD_RULE_FALLBACK.pue,r.pue||{}),
  modularBreaker:Object.assign({},OVERLOAD_RULE_FALLBACK.modularBreaker,coreStandardRules('modular-breaker'))
 };
}
const OVERLOAD_STANDARDS=['auto','iec60898','iec60947-2','pue-thermal'];
function overloadStandard(value,profile){
 const raw=String(value??'auto');
 if(!OVERLOAD_STANDARDS.includes(raw))return null;
 if(raw==='auto')return String(profile||'')==='pue'?'pue-thermal':'iec60898';
 return raw;
}
const cableOverloadCheck=(profile,In,Iz,standard='auto')=>{
 const p=String(profile||''),okIn=Number.isFinite(In)&&Number.isFinite(Iz)&&Iz>0&&In<=Iz+1e-9,rule=overloadRules(),resolved=overloadStandard(standard,p)||(p==='pue'?'pue-thermal':'iec60898');
 if(resolved==='pue-thermal'){
  const kPue=Number(rule.pue.conductorFactor)>0?Number(rule.pue.conductorFactor):1.25,k125=kPue*In,kOk=Number.isFinite(Iz)&&k125<=Iz+1e-9,margin=In>0&&Iz>0?Iz/In-1:0;
  const base=`По ${rule.pue.standard}: Iдоп = ${fm(Iz,2)} А ${okIn?'≥':'<'} In = ${fm(In,2)} А — условие ${okIn?'выполняется':'НЕ выполняется'} (${marginText(Iz,In,'min')}).`;
  const mult=`Проверка по ${rule.pue.clause} для аппарата с обратнозависимой от тока характеристикой (тепловой расцепитель): ${fm(kPue,2)}·In = ${fm(k125,2)} А ${kOk?'≤':'>'} Iдоп = ${fm(Iz,2)} А — ${kOk?'выполняется':'НЕ выполняется; в пожаро-/взрывоопасных зонах и при требованиях '+rule.pue.clause+' увеличьте сечение или уменьшите номинал/учтите условия защиты'}. Это условие ПУЭ для указанного типа аппарата, а не универсальный I2 для всех автоматических выключателей; для других типов аппаратов используйте I2 по их стандарту/документации изготовителя.`;
  return {ok:okIn&&kOk,inOk:okIn,factorOk:kOk,status:!okIn?'bad':!kOk?'warn':'ok',note:`${base} ${mult}`,i2:null,limit:Iz,margin,standard:resolved};
 }
 if(resolved==='iec60947-2'){
  const margin=In>0&&Iz>0?Iz/In-1:0;
  const note=`Для аппарата по IEC 60947-2 I2 задаётся документацией изготовителя; без подтверждённого I2 проверка защиты от перегрузки не считается выполненной. Проверено только In = ${fm(In,2)} А ${okIn?'≤':'<'} Iдоп = ${fm(Iz,2)} А (${marginText(Iz,In,'min')}). Уточните I2 по паспорту аппарата.`;
  return {ok:false,inOk:okIn,factorOk:false,unverified:true,status:okIn?'warn':'bad',note,i2:null,limit:Iz,margin,standard:resolved};
 }
 const trip=Number(rule.modularBreaker.tripFactor)>0?Number(rule.modularBreaker.tripFactor):1.45,limFactor=Number(rule.modularBreaker.conductorLimitFactor)>0?Number(rule.modularBreaker.conductorLimitFactor):1.45,i2=trip*In,limit=limFactor*Iz,ok=i2<=limit+1e-9,margin=i2>0?limit/i2-1:0;
 const note=`Для модульного автомата по ${rule.modularBreaker.standard} I2 = ${fm(trip,2)}·In = ${fm(i2,1)} А; условие I2 ≤ ${fm(limFactor,2)}·Iдоп ${ok?'выполняется':'НЕ выполняется'} (${fm(i2,1)} А ${ok?'≤':'>'} ${fm(limit,1)} А), ${marginText(Iz,In,'min')}. Для аппаратов по ${rule.modularBreaker.altStandard} I2 принимается по документации изготовителя.`;
 return {ok,inOk:okIn,factorOk:ok,status:ok&&margin>=.15?'ok':ok?'warn':'bad',note,i2,limit,margin,standard:resolved};
};
/* Методика инструмента «Насос: мощность на валу» (п. 6.2 и 9 ТЗ). */
const PUMP_METHOD={formula:'P_нав = ρ·g·Q·H/η; типовой запас на двигатель 10 %',
 basis:'Гидравлическая мощность насоса по определению ISO 9906: P = ρ·g·Q·H',
 domain:'Расчёт относится к перекачиванию жидкости с известной плотностью; КПД насоса и запас 10 % — типовое инженерное правило, а не нормативный подбор. Паспортная характеристика насоса (напор, КПД, допустимые режимы), рабочая точка, кавитационный запас, NPSH и подбор двигателя по стандартному ряду не рассчитываются.',
 sources:['pump-hydraulic-power','iso-9906-hydraulic-power']};
/* Методика инструмента «Погрешность мультиметра» (п. 5 и 9 ТЗ). */
const MM_METHOD={formula:'Δ = x·p/100 + N·res; границы показания: x ± Δ',
 basis:'JCGM 100 (GUM) и IEC 60051 — предел погрешности прибора как сумма относительной и абсолютной составляющих',
 domain:'Паспортная погрешность применима только к той форме сигнала, для которой она задана изготовителем: для искажённого сигнала (ЧРП, ШИМ) прибор без True RMS даёт ошибку в десятки процентов. Бюджет неопределённости измерения считается отдельно.',
 sources:['JCGM-100-5.1','IEC-60051-instrument-accuracy']};
PUMP_METHOD.id='pump';MM_METHOD.id='mm';
const DG=[[0,'чёрный'],[1,'коричневый'],[2,'красный'],[3,'оранжевый'],[4,'жёлтый'],[5,'зелёный'],[6,'синий'],[7,'фиолетовый'],[8,'серый'],[9,'белый']];
const eng=R=>R>=1e6?fm(R/1e6,3)+' МОм':R>=1e3?fm(R/1e3,3)+' кОм':fm(R,3)+' Ом';
const E96=MARKING_RULES.e96||[];
// NAMUR NE43 profile for 4–20 mA current loops. The nominal working range is
// 4–20 mA; the technically usable range is 3.6–21 mA. Thresholds are a
// configurable template, not a universal diagnosis: the cause of a fault cannot
// be established from a single current value.
const NE43={
 standard:'NAMUR NE43',
 nominalLow:4,nominalHigh:20,
 usableLow:3.6,usableHigh:21,
 classify(mA,opt={}){
  const x=Number(mA),lowFault=Number(opt.lowFault??NE43.usableLow),lowWork=Number(opt.lowWork??NE43.nominalLow),highWork=Number(opt.highWork??NE43.nominalHigh),highFault=Number(opt.highFault??NE43.usableHigh);
  if(![x,lowFault,lowWork,highWork,highFault].every(Number.isFinite))return{key:'invalid',label:'Ошибка порогов',severity:'bad',error:'Все пороги и ток должны быть конечными числами.'};
  if(!(lowFault>0&&lowFault<lowWork&&lowWork<=highWork&&highWork<highFault))return{key:'invalid',label:'Ошибка порогов',severity:'bad',error:'Пороги должны удовлетворять 0 < нижний аварийный < нижний рабочий ≤ верхний рабочий < верхний аварийный.'};
  if(x<lowFault)return{key:'low_fault',label:'низкий аварийный уровень',severity:'bad',note:'Возможная неисправность датчика или петли; причина по одному значению тока не устанавливается.'};
  if(x<lowWork)return{key:'low_undefined',label:'ниже рабочего диапазона (неопределённая зона)',severity:'warn',note:'Проверьте конфигурацию и датчик.'};
  if(x<=highWork)return{key:'working',label:'рабочая зона',severity:'ok',note:''};
  if(x<=highFault)return{key:'high_undefined',label:'выше рабочего диапазона (неопределённая зона)',severity:'warn',note:'Проверьте процесс и настройку.'};
  return{key:'high_fault',label:'высокий аварийный уровень',severity:'bad',note:'Возможная неисправность датчика или петли; причина по одному значению тока не устанавливается.'};
 }
};
const MOVS=[14,17,20,25,30,35,40,50,60,75,95,115,130,140,150,175,230,250,275,300,320,350,385,420,460,510,550,575,625,680,750,1000];
function crc16(b){let c=0xFFFF;for(const x of b){c^=x;for(let i=0;i<8;i++)c=c&1?(c>>1)^0xA001:c>>1}return c}
const hx=n=>n.toString(16).toUpperCase().padStart(2,'0');
const LED_E24=[1,1.1,1.2,1.3,1.5,1.6,1.8,2,2.2,2.4,2.7,3,3.3,3.6,3.9,4.3,4.7,5.1,5.6,6.2,6.8,7.5,8.2,9.1];
const LED_POWER=[0.125,0.25,0.5,1,2,3,5,10,15,20,25,50,100];
function ledE24(r){
 if(!Number.isFinite(r)||r<=0)return NaN;
 const base=Math.pow(10,Math.floor(Math.log10(r)));
 for(const m of LED_E24){const candidate=m*base;if(candidate>=r-1e-9)return Number(candidate.toPrecision(12));}
 return Number((10*base).toPrecision(12));
}
function ledPowerRating(w){
 if(!Number.isFinite(w)||w<=0)return null;
 return LED_POWER.find(x=>x>=w-1e-12)||null;
}
function ledCalc(v){
 const mode=String(v.mode||'single'),wiring=String(v.wiring||'branch');
 const branchMode=mode==='parallel'||mode==='series_parallel';
 const needN=mode==='series'||mode==='series_parallel';
 const needM=branchMode;
 const U=Number(v.U),Ul=Number(v.Ul),I=Number(v.I),km=Number(v.km);
 const n=needN?Number(v.n):1,m=needM?Number(v.m):1;
 if(!['single','series','parallel','series_parallel'].includes(mode))return {ok:false,error:'Выберите тип соединения светодиодов из списка.'};
 if(branchMode&&!['branch','common'].includes(wiring))return {ok:false,error:'Выберите схему включения резисторов: на каждую ветку или один общий.'};
 if(![U,Ul,I,km].every(Number.isFinite)||U<=0||Ul<=0||I<=0||km<1||km>10)return {ok:false,error:'Напряжение питания и LED, ток LED должны быть > 0; запас мощности — от 1 до 10.'};
 if(needN&&(!Number.isInteger(n)||n<1||n>100))return {ok:false,error:'Число светодиодов в последовательной цепочке — целое от 1 до 100.'};
 if(needM&&(!Number.isInteger(m)||m<1||m>100))return {ok:false,error:'Число параллельных веток — целое от 1 до 100.'};
 const perBranch=needN?n:1,branches=needM?m:1,totalLeds=perBranch*branches,chainU=perBranch*Ul;
 if(chainU>=U)return {ok:false,error:`Напряжение питания должно быть больше напряжения светодиодной цепочки (${chainU} В).`};
 const common=branchMode&&wiring==='common';
 const resistors=common?1:branches,iBranch=I/1000,iTotal=iBranch*branches,iResistor=common?iTotal:iBranch;
 const diff=U-chainU,r=diff/iResistor,r24=ledE24(r),iResistor24=diff/r24,iLed24=common?iResistor24/branches:iResistor24;
 const pExact=diff*iResistor,p24=diff*iResistor24,pReq=pExact*km,pStd=ledPowerRating(pReq),pTotal=pExact*resistors;
 return {ok:true,mode,wiring,branchMode,common,needN,needM,U,Ul,I,km,n,m,perBranch,branches,totalLeds,chainU,resistors,iBranch,iTotal,r,r24,iLed24,pExact,p24,pReq,pStd,pTotal};
}
/* Схемы подключения трёхфазного двигателя к однофазной сети.
 * SVG-модуль необязателен: в браузере он загружается до core.js, в тестах
 * подключается через require. Без него расчёт работает, пропадает только схема. */
const MOTOR_SCHEMES=typeof require==='function'?require('./motor-schemes.js'):(typeof EAMotorSchemes!=='undefined'?EAMotorSchemes:null);
/* Паспортные напряжения двигателя: lo — напряжение обмотки (Δ), hi — линейное (Y). */
const CAP1_RATING={
 '127_220':{lo:127,hi:220,label:'127/220 В'},
 '220_380':{lo:220,hi:380,label:'220/380 В'},
 '230_400':{lo:230,hi:400,label:'230/400 В'},
 '380_660':{lo:380,hi:660,label:'380/660 В'}
};
/* k — коэффициент формулы Cр = k·I/U; u — какое напряжение брать для Iрасч;
 * w — доля напряжения сети на обмотке; p — отдача мощности; m — пусковой момент. */
const CAP1_MODE={
 delta:{k:4800,u:'lo',w:1,p:[.70,.80],m:[.75,.90],title:'Треугольник (Δ)'},
 star:{k:2800,u:'hi',w:1/r3,p:[.45,.55],m:[.35,.50],title:'Звезда (Y)'},
 delta_sym:{k:4800,u:'lo',w:1,p:[.75,.85],m:[.75,.90],sym:true,title:'Симметрирующий «Треугольник» (Cр1+Cр2)'},
 star_sym:{k:2800,u:'hi',w:1/r3,p:[.50,.60],m:[.40,.55],sym:true,title:'Симметрирующая «Звезда» (Cр1+Cр2)'},
 open_star:{k:4200,u:'lo',w:1,p:[.60,.70],m:[.85,1.10],start:[1.5,2.0],title:'Неполная звезда (V-схема)'},
 half_delta:{k:3800,u:'lo',w:.5,p:[.60,.75],m:[.65,.80],title:'Полутреугольник (открытый Δ)'},
 star_delta:{k:4800,u:'lo',w:1,p:[.70,.80],m:[.50,.65],title:'Звезда (пуск) → Треугольник (работа)'},
 smith:{k:3400,u:'lo',w:1,p:[.80,.85],m:[.70,.85],title:'Схема Смитта (автотрансформаторная)'}
};
/* ===== Маркировка резисторов и конденсаторов ===== */
/* Цветовой код резисторов — ГОСТ IEC 60062-2014, разд. 3 (табл. 1);
 * исторические коды — ГОСТ 28883-90. Цветовой код конденсаторов в этих
 * стандартах отсутствует, поэтому для конденсаторов он только справочный. */
const RC_COLORS=MARKING_RULES.rcColors||[];
const RC_MULTS=MARKING_RULES.rcMults||[];
const RC_TOLS=MARKING_RULES.rcTols||[];
const RC_TCRS=MARKING_RULES.rcTcrs||[];
const RC_DIGIT_OPTIONS=RC_COLORS.length?[0,1,2,3,4,5,6,7,8,9].map(d=>{const c=RC_COLORS.find(x=>x.digit===d);return[d,c.label]}):[];
const RC_MULT_OPTIONS=[
 [1,'чёрный (×1)'],[10,'коричневый (×10)'],[100,'красный (×100)'],[1000,'оранжевый (×1 000)'],
 [10000,'жёлтый (×10 000)'],[100000,'зелёный (×100 000)'],[1000000,'синий (×1 000 000)'],
 [10000000,'фиолетовый (×10 000 000)'],[100000000,'серый (×100 000 000)'],[1000000000,'белый (×1 000 000 000)'],
 [0.1,'золотой (×0,1)'],[0.01,'серебряный (×0,01)']
];
const RC_TOL_OPTIONS=[
 [0.05,'оранжевый (±0,05%)'],[0.1,'фиолетовый (±0,1%)'],[0.25,'синий (±0,25%)'],[0.5,'зелёный (±0,5%)'],
 [1,'коричневый (±1%)'],[2,'красный (±2%)'],[5,'золотой (±5%)'],[10,'серебряный (±10%)'],
 [20,'нет полосы (±20%)']
];
const RC_TCR_OPTIONS=[
 [250,'чёрный (±250 ppm/°C)'],[100,'коричневый (±100 ppm/°C)'],[50,'красный (±50 ppm/°C)'],[15,'оранжевый (±15 ppm/°C)'],
 [25,'жёлтый (±25 ppm/°C)'],[20,'зелёный (±20 ppm/°C)'],[10,'синий (±10 ppm/°C)'],[5,'фиолетовый (±5 ppm/°C)'],[1,'серый (±1 ppm/°C)']
];
const RC_E_SERIES=MARKING_RULES.rcSeries||{};
const rcNum=x=>{if(typeof x==='number')return x;if(typeof x==='string'&&x.trim()!=='')return Number(x.trim().replace(',','.'));return NaN};
const rcColorByDigit=n=>RC_COLORS.find(c=>c.digit===n)||null;
const rcColorByMult=m=>RC_COLORS.find(c=>Math.abs(c.mult-m)<=1e-12*Math.max(1,Math.abs(m)))||null;
const rcColorByTol=t=>t===20?null:(RC_COLORS.find(c=>c.tol!==null&&Math.abs(c.tol-t)<1e-9)||null);
const rcColorByTcr=t=>RC_COLORS.find(c=>c.tcr===t)||null;
function rcBands(v){if(v.bands===undefined)return 4;const b=rcNum(v.bands);return [3,4,5,6].includes(b)?b:null}
function rcModeOf(v){if(v.mode===undefined||v.mode===null||v.mode==='')return 'decode';return String(v.mode)==='decode'||String(v.mode)==='encode'?String(v.mode):null}
function rcAutoSeries(tol){if(tol>=20)return 'E6';if(tol>=10)return 'E12';if(tol>=5)return 'E24';if(tol>=2)return 'E48';return 'E96'}
function rcEncodeResistance(R,sig){
 if(!Number.isFinite(R)||R<=0)return null;
 let exp=Math.floor(Math.log10(R)),scaled=R/Math.pow(10,exp-(sig-1)),code=Math.round(scaled);
 if(code>=Math.pow(10,sig)){code=Math.round(code/10);exp++}
 if(code<Math.pow(10,sig-1))return null;
 const digits=[];let tmp=code;
 for(let i=0;i<sig;i++){digits.unshift(tmp%10);tmp=Math.floor(tmp/10)}
 const multExp=exp-(sig-1),mult=Math.pow(10,multExp);
 if(!RC_MULTS.some(m=>Math.abs(m-mult)<=1e-12*Math.max(1,Math.abs(mult))))return null;
 const encodedR=code*mult;
 return {digits,mult,multExp,encodedR,exact:Math.abs(encodedR-R)<=1e-9*Math.max(1,Math.abs(R))};
}
function rcParseResistance(text,unit){
 const raw=typeof text==='number'&&Number.isFinite(text)?String(text):typeof text==='string'?text:'';
 if(!raw.trim())return {ok:false,error:'Введите значение сопротивления, например 10 кОм, 10k, 4K7 или 1R0.'};
 const unitFactor={'Ом':1,'кОм':1e3,'МОм':1e6}[unit]||1;
 let s=raw.trim().toLowerCase().replace(/\s+/g,'').replace(/,/g,'.').replace(/ω/g,'ом').replace(/ohm/g,'ом');
 if(s.endsWith('ом'))s=s.slice(0,-2);
 let explicit=false,mult=1;
 if(/(?:k|к)$/.test(s)){s=s.slice(0,-1);mult=1000;explicit=true}
 else if(/(?:m|м)$/.test(s)){s=s.slice(0,-1);mult=1000000;explicit=true}
 else if(/r$/.test(s)){s=s.slice(0,-1);mult=1;explicit=true}
 let m=s.match(/^(\d*)([rkкmм])(\d*)$/);
 if(m){
  const factor={r:1,k:1000,'к':1000,m:1000000,'м':1000000}[m[2]];
  const val=Number((m[1]||'0')+'.'+(m[3]||'0'));
  if(Number.isFinite(val)&&val>0)return {ok:true,ohms:val*factor,explicit:true};
 }
 if(/^\d+(?:\.\d+)?$/.test(s)){
  const val=Number(s);
  if(Number.isFinite(val)&&val>0)return {ok:true,ohms:explicit?val*mult:val*unitFactor,explicit};
 }
 return {ok:false,error:'Не удалось разобрать значение. Примеры: 10 кОм, 10k, 4K7, 1R0.'};
}
function rcBuildBands(digits,mult,tol,tcr,bands){
 const list=[];
 for(const d of digits){const c=rcColorByDigit(d);if(c)list.push({...c,role:'digit'})}
 const mc=rcColorByMult(mult);if(mc)list.push({...mc,role:'mult'});
 if(bands>=3&&tol!==20){const tc=rcColorByTol(tol);if(tc)list.push({...tc,role:'tol'})}
 if(bands===6){const tcol=rcColorByTcr(tcr);if(tcol)list.push({...tcol,role:'tcr'})}
 return list;
}
function rcDecodeState(v){
 const bands=rcBands(v);
 if(!bands)return {ok:false,error:'Число полос должно быть 3, 4, 5 или 6.'};
 const a=rcNum(v.a),b=rcNum(v.b);
 if(![a,b].every(x=>Number.isInteger(x)&&x>=0&&x<=9))return {ok:false,error:'Значения первых полос должны быть целыми цифрами 0…9.'};
 if(a===0)return {ok:false,error:'Первая значащая цифра не может быть 0 (чёрный цвет).'};
 let c=null;
 if(bands>=5){c=rcNum(v.c);if(!(Number.isInteger(c)&&c>=0&&c<=9))return {ok:false,error:'Третья значащая цифра должна быть целой 0…9.'}}
 const m=rcNum(v.m);
 if(!RC_MULTS.some(x=>Math.abs(x-m)<=1e-12*Math.max(1,Math.abs(x))))return {ok:false,error:'Выберите множитель из таблицы цветового кода ГОСТ.'};
 let tol;
 if(bands===3)tol=20;
 else{tol=v.tol===undefined?5:rcNum(v.tol);if(!RC_TOLS.some(x=>Math.abs(x-tol)<1e-9))return {ok:false,error:'Выберите допуск из таблицы цветового кода ГОСТ.'}}
 let tcr=null;
 if(bands===6){tcr=v.tcr===undefined?100:rcNum(v.tcr);if(!RC_TCRS.includes(tcr))return {ok:false,error:'ТКС должен быть из таблицы температурного коэффициента ГОСТ.'}}
 const digits=bands>=5?[a,b,c]:[a,b];
 const valueDigits=bands>=5?100*a+10*b+c:10*a+b;
 const R=valueDigits*m;
 if(!(R>0)||!Number.isFinite(R))return {ok:false,error:'Получается недопустимое сопротивление.'};
 const bandList=rcBuildBands(digits,m,tol,tcr,bands);
 return {ok:true,mode:'decode',bands,bandList,bandsShown:bandList.length,R,tol,tcr,mult:m};
}
function rcEncodeState(v){
 const bands=rcBands(v);
 if(!bands)return {ok:false,error:'Число полос должно быть 3, 4, 5 или 6.'};
 const unit=v.unit===undefined?'кОм':String(v.unit);
 if(!['Ом','кОм','МОм'].includes(unit))return {ok:false,error:'Выберите единицу Ом, кОм или МОм.'};
 const parsed=rcParseResistance(v.value,unit);
 if(!parsed.ok)return {ok:false,error:parsed.error};
 const target=parsed.ohms;
 if(!(target>0)||!Number.isFinite(target))return {ok:false,error:'Сопротивление должно быть положительным числом.'};
 const seriesRaw=v.series===undefined?'auto':String(v.series);
 if(!['auto','E6','E12','E24','E48','E96'].includes(seriesRaw))return {ok:false,error:'Выберите ряд E6, E12, E24, E48, E96 или автоматический режим.'};
 let tol;
 if(bands===3)tol=20;
 else{tol=v.tol===undefined?5:rcNum(v.tol);if(!RC_TOLS.some(x=>Math.abs(x-tol)<1e-9))return {ok:false,error:'Выберите допуск из таблицы цветового кода ГОСТ.'}}
 let tcr=null;
 if(bands===6){tcr=v.tcr===undefined?100:rcNum(v.tcr);if(!RC_TCRS.includes(tcr))return {ok:false,error:'ТКС должен быть из таблицы температурного коэффициента ГОСТ.'}}
 const autoSeries=rcAutoSeries(tol),series=seriesRaw==='auto'?autoSeries:seriesRaw,sig=bands>=5?3:2;
 const candidates=[],exp0=Math.floor(Math.log10(target));
 for(let exp=exp0-2;exp<=exp0+2;exp++)for(const nom of RC_E_SERIES[series]){
  const value=Number((nom*Math.pow(10,exp)).toPrecision(12)),enc=rcEncodeResistance(value,sig);
  if(!enc||!enc.exact)continue;
  if(candidates.some(x=>Math.abs(x.value-value)<=1e-12*Math.max(1,value)))continue;
  candidates.push({value,rel:Math.abs(value-target)/target});
 }
 if(!candidates.length)return {ok:false,error:'Для выбранного ряда и числа полос нет представимых номиналов около введённого значения. Увеличьте число полос или выберите ряд E6/E12/E24.'};
 candidates.sort((x,y)=>x.rel-y.rel||x.value-y.value);
 const exact=candidates[0].rel<1e-9;
 const nearest=(exact?candidates.slice(0,1):candidates.slice(0,2)).map(x=>{
  const enc=rcEncodeResistance(x.value,sig);
  const bandList=rcBuildBands(enc.digits,enc.mult,tol,tcr,bands);
  return {...x,enc,bandList,bandsShown:bandList.length,exact};
 });
 return {ok:true,mode:'encode',bands,bandList:nearest[0].bandList,bandsShown:nearest[0].bandsShown,target,tol,tcr,series,seriesRaw,autoSeries,sig,nearest,exact};
}
function rcPreview(v){
 try{
  const mode=rcModeOf(v);if(!mode)return null;
  if(mode==='decode'){
   const s=rcDecodeState(v);if(!s.ok)return null;
   return {mode,exact:true,bands:s.bandList.length,variants:[{title:`${eng(s.R)} · ${s.bands} полос`,bandList:s.bandList,bands:s.bandList.length}]};
  }
  const s=rcEncodeState(v);if(!s.ok)return null;
  return {mode,exact:s.exact,bands:s.nearest[0].bandList.length,variants:s.nearest.map((c,i)=>({title:s.exact?`Точное совпадение: ${eng(c.value)} · ${c.bandList.length} полос`:(s.nearest.length>1?`Вариант ${i+1}: ${eng(c.value)} · отклонение ${fm(c.rel*100,2)} %`:`Ближайший вариант: ${eng(c.value)} · отклонение ${fm(c.rel*100,2)} %`),bandList:c.bandList,bands:c.bandList.length}))};
 }catch(e){return null}
}
/* Маркировка конденсаторов: буквенно-цифровой код и допуски — ГОСТ IEC 60062-2014,
 * буквенные коды напряжения — ГОСТ 28883-90 (табл. 8). Цифровые 3/4-значные коды
 * — распространённая практическая маркировка, в ГОСТ как отдельная система не
 * описана, поэтому показывается вместе с буквенным кодом ГОСТ. */
const CAP_TOLERANCES=MARKING_RULES.capTolerances||{};
const CAP_TOL_OPTIONS=[['','— не указана —'],['B','B ±0,1 %'],['C','C ±0,25 %'],['D','D ±0,5 %'],['F','F ±1 %'],['G','G ±2 %'],['H','H ±3 %'],['J','J ±5 %'],['K','K ±10 %'],['M','M ±20 %'],['N','N ±30 %'],['Q','Q +30/−10 %'],['T','T +50/−10 %'],['S','S +50/−20 %'],['Z','Z +80/−20 %']];
const CAP_VOLT_LETTERS=MARKING_RULES.capVoltLetters||{};
const CAP_VOLT_OPTIONS=[['','— не указан —'],...Object.entries(CAP_VOLT_LETTERS).map(([k,v])=>[k,`${k} — ${fm(v,2)} В`])];
const CAP_UNIT_OPTIONS=[['pF','пФ'],['nF','нФ'],['uF','мкФ'],['mF','мФ'],['F','Ф']];
const cpNum=x=>{if(typeof x==='number')return x;if(typeof x==='string'&&x.trim()!=='')return Number(x.trim().replace(',','.'));return NaN};
const cpUnitFactor=u=>({p:1,pf:1,n:1e3,nf:1e3,u:1e6,uf:1e6,m:1e9,mf:1e9,f:1e12,F:1e12}[u]);
function cpNormalize(s){return String(s).trim().toLowerCase().replace(/\s+/g,'').replace(/,/g,'.').replace(/μ|µ/g,'u').replace(/пф/g,'pf').replace(/нф/g,'nf').replace(/мкф/g,'uf').replace(/мф/g,'mf').replace(/ф/g,'f')}
function cpParseCapacitance(raw,defaultUnit){
 if(typeof raw!=='string'||!raw.trim())return {ok:false,error:'Введите ёмкость, например 100 нФ, 0.1µF, 4µ7 или 3n3.'};
 const s=cpNormalize(raw);let m;
 if((m=s.match(/^(\d+(?:\.\d+)?)(pf|nf|uf|mf|f)$/))){const v=Number(m[1]),f=cpUnitFactor(m[2]);if(Number.isFinite(v)&&v>0)return {ok:true,pF:v*f,explicit:true}}
 if((m=s.match(/^(\d*)([pnuf])(\d*)$/))){const left=m[1],right=m[3];if(left||right){const v=Number((left||'0')+'.'+(right||'0')),f=cpUnitFactor(m[2]);if(Number.isFinite(v)&&v>0)return {ok:true,pF:v*f,explicit:true}}}
 if(/^\d+(?:\.\d+)?$/.test(s)){
  const f=cpUnitFactor(cpNormalize(defaultUnit));
  if(f){const v=Number(s);if(Number.isFinite(v)&&v>0)return {ok:true,pF:v*f,explicit:false}}
  return {ok:false,error:'Укажите единицу ёмкости (пФ, нФ, мкФ, мФ или Ф).'};
 }
 return {ok:false,error:'Не удалось разобрать ёмкость. Примеры: 100 нФ, 0.1µF, 4µ7, 3n3, 6p8.'};
}
function cpCodeToPf(digits){
 if(digits.length===3)return (10*Number(digits[0])+Number(digits[1]))*Math.pow(10,Number(digits[2]));
 if(digits.length===4)return (100*Number(digits[0])+10*Number(digits[1])+Number(digits[2]))*Math.pow(10,Number(digits[3]));
 return NaN;
}
function cpParseMarking(raw,defaultTol){
 if(typeof raw!=='string'||!raw.trim())return {ok:false,error:'Введите маркировку, например 104, 1004, 4n7 или 0.1µF.'};
 let s=raw.trim().replace(/,/g,'.'),ratedV=null,voltageFound=false;
 const vre=/(\d+(?:\.\d+)?)\s*(?:v|в)(?![a-zа-яё])/i,vm=s.match(vre);
 if(vm){ratedV=Number(vm[1]);voltageFound=true;s=(s.slice(0,vm.index)+' '+s.slice(vm.index+vm[0].length)).trim()}
 const compact=s.replace(/\s+/g,'');
 if(!compact)return {ok:false,error:'В маркировке не найдена ёмкость.'};
 let tolKey=defaultTol||'',tolFromMarking=false,pF=NaN,kind='';
 const applyTol=letter=>{const key=String(letter).toUpperCase();if(!CAP_TOLERANCES[key])return false;tolKey=key;tolFromMarking=true;return true};
 let m=compact.match(/^(\d{3,4})([A-Za-zА-Яа-я])$/);
 if(m){
  const letter=m[2];
  if(/[pnufPNUF]/.test(letter)&&!/[Ff]/.test(letter)){ // 100n, 470p, 10u — прямая запись, не код с допуском
   const d=cpParseCapacitance(compact,null);if(d.ok){pF=d.pF;kind='прямая/смешанная запись'}
  }else if(applyTol(letter)){
   pF=cpCodeToPf(m[1]);kind=m[1].length===3?'3-значный код':'4-значный код';
  }
 }
 if(!Number.isFinite(pF)&&/^\d{3,4}$/.test(compact)){pF=cpCodeToPf(compact);kind=compact.length===3?'3-значный код':'4-значный код'}
 if(!Number.isFinite(pF)){
  const direct=cpParseCapacitance(compact,null);
  if(direct.ok){pF=direct.pF;kind='прямая/смешанная запись'}
  else if(/[A-Za-zА-Яа-я]$/.test(compact)){
   const cut=compact.slice(0,-1),letter=compact.slice(-1),inner=cpParseCapacitance(cut,null);
   if(inner.ok&&applyTol(letter)){pF=inner.pF;kind='прямая/смешанная запись'}
   else if(/^\d{3,4}$/.test(cut)&&applyTol(letter)){pF=cpCodeToPf(cut);kind=cut.length===3?'3-значный код':'4-значный код'}
  }
 }
 if(!(pF>0)||!Number.isFinite(pF))return {ok:false,error:'Не удалось распознать маркировку. Примеры: 104, 1004, 4n7, 3n3, 6p8, 0.1µF, 100 нФ.'};
 return {ok:true,pF,kind,tolKey,tolFromMarking,ratedV:voltageFound?ratedV:null,voltageFound};
}
function cpFormatCap(pF){
 if(!(pF>0)||!Number.isFinite(pF))return '—';
 if(pF>=1e12)return `${fm(pF/1e12,4)} Ф`;
 if(pF>=1e9)return `${fm(pF/1e9,4)} мФ`;
 if(pF>=1e6)return `${fm(pF/1e6,4)} мкФ`;
 if(pF>=1e3)return `${fm(pF/1e3,4)} нФ`;
 return `${fm(pF,4)} пФ`;
}
function cpCode3(pF){
 if(!(pF>=10))return {ok:false,reason:'3-значный код кодирует ёмкости от 10 пФ и выше (две значащие цифры и неотрицательный множитель).'};
 let exp=Math.floor(Math.log10(pF)),code=Math.round(pF/Math.pow(10,exp-1));
 if(code>=100){code=Math.round(code/10);exp++}
 if(code<10)return {ok:false,reason:'Значение не представимо 3-значным кодом.'};
 const multExp=exp-1;if(multExp>9)return {ok:false,reason:'Значение слишком велико для 3-значного кода.'};
 const encoded=code*Math.pow(10,multExp);
 return {ok:true,code:String(code)+String(multExp),encoded,rel:Math.abs(encoded-pF)/pF,exact:Math.abs(encoded-pF)<=1e-9*Math.max(1,pF)};
}
function cpCode4(pF){
 if(!(pF>=100))return {ok:false,reason:'4-значный код кодирует ёмкости от 100 пФ и выше (три значащие цифры и неотрицательный множитель).'};
 let exp=Math.floor(Math.log10(pF)),code=Math.round(pF/Math.pow(10,exp-2));
 if(code>=1000){code=Math.round(code/10);exp++}
 if(code<100)return {ok:false,reason:'Значение не представимо 4-значным кодом.'};
 const multExp=exp-2;if(multExp>9)return {ok:false,reason:'Значение слишком велико для 4-значного кода.'};
 const encoded=code*Math.pow(10,multExp);
 return {ok:true,code:String(code)+String(multExp),encoded,rel:Math.abs(encoded-pF)/pF,exact:Math.abs(encoded-pF)<=1e-9*Math.max(1,pF)};
}
function cpLetterCode(pF){
 if(!(pF>0)||!Number.isFinite(pF))return '';
 const units=[['p',1],['n',1e3],['u',1e6],['m',1e9],['F',1e12]];
 let idx=0;for(let i=0;i<units.length;i++)if(pF/units[i][1]>=1)idx=i;
 let unit=units[idx][0],val=pF/units[idx][1],rounded=Number(val.toPrecision(3));
 if(rounded>=1000&&idx<units.length-1){idx++;unit=units[idx][0];val=pF/units[idx][1];rounded=Number(val.toPrecision(3))}
 const shown=unit==='u'?'µ':unit;
 if(rounded<1){let digits=rounded.toString().replace(/^0\./,'');if(digits.length<2)digits=digits.padEnd(2,'0');return shown+digits}
 const s=String(rounded);
 if(s.includes('.'))return s.replace('.',shown);
 return rounded<10?s+shown+'0':s+shown;
}
function cpVoltageRows(workingV,ratedV,ratedSource){
 const rows=[['Рабочее напряжение цепи',workingV,'В'],['Рекомендуемый номинал напряжения (запас 20–50 %)',`${fm(workingV*1.2,3)}…${fm(workingV*1.5,3)} В`,'']];
 if(ratedV!==null&&ratedV!==undefined&&Number.isFinite(ratedV)){
  rows.push(['Напряжение по маркировке / коду'+(ratedSource?' ('+ratedSource+')':''),ratedV,'В']);
  const ratio=ratedV/workingV,ok=ratio>=1.2;
  rows.push(['Проверка запаса по напряжению',ok?`Запас ${fm((ratio-1)*100,1)} % — не ниже рекомендуемых 20 % (20–50 %)`:(ratio>=1?`Запас ${fm((ratio-1)*100,1)} % — меньше рекомендуемых 20–50 %; для надёжности выберите номинал ${fm(workingV*1.2,3)}–${fm(workingV*1.5,3)} В`:`Номинал ${fm(ratedV,3)} В ниже рабочего напряжения ${fm(workingV,3)} В`),'',ok?'ok':'warn']);
 }else if(ratedV===null)rows.push(['Напряжение по маркировке','Не указано в маркировке и не выбран буквенным кодом — проверьте паспорт.','']);
 return rows;
}
const CAP_NORM_BASIS=String(MARKING_RULES.capNormBasis||'');
const CAP_COLOR_TABLE=MARKING_RULES.capColorTable||[];
const CAP_COLOR_BY_KEY=Object.fromEntries(CAP_COLOR_TABLE.map(c=>[c.key,c]));
const CAP_COLOR_BY_DIGIT=Object.fromEntries(CAP_COLOR_TABLE.filter(c=>c.digit!==null).map(c=>[c.digit,c]));
const cpFmtMult=m=>m>=1000?fm(m,0):String(m).replace('.',',');
const CAP_COLOR_DIGIT_OPTIONS=CAP_COLOR_TABLE.filter(c=>c.digit!==null).map(c=>[c.key,c.label]);
const CAP_COLOR_MULT_OPTIONS=CAP_COLOR_TABLE.map(c=>[c.key,`${c.label} (×${cpFmtMult(c.mult)})`]);
const CAP_COLOR_TOL_OPTIONS=[['','— нет полосы допуска —'],...CAP_COLOR_TABLE.map(c=>[c.key,`${c.label} (±${String(c.tolPct).replace('.',',')}%)${c.tolPf!==null?` / ±${String(c.tolPf).replace('.',',')} пФ`:''}`])];
const CAP_COLOR_TC_OPTIONS=[['','— нет полосы ТКС —'],...CAP_COLOR_TABLE.filter(c=>c.tc).map(c=>[c.key,`${c.label} (${c.tc})`])];
// Для обратного перевода берём по одному цвету на каждое значение множителя;
// для ×0,1 и ×0,01 в справочной таблице есть дубли (золотой/белый, серебряный/серый).
const CAP_COLOR_ENCODE_MULTS=[
 {key:'silver',mult:0.01},{key:'gold',mult:0.1},{key:'black',mult:1},{key:'brown',mult:10},{key:'red',mult:100},
 {key:'orange',mult:1000},{key:'yellow',mult:10000},{key:'green',mult:100000},{key:'blue',mult:1000000},{key:'violet',mult:10000000}
];
function cpColorToleranceFor(color,pF){
 if(pF<10){
  if(color.tolPf===null)return {kind:'missing',color,label:`${color.label}: для ёмкости <10 пФ допуск в справочной таблице не задан`};
  return {kind:'fixed',color,valuePf:color.tolPf,label:`±${String(color.tolPf).replace('.',',')} пФ (${color.label}, для <10 пФ)`};
 }
 return {kind:'percent',color,valuePct:color.tolPct,label:`±${String(color.tolPct).replace('.',',')} % (${color.label})`};
}
function capColorDecodeState(v){
 const ca=String(v.ca===undefined?'brown':v.ca),cb=String(v.cb===undefined?'black':v.cb),cm=String(v.cm===undefined?'yellow':v.cm);
 const colA=CAP_COLOR_BY_KEY[ca],colB=CAP_COLOR_BY_KEY[cb],colM=CAP_COLOR_BY_KEY[cm];
 if(!colA||colA.digit===null||colA.digit===0)return {ok:false,error:'Выберите цвет первой значащей цифры A (не чёрный).'};
 if(!colB||colB.digit===null)return {ok:false,error:'Выберите цвет второй значащей цифры B.'};
 if(!colM||colM.mult===null)return {ok:false,error:'Выберите цвет множителя D.'};
 const ct=v.ct===undefined?'gold':String(v.ct),ctc=v.ctc===undefined?'':String(v.ctc);
 if(ct!==''&&(!CAP_COLOR_BY_KEY[ct]||CAP_COLOR_BY_KEY[ct].tolPct===null))return {ok:false,error:'Выберите цвет допуска T из справочной таблицы.'};
 if(ctc!==''&&(!CAP_COLOR_BY_KEY[ctc]||!CAP_COLOR_BY_KEY[ctc].tc))return {ok:false,error:'Для выбранного цвета температурный коэффициент не задан.'};
 const pF=(10*colA.digit+colB.digit)*colM.mult;
 if(!(pF>0)||!Number.isFinite(pF))return {ok:false,error:'Получается недопустимая ёмкость.'};
 const bandList=[{...colA,role:'A'},{...colB,role:'B'},{...colM,role:'D'}];
 let tolerance=null,tc=null;
 if(ct){const c=CAP_COLOR_BY_KEY[ct];bandList.push({...c,role:'T'});tolerance=cpColorToleranceFor(c,pF)}
 if(ctc){const c=CAP_COLOR_BY_KEY[ctc];bandList.push({...c,role:'TC'});tc={color:c,label:c.tc}}
 return {ok:true,pF,bandList,tolerance,tc};
}
function capColorEncodeState(v){
 const unit=v.unit===undefined?'nF':String(v.unit);
 if(!['pF','nF','uF','mF','F'].includes(unit))return {ok:false,error:'Выберите единицу ёмкости: пФ, нФ, мкФ, мФ или Ф.'};
 const parsed=cpParseCapacitance(v.value,unit);
 if(!parsed.ok)return {ok:false,error:parsed.error};
 const pF=parsed.pF;
 if(!(pF>0)||!Number.isFinite(pF)||pF>1e18)return {ok:false,error:'Ёмкость должна быть положительным конечным числом.'};
 const ct=v.ct===undefined?'gold':String(v.ct),ctc=v.ctc===undefined?'':String(v.ctc);
 if(ct!==''&&(!CAP_COLOR_BY_KEY[ct]||CAP_COLOR_BY_KEY[ct].tolPct===null))return {ok:false,error:'Выберите цвет допуска T из справочной таблицы.'};
 if(ctc!==''&&(!CAP_COLOR_BY_KEY[ctc]||!CAP_COLOR_BY_KEY[ctc].tc))return {ok:false,error:'Для выбранного цвета температурный коэффициент не задан.'};
 const candidates=[];
 for(let code=10;code<=99;code++){
  const colA=CAP_COLOR_BY_DIGIT[Math.floor(code/10)],colB=CAP_COLOR_BY_DIGIT[code%10];
  if(!colA||!colB)continue;
  for(const m of CAP_COLOR_ENCODE_MULTS){
   const colM=CAP_COLOR_BY_KEY[m.key],value=Number((code*m.mult).toPrecision(12));
   const bandList=[{...colA,role:'A'},{...colB,role:'B'},{...colM,role:'D'}];
   let tolerance=null,tc=null;
   if(ct){const c=CAP_COLOR_BY_KEY[ct];bandList.push({...c,role:'T'});tolerance=cpColorToleranceFor(c,value)}
   if(ctc){const c=CAP_COLOR_BY_KEY[ctc];bandList.push({...c,role:'TC'});tc={color:c,label:c.tc}}
   candidates.push({value,rel:Math.abs(value-pF)/pF,code,multKey:m.key,mult:m.mult,bandList,tolerance,tc});
  }
 }
 candidates.sort((x,y)=>x.rel-y.rel||x.value-y.value);
 const exact=candidates[0].rel<1e-9;
 const nearest=(exact?candidates.slice(0,1):candidates.slice(0,2)).map(c=>({...c,exact}));
 return {ok:true,pF,nearest,exact,bandList:nearest[0].bandList,tolerance:nearest[0].tolerance,tc:nearest[0].tc};
}
function capColorPreview(v){
 try{
  const mode=v.mode===undefined?'decode':String(v.mode);
  if(mode==='color_decode'){
   const s=capColorDecodeState(v);if(!s.ok)return null;
   return {mode:'color',exact:true,variants:[{title:`${cpFormatCap(s.pF)} · ${s.bandList.length} полос (справочно)`,bandList:s.bandList}]};
  }
  if(mode==='color_encode'){
   const s=capColorEncodeState(v);if(!s.ok)return null;
   return {mode:'color',exact:s.exact,variants:s.nearest.map((c,i)=>({title:s.exact?`Точное совпадение: ${cpFormatCap(c.value)}`:`Вариант ${i+1}: ${cpFormatCap(c.value)} · отклонение ${fm(c.rel*100,2)} %`,bandList:c.bandList}))};
  }
  return null;
 }catch(e){return null}
}
const CAP_COLOR_ADVICE=(()=>{
 const rows=CAP_COLOR_TABLE.map(c=>`<tr><td><span style="display:inline-block;width:12px;height:12px;border-radius:50%;background:${c.hex};border:1px solid rgba(0,0,0,.3);vertical-align:middle;margin-right:6px"></span>${c.label}</td><td>${c.digit===null?'—':c.digit}</td><td>×${cpFmtMult(c.mult)}</td><td>±${String(c.tolPct).replace('.',',')} %${c.tolPf!==null?` / ±${String(c.tolPf).replace('.',',')} пФ (<10 пФ)`:''}</td><td>${c.tc||'—'}</td></tr>`).join('');
 return `<details class="cap-color-reference" style="margin-top:10px;border:1px solid var(--bd);border-radius:10px;padding:10px 12px"><summary><b>Справочная таблица: цветовая маркировка конденсаторов</b></summary><p class="th">Единой унифицированной цветовой маркировки конденсаторов нет: в ГОСТ IEC 60062-2014 и ГОСТ 28883-90 цветовой код предусмотрен только для постоянных резисторов, а справочные таблицы разных источников расходятся. Ниже приведена одна из распространённых справочных систем (5 полос: A — первая цифра, B — вторая цифра, D — множитель, T — допуск, TC — температурный коэффициент). Для ответственных цепей сверяйте цветные полосы с паспортом конкретной серии и измеряйте ёмкость прибором; расшифровка в режиме «Цветовая маркировка (справочно)» является ориентировочной.</p><table class="wiki-table" style="width:100%;border-collapse:collapse;font-size:12px"><thead><tr><th align="left">Цвет</th><th align="left">Цифра</th><th align="left">Множитель</th><th align="left">Допуск</th><th align="left">ТКС</th></tr></thead><tbody>${rows}</tbody></table></details>`;
})();
const rcFmtMult=m=>m>=1000?fm(m,0):String(m).replace('.',',');
const rcSwatchHtml=c=>c?`<span style="display:inline-block;width:12px;height:12px;border-radius:50%;background:${c.hex};border:1px solid rgba(0,0,0,.3);vertical-align:middle;margin-right:6px"></span>${c.label}`:'';
const RES_COLOR_ADVICE=(()=>{
 const order=['silver','gold','black','brown','red','orange','yellow','green','blue','violet','grey','white'];
 const rows=order.map(key=>{const c=RC_COLORS.find(x=>x.key===key);return c?`<tr><td>${rcSwatchHtml(c)}</td><td>${c.digit===null?'—':c.digit}</td><td>×${rcFmtMult(c.mult)}</td><td>${c.tol!==null?`±${String(c.tol).replace('.',',')} %`:'—'}</td><td>${c.tcr!==null?`±${c.tcr}`:'—'}</td></tr>`:''}).join('')+'<tr><td>без полосы</td><td>—</td><td>—</td><td>±20 %</td><td>—</td></tr>';
 return `<details class="cap-color-reference" style="margin-top:10px;border:1px solid var(--bd);border-radius:10px;padding:10px 12px"><summary><b>Справочная таблица: цветовая маркировка резисторов (ГОСТ IEC 60062-2014)</b></summary><p class="th">Цветовой код постоянных резисторов по ГОСТ IEC 60062-2014 (разд. 3, табл. 1) и ГОСТ 28883-90. Серый ±0,05 % из отдельных справочников в ГОСТ IEC 60062-2014 не нормирован и без документации изготовителя не применяется. 3 полосы: две цифры и множитель (допуск ±20 % без полосы); 4 полосы: две цифры, множитель, допуск; 5 полос: три цифры, множитель, допуск; 6 полос: три цифры, множитель, допуск и ТКС (ppm/°C).</p><table class="wiki-table" style="width:100%;border-collapse:collapse;font-size:12px"><thead><tr><th align="left">Цвет</th><th align="left">Цифра</th><th align="left">Множитель</th><th align="left">Допуск</th><th align="left">ТКС, ppm/°C</th></tr></thead><tbody>${rows}</tbody></table></details>`;
})();
const IND_MULT_VALUES=[0.01,0.1,1,10,100,1000,10000];
const IND_MULT_OPTIONS=[
 [1,'чёрный (×1)'],[10,'коричневый (×10)'],[100,'красный (×100)'],[1000,'оранжевый (×1 000)'],
 [10000,'жёлтый (×10 000)'],[0.1,'золотой (×0,1)'],[0.01,'серебряный (×0,01)']
];
const IND_TOL_OPTIONS=[[5,'золотой (±5%)'],[10,'серебряный (±10%)'],[20,'чёрный (±20%)']];
const IND_TOL_VALUES=[5,10,20];
const IND_UNIT_OPTIONS=[['мкГн','мкГн'],['нГн','нГн'],['мГн','мГн'],['Гн','Гн']];
const IND_UNIT_FACTOR={'мкгн':1,'uh':1,'u':1,'мгн':1000,'mh':1000,'m':1000,'нгн':1e-3,'nh':1e-3,'n':1e-3,'гн':1e6,'h':1e6};
const indColorByMult=m=>{if(!IND_MULT_VALUES.some(x=>Math.abs(x-m)<=1e-12*Math.max(1,Math.abs(x))))return null;return rcColorByMult(m)};
const indColorByTol=t=>t===5?RC_COLORS.find(c=>c.key==='gold'):t===10?RC_COLORS.find(c=>c.key==='silver'):t===20?RC_COLORS.find(c=>c.key==='black'):null;
function indFormat(uH){
 if(!Number.isFinite(uH))return '—';
 if(uH>=1e6)return fm(uH/1e6,4)+' Гн';
 if(uH>=1000)return fm(uH/1000,4)+' мГн';
 if(uH>=1)return fm(uH,4)+' мкГн';
 return fm(uH*1000,4)+' нГн';
}
function indModeOf(v){if(v.mode===undefined||v.mode===null||v.mode==='')return 'decode';return ['decode','encode'].includes(String(v.mode))?String(v.mode):null}
function indBands(v){if(v.bands===undefined)return 4;const b=rcNum(v.bands);return [3,4].includes(b)?b:null}
function indParseInductance(raw,defaultUnit='мкГн'){
 if(typeof raw==='number'&&Number.isFinite(raw)&&raw>0){const factor=IND_UNIT_FACTOR[String(defaultUnit||'мкГн').toLowerCase()]||1;return {ok:true,uH:raw*factor,explicit:false}}
 let s=typeof raw==='string'?raw.trim().toLowerCase().replace(/\s+/g,'').replace(/,/g,'.').replace(/μ|µ/g,'u'):'';
 if(!s)return {ok:false,error:'Введите индуктивность, например 100 мкГн, 100u, 4R7 или 4.7 мГн.'};
 let m=s.match(/^(\d*)r(\d*)$/);
 if(m&&(m[1]||m[2])){const n=Number((m[1]||'0')+'.'+(m[2]||'0'));if(Number.isFinite(n)&&n>0)return {ok:true,uH:n,explicit:true};}
 const suffixes=[['мкгн',1],['мгн',1000],['нгн',1e-3],['гн',1e6],['uh',1],['mh',1000],['nh',1e-3],['u',1],['m',1000],['n',1e-3],['h',1e6]];
 let factor=null;
 for(const [suffix,f] of suffixes){
  if(s.length>suffix.length&&s.endsWith(suffix)){
   const numberPart=s.slice(0,-suffix.length);
   if(/^\d+(?:\.\d+)?$/.test(numberPart)){s=numberPart;factor=f;break}
  }
 }
 if(factor===null){
  if(!/^\d+(?:\.\d+)?$/.test(s))return {ok:false,error:'Не удалось разобрать индуктивность. Примеры: 100 мкГн, 100u, 100uH, 4R7, 4.7 мГн.'};
  factor=IND_UNIT_FACTOR[String(defaultUnit||'мкГн').toLowerCase()]||1;
 }
 const n=Number(s);
 if(!(n>0)||!Number.isFinite(n))return {ok:false,error:'Индуктивность должна быть положительным конечным числом.'};
 return {ok:true,uH:n*factor,explicit:factor!==null&&!(factor===(IND_UNIT_FACTOR[String(defaultUnit||'мкГн').toLowerCase()]||1))};
}
function indBuildBands(a,b,m,tol,bands){
 const ca=rcColorByDigit(a),cb=rcColorByDigit(b),cm=indColorByMult(m);
 if(!ca||!cb||!cm)return null;
 const list=[{...ca,role:'digit'},{...cb,role:'digit'},{...cm,role:'mult'}];
 if(bands===4){const ct=indColorByTol(tol);if(!ct)return null;list.push({...ct,role:'tol'})}
 return list;
}
function indDecodeState(v){
 const bands=indBands(v);if(!bands)return {ok:false,error:'Число полос должно быть 3 или 4.'};
 const a=rcNum(v.a),b=rcNum(v.b);
 if(![a,b].every(x=>Number.isInteger(x)&&x>=0&&x<=9))return {ok:false,error:'Значения полос 1 и 2 должны быть целыми цифрами 0…9.'};
 if(a===0)return {ok:false,error:'Первая значащая цифра не может быть 0 (чёрный цвет).'};
 const m=rcNum(v.m);
 if(!IND_MULT_VALUES.some(x=>Math.abs(x-m)<=1e-12*Math.max(1,Math.abs(x))))return {ok:false,error:'Выберите множитель из справочной таблицы индуктивностей (×0,01…×10 000).'};
 let tol=20;
 if(bands===4){tol=v.tol===undefined?10:rcNum(v.tol);if(!IND_TOL_VALUES.some(x=>Math.abs(x-tol)<1e-9))return {ok:false,error:'Выберите допуск: золотой ±5 %, серебряный ±10 % или чёрный ±20 %.'};}
 const uH=(10*a+b)*m;
 if(!(uH>0)||!Number.isFinite(uH))return {ok:false,error:'Получается недопустимая индуктивность.'};
 const bandList=indBuildBands(a,b,m,tol,bands);
 if(!bandList)return {ok:false,error:'Не удалось построить цветовую маркировку.'};
 return {ok:true,mode:'decode',bands,bandList,uH,tol,mult:m};
}
function indEncodeState(v){
 const bands=indBands(v);if(!bands)return {ok:false,error:'Число полос должно быть 3 или 4.'};
 const unit=v.unit===undefined?'мкГн':String(v.unit);
 if(!IND_UNIT_OPTIONS.some(([key])=>key===unit))return {ok:false,error:'Выберите единицу индуктивности: нГн, мкГн, мГн или Гн.'};
 const parsed=indParseInductance(v.value,unit);if(!parsed.ok)return {ok:false,error:parsed.error};
 const target=parsed.uH;
 if(!(target>0)||!Number.isFinite(target))return {ok:false,error:'Индуктивность должна быть положительным конечным числом.'};
 let tol=20;
 if(bands===4){tol=v.tol===undefined?10:rcNum(v.tol);if(!IND_TOL_VALUES.some(x=>Math.abs(x-tol)<1e-9))return {ok:false,error:'Выберите допуск: золотой ±5 %, серебряный ±10 % или чёрный ±20 %.'};}
 const candidates=[];
 for(let code=10;code<=99;code++){
  const a=Math.floor(code/10),b=code%10;
  for(const m of IND_MULT_VALUES){
   const value=Number(((10*a+b)*m).toPrecision(12));
   if(!(value>0)||!Number.isFinite(value))continue;
   const bandList=indBuildBands(a,b,m,tol,bands);if(!bandList)continue;
   candidates.push({value,rel:Math.abs(value-target)/target,a,b,m,code,bandList});
  }
 }
 if(!candidates.length)return {ok:false,error:'Нет представимых цветовых кодов около введённого значения.'};
 candidates.sort((x,y)=>x.rel-y.rel||x.value-y.value);
 const unique=[];for(const c of candidates){if(!unique.some(x=>Math.abs(x.value-c.value)<=1e-12*Math.max(1,c.value)))unique.push(c)}
 const exact=unique[0].rel<1e-9;
 const nearest=(exact?unique.slice(0,1):unique.slice(0,2)).map(c=>({...c,exact}));
 return {ok:true,mode:'encode',bands,tol,target,nearest,exact,bandList:nearest[0].bandList,uH:nearest[0].value};
}
function indPreview(v){
 try{
  const mode=indModeOf(v);if(!mode)return null;
  if(mode==='decode'){
   const s=indDecodeState(v);if(!s.ok)return null;
   return {mode,exact:true,bands:s.bandList.length,variants:[{title:`${indFormat(s.uH)} · ${s.bandList.length} полосы`,bandList:s.bandList,bands:s.bandList.length}]};
  }
  const s=indEncodeState(v);if(!s.ok)return null;
  return {mode,exact:s.exact,bands:s.nearest[0].bandList.length,variants:s.nearest.map((c,i)=>({title:s.exact?`Точное совпадение: ${indFormat(c.value)} · ${c.bandList.length} полосы`:(s.nearest.length>1?`Вариант ${i+1}: ${indFormat(c.value)} · отклонение ${fm(c.rel*100,2)} %`:`Ближайший вариант: ${indFormat(c.value)} · отклонение ${fm(c.rel*100,2)} %`),bandList:c.bandList,bands:c.bandList.length}))};
 }catch(e){return null}
}
const IND_COLOR_ADVICE=(()=>{
 const order=['black','brown','red','orange','yellow','green','blue','violet','grey','white','gold','silver'];
 const rows=order.map(key=>{
  const c=RC_COLORS.find(x=>x.key===key);if(!c)return '';
  const hasMult=c.mult!==null&&IND_MULT_VALUES.some(v=>Math.abs(v-c.mult)<1e-12);
  const tol=key==='gold'?'±5 %':key==='silver'?'±10 %':key==='black'?'±20 %':'—';
  return `<tr><td>${rcSwatchHtml(c)}</td><td>${c.digit===null?'—':c.digit}</td><td>${hasMult?'×'+rcFmtMult(c.mult):'—'}</td><td>${tol}</td></tr>`;
 }).join('')+'<tr><td>без полосы</td><td>—</td><td>—</td><td>±20 % (3 полосы)</td></tr>';
 return `<details class="cap-color-reference" style="margin-top:10px;border:1px solid var(--bd);border-radius:10px;padding:10px 12px"><summary><b>Справочная таблица: цветовая маркировка индуктивностей</b></summary><p class="th">Цветовая маркировка индуктивностей — практическая справочная система; ГОСТ IEC 60062-2014 нормирует цветовой код резисторов и конденсаторов, отдельного ГОСТ для дросселей нет. Обычно 3 или 4 полосы: две первые — значащие цифры, третья — множитель (результат в мкГн), четвёртая — допуск (золотой ±5 %, серебряный ±10 %, чёрный ±20 %); для 3 полос допуск ±20 % без полосы. В большинстве таблиц для дросселей используют множители ×0,01…×10 000 (серебряный…жёлтый), цвета зелёный…белый — только цифры. У части дросселей широкая серебристая полоса в начале обозначает индуктивность и в код не входит. Сверяйте маркировку с паспортом серии.</p><table class="wiki-table" style="width:100%;border-collapse:collapse;font-size:12px"><thead><tr><th align="left">Цвет</th><th align="left">Цифра</th><th align="left">Множитель</th><th align="left">Допуск</th></tr></thead><tbody>${rows}</tbody></table></details>`;
})();
/* Оценочный режим быстрого расчёта: только формулы и явные инженерные
 * допущения, без обращения к нормативным таблицам IEC/ПУЭ. */
function quickEstimate(v){
 if(!['pvc','xlpe'].includes(v.insul))return [ROW.error('Ошибка ввода','Выберите изоляцию жилы: ПВХ или сшитый полиэтилен','','estimate.error_input')];
 if(!['cu','al'].includes(String(v.mat)))return [ROW.error('Ошибка ввода','Выберите материал жилы: медь или алюминий','','estimate.error_input')];
 const kt=Number(v.kt);
 if(!Number.isFinite(kt)||kt<0.1||kt>2)return [ROW.error('Ошибка ввода','Поправочный коэффициент на температуру среды должен быть числом от 0,1 до 2 (1 — без поправки)','','estimate.error_input')];
 const ph=Number(v.ph)===3?3:Number(v.ph)===0?0:1,P=Number(v.P),U=Number(v.U),cos=ph===0?1:Number(v.cos),L=Number(v.L);
 if(![P,U,cos,L].every(Number.isFinite)||P<0||U<=0||cos<0||cos>1||L<0)return [ROW.error('Ошибка ввода','Мощность и длина ≥ 0; напряжение > 0; 0 ≤ cosφ ≤ 1','','estimate.error_input')];
 const I=P*1000/(ph===3?r3*U*cos:(ph===0?U:U*cos)),Tins=v.insul==='xlpe'?90:70,tempLabel=cableTempLabel(v.insul,Tins),rho=earho(v.mat,Tins),rho20=earho(v.mat,20);
 const jBase=6,matK=v.mat==='al'?0.78:1,insK=v.insul==='xlpe'?1.15:1,j=jBase*matK*insK*kt,breaker=AU.find(a=>a>=I)||null,dropLimit=5;
 let chosen=null,rejected=[];
 for(const s of SQ){
  const iallow=j*s;
  if(iallow+1e-9<I||(breaker&&iallow+1e-9<breaker))continue;
  const du=(ph===3?r3:2)*I*rho*L/s*cos/U*100,du20=(ph===3?r3:2)*I*rho20*L/s*cos/U*100,cand={s,iallow,du,du20};
  if(du>dropLimit){rejected.push(cand);continue}
  chosen=cand;break;
 }
 const rows=[
  ROW.result('Режим расчёта','Оценочный расчёт — нормативные таблицы IEC/ПУЭ не применены','','warn','estimate.mode'),
  ROW.result('Ток',I,'А','','cable.quick.current'),
  ROW.assumption('Принятые допущения по току',`ориентировочная плотность тока ${fm(j,2)} А/мм² = ${fm(jBase,0)} × ${matK===1?'1 (медь)':'0,78 (алюминий)'} × ${insK===1?'1 (ПВХ)':'1,15 (XLPE)'} × ${fm(kt,2)} (kт); способ прокладки не учитывается (принята одиночная линия в воздухе). Это инженерное допущение, а не нормативная таблица.`,'','estimate.current_density',{},'warn')
 ];
 if(!chosen){
  rows.push(ROW.result('Сечение (оценка)','не найдено в стандартном ряду 1,5–95 мм²','мм²','bad','cable.quick.estimate_section'),ROW.assumption('Причина отсутствия сечения',`При принятой плотности тока ${fm(j,2)} А/мм² и пределе падения напряжения ${dropLimit} % ни одно сечение стандартного ряда не подошло.`,'','cable.quick.estimate_selection_reason',{},'bad'),ROW.limitation('Граница оценочного расчёта','Нормативные таблицы допустимого тока и поправочных коэффициентов IEC/ПУЭ не применялись. Результат ориентировочный и не заменяет нормативный расчёт.','','estimate.scope',{limitationText:'оценочный расчёт без нормативных таблиц: для проектной проверки нужен нормативный расчёт'}));
  return rows;
 }
 const agreement=I<=chosen.iallow+1e-9&&(!breaker||breaker<=chosen.iallow+1e-9);
 const reason=`Принято ${fm(chosen.s,2)} мм²: ориентировочный допустимый ток ${fm(chosen.iallow,2)} А (плотность ${fm(j,2)} А/мм²) ${breaker?`≥ автомата ${fm(breaker,2)} А и `:''}≥ тока нагрузки ${fm(I,2)} А; падение напряжения ${fm(chosen.du,2)} % при ${tempLabel} ${chosen.du<=dropLimit?'≤':'>'} ${fm(dropLimit,2)} %`+(rejected.length?`; меньшие сечения отклонены по падению напряжения: ${rejected.map(c=>`${fm(c.s,2)} мм² — ${fm(c.du,2)} %`).join('; ')}`:'')+'.';
 rows.push(
  ROW.result('Сечение (оценка)',chosen.s,'мм²','','cable.quick.estimate_section'),
  ROW.result('Автомат (предварительно)',breaker??'не найден','А','','cable.quick.estimate_breaker'),
  ROW.result('Оценочный допустимый ток сечения',chosen.iallow,'А','','cable.quick.estimate_allowed_current'),
  ROW.result('Проверка Iнагр ≤ Iном ≤ Iдоп (оценка)',`${fm(I,2)} ${breaker?'≤ '+fm(breaker,2)+' ≤ ':'≤ '}${fm(chosen.iallow,2)} А — ${agreement?'выполняется':'НЕ выполняется'}`,'',agreement?'ok':'bad','cable.quick.estimate_load_condition'),
  ROW.result('Падение напряжения при '+tempLabel,chosen.du,'%',chosen.du>dropLimit?'bad':chosen.du>dropLimit*.8?'warn':'ok','cable.quick.voltage_drop'),
  ...(Math.abs(Tins-20)>1e-9?[ROW.result('Падение напряжения при 20 °C',chosen.du20,'%','','cable.quick.voltage_drop_20')]:[]),
  ROW.assumption('Принятый предел падения напряжения','5 % — значение по умолчанию для оценочного расчёта; это не универсальная норма для всех линий — уточните допустимое ΔU по проекту.','','estimate.voltage_drop_limit',{},'warn'),
  ROW.assumption('Модель падения напряжения',`ΔU = ${ph===3?'√3':'2'}·I·ρ(${fm(Tins,0)} °C)·L/S·cosφ / U · 100 %; учтена только активная составляющая сопротивления при ${tempLabel}; реактивное сопротивление не учитывается.`,'','cable.quick.voltage_drop_model',{},'warn'),
  ROW.assumption('Причина выбора сечения (оценка)',reason,'','cable.quick.estimate_selection_reason',{},rejected.length?'warn':'ok'),
  ROW.limitation('Граница оценочного расчёта','Нормативные таблицы допустимого тока и поправочных коэффициентов IEC/ПУЭ не применялись. Проверены только формулы тока, падения напряжения и оценочная плотность тока. Не проверены нормативный Iдоп, нагрев по таблицам, ток КЗ, отключение защиты и селективность. Для проектной проверки используйте нормативный режим.','','estimate.scope',{limitationText:'оценочный расчёт без нормативных таблиц: для проектной проверки нужен нормативный расчёт'})
 );
 return rows;
}
function estimateCableMulti(v){
 const ph=Number(v.ph)===3?3:Number(v.ph)===0?0:1,I=Number(v.I),U=Number(v.U),L=Number(v.L),drop=Number(v.drop),k=Number(v.k),cos=ph===0?1:Number(v.cos);
 const insul=String(v.insul||'pvc'),mat=v.mat==='al'?'al':'cu',install=String(v.install||'air');
 if(!Number.isFinite(I)||!Number.isFinite(U)||!Number.isFinite(L)||!Number.isFinite(drop)||!Number.isFinite(k)||!Number.isFinite(cos)||I<=0||U<=0||L<0||drop<=0||k<=0||(ph!==0&&(cos<=0||cos>1))||!['pvc','xlpe'].includes(insul)||!['air','ground','conduit'].includes(install))return [ROW.error('Ошибка ввода','Проверьте положительные значения тока, напряжения, длины, падения и коэффициента; cos φ в (0;1]; выберите материал, изоляцию и способ прокладки.','','cable.multi.error_input')];
 const Tins=insul==='xlpe'?90:70,tempLabel=cableTempLabel(insul,Tins),rho=earho(mat,Tins),rho20=earho(mat,20),fac=ph===3?r3:2;
 const installFactor=install==='ground'?.85:install==='conduit'?.8:1;
 const jBase=6,matK=mat==='al'?.78:1,insK=insul==='xlpe'?1.15:1,j=jBase*matK*insK*installFactor;
 const dropMax=U*drop/100;let best=null,minHeating=null,minDrop=null;
 for(const S of [1.5,2.5,4,6,10,16,25,35,50,70,95,120,150,185,240,300]){
  const iallow=j*S*k,duPct=fac*I*rho*L/S*cos/U*100,du20Pct=fac*I*rho20*L/S*cos/U*100,cand={S,iallow,duPct,du20Pct};
  if(!minHeating&&iallow+1e-9>=I)minHeating=cand;
  if(!minDrop&&duPct<=drop)minDrop=cand;
  if(!best&&iallow+1e-9>=I&&duPct<=drop)best=cand;
 }
 const out=[ROW.result('Режим расчёта','Оценочный расчёт — нормативные таблицы IEC/ПУЭ не применены','','warn','estimate.mode'),ROW.result('Требуемый ток нагрузки',I,'А','','cable.multi.demand_current'),ROW.result('Допустимое падение напряжения',dropMax,'В','','cable.multi.max_voltage_drop'),ROW.assumption('Принятые допущения по току',`ориентировочная плотность тока ${fm(j,2)} А/мм² = ${fm(jBase,0)} × ${matK===1?'1 (медь)':'0,78 (алюминий)'} × ${insK===1?'1 (ПВХ)':'1,15 (XLPE)'} × ${fm(installFactor,2)} (${install==='air'?'воздух':install==='ground'?'земля':'труба/канал'}); коэффициент k = ${fm(k,2)}. Это инженерное допущение, а не нормативная таблица.`,'','cable.multi.estimate_assumption',{},'warn')];
 if(!best){
  out.push(ROW.result('Минимальное найденное сечение','не найдено в стандартном ряду 1,5–300 мм²','мм²','bad','cable.multi.selected_section'),ROW.limitation('Граница оценочного расчёта','Нормативные таблицы допустимого тока и поправочных коэффициентов IEC/ПУЭ не применялись. Подходящее сечение по формуле плотности тока и падению напряжения не найдено.','','estimate.scope',{limitationText:'оценочный расчёт без нормативных таблиц: сечение не найдено'}));
  return out;
 }
 const reason=`Принято ${fm(best.S,2)} мм²: оценочный допустимый ток ${fm(best.iallow,2)} А ≥ ${fm(I,2)} А; падение напряжения ${fm(best.duPct,2)} % ≤ ${fm(drop,2)} % при ${tempLabel}.`;
 out.push(ROW.result('Минимальное найденное сечение',best.S,'мм²','','cable.multi.selected_section'),ROW.result('Минимальное сечение по оценке тока',minHeating?minHeating.S:'не найдено','мм²','','cable.multi.min_ampacity_section'),ROW.result('Минимальное сечение по падению напряжения',minDrop?minDrop.S:'не найдено','мм²','','cable.multi.min_drop_section'),ROW.result('Оценочный допустимый ток сечения',best.iallow,'А','','cable.multi.corrected_current'),ROW.result('Падение напряжения, В (при '+tempLabel+')',fac*I*rho*L/best.S*cos,'В','','cable.multi.voltage_drop_v'),ROW.result('Падение напряжения при '+tempLabel,best.duPct,'%','','cable.multi.voltage_drop'),...(Math.abs(Tins-20)>1e-9?[ROW.result('Падение напряжения при 20 °C',best.du20Pct,'%','','cable.multi.voltage_drop_20')]:[]),ROW.result('Температура жилы для расчёта',Tins,'°C','','cable.multi.conductor_temp'),ROW.assumption('Причина выбора сечения (оценка)',reason,'','cable.multi.selection_reason',{},'warn'),ROW.limitation('Граница оценочного расчёта','Нормативные таблицы допустимого тока, K и поправочные коэффициенты IEC/ПУЭ не применялись. Проверены только формула плотности тока и падение напряжения. Термическая стойкость при КЗ, отключение защиты и селективность не проверены.','','estimate.scope',{limitationText:'оценочный расчёт без нормативных таблиц: проверка КЗ и защиты не выполнялась'}));
 return out;
}
function estimateCableSc(v){
 const U=Number(v.U),Zs=Number(v.Zs),L=Number(v.L),S=Number(v.S),Sn=Number(v.Sn),temp=Number(v.temp),mat=v.mat==='al'?'al':'cu';
 if(![U,Zs,L,S,Sn,temp].every(Number.isFinite)||U<=0||Zs<0||L<0||S<=0||Sn<=0||temp<-50||temp>250)return [ROW.error('Ошибка ввода','U, сечения должны быть > 0; длина и импеданс источника не могут быть отрицательными.','','cable.sc.error_input')];
 const rho=earho(mat,temp),R=rho*L*(1/S+1/Sn),Z=Math.sqrt((Zs+R)**2),Ik=Number(v.ph)===3?U/(r3*Z):U/Z;
 return [ROW.result('Режим расчёта','Оценочный расчёт — нормативные таблицы IEC/ПУЭ не применены','','warn','estimate.mode'),ROW.result('Сопротивление жил кабельной петли',R,'Ом','','cable.sc.loop_resistance'),ROW.result('Полный импеданс (реактивная часть не задана)',Z,'Ом','','cable.sc.impedance'),ROW.result('Оценочный ток КЗ в конце линии',Ik,'А','','cable.sc.fault_current'),ROW.result('Ток КЗ, кА',Ik/1000,'кА','','cable.sc.fault_current_ka'),ROW.assumption('Принятые допущения','Сопротивление жил рассчитано по ρ(T) и длине; реактивное сопротивление и параметры источника в виде X не заданы. Значение Zs введено пользователем как импеданс источника/петли.','','cable.sc.estimate_assumption',{},'warn'),ROW.limitation('Граница оценочного расчёта','Нормативные таблицы и кривые защиты не применялись. Результат — физическая оценка тока КЗ; проверка времени отключения, чувствительности и селективности требует паспортных данных защиты.','','estimate.scope',{limitationText:'оценочный расчёт без нормативных таблиц: проверка защиты не выполнялась'})];
}
function estimateMcb(v){
 const installedCurve=String(v.installedCurve||'auto');
 if(!['auto','B','C','D','K','Z'].includes(installedCurve))return [ROW.error('Ошибка ввода','Выберите проверяемую кривую установленного аппарата из списка.','','protection.mcb.invalid_installed_curve')];
 if(!['cu','al'].includes(String(v.mat)))return [ROW.error('Ошибка ввода','Выберите материал жилы: медь или алюминий.','','protection.mcb.invalid_material')];
 const rawSens=v.sens,sens=rawSens===1||rawSens==='1'||rawSens===true;
 if(![0,1,'0','1',true,false].includes(rawSens))return [ROW.error('Ошибка ввода','Выберите признак чувствительной электроники: да или нет.','','protection.mcb.invalid_sens')];
 const I=Number(v.I),kp=Number(v.kp),S=Number(v.S);
 const rawIz=v.Iz;let providedIz=null,badIz=false;if(rawIz!==''&&rawIz!=null&&!(typeof rawIz==='number'&&!Number.isFinite(rawIz))){const n=Number(String(rawIz).replace(',','.'));if(!Number.isFinite(n)||n<=0)badIz=true;else providedIz=n;}
 if(badIz||![I,kp,S].every(Number.isFinite)||I<=0||kp<1||S<=0)return [ROW.error('Ошибка ввода','Ток нагрузки и сечение должны быть больше нуля, кратность пускового тока — не меньше 1; Iz — положительное число или пустое поле.','','protection.mcb.estimate_input')];
 const mat=v.mat==='al'?'al':'cu',j=6*(mat==='al'?.78:1),estimateIz=j*S,Iz=providedIz??estimateIz,In=[6,10,16,20,25,32,40,50,63].find(x=>x>=I);
 const reset=[ROW.result('Режим расчёта','Оценочный расчёт — нормативные таблицы IEC/ПУЭ не применены','','warn','estimate.mode')];
 if(!In)return [...reset,ROW.error('Ошибка ввода','Ток нагрузки выше ряда 6–63 А — выберите автомат по каталогу.','','protection.mcb.estimate_rating_range')];
 const curveDefs=[{id:'B',lo:3,hi:5},{id:'C',lo:5,hi:10},{id:'K',lo:8,hi:14},{id:'D',lo:10,hi:20}],zDef={id:'Z',lo:2,hi:3};
 const evalCurve=c=>{const loA=c.lo*In,hiA=c.hi*In,need=1.2*kp*I,status=need<=loA+1e-9?'ok':kp*I>hiA+1e-9?'bad':'warn';return {...c,loA,hiA,need,status}};
 const all=[...curveDefs,zDef].map(evalCurve),fixed=installedCurve!=='auto'?all.find(c=>c.id===installedCurve):null;
 let chosen=null;if(fixed)chosen=fixed;else if(sens)chosen=all.find(c=>c.id==='Z');else chosen=all.find(c=>c.status==='ok')||all.find(c=>c.status==='warn')||null;
 const startStatus=chosen?chosen.status:'bad',Istart=kp*I,startText=!chosen?`Пусковой ток ${fm(Istart,2)} А выше верхних границ всех типовых кривых; нужен пускатель/УПП или отдельная защита двигателя.`:chosen.status==='ok'?`Пусковой ток ${fm(Istart,2)} А; с запасом 1,2·Iпуск = ${fm(chosen.need,2)} А ≤ нижней границы ${chosen.id} ${fm(chosen.loA,2)} А — ложное срабатывание при пуске не ожидается.`:chosen.status==='warn'?`Пусковой ток ${fm(Istart,2)} А; 1,2·Iпуск = ${fm(chosen.need,2)} А выше нижней границы ${chosen.id} ${fm(chosen.loA,2)} А, но ≤ верхней ${fm(chosen.hiA,2)} А — требуется проверка по времятоковой характеристике.`:`Пусковой ток ${fm(Istart,2)} А выше верхней границы ${chosen.id} ${fm(chosen.hiA,2)} А — кривая несовместима с пуском.`;
 const cableOk=In<=Iz,curveValue=chosen?(chosen.id==='Z'&&chosen.status==='bad'?'Z — несовместима с пусковым током':chosen.id):'не найдена';
 return [...reset,ROW.result('Номинал автомата',In,'А',In>Iz?'bad':'ok','estimate.mcb.rating'),ROW.result('Оценочный допустимый ток кабеля',Iz,'А','','estimate.mcb.ampacity'),ROW.result('Кривая',curveValue,'',chosen&&chosen.status==='ok'?'ok':chosen?'warn':'bad','estimate.mcb.curve'),ROW.result('Пусковой ток',Istart,'А','','estimate.mcb.start_current'),ROW.result('Проверка пуска',startText,'',startStatus,'estimate.mcb.start_check'),ROW.result('Защита кабеля',cableOk?'Iнагр ≤ Iном ≤ Iоц выполняется':'не выполняется: номинал выше оценочного допустимого тока кабеля','',cableOk?'ok':'bad','estimate.mcb.cable_check'),ROW.assumption('Принятые допущения',`Выбор кривой: ${fixed?'задана пользователем '+installedCurve:sens?'Z по признаку чувствительной электроники':chosen?chosen.id:'не подобрана'}; номинал — ближайший из ряда 6–63 А; допустимый ток кабеля ${providedIz?'введён пользователем':'оценён по плотности '+fm(j,2)+' А/мм² (плотность — инженерное допущение)'}. Коэффициент перегрузки, время отключения по паспортной кривой, селективность и Icu не проверялись.`,'','estimate.mcb.assumption',{},'warn'),ROW.limitation('Граница оценочного расчёта','Нормативные таблицы, стандарты аппаратов и времятоковые характеристики IEC/ПУЭ не применялись. Проверены только оценочный номинал, типовая кривая по пусковому току и условие Iном ≤ Iоц. Для проектной проверки нужен нормативный расчёт и паспортные данные аппарата.','','estimate.scope',{limitationText:'оценочный расчёт без нормативных таблиц: проверка перегрузки, кривой и селективности не выполнялась'})];
}
function estimateLoop(v){
 const loopType=String(v.loopType||'L-PE');
 if(!['L-PE','L-N','L-PEN'].includes(loopType))return [ROW.error('Ошибка ввода','Выберите тип петли: L–PE, L–N или L–PEN','','protection.loop.type')];
 const U=Number(v.U),Z=Number(v.Z),In=Number(v.In),n=Number(v.n),kz=Number(v.kz);
 if(![U,Z,In,n,kz].every(Number.isFinite)||U<=0||Z<=0||In<=0||n<=0||kz<1||kz>5)return [ROW.error('Ошибка ввода','U, Z, Iн и множитель кривой должны быть положительными; коэффициент запаса 1…5.','','protection.loop.estimate_input')];
 const I=U/Z,th=kz*n*In,ok=I>=th,maxZ=U/th;
 return [ROW.result('Режим расчёта','Оценочный расчёт — нормативные таблицы IEC/ПУЭ не применены','','warn','estimate.mode'),ROW.result('Ток КЗ в рассматриваемой точке (по введённому Z)',I,'А','','estimate.loop.fault_current'),ROW.result('Порог мгновенного расцепления с запасом',th,'А','','estimate.loop.threshold'),ROW.result('Условие Iкз ≥ порога',ok?'выполняется':'не выполняется','',ok?'ok':'bad','estimate.loop.condition'),ROW.result('Максимально допустимое сопротивление петли',maxZ,'Ом','','estimate.loop.max_z'),ROW.result('Тип проверяемой петли',loopType,'','','estimate.loop.type_value'),ROW.result('Множитель кривой',n,'× Iном','','estimate.loop.curve_multiplier'),ROW.assumption('Принятые допущения',`Iкз = U/Z = ${fm(U,2)}/${fm(Z,3)} = ${fm(I,2)} А; порог Iпор = kz·n·Iном = ${fm(kz,2)}·${fm(n,2)}·${fm(In,2)} = ${fm(th,2)} А. Использована типовая верхняя граница кривой; точное время отключения по паспортной характеристике не проверялось.`,'','estimate.loop.assumption',{},'warn'),ROW.limitation('Граница оценочного расчёта','Нормативные таблицы и кривые защиты IEC/ПУЭ не применялись. Проверено только условие мгновенного отключения по введённому Z и типовой границе кривой. Время отключения, селективность, Icu и фактическое I²t требуют паспортных данных защиты.','','estimate.scope',{limitationText:'оценочный расчёт без нормативных таблиц: время отключения, селективность и Icu не проверялись'})];
}
function estimateConduitfill(v){
 const n1=Number(v.n1),d1=Number(v.d1),n2=Number(v.n2),d2=Number(v.d2),n3=Number(v.n3),d3=Number(v.d3),D=Number(v.D),limit=Number(v.limit);
 if(![n1,d1,n2,d2,n3,d3,D,limit].every(Number.isFinite)||[n1,n2,n3,d1,d2,d3].some(x=>x<0)||D<=0||!(limit>0&&limit<=100))return [ROW.error('Ошибка ввода','Количество и диаметры неотрицательны; внутренний диаметр > 0; предел заполнения 0–100 %.','','conduit.error_input')];
 const area=[n1,n2,n3].reduce((sum,n,i)=>sum+n*Math.PI*[d1,d2,d3][i]**2/4,0),pipe=Math.PI*D*D/4,pct=area/pipe*100,ok=pct<=limit;
 return [ROW.result('Режим расчёта','Оценочный расчёт — нормативные таблицы IEC/ПУЭ не применены','','warn','estimate.mode'),ROW.result('Суммарная площадь кабелей',area,'мм²','','conduit.total_area'),ROW.result('Площадь внутреннего сечения канала',pipe,'мм²','','conduit.pipe_area'),ROW.result('Заполнение',pct,'%',ok?'ok':'bad','conduit.fill_pct'),ROW.result('Предельная площадь кабелей',pipe*limit/100,'мм²','','conduit.limit_area'),ROW.result('Проверка','Заполнение '+(ok?'не превышает':'превышает')+' заданный предел '+fm(limit,1)+' %','',ok?'ok':'bad','conduit.check'),ROW.assumption('Принятое допущение','Предел заполнения '+fm(limit,1)+' % задан пользователем (или значением по умолчанию) и не является нормативным пределом выбранного профиля.','','estimate.conduit.limit_assumption',{},'warn'),ROW.limitation('Граница оценочного расчёта','Нормативные таблицы и правила IEC/ПУЭ не применялись; проверяется только геометрическое заполнение по введённому пределу. Для проектной проверки используйте нормативный профиль.','','estimate.scope',{limitationText:'оценочный расчёт без нормативных таблиц: нормативный предел заполнения не применялся'})];
}
const T=[
{id:'quick',estimate:true,estimateFields:['P','U','ph','cos','L','mat','insul','kt'],s:'sil',n:'Быстрый расчёт: кВт → ток → сечение → автомат',y:'сечение кабеля автомат ток мощность ватты амперы',
 f:[['P','Мощность',7.5,'кВт'],['U','Напряжение',380,'В'],['ph','Род тока и сеть',3,'',[[3,'Переменный, 3 фазы'],[1,'Переменный, 1 фаза'],[0,'Постоянный ток']]],['cos','cosφ (для постоянного тока не используется)',1,''],['L','Длина линии',30,'м'],['mat','Материал','cu','',[['cu','Медь'],['al','Алюминий']]],['insul','Изоляция жилы (рабочая температура)','pvc','',[['pvc','ПВХ (70 °C IEC / 65 °C ПУЭ)'],['xlpe','Сшитый полиэтилен, 90 °C']]],['kt','Поправочный коэффициент на температуру среды (1 — без поправки)',1,'']],
 fn(v){
  if(v.calcMode==='estimate')return quickEstimate(v);
  if(!['pvc','xlpe'].includes(v.insul))return [ROW.error('Ошибка ввода','Выберите изоляцию жилы: ПВХ или сшитый полиэтилен','','cable.quick.error_input')];
  if(!['cu','al'].includes(String(v.mat)))return [ROW.error('Ошибка ввода','Выберите материал жилы: медь или алюминий','','cable.quick.error_input')];
  const kt=Number(v.kt);
  if(!Number.isFinite(kt)||kt<0.1||kt>2)return [ROW.error('Ошибка ввода','Поправочный коэффициент на температуру среды должен быть числом от 0,1 до 2 (1 — без поправки)','','cable.quick.error_input')];
  const normCtx=typeof window!=='undefined'&&window.EANormative?window.EANormative:null,profile=normCtx&&normCtx.state?normCtx.state.profile:'';
  const ph=Number(v.ph)===3?3:Number(v.ph)===0?0:1,cs=ph===0?1:v.cos,I=v.P*1000/(ph===3?r3*v.U*cs:v.U*cs);
  const loaded=ph===3?3:2,ins=String(v.insul).toUpperCase(),insLabel=v.insul==='xlpe'?'XLPE / СПЭ':'ПВХ';
  const ampContext={material:v.mat,ph:ph===3?3:1,install:'air',objectType:'cable',insulation:ins,coreCount:loaded,loadedConductors:loaded,cableType:'multi-core',cableRatedVoltage:'750',installMethod:profile==='pue'?(ph===3?'pue-air-three-core':'pue-air-two-core'):undefined};
  const ampInfo=normCtx&&typeof normCtx.resolveAmpacityContext==='function'?normCtx.resolveAmpacityContext(ampContext):null;
  const legacy=v.mat=='al'?AL:CU,custom=ampInfo?ampInfo.ampacityMap:(normCtx?normCtx.ampacityTable(v.mat,{ph:ph===3?3:1,install:'air',insulation:ins,loadedConductors:loaded,coreCount:loaded,cableType:'multi-core'}):null),tb=custom||legacy;
  const Tins=cableConductorTemp(v.insul,cableProfile()),tempLabel=cableTempLabel(v.insul,Tins),rho=earho(v.mat,Tins),rho20=earho(v.mat,20);
  const normDrop=normCtx&&typeof normCtx.maxVoltageDrop==='function'?normCtx.maxVoltageDrop():null,dropLimit=normDrop||5;
  const profileLabel=normCtx&&normCtx.profile&&(normCtx.profile.short||normCtx.profile.label)?String(normCtx.profile.short||normCtx.profile.label):(profile||'—');
  const dropLimitBasis=normDrop!==null?`пользовательский предел выбранного профиля «${profileLabel}»`:'значение по умолчанию для быстрого расчёта; это не универсальная норма для всех линий — уточните допустимое ΔU по проекту и условиям линии';
  const r=[ROW.result('Ток',I,'А','','cable.quick.current')];
  let chosen=null,minThermal=null,rejected=[],ampacityRejected=[];
  for(const s of SQ){
    const baseD=tb[s],d=baseD*kt,a=AU.find(x=>x>=I);
    if(!baseD)continue;
    if(d<I||!a||a>d){ampacityRejected.push({s,baseD,d,a});continue;}
    const du=(ph===3?r3:2)*I*rho*v.L/s*cs/v.U*100,du20=(ph===3?r3:2)*I*rho20*v.L/s*cs/v.U*100,candidate={s,a,d,du,du20};
    if(!minThermal)minThermal=candidate;
    if(du>dropLimit){rejected.push(candidate);continue}
    chosen=candidate;break;
  }
  const ktIsManual=Math.abs(kt-1)>1e-9;
  const ktText=ktIsManual?`группировка не применялась; поправка на температуру среды задана вручную: kт = ${fm(kt,3)} (Iдоп = табличный × kт; на ΔU не влияет)`:'группировка и поправки на температуру среды не применялись';
  const conditionsText=`Предварительная оценка для одиночной линии в воздухе: принят многожильный кабель, ${loaded===3?'3 нагруженных жилы':'2 нагруженные жилы'}, изоляция ${insLabel}; способ прокладки — открыто/в воздухе, ${ktText}. Для ПУЭ графа выбрана по числу фаз: 3 фазы → трёхжильный кабель, 1 фаза/DC → двухжильный; отдельные провода и шнуры не рассматривались.`;
  const scopeText=ktIsManual?`Быстрый расчёт — предварительная оценка, а не проверка существующей линии. Не учтены способ прокладки (труба/лоток/земля), число цепей и группировка, отдельные провода/шнуры, реактивное сопротивление, ток КЗ, время отключения и селективность. Поправка на температуру среды учтена вручную и только для длительно допустимого тока; на расчёт ΔU она не влияет. Для проверки существующей линии используйте комплексный подбор кабеля и согласование кабеля с защитой.`:`Быстрый расчёт — предварительная оценка, а не проверка существующей линии. Не учтены способ прокладки (труба/лоток/земля), число цепей и группировка, температура среды, отдельные провода/шнуры, реактивное сопротивление, ток КЗ, время отключения и селективность. Для проверки существующей линии используйте комплексный подбор кабеля и согласование кабеля с защитой.`;
  const ktReason=ktIsManual?`; учтён ручной коэффициент на температуру среды kт = ${fm(kt,3)}: Iдоп = табличный × kт, ΔU рассчитано без этой поправки`:'';
  const modelText=`ΔU = ${ph===3?'√3':'2'}·I·ρ(${fm(Tins,0)} °C)·L/S·cosφ / U · 100 %; учтена только активная составляющая сопротивления при ${tempLabel}; реактивное сопротивление не учитывается.`;
  if(chosen){
    const ampacityRejectedText=ampacityRejected.slice(-3).map(c=>{
      const baseText=ktIsManual?`${fm(c.baseD,2)} × ${fm(kt,2)} = ${fm(c.d,2)}`:`${fm(c.d,2)}`;
      const fails=[];
      if(c.d+1e-9<I)fails.push(`Iдоп = ${baseText} А < Iнагр = ${fm(I,2)} А`);
      if(!c.a)fails.push('нет подходящего автомата');
      else if(c.a>c.d+1e-9)fails.push(`Iдоп = ${baseText} А < Iном = ${fm(c.a,2)} А (автомат)`);
      return `${fm(c.s,2)} мм²: ${fails.join(', ')}`;
    }).join('; ');
    const reasonSuffix=`${ampacityRejectedText?`; меньшие сечения не прошли по току/автомату: ${ampacityRejectedText}`:''}${ktReason}`;
    const reason=rejected.length
      ?`По длительно допустимому току и току автомата минимально проходит ${fm(minThermal.s,2)} мм² (Iдоп = ${fm(minThermal.d,2)} А ≥ ${fm(minThermal.a,2)} А, ${marginText(minThermal.d,minThermal.a,'min')} — ближайший автомат ≥ ${fm(I,2)} А); проверка охватывает только условие Iном ≤ Iдоп. Меньшие сечения отклонены по падению напряжения при ${tempLabel}: ${rejected.map(c=>`${fm(c.s,2)} мм² — ${fm(c.du,2)} % > ${fm(dropLimit,2)} %`).join('; ')}. Принято ${fm(chosen.s,2)} мм²: ${fm(chosen.du,2)} % ≤ ${fm(dropLimit,2)} % (принятый предел; ${marginText(chosen.du,dropLimit,'max')}; Iдоп = ${fm(chosen.d,2)} А ≥ ${fm(chosen.a,2)} А)`
      :`Принято ${fm(chosen.s,2)} мм²: определяющий критерий — длительно допустимый ток и защита автоматом ${fm(chosen.a,2)} А (Iдоп = ${fm(chosen.d,2)} А ≥ ${fm(chosen.a,2)} А, ${marginText(chosen.d,chosen.a,'min')}); падение напряжения ${fm(chosen.du,2)} % при ${tempLabel} ≤ ${fm(dropLimit,2)} % (принятый предел; ${marginText(chosen.du,dropLimit,'max')})`;
    const agreementOk=I<=chosen.a+1e-9&&chosen.a<=chosen.d+1e-9;
    return [...r,
      ROW.result('Сечение',chosen.s,'мм²','','cable.quick.section'),
      ROW.result('Автомат',chosen.a,'А','','cable.quick.breaker'),
      ROW.result('Минимальное сечение по длительно допустимому току и току автомата',minThermal?minThermal.s:'не найдено','мм²','','cable.quick.min_ampacity_section'),
      ROW.result('Согласование Iнагр ≤ Iном ≤ Iдоп',`${fm(I,2)} ≤ ${fm(chosen.a,2)} ≤ ${fm(chosen.d,2)} А — ${agreementOk?'выполняется':'НЕ выполняется'}`, '',agreementOk?'ok':'bad','cable.quick.load_condition'),
      ROW.result('Падение напряжения при '+tempLabel,chosen.du,'%',chosen.du>dropLimit?'bad':chosen.du>dropLimit*.8?'warn':'ok','cable.quick.voltage_drop'),
      ...(Math.abs(Tins-20)>1e-9?[ROW.result('Падение напряжения при 20 °C',chosen.du20,'%','','cable.quick.voltage_drop_20')]:[]),
      ROW.note('Принятый предел падения напряжения',`${fm(dropLimit,2)} % — ${dropLimitBasis}`,'','cable.quick.voltage_drop_limit',{},''),
      ROW.note('Модель падения напряжения',modelText,'','cable.quick.voltage_drop_model',{},''),
      ROW.note('Причина выбора сечения',reason+reasonSuffix,'','cable.quick.selection_reason',{},rejected.length?'warn':'ok'),
      ROW.source('Источник допустимого тока',(ampInfo?ampInfo.sourceLabel:(typeof window!=='undefined'&&window.EANormative&&window.EANormative.ampacitySourceLabel?window.EANormative.ampacitySourceLabel(ampContext):'Используется ориентировочная оценка')),'','cable.source.ampacity_table',{},(ampInfo?ampInfo.origin:(typeof window!=='undefined'&&window.EANormative&&window.EANormative.ampacityOrigin?window.EANormative.ampacityOrigin(v.mat,ampContext):'estimate'))==='estimate'||(ampInfo&&ampInfo.origin==='unsupported')?'warn':'ok'),
      ROW.note('Принятые условия допустимого тока',conditionsText,'','cable.quick.ampacity_conditions',{},''),
      ...(ktIsManual?[kt>1?ROW.limitation('Поправка на температуру среды',`kт = ${fm(kt,3)} — задана пользователем и больше 1: увеличивает табличный Iдоп. Проверьте основание коэффициента по применимой таблице/проекту; на расчёт ΔU поправка не влияет.`,'','cable.quick.temperature_correction',{limitationText:'коэффициент на температуру больше 1 увеличивает табличный допустимый ток — проверьте основание по таблице/проекту'}):ROW.note('Поправка на температуру среды',`kт = ${fm(kt,3)} — задана пользователем; Iдоп = Iдоп таблицы × kт. Источник коэффициента проверьте по применимой таблице/проекту; на расчёт ΔU поправка не влияет.`,'','cable.quick.temperature_correction',{},'')]:[]),
      ROW.note('Границы быстрого расчёта',scopeText,'','cable.quick.scope',{},'')
    ];
  }
  return [...r,ROW.result('Сечение','нет в таблице, подберите вручную','','bad','cable.quick.section'),ROW.note('Причина','Для доступной таблицы не найдено сечение, одновременно проходящее по длительно допустимому току, току автомата и падению напряжения','','cable.quick.selection_reason',{},'bad')];
},
 th:'I = P/(√3·U·cosφ) для 3 фаз, I = P/(U·cosφ) для 1 фазы. Быстрый расчёт — предварительная оценка для одиночной линии в воздухе: для 3 фаз принимается трёхжильный кабель с 3 нагруженными жилами, для 1 фазы/DC — двухжильный с 2 нагруженными жилами, без группировки. Ручной поправочный коэффициент на температуру среды kт (по умолчанию 1) умножает только табличный длительно допустимый ток: Iдоп = Iдоп.табл × kт; на расчёт ΔU он не влияет. Потеря напряжения считается по активному сопротивлению при рабочей температуре жилы по типу изоляции (ПВХ 70 °C, сшитый полиэтилен 90 °C); реактивное сопротивление не учитывается. Для проверки существующей линии с фактическим способом прокладки, группировкой и током КЗ используйте комплексный подбор кабеля. При профиле ПУЭ применяются таблицы {{pue.cableCu.number}}/{{pue.cableAl.number}} (5 токовых граф: 1/2/3 жилы, воздух/земля) для указанных в них конструкций кабелей; для остальных профилей без проверенной таблицы расчёт остаётся ориентировочным. Предел падения напряжения — пользовательский критерий, если задан; иначе используется 5 % как значение по умолчанию для предварительной оценки, а не универсальная норма.',
 t:[[{},0,11.4,.02],[{P:5,U:220,ph:1},0,22.73,.02]]},
{id:'motor',s:'mot',n:'Двигатель по шильдику',y:'мотор асинхронный ток момент скольжение обороты',
 f:[['P','Мощность на валу',15,'кВт'],['U','Напряжение',400,'В'],['cos','cosφ',.88,''],['eta','КПД',.91,''],['n','Обороты',1470,'об/мин'],['f','Частота сети',50,'Гц']],
 fn(v){if(v.P<=0||v.U<=0||v.cos<=0||v.cos>1||v.eta<=0||v.eta>1||v.n<=0||v.f<=0)return[['Ошибка','Мощность, напряжение, обороты и частота должны быть больше нуля; cosφ и КПД должны находиться в диапазоне (0; 1]','','bad']];const p=Math.max(1,Math.round(60*v.f/v.n)),n0=60*v.f/p,slip=(n0-v.n)/n0*100;return[['Номинальный ток',v.P*1000/(r3*v.U*v.cos*v.eta),'А'],['Мощность из сети',v.P/v.eta,'кВт'],['Полная мощность',v.P/v.eta/v.cos,'кВА'],['Момент на валу',9550*v.P/v.n,'Н·м'],['Пар полюсов',p,''],['Синхронная скорость',n0,'об/мин'],['Скольжение',slip,'%',slip>0&&slip<10?'ok':'warn'],...(slip<=0?[['Проверка скорости','Скорость не ниже синхронной: проверьте шильдик, частоту, число полюсов или режим генерации','','warn']]:[])]},
 th:'Iном = P/(√3·U·cosφ·η); M = 9550·P/n; n0 = 60·f/p; s = (n0 − n)/n0.',t:[[{},0,27.04,.05],[{},3,97.4,.1],[{},6,2,.01],[{P:0},0,'Мощность, напряжение, обороты и частота должны быть больше нуля; cosφ и КПД должны находиться в диапазоне (0; 1]'],[{eta:1.2},0,'Мощность, напряжение, обороты и частота должны быть больше нуля; cosφ и КПД должны находиться в диапазоне (0; 1]']]},
{id:'start',s:'mot',n:'Способы пуска двигателя',y:'звезда треугольник упп плавный пуск автотрансформатор реактор',
 f:[['In','Номинальный ток',27,'А'],['kp','Кратность пускового тока',7,''],['M','Номинальный момент',97.4,'Н·м'],['kM','Кратность пускового момента',2,''],['ka','Отвод автотрансформатора',.65,''],['kr','Коэффициент реактора',.7,''],['ku','Ограничение тока УПП',3,'']],
 fn(v){const I=v.kp*v.In,M=v.kM*v.M,u=v.ku*v.In;return[['Прямой: ток',I,'А'],['Прямой: момент',M,'Н·м'],['Звезда-треугольник: ток',I/3,'А'],['Звезда-треугольник: момент',M/3,'Н·м'],['Автотрансформатор: ток',v.ka**2*I,'А'],['Автотрансформатор: момент',v.ka**2*M,'Н·м'],['Реактор: ток',v.kr*I,'А'],['Реактор: момент',v.kr**2*M,'Н·м'],['УПП: ток',u,'А'],['УПП: момент',M*(u/I)**2,'Н·м',u/I<.4?'warn':'ok']]},
 th:'Y→Δ: ток и момент в 3 раза ниже. Автотрансформатор: k²·Iп, k²·Mп. Реактор: k·Iп, k²·Mп. УПП: момент ∝ U², то есть M·(Iогр/Iп)². Предупреждение, если момент мал для трогания.',t:[[{},2,63,.01],[{},3,64.9,.1],[{},4,79.85,.1],[{},9,35.8,.1]]},
{id:'trafo',s:'trafo',n:'Трансформатор: токи и ток КЗ',y:'квa кв коэффициент трансформации 10/0,4',
 f:[['S','Мощность',630,'кВА'],['U1','Напряжение ВН',10,'кВ'],['U2','Напряжение НН',.4,'кВ'],['uk','Напряжение КЗ uк',5.5,'%']],
 fn(v){if(v.S<=0||v.U1<=0||v.U2<=0||v.uk<=0||v.uk>100)return[['Ошибка','Мощность и напряжения должны быть больше нуля; 0 < uₖ ≤ 100 %','','bad']];const I2=v.S/(r3*v.U2);return[['Ток ВН',v.S/(r3*v.U1),'А'],['Ток НН',I2,'А'],['Коэффициент трансформации',v.U1/v.U2,''],['Ток КЗ на шинах НН',I2/(v.uk/100)/1000,'кА']]},
 th:'I = S/(√3·U); n = U1/U2; Iкз = Iном/(uк/100) при сети бесконечной мощности.',t:[[{},1,909.3,.1],[{},3,16.53,.02],[{U2:0},0,'Мощность и напряжения должны быть больше нуля; 0 < uₖ ≤ 100 %'],[{uk:0},0,'Мощность и напряжения должны быть больше нуля; 0 < uₖ ≤ 100 %']]},
{id:'short',s:'dg',n:'Замыкание жил (измерение с двух концов)',y:'кз короткое замыкание кабель поиск повреждения мост',
 f:[['r','Сопротивление жилы',12.1,'Ом/км'],['L','Длина линии',500,'м'],['RA','R с конца A',5.34,'Ом'],['RB','R с конца B',7.76,'Ом']],
 fn(v){const r=v.r/1000,x=(v.RA-v.RB+2*r*v.L)/(4*r),Rp=(v.RA+v.RB-2*r*v.L)/2;return[['От конца A',x,'м'],['От конца B',v.L-x,'м'],['Переходное сопротивление',Rp,'Ом',Rp<0?'bad':'ok'],['Контроль RA+RB ≥ 2rL',Rp<0?'не выполняется: проверьте длину, сечение, температуру':'выполняется','',Rp<0?'bad':'ok']]},
 th:'x = (R_A − R_B + 2rL)/(4r); Rп = (R_A + R_B − 2rL)/2. Результат не зависит от переходного сопротивления. Для температуры, отличной от 20 °C, пересчитайте r.',t:[[{},0,200,.01],[{},2,.5,.001]]},
{id:'open',s:'dg',n:'Обрыв кабеля по ёмкости',y:'обрыв ёмкость нф расстояние до обрыва',
 f:[['CA','Ёмкость с конца A',84,'нФ'],['CB','Ёмкость с конца B',36,'нФ'],['L','Длина линии',1000,'м'],['c','Погонная ёмкость',.12,'нФ/м']],
 fn(v){return[['От A (по двум концам)',v.L*v.CA/(v.CA+v.CB),'м'],['Сумма ёмкостей A+B',v.CA+v.CB,'нФ'],['От A (по погонной ёмкости)',v.CA/v.c,'м']]},
 th:'x = L·C_A/(C_A + C_B) не требует погонной ёмкости; x = C/c. Сумма A+B должна совпадать с полной ёмкостью жилы.',t:[[{},0,700,.01],[{},2,700,.01]]},
{id:'mm',s:'met',n:'Погрешность мультиметра',y:'точность поверка паспорт прибор',
 f:[['x','Показание',4.5,'ед.'],['p','Погрешность, % от показания',.5,'%'],['N','Единиц младшего разряда',3,''],['res','Цена младшего разряда',.001,'ед.'],['trms','Тип прибора',1,'',[[1,'True RMS'],[0,'без True RMS (среднее значение)']]],['form','Форма сигнала',0,'',[[0,'постоянный ток или синусоида'],[1,'искажённая (ЧРП, БП, ШИМ)']]]],
 fn(v){const d=v.x*v.p/100+v.N*v.res,bad=v.trms==0&&v.form==1;return[['Погрешность Δ',d,'ед.'],['Нижняя граница',v.x-d,'ед.'],['Верхняя граница',v.x+d,'ед.'],['Относительная',d/v.x*100,'%'],['Форма сигнала',bad?'прибор без True RMS на искажённом сигнале даёт ошибку десятки процентов, паспортная погрешность не действует':'паспортная погрешность применима','',bad?'bad':'ok'],...(typeof EACalculationMethod!=='undefined'?EACalculationMethod.methodRows(MM_METHOD):[]),...(typeof EACalculationMethod!=='undefined'?EACalculationMethod.conclusion(bad?'fail':'ok',bad?'паспортная погрешность не действует для искажённого сигнала без True RMS':'паспортная погрешность применима к выбранной форме сигнала'):[])]},
 th:'Δ = показание·p/100 + N·(цена младшего разряда). Не учтены температура, входное сопротивление и несинусоидальность.',t:[[{},0,.0255,1e-6],[{},3,.567,.01]]},

{id:'coil',s:'el',n:'Индуктивность катушки (Уилер / Лундин)',y:'индуктивность катушка дроссель мкгн витки добротность q длина провода лундин уилер',
 f:[['model','Модель расчёта','wheeler','',[['wheeler','Уилер: однослойная катушка без сердечника'],['lundin','Лундин: уточнение для коротких катушек']]],['D','Диаметр',2,'см'],['l','Длина намотки',3,'см'],['N','Число витков',30,''],['f','Частота для расчёта добротности',1.85,'МГц']],
 fn(v){
  const D=+v.D,l=+v.l,N=+v.N,f=+v.f;
  if(!Number.isFinite(D)||!Number.isFinite(l)||!Number.isFinite(N)||!(D>0)||!(l>0)||!(N>0))return[['Ошибка ввода','Диаметр, длина намотки и число витков должны быть больше нуля','','bad']];
  const model=String(v.model||'wheeler');
  let Luh;
  if(model==='lundin'){
   const a=D/200,b=l/100,u0=0.4*Math.PI*1e-6,x=2*a/b;
   const f1=t=>(1+t*(0.383901+0.017108*t))/(1+0.258952*t);
   const f2=t=>t*(0.093842+t*(0.002029-t*0.000801));
   const lh=x<=1?u0*N*N*Math.PI*a*a*(f1(x*x)-(4/(3*Math.PI))*x)/b:u0*N*N*a*((Math.log(4*x)-0.5)*f1(1/(x*x))+f2(1/(x*x)));
   Luh=lh*1e6;
  }else{
   Luh=D*D*N*N/(45.72*D+101.6*l);
  }
  const Lh=Luh*1e-6,Q=Number.isFinite(f)&&f>0?Math.sqrt(f*1e6)/(0.069/(D/200)+0.054/(l/100)):NaN;
  const wireM=Math.PI*(D/100)*N;
  return[['Индуктивность',Luh,'мкГн'],['Индуктивность',Luh*1000,'нГн'],['Индуктивность',Lh*1000,'мГн'],['Индуктивность',Lh,'Гн'],['Добротность Q на частоте f',Number.isFinite(Q)?Q:'частота не задана','',Number.isFinite(Q)?'ok':'warn'],['Длина провода',wireM,'м'],['Длина провода',wireM*100,'см'],['Модель расчёта',model==='lundin'?'Лундин':'Уилер','']];
 },
 th:'Уилер: L[мкГн] = D²·N²/(45,72·D + 101,6·l), D и l в см. Лундин: при x = 2a/b ≤ 1 L = μ₀·N²·π·a²·(f1(x²) − 4x/(3π))/b; при x > 1 L = μ₀·N²·a·[(ln(4x) − 0,5)·f1(1/x²) + f2(1/x²)], где a — радиус, b — длина в метрах. Добротность Q = √f/(0,069/a + 0,054/b), f в Гц. Длина провода = π·D·N. Формулы относятся к однослойной катушке без сердечника; при толстом проводе и большом шаге витков результат ориентировочный.',
 t:[[{},0,9.0854,.01],[{model:'lundin'},0,9.12,.05],[{D:7.5,l:7.5,N:27,f:1.85},0,37.113,.01],[{model:'lundin',D:7.5,l:7.5,N:27,f:1.85},0,37.15,.05],[{D:0},0,'Диаметр, длина намотки и число витков должны быть больше нуля']]},
{id:'crc',s:'asu',n:'Modbus: CRC16',y:'crc modbus rtu контрольная сумма кадр',
 f:[['hex','Байты (HEX)','01 03 00 00 00 02','','t']],
 fn(v){const b=(v.hex.match(/[0-9a-f]{2}/gi)||[]).map(x=>parseInt(x,16)),c=crc16(b),s=hx(c&255)+' '+hx(c>>8);return[['CRC16 (младший байт первым)',s,''],['Кадр целиком',b.map(hx).join(' ')+' '+s,'']]},
 th:'Полином 0xA001, начальное значение 0xFFFF; в кадре сначала идёт младший байт CRC.',t:[[{},0,'C4 0B']]},
{id:'heater',s:'sil',n:'ТЭН: сопротивление и пересчёт напряжения',y:'тэн нагреватель 220 380 звезда треугольник мощность',
 f:[['P','Мощность',2000,'Вт'],['U','Номинальное напряжение',230,'В'],['U2','Фактическое напряжение',400,'В']],
 fn(v){const q=v.U2/v.U;return[['Сопротивление',v.U*v.U/v.P,'Ом'],['Номинальный ток',v.P/v.U,'А'],['Мощность при фактическом U',v.P*q*q,'Вт',q>1.1?'bad':q<.9?'warn':'ok'],['Оценка',q>1.1?'перегрев: ТЭН сгорит':q<.9?'мощность заметно ниже':'допустимо','',q>1.1?'bad':'ok']]},
 th:'R = U²/P; P2 = P·(U2/U)². ТЭН на 230 В, включённый на 400 В, выдаёт втрое большую мощность.',t:[[{},0,26.45,.01],[{},2,6049,1]]},
{id:'power',s:'sil',n:'Мощность 1ф и 3ф: P, Q, S',y:'активная реактивная полная cos ватты ква мощность 1ф 3ф постоянный ток напряжение ток расширенный',adv:['Ukind','N'],show:{I:{field:'mode',equals:'ui'},P:{field:'mode',equals:'p'},cos:{field:'ph',notEquals:'0'},Ukind:{field:'ph',equals:'3'}},
 f:[['U','Напряжение U',400,'В'],['I','Ток I',20,'А'],['cos','cosφ',.8,''],['ph','Род тока и сеть',3,'',[[3,'Переменный, 3 фазы'],[1,'Переменный, 1 фаза'],[0,'Постоянный ток']]],['mode','Способ расчёта','ui','',[['ui','По напряжению U и току I'],['p','По активной мощности P и cosφ']]],['P','Активная мощность одного потребителя P',10,'кВт'],['Ukind','Напряжение для 3 фаз','line','',[['line','Линейное Uл'],['phase','Фазное Uф']]],['N','Количество одинаковых потребителей',1,'шт']],
 fn(v){const ph=Number(v.ph),mode=String(v.mode||'ui'),N=v.N===undefined||v.N===''?1:Number(v.N),U=Number(v.U),uk=String(v.Ukind||'line');
  if(![0,1,3].includes(ph))return[['Ошибка ввода','Род тока и сеть: 1 фаза, 3 фазы или постоянный ток.','','bad']];
  if(!Number.isFinite(U)||U<=0)return[['Ошибка ввода','Напряжение U должно быть больше нуля.','','bad']];
  if(!Number.isFinite(N)||!Number.isInteger(N)||N<1)return[['Ошибка ввода','Количество одинаковых потребителей N должно быть целым числом не меньше 1.','','bad']];
  if(!['ui','p'].includes(mode))return[['Ошибка ввода','Способ расчёта: по U и I или по P и cosφ.','','bad']];
  const cos=ph===0?1:Number(v.cos);
  if(ph!==0&&(!Number.isFinite(cos)||cos<=0||cos>1))return[['Ошибка ввода','cosφ должен быть числом больше 0 и не больше 1.','','bad']];
  if(ph===3&&!['line','phase'].includes(uk))return[['Ошибка ввода','Напряжение для 3 фаз: линейное Uл или фазное Uф.','','bad']];
  const sin=ph===0?0:Math.sqrt(Math.max(0,1-cos*cos));
  let I=0,S=0,P=0,Q=0;
  if(mode==='ui'){
   I=Number(v.I);
   if(!Number.isFinite(I)||I<0)return[['Ошибка ввода','Ток I должен быть неотрицательным числом.','','bad']];
   if(ph===0)P=U*I/1000;
   else{S=ph===3?(uk==='line'?r3*U*I:3*U*I)/1000:U*I/1000;P=S*cos;Q=S*sin;}
  }else{
   const Pu=Number(v.P);
   if(!Number.isFinite(Pu)||Pu<0)return[['Ошибка ввода','Активная мощность P должна быть неотрицательным числом.','','bad']];
   P=Pu;
   if(ph===0)I=P*1000/U;
   else{S=cos>0?P/cos:NaN;Q=Math.sqrt(Math.max(0,S*S-P*P));I=ph===3?S*1000/(uk==='line'?r3*U:3*U):S*1000/U;}
  }
  if(ph===0){
   const Ptotal=P*N,rows=[[mode==='ui'?'Мощность P = U·I':'Мощность P',Ptotal,'кВт'],[mode==='ui'?'Ток нагрузки I':'Ток по заданной мощности I = P/U',I*N,'А']];if(N!==1)rows.push(['Количество одинаковых потребителей',N,'шт'],['Мощность одного потребителя P',P,'кВт'],['Ток одного потребителя I1',I,'А']);rows.push(['Какой итог брать','Для постоянного тока итог этого расчёта окончательный: P = U·I. Реактивная мощность и cosφ не применяются.','']);rows.push(['Допущения расчёта','Для постоянного тока реактивная мощность Q и cosφ не рассчитываются; КПД и потери не учитываются.','']);return rows;
  }
  const St=S*N,Pt=P*N,Qt=Q*N,It=I*N;
  const rows=[['Полная S',St,'кВА'],['Активная P',Pt,'кВт'],['Реактивная Q',Qt,'квар']];
  if(mode==='p')rows.push(['Ток по заданной мощности I',It,'А']);
  else rows.push(['Ток нагрузки I',It,'А']);
  if(ph===3){
   const ul=uk==='line'?U:U*r3,uf=uk==='line'?U/r3:U;
   rows.push(['Вид напряжения','Линейное Uл'+(uk==='line'?' (задано)':'')],['Линейное напряжение Uл',ul,'В'],['Фазное напряжение Uф',uf,'В']);
   rows.push(['Полная мощность на фазу Sф',St/3,'кВА'],['Активная мощность на фазу Pф',Pt/3,'кВт'],['Реактивная мощность на фазу Qф',Qt/3,'квар']);
  }
  if(N!==1)rows.push(['Количество одинаковых потребителей',N,'шт'],['Мощность одного потребителя S / P / Q',`${fm(S,3)} / ${fm(P,3)} / ${fm(Q,3)} кВА·кВт·квар`,''],['Ток одного потребителя I1',I,'А']);
  rows.push(['Какой итог брать',ph===3?'Для симметричной трёхфазной нагрузки берите P, Q, S этого расчёта. Для несимметричной нагрузки откройте «Распределение нагрузки по фазам и перекос»: суммарные P, Q, S берите из строк «Суммарная … мощность», ток нейтрали — из «Ток в нейтрали (векторная сумма)», основной критерий перекоса — «Оценка перекоса» (δI), «Перекос по крайним фазам» — дополнительная проверка.':'Для однофазной нагрузки итог этого расчёта окончательный: P, Q, S. Для трёхфазной несимметричной нагрузки используйте «Распределение нагрузки по фазам и перекос».','']);
  rows.push(['Допущения расчёта',ph===3?'Формулы для симметричной трёхфазной нагрузки; при перекосе фаз используйте расчёт «Распределение нагрузки по фазам и перекос». КПД и потери не учитываются.':'Формулы для однофазной нагрузки; КПД и потери не учитываются.','']);
  return rows;},
 advice(v){const ph=Number(v.ph),mode=String(v.mode||'ui'),U=Number(v.U),N=v.N===undefined||v.N===''?1:Number(v.N),cos=ph===0?1:Number(v.cos);if(![0,1,3].includes(ph)||ph===0||!Number.isFinite(U)||U<=0||!Number.isFinite(N)||!Number.isInteger(N)||N<1||!Number.isFinite(cos)||cos<=0||cos>1)return'';if(mode!=='ui'&&mode!=='p')return'';if(cos>=0.9)return'';const items=[['Коэффициент мощности',`cosφ = ${fm(cos,3)}`,'Реактивная мощность заметна: проверьте возможность компенсации реактивной мощности и потери в питающей линии.']];return '<div class="norm-advice"><b>Что проверить по результату</b><p>Таблица показывает только выявленные особенности расчёта.</p><table class="norm-link-table"><thead><tr><th>Показатель</th><th>Значение</th><th>Что сделать</th></tr></thead><tbody>'+items.map(r=>`<tr><td><b>${r[0]}</b></td><td>${r[1]}</td><td>${r[2]}</td></tr>`).join('')+'</tbody></table></div>';},
 th:'Однофазная цепь: S = U·I; P = S·cosφ; Q = S·sinφ. Симметричная трёхфазная цепь: S = √3·Uл·I или S = 3·Uф·I; P = S·cosφ; Q = S·sinφ. Постоянный ток: P = U·I. В расширенных полях можно выбрать линейное или фазное напряжение 3 фаз, число одинаковых потребителей N и обратный расчёт по активной мощности P и cosφ: S = P/cosφ, Q = √(S²−P²), I = S/(√3·Uл) или S/(3·Uф) — для 3 фаз. КПД и потери не учитываются; результат ориентировочный.',t:[[{},0,13.86,.01],[{},1,11.09,.01]]},
{id:'comp',s:'sil',n:'Компенсация реактивной мощности',y:'конденсаторная батарея кру cos квар перекомпенсация резонанс гармоники дроссель',f:[['P','Активная мощность',100,'кВт'],['c1','cosφ сейчас',.7,''],['c2','cosφ требуемый',.95,''],['U','Напряжение сети',400,'В'],['f','Частота',50,'Гц'],['conn','Схема батареи','delta','',[['delta','Треугольник'],['star','Звезда']]],['Pmin','Минимальная активная мощность нагрузки для проверки перекомпенсации',80,'кВт'],['Sk','Мощность КЗ сети в точке подключения',10,'МВА']],fn(v){const P=Number(v.P),c1=Number(v.c1),c2=Number(v.c2),U=Number(v.U),f=Number(v.f),conn=String(v.conn||'delta'),Pmin=Number(v.Pmin),Sk=Number(v.Sk);
 if(![P,c1,c2,U,f,Pmin,Sk].every(Number.isFinite)||P<=0||c1<=0||c1>1||c2<=0||c2>1||U<=0||f<=0||!['delta','star'].includes(conn)||Pmin<=0||Sk<=0)return[['Ошибка ввода','P, U, f, Pmin и Sk > 0; cosφ в (0;1]; схема — треугольник или звезда','','bad']];
 const t=c=>Math.tan(Math.acos(c)),qc=P*(t(c1)-t(c2)),Q=Math.max(0,qc),S1=P/c1,S2=P/c2,I=Q*1000/(Math.sqrt(3)*U),C=Q*1000/((conn==='delta'?3:1)*2*Math.PI*f*U*U)*1e6;
 const rows=[['Мощность батареи Qc',Q,'квар',qc>0?'ok':'warn'],['Полная мощность до компенсации S₁',S1,'кВА'],['Полная мощность после компенсации S₂',S2,'кВА'],['Ток батареи',I,'А'],['Ёмкость на фазу',C,'мкФ'],['Схема соединения',conn==='delta'?'треугольник':'звезда','']];
 if(Q>0){
  const Qmin=Pmin*t(c1)-Q,over=Qmin<0;
  rows.push(['Реактивная мощность при минимальной нагрузке Pmin',Qmin,'квар',over?'warn':'ok'],['Проверка перекомпенсации',over?`перекомпенсация: избыток ёмкостной мощности ${fm(-Qmin,1)} квар — возможен подъём напряжения и резонанс`:'перекомпенсации при заданной минимальной нагрузке нет','',over?'warn':'ok']);
  const hres=Math.sqrt(Sk*1000/Q),near=[3,5,7,11,13].find(h=>Math.abs(hres-h)<=0.6);
  rows.push(['Оценка резонансной гармоники hрез = √(Sk/Qc)',hres,''],['Проверка резонанса с сетью',near?`резонанс близок к ${near}-й гармонике — проверьте спектр гармоник и защиту батареи`:(hres<=13?'резонанс может попасть в область 5–13-й гармоник — проверьте спектр сети':'резонансная гармоника выше 13-й — проверьте фактический спектр нагрузок'),'',near?'warn':(hres<=13?'warn':'')],['Рекомендация по гармоникам',near||hres<=13?'Проверьте гармонический состав сети расчётом harmonics_thd; при наличии 5-й/7-й и выше гармоник рассмотрите защитный дроссель или фильтр (типовые решения — 7 %/14 % по проекту и данным изготовителя), не допускайте резонанса с батареей.':'Проверьте гармонический состав сети расчётом harmonics_thd; выбор дросселя/фильтра — по проекту и изготовителю.','','warn']);
 }else rows.push(['Компенсация не требуется','текущий cosφ не ниже требуемого; батарея не нужна','','ok']);
 rows.push(['Оговорка','Расчёт Qc = P·(tgφ1 − tgφ2) и ёмкости по напряжению и частоте сети. Оценка hрез = √(Sk/Qc) упрощённая (без учёта трансформатора, кабелей и других источников реактивности); перекомпенсация и резонанс требуют проверки по фактическому спектру гармоник и проекту. Для трёхфазной сети I = Qc/(√3·U), Cф = Qc/(3·2πf·U²) при треугольнике и в 3 раза больше при звезде.','','warn']);
 return rows},th:'Qc = P·(tgφ1 − tgφ2). Если cosφ1 ≥ cosφ2, Qc ≤ 0 и батарея не требуется. Для трёхфазной сети ток I = Qc/(√3·U); ёмкость на фазу при треугольнике C = Qc/(3·2πf·U²), при звезде C = Qc/(2πf·U²). Проверяется перекомпенсация при минимальной нагрузке: остаточная реактивная мощность Qmin = Pmin·tgφ1 − Qc; при Qmin < 0 батарея выдаёт ёмкостную мощность, что повышает напряжение и создаёт риск резонанса. Резонансная гармоника оценивается как hрез ≈ √(Sk/Qc), где Sk — мощность КЗ сети в кВА, Qc — в квар; при близости к 3, 5, 7, 11, 13-й гармоникам требуется анализ спектра и защитный дроссель/фильтр по проекту. См. ГОСТ 32144-2013 (гармоники напряжения) и ПУЭ, гл. 5.6.',t:[[{},0,69.15,.1],[{conn:'star'},4,3*(100*(Math.tan(Math.acos(.7))-Math.tan(Math.acos(.95)))*1000/(3*2*Math.PI*50*400*400)*1e6),.01]]},
{id:'meter',s:'sil',n:'Мощность по импульсам счётчика',y:'счётчик импульсы диск нагрузка',f:[['N','Импульсов',100,''],['t','Время',60,'с'],['A','Постоянная счётчика',1000,'имп/кВт·ч']],fn(v){return[['Мощность',3600*v.N/(v.t*v.A),'кВт']]},th:'P = 3600·N/(t·A).',t:[[{},0,6,.001]]},
{id:'water',s:'sil',n:'Нагрев воды: мощность нагревателя',y:'бойлер тэн нагрев воды котёл',f:[['V','Объём',100,'л'],['dT','Нагрев ΔT',40,'К'],['t','Время',2,'ч'],['eta','КПД',.9,'']],fn(v){return[['Мощность',4.19*v.V*v.dT/(v.eta*v.t*3600),'кВт']]},th:'P = c·m·ΔT/(η·t), c = 4,19 кДж/(кг·К).',t:[[{},0,2.586,.01]]},
{id:'cap1',s:'mot',n:'Трёхфазный двигатель в однофазную сеть',y:'конденсатор 380 на 220 рабочий пусковой треугольник звезда неполная звезда полутреугольник смитт симметрирующий',
 f:[
  ['P','Мощность двигателя',1.1,'кВт'],
  ['U','Напряжение однофазной сети',230,'В'],
  ['motor_rating','Напряжение двигателя по шильдику','220_380','',[['127_220','127/220 В (Δ/Y)'],['220_380','220/380 В (Δ/Y)'],['230_400','230/400 В (Δ/Y)'],['380_660','380/660 В (Δ/Y)']]],
  ['topology','Схема включения','delta','',[['delta','Треугольник (Δ)'],['star','Звезда (Y)'],['delta_sym','Симметрирующий треугольник (Cр1+Cр2)'],['star_sym','Симметрирующая звезда (Cр1+Cр2)'],['open_star','Неполная звезда (V-схема)'],['half_delta','Полутреугольник (открытый Δ)'],['star_delta','Звезда (пуск) → треугольник (работа)'],['smith','Схема Смитта (отвод обмотки)']]],
  ['I','Номинальный ток обмотки (0 — рассчитать)',0,'А'],
  ['cos','cosφ двигателя',.82,''],
  ['eta','КПД двигателя',.8,''],
  ['load','Характер пуска','normal','',[['light','Лёгкий (вентилятор, точило)'],['normal','Нормальный (станок)'],['heavy','Тяжёлый (компрессор, насос)']]]
 ],
 fn(v){
  const P=Number(v.P),U=Number(v.U),cos=Number(v.cos),eta=Number(v.eta),Iin=Number(v.I);
  if(!(P>=.12&&P<=7.5))return[['Ошибка ввода','Мощность двигателя — от 0,12 до 7,5 кВт','','bad']];
  if(!(U>=100&&U<=450))return[['Ошибка ввода','Напряжение однофазной сети — от 100 до 450 В','','bad']];
  if(!(cos>0&&cos<=1)||!(eta>0&&eta<=1))return[['Ошибка ввода','cosφ и КПД задаются в долях единицы: больше 0 и не больше 1 (например, 0,82 и 0,8)','','bad']];
  if(!(Iin>=0))return[['Ошибка ввода','Номинальный ток не может быть отрицательным; 0 — рассчитать по мощности','','bad']];
  const rating=CAP1_RATING[v.motor_rating]||CAP1_RATING['220_380'];
  const mode=CAP1_MODE[v.topology]||CAP1_MODE.delta;
  const Uwork=mode.u==='hi'?rating.hi:rating.lo,Uw=U*mode.w;
  const Icalc=Iin>0?Iin:P*1000/(r3*Uwork*eta*cos);
  const Cr=mode.k*Icalc/U,Cr2=mode.sym?0.4*Cr:0;
  let kp=v.load==='light'?0:v.load==='heavy'?2.5:2;
  if(mode.start)kp=Math.min(mode.start[1],Math.max(mode.start[0],kp));
  const Cstart=kp*Cr;
  const Uc=Math.ceil(1.8*U);
  const capClass=U<=260?450:U<=420?630:1000;
  const Cbleed=Cstart>0?Cstart:Cr,Rbleed=1.5e6/Cbleed,Rk=Rbleed/1000,Pbleed=Math.max(2,Math.ceil(2*U*U/Rbleed));
  const rows=[
   ['Схема подключения',mode.title,''],
   ['Рабочий конденсатор Cр',Cr,'мкФ','ok'],
   ...(mode.sym?[['Симметрирующий конденсатор Cр2 = 0,4·Cр',Cr2,'мкФ']]:[]),
   Cstart>0?['Пусковой конденсатор Cп (параллельно Cр, 2–3 с)',Cstart,'мкФ']:['Пусковой конденсатор','не требуется при лёгком пуске',''],
   ['Рабочее напряжение для тока Iрасч',Uwork,'В'],
   ['Расчётный ток Iрасч',Icalc,'А'],
   ['Минимальное напряжение конденсатора UC_min = 1,8·Uсети',Uc,'В'],
   ['Рекомендуемый класс конденсаторов','≥ '+capClass+' В AC (CBB60 / CBB65 / МБГЧ)',''],
   ['Разрядный резистор Rразр ≈ 1,5·10⁶/C',Rk,'кОм'],
   ['Мощность разрядного резистора, не менее',Pbleed,'Вт'],
   ['Напряжение на обмотке',Uw,'В'],
   ['Ожидаемая мощность на валу',fm(P*mode.p[0])+'–'+fm(P*mode.p[1])+' кВт',''],
   ['Ожидаемый пусковой момент',fm(mode.m[0])+'–'+fm(mode.m[1])+' Mн','']
  ];
  const notes=[];let critical=false;
  if(v.motor_rating==='380_660'&&U<=240){critical=true;notes.push(['Критично: двигатель 380/660 В в сети '+fm(U)+' В','Обмотки рассчитаны на 380 В в треугольнике. При '+fm(U)+' В двигатель разовьёт не более 25–30 % мощности и может не тронуться. Нужен двигатель 220/380 В, повышающий трансформатор или ЧРП с повышением напряжения.','','bad']);}
  if(v.motor_rating==='127_220'&&['delta','delta_sym','star_delta'].includes(String(v.topology||'delta'))&&U>=220){critical=true;notes.push(['Критично: 127/220 В в треугольнике на '+fm(U)+' В','На обмотку 127 В попадёт '+fm(U)+' В — обмотки сгорят. Для двигателя 127/220 В допустима только «Звезда».','','bad']);}
  if(!critical&&Uw>rating.lo*1.15){critical=true;notes.push(['Критично: перенапряжение на обмотке',`Обмотка рассчитана на ${fm(rating.lo)} В, а получит ${fm(Uw)} В. Выберите другую схему или двигатель с подходящим напряжением.`,'','bad']);}
  if(v.topology==='open_star')notes.push(['Предупреждение: нагрев','Рабочий ток выше номинального на 50–75 %; схема допустима только в повторно-кратковременном режиме S2/S3 с контролем температуры.','','warn']);
  if(P>3&&U<=240)notes.push(['Предупреждение по сети','Пусковой ток может превысить 35–50 А и вызвать просадку напряжения. Рекомендуется схема «звезда → треугольник» или частотный преобразователь.','','warn']);
  if(!critical&&Uw<rating.lo*.85)notes.push(['Предупреждение: пониженное напряжение на обмотке',`Обмотка рассчитана на ${fm(rating.lo)} В, а получит ${fm(Uw)} В. Мощность и момент заметно снизятся; проверьте схему соединения.`,'','warn']);
  if(Uc>capClass)notes.push(['Проверка класса конденсаторов',`Формула 1,8·U даёт ${fm(Uc)} В, а для сети ${fm(U)} В в методике указан класс ${fm(capClass)} В AC. Запас ${fm(capClass/U)} вместо 1,8 — выбирайте класс по большему из значений и проверяйте паспорт конденсатора.`,'','warn']);
  notes.push(['Проверка разрядного резистора',`Формула 1,5·10⁶/C даёт ${fm(Rk)} кОм, в методике указаны 220–470 кОм. Меньший номинал разряжает быстрее, но рассеивает ${fm(Pbleed)} Вт; резистор нужен на каждом конденсаторе.`,'']);
  return rows.concat(notes);
 },
 th:'Cр = K·Iрасч/Uсети; K = 4800 (Δ, Δ-симм., Y→Δ), 2800 (Y, Y-симм.), 4200 (неполная звезда), 3800 (полутреугольник), 3400 (Смитт). Если ток не задан: Iрасч = P·1000/(√3·Uраб·η·cosφ), где Uраб — напряжение обмотки для Δ или линейное для Y. Cп = kп·Cр (0 / 2,0 / 2,5 для лёгкого / нормального / тяжёлого пуска), для неполной звезды kп = 1,5…2,0. Симметрирующие схемы: Cр2 = 0,4·Cр. UC_min = 1,8·Uсети. Только неполярные плёночные конденсаторы (CBB60, CBB65, МБГЧ), электролитические недопустимы; Cп подключается кнопкой без фиксации или реле времени на 2–3 с. Отдача 45–85 % и момент 0,35–1,1 Mн — ориентировочные диапазоны: проверьте нагрев, ток холостого хода, направление вращения и паспорт двигателя.',
 visual(v){return MOTOR_SCHEMES?MOTOR_SCHEMES.svg(String(v.topology||'delta')):''},
 t:[[{},1,91.8375,.05],[{topology:'star',U:400},1,17.8337,.05],[{},5,414,0]]},
{id:'step',s:'mot',n:'Шаговый двигатель: обороты',y:'шаговик импульсы микрошаг',f:[['f','Частота импульсов',1000,'имп/с'],['st','Шаг',1.8,'°'],['mi','Микрошаг',1,'']],fn(v){return[['Обороты',v.f*60/(360/v.st*v.mi),'об/мин']]},th:'n = f·60/(шагов на оборот·микрошаг).',t:[[{},0,300,.01]]},
{id:'valve',s:'kip',n:'Катушка электромагнитного клапана',y:'соленоид клапан катушка ток сопротивление',f:[['P','Мощность',8,'Вт'],['U','Напряжение',24,'В']],fn(v){return[['Ток DC',v.P/v.U,'А'],['Сопротивление',v.U*v.U/v.P,'Ом'],['Допуск напряжения',fm(.85*v.U)+'…'+fm(1.1*v.U)+' В','']]},th:'R = U²/P; допуск −15…+10 %. Для катушки AC ток включения в 3–10 раз выше тока удержания.',t:[[{},0,.3333,.001]]},
{id:'pump',s:'kip',n:'Насос: мощность на валу',y:'насос напор расход двигатель', f:[['Q','Расход',20,'м³/ч'],['H','Напор',30,'м'],['eta','КПД',.6,''],['rho','Плотность перекачиваемой жидкости',1000,'кг/м³']],fn(v){if(![v.Q,v.H,v.eta,v.rho].every(Number.isFinite)||v.Q<0||v.H<0||v.eta<=0||v.eta>1||v.rho<=0)return[['Ошибка ввода','Расход и напор ≥ 0; КПД от 0 до 1; плотность жидкости > 0','','bad']];const P=v.rho*9.81*(v.Q/3600)*v.H/(1000*v.eta);return[['Мощность на валу',P,'кВт'],['Двигатель с запасом 10 %',P*1.1,'кВт'],...(typeof EACalculationMethod!=='undefined'?EACalculationMethod.methodRows(PUMP_METHOD):[]),...(typeof EACalculationMethod!=='undefined'?EACalculationMethod.conclusion('preliminary','мощность на валу рассчитана по заданным расходу, напору, КПД и плотности; рабочая точка и подбор двигателя по стандартному ряду не рассчитываются'):[])]}, th:'P = ρ·g·Q·H/η (кВт): Q в м³/ч, H в м, ρ в кг/м³. Для воды при ρ = 1000 кг/м³ формула даёт P = Q·H/(367·η). Запас 10 % на двигатель — типовое инженерное правило, а не нормативный подбор по стандартному ряду.',t:[[{},0,2.725,.01]]},
{id:'scale',s:'asu',n:'Масштабирование аналогового входа ПЛК',y:'siemens 27648 масштабирование шкала',f:[['raw','Код АЦП',13824,''],['lo','Начало шкалы',0,''],['hi','Конец шкалы',100,''],['mx','Максимум кода',27648,'']],fn(v){return[['Значение',v.lo+v.raw/v.mx*(v.hi-v.lo),''],['Ток модуля 4–20 мА',4+v.raw/v.mx*16,'мА']]},th:'Значение = нач + код/макс·(кон − нач). Siemens: 27648 соответствует 100 % шкалы.',t:[[{},0,50,.001],[{},1,12,.001]]},
{id:'fl',s:'asu',n:'Modbus: два регистра → float',y:'float регистры порядок байт abcd cdab',f:[['a','Регистр 1 (HEX)','42C8','','t'],['b','Регистр 2 (HEX)','0000','','t'],['o','Порядок байт','abcd','',[['abcd','ABCD'],['cdab','CDAB'],['badc','BADC'],['dcba','DCBA']]]],fn(v){const a=parseInt(v.a,16)||0,b=parseInt(v.b,16)||0,A=a>>8,B=a&255,C=b>>8,D=b&255,m={abcd:[A,B,C,D],cdab:[C,D,A,B],badc:[B,A,D,C],dcba:[D,C,B,A]}[v.o],dv=new DataView(new ArrayBuffer(4));m.forEach((x,i)=>dv.setUint8(i,x));return[['Значение float32',dv.getFloat32(0),''],['Байты',m.map(hx).join(' '),'']]},th:'IEEE 754, 32 бита из двух 16-битных регистров; порядок байт зависит от устройства.',t:[[{},0,100,.001]]},
{id:'insul',s:'dg',n:'Изоляция: DAR и PI',y:'мегаомметр изоляция dar pi поляризация',f:[['r15','R15 — через 15 секунд',100,'МОм'],['r60','R60 — через 60 секунд',150,'МОм'],['r1','R1 — через 1 минуту',220,'МОм'],['r10','R10 — через 10 минут',300,'МОм']],fn(v){const d=v.r60/v.r15,p=v.r10/v.r1;return[['DAR = R60с/R15с',d,'',d<1.25?'warn':'ok'],['PI = R10мин/R1мин',p,'',p<1?'bad':p<2?'warn':'ok']]},th:'DAR рассчитывается по показаниям через 60 и 15 секунд; PI — по показаниям через 10 и 1 минуту. Сравнивайте с критерием производителя и применимым стандартом; единый порог подходит не для всех типов изоляции.',t:[[{},0,1.5,.001],[{},1,300/220,.001]]},
{id:'ohm',s:'el',n:'Закон Ома и мощность',y:'ом напряжение ток сопротивление мощность',f:[['U','Напряжение',12,'В'],['I','Ток',2,'А']],fn(v){return[['Сопротивление',v.U/v.I,'Ом'],['Мощность',v.U*v.I,'Вт']]},th:'R = U/I; P = U·I.',t:[[{},0,6,.001]]},
{id:'led',s:'el',n:'Резистор для светодиода',y:'led светодиод резистор последовательное параллельное последовательно-параллельное соединение схема',
 f:[['mode','Соединение светодиодов','single','',[['single','Один светодиод'],['series','Последовательное'],['parallel','Параллельное'],['series_parallel','Последовательно-параллельное']]],
  ['U','Напряжение питания',5,'В'],['Ul','Напряжение на одном LED',2,'В'],['I','Ток одного LED',20,'мА'],
  ['n','Светодиодов в последовательной цепочке',3,''],['m','Параллельных веток',3,''],
  ['wiring','Резистор','branch','',[['branch','На каждую ветку'],['common','Один общий на все ветки']]],['km','Запас мощности резистора',2,'']],
 show:{n:{field:'mode',in:['series','series_parallel']},m:{field:'mode',in:['parallel','series_parallel']},wiring:{field:'mode',in:['parallel','series_parallel']}},
 fn(v){const x=ledCalc(v);if(!x.ok)return[['Ошибка ввода',x.error,'','bad']];
  const modeText={single:'Один светодиод',series:`Последовательное: LED в цепочке — ${x.n}`,parallel:`Параллельное: веток — ${x.m}`,series_parallel:`Последовательно-параллельное: ${x.n} в цепочке × ${x.m} веток`}[x.mode];
  const rows=[
   ['Резистор',x.r,'Ом'],
   ['Ближайший номинал E24',x.r24,'Ом'],
   ['Фактический ток одного LED при E24',x.iLed24*1000,'мА',Math.abs(x.iLed24-x.I/1000)/(x.I/1000)<=0.05?'ok':Math.abs(x.iLed24-x.I/1000)/(x.I/1000)<=0.15?'warn':'bad'],
   ['Мощность резистора (расчётная)',x.pExact,'Вт'],
   ['Мощность резистора при номинале E24',x.p24,'Вт'],
   [`Рекомендуемая мощность с запасом ×${x.km}`,x.pReq,'Вт'],
   ['Ближайший стандартный номинал мощности',x.pStd===null?'> 100 Вт — проверьте по каталогу':x.pStd,'Вт',x.pStd===null?'warn':'ok'],
   ['Схема соединения',modeText+(x.branchMode?(x.common?', один общий резистор':', резистор на каждую ветку'):''),''],
   ['Всего светодиодов',x.totalLeds,''],
   ['Светодиодов в ветке',x.perBranch,''],
   ['Параллельных веток',x.branches,''],
   ['Напряжение на светодиодной цепочке',x.chainU,'В'],
   ['Ток одной ветки',x.I,'мА'],
   ['Общий ток нагрузки',x.iTotal*1000,'мА'],
   ['Количество резисторов',x.resistors,''],
   ['Суммарная мощность резисторов',x.pTotal,'Вт']
  ];
  if(x.common)rows.push(['Общий резистор','не выравнивает токи между параллельными светодиодами; при отказе или разбросе параметров токи перераспределяются. Предпочтительнее резистор на каждую ветку.','','warn']);
  const ledBase=Math.pow(10,Math.floor(Math.log10(x.r))),ledLower=LED_E24.map(m=>m*ledBase).filter(c=>c<x.r-1e-9),powerLower=x.pStd===null?[]:LED_POWER.filter(p=>p<x.pReq-1e-12),currentDev=Math.abs(x.iLed24-x.I/1000)/(x.I/1000)*100;
  rows.push(['Отклонённые меньшие номиналы E24',ledLower.length?ledLower.slice(-3).map(v=>fm(v,3)).join(', ')+' Ом < '+fm(x.r,3)+' Ом':'нет',''],['Причина выбора номинала E24',`R = (U − n·Uled)/I = (${fm(x.U,3)} − ${fm(x.chainU,3)}) В / ${fm(x.common?x.iTotal*1000:x.iBranch*1000,2)} мА = ${fm(x.r,3)} Ом. Выбран ближайший больший номинал E24 ${fm(x.r24,3)} Ом; меньшие номиналы ${ledLower.length?ledLower.map(v=>fm(v,3)+' Ом').join(', '):'отсутствуют'} ниже расчётного. Фактический ток LED при E24 — ${fm(x.iLed24*1000,2)} мА, отклонение от заданного ${fm(currentDev,2)} %.`,'','ok'],['Причина выбора мощности резистора',`Расчётная мощность резистора ${fm(x.pExact,3)} Вт; с запасом ×${x.km} требуется ${fm(x.pReq,3)} Вт. Выбран ближайший стандартный номинал ${x.pStd===null?'выше 100 Вт — по каталогу':fm(x.pStd,3)+' Вт'}; меньшие стандартные мощности${powerLower.length?` (${powerLower.slice(-3).join(', ')} Вт)`:''} ниже требуемой.`,'',x.pStd===null?'warn':'ok']);
  rows.push(['Ограничение','Разброс прямого напряжения LED и температура меняют ток. Проверьте паспортный ток, тепловой режим и допустимое обратное напряжение; для последовательной цепочки используйте один резистор на всю цепочку.','','warn']);
  return rows;
 },
 visual(v){const x=ledCalc(v);if(!x.ok)return `<h3>Схема подключения</h3><p class="bad">${x.error}</p>`;
  const f=n=>fm(n,3),W=340,topRail=64,firstLed=158,chain=52;
  const shownN=Math.min(x.perBranch,3),shownM=Math.min(x.branches,4);
  const lastLed=firstLed+(shownN-1)*chain,bottomRail=Math.max(lastLed+54,220);
  const txt=(px,py,s,size=11,anchor='middle',weight='400')=>`<text x="${px}" y="${py}" text-anchor="${anchor}" font-size="${size}" font-weight="${weight}" fill="currentColor">${s}</text>`;
  const resH=px=>`<path d="M${px} ${topRail} h8 l6 -9 l8 18 l8 -18 l8 18 l8 -18 l6 9 h8" fill="none" stroke="currentColor" stroke-width="1.8"/>`;
  const resV=(px,py)=>`<path d="M${px} ${py} v10 l-8 6 l16 8 l-16 8 l16 8 l-16 8 l8 6 v6" fill="none" stroke="currentColor" stroke-width="1.8"/>`;
  /* Диод: анод сверху, катод снизу, стрелки излучения — вверх-вправо. */
  const ledV=(px,py,s=12)=>`<path d="M${px-s/2} ${py-s/2} H${px+s/2} L${px} ${py+s/2} Z" fill="none" stroke="currentColor" stroke-width="1.8"/>`+
   `<path d="M${px-s/2} ${py+s/2} H${px+s/2}" stroke="currentColor" stroke-width="1.8"/>`+
   `<path d="M${px+7} ${py-6} L${px+19} ${py-18} M${px+12} ${py-2} L${px+24} ${py-14}" stroke="currentColor" stroke-width="1.3" fill="none"/>`+
   `<path d="M${px+19} ${py-18} h-6 m6 0 v6 M${px+24} ${py-14} h-6 m6 0 v6" stroke="currentColor" stroke-width="1.3" fill="none"/>`;
  const dot=(px,py)=>`<circle cx="${px}" cy="${py}" r="2.2" fill="currentColor"/>`;
  let xs;
  if(x.branches===1)xs=[268];
  else if(x.common){const step=Math.min(85,135/(shownM-1));xs=Array.from({length:shownM},(_,i)=>185+i*step);}
  else{const step=Math.min(88,150/(shownM-1));xs=Array.from({length:shownM},(_,i)=>165+i*step);}
  const lastX=xs[xs.length-1],cy=(topRail+bottomRail)/2;
  /* Батарея: длинная пластина — плюс, короткая — минус. */
  let src=`<path d="M42 ${topRail} V${cy-10} M27 ${cy-10} H57 M33 ${cy+5} H51 M42 ${cy+5} V${bottomRail}" fill="none" stroke="currentColor" stroke-width="1.8"/>`+
   txt(15,cy-13,'+',15,'middle','700')+txt(15,cy+18,'−',15,'middle','700')+txt(42,cy+34,`U = ${f(x.U)} В`,11);
  let net=`<path d="M42 ${topRail} H${x.common?110:lastX}" fill="none" stroke="currentColor" stroke-width="1.8"/>`;
  if(x.common)net+=resH(110)+`<path d="M170 ${topRail} H${lastX}" fill="none" stroke="currentColor" stroke-width="1.8"/>`;
  net+=`<path d="M42 ${bottomRail} H${lastX}" fill="none" stroke="currentColor" stroke-width="1.8"/>`;
  const title={single:'Один светодиод',series:`Последовательное: n = ${x.n}`,parallel:`Параллельное: m = ${x.branches}`,series_parallel:`Последовательно-параллельное: ${x.n} × ${x.m}`}[x.mode];
  net+=txt(170,24,title,14,'middle','700')+txt(170,42,`R = ${f(x.r)} Ом${x.common?'':x.branchMode?' на ветку':''}, E24: ${f(x.r24)} Ом`,12.5);
  if(x.common)net+=txt(140,topRail+24,'R1',10.5);
  xs.forEach((bx,bi)=>{
   const hasRes=!x.common,rY=topRail+16;
   let g=hasRes?`<path d="M${bx} ${topRail} V${rY}" fill="none" stroke="currentColor" stroke-width="1.8"/>`+resV(bx,rY)+`<path d="M${bx} ${rY+54} V${firstLed-13}" fill="none" stroke="currentColor" stroke-width="1.8"/>`
    :`<path d="M${bx} ${topRail} V${firstLed-13}" fill="none" stroke="currentColor" stroke-width="1.8"/>`;
   if(hasRes)g+=txt(bx+13,rY+30,`R${bi+1}`,10.5,'start');
   for(let j=0;j<shownN;j++){
    const ly=firstLed+j*chain;
    g+=ledV(bx,ly)+txt(bx-16,ly+4,`HL${bi*x.perBranch+j+1}`,10.5,'end');
    if(j<shownN-1)g+=`<path d="M${bx} ${ly+12} V${ly+chain-12}" fill="none" stroke="currentColor" stroke-width="1.8"/>`;
   }
   g+=`<path d="M${bx} ${lastLed+12} V${bottomRail}" fill="none" stroke="currentColor" stroke-width="1.8"/>`;
   if(shownM>1)g+=dot(bx,topRail)+dot(bx,bottomRail);
   if(x.perBranch>shownN)g+=txt(bx-16,lastLed+24,`… +${x.perBranch-shownN}`,9.5,'end');
   net+=g;
  });
  const caption=x.mode==='single'?'один светодиод':x.mode==='series'?'последовательное соединение':x.mode==='parallel'?'параллельное соединение':'последовательно-параллельное соединение';
  const wiring=x.common?'общий резистор (не рекомендуется)':x.branchMode?'резистор на каждую ветку':'';
  const shown=x.perBranch>shownN?`показаны ${shownN} из ${x.perBranch} LED`:x.branches>shownM?`показаны ${shownM} из ${x.branches} веток`:'';
  const capLines=[caption];
  if(wiring&&shown)capLines.push(wiring,shown);else if(wiring||shown)capLines.push(wiring||shown);
  const H=bottomRail+26+capLines.length*14;
  return `<h3>Схема подключения</h3><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Схема: ${caption}. ${x.common?'Один общий резистор.':x.branchMode?'Резистор на каждую ветку.':''}">${src}${net}${capLines.map((line,i)=>txt(170,bottomRail+32+i*14,line,11)).join('')}</svg>`;
 }, th:'Для одной ветки R = (Uпит − n·Uled)/I. При последовательном соединении суммируется напряжение LED, ток остаётся током ветки. При параллельном соединении складываются токи веток; правильнее ставить отдельный резистор на каждую ветку, потому что общий резистор не выравнивает токи при разбросе прямого напряжения. Для последовательно-параллельной схемы сначала считается цепочка из n LED, затем m таких цепочек. Номинал округляется вверх до ряда E24, после чего пересчитывается фактический ток; мощность резистора выбирается с заданным запасом.',
 t:[[{},0,150,.01],[{mode:'series',n:3,U:12},0,300,.01],[{mode:'parallel',m:3},0,150,.01],[{mode:'series_parallel',n:2,m:3,U:12},0,400,.01],[{mode:'parallel',m:2,wiring:'common'},0,75,.01]]},
{id:'rc',s:'el',n:'RC-цепь: постоянная времени',y:'rc фильтр постоянная времени частота среза',f:[['R','Сопротивление',10,'кОм'],['C','Ёмкость',100,'нФ']],fn(v){const t=v.R*v.C/1000;return[['τ = R·C',t,'мс'],['Частота среза',1000/(2*Math.PI*t),'Гц']]},th:'τ = R·C; fc = 1/(2π·R·C).',t:[[{},0,1,1e-6],[{},1,159.15,.01]]},
{id:'lc',s:'el',n:'Резонанс LC',y:'резонанс lc контур частота индуктивность ёмкость период',
 f:[['solve','Что найти','f','',[['f','Частоту по L и C'],['L','Индуктивность по f и C'],['C','Ёмкость по f и L']]],['L','Индуктивность',1.013,'мГн'],['C','Ёмкость',10,'нФ'],['f','Частота',50,'кГц']],
 show:{L:{field:'solve',notEquals:'L'},C:{field:'solve',notEquals:'C'},f:{field:'solve',notEquals:'f'}},
 fn(v){
  const solve=String(v.solve||'f');
  let L=+v.L*1e-3,C=+v.C*1e-9,f=+v.f*1e3;
  if(solve==='L'){if(!(f>0)||!(C>0))return[['Ошибка ввода','Частота и ёмкость должны быть больше нуля','','bad']];L=1/((2*Math.PI*f)**2*C);}
  else if(solve==='C'){if(!(f>0)||!(L>0))return[['Ошибка ввода','Частота и индуктивность должны быть больше нуля','','bad']];C=1/((2*Math.PI*f)**2*L);}
  else{if(!(L>0)||!(C>0))return[['Ошибка ввода','Индуктивность и ёмкость должны быть больше нуля','','bad']];f=1/(2*Math.PI*Math.sqrt(L*C));}
  const w=2*Math.PI*f,XL=w*L,XC=1/(w*C),balanced=Math.abs(XL-XC)<=1e-9*Math.max(1,XL);
  return[['Резонансная частота',f/1000,'кГц'],['Резонансная частота',f,'Гц'],['Угловая частота ω',w,'рад/с'],['Индуктивное сопротивление XL',XL,'Ом'],['Ёмкостное сопротивление XC',XC,'Ом'],['Индуктивность',L*1e3,'мГн'],['Ёмкость',C*1e9,'нФ'],['Баланс реактивных сопротивлений',balanced?'XL = XC':'XL и XC рассчитаны по найденным L и C','',balanced?'ok':'warn']];
 },
 th:'f₀ = 1/(2π·√(L·C)); ω = 2πf₀; XL = ωL; XC = 1/(ωC). В режиме частоты вводятся L и C; в обратных режимах по заданной частоте находится L или C. L в мГн, C в нФ, частота в кГц.',
 t:[[{},0,50.004,.01],[{solve:'L'},0,50,.01],[{solve:'C'},0,50,.01],[{solve:'L',f:0},0,'Частота и ёмкость должны быть больше нуля']]},
{id:'div',s:'el',n:'Делитель напряжения',y:'делитель резисторы напряжение',f:[['U','Входное напряжение',12,'В'],['R1','R1',10,'кОм'],['R2','R2',10,'кОм']],fn(v){return[['Выходное напряжение',v.U*v.R2/(v.R1+v.R2),'В'],['Ток делителя',v.U/(v.R1+v.R2),'мА']]},th:'Uвых = Uвх·R2/(R1 + R2). Нагрузка должна быть минимум в 10 раз выше R2.',t:[[{},0,6,.001]]},
{id:'cab',s:'asu',n:'Охлаждение шкафа: расход воздуха',y:'шкаф вентилятор тепловой расчёт',f:[['P','Тепловые потери',300,'Вт'],['dT','Допустимый нагрев ΔT',10,'К']],fn(v){const q=3*v.P/v.dT;return[['Расход воздуха',q,'м³/ч'],['С запасом 25 %',q*1.25,'м³/ч']]},th:'Q ≈ 3·P/ΔT, P в Вт, Q в м³/ч.',t:[[{},0,90,.01]]},
{id:'e24',s:'el',n:'Ближайший номинал ряда E12 и E24',y:'ряд e24 e12 номинал резистор стандартный',
 f:[['x','Расчётное значение',4560,'Ом'],['ser','Ряд',24,'',[[12,'E12'],[24,'E24']]]],
 fn(v){
  const E={12:[1,1.2,1.5,1.8,2.2,2.7,3.3,3.9,4.7,5.6,6.8,8.2],24:[1,1.1,1.2,1.3,1.5,1.6,1.8,2,2.2,2.4,2.7,3,3.3,3.6,3.9,4.3,4.7,5.1,5.6,6.2,6.8,7.5,8.2,9.1]}[v.ser],d=Math.floor(Math.log10(v.x)),all=[];for(const k of[d-1,d,d+1])for(const e of E)all.push(+(e*10**k).toPrecision(4));const sorted=[...new Set(all)].sort((a,b)=>a-b),lo=Math.max(...all.filter(a=>a<=v.x)),hi=Math.min(...all.filter(a=>a>=v.x)),nn=v.x-lo<hi-v.x?lo:hi,idx=sorted.indexOf(nn),below=sorted.slice(Math.max(0,idx-3),idx),above=sorted.slice(idx+1,idx+3),dev=x=>Math.abs(x-v.x)/v.x*100,reason=`Расчётное ${fm(v.x,4)} Ом. Ближайший по модулю отклонения номинал ряда E${v.ser}: ${fm(nn,4)} Ом (отклонение ${fm(dev(nn),2)} %). Соседние варианты: ${fm(lo,4)} Ом — ${fm(dev(lo),2)} %, ${fm(hi,4)} Ом — ${fm(dev(hi),2)} %. Принят ${fm(nn,4)} Ом, так как его отклонение минимально.`;
  return[['Ближайший',nn,'Ом'],['Не меньше расчётного',hi,'Ом'],['Не больше расчётного',lo,'Ом'],['Отклонение выбранного от расчётного',dev(nn),'%'],['Отклонённые меньшие номиналы ряда',below.length?below.join(', ')+' Ом':'нет',''],['Отклонённые большие номиналы ряда',above.length?above.join(', ')+' Ом':'нет',''],['Причина выбора номинала',reason,'','ok']];
},
 th:'Номиналы ряда умножаются на степени десяти; выбирается ближайшее значение.',t:[[{},0,4700,.01],[{},2,4300,.01]]},
{id:'energy',s:'sil',n:'Расход электроэнергии и стоимость',y:'потребление киловатт часы тариф счёт стоимость',
 f:[['P','Мощность прибора',2000,'Вт'],['h','Часов работы в сутки',5,'ч'],['d','Дней',30,''],['c','Тариф',5,'руб/кВт·ч']],
 fn(v){const e=v.P*v.h*v.d/1000;return[['Энергия',e,'кВт·ч'],['Стоимость',e*v.c,'руб']]},
 th:'E = P·t; стоимость = E·тариф. Для многотарифного счётчика считайте по зонам отдельно.',t:[[{},0,300,.001],[{},1,1500,.01]]},
{id:'color',s:'el',thInNormative:true,n:'Цветовая маркировка резистора: цвет ↔ номинал (3–6 полос)',y:'цветовые кольца полосы резистор код трёхполосный четырёхполосный пятиполосный шестиполосный ткс температурный коэффициент обратный подбор ближайший номинал ряд e6 e12 e24 e48 e96 4k7 1r0 маркировка',
 f:[
 ['mode','Режим','decode','',[['decode','Цвет → номинал'],['encode','Номинал → цвета']]],
 ['bands','Число полос',4,'',[[3,'3 полосы (2 цифры + множитель)'],[4,'4 полосы (2 цифры + множитель + допуск)'],[5,'5 полос (3 цифры + множитель + допуск)'],[6,'6 полос (3 цифры + множитель + допуск + ТКС)']]],
 ['value','Номинал (например: 10 кОм, 10k, 4K7, 1R0)','10 кОм','','t'],
 ['unit','Единица для числа без буквы','кОм','',[['Ом','Ом'],['кОм','кОм'],['МОм','МОм']]],
 ['series','Ряд предпочтительных номиналов E','auto','',[['auto','Автоматически по допуску'],['E6','E6'],['E12','E12'],['E24','E24'],['E48','E48'],['E96','E96']]],
 ['a','Полоса 1',1,'',RC_DIGIT_OPTIONS],
 ['b','Полоса 2',0,'',RC_DIGIT_OPTIONS],
 ['c','Полоса 3 (5/6 полос)',0,'',RC_DIGIT_OPTIONS],
 ['m','Множитель',100,'',RC_MULT_OPTIONS],
 ['tol','Допуск',5,'',RC_TOL_OPTIONS],
 ['tcr','ТКС (6-я полоса)',100,'',RC_TCR_OPTIONS]
 ],
 show:{
  value:{field:'mode',equals:'encode'},unit:{field:'mode',equals:'encode'},series:{field:'mode',equals:'encode'},
  a:{field:'mode',equals:'decode'},b:{field:'mode',equals:'decode'},
  c:[{field:'mode',equals:'decode'},{field:'bands',in:['5','6']}],
  m:{field:'mode',equals:'decode'},
  tol:[{field:'mode',in:['decode','encode']},{field:'bands',notEquals:'3'}],
  tcr:[{field:'mode',in:['decode','encode']},{field:'bands',equals:'6'}]
 },
 preview:rcPreview,
 advice:()=>RES_COLOR_ADVICE,
 fn(v){
  const mode=rcModeOf(v);
  if(!mode)return[['Ошибка ввода','Неизвестный режим. Выберите «Цвет → номинал» или «Номинал → цвета».','','bad']];
  if(mode==='decode'){
   const s=rcDecodeState(v);if(!s.ok)return[['Ошибка ввода',s.error,'','bad']];
   const rows=[
    ['Сопротивление',s.R,'Ом','ok'],
    ['В кратных единицах',eng(s.R),''],
    ['Диапазон по допуску',`${fm(s.R*(1-s.tol/100),4)}…${fm(s.R*(1+s.tol/100),4)} Ом`,''],
    ['Допуск',s.tol===20?'±20 % (без полосы допуска)':`±${fm(s.tol,2)} %`,''],
    ['Цветовая маркировка',s.bandList.map(b=>b.label).join(' – ')+` (${s.bandList.length} полос)`,''],
    ['Разрядность',s.bands>=5?'3 значащие цифры':'2 значащие цифры','']
   ];
   if(s.bands===6)rows.push(['ТКС (6-я полоса)',s.tcr,'ppm/°C'],['Цвет 6-й полосы',rcColorByTcr(s.tcr).label,'']);
   rows.push(['Нормативная основа','ГОСТ IEC 60062-2014, разд. 3 (цветовой код постоянных резисторов); справочно ГОСТ 28883-90','']);
   return rows;
  }
  const s=rcEncodeState(v);if(!s.ok)return[['Ошибка ввода',s.error,'','bad']];
  const first=s.nearest[0],second=s.nearest[1],rows=[];
  rows.push(['Ближайший стандартный номинал №1',first.value,'Ом',first.rel<1e-9?'ok':'warn']);
  rows.push(['Отклонение от введённого значения №1 (по модулю)',first.rel*100,'%',first.rel<1e-9?'ok':'warn']);
  rows.push(['Цветовая маркировка №1',first.bandList.map(b=>b.label).join(' – ')+` (${first.bandList.length} полос)`,'']);
  if(second){
   rows.push(['Ближайший стандартный номинал №2',second.value,'Ом']);
   rows.push(['Отклонение от введённого значения №2 (по модулю)',second.rel*100,'%']);
   rows.push(['Цветовая маркировка №2',second.bandList.map(b=>b.label).join(' – ')+` (${second.bandList.length} полос)`,'']);
  }
  rows.push(['Введённое сопротивление',s.target,'Ом']);
  rows.push(['Ряд E',`${s.series}${s.seriesRaw==='auto'?` — автоматически по допуску ±${fm(s.tol,2)} %`:' — выбран вручную'}`,'']);
  rows.push(['Значащих цифр',s.sig===3?'3':'2','']);
  if(s.bands===6)rows.push(['ТКС (6-я полоса)',s.tcr,'ppm/°C']);
  if(s.bands<5&&['E48','E96'].includes(s.series))rows.push(['Ограничение разрядности',`${s.bands} полосы кодируют только 2 значащие цифры; значения ряда ${s.series} с тремя цифрами не представимы и исключены из подбора. Для ряда ${s.series} используйте 5–6 полос.`,'','warn']);
  rows.push(['Нормативная основа','ГОСТ IEC 60062-2014, разд. 3–4 (цветовой код); ГОСТ 28883-90; ряды E — ГОСТ 28884 / IEC 60063','']);
  return rows;
 },
 th:'Цветовой код постоянных резисторов — по ГОСТ IEC 60062-2014 (разд. 3, табл. 1) и ГОСТ 28883-90: цвета значащих цифр 0…9 (чёрный…белый), множители от серебряного ×0,01 до белого ×10⁹, допуски: оранжевый ±0,05 %, фиолетовый ±0,1 %, синий ±0,25 %, зелёный ±0,5 %, коричневый ±1 %, красный ±2 %, золотой ±5 %, серебряный ±10 %, отсутствие полосы ±20 %. В некоторых справочниках встречается серый ±0,05 % — в ГОСТ IEC 60062-2014 серый допуск не нормирован, поэтому без документации изготовителя он не применяется. 3 полосы: две значащие цифры и множитель, допуск ±20 % без полосы. 4 полосы: две цифры, множитель, допуск. 5 полос: три цифры, множитель, допуск. 6 полос: к пяти полосам добавляется ТКС (чёрный 250, коричневый 100, красный 50, оранжевый 15, жёлтый 25, зелёный 20, синий 10, фиолетовый 5, серый 1 ppm/°C); по ГОСТ ТКС применяется с тремя значащими цифрами, 6-я полоса шире остальных или прерывистая. В режиме «Номинал → цвета» вводятся 10 кОм, 10k, 4K7, 1R0 или число с единицей Ом/кОм/МОм; ряд E выбирается автоматически по допуску (20 % → E6, 10 % → E12, 5 % → E24, 2 % → E48, ≤1 % → E96) или вручную, и показываются два ближайших стандартных номинала по относительной ошибке |R−Rвх|/Rвх. Если введённое значение не попадает точно, результат помечается предупреждением; для ряда E48/E96 с 3–4 полосами представимы только двухзначные номиналы. Все проверки рекомендательные и не блокируют расчёт.',
 t:[[{},0,1000,.001],[{bands:5,a:1,b:0,c:0,m:100,tol:1},0,10000,.001],[{bands:6,a:1,b:0,c:0,m:100,tol:1,tcr:50},0,10000,.001],[{bands:3,a:4,b:7,m:100,tol:5},0,4700,.001],[{mode:'encode',bands:4,value:'4.7k',unit:'Ом',series:'auto',tol:5},0,4700,.001],[{mode:'encode',bands:5,value:'10 кОм',unit:'кОм',series:'auto',tol:1},0,10000,.001],[{mode:'encode',bands:4,value:'4.6k',unit:'Ом',series:'E24',tol:5},0,4700,.001]]},
{id:'combo',s:'el',n:'Последовательное и параллельное соединение R, L, C',y:'параллельное последовательное соединение резисторов конденсаторов индуктивностей общее сопротивление ёмкость мощность активная реактивная',
 f:[['t','Тип элементов','r','',[['r','Резисторы R'],['l','Индуктивности L'],['c','Конденсаторы C']]],['list','Номиналы через пробел (в одних единицах)','100 220 330','','t'],['U','Действующее напряжение источника',230,'В'],['f','Частота для L/C',50,'Гц']],
 fn(v){const a=String(v.list).split(/[\s;]+/).map(x=>Number(String(x).replace(',','.'))).filter(x=>Number.isFinite(x)&&x>0);if(!a.length)return[['Ошибка','Введите положительные номиналы через пробел','','bad']];if(!Number.isFinite(v.U)||v.U<0||!Number.isFinite(v.f)||v.f<=0)return[['Ошибка','Напряжение должно быть ≥ 0, частота > 0','','bad']];const sum=a.reduce((p,x)=>p+x,0),rec=1/a.reduce((p,x)=>p+1/x,0),kind=v.t,series=kind==='c'?rec:sum,parallel=kind==='c'?sum:rec;let rows=[['Эквивалентное соединение последовательно',series,kind==='r'?'Ом':kind==='l'?'Гн':'Ф'],['Эквивалентное соединение параллельно',parallel,kind==='r'?'Ом':kind==='l'?'Гн':'Ф'],['Количество элементов',a.length,'шт']];if(kind==='r'){if(series>0&&parallel>0)rows.push(['Активная мощность при последовательном соединении P = U²/Rэкв',v.U*v.U/series,'Вт'],['Ток при последовательном соединении I = U/Rэкв',v.U/series,'А'],['Активная мощность при параллельном соединении P = U²/Rэкв',v.U*v.U/parallel,'Вт'],['Ток при параллельном соединении I = U/Rэкв',v.U/parallel,'А'])}else{const w=2*Math.PI*v.f,X=kind==='l'?w*series:1/(w*series),Xp=kind==='l'?w*parallel:1/(w*parallel),qS=v.U*v.U/X,qP=v.U*v.U/Xp;rows.push(['Частота',v.f,'Гц'],['Реактивное сопротивление X для последовательной эквивалентной цепи',X,'Ом'],['Реактивная мощность |Q| последовательной цепи (идеальные элементы)',qS,'вар'],['Реактивное сопротивление X для параллельной эквивалентной цепи',Xp,'Ом'],['Реактивная мощность |Q| параллельной цепи (идеальные элементы)',qP,'вар'],['Активная мощность идеальной L/C',0,'Вт','warn'],['Ограничение','Расчёт предполагает идеальные L и C без потерь, паразитных параметров и резонансного взаимодействия; реальная активная мощность определяется потерями и ESR/сопротивлением обмотки.','','warn'])}return rows},
 th:'Для R: P=U²/Rэкв и I=U/Rэкв. Для идеальной индуктивности X_L=2πfL и |Q|=U²/X_L; для идеального конденсатора X_C=1/(2πfC) и |Q|=U²/X_C. Реактивная мощность L и C имеет противоположный знак (индуктивная/ёмкостная). Номиналы в одном типе соединения должны быть в одинаковых единицах. Для L/C мощность считается на заданной частоте по эквивалентному реактивному сопротивлению.',
 t:[[{list:'100 100',U:10},0,200,.001],[{list:'100 100',U:10},1,50,.001],[{t:'c',list:'10 10',U:10},0,5,.001],[{t:'c',list:'10 10',U:10},1,20,.001],[{t:'r',list:'100 100',U:10},3,.5,.001],[{t:'r',list:'100 100',U:10},5,2,.001]]},
{id:'zener',s:'el',n:'Стабилитрон: токоограничивающий резистор',y:'стабилитрон стабилизатор параметрический резистор диод',
 f:[['U','Входное напряжение',12,'В'],['Uz','Напряжение стабилизации',5.1,'В'],['In','Ток нагрузки (максимум)',20,'мА'],['Iz','Минимальный ток стабилитрона',5,'мА'],['Pz','Допустимая мощность стабилитрона',.5,'Вт']],
 fn(v){
  const R=(v.U-v.Uz)/((v.In+v.Iz)/1000),PR=(v.U-v.Uz)**2/R,Pz=v.Uz*(v.U-v.Uz)/R,pReq=PR*2,std=[0.125,0.25,0.5,1,2,3,5,10,15,20,25,50,100],rec=std.find(x=>x>=pReq),pzOk=Pz<=v.Pz,zStatus=pzOk?(Pz>.7*v.Pz?'warn':'ok'):'bad',below=std.filter(x=>x<pReq);
  return[['Резистор',R,'Ом'],['Мощность резистора (взять ×2)',PR,'Вт'],['Мощность стабилитрона при отключённой нагрузке',Pz,'Вт',zStatus],['Требуемая мощность резистора с запасом ×2',pReq,'Вт'],['Рекомендуемый стандартный номинал мощности резистора',rec===undefined?'> 100 Вт — по каталогу':rec,'Вт',rec===undefined?'warn':'ok'],['Отклонённые меньшие стандартные мощности',below.length?below.slice(-3).map(x=>fm(x,3)+' Вт').join(', ')+' < '+fm(pReq,3)+' Вт':'нет',''],['Причина выбора/проверки',`R = (U − Uz)/(Iн + Iз) = (${fm(v.U,2)} − ${fm(v.Uz,2)}) В / ${fm(v.In+v.Iz,2)} мА = ${fm(R,2)} Ом. Расчётная мощность резистора ${fm(PR,3)} Вт; с запасом ×2 требуется ${fm(pReq,3)} Вт, рекомендуется ближайший стандартный номинал ${rec===undefined?'выше 100 Вт':fm(rec,3)+' Вт'} (меньшие мощности ниже требуемой). Мощность стабилитрона при отключённой нагрузке ${fm(Pz,3)} Вт ${pzOk?'не превышает':'превышает'} допустимые ${fm(v.Pz,2)} Вт.`,'',zStatus]];
},
 th:'R = (Uвх − Uст)/(Iн + Iст.мин). Стабилитрон включается в обратном направлении (катод к плюсу). Худший случай для стабилитрона: нагрузка отключена и весь ток идёт через него.',
 t:[[{},0,276,.01],[{},2,.1275,.001]]},
{id:'bridge',s:'el',n:'Диодный мост и фильтр: напряжение, ёмкость, диоды',y:'диодный мост выпрямитель конденсатор фильтр пульсации диод',
 f:[['U','Переменное напряжение (действующее)',12,'В'],['Ud','Падение на диоде',.7,'В'],['I','Ток нагрузки',1,'А'],['f','Частота сети',50,'Гц'],['dU','Допустимая пульсация',1,'В']],
 fn(v){
  const C=v.I/(2*v.f*v.dU)*1e6,Idiode=v.I,Ur=1.5*Math.SQRT2*v.U;
  return[['Напряжение после моста и фильтра (без нагрузки)',Math.SQRT2*v.U-2*v.Ud,'В'],['Ёмкость фильтра',C,'мкФ'],['Средний ток каждого диода',v.I/2,'А'],['Ток диода не менее (запас ×2)',v.I,'А'],['Обратное напряжение диодов не менее',Ur,'В'],['Отклонённые меньшие ёмкости',`Меньше ${fm(C,1)} мкФ при ${v.I} А, ${v.f} Гц дадут пульсацию больше ${v.dU} В`,''],['Причина выбора ёмкости фильтра',`C = I/(2·f·ΔU) = ${fm(v.I,2)}/(2·${fm(v.f,2)}·${fm(v.dU,2)}) = ${fm(C,2)} мкФ. Меньшая ёмкость не обеспечит заданную пульсацию ${v.dU} В; по каталогу выбирают ближайший стандартный номинал не меньше расчётного.`,'','ok'],['Причина выбора диодов',`Средний ток диода ${fm(v.I/2,3)} А, с запасом ×2 требуется ток диода не менее ${Idiode} А; обратное напряжение не менее 1,5·√2·U = ${fm(Ur,2)} В. Меньшие значения не проходят по току или напряжению.`,'','ok']];
},
 th:'Uпик = √2·Uac − 2·Uпр; C = I/(2·f·ΔU) для двухполупериодного выпрямления. К выводам «~» подключается переменное напряжение, «+» и «−» выход; фильтрующий конденсатор параллельно выходу с соблюдением полярности.',
 t:[[{},0,15.57,.01],[{},1,10000,1]]},
{id:'mov',s:'prot',n:'Варистор: выбор по напряжению сети',y:'варистор защита от перенапряжения mov импульсные помехи подбор',
 f:[['U','Номинальное напряжение сети',230,'В'],['tol','Допустимое превышение сети',10,'%']],
 fn(v){
  const Um=v.U*(1+v.tol/100),p=MOVS.find(x=>x>=Um);
  if(!p)return[['Напряжение выше каталога','','','bad']];
  const v1=p/.64,e=Math.floor(Math.log10(v1))-1,code=String(Math.round(v1/10**e))+e,lower=MOVS.filter(x=>x<Um);
  return[['Максимальное напряжение сети',Um,'В'],['Варистор: Vac не менее',p,'В AC'],['Классификационное V1мА, около',v1,'В'],['Код для маркировки вида 14D…K',code,''],['Отклонённые меньшие номиналы MOV',lower.length?lower.slice(-3).join(', ')+' В AC < '+fm(Um,1)+' В':'нет',''],['Причина выбора варистора',`Максимальное длительное напряжение сети U·(1+tol/100) = ${fm(v.U,2)}·(1+${fm(v.tol,2)}/100) = ${fm(Um,1)} В. Выбран первый номинал Vac из ряда MOV ≥ этого значения: ${fm(p,1)} В AC (меньшие ${lower.length?lower.slice(-3).join(', ')+' В AC и ниже':'номиналы отсутствуют'} не обеспечивают требуемый запас). Проверить импульсную энергию, ток и термопредохранитель по каталогу.`,'','ok']];
},
 th:'Vac варистора должно быть не меньше максимального длительного напряжения сети. Для сети 230 В типичен вариант 275 В AC (например 14D431K). Подключается параллельно нагрузке после предохранителя; для защиты от перегрева нужен термопредохранитель. При длительном повышении напряжения (обрыв нуля) варистор может выйти из строя.',
 t:[[{},1,275,.001],[{},3,'431']]},
{id:'movcode',s:'el',n:'Маркировка варистора: код → напряжения',y:'варистор маркировка 14d471k 471 напряжение классификационное',
 f:[['code','Маркировка','14D471K','','t']],
 fn(v){const m=(String(v.code).match(/\d{3}(?=\D*$)/)||[])[0];if(!m)return[['Не найден трёхзначный код','пример: 14D471K или 471','','bad']];const V=+m.slice(0,2)*10**+m[2];return[['Классификационное V1мА',V,'В'],['Допустимое переменное Vac, около',.64*V,'В'],['Допустимое постоянное Vdc, около',.82*V,'В']]},
 th:'Код: две цифры и множитель, 471 = 47·10¹ = 470 В. Допустимые Vac ≈ 0,64·V и Vdc ≈ 0,82·V (уточняйте по документации производителя). В полной маркировке 14 — диаметр диска в мм, D — дисковый, последняя буква — допуск (K = ±10 %).',
 t:[[{},0,470,.001],[{},1,300.8,.1],[{},2,385.4,.1],[{code:'471'},0,470,.001]]},
{id:'smdr',s:'el',n:'SMD-резистор: код → сопротивление',y:'smd резистор код 103 4r7 eia-96 маркировка 01c',
 f:[['code','Код на корпусе','103','','t']],
 fn(v){const c=String(v.code).trim();let R=NaN,m;if(/^\d{3,4}$/.test(c))R=+c.slice(0,-1)*10**+c.slice(-1);else if(/^\d*r\d*$/i.test(c)&&c.length>1)R=N(c.replace(/r/i,'.'));else if(m=c.match(/^(\d{2})([a-z])$/i)){const k={Z:.001,Y:.01,R:.01,X:.1,S:.1,A:1,B:10,H:10,C:100,D:1e3,E:1e4,F:1e5}[m[2].toUpperCase()],i=+m[1];if(k&&i>=1&&i<=96)R=E96[i-1]*k}
  if(!isFinite(R))return[['Код не распознан','3–4 цифры, 4R7 или EIA-96 (например 01C)','','bad']];return[['Сопротивление',R,'Ом'],['В кратных единицах',eng(R),'']]},
 th:'3–4 цифры: последняя цифра множитель (103 = 10 кОм, 1002 = 10 кОм). R вместо запятой: 4R7 = 4,7 Ом. EIA-96: две цифры номера из ряда E96 и буква множителя (01C = 100·100 = 10 кОм, 68X = 499·0,1 ≈ 49,9 Ом).',
 t:[[{},0,10000,.001],[{code:'01C'},0,10000,.001],[{code:'4R7'},0,4.7,.001],[{code:'1002'},0,10000,.001]]},
{id:'cap_marking',s:'el',w:1,thInNormative:true,n:'Маркировка конденсатора: код ↔ ёмкость, допуск и напряжение',y:'конденсатор маркировка код 104 1004 472 4n7 3n3 6p8 0.1uf 100nf ёмкость допуск f g j k m буква допуска напряжение запас 20 50 гост iec 60062 28883 цветовая маркировка',
 f:[
 ['mode','Режим','decode','',[['decode','Маркировка → ёмкость'],['encode','Ёмкость → код маркировки'],['color_decode','Цветовая маркировка → ёмкость (справочно)'],['color_encode','Ёмкость → цветовая маркировка (справочно)']]],
 ['marking','Маркировка (104, 1004, 4n7, 0.1µF, 100 nF)','104','','t'],
 ['value','Ёмкость (например: 100 нФ, 0.1µF, 4µ7)','100 нФ','','t'],
 ['unit','Единица для числа без буквы','nF','',CAP_UNIT_OPTIONS],
 ['tol','Буква допуска','K','',CAP_TOL_OPTIONS],
 ['voltCode','Буквенный код напряжения по ГОСТ 28883-90','','',CAP_VOLT_OPTIONS],
 ['ca','Цвет первой значащей цифры A','brown','',CAP_COLOR_DIGIT_OPTIONS],
 ['cb','Цвет второй значащей цифры B','black','',CAP_COLOR_DIGIT_OPTIONS],
 ['cm','Цвет множителя D','yellow','',CAP_COLOR_MULT_OPTIONS],
 ['ct','Цвет допуска T','gold','',CAP_COLOR_TOL_OPTIONS],
 ['ctc','Цвет температурного коэффициента TC','','',CAP_COLOR_TC_OPTIONS],
 ['workingV','Рабочее напряжение цепи',12,'В']
 ],
 show:{
  marking:{field:'mode',equals:'decode'},
  value:{field:'mode',in:['encode','color_encode']},
  unit:{field:'mode',in:['encode','color_encode']},
  tol:{field:'mode',in:['decode','encode']},
  voltCode:{field:'mode',equals:'decode'},
  ca:{field:'mode',equals:'color_decode'},
  cb:{field:'mode',equals:'color_decode'},
  cm:{field:'mode',equals:'color_decode'},
  ct:{field:'mode',in:['color_decode','color_encode']},
  ctc:{field:'mode',in:['color_decode','color_encode']}
 },
 preview:capColorPreview,
 advice:()=>CAP_COLOR_ADVICE,
 fn(v){
  const mode=v.mode===undefined||v.mode===null||v.mode===''?'decode':String(v.mode);
  if(!['decode','encode','color_decode','color_encode'].includes(mode))return[['Ошибка ввода','Неизвестный режим. Выберите один из вариантов списка.','','bad']];
  const workingV=cpNum(v.workingV===undefined?12:v.workingV);
  if(!(Number.isFinite(workingV)&&workingV>0&&workingV<=1e6))return[['Ошибка ввода','Рабочее напряжение цепи должно быть положительным числом не более 1 000 000 В.','','bad']];
  if(mode==='color_decode'){
   const s=capColorDecodeState(v);if(!s.ok)return[['Ошибка ввода',s.error,'','bad']];
   const rows=[
    ['Ёмкость',s.pF,'пФ','ok'],
    ['Ёмкость (наглядно)',cpFormatCap(s.pF),''],
    ['Цветовая маркировка',s.bandList.map(b=>`${b.role}: ${b.label}`).join(', ')+` (${s.bandList.length} полос)`,''],
    ['Тип записи','цветовая маркировка конденсатора (справочно)','']
   ];
   if(s.tolerance){
    if(s.tolerance.kind==='percent'){
     rows.push(['Допуск',s.tolerance.label,'']);
     rows.push(['Диапазон ёмкости по допуску',`${cpFormatCap(s.pF*(1-s.tolerance.valuePct/100))}…${cpFormatCap(s.pF*(1+s.tolerance.valuePct/100))}`,'']);
    }else if(s.tolerance.kind==='fixed'){
     rows.push(['Допуск',s.tolerance.label,'']);
     rows.push(['Диапазон ёмкости по допуску',`${cpFormatCap(Math.max(0,s.pF-s.tolerance.valuePf))}…${cpFormatCap(s.pF+s.tolerance.valuePf)}`,'']);
    }else rows.push(['Допуск',s.tolerance.label,'','warn']);
   }else rows.push(['Допуск','полоса допуска не выбрана','']);
   if(s.tc)rows.push(['Температурный коэффициент',s.tc.label,'']);
   rows.push(['Статус цветовой маркировки','Справочная расшифровка по одной из распространённых таблиц. Единого стандарта цветовой маркировки конденсаторов нет, источники расходятся; проверьте паспорт серии и измерьте ёмкость.','','warn']);
   rows.push(['Нормативная основа','Цветовой код конденсаторов не входит в ГОСТ IEC 60062-2014 и ГОСТ 28883-90 (там цветовой код только для постоянных резисторов); таблица справочная, не нормативная.','']);
   rows.push(...cpVoltageRows(workingV,undefined,''));
   return rows;
  }
  if(mode==='color_encode'){
   const s=capColorEncodeState(v);if(!s.ok)return[['Ошибка ввода',s.error,'','bad']];
   const first=s.nearest[0],second=s.nearest[1],rows=[];
   rows.push(['Ближайшая ёмкость по цветовому коду №1',first.value,'пФ',first.rel<1e-9?'ok':'warn']);
   rows.push(['Отклонение от введённого значения №1 (по модулю)',first.rel*100,'%',first.rel<1e-9?'ok':'warn']);
   rows.push(['Цветовая маркировка №1',first.bandList.map(b=>`${b.role}: ${b.label}`).join(', ')+` (${first.bandList.length} полос)`,'']);
   if(second){
    rows.push(['Ближайшая ёмкость по цветовому коду №2',second.value,'пФ']);
    rows.push(['Отклонение от введённого значения №2 (по модулю)',second.rel*100,'%']);
    rows.push(['Цветовая маркировка №2',second.bandList.map(b=>`${b.role}: ${b.label}`).join(', ')+` (${second.bandList.length} полос)`,'']);
   }
   rows.push(['Введённая ёмкость',s.pF,'пФ']);
   rows.push(['Тип записи','цветовая маркировка конденсатора (справочно): две значащие цифры и множитель'+(first.bandList.length>3?'; допуск/ТКС — по выбранным цветам':''),'']);
   if(first.tolerance){
    if(first.tolerance.kind==='percent')rows.push(['Допуск',first.tolerance.label,'']);
    else if(first.tolerance.kind==='fixed')rows.push(['Допуск',first.tolerance.label,'']);
    else rows.push(['Допуск',first.tolerance.label,'','warn']);
   }else rows.push(['Допуск','полоса допуска не выбрана','']);
   if(first.tc)rows.push(['Температурный коэффициент',first.tc.label,'']);
   rows.push(['Ограничение таблицы','Для множителей ×0,1 и ×0,01 в справочной таблице есть цветовые дубли (золотой/белый и серебряный/серый); в обратном переводе используются золотой и серебряный.','']);
   rows.push(['Статус цветовой маркировки','Справочный расчёт по одной из распространённых таблиц. Единого стандарта цветовой маркировки конденсаторов нет, источники расходятся; проверьте паспорт серии и измерьте ёмкость.','','warn']);
   rows.push(['Нормативная основа','Цветовой код конденсаторов не входит в ГОСТ IEC 60062-2014 и ГОСТ 28883-90 (там цветовой код только для постоянных резисторов); таблица справочная, не нормативная.','']);
   rows.push(...cpVoltageRows(workingV,undefined,''));
   return rows;
  }
  const tolKey=v.tol===undefined?'K':String(v.tol);
  if(tolKey!==''&&!Object.prototype.hasOwnProperty.call(CAP_TOLERANCES,tolKey))return[['Ошибка ввода','Выберите букву допуска из таблицы ГОСТ IEC 60062-2014.','','bad']];
  const tol=tolKey?CAP_TOLERANCES[tolKey]:null;
  if(mode==='decode'){
   const voltCode=v.voltCode===undefined?'':String(v.voltCode);
   if(voltCode!==''&&!Object.prototype.hasOwnProperty.call(CAP_VOLT_LETTERS,voltCode))return[['Ошибка ввода','Выберите буквенный код напряжения из таблицы ГОСТ 28883-90.','','bad']];
   const parsed=cpParseMarking(v.marking,tolKey);
   if(!parsed.ok)return[['Ошибка ввода',parsed.error,'','bad']];
   const pF=parsed.pF;
   if(!(pF>0)||!Number.isFinite(pF))return[['Ошибка ввода','Не удалось получить положительную ёмкость.','','bad']];
   const c3=cpCode3(pF),c4=cpCode4(pF),rows=[
    ['Ёмкость',pF,'пФ','ok'],
    ['Ёмкость (наглядно)',cpFormatCap(pF),''],
    ['Тип записи',parsed.kind,''],
    ['Допуск',parsed.tolKey?`${parsed.tolKey} ${CAP_TOLERANCES[parsed.tolKey].label}${parsed.tolFromMarking?' (из маркировки)':' (выбрано полем)'}`:'не указана','']
   ];
   if(tol){const lo=pF*(1-tol.minus/100),hi=pF*(1+tol.plus/100);rows.push(['Диапазон ёмкости по допуску',`${cpFormatCap(lo)}…${cpFormatCap(hi)}`,'']);}
   if(pF<10&&['B','C','D','F','G'].includes(parsed.tolKey))rows.push(['Допуск <10 пФ по ГОСТ','Для ёмкости ниже 10 пФ буквы B/C/D/F/G по ГОСТ IEC 60062-2014 (табл. 8) обозначают фиксированный допуск ±0,1/0,25/0,5/1/2 пФ, а не проценты; проверьте паспорт конкретной серии.','']);
   rows.push(['Код 3 знаков (справочно)',c3.ok?c3.code:'не применим','']);
   rows.push(['Код 4 знака (справочно)',c4.ok?c4.code:'не применим','']);
   rows.push(['Код по ГОСТ IEC 60062-2014 (буквенно-цифровой)',cpLetterCode(pF)+(parsed.tolKey||''),'']);
   const ratedV=parsed.voltageFound?parsed.ratedV:(voltCode?CAP_VOLT_LETTERS[voltCode]:null);
   const ratedSource=parsed.voltageFound?'из маркировки':(voltCode?`буквенный код ${voltCode}`:'');
   if(parsed.voltageFound&&voltCode){const codeV=CAP_VOLT_LETTERS[voltCode];if(Math.abs(codeV-parsed.ratedV)>1e-9)rows.push(['Расхождение напряжения',`В маркировке указано ${fm(parsed.ratedV,3)} В, а выбранный буквенный код ${voltCode} соответствует ${fm(codeV,3)} В; принято значение из маркировки.`,'','warn']);}
   rows.push(...cpVoltageRows(workingV,ratedV,ratedSource));
   rows.push(['Нормативная основа',CAP_NORM_BASIS,'']);
   return rows;
  }
  const unit=v.unit===undefined?'nF':String(v.unit);
  if(!['pF','nF','uF','mF','F'].includes(unit))return[['Ошибка ввода','Выберите единицу ёмкости: пФ, нФ, мкФ, мФ или Ф.','','bad']];
  const parsed=cpParseCapacitance(v.value,unit);
  if(!parsed.ok)return[['Ошибка ввода',parsed.error,'','bad']];
  const pF=parsed.pF;
  if(!(pF>0)||!Number.isFinite(pF)||pF>1e18)return[['Ошибка ввода','Ёмкость должна быть положительным конечным числом.','','bad']];
  const c3=cpCode3(pF),c4=cpCode4(pF),letter=cpLetterCode(pF);
  const rows=[['Ёмкость',pF,'пФ','ok'],['Ёмкость (наглядно)',cpFormatCap(pF),'']];
  if(c3.ok){
   rows.push(['Код 3 знаков (AB×10^C пФ)',c3.code,'',c3.exact?'ok':'warn']);
   rows.push(['Ёмкость по 3-значному коду',c3.encoded,'пФ']);
   if(!c3.exact)rows.push(['Отклонение 3-значного кода от введённой ёмкости',c3.rel*100,'%','warn']);
  }else rows.push(['Код 3 знаков (AB×10^C пФ)','не применим: '+c3.reason,'']);
  if(c4.ok){
   rows.push(['Код 4 знака (ABC×10^D пФ)',c4.code,'',c4.exact?'ok':'warn']);
   rows.push(['Ёмкость по 4-значному коду',c4.encoded,'пФ']);
   if(!c4.exact)rows.push(['Отклонение 4-значного кода от введённой ёмкости',c4.rel*100,'%','warn']);
  }else rows.push(['Код 4 знака (ABC×10^D пФ)','не применим: '+c4.reason,'']);
  rows.push(['Код по ГОСТ IEC 60062-2014 (буквенно-цифровой)',letter,'']);
  rows.push(['Маркировка по ГОСТ с буквой допуска',letter+(tolKey||''),'']);
  rows.push(['Допуск',tol?`${tolKey} ${tol.label}`:'не указана','']);
  if(c3.ok)rows.push(['Практическая маркировка с допуском (3 знака)',c3.code+(tolKey||''),'']);
  if(c4.ok)rows.push(['Практическая маркировка с допуском (4 знака)',c4.code+(tolKey||''),'']);
  if(pF<10&&['B','C','D','F','G'].includes(tolKey))rows.push(['Допуск <10 пФ по ГОСТ','Для ёмкости ниже 10 пФ буквы B/C/D/F/G по ГОСТ IEC 60062-2014 (табл. 8) обозначают фиксированный допуск ±0,1/0,25/0,5/1/2 пФ, а не проценты; проверьте паспорт конкретной серии.','']);
  rows.push(...cpVoltageRows(workingV,undefined,''));
  rows.push(['Нормативная основа',CAP_NORM_BASIS,'']);
  return rows;
 },
 th:'Буквенно-цифровая запись ёмкости и буквы допусков — по ГОСТ IEC 60062-2014 (разд. 4–5) и ГОСТ 28883-90: буквы p, n, µ, m, F заменяют десятичную точку и обозначают пФ, нФ, мкФ, мФ и Ф (4n7 = 4,7 нФ, 3n3 = 3,3 нФ, 6p8 = 6,8 пФ, 1µ0 = 1 мкФ). Буквы симметричных допусков: B ±0,1 %, C ±0,25 %, D ±0,5 %, F ±1 %, G ±2 %, H ±3 %, J ±5 %, K ±10 %, M ±20 %, N ±30 %; для ёмкости <10 пФ по табл. 8 ГОСТ IEC 60062-2014 буквы B/C/D/F/G обозначают фиксированные ±0,1/0,25/0,5/1/2 пФ. Для справки поддержаны несимметричные допуски Q/T/S/Z. Распространённые 3- и 4-значные цифровые коды (104 = 10·10⁴ пФ = 100 нФ, 1004 = 100·10⁴ пФ = 1 мкФ; 4n7 = 4,7 нФ, 0.1µF = 100 нФ) — практическая маркировка; в ГОСТ IEC 60062-2014 как отдельная система они не описаны, поэтому в результате показываются оба цифровых кода и буквенный код по ГОСТ. Буквенные коды напряжения по ГОСТ 28883-90 (табл. 8): I 1 В, R 1,6 В, M 2,5 В, A 3,2 В, C 4 В, B 6,3 В, D 10 В, E 16 В, F 20 В, G 25 В, H 32 В, S 40 В, J 50 В, K 63 В, L 80 В, N 100 В, P 125 В, Q 160 В, Z 200 В, W 250 В, X 315 В, T 350 В, Y 400 В, U 450 В, V 500 В. Напряжение также разбирается из записи вида 50V/50 В; рекомендуется номинал с запасом 20–50 % выше рабочего напряжения, проверка мягкая и не блокирует расчёт. Цветовая маркировка конденсаторов не унифицирована: в ГОСТ IEC 60062-2014 и ГОСТ 28883-90 цветовой код предусмотрен только для постоянных резисторов, а справочные таблицы разных источников расходятся. В режимах «Цветовая маркировка → ёмкость (справочно)» и «Ёмкость → цветовая маркировка (справочно)» используется 5-полосная справочная система: A и B — две значащие цифры, D — множитель, T — допуск (>10 пФ в процентах, <10 пФ — в пФ), TC — температурный коэффициент; для множителей ×0,1/×0,01 в таблице есть дубли цветов (золотой/белый, серебряный/серый), в обратном переводе используются золотой и серебряный. Результат цветового режима помечается предупреждением: это ориентир, а не норматив; для ответственных цепей проверяйте паспорт серии и измеряйте ёмкость.',
 t:[[{},0,100000,.001],[{marking:'1004'},0,1000000,.001],[{marking:'4n7'},0,4700,.001],[{marking:'0.1µF'},0,100000,.001],[{marking:'3n3'},0,3300,.001],[{marking:'6p8'},0,6.8,.001],[{marking:'104K 50V',workingV:12},0,100000,.001],[{mode:'encode',value:'100 нФ',unit:'nF'},2,'104'],[{mode:'encode',value:'100 нФ',unit:'nF'},4,'1003'],[{mode:'encode',value:'4.7 нФ',unit:'nF'},2,'472'],[{mode:'encode',value:'6p8',unit:'pF'},4,'6p8'],[{mode:'encode',value:'6p8',unit:'pF',tol:'G'},5,'6p8G'],[{mode:'color_decode'},0,100000,.001],[{mode:'color_decode',ca:'red',cb:'red',cm:'orange',ct:'',ctc:'brown'},0,22000,.001],[{mode:'color_encode',value:'100 нФ',unit:'nF',ct:'gold'},0,100000,.001],[{mode:'color_encode',value:'4.7 нФ',unit:'nF',ct:'gold'},0,4700,.001]]}
,{id:'indcol',s:'el',thInNormative:true,n:'Индуктивность с цветовой маркировкой: цвет ↔ номинал',y:'индуктивность цветовая маркировка катушка дроссель полосы мкгн обратный подбор 4r7 100uh 4.7 мгн',
 f:[
 ['mode','Режим','decode','',[['decode','Цвет → индуктивность'],['encode','Индуктивность → цвета']]],
 ['bands','Число полос',4,'',[[3,'3 полосы (2 цифры + множитель, ±20 %)'],[4,'4 полосы (2 цифры + множитель + допуск)']]],
 ['value','Индуктивность (например: 100 мкГн, 100u, 4R7, 4.7 мГн)','100 мкГн','','t'],
 ['unit','Единица для числа без буквы','мкГн','',IND_UNIT_OPTIONS],
 ['a','Полоса 1',4,'',DG],
 ['b','Полоса 2',7,'',DG],
 ['m','Множитель',10,'',IND_MULT_OPTIONS],
 ['tol','Допуск',10,'',IND_TOL_OPTIONS]
 ],
 show:{
  value:{field:'mode',equals:'encode'},unit:{field:'mode',equals:'encode'},
  a:{field:'mode',equals:'decode'},b:{field:'mode',equals:'decode'},m:{field:'mode',equals:'decode'},
  tol:[{field:'mode',in:['decode','encode']},{field:'bands',notEquals:'3'}]
 },
 preview:indPreview,
 advice:()=>IND_COLOR_ADVICE,
 fn(v){
  const mode=indModeOf(v);
  if(!mode)return[['Ошибка ввода','Неизвестный режим. Выберите «Цвет → индуктивность» или «Индуктивность → цвета».','','bad']];
  if(mode==='decode'){
   const s=indDecodeState(v);if(!s.ok)return[['Ошибка ввода',s.error,'','bad']];
   const tolText=s.bands===3?'±20 % (без полосы допуска)':`±${s.tol} %`;
   return [
    ['Индуктивность',indFormat(s.uH),''],
    ['В микрогенри',s.uH,'мкГн'],
    ['Диапазон по допуску',`${indFormat(s.uH*(1-s.tol/100))}…${indFormat(s.uH*(1+s.tol/100))}`,''],
    ['Допуск',tolText,''],
    ['Число полос',s.bands,''],
    ['Цветовая маркировка',s.bandList.map(b=>b.label).join(' – ')+` (${s.bandList.length} полосы)`,''],
    ['Справочная основа','Цветовой код индуктивностей — справочная практика; ГОСТ IEC 60062-2014 устанавливает цветовой код только для резисторов и конденсаторов. Проверяйте паспорт серии.','','warn']
   ];
  }
  const s=indEncodeState(v);if(!s.ok)return[['Ошибка ввода',s.error,'','bad']];
  const rows=[
   ['Индуктивность',indFormat(s.uH),''],
   ['В микрогенри',s.uH,'мкГн'],
   ['Целевое значение',indFormat(s.target),''],
   ['Допуск',`±${s.tol} %`,''],
   ['Число полос',s.bands,'']
  ];
  s.nearest.forEach((c,i)=>{rows.push([`Цветовая маркировка №${i+1}`,c.bandList.map(b=>b.label).join(' – ')+` (${c.bandList.length} полосы)`,'']);rows.push([`Отклонение от введённого значения №${i+1}`,c.rel*100,'%',c.exact?'ok':'warn']);});
  rows.push(['Справочная основа','Цветовой код индуктивностей — справочная практика; ГОСТ IEC 60062-2014 устанавливает цветовой код только для резисторов и конденсаторов. Проверяйте паспорт серии.','','warn']);
  return rows;
 },
 th:'Цветовая маркировка индуктивностей — справочная практика: обычно 3 или 4 полосы, две первые задают значащие цифры, третья — множитель (результат в мкГн), четвёртая — допуск (золотой ±5 %, серебряный ±10 %, чёрный ±20 %); для 3 полос допуск ±20 % без полосы. В большинстве таблиц для дросселей множители ×0,01…×10 000 (серебряный…жёлтый), цвета зелёный…белый используются только как цифры. У части дросселей широкая серебристая полоса в начале — признак индуктивности, а не полоса кода. ГОСТ IEC 60062-2014 нормирует цветовой код резисторов и конденсаторов; отдельного ГОСТ для цветового кода индуктивностей нет, поэтому результат справочный — сверяйте паспорт серии. SMD-код (101 = 100 мкГн, 4R7 = 4,7 мкГн) в этом инструменте не разбирается.',t:[[{},1,470,.001],[{mode:'encode',value:'100u',unit:'мкГн',tol:10},1,100,.001]]},
{id:'coax',s:'el',n:'Коаксиальный кабель: длины волн, потери, задержка',y:'коаксиальный кабель rg-58 rg-6 длина волны коэффициент укорочения затухание 50 75 ом антенна',
 f:[['f','Частота',100,'МГц'],['k','Коэффициент укорочения',.66,''],['L','Длина кабеля',10,'м'],['att','Затухание на этой частоте',7,'дБ/100 м']],
 fn(v){const l0=299.792458/v.f,lk=l0*v.k,loss=v.att*v.L/100;return[['Длина волны в воздухе',l0,'м'],['Длина волны в кабеле',lk,'м'],['Четвертьволновый отрезок',lk/4,'м'],['Полуволновый отрезок',lk/2,'м'],['Потери в кабеле',loss,'дБ',loss>3?'warn':'ok'],['Мощность на выходе',10**(-loss/10)*100,'%'],['Задержка сигнала',v.L/(v.k*.299792458),'нс']]},
 th:'λ = c/f, в кабеле λ·k. Типичные k: сплошной полиэтилен 0,66, вспененный 0,8–0,85, фторопласт 0,69. Затухание берите из документации на ваш кабель и частоту. Волновое сопротивление: 50 Ом для связи и измерений, 75 Ом для ТВ и видео.',
 t:[[{},2,.4947,.0005],[{},5,85.1,.1],[{},6,50.54,.05]]},
{id:'earth',s:'prot',n:'Заземлитель: сопротивление вертикального электрода',y:'заземление заземлитель стержень сопротивление растекания грунт контур количество электродов',
 f:[['rho','Удельное сопротивление грунта',100,'Ом·м'],['L','Длина электрода',3,'м'],['d','Диаметр электрода',16,'мм'],['N','Число электродов',1,''],['eta','Коэффициент использования (при N > 1)',.7,''],['tg','Целевое сопротивление',4,'Ом']],
 fn(v){const R1=v.rho/(2*Math.PI*v.L)*Math.log(4*v.L/(v.d/1000)),RN=v.N>1?R1/(v.N*v.eta):R1;return[['Один электрод',R1,'Ом'],['Группа из N электродов',RN,'Ом',RN>v.tg?'warn':'ok'],['Электродов для цели',Math.ceil(R1/(v.tg*v.eta)),'шт']]},
 th:'R = ρ/(2πL)·ln(4L/d) для стержня, верхний конец которого у поверхности грунта. Расстояние между электродами не меньше их длины. Грунт сильно меняет ρ (зимой и в засуху выше), поэтому ρ берут по измерению или справочнику с запасом. Итоговое сопротивление проверяется измерением.',
 t:[[{},0,35.12,.05],[{},2,13,.001]]},
{id:'loop',estimate:true,estimateFields:['U','Z','In','n','kz','loopType'],estimateAdvanced:['kz','loopType'],s:'prot',n:'Петля фаза-ноль: сработает ли автомат',y:'фаза ноль петля ток короткого замыкания автомат отключение zs проверка срабатывания',adv:['tReq','tTrip','zSource','zNote','zCalcBasis','deviceMaker','deviceModel','deviceNote','breakType','Icu','IkMax'],
 f:[['U','Фазное напряжение',230,'В'],['Z','Сопротивление петли фаза-ноль',.8,'Ом'],['In','Номинал автомата',16,'А'],['n','Кривая (верхняя граница расцепления)',10,'',[[5,'B (3–5·Iн)'],[10,'C (5–10·Iн)'],[20,'D (10–20·Iн)'],[14,'K (8–14·Iн)'],[3,'Z (2–3·Iн)']]],['kz','Коэффициент запаса к верхней границе (≥ 1)',1.1,''],['loopType','Тип петли','L-PE','',[['L-PE','L–PE — фаза–защитный проводник'],['L-N','L–N — фаза–нейтраль'],['L-PEN','L–PEN — фаза–совмещённый PEN']]],['tReq','Нормативное время отключения',0.4,'с'],['tTrip','Подтверждённое время отключения по кривой изготовителя','','с'],['zSource','Происхождение Z','unspecified','',[['unspecified','Не указано (принято как допущение)'],['project','Проект'],['calculation','Расчёт'],['measurement','Измерение'],['assumption','Допущение пользователя']]],['zNote','Документ / методика / прибор, точка и дата для Z','','','t'],['zCalcBasis','Исходные данные расчёта Z: длины, сечения, материал, соединения, режим сети','','','t'],['deviceMaker','Производитель проверяемого аппарата (необязательно)','','','t'],['deviceModel','Серия / модель проверяемого аппарата (необязательно)','','','t'],['deviceNote','Паспорт / маркировка / документ аппарата','','','t'],['breakType','Тип отключающей способности','icu','',[['icu','Icu — IEC 60947-2'],['icn','Icn — ГОСТ IEC 60898-1']]],['Icu','Отключающая способность Icu/Icn, кА (необязательно)','','кА','t'],['IkMax','Максимальный ожидаемый ток КЗ у аппарата, кА (необязательно)','','кА','t']],
 fn(v){
  if(v.calcMode==='estimate')return estimateLoop(v);
  const loopType=String(v.loopType||'L-PE');
  if(!['L-PE','L-N','L-PEN'].includes(loopType))return[['Ошибка ввода','Выберите тип петли: L–PE, L–N или L–PEN','','bad']];
  const zSource=String(v.zSource||'unspecified');
  if(!['unspecified','project','calculation','measurement','assumption'].includes(zSource))return[['Ошибка ввода','Выберите происхождение Z из списка','','bad']];
  const breakType=String(v.breakType||'icu');
  if(!['icu','icn'].includes(breakType))return[['Ошибка ввода','Выберите тип отключающей способности: Icu (IEC 60947-2) или Icn (ГОСТ IEC 60898-1)','','bad']];
  const U=Number(v.U),Z=Number(v.Z),In=Number(v.In),kz=Number(v.kz),curveN=Number(v.n);
  if(!Number.isFinite(U)||U<=0)return[['Ошибка ввода','Фазное напряжение должно быть положительным числом','','bad']];
  if(!Number.isFinite(Z)||Z<=0)return[['Ошибка ввода','Сопротивление петли должно быть положительным числом','','bad']];
  if(!Number.isFinite(In)||In<=0)return[['Ошибка ввода','Номинал автомата должен быть положительным числом','','bad']];
  if(!Number.isFinite(kz)||kz<1||kz>5)return[['Ошибка ввода','Коэффициент запаса должен быть в диапазоне 1…5: он повышает верхнюю границу расцепления; значение меньше 1 ослабляет проверку','','bad']];
  if(!Number.isFinite(curveN)||curveN<=0)return[['Ошибка ввода','Множитель кривой должен быть положительным числом','','bad']];
  const tReq=Number(v.tReq);
  if(!Number.isFinite(tReq)||tReq<=0)return[['Ошибка ввода','Нормативное время отключения должно быть положительным числом','','bad']];
  const rawTrip=v.tTrip,hasTrip=rawTrip!==''&&rawTrip!=null&&!(typeof rawTrip==='number'&&Number.isNaN(rawTrip)),tTrip=hasTrip?Number(rawTrip):null;
  if(hasTrip&&(!Number.isFinite(tTrip)||tTrip<=0))return[['Ошибка ввода','Подтверждённое время отключения должно быть положительным числом или оставьте поле пустым','','bad']];
  const readOpt=(raw)=>{const provided=raw!==''&&raw!=null&&!(typeof raw==='number'&&Number.isNaN(raw));if(!provided)return{provided:false,value:null,valid:true};const value=Number(raw);return{provided:true,value,valid:Number.isFinite(value)&&value>0};};
  const icuInput=readOpt(v.Icu),ikMaxInput=readOpt(v.IkMax);
  if(icuInput.provided&&!icuInput.valid)return[['Ошибка ввода','Отключающая способность Icu/Icn должна быть положительным числом или оставьте поле пустым','','bad']];
  if(ikMaxInput.provided&&!ikMaxInput.valid)return[['Ошибка ввода','Максимальный ожидаемый ток КЗ должен быть положительным числом или оставьте поле пустым','','bad']];
  const textOf=value=>value==null||Number.isNaN(value)?'':String(value).trim();
  const deviceMaker=textOf(v.deviceMaker),deviceModel=textOf(v.deviceModel),deviceNote=textOf(v.deviceNote),zNote=textOf(v.zNote),zCalcBasis=textOf(v.zCalcBasis);
  const normN=typeof window!=='undefined'&&window.EANormative?window.EANormative.tripMultiplier():null;
  if(normN!=null&&(!Number.isFinite(normN)||normN<1))return[['Ошибка ввода','Ручной множитель расцепления в настройках нормативного профиля должен быть ≥ 1: он повышает порог срабатывания','','bad']];
  const I=U/Z,n=normN||curveN,th=kz*n*In,ok=I>=th,rows=[ROW.result('Ток КЗ в рассматриваемой точке (по введённому Z)',I,'А','','protection.loop.fault_current'),ROW.result('Порог мгновенного расцепления с запасом',th,'А','','protection.loop.threshold'),ROW.result('Формула порога мгновенного расцепления',`Iпор = kz · n · Iн = ${fm(kz,2)} · ${fm(n,2)} · ${fm(In,2)} = ${fm(th,2)} А; kz ≥ 1 повышает верхнюю границу расцепления, kz = 1 — без дополнительного запаса.`,'','','protection.loop.threshold_formula'),...(normN?[ROW.result('Применённый ручной множитель расцепления',normN,'×Iном','warn','protection.loop.manual_multiplier')]:[]),ROW.result('Условие Iкз ≥ порога',ok?'выполняется':'не выполняется','',ok?'ok':'bad','protection.loop.condition'),ROW.result('Максимально допустимое сопротивление петли',U/th,'Ом','','protection.loop.max_z'),ROW.result('Тип проверяемой петли',loopType,'','','protection.loop.type')];
  const tripText=tTrip!==null?`${fm(tTrip,3)} с ≤ нормативного ${fm(tReq,2)} с — подтверждённое время отключения укладывается в норматив.`:`Время отключения не подтверждено: ${ok?'ток КЗ выше порога мгновенного расцепления — ожидается мгновенное срабатывание, но':'ток КЗ ниже порога мгновенного расцепления,'} точное время по паспортной кривой не проверено; введите подтверждённое время или проверьте по кривой изготовителя.`;
  const tripStatus=tTrip!==null?(tTrip<=tReq+1e-9?'ok':'bad'):'warn';
  rows.push(ROW.result('Нормативное время отключения',tReq,'с','','protection.loop.time_limit'),ROW.result('Проверка времени отключения',tripText,'',tripStatus,'protection.loop.time_check'));
  const sourceLabels={unspecified:'не указано — принято как допущение',project:'проект',calculation:'расчёт',measurement:'измерение',assumption:'допущение пользователя'};
  const meaningfulNote=zNote.length>=5&&!/^\d+$/.test(zNote);
  let provStatus='ok',provHint='';
  if(zSource==='unspecified'){provStatus='warn';provHint='';}
  else if(zSource==='assumption'){provStatus='warn';provHint='';}
  else if(zSource==='measurement'){if(!meaningfulNote){provStatus='warn';provHint='для измерения укажите прибор, точку измерения и дату';}}
  else if(zSource==='project'){if(!meaningfulNote){provStatus='warn';provHint='укажите документ/раздел проекта';}}
  else if(zSource==='calculation'){if(!zCalcBasis){provStatus='warn';provHint='для расчёта Z укажите исходные данные: длины и сечения проводников, материал, соединения, режим сети';}}
  const provText=`${sourceLabels[zSource]}${zNote?` — ${zNote}`:''}${zCalcBasis?`; исходные данные: ${zCalcBasis}`:''}${provHint?`; ${provHint}`:''}`;
  rows.push(ROW.note('Происхождение сопротивления петли',provText,'','protection.loop.provenance',{},provStatus));
  const passportProvided=deviceMaker||deviceModel||deviceNote||icuInput.provided||ikMaxInput.provided;
  if(passportProvided){const parts=[];const name=[deviceMaker,deviceModel].filter(Boolean).join(' ');if(name)parts.push(name);if(deviceNote)parts.push(deviceNote);if(parts.length)rows.push(ROW.note('Проверяемый аппарат',parts.join('; '),'','protection.loop.device_identity',{},name?'ok':'warn'));}
  const capName=breakType==='icn'?'Icn':'Icu',capLabel=`${capName}${breakType==='icn'?' (ГОСТ IEC 60898-1)':' (IEC 60947-2)'}`;
  let icuChecked=false,icuFailed=false,icuLabel=`Отключающая способность ${capName}`,icuFailText='';
  if(icuInput.provided||ikMaxInput.provided){
   icuLabel=`Отключающая способность ${capName}`;
   if(icuInput.provided&&ikMaxInput.provided){
    const co=icuInput.value+1e-9>=ikMaxInput.value;icuChecked=true;icuFailed=!co;
    icuFailText=`${capName} = ${fm(icuInput.value,2)} кА < максимального ожидаемого Iкз = ${fm(ikMaxInput.value,2)} кА — отключающая способность не соответствует ожидаемому току КЗ. Возможность применения аппарата в составе резервной или каскадной защиты рассматривать только при подтверждённой изготовителем координации с вышестоящим аппаратом; наличие вышестоящего автомата само по себе проблему не решает.`;
    rows.push(ROW.result(icuLabel,`${capLabel} = ${fm(icuInput.value,2)} кА ${co?'≥':'<'} максимального ожидаемого Iкз = ${fm(ikMaxInput.value,2)} кА — ${co?'выполняется':'НЕ выполняется'}.${co?'':icuFailText}`,'',co?'ok':'bad','protection.loop.icu_check'));
   } else rows.push(ROW.note(icuLabel,icuInput.provided?`${capName} = ${fm(icuInput.value,2)} кА — не указан максимальный ожидаемый ток КЗ для сравнения`:`Максимальный ожидаемый ток КЗ = ${fm(ikMaxInput.value,2)} кА — не указан ${capName} аппарата`,'','protection.loop.icu_partial',{},'warn'));
  }
  const remaining=[];if(tTrip===null)remaining.push('время отключения по паспортной кривой');if(!icuChecked)remaining.push('отключающая способность Icu/Icn');if(provStatus==='warn')remaining.push('происхождение Z');remaining.push('селективность','фактическое I²t аппарата');
  const checked=loopType==='L-N'?'Проверка L–N относится к току КЗ фаза–нейтраль и не заменяет проверку петли L–PE/L–PEN для автоматического отключения при повреждении защитного проводника. ':'';
  const checkedParts=['условие мгновенного отключения по введённому Z и верхней границе кривой'];if(tTrip!==null)checkedParts.push('подтверждённое время отключения');if(icuChecked&&!icuFailed)checkedParts.push(`${icuLabel.toLowerCase()} по введённым данным`);
  const scopeText=`${checked}Проверено: ${checkedParts.join('; ')}.${icuFailed?` Несоответствие: ${icuFailText}`:''} ${remaining.length?`Не проверены/требуют подтверждения: ${remaining.join('; ')}.`:''} Фактическое Z должно быть измерено или рассчитано для минимального режима сети.`;
  const scopeShortParts=[];if(loopType==='L-N')scopeShortParts.push('L–N не заменяет L–PE/L–PEN');if(icuFailed)scopeShortParts.push('отключающая способность не соответствует ожидаемому току КЗ');if(tTrip===null)scopeShortParts.push('время отключения не подтверждено');if(provStatus==='warn')scopeShortParts.push('происхождение Z не подтверждено');if(!icuChecked)scopeShortParts.push(`${icuLabel.toLowerCase()} требует подтверждения`);scopeShortParts.push('селективность и I²t требуют подтверждения');
  rows.push(ROW.limitation('Граница проверки',scopeText,'', 'protection.loop.scope',{limitationText:scopeShortParts.join('; ')}));
  return rows;
 },
 th:'Iкз = Uф/Zп; для надёжного мгновенного отключения ток КЗ в рассматриваемой точке должен быть не меньше верхней границы расцепления с запасом: Iпор = kz·n·Iн, где kz ≥ 1 повышает верхнюю границу (обычно 1,1–1,3; по ПУЭ для мгновенного расцепления — не менее 1,1), kz = 1 — без дополнительного запаса. Выберите тип петли: L–PE или L–PEN для защиты от косвенного прикосновения, L–N — только для проверки КЗ фаза–нейтраль. В сети 230 В при TN допустимое время отключения 0,4 с для конечных цепей. Если условие не выполняется: уменьшить Zп (сечение, длина), взять автомат с меньшей кривой или меньшим номиналом, добавить УЗО/дифавтомат. Точное время отключения по времятоковой характеристике требует подтверждения; при наличии подтверждённого времени по паспортной кривой оно сравнивается с нормативным. Icu применяется для аппаратов по IEC 60947-2, Icn — для модульных по ГОСТ IEC 60898-1; они не взаимозаменяемы. Если введённая отключающая способность меньше максимального ожидаемого тока КЗ, результат не проходит; каскадная/резервная защита допускается только при подтверждённой изготовителем координации с вышестоящим аппаратом.',
 t:[[{},0,287.5,.01],[{},1,176,.01],[{},4,1.307,.001]]},
{id:'loop2',s:'prot',n:'Петля без спецприбора: по падению напряжения под нагрузкой',y:'фаза ноль без прибора петля сопротивление падение напряжения нагрузка чайник мультиметр',
 f:[['U1','Напряжение без нагрузки',230,'В'],['U2','Напряжение под нагрузкой',226,'В'],['I','Ток нагрузки',10,'А']],
 fn(v){const d=v.U1-v.U2,Z=d/v.I;return[['Сопротивление петли L–N',Z,'Ом',d<2?'warn':'ok'],['Ток КЗ (оценка)',v.U1/Z,'А'],['Падение напряжения',d,'В'],['Оценка точности',d<2?'падение мало, возьмите нагрузку мощнее (2–3 кВт)':'приемлемо для оценки','',d<2?'warn':'ok']]},
 th:'Zп ≈ (U без нагрузки − U под нагрузкой)/I. Измерять в одной и той же точке, нагрузка 1,5–3 кВт (ТЭН, чайник), ток по клещам или по мощности, TRMS-вольтметр; повторить 2–3 раза, сеть должна быть стабильной. Это грубая оценка, а не замена измерения прибором. Работа под напряжением: только обученным.',
 t:[[{},0,.4,.001],[{},1,575,1]]},
{id:'mcb',estimate:true,estimateFields:['I','kp','Iz','sens','S','mat','installedCurve'],estimateAdvanced:['kp','Iz','sens','installedCurve'],s:'prot',n:'Подбор автомата: номинал и кривая (B, C, D, K, Z)',y:'автомат кривая b c d k z номинал подбор защита кабеля пусковой ток',adv:['std','installedCurve','izConditions','deviceMaker','deviceModel','deviceNote','breakType','Icu','IkMax','loopCheck','loopCheckNote','selectivityCheck','selectivityCheckNote','i2tCheck','i2tCheckNote'],
 f:[['I','Ток нагрузки',14,'А'],['kp','Кратность пускового тока (пуск/номинал)',1,''],['Iz','Допустимый ток кабеля','','А'],['sens','Чувствительная электроника (кривая Z)',0,'',[[0,'нет'],[1,'да']]],['S','Сечение кабеля',2.5,'мм²'],['mat','Материал жилы','cu','',[['cu','Медь'],['al','Алюминий']]],['std','Стандарт/тип аппарата для проверки перегрузки','auto','',[['auto','Авто: по выбранному профилю'],['iec60898','Модульный автомат ГОСТ IEC 60898-1 (I2 = 1,45·In)'],['iec60947-2','Автомат по IEC 60947-2 (I2 по документации изготовителя)'],['pue-thermal','ПУЭ 3.1.11 — тепловой расцепитель/обратнозависимая характеристика']]],['installedCurve','Проверяемая кривая установленного аппарата','auto','',[['auto','Не задана — подобрать кривую'],['B','B (3–5·Iном)'],['C','C (5–10·Iном)'],['D','D (10–20·Iном)'],['K','K (8–14·Iном)'],['Z','Z (2–3·Iном)']]],['izConditions','Условия действия Iдоп (прокладка, жилы, температура, группировка, изоляция)','','','t'],['deviceMaker','Производитель аппарата (необязательно)','','','t'],['deviceModel','Серия / модель аппарата (необязательно)','','','t'],['deviceNote','Паспорт / маркировка / документ аппарата','','','t'],['breakType','Тип отключающей способности','icu','',[['icu','Icu — IEC 60947-2'],['icn','Icn — ГОСТ IEC 60898-1']]],['Icu','Отключающая способность Icu/Icn, кА (необязательно)','','кА','t'],['IkMax','Максимальный ожидаемый ток КЗ у аппарата, кА (необязательно)','','кА','t'],['loopCheck','Отметка о проверке петли фаза–ноль','unchecked','',[['unchecked','Не проверялось'],['checked','Проверено']]],['loopCheckNote','Основание по петле (протокол / расчёт / дата)','','','t'],['selectivityCheck','Отметка о селективности с вышестоящей защитой','unchecked','',[['unchecked','Не проверялось'],['checked','Проверено']]],['selectivityCheckNote','Основание по селективности (расчёт / документ)','','','t'],['i2tCheck','Отметка о термической стойкости I²t','unchecked','',[['unchecked','Не проверялось'],['checked','Проверено']]],['i2tCheckNote','Основание по I²t (паспорт / расчёт)','','','t']],
 fn(v){
  if(v.calcMode==='estimate')return estimateMcb(v);
  const profile=cableProfile(),std=overloadStandard(v.std,profile);
  if(std===null)return [ROW.error('Ошибка ввода','Выберите стандарт/тип аппарата для проверки перегрузки из списка.','','protection.mcb.invalid_standard')];
  const installedCurve=String(v.installedCurve||'auto');
  if(!['auto','B','C','D','K','Z'].includes(installedCurve))return [ROW.error('Ошибка ввода','Выберите проверяемую кривую установленного аппарата из списка.','','protection.mcb.invalid_installed_curve')];
  const breakType=String(v.breakType||'icu');
  if(!['icu','icn'].includes(breakType))return [ROW.error('Ошибка ввода','Выберите тип отключающей способности: Icu (IEC 60947-2) или Icn (ГОСТ IEC 60898-1).','','protection.mcb.invalid_break_type')];
  const manualChecks={loopCheck:'петли фаза–ноль',selectivityCheck:'селективности',i2tCheck:'термической стойкости I²t'};
  for(const [key,label] of Object.entries(manualChecks)){
   const value=String(v[key]||'unchecked');
   if(!['unchecked','checked'].includes(value))return [ROW.error('Ошибка ввода',`Выберите отметку о проверке ${label}: не проверялось или проверено.`,'',`protection.mcb.invalid_${key}`)];
  }
  const readOpt=(raw)=>{const provided=raw!==''&&raw!=null&&!(typeof raw==='number'&&Number.isNaN(raw));if(!provided)return{provided:false,value:null,valid:true};const value=Number(raw);return{provided:true,value,valid:Number.isFinite(value)&&value>0};};
  const icuInput=readOpt(v.Icu),ikMaxInput=readOpt(v.IkMax);
  if(icuInput.provided&&!icuInput.valid)return [ROW.error('Ошибка ввода','Icu аппарата должен быть положительным числом или оставьте поле пустым.','','protection.mcb.invalid_icu')];
  if(ikMaxInput.provided&&!ikMaxInput.valid)return [ROW.error('Ошибка ввода','Максимальный ожидаемый ток КЗ должен быть положительным числом или оставьте поле пустым.','','protection.mcb.invalid_ikmax')];
  const textOf=value=>value==null||Number.isNaN(value)?'':String(value).trim();
  const deviceMaker=textOf(v.deviceMaker),deviceModel=textOf(v.deviceModel),deviceNote=textOf(v.deviceNote),izConditions=textOf(v.izConditions);
  const loopCheck=String(v.loopCheck||'unchecked'),selectivityCheck=String(v.selectivityCheck||'unchecked'),i2tCheck=String(v.i2tCheck||'unchecked');
  const loopCheckNote=textOf(v.loopCheckNote),selectivityCheckNote=textOf(v.selectivityCheckNote),i2tCheckNote=textOf(v.i2tCheckNote);
  if(!['cu','al'].includes(String(v.mat)))return [ROW.error('Ошибка ввода','Выберите материал жилы: медь или алюминий.','','protection.mcb.invalid_material')];
  const rawSens=v.sens,sens=rawSens===1||rawSens==='1'||rawSens===true;
  if(![0,1,'0','1',true,false].includes(rawSens))return [ROW.error('Ошибка ввода','Выберите признак чувствительной электроники: да или нет.','','protection.mcb.invalid_sens')];
  if(![v.I,v.kp,v.S].every(x=>Number.isFinite(Number(x)))||Number(v.I)<=0||Number(v.kp)<1||Number(v.S)<=0)return [ROW.error('Ошибка ввода','Ток нагрузки и сечение должны быть больше нуля, кратность пускового тока — не меньше 1.','','protection.mcb.invalid_input')];
  const I=Number(v.I),kp=Number(v.kp),S=Number(v.S),rawIz=v.Iz,hasIzInput=rawIz!==''&&rawIz!=null&&!(typeof rawIz==='number'&&Number.isNaN(rawIz)),izInput=hasIzInput?Number(rawIz):null;
  if(hasIzInput&&(!Number.isFinite(izInput)||izInput<=0))return [ROW.error('Ошибка ввода','Допустимый ток кабеля Iz должен быть положительным числом; оставьте поле пустым для выбора по таблице профиля.','','protection.mcb.invalid_current')];
  const normCtx=typeof window!=='undefined'&&window.EANormative?window.EANormative:null,ampInfo=normCtx&&typeof normCtx.resolveAmpacityContext==='function'?normCtx.resolveAmpacityContext({material:v.mat,ph:3,install:'air',objectType:'cable'}):null,tab=ampInfo?ampInfo.ampacityMap:(normCtx?normCtx.ampacityTable(v.mat):null),tableIz=tab&&tab[S],Iz=hasIzInput?izInput:tableIz,AUS=[6,10,16,20,25,32,40,50,63],In=AUS.find(x=>x>=I);
  if(!In)return [ROW.limitation('Номинал','свыше 63 А: выбор по каталогам силовых автоматов','','protection.mcb.limitation.rating_range',{limitationText:'номинал выше ряда 6–63 А — требуется выбор по каталогу'})];
  if(!Iz)return [ROW.error('Ошибка ввода','Не задан допустимый ток кабеля и для выбранного сечения нет строки в таблице профиля — введите Iдоп вручную или выберите другое сечение.','','protection.mcb.ampacity_missing')];
  const Istart=kp*I,curveDefs=[{id:'B',lo:3,hi:5},{id:'C',lo:5,hi:10},{id:'K',lo:8,hi:14},{id:'D',lo:10,hi:20}],zDef={id:'Z',lo:2,hi:3};
  const evalCurve=c=>{const loA=c.lo*In,hiA=c.hi*In,need=1.2*Istart,status=need<=loA+1e-9?'ok':(Istart>hiA+1e-9?'bad':'warn');return {id:c.id,lo:c.lo,hi:c.hi,loA,hiA,need,status};};
  const autoCurves=curveDefs.map(evalCurve),zCurve=evalCurve(zDef);
  let chosen=null,startStatus='bad',rejected=[];
  const fixedCurve=installedCurve!=='auto'?[...autoCurves,zCurve].find(c=>c.id===installedCurve):null;
  if(fixedCurve){chosen=fixedCurve;startStatus=fixedCurve.status;rejected=[];}
  else if(sens){chosen=zCurve;startStatus=zCurve.status;rejected=[];}
  else{
   const okCurve=autoCurves.find(c=>c.status==='ok'),warnCurve=autoCurves.find(c=>c.status==='warn');
   chosen=okCurve||warnCurve||null;startStatus=chosen?chosen.status:'bad';
   rejected=chosen?autoCurves.filter(c=>c.id!==chosen.id&&(c.status==='bad'||c.status==='warn')):autoCurves.filter(c=>c.status==='bad'||c.status==='warn');
  }
  const sensSelected=!fixedCurve&&sens;
  const r=[ROW.result('Номинал автомата',In,'А',In>Iz?'bad':'ok','protection.mcb.rating')];
  if(hasIzInput)r.push(ROW.source('Источник допустимого тока',`исходное значение Iдоп = ${fm(Iz,2)} А (введено или передано из связанного расчёта; имеет приоритет над табличной оценкой профиля)`,'','protection.mcb.input_current',{},'ok'));
  else if(tableIz)r.push((ampInfo?ampInfo.origin:(normCtx&&normCtx.ampacityOrigin?normCtx.ampacityOrigin(v.mat,{ph:3,install:'air'}):'estimate'))==='manual'?ROW.note('Допустимый ток по ручной таблице',tableIz,'А','protection.mcb.manual_table_current'):ROW.source('Источник допустимого тока',ampInfo?ampInfo.sourceLabel:(normCtx&&normCtx.ampacitySourceLabel?normCtx.ampacitySourceLabel({material:v.mat,ph:3,install:'air'}):'Используется ориентировочная оценка'),'','cable.source.ampacity_table',{},(ampInfo?ampInfo.origin:(normCtx&&normCtx.ampacityOrigin?normCtx.ampacityOrigin(v.mat,{ph:3,install:'air'}):'estimate'))==='estimate'?'warn':'ok'));
  if(hasIzInput)r.push(ROW.note('Условия допустимого тока',izConditions||'не указаны — подтвердите способ прокладки, число жил, температуру, группировку и изоляцию по исходному расчёту или таблице','','protection.mcb.iz_conditions',{advanced:true},izConditions?'ok':'warn'));
  const passportProvided=installedCurve!=='auto'||deviceMaker||deviceModel||deviceNote||icuInput.provided||ikMaxInput.provided;
  if(passportProvided){const deviceParts=[];const name=[deviceMaker,deviceModel].filter(Boolean).join(' ');if(name)deviceParts.push(name);if(installedCurve!=='auto')deviceParts.push(`проверяемая кривая ${installedCurve}`);if(deviceNote)deviceParts.push(deviceNote);if(deviceParts.length)r.push(ROW.note('Проверяемый аппарат',deviceParts.join('; '),'','protection.mcb.device_identity',{advanced:true},name||installedCurve!=='auto'?'ok':'warn'));}
  const curveRowStatus=chosen?(chosen.status==='ok'?'':'warn'):'warn',curveValue=chosen?(chosen.id==='Z'&&chosen.status==='bad'?'Z — несовместима с пусковым током':chosen.id):'не найдена: пусковой ток выше верхних границ кривых';
  r.push(ROW.result('Кривая',curveValue,'',curveRowStatus,'protection.mcb.curve'));
  if(chosen)r.push(ROW.result('Мгновенное расцепление',fm(chosen.loA)+'…'+fm(chosen.hiA)+' А','',curveRowStatus,'protection.mcb.trip_range'));
  r.push(ROW.result('Пусковой ток',Istart,'А','','protection.mcb.start_current'));
  let startText;
  if(!chosen)startText=`Пусковой ток Iпуск = kp·I = ${fm(kp,2)}·${fm(I,2)} = ${fm(Istart,2)} А выше верхних границ мгновенного расцепления всех кривых; кривая не найдена — нужен пускатель, УПП или защита двигателя (MA).`;
  else if(startStatus==='ok')startText=`Пусковой ток Iпуск = kp·I = ${fm(kp,2)}·${fm(I,2)} = ${fm(Istart,2)} А; с запасом 1,2·Iпуск = ${fm(chosen.need,2)} А ≤ нижней границы ${chosen.lo}·Iном = ${fm(chosen.loA,2)} А — ложное срабатывание при пуске не ожидается.`;
  else if(startStatus==='warn')startText=`Пусковой ток Iпуск = kp·I = ${fm(kp,2)}·${fm(I,2)} = ${fm(Istart,2)} А; с запасом 1,2·Iпуск = ${fm(chosen.need,2)} А выше нижней границы ${chosen.lo}·Iном = ${fm(chosen.loA,2)} А, но Iпуск ≤ верхней границы ${chosen.hi}·Iном = ${fm(chosen.hiA,2)} А — пуск попадает в зону мгновенного расцепления; требуется проверка по времятоковой характеристике и длительности импульса, отсутствие ложного срабатывания не подтверждено.`;
  else startText=`Пусковой ток Iпуск = kp·I = ${fm(kp,2)}·${fm(I,2)} = ${fm(Istart,2)} А выше верхней границы ${chosen.hi}·Iном = ${fm(chosen.hiA,2)} А — кривая ${chosen.id} несовместима с пуском; требуется другое решение (другая характеристика/способ пуска/отдельная линия) или проверка по времятоковой характеристике.`;
  r.push(ROW.result('Проверка пуска',startText,'',startStatus,'protection.mcb.start_check'));
  r.push(ROW.result('Защита кабеля',In>Iz?'не выполняется: номинал выше допустимого тока кабеля, увеличьте сечение':'Iнагр ≤ Iном ≤ Iдоп выполняется','',In>Iz?'bad':'ok','protection.mcb.cable_protection'));
  const lowerNominals=AUS.filter(x=>x<In),maxByCable=[...AUS].reverse().find(x=>x<=Iz)||null,cableOk=In<=Iz,nominalReason=`Номинал ${fm(In,2)} А — ближайший в ряду 6–63 А не ниже тока нагрузки ${fm(I,2)} А${lowerNominals.length?`; меньшие номиналы отклонены, так как меньше тока нагрузки: ${lowerNominals.map(x=>fm(x,2)).join(', ')} А`:''}.`,cableReason=cableOk?` Условие Iнагр ≤ Iном ≤ Iдоп выполняется: ${fm(I,2)} ≤ ${fm(In,2)} ≤ ${fm(Iz,2)} А (${marginText(Iz,In,'min')}).`:` Условие Iнагр ≤ Iном ≤ Iдоп НЕ выполняется: ${fm(In,2)} А > Iдоп = ${fm(Iz,2)} А (${marginText(Iz,In,'min')}); увеличьте сечение кабеля или уменьшите ток нагрузки.`,curveReason=chosen&&startStatus==='ok'?`${fixedCurve?'Проверяется заданная кривая '+chosen.id:(sens?'Принята кривая Z по признаку чувствительной электроники':'Принята кривая '+chosen.id)}: нижняя граница мгновенного расцепления ${chosen.lo}·Iном = ${fm(chosen.loA,2)} А не ниже пускового тока с запасом 1,2·Iпуск = 1,2·${fm(kp,2)}·${fm(I,2)} = ${fm(chosen.need,2)} А (Iпуск = ${fm(Istart,2)} А).${rejected.length?` Требуют внимания другие кривые: ${rejected.map(c=>c.status==='bad'?`${c.id} (пуск выше верхней границы ${c.hi}·Iном = ${fm(c.hiA,2)} А)`:`${c.id} (с запасом 1,2·Iпуск попадает в зону ${c.lo}…${c.hi}·Iном = ${fm(c.loA,2)}…${fm(c.hiA,2)} А; требуется проверка по кривой)`).join('; ')}.`:''}`:chosen&&startStatus==='warn'?`Кривая ${chosen.id}${sensSelected?' (признак чувствительной электроники)':''} требует проверки по времятоковой характеристике: 1,2·Iпуск = ${fm(chosen.need,2)} А выше нижней границы ${chosen.lo}·Iном = ${fm(chosen.loA,2)} А, но Iпуск = ${fm(Istart,2)} А ≤ верхней границы ${chosen.hi}·Iном = ${fm(chosen.hiA,2)} А; без длительности импульса и кривой изготовителя отсутствие ложного срабатывания не подтверждено.`:chosen?`Кривая ${chosen.id}${sensSelected?' (признак чувствительной электроники)':''} несовместима с пусковым током: Iпуск = ${fm(Istart,2)} А выше верхней границы ${chosen.hi}·Iном = ${fm(chosen.hiA,2)} А (с запасом 1,2·Iпуск = ${fm(chosen.need,2)} А); требуется другое решение или проверка по времятоковой характеристике.`:`Кривая не найдена: пусковой ток Iпуск = ${fm(Istart,2)} А выше верхних границ мгновенного расцепления всех кривых; нужен пускатель, УПП или защита двигателя (MA).`;
  const ow=cableOverloadCheck(profile,In,Iz,v.std),overloadText=ow.note,reasonStatus=!cableOk||startStatus==='bad'?'bad':startStatus==='warn'?'warn':'ok';
  r.push(ROW.result('Минимальный номинал по току нагрузки',In,'А','','protection.mcb.min_rating'),ROW.result('Максимальный номинал из ряда по допустимому току кабеля',maxByCable||'нет в ряду 6–63 А',maxByCable?'А':'','','protection.mcb.max_rating'),ROW.result('Отклонённые меньшие номиналы',lowerNominals.length?lowerNominals.map(x=>`${fm(x,2)} А < ${fm(I,2)} А`).join('; '):'нет','','','protection.mcb.rejected_ratings'),ROW.note('Причина выбора номинала и кривой',nominalReason+cableReason+' '+curveReason,'','protection.mcb.selection_reason',{},reasonStatus==='ok'?'ok':'warn'),ROW.note('Примечание по защите от перегрузки',overloadText,'','protection.mcb.overload_note',{},ow.status));
  let icuChecked=false,icuFailed=false;
  const capName=breakType==='icn'?'Icn':'Icu',capLabel=`${capName}${breakType==='icn'?' (ГОСТ IEC 60898-1)':' (IEC 60947-2)'}`;
  if(icuInput.provided||ikMaxInput.provided){
   if(icuInput.provided&&ikMaxInput.provided){const icuOk=icuInput.value+1e-9>=ikMaxInput.value;icuChecked=true;icuFailed=!icuOk;r.push(ROW.result(`Отключающая способность ${capName}`,icuOk?`${capLabel} = ${fm(icuInput.value,2)} кА ≥ максимального ожидаемого Iкз = ${fm(ikMaxInput.value,2)} кА — выполняется`:`${capLabel} = ${fm(icuInput.value,2)} кА < максимального ожидаемого Iкз = ${fm(ikMaxInput.value,2)} кА — отключающая способность не соответствует ожидаемому току КЗ. Возможность применения аппарата в составе резервной или каскадной защиты рассматривать только при подтверждённой изготовителем координации с вышестоящим аппаратом; наличие вышестоящего автомата само по себе проблему не решает.`,'',icuOk?'ok':'bad','protection.mcb.icu_check',{advanced:true}));}
   else r.push(ROW.note(`Отключающая способность ${capName}`,icuInput.provided?`${capName} = ${fm(icuInput.value,2)} кА — не указан максимальный ожидаемый ток КЗ для сравнения`:`Максимальный ожидаемый ток КЗ = ${fm(ikMaxInput.value,2)} кА — не указан ${capName} аппарата`,'','protection.mcb.icu_partial',{advanced:true},'warn'));
  }
  const manualState=(label,key,value,note)=>{
   const checked=value==='checked';
   const text=checked?`проверено — отмечено пользователем${note?`: ${note}`:''}${note?'':'; основание не указано'}`:`не проверялось${note?`; примечание: ${note}`:''}`;
   return {code:key,checked,text,status:checked?'ok':''};
  };
  const loopMark=manualState('Петля фаза–ноль','protection.mcb.loop_manual_check',loopCheck,loopCheckNote);
  const selectivityMark=manualState('Селективность с вышестоящей защитой','protection.mcb.selectivity_manual_check',selectivityCheck,selectivityCheckNote);
  const i2tMark=manualState('Термическая стойкость I²t','protection.mcb.i2t_manual_check',i2tCheck,i2tCheckNote);
  r.push(ROW.note('Петля фаза–ноль',loopMark.text,'',loopMark.code,{advanced:true},loopMark.status));
  r.push(ROW.note('Селективность с вышестоящей защитой',selectivityMark.text,'',selectivityMark.code,{advanced:true},selectivityMark.status));
  r.push(ROW.note('Термическая стойкость I²t',i2tMark.text,'',i2tMark.code,{advanced:true},i2tMark.status));
  const checkedPart=startStatus==='ok'?'Проверены номинал, согласование по перегрузке и отсутствие ложного срабатывания при пуске.':startStatus==='warn'?'Проверены номинал и согласование по перегрузке; пусковая совместимость кривой не подтверждена.':'Проверены номинал и согласование по перегрузке; пусковая совместимость кривой НЕ выполнена или не подтверждена.';
  const scopeItems=[{code:'protection.mcb.loop_check',text:'отключение при КЗ по петле фаза–ноль',checked:loopMark.checked},{code:'protection.mcb.icu_check',text:`отключающая способность ${capName} относительно максимального ожидаемого КЗ`,checked:icuChecked},{code:'protection.mcb.selectivity_check',text:'селективность с вышестоящей защитой',checked:selectivityMark.checked},{code:'protection.mcb.i2t_check',text:'термическая стойкость по фактическому I²t аппарата и (k·S)² кабеля',checked:i2tMark.checked}].filter(item=>!item.checked);
  const manualConfirmed=[loopMark,selectivityMark,i2tMark].filter(item=>item.checked).map(item=>item.code==='protection.mcb.loop_manual_check'?'петля фаза–ноль':item.code==='protection.mcb.selectivity_manual_check'?'селективность':'термическая стойкость I²t');
  const manualConfirmedPart=manualConfirmed.length?` Дополнительно отмечено пользователем как проверенное: ${manualConfirmed.join(', ')}.`:'';
  const scopeText=`${checkedPart}${manualConfirmedPart} ${scopeItems.length?`Отдельно не проверены: ${scopeItems.map((item,index)=>`${index+1}) ${item.text}`).join('; ')}.`:'Все перечисленные дополнительные проверки отмечены как выполненные.'}`;
  const shortMap={ 'protection.mcb.loop_check':'проверка петли фаза–ноль','protection.mcb.icu_check':capName,'protection.mcb.selectivity_check':'селективность','protection.mcb.i2t_check':'I²t автомата' };
  const lead=startStatus==='ok'?'полная пригодность защиты не подтверждена':startStatus==='warn'?'пусковая совместимость кривой не подтверждена; полная пригодность защиты не подтверждена':'кривая несовместима с пусковым током; полная пригодность защиты не подтверждена';
  const scopeParts=scopeItems.map(item=>shortMap[item.code]||item.text);
  const scopeList=scopeParts.length>1?scopeParts.slice(0,-1).join(', ')+' и '+scopeParts[scopeParts.length-1]:(scopeParts[0]||'');
  const scopeShort=icuFailed?`${capName} не соответствует ожидаемому току КЗ; полная пригодность защиты не подтверждена`:scopeParts.length?`${lead}: нужны ${scopeList}`:'непроверенных критериев из расширенного списка нет; отмеченные пользователем проверки не заменяют расчётный контроль';
  const scopeStatus=scopeParts.length||icuFailed?'warn':'ok';
  r.push(ROW.limitation('Граница проверки',scopeText,'','protection.mcb.scope',{advanced:true,okLabel:'✓ Подбор выполнен',limitationText:scopeShort,structuredLimitations:scopeItems},scopeStatus));
  return r;
},
 th:'Номинал: ближайший из ряда не меньше тока нагрузки и не больше допустимого тока кабеля. Если поле Iдоп заполнено или передано из расчёта кабеля, проверка использует именно его; если поле пустое — берётся консервативная таблица профиля для воздуха. Пусковой ток Iпуск = kp·I. Для кривой сравнивается 1,2·Iпуск с нижней границей мгновенного расцепления c1·Iном: ниже — пуск совместим; выше верхней границы c2·Iном — явный конфликт; внутри зоны — требуется проверка по времятоковой характеристике и длительности импульса. Признак чувствительной электроники выбирает Z только как проверяемую кривую, а не подтверждает её совместимость автоматически. Для перегрузки выберите стандарт/тип аппарата: ГОСТ IEC 60898-1 (I2 = 1,45·In), IEC 60947-2 (I2 по документации изготовителя) или ПУЭ 3.1.11 (условие для теплового расцепителя, не универсальный I2). Дополнительно проверьте петлю фаза-ноль, Icu, селективность и I²t.',
 t:[[{Iz:27},0,16,.001],[{Iz:27},3,'B'],[{I:30,kp:7,Iz:42},3,'K']]},
{id:'uzosel',s:'prot',n:'УЗО: запас по токам утечки',y:'узо ложные срабатывания ток утечки сумма приборов дифавтомат уставка',
 f:[['s','Суммарная утечка приборов за УЗО',12,'мА'],['Id','Уставка УЗО',30,'мА']],
 fn(v){const p=v.s/v.Id*100;return[['Доля от уставки',p,'%',p>33?'warn':'ok'],['Оценка',p>33?'выше 1/3 уставки: возможны ложные срабатывания, разделите нагрузку на несколько УЗО':'в норме (не более 1/3 уставки)','',p>33?'warn':'ok']]},
 th:'Суммарный нормальный ток утечки за УЗО не должен превышать 1/3 уставки IΔn. Типичные утечки: стиральная машина, холодильник, ПК с фильтром — доли миллиампера и более у каждого.',t:[[{},0,40,.001]]},
{id:'uzotest',s:'prot',n:'УЗО: проверочный резистор (расчёт тока утечки)',y:'узо проверка тест резистор ток утечки 30 ма сработает',
 f:[['U','Напряжение сети',230,'В'],['R','Сопротивление резистора',7.5,'кОм'],['Id','Уставка УЗО',30,'мА']],
 fn(v){const I=v.U/(v.R*1000)*1000,P=v.U*v.U/(v.R*1000);return[['Ток утечки',I,'мА'],['Мощность резистора',P,'Вт'],['Ожидание',I>=v.Id?'УЗО должно сработать':'УЗО может не сработать (ток ниже уставки)','',I>=v.Id?'ok':'warn']]},
 th:'Резистор между фазой и защитным проводником создаёт контролируемую утечку: I = U/R. Для 30 мА при 230 В нужно около 7,5 кОм. Подключать только кратковременно и только обученным, резистор в изоляции мощностью не менее 10 Вт; штатный способ проверки — кнопка «Т» и прибор для проверки УЗО.',t:[[{},0,30.67,.01],[{},1,7.05,.01]]}
,{id:'motorstart',s:'mot',n:'Электродвигатель: расчёт пускового тока',y:'пусковой ток двигателя кратность прямой пуск звезда треугольник частотный преобразователь',
 f:[['In','Номинальный ток двигателя',28,'А'],['k','Кратность пускового тока к номинальному',6,''],['method','Способ пуска','direct','',[['direct','Прямой пуск'],['star','Звезда–треугольник (оценка тока линии)'],['soft','Устройство плавного пуска (ввести фактическую кратность)'],['vfd','ЧРП (ввести фактическую кратность)']]]],
 fn(v){if(!Number.isFinite(v.In)||v.In<=0||!Number.isFinite(v.k)||v.k<=0)return[['Проверка исходных данных','Введите номинальный ток и кратность пускового тока больше нуля','','bad']];if(!['direct','star','soft','vfd'].includes(v.method))return[['Проверка способа пуска','Выберите один из доступных способов пуска','','bad']];const factor=v.method==='star'?v.k/3:v.k;const I=v.In*factor;if(!Number.isFinite(I)||I<=0)return[['Результат не определён','Проверьте исходные данные и единицы измерения','','bad']];return[['Ориентировочный пусковой ток линии',I,'А','warn'],['Принятая кратность тока линии',factor,''],['Номинальный ток двигателя',v.In,'А'],['Пояснение',v.method==='star'?'При переходе звезда–треугольник ток линии при пуске ориентировочно около 1/3 прямого пуска при сопоставимых условиях.':v.method==='vfd'?'Кратность зависит от ограничений тока и настроек конкретного ЧРП.':v.method==='soft'?'Используется введённая фактическая кратность ограничения тока УПП; проверьте её по настройкам и документации изготовителя.':'Кратность должна подтверждаться паспортом двигателя или изготовителем пускового устройства.','','warn']]},
 th:'Iпуск ≈ Iном × k. Для звезда–треугольник оценка тока линии при пуске около трети прямого пуска, но пусковой момент также существенно снижается. Для УПП и ЧРП используйте заданное ограничение тока/данные изготовителя. Расчёт предварительный и не заменяет проверку защиты, просадки напряжения и условий запуска.',t:[[{},0,168,.01],[{method:'star'},0,56,.01]]},
{id:'trafoinrush',s:'trafo',n:'Трансформатор: оценка броска тока включения',y:'трансформатор бросок пусковой ток намагничивания включение inrush частота магнитный поток',
 f:[['S','Мощность трансформатора',630,'кВА'],['U','Напряжение первичной обмотки',10,'кВ'],['ph','Число фаз',3,'',[[3,'Трёхфазный'],[1,'Однофазный']]],['k','Оценочная кратность броска тока',8,''],['f','Фактическая частота сети',50,'Гц'],['fr','Номинальная частота трансформатора',50,'Гц']],
 fn(v){if(![v.S,v.U,v.k,v.f,v.fr].every(Number.isFinite)||v.S<=0||v.U<=0||v.k<1||v.f<=0||v.fr<=0)return[['Ошибка ввода','Мощность, напряжение и частоты должны быть > 0; кратность броска должна быть ≥ 1','','bad']];const I=v.ph===3?v.S*1000/(r3*v.U*1000):v.S*1000/(v.U*1000),Ib=I*v.k,flux=v.fr/v.f;return[['Номинальный ток первичной обмотки',I,'А'],['Ориентировочный бросок тока',Ib,'А','warn'],['Выбранная кратность',v.k,''],['Фактическая частота сети',v.f,'Гц'],['Отношение V/f к номинальному (оценка потока)',flux,'отн. ед.',flux>1.05?'bad':flux>1.02?'warn':'ok'],['Оценка влияния частоты',flux>1.05?'При том же напряжении поток может превышать номинальный более чем на 5 %':flux<.95?'Частота ниже номинальной; бросок тока этой моделью не прогнозируется':'Частотное отношение близко к номинальному','',flux>1.05?'bad':flux>1.02?'warn':'ok']]},
 th:'Для 3-фазного трансформатора Iном = S/(√3·U); для однофазного Iном = S/U. Бросок тока намагничивания зависит от конструкции сердечника, остаточной индукции, момента включения и сопротивления сети. Кратность задаётся пользователем как ориентировочное допущение и не выводится из частоты. При неизменном напряжении относительный магнитный поток приблизительно пропорционален fr/f; это только проверка риска переиндукции, а не модель броска тока. Для выбора защиты используйте данные изготовителя и проверку селективности.',t:[[{},0,36.37,.02],[{},1,290.96,.1]]},{id:'vfdreactor',adv:["drop","pwm","cable","motorU","motorI","motorP","motorF","insul"],s:'mot',n:'ЧРП: предварительный расчёт сетевого дросселя и выходных фильтров',y:'частотный преобразователь чрп сетевой входной выходной дроссель du/dt синусный фильтр индуктивность гармоники кабель шим двигатель',
 f:[['U','Линейное напряжение сети',400,'В'],['I','Расчётный линейный ток ЧРП',32,'А'],['f','Частота сети',50,'Гц'],['drop','Целевое падение напряжения',3,'%'],['type','Тип дросселя / фильтра','line','',[['line','Сетевой дроссель на входе ЧРП'],['out','Выходной дроссель'],['dudt','Фильтр du/dt'],['sine','Синусный фильтр']]],['pwm','Частота ШИМ ЧРП',4,'кГц'],['cable','Длина кабеля от ЧРП до двигателя',30,'м'],['motorU','Номинальное напряжение двигателя',400,'В'],['motorI','Номинальный ток двигателя',28,'А'],['motorP','Номинальная мощность двигателя',15,'кВт'],['motorF','Номинальная частота двигателя',50,'Гц'],['insul','Изоляция двигателя','modern','',[['modern','Современный двигатель, заявлена работа с ЧРП'],['old','Старый двигатель / данные изоляции неизвестны'],['special','Совместимость с ШИМ подтверждена изготовителем']]]],
 fn(v){
  const names={out:'Выходной дроссель',dudt:'Фильтр du/dt',sine:'Синусный фильтр'};
  if(v.type==='line'){
    const X=(v.drop/100)*v.U/(r3*v.I),L=X/(2*Math.PI*v.f),rows=[['Расчётная индуктивность на фазу',L*1000,'мГн'],['Индуктивное сопротивление на фазу',X,'Ом'],['Заданное падение напряжения',v.drop,'%'],['Частота расчёта',v.f,'Гц'],['Ограничение','предварительная оценка; проверить ток, насыщение, нагрев, гармоники и каталог','', 'warn']];
    rows.push(['Минимальная индуктивность на фазу по заданному падению',L*1000,'мГн','ok'],['Отклонённые меньшие индуктивности',`Меньше ${fm(L*1000,3)} мГн при токе ${v.I} А не обеспечат заданное падение ${v.drop} % при ${v.f} Гц`,''],['Причина выбора дросселя',`L = ΔU·U/(2π·f·√3·I) = ${fm(L*1000,3)} мГн при ΔU = ${v.drop} %, U = ${v.U} В, I = ${v.I} А, f = ${v.f} Гц (X = ${fm(X,4)} Ом). Дроссель с меньшей индуктивностью не обеспечит заданное падение напряжения; при выборе по каталогу берите ближайшее большее значение и проверяйте ток, насыщение, нагрев, гармоники и фактическое падение.`,'','warn']);
    return rows;
  }
  const issues=[];if(v.motorI>v.I*1.05)issues.push('ток двигателя выше тока ЧРП — проверить согласование');if(Math.abs(v.motorU-v.U)>v.U*.1)issues.push('напряжение двигателя отличается от введённого напряжения сети более чем на 10 % — проверьте данные');if(v.cable>=50)issues.push('длина кабеля 50 м или более: проверьте ограничения конкретного ЧРП и требования к фильтру');if(v.cable>=100)issues.push('длинный моторный кабель: требуется отдельная проверка отражённых волн и рекомендаций производителя');if(v.insul==='old')issues.push('изоляция старая или неизвестная — подтвердите допустимость импульсного напряжения');if(v.pwm<2||v.pwm>16)issues.push('частота ШИМ вне ориентировочного диапазона 2–16 кГц; проверьте диапазон конкретного ЧРП');if(v.type==='sine')issues.push('для синусного фильтра проверить совместимость по частоте ШИМ, диапазону выходной частоты, току и длине кабеля');if(v.type==='dudt')issues.push('для du/dt фильтра нужны каталожные данные по допустимому фронту напряжения и кабельной длине');if(!issues.length)issues.push('базовые проверки не выявили очевидных несоответствий; это не подтверждает совместимость');
  const rows=[['Выбранный тип',names[v.type],''],['Частота ШИМ',v.pwm,'кГц'],['Длина кабеля до двигателя',v.cable,'м'],['Проверка тока двигателя',v.motorI<=v.I?'ток двигателя не выше тока ЧРП':'ток двигателя выше тока ЧРП','',v.motorI<=v.I?'ok':'warn'],['Параметры двигателя',`${v.motorP} кВт; ${v.motorU} В; ${v.motorI} А; ${v.motorF} Гц`,''],['Предварительная оценка',issues.join('; '),'','warn'],['Расчёт L/C фильтра','не рассчитывается универсально: нужны модель ЧРП, параметры фильтра и рекомендации изготовителя','','warn']];
  rows.push(['Причина выбора типа и определяющее ограничение',`Тип «${names[v.type]}» выбран пользователем. Проверка учитывает ток ЧРП ${v.I} А, ток двигателя ${v.motorI} А (порог 1,05·I — ${fm(v.I*1.05,2)} А), длину кабеля ${v.cable} м, ШИМ ${v.pwm} кГц и изоляцию двигателя. ${issues.join('; ')}.`,'','warn'],ROW.limitation('Граница применимости','Универсальные L/C и гарантированная совместимость по этим данным не определяются: окончательный подбор — по документации ЧРП, фильтра и двигателя.','', 'vfd.reactor.scope',{limitationText:'предварительный расчёт дросселя/фильтра: окончательный подбор по документации ЧРП, фильтра и двигателя'}));
  return rows;
},
 th:'При выборе выходного дросселя, фильтра du/dt или синусного фильтра дополнительные поля появляются после выбора типа. Частота ШИМ, длина кабеля и параметры двигателя используются для первичной проверки и предупреждений. По ним одним нельзя достоверно определить универсальные L/C и гарантировать совместимость: окончательный подбор выполняется по документации ЧРП, фильтра и двигателя. Для сетевого дросселя выполняется отдельная предварительная оценка индуктивности по заданному падению напряжения.',t:[[{},0,.6892,.002],[{},1,.2165,.001]]}


,{id:'cablemulti',estimate:true,estimateFields:['I','U','ph','cos','L','mat','insul','install','drop','k'],estimateAdvanced:['insul','install','k'],adv:["k","Ik","t","K","Smax"],s:'cab',n:'Кабельная линия: комплексный подбор по току, ΔU и КЗ',y:'кабель сечение комплексный подбор ток допустимый падение напряжения короткое замыкание IEC ПУЭ',
 f:[['I','Расчётный ток нагрузки',32,'А'],['U','Линейное / рабочее напряжение',400,'В'],['ph','Система',3,'',[[3,'Трёхфазная'],[1,'Однофазная'],[0,'Постоянный ток']]],['cos','cos φ',.9,''],['L','Длина линии в одну сторону',50,'м'],['mat','Материал жилы','cu','',[['cu','Медь'],['al','Алюминий']]],['insul','Изоляция жилы (рабочая температура)','pvc','',[['pvc','ПВХ (70 °C IEC / 65 °C ПУЭ)'],['xlpe','Сшитый полиэтилен, 90 °C']]],['install','Способ прокладки','air','',[['air','В воздухе / открытая прокладка'],['ground','В земле'],['conduit','В трубе / канале']]],['drop','Допустимое падение напряжения',4,'%'],['k','Коэффициент поправок к базовому Iz',1,''],['Ik','Расчётный ток КЗ',5,'кА'],['t','Время отключения при КЗ',.2,'с'],['K','Коэффициент материала/изоляции K',115,''],['Smax','Максимальное проверяемое сечение',240,'мм²']],
 fn(v){
  if(v.calcMode==='estimate')return estimateCableMulti(v);
  if(![v.I,v.U,v.L,v.drop,v.k,v.Ik,v.t,v.K,v.Smax].every(Number.isFinite)||v.I<=0||v.U<=0||v.L<0||v.drop<=0||v.k<=0||v.Ik<=0||v.t<=0||v.K<=0||v.Smax<=0||(v.ph!==0&&(v.cos<=0||v.cos>1))||!['pvc','xlpe'].includes(v.insul))return [ROW.error('Ошибка ввода','Проверьте положительные значения; cos φ должен быть в диапазоне (0;1]; выберите изоляцию жилы.','','cable.multi.error_input')];
  const normCtx=typeof window!=='undefined'&&window.EANormative?window.EANormative:null,insInfo=normCtx&&typeof normCtx.resolveAmpacityContext==='function'?normCtx.resolveAmpacityContext({material:v.mat,insulation:v.insul==='xlpe'?'XLPE':'PVC',objectType:'cable'}):null,ampInfo=normCtx&&typeof normCtx.resolveAmpacityContext==='function'?normCtx.resolveAmpacityContext({material:v.mat,ph:v.ph,install:v.install,objectType:'cable'}):null,Tins=insInfo&&insInfo.deltaUTempBasis&&Number.isFinite(Number(insInfo.deltaUTempBasis.conductorC))?Number(insInfo.deltaUTempBasis.conductorC):cableConductorTemp(v.insul,cableProfile()),tempLabel=cableTempLabel(v.insul,Tins),rho=earho(v.mat,Tins),rho20=earho(v.mat,20),fac=v.ph===3?r3:2,tab=ampInfo?ampInfo.ampacityMap:(normCtx?normCtx.ampacityTable(v.mat,{ph:v.ph,install:v.install}):null),dropMax=v.U*v.drop/100;
  let best=null,minHeating=null,minDrop=null,minThermal=null;const allCandidates=[];
  const candidates=[1.5,2.5,4,6,10,16,25,35,50,70,95,120,150,185,240,300,400,500,630,800,1000];
  for(const S of candidates){
    if(S>v.Smax)break;const Iz=tab&&tab[S];if(!Iz)continue;
    const corrected=Iz*v.k,R=rho*v.L/S,du=fac*v.I*R*(v.ph===0?1:v.cos),duPct=du/v.U*100,du20Pct=fac*v.I*(rho20*v.L/S)*(v.ph===0?1:v.cos)/v.U*100,ith=v.K*S/Math.sqrt(v.t),candidate={S,Iz,corrected,du,duPct,du20Pct,ith};
    allCandidates.push(candidate);
    if(!minHeating&&corrected>=v.I)minHeating=candidate;
    if(!minDrop&&duPct<=v.drop)minDrop=candidate;
    if(!minThermal&&ith+1e-9>=v.Ik*1000)minThermal=candidate;
    if(!best&&corrected>=v.I&&duPct<=v.drop&&ith+1e-9>=v.Ik*1000)best=candidate;
  }
  const src=tab?'Использована встроенная таблица выбранного нормативного профиля для базовых условий; проверьте метод прокладки и все поправочные коэффициенты.':'Для выбранного профиля нет доступной таблицы Iz: подбор по нормативному току не выполнен.';
  const out=[ROW.result('Требуемый ток нагрузки',v.I,'А','','cable.multi.demand_current'),ROW.result('Допустимое падение напряжения',dropMax,'В','','cable.multi.max_voltage_drop'),ROW.note('Нормативная таблица Iz',src,'','cable.multi.ampacity_source_note',{},tab?'warn':'bad')];
  if(best){
    const smaller=allCandidates.filter(c=>c.S<best.S),nearest=smaller.slice(-3);
    const rejectedText=nearest.map(c=>{
      const fails=[];if(c.corrected<v.I)fails.push(`Iz·k = ${fm(c.corrected,2)} А < ${fm(v.I,2)} А (${marginText(c.corrected,v.I,'min')})`);if(c.duPct>v.drop)fails.push(`ΔU = ${fm(c.duPct,2)} % > ${fm(v.drop,2)} % (${marginText(c.duPct,v.drop,'max')})`);if(c.ith+1e-9<v.Ik*1000)fails.push(`K·S/√t = ${fm(c.ith,0)} А < ${fm(v.Ik*1000,0)} А`);
      return `${fm(c.S,2)} мм² — ${fails.join(', ')}`;
    }).join('; ')+(smaller.length>nearest.length?`; ещё меньших сечений: ${smaller.length-nearest.length}`:'');
    const minima=`минимум по длительно допустимому току — ${minHeating?fm(minHeating.S,2)+' мм²':'не найден'}, по ΔU — ${minDrop?fm(minDrop.S,2)+' мм²':'не найден'}, по термической стойкости КЗ — ${minThermal?fm(minThermal.S,2)+' мм²':'не найден'}`;
    const reason=`Принято ${fm(best.S,2)} мм² (${minima}; определяет наибольшее из минимальных сечений). ${rejectedText?`Меньшие сечения не прошли: ${rejectedText}.`:'Меньшие сечения не проходят по длительно допустимому току или отсутствуют в таблице.'} Проверка принятого сечения: Iz·k = ${fm(best.corrected,2)} А ≥ ${fm(v.I,2)} А (${marginText(best.corrected,v.I,'min')}), ΔU при ${tempLabel} = ${fm(best.duPct,2)} % ≤ ${fm(v.drop,2)} % (${marginText(best.duPct,v.drop,'max')}), K·S/√t = ${fm(best.ith,0)} А ≥ ${fm(v.Ik*1000,0)} А.`;
    out.push(ROW.result('Минимальное найденное сечение',best.S,'мм²','','cable.multi.selected_section'),ROW.result('Минимальное сечение по длительно допустимому току',minHeating?minHeating.S:'не найдено','мм²','','cable.multi.min_ampacity_section'),ROW.result('Минимальное сечение по падению напряжения',minDrop?minDrop.S:'не найдено','мм²','','cable.multi.min_drop_section'),ROW.result('Минимальное сечение по термической стойкости КЗ',minThermal?minThermal.S:'не найдено','мм²','','cable.multi.min_thermal_section'),ROW.result('Базовый допустимый ток Iz',best.Iz,'А','','cable.multi.base_current'),ROW.result('Iz после введённого коэффициента',best.corrected,'А','','cable.multi.corrected_current'),ROW.result('Падение напряжения, В (при '+tempLabel+')',best.du,'В','','cable.multi.voltage_drop_v'),ROW.result('Падение напряжения при '+tempLabel,best.duPct,'%','','cable.multi.voltage_drop'),...(Math.abs(Tins-20)>1e-9?[ROW.result('Падение напряжения при 20 °C',best.du20Pct,'%','','cable.multi.voltage_drop_20')]:[]),ROW.result('Температура жилы для расчёта',Tins,'°C','','cable.multi.conductor_temp'),ROW.result('Термический ток по K·S/√t',best.ith,'А','','cable.multi.thermal_current'),ROW.result('Причина выбора сечения',reason,'','ok','cable.multi.selection_reason'),ROW.note('Итог','Выполнены введённые критерии тока, ΔU и I²t; нормативные условия прокладки/защиты требуют подтверждения.','','cable.multi.summary'));
  }else out.push(ROW.note('Итог','Подходящее сечение не найдено по доступным данным и заданным критериям. Не считать это доказательством невозможности решения: проверьте нормативную таблицу, K, поправки, время и исходный ток КЗ.','','cable.multi.summary',{},'bad'));
  return out;
},
 th:'Комплексный предварительный подбор. Iz берётся только из встроенной таблицы выбранного профиля при доступности; коэффициент k задаётся пользователем как произведение поправок, поэтому его необходимо подтвердить по норме. Падение напряжения оценивается по активному сопротивлению при рабочей температуре жилы (ПВХ 70 °C по IEC и 65 °C по ПУЭ, сшитый полиэтилен 90 °C); отдельно показано значение при 20 °C. Реактивную составляющую, пусковые режимы и конкретную характеристику защиты следует учитывать отдельно. Термическая проверка использует Iк·√t ≤ K·S. Это не заменяет проверку автоматического отключения и селективности.',t:[[{},0,32,.001]]}
,{id:'cablelength',s:'cab',n:'Максимальная длина кабеля по падению напряжения',y:'максимальная длина кабеля падение напряжения ΔU длина линии',
 f:[['I','Ток нагрузки',25,'А'],['U','Напряжение',230,'В'],['ph','Система',1,'',[[1,'Однофазная'],[3,'Трёхфазная'],[0,'Постоянный ток']]],['cos','cos φ',.9,''],['S','Сечение жилы',4,'мм²'],['drop','Допустимое падение напряжения',4,'%'],['mat','Материал','cu','',[['cu','Медь'],['al','Алюминий']]],['temp','Температура жилы',70,'°C']],
 fn(v){if(v.I<=0||v.U<=0||v.S<=0||v.drop<=0||v.temp< -50||v.temp>250||(v.ph!==0&&(v.cos<=0||v.cos>1)))return[['Ошибка ввода','Ток, напряжение, сечение и допустимое падение должны быть положительными; проверьте cos φ и температуру.','','bad']];const rho20=v.mat==='al'?.0282:.01724,alpha=v.mat==='al'?.00403:.00393,rho=rho20*(1+alpha*(v.temp-20)),du=v.U*v.drop/100,fac=v.ph===3?r3:2,cos=v.ph===0?1:v.cos,L=du*v.S/(fac*v.I*rho*cos);return[['Максимальная длина в одну сторону',L,'м'],['Допустимое падение напряжения',du,'В'],['Удельное сопротивление при заданной температуре',rho,'Ом·мм²/м'],['Ограничение','Модель учитывает активное сопротивление; для длинных AC-линий учтите реактивное сопротивление и реальные параметры кабеля.','','warn']]},
 th:'Оценка по ΔU ≈ k·I·ρ(T)·L·cosφ/S, где k=2 для однофазной цепи и k=√3 для симметричной трёхфазной. Для DC cosφ=1. Температурная коррекция сопротивления приближённая; реактивное сопротивление AC-линии не включено.',t:[[{},0,39.6447,.01]]}
,{id:'cablesc',estimate:true,estimateFields:['U','Zs','L','S','Sn','mat','temp','ph'],estimateAdvanced:['temp'],s:'cab',n:'Ток КЗ в конце кабельной линии (оценка по импедансу)',y:'ток короткого замыкания в конце кабеля максимальный минимальный петля фаза ноль',
 f:[['U','Напряжение источника',230,'В'],['Zs','Импеданс источника / петли до кабеля',.15,'Ом'],['L','Длина кабеля в одну сторону',40,'м'],['S','Сечение фазной жилы',2.5,'мм²'],['Sn','Сечение обратного проводника (N/PE)',2.5,'мм²'],['mat','Материал жил','cu','',[['cu','Медь'],['al','Алюминий']]],['temp','Расчётная температура жилы',70,'°C'],['ph','Тип петли',1,'',[[1,'Фаза–нейтраль / фаза–PE (однофазная петля)'],[3,'Трёхфазное КЗ (приближённо)']]]],
 fn(v){if(v.calcMode==='estimate')return estimateCableSc(v);if(v.U<=0||v.Zs<0||v.L<0||v.S<=0||v.Sn<=0||v.temp< -50||v.temp>250)return[['Ошибка ввода','U, сечения должны быть > 0; длина и импеданс источника не могут быть отрицательными.','','bad']];const rho20=v.mat==='al'?.0282:.01724,alpha=v.mat==='al'?.00403:.00393,rho=rho20*(1+alpha*(v.temp-20)),R=rho*v.L*(1/v.S+1/v.Sn),Z=Math.sqrt((v.Zs+R)**2),Ik=v.ph===3?v.U/(r3*Z):v.U/Z;return[['Сопротивление жил кабельной петли',R,'Ом'],['Полный импеданс (реактивная часть не задана)',Z,'Ом'],['Оценочный ток КЗ в конце линии',Ik,'А'],['Предупреждение','Для точного расчёта нужны X линии, минимальное напряжение, температура, тип и параметры источника, а также конкретная характеристика защиты.','','warn']]},
 th:'Упрощённая оценка по Iк≈U/Z. Для однофазной петли сопротивления прямого и обратного проводника суммируются. В трёхфазном режиме это лишь приближение: не подменяет расчёт симметричного КЗ по полной эквивалентной схеме. Не использовать как единственное основание для проверки автоматического отключения.',t:[[{},0,.660085,.001]]}
,{id:'cablethermal',s:'cab',n:'Термическая стойкость кабеля при КЗ (I²t ≤ K²S²)',y:'термическая стойкость кабеля КЗ I2t K2S2 адиабатическая',
 f:[['Ik','Ток короткого замыкания',5,'кА'],['t','Время отключения',.2,'с'],['S','Сечение жилы',16,'мм²'],['K','Коэффициент K по материалу и изоляции',115,''],['I2t','Энергия пропускаемая защитой I²t (если известна)',0,'А²·с'],['epsilon','Коэффициент неадиабатичности ε по ГОСТ Р МЭК 60949-2009 (1 — адиабатический расчёт)',1,'']],
 fn(v){const eps=v.epsilon==null?Number(NONADIABATIC_RULES.defaultEpsilon||1):Number(v.epsilon);if(v.Ik<=0||v.t<=0||v.S<=0||v.K<=0||v.I2t<0||!Number.isFinite(eps)||eps<1)return [ROW.error('Ошибка ввода','Ток, время, сечение и K должны быть > 0; I²t не может быть отрицательной; ε ≥ 1.','','thermal.error_input')];const required=v.Ik*1000*Math.sqrt(v.t),limit=v.K*v.S,energy=v.I2t||((v.Ik*1000)**2*v.t),cap=(eps*limit)**2,ok=energy<=cap;return[ROW.result('Требуемое сечение по адиабатическому условию',required/v.K,'мм²','','thermal.required_section'),ROW.result('Допустимый ток Iк по K·S/√t',limit/Math.sqrt(v.t),'А','','thermal.permissible_current'),ROW.result('Пропускаемая энергия I²t',energy,'А²·с','','thermal.energy'),ROW.result('Допустимая энергия (ε·K·S)²',cap,'А²·с','','thermal.permissible_energy'),ROW.result('Проверка термической стойкости',ok?'выполняется по введённым данным':'не выполняется — увеличить сечение или выбрать защиту с меньшим I²t','',ok?'ok':'bad','thermal.adiabatic_check'),ROW.note('Источник K','Коэффициент K должен соответствовать материалу жилы, изоляции, начальной и конечной температуре по применимому стандарту.','','thermal.note.k_source'),ROW.result('Коэффициент неадиабатичности ε (ГОСТ Р МЭК 60949-2009)',eps,'','','thermal.epsilon'),ROW.result('Допустимый ток Iк с учётом ε',eps*limit/Math.sqrt(v.t),'А','','thermal.permissible_current_eps')]},
 th:'Адиабатическая проверка: I²t ≤ K²S², эквивалентно S ≥ Iк·√t/K. Для неадиабатического нагрева по ГОСТ Р МЭК 60949-2009 допустимая энергия умножается на ε²: I²t ≤ (ε·K·S)²; коэффициент ε ≥ 1 берётся из стандарта или данных изготовителя (для экранов, оболочек и малых сечений). Если I²t защиты неизвестно, используется приближение Iк²·t с постоянным током на всём интервале; для реального аппарата предпочтительна каталожная энергия пропускания.',t:[[{},0,19.44,.01],[{epsilon:1.2},6,1.2,.0001]]}
,{id:'cableparams',adv:["rho","temp","X","hours"],s:'cab',n:'Кабель: R, X, Z, падение напряжения и потери',y:'сопротивление кабеля реактивное сопротивление импеданс потери мощности энергии температура',
 f:[['I','Ток линии',32,'А'],['U','Напряжение',400,'В'],['ph','Система',3,'',[[3,'Трёхфазная'],[1,'Однофазная'],[0,'Постоянный ток']]],['cos','cos φ',.9,''],['L','Длина в одну сторону',100,'м'],['S','Сечение жилы',16,'мм²'],['mat','Материал','cu','',[['cu','Медь'],['al','Алюминий'],['custom','Пользовательское ρ']]],['rho','Удельное сопротивление при рабочей температуре (для пользовательского материала)',.021,'Ом·мм²/м'],['temp','Температура жилы',70,'°C'],['X','Удельное X кабеля',.08,'Ом/км'],['hours','Время работы для оценки энергии',1000,'ч']],
 fn(v){if(v.I<0||v.U<=0||v.L<0||v.S<=0||v.temp< -50||v.temp>250||v.X<0||v.hours<0||(v.mat==='custom'&&!(v.rho>0))||(v.ph!==0&&(v.cos<=0||v.cos>1)))return[['Ошибка ввода','Проверьте ток, напряжение, длину, сечение, температуру, X и время работы. Для пользовательского материала задайте ρ > 0.','','bad']];const rho20=v.mat==='al'?.0282:.01724,alpha=v.mat==='al'?.00403:.00393,rho=v.mat==='custom'?v.rho:rho20*(1+alpha*(v.temp-20)),R=rho*v.L/v.S,X=v.X*v.L/1000,fac=v.ph===3?r3:2,du=v.ph===3?r3*v.I*(R*(v.cos||1)+X*Math.sqrt(Math.max(0,1-(v.cos||1)**2))):fac*v.I*(R*(v.cos||1)+X*Math.sqrt(Math.max(0,1-(v.cos||1)**2))),P=v.ph===3?3*v.I*v.I*R:(v.ph===0? v.I*v.I*2*R:v.I*v.I*2*R),E=P*v.hours/1000;return[['Сопротивление одной жилы',R,'Ом'],['Реактивное сопротивление одной жилы',X,'Ом'],['Модуль импеданса одной жилы',Math.sqrt(R*R+X*X),'Ом'],['Падение напряжения (оценка)',du,'В'],['Падение напряжения',du/v.U*100,'%'],['Потери мощности в кабельных жилах',P,'Вт'],['Энергия потерь за указанный период',E,'кВт·ч'],['Ограничение','Для точности укажите X по каталогу конкретного кабеля; схема и число нагруженных жил влияют на формулу потерь.','','warn']]},
 th:'R(T)=ρ20·[1+α(T−20)]·L/S. Для пользовательского материала ρ вводится при рабочей температуре и температурная поправка не применяется. X берётся из пользовательского поля как удельное значение Ом/км. Потери указаны для прямого и обратного проводников в однофазной цепи и трёх фаз в симметричной трёхфазной. Для DC реактивное сопротивление не применяется; это упрощённая инженерная оценка.',t:[[{},0,.128923,.001]]}
,{id:'distributed',adv:["rho","temp","L3","I3"],s:'cab',n:'Падение напряжения при распределённой нагрузке',y:'распределенная нагрузка падение напряжения линия участки сечение кабеля',
 f:[['U','Напряжение',230,'В'],['ph','Система',1,'',[[1,'Однофазная'],[3,'Трёхфазная'],[0,'Постоянный ток']]],['S','Сечение проводника',4,'мм²'],['mat','Материал','cu','',[['cu','Медь'],['al','Алюминий'],['custom','Пользовательское ρ']]],['rho','Удельное сопротивление при рабочей температуре (для пользовательского материала)',.021,'Ом·мм²/м'],['temp','Температура жилы',70,'°C'],['L1','Участок 1, длина',20,'м'],['I1','Ток нагрузки в конце участка 1',10,'А'],['L2','Участок 2, длина',30,'м'],['I2','Ток нагрузки в конце участка 2',8,'А'],['L3','Участок 3, длина',0,'м'],['I3','Ток нагрузки в конце участка 3',0,'А'],['cos','cos φ',.9,'']],
 fn(v){if(v.U<=0||v.S<=0||[v.L1,v.L2,v.L3,v.I1,v.I2,v.I3].some(x=>x<0)||v.temp< -50||v.temp>250||(v.mat==='custom'&&!(v.rho>0))||(v.ph!==0&&(v.cos<=0||v.cos>1)))return[['Ошибка ввода','Напряжение и сечение > 0; длины и токи неотрицательны; проверьте температуру и cos φ. Для пользовательского материала задайте ρ > 0.','','bad']];const rho20=v.mat==='al'?.0282:.01724,alpha=v.mat==='al'?.00403:.00393,rho=v.mat==='custom'?v.rho:rho20*(1+alpha*(v.temp-20)),fac=v.ph===3?r3:2,cos=v.ph===0?1:v.cos,seg=[[v.L1,v.I1+v.I2+v.I3],[v.L2,v.I2+v.I3],[v.L3,v.I3]],parts=seg.map(([L,I])=>fac*I*rho*L/v.S*cos),drop=parts.reduce((a,b)=>a+b,0);return[['Падение на участке 1',parts[0],'В'],['Падение на участке 2',parts[1],'В'],['Падение на участке 3',parts[2],'В'],['Суммарное падение напряжения',drop,'В'],['Суммарное падение',drop/v.U*100,'%'],['Примечание','Ток каждого участка — сумма нагрузок ниже по линии; нагрузки заданы как токи в конце участков. Для пользовательского материала ρ задано при рабочей температуре.','','warn']]},
 th:'Для последовательных участков падения суммируются. Ток в участке равен сумме токов нагрузок ниже по линии. Формула учитывает активное сопротивление и cos φ приближённо; реактивная составляющая не включена. Для пользовательского материала ρ вводится при рабочей температуре без температурной поправки.',t:[[{},3,5.56947,.001]]}
,{id:'neutral',s:'sil',n:'Ток нейтрали по фазным токам и гармоникам',y:'ток нейтрали L1 L2 L3 вектор фазный перекос гармоники третья',
 f:[['I1','Ток L1',20,'А'],['I2','Ток L2',18,'А'],['I3','Ток L3',22,'А'],['a1','Угол тока L1',0,'°'],['a2','Угол тока L2',-120,'°'],['a3','Угол тока L3',120,'°'],['I3h','Суммарная составляющая 3-й гармоники на фазу (RMS)',4,'А']],
 fn(v){if([v.I1,v.I2,v.I3,v.I3h].some(x=>x<0)||![v.a1,v.a2,v.a3].every(Number.isFinite))return[['Ошибка ввода','Токи должны быть неотрицательными, углы — числовыми.','','bad']];const toRad=Math.PI/180,re=v.I1*Math.cos(v.a1*toRad)+v.I2*Math.cos(v.a2*toRad)+v.I3*Math.cos(v.a3*toRad),im=v.I1*Math.sin(v.a1*toRad)+v.I2*Math.sin(v.a2*toRad)+v.I3*Math.sin(v.a3*toRad),fund=Math.hypot(re,im),harm=3*v.I3h,tot=Math.hypot(fund,harm);return[['Основная составляющая тока нейтрали',fund,'А'],['Оценка 3-й гармоники в нейтрали',harm,'А'],['Суммарная оценка RMS тока нейтрали',tot,'А'],['Примечание','Гармоники учитываются только через введённую одинаковую RMS-составляющую 3-й гармоники каждой фазы; реальный спектр требует измерений.','','warn']]},
 th:'Основные гармоники фаз складываются векторно с заданными углами. Третьи гармоники, совпадающие по фазе в нейтрали, складываются арифметически: I_N,3≈3·I_3h. Итог RMS рассчитан как корень суммы квадратов основной составляющей и 3-й гармоники.',t:[[{},0,3.4641,.001]]}
,{id:'conduitfill',estimate:true,estimateFields:['n1','d1','n2','d2','n3','d3','D','limit'],estimateAdvanced:['n2','d2','n3','d3'],adv:["n2","d2","n3","d3"],s:'cab',n:'Заполнение кабельного канала / трубы',y:'заполнение кабельного канала трубы кабели диаметр площадь процент IEC',
 f:[['type','Тип расчёта','area','', [['area','По суммарной площади кабелей'],['diameter','По наружным диаметрам кабелей и трубы']]],['n1','Количество кабелей типа 1',3,'шт'],['d1','Наружный диаметр кабеля типа 1',10,'мм'],['n2','Количество кабелей типа 2',0,'шт'],['d2','Наружный диаметр кабеля типа 2',8,'мм'],['n3','Количество кабелей типа 3',0,'шт'],['d3','Наружный диаметр кабеля типа 3',6,'мм'],['D','Внутренний диаметр трубы / канала',32,'мм'],['limit','Предельное заполнение',40,'%'],['channel','Тип канала','pipe','',[['pipe','Труба / закрытый канал'],['box-blind','Глухой короб (ПУЭ 2.1.61: 35 %)'],['box-open','Короб с открываемой крышкой (ПУЭ 2.1.61: 40 %)']]]],
 fn(v){if(v.calcMode==='estimate')return estimateConduitfill(v);const N=typeof window!=='undefined'&&window.EANormative?window.EANormative:null,crit=N?N.criterion('conduit_fill_pct'):null,profile=N&&N.state?N.state.profile:'',channel=String(v.channel||'pipe'),boxRule=channel==='box-blind'||channel==='box-open'?(()=>{const api=coreNormativeApi(),found=api&&typeof api.standardRule==='function'?api.standardRule('pue','conduit-fill'):null;return found&&found.rules&&found.rules.boxLimits?found.rules:null})():null,boxLimit=boxRule&&Number.isFinite(Number(boxRule.boxLimits[channel]))?Number(boxRule.boxLimits[channel]):null,pueBox=boxLimit!=null&&profile==='pue',limit=crit&&Number.isFinite(Number(crit.value))?Number(crit.value):pueBox?boxLimit:v.limit;if([v.n1,v.n2,v.n3].some(x=>x<0)||[v.d1,v.d2,v.d3].some(x=>x<0)||v.D<=0||!(limit>0&&limit<=100))return[['Ошибка ввода','Количество и диаметры неотрицательны; внутренний диаметр > 0; предел заполнения 0–100 %.','','bad']];const a=[v.n1,v.n2,v.n3].reduce((sum,n,i)=>sum+n*Math.PI*[v.d1,v.d2,v.d3][i]**2/4,0),pipe=Math.PI*v.D*v.D/4,pct=a/pipe*100,ok=pct<=limit;return[['Суммарная площадь кабелей',a,'мм²'],['Площадь внутреннего сечения канала',pipe,'мм²'],['Заполнение',pct,'%',ok?'ok':'bad'],['Предельная площадь кабелей',pipe*limit/100,'мм²'],['Проверка','Заполнение '+(ok?'не превышает':'превышает')+' заданный предел '+limit+' %','',ok?'ok':'bad'],...(crit?[['Применённый пользовательский предел заполнения',limit,'%','warn']]:[]),...(pueBox&&!crit?[['Применённый предел по ПУЭ 2.1.61',limit,'%','']]:[]),['Нормативное ограничение',pueBox&&!crit?'ПУЭ, п. 2.1.61: для глухих коробов — 35 %, для коробов с открываемыми крышками — 40 %.':'Предел заполнения задан вручную; проверьте правила выбранного IEC/ПУЭ и конкретный тип канала.','',pueBox&&!crit?'':'warn']]},
 th:'Суммируется геометрическая площадь круговых сечений кабелей πd²/4. Для коробов в профиле ПУЭ применяется п. 2.1.61: 35 % для глухих коробов и 40 % для коробов с открываемыми крышками. Для труб предел задаётся вручную (или пользовательским критерием), поскольку универсального числового предела для всех труб и условий в базе нет; проверьте правила выбранного IEC/ПУЭ и тип канала.',t:[[{},3,321.6991,.01]]}
,{id:'busbarcalc',s:'cab',n:'Шина: сопротивление, потери и плотность тока',y:'шина медь алюминий геометрия сопротивление потери плотность тока допустимый ток ПУЭ',
 f:[['I','Рабочий ток',400,'А'],['L','Длина токового пути',1,'м'],['w','Ширина шины',40,'мм'],['h','Толщина шины',5,'мм'],['mat','Материал','cu','',[['cu','Медь'],['al','Алюминий']]],['temp','Температура проводника',70,'°C'],['J','Допустимая плотность тока для предварительной оценки',1.5,'А/мм²'],['n','Количество одинаковых параллельных шин',1,'шт']],
 fn(v){const norm=String(v.normProfile||'pue');if(norm==='iec'){const N=coreNormativeApi();if(!N||typeof N.extraTableById!=='function')return[['Данные недоступны','Таблицы IEC 61439-1 не загружены','','bad']];const t=N.extraTableById('IEC-61439-1-Busbars-Cu');if(!t)return[['Данные недоступны','Таблица IEC 61439-1 Busbars-Cu не найдена в данных','','bad']];const section=String(v.w)+'x'+String(v.h);const row=t.rows[section];if(!row)return[['Нет значения','Для размера '+section+' нет данных в таблице IEC 61439-1 Annex K Table K.1 ( шины из чистой меди)','','bad']];const current=row[3];const loss=row[4];return[['Суммарная площадь меди/алюминия',v.w*v.h*v.n,'мм²'],['Плотность тока',v.I/(v.w*v.h),'А/мм²'],['Допустимый ток по таблице IEC 61439-1 K.1',current,'А'],['Потери на одном метре шины',loss,'Вт/м'],['Сопротивление одной шины',String(v.w)*String(v.h)&&v.L>0?(v.mat==='al'?.0282:.01724)*(1+(v.mat==='al'?.00403:.00393)*(v.temp-20))*(v.L/(v.w*v.h)):null,'Ом'],['Важно','Данные взяты из IEC 61439-1:2020 Приложение K, Таблица K.1 (шина из чистой меди, 55°C внутри сборки, 70°C проводник). Термическая стойкость I²t не задаётся данным стандартом — требуется отдельная проверка по k-коэффициенту.','','warn']]}const A=v.w*v.h*v.n,rho20=v.mat==='al'?.0282:.01724,alpha=v.mat==='al'?.00403:.00393,rho=rho20*(1+alpha*(v.temp-20)),R=rho*v.L/(v.w*v.h),Jactual=v.I/A,P=v.I*v.I*R/v.n;return[['Суммарная площадь меди/алюминия',A,'мм²'],['Плотность тока',Jactual,'А/мм²'],['Предельный ток по введённой плотности',v.J*A,'А'],['Сопротивление одной шины',R,'Ом'],['Оценочные потери всех параллельных шин',P,'Вт'],['Проверка по введённой плотности',Jactual<=v.J?'в пределах заданного критерия':'выше заданного критерия','',Jactual<=v.J?'ok':'warn'],['Важно','Плотность тока не заменяет нормативный тепловой расчёт шин: нужны геометрия, расположение, охлаждение, AC-эффект, соединения и допустимый нагрев.','','warn']]},
 th:'Расчёт оценивает сопротивление и потери постоянного тока по геометрии. Предельный ток считается только из заданной пользователем плотности тока и не является нормативным допустимым током шины. Для AC шин требуются дополнительные поправки и проверка нагрева/электродинамической стойкости.',t:[[{},1,2,.01]]}
,{id:'phasebalance',s:'sil',n:'Распределение нагрузки по фазам и перекос',y:'распределение нагрузки фазы L1 L2 L3 перекос токов несимметрия напряжений напряжение фаз k2u k0u векторный ток нейтрали cosφ загрузка ввода',
 adv:['board','lim','unorm','Ulim','Uph','cos1','cos2','cos3','In','curve','Kp','Pvyd','mode'],
 show:{lim:{field:'board',equals:'custom'},U1:{field:'utype',equals:'phase'},U2:{field:'utype',equals:'phase'},U3:{field:'utype',equals:'phase'},UL12:{field:'utype',equals:'line'},UL23:{field:'utype',equals:'line'},UL31:{field:'utype',equals:'line'},Ulim:{field:'unorm',in:['spread','custom']}},
 f:[['I1','Ток фазы L1',20,'А'],['I2','Ток фазы L2',18,'А'],['I3','Ток фазы L3',22,'А'],
  ['utype','Вид напряжений','phase','',[['phase','Фазные (L–N)'],['line','Линейные (L–L)']]],
  ['U1','Напряжение фазы L1',0,'В'],['U2','Напряжение фазы L2',0,'В'],['U3','Напряжение фазы L3',0,'В'],
  ['UL12','Напряжение L1–L2',0,'В'],['UL23','Напряжение L2–L3',0,'В'],['UL31','Напряжение L3–L1',0,'В'],
  ['board','Тип щита (порог перекоса)','vru','',[['vru','ВРУ / ГРЩ — 15 %'],['rsh','Распределительный щит (РЩ) — 30 %'],['custom','Свой порог']]],
  ['lim','Порог перекоса',15,'%'],['unorm','Критерий несимметрии напряжений','gost','',[['gost','K₂U ≤ 2 % (ГОСТ 32144 / IEC)'],['spread','Разброс напряжений δU'],['custom','K₂U ≤ свой порог']]],
  ['Ulim','Порог для критерия напряжений',2,'%'],['Uph','Номинальное фазное напряжение',230,'В'],
  ['cos1','cosφ фазы L1',1,''],['cos2','cosφ фазы L2',1,''],['cos3','cosφ фазы L3',1,''],
  ['In','Номинал вводного автомата (0 — не проверять)',0,'А'],
  ['curve','Характеристика вводного автомата','c','',[['b','B — отсечка 3…5·In'],['c','C — отсечка 5…10·In'],['d','D — отсечка 10…20·In']]],
  ['Kp','Кратность пускового тока',1,''],['Pvyd','Выделенная мощность (0 — не проверять)',0,'кВт'],
  ['mode','Режим расчёта','norm','',[['norm','Нормальный'],['winter','Зима (максимум)'],['summer','Лето'],['emergency','Аварийный (генератор/ИБП)']]]],
 fn(v){const eff=phaseBalanceEffective(v);if(eff.error)return[['Ошибка ввода',eff.error,'','bad']];const m=phaseBalanceMetrics(eff);if(m.error)return[['Ошибка ввода',m.error,'','bad']];
  const byLines=String(v.src||'manual')==='lines';
  const phaseList=(arr,unit)=>arr.map(x=>fm(x,3)).join(' / ')+' '+unit;
  const rows=[];
  if(m.hasCurrent){
   const verdict=m.pct<=m.limit?`перекос ${fm(m.pct,1)} % не превышает порог ${fm(m.limit,0)} %`:`перекос ${fm(m.pct,1)} % превышает предельный порог ${fm(m.limit,0)} %; проверьте распределение однофазных нагрузок`;
   rows.push(['Средний ток фаз',m.avg,'А'],['Максимальное отклонение от среднего',m.dev,'А'],['Максимальный перекос относительно среднего',m.pct,'%'],['Оценка перекоса',verdict,'',m.pct<=m.limit?'ok':'bad']);
   if(byLines){
    const lm=eff.lineMetrics;
    rows.push(['Источник токов фаз',`таблица отходящих линий (${lm.count})`,''],['Суммарная установленная мощность линий',lm.Pinst,'кВт'],['Суммарная расчётная активная мощность линий',lm.P,'кВт'],['Суммарная расчётная реактивная мощность линий',lm.Q,'квар']);
    lm.lines.forEach((line,index)=>{const phase=line.ph==='3'?'3ф':line.ph;rows.push([`Линия ${index+1}${line.name?': '+line.name:''} (${phase})`,`Pуст ${fm(line.P,3)} кВт · Кс ${fm(line.Ks,3)} · cosφ ${fm(line.cos,3)} · Pрасч ${fm(line.Pcalc,3)} кВт · I ${fm(line.I,2)} А`,'',line.Ks>1?'warn':''])});
    rows.push(['Фазы по таблице',`L1 ${fm(lm.I[0],2)} А · L2 ${fm(lm.I[1],2)} А · L3 ${fm(lm.I[2],2)} А`,'']);
   }
  }
  if(m.hasVoltage){
   const um=m.Umetrics;
   const ucrit=um.unorm==='spread'
    ?`разброс напряжений δU ${fm(um.Umeasured,2)} % ${um.Uok?'не превышает':'превышает'} порог ${fm(um.Ulimit,2)} %`
    :`K₂U ${fm(um.K2U,2)} % ${um.Uok?'не превышает':'превышает'} предел ${fm(um.Ulimit,2)} %`;
   rows.push([um.utype==='phase'?'Среднее напряжение фаз':'Среднее линейное напряжение',um.Uavg,'В'],['Максимальное отклонение от среднего напряжения',um.Udev,'В'],['Максимальное относительное отклонение напряжения',um.Upct,'%'],['Оценка несимметрии напряжений',ucrit,'',um.Uok?'ok':'bad']);
  }
  rows.push(['Режим оценки',m.mode==='both'?'ток + напряжение':m.mode==='voltage'?'по напряжению':'по току','']);
  rows.push(['Какой итог брать','Основной критерий перекоса токов — «Оценка перекоса» (δI = max|Iф−Iср|/Iср); «Перекос по крайним фазам» (ΔI) — дополнительная проверка. Для несимметричной нагрузки суммарные P, Q, S берите из строк «Суммарная активная/реактивная/полная мощность», ток нейтрали — из «Ток в нейтрали (векторная сумма)». Для напряжений основной итог — «Оценка несимметрии напряжений» по выбранному критерию.','']);
  if(!v.advOpen)return rows;
  const boardText=m.board==='custom'?'пользовательский порог':m.board==='rsh'?'РЩ':'ВРУ / ГРЩ';
  const modeLabels={norm:'Нормальный',winter:'Зима (максимум)',summer:'Лето',emergency:'Аварийный (генератор/ИБП)'};
  if(m.hasCurrent){
   rows.push(['Максимальный фазный ток',m.imax,'А'],['Минимальный фазный ток',m.imin,'А'],['Перекос по крайним фазам (Imax−Imin)/Imax',m.delta,'%',m.delta>m.limit?'warn':''],['Принятый порог перекоса',`${fm(m.limit,0)} % (${boardText}) — максимум`,'']);
   rows.push(['Ток в нейтрали (векторная сумма)',m.IN,'А'],['Ток нейтрали к максимальному фазному',m.imax?m.IN/m.imax*100:0,'%',m.IN>m.imax*1.05?'warn':'']);
   rows.push(['Активная мощность фаз P1 / P2 / P3',phaseList(m.P,'кВт'),''],['Реактивная мощность фаз Q1 / Q2 / Q3',phaseList(m.Q,'квар'),''],['Полная мощность фаз S1 / S2 / S3',phaseList(m.S,'кВА'),''],['cosφ по фазам',m.cos.map(x=>fm(x,3)).join(' / '),''],['Суммарная активная мощность',m.Ptotal,'кВт'],['Суммарная реактивная мощность',m.Qtotal,'квар'],['Суммарная полная мощность',m.Stotal,'кВА']);
   if(m.In>0){const load=m.imax/m.In*100,start=m.imax*m.Kp,low={b:3,c:5,d:10}[String(v.curve||'c')]||5,high={b:5,c:10,d:20}[String(v.curve||'c')]||10;
    rows.push(['Загрузка вводного автомата по Imax',load,'%',load<=80?'ok':load<=100?'warn':'bad']);
    if(m.Kp>1){const st=start<low*m.In?'ok':start>high*m.In?'bad':'warn';rows.push(['Пусковой ток нагрузки (Kp·Imax)',start,'А'],['Зона отсечки вводного автомата',`${low}…${high}·In = ${fm(low*m.In,0)}…${fm(high*m.In,0)} А`,''],['Проверка пуска на ложное срабатывание',start<low*m.In?'пуск ниже нижней границы отсечки':start>high*m.In?'пуск выше верхней границы — возможна ложная отсечка':'пуск внутри зоны разброса — проверьте по паспорту автомата','',st]);}
   }else rows.push(['Проверка вводного автомата','не выполняется: номинал In не задан','']);
   if(m.Pvyd>0){const use=m.Ptotal/m.Pvyd*100;rows.push(['Использование выделенной мощности',use,'%',use<=90?'ok':use<=100?'warn':'bad'],['Выделенная мощность',m.Pvyd,'кВт']);}else rows.push(['Контроль выделенной мощности','не выполняется: Pвыд не задана','']);
  }
  if(m.hasVoltage){
   const um=m.Umetrics;
   rows.push(['Вид напряжений',um.utype==='phase'?'Фазные (L–N)':'Линейные (L–L)','']);
   if(um.utype==='phase'){
    rows.push(['Напряжения фаз L1 / L2 / L3',phaseList(um.u,'В'),''],['Максимальное напряжение фаз',um.Umax,'В'],['Минимальное напряжение фаз',um.Umin,'В']);
   }else{
    rows.push(['Линейные напряжения L1–L2 / L2–L3 / L3–L1',phaseList(um.u,'В'),''],['Максимальное линейное напряжение',um.Umax,'В'],['Минимальное линейное напряжение',um.Umin,'В']);
   }
   rows.push(['Разброс по крайним фазам (Umax−Umin)/Umax',um.Udelta,'%'],['Коэффициент несимметрии по обратной последовательности K₂U',um.K2U,'%']);
   if(um.utype==='phase')rows.push(['Коэффициент несимметрии по нулевой последовательности K₀U',um.K0U,'%']);
   else rows.push(['Коэффициент несимметрии по нулевой последовательности K₀U','не определяется по линейным напряжениям','']);
   rows.push(['Критерий и порог напряжений',um.unorm==='spread'?`разброс δU ≤ ${fm(um.Ulimit,2)} %`:`K₂U ≤ ${fm(um.Ulimit,2)} %${um.unorm==='gost'?' (ГОСТ 32144-2013 / IEC/EN 50160)':' (пользовательский порог)'}`,'']);
   const nominalDev=um.UnominalDev;
   rows.push(['Отклонение среднего напряжения от номинала',nominalDev,'%',Math.abs(nominalDev)>10?'warn':'']);
  }
  const risks=[];let riskLevel='ok';
  const addRisk=(text,level)=>{risks.push(text);if(level==='bad')riskLevel='bad';else if(level==='warn'&&riskLevel!=='bad')riskLevel='warn'};
  if(m.hasCurrent){
   if(m.pct>m.limit)addRisk(`перекос тока ${fm(m.pct,1)} % > ${fm(m.limit,0)} %`,'bad');
   else if(m.delta>m.limit)addRisk(`перекос по крайним фазам ${fm(m.delta,1)} % > ${fm(m.limit,0)} %`,'warn');
   if(m.imax>0&&m.IN>m.imax*1.05)addRisk(`ток нейтрали ${fm(m.IN,1)} А > 1,05·Imax`,'warn');
   if(m.In>0){
    const load=m.imax/m.In*100,start=m.imax*m.Kp,low={b:3,c:5,d:10}[String(v.curve||'c')]||5,high={b:5,c:10,d:20}[String(v.curve||'c')]||10;
    if(load>100)addRisk(`загрузка ввода ${fm(load,0)} % > 100 %`,'bad');else if(load>80)addRisk(`загрузка ввода ${fm(load,0)} % > 80 %`,'warn');
    if(m.Kp>1&&start>high*m.In)addRisk(`пуск ${fm(start,1)} А выше отсечки ${fm(high*m.In,0)} А`,'bad');else if(m.Kp>1&&start>=low*m.In)addRisk(`пуск ${fm(start,1)} А в зоне разброса отсечки`,'warn');
   }
   if(m.Pvyd>0&&m.Ptotal>m.Pvyd)addRisk(`мощность ${fm(m.Ptotal,2)} кВт > Pвыд ${fm(m.Pvyd,2)} кВт`,'bad');
   const cosMin=Math.min(...m.cos);if(cosMin<0.9)addRisk(`cosφ ${fm(cosMin,3)} < 0,9`,'warn');
  }
  if(m.hasVoltage){
   const um=m.Umetrics;
   if(!um.Uok)addRisk(`несимметрия напряжений ${fm(um.Umeasured,2)} % > ${fm(um.Ulimit,2)} %`,'bad');
   const nominalDev=um.UnominalDev;
   if(Math.abs(nominalDev)>10)addRisk(`отклонение напряжения от номинала ${fm(nominalDev,1)} %`,'warn');
  }
  rows.push(['Выявленные риски',risks.length?risks.join('; '):'не выявлены','',riskLevel]);
  rows.push(['Режим расчёта',modeLabels[String(v.mode||'norm')]||'Нормальный','']);
  rows.push(['Нормативное примечание','15 % (ВРУ/ГРЩ) и 30 % (РЩ) — инженерные (проектные) ориентиры, а не универсальный предел. ГОСТ 32144-2013 нормирует несимметрию напряжений K₂U (и K₀U), а не токов; порог напряжений выбирается критерием K₂U или разброса δU.','']);
  rows.push(['Допущения расчёта','cosφ по фазам принят неизменным; углы сдвига тока 0°/−120°/+120°; K₂U и K₀U по модулям напряжений — оценка при допущении углов напряжений 0°/−120°/+120°; гармоники и импульсные блоки питания не моделируются; при линейных напряжениях фазные мощности считаются по среднему Uлин/√3; режим задаёт только подпись сценария.','']);
  return rows;},
 visual(v){const eff=phaseBalanceEffective(v),m=phaseBalanceMetrics(eff);if(m.error)return'';
  const colors=['#d62828','#f2c94c','#238636'];
  const voltageVisual=()=>{
   if(!m.hasVoltage)return'';
   const um=m.Umetrics,u=um.u,bmax=Math.max(...u,1),uy=x=>220-x/bmax*150,names=um.utype==='phase'?['L1','L2','L3']:['L1–L2','L2–L3','L3–L1'];
   const ubars=[130,280,430].map((cx,i)=>{const top=uy(u[i]),h=220-top;return `<rect x="${cx-35}" y="${top}" width="70" height="${h}" fill="${colors[i]}" opacity=".85"/><text x="${cx}" y="${top-8}" text-anchor="middle" font-size="13" font-weight="700" fill="currentColor">${fm(u[i],1)} В</text><text x="${cx}" y="244" text-anchor="middle" font-size="13" fill="currentColor">${names[i]}</text>`;}).join('');
   const uavgLine=`<line x1="60" y1="${uy(um.Uavg)}" x2="510" y2="${uy(um.Uavg)}" stroke="currentColor" stroke-dasharray="6 4" stroke-width="1.2"/><text x="512" y="${uy(um.Uavg)+4}" font-size="11" fill="currentColor">среднее ${fm(um.Uavg,1)} В</text>`;
   const usvg=`<svg viewBox="0 36 600 224" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${um.utype==='phase'?'Напряжения фаз L1, L2, L3':'Линейные напряжения L1–L2, L2–L3, L3–L1'}: ${u.map(x=>fm(x,1)).join(', ')} вольт; K₂U ${fm(um.K2U,2)} %"><rect x="60" y="40" width="450" height="180" fill="none" stroke="currentColor" opacity=".35"/>${ubars}${uavgLine}</svg>`;
   return `<h3>${um.utype==='phase'?'Напряжения фаз':'Линейные напряжения'}</h3>`+usvg;
  };
  if(!m.hasCurrent)return voltageVisual();
  const I=m.I,barMax=Math.max(m.imax,m.In,m.avg,1),y=x=>220-x/barMax*150;
  const bars=[130,280,430].map((cx,i)=>{const top=y(I[i]),h=220-top;return `<rect x="${cx-35}" y="${top}" width="70" height="${h}" fill="${colors[i]}" opacity=".85"/><text x="${cx}" y="${top-8}" text-anchor="middle" font-size="13" font-weight="700" fill="currentColor">${fm(I[i],2)} А</text><text x="${cx}" y="244" text-anchor="middle" font-size="13" fill="currentColor">L${i+1}</text>`;}).join('');
  const avgLine=`<line x1="60" y1="${y(m.avg)}" x2="510" y2="${y(m.avg)}" stroke="currentColor" stroke-dasharray="6 4" stroke-width="1.2"/><text x="512" y="${y(m.avg)+4}" font-size="11" fill="currentColor">средний ${fm(m.avg,2)} А</text>`;
  const inLine=m.In>0?`<line x1="60" y1="${y(m.In)}" x2="510" y2="${y(m.In)}" stroke="#1769aa" stroke-dasharray="2 4" stroke-width="1.4"/><text x="512" y="${y(m.In)+4}" font-size="11" fill="#1769aa">In ${fm(m.In,0)} А</text>`:'';
  const barsSvg=`<svg viewBox="0 36 600 224" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Загрузка фаз L1, L2, L3: ${fm(I[0],2)}, ${fm(I[1],2)}, ${fm(I[2],2)} ампера; средний ток ${fm(m.avg,2)} ампера"><rect x="60" y="40" width="450" height="180" fill="none" stroke="currentColor" opacity=".35"/>${bars}${avgLine}${inLine}</svg>`;
  const cx=280,cy=180,k=110/Math.max(m.imax,m.IN,1),rad=Math.PI/180,angles=[-m.phi[0],-120*rad-m.phi[1],120*rad-m.phi[2]];
  const vectors=angles.map((ang,i)=>{const x=cx+I[i]*k*Math.cos(ang),yy=cy-I[i]*k*Math.sin(ang);return `<line x1="${cx}" y1="${cy}" x2="${x}" y2="${yy}" stroke="${colors[i]}" stroke-width="2.5"/><circle cx="${x}" cy="${yy}" r="3.5" fill="${colors[i]}"/><text x="${x+6}" y="${yy-6}" font-size="13" font-weight="700" fill="${colors[i]}">L${i+1} ${fm(I[i],1)} А</text>`;}).join('');
  const nx=cx+m.INx*k,ny=cy-m.INy*k;
  const inVec=`<line x1="${cx}" y1="${cy}" x2="${nx}" y2="${ny}" stroke="#1769aa" stroke-width="3"/><circle cx="${nx}" cy="${ny}" r="4" fill="#1769aa"/><text x="${nx+8}" y="${ny+16}" font-size="13" font-weight="700" fill="#1769aa">ΣI = IN ${fm(m.IN,2)} А</text>`;
  const phasorSvg=`<svg viewBox="15 40 560 320" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Векторная диаграмма токов фаз L1, L2, L3 и векторная сумма — ток нейтрали ${fm(m.IN,2)} ампера"><line x1="150" y1="${cy}" x2="410" y2="${cy}" stroke="currentColor" stroke-dasharray="3 4" opacity=".45"/><line x1="${cx}" y1="50" x2="${cx}" y2="310" stroke="currentColor" stroke-dasharray="3 4" opacity=".45"/><circle cx="${cx}" cy="${cy}" r="110" fill="none" stroke="currentColor" opacity=".2"/>${vectors}${inVec}<text x="280" y="344" text-anchor="middle" font-size="11" fill="currentColor">cosφ: ${m.cos.map(x=>fm(x,3)).join(' / ')}</text></svg>`;
  return '<h3>Загрузка фаз</h3>'+barsSvg+'<h3>Векторная диаграмма токов</h3>'+phasorSvg+voltageVisual();},
 advice(v){const eff=phaseBalanceEffective(v),m=phaseBalanceMetrics(eff);if(m.error)return'';
  const items=[];
  if(m.hasCurrent){
   if(m.pct>m.limit)items.push(['Перекос фаз',`${fm(m.pct,1)} % при пороге ${fm(m.limit,0)} %`,'Перераспределите однофазные линии по L1–L3; начните с самой нагруженной фазы и проверьте группы с наибольшим током.']);
   else if(m.delta>m.limit)items.push(['Перекос по крайним фазам',`${fm(m.delta,1)} % при пороге ${fm(m.limit,0)} %`,'Средний перекос в норме, но разброс между самой и наименее нагруженной фазой выше порога. Проверьте распределение однофазных нагрузок и ток нейтрали.']);
   if(m.imax>0&&m.IN>m.imax*1.05)items.push(['Ток нейтрали',`IN = ${fm(m.IN,2)} А (${fm(m.IN/m.imax*100,0)} % от Imax)`,'Проверьте сечение и защиту N-проводника; для импульсных блоков питания и ЧРП учтите 3-ю гармонику отдельным расчётом.']);
   if(m.In>0){const load=m.imax/m.In*100;if(load>80)items.push(['Загрузка вводного автомата',`${fm(load,0)} % (Imax = ${fm(m.imax,2)} А, In = ${fm(m.In,0)} А)`,'Уменьшите нагрузку самой нагруженной фазы или проверьте номинал ввода по длительному току и условиям охлаждения.']);
    if(m.Kp>1){const low={b:3,c:5,d:10}[String(v.curve||'c')]||5,high={b:5,c:10,d:20}[String(v.curve||'c')]||10,start=m.imax*m.Kp;
     if(start>=low*m.In)items.push(['Пуск и отсечка',`пуск ${fm(start,1)} А; отсечка ${low}…${high}·In = ${fm(low*m.In,0)}…${fm(high*m.In,0)} А`,start>high*m.In?'Пуск выше верхней границы — вероятно ложное срабатывание. Проверьте характеристику автомата или способ пуска.':'Пуск в зоне разброса — возможна ложная отсечка. Сверьте паспорт автомата и реальный пусковой ток.']);}}
   if(m.Pvyd>0&&m.Ptotal>m.Pvyd)items.push(['Выделенная мощность',`${fm(m.Ptotal,2)} кВт при лимите ${fm(m.Pvyd,2)} кВт`,'Снизьте одновременную нагрузку или согласуйте увеличение выделенной мощности; проверьте коэффициент одновременности.']);
   const cosMin=Math.min(...m.cos);
   if(cosMin<0.9)items.push(['Коэффициент мощности',`минимальный cosφ = ${fm(cosMin,3)}`,'Рассмотрите компенсацию реактивной мощности и проверьте, не завышены ли токи из-за низкого cosφ.']);
  }
  if(m.hasVoltage){
   const um=m.Umetrics;
   if(!um.Uok)items.push(['Несимметрия напряжений',um.unorm==='spread'?`разброс δU ${fm(um.Upct,2)} % при пороге ${fm(um.Ulimit,2)} %`:`K₂U ${fm(um.K2U,2)} % при пределе ${fm(um.Ulimit,2)} %`,'Проверьте качество питания и соединения N/PEN; перераспределите однофазные нагрузки, проверьте симметрию линейных напряжений и отходящих фидеров. Для уточнения по углам используйте расчёт симметрии напряжений.']);
   const nominalDev=um.UnominalDev;
   if(Math.abs(nominalDev)>10)items.push(['Отклонение напряжения от номинала',`${fm(nominalDev,1)} % от номинала ${fm(um.Unominal,0)} В`,'Проверьте фактическое напряжение на вводе и уставки РПН/стабилизации; длительные отклонения выше ориентира ±10 % влияют на работу нагрузки.']);
  }
  if(!items.length)return'';
  return '<div class="norm-advice"><b>Что проверить по результату</b><p>Таблица показывает только выявленные отклонения и не заменяет проектную проверку.</p><table class="norm-link-table"><thead><tr><th>Показатель</th><th>Значение</th><th>Что сделать</th></tr></thead><tbody>'+items.map(r=>`<tr><td><b>${r[0]}</b></td><td>${r[1]}</td><td>${r[2]}</td></tr>`).join('')+'</tbody></table></div>';},
 th:'Перекос токов оценивается по максимальному отклонению фазного тока от среднего δI = max|Iф−Iср|/Iср; крайние фазы ΔI = (Imax−Imin)/Imax показываются дополнительно. Пороги 15 % для ВРУ/ГРЩ и 30 % для РЩ — инженерные (проектные) ориентиры, а не универсальный нормативный предел токов. Напряжения фаз L1, L2, L3 или линейные напряжения L1–L2, L2–L3, L3–L1 можно задать вместо токов или вместе с ними: при нулевых токах считается перекос напряжений, при нулевых напряжениях — перекос токов, при заполненных обоих — полный отчёт. Для напряжений доступны критерий K₂U ≤ 2 % (ГОСТ 32144-2013 / IEC/EN 50160), разброс δU и пользовательский порог. K₂U и K₀U по модулям — оценка при допущении углов 0°/−120°/+120°; без измеренных углов K₀U по модулям совпадает с K₂U. Ток нейтрали считается векторно по токам с учётом cosφ; мощности P, Q, S — по фазным напряжениям (при линейных — по среднему Uлин/√3); загрузка ввода — по Imax/In; пуск проверяется по нижней и верхней границе отсечки B/C/D. Гармоники и импульсные блоки питания не моделируются — для них используйте отдельный расчёт тока нейтрали.',t:[[{},0,20,.01]]}
,{id:'opt_att',s:'fot',n:'Волоконно-оптическая линия: ослабление кабеля',
 y:'оптическое затухание кабель волокно дБм ватты длина волна одномодовое многомодовое коннектор муфта сварка ГОСТ Р 53245',
 f:[['fiber','Тип волокна и длина волны','sm-outdoor','',Object.entries(OPTICAL_RULES.fibers||{}).map(([k,x])=>[k,`${x.label} (${Number(x.coeff).toFixed(1).replace('.',',')} дБ/км)`])],
  ['a','Погонное затухание кабеля α (паспорт)',0.5,'дБ/км'],
  ['L','Длина волоконной линии',20,'км'],
  ['subsystem','Подсистема СКС','backbone','',[['backbone','Магистральная / расчётная линия'],['horizontal','Горизонтальная, предел 2,0 дБ'],['horizontal-cp','Горизонтальная с консолидационной точкой, 2,75 дБ']]],
  ['connectors','Пар коннекторов',2,'шт'],
  ['splices','Муфт / сварок',0,'шт'],
  ['P','Запас мощности (опционально)',3,'дБ']],
 fn(v){const fibers=OPTICAL_RULES.fibers||{},f=fibers[v.fiber]||fibers['sm-outdoor']||{label:'Одномодовое 1310/1550 нм, наружное',coeff:0.5};if(!(v.a>0)||v.L<0||v.connectors<0||v.splices<0||v.P<0)return[['Ошибка ввода','α > 0; длина, число коннекторов/муфт и запас ≥ 0','','bad']];const cable=v.a*v.L,conn=Number(OPTICAL_RULES.connectorLossDb)*v.connectors,splice=Number(OPTICAL_RULES.spliceLossDb)*v.splices,total=cable+conn+splice;const limit=v.subsystem==='horizontal'?Number(OPTICAL_RULES.horizontalLimitDb):v.subsystem==='horizontal-cp'?Number(OPTICAL_RULES.horizontalCpLimitDb):f.coeff*v.L+conn+splice;const ok=total<=limit+1e-9;return[['Затухание линии',total,'дБ',ok?'ok':'bad'],['С запасом P',total+v.P,'дБ'],['Тип волокна',f.label,''],['Нормативный коэффициент затухания',f.coeff,'дБ/км'],['Затухание кабеля (факт. α)',cable,'дБ'],['Потери коннекторов (0,75 дБ/пара)',conn,'дБ'],['Потери муфт/сварок (0,3 дБ)',splice,'дБ'],['Нормативный предел вносимых потерь',limit,'дБ'],['Проверка вносимых потерь по ГОСТ Р 53245-2008',ok?'выполняется':'превышен','',ok?'ok':'bad'],['Примечание','Запас P учитывается отдельно от нормируемых вносимых потерь; для горизонтальной подсистемы длины более 90 м и для магистрали сверяйте проектную схему.','','']]},
 th:'Вносимые потери = α·L + 0,75·N_пар_коннекторов + 0,3·N_муфт, дБ. Нормативные коэффициенты по ГОСТ Р 53245-2008 (ISO/IEC 11801-1): 0,5/1,0 дБ/км для одномодового наружного/внутреннего, 3,5/1,5 дБ/км для многомодового 850/1300 нм; 0,75 дБ на пару коннекторов, 0,3 дБ на муфту. Для горизонтальной подсистемы предел 2,0 дБ (2,75 дБ с консолидационной точкой); для магистрали предел рассчитывается по той же формуле с нормативным коэффициентом. Запас P в нормативный предел не входит.',
 t:[[{},0,11.5,.01],[{},1,14.5,.01],[{fiber:'mm-850',a:3,L:1,connectors:1,splices:2,P:2},0,4.35,.01],[{subsystem:'horizontal',fiber:'sm-outdoor',a:0.5,L:0.09,connectors:1,splices:0,P:3},0,0.795,.01]]}
,{id:'opt_loss_total',s:'fot',n:'Оптическая линия: суммарные потери линии',y:'суммарные потери сварка разъем кабель длина дБм',
 f:[['P_tx','Мощность передатчика',-2,'дБм'],['P_rx','Чувствительность приёмника',-28,'дБм'],['α','Погонное затухание кабеля',0.2,'дБ/км'],['L','Длина линии',20,'км'],['n_splice','Количество сварок',5,'шт'],['l_splice','Потери одной сварки',0.1,'дБ'],['n_conn','Количество разъемов',4,'шт'],['l_conn','Потери одного разъема',0.5,'дБ']],
 fn(v){if(v.α<=0||v.L<0||v.n_splice<0||v.l_splice<0||v.n_conn<0||v.l_conn<0)return[['Ошибка ввода','Все параметры потерь должны быть ≥ 0; затухание > 0','','bad']];const cable=v.α*v.L,splice=v.n_splice*v.l_splice,conn=v.n_conn*v.l_conn,total=cable+splice+conn,budget=v.P_tx-v.P_rx,ok=total<=budget;return[['Потери кабеля',cable,'дБ'],['Потери сварок',splice,'дБ'],['Потери разъемов',conn,'дБ'],['Суммарные потери',total,'дБ'],['Бюджет мощности',budget,'дБ',budget<0?'bad':'ok'],['Проверка бюджета',ok?'передаваемая мощность покрывает потери':'недостаточно бюджета мощности','',ok?'ok':'bad']]},
 th:'Потери = α·L + n_sp·l_sp + n_cn·l_cn. Бюджет = P_tx − P_rx. При α = 0.2 дБ/км и L = 20 км потери кабеля 4 дБ; сварки 5×0.1=0.5 дБ; разъёмы 4×0.5=2 дБ; итого 6.5 дБ.',t:[[{},0,4,.01],[{},1,0.5,.01],[{},2,2,.01],[{},3,6.5,.01],[{},4,26,.01]]}
,{id:'opt_budget',s:'fot',n:'Оптический бюджет мощности',y:'бюджет мощности приемник передатчик оптоволокно дБм',
 f:[['P_tx','Мощность передатчика',-2,'дБм'],['P_rx','Чувствительность приёмника',-28,'дБм']],
 fn(v){const budget=v.P_tx-v.P_rx;return[['Бюджет мощности',budget,'дБ',budget<0?'bad':'ok'],['Оценка',budget<0?'приёмник не принимает':'бюджет положительный','',budget<0?'bad':'ok']]},
 th:'Бюджет = P_tx − P_rx. Должен быть ≥ суммарных потерь линии (кабель + сварки + разъёмы + запас).',t:[[{},0,26,.01]]}
,{id:'opt_splice_loss',s:'fot',n:'Потери при оптической сварке',y:'сварка оптоволокно потеря дБ волокно',
 f:[['n','Количество сварок',10,'шт'],['l','Потери одной сварки',0.15,'дБ']],
 fn(v){if(v.n<0||v.l<0)return[['Ошибка ввода','Количество и потери ≥ 0','','bad']];return[['Суммарные потери сварок',v.n*v.l,'дБ'],['Среднее на одну сварку',v.l,'дБ']]},
 th:'Потери = n·l. Типичные значения для оптической сварки: 0.05–0.5 дБ на соединение.',t:[[{},0,1.5,.01]]}
,{id:'opt_length',s:'fot',n:'Максимальная допустимая длина линии',y:'максимальная длина линии допустимые потери длина',
 f:[['P_tx','Мощность передатчика',0,'дБм'],['P_rx','Чувствительность приёмника',-30,'дБм'],['α','Погонное затухание',0.2,'дБ/км'],['P_loss','Потери сварок и разъемов',3,'дБ'],['P_margin','Требуемый запас',3,'дБ']],
 fn(v){if(v.α<=0)return[['Ошибка ввода','Затухание должно быть > 0','','bad']];const budget=v.P_tx-v.P_rx-v.P_loss-v.P_margin,Lmax=budget/v.α;return[['Доступный бюджет',budget,'дБ'],['Максимальная длина линии',Lmax,'км',budget>0?'ok':'bad'],['Ограничение','Расчёт не учитывает потери на изгибах, температуру и старение кабеля; добавьте запас 1–3 дБ','','warn']]},
 th:'L_max = (P_tx − P_rx − P_losses − P_margin)/α. Если бюджет отрицателен, длина не определена.',t:[[{},0,24,.01],[{},1,120,.01]]}
,{id:'opt_margin',s:'fot',n:'Запас мощности оптической линии',y:'запас мощности приемник передатчик потеря дБм',
 f:[['P_tx','Мощность передатчика',-2,'дБм'],['P_rx','Чувствительность приёмника',-28,'дБм'],['P_loss','Суммарные потери линии',6.5,'дБ']],
 fn(v){const margin=v.P_tx-v.P_rx-v.P_loss;return[['Запас мощности',margin,'дБ',margin>0?'ok':margin< -10?'bad':'warn'],['Оценка',margin>0?'бюджет достаточен':'запас отрицательный','',margin>0?'ok':'bad']]},
 th:'Запас = P_tx − P_rx − P_losses. Положительный запас означает, что сигнал дойдёт до приёмника.',t:[[{},0,19.5,.01]]}
,{id:'fot_dbm_mw',s:'fot',n:'Пересчёт дБм → мВт',y:'пересчет дБм мВт мощность оптический',
 f:[['P','Мощность',0,'дБм']],
 fn(v){return[['Мощность',Math.pow(10,v.P/10),'мВт',isFinite(Math.pow(10,v.P/10))?'ok':'bad']]},
 th:'P[мВт] = 10^(P[дБм]/10). 0 дБм = 1 мВт, −10 дБм = 0.1 мВт, 10 дБм = 10 мВт.',t:[[{},0,1,.001],[{P:10},0,10,.01]]}
,{id:'fot_mw_dbm',s:'fot',n:'Пересчёт мВт → дБм',y:'пересчет мВт дБм мощность оптический',
 f:[['P','Мощность',1,'мВт']],
 fn(v){if(v.P<=0)return[['Ошибка ввода','Мощность должна быть > 0','','bad']];return[['Мощность',10*Math.log10(v.P),'дБм']]},
 th:'P[дБм] = 10·log10(P[мВт]). 1 мВт = 0 дБм, 10 мВт = 10 дБм, 0.1 мВт = −10 дБм.',t:[[{},0,0,.001],[{P:10},0,10,.01]]}
,{id:'fot_nm_pm',s:'fot',n:'Длина волны нм → пм',y:'длина волна нм пм волокно оптический',
 f:[['λ','Длина волны',1550,'нм']],
 fn(v){return[['Длина волны',v.λ*1000,'пм']]},
 th:'1 нм = 1000 пм. 1550 нм = 1 550 000 пм.',t:[[{},0,1550000,1]]}
,{id:'fot_pm_nm',s:'fot',n:'Длина волны пм → нм',y:'длина волна пм нм волокно оптический',
 f:[['λ','Длина волны',1550000,'пм']],
 fn(v){return[['Длина волны',v.λ/1000,'нм']]},
 th:'1 пм = 0.001 нм. 1 550 000 пм = 1550 нм.',t:[[{},0,1550,.001]]}
,{id:'fbg_temp_wl',s:'fot',n:'ФБГ: сдвиг длины волны по температуре',y:'фбг датчик температура сдвиг волны брэгга',
 f:[['ΔT','Изменение температуры',10,'°С'],['K_T','Термическая чувствительность',10,'пм/°С']],
 fn(v){const Δλ=v.K_T*v.ΔT;return[['Сдвиг длины волны Δλ',Δλ,'пм'],['Оценка',Δλ>0?'красный сдвиг':'синий сдвиг','',Δλ>=0?'ok':'ok']]},
 th:'Δλ = K_T·ΔT. K_T обычно 10 пм/°С для кварцевого оптоволокна.',t:[[{},0,100,.1]]}
,{id:'fbg_strain_wl',s:'fot',n:'ФБГ: сдвиг длины волны по деформации',y:'фбг датчик деформация сдвиг волны брэгга',
 f:[['Δε','Деформация',0.001,'µε'],['K_ε','Деформационная чувствительность',1.2,'пм/µε']],
 fn(v){const Δλ=v.K_ε*v.Δε;return[['Сдвиг длины волны Δλ',Δλ,'пм'],['Оценка',Δλ>0?'удлинение':'сжатие','',Δλ>=0?'ok':'ok']]},
 th:'Δλ = K_ε·Δε. K_ε обычно 1.2 пм/µε для кварцевого оптоволокна.',t:[[{},0,0.0012,.001]]}
,{id:'fbg_temp_comp',s:'fot',n:'ФБГ: компенсация температуры',y:'фбг датчик компенсация температура деформация',
 f:[['Δλ','Измеренный сдвиг длины волны',52,'пм'],['ΔT','Изменение температуры',5,'°С'],['K_T','Термическая чувствительность',10,'пм/°С'],['K_ε','Деформационная чувствительность',1.2,'пм/µε']],
 fn(v){const Δε=(v.Δλ-v.K_T*v.ΔT)/v.K_ε;return[['Деформация без термической компенсации',Δε,'µε'],['Оценка',isFinite(Δε)?'деформация рассчитана':'ошибка ввода','',isFinite(Δε)?'ok':'bad']]},
 th:'Δε_mech = Δλ/K_ε − (K_T/K_ε)·ΔT. Температурный сдвиг вычитается из измеренного сдвига, остаток atribuируется деформации.',t:[[{},0,1.667,.01]]}
,{id:'fbg_temp_sens',s:'fot',n:'ФБГ: термическая чувствительность',y:'фбг датчик температура чувствительность компенсация',
 f:[['Δλ','Сдвиг длины волны',20,'пм'],['ΔT','Изменение температуры',2,'°С']],
 fn(v){if(v.ΔT==0)return[['Ошибка ввода','ΔT ≠ 0','','bad']];const K=v.Δλ/v.ΔT;return[['Термическая чувствительность K_T',K,'пм/°С'],['Оценка',K>0?'положительная':'отрицательная','',K>0?'ok':'ok']]},
 th:'K_T = Δλ/ΔT. Для кварцевого оптоволокна K_T ≈ 10 пм/°С.',t:[[{},0,10,.01]]}
,{id:'fbg_strain_sens',s:'fot',n:'ФБГ: деформационная чувствительность',y:'фбг датчик деформация чувствительность',
 f:[['Δλ','Сдвиг длины волны',12,'пм'],['Δε','Деформация',10,'µε']],
 fn(v){if(v.Δε==0)return[['Ошибка ввода','Δε ≠ 0','','bad']];const K=v.Δλ/v.Δε;return[['Деформационная чувствительность K_ε',K,'пм/µε'],['Оценка',K>0?'положительная':'отрицательная','',K>0?'ok':'ok']]},
 th:'K_ε = Δλ/Δε. Для кварцевого оптоволокна K_ε ≈ 1.2 пм/µε.',t:[[{},0,1.2,.01]]}
,{id:'fbg_error',s:'fot',n:'ФБГ: погрешность измерения',y:'фбг датчик погрешность неопределенность ошибка',
 f:[['σ_λ','Неопределенность длины волны',2,'пм'],['K_ε','Деформационная чувствительность',1.2,'пм/µε'],['K_T','Термическая чувствительность',10,'пм/°С'],['σ_T','Неопределенность температуры',0.5,'°С']],
 fn(v){const σ_ε=Math.sqrt((v.σ_λ/v.K_ε)**2+((v.K_T/v.K_ε)*v.σ_T)**2);return[['Погрешность деформации σ_ε',σ_ε,'µε'],['Оценка',isFinite(σ_ε)&&σ_ε>0?'неопределенность рассчитана':'ошибка ввода','',isFinite(σ_ε)&&σ_ε>0?'ok':'bad']]},
 th:'σ_ε = √((σ_λ/K_ε)² + ((K_T/K_ε)·σ_T)². Учёт вклада неопределённости длины волны и температуры.',t:[[{},0,4.487637,.01]]}
];
const PHASE_BOARD_LIMIT={vru:15,rsh:30};
function phaseBalanceMetrics(v={}){
 const I=[v.I1,v.I2,v.I3].map(x=>x===undefined||x===''?0:Number(x));
 const board=String(v.board||'vru');
 const limit=board==='custom'?Number(v.lim):(PHASE_BOARD_LIMIT[board]||15);
 const Uph=v.Uph===undefined||v.Uph===''?230:Number(v.Uph);
 const In=v.In===undefined||v.In===''?0:Number(v.In);
 const Kp=v.Kp===undefined||v.Kp===''?1:Number(v.Kp);
 const Pvyd=v.Pvyd===undefined||v.Pvyd===''?0:Number(v.Pvyd);
 const utype=String(v.utype||'phase');
 const rawU=[v.U1,v.U2,v.U3].map(x=>x===undefined||x===''?0:Number(x));
 const rawUL=[v.UL12,v.UL23,v.UL31].map(x=>x===undefined||x===''?0:Number(x));
 const selU=utype==='line'?rawUL:rawU;
 const unorm=String(v.unorm||'gost');
 const UlimRaw=v.Ulim===undefined||v.Ulim===''?2:Number(v.Ulim);
 if(!I.every(x=>Number.isFinite(x)&&x>=0))return{error:'Токи фаз должны быть неотрицательными числами.'};
 const hasCurrent=I.some(x=>x>0);
 const cos=[v.cos1,v.cos2,v.cos3].map(x=>x===undefined||x===''?1:Number(x));
 if(hasCurrent&&!cos.every(x=>Number.isFinite(x)&&x>0&&x<=1))return{error:'cosφ каждой фазы должен быть числом от 0 до 1, не равным нулю.'};
 if(!['phase','line'].includes(utype))return{error:'Вид напряжений: фазные или линейные.'};
 if(!selU.every(x=>Number.isFinite(x)&&x>=0))return{error:'Напряжения должны быть неотрицательными числами.'};
 const hasVoltage=selU.some(x=>x>0);
 if(hasVoltage&&!selU.every(x=>x>0))return{error:'Для расчёта по напряжениям задайте все три напряжения больше нуля (или оставьте все три нулями для расчёта по току).'};
 if(!hasCurrent&&!hasVoltage)return{error:'Задайте токи фаз или напряжения фаз: все три тока и все три напряжения равны нулю.'};
 if(!Number.isFinite(Uph)||Uph<=0)return{error:'Номинальное фазное напряжение должно быть больше нуля.'};
 if(!Number.isFinite(In)||In<0)return{error:'Номинал вводного автомата не может быть отрицательным.'};
 if(!Number.isFinite(Kp)||Kp<1)return{error:'Кратность пускового тока должна быть не меньше 1.'};
 if(!Number.isFinite(Pvyd)||Pvyd<0)return{error:'Выделенная мощность не может быть отрицательной.'};
 if(!Number.isFinite(limit)||limit<=0)return{error:'Порог перекоса должен быть больше нуля.'};
 if(['spread','custom'].includes(unorm)&&(!Number.isFinite(UlimRaw)||UlimRaw<=0))return{error:'Порог для критерия напряжений должен быть больше нуля.'};
 const safeCos=hasCurrent?cos:[1,1,1];
 const rad=Math.PI/180;
 const avg=(I[0]+I[1]+I[2])/3;
 const dev=Math.max(...I.map(x=>Math.abs(x-avg)));
 const pct=avg?dev/avg*100:0;
 const imax=Math.max(...I),imin=Math.min(...I);
 const delta=imax?(imax-imin)/imax*100:0;
 const phi=safeCos.map(x=>Math.acos(x));
 const INx=I[0]*Math.cos(phi[0])+I[1]*Math.cos(phi[1]+120*rad)+I[2]*Math.cos(phi[2]-120*rad);
 const INy=-I[0]*Math.sin(phi[0])-I[1]*Math.sin(phi[1]+120*rad)-I[2]*Math.sin(phi[2]-120*rad);
 const IN=Math.hypot(INx,INy);
 let Umetrics=null;
 if(hasVoltage){
  const u=selU;
  const uavg=(u[0]+u[1]+u[2])/3;
  const umax=Math.max(...u),umin=Math.min(...u);
  const udev=Math.max(...u.map(x=>Math.abs(x-uavg)));
  const upct=uavg?udev/uavg*100:0;
  const udelta=umax?(umax-umin)/umax*100:0;
  let k2u=NaN,k0u=null;
  if(utype==='phase'){
   const sum=u[0]+u[1]+u[2];
   const radicand=u[0]*u[0]+u[1]*u[1]+u[2]*u[2]-u[0]*u[1]-u[0]*u[2]-u[1]*u[2];
   k2u=sum>0?Math.sqrt(Math.max(0,radicand))/sum*100:NaN;
   k0u=k2u;
  }else{
   k2u=uavg>0?(umax-umin)/(Math.sqrt(3)*uavg)*100:NaN;
  }
  const crit=typeof window!=='undefined'&&window.EANormative?window.EANormative.criterion('voltage_imbalance_pct'):null;
  const Ulimit=unorm==='gost'?(crit&&Number.isFinite(crit.value)?crit.value:2):UlimRaw;
  const Umeasured=unorm==='spread'?upct:k2u;
  const Uok=Number.isFinite(Umeasured)&&Umeasured<=Ulimit;
  const uphEq=utype==='phase'?u:[uavg/Math.sqrt(3),uavg/Math.sqrt(3),uavg/Math.sqrt(3)];
  const Unominal=utype==='phase'?Uph:Uph*Math.sqrt(3);
  const UnominalDev=Unominal?(uavg-Unominal)/Unominal*100:0;
  Umetrics={utype,u,Uavg:uavg,Umax:umax,Umin:umin,Udev:udev,Upct:upct,Udelta:udelta,K2U:k2u,K0U:k0u,Uphase:uphEq,unorm,Ulimit,Umeasured,Uok,Unominal,UnominalDev};
 }
 const powerU=hasVoltage?Umetrics.Uphase:[Uph,Uph,Uph];
 const P=I.map((x,i)=>powerU[i]*x*safeCos[i]/1000);
 const Q=I.map((x,i)=>powerU[i]*x*Math.sin(phi[i])/1000);
 const S=I.map((x,i)=>powerU[i]*x/1000);
 const Ptotal=P[0]+P[1]+P[2],Qtotal=Q[0]+Q[1]+Q[2],Stotal=S[0]+S[1]+S[2];
 return {I,cos:safeCos,board,limit,Uph,In,Kp,Pvyd,utype,unorm,hasCurrent,hasVoltage,mode:hasCurrent&&hasVoltage?'both':hasVoltage?'voltage':'current',Umetrics,avg,dev,pct,imax,imin,delta,phi,INx,INy,IN,P,Q,S,Ptotal,Qtotal,Stotal};
}
/* Отходящие линии и балансировка фаз.
 * Pрасч = Pуст·Кс; Qрасч = Pрасч·tg(arccos(cosφ)).
 * Однофазная линия: I = Pрасч·1000/(Uф·cosφ).
 * Трёхфазная линия: I = Pрасч·1000/(3·Uф·cosφ) — по 1/3 мощности на фазу.
 * По фазам суммируются P и Q, затем S=√(P²+Q²), I=S·1000/Uф, cosφ=P/S. */
const PHASE_KEYS=['L1','L2','L3'];
function phaseLineMetrics(line={},Uph=230){
 const name=String(line.name||'').trim();
 const P=Number(line.P),Ks=line.Ks===undefined||line.Ks===''?1:Number(line.Ks),cos=line.cos===undefined||line.cos===''?1:Number(line.cos),ph=String(line.ph||'L1');
 if(!Number.isFinite(P)||P<0)return{error:'Установленная мощность линии должна быть неотрицательным числом.'};
 if(!Number.isFinite(Ks)||Ks<=0||Ks>1.5)return{error:'Кс линии должен быть больше 0 и не больше 1,5.'};
 if(!Number.isFinite(cos)||cos<=0||cos>1)return{error:'cosφ линии должен быть числом от 0 до 1, не равным нулю.'};
 if(!['L1','L2','L3','3'].includes(ph))return{error:'Фаза линии: L1, L2, L3 или 3ф.'};
 const Pcalc=P*Ks,Qcalc=Pcalc*Math.tan(Math.acos(cos)),S=Pcalc/cos;
 const I=ph==='3'?Pcalc*1000/(3*Uph*cos):Pcalc*1000/(Uph*cos);
 return{name,P,Ks,cos,ph,locked:!!line.locked,id:line.id||'',Pcalc,Qcalc,S,I};
}
function phaseLinesMetrics(lines=[],Uph=230){
 const voltage=Number(Uph);
 if(!Number.isFinite(voltage)||voltage<=0)return{error:'Фазное напряжение должно быть больше нуля.'};
 if(!Array.isArray(lines))return{error:'Таблица отходящих линий должна быть массивом.'};
 const phases=PHASE_KEYS.map(()=>({P:0,Q:0})),computed=[];
 for(let i=0;i<lines.length;i++){
  const row=phaseLineMetrics(lines[i],voltage);
  if(row.error)return{error:`Линия ${i+1}: ${row.error}`};
  computed.push(row);
  if(row.ph==='3'){for(const phase of phases){phase.P+=row.Pcalc/3;phase.Q+=row.Qcalc/3}}
  else{const phase=phases[PHASE_KEYS.indexOf(row.ph)];phase.P+=row.Pcalc;phase.Q+=row.Qcalc}
 }
 const result=phases.map((phase,index)=>{const S=Math.hypot(phase.P,phase.Q);return{...phase,S,I:S*1000/voltage,cos:S?phase.P/S:1,phase:PHASE_KEYS[index]}});
 const Pinst=computed.reduce((sum,row)=>sum+row.P,0),P=computed.reduce((sum,row)=>sum+row.Pcalc,0),Q=computed.reduce((sum,row)=>sum+row.Qcalc,0);
 return{lines:computed,phases:result,I:result.map(row=>row.I),cos:result.map(row=>row.cos),Pinst,P,Q,S:Math.hypot(P,Q),count:computed.length};
}
function phaseBalanceEffective(v={}){
 if(String(v.src||'manual')!=='lines')return v;
 const lines=phaseLinesMetrics(Array.isArray(v.lines)?v.lines:[],v.Uph===undefined||v.Uph===''?230:v.Uph);
 if(lines.error)return{error:lines.error};
 return{...v,I1:lines.I[0],I2:lines.I[1],I3:lines.I[2],cos1:lines.cos[0],cos2:lines.cos[1],cos3:lines.cos[2],lineMetrics:lines};
}
function phaseBalanceCompare(a,b){
 if(a.maxI<b.maxI-1e-9)return -1;
 if(a.maxI>b.maxI+1e-9)return 1;
 if(a.dev<b.dev-1e-7)return -1;
 if(a.dev>b.dev+1e-7)return 1;
 if(a.moves!==b.moves)return a.moves<b.moves?-1:1;
 return 0;
}
function phaseBalanceBetter(a,b){
 const order=phaseBalanceCompare(a,b);
 if(order!==0)return order<0;
 return a.IN<b.IN-1e-9;
}
function balancePhaseLines(lines=[],options={}){
 const Uph=options.Uph===undefined||options.Uph===''?230:Number(options.Uph);
 const metrics=phaseLinesMetrics(lines,Uph);
 if(metrics.error)return{error:metrics.error};
 const rows=metrics.lines;
 const movable=[];
 rows.forEach((line,index)=>{if(String(line.ph||'L1')!=='3'&&!line.locked)movable.push(index)});
 if(!movable.length)return{error:'Нет однофазных незаблокированных линий: балансировать нечего.'};
 const base=PHASE_KEYS.map(()=>({P:0,Q:0}));
 for(const line of rows){
  if(String(line.ph||'L1')==='3'){for(const phase of base){phase.P+=line.Pcalc/3;phase.Q+=line.Qcalc/3}}
  else if(line.locked){const phase=base[PHASE_KEYS.indexOf(String(line.ph||'L1'))];phase.P+=line.Pcalc;phase.Q+=line.Qcalc}
 }
 const movableP=movable.map(index=>rows[index].Pcalc),movableQ=movable.map(index=>rows[index].Qcalc);
 const currentAssign=movable.map(index=>PHASE_KEYS.indexOf(String(rows[index].ph||'L1')));
 const movesFor=assign=>assign.reduce((sum,p,index)=>sum+(p!==currentAssign[index]?1:0),0);
 function evaluate(assign){
  const P=base.map(x=>x.P),Q=base.map(x=>x.Q);
  for(let j=0;j<assign.length;j++){const p=assign[j];P[p]+=movableP[j];Q[p]+=movableQ[j]}
  const S=P.map((p,index)=>Math.hypot(p,Q[index])),I=S.map(s=>s*1000/Uph),cos=P.map((p,index)=>S[index]?p/S[index]:1);
  const avg=(I[0]+I[1]+I[2])/3;
  return{P,Q,S,I,cos,avg,maxI:Math.max(...I),dev:I.reduce((sum,x)=>sum+(x-avg)*(x-avg),0),moves:movesFor(assign)};
 }
 function neutral(result){return phaseBalanceMetrics({I1:result.I[0],I2:result.I[1],I3:result.I[2],cos1:result.cos[0],cos2:result.cos[1],cos3:result.cos[2],Uph,board:'custom',lim:100}).IN}
 function baseScore(result){return{maxI:result.maxI,dev:result.dev,moves:result.moves,IN:0}}
 const beforeResult=evaluate(currentAssign),before=baseScore(beforeResult);
 before.IN=neutral(beforeResult);
 let bestAssign=currentAssign.slice(),bestResult=beforeResult,best=baseScore(beforeResult),bestIN=before.IN,exact=movable.length<=12;
 if(exact){
  const assign=currentAssign.slice();
  const visit=index=>{
   if(index===movable.length){
    const result=evaluate(assign),candidate=baseScore(result),order=phaseBalanceCompare(candidate,best);
    if(order<0){best=candidate;bestAssign=assign.slice();bestResult=result;bestIN=neutral(result)}
    else if(order===0){const inValue=neutral(result);if(inValue<bestIN-1e-9){best=candidate;bestAssign=assign.slice();bestResult=result;bestIN=inValue}}
    return;
   }
   for(let p=0;p<3;p++){assign[index]=p;visit(index+1)}
  };
  visit(0);
 }else{
  const order=movable.map((index,j)=>j).sort((a,b)=>movableP[b]-movableP[a]||movableQ[b]-movableQ[a]);
  const assign=currentAssign.slice();
  for(const j of order){
   let chosen=assign[j],chosenScore=null;
   for(let p=0;p<3;p++){
    assign[j]=p;
    const candidate=baseScore(evaluate(assign));
    if(!chosenScore||phaseBalanceCompare(candidate,chosenScore)<0){chosenScore=candidate;chosen=p}
   }
   assign[j]=chosen;
  }
  let improved=true,passes=0;
  while(improved&&passes<100){
   improved=false;passes++;
   const currentScore=baseScore(evaluate(assign));
   for(let j=0;j<assign.length&&!improved;j++){
    for(let p=0;p<3;p++){
     if(p===assign[j])continue;
     const old=assign[j];assign[j]=p;
     if(phaseBalanceCompare(baseScore(evaluate(assign)),currentScore)<0){improved=true;break}
     assign[j]=old;
    }
   }
   if(improved)continue;
   for(let a=0;a<assign.length&&!improved;a++)for(let b=a+1;b<assign.length&&!improved;b++){
    if(assign[a]===assign[b])continue;
    const first=assign[a],second=assign[b];assign[a]=second;assign[b]=first;
    if(phaseBalanceCompare(baseScore(evaluate(assign)),currentScore)<0)improved=true;
    else{assign[a]=first;assign[b]=second}
   }
  }
  bestResult=evaluate(assign);best=baseScore(bestResult);bestIN=neutral(bestResult);bestAssign=assign.slice();
 }
 best.IN=bestIN;
 const improved=phaseBalanceBetter(best,before);
 if(!improved){bestAssign=currentAssign.slice();bestResult=beforeResult;best=before}
 const afterResult=bestResult,after=best;
 const transfers=[];
 if(improved)movable.forEach((index,j)=>{const from=currentAssign[j],to=bestAssign[j];if(from!==to)transfers.push({index,id:rows[index].id||`line-${index+1}`,name:rows[index].name||`Линия ${index+1}`,from:PHASE_KEYS[from],to:PHASE_KEYS[to]})});
 return{ok:true,exact,Uph,movableCount:movable.length,improved,before:{I:beforeResult.I,cos:beforeResult.cos,pct:before.maxI?Math.max(...beforeResult.I.map(x=>Math.abs(x-beforeResult.avg)))/beforeResult.avg*100:0,delta:before.maxI?(before.maxI-Math.min(...beforeResult.I))/before.maxI*100:0,IN:before.IN},after:{I:afterResult.I,cos:afterResult.cos,pct:after.maxI?Math.max(...afterResult.I.map(x=>Math.abs(x-afterResult.avg)))/afterResult.avg*100:0,delta:after.maxI?(after.maxI-Math.min(...afterResult.I))/after.maxI*100:0,IN:after.IN},assignment:Object.fromEntries(movable.map((index,j)=>[rows[index].id||`line-${index+1}`,PHASE_KEYS[bestAssign[j]]])),transfers,note:exact?`Точный перебор ${movable.length} переносимых линий.`:`Переносимых линий больше 12: применён жадный алгоритм с локальными перестановками. Проверьте результат.`};
}
function vals(t,o={}){const v={};for(const[k,,d,,op]of t.f)v[k]=typeof d==='boolean'?d:op==='t'?d:(Array.isArray(op)&&typeof op[0][0]==='string'?d:N(d));return Object.assign(v,o)}
function runTests(){const out=[],g=typeof globalThis!=='undefined'?globalThis:null,hidden=['EANormative','EANormativeLinks'],saved={};if(g)for(const k of hidden){if(k in g){saved[k]=g[k];try{delete g[k]}catch(e){g[k]=undefined}}}const hide=()=>{if(g)for(const k of hidden)if(k in g){try{delete g[k]}catch(e){g[k]=undefined}}};try{for(const t of T)for(const[o,i,e,tol]of(t.t||[])){hide();const fn=t.__baseFn||t.fn;let r,ok=false;try{const row=fn(vals(t,o))[i];r=row?row[1]:undefined;ok=row?(typeof e==='string'?r===e:Math.abs(r-e)<=tol):false}catch(error){r='ошибка: '+String(error&&error.message||error)}out.push([t.n,r,e,ok])}}finally{if(g)for(const k of hidden)if(k in saved)g[k]=saved[k]}return out}
if(typeof module!=='undefined')module.exports={T,runTests,vals,SEC,N,fm,marginText,ROW,resultRowWith,eng,DG,r3,NE43,earho,RHO20,ALPHA,PHASE_KEYS,cableProfile,cableConductorTemp,cableTempLabel,cableOverloadCheck,overloadStandard,phaseLineMetrics,phaseLinesMetrics,phaseBalanceEffective,phaseBalanceMetrics,balancePhaseLines};
