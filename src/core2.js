// Расширение ядра: датчики температуры (РТД, термопары, термисторы, ИС), конвертеры, уровень и расход, метрология, ЧРП, энкодеры
(function(C){
const {T,N,fm,marginText,eng,NE43,earho,cableProfile,cableConductorTemp,cableTempLabel,cableOverloadCheck,overloadStandard,ROW}=C;
const Citations=typeof require==='function'?require('./normative-citations.js'):((typeof globalThis!=='undefined'&&globalThis.EACitations)||null);
const LD=typeof require==='function'?require('./lighting-data.js'):(typeof globalThis!=='undefined'?globalThis.EALightingData:null);
const PQ_RULES=standardRules('pue','power-quality')||{};
const PQ_UN=PQ_RULES.voltageClasses||{};
const HARM_LIMITS=PQ_RULES.harmonicLimits||{};
function harmonicVoltageLimit(un,order){
 const tab=HARM_LIMITS[String(un||'')];if(!tab||!Number.isInteger(order)||order<2)return null;
 const odd3Keys=Object.keys(tab.odd3).map(Number).sort((a,b)=>a-b),odd3Last=odd3Keys[odd3Keys.length-1];
 if(order%2===0){const ks=Object.keys(tab.even).map(Number).sort((a,b)=>a-b),last=ks[ks.length-1];return order>last?tab.even[last]:tab.even[order];}
 if(order%3===0){return order>odd3Last?tab.odd3[odd3Last]:tab.odd3[order];}
 const ks=Object.keys(tab.odd).map(Number).sort((a,b)=>a-b),last=ks[ks.length-1];if(order<5)return null;return order>last?tab.odd[last]:tab.odd[order];
}
function harmonicsTool(v){
 const raw=String(v.H==null?'':v.H).split(/[;,\s]+/).filter(Boolean).map(Number);
 if(!raw.length||raw.some(x=>!Number.isFinite(x)||x<0||x>1e7))return{error:'Введите неотрицательные амплитуды гармоник через запятую, точку с запятой или пробел'};
 const mode=String(v.mode||'percent'),kind=String(v.kind||'voltage'),un=String(v.un||'0.38');
 if(!['percent','absolute'].includes(mode))return{error:'Выберите вид расчёта из списка'};
 if(!['voltage','current'].includes(kind))return{error:'Выберите вид гармоник (напряжение или ток)'};
 if(kind==='voltage'&&!PQ_UN[un])return{error:'Выберите класс напряжения для норм гармоник из списка'};
 const H1=Number(v.H1);if(!Number.isFinite(H1)||H1<=0)return{error:'Амплитуда основной гармоники должна быть больше нуля'};
 let orders=[];const ordRaw=String(v.orders==null?'':v.orders).trim();
 if(ordRaw){orders=ordRaw.split(/[;,\s]+/).filter(Boolean).map(Number);if(orders.length!==raw.length||orders.some(x=>!Number.isInteger(x)||x<2||x>50))return{error:'Порядки гармоник — целые числа 2…50 через запятую, их число должно совпадать с числом амплитуд'};}
 const sum=Math.sqrt(raw.reduce((s,x)=>s+x*x,0)),thd=mode==='percent'?sum:sum/H1*100;
 const crit=typeof window!=='undefined'&&window.EANormative?window.EANormative.criterion('thd_limit_pct'):null,limit=crit?crit.value:8;
 const rows=[['THD',thd,'%',thd>limit?'warn':'ok'],...(crit?[['Пользовательский порог THD',limit,'%','warn']]:[]),['Число гармоник',raw.length,'шт']];
 if(kind==='voltage'){
  const tab=PQ_UN[un],st=thd<=tab.thd95?['ok','в пределах нормы 95 % времени']:thd<=tab.thd100?['warn','превышает норму 95 % времени, но не выше предела 100 % времени']:['bad','превышает предел 100 % времени'];
  rows.push(['Класс напряжения для ГОСТ 32144-2013',tab.label,''],['Предел THDu по ГОСТ 32144-2013 (95 % времени)',tab.thd95,'%'],['Предел THDu по ГОСТ 32144-2013 (100 % времени)',tab.thd100,'%'],['Проверка THDu по ГОСТ 32144-2013',st[1],'',st[0]]);
  if(orders.length){
   let anyBad=false,anyNotListed=false;
   orders.forEach((n,i)=>{const val=mode==='percent'?raw[i]:raw[i]/H1*100,lim=harmonicVoltageLimit(un,n);if(lim==null){anyNotListed=true;rows.push([`Гармоника ${n}`,`${fm(val,2)} % — предел для этого порядка не задан`,'','warn']);return;}const ok=val<=lim;if(!ok)anyBad=true;rows.push([`Гармоника ${n}`,`${fm(val,2)} % при пределе ${fm(lim,2)} %`,'',ok?'ok':'bad']);});
   rows.push(['Общая проверка отдельных гармоник напряжения',anyBad?'есть превышения пределов':anyNotListed?'проверены не все гармоники':'все указанные гармоники в пределах','',anyBad?'bad':anyNotListed?'warn':'ok']);
  }else rows.push(['Проверка отдельных гармоник','Укажите порядки гармоник (например, 3,5,7), чтобы проверить их по таблицам 1–3 ГОСТ 32144-2013','','warn']);
 }else rows.push(['Вид гармоник','ток (THDi)',''],['Примечание','ГОСТ 32144-2013 нормирует гармоники напряжения; универсального предела THDi для тока в нём нет — сравните с проектом и требованиями изготовителя.','','warn']);
 rows.push(['Формула','THD = √(ΣHₙ²). Для ввода в процентах относительно основной гармоники выберите «значения в %»; для абсолютных амплитуд нужно значение основной гармоники H₁','',''],['Оговорка','Нормы гармоник напряжения по ГОСТ 32144-2013 (таблицы 1–5) относятся к 10-минутным средним значениям за неделю и измерениям по IEC 61000-4-30 / ГОСТ 30804.4.30 класс A; единичное измерение не доказывает соответствие за неделю. Значения для напряжения и тока не взаимозаменяемы.','','warn']);
 return{rows,thd};
}
/* Ленивый доступ к базе аппаратов защиты: глобальный модуль в браузере, require в тестах. */
const PD=function(){
  const api=(typeof require==='function'?require('./protection-devices.js'):null)||(typeof globalThis!=='undefined'?globalThis.EAProtectionDevices:null);
  if(!api)throw new Error('модуль базы аппаратов защиты не загружен');
  return api;
};
const TEMP_RESISTANCE=typeof require==='function'?require('./temperature-resistance.js'):globalThis.EATemperatureResistance;
const CM=typeof require==='function'?require('./calculation-method.js'):globalThis.EACalculationMethod;
const safeResultText=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
/* Явно введённый/переданный ток имеет приоритет над табличной оценкой;
 * пустое поле (''/null/NaN/undefined) означает «взять из таблицы профиля». */
function optionalPositiveInput(raw){
 const provided=raw!==''&&raw!=null&&!(typeof raw==='number'&&Number.isNaN(raw));
 if(!provided)return {provided:false,value:null,invalid:false};
 const value=Number(raw);
 return {provided:true,value,invalid:!Number.isFinite(value)||value<=0};
}
function cableProtectAmpacityContext(v){
 const N=typeof window!=='undefined'&&window.EANormative?window.EANormative:null,profile=N?N.state.profile:'',cores=Math.max(2,Math.min(4,Math.round(Number(v.cores)||3))),ins=String(v.insul||'pvc')==='xlpe'?'XLPE':'PVC',install=String(v.install||'air'),installMethod=profile==='iec'?({air:'C',tray:'E',pipe:'B2',ground:'D1'})[install]||'C':profile==='pue'?({air:cores>=3?'pue-air-three-core':'pue-air-two-core',tray:'pue-tray-air',ground:cores>=3?'pue-ground-three-core':'pue-ground-two-core'})[install]||'pue-air-three-core':'',ampCtx={ph:3,install,material:v.mat,insulation:ins,installMethod,coreCount:cores,loadedConductors:cores,cableType:'multi-core',cableRatedVoltage:'750'},ampInfo=N&&typeof N.resolveAmpacityContext==='function'?N.resolveAmpacityContext({...ampCtx,material:v.mat,objectType:'cable'}):null,raw=ampInfo?ampInfo.ampacityMap:(N?N.ampacityTable(v.mat,ampCtx):null),tab=raw&&Object.keys(raw).length?raw:null,tableIz=tab&&tab[v.S],origin=ampInfo&&ampInfo.origin?ampInfo.origin:(N&&N.ampacityOrigin?N.ampacityOrigin(v.mat,ampCtx):'estimate');
 return {N,profile,ampCtx,ampInfo,tab,tableIz,origin};
}


/* Комплексная арифметика для IEC 60909-3 (последовательности R+jX). */
const cxAdd=(a,b)=>({r:a.r+b.r,i:a.i+b.i});
const cxSub=(a,b)=>({r:a.r-b.r,i:a.i-b.i});
const cxScale=(a,k)=>({r:a.r*k,i:a.i*k});
const cxDiv=(a,b)=>{const d=b.r*b.r+b.i*b.i;return{r:(a.r*b.r+a.i*b.i)/d,i:(a.i*b.r-a.r*b.i)/d}};
const cxAbs=a=>Math.hypot(a.r,a.i);
const cxStr=(a,digits=6)=>`${a.r.toFixed(digits)} ${a.i>=0?'+':'−'} j${Math.abs(a.i).toFixed(digits)}`;
const MU0_KM=4*Math.PI*1e-4;
function iec60909Delta(rho,f){const omega=2*Math.PI*f,mu0=4*Math.PI*1e-7;return 1.851*Math.sqrt(rho/(omega*mu0))}
function networkSc(v){
 const mode=String(v.mode||'three');
 const U=v.U,Ssc=v.Ssc,S=v.S,uk=v.uk,L=v.L,Scond=v.Scond,rho=v.rho,loop=v.loop;
 if(mode==='three'){
  if(!(U>0)||!(Ssc>0)||!(S>0)||!(uk>0)||!(L>=0)||!(Scond>0)||!(rho>0)||!(loop>0))
   return[['Ошибка','Напряжения, мощности, uк, сечение, ρ и коэффициент петли должны быть положительными; длина ≥ 0','','bad']];
  const Uph=U/Math.sqrt(3),Zgrid=U*U/(Ssc*1e6),Ztr=(uk/100)*U*U/(S*1000),Rc=rho*L/Scond*loop,Z=Math.sqrt((Zgrid+Ztr)**2+Rc**2),Ik=Uph/Z;
  return[['Оценка импеданса источника',Zgrid,'Ом',''],['Оценка импеданса трансформатора',Ztr,'Ом',''],['Сопротивление кабельной петли (R)',Rc,'Ом',''],['Оценка тока КЗ в конце линии',Ik,'А',''],['Оценка тока КЗ',Ik/1000,'кА',''],['Ограничение','Упрощённая модель: параметры источника/трансформатора приведены к стороне U; X кабеля, X/R, температура и минимальный режим сети отдельно не моделируются. Для проектного решения сверить методику IEC 60909-0 (комплексные сопротивления, c-фактор, метод эквивалентного источника).','','warn']];
 }
 if(mode==='double-earth'){
  const c=Number.isFinite(v.c)&&v.c>0?v.c:1.1;
  const nums=[U,v.R1d,v.X1d,v.R1f,v.X1f,v.R0f,v.X0f,c];
  if(nums.some(x=>!Number.isFinite(x))||!(U>0)||v.R1d<0||v.R1f<0||v.R0f<0)
   return[['Ошибка','U > 0; R ≥ 0; X, c конечны','','bad']];
  const Z1d={r:v.R1d,i:v.X1d},Z1f={r:v.R1f,i:v.X1f},Z0f={r:v.R0f,i:v.X0f};
  const den=cxAdd(cxAdd(cxScale(Z1d,6),cxScale(Z1f,2)),Z0f);
  const num=3*c*(U/1000);
  if(cxAbs(den)<=0)return[['Ошибка','Суммарный импеданс равен нулю','','bad']];
  const d2=den.r*den.r+den.i*den.i;
  const Ik={r:num*den.r/d2,i:-num*den.i/d2};
  const ikMag=cxAbs(Ik);
  /* Для малых токов КЗ (например, сети 0,4 кВ) показываем амперы, чтобы
   * округление до сотых кА не теряло значащие цифры. */
  const useAmps=ikMag<1;
  const curUnit=useAmps?'А':'кА';
  const curFactor=useAmps?1000:1;
  const ikDisp=useAmps?{r:Ik.r*1000,i:Ik.i*1000}:Ik;
  const rows=[
   ['Начальный ток двух одновременных замыканий на землю I″kEE (модуль)',ikMag*curFactor,curUnit,''],
   ['Составляющие I″kEE: Re + j·Im',cxStr(ikDisp,useAmps?3:6),curUnit,''],
   ['R(1)d',v.R1d,'Ом',''],['X(1)d',v.X1d,'Ом',''],['R(1)f',v.R1f,'Ом',''],['X(1)f',v.X1f,'Ом',''],['R(0)f',v.R0f,'Ом',''],['X(0)f',v.X0f,'Ом',''],
   ['|6Z(1)d + 2Z(1)f + Z(0)f|',cxAbs(den),'Ом',''],
   ['Коэффициент напряжения c',c,'','']
  ];
  const kappa=Number.isFinite(v.kappa)?v.kappa:0;
  if(kappa>0)rows.push(['Пиковый ток ipEE = κ·√2·I″kEE',kappa*Math.SQRT2*ikMag*curFactor,curUnit,'']);
  rows.push(['Формула','I″kEE = 3cU_n / (6Z(1)d + 2Z(1)f + Z(0)f) — IEC 60909-3:2009, 5.1.2, таблица 1, формула (8) для одноцепной радиальной линии при Z(1)=Z(2), M(1)=M(2).','','']);
  rows.push(['Ограничение','Применимо для сети с изолированной или резонансно-заземлённой нейтралью и простой радиальной схемы; при питании с двух сторон или сложной схеме используйте общие уравнения (5) с комплексными взаимными импедансами. Пиковый ток ipEE требует κ по IEC 60909-0.','','warn']);
  return rows;
 }
 if(mode==='earth-wire'||mode==='cable-r1'||mode==='cable-r3'){
  const f=Number.isFinite(v.f)&&v.f>0?v.f:50;
  const rhoSoil=Number.isFinite(v.rhoSoil)&&v.rhoSoil>0?v.rhoSoil:100;
  const delta=iec60909Delta(rhoSoil,f);
  const omega=2*Math.PI*f;
  const base=omega*MU0_KM/(2*Math.PI);
  const realMu=omega*MU0_KM/8;
  if(mode==='earth-wire'){
   const nw=v.nw===2?2:1;
   const RQ=v.RQ,rQ=v.rQ,mu=v.mu,dQL=v.dQL,dQ12=v.dQ12;
   if(![RQ,rQ,mu,dQL,dQ12].every(Number.isFinite)||RQ<0||rQ<=0||mu<=0||dQL<=0||dQ12<=0)
    return[['Ошибка','R′Q ≥ 0; rQ, μr, dQL, dQ12 > 0','','bad']];
   const rQm=rQ/1000,rQQ=nw===1?rQm:Math.sqrt(rQm*dQ12);
   const ZQ={r:RQ/nw+realMu,i:base*(mu/(4*nw)+Math.log(delta/rQQ))};
   const ZQL={r:realMu,i:base*Math.log(delta/dQL)};
   if(cxAbs(ZQ)<=0)return[['Ошибка','Z′Q равно нулю','','bad']];
   const r=cxSub({r:1,i:0},cxDiv(ZQL,ZQ));
   return[
    ['Эквивалентная глубина проникновения δ',delta,'м',''],
    ['Эквивалентный радиус троса rQQ',rQQ*1000,'мм',''],
    ['R′Q с возвратом через землю',ZQ.r,'Ом/км',''],
    ['X′Q с возвратом через землю',ZQ.i,'Ом/км',''],
    ['|Z′Q|',cxAbs(ZQ),'Ом/км',''],
    ['R′QL взаимное',ZQL.r,'Ом/км',''],
    ['X′QL взаимное',ZQL.i,'Ом/км',''],
    ['Коэффициент снижения r (комплексно)',cxStr(r),'',''],
    ['Модуль коэффициента снижения |r|',cxAbs(r),'',''],
    ['Доля тока в земле |r| от 3I0',cxAbs(r)*100,'%',''],
    ['Формула','r = 1 − Z′QL/Z′Q; Z′Q и Z′QL — IEC 60909-3:2009, формулы (34), (35); δ — формула (36) и таблица 2. Для двух тросов rQQ = √(rQ·dQ12).','',''],
    ['Ограничение','r — комплексный коэффициент для I_Eδ = r·3I0; для расчёта потенциалов заземлителей опор и станций нужны сопротивления заземления, схема сети и процедуры раздела 6. При стальных тросах с μr=75 результат зависит от ρ и схемы подвеса.','','warn']
   ];
  }
  const Rs=v.Rs,rs=v.rs;
  if(![Rs,rs].every(Number.isFinite)||Rs<0||rs<=0)return[['Ошибка','R′S ≥ 0; rS > 0','','bad']];
  if(mode==='cable-r1'){
   const ZS={r:Rs+realMu,i:base*Math.log(delta/(rs/1000))};
   const d2=ZS.r*ZS.r+ZS.i*ZS.i;
   const r1={r:Rs*ZS.r/d2,i:-Rs*ZS.i/d2};
   return[
    ['Эквивалентная глубина проникновения δ',delta,'м',''],
    ['R′S оболочки',Rs,'Ом/км',''],
    ['X′S оболочки с возвратом через землю',ZS.i,'Ом/км',''],
    ['|Z′S|',cxAbs(ZS),'Ом/км',''],
    ['Коэффициент снижения r1 (комплексно)',cxStr(r1),'',''],
    ['Модуль коэффициента снижения |r1|',cxAbs(r1),'',''],
    ['Доля тока в оболочке |1 − r1|',cxAbs(cxSub({r:1,i:0},r1)),'',''],
    ['Формула','r1 = R′S / [R′S + ωμ0/8 + jω(μ0/2π)·ln(δ/rS)] — IEC 60909-3:2009, 8.2.1, формулы (37)–(39).','',''],
    ['Ограничение','Формула для трёхжильного кабеля с металлической оболочкой/экраном, заземлёнными с обоих концов; применима при длине кабеля между станциями не менее ≈δ/2. Ток в оболочке I_SA = (1 − r1)·3I0A, ток в земле I_EδA = r1·3I0A.','','warn']
   ];
  }
  const d12=v.d12,d13=v.d13;
  if(![d12,d13].every(Number.isFinite)||d12<=0||d13<=0)return[['Ошибка','rS, d12, d13 > 0','','bad']];
  const req=Math.cbrt((rs/1000)*(d12/1000)*(d13/1000));
  const ZS={r:Rs+3*realMu,i:3*base*Math.log(delta/req)};
  const d2=ZS.r*ZS.r+ZS.i*ZS.i;
  const r3={r:Rs*ZS.r/d2,i:-Rs*ZS.i/d2};
  return[
   ['Эквивалентная глубина проникновения δ',delta,'м',''],
   ['Эквивалентный радиус ∛(rS·d12·d13)',req*1000,'мм',''],
   ['R′S оболочки',Rs,'Ом/км',''],
   ['X′S3 (три одножильных кабеля)',ZS.i,'Ом/км',''],
   ['|Z′S3|',cxAbs(ZS),'Ом/км',''],
   ['Коэффициент снижения r3 (комплексно)',cxStr(r3),'',''],
   ['Модуль коэффициента снижения |r3|',cxAbs(r3),'',''],
   ['Доля тока в оболочках |1 − r3|',cxAbs(cxSub({r:1,i:0},r3)),'',''],
   ['Формула','r3 = R′S / [R′S + 3ωμ0/8 + j3ω(μ0/2π)·ln(δ/∛(rS·d12·d13))] — IEC 60909-3:2009, 8.3.1, формула (48).','',''],
   ['Ограничение','Точное значение для треугольной конфигурации; для плоской конфигурации результат является достаточным приближением по IEC 60909-3. Сумма токов в оболочках I_SA = (1 − r3)·3I0A, ток в земле I_EδA = r3·3I0A.','','warn']
  ];
 }
 return[['Ошибка','Неизвестный режим расчёта КЗ','','bad']];
}

/* IEC 60364-4-44:2007+AMD1:2015, Table 44.B — required rated impulse withstand
 * voltage Uw, kV, by nominal installation voltage and overvoltage category.
 * The 230/400 row also applies to 277/480 and to IT systems at 220–240 V. */
const SPD_OVER_RULES=standardRules('pue','overvoltage')||{};
const SPD_RULES=standardRules('pue','spd')||{};
const SPD_UW_44B=SPD_OVER_RULES.uwTable||{};
const SPD_UW_LABEL=SPD_OVER_RULES.uwLabels||{};
const SPD_SYSTEMS=SPD_OVER_RULES.systems||[];
const SPD_MODES=SPD_OVER_RULES.modes||[];
const SPD_UW_SYSTEM=SPD_OVER_RULES.uwSystems||{};
function spdMinUc(system,u0,uLine,mode){
 const k=Number(SPD_RULES.minUcFactor);
 if(mode==='L-PE')return k*(system==='IT'?uLine:u0);
 if(mode==='L-L')return k*uLine;
 if(mode==='L-PEN')return(system==='TN-S'||system==='TN-C')?k*u0:null;
 return k*u0; /* L-N и N-PE */
}
function spdModeValid(system,phases,mode){
 if(mode==='L-PEN'&&!(system==='TN-S'||system==='TN-C'))return false;
 if(mode==='L-L'&&phases==='1P')return false;
 return true;
}
/* ГОСТ IEC 61643-12-2022, 7.4.4–7.4.5 и ГОСТ Р МЭК 62305-4-2016, приложение C:
 * ΔU=0,1·I·L (кВ при I в кА и L в м). При L≤0,5 м по 7.4.5 проверяется Up с запасом
 * 20 % по Uw, а ΔU отдельно не добавляется; при L>0,5 м используется Up/F=Up+ΔU
 * без 20 % запаса. При расстоянии ≥10 м учитывается возможное удвоение напряжения (k=2). */
function spdEffectiveUp(v,up,uw,idis){
 const wire=Number.isFinite(v&&v.wire)&&v.wire>=0?v.wire:0.5;
 const dist=Number.isFinite(v&&v.dist)&&v.dist>=0?v.dist:5;
 const wireLong=wire>Number(SPD_RULES.wireLongThresholdM);
 const delta=Number(SPD_RULES.wireDeltaFactor)*idis*wire;
 const deltaApplied=wireLong?delta:0;
 const upf=up+deltaApplied;
 const osc=dist>=Number(SPD_RULES.distanceDoubleM)?Number(SPD_RULES.distanceFactor):1;
 const effective=upf*osc;
 const limit=(wireLong?1:Number(SPD_RULES.shortWireLimitFactor))*uw;
 return{wire,dist,wireLong,delta,deltaApplied,upf,osc,effective,limit,ok:effective<=limit+1e-9};
}
function spdCheck(v){
 const kind=String(v.kind)==='signal'?'signal':'power';
 if(kind==='signal'){
  const num=(x,d)=>Number.isFinite(x)?x:d;
  const Umax=num(v.sigUmax,24),Uc=num(v.sigUc,30),UpCM=num(v.sigUpCM,500),UwCM=num(v.sigUwCM,1000),UpDM=num(v.sigUpDM,40),UwDM=num(v.sigUwDM,100),IL=num(v.sigIL,0),ILmax=num(v.sigILmax,0);
  if(![Umax,Uc,UpCM,UwCM,UpDM,UwDM,IL,ILmax].every(Number.isFinite)||Umax<=0||Uc<=0||UpCM<=0||UwCM<=0||UpDM<=0||UwDM<=0||IL<0||ILmax<0)
   return[['Ошибка','Напряжения > 0; вносимые потери ≥ 0','','bad']];
  const lpz=['0/1','1/2','2/3'].includes(String(v.sigLpz))?String(v.sigLpz):'1/2';
  const cat=['D1','C2','C1'].includes(String(v.sigCat))?String(v.sigCat):'C2';
  const reqMap=SPD_RULES.signalLpzCategory||{},reqCat=reqMap[lpz];
  const order=SPD_RULES.signalCategoryOrder||{},catOk=order[cat]>=order[reqCat];
  const ucOk=Uc+1e-9>=Umax,cmOk=UpCM+1e-9<UwCM,dmOk=UpDM+1e-9<UwDM;
  const rows=[
   ['Вид защищаемой линии','Сигнальная / телекоммуникационная',''],
   ['Uc ≥ максимального длительного напряжения сигнальной линии',ucOk?`Выполняется: ${Uc} В ≥ ${Umax} В`:`Не выполняется: ${Uc} В < ${Umax} В`,'',ucOk?'ok':'bad'],
   ['Up синфазный < импульсной стойкости ОИТ',cmOk?`Выполняется: ${UpCM} В < ${UwCM} В`:`Не выполняется: ${UpCM} В ≥ ${UwCM} В`,'',cmOk?'ok':'bad'],
   ['Up дифференциальный < импульсной стойкости ОИТ',dmOk?`Выполняется: ${UpDM} В < ${UwDM} В`:`Не выполняется: ${UpDM} В ≥ ${UwDM} В`,'',dmOk?'ok':'bad'],
   ['Граница ЗМЗ',lpz,''],
   ['Требуемая категория по таблице 4 ГОСТ IEC 61643-22-2022',reqCat,''],
   ['Категория УЗИП не ниже требуемой',catOk?`Выполняется: ${cat} ≥ ${reqCat} по уровню испытательного воздействия`:`Не выполняется: ${cat} ниже требуемой ${reqCat}`,'',catOk?'ok':'bad']
  ];
  if(IL>0&&ILmax>0){const ok=IL<=ILmax+1e-9;rows.push(['Вносимые потери УЗИП ≤ допустимых',ok?`Выполняется: ${IL} дБ ≤ ${ILmax} дБ`:`Не выполняется: ${IL} дБ > ${ILmax} дБ`,'дБ',ok?'ok':'bad']);}
  else rows.push(['Вносимые потери','Не заданы — проверьте по паспорту УЗИП и требованиям линии','','warn']);
  rows.push(
   ['ГОСТ IEC 61643-22-2022, 5.3 и 7.3.1.3','Uc выше максимального рабочего напряжения сигнальной линии; Up ниже импульсной стойкости ОИТ; учитывайте падение напряжения на выводах и параметры передачи (ёмкость, сопротивление, потери)','',''],
   ['ГОСТ IEC 61643-22-2022, 7.3.1.2 и таблица 4','УЗИП на границах ЗМЗ: 0/1 — D1, 1/2 — C2, 2/3 — C1 (категории по ГОСТ IEC 61643-21); координация каскадных УЗИП — раздел 9','',''],
   ROW.limitation('Ограничение','Не выполняются оценка риска по IEC 62305-2, расчёт координации каскадных УЗИП (раздел 9) и проверка параметров передачи (КСВ, NEXT, полоса); нужны данные изготовителя УЗИП и ОИТ.','', 'spd.check.scope',{limitationText:'предварительная проверка УЗИП: нужны расчёт риска, координация каскадов и данные изготовителя'})
  );
  const sigBad=rows.filter(r=>r[3]==='bad').map(r=>r[0]),sigWarn=rows.filter(r=>r[3]==='warn'&&!/^Ограничение$/.test(r[0])).map(r=>r[0]);
  rows.push(['Причина результата проверки УЗИП',
   `Сигнальная линия: Uc=${fm(Uc,2)} В, Up синф./дифф.=${fm(UpCM,2)}/${fm(UpDM,2)} В, граница ЗМЗ ${lpz} требует категорию ${reqCat}, принята ${cat}. `
   + (sigBad.length?`Не выполнены условия: ${sigBad.join('; ')}.`:'Проверенные обязательные условия выполняются.')
   + (sigWarn.length?` Требуют подтверждения: ${sigWarn.join('; ')}.`:''),
   '', sigBad.length?'bad':sigWarn.length?'warn':'ok']);
  return rows;
 }
 if(![v.Uc,v.Umax,v.Up,v.Uw,v.In,v.Ireq].every(Number.isFinite)||v.Uc<=0||v.Umax<=0||v.Up<=0||v.Uw<=0||v.In<0||v.Ireq<0)
  return[['Ошибка','Напряжения > 0; токи ≥ 0','','bad']];
 const globalProfile=typeof window!=='undefined'&&window.EANormative&&window.EANormative.state?window.EANormative.state.profile:'iec';
 const profile=String(v.normProfile||globalProfile)==='pue'?'pue':'iec';
 const system=SPD_SYSTEMS.includes(String(v.system))?String(v.system):'TN-S';
 const mode=SPD_MODES.includes(String(v.mode))?String(v.mode):'L-N';
 const a=v.Uc>=v.Umax,b=v.Up<=v.Uw,c=v.In>=v.Ireq;
 const rows=[
  ['Норматив для расчёта',profile==='pue'?'ПУЭ / ГОСТ':'IEC',''],
  ['Uc ≥ Uсети,max',a?'Выполняется':'Не выполняется','',a?'ok':'bad'],
  ['Up ≤ Uw оборудования',b?'Выполняется':'Не выполняется','',b?'ok':'bad'],
  ['In ≥ требуемого разрядного тока',c?'Выполняется':'Не выполняется','',c?'ok':'bad']
 ];
 const sys=SPD_UW_44B[v.sysVoltage]?String(v.sysVoltage):'230/400';
 const cat=SPD_UW_44B[sys][v.ovCat]?String(v.ovCat):'II';
 const uv=SPD_UW_SYSTEM[sys];
 const modeOk=spdModeValid(system,'3P',mode);
 const minUc=modeOk?spdMinUc(system,uv.u0,uv.uLine,mode):null;
 const ucMinOk=minUc!=null&&v.Uc+1e-9>=minUc;
 const eff=spdEffectiveUp({wire:v.wire,dist:v.dist},v.Up,v.Uw,v.In);
 const ucRef=profile==='iec'?'IEC 61643-12:2020, таблица 4':'ГОСТ IEC 61643-12-2022, таблица 4';
 rows.push(
  [ucRef+': минимальное рекомендуемое Uc для '+mode+' в системе '+system,modeOk?Number(minUc.toFixed(2)):'не применяется','В',modeOk?'':'warn'],
  ['Uc ≥ Uc,min по таблице 4 ('+(profile==='iec'?'IEC 61643-12:2020':'ГОСТ IEC 61643-12-2022')+')',ucMinOk?'Выполняется':'Не выполняется','',ucMinOk?'ok':'bad'],
  ['Up/F с учётом длины выводов и расстояния',eff.effective,'кВ',eff.ok?'ok':'bad'],
  ['Допустимый Up/F по Uw (запас 20 % при L≤0,5 м)',eff.limit,'кВ','']
 );
 if(profile==='iec'){
  const row=SPD_UW_44B[sys],req=row[cat],uwOk=v.Uw>=req;
  rows.push(
   ['IEC 60364-4-44, Table 44.B: Uw для '+SPD_UW_LABEL[sys]+' по категориям IV / III / II / I',`${row.IV} / ${row.III} / ${row.II} / ${row.I}`,'кВ',''],
   ['Требуемое Uw для категории '+cat,req,'кВ',''],
   ['Uw оборудования ≥ Uw,треб',uwOk?'Выполняется':'Не выполняется: принятое Uw ниже требуемого по Table 44.B','',uwOk?'ok':'bad'],
   ['IEC 62305-3:2010, 6.2.4–6.2.5','УЗИП должны соответствовать IEC 61643-1 и IEC 61643-21; Up ниже импульсного выдерживания изоляции; при необходимости — координированная система УЗИП по IEC 62305-4, п. 7','',''],
   ['IEC 60364-4-44, 443.3.2','При воздушном вводе и грозовой активности более 25 дней/год защита от атмосферных перенапряжений обязательна; Up не выше категории II по Table 44.B','',''],
   ROW.limitation('Ограничение','Не является расчётом риска молнии по IEC 62305. Table 44.B задаёт требуемое Uw, таблица 4 IEC 61643-12:2020 — минимальное Uc; выбор Iimp/Imax по анализу риска, координация каскадных УЗИП, Isccr/Ifi по паспорту и требования изготовителя не проверяются.','', 'spd.check.scope',{limitationText:'предварительная проверка УЗИП: нужны расчёт риска, координация каскадов и данные изготовителя'})
  );
 }else{
  const row=SPD_UW_44B[sys],req=row[cat],uwOk=v.Uw>=req;
  rows.push(
   ['ПУЭ 7.1.22','При воздушном вводе должны устанавливаться ограничители импульсных перенапряжений','',''],
   ['ГОСТ Р 59789-2021 (МЭК 62305-3:2010, MOD), 6.2.4–6.2.5','УЗИП должны соответствовать ГОСТ IEC 61643-11/-21; Up ниже уровня импульсного выдерживания изоляции; при необходимости — координированная система УЗИП по ГОСТ Р МЭК 62305-4-2016 и ГОСТ IEC 61643-12/-22','',''],
   ['ГОСТ Р 50571.4.44-2019, таблица 443.2: Uw для '+SPD_UW_LABEL[sys]+' по категориям IV / III / II / I',`${row.IV} / ${row.III} / ${row.II} / ${row.I}`,'кВ',''],
   ['Требуемое Uw для категории '+cat,req,'кВ',''],
   ['Uw оборудования ≥ Uw,треб',uwOk?'Выполняется':'Не выполняется: принятое Uw ниже требуемого по ГОСТ Р 50571.4.44-2019, таблица 443.2','',uwOk?'ok':'bad'],
   ['ГОСТ Р 50571.4.44-2019, 443.4; ГОСТ IEC 61643-12/-22','При воздушном вводе и атмосферных перенапряжениях защита УЗИП выбирается с учётом категории перенапряжения и Up ниже импульсной стойкости изоляции; для сигнальных цепей — по ГОСТ IEC 61643-22','',''],
   ROW.limitation('Ограничение','Не является расчётом риска молнии и полным выбором УЗИП по проектной методике. Для профиля ПУЭ/ГОСТ нужны тип системы, схема заземления, данные изготовителя, координация ступеней, длины соединений и требования ПУЭ/ГОСТ; расчёт риска по ГОСТ Р МЭК 62305-2 не выполняется.','', 'spd.check.scope',{limitationText:'предварительная проверка УЗИП: нужны расчёт риска, координация каскадов и данные изготовителя'})
  );
 }
 const sumBad=rows.filter(r=>r[3]==='bad').map(r=>r[0]),sumWarn=rows.filter(r=>r[3]==='warn'&&r[0]!=='Ограничение').map(r=>r[0]);
 rows.push(['Причина результата проверки УЗИП',
  `Силовая линия, профиль ${profile==='pue'?'ПУЭ / ГОСТ':'IEC'}: Uc=${fm(v.Uc,2)} В (сеть ${fm(v.Umax,2)} В, минимум по таблице 4 — ${minUc!=null?fm(minUc,2)+' В':'не применяется'}), Up=${fm(v.Up,2)} кВ, Uw=${fm(v.Uw,2)} кВ, Up/F=${fm(eff.effective,2)} кВ (предел ${fm(eff.limit,2)} кВ), In=${fm(v.In,2)} кА, требуется I ≥ ${fm(v.Ireq,2)} кА. `
  + (sumBad.length?`Не выполнены условия: ${sumBad.join('; ')}.`:'Проверенные обязательные условия выполняются.')
  + (sumWarn.length?` Требуют подтверждения: ${sumWarn.join('; ')}.`:''),
  '', sumBad.length?'bad':sumWarn.length?'warn':'ok']);
 return rows;
}
function spdSelect(v){
 const system=SPD_SYSTEMS.includes(String(v.system))?String(v.system):'TN-S';
 const phases=String(v.phases)==='3P'?'3P':'1P';
 const U=Number.isFinite(v.U)&&v.U>0?v.U:230;
 const mode=SPD_MODES.includes(String(v.mode))?String(v.mode):'L-N';
 const ct=String(v.ct)==='CT2'?'CT2':'CT1';
 const position=['incoming','distribution','load'].includes(String(v.position))?String(v.position):'incoming';
 const exposure=['switching','indirect','direct'].includes(String(v.exposure))?String(v.exposure):'indirect';
 const type=String(v.type)==='1'?'1':String(v.type)==='3'?'3':'2';
 const Uc=Number.isFinite(v.Uc)?v.Uc:275;
 const Up=Number.isFinite(v.Up)?v.Up:1.5;
 const Uw=Number.isFinite(v.Uw)?v.Uw:2.5;
 const In=Number.isFinite(v.In)?v.In:20;
 const Iimp=Number.isFinite(v.Iimp)?v.Iimp:12.5;
 const Imax=Number.isFinite(v.Imax)?v.Imax:0;
 const Ik=Number.isFinite(v.Ik)?v.Ik:6;
 const Isccr=Number.isFinite(v.Isccr)?v.Isccr:25;
 const Ifi=Number.isFinite(v.Ifi)?v.Ifi:0;
 const UT=Number.isFinite(v.UT)?v.UT:0;
 const Utov=Number.isFinite(v.Utov)?v.Utov:0;
 const wire=Number.isFinite(v.wire)?v.wire:0.5;
 const dist=Number.isFinite(v.dist)?v.dist:5;
 const backup=v.backup===true||v.backup==='true';
 if(!(U>0)||!(Uc>0)||!(Up>0)||!(Uw>0)||In<0||Iimp<0||Imax<0||Ik<0||Isccr<0||Ifi<0||wire<0||dist<0||UT<0||Utov<0)
  return[['Ошибка','Напряжения и U > 0; токи, длины, расстояния, UT/U_TOV ≥ 0','','bad']];
 const u0=phases==='3P'?U/Math.sqrt(3):U;
 const uLine=U;
 const modeOk=spdModeValid(system,phases,mode);
 const ucMin=modeOk?spdMinUc(system,u0,uLine,mode):null;
 const ucOk=ucMin!=null&&Uc+1e-9>=ucMin;
 const idischarge=type==='1'?Iimp:In;
 const eff=spdEffectiveUp({wire,dist},Up,Uw,idischarge);
 const upText=eff.ok?'Up/F ниже допустимого предела — условие по Uw выполняется':'Up/F превышает допустимый предел по Uw';
 const rows=[
  ['Система заземления',system+' / '+(phases==='3P'?'3P':'1P')+', '+U+' В',''],
  ['Тип УЗИП',type,''],
  ['Uc против номинального напряжения',ucOk?'Uc не ниже минимального рекомендуемого по таблице 4':'Uc ниже минимального рекомендуемого по таблице 4','',ucOk?'ok':'bad'],
  ['Up против импульсной стойкости',upText,'',eff.ok?'ok':'bad'],
  ['Вид подключения УЗИП',mode+(ct==='CT2'?' / CT2':' / CT1'),'',modeOk?'':'bad'],
  ['Класс испытаний УЗИП','', '', 'ok']
 ];
 if(position==='incoming'&&exposure==='direct'&&type!=='1'){rows[5][1]='Для ввода при прямых ударах молнии требуется УЗИП класса испытаний I';rows[5][3]='bad';}
 else if(position==='incoming'&&type==='3'){rows[5][1]='Тип 3 предназначен для установки возле оборудования, а не на вводе';rows[5][3]='bad';}
 else if(position==='load'&&type==='1'){rows[5][1]='Тип 1 обычно применяют на вводе; проверьте согласование с УЗИП выше по цепи';rows[5][3]='warn';}
 else rows[5][1]='Класс испытаний соответствует выбранному месту и воздействию';
 rows.push(
  ['Минимальное рекомендуемое Uc по таблице 4 ГОСТ IEC 61643-12-2022',modeOk?Number(ucMin.toFixed(2)):'не применяется','В',modeOk?'':'warn'],
  ['Расчётное Up/F (Up + 0,1·I·L при L > 0,5 м; при L ≤ 0,5 м — Up с запасом 20 % по Uw; при расстоянии ≥10 м ×2)',eff.effective,'кВ',eff.ok?'ok':'bad'],
  [eff.wireLong?'Допустимый Up/F по Uw':'Допустимый Up по Uw (запас 20 % при L ≤ 0,5 м)',eff.limit,'кВ',''],
  ['ΔU на соединительных проводниках (0,1·I·L)',eff.delta,'кВ',''],
  ['Учёт ΔU',eff.wireLong?'Добавлено к Up в Up/F':`При L ≤ 0,5 м ΔU отдельно не добавляется: проверяется Up с запасом 20 % по Uw (справочно Up + ΔU = ${fm(Up+eff.delta,2)} кВ)`,'','']
 );
 const atmos=exposure==='indirect'||exposure==='direct';
 let reqIn=0;
 if(position==='incoming'&&atmos&&type==='2')reqIn=5;
 if(ct==='CT2'&&mode==='N-PE'&&atmos)reqIn=Math.max(reqIn,phases==='3P'?20:10);
 if(reqIn>0){
  const ok=In+1e-9>=reqIn;
  rows.push(['Требуемый In по ГОСТ IEC 61643-12-2022',reqIn,'кА','']);
  rows.push(['In ≥ требуемого по 7.5.2.3',ok?`Выполняется: ${In} кА ≥ ${reqIn} кА`:`Не выполняется: ${In} кА < ${reqIn} кА`,'',ok?'ok':'bad']);
 }
 let reqIimp=0;
 if(position==='incoming'&&exposure==='direct')reqIimp=12.5;
 if(ct==='CT2'&&mode==='N-PE'&&exposure==='direct'){const need=phases==='3P'?50:25;if(need>reqIimp)reqIimp=need;}
 if(reqIimp>0){
  const ok=Iimp+1e-9>=reqIimp;
  rows.push(['Требуемый Iimp по ГОСТ IEC 61643-12-2022',reqIimp,'кА','']);
  rows.push(['Iimp ≥ требуемого по 7.5.2.3',ok?`Выполняется: ${Iimp} кА ≥ ${reqIimp} кА`:`Не выполняется: ${Iimp} кА < ${reqIimp} кА`,'',ok?'ok':'bad']);
 }
 if(Imax>0){const ok=Imax+1e-9>=In;rows.push(['Imax ≥ In',ok?'Выполняется':'Не выполняется','кА',ok?'ok':'bad']);}
 const sccrOk=Isccr+1e-9>=Ik;
 rows.push(
  ['Ожидаемый ток КЗ в точке установки',Ik,'кА',''],
  ['Isccr ≥ ожидаемого тока КЗ (7.5.2.4)',sccrOk?`Выполняется: ${Isccr} кА ≥ ${Ik} кА`:`Не выполняется: ${Isccr} кА < ${Ik} кА`,'',sccrOk?'ok':'bad']
 );
 if(Ifi>0){
  const minIfi=(mode==='N-PE'&&['TN-S','TN-C','TT'].includes(system))?100:0;
  const reqIfi=Math.max(Ik*1000,minIfi);
  const ok=Ifi+1e-9>=reqIfi;
  rows.push(['Ifi ≥ ожидаемого тока КЗ и минимума N-PE',ok?`Выполняется: ${Ifi} А ≥ ${reqIfi} А`:`Не выполняется: ${Ifi} А < ${reqIfi} А`,'',ok?'ok':'bad']);
 }else{
  rows.push(['Ifi (номинальный ток отключения сопровождающего тока)','Не задано — проверьте по паспорту; для N-PE в TN/TT при указании должно быть не менее 100 А','','warn']);
 }
 if(UT>0||Utov>0){
  const ok=UT>0&&Utov>0&&UT+1e-9>=Utov;
  rows.push(['UT ≥ U_TOV (7.5.2.2)',ok?'Выполняется':'Не выполняется или не задано: проверьте UT и U_TOV','В',ok?'ok':'bad']);
 }
 rows.push(
  ['Резервная защита',backup?'согласование отмечено, проверить паспорт':'НЕ подтверждена по паспорту изготовителя','',backup?'warn':'bad'],
  ['ГОСТ IEC 61643-12-2022, таблица 4','Минимальное рекомендуемое Uc для выбранной системы и вида подключения УЗИП','',''],
  ['ГОСТ IEC 61643-12-2022, 7.4.4–7.4.5, 7.5.2.2–7.5.2.4, 7.5.6','Up/F с учётом длины выводов и расстояния; UT/TOV, In/Iimp, Isccr и Ifi','',''],
  ['ГОСТ Р МЭК 62305-4-2016, раздел 7 и приложение C','Система согласованных УЗИП; Up/F=Up+ΔU; при 10 кА — около 1 кВ/м; класс I при прямых ударах','',''],
  ROW.limitation('Ограничение','Не выполняется расчёт риска молнии по ГОСТ Р МЭК 62305-2 и координация каскадных УЗИП; сигнальные линии — по ГОСТ IEC 61643-22. Нужны данные изготовителя: Iimp/In/Imax, Isccr, Ifi, UT, схема включения и резервная защита.','', 'spd.select.scope',{limitationText:'предварительный подбор УЗИП: нужны расчёт риска, координация каскадов и данные изготовителя'})
 );
 const badRows=rows.filter(r=>r[3]==='bad').map(r=>r[0]),warnRows=rows.filter(r=>r[3]==='warn'&&r[0]!=='Ограничение').map(r=>r[0]);
 rows.push(['Причина выбора параметров УЗИП',
  `Тип УЗИП ${type}, Uc=${fm(Uc,2)} В, Up=${fm(Up,2)} кВ, In=${fm(In,2)} кА${type==='1'?`, Iimp=${fm(Iimp,2)} кА`:''}, Up/F=${fm(eff.effective,2)} кВ (предел ${fm(eff.limit,2)} кВ), Isccr=${fm(Isccr,2)} кА. `
  + (badRows.length?`Не выполнены проверки: ${badRows.join('; ')}.`:'Обязательные проверенные условия выполняются.')
  + (warnRows.length?` Требуют подтверждения: ${warnRows.join('; ')}.`:''),
  '', badRows.length?'bad':warnRows.length?'warn':'ok']);
 return rows;
}

/* Методики пилотных инструментов (п. 5.1 и 9 ТЗ): формула, нормативная основа,
 * область применимости и источники, по которым значения сверены. */
const METHODS={
 cable_overload_pue:{formula:'ПУЭ: k = I_overload / I_nominal; IEC 60853-1: M по формулам (7)/(15) и (8)–(12); IEC 60853-2: I₂ по формуле (8-1)',
  basis:'ПУЭ, гл. 1.3, п. {{pue.cableCu.number}}, табл. {{pue.overloadShort.number}} и {{pue.overloadEmergency.number}}; IEC 60364-4-43, п. 433.1; IEC 60853-1:1985; IEC 60853-2:1989',
  domain:'ПУЭ: кабели до 10 кВ с бумажной пропитанной изоляцией (табл. {{pue.overloadShort.number}}/{{pue.overloadEmergency.number}}), полимерная изоляция (п. {{pue.cableCu.number}}) с ограничениями по напряжению, сроку эксплуатации и числу суток; IEC: защита от перегрузки, циклический фактор для одиночной цепи и групп по IEC 60853-1 без учёта теплоёмкости, послеаварийный ток по IEC 60853-2 при заданном отношении θR(t)/θR(∞). Полная тепловая сеть кабеля по IEC 60853-2 не моделируется.',
  sources:['ПУЭ-{{pue.overloadShort.number}}','ПУЭ-{{pue.overloadEmergency.number}}','topeng-pue-1.3','elars-pue-1.3','gost-r-50571-4-43-2012-overload','iec-60853-1-1985','iec-60853-2-1989']},
 winding_temperature_resistance:{formula:'T₂ = (R₂/R₁)·(K + T₁) − K',
  basis:'IEC 60034-1, п. 8.6.2.2; ГОСТ 183-74 (метод сопротивления и предельные превышения температуры обмоток электрических машин)',
  domain:'Метод даёт среднюю температуру обмотки; надбавка до наиболее горячей точки задаётся отдельно (10 K).',
  sources:['IEC-60034-1-8.6.2.2','amperis-iec60034-1','econotests-winding-temperature','vertex-resistance-method','industrialmonitor-hotspot']},
 resistance_tcr_two_point:{formula:'α = (R₂ − R₁)/(R₁·(T₂ − T₁)); TCR = α·10⁶',
  basis:'JCGM 100 (GUM), раздел 5.1; ГОСТ 6651-2009 / IEC 60751 — НСХ термометров сопротивления (справочно)',
  domain:'Оценка применима к образцу и диапазону между двумя точками; при малой разности температур погрешность растёт.',
  sources:['JCGM-100-5.1','IEC-60751','IEC-60028','vertex-resistance-method']},
 selectivity_check:{formula:'Δt = t_up(I) − t_down(I) ≥ Δt_margin; энергия: I²t_down ≤ I²t_up',
  basis:'IEC 60947-2, IEC 60947-4-1',
  domain:'Точечная проверка не доказывает селективность во всём диапазоне токов.',
  sources:['IEC-60947-2','IEC-60947-4-1','abb-selectivity-standards','impedyme-energy-selectivity','se-selectivity-blog']},
 accel:{formula:'t_min = J·ω/(M_дв − M_наг), ω = 2π·n/60',
  basis:'Кинематика разгона с постоянной разностью моментов; момент двигателя при разгоне — из паспорта привода',
  domain:'Модель предполагает постоянную скорость и постоянную разность моментов. Фактическое время разгона ограничивают настройки привода (линейное или S-образное ускорение) и кривая момента двигателя; паспортные данные приводов в приложение не встроены.',
  sources:['accel-drive-torque','accel-inertia-method']},
 enc:{formula:'c = PPR·x; f_канала = PPR·n/60; f_счёта = c·n/60; θ = 360/c',
  basis:'Частотно-импульсное измерение оборотов и метод счёта энкодера (PPR, кратность x, частота канала A)',
  domain:'Расчёт предполагает, что счётчик выдаёт импульсы по каналу A с частотой fmax. Предельная частота входа ПЛК задаётся изготовителем и в приложение не встроена; для приводов с собственным делением частоты нужен паспорт привода.',
  sources:['enc-incremental-method','enc-plc-input-limit']},
 dpflow_iso5167_equation:{ formula:'q_m = C·ε·A₂/√(1−β⁴)·√(2·Δp·ρ₁), β = d/D, A₂ = π·d²/4; q_v = q_m/ρ₁',
  basis:'ISO 5167-1:2016 — общее уравнение измерительного сужающего устройства; коэффициент расхода C и коэффициент расширения ε берутся из корреляций выбранного типа устройства',
  domain:'Рассчитывается только общее уравнение для установившегося однофазного потока. Тип устройства, схема отбора давления, коэффициент сжимаемости газа (ISO 5167-2) и поправка на шероховатость трубы для устройств с большим β не моделируются, поэтому C и ε вводятся пользователем. Для газового потока и для пульсирующего или двухфазного потока инструмент неприменим.',
  sources:['dpflow-iso5167-method','iso-5167-2-gas']},
 dpflow:{ formula:'q = q_max·√(Δp/Δp_max) — расход по измеренному перепаду',
  basis:'Эмпирическая зависимость расхода от перепада: расход пропорционален корню из отношения перепадов',
  domain:'Это оценка по перепаду, а не расчёт по ISO 5167: тип и геометрия устройства, свойства среды, число Рейнольдса и коэффициент расхода не учитываются. Для измерения расхода сужающим устройством применяйте инструмент «Диафрагма / сопло: расчёт по уравнению ISO 5167».',
  sources:['dpflow-empirical-scaling','dpflow-iso5167-method']},
 emc_coupling_estimate:{ formula:'I_c = 2π·f·C·U; V_m = 2π·f·M·I — ёмкостный ток связи и индуктивно наведённое напряжение',
  basis:'Ёмкостная и индуктивная связь между источником помехи и измерительной цепью — оценка по сосредоточенным параметрам',
  domain:'Оценка порядка величины: реальная геометрия трасс, длина параллельного пробега, экраны и заземление не учитываются; ёмкостная и индуктивная составляющие не суммируются арифметически без фазовой информации. Результат не является подтверждением ЭМС-совместимости.',
  sources:['emc-capacitive-coupling','emc-inductive-coupling']},
 gas_standard_conditions_full:{ formula:'Q_b = Q·(p/p_b)·(T_b/T)·(Z_b/Z); ρ_раб = ρ_b·(p/p_b)·(T_b/T)·(Z_b/Z)',
  basis:'Приведение газа к базовым условиям с поправкой на коэффициент сжимаемости (уравнение состояния реального газа в приближении идеального газа)',
  domain:'Коэффициенты сжимаемости Z и Z_b и базовая плотность вводятся пользователем и должны соответствовать составу газа и указанным условиям; модель состояния газа не рассчитывается и не валидируется. Давление только абсолютное.',
  sources:['gas-standard-conditions-ideal-gas','gas-compressibility-factor']},
 lightning_protection_screen_mesh:{ formula:'Сетчатый молниеприёмник: предельный размер ячейки по классу LPS; требуемое число ячеек по длине и ширине кровли — ⌈L/a⌉ и ⌈W/a⌉',
  basis:'IEC 62305-1: классы LPS I–IV, предельные размеры ячейки сетки 5/10/15/20 м; упрощённая геометрическая оценка',
  domain:'Только предварительная геометрическая оценка по типовым размерам ячеек: число молниеприёмников, их расположение, ток молнии, разделительное расстояние, риск по IEC 62305-2 и требования к заземлению не рассчитываются. Шаг спусков вводится пользователем и нормативным не является.',
  sources:['iec-62305-lps-classes','iec-62305-rolling-sphere']},
 lightning_protection_screen:{ formula:'Метод катящегося шара: точка защищена, если √(R² − h²) ≥ b, где R — радиус шара по классу LPS, h — высота точки над плоскостью молниеприёмников, b — горизонтальное расстояние',
  basis:'IEC 62305-1: классы LPS I–IV, радиусы шара и предельные размеры ячейки сетки; упрощённая геометрическая оценка',
  domain:'Только предварительная геометрическая оценка по типовым размерам: расположение проводников, разделительное расстояние, металл кровли, риск по IEC 62305-2, опасность прикосновения и шага и национальные требования не проверяются. Шаг спусков вводится пользователем и нормативным не является.',
  sources:['iec-62305-lps-classes','iec-62305-rolling-sphere']},
 lightning_protection_screen_separation:{ formula:'Разделительное расстояние s = ki·kc·l/km; kc — таблица 12 (упрощённый подход 6.3.2) либо приложение C: C.1 — (h+c)/(2h+c); C.2 — 1/(2n)+0,1+0,2·∛(c/h); C.3 — таблица C.1 с интерполяцией по c/h; C.4 — kc1…kc4 и суммы по формулам (C.3)–(C.13); C.5 — правила деления тока в сетке',
  basis:'ГОСТ Р 59789-2021 (МЭК 62305-3:2010, MOD), 6.3.1, формула (4), таблицы 10–12, приложение C (рисунки C.1–C.4, таблица C.1); IEC 62305-3:2010, Annex C',
  domain:'Реализованы упрощённый подход 6.3.2 и расчёт kc по приложению C (C.1–C.5), включая интерполяцию таблицы C.1; области применимости C.2 (n ≥ 4, c и h 3–20 м) и C.3 (c/h 0,33–2,00) проверяются явно. Проверка фактической трассы и сопротивлений заземлителей выполняется проектом. Если металлический или железобетонный каркас электрически непрерывен, разделительное расстояние не требуется.',
  sources:['gost-r-59789-2021-6.3','iec-62305-3-separation']},
 cable_routing_planner:{ formula:'Проверочный лист маршрута: ограничения по среде, пересечению с силовыми трассами, экранированию, доступу и уравниванию потенциалов',
  basis:'Проектные ограничения прокладки: разделение силовых и слаботочных трасс, экранирование, доступ для обслуживания, уравнивание потенциалов',
  domain:'Это проверочный лист, а не расчёт безопасной трассы: длина, стоимость, нагрев, падение напряжения и резерв длины не считаются, а нормы расстояний и разделения трасс не проверяются по документу проекта. Для проверки длины и падения напряжения используйте кабельные расчёты.',
  sources:['emc-routing-checklist','iec-62305-separation-distances']},
 emc_cable_guidance:{ formula:'Рекомендации по прокладке и экранированию измерительных линий: разнос трасс, экран и его заземление, уравнивание потенциалов',
  basis:'Рекомендации изготовителей приводов и стандарты ЭМС: разнесение трасс, экранирование, заземление экрана и низкоимпедансное уравнивание потенциалов',
  domain:'Рекомендательный характер: расчётный уровень помехи, реальная геометрия трасс и требования конкретного привода не проверяются; решение по ЭМС принимает проектировщик по документам изготовителя и объекта.',
  sources:['emc-instrument-line-guidance','iec-61000-6-2-emc']},
 intrinsic_safety_loop_check:{ formula:'Проверка энергетических параметров: U_o ≤ U_i; I_o ≤ I_i; P_o ≤ P_i; C_i + C_каб ≤ C_o; L_i + L_каб ≤ L_o',
  basis:'IEC 60079-11 (параметры искробезопасных цепей) и IEC 60079-14 — сравнение параметров источника и цепи',
  domain:'Только предварительная проверка энергетических параметров: сертификаты, группа газа или пыли, уровень защиты EPL, температурный класс, схема искробезопасности и требования к разделительным барьерам не проверяются и в приложение не встроены. Решение принимает сертифицированная организация.',
  sources:['iec-60079-11-intrinsic-safety','iec-60079-14-installation']},
 pid_closed_loop_sim:{ formula:'dy/dt = (K·u(t − L) − y)/τ; u = Kp·e + ∫Ki·e·dt + Kd·de/dt; интегрирование явным методом Эйлера с шагом dt',
  basis:'Модель объекта первого порядка с чистым запаздыванием и ПИД-регулятором с ограничением исполнительного сигнала; численное интегрирование явным методом Эйлера',
  domain:'Учебная модель одного контура: объект первого порядка, чистое запаздывание, производная по измерению (без фильтра D), насыщение и условный anti-windup. Не моделируются шум, возмущения, deadband, ограничение скорости изменения исполнительного сигнала, нелинейность объекта и правила безопасного отключения. Модель не является проверкой устойчивости и настройки реального контура',
  sources:['pid-first-order-object-model', 'pid-euler-explicit', 'pid-anti-windup-conditional']},
 pipe_sizing_flow:{ formula:'v = Q/A, A = π·D²/4; Re = ρ·v·D/μ; Δp = (f·L/D + ΣK)·ρ·v²/2; D по скорости = √(4·Q/(π·v_max))',
  basis:'Уравнение Дарси–Вейсбаха для потерь давления и число Рейнольдса для определения режима течения; коэффициент трения Дарси — по формуле Коулбрука–Уайта (режим «из расчёта») или из проверенной корреляции и диаграммы (режим «введённый пользователем»)',
  domain:'Модель несжимаемой жидкости в круглой трубе по внутреннему диаметру; потери — линейные (Дарси) и местные (ΣK). В автоматическом режиме коэффициент трения рассчитывается по формуле Коулбрука–Уайта для круглой трубы из введённой шероховатости. Для некруглых сечений, сжимаемого газа, двухфазной среды, кавитации и критического истечения нужна другая модель',
  sources:['pipe-darcy-weisbach', 'pipe-reynolds', 'pipe-colebrook-white']},
 process_second_order_smith:{ formula:'Два апериодических звена: g(t) = 1 − (τ₁·e^(−t/τ₁) − τ₂·e^(−t/τ₂))/(τ₁ − τ₂), при τ₁ = τ₂: g = 1 − e^(−t/τ)·(1 + t/τ). Колебательное звено: g = 1 − e^(−ζ·ωₙ·t)·[cos(ω_d·t) + ζ/√(1−ζ²)·sin(ω_d·t)], ω_d = ωₙ·√(1−ζ²). Вход сдвинут на L',
  basis:'Переходная характеристика линейного объекта второго порядка (аналитическое решение уравнения движения)',
  domain:'Аналитический отклик линейной модели без насыщения, шума, возмущений и ограничений исполнительного механизма. Это не симуляция замкнутого контура с предиктором Смита: для настройки предиктора нужна идентифицированная модель и отдельная проверка несовпадения модели с процессом',
  sources:['second-order-transfer-function', 'smith-predictor-principle']},
 smith_predictor_sim:{ formula:'Объект: dy/dt = (K·u(t − L) − y)/τ; модель: dym/dt = (Km·u(t − Lm) − ym)/τm; обратная связь предиктора: ŷ = ym + (y − ym(t − Lm)); e = sp − ŷ; u = Kp·e + ∫Ki·e·dt с насыщением в [umin, umax]',
  basis:'Принцип предиктора Смита: модель объекта без запаздывания в обратной связи и отдельная модель запаздывания; численное интегрирование явным методом Эйлера',
  domain:'Учебная модель одного контура с линейным объектом первого порядка и чистым запаздыванием. Не моделируются шум, возмущения, нелинейность, фильтр производной, ограничение скорости изменения и правила безопасного отключения. Сравнение с обычной обратной связью показывает влияние запаздывания, но не является проверкой настройки реального контура',
  sources:['smith-predictor-principle', 'pid-first-order-object-model', 'pid-euler-explicit']},
 transformer_parallel_compat:{ formula:'k₁ = U₁/V₁, k₂ = U₂/V₂; Δk = |k₁ − k₂|/((k₁ + k₂)/2)·100 %; Δuk = |uk₁ − uk₂|/((uk₁ + uk₂)/2)·100 %; при общей нагрузке S_нагр распределение S₁,нагр ≈ S_нагр·(S₁/uk₁)/(S₁/uk₁ + S₂/uk₂) и аналогично для второго трансформатора',
  basis:'Условия параллельной работы трансформаторов: совпадение группы соединения и векторной группы, близость коэффициентов трансформации и напряжений короткого замыкания; распределение нагрузки по S_i/uk_i',
  domain:'Предварительная проверка по введённым данным: совпадение обозначения группы не подтверждает совпадение фазового сдвига. Распределение нагрузки — оценка по S_i/uk_i для одинаковых коэффициентов трансформации и близких uk; циркуляционный ток, ответвления, полные импедансы и условия РЗА не рассчитываются. Параллельное включение допускается только после инженерной проверки по паспортам и проекту',
  sources:['transformer-parallel-criteria', 'iec-60076-1-parallel']},
 terminal_distribution_check:{ formula:'Проверки: I ≤ Iz (допустимый ток провода); I ≤ It (номинальный ток клеммы по паспорту); Smin ≤ S ≤ Smax (диапазон сечения клеммы)',
  basis:'Подбор клеммников и распределение по шине 24 В DC: сравнение введённых данных с паспортными значениями изготовителя (ток, сечение, число ветвей)',
  domain:'Инструмент сравнивает введённые значения с паспортными: нормативная таблица клеммников не встроена, все номиналы вводятся пользователем. Распределение токов по ветвям, ток общей перемычки (шины), дерейтинг при соседних клеммах, температурная коррекция, торцевые заглушки, маркировка и PE/N не рассчитываются и должны проверяться по документации изготовителя',
  sources:['terminal-distribution-checklist','iec-60947-7-1-terminal-blocks']},
 twowatt:{ formula:'Метод двух ваттметров: P = W₁ + W₂; Q = √3·(W₁ − W₂) (знак по схеме подключения); S = √(P² + Q²); cosφ = P/S. По линейным значениям: S = √3·U·I; P = S·cosφ; Q = S·√(1 − cos²φ)',
  basis:'Метод двух ваттметров (Арона) для трёхпроводной трёхфазной системы; при симметричной нагрузке — расчёт полной мощности по линейным значениям',
  domain:'Метод применим к симметричной трёхфазной нагрузке в трёхпроводной системе. Один ваттметр может показывать отрицательное значение при низком коэффициенте мощности. Для несимметричной нагрузки и четырёхпроводной системы нужна подходящая схема измерения; для метода U·I значение cosφ вводится пользователем',
  sources:['twowatt-aron-method', 'three-phase-power-balance']},
 kty84:{ formula:'Табличная характеристика KTY84 (R → t по таблице с шагом 1 Ом) либо квадратичное приближение R(t) = R25·(1 + α·Δt + β·Δt²), Δt = t − 25 °C (t → R)',
  basis:'Типовая характеристика KTY84/130 и KTY84/150 и квадратичное приближение — по документации изготовителя; обратный пересчёт по таблице',
  domain:'Табличный режим даёт типовую характеристику датчика с дискретностью 1 Ом и не учитывает разброс партии, погрешность измерения сопротивления и погрешность двухпроводной схемы. Квадратичное приближение применимо только в диапазоне −30…+130 °C и заменяет таблицу приближённо. Сопротивление линии вычитается как сопротивление двух проводов; сопротивление измерительного прибора в двухпроводной схеме не учитывается.',
  sources:['kty84-characteristic-table', 'kty84-quadratic-form']},

 resistance_temperature_correction:{ formula:'R(T) = R(Tref)·[1 + α·(T − Tref)]; α = TCR·10⁻⁶ при TCR в ppm/°C, α = TCR при TCR в 1/°C',
  basis:'JCGM 100 (GUM) и IEC 60051-1 — метрологическая основа; ГОСТ 6651-2009 — НСХ термометров сопротивления; ПУЭ гл. 1.8 / ПТЭЭП — испытания и пересчёт сопротивления изоляции (по объекту); линейная температурная поправка сопротивления',
  domain:'Линейная модель в пределах температурного диапазона, для которого задан коэффициент. Не учитываются нелинейность сопротивления, саморазогрев, тепловой градиент в обмотке и погрешность измерения температуры. Коэффициент вводится пользователем вместе с источником и статусом достоверности; без источника расчёт не выполняется.',
  sources:['JCGM-100-5.1', 'IEC-60051-instrument-accuracy']},

 rs485_modbus_timing:{formula:'t_char = N_bits / rate; t3,5 = 3,5·t_char; t_resp = t_device + t_frame; cycle = N_devices·(t_request + t_device + t_frame + t3,5); L_max = min(1200 m; 10⁸ / rate); N_max = (32·UL_std − 20·UL_failsafe) / UL',
  basis:'Modbus over Serial Line Specification and Implementation Guide V1.02 (кадрирование RTU, интервалы t1,5 и t3,5); TIA/EIA-485-A и RS-485 Design Guide (единичные нагрузки, предел длины и скорости)',
  domain:'Расчёт справочный и не заменяет проверку конкретного кабеля, терминаторов и фактического времени ответа устройства. Пределы длины и скорости относятся к витой паре с волновым сопротивлением 120 Ω; кривая «длина — скорость» зависит от типа кабеля и экранирования. Задержка распространения по кабелю в этих расчётах пренебрежимо мала по сравнению с миллисекундными задержками ответа.',
  sources:['modbus-serial-line-v1.02','ti-rs485-design-guide','analog-devices-rs485','maxlinear-an292-rs485','campbell-rs232-rs485-distances','episensor-modbus-rtu-timing']},
  rs485_termination:{formula:'R_term = Z0; C_term = (L · C\') / k (RC-согласование); P_term = V² / R_term (мощность на один терминатор); стандарт: 120 Ω на обоих концах; RC-согласование снижает мощность в установившемся режиме',
  basis:'TIA/EIA-485-A (RS-485 Standard): рекомендует согласование волновым сопротивлением линии (120 Ω для витой пары) на обоих концах шины. RC-termination (последовательный R+C) применяется для снижения постоянного тока через терминатор.',
  domain:'Расчёт справочный; выбор типа терминатора (R или RC) зависит от скорости, длины и требований к потреблению. Характеристическое сопротивление кабеля (Z0) и удельная емкость (C\') зависят от конкретного типа кабеля. Для длин > 100 м или высоких скоростей может потребоваться подбор C по осциллограмме.',
  sources:['tia-eia-485-a','ti-rs485-design-guide','analog-devices-rs485','maxim-rs485-termination','wdk-rs485-application-note']},
  vfd_filter_select:{formula:'k_I = I_ф/I_ЧРП; ΔI(%) = (k_I−1)·100; L_экв = L_каб (экранированный) или 0,65·L_каб (неэкранированный); рекомендация по моторному фильтру по L_экв (≤L_макс — не требуется; L_макс < L_экв ≤ 150 м — dU/dt; > 150 м — синус-фильтр); проверка ШИМ по типу устройства; ΔU и THDi — ориентировочные',
   basis:'ГОСТ IEC 61800-3-2016 / IEC 61800-3 (категории ЭМС C1–C4); ГОСТ IEC 60034-25-2016 / IEC 60034-25 (ограничение пиков напряжения и dU/dt); ГОСТ 32144-2013 (справочно для гармоник THDu при выборе сетевого дросселя)',
   domain:'Предварительный инженерный подбор и проверка совместимости входных и выходных фильтров ЧРП по току, длине моторного кабеля, частоте ШИМ, наличию экрана и категории ЭМС. Расчёт не заменяет таблицы совместимости и данные изготовителя ЧРП, фильтра и двигателя: пороги длины, частоты ШИМ и derating зависят от модели; категория ЭМС — требование к системе в целом, а не подтверждение измеренных уровней.',
   sources:['iec-61800-3-emc-categories','iec-60034-25-cable-length','gost-32144-2013-thd','vfd-motor-cable-capacitance']
  }
};
for(const [id,m] of Object.entries(METHODS))m.id=id;

/* ---------- РТД: датчики сгруппированы по номинальному сопротивлению R0, внутри группы по распространённости ---------- */
const RTD_RULES=standardRules('pue','rtd')||{};
const A85=(RTD_RULES.platinum||{}).a85||{A:3.9083e-3,B:-5.775e-7,C:-4.183e-12},A91=(RTD_RULES.platinum||{}).a91||{A:3.9690e-3,B:-5.841e-7,C:-4.330e-12},RTD_COPPER=RTD_RULES.copper||{alpha428:0.00428,alpha426:0.00426};
const RTD_COPPER_NL=RTD_COPPER.nonlinear428||{A:0.00428,B:-6.2032e-7,C:8.5154e-10,offsetC:6.7};
const RTD_NICKEL=RTD_RULES.nickel||{A:0.0054963,B:6.7556e-6,C:9.2004e-9,splitC:100};
const RTD=Object.fromEntries(Object.entries(RTD_RULES.sensors||{}).map(([id,s])=>{
 const params=s.type==='p'?(s.curve==='a91'?A91:A85):s.type==='c'?Number(RTD_COPPER[s.alphaKey]):null;
 return [id,[s.label,Number(s.R0),s.type,params,Number(s.tmin),Number(s.tmax),s.group]];
}));
if(!Object.keys(RTD).length){
 RTD.pt100=['Pt100 (α 0,00385, IEC 60751 / ГОСТ 6651-2009)',100,'p',A85,-200,850,'100 Ом'];
}
const WINDING_RULES=standardRules('pue','winding-temperature')||{};
const GR=['100 Ом','1000 Ом','50 Ом','500 Ом','10 Ом','200 Ом'],GRL={'100 Ом':'Номинал 100 Ом: Pt100, 100П, 100М, 100Н, Cu100 (самые распространённые)','1000 Ом':'Номинал 1000 Ом: Pt1000, 1000П, 1000М, 1000Н (длинные линии)','50 Ом':'Номинал 50 Ом: 50П, 50М, 50Н, Cu50','500 Ом':'Номинал 500 Ом: Pt500, 500П, 500М, 500Н','10 Ом':'Номинал 10 Ом: Pt10, 10П, 10М, 10Н (редкие, специальные)','200 Ом':'Номинал 200 Ом: Pt200, 200М (нестандартный номинал, старые системы)'};
const RTDOPT=GR.flatMap(g=>Object.keys(RTD).filter(k=>RTD[k][6]===g).map(k=>[k,RTD[k][0],GRL[g]]));
function rtdR(k,t){
 const d=RTD[k],R0=d[1];
 if(d[2]==='c')return R0*(1+d[3]*t);
 if(d[2]==='m')return t<0?R0*(1+RTD_COPPER_NL.A*t+RTD_COPPER_NL.B*t*(t+RTD_COPPER_NL.offsetC)+RTD_COPPER_NL.C*t*t*t):R0*(1+RTD_COPPER_NL.A*t);
 if(d[2]==='n')return t<=RTD_NICKEL.splitC?R0*(1+RTD_NICKEL.A*t+RTD_NICKEL.B*t*t):R0*(1+RTD_NICKEL.A*t+RTD_NICKEL.B*t*t+RTD_NICKEL.C*(t-RTD_NICKEL.splitC)*t*t);
 const p=d[3];return t>=0?R0*(1+p.A*t+p.B*t*t):R0*(1+p.A*t+p.B*t*t+p.C*(t-100)*t**3);
}
function rtdT(k,R){
 const d=RTD[k],R0=d[1],linear=d[2]==='c'?d[3]:d[2]==='m'?RTD_COPPER_NL.A:d[2]==='n'?RTD_NICKEL.A:d[3].A;
 let t=(R/R0-1)/linear;
 if(!Number.isFinite(t))return NaN;
 for(let i=0;i<40;i++){const f=rtdR(k,t)-R,df=(rtdR(k,t+.01)-rtdR(k,t-.01))/.02;if(!df)break;t-=f/df}
 return t;
}
/* IEC 60751:2022 — accuracy classes for industrial platinum resistance
 * thermometers (Table 2). The limit deviation is ±(a + b·|t|) °C, where t is
 * the modulus of the temperature in °C. The valid range depends on the sensing
 * element: wire-wound (W) or film (F). Class 2/3B is a special class described
 * in 5.2.3.3; its valid range is declared by the manufacturer and is not fixed
 * by Table 2. Table 1 (W 0,1 … F 0,6) applies to the bare platinum measuring
 * resistor, not to the assembled thermometer. */
const IEC60751_ACC=standardRules('iec','iec60751-accuracy')||{};
/* ГОСТ 6651-2009, таблица 2 — классы допусков и диапазоны измерений. */
const GOST6651_ACC=RTD_RULES.accuracyClasses||{};
function rtdAccuracyRows(d,v,t,prof){
 const rows=[];let tol=null,classLabel='',range=null;
 if(!v.acc||v.acc==='none')return {rows,tol,classLabel,range};
 if(prof==='pue'){
  const c=GOST6651_ACC[v.acc];
  if(!c)rows.push(['Класс точности ГОСТ 6651-2009','Класс '+v.acc+' не входит в ГОСТ 6651-2009 (доступны AA, A, B, C).','','warn']);
  else if(d[2]==='c')rows.push(['Класс точности ГОСТ 6651-2009','Градуировка «'+d[0]+'» не входит в таблицу 1 ГОСТ 6651-2009; класс допуска по ГОСТ не применяется — используйте паспорт.','','warn']);
  else{
   const matName=d[2]==='p'?'платинового ТС':d[2]==='m'?'медного ТС':d[2]==='n'?'никелевого ТС':'ТС';
   const matRange=d[2]==='p'?(c.platinum&&(v.accType==='film'?c.platinum.film:c.platinum.wire)):d[2]==='m'?c.copper:d[2]==='n'?c.nickel:null;
   if(!matRange){
    const avail=Object.keys(GOST6651_ACC).filter(k=>{const q=GOST6651_ACC[k];const rr=d[2]==='p'?(q.platinum&&(v.accType==='film'?q.platinum.film:q.platinum.wire)):d[2]==='m'?q.copper:d[2]==='n'?q.nickel:null;return !!rr});
    rows.push(['Класс точности ГОСТ 6651-2009','Класс '+v.acc+' для '+matName+' по ГОСТ 6651-2009 не предусмотрен'+(avail.length?'; доступны: '+avail.join(', '):'')+'.','','warn']);
   }else{
    tol=c.a+c.b*Math.abs(t);classLabel=c.label||v.acc;range=matRange;
    rows.push(['Класс точности ГОСТ 6651-2009',classLabel,'']);
    if(d[2]==='p')rows.push(['Исполнение чувствительного элемента',v.accType==='film'?'плёночный (F)':'проволочный (W)','']);
    rows.push(['Допуск класса при температуре '+t.toFixed(2)+' °C','±'+tol.toFixed(3),'°C']);
    const ok=t>=range[0]&&t<=range[1];
    rows.push(['Допустимый диапазон класса',range[0]+'…'+range[1]+' °C','',ok?'ok':'bad']);
    if(!ok)rows.push(['Внимание','Температура вне диапазона действия класса; предел ±('+c.a+' + '+c.b+'·|t|) к ней не применяется.','','bad']);
    const rLo=rtdR(v.s,t-tol),rHi=rtdR(v.s,t+tol);
    rows.push(['Допустимое сопротивление при этой температуре',Math.min(rLo,rHi).toFixed(4)+'…'+Math.max(rLo,rHi).toFixed(4),'Ом'],['Основание','ГОСТ 6651-2009, таблица 2 — классы допусков и диапазоны измерений; предел ±(a + b·|t|) °C; допуск по сопротивлению — по коэффициенту чувствительности (п. 5.6).','']);
   }
  }
 }else{
  const c=IEC60751_ACC[v.acc];
  if(!c)rows.push(['Класс точности IEC 60751','Неизвестный класс','','bad']);
  else if(prof!=='iec')rows.push(['Класс точности IEC 60751','Проверка класса доступна только в профиле IEC. В выбранном нормативе таблица IEC 60751 не применяется; выберите IEC в «Нормах» или используйте паспорт/ГОСТ датчика.','','warn']);
  else if(d[2]!=='p'||d[3]!==A85)rows.push(['Класс точности IEC 60751','Классы IEC 60751:2022 относятся к платиновым термометрам с α = 0,00385 °C⁻¹. Для выбранной градуировки ('+d[0]+') применяйте паспорт/ГОСТ; таблица IEC не подставляется.','','warn']);
  else{
   range=c.special?null:c[v.accType==='film'?'film':'wire'];tol=c.a+c.b*Math.abs(t);classLabel=c.label;
   rows.push(['Класс точности IEC 60751',c.label,''],['Исполнение чувствительного элемента',v.accType==='film'?'плёночный (F)':'проволочный (W)',''],['Допуск класса при температуре '+t.toFixed(2)+' °C','±'+tol.toFixed(3),'°C']);
   if(range){const ok=t>=range[0]&&t<=range[1];rows.push(['Допустимый диапазон класса',range[0]+'…'+range[1]+' °C','',ok?'ok':'bad']);if(!ok)rows.push(['Внимание','Температура вне диапазона действия класса; предел ±('+c.a+' + '+c.b+'·|t|) к ней не применяется.','','bad'])}
   else rows.push(['Допустимый диапазон класса','Специальный класс 2/3B: диапазон назначает изготовитель (5.2.3.3); Table 2 его не фиксирует','','warn']);
   const rLo=rtdR(v.s,t-tol),rHi=rtdR(v.s,t+tol);
   rows.push(['Допустимое сопротивление при этой температуре',Math.min(rLo,rHi).toFixed(4)+'…'+Math.max(rLo,rHi).toFixed(4),'Ом'],['Основание','IEC 60751:2022, Table 2 — классы точности термометров; предел ±(a + b·|t|) °C. Table 1 относится к платиновым измерительным резисторам без корпуса.','']);
  }
 }
 return {rows,tol,classLabel,range};
}
function rtdInsulationLimit(t){
 if(!Number.isFinite(t))return null;
 if(t>=15&&t<=35)return {min:100,range:'15…35 °C',voltage:'100 В DC (комнатная температура)'};
 if(t>35&&t<100)return {min:100,range:'15…35 °C',voltage:'100 В DC (комнатная температура)',conservative:true,gap:'35…100 °C'};
 if(t>=100&&t<=250)return {min:20,range:'100…250 °C',voltage:'10…50 В DC (повышенная температура)'};
 if(t>=251&&t<=450)return {min:2,range:'251…450 °C',voltage:'10…50 В DC (повышенная температура)'};
 if(t>=451&&t<=650)return {min:0.5,range:'451…650 °C',voltage:'10…50 В DC (повышенная температура)'};
 if(t>=651&&t<=850)return {min:0.2,range:'651…850 °C',voltage:'10…50 В DC (повышенная температура)'};
 return null;
}

/* ---------- KTY84: кремниевый PTC-датчик температуры ---------- */
// Типовая характеристика при токе датчика 2 мА, диапазон −40…+300 °C.
// Точки заданы через 10 °C (25 °C добавлена как номинальная), между ними —
// линейная интерполяция. Мин./макс. и предел погрешности относятся к
// исполнениям KTY84/130 и KTY84/150.
const KTY84_T=[-40,-30,-20,-10,0,10,20,25,30,40,50,60,70,80,90,100,110,120,130,140,150,160,170,180,190,200,210,220,230,240,250,260,270,280,290,300];
const KTY84_R=[359,391,424,460,498,538,581,603,626,672,722,773,826,882,940,1000,1062,1127,1194,1262,1334,1407,1482,1560,1640,1722,1807,1893,1982,2073,2166,2261,2357,2452,2542,2624];
const KTY84_MODELS={
 k130:{label:'KTY84/130',
  min:[340,370,403,437,474,514,555,577,599,645,694,744,797,852,910,970,1029,1089,1152,1216,1282,1350,1420,1492,1566,1641,1719,1798,1879,1962,2046,2132,2219,2304,2384,2456],
  max:[379,411,446,483,522,563,607,629,652,700,750,801,855,912,970,1030,1096,1164,1235,1309,1385,1463,1544,1628,1714,1803,1894,1988,2085,2184,2286,2390,2496,2600,2700,2791],
  err:[6.48,6.36,6.26,6.16,6.07,5.98,5.89,5.84,5.79,5.69,5.59,5.47,5.34,5.21,5.06,4.9,5.31,5.73,6.17,6.63,7.1,7.59,8.1,8.62,9.15,9.71,10.28,10.87,11.47,12.09,12.73,13.44,14.44,15.94,18.26,22.12]},
 k150:{label:'KTY84/150',
  min:[332,362,394,428,464,503,544,565,587,632,679,729,781,835,891,950,1007,1067,1128,1191,1256,1322,1391,1461,1533,1607,1683,1760,1839,1920,2003,2087,2172,2255,2333,2404],
  max:[386,419,455,492,532,574,618,641,665,713,764,817,872,929,989,1050,1117,1187,1259,1334,1412,1492,1574,1659,1747,1837,1931,2026,2125,2226,2329,2436,2543,2650,2751,2844],
  err:[8.85,8.76,8.7,8.65,8.61,8.58,8.55,8.54,8.53,8.5,8.46,8.42,8.37,8.31,8.25,8.17,8.66,9.17,9.69,10.24,10.8,11.37,11.96,12.58,13.2,13.85,14.51,15.19,15.88,16.59,17.32,18.15,19.36,21.21,24.14,29.05]}
};
const KTY84_QUAD_MIN=-30,KTY84_QUAD_MAX=130;
function kty84Interp(xs,ys,x){const n=xs.length;if(!(x>xs[0]))return ys[0];if(!(x<xs[n-1]))return ys[n-1];let i=0;while(i<n-2&&x>xs[i+1])i++;const k=(x-xs[i])/(xs[i+1]-xs[i]);return ys[i]+(ys[i+1]-ys[i])*k}
function kty84At(model,key,t){return kty84Interp(KTY84_T,KTY84_MODELS[model][key],t)}
function kty84TableR(t){return kty84Interp(KTY84_T,KTY84_R,t)}
function kty84TableT(R){const n=KTY84_T.length;if(R<KTY84_R[0])return{t:KTY84_T[0],inRange:false,clamped:-1};if(R>KTY84_R[n-1])return{t:KTY84_T[n-1],inRange:false,clamped:1};if(R===KTY84_R[0])return{t:KTY84_T[0],inRange:true,clamped:0};if(R===KTY84_R[n-1])return{t:KTY84_T[n-1],inRange:true,clamped:0};let i=0;while(i<n-2&&R>KTY84_R[i+1])i++;const k=(R-KTY84_R[i])/(KTY84_R[i+1]-KTY84_R[i]);return{t:KTY84_T[i]+(KTY84_T[i+1]-KTY84_T[i])*k,inRange:true,clamped:0}}
function kty84QuadR(t,R25,a,b){const x=t-25;return R25*(1+a*x+b*x*x)}
function kty84QuadT(R,R25,a,b){const c=1-R/R25;if(Math.abs(b)<1e-15){return Math.abs(a)>1e-15?{t:25+c/a,valid:true}:{t:NaN,valid:false}}const disc=a*a-4*b*c;if(!(disc>=0))return{t:NaN,valid:false,disc};const s=Math.sqrt(disc),r1=(-a+s)/(2*b),r2=(-a-s)/(2*b),x0=Math.abs(a)>1e-15?c/a:0;const inc=[r1,r2].filter(x=>Number.isFinite(x)&&a+2*b*x>0);const x=inc.length?inc.reduce((p,q)=>Math.abs(q-x0)<Math.abs(p-x0)?q:p):NaN;return Number.isFinite(x)?{t:25+x,valid:true,disc}:{t:NaN,valid:false,disc}}

/* ---------- Термопары (полиномы ITS-90, мВ) ---------- */
const TC_RULES=standardRules('pue','thermocouples')||{};
const TCD=TC_RULES.tcd||{},TCR=TC_RULES.tcr||{};
function emf(t,T){const d=TCD[t],s=d.s.find(x=>T>=x[0]&&T<=x[1])||(T<d.s[0][0]?d.s[0]:d.s[d.s.length-1]);let e=0;for(let i=s[2].length-1;i>=0;i--)e=e*T+s[2][i];if(d.x&&T>0)e+=d.x[0]*Math.exp(d.x[1]*(T-d.x[2])**2);return e}
function tcT(t,E){let lo=t==='B'?50:TCD[t].r[0],hi=TCD[t].r[1];for(let i=0;i<80;i++){const m=(lo+hi)/2;emf(t,m)<E?lo=m:hi=m}return(lo+hi)/2}
const TCOPT=[['K','K (ТХА): −200…+1200 °C','Универсальные (самые распространённые)'],['J','J (ТЖК): −40…+750 °C','Универсальные (самые распространённые)'],['N','N (ТНН): −200…+1300 °C','Универсальные (самые распространённые)'],['T','T (ТМКн): −200…+400 °C','Универсальные (самые распространённые)'],['E','E (ТХКн): −200…+900 °C','Универсальные (самые распространённые)'],['S','S (ТПП10): 0…+1600 °C','Платиновые (высокие температуры)'],['R','R (ТПП13): 0…+1600 °C','Платиновые (высокие температуры)'],['B','B (ТПР): +600…+1700 °C','Платиновые (высокие температуры)']];

/* ---------- Конвертеры единиц ---------- */
const mkc=(id,name,y,w,units,tests)=>({id,s:'cv',n:name,y,w,
 f:[['x','Значение',1,''],['u','Единица, в которой введено значение',0,'',units.map((u,i)=>[i,u[0]])]],
 fn(v){const b=v.x*units[v.u][1];return units.map(u=>[u[0],b/u[1],''])},
 th:'Значение переводится в базовую единицу и затем во все остальные. Результаты показаны во всех единицах сразу.',t:tests});
const PI=Math.PI;
const CV=[
 mkc('cv_len','Длина','длина метр дюйм фут миля мм см км ярд',2,[['м',1],['мм',1e-3],['см',1e-2],['км',1e3],['мкм',1e-6],['дюйм',.0254],['фут',.3048],['ярд',.9144],['миля',1609.344],['мил (1/1000 дюйма)',2.54e-5],['морская миля',1852]],[[{u:5},1,25.4,1e-6],[{u:8},0,1609.344,1e-6]]),
 mkc('cv_press','Давление','давление бар мпа кпа psi кгс мм рт ст атм',3,[['Па',1],['кПа',1e3],['МПа',1e6],['бар',1e5],['мбар',100],['кгс/см²',98066.5],['мм рт. ст.',133.322387415],['мм вод. ст.',9.80665],['атм',101325],['psi',6894.757293168],['дюйм вод. ст.',249.0889],['дюйм рт. ст.',3386.389]],[[{u:2},3,10,1e-9],[{u:3},9,14.5038,1e-3]]),
 mkc('cv_pow','Мощность','мощность ватт киловатт лошадиная сила btu ккал',4,[['Вт',1],['кВт',1e3],['МВт',1e6],['мВт',1e-3],['л.с. (метрическая)',735.49875],['л.с. (hp, британская)',745.69987158],['БТЕ/ч',.29307107],['ккал/ч',1.163],['кал/с',4.1868]],[[{u:1},4,1.35962,1e-4],[{u:7},0,1.163,1e-6]]),
 mkc('cv_energy','Энергия, работа','энергия джоуль квт час калория btu',9,[['Дж',1],['кДж',1e3],['МДж',1e6],['Вт·ч',3600],['кВт·ч',3.6e6],['кал',4.1868],['ккал',4186.8],['БТЕ',1055.05585],['фут-фунт',1.3558179483]],[[{u:4},3,1000,1e-9],[{u:6},4,.00116,1e-5]]),
 {id:'cv_battery',s:'cv',w:10,n:'Аккумулятор: А·ч ↔ Вт·ч и кВт·ч',show:{Ah:{field:'mode',equals:'ah2wh'},Wh:{field:'mode',equals:'wh2ah'}},y:'аккумулятор батарея ёмкость ампер час ач ватт час энергия напряжение',f:[['mode','Направление','ah2wh','',[['ah2wh','А·ч → Вт·ч'],['wh2ah','Вт·ч → А·ч']]],['Ah','Ёмкость аккумулятора',100,'А·ч'],['U','Номинальное напряжение',12,'В'],['Wh','Энергия аккумулятора',1200,'Вт·ч']],fn(v){if(!Number.isFinite(v.U)||v.U<=0)return[['Ошибка','Напряжение должно быть больше нуля','','bad']];if(v.mode==='ah2wh'){if(!Number.isFinite(v.Ah)||v.Ah<0)return[['Ошибка','Ёмкость должна быть неотрицательной','','bad']];const e=v.Ah*v.U;return[['Энергия',e,'Вт·ч'],['Энергия',e/1000,'кВт·ч'],['Энергия',e*3600,'Дж'],['Расчёт','E = Ah × U; номинальная оценка без учёта потерь и режима разряда','','warn']]}if(!Number.isFinite(v.Wh)||v.Wh<0)return[['Ошибка','Энергия должна быть неотрицательной','','bad']];const a=v.Wh/v.U;return[['Ёмкость',a,'А·ч'],['Эквивалентная энергия',v.Wh/1000,'кВт·ч'],['Расчёт','Ah = Wh / U; результат зависит от заданного номинального напряжения','','warn']]},th:'Для перехода между А·ч и Вт·ч обязательно нужно напряжение: Wh = Ah × V; Ah = Wh / V. Это номинальная оценка. Реально доступная энергия зависит от химии аккумулятора, тока разряда, температуры, старения, преобразователя и допустимой глубины разряда.',t:[[{mode:'ah2wh',Ah:100,U:12},0,1200,1e-9],[{mode:'wh2ah',Wh:1200,U:12},0,100,1e-9],[{mode:'ah2wh',Ah:0,U:12},0,0,1e-9]]},
 mkc('cv_speed','Скорость','скорость км/ч м/с узлы мили в час',5,[['м/с',1],['км/ч',1/3.6],['миля/ч',.44704],['узел',.514444],['фут/с',.3048],['м/мин',1/60]],[[{u:1,x:36},0,10,1e-9]]),
 mkc('cv_flow','Расход объёмный','расход м3/ч л/мин галлон cfm',6,[['м³/ч',1],['л/мин',.06],['л/с',3.6],['м³/с',3600],['л/ч',1e-3],['м³/мин',60],['галлон США/мин',.2271247],['куб. фут/мин (CFM)',1.69901082],['баррель/сут',.0066245]],[[{u:1,x:100},0,6,1e-9]]),
 mkc('cv_torque','Момент силы','момент н·м кгс·м фунт-сила фут',10,[['Н·м',1],['Н·см',.01],['кгс·м',9.80665],['кгс·см',.0980665],['фунт-сила·фут',1.3558179483],['фунт-сила·дюйм',.112984829]],[[{u:2},0,9.80665,1e-9]]),
 mkc('cv_force','Сила','сила ньютон кгс килоньютон фунт',11,[['Н',1],['кН',1e3],['кгс',9.80665],['тс',9806.65],['фунт-сила',4.4482216153],['дина',1e-5]],[[{u:2},0,9.80665,1e-9]]),
 mkc('cv_mass','Масса','масса кг грамм тонна фунт унция',7,[['кг',1],['г',1e-3],['мг',1e-6],['т',1e3],['фунт',.45359237],['унция',.028349523125],['центнер',100]],[[{u:4},0,.45359237,1e-9]]),
 mkc('cv_vol','Объём','объём литр м3 галлон баррель куб фут',8,[['л',1],['мл',1e-3],['м³',1e3],['см³',1e-3],['галлон США',3.785411784],['галлон брит.',4.54609],['баррель нефтяной',158.987294928],['куб. фут',28.316846592],['куб. дюйм',.016387064],['пинта США',.473176473]],[[{u:2},0,1000,1e-9],[{u:4},0,3.785411784,1e-9]]),
 mkc('cv_time','Время','время секунда минута час сутки год',12,[['с',1],['мс',1e-3],['мкс',1e-6],['мин',60],['ч',3600],['сут',86400],['нед',604800],['год (365 сут)',31536000]],[[{u:4},3,60,1e-9]]),
 mkc('cv_area','Площадь','площадь м2 га сотка акр дюйм фут',13,[['м²',1],['см²',1e-4],['мм²',1e-6],['км²',1e6],['га',1e4],['сотка (ар)',100],['дюйм²',6.4516e-4],['фут²',.09290304],['акр',4046.8564224]],[[{u:4},0,1e4,1e-6]]),
 {id:'cv_freq',s:'cv',w:14,n:'Частота и период',y:'частота период герц обороты рад/с фемтосекунда пикосекунда наносекунда микросекунда миллисекунда секунда',
  show:{u:{field:'mode',notEquals:'p2f'},pu:{field:'mode',equals:'p2f'}},
  f:[['mode','Что пересчитать','freq','',[['freq','Частота: перевод между единицами'],['p2f','Период → частота'],['f2p','Частота → период']]],['x','Значение',1,''],['u','Единица частоты',0,'',[[0,'Гц'],[1,'кГц'],[2,'МГц'],[3,'ГГц'],[4,'об/мин'],[5,'рад/с']]],['pu','Единица периода',4,'',[[0,'фс'],[1,'пс'],[2,'нс'],[3,'мкс'],[4,'мс'],[5,'с'],[6,'мин'],[7,'ч']]]],
  fn(v){
   const mode=String(v.mode||'freq'),x=+v.x,PF=[1e-15,1e-12,1e-9,1e-6,1e-3,1,60,3600],FU=[1,1e3,1e6,1e9,1/60,1/(2*Math.PI)];
   if(!Number.isFinite(x))return[['Ошибка ввода','Введите конечное число','','bad']];
   let f;
   if(mode==='p2f'){const pu=+v.pu;if(!(pu>=0&&pu<PF.length)||!(x>0))return[['Ошибка ввода','Период должен быть больше нуля, единица периода выбрана из списка','','bad']];f=1/(x*PF[pu]);}
   else{const u=+v.u;if(!(u>=0&&u<FU.length)||x<0)return[['Ошибка ввода','Частота должна быть неотрицательной, единица частоты выбрана из списка','','bad']];f=x*FU[u];if(mode==='f2p'&&!(f>0))return[['Ошибка ввода','Для перехода к периоду частота должна быть больше нуля','','bad']];}
   const T=f>0?1/f:null;
   const rows=[['Частота',f,'Гц'],['Частота',f/1e3,'кГц'],['Частота',f/1e6,'МГц'],['Частота',f/1e9,'ГГц']];
   for(const [label,k] of [['фс',1e15],['пс',1e12],['нс',1e9],['мкс',1e6],['мс',1e3],['с',1],['мин',1/60],['ч',1/3600]])rows.push(['Период',T===null?'—':T*k,label]);
   rows.push(['Угловая частота ω',2*Math.PI*f,'рад/с'],['Угловая скорость',360*f,'°/с'],['Обороты',60*f,'об/мин'],['Примечание','Период — величина, обратная частоте: T = 1/f. Для нулевой частоты период не определён.','','warn']);
   return rows;
  },
  th:'Частота и период связаны как f = 1/T. В режиме частоты значение переводится между герцами, килогерцами, мегагерцами, гигагерцами, оборотами в минуту и радианами в секунду. В режиме «Период → частота» период вводится в выбранной единице (фс, пс, нс, мкс, мс, с, мин, ч). В режиме «Частота → период» частота вводится в выбранной единице, а период выводится во всех перечисленных единицах. Для вращения 1 об/мин = 1/60 Гц; угловая скорость в градусах в секунду равна 360·f.',
  t:[[{u:4,x:3000},0,50,1e-9],[{mode:'p2f',x:20,pu:4},0,50,1e-9],[{mode:'f2p',x:50,u:0},9,0.02,1e-12],[{mode:'p2f',x:0,pu:4},0,'Период должен быть больше нуля, единица периода выбрана из списка']]},
 mkc('cv_angle','Угол','угол градус радиан град оборот тысячная',15,[['градус',1],['радиан',180/PI],['град (гон)',.9],['угловая минута',1/60],['угловая секунда',1/3600],['оборот',360],['тысячная (1/6400 оборота)',.05625]],[[{u:5},0,360,1e-9],[{u:1},0,57.29578,1e-4]]),
 mkc('cv_lux','Освещённость','освещённость люкс фут-кандела фот',16,[['лк',1],['фут-кандела',10.7639104],['фот',1e4]],[[{u:1},0,10.7639104,1e-6]]),
 mkc('cv_visc','Вязкость кинематическая','вязкость кинематическая сст стокс',17,[['м²/с',1],['сСт (мм²/с)',1e-6],['Ст',1e-4]],[[{u:1},0,1e-6,1e-12]]),
 mkc('cv_dose','Доза излучения (эквивалентная)','доза зиверт бэр излучение',18,[['Зв',1],['мЗв',1e-3],['мкЗв',1e-6],['бэр',.01]],[[{u:3},0,.01,1e-9]])
];
const TU=[['°C',v=>v,v=>v],['K',v=>v-273.15,v=>v+273.15],['°F',v=>(v-32)*5/9,v=>v*9/5+32],['°Ra (Ранкин)',v=>(v-491.67)*5/9,v=>(v+273.15)*9/5],['°Ré (Реомюр)',v=>v*1.25,v=>v*.8]];
CV.unshift({id:'cv_temp',s:'cv',n:'Температура',y:'температура цельсий кельвин фаренгейт',w:1,
 f:[['x','Значение',25,''],['u','Единица, в которой введено значение',0,'',TU.map((u,i)=>[i,u[0]])]],
 fn(v){const c=TU[v.u][1](v.x);return TU.map(u=>[u[0],u[2](c),''])},
 th:'°F = °C·9/5 + 32; K = °C + 273,15; °Ra = (°C + 273,15)·9/5; °Ré = °C·0,8.',t:[[{x:100,u:0},2,212,1e-9],[{x:0,u:1},0,-273.15,1e-9]]});

/* ---------- Общий справочник удельного сопротивления при 20 °C ---------- */
const WIRE_MATERIALS={
 cu:[.01724,.00393,'Медь'],al:[.0282,.00403,'Алюминий'],ag:[.0159,.0038,'Серебро'],au:[.0244,.0034,'Золото'],
 br:[.07,.0015,'Латунь'],fe:[.1,.005,'Железо (ориентировочно)'],ni:[.0699,.006,'Никель'],
 nichrome:[1.10,.0004,'Нихром (ориентировочно)'],constantan:[.49,.00002,'Константан (ориентировочно)'],
 manganin:[.43,.000002,'Манганин (ориентировочно)'],w:[.056,.0045,'Вольфрам'],pt:[.106,.00392,'Платина'],steel:[.15,.004,'Сталь (сильно зависит от марки)']
};
const WIRE_MAT_OPTIONS=Object.entries(WIRE_MATERIALS).map(([k,v])=>[k,v[2]]).concat([['custom','Свой материал (задать ρ и α)']]);
/* ---------- Оценочный режим кабельных инструментов ----------
 * Ветки ниже не обращаются к EANormative и не читают нормативные таблицы:
 * только физические формулы (ρ(T), ΔU) и явно подписанные инженерные
 * допущения по плотности тока. Пользователь видит пометку в результате. */
function estimateCurrentDensityFactors(opt){
 const matK=opt.mat==='al'?0.78:1;
 const insK=opt.insul==='xlpe'?1.15:1;
 const tempFactor=opt.tempFactor===undefined?1:opt.tempFactor;
 const groupFactor=opt.groupFactor===undefined?1:opt.groupFactor;
 const installFactor=opt.installFactor===undefined?1:opt.installFactor;
 const jBase=6;
 return {jBase,matK,insK,tempFactor,groupFactor,installFactor,j:jBase*matK*insK*tempFactor*groupFactor*installFactor};
}
function estimateAssumptionText(f){
 return `ориентировочная плотность тока ${fm(f.j,2)} А/мм² = ${fm(f.jBase,0)} × ${f.matK===1?'1 (медь)':'0,78 (алюминий)'} × ${f.insK===1?'1 (ПВХ)':'1,15 (XLPE)'} × ${fm(f.tempFactor,2)} (температура) × ${fm(f.groupFactor,2)} (группировка) × ${fm(f.installFactor,2)} (прокладка). Это инженерное допущение, а не нормативная таблица.`;
}
function estimateCableBreaker(v){
 const insul=v.insul;
 if(insul!==undefined&&!['pvc','xlpe','custom'].includes(insul))return [ROW.error('Ошибка ввода','Выберите изоляцию жилы: ПВХ, сшитый полиэтилен или ручную температуру','','cable.breaker.error_insulation')];
 const amp=Number(v.In),rawPh=Number(v.ph),ph=rawPh===3?3:rawPh===0?0:1,mat=v.mat==='al'?'al':'cu',U=Number(v.U),L=Number(v.L),cos=ph===0?1:Number(v.cos),duLim=Number(v.du),temp=Number(v.temp),group=Number(v.group),xkm=Number(v.xkm),Tins=insul==='custom'?Number(v.condT):insul==='xlpe'?90:70;
 if(!Number.isFinite(Tins)||Tins<=0||!Number.isFinite(amp)||amp<=0||!Number.isFinite(U)||U<=0||!Number.isFinite(L)||L<0||!Number.isFinite(cos)||cos<0||cos>1||!Number.isFinite(duLim)||duLim<=0||!Number.isFinite(temp)||!Number.isFinite(group)||group<1||!Number.isFinite(xkm)||xkm<0||![0,1,3].includes(rawPh)||!['air','tray','pipe','ground'].includes(String(v.install)))return [ROW.error('Ошибка ввода','Проверьте ввод: In, U, du > 0; L, xkm ≥ 0; 0 ≤ cosφ ≤ 1; group ≥ 1; температура конечна; выберите материал, изоляцию, сеть и способ прокладки','','cable.breaker.error_input')];
 const tempLabel=cableTempLabel(insul,Tins),rho=earho(mat,Tins),rho20=earho(mat,20);
 const curve=({B:[3,5],C:[5,10],D:[10,20],K:[8,14],Z:[2,3]})[v.curve]||[5,10],ItripLo=curve[0]*amp,ItripHi=curve[1]*amp;
 const tempFactor=temp<=25?1:temp<=30?.94:temp<=35?.88:temp<=40?.82:temp<=45?.75:.65;
 const groupFactor=group<=1?1:group<=2?.8:group<=3?.7:group<=4?.65:.6;
 const installFactor=({air:1,tray:.9,pipe:.8,ground:.85})[v.install]||1;
 const f=estimateCurrentDensityFactors({mat,insul,tempFactor,groupFactor,installFactor}),j=f.j;
 const sin=Math.sqrt(Math.max(0,1-cos*cos)),dropK=ph===3?Math.sqrt(3):2;
 let chosen=null,minAmp=null;
 for(const S of [1.5,2.5,4,6,10,16,25,35,50,70,95]){
  const Iallow=j*S,rPerM=rho/S*(ph===0?1:cos),xPerM=ph===0?0:xkm/1000*sin,perM=rPerM+xPerM;
  const du=dropK*amp*perM*L/U*100,du20=dropK*amp*(rho20/S*(ph===0?1:cos)+xPerM)*L/U*100,cand={S,Iallow,du,du20,perM};
  if(Iallow+1e-9<amp)continue;
  if(!minAmp)minAmp=cand;
  if(du<=duLim){chosen=cand;break}
 }
 const power=ph===3?Math.sqrt(3)*U*amp:U*amp;
 const rows=[
  ROW.result('Режим расчёта','Оценочный расчёт — нормативные таблицы IEC/ПУЭ не применены','','warn','estimate.mode'),
  ROW.result('Номинальный ток автомата',amp,'А','','cable.breaker.rated_current'),
  ROW.result('Мгновенное расцепление (нижняя граница)',ItripLo,'А','','cable.breaker.trip_low'),
  ROW.result('Мгновенное расцепление (верхняя граница)',ItripHi,'А','','cable.breaker.trip_high'),
  ROW.result('Мощность при номинальном токе',power,ph===0?'Вт':'ВА','','cable.breaker.power'),
  ROW.result('Активная мощность при заданном cosφ',ph===0?power:power*cos,'Вт','','cable.breaker.active_power'),
  ROW.assumption('Принятые допущения по току',estimateAssumptionText(f),'','cable.breaker.current_density_assumption',{},'warn')
 ];
 if(chosen){
  const maxL=duLim*U/(dropK*amp*chosen.perM*100);
  const reason=`Принято ${fm(chosen.S,2)} мм²: ориентировочный допустимый ток ${fm(chosen.Iallow,2)} А (плотность ${fm(j,2)} А/мм²) ≥ номинала автомата ${fm(amp,2)} А; падение напряжения ${fm(chosen.du,2)} % при ${tempLabel} ≤ ${fm(duLim,2)} %`+(minAmp&&minAmp.S<chosen.S?`; меньшее сечение ${fm(minAmp.S,2)} мм² отклонено по падению напряжения`:'')+'.';
  rows.push(
   ROW.result('Предварительное сечение',chosen.S,'мм²','','cable.breaker.preliminary_section'),
   ROW.result('Минимальное сечение по оценке тока',minAmp?minAmp.S:'не найдено','мм²','','cable.breaker.estimate_min_ampacity_section'),
   ROW.result('Оценочный допустимый ток сечения',chosen.Iallow,'А','','cable.breaker.estimate_allowed_current'),
   ROW.result('Оценочная плотность тока',j,'А/мм²','','cable.breaker.estimate_current_density'),
   ROW.result('Коэффициент температуры (оценка)',tempFactor,'','','cable.breaker.temp_factor'),
   ROW.result('Коэффициенты группировки / прокладки (оценка)',fm(groupFactor,2)+' / '+fm(installFactor,2),'','','cable.breaker.group_install'),
   ROW.result('Температура жилы для расчёта',Tins,'°C','','cable.breaker.conductor_temp'),
   ROW.result('Падение напряжения при '+tempLabel,chosen.du,'%',chosen.du>duLim?'bad':chosen.du>duLim*.8?'warn':'ok','cable.breaker.voltage_drop'),
   ...(Math.abs(Tins-20)>1e-9?[ROW.result('Падение напряжения при 20 °C',chosen.du20,'%','','cable.breaker.voltage_drop_20')]:[]),
   ROW.result('Максимальная длина по заданному падению',maxL,'м','','cable.breaker.max_length'),
   ROW.assumption('Причина выбора сечения (оценка)',reason,'','cable.breaker.estimate_reason',{},'warn')
  );
 }else rows.push(ROW.result('Предварительное сечение','не найдено в стандартном ряду 1,5–95 мм²','мм²','bad','cable.breaker.preliminary_section'));
 rows.push(
  ROW.note('Проверка отключения при КЗ','не проверялась в оценочном режиме: нужны измеренные Zs/Iкз и время отключения защиты','','estimate.short_circuit_note'),
  ROW.limitation('Граница оценочного расчёта','Нормативные таблицы допустимого тока и поправочных коэффициентов IEC/ПУЭ не применялись. Сечение выбрано по ориентировочной плотности тока и формуле падения напряжения. Не проверены нормативный Iдоп, нагрев по таблицам, отключение при КЗ, Icu, селективность и I²t аппарата. Для проектной проверки используйте нормативный режим.','','estimate.scope',{limitationText:'оценочный расчёт без нормативных таблиц: для проектной проверки нужен нормативный расчёт'})
 );
 return rows;
}
function estimateCableByDrop(v){
 const insul=v.insul;
 if(insul!==undefined&&!['pvc','xlpe','custom'].includes(insul))return [ROW.error('Ошибка ввода','Выберите изоляцию жилы: ПВХ, сшитый полиэтилен или ручную температуру','','cable.drop.error_input')];
 const I=Number(v.I),U=Number(v.U),rawPh=Number(v.ph),ph=rawPh===3?3:rawPh===0?0:1,mat=v.mat==='al'?'al':'cu',S=Number(v.S),L=Number(v.L),duLim=Number(v.du),cos=ph===0?1:Number(v.cos),xkm=Number(v.xkm),Tins=insul==='custom'?Number(v.T):insul==='xlpe'?90:70;
 if(![I,U,S,L,duLim,cos,xkm,Tins].every(Number.isFinite)||![0,1,3].includes(rawPh)||I<0||U<=0||S<=0||L<0||duLim<=0||cos<0||cos>1||xkm<0||Tins<=0)return [ROW.error('Ошибка ввода','Ток и длина неотрицательные; U, S и допустимое падение > 0; 0 ≤ cosφ ≤ 1; реактивное сопротивление ≥ 0; выберите изоляцию жилы','','cable.drop.error_input')];
 const tempLabel=cableTempLabel(insul,Tins),rho=earho(mat,Tins),rho20=earho(mat,20),dropK=ph===3?Math.sqrt(3):2,sin=Math.sqrt(Math.max(0,1-cos*cos));
 const rPerM=rho/S*(ph===0?1:cos),rPerM20=rho20/S*(ph===0?1:cos),xPerM=ph===0?0:xkm/1000*sin,perM=rPerM+xPerM,perM20=rPerM20+xPerM;
 const dropV=dropK*I*L*perM,dropV20=dropK*I*L*perM20,du=dropV/U*100,du20=dropV20/U*100,Lmax=I>0&&perM>0?duLim/100*U/(dropK*I*perM):Infinity,P=ph===3?Math.sqrt(3)*U*I:U*I;
 const f=estimateCurrentDensityFactors({mat,insul}),j=f.j,Iallow=j*S,heatingOk=I<=Iallow+1e-9;
 return [
  ROW.result('Режим расчёта','Оценочный расчёт — нормативные таблицы IEC/ПУЭ не применены','','warn','estimate.mode'),
  ROW.result('Падение напряжения при '+tempLabel,du,'%',du<=duLim?'ok':'bad','cable.drop.voltage_drop'),
  ...(Math.abs(Tins-20)>1e-9?[ROW.result('Падение напряжения при 20 °C',du20,'%','','cable.drop.voltage_drop_20')]:[]),
  ROW.result('Падение напряжения, В (при '+tempLabel+')',dropV,'В','','cable.drop.voltage_drop_v'),
  ROW.result('Температура жилы для расчёта',Tins,'°C','','cable.drop.conductor_temp'),
  ROW.result('Максимальная длина по заданному падению',Lmax,'м','','cable.drop.max_length'),
  ROW.result('Сопротивление материала при заданной температуре',rho,'Ом·мм²/м','','cable.drop.resistivity'),
  ROW.result('Учтённое реактивное сопротивление',ph===0?'не применяется':xkm,'Ом/км','','cable.drop.reactance',{digits:3}),
  ROW.result('Полная мощность при заданном токе',P,ph===0?'Вт':'ВА','','cable.drop.apparent_power'),
  ROW.result('Активная мощность при заданном cosφ',ph===0?P:P*cos,'Вт','','cable.drop.active_power'),
  ROW.result('Оценочный допустимый ток сечения',Iallow,'А','','estimate.allowed_current'),
  ROW.result('Проверка нагрева (оценка)',`I = ${fm(I,2)} А ${heatingOk?'≤':' > '} Iоц = ${fm(Iallow,2)} А при плотности ${fm(j,2)} А/мм²`,'',heatingOk?'ok':'warn','estimate.heating_check'),
  ROW.assumption('Принятые допущения по току',estimateAssumptionText(f)+' Способ прокладки не задан — принята одиночная линия в воздухе.', '','cable.drop.current_density_assumption',{},'warn'),
  ROW.result('Оценка выбранного сечения',`Сечение ${fm(S,2)} мм² задано пользователем; при ${tempLabel} ΔU = ${fm(du,2)} % ${du<=duLim?'≤':'>'} ${fm(duLim,2)} % (${marginText(du,duLim,'max')}); допустимая длина по ΔU — ${Number.isFinite(Lmax)?fm(Lmax,1)+' м':'не ограничена'}`,'',du<=duLim?'ok':'bad','cable.drop.section_evaluation'),
  ...(du>duLim?[ROW.result('Причина превышения падения напряжения',`Для ${fm(S,2)} мм² при ${tempLabel} ΔU = ${fm(du,2)} % > ${fm(duLim,2)} % (${marginText(du,duLim,'max')}); увеличьте сечение или сократите длину до ${Number.isFinite(Lmax)?fm(Lmax,1)+' м':'допустимой'}`,'','bad','cable.drop.exceed_reason')]:[]),
  ROW.limitation('Граница оценочного расчёта','Нормативные таблицы допустимого тока и поправочных коэффициентов IEC/ПУЭ не применялись. ΔU рассчитано по формуле, нагрев оценён по ориентировочной плотности тока. Не проверены нормативный Iдоп, отключение при КЗ и селективность. Для проектной проверки используйте нормативный режим.','','estimate.scope',{limitationText:'оценочный расчёт без нормативных таблиц: для проектной проверки нужен нормативный расчёт'}),
  ROW.limitation('Проверка отключения при КЗ','не проверялась в оценочном режиме: нужны измеренные Zs/Iкз и время отключения','','cable.limitation.short_circuit_unchecked',{limitationText:'не проверено отключение при КЗ (нужны измеренные Zs/Iкз и время отключения)'})
 ];
}

function estimateCableByWire(v){
 const insul=v.insul;
 if(insul!==undefined&&!['pvc','xlpe','custom'].includes(insul))return [ROW.error('Ошибка ввода','Выберите изоляцию жилы: ПВХ, сшитый полиэтилен или ручную температуру','','cable.wire.error_input')];
 const rawPh=Number(v.ph),ph=rawPh===3?3:rawPh===0?0:1,mat=v.mat==='al'?'al':'cu',S=Number(v.S),U=Number(v.U),L=Number(v.L),duLim=Number(v.du),cos=ph===0?1:Number(v.cos),temp=Number(v.temp),group=Number(v.group),xkm=Number(v.xkm),Tins=insul==='custom'?Number(v.condT):insul==='xlpe'?90:70;
 if(![S,U,L,duLim,cos,temp,group,xkm,Tins].every(Number.isFinite)||![0,1,3].includes(rawPh)||S<=0||U<=0||L<0||duLim<=0||cos<0||cos>1||group<1||xkm<0||Tins<=0||!['cu','al'].includes(String(v.mat))||!['air','tray','pipe','ground'].includes(String(v.install)))return [ROW.error('Ошибка ввода','Проверьте сечение, напряжение, длину, допустимое падение, cosφ, температуру, группировку и X; выберите материал, изоляцию, сеть и способ прокладки','','cable.wire.error_input')];
 const tempFactor=temp<=25?1:temp<=30?.94:temp<=35?.88:temp<=40?.82:temp<=45?.75:.65,groupFactor=group<=1?1:group<=2?.8:group<=3?.7:group<=4?.65:.6,installFactor=({air:1,tray:.9,pipe:.8,ground:.85})[v.install]||1;
 const f=estimateCurrentDensityFactors({mat,insul:insul==='xlpe'?'xlpe':'pvc',tempFactor,groupFactor,installFactor}),j=f.j,Iallow=j*S,tempLabel=cableTempLabel(insul,Tins),rho=earho(mat,Tins),rho20=earho(mat,20),den=ph===3?Math.sqrt(3):2,sin=Math.sqrt(Math.max(0,1-cos*cos)),rPerM=rho/S*(ph===0?1:cos),rPerM20=rho20/S*(ph===0?1:cos),xPerM=ph===0?0:xkm/1000*sin,perM=rPerM+xPerM,perM20=rPerM20+xPerM,duPct=den*Iallow*L*perM/U*100,du20Pct=den*Iallow*L*perM20/U*100,Lmax=Iallow>0&&perM>0?duLim*U/(den*Iallow*perM*100):0,power=ph===3?Math.sqrt(3)*U*Iallow:U*Iallow,breaker=([6,10,13,16,20,25,32,40,50,63,80,100,125,160,200,250].filter(a=>a<=Iallow).pop()||'не найден');  const breakerNum=Number(breaker),hasBreaker=Number.isFinite(breakerNum)&&breakerNum>0,duAtBreaker=hasBreaker?den*breakerNum*L*perM/U*100:null,maxCurrentAtDu=L>0&&perM>0?duLim*U/(den*L*perM*100):null,limitingText=maxCurrentAtDu!=null&&Number.isFinite(maxCurrentAtDu)?(maxCurrentAtDu+1e-9>=Iallow?`нагрев: оценочный Iдоп = ${fm(Iallow,2)} А; по ΔU допустимо до ${fm(maxCurrentAtDu,2)} А, допустимая длина при Iдоп — ${fm(Lmax,2)} м (L = ${fm(L,2)} м, ${fm(duLim,2)} %)`:`падение напряжения: по ΔU допустимо до ${fm(maxCurrentAtDu,2)} А при L = ${fm(L,2)} м и ${fm(duLim,2)} % < оценочный Iдоп = ${fm(Iallow,2)} А; допустимая длина при Iдоп — ${fm(Lmax,2)} м`):'не определён: L = 0 или сопротивление линии равно нулю',breakerNote=hasBreaker?`; при номинале автомата ${fm(breakerNum,2)} А ΔU = ${fm(duAtBreaker,2)} % ${duAtBreaker<=duLim?'≤':'выше'} предела ${fm(duLim,2)} %`:'',maxCurrentNote=maxCurrentAtDu!=null&&Number.isFinite(maxCurrentAtDu)?`; предельный ток по ΔU = ${fm(maxCurrentAtDu,2)} А`:'',criterionNote=`; определяющий критерий — ${limitingText}`,relativeMargin=maxCurrentAtDu!=null&&Number.isFinite(maxCurrentAtDu)&&Iallow>0?(maxCurrentAtDu-Iallow)/Iallow*100:null,smallMarginNote=relativeMargin!=null&&Math.abs(relativeMargin)<10?`Расхождение между допустимым током по нагреву (${fm(Iallow,2)} А) и предельным током по ΔU (${fm(maxCurrentAtDu,2)} А) составляет ${fm(Math.abs(relativeMargin),1)} % (${relativeMargin>=0?'запас':'дефицит'}); вердикт чувствителен к исходным данным и округлению — проверьте сечение, длину и способ прокладки.`:'';
 return [ROW.result('Режим расчёта','Оценочный расчёт — нормативные таблицы IEC/ПУЭ не применены','','warn','estimate.mode'),ROW.result('Базовый допустимый ток (оценка)',j*S,'А','','cable.wire.base_current'),ROW.result('Допустимый ток после поправок (оценка)',Iallow,'А','','cable.wire.allowed_current'),ROW.result('Оценочная плотность тока',j,'А/мм²','','cable.wire.estimate_density'),ROW.result('Автомат: предварительный верхний номинал',breaker,'А','','cable.wire.breaker'),ROW.result('Причина выбора автомата',breaker==='не найден'?'Стандартный номинал ≤ Iоц не найден в ряду 6–250 А':'Принят ближайший стандартный номинал ≤ Iоц = '+fm(Iallow,2)+' А','',breaker==='не найден'?'warn':'ok','cable.wire.breaker_reason'),ROW.result('Мощность при Iоц',power,ph===0?'Вт':'ВА','','cable.wire.power'),ROW.result('Активная мощность',ph===0?power:power*cos,'Вт','','cable.wire.active_power'),ROW.result('Оценка выбранного сечения',`Сечение ${fm(S,2)} мм² задано пользователем; оценочный Iдоп = ${fm(Iallow,2)} А, ΔU при ${tempLabel} = ${fm(duPct,2)} % ${duPct<=duLim?'≤':'выше'} ${fm(duLim,2)} %${breakerNote}${maxCurrentNote}${criterionNote}`,'',duPct<=duLim?'ok':'warn','cable.wire.section_estimate'),ROW.result('Падение напряжения при Iдоп, '+tempLabel,duPct,'%',duPct<=duLim?'ok':'warn','cable.wire.voltage_drop'),...(Math.abs(Tins-20)>1e-9?[ROW.result('Падение напряжения при 20 °C',du20Pct,'%','','cable.wire.voltage_drop_20')]:[]),ROW.result('Максимальная длина по заданному падению',Lmax,'м','','cable.wire.max_length'),ROW.result('Падение напряжения при номинале автомата'+(hasBreaker?' '+breaker+' А':' (не найден)'),hasBreaker?duAtBreaker:'Автомат не найден',hasBreaker?'%':'',hasBreaker?(duAtBreaker<=duLim?'ok':'warn'):'warn','cable.wire.voltage_drop_at_breaker'),ROW.result('Максимальный ток при заданном падении',maxCurrentAtDu!=null&&Number.isFinite(maxCurrentAtDu)?maxCurrentAtDu:'не ограничен (L = 0)',maxCurrentAtDu!=null&&Number.isFinite(maxCurrentAtDu)?'А':'','','cable.wire.max_current_at_du'),ROW.result('Определяющий критерий',limitingText,'','','cable.wire.limiting_criterion'),...(smallMarginNote?[ROW.note('Чувствительность вердикта',smallMarginNote,'','cable.wire.sensitivity_note')]:[]),ROW.result('Температура жилы для расчёта R',Tins,'°C','','cable.wire.conductor_temp'),ROW.result('Учтённое реактивное сопротивление',ph===0?'не применяется':xkm,'Ом/км','','cable.wire.reactance',{digits:3}),ROW.assumption('Принятые допущения по току',estimateAssumptionText(f),'','cable.wire.estimate_assumption',{},'warn'),ROW.limitation('Граница оценочного расчёта','Нормативные таблицы допустимого тока и поправочных коэффициентов IEC/ПУЭ не применялись. Результат ориентировочный; не проверены нормативный Iдоп, нагрев по таблицам, отключение при КЗ и селективность.','','estimate.scope',{limitationText:'оценочный расчёт без нормативных таблиц: для проектной проверки нужен нормативный расчёт'}),ROW.note('Проверка отключения при КЗ','не проверялась в оценочном режиме: нужны измеренные Zs/Iкз и время отключения','','cable.limitation.short_circuit_unchecked',{limitationText:'не проверено отключение при КЗ (нужны измеренные Zs/Iкз и время отключения)'})];
}
function estimateCableSizingFull(v){
 const ph3=String(v.ph)==='3',dc=!ph3&&String(v.currentType||'ac')==='dc',ph=ph3?3:dc?0:1,mat=v.mat==='al'?'al':'cu',I=Number(v.I),U=Number(v.U),L=Number(v.L),duLim=Number(v.du),cos=ph===0?1:Number(v.cos),xkm=Number(v.xkm||0),ambient=Number(v.ambientC),group=Number(v.group),parallel=Number(v.parallel),insulation=String(v.insulation||'XLPE');
 if(![I,U,L,duLim,cos,xkm,ambient,group,parallel].every(Number.isFinite)||I<0||U<=0||L<0||duLim<=0||cos<=0||cos>1||xkm<0||group<1||!Number.isInteger(parallel)||parallel<1||!['cu','al'].includes(String(v.mat))||!['PVC','XLPE','EPR','MINERAL'].includes(insulation)||!['','air','tray','pipe','ground'].includes(String(v.install||'')))return [ROW.error('Ошибка ввода','Проверьте ток, напряжение, длину, допустимое падение, cosφ, X, температуру, группировку и число параллельных проводников','','cable.sizing.error_input')];
 const install=String(v.install||'')||'air',insKey=insulation==='PVC'?'pvc':'xlpe',Tins=insulation==='PVC'?70:90,tempLabel=cableTempLabel(insKey,Tins),rho=earho(mat,Tins),rho20=earho(mat,20),tempFactor=ambient<=25?1:ambient<=30?.94:ambient<=35?.88:ambient<=40?.82:ambient<=45?.75:.65,groupFactor=group<=1?1:group<=2?.8:group<=3?.7:group<=4?.65:.6,installFactor=({air:1,tray:.9,pipe:.8,ground:.85})[install]||1,f=estimateCurrentDensityFactors({mat,insul:insKey,tempFactor,groupFactor,installFactor}),j=f.j,dropK=ph===3?Math.sqrt(3):2,sin=Math.sqrt(Math.max(0,1-cos*cos));
 let chosen=null,minAmp=null,minDrop=null;
 for(const S of [1.5,2.5,4,6,10,16,25,35,50,70,95,120,150,185,240,300,400]){
  const Iallow=j*S*parallel,perM=rho/S*cos+(ph===0?0:xkm/1000*sin),duPct=dropK*I*L*perM/parallel/U*100,cand={S,Iallow,duPct};
  if(!minAmp&&Iallow+1e-9>=I)minAmp=cand;
  if(!minDrop&&duPct<=duLim)minDrop=cand;
  if(!chosen&&Iallow+1e-9>=I&&duPct<=duLim)chosen=cand;
 }
 const rows=[ROW.result('Режим расчёта','Оценочный расчёт — нормативные таблицы IEC/ПУЭ не применены','','warn','estimate.mode'),ROW.result('Ток нагрузки',I,'А','','cable.sizing.estimate_current'),ROW.result('Допустимое падение напряжения',U*duLim/100,'В','','cable.sizing.estimate_max_drop'),ROW.assumption('Принятые допущения по току',estimateAssumptionText(f)+(parallel>1?`; параллельных проводников на фазу: ${parallel}`:''),'','cable.sizing.estimate_assumption',{},'warn')];
 if(chosen){
  const reason=`Принято ${fm(chosen.S,2)} мм²${parallel>1?` × ${parallel} параллельно`:''}: оценочный допустимый ток ${fm(chosen.Iallow,2)} А ≥ ${fm(I,2)} А; падение напряжения ${fm(chosen.duPct,2)} % ≤ ${fm(duLim,2)} % при ${tempLabel}.`;
  rows.push(ROW.result('Минимальное сечение по расчёту',chosen.S,'мм²','','cable.sizing.estimate_section'),ROW.result('Минимальное сечение по оценке тока',minAmp?minAmp.S:'не найдено','мм²','','cable.sizing.estimate_min_ampacity'),ROW.result('Минимальное сечение по падению напряжения',minDrop?minDrop.S:'не найдено','мм²','','cable.sizing.estimate_min_drop'),ROW.result('Оценочный допустимый ток',chosen.Iallow,'А','','cable.sizing.estimate_allowed_current'),ROW.result('Расчётное падение напряжения',chosen.duPct,'%',chosen.duPct>duLim?'bad':chosen.duPct>duLim*.8?'warn':'ok','cable.sizing.estimate_voltage_drop'),ROW.result('Температура жилы для расчёта',Tins,'°C','','cable.sizing.estimate_conductor_temp'),ROW.assumption('Причина выбора сечения (оценка)',reason,'','cable.sizing.estimate_reason',{},'warn'));
 }else rows.push(ROW.result('Минимальное сечение по расчёту','не найдено в стандартном ряду 1,5–400 мм²','мм²','bad','cable.sizing.estimate_section'));
 rows.push(ROW.limitation('Граница оценочного расчёта','Нормативные таблицы допустимого тока, поправочных коэффициентов и методы прокладки IEC/ПУЭ не применялись. Проверены только оценочная плотность тока и падение напряжения. Термическая стойкость КЗ, нормативный Iдоп, отключение защиты и селективность не проверены.','','estimate.scope',{limitationText:'оценочный расчёт без нормативных таблиц: для проектной проверки нужен нормативный расчёт'}));
 return rows;
}
function estimateOptionalPositive(raw){
 if(raw===null||raw===undefined||raw==='')return {provided:false,value:null,invalid:false};
 if(typeof raw==='number'&&!Number.isFinite(raw))return {provided:false,value:null,invalid:false};
 const n=Number(String(raw).replace(',','.'));
 if(!Number.isFinite(n)||n<=0)return {provided:true,value:null,invalid:true};
 return {provided:true,value:n,invalid:false};
}
function estimateCableProtect(v){
 const mat=v.mat==='al'?'al':'cu',insul=String(v.insul||'pvc'),install=String(v.install||'air'),cores=Number(v.cores),Ib=Number(v.Ib),In=Number(v.In),S=Number(v.S);
 const izInput=estimateOptionalPositive(v.Iz),providedIz=izInput.provided?izInput.value:null;
 if(izInput.invalid||![Ib,In,S,cores].every(Number.isFinite)||Ib<0||In<=0||S<=0||!Number.isInteger(cores)||cores<2||cores>4||!['cu','al'].includes(String(v.mat))||!['pvc','xlpe'].includes(insul)||!['air','tray','pipe','ground'].includes(install))return [ROW.error('Ошибка','Проверьте Ib ≥ 0, In и S > 0, число жил 2–4, материал, изоляцию и способ прокладки','','cable.protect.error_input')];
 const installFactor=({air:1,tray:.9,pipe:.8,ground:.85})[install]||1,coresFactor=cores===2?1.15:cores===3?1:0.95,f=estimateCurrentDensityFactors({mat,insul}),j=f.j,baseIz=j*S*installFactor*coresFactor,Iz=providedIz??baseIz,loadOk=Ib<=In,ampOk=In<=Iz,allOk=loadOk&&ampOk,Tins=insul==='xlpe'?90:70;
 return [ROW.result('Режим расчёта','Оценочный расчёт — нормативные таблицы IEC/ПУЭ не применены','','warn','estimate.mode'),ROW.result('Оценочный допустимый ток кабеля',Iz,'А','','cable.protect.estimate_current'),ROW.result('Проверка Ib ≤ In',`${fm(Ib,2)} ≤ ${fm(In,2)} А — ${loadOk?'выполняется':'НЕ выполняется'}`,'',loadOk?'ok':'bad','cable.protect.estimate_load'),ROW.result('Проверка In ≤ Iоц',`${fm(In,2)} ≤ ${fm(Iz,2)} А — ${ampOk?'выполняется':'НЕ выполняется'}`,'',ampOk?'ok':'bad','cable.protect.estimate_ampacity'),ROW.result('Условие Ib ≤ In ≤ Iоц',allOk?'Выполняется':'НЕ выполняется','',allOk?'ok':'bad','cable.protect.load_condition'),ROW.assumption('Принятые допущения по току',providedIz?'использован введённый допустимый ток Iдоп; '+estimateAssumptionText(f):estimateAssumptionText(f)+`; способ прокладки: ${install}, число нагруженных жил: ${cores}`, '','cable.protect.estimate_assumption',{},'warn'),ROW.limitation('Граница оценочного расчёта','Нормативные таблицы и стандарты аппаратов IEC/ПУЭ не применялись. Проверены только оценочные условия Ib ≤ In и In ≤ Iоц. Не проверены отключающая способность Icu, термическая стойкость I²t, КЗ, время отключения и селективность.','','estimate.scope',{limitationText:'оценочный расчёт без нормативных таблиц: проверка Icu, I²t и селективности не выполнялась'})];
}
function estimateCableAmpacityCorrect(v){
 const mat=v.mat==='al'?'al':'cu',insul=String(v.insul||'pvc'),install=String(v.install||'air'),cores=Number(v.cores),Ib=Number(v.Ib),In=Number(v.In),S=Number(v.S),kt=Number(v.kt),kg=Number(v.kg),ki=Number(v.ki);
 const izInput=estimateOptionalPositive(v.Iz0),provided=izInput.provided?izInput.value:null;
 if(izInput.invalid||![Ib,In,S,cores,kt,kg,ki].every(Number.isFinite)||Ib<0||In<=0||S<=0||!Number.isInteger(cores)||cores<2||cores>4||kt<=0||kt>1.5||kg<=0||kg>1.5||ki<=0||ki>1.5||!['cu','al'].includes(String(v.mat))||!['pvc','xlpe'].includes(insul)||!['air','tray','pipe','ground'].includes(install))return [ROW.error('Ошибка','Проверьте Ib ≥ 0, In и S > 0, число жил 2–4, коэффициенты в диапазоне (0; 1,5], материалы и способ прокладки','','cable.ampacity.error_input')];
 const installFactor=({air:1,tray:.9,pipe:.8,ground:.85})[install]||1,coresFactor=cores===2?1.15:cores===3?1:0.95,f=estimateCurrentDensityFactors({mat,insul}),j=f.j,baseIz=provided??j*S*installFactor*coresFactor,Iz=baseIz*kt*kg*ki,ok=Ib<=In&&In<=Iz;
 return [ROW.result('Режим расчёта','Оценочный расчёт — нормативные таблицы IEC/ПУЭ не применены','','warn','estimate.mode'),ROW.result('Оценочный базовый допустимый ток',baseIz,'А','','cable.ampacity.estimate_base'),ROW.result('Допустимый ток после поправок (оценка)',Iz,'А','','cable.ampacity.corrected_current'),ROW.result('Условие Ib ≤ In ≤ Iz (оценка)',`${fm(Ib,2)} ≤ ${fm(In,2)} ≤ ${fm(Iz,2)} А — ${ok?'выполняется':'НЕ выполняется'}`,'',ok?'ok':'bad','cable.ampacity.load_condition'),ROW.result('Токовый запас',Iz-In,'А','','cable.ampacity.margin'),ROW.assumption('Принятые допущения по току',provided?'использован введённый базовый ток Iz0; '+estimateAssumptionText(f):estimateAssumptionText(f)+`; способ прокладки: ${install}, число нагруженных жил: ${cores}`,'','cable.ampacity.estimate_assumption',{},'warn'),ROW.limitation('Граница оценочного расчёта','Нормативные таблицы допустимого тока и поправочных коэффициентов IEC/ПУЭ не применялись. Коэффициенты kt/kg/ki заданы пользователем или значениями по умолчанию. Результат ориентировочный и не заменяет нормативную проверку.','','estimate.scope',{limitationText:'оценочный расчёт без нормативных таблиц: для проектной проверки нужен нормативный расчёт'})];
}

const ESTIMATE_MODE_ROW=()=>ROW.result('Режим расчёта','Оценочный расчёт — нормативные таблицы IEC/ПУЭ не применены','','warn','estimate.mode');
const ESTIMATE_SCOPE_ROW=(text)=>ROW.limitation('Граница оценочного расчёта',text,'','estimate.scope',{limitationText:text});
function estimateHarmonics(v){
 const raw=String(v.H==null?'':v.H).split(/[;,\s]+/).filter(Boolean).map(Number);
 if(!raw.length||raw.some(x=>!Number.isFinite(x)||x<0||x>1e7))return [ROW.error('Ошибка ввода','Введите неотрицательные амплитуды гармоник через запятую, точку с запятой или пробел','','estimate.harmonics.error_input')];
 const mode=String(v.mode||'percent'),kind=String(v.kind||'voltage');
 if(!['percent','absolute'].includes(mode)||!['voltage','current'].includes(kind))return [ROW.error('Ошибка ввода','Выберите вид расчёта и вид гармоник из списка','','estimate.harmonics.error_input')];
 const H1=Number(v.H1);if(!Number.isFinite(H1)||H1<=0)return [ROW.error('Ошибка ввода','Амплитуда основной гармоники должна быть больше нуля','','estimate.harmonics.error_input')];
 const sum=Math.sqrt(raw.reduce((a,x)=>a+x*x,0)),thd=mode==='percent'?sum:sum/H1*100;
 return [ESTIMATE_MODE_ROW(),ROW.result('THD',thd,'%',kind==='voltage'?'':'','estimate.harmonics.thd'),ROW.result('Число гармоник',raw.length,'шт','','estimate.harmonics.count'),ROW.result('Вид гармоник',kind==='voltage'?'напряжение (THDu)':'ток (THDi)','','','estimate.harmonics.kind'),ROW.assumption('Принятые допущения',`THD рассчитан по введённым амплитудам: ${mode==='percent'?'значения приняты в % основной гармоники':'абсолютные амплитуды отнесены к H₁ = '+fm(H1,2)}. Нормативные пределы ГОСТ/IEC не применялись.`,'','estimate.harmonics.assumption',{},'warn'),ESTIMATE_SCOPE_ROW('Нормативные пределы гармоник и проверка отдельных порядков не применялись. Результат — расчёт THD по введённому спектру; для оценки соответствия нужны измерения по применимому стандарту.')];
}
function estimateVoltageImbalance(v){
 const utype=String(v.utype||'line'),method=String(v.mode||'mag');
 if(!['mag','phasor'].includes(method)||!['line','phase'].includes(utype))return [ROW.error('Ошибка ввода','Выберите вид напряжений и метод расчёта из списка','','estimate.voltage.error_input')];
 const raw=utype==='phase'?[v.Ua,v.Ub,v.Uc]:[v.Uab,v.Ubc,v.Uca],u=raw.map(Number);
 if(!u.every(x=>Number.isFinite(x)&&x>0))return [ROW.error('Ошибка ввода','Напряжения должны быть положительными числами','','estimate.voltage.error_input')];
 const angles=method==='phasor'?[Number(v.a1),Number(v.a2),Number(v.a3)]:[0,-120,120];
 if(method==='phasor'&&!angles.every(Number.isFinite))return [ROW.error('Ошибка ввода','Для фазорного метода углы должны быть числами','','estimate.voltage.error_input')];
 const avg=u.reduce((a,b)=>a+b,0)/3,max=Math.max(...u.map(x=>Math.abs(x-avg))),dev=max/avg*100,seqMag=(Math.max(...u)-Math.min(...u))/(Math.sqrt(3)*avg)*100;
 const rad=Math.PI/180,phas=u.map((m,i)=>({r:m*Math.cos(angles[i]*rad),i:m*Math.sin(angles[i]*rad)}));
 const mul=(z,w)=>({r:z.r*w.r-z.i*w.i,i:z.r*w.i+z.i*w.r}),a120={r:-.5,i:Math.sqrt(3)/2},a240={r:-.5,i:-Math.sqrt(3)/2};
 let u1,u2,u0=0,seq;
 if(method==='phasor'&&utype==='line'){
  const ar=-.5,ai=Math.sqrt(3)/2,rot=(z,sgn)=>({r:z.r*ar-z.i*ai*sgn,i:z.r*ai*sgn+z.i*ar});
  const p1=rot(phas[1],1),p2=rot(phas[2],-1),n1=rot(phas[1],-1),n2=rot(phas[2],1),pos={r:(phas[0].r+p1.r+p2.r)/3,i:(phas[0].i+p1.i+p2.i)/3},neg={r:(phas[0].r+n1.r+n2.r)/3,i:(phas[0].i+n1.i+n2.i)/3};
  u1=Math.hypot(pos.r,pos.i);u2=Math.hypot(neg.r,neg.i);seq=u1>1e-9?u2/u1*100:NaN;
 }else if(utype==='phase'){
  const p0=phas[0],p1=phas[1],p2=phas[2],sp={r:(p0.r+mul(a120,p1).r+mul(a240,p2).r)/3,i:(p0.i+mul(a120,p1).i+mul(a240,p2).i)/3},sn={r:(p0.r+mul(a240,p1).r+mul(a120,p2).r)/3,i:(p0.i+mul(a240,p1).i+mul(a120,p2).i)/3},sz={r:(p0.r+p1.r+p2.r)/3,i:(p0.i+p1.i+p2.i)/3};
  u1=Math.hypot(sp.r,sp.i);u2=Math.hypot(sn.r,sn.i);u0=Math.hypot(sz.r,sz.i);seq=u1>1e-9?u2/u1*100:NaN;
 }else{u1=avg;u2=seqMag/100*avg;seq=seqMag;}
 const k0u=utype==='phase'&&u1>1e-9?u0/u1*100:0,limit=2,ok=Number.isFinite(seq)&&seq<=limit,k0ok=utype!=='phase'?true:Number.isFinite(k0u)&&k0u<=limit;
 return [ESTIMATE_MODE_ROW(),ROW.result('Среднее '+(utype==='phase'?'фазное':'линейное')+' напряжение',avg,'В','','estimate.voltage.avg'),ROW.result('Максимальное отклонение от среднего',max,'В','','estimate.voltage.max_dev'),ROW.result('Максимальное отклонение модулей',dev,'%','','estimate.voltage.deviation'),ROW.result('Положительная последовательность U₁',u1,'В','','estimate.voltage.u1'),ROW.result('Обратная последовательность U₂',u2,'В','','estimate.voltage.u2'),ROW.result('Коэффициент обратной последовательности U₂/U₁',seq,'%','','estimate.voltage.seq'),ROW.result('Нулевая последовательность U₀',u0,'В','','estimate.voltage.u0'),ROW.result('Коэффициент несимметрии по нулевой последовательности K₀U',k0u,'%','','estimate.voltage.k0u'),ROW.result('Сравнение с ориентировочным порогом 2 %',ok?'Предел не превышен':'Предел превышен','',ok?'ok':'bad','estimate.voltage.compare'),...(utype==='phase'?[ROW.result('Сравнение K₀U с ориентировочным порогом 2 %',k0ok?'Предел не превышен':'Предел превышен','',k0ok?'ok':'bad','estimate.voltage.k0_compare')]:[]),ROW.assumption('Принятые допущения',`Порог 2 % принят как ориентир оценки и не является нормативным пределом выбранного профиля. Метод: ${method==='phasor'?'по фазорам с введёнными углами':'по модулям напряжений'}.`,'','estimate.voltage.assumption',{},'warn'),ESTIMATE_SCOPE_ROW('Нормативные критерии IEC/EN 50160, ГОСТ 32144 и NEMA не применялись; одно измерение не подтверждает соответствие за неделю. Результат — расчёт симметричных составляющих по введённым данным.')];
}
function estimateCurrentImbalance(v){
 const Ia=Number(v.Ia),Ib=Number(v.Ib),Ic=Number(v.Ic),a1=Number(v.a1),a2=Number(v.a2),a3=Number(v.a3),limit=Number(v.limit);
 if(![Ia,Ib,Ic].every(Number.isFinite)||[Ia,Ib,Ic].some(x=>x<0)||![a1,a2,a3,limit].every(Number.isFinite)||limit<=0||limit>100)return [ROW.error('Ошибка','Токи ≥ 0; углы должны быть числами; порог в диапазоне (0;100] %','','estimate.current.error_input')];
 const currents=[Ia,Ib,Ic],avg=currents.reduce((a,b)=>a+b,0)/3,max=Math.max(...currents.map(x=>Math.abs(x-avg))),dev=avg>0?max/avg*100:0,rad=Math.PI/180,z=currents.map((m,i)=>({r:m*Math.cos([a1,a2,a3][i]*rad),i:m*Math.sin([a1,a2,a3][i]*rad)})),ar=-.5,ai=Math.sqrt(3)/2,mul=(q,sgn)=>({r:q.r*ar-q.i*ai*sgn,i:q.r*ai*sgn+q.i*ar}),p1=mul(z[1],1),p2=mul(z[2],-1),n1=mul(z[1],-1),n2=mul(z[2],1),pos={r:(z[0].r+p1.r+p2.r)/3,i:(z[0].i+p1.i+p2.i)/3},neg={r:(z[0].r+n1.r+n2.r)/3,i:(z[0].i+n1.i+n2.i)/3},i1=Math.hypot(pos.r,pos.i),i2=Math.hypot(neg.r,neg.i),seq=i1>1e-9?i2/i1*100:NaN,ok=dev<=limit;
 return [ESTIMATE_MODE_ROW(),ROW.result('Средний фазный ток',avg,'А','','estimate.current.avg'),ROW.result('Максимальное абсолютное отклонение от среднего',max,'А','','estimate.current.max_dev'),ROW.result('Максимальное отклонение тока',dev,'%',ok?'ok':'warn','estimate.current.deviation'),ROW.result('Положительная последовательность I₁',i1,'А','','estimate.current.i1'),ROW.result('Обратная последовательность I₂',i2,'А','','estimate.current.i2'),ROW.result('Коэффициент I₂/I₁',seq,'%','','estimate.current.seq'),ROW.result('Порог сравнения',limit,'%','','estimate.current.limit'),ROW.result('Сравнение с порогом',ok?'Порог не превышен':'Порог превышен','',ok?'ok':'bad','estimate.current.compare'),ROW.assumption('Принятые допущения','Порог сравнения задан пользователем (или значением по умолчанию) и не является нормативным пределом. При введённых фазовых углах рассчитаны симметричные составляющие I₁ и I₂; для достоверной оценки нужны измеренные углы.','','estimate.current.assumption',{},'warn'),ESTIMATE_SCOPE_ROW('Универсальный нормативный предел несимметрии тока не применялся; результат — расчёт по введённым токам и углам.')];
}
function estimatePowerQuality(v){
 const Unom=Number(v.Unom),U=[Number(v.U1),Number(v.U2),Number(v.U3)],fnom=Number(v.fnom),f=Number(v.f),K2U=Number(v.K2U),K0U=Number(v.K0U),THDu=Number(v.THDu),THDi=Number(v.THDi),THDiLim=Number(v.THDiLim),Pst=Number(v.Pst),Plt=Number(v.Plt);
 if(![Unom,fnom,f,K2U,K0U,THDu,THDi,THDiLim,Pst,Plt].every(Number.isFinite)||U.some(x=>!Number.isFinite(x))||Unom<=0||fnom<=0||f<=0||U.some(x=>x<=0)||K2U<0||K2U>100||K0U<0||K0U>100||THDu<0||THDu>100||THDi<0||THDi>100||THDiLim<=0||THDiLim>100||Pst<0||Pst>10||Plt<0||Plt>10)return [ROW.error('Ошибка ввода','Напряжения и частоты > 0; K₂U, K₀U, THD в 0…100 %; Pst/Plt ≥ 0; проектный предел THDi в (0;100] %','','estimate.pq.error_input')];
 const dev=U.map(x=>(x-Unom)/Unom*100),maxAbs=Math.max(...dev.map(x=>Math.abs(x))),df=f-fnom,thdiOk=THDi<=THDiLim;
 return [ESTIMATE_MODE_ROW(),ROW.result('Отклонение частоты',df,'Гц','','estimate.pq.freq_dev'),ROW.result('Максимальное отклонение напряжения по фазам',maxAbs,'%','','estimate.pq.max_voltage_dev'),ROW.result('Отклонения фаз L1 / L2 / L3',dev.map(x=>fm(x,2)+' %').join(' / '),'','','estimate.pq.phase_deviations'),ROW.result('Коэффициент несимметрии K₂U',K2U,'%','','estimate.pq.k2u'),ROW.result('Коэффициент несимметрии K₀U',K0U,'%','','estimate.pq.k0u'),ROW.result('Суммарный коэффициент гармоник напряжения THDu',THDu,'%','','estimate.pq.thdu'),ROW.result('Суммарный коэффициент гармоник тока THDi',THDi,'%','','estimate.pq.thdi'),ROW.result('Сравнение THDi с проектным пределом',`${fm(THDi,2)} % ${thdiOk?'≤':' > '} ${fm(THDiLim,2)} % — ${thdiOk?'в пределах проектного предела':'выше проектного предела'}`,'',thdiOk?'ok':'bad','estimate.pq.thdi_check'),ROW.result('Кратковременная доза фликера Pst',Pst,'','','estimate.pq.pst'),ROW.result('Длительная доза фликера Plt',Plt,'','','estimate.pq.plt'),ROW.assumption('Принятые допущения','Показатели качества введены как исходные данные; нормативные пределы ГОСТ/IEC не применялись. Проверен только проектный предел THDi, заданный пользователем.','','estimate.pq.assumption',{},'warn'),ESTIMATE_SCOPE_ROW('Сводная нормативная проверка ГОСТ 32144/IEC не выполнялась: нормируемые пороги и статистика за неделю не применялись. Результат — расчёт отклонений по введённым измерениям.')];
}
function estimateEmergencyLighting(v){
 const n=Number(v.n),P=Number(v.P),t=Number(v.t),eta=Number(v.eta),U=Number(v.U),dod=Number(v.dod),reserve=Number(v.reserve);
 if(!Number.isInteger(n)||n<1||![P,t,eta,U,dod,reserve].every(Number.isFinite)||P<=0||t<=0||eta<=0||eta>1||U<=0||dod<=0||dod>1||reserve<0||reserve>100)return [ROW.error('Ошибка','Количество ≥ 1; мощность, время, U > 0; КПД и DoD в (0;1]; запас 0…100 %','','estimate.emergency.error_input')];
 const Psum=n*P,energy=Psum*t,E=energy/(eta*dod)*(1+reserve/100),Ah=E/U,Iavg=Psum/(U*eta);
 return [ESTIMATE_MODE_ROW(),ROW.result('Суммарная мощность светильников',Psum,'Вт','','estimate.emergency.power'),ROW.result('Энергия нагрузки за автономию',energy,'Вт·ч','','estimate.emergency.energy'),ROW.result('Требуемая номинальная энергия батареи с учётом КПД, DoD и запаса',E,'Вт·ч','','estimate.emergency.battery_energy'),ROW.result('Расчётная ёмкость батареи',Ah,'А·ч','','estimate.emergency.capacity'),ROW.result('Средний ток батареи',Iavg,'А','','estimate.emergency.current'),ROW.assumption('Принятые допущения',`PΣ = ${fm(Psum,2)} Вт; автономия ${fm(t,2)} ч; КПД ${fm(eta,2)}; DoD ${fm(dod,2)}; запас ${fm(reserve,1)} %. Нормативный минимум автономности не применялся.`,'','estimate.emergency.assumption',{},'warn'),ESTIMATE_SCOPE_ROW('Нормативные требования к аварийному освещению не применялись. Проверьте пусковые токи драйверов, температурное снижение ёмкости, старение, сертификацию системы и проектную автономию.')];
}
function estimateInsnorm(v){
 const U=Number(v.U),R=Number(v.R),Rm=Number(v.Rm);
 if(![U,R,Rm].every(Number.isFinite)||U<=0||R<=0||Rm<=0)return [ROW.error('Ошибка ввода','Испытательное напряжение, измеренное сопротивление и минимальный порог должны быть положительными','','estimate.insnorm.error_input')];
 const ok=R>=Rm,leak=U/R;
 return [ESTIMATE_MODE_ROW(),ROW.result('Ток утечки',leak,'мкА','','estimate.insnorm.leakage'),ROW.result('Вердикт по введённому порогу',ok?'не ниже порога':'ниже порога','',ok?'ok':'bad','estimate.insnorm.verdict'),ROW.result('Минимальный порог (введён пользователем)',Rm,'МОм','','estimate.insnorm.threshold'),ROW.assumption('Принятые допущения','Минимальный порог сопротивления изоляции задан пользователем; нормативный критерий выбранного профиля не применялся. Ток утечки рассчитан как U/R.','','estimate.insnorm.assumption',{},'warn'),ESTIMATE_SCOPE_ROW('Нормативные нормы сопротивления изоляции не применялись. Результат — расчёт тока утечки и сравнение с введённым порогом.')];
}
function estimateKipChannelError(v){
 const span=Number(v.span),lo=Number(v.lo),es=[Number(v.eSensor),Number(v.eTx),Number(v.eAI),Number(v.eDisplay)];
 if(![span,lo,...es].every(Number.isFinite)||span<=0||es.some(x=>x<0||x>100))return [ROW.error('Ошибка','Диапазон должен быть > 0; погрешности — от 0 до 100 % диапазона','','estimate.kip.error_input')];
 const rss=Math.sqrt(es.reduce((a,x)=>a+x*x,0)),worst=es.reduce((a,x)=>a+x,0),scale=span/100;
 return [ESTIMATE_MODE_ROW(),ROW.result('Суммарная погрешность по RSS (независимые составляющие)',rss,'% диапазона','','estimate.kip.rss'),ROW.result('Погрешность RSS в инженерных единицах',rss*scale,'ед.','','estimate.kip.rss_units'),ROW.result('Погрешность RSS относительно нижнего предела',`${fm(lo-rss*scale,5)} … ${fm(lo+span+rss*scale,5)}`,'ед. (границы с учётом ошибки)','warn','estimate.kip.bounds'),ROW.result('Предельная сумма модулей (worst-case)',worst,'% диапазона','','estimate.kip.worst'),ROW.result('Предельная сумма модулей',worst*scale,'ед.','','estimate.kip.worst_units'),ROW.assumption('Принятые допущения','Все составляющие трактуются как пределы в % полного диапазона; RSS применяется как инженерная оценка при независимости составляющих.','','estimate.kip.assumption',{},'warn'),ESTIMATE_SCOPE_ROW('Нормативные требования к методике оценивания неопределённости не применялись. Для метрологически корректной оценки нужны распределения, коэффициенты охвата, корреляция и методика измерений.')];
}
function estimateMetrologyBudget(v){
 const x=Number(v.x),ref=Number(v.ref),lo=Number(v.lo),hi=Number(v.hi),cls=Number(v.cls),res=Number(v.res),uA=Number(v.uA),uB=Number(v.uB),k=Number(v.k);
 if(![x,ref,lo,hi,cls,res,uA,uB,k].every(Number.isFinite)||hi<=lo||cls<0||res<0||uA<0||uB<0||k<=0)return [ROW.error('Ошибка','Проверьте диапазон, разрешение, класс и неопределённости: все неотрицательны, hi > lo, k > 0','','estimate.metrology.error_input')];
 const span=hi-lo,abs=x-ref,rel=ref!==0?abs/Math.abs(ref)*100:NaN,corr=ref-x,red=abs/span*100,tol=cls/100*span,uRes=res/Math.sqrt(12),uClass=tol/Math.sqrt(3),u=Math.sqrt(uA*uA+uB*uB+uRes*uRes+uClass*uClass);
 return [ESTIMATE_MODE_ROW(),ROW.result('Абсолютная погрешность x − эталон',abs,'ед.','','estimate.metrology.abs'),ROW.result('Относительная погрешность',Number.isFinite(rel)?rel:'не определена при эталоне 0','%',Number.isFinite(rel)?'':'warn','estimate.metrology.rel'),ROW.result('Поправка к показанию (эталон − показание)',corr,'ед.','','estimate.metrology.correction'),ROW.result('Приведённая погрешность',red,'% диапазона','','estimate.metrology.reduced'),ROW.result('Допуск по заданному классу',tol,'ед.','','estimate.metrology.tolerance'),ROW.result('Предел допускаемой погрешности по классу',cls,'% диапазона','','estimate.metrology.class'),ROW.result('Оценка стандартной неопределённости от разрешения',uRes,'ед.','','estimate.metrology.u_res'),ROW.result('Оценка стандартной неопределённости от класса (прямоугольное распределение)',uClass,'ед.','','estimate.metrology.u_class'),ROW.result('Комбинированная стандартная неопределённость (RSS)',u,'ед.','','estimate.metrology.u_combined'),ROW.result('Расширенная неопределённость U = k·uc',k*u,'ед.','','estimate.metrology.expanded'),ROW.assumption('Принятые допущения','Класс точности интерпретирован как предел приведённой погрешности; для него и разрешения принято прямоугольное распределение. Нормативные методики и таблицы классов не применялись.','','estimate.metrology.assumption',{},'warn'),ESTIMATE_SCOPE_ROW('Оценка является инженерной: распределения, корреляции и методика конкретного стандарта не подтверждены. Не смешивайте паспортный предел погрешности со стандартной неопределённостью без обоснования.')];
}

function estimateMotorSelect(v){
 const Pload=Number(v.Pload),sf=Number(v.sf),margin=Number(v.margin),f=Number(v.f),poles=Number(v.poles),U=Number(v.U),ph=Number(v.ph),cos=Number(v.cos),eta=Number(v.eta),duty=String(v.duty||'S1');
 if(![Pload,sf,margin,f,poles,U,ph,cos,eta].every(Number.isFinite)||Pload<=0||sf<=0||margin<0||f<=0||U<=0||cos<=0||cos>1||eta<=0||eta>1||![1,3].includes(ph))return [ROW.error('Ошибка ввода','Мощность, запас нагрузки, частота и напряжение должны быть положительными; cosφ и КПД в (0;1]; питание 1 или 3 фазы','','estimate.motor_select.error_input')];
 const powers=[0.06,.09,.12,.18,.25,.37,.55,.75,1.1,1.5,2.2,3,4,5.5,7.5,11,15,18.5,22,30,37,45,55,75,90,110,132,160,200,250,315,355,400,450,500],req=Pload*sf*(1+margin/100),rated=powers.find(p=>p>=req)||null,ns=120*f/poles;
 const rows=[ESTIMATE_MODE_ROW(),ROW.result('Расчётная мощность нагрузки с запасами',req,'кВт','','estimate.motor_select.required_power'),ROW.result('Ближайшая стандартная мощность не ниже расчётной',rated===null?'выше встроенного диапазона 500 кВт':rated,rated===null?'':'кВт',rated===null?'bad':'ok','estimate.motor_select.rated_power')];
 if(rated!==null){const I=rated*1000/((ph===3?Math.sqrt(3):1)*U*cos*eta),torque=9550*rated/(ns*.97);rows.push(ROW.result('Оценочный номинальный ток',I,'А','','estimate.motor_select.current'),ROW.result('Оценочный вход мощности',rated/eta,'кВт','','estimate.motor_select.input_power'),ROW.result('Оценочный момент при скорости ≈ 97 % синхронной',torque,'Н·м','','estimate.motor_select.torque'),ROW.result('Запас выбранной мощности относительно расчётной',(rated/req-1)*100,'%','','estimate.motor_select.reserve'))}
 rows.push(ROW.result('Синхронная скорость',ns,'об/мин','','estimate.motor_select.sync_speed'),ROW.result('Режим работы',duty,'','','estimate.motor_select.duty'),ROW.assumption('Принятые допущения',`Pрасч = ${fm(Pload,2)}·${fm(sf,2)}·(1+${fm(margin,2)}/100) = ${fm(req,2)} кВт; ряд стандартных мощностей принят как типовой ряд IEC, но каталог конкретного изготовителя не использовался. Частота ${fm(f,1)} Гц, полюсов ${fm(poles,0)}, cosφ ${fm(cos,2)}, КПД ${fm(eta,2)}.`,'','estimate.motor_select.assumption',{},'warn'),ESTIMATE_SCOPE_ROW('Подбор предварительный: габариты, вал, масса, пусковой момент, режим S2–S4, охлаждение и каталог конкретного изготовителя не проверялись.'));
 return rows;
}
function estimateMotorNec430(v){
 const phase=String(v.phase||'3'),hp=Number(v.hp),V=Number(v.V),Ifl=Number(v.Ifl)||0;
 if(!['1','3','3w','2','3s'].includes(phase)||!(V>0))return [ROW.error('Ошибка ввода','Выберите тип двигателя и положительное напряжение','','estimate.motor_nec.error_input')];
 let I=0,source='';
 if(Ifl>0){I=Ifl;source='паспортный ток Ifl';}
 else{if(!(hp>0))return [ROW.error('Ошибка ввода','Укажите паспортный ток Ifl > 0 или мощность hp > 0','','estimate.motor_nec.error_input')];const kw=hp*.7457,cos=.85,eta=.9,fac=phase==='1'?1:phase==='2'?2:Math.sqrt(3);I=kw*1000/(fac*V*cos*eta);source=`оценка по мощности ${fm(hp,2)} hp (${fm(kw,2)} кВт), cosφ=0,85, КПД=0,90`;}
 const j=6,Sreq=I/j,section=[1.5,2.5,4,6,10,16,25,35,50,70,95,120,150,185,240,300].find(x=>x>=Sreq)||null,series=[6,10,16,20,25,32,40,50,63,80,100,125,160,200,250,315,400,500,630],breaker=series.find(x=>x>=I)||null;
 return [ESTIMATE_MODE_ROW(),ROW.result('Расчётный ток двигателя',I,'А','','estimate.motor_nec.current'),ROW.result('Источник тока',source,'','','estimate.motor_nec.current_source'),ROW.result('Оценочное сечение проводника по плотности тока',section===null?'выше 300 мм²':section,section===null?'':'мм²',section===null?'bad':'ok','estimate.motor_nec.section'),ROW.result('Оценочная плотность тока',j,'А/мм²','','estimate.motor_nec.density'),ROW.result('Предварительный номинал защиты',breaker===null?'выше 630 А':breaker,breaker===null?'':'А',breaker===null?'bad':'ok','estimate.motor_nec.breaker'),ROW.assumption('Принятые допущения',`Iоц = ${fm(I,2)} А (${source}); сечение — по ориентировочной плотности тока ${fm(j,1)} А/мм²; защита — ближайший номинал из типового ряда. Таблицы токов полной нагрузки, классы реле и координация IEC/ПУЭ не применялись.`,'','estimate.motor_nec.assumption',{},'warn'),ESTIMATE_SCOPE_ROW('Нормативные таблицы токов двигателей, уставки реле перегрузки, координация с аппаратом защиты и проверка пуска не выполнялись. Результат — ориентировочная оценка по формулам.')];
}
function estimateMotorLosses(v){
 const P2=Number(v.P2),Ps=Number(v.Ps),Pr=Number(v.Pr),Pfw=Number(v.Pfw),PFe=Number(v.PFe),PLL=Number(v.PLL),Q=Number(v.Q),dth=Number(v.dth),cp=Number(v.cp),rho=Number(v.rho),A=Number(v.A),dths=Number(v.dths),hmode=String(v.hmode||'natural'),vair=Number(v.vair),J=Number(v.J),nN=Number(v.nN),dndt=Number(v.dndt);
 if(![P2,Ps,Pr,Pfw,PFe,PLL,Q,dth,cp,rho,A,dths,vair,J,nN,dndt].every(Number.isFinite)||P2<=0||[Ps,Pr,Pfw,PFe,PLL,Q,dth,cp,rho,A,dths,vair,J,nN,dndt].some(x=>x<0)||!['natural','ext','int'].includes(hmode))return [ROW.error('Ошибка ввода','Проверьте исходные данные: P₂ > 0; остальные величины неотрицательны; выберите режим теплоотдачи','','estimate.motor_losses.error_input')];
 const Pk=Pfw+PFe,PT=Pk+Ps+Pr+PLL,eta=P2/(P2+PT)*100,Pirs1=cp*Q*rho*dth,h=hmode==='ext'?11+3*vair:hmode==='int'?5+3*vair:15,Pirs2=h*A*dths/1000,Pirs=Pirs1+Pirs2,share=Pirs>0?Pirs2/Pirs*100:0,C=4*Math.PI*Math.PI/3600*J,Pt=C*nN*dndt/1000;
 const rows=[ESTIMATE_MODE_ROW(),ROW.result('Постоянные потери Pk = Pfw + PFe',Pk,'кВт','','estimate.motor_losses.p_const'),ROW.result('Суммарные потери PT = Pk + Ps + Pr + PLL',PT,'кВт','','estimate.motor_losses.total'),ROW.result('КПД η = P2/(P2 + PT)',eta,'%',eta>0&&eta<100?'ok':'warn','estimate.motor_losses.efficiency'),ROW.result('Потребляемая мощность P1',P2+PT,'кВт','','estimate.motor_losses.input_power')];
 if(Pirs1>0){rows.push(ROW.result('Калориметрия: потери в охладителе Pirs,1',Pirs1,'кВт','','estimate.motor_losses.pirs1'),ROW.result('Коэффициент теплоотдачи h (принятое допущение)',h,'Вт/(м²·К)','','estimate.motor_losses.h'),ROW.result('Потери через поверхность отсчёта Pirs,2 = h·A·Δθ',Pirs2,'кВт','','estimate.motor_losses.pirs2'),ROW.result('Потери внутри поверхности отсчёта Pirs = Pirs,1 + Pirs,2',Pirs,'кВт','','estimate.motor_losses.pirs'),ROW.result('Доля Pirs,2 в Pirs',share,'%',share<=2.5?'ok':'warn','estimate.motor_losses.share'))}
 if(J>0&&nN>0&&dndt>0)rows.push(ROW.result('Выбег: константа C = (2π/60)²·J',C,'кг·м²·с⁻²','','estimate.motor_losses.run_const'),ROW.result('Выбег: потери Pt = C·nN·|dn/dt|',Pt,'кВт','','estimate.motor_losses.run_loss'));
 rows.push(ROW.assumption('Принятые допущения','Суммирование потерь выполнено по введённым значениям. Коэффициент теплоотдачи принят ориентировочно: natural = 15, ext = 11 + 3·v, int = 5 + 3·v Вт/(м²·К); нормативные таблицы IEC/ПУЭ не применялись.','','estimate.motor_losses.assumption',{},'warn'),ESTIMATE_SCOPE_ROW('Методика IEC 60034-2-2 и табличные коэффициенты не применялись. Результат ориентировочный; для приёмочных испытаний нужна аттестованная методика и средства измерений.'));
 return rows;
}

/* ---------- Прочие новые инструменты ---------- */
const vol=(s,D,a,b,h)=>{if(s==='vc')return PI*D*D/4*h;if(s==='rc')return a*b*h;if(s==='sp'){const R=D/2;return PI*h*h*(3*R-h)/3}const R=D/2;h=Math.min(Math.max(h,0),D);return a*(R*R*Math.acos((R-h)/R)-(R-h)*Math.sqrt(Math.max(2*R*h-h*h,0)))};
const pdate=s=>{const m=String(s).trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)||String(s).trim().match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);if(!m)return null;const y=m[1].length===4?+m[1]:+m[3],mo=+(m[1].length===4?m[2]:m[2]),d=+(m[1].length===4?m[3]:m[1]);return new Date(Date.UTC(y,mo-1,d))};
const iso=d=>d.toISOString().slice(0,10);
const TODAY_ISO=(()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')})();
const NEW=[
{id:'rtd',s:'kip',w:1,n:'Термометр сопротивления (РТД): Pt, П, М, Н, Cu',y:'рт д pt100 pt1000 pt500 pt50 pt10 cu50 cu100 cu10 50п 100п 500п 1000п 50м 100м 100н ni100 ni1000 10п 10м 10н термосопротивление платина медь никель температура сопротивление градуировка нсх класс допуска гост 6651 поверка приёмка брак неопределённость изоляция самонагрев двухпроводная',
 show:{R:{field:'m',in:['rt','verify']},T:{field:'m',in:['tr','verify','req']},Rl:{field:'m',in:['rt','verify']},U:{field:'m',equals:'verify'},wires:{field:'m',equals:'req'},insR:{field:'m',equals:'req'},selfRise:{field:'m',equals:'req'},I:{field:'m',equals:'req'},Rint:{field:'m',equals:'req'}},
 f:[['s','Датчик (по номиналу R0, затем по распространённости)','pt100','',RTDOPT],['m','Что считаем','rt','',[['rt','Сопротивление → температура'],['tr','Температура → сопротивление'],['verify','Проверка отклонения от НСХ (приёмка по приложению В)'],['req','Проверка требований ГОСТ 6651-2009 (изоляция, самонагрев, схема)']]],['R','Измеренное сопротивление',138.51,'Ом'],['T','Температура',100,'°C'],['Rl','Сопротивление проводов линии (2-проводная схема, туда и обратно)',0,'Ом'],['U','Расширенная неопределённость результата U',0.2,'°C'],['wires','Схема соединения','3','',[['2','2-проводная'],['3','3-проводная'],['4','4-проводная']]],['insR','Сопротивление изоляции (измеренное)',100,'МОм'],['selfRise','Прирост сопротивления от самонагрева ΔR',0,'Ом'],['I','Измерительный ток датчика',0,'мА'],['Rint','Сопротивление внутренних проводов ТС (для 2-проводной схемы)',0,'Ом'],['acc','Класс точности (IEC 60751 / ГОСТ 6651-2009)','none','',[['none','не проверять'],['AA','AA'],['A','A'],['B','B'],['C','C'],['2/3B','2/3B — специальный (IEC)']]],['accType','Исполнение чувствительного элемента','wire','',[['wire','проволочный (W)'],['film','плёночный (F)']]]],
 fn(v){
  const d=RTD[v.s];if(!d)return [ROW.error('Ошибка ввода','Выберите тип датчика из списка','','rtd.error.sensor')];
  const mode=v.m==='tr'?'tr':v.m==='verify'?'verify':v.m==='req'?'req':'rt';
  const prof=(typeof window!=='undefined'&&window.EANormative&&window.EANormative.state)?window.EANormative.state.profile:'';
  const sl=x=>rtdR(v.s,x+.5)-rtdR(v.s,x-.5);
  const resistanceRangeError=Rs=>{
   const Rlo=rtdR(v.s,d[4]),Rhi=rtdR(v.s,d[5]);
   if(Number.isFinite(Rs)&&Rs>=Rlo-1e-9&&Rs<=Rhi+1e-9)return null;
   return ROW.error('Ошибка ввода','Сопротивление датчика без линии '+(Number.isFinite(Rs)?fm(Rs,4):'—')+' Ом вне диапазона НСХ '+d[0]+' ('+d[4]+'…'+d[5]+' °C: '+fm(Rlo,4)+'…'+fm(Rhi,4)+' Ом). Проверьте измеренное сопротивление и сопротивление линии.','','rtd.error.resistance_range');
  };
  if(mode==='verify'){
   const U=Number(v.U);
   if(!Number.isFinite(U)||U<0)return [ROW.error('Ошибка ввода','Расширенная неопределённость U должна быть неотрицательным числом, °C','','rtd.error.uncertainty')];
   const Rs=v.R-v.Rl,rangeErr=resistanceRangeError(Rs);
   if(rangeErr)return [rangeErr];
   const tRef=v.T,tMeas=rtdT(v.s,Rs),dt=tMeas-tRef,dR=Rs-rtdR(v.s,tRef);
   const inrRef=tRef>=d[4]&&tRef<=d[5],r=[
    ['Температура по НСХ (из измеренного сопротивления)',tMeas,'°C'],
    ['Опорная температура при поверке',tRef,'°C'],
    ['Сопротивление датчика (без линии)',Rs,'Ом'],
    ['Градуировка',d[0],''],
    ['Диапазон по стандарту',d[4]+'…'+d[5]+' °C','',inrRef?'ok':'warn'],
    ['Чувствительность',sl(tRef),'Ом/°C'],
    ['Отклонение от НСХ ΔT',dt,'°C'],
    ['Отклонение по сопротивлению ΔR',dR,'Ом'],
    ['Расширенная неопределённость U',U,'°C']
   ];
   const acc=rtdAccuracyRows(d,v,tRef,prof);r.push(...acc.rows);
   r.push(['Интервал отклонения ΔT − U … ΔT + U',(dt-U).toFixed(3)+'…'+(dt+U).toFixed(3),'°C']);
   const classReady=acc.tol!=null,inClassRange=acc.range?tRef>=acc.range[0]&&tRef<=acc.range[1]:true;
   const vlabel=prof==='pue'?'Вердикт по ГОСТ 6651-2009, приложение В':'Вердикт по допуску с учётом расширенной неопределённости';
   if(!classReady){
    r.push([vlabel,v.acc&&v.acc!=='none'?'Класс точности не применим к выбранному датчику/профилю — вердикт не рассчитан.':'Выберите класс точности — без допуска вердикт по приложению В не рассчитывается.','','warn']);
   }else if(!inClassRange){
    r.push([vlabel,'Точка поверки '+tRef.toFixed(2)+' °C вне диапазона действия класса '+acc.range[0]+'…'+acc.range[1]+' °C — вердикт не применим.','','warn']);
   }else{
    const tol=acc.tol,absDev=Math.abs(dt);let verdict,status;
    if(absDev+U<=tol+1e-12){verdict='Годен: отклонение с учётом расширенной неопределённости внутри допуска ±'+tol.toFixed(3)+' °C (приёмка изготовителем/поверителем возможна).';status='ok';}
    else if(absDev-U>tol+1e-12){verdict='Брак: отклонение полностью вне допуска ±'+tol.toFixed(3)+' °C (потребитель вправе забраковать).';status='bad';}
    else{verdict='Неопределённость: граница допуска ±'+tol.toFixed(3)+' °C попадает в интервал ΔT ± U — приёмка или отбраковка без уточнения невозможны.';status='warn';}
    r.push([vlabel,verdict,'',status],['Основание вердикта',prof==='pue'?'ГОСТ 6651-2009, приложение В (справочное): изготовитель принимает ТС, только если отклонение с учётом расширенной неопределённости внутри допуска; потребитель бракует, только если отклонение полностью вне допуска; промежуточный случай требует уточнения.':'Правило приёмки/отбраковки применено к допуску IEC 60751; в ГОСТ 6651-2009, приложение В (справочное), аналогичное правило установлено для ТС по ГОСТ.','']);
    r.push(ROW.note('Примечание к неопределённости U','U принимается для стороны, принимающей решение: приёмка — неопределённость изготовителя/поверителя; браковка — неопределённость потребителя.','','rtd.verify.u_side',{},''));
   }
   return r;
  }
  if(mode==='req'){
   const t=v.T,Rs=rtdR(v.s,t),inr=t>=d[4]&&t<=d[5];
   const r=[
    ['Температура проверки',t,'°C',inr?'ok':'warn'],
    ['Градуировка',d[0],''],
    ['Диапазон по стандарту',d[4]+'…'+d[5]+' °C','',inr?'ok':'warn'],
    ['Сопротивление датчика по НСХ при температуре проверки',Rs,'Ом'],
    ['Чувствительность',sl(t),'Ом/°C']
   ];
   const acc=rtdAccuracyRows(d,v,t,prof);r.push(...acc.rows);
   const insLimit=rtdInsulationLimit(t),insR=Number(v.insR);
   if(insLimit){
    const insOk=Number.isFinite(insR)&&insR>=insLimit.min;
    if(insLimit.conservative){
     r.push(['Минимальное сопротивление изоляции по ГОСТ 6651-2009, таблица 4',insLimit.min+' МОм ('+insLimit.range+'; для '+t+' °C таблица 4 норму не задаёт — консервативно принята более строгая строка 15–35 °C)','','warn'],['Оговорка по таблице 4 ГОСТ 6651-2009','Таблица 4 нормирует 15–35 °C (100 МОм) и 100–250 °C (20 МОм); для промежутка 35 < t < 100 °C норма не приведена. Консервативно применена строка 15–35 °C — 100 МОм; подтвердите по ТУ/методике.','','warn']);
    }else{
     r.push(['Минимальное сопротивление изоляции по ГОСТ 6651-2009, таблица 4',insLimit.min+' МОм ('+insLimit.range+')','']);
    }
    r.push(['Измеренное сопротивление изоляции',insR,'МОм',insOk?'ok':'bad'],['Проверка сопротивления изоляции',insOk?'Выполняется':'Не выполняется','',insOk?'ok':'bad'],['Напряжение измерения сопротивления изоляции',insLimit.voltage,'']);
   }else{
    r.push(['Минимальное сопротивление изоляции по ГОСТ 6651-2009, таблица 4','Для температуры '+(Number.isFinite(t)?t:'—')+' °C таблица 4 норму не задаёт (диапазоны 15–35, 100–250, 251–450, 451–650, 651–850 °C).','','warn']);
   }
   const selfRise=Number(v.selfRise)||0,sens=sl(t);
   if(acc.tol!=null){
    const limitT=0.2*acc.tol,limitR=limitT*sens,selfOk=selfRise<=limitR+1e-12;
    r.push(['Допустимый прирост сопротивления от самонагрева (20 % допуска класса)',limitR,'Ом'],['Прирост температуры от самонагрева',selfRise/sens,'°C'],['Прирост сопротивления от самонагрева ΔR',selfRise,'Ом'],['Проверка самонагрева по ГОСТ 6651-2009, 6.1',selfOk?'Выполняется':'Не выполняется','',selfOk?'ok':'bad'],['Примечание к проверке самонагрева','ГОСТ 6651-2009, определение 3.17 содержит также условие, что самонагрев не должен выводить показания ТС за пределы допуска класса; без фактической погрешности конкретного датчика это условие проверить нельзя — здесь проверяется только прирост сопротивления не более 20 % допуска класса (п. 6.1).','']);
   }else{
    if(selfRise>0)r.push(['Проверка самонагрева по ГОСТ 6651-2009, 6.1','Выберите класс точности, применимый к датчику и профилю, чтобы рассчитать 20 % допуска.','','warn']);
    const noClass=!v.acc||v.acc==='none';
    r.push(ROW.note('Примечание по объёму проверки',noClass?'Класс допуска не проверялся; проверка самонагрева по п. 6.1 пропущена (критерий 20 % требует класс).':'Класс допуска не применён (см. строку «Класс точности»); проверка самонагрева по п. 6.1 пропущена (критерий 20 % требует допуск класса).','','rtd.req.skipped_checks',{},''));
   }
   const cur=Number(v.I)||0;
   if(cur>0){
    const warnCurrent=d[1]===100&&cur>1;
    r.push(['Измерительный ток датчика',cur,'мА',warnCurrent?'warn':'']);
    if(warnCurrent)r.push(['Рекомендация по измерительному току','ГОСТ 6651-2009, 6.1: для ТС номинальным сопротивлением 100 Ом на постоянном токе рекомендуется ток 1 мА или менее; проверьте самонагрев. Это ток через чувствительный элемент, а не ток токовой петли 4–20 мА передатчика.','','warn']);
   }
   const wires=String(v.wires||'3');
   r.push(['Схема соединения',wires==='2'?'2-проводная':wires==='4'?'4-проводная':'3-проводная','']);
   if(wires==='2'){
    if(v.acc==='AA'||v.acc==='A')r.push(['Двухпроводная схема для классов AA/A','Не допускается по ГОСТ 6651-2009, п. 6.2.','','bad']);
    const Rint=Number(v.Rint)||0;
    if(Rint>0){const lim=d[1]*0.001,okInt=Rint<=lim+1e-12;r.push(['Допустимое сопротивление внутренних проводов (0,1 % R0)',lim,'Ом'],['Сопротивление внутренних проводов ТС',Rint,'Ом'],['Проверка сопротивления внутренних проводов',okInt?'Выполняется':'Не выполняется','',okInt?'ok':'bad']);}
   }
   r.push(['Электрическая прочность изоляции по ГОСТ 6651-2009, 6.9','250 В 50 Гц 1 мин (500 В для наземного и водного транспорта) — испытание проводится отдельно; расчёт его не проверяет.','']);
   return r;
  }
  let t,Rs;
  if(mode==='rt'){Rs=v.R-v.Rl;const rangeErr=resistanceRangeError(Rs);if(rangeErr)return [rangeErr];t=rtdT(v.s,Rs)}else{t=v.T;Rs=rtdR(v.s,t)}
  const inr=t>=d[4]&&t<=d[5],r=mode==='rt'?[['Температура',t,'°C',inr?'ok':'warn'],['Сопротивление датчика (без линии)',Rs,'Ом']]:[['Сопротивление датчика',Rs,'Ом',inr?'ok':'warn'],['Показание прибора с учётом линии',Rs+v.Rl,'Ом']];
  r.push(['Градуировка',d[0],''],['Диапазон по стандарту',d[4]+'…'+d[5]+' °C','',inr?'ok':'warn'],['Чувствительность',sl(t),'Ом/°C']);
  if(v.Rl>0&&mode==='rt')r.push(['Ошибка, если линию не учесть',v.Rl/sl(t),'°C','warn']);
  if(/старая/.test(d[0]))r.push(['Внимание','градуировка устаревшая: сверьте с паспортом датчика и настройкой входа','','warn']);
  r.push(...rtdAccuracyRows(d,v,t,prof).rows);
  return r;
 },
 th:'Датчики сгруппированы по номинальному сопротивлению R0 и типу: Pt (α = 0,00385 °C⁻¹, IEC 60751 / ГОСТ 6651-2009), П (α = 0,00391 °C⁻¹, ГОСТ 6651-2009), М (α = 0,00428 °C⁻¹), Н (α = 0,00617 °C⁻¹), старые медные градуировки 0,00426. Платина считается по уравнению Каллендара–Ван Дьюзена (A, B, C по IEC 60751 / ГОСТ 6651-2009). Медь по ГОСТ 6651-2009: линейная R=R0·(1+A·t) при 0…200 °C и нелинейная R=R0·[1+A·t+B·t·(t+6,7)+C·t³] при −180…0 °C. Никель по ГОСТ 6651-2009: квадратичная ветвь при −60…100 °C и дополнительная кубическая поправка C·(t−100)·t² при 100…180 °C. 2-проводная схема: из измеренного вычитается сопротивление проводов, при 3 и 4 проводах поле оставьте 0. Класс точности: в профиле IEC — IEC 60751:2022 (только Pt α = 0,00385); в профиле ПУЭ/ГОСТ — ГОСТ 6651-2009, таблица 2 (классы AA, A, B, C с диапазонами для проволочных/плёночных ЧЭ, меди и никеля). Режим «Проверка отклонения от НСХ» сравнивает измеренное сопротивление при опорной температуре с НСХ и выносит вердикт по ГОСТ 6651-2009, приложение В (справочное), с учётом расширенной неопределённости U: годен, если |ΔT|+U не превышает допуск класса; брак, если |ΔT|−U больше допуска; иначе зона неопределённости. U принимается для стороны, принимающей решение: приёмка — неопределённость изготовителя/поверителя, браковка — неопределённость потребителя; сопротивление без линии вне диапазона НСХ отклоняется как ошибка ввода. Режим «Проверка требований» сверяет сопротивление изоляции с таблицей 4 ГОСТ 6651-2009, прирост сопротивления от самонагрева с 20 % допуска класса (п. 6.1), рекомендует ток ≤1 мА для 100 Ом на постоянном токе (независимо от класса), проверяет запрет двухпроводной схемы для классов AA/A и сопротивление внутренних проводов ≤0,1 % R0 (п. 6.2), а также приводит испытательное напряжение изоляции по п. 6.9. Если класс не выбран или неприменим, примечание по объёму проверки явно указывает, что класс и самонагрев по п. 6.1 не проверялись.',
 t:[[{},0,100.01,.05],[{s:'cu100',R:142.8},0,100,.01],[{s:'pt1000',R:1385.1},0,100.01,.05],[{s:'pt100o',R:139.106},0,100,.05],[{R:139.01,Rl:.5},0,100.01,.05],[{m:'tr'},0,138.51,.01],[{s:'cu50',m:'tr',T:100},0,71.4,.001]]},
{id:'kty84',s:'kip',w:1,n:'KTY84: кремниевый датчик температуры — сопротивление ↔ температура',m:METHODS.kty84,y:'kty kty84 130 150 151 кремниевый ptc позистор терморезистор датчик температура сопротивление таблица формула',
 show:{R25:{field:'mod',equals:'quad'},a:{field:'mod',equals:'quad'},b:{field:'mod',equals:'quad'},R:{field:'m',equals:'rt'},T:{field:'m',equals:'tr'}},f:[['mdl','Тип датчика','k130','',[['k130','KTY84/130 — R100 970…1030 Ом'],['k150','KTY84/150 — R100 950…1050 Ом']]],['mod','Модель расчёта','table','',[['table','Таблица типовой характеристики (рекомендуется)'],['quad','Квадратичная формула (приближение)']]],['m','Что считаем','rt','',[['rt','Сопротивление → температура'],['tr','Температура → сопротивление']]],['R','Измеренное сопротивление',603,'Ом'],['T','Температура',100,'°C'],['Rl','Сопротивление проводов линии (2-проводная схема, туда и обратно)',0,'Ом'],['R25','R25 — сопротивление при 25 °C (для формулы)',603,'Ом'],['a','α — линейный коэффициент, 1/K (для формулы)',.00788,''],['b','β — квадратичный коэффициент, 1/K² (для формулы)',.00001937,'']],
 fn(v){
  const mdl=KTY84_MODELS[v.mdl]?v.mdl:null,mod=v.mod==='quad'?'quad':v.mod==='table'?'table':null,m=v.m==='tr'?'tr':v.m==='rt'?'rt':null;
  if(!mdl||!mod||!m)return[['Ошибка ввода','Выберите тип датчика, модель расчёта и направление из доступных вариантов.','','bad']];
  /* Параметры формулы относятся к квадратичной модели, измеренное
   * сопротивление — к расчёту R → t, температура — к расчёту t → R;
   * скрытые поля не проверяются и не блокируют расчёт (п. 4.1 ТЗ). */
  const nums=[v.Rl];
  if(m==='rt')nums.push(v.R);else nums.push(v.T);
  if(mod==='quad')nums.push(v.R25,v.a,v.b);
  const R=Number(v.R),T=Number(v.T),Rl=Number(v.Rl),R25=Number(v.R25),a=Number(v.a),b=Number(v.b);
  if(!nums.every(value=>Number.isFinite(Number(value))))return[['Ошибка ввода','Все числовые поля должны быть конечными числами.','','bad']];
  if(m==='rt'&&(R<0||R>1e6)||Rl<0||Rl>1e6||m==='tr'&&(T<-273.15||T>1000)||mod==='quad'&&(R25<=0||R25>1e6||Math.abs(a)>1||Math.abs(b)>1))return[['Ошибка ввода','Проверьте диапазоны: R и Rl — 0…10⁶ Ом; T — от −273,15 до 1000 °C; R25 — 0…10⁶ Ом; |α| и |β| не больше 1.','','bad']];
  if(mod==='quad'&&a===0&&b===0)return[['Ошибка ввода','Для квадратичной формулы задайте ненулевые коэффициенты α или β.','','bad']];
  let t,Rs,status,notes=[];
  if(m==='rt'){
   Rs=R-Rl;
   if(!(Rs>0))return[['Ошибка ввода','Сопротивление линии не меньше измеренного сопротивления: проверьте R и Rl.','','bad']];
   if(mod==='table'){
    const q=kty84TableT(Rs);t=q.t;status=q.inRange?'ok':'bad';
    if(q.clamped<0)notes.push(['Внимание','Сопротивление ниже табличного минимума 359 Ом; показана граница −40 °C, а не достоверная температура','','bad']);
    else if(q.clamped>0)notes.push(['Внимание','Сопротивление выше табличного максимума 2624 Ом; показана граница +300 °C, а не достоверная температура','','bad']);
   }else{
    const q=kty84QuadT(Rs,R25,a,b);
    if(!q.valid)return[['Ошибка ввода','Квадратичная формула не имеет действительного решения для этого сопротивления. Проверьте R, R25, α и β.','','bad']];
    t=q.t;status=t>=KTY84_QUAD_MIN&&t<=KTY84_QUAD_MAX?'ok':'warn';
    if(status==='warn')notes.push(['Внимание','Температура вне диапазона применимости квадратичной формулы −30…+130 °C; выше и ниже этого диапазона используйте табличную модель','','warn']);
   }
  }else{
   t=T;
   if(mod==='table'){
    const inr=t>=KTY84_T[0]&&t<=KTY84_T[KTY84_T.length-1];Rs=kty84TableR(t);status=inr?'ok':'bad';
    if(!inr)notes.push(['Внимание','Температура вне табличного диапазона −40…+300 °C; показано сопротивление на границе таблицы, экстраполяция недостоверна','','bad']);
   }else{
    Rs=kty84QuadR(t,R25,a,b);status=t>=KTY84_QUAD_MIN&&t<=KTY84_QUAD_MAX?'ok':'warn';
    if(status==='warn')notes.push(['Внимание','Температура вне диапазона применимости квадратичной формулы −30…+130 °C; используйте табличную модель','','warn']);
   }
  }
  const lo=Math.max(KTY84_T[0],t-.5),hi=Math.min(KTY84_T[KTY84_T.length-1],t+.5);
  const sens=mod==='table'?(kty84TableR(hi)-kty84TableR(lo))/(hi-lo):R25*(a+2*b*(t-25));
  const rows=m==='rt'?[['Температура',t,'°C',status],['Сопротивление датчика (без линии)',Rs,'Ом']]:[['Сопротивление датчика (тип.)',Rs,'Ом',status],['Показание прибора с учётом линии',Rs+Rl,'Ом']];
  rows.push(['Модель расчёта',KTY84_MODELS[mdl].label+' — '+(mod==='table'?'таблица типовой характеристики':'квадратичная формула'),''],['Рабочий диапазон модели',mod==='table'?'−40…+300 °C':'−30…+130 °C (формула); таблица −40…+300 °C','',status],['Чувствительность',sens,'Ом/°C']);
  if(mod==='table'){const mn=kty84At(mdl,'min',t),mx=kty84At(mdl,'max',t),er=kty84At(mdl,'err',t);rows.push(['Допуск сопротивления по таблице',Math.min(mn,mx).toFixed(1)+'…'+Math.max(mn,mx).toFixed(1)+' Ом',''],['Предел температуры по таблице','±'+er.toFixed(2)+' K',''])}
  else rows.push(['Допуск сопротивления по таблице','Для формулы не задан; используйте табличную модель','','warn'],['Предел температуры по таблице','Для формулы не задан; ориентир — табличная модель','','warn']);
  const rTab=kty84TableR(Math.min(Math.max(t,KTY84_T[0]),KTY84_T[KTY84_T.length-1])),dev=mod==='quad'&&rTab>0?(Rs-rTab)/rTab*100:null;
  rows.push(mod==='quad'?['Отклонение формулы от таблицы',dev,'%',Math.abs(dev)>4?'warn':'']:['Отклонение формулы от таблицы','Формула не используется','']);
  if(Rl>0&&m==='rt'&&sens)rows.push(['Ошибка, если линию не учесть',Rl/sens,'°C','warn']);
  rows.push(['Примечание','Табличные значения относятся к току датчика 2 мА; самонагрев, теплоотвод и параметры линии, кроме Rl, не моделируются','']);
  const verdict=status==='ok'?(mod==='quad'?'preliminary':'ok'):'fail';
  const explanation=status!=='ok'
   ?'исходное значение вне области применимости выбранной модели: показана граница, а не достоверный результат'
   :mod==='quad'
    ?'квадратичное приближение в пределах −30…+130 °C: результат предварительный, типовая характеристика даёт таблицу'
    :'значение получено по типовой характеристике датчика в пределах табличного диапазона';
  return rows.concat(notes).concat(CM.methodRows(METHODS.kty84)).concat(CM.conclusion(verdict,explanation))
 },
 th:'KTY84 — кремниевый PTC-терморезистор с положительным температурным коэффициентом. Типовая таблица связывает сопротивление и температуру при токе датчика 2 мА в диапазоне −40…+300 °C. Квадратичная аппроксимация R = R25·[1 + α·(T − 25) + β·(T − 25)²] удобна для быстрой оценки, но является приближением: она применима примерно от −30 до +130 °C. Выше +130 °C характеристика выполаживается, поэтому используйте таблицу или паспортную зависимость. Допуск сопротивления и предел температуры зависят от исполнения (KTY84/130 или KTY84/150). При 2-проводной схеме сопротивление линии вычитается из измеренного; нагрев током датчика не моделируется. Не применяйте к KTY84 классы точности IEC 60751 для платиновых термометров.',
 t:[[{},0,25,1e-9],[{R:1000},0,100,1e-9],[{m:'tr',T:100},0,1000,1e-9],[{m:'tr',T:-40},0,359,1e-9],[{mdl:'k150',m:'tr',T:100},0,1000,1e-9],[{mdl:'k150',m:'tr',T:150},0,1334,1e-9],[{mod:'quad',m:'tr',T:100},0,1025.07361875,.01],[{mod:'quad',R:603},0,25,1e-6],[{mod:'quad',R:1000},0,96.11761911752332,.01],[{R:1001,Rl:1},0,100,1e-9]]},
{id:'tc',s:'kip',w:2,n:'Термопара: ЭДС ↔ температура с холодным спаем',y:'термопара tхa k j n t e s r b тха тжк тнн тмкн тхкн тпп тпр холодный спай эдс мв IEC 60584 ГОСТ Р 8.585',
 show:{E:{field:'m',equals:'mt'},T:{field:'m',equals:'tm'}},
 f:[['ty','Тип термопары','K','',TCOPT],['m','Что считаем','mt','',[['mt','ЭДС → температура'],['tm','Температура → ЭДС']]],['E','ЭДС, измеренная на клеммах',4.096,'мВ'],['T','Температура рабочего спая',100,'°C'],['Tc','Температура холодного спая (клемм прибора)',0,'°C']],
 fn(v){const [lo,hi]=TCR[v.ty],cj=emf(v.ty,v.Tc);if(v.m==='mt'){const Et=v.E+cj,t=tcT(v.ty,Et),inr=t>=lo&&t<=hi;return[['Температура рабочего спая',t,'°C',inr?'ok':'warn'],['ЭДС с поправкой холодного спая',Et,'мВ'],['Поправка холодного спая',cj,'мВ'],['Типичный диапазон',lo+'…'+hi+' °C','',inr?'ok':'warn']]}
  const e=emf(v.ty,v.T),inr=v.T>=lo&&v.T<=hi;return[['ЭДС на клеммах',e-cj,'мВ',inr?'ok':'warn'],['ЭДС относительно 0 °C',e,'мВ'],['Чувствительность',(emf(v.ty,v.T+.5)-emf(v.ty,v.T-.5))*1000,'мкВ/°C'],['Типичный диапазон',lo+'…'+hi+' °C','',inr?'ok':'warn']]},
 th:'Термопара измеряет разность температур рабочего и холодного спая, поэтому температура холодного спая (клемм прибора) обязательна: T = f⁻¹(E + E(Тхс)). Для K при 25 °C поправка около 1 мВ, то есть около 25 °C. Используются полиномы ITS-90 (ГОСТ Р 8.585). Российские обозначения: ТХА = K, ТЖК = J, ТНН = N, ТМКн = T, ТХКн = E, ТПП10 = S, ТПП13 = R, ТПР = B. Тип L (ТХК), A-1…A-3 и W-Re в расчёт не включены, смотрите справочник.',
 t:[[{},0,100,.05],[{Tc:25},0,124.31,.05],[{m:'tm',Tc:25},0,3.096,.002],[{ty:'J',m:'tm',T:500,Tc:0},0,27.393,.003],[{ty:'S',m:'tm',T:1000,Tc:0},0,9.587,.003],[{ty:'B',m:'tm',T:1400,Tc:0},0,8.956,.003],[{ty:'T',m:'tm',T:100,Tc:0},0,4.279,.002],[{ty:'N',m:'tm',T:1000,Tc:0},0,36.256,.003]]},
{id:'ntc',s:'kip',w:3,n:'Термистор NTC: сопротивление ↔ температура (ММТ, КМТ, СТ3)',y:'термистор ntc ммт кмт ст3 b-параметр steinhart сопротивление температура',
 show:{R:{field:'m',equals:'rt'},T:{field:'m',equals:'tr'}},
 f:[['m','Что считаем','rt','',[['rt','Сопротивление → температура'],['tr','Температура → сопротивление']]],['R0','Номинальное сопротивление R0',10000,'Ом'],['T0','Температура номинала',25,'°C'],['B','Коэффициент B',3950,'K'],['R','Измеренное сопротивление',10000,'Ом'],['T','Температура',50,'°C']],
 fn(v){
  const m=v.m==='tr'?'tr':v.m==='rt'?'rt':null;
  if(!m)return[['Ошибка ввода','Выберите направление расчёта из доступных вариантов.','','bad']];
  const R0=Number(v.R0),T0c=Number(v.T0),B=Number(v.B),R=Number(v.R),T=Number(v.T);
  if(![R0,T0c,B].every(Number.isFinite))return[['Ошибка ввода','R0, T0 и B должны быть конечными числами.','','bad']];
  if(!(R0>0)||!(B>0)||!(T0c>-273.15)||T0c>1000)return[['Ошибка ввода','Проверьте R0, T0 и B: R0 и B должны быть больше нуля, T0 — выше −273,15 °C.','','bad']];
  const T0=T0c+273.15;
  if(m==='rt'){
   if(!Number.isFinite(R)||!(R>0))return[['Ошибка ввода','Измеренное сопротивление должно быть конечным числом больше нуля.','','bad']];
   const ratio=R/R0,t=1/(1/T0+Math.log(ratio)/B)-273.15;
   if(!Number.isFinite(t)||t<=-273.15||t>1000)return[['Ошибка ввода','Для этих исходных данных температура не определяется: проверьте R, R0, T0 и B.','','bad']];
   const warn=Math.abs(t-T0c)>50,rows=[['Температура',t,'°C',warn?'warn':'ok'],['Отношение R/R0',ratio,''],['Температурный коэффициент',-B/(t+273.15)**2*100,'%/K']];
   if(Math.abs(ratio-1)<1e-12)rows.push(['Пояснение','R = R0, поэтому температура равна температуре номинала T0','']);
   if(warn)rows.push(['Внимание','Отличие от температуры номинала больше 50 K: двухпараметрическая модель B может давать заметную погрешность; нужна таблица или уравнение Штейнхарта–Харта','','warn']);
   return rows;
  }
  if(!Number.isFinite(T)||!(T>-273.15)||T>1000)return[['Ошибка ввода','Температура должна быть конечным числом выше −273,15 °C и не выше 1000 °C.','','bad']];
  const ratio=Math.exp(B*(1/(T+273.15)-1/T0)),Rr=R0*ratio;
  if(!Number.isFinite(Rr)||!(Rr>0))return[['Ошибка ввода','Для этих исходных данных сопротивление не определяется: проверьте R0, T0, B и T.','','bad']];
  const warn=Math.abs(T-T0c)>50,rows=[['Сопротивление',Rr,'Ом',warn?'warn':'ok'],['Отношение R/R0',ratio,''],['Температурный коэффициент',-B/(T+273.15)**2*100,'%/K']];
  if(warn)rows.push(['Внимание','Отличие от температуры номинала больше 50 K: двухпараметрическая модель B может давать заметную погрешность; нужна таблица или уравнение Штейнхарта–Харта','','warn']);
  return rows;
 },
 th:'R = R0·exp(B·(1/T − 1/T0)), T в кельвинах. R0, T0 и B берите из паспорта термистора (у ММТ-1 и КМТ-1 номинал указан при 20 °C). Модель двухпараметрическая: на широком диапазоне (больше 50–70 К) даёт погрешность, для точных измерений нужна таблица или уравнение Штейнхарта–Харта. Термисторы ТКП и позисторы (PTC) этим расчётом не описываются.',
 t:[[{},0,25,.01],[{m:'tr'},0,3588.6,2]]},
{id:'ics',s:'kip',w:4,n:'Интегральные датчики температуры: LM35, TMP36, AD590, DS18B20',y:'lm35 tmp36 ad590 ds18b20 lm335 tmp102 интегральный датчик температуры',
 f:[['s','Датчик','lm35','',[['lm35','LM35: 10 мВ/°C','Аналоговые (по напряжению)'],['tmp36','TMP36: 500 мВ при 0 °C, 10 мВ/°C','Аналоговые (по напряжению)'],['lm335','LM335: 10 мВ/K','Аналоговые (по напряжению)'],['ad590','AD590: 1 мкА/K','Токовый'],['ds18b20','DS18B20: код 16 бит, 1/16 °C','Цифровые (по коду)'],['tmp102','TMP102: код 12 бит, 0,0625 °C','Цифровые (по коду)']]],['x','Измеренное значение',250,'']],
 fn(v){const x=v.x,t={lm35:x/10,tmp36:(x-500)/10,lm335:x/10-273.15,ad590:x-273.15,ds18b20:(x>32767?x-65536:x)/16,tmp102:(x>2047?x-4096:x)*.0625}[v.s],u={lm35:'мВ',tmp36:'мВ',lm335:'мВ',ad590:'мкА',ds18b20:'целое число из регистра',tmp102:'12-битное число (после сдвига)'}[v.s];return[['Температура',t,'°C'],['Единица входного значения',u,'']]},
 th:'Аналоговые: LM35 и TMP36 дают напряжение, пропорциональное температуре, LM335 и AD590 пропорциональны абсолютной температуре. Цифровые датчики возвращают код: DS18B20 (1-Wire) и TMP102 (I²C). Для TMP36 вводите мВ относительно земли, для AD590 мкА тока через датчик.',
 t:[[{},0,25,1e-9],[{s:'tmp36',x:750},0,25,1e-9],[{s:'lm335',x:2982},0,25.05,.001],[{s:'ad590',x:298.2},0,25.05,.001],[{s:'ds18b20',x:401},0,25.0625,1e-6],[{s:'tmp102',x:400},0,25,1e-6]]},
...CV,
{id:'awg',s:'cv',w:19,n:'Провод AWG / kcmil ↔ диаметр и сечение',y:'awg kcmil американский калибр провод диаметр сечение мм2 обратный расчёт круговые mil',
 f:[['mode','Направление расчёта','awg','',[['awg','Размер → диаметр и сечение'],['rev','Диаметр/сечение → ближайший размер']]],['series','Ряд размеров','awg','',[['awg','AWG'],['kcmil','kcmil (тысячи circular mil)']]],['n','Номер AWG (−3 = 0000, −2 = 000, −1 = 00, 0 = 0)',14,''],['inputVal','Размер kcmil или значение обратного расчёта',250,''],['basis','Критерий ближайшего размера','d','',[['d','По диаметру, мм'],['s','По площади сечения, мм²']]]],
 fn(v){const dim=n=>{const d=.127*92**((36-n)/39);return[d,PI*d*d/4]},label=n=>n===-3?'0000 AWG':n===-2?'000 AWG':n===-1?'00 AWG':n===0?'0 AWG':n+' AWG',kc=[1,2,3,4,5,6,7,8,10,12,14,16,20,25,30,35,40,50,60,70,80,90,100,125,150,175,200,250,300,350,400,500,600,700,750,800,900,1000,1250,1500,1750,2000,2500,3000,3500,4000,5000],kd=n=>[Math.sqrt(n*.5067074791*4/Math.PI),n*.5067074791],series=v.series==='kcmil'?'kcmil':'awg';if(v.mode!=='rev'){if(series==='kcmil'){const k=Number(v.inputVal);if(!(k>0)||!Number.isFinite(k))return[['Ошибка','Введите положительный размер kcmil','','bad']];const[d,S]=kd(k);return[['Диаметр',d,'мм'],['Площадь сечения',S,'мм²'],['Размер',k,'kcmil'],['Примечание','kcmil — единица площади, а не номер AWG','','warn']]};const[d,S]=dim(Number(v.n));if(!Number.isFinite(d)||Number(v.n)<-3||Number(v.n)>40)return[['Ошибка','Поддерживаемый диапазон AWG: 0000…40','','bad']];return[['Диаметр',d,'мм'],['Сечение',S,'мм²'],['Стандартный калибр',label(Number(v.n)),'']]};const input=Number(v.inputVal);if(!(input>0)||!Number.isFinite(input))return[['Ошибка','Введите положительный диаметр, площадь или размер','','bad']];let best=null,bd=Infinity,diam,area,display;if(series==='kcmil'){for(const n of kc){const[d,S]=kd(n),err=Math.abs((v.basis==='s'?S:d)-input);if(err<bd){bd=err;best=n;diam=d;area=S}}display=best+' kcmil'}else{for(let n=-3;n<=40;n++){const[d,S]=dim(n),err=Math.abs((v.basis==='s'?S:d)-input);if(err<bd){bd=err;best=n;diam=d;area=S}}display=label(best)}const chosen=v.basis==='s'?area:diam,delta=chosen-input;return[['Ближайший стандартный размер',display,''],['Стандартный диаметр',diam,'мм'],['Стандартное сечение',area,'мм²'],['Отклонение по выбранному критерию',delta,v.basis==='s'?'мм²':'мм'],['Относительное отклонение',delta/input*100,'%'],['Примечание',`Дискретный ряд ${series}; точного соответствия может не быть`,'','warn']]},
 th:'AWG: d = 0,127·92^((36 − n)/39) мм; S = π·d²/4. kcmil — площадь в тысячах circular mil; 1 kcmil ≈ 0,506707 mm². Для обратного расчёта выбирается ближайший размер в выбранном ряду и показывается отклонение. AWG и kcmil не заменяют проверку допустимого тока, изоляции и способа прокладки.',t:[[{},0,1.628,.001],[{},1,2.081,.005],[{mode:'rev',series:'awg',basis:'d',inputVal:1.628},0,'14 AWG',0],[{mode:'rev',series:'awg',basis:'s',inputVal:2.081},0,'14 AWG',0],[{mode:'rev',series:'awg',basis:'d',inputVal:1.7},3,-0.072273366208495,0.001],[{series:'kcmil',inputVal:250},1,126.6768698,.001],[{mode:'rev',series:'kcmil',basis:'s',inputVal:126.6768698},0,'250 kcmil',0]]},
{id:'lvlvol',s:'kip',w:1,n:'Уровень → объём резервуара (цилиндр, прямоугольный, сфера)',y:'уровень объём резервуар цилиндр горизонтальный вертикальный сфера ёмкость заполнение',
 show:{D:{field:'sh',in:['vc','hc','sp']},a:{field:'sh',in:['hc','rc']},b:{field:'sh',equals:'rc'}},
 f:[['sh','Форма резервуара','vc','',[['vc','Цилиндр вертикальный'],['hc','Цилиндр горизонтальный'],['rc','Прямоугольный'],['sp','Сфера']]],['D','Диаметр (цилиндр/сфера)',2,''],['a','Длина цилиндра / основания',4,''],['b','Ширина основания (прямоугольный)',2,''],['H','Высота / диапазон уровнемера',2,''],['du','Единица размеров','m','',[['mm','мм'],['cm','см'],['m','м'],['in','дюйм (in)'],['ft','фут (ft)']]],['hu','Единица уровня','m','',[['mm','мм'],['cm','см'],['m','м'],['in','дюйм (in)'],['ft','фут (ft)']]],['mode','Что известно','h','',[['h','Уровень жидкости'],['i','Ток уровнемера 4–20 мА']]],['x','Уровень или ток (мА)',1.5,''],['vu','Единица объёма','m3','',[['mm3','мм³'],['cm3','см³'],['l','л'],['m3','м³'],['in3','in³'],['ft3','ft³'],['usgal','US gal'],['ukgal','UK gal'],['bbl','bbl (US нефтяной)']]]],
 fn(v){
  const lf={mm:.001,cm:.01,m:1,in:.0254,ft:.3048},vf={mm3:1e-9,cm3:1e-6,l:.001,m3:1,in3:.000016387064,ft3:.028316846592,usgal:.003785411784,ukgal:.00454609,bbl:.158987294928},ul={mm:'мм',cm:'см',m:'м',in:'дюйм (in)',ft:'фут (ft)'},vl={mm3:'мм³',cm3:'см³',l:'л',m3:'м³',in3:'in³',ft3:'ft³',usgal:'US gal',ukgal:'UK gal',bbl:'bbl'};
  const k=lf[v.du]||1,kh=lf[v.hu]||1,sh=v.sh||'vc',D=v.D*k,a=v.a*k,b=v.b*k,H=v.H*k,Hf=sh==='vc'||sh==='rc'?H:D;
  const h=v.mode==='i'?(v.x-4)/16*H:v.x*kh;
  const vol=raw=>{const hh=Math.min(Math.max(0,raw),Hf);if(sh==='vc')return Math.PI*D*D/4*hh;if(sh==='rc')return a*b*hh;if(sh==='sp'){const R=D/2;return Math.PI*hh*hh*(3*R-hh)/3;}const R2=(D/2)**2;return a*(R2*Math.acos((D/2-hh)/(D/2))-(D/2-hh)*Math.sqrt(2*D/2*hh-hh*hh));};
  const V=vol(h),Vf=vol(Hf),unit=v.vu||'m3';
  const required=sh==='rc'?[a,b,H]:sh==='hc'?[D,a,H]:[D,H];
  if(![H,h,V,Vf,...required].every(Number.isFinite)||required.some(x=>x<=0)||V<0||h<0||h>Hf)return[['Ошибка','Проверьте размеры и уровень жидкости','','bad']];
  return [['Уровень в СИ',h,'м'],['Заполнение',Vf>0?V/Vf*100:0,'%'],['Объём',V/(vf[unit]||1),vl[unit]||'м³'],...(unit!=='m3'?[['Объём в м³',V,'м³']]:[]),...(unit!=='usgal'?[['Объём в US gal',V/.003785411784,'US gal']]:[]),...(unit!=='ukgal'?[['Объём в UK gal',V/.00454609,'UK gal']]:[]),['Уровень в выбранной единице',h/(kh||1),ul[v.hu]||v.hu||'м'],['Ток 4–20 мА для этого уровня',4+16*h/(H||1),'мА'],['Полный объём',Vf,'м³'],['Ограничение','Идеальная геометрия без днищ; шкала уровнемера принята 0…H. Для градуировки ПЛК и коммерческого учёта с коническими/эллиптическими днищами или смещённым нулём нужна уточнённая градуировка.','','warn']];
 },
 th:'Размеры и уровень принимаются в независимо выбранных единицах; объём можно вывести в метрических, кубических имперских единицах, американских/британских галлонах или US нефтяных баррелях. Внутренний расчёт выполняется в СИ. Объём: вертикальный цилиндр π·D²/4·h, прямоугольный a·b·h, сфера π·h²·(3R − h)/3, горизонтальный цилиндр L·(R²·arccos((R−h)/R) − (R−h)·√(2Rh − h²)). Для горизонтального цилиндра и сферы уровень отсчитывается от нижней точки. При режиме 4–20 мА H задаёт диапазон уровнемера в единице размеров. Расчёт предполагает идеальную геометрию без днищ и шкалу уровнемера 0…H; для градуировки ПЛК и коммерческого учёта с реальными днищами и смещённым нулём нужна уточнённая градуировка.',
 t:[[{},2,4.712,.001],[{sh:'hc',x:1},2,6.283,.001],[{sh:'rc',H:3},2,12,.001],[{sh:'sp',x:2},2,4.18879,.0001],[{mode:'i',x:12},0,1,1e-9],[{sh:'vc',du:'ft',hu:'in',D:6,a:10,b:4,H:10,x:12,vu:'ft3'},2,28.2743338823,.001]]},
{id:'lvlrange',s:'kip',w:2,n:'Настройка диапазона уровнемера: уровень ↔ 4–20 мА',y:'уровнемер диапазон настройка 4 20 ма нижний верхний уровень ток',
 show:{L:{field:'m',equals:'lm'},I:{field:'m',equals:'ml'}},
 f:[['lo','Нижний уровень (4 мА)',0,'м'],['hi','Верхний уровень (20 мА)',2.5,'м'],['m','Что считаем','lm','',[['lm','Уровень → ток'],['ml','Ток → уровень']]],['L','Уровень',1.5,'м'],['I','Ток',13.6,'мА']],
 fn(v){if(v.m==='lm')return[['Ток',4+16*(v.L-v.lo)/(v.hi-v.lo),'мА'],['Процент шкалы',(v.L-v.lo)/(v.hi-v.lo)*100,'%']];const L=v.lo+(v.I-4)/16*(v.hi-v.lo);return[['Уровень',L,'м',v.I<3.6||v.I>21?'bad':'ok'],['Процент шкалы',(v.I-4)/16*100,'%'],['Состояние',v.I<3.6?'ниже 3,6 мА: обрыв':v.I>21?'выше 21 мА: КЗ или перегрузка':'норма','',v.I<3.6||v.I>21?'bad':'ok']]},
 th:'Линейная шкала: I = 4 + 16·(L − Lmin)/(Lmax − Lmin).',t:[[{m:'ml'},0,1.5,1e-9],[{},0,13.6,1e-9]]},
{id:'hydro',s:'kip',w:3,n:'Гидростатика: давление ↔ уровень жидкости',y:'гидростатический уровень давление плотность столб жидкости датчик давления как уровнемер',
 show:{h:{field:'m',equals:'ph'},p:{field:'m',equals:'hp'}},
 f:[['rho','Плотность жидкости',1000,'кг/м³'],['m','Что считаем','ph','',[['ph','Уровень → давление'],['hp','Давление → уровень']]],['h','Высота столба',2,'м'],['p','Давление',19.613,'кПа']],
 fn(v){const g=9.80665;if(v.m==='ph'){const p=v.rho*g*v.h/1000;return[['Давление',p,'кПа'],['Давление',p/100,'бар']]}return[['Высота столба',v.p*1000/(v.rho*g),'м']]},
 th:'P = ρ·g·h для открытого резервуара (избыточное давление, датчик на дне). Плотность зависит от температуры и состава, это основной источник ошибки.',t:[[{},0,19.613,.001],[{m:'hp'},0,2,.001]]},
{id:'flowpulse',s:'kip',w:4,n:'Расход по импульсам (турбинный, тахометрический)',y:'расходомер импульсы турбинный постоянная имп л расход объём',
 f:[['K','Постоянная расходомера',100,''],['ku','Единица постоянной','1','',[[1,'имп/л'],[.001,'имп/м³']]],['N','Количество импульсов',500,''],['t','Время',60,'с']],
 fn(v){const K=v.K*v.ku,V=v.N/K;return[['Объём',V,'л'],['Расход',V/v.t*3600,'л/ч'],['Расход',V/v.t*3.6,'м³/ч'],['Частота импульсов',v.N/v.t,'Гц']]},
 th:'V = N/K; Q = V/t. Постоянная K из паспорта расходомера. Проверьте, что частота импульсов не превышает допустимую для входа ПЛК.',t:[[{ku:1},0,5,1e-9],[{ku:1},1,300,1e-9]]},
{id:'dpflow',s:'kip',w:5,n:'Расход по перепаду давления (сужающее устройство)',y:'дифманометр перепад давления сужающее устройство диафрагма расход корень квадратный',m:METHODS.dpflow,
 f:[['dmax','Верхний предел дифманометра',250,'Па'],['qmax','Расход при верхнем пределе',100,'м³/ч'],['dp','Измеренный перепад',62.5,'Па']],
 fn(v){const ratio=v.dp/v.dmax,q=v.qmax*Math.sqrt(ratio),out=ratio>1;return[['Расход',q,'м³/ч',out?'bad':null],['Доля расхода',q/v.qmax*100,'%',out?'bad':null],['Доля перепада',ratio*100,'%',out?'bad':ratio<.25?'warn':'ok'],['Внимание','расход ∝ √ΔP: 25 % перепада это 50 % расхода','','warn'],...(out?[['Ограничение по диапазону','Измеренный перепад превышает верхний предел дифманометра: показание вне рабочего диапазона прибора, расход по перепаду не определяется.','','bad']]:[]),...CM.methodRows(METHODS.dpflow),...CM.conclusion(out?'fail':'preliminary',out?'измеренный перепад превышает верхний предел дифманометра':'оценка по перепаду; тип и геометрия устройства и свойства среды не учитываются')]},
 th:'Q = Qmax·√(ΔP/ΔPmax). Классическая ошибка при проверке: ожидают 25 % расхода при 25 % перепада, а правильно 50 %. Без корнеизвлечения в ПЛК сигнал 4–20 мА от дифманометра нелинеен по расходу.',t:[[{},0,50,1e-9],[{},2,25,1e-9]]},
{id:'massflow',s:'kip',w:6,n:'Массовый расход и приведение газа к нормальным условиям',y:'массовый расход плотность газ нормальные условия приведение нм3',
 f:[['Qv','Объёмный расход',100,'м³/ч'],['rho','Плотность среды',1000,'кг/м³'],['P','Абсолютное давление газа',202.65,'кПа'],['Tc','Температура газа',20,'°C']],
 fn(v){return[['Массовый расход',v.Qv*v.rho,'кг/ч'],['Расход газа при нормальных условиях (101,325 кПа, 20 °C)',v.Qv*(v.P/101.325)*(293.15/(273.15+v.Tc)),'нм³/ч']]},
 th:'Qm = Qv·ρ. Приведение газа: Qн = Qv·(P/Pн)·(Tн/T), абсолютные давление и температура. Упрощённо: сжимаемость газа не учтена.',t:[[{},0,100000,1e-6],[{},1,200,.01]]},
{id:'pcal',s:'kip',w:3,n:'Поверка датчика давления: допуск и точки',y:'поверка датчик давления допуск класс точности точки 4-20 приведённая погрешность',
 f:[['lo','Нижний предел диапазона',0,'ед.'],['hi','Верхний предел диапазона',1.6,'ед.'],['cls','Класс точности (приведённая погрешность)',.5,'%',[[.1,'0,1'],[.15,'0,15'],[.25,'0,25'],[.5,'0,5'],[1,'1,0'],[1.5,'1,5'],[2.5,'2,5']]]],
 fn(v){const sp=v.hi-v.lo,tol=v.cls/100*sp,r=[['Допуск (в единицах диапазона)',tol,'ед.'],['Допуск по токовому выходу',v.cls/100*16,'мА']];for(const p of[0,25,50,75,100]){const x=v.lo+sp*p/100,I=4+16*p/100;r.push(['Точка '+p+' %',fm(x,5)+' ед., '+fm(I,4)+' мА; границы '+fm(x-tol,5)+'…'+fm(x+tol,5),''])}return r},
 th:'Допуск = класс/100·(Pmax − Pmin): приведённая погрешность нормируется от диапазона, а не от показания (в отличие от мультиметра). Проверяют обычно 0, 25, 50, 75, 100 % при прямом и обратном ходе.',t:[[{},0,.008,1e-9],[{},1,.08,1e-9]]},
{id:'vari',s:'kip',w:4,n:'Вариация показаний (прямой и обратный ход)',y:'вариация показаний гистерезис прямой обратный ход поверка датчик',
 f:[['up','Показание при подходе снизу',100.2,'ед.'],['dn','Показание при подходе сверху',100.5,'ед.'],['rng','Диапазон измерения',160,'ед.'],['cls','Допускаемая основная погрешность',.5,'%']],
 fn(v){const x=Math.abs(v.up-v.dn)/v.rng*100;return[['Вариация',x,'% диапазона',x<=v.cls?'ok':'bad'],['Допуск',v.cls,'%'],['Вердикт',x<=v.cls?'годен':'не годен','',x<=v.cls?'ok':'bad']]},
 th:'Вариация = |P↑ − P↓|/диапазон·100 %. Она не должна превышать предел допускаемой основной погрешности (уточняйте по методике поверки). Большая вариация говорит о трении, люфте или остаточной деформации.',t:[[{},0,.1875,1e-9]]},

{id:'redu',s:'met',w:2,n:'Приведённая погрешность и класс точности',y:'приведённая погрешность класс точности отклонение диапазон поверка',
 f:[['d','Наибольшее отклонение от эталона',.012,'ед.'],['rng','Диапазон измерения',1.6,'ед.']],
 fn(v){const g=Math.abs(v.d)/v.rng*100,cl=[.05,.1,.15,.2,.25,.4,.5,.6,1,1.5,2.5,4].find(c=>c>=g);return[['Приведённая погрешность',g,'%'],['Ближайший класс точности не хуже',cl||'выше 4','%']]},
 th:'γ = Δ/(диапазон)·100 %. Класс точности это предел допускаемой приведённой погрешности из ряда 0,05; 0,1; 0,15; 0,2; 0,25; 0,4; 0,5; 0,6; 1; 1,5; 2,5; 4.',t:[[{},0,.75,1e-9],[{},1,1,1e-9]]},
{id:'rms',s:'met',w:3,n:'True RMS и среднее значение: ошибка прибора на искажённом сигнале',y:'true rms средневыпрямленное мультиметр форма сигнала меандр треугольник чрп ошибка',
 f:[['form','Форма сигнала','sine','',[['sine','Синусоида'],['sq','Меандр (ШИМ 50 %)'],['tri','Треугольник']]],['Up','Амплитуда',10,'В']],
 fn(v){const k={sine:[1/Math.SQRT2,2/PI],sq:[1,1],tri:[1/Math.sqrt(3),.5]}[v.form],rms=v.Up*k[0],rd=1.1107*v.Up*k[1];return[['Действующее значение (True RMS)',rms,'В'],['Показание прибора без True RMS',rd,'В'],['Ошибка такого прибора',(rd/rms-1)*100,'%',Math.abs(rd/rms-1)>.02?'warn':'ok']]},
 th:'Приборы без True RMS измеряют среднее выпрямленное и умножают на 1,1107 (калибровка по синусоиде). На искажённых сигналах (ЧРП, импульсные БП, ШИМ) ошибка десятки процентов. Для таких измерений нужен прибор True RMS с достаточной полосой.',t:[[{form:'sq'},2,11.07,.01],[{form:'tri'},2,-3.8,.1],[{},2,0,.01]]},
{id:'tcorr',s:'met',w:4,n:'Температурная поправка мультиметра',y:'температурная поправка мультиметр погрешность температура вне 18 28',
 f:[['x','Показание',4.5,'ед.'],['p','Погрешность, % от показания',.5,'%'],['N','Единиц младшего разряда',3,''],['res','Цена младшего разряда',.001,'ед.'],['Tc','Температура окружающей среды',38,'°C']],
 fn(v){const d=v.x*v.p/100+v.N*v.res,out=v.Tc<18?18-v.Tc:v.Tc>28?v.Tc-28:0,add=.1*d*out;return[['Погрешность при 18…28 °C',d,'ед.'],['Градусов вне диапазона',out,'°C'],['Добавка',add,'ед.'],['Полная погрешность',d+add,'ед.',out?'warn':'ok']]},
 th:'Типичное требование паспорта: вне диапазона 18…28 °C добавляется 0,1 × (допуск) на каждый градус. Точную формулу берите из паспорта прибора.',t:[[{},3,.051,1e-6]]},
{id:'cal',s:'met',w:5,n:'Дата следующей поверки (МПИ)',y:'поверка межповерочный интервал мпи дата следующей поверки срок средство измерения',
 f:[['last','Дата последней поверки (ГГГГ-ММ-ДД или ДД.ММ.ГГГГ)',TODAY_ISO,'','t'],['mpi','Межповерочный интервал',12,'мес']],
 fn(v){const d=pdate(v.last);if(!d)return[['Дата не распознана','формат ГГГГ-ММ-ДД или ДД.ММ.ГГГГ','','bad']];const y=d.getUTCFullYear(),m=d.getUTCMonth()+Math.round(v.mpi),dd=d.getUTCDate(),last=new Date(Date.UTC(y,m+1,0)).getUTCDate(),n=new Date(Date.UTC(y,m,Math.min(dd,last))),today=new Date(),days=Math.floor((n-Date.UTC(today.getFullYear(),today.getMonth(),today.getDate()))/864e5);return[['Следующая поверка',iso(n),''],['Осталось дней',days,'',days<0?'bad':days<30?'warn':'ok'],['Статус',days<0?'просрочена':days<30?'скоро срок':'в норме','',days<0?'bad':days<30?'warn':'ok']]},
 th:'Следующая дата = дата поверки + МПИ месяцев (по правилам поверки срок действует до конца месяца; уточняйте в свидетельстве). Если нужен учёт многих приборов, используйте журнал.',t:[[{last:'2025-01-15',mpi:12},0,'2026-01-15'],[{last:'2025-01-31',mpi:1},0,'2025-02-28']]},
{id:'insnorm',estimate:true,estimateFields:['U','R','Rm'],s:'dg',w:2,n:'Изоляция: ток утечки и сравнение с нормой',y:'изоляция мегаомметр ток утечки норма 0,5 мом птээп кипиа асу тп',
 f:[['U','Испытательное напряжение мегаомметра',500,'В'],['R','Измеренное сопротивление изоляции',100,'МОм'],['Rm','Минимально допустимое сопротивление',.5,'МОм']],
 fn(v){if(v.calcMode==='estimate')return estimateInsnorm(v);const crit=typeof window!=='undefined'&&window.EANormative?window.EANormative.criterion('insulation_min_mohm'):null,minimum=crit?crit.value:v.Rm,ok=v.R>=minimum;return[['Ток утечки',v.U/v.R,'мкА'],['Вердикт',ok?'не ниже нормы':'ниже нормы','',ok?'ok':'bad'],['Минимальный порог',minimum,'МОм',crit?'warn':''],...(crit?[['Источник порога',crit.source,'','warn']]:[])]},
 th:'I = U/R: 500 В на 100 МОм дают 5 мкА. Для цепей КИПиА и АСУ ТП ориентир не менее 0,5 МОм или по паспорту; нормы для силовых кабелей и двигателей другие (ПТЭЭП, паспорт). Перед измерением отключите электронику от измеряемой цепи.',t:[[{},0,5,1e-9],[{R:.3},1,'ниже нормы']]},
{id:'vfd',s:'mot',w:3,n:'ЧРП: обороты, момент и мощность при изменении частоты',y:'чрп частотный преобразователь обороты частота момент мощность насос вентилятор',
 f:[['f','Рабочая частота ПЧ',30,'Гц'],['fn','Номинальная частота двигателя',50,'Гц'],['p','Число пар полюсов',2,''],['nn','Номинальные обороты',1470,'об/мин'],['Pn','Номинальная мощность',15,'кВт'],['ld','Тип нагрузки','f','',[['f','Вентилятор, центробежный насос'],['c','Постоянный момент (конвейер, подъёмник, поршневой насос)'],['p','Постоянная мощность (намотка)']]]],
 fn(v){const f=Number(v.f),fnN=Number(v.fn),p=Number(v.p),nn=Number(v.nn),Pn=Number(v.Pn),ld=v.ld||'f';if(![f,fnN,p,nn,Pn].every(Number.isFinite)||f<0||fnN<=0||p<=0||nn<=0||Pn<=0||!['f','c','p'].includes(ld))return[['Ошибка ввода','Частота ≥ 0; номинальная частота, число пар полюсов, обороты и мощность > 0; тип нагрузки — из списка','','bad']];const r=f/fnN,M=ld==='f'?r*r:ld==='c'?1:1/r,P=ld==='f'?r**3:ld==='c'?r:1,nsN=60*fnN/p,slipN=Math.max(0,nsN-nn),ns=60*f/p;let n=ns;for(let i=0;i<30;i++){const ratio=nn>0?n/nn:0,torque=ld==='f'?ratio*ratio:ld==='c'?1:nn/Math.max(n,1e-9);n=Math.max(0,ns-slipN*torque)}const rows=[['Синхронные обороты',ns,'об/мин'],['Обороты под нагрузкой',n,'об/мин'],['Момент нагрузки',M*100,'% номинального'],['Мощность',P*Pn,'кВт'],['Мощность',P*100,'%']];if(r>1)rows.push(['Внимание','выше номинальной частоты момент двигателя падает (ослабление поля), проверьте допустимую скорость и механику','','warn']);rows.push(ROW.limitation('Граница проверки','Пересчёт оборотов, момента и мощности является модельным: проверены только выбранные законы нагрузки и введённые номинальные данные. Нагрев двигателя, вентиляция, резонансы, механическая прочность и допустимый диапазон частот ЧРП требуют подтверждения по документации.','', 'vfd.scope',{limitationText:'модельный пересчёт ЧРП: нагрев, вентиляция, резонансы и допустимый диапазон частот требуют подтверждения'}));return rows},
 th:'Для центробежных насосов и вентиляторов M ∝ n², P ∝ n³: при 30 Гц (0,6 от 50 Гц) мощность 0,6³ = 21,6 %, при 25 Гц 12,5 %. Для постоянного момента P ∝ n. Обороты под нагрузкой учитывают скольжение: s ≈ sном·(M/Mном), поэтому для вентилятора при 30 Гц получается около 889 об/мин, для постоянного момента — около 870 об/мин, а не 882 об/мин по простой пропорции.',t:[[{},1,889.027,.01],[{},3,3.24,.001],[{},4,21.6,.001]]},
{id:'accel',s:'mot',w:4,n:'ЧРП: минимальное время разгона',y:'время разгона торможения пч момент инерции разгон динамический момент',m:METHODS.accel,
 f:[['J','Приведённый момент инерции',.05,'кг·м²'],['n','Конечные обороты',1500,'об/мин'],['Mm','Допустимый момент двигателя при разгоне',20,'Н·м'],['Ml','Момент нагрузки',4.3,'Н·м']],
 fn(v){const w=2*PI*v.n/60,Md=v.Mm-v.Ml;return Md<=0?[['Разгон невозможен','момент двигателя не превышает момент нагрузки','','bad'],...CM.conclusion('fail','разгон невозможен: момент двигателя не превышает момент нагрузки')]:[['Угловая скорость',w,'рад/с'],['Динамический момент',Md,'Н·м'],['Минимальное время разгона',v.J*w/Md,'с'],...CM.methodRows(METHODS.accel),...CM.conclusion('preliminary','оценка при постоянной разности моментов; настройки привода и кривая момента двигателя не учитываются')]},
 th:'t = J·ω/(Mдв − Mнагр). Задаваемое в ПЧ время разгона не должно быть меньше этого значения, иначе сработает защита по току или перегрузке. Время торможения считают так же с учётом тормозного момента или резистора.',t:[[{},2,.5002,.001]]},
{id:'enc',s:'asu',w:5,n:'Энкодер: разрешение, частота импульсов, обороты',y:'энкодер импульсы на оборот ppr разрешение угол частота обороты позиционирование',m:METHODS.enc,
 f:[['ppr','Импульсов на оборот (PPR)',1024,''],['x','Режим счёта','4','',[[1,'x1 (один фронт)'],[2,'x2'],[4,'x4 (все фронты A и B)']]],['rpm','Обороты',3000,'об/мин'],['pitch','Перемещение за оборот (шаг винта)',5,'мм'],['fi','Измеренная частота канала A',51200,'Гц'],['fmax','Предельная частота входа ПЛК',200,'кГц']],
 fn(v){const c=v.ppr*v.x,fc=c*v.rpm/60,ok=fc<=v.fmax*1000;return[['Угол на один отсчёт',360/c,'°'],['Отсчётов на оборот',c,''],['Частота канала A',v.ppr*v.rpm/60,'Гц'],['Частота счёта',fc,'Гц'],['Перемещение на отсчёт',v.pitch/c,'мм'],['Обороты по измеренной частоте',v.fi*60/v.ppr,'об/мин'],['Вход ПЛК',ok?'переварит':'частота выше предела входа','',ok?'ok':'bad'],...CM.methodRows(METHODS.enc),...CM.conclusion(ok?'ok':'fail',ok?'частота счёта не превышает предел входа ПЛК':'частота счёта превышает предел входа ПЛК')]},
 th:'Угол = 360°/(PPR·режим). Частота канала A = PPR·n/60, частота счёта в режиме x4 в четыре раза выше. Для 1024 имп/об в x4: 0,0879° на отсчёт. Проверьте, что частота счёта не превышает возможности высокоскоростного входа ПЛК.',t:[[{},0,.0879,1e-4],[{},5,3000,1e-6],[{},3,204800,1e-6]]},
{id:'sieres',s:'asu',w:5,n:'Siemens: сопротивление и температура ↔ код модуля',y:'siemens simatic аналоговый вход сопротивление 27648 pt100 код модуль s7',
 f:[['m','Что считаем','ro','',[['ro','Сопротивление → код'],['or','Код → сопротивление и температура']]],['Rmax','Верхний предел диапазона модуля (150, 300, 600 Ом и др.)',150,'Ом'],['R','Сопротивление',75,'Ом'],['code','Код модуля',1000,'']],
 fn(v){if(v.m==='ro'){const c=v.R/v.Rmax*27648;return[['Код модуля',c,'',c>32511?'bad':c>27648?'warn':'ok'],['Номинальный максимум',27648,'(100 % диапазона)']]}return[['Сопротивление',v.code/27648*v.Rmax,'Ом'],['Pt100/Ni, стандартный диапазон (0,1 °C на единицу)',v.code/10,'°C'],['Климатический диапазон (0,01 °C на единицу)',v.code/100,'°C']]},
 th:'Для измерения сопротивления 27648 соответствует верхнему пределу диапазона (выход за него допускается до 32511). Для датчиков температуры RTD код в стандартном диапазоне равен температуре в 0,1 °C, в климатическом 0,01 °C; диапазон и формат уточняйте в документации модуля.',t:[[{},0,13824,1e-6],[{m:'or'},1,100,1e-9]]}
,{id:'cablebybreaker',estimate:true,estimateFields:['In','curve','U','ph','mat','L','cos','du','temp','insul','condT','xkm','group','install'],estimateAdvanced:['curve','cos','temp','insul','condT','xkm','group','install'],s:'cab',w:2,n:'Кабель по автомату',y:'автомат номинал ток срабатывания подбор сечения кабеля проводника медь алюминий однофазный трехфазный постоянный ток DC мощность напряжение',adv:['std'],
 f:[['In','Номинал автомата',16,'А'],['curve','Характеристика автомата','C','',[['B','B (3–5 × In)'],['C','C (5–10 × In)'],['D','D (10–20 × In)'],['K','K (8–14 × In)'],['Z','Z (2–3 × In)']]],['std','Стандарт/тип аппарата для проверки перегрузки','auto','',[['auto','Авто: по выбранному профилю'],['iec60898','Модульный автомат ГОСТ IEC 60898-1 (I2 = 1,45·In)'],['iec60947-2','Автомат по IEC 60947-2 (I2 по документации изготовителя)'],['pue-thermal','ПУЭ 3.1.11 — тепловой расцепитель/обратнозависимая характеристика']]],['U','Напряжение сети',230,'В'],['ph','Сеть',1,'',[[1,'Однофазная AC'],[3,'Трёхфазная AC'],[0,'Постоянный ток']]],['mat','Материал проводника','cu','',[['cu','Медь'],['al','Алюминий']]],['L','Длина линии в одну сторону',30,'м'],['cos','cosφ (для DC = 1)',.95,''],['du','Допустимое падение напряжения',3,'%'],['temp','Температура окружающей среды',30,'°C'],['insul','Изоляция жилы (рабочая температура)','pvc','',[['pvc','ПВХ (70 °C IEC / 65 °C ПУЭ)'],['xlpe','Сшитый полиэтилен, 90 °C'],['custom','Задать температуру вручную']]],['condT','Температура жилы для падения напряжения (если выбрано «вручную»)',20,'°C'],['xkm','Реактивное сопротивление кабеля',0,'Ом/км'],['group','Количество нагруженных кабелей рядом',1,''],['install','Способ прокладки (оценочный)','air','',[['air','На воздухе'],['tray','В лотке / группой'],['pipe','В трубе'],['ground','В земле']]]],show:{condT:{field:'insul',equals:'custom'}},
 fn(v){
  if(v.calcMode==='estimate')return estimateCableBreaker(v);
  const insul=v.insul;
  if(insul!==undefined&&!['pvc','xlpe','custom'].includes(insul))return [ROW.error('Ошибка ввода','Выберите изоляцию жилы: ПВХ, сшитый полиэтилен или ручную температуру','','cable.breaker.error_insulation')];
  if(overloadStandard(v.std,cableProfile())===null)return [ROW.error('Ошибка ввода','Выберите стандарт/тип аппарата для проверки перегрузки из списка','','cable.breaker.error_standard')];
  const FALLBACK_SQX=[1.5,2.5,4,6,10,16,25,35,50,70,95],CUX={1.5:19,2.5:27,4:38,6:46,10:70,16:85,25:115,35:135,50:175,70:215,95:260},ALX={2.5:20,4:28,6:36,10:50,16:60,25:85,35:100,50:135,70:165,95:200};
  const N=typeof window!=='undefined'&&window.EANormative?window.EANormative:null,profile=cableProfile()||(N&&N.state?N.state.profile:'');
  const amp=Number(v.In),ph=Number(v.ph),mat=v.mat==='al'?'al':'cu',Tins=cableConductorTemp(insul,profile,v.condT);
  if(!Number.isFinite(Tins))return [ROW.error('Ошибка ввода','Температура жилы должна быть числом','','cable.breaker.error_temperature')];
  if(!Number.isFinite(amp)||amp<=0)return [ROW.error('Ошибка ввода','Номинал автомата должен быть положительным числом','','cable.breaker.error_rating')];
  const tempLabel=cableTempLabel(insul,Tins),rho=earho(mat,Tins),rho20=earho(mat,20),cores=ph===3?3:2;
  const installMethod=profile==='iec'?({air:'C',pipe:'B2',tray:'E',ground:'D1'})[v.install]||v.install:profile==='pue'?({air:ph===3?'pue-air-three-core':'pue-air-two-core',tray:'pue-tray-air',ground:ph===3?'pue-ground-three-core':'pue-ground-two-core'})[v.install]||v.install:v.install;
  const ampCtx={ph,install:v.install,installMethod,material:mat,insulation:insul==='xlpe'?'XLPE':'PVC',coreCount:cores,loadedConductors:cores,cableType:'multi-core',cableRatedVoltage:'750',ambientC:Number(v.temp),groupCount:Math.max(1,Number(v.group)||1),conductorTempC:Tins,pueGroupLayout:'multilayer'},ampInfo=N&&typeof N.resolveAmpacityContext==='function'?N.resolveAmpacityContext({...ampCtx,material:mat,objectType:'cable'}):null,SQX=ampInfo&&ampInfo.sectionSeries&&ampInfo.sectionSeries.length?ampInfo.sectionSeries.filter(S=>S<=95):FALLBACK_SQX;
  const custom=ampInfo?ampInfo.ampacityMap:(N?N.ampacityTable(mat,ampCtx):null),tbl=custom||(mat==='al'?ALX:CUX),tableUsed=!!(custom&&Object.keys(custom).length);
  const profileDrop=N?N.maxVoltageDrop():null,duLimit=profileDrop||v.du,k=({B:[3,5],C:[5,10],D:[10,20],K:[8,14],Z:[2,3]})[v.curve]||[5,10],ItripLo=k[0]*amp,ItripHi=k[1]*amp;
  let tempFactor=Number(v.temp)<=25?1:Number(v.temp)<=30?.94:Number(v.temp)<=35?.88:Number(v.temp)<=40?.82:Number(v.temp)<=45?.75:.65,factorTemp=false,tempNote='';
  if(N&&profile==='iec'&&typeof N.iecCorrectionFactors==='function'){
    const c=N.iecCorrectionFactors({...ampCtx,nearestAmbient:true});
    if(c&&Number.isFinite(c.temperature)){tempFactor=c.temperature;factorTemp=true;if(c.temperatureNearest)tempNote=c.temperatureReason||`Температура ${ampCtx.ambientC} °C отсутствует в таблице IEC; принято ближайшее табличное значение ${c.usedAmbientC} °C.`;}
  }else if(N&&profile==='pue'&&typeof N.pueCorrectionFactors==='function'){
    const c=N.pueCorrectionFactors({...ampCtx,nearestAmbient:true});
    if(c&&Number.isFinite(c.temperature)){tempFactor=c.temperature;factorTemp=true;if(c.temperatureNearest)tempNote=c.temperatureReason||`Температура ${ampCtx.ambientC} °C отсутствует в ${ampInfo&&ampInfo.temperatureTableRef?ampInfo.temperatureTableRef:'таблице ПУЭ'}; принято ближайшее табличное значение ${c.usedAmbientC} °C.`;}
  }
  const groupFactor=v.group<=1?1:v.group<=2?.8:v.group<=3?.7:v.group<=4?.65:.6;
  const origin=N&&N.ampacityOrigin?N.ampacityOrigin(mat,ampCtx):'estimate';
  const installFactor=tableUsed?1:(({air:1,tray:.9,pipe:.8,ground:.85})[v.install]||1);
  const power=ph===3?Math.sqrt(3)*v.U*amp:ph===0?v.U*amp:v.U*amp;
  const rows=[ROW.result('Номинальный ток автомата',amp,'А','','cable.breaker.rated_current'),ROW.result('Мгновенное расцепление (нижняя граница)',ItripLo,'А','','cable.breaker.trip_low'),ROW.result('Мгновенное расцепление (верхняя граница)',ItripHi,'А','','cable.breaker.trip_high'),ROW.result('Мощность при номинальном токе',power,ph===0?'Вт':'ВА','','cable.breaker.power'),ROW.result('Активная мощность при заданном cosφ',ph===0?power:power*v.cos,'Вт','','cable.breaker.active_power')];
  let chosen=null,minThermal=null,thermalCandidates=[];
  for(const S of SQX){
    const base=tbl[S]||0,Iallow=base*tempFactor*groupFactor*installFactor;
    if(!base||Iallow<amp)continue;
    const du=(ph===3?Math.sqrt(3):2)*amp*rho*v.L/S*(ph===0?1:v.cos)/v.U*100,du20=(ph===3?Math.sqrt(3):2)*amp*rho20*v.L/S*(ph===0?1:v.cos)/v.U*100,candidate={S,du,du20,Iallow,base};
    thermalCandidates.push(candidate);
    if(!minThermal)minThermal=candidate;
    if(du<=duLimit){chosen=candidate;break}
  }
  if(chosen){
    const maxL=duLimit*v.U*chosen.S/((ph===3?Math.sqrt(3):2)*amp*rho*(ph===0?1:v.cos)*100);
    const rejected=thermalCandidates.filter(c=>c.S<chosen.S),chosenByDrop=rejected.length>0;
    const reason=chosenByDrop
      ?`По длительно допустимому току (In ≤ Iдоп) минимально проходит ${fm(minThermal.S,2)} мм² (Iдоп = ${fm(minThermal.Iallow,2)} А ≥ In = ${fm(amp,2)} А, ${marginText(minThermal.Iallow,amp,'min')}); проверка охватывает только это условие. Меньшие сечения отклонены по падению напряжения при ${tempLabel}: ${rejected.map(c=>`${fm(c.S,2)} мм² — ${fm(c.du,2)} % > ${fm(duLimit,2)} %`).join('; ')}. Принято ${fm(chosen.S,2)} мм²: ${fm(chosen.du,2)} % ≤ ${fm(duLimit,2)} % (Iдоп = ${fm(chosen.Iallow,2)} А ≥ In = ${fm(amp,2)} А)`
      :`Принято ${fm(chosen.S,2)} мм²: определяющий критерий — длительно допустимый ток (Iдоп = ${fm(chosen.Iallow,2)} А ≥ In = ${fm(amp,2)} А, ${marginText(chosen.Iallow,amp,'min')}); падение напряжения ${fm(chosen.du,2)} % при ${tempLabel} ≤ ${fm(duLimit,2)} %`;
    const ow=cableOverloadCheck(profile,amp,minThermal.Iallow,v.std),practical16=amp===16&&minThermal.S<2.5;
    const overloadNote=ow.note+(practical16?' С учётом практики монтажа и местных требований для линии 16 А обычно принимают не менее 2,5 мм².':'');
    const overloadStatus=ow.status==='bad'?'bad':(ow.status==='warn'||practical16)?'warn':'ok';
    rows.push(ROW.result('Предварительное сечение',chosen.S,'мм²','','cable.breaker.preliminary_section'),ROW.result('Минимальное сечение по длительно допустимому току (In ≤ Iдоп)',minThermal?minThermal.S:'не найдено','мм²','','cable.breaker.min_ampacity_section'),ROW.result(origin==='pue-table'?'Базовый допустимый ток по ПУЭ':origin==='iec-table'?'Базовый допустимый ток по IEC':'Базовый допустимый ток (упрощённо)',chosen.base,'А','','cable.breaker.base_current'),ROW.note('Допустимый ток после оценочных поправок',chosen.Iallow,'А','cable.breaker.allowed_current'),ROW.result('Коэффициент температуры K_t',tempFactor,'','','cable.breaker.temp_factor'),ROW.result('Коэффициенты группировки / прокладки',fm(groupFactor,2)+' / '+fm(installFactor,2),'','','cable.breaker.group_install'),...(tempNote?[ROW.note('Примечание по температуре окружающей среды',tempNote,'','cable.note.temperature_nearest')]:[]),ROW.result('Температура жилы для расчёта',Tins,'°C','','cable.breaker.conductor_temp'),ROW.result('Падение напряжения при '+tempLabel,chosen.du,'%',chosen.du>duLimit?'bad':chosen.du>duLimit*.8?'warn':'ok','cable.breaker.voltage_drop'),...(Math.abs(Tins-20)>1e-9?[ROW.result('Падение напряжения при 20 °C',chosen.du20,'%','','cable.breaker.voltage_drop_20')]:[]),ROW.result('Максимальная длина по заданному падению',maxL,'м','','cable.breaker.max_length'),ROW.note('Причина выбора сечения',reason,'','cable.breaker.reason',{},chosenByDrop?'warn':'ok'),ROW.note('Примечание по защите от перегрузки',overloadNote,'','cable.breaker.overload_note',{},overloadStatus),ROW.source('Источник допустимого тока',(ampInfo?ampInfo.sourceLabel:(N&&N.ampacitySourceLabel?N.ampacitySourceLabel(ampCtx):'Используется ориентировочная оценка')),'','cable.source.ampacity_table',{},origin==='estimate'||origin==='unsupported'?'warn':'ok'),...(profileDrop?[ROW.note('Применённый пользовательский предел падения',profileDrop,'%','cable.breaker.user_drop_limit')]:[]));
  }else rows.push(ROW.result('Предварительное сечение','не найдено в диапазоне 1,5–95 мм²','','bad','cable.breaker.preliminary_section'));
  rows.push(ROW.note('Проверка отключения при КЗ','требуется отдельно по измеренному Zs / Iкз и нормативному времени отключения','','cable.breaker.short_circuit_note'));
  rows.push(ROW.limitation('Граница проверки','Подбор сечения по автомату является предварительным: проверены длительно допустимый ток и падение напряжения по введённым условиям. Отключение при минимальном КЗ и время отключения, Icu, селективность и фактические I²t аппарата требуют проверки по петле и паспорту защиты.','', 'cable.breaker.scope',{limitationText:'предварительный подбор кабеля по автомату: не проверены отключение при КЗ, Icu, селективность и I²t аппарата'}));
  return rows;
},
 th:'Предварительный подбор по выбранному нормативу. Для IEC используются таблица допустимых токов IEC 60364-5-52 и коэффициенты температуры {{iec.b52_14.number}} (воздух, база 30 °C) / {{iec.b52_15.number}} (грунт, база 20 °C); для ПУЭ — таблицы гл. 1.3 и табл. {{pue.tempCorrection.number}} (воздух база 25 °C, грунт база 15 °C; для ПВХ по табл. {{pue.wireCu.number}}–{{pue.cableAl.number}} расчётная температура жилы 65 °C). Если введённой температуры нет в таблице, берётся ближайшее табличное значение с явным примечанием. Защита от перегрузки: для IEC/ГОСТ IEC 60898-1 проверяется I2 = 1,45·In ≤ 1,45·Iдоп; для ПУЭ — Iдоп ≥ In по п. 3.1.11 и дополнительно предупреждение, если 1,25·In > Iдоп (тепловой расцепитель, пожаро-/взрывоопасные зоны). Мгновенное расцепление задано диапазоном характеристики; перед применением проверьте отключающую способность, петлю КЗ и время автоматического отключения.',t:[[{},0,16,.001],[{},1,80,.001],[{},3,3680,.1],[{U:380,ph:3},3,10530.87,.1],[{U:380,ph:3},4,10004.33,.1]]},

{id:'wirelengthr',adv:["Rc","rho","alpha","parallel","path"],s:'cab',w:1,n:'Длина проводника по сопротивлению',y:'длина проводника по измеренному сопротивлению материал медь алюминий температура сечение',
 f:[['R','Измеренное сопротивление проводника',.172,'Ом'],['S','Сечение жилы',2.5,'мм²'],['mat','Материал','cu','',WIRE_MAT_OPTIONS],['T','Температура проводника',20,'°C'],['Rc','Суммарное сопротивление контактов/щупов',0,'Ом'],['rho','ρ20 для своего материала',.01724,'Ом·мм²/м'],['alpha','α для своего материала',.00393,'1/°C'],['parallel','Число параллельных одинаковых жил',1,''],['path','Длина измерительного пути','one','',[['one','Одна жила (в одну сторону)'],['loop','Петля туда-обратно']]]],
 fn(v){const m=v.mat==='custom'?[v.rho,v.alpha,'Свой материал']:(WIRE_MATERIALS[v.mat]||WIRE_MATERIALS.cu),R=v.R-v.Rc,rho=m[0]*(1+m[1]*(v.T-20)),path=v.path==='loop'?2:1,L=R*v.S*(v.parallel||1)/(rho*path);if(R<=0)return[['Ошибка','R должно быть больше сопротивления контактов','','bad']];return[['Удельное сопротивление при заданной температуре',rho,'Ом·мм²/м'],['Расчётная длина проводника',L,'м'],['Условие',L>0?'расчёт выполнен':'проверьте ввод','','ok'],...(v.mat==='custom'&&v.T===20?[['Температурный коэффициент α','при 20 °C не влияет на результат; задайте другую температуру','','warn']]:[])]},
 th:'L = (Rизмер − Rконт)·S·n/(ρT·k), где n — число параллельных жил, k = 1 для одной жилы и 2 для петли. ρT = ρ20·[1 + α(T − 20 °C)]. Удельные сопротивления сплавов ориентировочные; для точных расчётов используйте паспорт материала. Поля ρ20 и α применяются в режиме «Свой материал». Точность зависит от фактического сечения, сплава, температуры и качества контактов.',t:[[{},1,25,.1],[{mat:'custom',R:.02,S:2.5,T:40,rho:.02,alpha:.004},1,2.3148148148,1e-8],[{mat:'custom',R:.02,S:2.5,T:40,rho:.02,alpha:.002},1,2.4038461538,1e-8],[{mat:'custom',T:40,rho:.02,alpha:.004},0,.0216,1e-9],[{mat:'custom',T:40,rho:.02,alpha:.002},0,.0208,1e-9]]},
{id:'wiresectionr',adv:["Rc","rho","alpha","parallel","path"],s:'cab',w:2,n:'Сечение по сопротивлению и длине',y:'расчет сечения проводника по сопротивлению длине медь алюминий температурная поправка',
 f:[['R','Измеренное сопротивление проводника',.172,'Ом'],['L','Длина проводника',25,'м'],['mat','Материал','cu','',WIRE_MAT_OPTIONS],['T','Температура проводника',20,'°C'],['Rc','Суммарное сопротивление контактов/щупов',0,'Ом'],['rho','ρ20 для своего материала',.01724,'Ом·мм²/м'],['alpha','α для своего материала',.00393,'1/°C'],['parallel','Число параллельных одинаковых жил',1,''],['path','Длина измерительного пути','one','',[['one','Одна жила (в одну сторону)'],['loop','Петля туда-обратно']]]],
 fn(v){const m=v.mat==='custom'?[v.rho,v.alpha,'Свой материал']:(WIRE_MATERIALS[v.mat]||WIRE_MATERIALS.cu),R=v.R-v.Rc,rho=m[0]*(1+m[1]*(v.T-20)),path=v.path==='loop'?2:1,S=rho*v.L*path/(R*(v.parallel||1));if(R<=0||v.L<=0)return[['Ошибка','Сопротивление за вычетом контактов и длина должны быть положительными','','bad']];return[['Удельное сопротивление при заданной температуре',rho,'Ом·мм²/м'],['Расчётное сечение',S,'мм²'],['Ближайшее большее стандартное сечение',([1,1.5,2.5,4,6,10,16,25,35,50,70,95,120,150,185,240,300].find(x=>x>=S)??'выше 300') ,'мм²'],['Примечание','геометрическая оценка; не проверяет допустимый ток','','warn'],...(v.mat==='custom'&&v.T===20?[['Температурный коэффициент α','при 20 °C не влияет на результат; задайте другую температуру','','warn']]:[])]},
 th:'S = ρT·L·k/[(Rизмер − Rконт)·n], где k = 1 для одной жилы и 2 для петли, n — число параллельных жил; ρT = ρ20·[1 + α(T − 20 °C)]. Результат — оценка электрического сечения по сопротивлению, не замена маркировке кабеля или проверке допустимого тока. Для двухпроводного измерения сопротивление щупов/контактов может существенно исказить результат.',t:[[{},1,2.5,.05],[{mat:'custom',T:40,rho:.02,alpha:.004},0,.0216,1e-9],[{mat:'custom',T:40,rho:.02,alpha:.002},0,.0208,1e-9]]}


,{id:'wireRls',s:'cab',w:3,n:'Сопротивление проводника по длине и сечению',y:'сопротивление провода кабеля R длина сечение материал температура параллельные жилы петля туда обратно',
 f:[['L','Длина в одну сторону',25,'м'],['S','Сечение одной жилы',2.5,'мм²'],['mat','Материал','cu','',WIRE_MAT_OPTIONS],['T','Температура',20,'°C'],['parallel','Число параллельных жил',1,''],['path','Путь измерения','one','',[['one','Одна жила'],['loop','Туда-обратно (петля)']]],['rho','ρ20 для своего материала',.01724,'Ом·мм²/м'],['alpha','α для своего материала',.00393,'1/°C']],
 fn(v){const m=v.mat==='custom'?[v.rho,v.alpha,'Свой материал']:(WIRE_MATERIALS[v.mat]||WIRE_MATERIALS.cu),rho=m[0]*(1+m[1]*(v.T-20)),R=rho*v.L*(v.path==='loop'?2:1)/(v.S*Math.max(1,v.parallel));return[['Материал',m[2],''],['Удельное сопротивление при заданной температуре',rho,'Ом·мм²/м'],['Сопротивление проводника',R,'Ом'],['Сопротивление',R*1000,'мОм'],['Проверка','геометрическая оценка; контакты и допуски не учтены','','warn'],...(v.mat==='custom'&&v.T===20?[['Температурный коэффициент α','при 20 °C не влияет на результат; задайте другую температуру','','warn']]:[])]},
 th:'R = ρT·L·k/(S·n). k = 1 для одной жилы и 2 для петли, n — число параллельных жил. Параметры сплавов ориентировочные и зависят от состава и термообработки.',t:[[{},2,.1724,.001],[{mat:'custom',L:1,S:1,T:40,rho:.02,alpha:.004},2,.0216,1e-9],[{mat:'custom',L:1,S:1,T:40,rho:.02,alpha:.002},2,.0208,1e-9],[{mat:'custom',T:40,rho:.02,alpha:.004},1,.0216,1e-9],[{mat:'custom',T:40,rho:.02,alpha:.002},1,.0208,1e-9]]}
,{id:'conductor_area_geometry',s:'cab',w:4,n:'Площадь сечения проводника по геометрическим размерам',y:'площадь сечения проводника геометрия круг кольцо полый прямоугольник треугольник трапеция стороны диаметр ширина высота основание мм2 AWG многопроволочная жила проволока',
 show:{d:{field:'form',equals:'circle'},D:{field:'form',equals:'ring'},di:{field:'form',equals:'ring'},w:{field:'form',equals:'rectangle'},h:{field:'form',in:['rectangle','triangle','trapezoid']},b:{field:'form',in:['triangle','trapezoid']},a:{field:'form',equals:'trapezoid'},s1:{field:'form',equals:'triangle3'},s2:{field:'form',equals:'triangle3'},s3:{field:'form',equals:'triangle3'}},
 f:[['form','Геометрическая форма сечения','circle','',[['circle','Круг'],['ring','Кольцо (полый проводник)'],['rectangle','Прямоугольник'],['triangle','Треугольник (основание и высота)'],['trapezoid','Трапеция'],['triangle3','Произвольный треугольник по трём сторонам']]],['n','Количество одинаковых элементов (проволок)',1,'шт'],['d','Диаметр круга',1,'мм'],['D','Наружный диаметр кольца',10,'мм'],['di','Внутренний диаметр кольца',8,'мм'],['w','Ширина прямоугольника',2,'мм'],['h','Высота / толщина',3,'мм'],['b','Основание или нижнее основание',4,'мм'],['a','Верхнее основание трапеции',2,'мм'],['s1','Сторона 1 произвольного треугольника',3,'мм'],['s2','Сторона 2 произвольного треугольника',4,'мм'],['s3','Сторона 3 произвольного треугольника',5,'мм']],
 fn(v){const form=String(v.form||'circle'),n=Math.floor(Number(v.n)),fail=m=>[['Ошибка ввода',m,'','bad']];if(!Number.isFinite(n)||n<1||n>100000)return fail('Количество одинаковых элементов должно быть целым числом от 1 до 100000.');const ok=x=>Number.isFinite(x)&&x>0&&x<=1e6,limit='Размеры вводятся в миллиметрах и должны быть положительными конечными числами не более 1 000 000 мм.';let A=0;if(form==='circle'){const d=Number(v.d);if(!ok(d))return fail(limit);A=Math.PI*d*d/4}else if(form==='ring'){const D=Number(v.D),di=Number(v.di);if(!ok(D)||!ok(di))return fail(limit);if(D<=di)return fail('Наружный диаметр кольца должен быть больше внутреннего диаметра.');A=Math.PI*(D*D-di*di)/4}else if(form==='rectangle'){const w=Number(v.w),h=Number(v.h);if(!ok(w)||!ok(h))return fail(limit);A=w*h}else if(form==='triangle'){const b=Number(v.b),h=Number(v.h);if(!ok(b)||!ok(h))return fail(limit);A=b*h/2}else if(form==='trapezoid'){const a=Number(v.a),b=Number(v.b),h=Number(v.h);if(!ok(a)||!ok(b)||!ok(h))return fail(limit);A=(a+b)*h/2}else if(form==='triangle3'){const a=Number(v.s1),b=Number(v.s2),c=Number(v.s3);if(!ok(a)||!ok(b)||!ok(c))return fail(limit);if(!(a+b>c&&a+c>b&&b+c>a))return fail('Три стороны не образуют треугольник: сумма любых двух сторон должна быть больше третьей.');const p=(a+b+c)/2;A=Math.sqrt(p*(p-a)*(p-b)*(p-c))}else return fail('Неизвестная геометрическая форма сечения.');if(!Number.isFinite(A)||!(A>0))return fail('Для заданных размеров площадь не определяется; проверьте исходные данные.');const awgDiam=x=>.127*92**((36-x)/39),awgArea=x=>Math.PI*awgDiam(x)**2/4,awgLabel=x=>x===-3?'0000 AWG':x===-2?'000 AWG':x===-1?'00 AWG':x===0?'0 AWG':x+' AWG',kc=[1,2,3,4,5,6,7,8,10,12,14,16,20,25,30,35,40,50,60,70,80,90,100,125,150,175,200,250,300,350,400,500,600,700,750,800,900,1000,1250,1500,1750,2000,2500,3000,3500,4000,5000],total=A*n;let best=-3,bd=Infinity,bestArea=awgArea(-3);for(let k=-3;k<=40;k++){const ar=awgArea(k),e=Math.abs(ar-total);if(e<bd){bd=e;best=k;bestArea=ar}}let awg=awgLabel(best);if(total>awgArea(-3)){let bdK=Infinity,bestK=0,bestKArea=0;for(const k of kc){const ar=k*.5067074791,e=Math.abs(ar-total);if(e<bdK){bdK=e;bestK=k;bestKArea=ar}}if(bdK<bd){bestArea=bestKArea;awg=bestK+' kcmil'}}const deq1=Math.sqrt(4*A/Math.PI),deqTotal=Math.sqrt(4*total/Math.PI),labels={circle:'Круг',ring:'Кольцо (полый проводник)',rectangle:'Прямоугольник',triangle:'Треугольник по основанию и высоте',trapezoid:'Трапеция',triangle3:'Произвольный треугольник по трём сторонам'},rows=[['Форма сечения',labels[form],''],['Площадь металла одного элемента',A,'мм²','ok'],['Количество одинаковых элементов',n,'шт'],['Суммарная площадь металла',total,'мм²','ok'],['Эквивалентный диаметр одного элемента',deq1,'мм'],['Эквивалентный диаметр по суммарной площади',deqTotal,'мм'],['Ближайший размер AWG/kcmil по суммарной площади',awg,''],['Сечение ближайшего размера',bestArea,'мм²'],['Отклонение от ближайшего размера',(total-bestArea)/total*100,'%']];if(n>1)rows.push(['Многопроволочная жила','Суммарная площадь = количество проволок × площадь одной проволоки; площадь внешнего контура и промежутки между проволоками не входят','','warn']);rows.push(['Ограничение','Геометрическая оценка по измеренным размерам. Измеряйте металл без изоляции, учитывайте заусенцы, окисление и неправильную форму; результат не заменяет маркировку кабеля и проверку допустимого тока','','warn']);return rows},
 th:'A круга = πd²/4; A кольца = π(D² − d²)/4; A прямоугольника = w·h; A треугольника = b·h/2; A трапеции = (a + b)·h/2; A произвольного треугольника — по формуле Герона через полупериметр. Эквивалентный диаметр круглой жилы той же площади: dэкв = √(4A/π). Для нескольких одинаковых проволок суммарная площадь AΣ = n·A, а эквивалентный диаметр считается по AΣ. AWG и kcmil показываются только как справочный ближайший стандартный размер; они не заменяют маркировку проводника, проверку допустимого тока, изоляции и способа прокладки. Для многопроволочной жилы измеряйте и суммируйте площадь металла проволок, а не площадь внешнего контура кабеля.',
 t:[[{},1,Math.PI/4,1e-12],[{},3,Math.PI/4,1e-12],[{},4,1,1e-12],[{form:'ring',D:10,di:8},1,9*Math.PI,1e-12],[{form:'ring',D:10,di:8},4,6,1e-12],[{form:'rectangle',w:2,h:3},1,6,1e-12],[{form:'rectangle',w:2,h:3},4,Math.sqrt(24/Math.PI),1e-12],[{form:'triangle',b:4,h:3},1,6,1e-12],[{form:'trapezoid',a:2,b:4,h:3},1,9,1e-12],[{form:'triangle3',s1:3,s2:4,s3:5},1,6,1e-12],[{n:7},3,7*Math.PI/4,1e-12],[{n:7},6,'10 AWG',0],[{form:'rectangle',w:10,h:10},6,'0000 AWG',0]]}
,{id:'cablebywire',estimate:true,estimateFields:['S','mat','U','ph','L','cos','du','temp','insul','condT','xkm','group','install'],estimateAdvanced:['cos','temp','insul','condT','xkm','group','install'],adv:["condT","xkm","group"],s:'cab',w:3,n:'Кабель по заданному сечению',y:'кабель по сечению допустимый автомат максимальный ток мощность длина материал прокладка температура группировка',
 f:[['S','Сечение',2.5,'мм²',[[1.5,'1,5 мм²'],[2.5,'2,5 мм²'],[4,'4 мм²'],[6,'6 мм²'],[10,'10 мм²'],[16,'16 мм²'],[25,'25 мм²'],[35,'35 мм²'],[50,'50 мм²'],[70,'70 мм²'],[95,'95 мм²']]],['mat','Материал','cu','',[['cu','Медь'],['al','Алюминий']]],['U','Напряжение сети (для 3ф — линейное междуфазное)',230,'В'],['ph','Сеть',1,'',[[1,'Однофазная AC'],[3,'Трёхфазная AC'],[0,'Постоянный ток']]],['L','Длина в одну сторону',30,'м'],['cos','cosφ',.95,''],['du','Допустимое падение напряжения',3,'%'],['temp','Температура окружающей среды',30,'°C'],['insul','Изоляция жилы (рабочая температура)','pvc','',[['pvc','ПВХ (70 °C IEC / 65 °C ПУЭ)'],['xlpe','Сшитый полиэтилен, 90 °C'],['custom','Задать температуру вручную']]],['condT','Температура жилы для падения напряжения (если выбрано «вручную»)',20,'°C'],['xkm','Реактивное сопротивление кабеля',0,'Ом/км'],['group','Количество нагруженных кабелей рядом',1,''],['install','Способ прокладки', 'air','',[['air','На воздухе'],['tray','В лотке / группой'],['pipe','В трубе'],['ground','В земле']]]],show:{condT:{field:'insul',equals:'custom'}},
 fn(v){
  if(v.calcMode==='estimate')return estimateCableByWire(v);
  const insul=v.insul;
  if(insul!==undefined&&!['pvc','xlpe','custom'].includes(insul))return [ROW.error('Ошибка ввода','Выберите изоляцию жилы: ПВХ, сшитый полиэтилен или ручную температуру','','cable.wire.error_input')];
  const base={cu:{1.5:19,2.5:27,4:38,6:46,10:70,16:85,25:115,35:135,50:175,70:215,95:260},al:{2.5:20,4:28,6:36,10:50,16:60,25:85,35:100,50:135,70:165,95:200}},S=+v.S,N=typeof window!=='undefined'&&window.EANormative?window.EANormative:null,profile=N?N.state.profile:'',ph=Number(v.ph),cores=ph===3?3:2,loaded=cores,ins=insul==='xlpe'?'XLPE':'PVC',installMethod=profile==='iec'?({air:'C',pipe:'B2',tray:'E',ground:'D1'})[v.install]||v.install:profile==='pue'?({air:ph===3?'pue-air-three-core':'pue-air-two-core',tray:'pue-tray-air',ground:ph===3?'pue-ground-three-core':'pue-ground-two-core'})[v.install]||v.install:v.install,ampCtx={ph:v.ph,install:v.install,installMethod,material:v.mat,insulation:ins,coreCount:cores,loadedConductors:loaded,cableType:'multi-core',cableRatedVoltage:'750',ambientC:v.temp,groupCount:Math.max(1,Number(v.group)||1),conductorTempC:cableConductorTemp(insul,profile,v.condT),pueGroupLayout:'multilayer'},ampInfo=N&&typeof N.resolveAmpacityContext==='function'?N.resolveAmpacityContext({...ampCtx,material:v.mat,objectType:'cable'}):null,rawTable=ampInfo?ampInfo.ampacityMap:(N?N.ampacityTable(v.mat,ampCtx):null),origin=ampInfo&&ampInfo.origin?ampInfo.origin:(N&&N.ampacityOrigin?N.ampacityOrigin(v.mat,ampCtx):'estimate'),hasTable=rawTable&&Object.keys(rawTable).length>0?rawTable:null,I0=hasTable?(hasTable[S]||0):((base[v.mat]||base.cu)[S]||0),tableUsed=!!(hasTable&&I0>0),installFactor=tableUsed?1:(({air:1,tray:.9,pipe:.8,ground:.85})[v.install]||1);
  let tempFactor=v.temp<=25?1:v.temp<=30?.94:v.temp<=35?.88:v.temp<=40?.82:v.temp<=45?.75:.65,groupFactor=v.group<=1?1:v.group<=2?.8:v.group<=3?.7:v.group<=4?.65:.6,factorTemp=false,factorGroup=false,temperatureNote='';
  if(tableUsed){
   if(origin==='iec-table'&&N.iecCorrectionFactors){try{const c=N.iecCorrectionFactors({...ampCtx,nearestAmbient:true});if(c&&Number.isFinite(c.temperature)){tempFactor=c.temperature;factorTemp=true;if(c.temperatureNearest)temperatureNote=c.temperatureReason||`Температура ${ampCtx.ambientC} °C отсутствует в таблице IEC; принято ближайшее табличное значение ${c.usedAmbientC} °C.`}if(c&&c.valid&&Number.isFinite(c.grouping)){groupFactor=c.grouping;factorGroup=true}}catch(e){}}
   else if((origin==='pue-table'||origin==='extra-table')&&N.pueCorrectionFactors){try{const c=N.pueCorrectionFactors({...ampCtx,nearestAmbient:true});if(c&&Number.isFinite(c.temperature)){tempFactor=c.temperature;factorTemp=true;if(c.temperatureNearest)temperatureNote=c.temperatureReason||`Температура ${ampCtx.ambientC} °C отсутствует в ${ampInfo&&ampInfo.temperatureTableRef?ampInfo.temperatureTableRef:'таблице ПУЭ'}; принято ближайшее табличное значение ${c.usedAmbientC} °C.`}if(c&&c.groupingDetail&&c.groupingDetail.valid&&Number.isFinite(c.groupingDetail.factor)){groupFactor=c.groupingDetail.factor;factorGroup=true}}catch(e){}}
  }
  const Iallow=I0*tempFactor*groupFactor*installFactor,Tins=ampInfo&&ampInfo.deltaUTempBasis&&Number.isFinite(Number(ampInfo.deltaUTempBasis.conductorC))?Number(ampInfo.deltaUTempBasis.conductorC):cableConductorTemp(insul,profile,v.condT),rho=earho(v.mat,Tins),rho20=earho(v.mat,20),den=ph===3?Math.sqrt(3):2,sin=Math.sqrt(Math.max(0,1-v.cos*v.cos)),rPerM=rho/S*(ph===0?1:v.cos),rPerM20=rho20/S*(ph===0?1:v.cos),xPerM=ph===0?0:v.xkm/1000*sin,perM=rPerM+xPerM,perM20=rPerM20+xPerM,imax=Iallow,du=den*imax*v.L*perM/v.U*100,du20=den*imax*v.L*perM20/v.U*100,power=ph===3?Math.sqrt(3)*v.U*imax:v.U*imax;
  if(!Number.isFinite(Tins))return [ROW.error('Ошибка ввода','Температура жилы должна быть числом','','cable.wire.error_temperature')];
  if(origin==='manual'&&hasTable&&!I0)return [ROW.error('Ошибка таблицы','Для выбранного материала и сечения нет строки в ручной таблице; добавьте значение или выберите другое сечение','','cable.wire.error_manual_table'),ROW.result('Материал / сечение',v.mat+' / '+S+' мм²','','','cable.wire.material_section')];
  const sourceLabel=ampInfo&&ampInfo.sourceLabel?ampInfo.sourceLabel:(N&&N.ampacitySourceLabel?N.ampacitySourceLabel(ampCtx):'Используется ориентировочная оценка'),tempLabel=cableTempLabel(insul,Tins),breaker=([6,10,13,16,20,25,32,40,50,63,80,100,125,160,200,250].filter(a=>a<=Iallow).pop()||'не найден');  const breakerNum=Number(breaker),hasBreaker=Number.isFinite(breakerNum)&&breakerNum>0,duAtBreaker=hasBreaker?den*breakerNum*v.L*perM/v.U*100:null,maxCurrentAtDu=v.L>0&&perM>0?v.du*v.U/(den*v.L*perM*100):null,maxLength=v.du*v.U/(den*imax*perM*100),limitingText=maxCurrentAtDu!=null&&Number.isFinite(maxCurrentAtDu)?(maxCurrentAtDu+1e-9>=Iallow?`нагрев: Iдоп = ${fm(Iallow,2)} А; по ΔU допустимо до ${fm(maxCurrentAtDu,2)} А, допустимая длина при Iдоп — ${fm(maxLength,2)} м (L = ${fm(v.L,2)} м, ${fm(v.du,2)} %)`:`падение напряжения: по ΔU допустимо до ${fm(maxCurrentAtDu,2)} А при L = ${fm(v.L,2)} м и ${fm(v.du,2)} % < Iдоп = ${fm(Iallow,2)} А; допустимая длина при Iдоп — ${fm(maxLength,2)} м`):'не определён: L = 0 или сопротивление линии равно нулю',breakerNote=hasBreaker?`; при номинале автомата ${fm(breakerNum,2)} А ΔU = ${fm(duAtBreaker,2)} % ${duAtBreaker<=v.du?'≤':'выше'} предела ${fm(v.du,2)} %`:'',maxCurrentNote=maxCurrentAtDu!=null&&Number.isFinite(maxCurrentAtDu)?`; предельный ток по ΔU = ${fm(maxCurrentAtDu,2)} А`:'',criterionNote=`; определяющий критерий — ${limitingText}`,relativeMargin=maxCurrentAtDu!=null&&Number.isFinite(maxCurrentAtDu)&&Iallow>0?(maxCurrentAtDu-Iallow)/Iallow*100:null,smallMarginNote=relativeMargin!=null&&Math.abs(relativeMargin)<10?`Расхождение между допустимым током по нагреву (${fm(Iallow,2)} А) и предельным током по ΔU (${fm(maxCurrentAtDu,2)} А) составляет ${fm(Math.abs(relativeMargin),1)} % (${relativeMargin>=0?'запас':'дефицит'}); вердикт чувствителен к исходным данным и округлению — проверьте сечение, длину и способ прокладки.`:'';
  return [ROW.result('Базовый допустимый ток',I0,'А',hasTable?'':'warn','cable.wire.base_current'),ROW.result('Коэффициент температуры'+(factorTemp?' (по нормативной таблице)':' (оценочный)'),tempFactor,'','','cable.wire.temp_factor'),ROW.result('Коэффициент группировки'+(factorGroup?' (по нормативной таблице)':' (оценочный)'),groupFactor,'','','cable.wire.group_factor'),ROW.result('Коэффициент прокладки'+(tableUsed?' (учтён в таблице)':' (оценочный)'),installFactor,'','','cable.wire.install_factor'),ROW.result('Допустимый ток после поправок (оценка)',Iallow,'А',Iallow>0?'warn':'bad','cable.wire.allowed_current'),ROW.result('Автомат: предварительный верхний номинал',breaker,'А','','cable.wire.breaker'),ROW.result('Причина выбора автомата',breaker==='не найден'?'Стандартный номинал ≤ Iдоп не найден в ряду 6–250 А':'Принят ближайший стандартный номинал ≤ Iдоп = '+fm(Iallow,2)+' А','',breaker==='не найден'?'warn':'ok','cable.wire.breaker_reason'),ROW.result('Мощность при Iдоп',power,ph===0?'Вт':'ВА','','cable.wire.power'),ROW.result('Активная мощность',ph===0?power:power*v.cos,'Вт','','cable.wire.active_power'),ROW.note('Оценка выбранного сечения',`Сечение ${fm(S,2)} мм² задано пользователем; определяющие проверки: Iдоп = ${fm(Iallow,2)} А (предварительный автомат ${fm(breaker,2)} А), ΔU при ${tempLabel} = ${fm(du,2)} % ${du<=v.du?`≤ ${fm(v.du,2)} % (${marginText(du,v.du,'max')})`:`выше предела ${fm(v.du,2)} % (${marginText(du,v.du,'max')})`}${breakerNote}${maxCurrentNote}${criterionNote}`,'','cable.wire.section_estimate',{},du<=v.du?'ok':'warn'),ROW.result('Падение напряжения при Iдоп, '+tempLabel,du,'%',du<=v.du?'ok':'warn','cable.wire.voltage_drop'),...(Math.abs(Tins-20)>1e-9?[ROW.result('Падение напряжения при 20 °C',du20,'%','','cable.wire.voltage_drop_20')]:[]),ROW.result('Максимальная длина по заданному падению',maxLength,'м','','cable.wire.max_length'),ROW.result('Падение напряжения при номинале автомата'+(hasBreaker?' '+breaker+' А':' (не найден)'),hasBreaker?duAtBreaker:'Автомат не найден',hasBreaker?'%':'',hasBreaker?(duAtBreaker<=v.du?'ok':'warn'):'warn','cable.wire.voltage_drop_at_breaker'),ROW.result('Максимальный ток при заданном падении',maxCurrentAtDu!=null&&Number.isFinite(maxCurrentAtDu)?maxCurrentAtDu:'не ограничен (L = 0)',maxCurrentAtDu!=null&&Number.isFinite(maxCurrentAtDu)?'А':'','','cable.wire.max_current_at_du'),ROW.result('Определяющий критерий',limitingText,'','','cable.wire.limiting_criterion'),...(smallMarginNote?[ROW.note('Чувствительность вердикта',smallMarginNote,'','cable.wire.sensitivity_note')]:[]),ROW.result('Температура жилы для расчёта R',Tins,'°C','','cable.wire.conductor_temp'),...(temperatureNote?[ROW.note('Примечание по температуре окружающей среды',temperatureNote,'','cable.note.temperature_nearest')]:[]),ROW.result('Учтённое реактивное сопротивление',ph===0?'не применяется':v.xkm,'Ом/км','','cable.wire.reactance',{digits:3}),ROW.limitation('Проверка отключения при КЗ','нужны измеренные Zs/Iкз и норматив времени отключения','','cable.limitation.short_circuit_unchecked',{limitationText:'не проверено отключение при КЗ (нужны измеренные Zs/Iкз и время отключения)'}),ROW.source('Источник допустимого тока',sourceLabel,'','cable.source.ampacity_table',{},origin==='estimate'||origin==='unsupported'?'warn':'ok')];
},
 th:'Падение напряжения считается при рабочей температуре жилы по типу изоляции (ПВХ 70 °C по IEC и 65 °C по ПУЭ для таблиц гл. 1.3, сшитый полиэтилен 90 °C); для сравнения отдельно показано значение при 20 °C. Базовый ток берётся из таблицы выбранного норматива (IEC 60364-5-52 или ПУЭ {{pue.cableCu.number}}/{{pue.cableAl.number}}) с учётом способа прокладки, числа жил и изоляции; коэффициенты температуры и группировки берутся из нормативных таблиц, если доступны, иначе показываются как оценочные. Максимальная длина рассчитана только по заданному падению напряжения, а не по петле КЗ. Выбор автомата требует проверки защитных характеристик и нормативной базы.',t:[[{},0,27,.001],[{},4,25.38,.05]]}
,{id:'cablebydrop',estimate:true,estimateFields:['I','U','ph','S','mat','L','du','cos','insul','T','xkm'],adv:["insul","T","xkm"],s:'cab',w:4,n:'Кабель по потере напряжения / длине',y:'кабель потеря напряжения максимальная длина ток мощность сечение материал однофазный трехфазный температура реактивное сопротивление',
 f:[['I','Расчётный ток',16,'А'],['U','Напряжение',230,'В'],['ph','Сеть',1,'',[[1,'Однофазная AC'],[3,'Трёхфазная AC'],[0,'Постоянный ток']]],['S','Сечение',2.5,'мм²'],['mat','Материал','cu','',[['cu','Медь'],['al','Алюминий']]],['L','Длина в одну сторону',30,'м'],['du','Допустимое падение напряжения',3,'%'],['cos','cosφ',.95,''],['insul','Изоляция жилы (рабочая температура)','pvc','',[['pvc','ПВХ (70 °C IEC / 65 °C ПУЭ)'],['xlpe','Сшитый полиэтилен, 90 °C'],['custom','Задать температуру вручную']]],['T','Температура жилы (если выбрано «вручную»)',20,'°C'],['xkm','Реактивное сопротивление кабеля',0,'Ом/км']],show:{T:{field:'insul',equals:'custom'}},
 fn(v){
  if(v.calcMode==='estimate')return estimateCableByDrop(v);
  const insul=v.insul,N0=typeof window!=='undefined'&&window.EANormative?window.EANormative:null,insKey=insul==='xlpe'?'XLPE':insul==='pvc'?'PVC':'',ampInfo=N0&&typeof N0.resolveAmpacityContext==='function'?N0.resolveAmpacityContext({material:v.mat,insulation:insKey,objectType:'cable'}):null,Tins=ampInfo&&ampInfo.deltaUTempBasis&&Number.isFinite(Number(ampInfo.deltaUTempBasis.conductorC))?Number(ampInfo.deltaUTempBasis.conductorC):cableConductorTemp(insul,cableProfile(),v.T),vals=[v.I,v.U,v.S,v.L,v.du,v.cos,v.xkm];
  if(!vals.every(Number.isFinite)||!Number.isFinite(Tins)||v.I<0||v.U<=0||v.S<=0||v.L<0||v.du<=0||v.cos<0||v.cos>1||v.xkm<0||(insul!==undefined&&!['pvc','xlpe','custom'].includes(insul)))return [ROW.error('Ошибка ввода','Ток и длина неотрицательные; U, S и допустимое падение > 0; 0 ≤ cosφ ≤ 1; реактивное сопротивление ≥ 0; выберите изоляцию жилы','','cable.drop.error_input')];
  const tempLabel=cableTempLabel(insul,Tins),rho=earho(v.mat,Tins),rho20=earho(v.mat,20),profileDrop=typeof window!=='undefined'&&window.EANormative?window.EANormative.maxVoltageDrop():null,duLimit=profileDrop||v.du,k=v.ph===3?Math.sqrt(3):2,sin=Math.sqrt(Math.max(0,1-v.cos*v.cos)),rPerM=rho/v.S*(v.ph===0?1:v.cos),rPerM20=rho20/v.S*(v.ph===0?1:v.cos),xPerM=v.ph===0?0:v.xkm/1000*sin,perM=rPerM+xPerM,perM20=rPerM20+xPerM,dropV=k*v.I*v.L*perM,dropV20=k*v.I*v.L*perM20,du=dropV/v.U*100,du20=dropV20/v.U*100,Lmax=v.I>0&&perM>0?duLimit/100*v.U/(k*v.I*perM):Infinity,P=v.ph===3?Math.sqrt(3)*v.U*v.I:v.U*v.I;
  return [ROW.result('Падение напряжения при '+tempLabel,du,'%',du<=duLimit?'ok':'bad','cable.drop.voltage_drop'),...(Math.abs(Tins-20)>1e-9?[ROW.result('Падение напряжения при 20 °C',du20,'%','','cable.drop.voltage_drop_20')]:[]),...(profileDrop?[ROW.note('Применённый пользовательский предел падения',profileDrop,'%','cable.drop.user_limit_note')]:[]),ROW.result('Падение напряжения, В (при '+tempLabel+')',dropV,'В','','cable.drop.voltage_drop_v'),ROW.result('Температура жилы для расчёта',Tins,'°C','','cable.drop.conductor_temp'),ROW.result('Максимальная длина по заданному падению',Lmax,'м','','cable.drop.max_length'),ROW.result('Сопротивление материала при заданной температуре',rho,'Ом·мм²/м','','cable.drop.resistivity'),ROW.result('Учтённое реактивное сопротивление',v.ph===0?'не применяется':v.xkm,'Ом/км','','cable.drop.reactance',{digits:3}),ROW.result('Полная мощность при заданном токе',P,v.ph===0?'Вт':'ВА','','cable.drop.apparent_power'),ROW.result('Активная мощность при заданном cosφ',v.ph===0?P:P*v.cos,'Вт','','cable.drop.active_power'),ROW.result('Оценка выбранного сечения',`Сечение ${fm(v.S,2)} мм² задано пользователем; при ${tempLabel} ΔU = ${fm(du,2)} % ${du<=duLimit?'≤':'>'} ${fm(duLimit,2)} % (${marginText(du,duLimit,'max')}); допустимая длина по ΔU — ${Number.isFinite(Lmax)?fm(Lmax,1)+' м':'не ограничена'}`,'',du<=duLimit?'ok':'bad','cable.drop.section_evaluation'),...(du>duLimit?[ROW.result('Причина превышения падения напряжения',`Для ${fm(v.S,2)} мм² при ${tempLabel} ΔU = ${fm(du,2)} % > ${fm(duLimit,2)} % (${marginText(du,duLimit,'max')}); увеличьте сечение или сократите длину до ${Number.isFinite(Lmax)?fm(Lmax,1)+' м':'допустимой'}`,'','bad','cable.drop.exceed_reason')]:[]),ROW.limitation('Проверка нагрева','проверьте допустимый ток по нормативной таблице','','cable.limitation.heating_unchecked',{limitationText:'не проверен нагрев (нужна нормативная таблица)'}),ROW.limitation('Проверка отключения при КЗ','нужны измеренные Zs/Iкз и норматив времени отключения','','cable.limitation.short_circuit_unchecked',{limitationText:'не проверено отключение при КЗ (нужны измеренные Zs/Iкз и время отключения)'})];
},
 th:'Упрощённая модель падения напряжения: ΔU ≈ k·I·L·(R′cosφ + X′sinφ), где k=2 для однофазной двухпроводной линии, √3 для трёхфазной и 2 для двухпроводной DC-линии; R′ учитывает материал, рабочую температуру жилы по типу изоляции (ПВХ 70 °C по IEC и 65 °C по ПУЭ, сшитый полиэтилен 90 °C) и сечение. Отдельно показано значение при 20 °C; X′ задаётся по паспорту/типу кабеля. Для DC cosφ и X не используются. Значение X по умолчанию — оценочное; для точного расчёта используйте данные конкретного кабеля, способ прокладки и режим нагрузки. Нагрев, ток повреждения и отключение защиты проверяются отдельно.',t:[[{},0,3.2717,.01],[{},1,2.7344,.01],[{},4,27.508,.05]]},
{id:'resconduct',s:'cv',w:16,n:'Сопротивление ↔ проводимость',y:'сопротивление проводимость ом мегаом килоом гигаом сименс миллисименс микросименс наносименс обратная величина',
 f:[['x','Значение',1000,''],['unit','Единица значения','kohm','',[['ohm','Ω'],['mohm','mΩ'],['kohm','kΩ'],['Mohm','MΩ'],['Gohm','GΩ'],['S','S'],['mS','mS'],['uS','µS'],['nS','nS']]]],
 fn(v){const factors={ohm:1,mohm:1e-3,kohm:1e3,Mohm:1e6,Gohm:1e9,S:1,mS:1e-3,uS:1e-6,nS:1e-9},u=v.unit,raw=Number(v.x),isR=['ohm','mohm','kohm','Mohm','Gohm'].includes(u);if(!Number.isFinite(raw)||raw<0)return[['Ошибка','Введите неотрицательное конечное значение','','bad']];if(raw===0)return isR?[['Проводимость','∞','S','warn'],['Примечание','Нулевое сопротивление соответствует идеальному короткому замыканию; проводимость неограниченна','','warn']]:[['Сопротивление','∞','Ω','warn'],['Примечание','Нулевая проводимость соответствует разомкнутой цепи; сопротивление неограниченно','','warn']];const base=raw*factors[u];if(isR){const G=1/base;return[['Сопротивление',base,'Ω'],['Проводимость',G,'S'],['Проводимость',G*1e3,'mS'],['Проводимость',G*1e6,'µS'],['Проводимость',G*1e9,'nS']]}const R=1/base;return[['Проводимость',base,'S'],['Сопротивление',R,'Ω'],['Сопротивление',R/1e3,'kΩ'],['Сопротивление',R/1e6,'MΩ'],['Сопротивление',R/1e9,'GΩ']]},
 th:'G = 1/R, R = 1/G. Направление автоматически определяется по единице входного значения. Примеры: 1 MΩ = 1 µS; 1 kΩ = 1 mS; 1 GΩ = 1 nS. При нулевом сопротивлении идеальная проводимость бесконечна, а при нулевой проводимости сопротивление бесконечно.',t:[[{unit:'Mohm',x:1},1,1e-6,1e-12],[{unit:'kohm',x:1},1,1e-3,1e-12],[{unit:'Gohm',x:1},1,1e-9,1e-15],[{unit:'uS',x:1},1,1e6,1e-6]]},
{id:'microohm4w',s:'dg',w:4,n:'Микроомметр: четырёхпроводное измерение',y:'микроомметр 4 проводное кельвин микровольты измерительный ток термоэдс контактное сопротивление',
 f:[['V','Среднее измеренное напряжение',100,'мкВ'],['I','Измерительный ток',1,'А'],['E','Оценка термо-ЭДС',0,'мкВ'],['Rcontact','Остаточная добавка контактов (если известна)',0,'мкОм'],['n','Число повторных измерений для усреднения',1,''],['sV','СКО повторных показаний напряжения',1,'мкВ']],
 fn(v){const u=v.V-v.E,R=u/v.I-v.Rcontact,n=Math.max(1,Math.floor(v.n||1)),uMean=Math.max(0,v.sV)/Math.sqrt(n),uR=uMean/Math.max(Math.abs(v.I),1e-30);return[['Напряжение после компенсации термо-ЭДС',u,'мкВ'],['Расчётное сопротивление',R,'мкОм',R>=0?'ok':'bad'],['Падение напряжения при измерительном токе',R*v.I,'мкВ'],['Стандартная неопределённость среднего напряжения',uMean,'мкВ'],['Стандартная неопределённость сопротивления среднего',uR,'мкОм'],['Учтено повторных измерений',n,''],['Метод','четырёхпроводный (Кельвина)','','warn'],['Ограничение','СКО задаётся по серии повторов; систематические ошибки этим усреднением не устраняются','','warn']]},
 th:'R = (Uср − Eтермо)/I. Повторяемость среднего оценивается как s/√n, где s — стандартное отклонение повторных показаний напряжения, n — число измерений. Поле СКО нужно определить по серии измерений, значение по умолчанию демонстрационное. Усреднение не устраняет термо-ЭДС, систематические ошибки, нагрев и неверное подключение. Это калькулятор результата измерения, а не конструкция безопасного измерительного прибора.',t:[[{},1,100,.001],[{n:4,sV:2},3,1,.001],[{n:1,sV:2},3,2,.001],[{n:4},5,4,0]]}


,{id:'trafo_perf',s:'trafo',w:11,n:'Трансформатор: потери, КПД и регулирование напряжения',y:'трансформатор потери холостого хода короткого замыкания медь железо КПД регулирование напряжения cos phi нагрузка',
 f:[['S','Номинальная мощность',630,'кВА'],['P0','Потери холостого хода P₀',1.2,'кВт'],['Pk','Потери КЗ при номинальном токе Pₖ',6.5,'кВт'],['beta','Коэффициент загрузки β = I/Iном',.75,''],['cos','Коэффициент мощности нагрузки cosφ',.85,''],['uk','Напряжение КЗ uₖ',5.5,'%'],['mode','Режим оценки регулирования','drop','',[['drop','Падение напряжения (индуктивная нагрузка)'],['rise','Повышение напряжения (опережающий cosφ)']]]],
 fn(v){if(v.S<=0||v.P0<0||v.Pk<0||v.beta<0||v.cos<=0||v.cos>1||v.uk<0||v.uk>100)return[['Ошибка','Проверьте ввод: S > 0; потери и β ≥ 0; 0 < cosφ ≤ 1; 0 ≤ uₖ ≤ 100 %','','bad']];if(v.Pk/v.S*100>v.uk+1e-9)return[['Ошибка','Активная составляющая uₖR = Pₖ/S превышает полное uₖ: проверьте паспортные данные и единицы','','bad']];const sin=Math.sqrt(Math.max(0,1-v.cos*v.cos)),load=v.beta*v.S*v.cos,pcu=v.Pk*v.beta*v.beta,loss=v.P0+pcu,eta=load+loss>0?load/(load+loss)*100:0,ukr=v.Pk/v.S*100,ukx=Math.sqrt(Math.max(0,v.uk*v.uk-ukr*ukr)),du=v.beta*(ukr*v.cos+(v.mode==='rise'?-1:1)*ukx*sin);return[['Потери в стали / холостого хода',v.P0,'кВт'],['Потери в обмотках при заданной загрузке',pcu,'кВт'],['Суммарные потери',loss,'кВт'],['Полезная активная мощность на выходе (оценка)',load,'кВт'],['КПД при заданной загрузке',eta,'%',eta>=95?'ok':'warn'],['Относительные активные составляющие uₖR',ukr,'%',ukr>v.uk?'bad':''],['Относительная реактивная составляющая uₖX',ukx,'%'],[v.mode==='rise'?'Оценка повышения напряжения':'Оценка падения напряжения',du,'%',Math.abs(du)>10?'warn':'ok'],['Модель','Расчёт по паспортным P₀, Pₖ, uₖ и заданному cosφ; гармоники и несимметрия не учтены','','warn'],...(ukr>v.uk?[['Проверка данных','Pₖ/S даёт uₖR выше полного uₖ: проверьте единицы и паспортные значения','','bad']]:[])]},
 th:'Pcu = Pk·β²; PΣ = P₀ + Pcu; Pout ≈ β·S·cosφ; η = Pout/(Pout + PΣ). Активная составляющая напряжения КЗ uₖR ≈ Pk/S·100 %, реактивная uₖX = √(uₖ² − uₖR²); оценка регулирования Δu% ≈ β(uₖR cosφ ± uₖX sinφ). Для опережающей нагрузки выбран знак минус. Используйте согласованные единицы: S в кВА, P₀ и Pₖ в кВт. Это приближённая инженерная модель, не расчёт по полной эквивалентной схеме.',
 t:[[{},4,98.8,.2],[{beta:1,cos:1},4,98.8,.2],[{beta:0},4,0,.01],[{Pk:50},0,'Активная составляющая uₖR = Pₖ/S превышает полное uₖ: проверьте паспортные данные и единицы']]}
,{id:'twowatt',s:'met',w:6,n:'Трёхфазная мощность: метод двух ваттметров',m:METHODS.twowatt,y:'метод двух ваттметров арон трехфазная мощность активная реактивная полная cos phi измерение',
 show:{W1:{field:'method',equals:'wattmeters'},W2:{field:'method',equals:'wattmeters'},mode:{field:'method',equals:'wattmeters'},U:{field:'method',equals:'ui'},I:{field:'method',equals:'ui'},cos:{field:'method',equals:'ui'}},
 f:[['method','Метод расчёта','wattmeters','',[['wattmeters','Два ваттметра (показания W₁ и W₂)'],['ui','По линейным U, I и cosφ']]],['W1','Показание ваттметра W₁',1000,'Вт','t'],['W2','Показание ваттметра W₂',500,'Вт','t'],['U','Линейное напряжение',400,'В'],['I','Линейный ток',20,'А'],['cos','Коэффициент мощности cosφ',.8,''],['mode','Знак подключения реактивной мощности','standard','',[['standard','Q = √3·(W₁ − W₂)'],['reverse','Q = √3·(W₂ − W₁)']]]],
 fn(v){const method=String(v.method||'wattmeters');
  if(method==='wattmeters'){
   const W1=String(v.W1??'').trim()===''?NaN:Number(v.W1),W2=String(v.W2??'').trim()===''?NaN:Number(v.W2);
   if(!Number.isFinite(W1)||!Number.isFinite(W2))return[['Ошибка ввода','Для метода двух ваттметров нужны показания W₁ и W₂ (числа, Вт).','','bad']];
   const P=W1+W2,Q=Math.sqrt(3)*(v.mode==='reverse'?W2-W1:W1-W2),S=Math.hypot(P,Q),pf=S>0?P/S:NaN,phi=S>0?Math.atan2(Q,P)*180/Math.PI:NaN;
   /* S = √(P² + Q²) ≥ |P| всегда, поэтому показания двух ваттметров
    * согласованы по построению; проверяется только их конечность. */
    const consistent=Number.isFinite(pf)&&Number.isFinite(S);
   return[['Активная мощность P',P,'Вт'],['Реактивная мощность Q',Q,'вар'],['Полная мощность S',S,'ВА'],['Коэффициент мощности P/S',pf,'',consistent?'ok':'warn'],['Угол φ (знак зависит от подключения)',phi,'°'],['Метод расчёта','Два ваттметра (Арона)','','ok'],['Ограничение','Для симметричной нагрузки. При несимметричной нагрузке Q и cosφ требуют подходящей схемы измерения.','','warn'],...CM.methodRows(METHODS.twowatt),...CM.conclusion('ok','показания двух ваттметров рассчитаны; симметричность нагрузки не проверяется')];
  }
  if(!(v.U>0)||!(v.I>=0)||!(v.cos>=0&&v.cos<=1))return[['Ошибка ввода','Для расчёта по U·I нужны U > 0, I ≥ 0 и cosφ от 0 до 1.','','bad']];
  const S=Math.sqrt(3)*v.U*v.I,P=S*v.cos,Q=S*Math.sqrt(1-v.cos*v.cos),pf=S>0?P/S:NaN;
  return[['Метод расчёта','По линейным U, I и cosφ (симметричная трёхфазная нагрузка)','','ok'],['Полная мощность S',S,'ВА'],['Активная мощность P',P,'Вт'],['Реактивная мощность Q',Q,'вар'],['Коэффициент мощности cosφ',pf,''],['Ограничение','Формула S=√3·Uлинейное·Iлинейный применима к симметричной трёхфазной нагрузке; при несимметрии нужны фазные измерения.','','warn'],...CM.methodRows(METHODS.twowatt),...CM.conclusion('ok','мощности рассчитаны по линейным значениям для симметричной трёхфазной нагрузки')];
 },
 th:'Для метода двух ваттметров в трёхпроводной трёхфазной системе суммарная активная мощность P = W₁ + W₂. Для симметричной нагрузки реактивная мощность по модулю Q = √3·|W₁ − W₂|; знак определяется схемой подключения и принятой последовательностью фаз. В калькуляторе знак задаётся выбором подключения. S = √(P² + Q²), cosφ = P/S применимы при симметричной нагрузке и корректных измерениях. Один ваттметр может показывать отрицательное значение при низком коэффициенте мощности. Не используйте формулы для произвольной четырёхпроводной/несимметричной системы без подходящей схемы измерения.',t:[[{},0,1500,.001],[{W1:1000,W2:500},1,866.0254038,.001],[{W1:1000,W2:1000},3,1,.0001]]}

,{id:'motor_starter_select',adv:["cos","eta","relayConn","tripClass","Isc","Icu"],s:'mot',w:27,n:'Расчёт и подбор магнитного пускателя',y:'контактор магнитный пускатель выбор двигателя AC-3 AC-4 ток тепловое реле диапазон уставка катушка напряжение управления координация',
f:[['mode','Как задан двигатель','power','',[['power','По мощности и параметрам'],['current','По току с шильдика']]],['P','Мощность двигателя P₂',7.5,'кВт'],['I','Номинальный ток двигателя с шильдика',0,'А'],['U','Линейное напряжение двигателя',400,'В'],['ph','Число фаз',3,'',[[3,'Трёхфазный AC'],[1,'Однофазный AC']]],['cos','cosφ (для расчёта тока)',.84,''],['eta','КПД (для расчёта тока)',.89,''],['cat','Категория применения','AC-3','',[['AC-3','AC-3 — нормальный пуск двигателя'],['AC-4','AC-4 — толчковый режим/реверс/противовключение'],['AC-1','AC-1 — активная нагрузка']]],['starts','Число пусков в час',6,'пуск/ч'],['reverse','Реверс/торможение противовключением',false,''],['control','Напряжение катушки контактора','24dc','',[['24dc','24 В DC'],['12dc','12 В DC'],['48dc','48 В DC'],['24ac','24 В AC'],['110ac','110 В AC'],['230ac','230 В AC'],['400ac','400 В AC']]],['relayConn','Расположение теплового реле','line','',[['line','В линейной цепи'],['delta','Внутри треугольника (inside-delta)']]],['tripClass','Класс срабатывания теплового реле','10A','',[['10A','10A'],['10','10'],['20','20'],['30','30']]],['Isc','Ожидаемый ток КЗ в месте установки',10,'кА'],['Icu','Отключающая способность защитного аппарата',15,'кА']],
fn(v){const P=Number(v.P),In=Number(v.I),U=Number(v.U),cos=Number(v.cos),eta=Number(v.eta),ph=Number(v.ph),starts=Number(v.starts),Isc=Number(v.Isc??0),Icu=Number(v.Icu??0),cat=v.cat||'AC-3',control=v.control||'24dc',relayConn=v.relayConn||'line',tripClass=v.tripClass||'10A';if(!Number.isFinite(P)||!Number.isFinite(In)||!Number.isFinite(U)||!Number.isFinite(cos)||!Number.isFinite(eta)||!Number.isFinite(starts)||P<0||In<0||U<=0||cos<=0||cos>1||eta<=0||eta>1||starts<0||Isc<0||Icu<0)return[['Ошибка ввода','P₂ и I ≥ 0; U > 0; cosφ и КПД в диапазоне (0; 1]; число пусков и Iкз ≥ 0.','','bad']];if(v.mode==='current'&&In<=0)return[['Ошибка ввода','Для режима «по току с шильдика» укажите I > 0 А.','','bad']];const I=v.mode==='current'?In:P*1000/((ph===3?Math.sqrt(3):1)*U*cos*eta);if(!(I>0))return[['Ошибка ввода','Расчётный ток двигателя должен быть больше нуля.','','bad']];const contactorSeries=[6,9,12,18,25,32,38,40,50,65,80,95,115,150,185,225,265,330,400,500,630],Ie=contactorSeries.find(x=>x>=I),relayRanges=[[.1,.16],[.16,.25],[.25,.4],[.4,.63],[.63,1],[1,1.6],[1.6,2.5],[2.5,4],[4,6.3],[5.5,8],[7,10],[9,13],[12,18],[16,24],[23,32],[30,40],[37,50],[48,65],[55,70],[63,80],[80,104],[95,120],[110,140],[132,160]],relayTarget=relayConn==='delta'?I/Math.sqrt(3):I,relayRange=relayRanges.find(r=>relayTarget>=r[0]&&relayTarget<=r[1])||relayRanges.find(r=>r[0]>=relayTarget),coilMap={'24dc':'24 В DC','12dc':'12 В DC','48dc':'48 В DC','24ac':'24 В AC','110ac':'110 В AC','230ac':'230 В AC','400ac':'400 В AC'},rows=[['Расчётный номинальный ток двигателя',I,'А'],['Расчётная входная активная мощность',P*1000/eta,'Вт'],['Категория применения',cat,''],['Требуемый рабочий ток контактора Ie',I,'А'],['Предварительно выбранный номинал контактора',Ie===undefined?'выше встроенного ряда':Ie,'А',Ie===undefined?'bad':'ok'],['Напряжение катушки контактора',coilMap[control]||control,''],['Ток для выбора теплового реле',relayTarget,'А',relayConn==='delta'?'warn':'ok'],['Расчётная уставка теплового реле',relayTarget,'А'],['Подходящий диапазон регулировки теплового реле',relayRange?relayRange[0]+'…'+relayRange[1]+' А':'вне встроенного ряда','',relayRange?'ok':'bad'],['Класс срабатывания реле',tripClass,''],['Пусковой режим',starts+' пуск/ч'+(v.reverse?' ; реверс/противовключение':''),''],['Отключающая способность защиты',Icu>0?Icu+' кА; расчётный Iкз '+Isc+' кА':'не задана','',Icu>0?(Icu>=Isc?'ok':'bad'):'warn']];if(relayRange){rows.push(['Проверка диапазона реле',relayTarget>=relayRange[0]&&relayTarget<=relayRange[1]?'ток уставки входит в выбранный диапазон':'необходимо выбрать следующий диапазон','',relayTarget>=relayRange[0]&&relayTarget<=relayRange[1]?'ok':'bad']);rows.push(['Расчётная установка шкалы',relayTarget,'А','ok'])}if(cat==='AC-4'||v.reverse||starts>10)rows.push(['Коммутационная нагрузка',cat==='AC-4'?'AC-4: требуемую мощность двигателя и электрический ресурс контактора нельзя подтвердить по одному Ie.':'Тяжёлый режим: расчётный Ie определён, но ресурс и допустимые пуски требуют параметров выбранной серии.','','warn']);else if(cat==='AC-3')rows.push(['Рабочая точка AC-3','Требуемая точка: '+fm(P,2)+' кВт при '+fm(U,2)+' В; расчётный ток '+fm(I,2)+' А. Выбор модели по каталогу должен подтверждать оба параметра.','','ok']);if(Icu>0)rows.push(['Проверка Icu ≥ Iкз',Icu>=Isc?'выполняется по введённым значениям':'НЕ выполняется: отключающая способность меньше ожидаемого тока КЗ','',Icu>=Isc?'ok':'bad']);rows.push(ROW.limitation('Граница расчёта','Диапазон контактора и теплового реле выбран по встроенным типовым рядам, не по каталогу конкретного изготовителя. Точный код заказа, мощность AC-3/AC-4, координация типа 1/2 и условный ток КЗ нельзя подтвердить без таблиц совместимых аппаратов.','', 'motor.starter.scope',{limitationText:'предварительный подбор пускателя: точные AC-3/AC-4, координация 1/2, Icu/Ics и селективность требуют каталога изготовителя'}));
  const smallerContactors=Ie===undefined?[]:contactorSeries.filter(x=>x<Ie),relayIdx=relayRange?relayRanges.findIndex(r=>r===relayRange):-1,rejectedRelayRanges=relayIdx>0?relayRanges.slice(0,relayIdx):[];
  rows.push(['Минимальный номинал контактора по току',Ie===undefined?'выше встроенного ряда':Ie,'А',Ie===undefined?'bad':'ok'],['Отклонённые меньшие номиналы контактора',smallerContactors.length?smallerContactors.map(x=>fm(x,2)).join(', ')+' А < '+fm(I,2)+' А':'нет',''],['Причина выбора контактора',Ie===undefined?'Требуемый ток '+fm(I,2)+' А выше встроенного ряда 630 А — выберите контактор по каталогу изготовителя.':`Принят номинал ${fm(Ie,2)} А — ближайший в ряду 6–630 А не ниже требуемого рабочего тока Ie = ${fm(I,2)} А${smallerContactors.length?`; меньшие номиналы ${smallerContactors.map(x=>fm(x,2)).join(', ')} А ниже требуемого тока`:''}.`,'',Ie===undefined?'bad':'ok'],['Причина выбора диапазона теплового реле',!relayRange?`Требуемая уставка ${fm(relayTarget,2)} А${relayConn==='delta'?` (линейный ток ${fm(I,2)} А / √3)`:''} вне встроенного ряда диапазонов — выберите реле по каталогу изготовителя.`:`Требуемая уставка ${fm(relayTarget,2)} А${relayConn==='delta'?` (линейный ток ${fm(I,2)} А / √3, реле внутри треугольника)`:''} входит в первый подходящий диапазон ${fm(relayRange[0],2)}…${fm(relayRange[1],2)} А${rejectedRelayRanges.length?`; меньшие диапазоны ${rejectedRelayRanges.slice(-3).map(r=>fm(r[0],2)+'…'+fm(r[1],2)+' А').join(', ')}${rejectedRelayRanges.length>3?` и ещё ${rejectedRelayRanges.length-3}`:''} имеют верхнюю границу ниже уставки`:''}.`,'',relayRange?'ok':'bad'],['Проверка координации',Icu<=0?'Отключающая способность защиты не задана — проверьте Icu ≥ Iкз по каталогу.':Icu>=Isc?`По введённым значениям Icu = ${Icu} кА ≥ расчётный Iкз = ${Isc} кА; селективность и координацию типа 1/2 подтвердить по таблицам изготовителя.`:`НЕ выполняется: Icu = ${Icu} кА < расчётный Iкз = ${Isc} кА.`,'',Icu<=0?'warn':Icu>=Isc?'ok':'bad']);
  return rows},
th:'Расчётный ток трёхфазного двигателя I=P₂/(√3·U·cosφ·η), однофазного I=P₂/(U·cosφ·η); при режиме «по шильдику» используется введённый номинальный ток. Программа вычисляет рабочий ток контактора, выбирает ближайший номинал из встроенного ряда, рассчитывает диапазон теплового реле и выдаёт предварительную уставку. Для реле внутри треугольника расчётный ток равен Iлинейный/√3. Встроенные ряды не являются каталогом производителя: точная мощность AC-3/AC-4, код модели и координация подтверждаются только проверенными данными конкретной серии.',
t:[[{mode:'power',P:7.5,I:0,U:400,ph:3,cos:.84,eta:.89,cat:'AC-3',starts:6,reverse:false,control:'24dc',relayConn:'line',tripClass:'10A',Isc:10,Icu:15},0,14.477,.05],[{mode:'current',P:7.5,I:18,U:400,ph:3,cos:.84,eta:.89,cat:'AC-3',starts:6,reverse:false,control:'230ac',relayConn:'line',tripClass:'10A',Isc:10,Icu:15},0,18,.001]]}
,{id:'asu_interposing_relay',adv:["plcMax","contactB","safety"],s:'asu',w:26,n:'Подбор промежуточного реле для АСУ ТП',y:'АСУ ТП ПЛК выход реле промежуточное катушка 24 VDC ток выхода PLC нагрузка NO NC контакты',
f:[['control','Питание катушки','24dc','',[['24dc','24 В DC'],['12dc','12 В DC'],['48dc','48 В DC'],['24ac','24 В AC'],['110ac','110 В AC'],['230ac','230 В AC']]],['plcMax','Допустимый ток выхода ПЛК/модуля',0.5,'А'],['coil','Потребление катушки реле',0.4,'Вт'],['loadType','Коммутируемая нагрузка','dc-ind','',[['dc-res','DC — резистивная'],['dc-ind','DC — индуктивная (катушка/клапан)'],['ac-res','AC — резистивная'],['ac-ind','AC — индуктивная'],['signal','Сигнальная/маломощная цепь']]],['loadU','Напряжение нагрузки',24,'В'],['loadI','Ток нагрузки',0.2,'А'],['contactA','Требуемое число NO контактов',1,'шт'],['contactB','Требуемое число NC контактов',0,'шт'],['safety','Требуется функция безопасности',false,'']],
fn(v){if(v.plcMax<=0||v.coil<=0||v.loadU<=0||v.loadI<0||v.contactA<0||v.contactB<0||!Number.isInteger(v.contactA)||!Number.isInteger(v.contactB))return[['Ошибка ввода','Ток выхода, мощность катушки и напряжение нагрузки должны быть > 0; ток нагрузки и количество контактов ≥ 0','','bad']];const coilU=Number(v.control.replace(/[^0-9.]/g,'')),coilI=v.coil/coilU,types={'dc-res':'DC резистивная','dc-ind':'DC индуктивная','ac-res':'AC резистивная','ac-ind':'AC индуктивная','signal':'сигнальная'},rows=[['Катушка реле',v.control.replace('dc',' V DC').replace('ac',' V AC'),''],['Расчётный ток катушки',coilI,'А'],['Проверка выхода ПЛК',coilI<=v.plcMax?'Расчётный ток катушки не превышает заданный предел выхода':'Ток катушки выше допустимого тока выхода — нужен драйвер/интерфейсный модуль','',coilI<=v.plcMax?'ok':'bad'],['Контакты',v.contactA+' NO и '+v.contactB+' NC',''],['Требуемая нагрузочная способность',fm(v.loadU,2)+' В; '+fm(v.loadI,2)+' А; тип: '+(types[v.loadType]||'не задан'),''],['Проверка коммутации','Сверить допустимые напряжение и ток именно для DC-13/AC-15 или другой категории из паспорта. Общая маркировка «10 A» не гарантирует такой ток для индуктивной нагрузки.','','warn']];if(v.safety)rows.push(['Безопасность','Обычное промежуточное реле не заменяет сертифицированное safety-реле/контроллер и диагностику каналов. Использовать компонент с требуемым PL/SIL и схемой безопасности.','','bad']);rows.push(['Подавление выбросов','Для катушек DC рассмотреть диод/TVS; для AC — RC-цепь/варистор согласно документации. Подавление влияет на время отпускания.','','warn'],['Ограничение','Предварительный электрический подбор; проверить гальваническую изоляцию, минимальную нагрузку, ресурс, частоту переключений, группы контактов и температуру.','','warn']);
  rows.push(['Отклонённые варианты реле',`Не подходят реле с током катушки > ${fm(v.plcMax,2)} А, без контактов ${v.contactA} NO/${v.contactB} NC или без допустимой категории нагрузки ${types[v.loadType]||'—'}.`,''],['Причина выбора/проверки реле',`Ток катушки ${fm(v.coil,2)} Вт / ${fm(coilU,2)} В = ${fm(coilI,3)} А ${coilI<=v.plcMax?'≤':' > '} допустимого ${fm(v.plcMax,2)} А выхода ПЛК. Требуются контакты ${v.contactA} NO + ${v.contactB} NC на нагрузку ${fm(v.loadU,2)} В, ${fm(v.loadI,2)} А (${types[v.loadType]||'тип не задан'}); ${v.safety?'функция безопасности требует сертифицированного safety-реле/контроллера':'функция безопасности не требуется по вводу'}. Окончательно проверить паспорт реле.`,'',(coilI>v.plcMax||v.safety)?'bad':'warn']);
  return rows},
th:'Ток катушки в первом приближении I≈P/U для DC; для катушки AC нужно учитывать пусковую VA-мощность, а не только удерживающую мощность. Сравнение с пределом выхода ПЛК — предварительное. Номинал контактов должен подтверждаться паспортом для фактического рода тока, категории применения, индуктивности и ресурса.',
t:[[{control:'24dc',plcMax:.5,coil:.4,loadType:'dc-ind',loadU:24,loadI:.2,contactA:1,contactB:0,safety:false},1,0.0166667,.001],[{control:'24dc',plcMax:.01,coil:1.2,loadType:'dc-ind',loadU:24,loadI:.5,contactA:1,contactB:1,safety:false},2,'Ток катушки выше допустимого тока выхода — нужен драйвер/интерфейсный модуль',0]]}
,{id:'asu_psu_select',s:'asu',w:27,n:'Подбор блока питания 24 В DC для АСУ ТП',y:'блок питания 24 В DC подбор ПЛК датчики реле суммарный ток запас пусковой ток DIN',
f:[['U','Выходное напряжение',24,'В'],['Iplc','Ток ПЛК и модулей',1.2,'А'],['Isens','Суммарный ток датчиков',1.8,'А'],['Irelay','Суммарный ток катушек реле/клапанов',1.5,'А'],['Iother','Прочие нагрузки',0.5,'А'],['reserve','Запас мощности',25,'%'],['derate','Снижение доступной мощности по температуре/монтажу',10,'%'],['startup','Кратковременный пусковой множитель нагрузки',1.2,'']],
fn(v){
  if(v.U<=0||[v.Iplc,v.Isens,v.Irelay,v.Iother].some(x=>x<0)||v.reserve<0||v.derate<0||v.derate>=100||v.startup<1)return[['Ошибка ввода','U > 0; токи и запас ≥ 0; снижение доступной мощности 0…<100%; пусковой множитель ≥ 1','','bad']];
  const It=v.Iplc+v.Isens+v.Irelay+v.Iother,Ib=It*v.startup*(1+v.reserve/100),P=Ib*v.U,Pname=P/(1-v.derate/100),series=[1,1.3,2,2.5,3,3.8,5,6.5,10,15,20,30,40,60,75,100,120,150,240,480],rated=series.find(x=>x>=Pname),lower=series.filter(x=>x<Pname);
  const rows=[['Суммарный длительный ток нагрузки',It,'А'],['Расчётный ток с запасом и пусковым множителем',Ib,'А'],['Расчётная мощность нагрузки',P,'Вт'],['Минимальная номинальная мощность с учётом снижения',Pname,'Вт'],['Предварительный номинал блока из типового ряда',rated===undefined?'выше 480 Вт — выбрать по каталогу':rated,'Вт',rated===undefined?'warn':'ok'],['Проверка','Проверьте динамику нагрузки, пусковые токи клапанов/реле, распределение по группам, защиту ветвей и падение напряжения на длинных 24-вольтовых линиях.','','warn'],['Резервирование','Для критичной АСУ ТП отдельно рассмотреть резервированный блок/модуль ORing и контроль отказа питания.','','warn']];
  const lowerText=lower.length?((lower.length>5?`${lower.length} меньших номиналов; ближайшие: ${lower.slice(-3).join(', ')} Вт`:`${lower.join(', ')} Вт`)+` < ${fm(Pname,2)} Вт`):'нет',reason=rated
    ?`Суммарный длительный ток ${fm(It,2)} А; расчётный ток ${fm(It,2)}·${fm(v.startup,2)}·(1+${fm(v.reserve,2)}/100) = ${fm(Ib,2)} А; расчётная мощность ${fm(P,1)} Вт; с учётом снижения доступной мощности ${fm(v.derate,2)}% требуется номинальная мощность ${fm(Pname,1)} Вт. Принят блок ${rated} Вт — ближайший в типовом ряду не ниже требуемой мощности${lower.length?`; меньшие номиналы (${lowerText})`:''}. Проверить динамику, пусковые токи, распределение по группам, защиту ветвей и падение напряжения по каталогу изготовителя.`
    :`Требуемая номинальная мощность ${fm(Pname,1)} Вт выше встроенного ряда до 480 Вт — выберите блок питания по каталогу изготовителя.`;
  rows.push(['Минимальный номинал блока из типового ряда',rated===undefined?'выше 480 Вт — каталог':rated,'Вт',rated===undefined?'bad':'ok'],['Отклонённые меньшие номиналы блока',lowerText,''],['Причина выбора номинала блока',reason,'',rated?'ok':'bad']);
  return rows;
},
 th:'Суммарный ток — сумма одновременных потребителей. Расчётная мощность = U × Iсум × пусковой множитель × (1 + запас). Номинал с учётом дерейтинга = Pрасч/(1−derate/100). Встроенный ряд — распространённые мощности для предварительного выбора; подтвердить температурный дерейтинг, динамический отклик, перегрузочную способность и сертификаты по каталогу изготовителя.',
t:[[{U:24,Iplc:1.2,Isens:1.8,Irelay:1.5,Iother:.5,reserve:25,derate:10,startup:1.2},0,5,.001],[{U:24,Iplc:0,Isens:0,Irelay:0,Iother:0,reserve:0,derate:0,startup:1},0,0,0]]}
,{id:'control_transformer_select',s:'asu',w:28,n:'Подбор трансформатора питания цепей управления',y:'трансформатор цепей управления VA катушки контактора пусковая мощность суммарная нагрузка',
f:[['Upri','Первичное напряжение',400,'В'],['Usec','Вторичное напряжение',24,'В'],['steady','Суммарная длительная нагрузка',60,'ВА'],['inrush','Наибольшая пусковая мощность одной катушки',180,'ВА'],['otherStart','Другие одновременные пусковые нагрузки',30,'ВА'],['sim','Коэффициент одновременности пусков',0.5,''],['reserve','Запас',25,'%']],
fn(v){
  if(v.Upri<=0||v.Usec<=0||v.steady<0||v.inrush<0||v.otherStart<0||v.sim<0||v.sim>1||v.reserve<0)return[['Ошибка ввода','Напряжения > 0; мощности и запас ≥ 0; коэффициент одновременности 0…1','','bad']];
  const S=v.steady+(v.inrush+v.otherStart)*v.sim,req=S*(1+v.reserve/100),series=[25,40,63,100,160,250,400,630,1000,1600,2500,4000],rated=series.find(x=>x>=req),lower=series.filter(x=>x<req);
  const rows=[['Расчётная длительная нагрузка',v.steady,'ВА'],['Оценка нагрузки при одновременном пуске',S,'ВА'],['Требуемая мощность с запасом',req,'ВА'],['Предварительный номинал трансформатора',rated===undefined?'выше 4 кВА — выбрать по каталогу':rated,'ВА',rated===undefined?'warn':'ok'],['Токи вторичной цепи',req/v.Usec,'А'],['Проверка пускового провала','Одной оценки VA недостаточно: сверить кривую падения напряжения/пусковую способность трансформатора и фактическую пусковую VA катушки.','','warn'],['Защита и заземление','Отдельно выбрать защиту первичной и вторичной цепи, учесть систему заземления и требования безопасного сверхнизкого напряжения.','','warn']];
  const reason=rated
    ?`S = Sдлит + kодн·(Sпуск + Sпроч.пуск) = ${fm(v.steady,2)} + ${fm(v.sim,2)}·(${fm(v.inrush,2)} + ${fm(v.otherStart,2)}) = ${fm(S,2)} ВА; с запасом ${fm(v.reserve,2)}% требуется ${fm(req,2)} ВА. Принят номинал ${rated} ВА — ближайший в ряду не ниже требуемой мощности${lower.length?`; меньшие номиналы ${lower.join(', ')} ВА ниже требуемой мощности ${fm(req,2)} ВА`:''}. Проверить пусковую способность/провал напряжения, токи вторичной цепи (${fm(req/v.Usec,2)} А) и координацию защиты по каталогу изготовителя.`
    :`Требуемая мощность ${fm(req,2)} ВА выше встроенного ряда до 4 кВА — выберите трансформатор по каталогу изготовителя.`;
  rows.push(['Минимальный номинал трансформатора из типового ряда',rated===undefined?'выше 4 кВА — каталог':rated,'ВА',rated===undefined?'bad':'ok'],['Отклонённые меньшие номиналы трансформатора',lower.length?lower.join(', ')+' ВА < '+fm(req,2)+' ВА':'нет',''],['Причина выбора номинала трансформатора',reason,'',rated?'ok':'bad']);
  return rows;
},
 th:'Оценка S = Sдлит + kодн·(Sпуск,max + Sпроч.пуск), затем применяется запас. Пусковая мощность катушки переменного тока может многократно превышать удерживающую; используйте данные изготовителя. Типовой ряд VA — предварительный, а не нормативный выбор. Проверьте допустимое падение напряжения во время втягивания контактора.',
t:[[{Upri:400,Usec:24,steady:60,inrush:180,otherStart:30,sim:.5,reserve:25},0,60,.001]]}

,{id:'motor_mpcb_select',s:'prot',w:30,lazyData:{script:'protection-devices-data.js',global:'EAProtectionDevicesData'},n:'Подбор автомата защиты двигателя (MPCB)',y:'автомат защиты двигателя мотор автомат MPCB диапазон уставка ток двигателя пусковой ток отключающая способность',f:[['I','Номинальный ток двигателя по шильдику',18,'А'],['start','Пусковой ток / In, множитель',7,''],['starts','Пусков в час',6,'пуск/ч'],['Isc','Ожидаемый ток КЗ в точке установки',6,'кА'],['Icu','Отключающая способность аппарата',10,'кА'],['trip','Требуется защита от потери фазы',true,'']],fn(v){
  if(v.I<=0||v.start<1||v.starts<0||v.Isc<0||v.Icu<=0)return[['Ошибка ввода','Ток > 0; пусковой множитель ≥ 1; число пусков и Iкз ≥ 0; Icu > 0','','bad']];
  const series=[[0.1,0.16],[0.16,.25],[.25,.4],[.4,.63],[.63,1],[1,1.6],[1.6,2.5],[2.5,4],[4,6.3],[6,10],[9,14],[13,18],[17,23],[20,25],[24,32],[30,40],[37,50],[48,65],[55,70],[63,80],[80,100]],range=series.find(x=>v.I>=x[0]&&v.I<=x[1])||series.find(x=>x[0]>=v.I),rangeIndex=range?series.indexOf(range):-1,lower=rangeIndex>0?series.slice(0,rangeIndex):[],nearestLower=lower[lower.length-1];
  const rows=[['Ток двигателя',v.I,'А'],['Предварительный диапазон регулировки MPCB',range?range[0]+'…'+range[1]+' А':'вне встроенного ряда','',range?'ok':'warn'],['Уставка теплового расцепителя','Установить по току шильдика и инструкции аппарата; диапазон должен включать '+v.I+' А','','warn'],['Пусковой режим',v.start+' × In; '+v.starts+' пуск/ч',''],['Отключающая способность',v.Icu+' кА против расчётного '+v.Isc+' кА','',v.Icu>=v.Isc?'ok':'bad'],['Защита от потери фазы',v.trip?'проверить наличие/функцию у выбранной модели':'не задана','',v.trip?'warn':'warn'],ROW.limitation('Ограничение','Диапазоны встроенного ряда — ориентировочная сетка; подтверждённые модели каталога приведены в строках «Каталог». Пусковую кривую, координацию и условный ток КЗ сверять с изготовителем.','', 'motor.mpcb.scope',{limitationText:'предварительный подбор MPCB: пусковую кривую, координацию 1/2 и условный ток КЗ сверьте с изготовителем'})];
  const includes=!!(range&&v.I>=range[0]&&v.I<=range[1]),reason=range
    ?`${includes?`Принят ориентировочный диапазон ${range[0]}…${range[1]} А — первый в ряду, включающий ток двигателя ${v.I} А`:`Принят ближайший диапазон ${range[0]}…${range[1]} А с нижней границей не ниже ${v.I} А`}. Уставка теплового расцепителя выставляется на ток шильдика ${v.I} А. ${lower.length?`Меньшие диапазоны отклонены: ближайший ${nearestLower[0]}…${nearestLower[1]} А имеет верхнюю границу ${nearestLower[1]} А < ${v.I} А${lower.length>1?`; всего меньших диапазонов: ${lower.length}`:''}.`:'Меньших диапазонов в ряду нет.'} Пусковой режим ${v.start}×In, ${v.starts} пуск/ч: мгновенный расцепитель и пусковую кривую подтвердить по каталогу изготовителя.`
    :`Встроенный ряд не содержит диапазон для ${v.I} А; выберите MPCB по каталогу изготовителя.`;
  rows.push(['Минимальный диапазон по току двигателя',range?range[0]+'…'+range[1]+' А':'вне встроенного ряда','',range?'ok':'bad'],['Отклонённые меньшие диапазоны',lower.length?`${nearestLower[0]}…${nearestLower[1]} А (верх ${nearestLower[1]} А < ${v.I} А)${lower.length>1?`; меньших диапазонов: ${lower.length}`:''}`:'нет',''],['Причина выбора диапазона MPCB',reason,'',range?'warn':'bad']);
  if(v.I* v.start>v.I*10)rows.push(['Пуск','Высокий пусковой множитель: проверьте мгновенный расцепитель и время разгона по каталогу.','','warn']);
  try{const cat=PD().selectMpcb(v.I,{icu:v.Isc});if(cat&&cat.ok){if(cat.candidates.length){rows.push(['Каталог: подходящие модели',cat.total+' записей с диапазоном, включающим '+v.I+' А','','ok']);cat.candidates.slice(0,3).forEach((x,i)=>rows.push(['Каталог '+(i+1)+': '+x.model,x.manufacturer+' '+x.series+', '+PD().fmt(x.range[0],2)+'…'+PD().fmt(x.range[1],2)+' А, класс '+(x.tripClass||'—')+(x.icu==null?', Icu не указан':', Icu '+x.icu+' кА'),'',x.icu!=null&&x.icu>=v.Isc?'ok':'']));rows.push(['Источник каталога','подтверждённые записи MPCB (Schneider TeSys GV, CHINT NS2, ABB MS, Siemens 3RV2, Eaton PKZM, EKF АПД, IEK ARMAT) с source_key','','ok']);}else rows.push(['Каталог: подходящие модели','в каталоге нет аппарата с диапазоном для '+v.I+' А','','warn']);}}catch(e){rows.push(['Каталог: подходящие модели','база аппаратов защиты не загружена: '+String(e&&e.message||e),'','warn']);}
  return rows;
},th:'MPCB выбирают по диапазону уставки, току двигателя, пусковому режиму и отключающей способности. Типовой диапазон не подтверждает пригодность конкретной модели: сверить магнитный расцепитель, пусковую кривую, координацию типа 1/2 и заявленный условный ток КЗ.',t:[[{I:18,start:7,starts:6,Isc:6,Icu:10,trip:true},1,'13…18 А'],[{I:18,start:7,starts:6,Isc:12,Icu:10,trip:true},1,'13…18 А']]}
,{id:'motor_fuse_select',s:'prot',w:31,n:'Подбор предохранителей gG / aM для двигателя',y:'предохранитель gG aM двигатель номинальный ток пуск короткое замыкание плавкая вставка',f:[['I','Номинальный ток двигателя',18,'А'],['kind','Тип вставки','aM','',[['aM','aM — защита КЗ двигателя (перегрузка отдельно)'],['gG','gG — общая защита кабеля/цепи']]],['start','Пусковой ток / In, множитель',7,''],['tstart','Время разгона',3,'с'],['Isc','Ожидаемый ток КЗ',10,'кА'],['breaking','Отключающая способность вставки/держателя',50,'кА']],fn(v){
  if(v.I<=0||v.start<1||v.tstart<=0||v.Isc<0||v.breaking<=0)return[['Ошибка ввода','I > 0, множитель ≥ 1, время разгона и отключающая способность > 0; Iкз ≥ 0','','bad']];
  const mult=v.kind==='aM'?1.6:1.25,base=v.I*mult,series=[2,4,6,10,16,20,25,32,35,40,50,63,80,100,125,160,200,250,315,400,500,630],rated=series.find(x=>x>=base),lower=series.filter(x=>x<base);
  const rows=[['Тип защиты',v.kind,''],['Предварительный номинал вставки',rated||'выше встроенного ряда','А',rated?'warn':'bad'],['Пусковой режим',v.start+' × In в течение '+v.tstart+' с',''],['Проверка плавления при пуске','Нужна времятоковая характеристика конкретной вставки: пусковая точка должна лежать ниже кривой преддугового/полного отключения.','','warn'],['Отключающая способность',v.breaking+' кА против '+v.Isc+' кА','',v.breaking>=v.Isc?'ok':'bad'],['Перегрузка двигателя',v.kind==='aM'?'aM не защищает двигатель от перегрузки: требуется отдельное тепловое/электронное реле.':'Проверить защиту двигателя и допустимый ток кабеля по характеристикам gG.','','warn'],['Ограничение','Номинал по множителю — только стартовая оценка, не готовый выбор. Проверить таблицы координации изготовителя, ток КЗ и держатель.','','warn']];
  const reason=rated
    ?`Принят номинал ${fm(rated,2)} А — ближайший в ряду вставок не ниже расчётного тока ${fm(base)} А (${v.kind}: ${mult===1.6?'1,6':'1,25'}·Iном = ${mult===1.6?'1,6':'1,25'}·${fm(v.I,2)} = ${fm(base)} А). Меньшие номиналы ${lower.length?lower.join(', ')+' А':''} ниже расчётного тока. Номинал предварительный: проверка плавления при пуске по кривой конкретной вставки и координация с изготовителем обязательны.`
    :`Расчётный ток ${fm(base)} А выше встроенного ряда до 630 А — выберите вставку по каталогу изготовителя.`;
  rows.push(['Расчётный ток выбора вставки',base,'А'],['Минимальный номинал по расчётному току',rated||'выше встроенного ряда','А',rated?'warn':'bad'],['Отклонённые меньшие номиналы',lower.length?lower.join(', ')+' А < '+fm(base)+' А':'нет',''],['Причина выбора номинала',reason,'',rated?'warn':'bad']);
  return rows;
},th:'gG и aM не взаимозаменяемы: aM — частичная защита от КЗ и требует отдельной защиты перегрузки. Номинал определяется по кривым, пусковому току/времени, кабелю, ожидаемому току КЗ и координации, а не только простым множителем.',t:[[{I:18,kind:'aM',start:7,tstart:3,Isc:10,breaking:50},5,'aM не защищает двигатель от перегрузки: требуется отдельное тепловое/электронное реле.'],[{I:18,kind:'gG',start:7,tstart:3,Isc:60,breaking:50},4,'50 кА против 60 кА']]}
,{id:'motor_coordination_check',s:'prot',w:32,n:'Проверка цепочки двигатель — защита — контактор — кабель',y:'координация автомат контактор тепловое реле двигатель кабель Ib In Iz Icu Icc type 1 type 2',f:[['Ib','Расчётный ток двигателя',18,'А'],['In','Номинал/уставка защиты',20,'А'],['Iz','Допустимый ток кабеля из применимой таблицы',25,'А'],['Icont','Рабочий ток контактора в нужной категории',25,'А'],['Isc','Ожидаемый ток КЗ',8,'кА'],['Icu','Отключающая способность защиты',10,'кА'],['coord','Координация подтверждена таблицей изготовителя',false,''],['type','Требуемый тип координации','2','',[['1','Тип 1'],['2','Тип 2']]]],fn(v){if(v.Ib<=0||v.In<=0||v.Iz<=0||v.Icont<=0||v.Isc<0||v.Icu<=0)return[['Ошибка ввода','Токи/номиналы > 0; Iкз ≥ 0','','bad']];const a=v.Ib<=v.In&&v.In<=v.Iz,b=v.Icont>=v.Ib,c=v.Icu>=v.Isc;return[['Условие перегрузки Ib ≤ In ≤ Iz',a?'выполнено':'НЕ выполнено','',a?'ok':'bad'],['Контактор по току в заданной категории',b?'номинал не ниже рабочего тока':'недостаточный номинал','',b?'ok':'bad'],['Отключающая способность',c?'достаточна по введённым данным':'недостаточна','',c?'ok':'bad'],['Координация типа '+v.type,v.coord?'отмечена как подтверждённая по таблице изготовителя':'НЕ подтверждена: требуется таблица испытанной комбинации','',v.coord?'warn':'bad'],['Итог','Логическая предварительная проверка не заменяет проверку времятоковых кривых, минимального тока КЗ, класса реле и таблицы координации производителя.','','warn']]},th:'Проверяются базовые условия Ib≤In≤Iz, Ie контактора ≥ рабочего тока и Icu≥Iкз. Это не доказывает селективность или координацию IEC 60947-4-1: тип 1/2 разрешено заявлять только для испытанной комбинации производителя при заданном условном токе КЗ.',t:[[{Ib:18,In:20,Iz:25,Icont:25,Isc:8,Icu:10,coord:true,type:'2'},0,'выполнено'],[{Ib:18,In:32,Iz:25,Icont:16,Isc:12,Icu:10,coord:false,type:'2'},0,'НЕ выполнено']]}
,{id:'motor_reversing_starter',s:'mot',w:33,n:'Подбор реверсивного магнитного пускателя',y:'реверсивный пускатель два контактора механическая блокировка электрическая блокировка двигатель AC-3 ток',f:[['I','Номинальный ток двигателя',12,'А'],['U','Напряжение двигателя',400,'В'],['cat','Категория применения','AC-3','',[['AC-3','AC-3'],['AC-4','AC-4 — тяжёлый реверс/торможение']]],['starts','Пусков/реверсов в час',6,'пуск/ч'],['interlock','Механическая и электрическая блокировки предусмотрены',true,''],['protection','Защита перегрузки предусмотрена',true,'']],fn(v){if(v.I<=0||v.U<=0||v.starts<0)return[['Ошибка','I и U должны быть > 0; пуски ≥ 0','','bad']];const series=[6,9,12,18,25,32,38,40,50,65,80,95,115,150,185,225,265,330],ie=series.find(x=>x>=v.I);return[['Номинал каждого контактора по току',ie||'выше 330 А','А',ie?'warn':'bad'],['Категория',v.cat,''],['Состав','2 контактора одного совместимого комплекта, механическая блокировка, электрическая блокировка, тепловая/электронная защита',''],['Блокировки',v.interlock?'заданы':'ОТСУТСТВУЮТ — запрещено считать схему безопасной','',v.interlock?'ok':'bad'],['Защита перегрузки',v.protection?'предусмотреть и согласовать':'НЕ задана','',v.protection?'warn':'bad'],['Режим реверса',v.starts+' операций/ч; подтвердить допустимую частоту и электрическую износостойкость',''],['Ограничение','Подбор комплектного реверсивного набора и расстояний/проводки выполняется по каталогу изготовителя; для AC-4 требуется отдельный номинал по таблице мощности.','','warn'],['Отклонённые меньшие номиналы контакторов',ie?series.filter(x=>x<ie).slice(-4).map(x=>fm(x,2)+' А < '+fm(v.I,2)+' А').join('; ')||'нет':'нет',''],['Причина выбора номинала контактора',ie?`Принят номинал ${fm(ie,2)} А — ближайший в ряду контакторов не ниже тока двигателя ${fm(v.I,2)} А${series.some(x=>x<ie)?`; меньшие номиналы ${series.filter(x=>x<ie).slice(-4).map(x=>fm(x,2)).join(', ')} А ниже тока двигателя`:''}. Для AC-4 и реверса проверить электрическую износостойкость и таблицу мощности изготовителя.`:'Ток двигателя выше встроенного ряда 330 А — выберите контактор по каталогу изготовителя.','',ie?'warn':'bad']]},th:'Реверсивный пускатель состоит из двух контакторов с обязательной механической и электрической блокировками и защитой двигателя. Токовая сетка ориентировочная; проверить Ie и мощность двигателя в AC-3/AC-4, допустимую частоту операций и координацию по каталогу.',t:[[{I:12,U:400,cat:'AC-3',starts:6,interlock:true,protection:true},0,12,.001],[{I:12,U:400,cat:'AC-4',starts:30,interlock:false,protection:true},3,'ОТСУТСТВУЮТ — запрещено считать схему безопасной']]}
,{id:'motor_star_delta_check',s:'mot',w:34,n:'Проверка пуска «звезда–треугольник»',y:'пуск звезда треугольник двигатель 6 выводов напряжение шильдик ток контактор таймер',f:[['Uline','Напряжение сети',400,'В'],['Udelta','Номинальное напряжение обмотки при Δ по шильдику',400,'В'],['leads','Доступны 6 выводов обмоток',true,''],['load','Пусковой момент нагрузки как доля DOL',0.35,''],['timer','Время разгона в звезде',5,'с'],['I','Номинальный линейный ток при Δ',18,'А'],['kp','Кратность пускового тока Iп/In',6.5,'']],fn(v){if(v.Uline<=0||v.Udelta<=0||v.load<0||v.load>1||v.timer<=0||v.I<=0||!Number.isFinite(v.kp)||v.kp<=0)return[['Ошибка','Напряжения, время, ток и кратность пускового тока > 0; доля момента 0…1','','bad']];const ok=v.leads&&Math.abs(v.Uline-v.Udelta)<1e-6,istar=v.I*v.kp/3,idol=v.I*v.kp,tAvail=100/3,tLoad=v.load*100,can=tLoad<=tAvail+1e-9;return[['Совместимость по напряжению','Для сети '+v.Uline+' В при работе Δ обмотка должна быть рассчитана примерно на '+v.Uline+' В; по введённым данным '+(ok?'совместимо':'требуется проверка шильдика и соединения'),' ',ok?'ok':'bad'],['Доступность выводов',v.leads?'6 выводов — условие выполнено':'нужны 6 доступных выводов','',v.leads?'ok':'bad'],['Ток линии при пуске в Y (оценка)',istar,'А'],['Ток прямого пуска DOL (оценка)',idol,'А'],['Пусковой момент в звезде (идеальная оценка)',tAvail,'% от DOL','ok'],['Требуемый момент нагрузки',tLoad,'% от DOL',can?'ok':'bad'],['Условие разгона в звезде',can?'нагрузка не превышает 1/3 пускового момента DOL':'нагрузка превышает 1/3 пускового момента DOL — разгон в звезде невозможен','',can?'ok':'bad'],['Время разгона',v.timer,'с'],['Условия применения','Нагрузка должна разгоняться при нагрузке не более 1/3 пускового момента DOL и токе около 1/3 линейного пускового тока; сверить момент нагрузки, кратность Iп/In и переход Y→Δ.','','warn'],['Ограничение','Не выбирать только по мощности: подтвердить маркировку Δ/Y, 6 выводов, время разгона, переходные токи, настройки реле и контакторы по схеме производителя.','','warn']]},th:'При пуске Y напряжение каждой обмотки в √3 раза меньше, чем в Δ; линейный пусковой ток и момент приблизительно составляют треть прямого пуска. Ток в звезде оценивается как Iн·(Iп/Iн)/3, а не Iн/3. Разгон возможен, только если момент нагрузки не превышает 1/3 пускового момента DOL. Применимо при соответствующем шильдике двигателя и доступных 6 выводах; для тяжёлого пуска момента может не хватить.',t:[[{Uline:400,Udelta:400,leads:true,load:.35,timer:5,I:18},1,'6 выводов — условие выполнено'],[{Uline:400,Udelta:230,leads:true,load:.8,timer:5,I:18},0,'Для сети 400 В при работе Δ обмотка должна быть рассчитана примерно на 400 В; по введённым данным требуется проверка шильдика и соединения']]}
,{id:'ssr_select',s:'asu',w:35,n:'Подбор твердотельного реле SSR',y:'SSR твердотельное реле AC DC zero cross нагрузка ток охлаждение радиатор утечка',f:[['load','Тип нагрузки','ac-res','',[['ac-res','AC — резистивная'],['ac-ind','AC — индуктивная'],['dc-res','DC — резистивная'],['dc-ind','DC — индуктивная']]],['U','Рабочее напряжение нагрузки',230,'В'],['I','Рабочий ток нагрузки',8,'А'],['inrush','Кратность пускового тока (множитель)',2,''],['amb','Температура окружающей среды',40,'°C'],['derate','Допустимая доля паспортного тока после дерейтинга',0.6,''],['leak','Допустимый ток утечки нагрузки',2,'мА']],fn(v){
  if(v.U<=0||v.I<=0||v.inrush<1||v.derate<=0||v.derate>1||v.leak<0)return[['Ошибка','U/I > 0; пусковая кратность ≥ 1; коэффициент доступного тока 0…1; утечка ≥ 0','','bad']];
  const req=v.I*v.inrush/ v.derate,series=[5,10,15,20,25,30,40,50,60,75,80,100,120],rated=series.find(x=>x>=req),lower=series.filter(x=>x<req);
  const rows=[['Требуемый паспортный ток после учёта дерейтинга',req,'А'],['Предварительный номинал SSR',rated||'выше 120 А — каталог','А',rated?'warn':'bad'],['Пусковая оценка',v.I*v.inrush,'А'],['Тепловой режим','Потери и радиатор рассчитывать по падению напряжения/тепловому сопротивлению из паспорта; коэффициент '+fm(v.derate,2)+' — введённая оценка.','','warn'],['Ток утечки',v.leak,'мА','warn'],['Проверить по типу нагрузки',v.load==='ac-ind'?'индуктивная AC: dv/dt, cosφ, снаббер и коммутационная способность':v.load==='dc-ind'?'индуктивная DC: полярность, выброс напряжения и защита':'совместимость входа управления и типа выхода',''],['Ограничение','Ряд тока — предварительный; проверить напряжение, ток короткого замыкания, предохранитель полупроводников, охлаждение, ток утечки и выход из строя SSR (часто КЗ).','','warn']];
  const reason=rated
    ?`Расчётный ток: Iнагр·inrush/derate = ${fm(v.I,2)}·${fm(v.inrush,2)}/${fm(v.derate,2)} = ${fm(req,2)} А. Принят номинал ${fm(rated,2)} А — ближайший в ряду SSR не ниже расчётного тока${lower.length?`; меньшие номиналы ${lower.join(', ')} А ниже расчётного тока`:''}. Выбор предварительный: проверить импульсный ток, охлаждение/радиатор, ток утечки, dv/dt и защиту от КЗ по документации модели.`
    :`Расчётный ток ${fm(req,2)} А выше встроенного ряда до 120 А — выберите SSR по каталогу изготовителя.`;
  rows.push(['Минимальный номинал SSR по расчётному току',rated||'выше 120 А','А',rated?'warn':'bad'],['Отклонённые меньшие номиналы SSR',lower.length?lower.join(', ')+' А < '+fm(req,2)+' А':'нет',''],['Причина выбора номинала SSR',reason,'',rated?'warn':'bad']);
  return rows;
},
 th:'Требуемый номинальный ток ориентировочно Iр≥Iнагрузки·кратность пуска/допустимая доля после дерейтинга. Для SSR обязательно проверить охлаждение, импульсный ток, ток утечки, dv/dt, тип AC/DC и защиту от КЗ по документации модели.',t:[[{load:'ac-res',U:230,I:8,inrush:2,amb:40,derate:.6,leak:2},0,26.6667,.01],[{load:'dc-ind',U:24,I:2,inrush:5,amb:50,derate:.5,leak:1},0,20,.01]]}
,{id:'coil_suppressor_select',s:'asu',w:36,n:'Подбор защиты от выбросов катушки реле/контактора',y:'диод TVS RC цепь варистор катушка реле контактор DC AC подавление выброса',f:[['kind','Тип катушки','dc','',[['dc','DC'],['ac','AC']]],['U','Номинальное напряжение катушки',24,'В'],['I','Ток удержания катушки',0.1,'А'],['P','Мощность катушки (если известна)',2.4,'Вт'],['L','Индуктивность катушки по паспорту/измерению',0,'Гн'],['release','Критично быстрое отпускание',false,'']],fn(v){if(v.U<=0||v.I<0||v.P<0||!Number.isFinite(v.L)||v.L<=0)return[['Ошибка','U > 0; I, P ≥ 0; L > 0 (введите значение из паспорта/измерения)','','bad']];const R=v.I>0?v.U/v.I:NaN,E=.5*v.L*v.I*v.I;return[['Тип катушки',v.kind.toUpperCase(),''],['Индуктивность катушки',v.L,'Гн'],['Запасённая магнитная энергия ½LI²',E,'Дж'],['Предварительная рекомендация',v.kind==='dc'?(v.release?'TVS/диод с подходящим ограничением; простой диод замедляет отпускание':'диод обратной полярности либо TVS по паспорту катушки'):'RC-цепь или варистор, рассчитанные на AC и импульсную энергию',''],['Оценка сопротивления катушки U/I',Number.isFinite(R)?R:'не рассчитана','Ом'],['Ограничение','Не подключать подавитель без проверки полярности, напряжения ограничения, энергии, категории изоляции и совместимости с выходом ПЛК.','','warn'],['Причина выбора подавителя',`Катушка ${v.kind.toUpperCase()}, U=${fm(v.U,2)} В, I=${fm(v.I,3)} А, L=${fm(v.L,3)} Гн; запасённая энергия ½LI² = ${fm(E,4)} Дж. ${v.kind==='dc'?(v.release?'Критично быстрое отпускание: простой диод замедляет отпускание — предпочтителен TVS с ограничением по паспорту.':'Для DC рекомендуется обратный диод или TVS; диод снижает выброс, но увеличивает время отпускания.'):'Для AC рекомендуются RC-цепь или варистор, рассчитанные на AC и импульсную энергию.'} Меньшие/неподходящие по напряжению ограничения или энергии компоненты отклоняются; точный номинал не выбирается без паспорта катушки и выхода ПЛК.`,'','warn']]},th:'Для DC часто применяют обратный диод или TVS; диод снижает выброс, но увеличивает время отпускания. Для AC используют рассчитанные RC-снабберы/варисторы. Расчёт энергии требует фактической индуктивности L и тока. Точный выбор требует также допустимого напряжения выброса, времени отпускания, импульсной энергии/мощности и совместимости выхода; калькулятор не выдаёт неподтверждённый номинал компонента.',t:[[{kind:'dc',U:24,I:.1,P:2.4,L:.1,release:false},0,'DC'],[{kind:'ac',U:230,I:.02,P:4.6,L:.1,release:true},0,'AC']]}
,{id:'asu_redundant_psu',s:'asu',w:37,n:'Проверка резервирования 24 В DC и ORing',y:'резервирование блок питания 24V redundant ORing N+1 ток мощность резерв',f:[['U','Напряжение DC-шины',24,'В'],['Iload','Максимальный ток нагрузки',6,'А'],['Ipsu','Номинальный ток одного БП',5,'А'],['n','Число блоков питания',2,'шт'],['mode','Схема','N+1','',[['N+1','N+1 — один резервный'],['parallel','Параллельная работа без гарантии резервирования']]],['derate','Доля доступного тока после дерейтинга',0.8,'']],fn(v){if(v.U<=0||v.Iload<0||v.Ipsu<=0||!Number.isInteger(v.n)||v.n<1||v.derate<=0||v.derate>1)return[['Ошибка','U и ток БП > 0; нагрузка ≥ 0; число БП ≥ 1; коэффициент 0…1','','bad']];const avail=v.Ipsu*v.derate*(v.mode==='N+1'?v.n-1:v.n),total=v.Ipsu*v.derate*v.n;return[['Суммарный доступный ток',total,'А'],['Ток при сохранении N+1',avail,'А'],['Нагрузка в нормальном режиме',v.Iload,'А'],['Проверка резерва',v.mode==='N+1'?(v.n>=2&&avail>=v.Iload?'нагрузка покрывается при отказе одного БП':'резерв недостаточен'):(avail>=v.Iload?'нагрузка покрывается только при работающих БП':'мощности недостаточно'),' ',(v.mode==='N+1'&&v.n>=2&&avail>=v.Iload)?'ok':'warn'],['Обязательные проверки','Совместимость БП для параллельной работы, модуль ORing/развязки, распределение тока, сигнализация отказа, селективная защита ветвей и батарейный резерв — отдельно.','','warn'],['Отклонённые меньшие значения',`Нагрузка ${fm(v.Iload,2)} А требует доступного тока ≥ ${fm(v.Iload,2)} А; при ${v.mode==='N+1'?'N+1':'параллельной работе'} доступно ${fm(avail,2)} А (${v.n} БП × ${fm(v.Ipsu,2)} А × ${fm(v.derate,2)})`,''],['Причина выбора/проверки резервирования',`Доступный ток одного БП ${fm(v.Ipsu,2)}·${fm(v.derate,2)}=${fm(v.Ipsu*v.derate,2)} А; всего ${v.n} БП — ${fm(total,2)} А; при отказе одного (N+1) остаётся ${fm(avail,2)} А. ${v.mode==='N+1'?(v.n>=2&&avail>=v.Iload?`Нагрузка ${fm(v.Iload,2)} А покрывается при отказе одного БП.`:`Для нагрузки ${fm(v.Iload,2)} А резерв недостаточен: требуется ${Math.ceil(v.Iload/(v.Ipsu*v.derate))+1} БП (сейчас ${v.n}).`):(avail>=v.Iload?`Нагрузка ${fm(v.Iload,2)} А покрывается при всех работающих БП, но без гарантии N+1.`:`Мощности недостаточно: требуется ${Math.ceil(v.Iload/(v.Ipsu*v.derate))} БП.`)}`,'',(v.mode==='N+1'&&v.n>=2&&avail>=v.Iload)?'ok':'warn']]},th:'Доступный ток с учётом дерейтинга = Iном·k. Для N+1 после отказа одного блока остаётся (n−1)·Iном·k. Параллельное подключение разрешено только для блоков, допускающих параллельную работу; ORing и сигнализация отказа проверяются отдельно.',t:[[{U:24,Iload:6,Ipsu:5,n:2,mode:'N+1',derate:.8},0,8,.001],[{U:24,Iload:9,Ipsu:5,n:2,mode:'N+1',derate:.8},3,'резерв недостаточен']]}
,{id:'asu_dc_ups_select',s:'asu',w:38,n:'Расчёт DC-UPS / аккумулятора для 24 В АСУ ТП',y:'DC UPS аккумулятор 24V автономность Ah нагрузка КПД резерв питания',f:[['U','Напряжение шины',24,'В'],['I','Средний ток нагрузки',3,'А'],['time','Требуемая автономность',2,'ч'],['eta','КПД преобразования',0.85,''],['DoD','Используемая доля ёмкости',0.8,''],['age','Коэффициент старения/запаса',1.25,'']],fn(v){if(v.U<=0||v.I<0||v.time<=0||v.eta<=0||v.eta>1||v.DoD<=0||v.DoD>1||v.age<1)return[['Ошибка','U и время > 0; ток ≥ 0; КПД и DoD в (0;1]; коэффициент старения ≥ 1','','bad']];const Wh=v.U*v.I*v.time/v.eta/v.DoD*v.age,Ah=Wh/v.U;return[['Мощность нагрузки',v.U*v.I,'Вт'],['Энергия нагрузки',v.U*v.I*v.time,'Вт·ч'],['Расчётная энергия аккумулятора с КПД, DoD и старением',Wh,'Вт·ч'],['Требуемая ёмкость при заданном напряжении',Ah,'А·ч'],['Ограничение','Проверить диапазон DC-UPS, напряжение батарейной сборки, ток заряда, холод, разрядную характеристику и отключение при низком напряжении. Расчёт по среднему току предварительный.','','warn'],['Причина выбора аккумулятора',`Требуемая энергия E = U·I·t/(η·DoD)·kстарения = ${fm(v.U,2)}·${fm(v.I,2)}·${fm(v.time,2)}/(${fm(v.eta,2)}·${fm(v.DoD,2)})·${fm(v.age,2)} = ${fm(Wh,1)} Вт·ч → ёмкость ${fm(Ah,2)} А·ч при ${fm(v.U,2)} В. При выборе батареи берите ближайшую стандартную ёмкость не ниже ${fm(Ah,2)} А·ч; меньшие не обеспечат автономность с учётом КПД, DoD и старения.`,'','ok']]},th:'Ah≈U·I·t/(U·η·DoD)·kстарения; формула упрощена для постоянного тока и средней нагрузки. Ёмкость зависит от температуры, скорости разряда, химии аккумулятора, порога отключения и допустимого времени автономии.',t:[[{U:24,I:3,time:2,eta:.85,DoD:.8,age:1.25},3,11.0294118,.001]]}
,{id:'asu_branch_protection',s:'asu',w:39,n:'Подбор электронной защиты ветви 24 В DC',y:'электронный автомат защиты ветви 24V DC ток нагрузки селективность limit',f:[['I','Рабочий ток ветви',2.2,'А'],['peak','Кратность кратковременного пика (множитель)',2,''],['wire','Допустимый ток провода по проверенным данным',4,'А'],['channel','Номинал канала защиты',3,'А'],['Isc','Доступный ток КЗ БП',20,'А']],fn(v){if(v.I<0||v.peak<1||v.wire<=0||v.channel<=0||v.Isc<0)return[['Ошибка','Ток нагрузки ≥ 0; пиковый множитель ≥ 1; ток провода и канала > 0; Iкз ≥ 0','','bad']];const a=v.I<=v.channel,b=v.channel<=v.wire,c=v.I*v.peak<=v.channel*1.5;return[['Условие рабочего тока',a?'нагрузка ниже номинала канала':'канал перегружен','',a?'ok':'bad'],['Условие защиты провода',b?'номинал канала не превышает допустимый ток провода':'номинал канала выше допустимого тока провода','',b?'ok':'bad'],['Пиковая нагрузка',v.I*v.peak,'А',c?'ok':'warn'],['Ток КЗ источника',v.Isc,'А'],['Селективность и отключение','Нужны кривая электронного канала, ограничение тока БП, сопротивление проводки и характеристики нижестоящей нагрузки.','','warn'],['Минимальный номинал канала по нагрузке и пику',`Не менее max(Iнагр=${fm(v.I,2)} А; I·peak/1,5=${fm(v.I*v.peak/1.5,2)} А) = ${fm(Math.max(v.I,v.I*v.peak/1.5),2)} А; по кабелю канал ≤ ${fm(v.wire,2)} А`,''],['Причина выбора/проверки канала',`Канал ${fm(v.channel,2)} А: ${a?'нагрузка '+fm(v.I,2)+' А ≤ '+fm(v.channel,2)+' А — выполняется':'нагрузка '+fm(v.I,2)+' А > '+fm(v.channel,2)+' А — не выполняется'}; ${b?'канал ≤ допустимого тока провода '+fm(v.wire,2)+' А — выполняется':'канал '+fm(v.channel,2)+' А > тока провода '+fm(v.wire,2)+' А — не выполняется'}; пик ${fm(v.I*v.peak,2)} А ${c?'≤ 1,5·'+fm(v.channel,2)+' = '+fm(v.channel*1.5,2)+' А — допустим':' > 1,5·'+fm(v.channel,2)+' = '+fm(v.channel*1.5,2)+' А — превышает'}. Меньшие каналы не проходят по нагрузке; учитывать кривую канала и ограничение тока БП.`,'',(!a||!b)?'bad':c?'ok':'warn']]},th:'Базовая проверка Iнаг≤Iканала≤Iдоп.провода. Пусковой ток должен проходить без ложного отключения, а ток повреждения — гарантированно отключаться. У электронных защит важны времятоковая характеристика, ограничение тока БП и селективность соседних ветвей.',t:[[{I:2.2,peak:2,wire:4,channel:3,Isc:20},0,'нагрузка ниже номинала канала'],[{I:3.5,peak:2,wire:3,channel:4,Isc:20},0,'нагрузка ниже номинала канала']]}
,{id:'plc_sensor_compat',s:'kip',w:40,n:'Совместимость датчика с аналоговым входом ПЛК',y:'датчик Pt100 Pt1000 термопара 4-20 мА 0-10В аналоговый вход PLC RTD тип диапазон',f:[['sensor','Тип датчика','4-20mA','',[['4-20mA','4–20 мА'],['0-10V','0–10 В'],['Pt100','Pt100'],['Pt1000','Pt1000'],['TC-K','Термопара тип K'],['TC-J','Термопара тип J']]],['input','Тип входа ПЛК','4-20mA','',[['4-20mA','4–20 мА'],['0-10V','0–10 В'],['RTD100','RTD 100 Ом'],['RTD1000','RTD 1000 Ом'],['TC-K','Термопара K'],['TC-J','Термопара J']]],['wires','Подключение RTD',3,'',[ [2,'2-проводное'],[3,'3-проводное'],[4,'4-проводное']]],['comp','Встроенная компенсация холодного спая для TC',false,'']],fn(v){const map={'4-20mA':'4-20mA','0-10V':'0-10V','Pt100':'RTD100','Pt1000':'RTD1000','TC-K':'TC-K','TC-J':'TC-J'},ok=map[v.sensor]===v.input,rows=[['Совпадение типа',ok?'тип датчика совпадает с типом входа':'тип не совпадает — нужен подходящий модуль/преобразователь','',ok?'ok':'bad']];if(v.sensor==='Pt100'||v.sensor==='Pt1000')rows.push(['Проводная схема RTD',v.wires+'-проводная; проверить, поддерживает ли её модуль и настроен ли правильный номинал','',v.wires===2?'warn':'ok']);if(v.sensor.startsWith('TC-'))rows.push(['Холодный спай',v.comp?'компенсация отмечена':'проверьте встроенную/внешнюю компенсацию холодного спая','',v.comp?'ok':'warn']);rows.push(['Дополнительно','Проверить диапазон, точность, ток возбуждения RTD, обрыв/КЗ диагностику, изоляцию и тип клемм по руководству ПЛК.','','warn']);return rows},th:'Проверяется базовое соответствие интерфейса, а не полный диапазон или точность измерительного канала. RTD требует подходящего источника измерения/схемы проводов; термопара — правильного типа и компенсации холодного спая. Сверить конфигурацию модуля и руководство изготовителя.',t:[[{sensor:'Pt100',input:'RTD100',wires:3,comp:false},0,'тип датчика совпадает с типом входа'],[{sensor:'TC-K',input:'4-20mA',wires:3,comp:false},0,'тип не совпадает — нужен подходящий модуль/преобразователь']]}
,{id:'signal_isolator_select',s:'kip',w:42,n:'Проверка сигнального изолятора / преобразователя',y:'гальванический изолятор преобразователь сигнал 4-20mA 0-10V вход выход питание точность',f:[['input','Входной сигнал','4-20mA','',[['4-20mA','4–20 мА'],['0-10V','0–10 В'],['RTD','RTD'],['TC','Термопара']]],['output','Выходной сигнал','4-20mA','',[['4-20mA','4–20 мА'],['0-10V','0–10 В'],['relay','Релейный контакт']]],['iso','Требуемая гальваническая изоляция',true,''],['accuracy','Допустимая суммарная погрешность',0.5,'%'],['deviceAccuracy','Погрешность устройства по паспорту',0.2,'%'],['supply','Питание доступно',true,'']],fn(v){if(v.accuracy<=0||v.deviceAccuracy<0)return[['Ошибка','Допуск должен быть > 0, погрешность устройства ≥ 0','','bad']];const ok=v.deviceAccuracy<=v.accuracy;return[['Вход → выход',v.input+' → '+v.output,''],['Проверка погрешности',fm(v.deviceAccuracy,3)+' % против допустимых '+fm(v.accuracy,3)+' %','',ok?'ok':'bad'],['Гальваническая изоляция',v.iso?'требуется — подтвердить номинальное испытательное напряжение и рабочие категории':'не требуется по заданным данным','',v.iso?'warn':'ok'],['Питание',v.supply?'источник доступен':'питание устройства не подтверждено','',v.supply?'ok':'bad'],['Ограничение','Проверить диапазон/линеаризацию, нагрузку выхода, питание, common-mode, изоляцию, EMC и совместимость с конкретным модулем.','','warn'],['Отклонённые варианты',`Не подходят устройства с погрешностью > ${fm(v.accuracy,3)} % или без подтверждённого питания/изоляции.`,''],['Причина выбора/проверки изолятора',`Вход ${v.input} → выход ${v.output}: погрешность устройства ${fm(v.deviceAccuracy,3)} % ${ok?'≤':' > '} допустимой ${fm(v.accuracy,3)} %; изоляция ${v.iso?'требуется — подтвердить испытательное напряжение и категории':'не требуется'}; питание ${v.supply?'доступно':'не подтверждено'}. Подходят только устройства с погрешностью не выше ${fm(v.accuracy,3)} % и требуемыми входом/выходом; окончательно проверить паспорт модуля.`,'',(ok&&v.supply)?(v.iso?'warn':'ok'):'bad']]},th:'Сравнивается заявленная погрешность устройства с бюджетом погрешности и проверяется наличие питания/требования изоляции. Это не заменяет проверку диапазонов, нагрузки, уровня изоляции, условий среды и схемы подключения по паспорту.',t:[[{input:'4-20mA',output:'4-20mA',iso:true,accuracy:.5,deviceAccuracy:.2,supply:true},1,'0,2 % против допустимых 0,5 %'],[{input:'RTD',output:'4-20mA',iso:true,accuracy:.1,deviceAccuracy:.3,supply:false},1,'0,3 % против допустимых 0,1 %']]}
,{id:'intrinsic_safety_loop_check',adv:["Co","Ci","Lo","Li","Lc","Ckm","Lkm"],s:'kip',w:43,n:'Проверка параметров искробезопасной цепи (Ex i)',y:'искробезопасность барьер Ex i Uo Io Po Co Lo Ui Ii Pi Ci Li сертификат',m:METHODS.intrinsic_safety_loop_check,f:[['Uo','Uo барьера',28,'В'],['Io','Io барьера',93,'мА'],['Po','Po барьера',0.65,'Вт'],['Ui','Ui прибора',30,'В'],['Ii','Ii прибора',100,'мА'],['Pi','Pi прибора',0.75,'Вт'],['Co','Co барьера',0.08,'мкФ'],['Ci','Ci прибора + кабеля',0.03,'мкФ'],['Lo','Lo барьера',4,'мГн'],['Li','Li прибора',1,'мГн'],['Lc','Длина кабеля',100,'м'],['Ckm','Погонная ёмкость кабеля',0.1,'мкФ/км'],['Lkm','Погонная индуктивность кабеля',1,'мГн/км']],fn(v){const Lc=Number(v.Lc??0),Ckm=Number(v.Ckm??0),Lkm=Number(v.Lkm??0),Ccable=Ckm*Lc/1000,Lcable=Lkm*Lc/1000,Cit=Number(v.Ci)+Ccable,Lit=Number(v.Li)+Lcable;if([v.Uo,v.Io,v.Po,v.Ui,v.Ii,v.Pi].some(x=>x<=0)||[v.Co,v.Ci,v.Lo,v.Li,Lc,Ckm,Lkm].some(x=>!Number.isFinite(x)||x<0))return[['Ошибка','Uo, Io, Po, Ui, Ii, Pi > 0; ёмкости, индуктивности, длина и погонные параметры кабеля ≥ 0','','bad']];const a=v.Uo<=v.Ui,b=v.Io<=v.Ii,c=v.Po<=v.Pi,d=Cit<=v.Co,e=Lit<=v.Lo,allOk=a&&b&&c&&d&&e;return[['Uo ≤ Ui',a?'выполнено':'НЕ выполнено','',a?'ok':'bad'],['Io ≤ Ii',b?'выполнено':'НЕ выполнено','',b?'ok':'bad'],['Po ≤ Pi',c?'выполнено':'НЕ выполнено','',c?'ok':'bad'],['Ci кабеля (Cуд × L)',Ccable,'мкФ'],['Ci всего (прибор + кабель)',Cit,'мкФ'],['Ci кабеля+прибора ≤ Co',d?'выполнено':'НЕ выполнено','',d?'ok':'bad'],['Li кабеля (Lуд × L)',Lcable,'мГн'],['Li всего (прибор + кабель)',Lit,'мГн'],['Li кабеля+прибора ≤ Lo',e?'выполнено':'НЕ выполнено','',e?'ok':'bad'],['Статус',allOk?'предварительные проверки entity parameters пройдены. Обязательны сертификаты, группа газа/пыли, EPL, температурный класс, схема и требования IEC 60079-11/14.':'энергетические параметры источника или суммарные C/L цепи превышают допустимые значения.','',allOk?'warn':'bad'],...CM.methodRows(METHODS.intrinsic_safety_loop_check),...CM.conclusion(allOk?'preliminary':'fail',allOk?'предварительная проверка энергетических параметров: сертификация, группа газа и EPL не проверяются':'энергетические параметры источника превышают допустимые значения цепи')]},th:'Проверяются базовые entity parameters Uo≤Ui, Io≤Ii, Po≤Pi, Ci+Ci,каб≤Co, Li+Li,каб≤Lo. Вклады кабеля считаются как Cуд·L и Lуд·L. Эти неравенства сами по себе НЕ подтверждают искробезопасность. Нужны сертификаты барьера и прибора, допустимые комбинации C/L, группа, EPL, температурный класс, заземление и расчёт кабеля по применимому стандарту.',t:[[{Uo:28,Io:93,Po:.65,Ui:30,Ii:100,Pi:.75,Co:.08,Ci:.03,Lo:4,Li:1},0,'выполнено'],[{Uo:30,Io:120,Po:1,Ui:24,Ii:100,Pi:.75,Co:.08,Ci:.1,Lo:4,Li:5},0,'НЕ выполнено']]}
,{id:'spd_select',adv:["UT","Utov","Imax","Ik","Isccr","Ifi","wire","dist","backup"],s:'prot',w:44,n:'Подбор УЗИП: проверка параметров сети и защиты',y:'УЗИП SPD тип 1 тип 2 тип 3 Uc Up In Imax Iimp Isccr Ifi TN-S TN-C TT IT CT1 CT2 LPZ молниезащита 61643-12 62305-4',f:[['system','Система заземления','TN-S','',[['TN-S','TN-S'],['TN-C','TN-C'],['TT','TT'],['IT','IT']]],['phases','Число фаз','1P','',[['1P','1P — однофазная (U — фазное)'],['3P','3P — трёхфазная (U — линейное)']]],['U','Номинальное напряжение сети',230,'В'],['mode','Вид подключения УЗИП','L-N','',[['L-N','L-N (фаза — нейтраль)'],['L-PE','L-PE (фаза — защитный проводник)'],['L-PEN','L-PEN (фаза — PEN)'],['N-PE','N-PE (нейтраль — защитный проводник)'],['L-L','L-L (фаза — фаза)']]],['ct','Тип присоединения по ГОСТ IEC 61643-12','CT1','',[['CT1','CT1 — соединение 1 (раздельные N и PE)'],['CT2','CT2 — соединение 2 (N-PE, 3+1)']]],['position','Место установки УЗИП','incoming','',[['incoming','Ввод в электроустановку'],['distribution','Распределительный щит'],['load','Возле нагрузки']]],['exposure','Воздействие молнии','indirect','',[['switching','Только коммутационные перенапряжения'],['indirect','Атмосферные перенапряжения без прямых ударов'],['direct','Прямые удары молнии / СМЗ']]],['Uc','Максимальное длительное рабочее напряжение Uc',275,'В'],['UT','Испытательное напряжение временного перенапряжения UT (0 — не задано)',0,'В'],['Utov','Ожидаемое временное перенапряжение U_TOV (0 — не задано)',0,'В'],['Up','Уровень защиты Up',1.5,'кВ'],['Uw','Импульсная стойкость защищаемого оборудования',2.5,'кВ'],['type','Тип УЗИП','2','',[['1','Тип 1 — молниевый ток Iimp'],['2','Тип 2 — распределительный щит'],['3','Тип 3 — близко к нагрузке']]],['In','Номинальный разрядный ток In (8/20)',20,'кА'],['Iimp','Импульсный разрядный ток Iimp (10/350)',12.5,'кА'],['Imax','Максимальный разрядный ток Imax (8/20, 0 — не задано)',0,'кА'],['Ik','Ожидаемый ток КЗ в точке установки',6,'кА'],['Isccr','Номинальный ток КЗ УЗИП Isccr',25,'кА'],['Ifi','Номинальный ток отключения сопровождающего тока Ifi (0 — не задано)',0,'А'],['wire','Длина соединительных проводников УЗИП',0.5,'м'],['dist','Расстояние от УЗИП до оборудования',5,'м'],['backup','Резервная защита согласована по паспорту',false,'']],fn:spdSelect,th:'Выбор по ГОСТ IEC 61643-12-2022: Uc не ниже минимального рекомендуемого по таблице 4 для выбранной системы и вида подключения; UT ≥ U_TOV; In/Iimp — по 7.5.2.3 (ввод и СТ2 N-PE); Isccr и Ifi — по 7.5.2.4. Эффективный уровень Up/F=Up+0,1·I·L с запасом 20 % при L≤0,5 м и удвоением при расстоянии ≥10 м (ГОСТ IEC 61643-12-2022, 7.4.4–7.4.5; ГОСТ Р МЭК 62305-4-2016, приложение C). Расчёт риска молнии и координация каскадных УЗИП не выполняются.',t:[[{system:'TN-S',phases:'1P',U:230,mode:'L-N',ct:'CT1',position:'incoming',exposure:'indirect',Uc:275,Up:1.5,Uw:2.5,type:'2',In:20,Iimp:12.5,Ik:6,Isccr:25,wire:0.5,dist:5,backup:true},3,'Up/F ниже допустимого предела — условие по Uw выполняется'],[{system:'TT',phases:'1P',U:230,mode:'L-N',ct:'CT1',position:'incoming',exposure:'indirect',Uc:230,Up:3,Uw:2.5,type:'2',In:20,Iimp:12.5,Ik:6,Isccr:25,wire:0.5,dist:5,backup:false},3,'Up/F превышает допустимый предел по Uw']]}
,{id:'terminal_distribution_check',s:'asu',w:45,n:'Подбор клеммников и распределения 24 В DC',m:METHODS.terminal_distribution_check,y:'клеммник DIN рейка ток сечение проводник количество цепей перемычка распределение 24V',f:[['I','Ток цепи',4,'А'],['Iz','Допустимый ток провода',6,'А'],['It','Номинальный ток клеммы по паспорту',10,'А'],['S','Сечение провода',1.5,'мм²'],['Smin','Минимальное сечение клеммы',0.2,'мм²'],['Smax','Максимальное сечение клеммы',4,'мм²'],['n','Количество отходящих ветвей',8,'шт'],['poles','Число потенциалов/групп',2,'шт']],fn(v){if(v.I<0||v.Iz<=0||v.It<=0||v.S<=0||v.Smin<0||v.Smax<=v.Smin||!Number.isInteger(v.n)||v.n<1||!Number.isInteger(v.poles)||v.poles<1)return[['Ошибка','Токи/сечения должны быть положительными; ветви и группы — целые ≥ 1','','bad']];const a=v.I<=v.Iz,b=v.I<=v.It,c=v.S>=v.Smin&&v.S<=v.Smax;return[['Проверка тока провода',a?'в пределах введённого допустимого тока':'превышает допустимый ток','',a?'ok':'bad'],['Проверка тока клеммы',b?'не превышает паспортный ток':'превышает паспортный ток','',b?'ok':'bad'],['Диапазон сечения',c?'сечение входит в диапазон клеммы':'сечение вне диапазона клеммы','',c?'ok':'bad'],['Ветви и потенциалы',v.n+' отходящих ветвей; '+v.poles+' группы/потенциала',''],['Ограничение','Проверить перемычки, допустимый ток перемычек, дерейтинг при соседних клеммах, торцевые заглушки, маркировку, PE/N и сертифицированные аксессуары.','','warn'],['Минимальные требования к клеммнику',`Ток цепи ${fm(v.I,2)} А должен быть ≤ тока провода ${fm(v.Iz,2)} А и ≤ номинала клеммы ${fm(v.It,2)} А; сечение ${fm(v.S,2)} мм² должно входить в диапазон ${fm(v.Smin,2)}…${fm(v.Smax,2)} мм²; ветвей ${v.n}, групп ${v.poles}.`,''],['Причина выбора/проверки клеммника',`${a?'Ток провода: '+fm(v.I,2)+' А ≤ '+fm(v.Iz,2)+' А — выполняется.':'Ток провода: '+fm(v.I,2)+' А > '+fm(v.Iz,2)+' А — не выполняется.'} ${b?'Ток клеммы: '+fm(v.I,2)+' А ≤ '+fm(v.It,2)+' А — выполняется.':'Ток клеммы: '+fm(v.I,2)+' А > '+fm(v.It,2)+' А — не выполняется.'} ${c?'Сечение '+fm(v.S,2)+' мм² входит в диапазон '+fm(v.Smin,2)+'…'+fm(v.Smax,2)+' мм².':'Сечение '+fm(v.S,2)+' мм² вне диапазона '+fm(v.Smin,2)+'…'+fm(v.Smax,2)+' мм² — не выполняется.'} Не подходят клеммы с It < ${fm(v.I,2)} А, Iz < ${fm(v.I,2)} А или диапазоном, не включающим ${fm(v.S,2)} мм².`,'',a&&b&&c?'ok':'bad'],...CM.methodRows(METHODS.terminal_distribution_check),...CM.conclusion(a&&b&&c?'preliminary':'fail',a&&b&&c?'введённые значения согласованы с паспортными; распределение по ветвям и ток перемычки не рассчитываются':'одна из проверок введённых значений не выполнена')]},th:'Сравниваются введённые токи провода/клеммы и диапазон сечения. Распределение нескольких ветвей требует проверки тока общей перемычки, токов по каждой ветви, температуры, аксессуаров и условий производителя.',t:[[{I:4,Iz:6,It:10,S:1.5,Smin:.2,Smax:4,n:8,poles:2},0,'в пределах введённого допустимого тока'],[{I:8,Iz:6,It:10,S:6,Smin:.2,Smax:4,n:8,poles:2},0,'превышает допустимый ток']]}
,{id:'instrument_cable_check',s:'cab',w:46,n:'Проверка кабеля датчика / энкодера',y:'кабель датчика энкодер экран сопротивление длина падение напряжения импульсы RS485 4-20mA',f:[['kind','Тип сигнала','4-20mA','',[['4-20mA','4–20 мА'],['encoder','Инкрементальный энкодер'],['RS485','RS-485/Modbus'],['TC','Термопара'],['RTD','RTD сопротивление']]],['L','Длина кабеля',100,'м'],['S','Сечение жилы',0.5,'мм²'],['rho','Удельное сопротивление',0.0175,'Ом·мм²/м'],['I','Ток по петле/питанию',0.02,'А'],['U','Напряжение источника',24,'В'],['dropMax','Допустимое падение',5,'%'],['shield','Экран/дренаж предусмотрен',true,'']],fn(v){if(v.L<0||v.S<=0||v.rho<=0||v.I<0||v.U<=0||v.dropMax<=0)return[['Ошибка','Длина и ток ≥ 0; сечение, ρ, U и предел падения > 0','','bad']];const R=2*v.rho*v.L/v.S,drop=v.I*R,pct=drop/v.U*100;return[['Сопротивление пары жил',R,'Ом'],['Падение напряжения при заданном токе',drop,'В'],['Падение относительно питания',pct,'%',pct<=v.dropMax?'ok':'bad'],['Экранирование',v.shield?'экран задан; проверить заземление по проекту':'экран не задан','',v.shield?'warn':'warn'],['Критичные проверки',v.kind==='encoder'?'импеданс, частота фронтов, дифференциальная передача, длина и требования производителя':v.kind==='RS485'?'волновое сопротивление, топология, терминаторы и смещение шины':v.kind==='TC'?'удлинительный/компенсационный кабель правильного типа, полярность и холодный спай':v.kind==='RTD'?'схема 2/3/4 провода и сопротивление проводов':'сопротивление петли и бюджет напряжения',''],['Ограничение','Падение напряжения не подтверждает целостность сигнала/ЭМС. Для энкодера и RS-485 следовать спецификации интерфейса и производителя.','','warn']]},th:'Rпетли=2ρL/S; ΔU=I·Rпетли. Для 4–20 мА важен бюджет напряжения; для энкодера/RS-485 электрическая длина, импеданс, топология, терминаторы и ЭМС часто важнее обычного падения DC-напряжения.',t:[[{kind:'4-20mA',L:100,S:.5,rho:.0175,I:.02,U:24,dropMax:5,shield:true},2,.5833333,.001],[{kind:'4-20mA',L:100,S:.5,rho:.0175,I:.02,U:24,dropMax:5,shield:true},3,'экран задан; проверить заземление по проекту']]}
,{id:'cable_gland_select',s:'cab',w:47,n:'Проверка кабельного ввода и диаметра кабеля',y:'кабельный ввод сальник диапазон наружный диаметр кабеля резьба IP Ex',f:[['d','Наружный диаметр кабеля',12,'мм'],['dmin','Минимальный диаметр зажима ввода',10,'мм'],['dmax','Максимальный диаметр зажима ввода',14,'мм'],['ip','Требуемая степень защиты IP (число)',66,''],['ipRated','Степень IP ввода (число)',68,''],['ex','Требуется Ex-сертификация',false,''],['exRated','Ex-сертификат и тип защиты подтверждены',false,'']],fn(v){
  if(v.d<=0||v.dmin<0||v.dmax<=v.dmin||v.ip<0||v.ipRated<0)return[['Ошибка','Диаметр > 0; диапазон ввода корректен; IP ≥ 0','','bad']];
  const a=v.d>=v.dmin&&v.d<=v.dmax,b=v.ipRated>=v.ip,c=!v.ex||v.exRated,rows=[['Диаметр кабеля',a?'попадает в диапазон ввода':'не попадает в диапазон — выбрать другой ввод','',a?'ok':'bad'],['Степень IP',b?'ввод соответствует введённому требованию':'IP недостаточен','',b?'ok':'bad'],['Взрывозащита',!v.ex?'не требуется по вводу':v.exRated?'сертификат отмечен — сверить тип и область действия':'Ex требуется, но подтверждение отсутствует','',c?'warn':'bad'],['Ограничение','Дополнительно проверить резьбу, толщину стенки, уплотнение, материал, температурный диапазон, тип брони и сертификацию для конкретной зоны.','','warn']];
  const diameterReason=a?`Кабель d = ${v.d} мм входит в диапазон зажима ${v.dmin}…${v.dmax} мм (запас снизу ${fm(v.d-v.dmin,1)} мм, сверху ${fm(v.dmax-v.d,1)} мм)`:`Кабель d = ${v.d} мм не входит в диапазон зажима ${v.dmin}…${v.dmax} мм: ${v.d<v.dmin?`нужен зажим с минимальным диаметром ≤ ${v.d} мм`:`нужен зажим с максимальным диаметром ≥ ${v.d} мм`}`,ipReason=b?`IP${v.ipRated} не ниже требуемого IP${v.ip}`:`IP${v.ipRated} ниже требуемого IP${v.ip}`,exReason=!v.ex?'Ex-исполнение не требуется по вводу':v.exRated?'Ex-сертификат отмечен, но тип защиты, зона/EPL, группа и температурный диапазон требуют сверки':'Ex требуется, но сертификат/тип защиты не подтверждены';
  rows.push(['Причина выбора/проверки ввода',`${diameterReason}. ${ipReason}. ${exReason}. Не подходят вводы с диапазоном, не включающим ${v.d} мм, и со степенью защиты ниже требуемой.`,'',a&&b&&c?'ok':'bad'],['Граница применимости','Диаметр и IP недостаточны для вывода об Ex-совместимости; проверьте резьбу, уплотнение, материал, температурный диапазон, броню и сертификат для конкретной зоны.','','warn']);
  return rows;
},th:'Сравниваются наружный диаметр кабеля с диапазоном зажима и требуемая степень IP с паспортной. Ex-совместимость нельзя вывести только из диаметра и IP: необходим сертификат, тип защиты, зона/EPL, группа и диапазон температуры.',t:[[{d:12,dmin:10,dmax:14,ip:66,ipRated:68,ex:false,exRated:false},0,'попадает в диапазон ввода'],[{d:16,dmin:10,dmax:14,ip:66,ipRated:54,ex:true,exRated:false},0,'не попадает в диапазон — выбрать другой ввод']]}
,{id:'vfd_brake_resistor_select',adv:["eta","Ubrake","IbrakeMax","Rmin","Pres"],s:'mot',w:48,n:'Предварительный подбор тормозного резистора ЧРП',y:'частотный преобразователь тормозной резистор энергия торможения мощность цикл сопротивление минимальное сопротивление',f:[['J','Приведённый момент инерции',0.2,'кг·м²'],['n1','Начальная скорость',1500,'об/мин'],['n2','Конечная скорость',0,'об/мин'],['t','Время торможения',5,'с'],['cycles','Торможений в час',12,'пуск/ч'],['eta','Доля механической энергии, поступающая в тормозной резистор',0.8,''],['Ubrake','Напряжение включения тормозного ключа / DC-шины',700,'В'],['IbrakeMax','Максимальный ток тормозного ключа по паспорту',20,'А'],['Rmin','Минимально допустимое сопротивление для привода',30,'Ом'],['Pres','Допустимая непрерывная мощность выбранного резистора',1000,'Вт']],fn(v){if(![v.J,v.n1,v.n2,v.t,v.cycles,v.eta,v.Ubrake,v.IbrakeMax,v.Rmin,v.Pres].every(Number.isFinite)||v.J<=0||v.n1<0||v.n2<0||v.t<=0||v.cycles<0||v.eta<=0||v.eta>1||v.Ubrake<=0||v.IbrakeMax<=0||v.Rmin<=0||v.Pres<=0)return[['Ошибка','J, время, напряжение DC-шины, ток ключа, Rmin и мощность резистора должны быть положительными; скорости и циклы ≥ 0; η в (0;1]','','bad']];const w1=v.n1*2*Math.PI/60,w2=v.n2*2*Math.PI/60,E=.5*v.J*Math.max(0,w1*w1-w2*w2)*v.eta,P=E/v.t,Pavg=E*v.cycles/3600,Rcurrent=v.Ubrake/v.IbrakeMax,R=Math.max(v.Rmin,Rcurrent),PresPeak=v.Ubrake*v.Ubrake/R,energyPerHour=E*v.cycles,mechOk=Pavg<=v.Pres;return[['Кинетическая энергия на цикл (с заданной долей)',E,'Дж'],['Средняя мощность по заданному циклу',Pavg,'Вт',mechOk?'ok':'warn'],['Оценка пиковой мощности торможения по механике',P,'Вт'],['Сопротивление по пределу тока ключа U/I',Rcurrent,'Ом'],['Минимальное сопротивление по паспорту привода',v.Rmin,'Ом'],['Расчётное минимальное сопротивление',R,'Ом'],['Пиковая электрическая мощность при заданном U и R',PresPeak,'Вт'],['Мощность резистора по введённому номиналу',v.Pres,'Вт'],['Предварительная проверка средней мощности',mechOk?'Средняя расчётная мощность не превышает введённую непрерывную мощность':'Средняя расчётная мощность превышает введённую непрерывную мощность','',mechOk?'ok':'bad'],['Энергия за час по заданному циклу',energyPerHour,'Дж/ч'],ROW.limitation('Ограничение расчёта','Сопротивление ограничено введёнными Ubrake, IbrakeMax и Rmin; подтвердите их по руководству конкретного ЧРП. Проверка мощности по механической модели предварительная: дополнительно нужна допустимая импульсная энергия/мощность резистора и график нагрузки изготовителя.','', 'vfd.brake.scope',{limitationText:'предварительный подбор тормозного резистора: импульсная энергия, рабочий цикл и параметры ЧРП требуют подтверждения'}),['Отклонённые меньшие сопротивления',`Меньше ${fm(R,2)} Ом недопустимы: при U=${v.Ubrake} В и IbrakeMax=${v.IbrakeMax} А требуется R ≥ max(Rmin=${v.Rmin} Ом, U/I=${fm(Rcurrent,2)} Ом) = ${fm(R,2)} Ом`,''],['Причина выбора минимального сопротивления',`Rmin,расч = max(Rmin привода ${v.Rmin} Ом; Ubrake/IbrakeMax = ${v.Ubrake}/${v.IbrakeMax} = ${fm(Rcurrent,2)} Ом) = ${fm(R,2)} Ом; меньшее сопротивление превысит ток тормозного ключа или предел привода. Пиковая электрическая мощность при этом R — ${fm(PresPeak,3)} Вт, средняя за цикл — ${fm(Pavg,2)} Вт при допустимой непрерывной ${v.Pres} Вт (${mechOk?'выполняется':'НЕ выполняется'}); проверить импульсную энергию и график нагрузки резистора.`,'',mechOk?'ok':'bad']]},th:'E≈½J(ω₁²−ω₂²)·η; Pмех≈E/t; Pср≈E·число циклов/3600. Ограничение сопротивления: R ≥ max(Rmin изготовителя, Ubrake/IbrakeMax). Пиковая электрическая мощность оценивается как Ubrake²/R. Перед применением обязательно сверить напряжение включения ключа, ток ключа, минимальное R, импульсную энергию и рабочий цикл с руководством ЧРП и паспортом резистора; введённая непрерывная мощность не заменяет проверку импульсной перегрузки.',t:[[{J:.2,n1:1500,n2:0,t:5,cycles:12,eta:.8,Ubrake:700,IbrakeMax:20,Rmin:30,Pres:1000},2,394.784176,.1]]}
,{id:'vfd_filter_select',s:'mot',w:49,n:'Выбор и проверка сетевого/моторного фильтра для ЧРП',y:'ЧРП фильтр EMC IEC ГОСТ dv dt dU/dt синусный сетевой дроссель ток кабель длина ШИМ экран категория ЭМС C1 C2 C3 C4',m:METHODS.vfd_filter_select,f:[['kind','Тип устройства','emc','',[['emc','Сетевой ЭМС-фильтр'],['line_choke','Сетевой дроссель'],['dudt','Моторный дроссель dU/dt'],['sine','Синус-фильтр']]],['cat','Категория ЭМС (объект)','C2','',[['C1','C1 — жилая среда'],['C2','C2 — коммерческая среда'],['C3','C3 — промышленная сеть, своя ТП'],['C4','C4 — сложные пром. сети, IT, >400 А']]],['I','Номинальный ток ЧРП (I_ЧРП)',16,'А'],['Idev','Номинальный ток фильтра (I_ф)',16,'А'],['L','Длина моторного кабеля (L_каб)',50,'м'],['limit','Максимальная длина кабеля по паспорту без фильтра (L_макс)',30,'м'],['carrier','Частота ШИМ (f_ШИМ)',4,'кГц'],['shield','Экранированный моторный кабель',true,'']],fn(v){const VF=standardRules('pue','vfd-filter')||{},freq=VF.frequency||{},isNum=Number.isFinite,n=x=>isNum(x)&&x>0;if(!n(v.I)||!n(v.Idev)||!(isNum(v.L)&&v.L>0)||!(isNum(v.limit)&&v.limit>=0)||!(isNum(v.carrier)&&v.carrier>0&&v.carrier<=32))return[['Ошибка ввода','Токи ЧРП и фильтра, длина кабеля и частота ШИМ должны быть конечными и > 0 (ШИМ 1…32 кГц); L_макс ≥ 0 (0 — фильтр обязателен всегда)','','bad']];const kinds={emc:'Сетевой ЭМС-фильтр',line_choke:'Сетевой дроссель',dudt:'Моторный дроссель dU/dt',sine:'Синус-фильтр'},kind=kinds[v.kind]?v.kind:'emc',cat=(VF.categories||[]).includes(v.cat)?v.cat:'C2',shield=!!v.shield,kI=v.Idev/v.I,dI=(kI-1)*100,Leq=shield?v.L:Number(VF.unshieldedLengthFactor)*v.L,rows=[['Тип устройства',kinds[kind],''],['Категория ЭМС',cat,''],['Коэффициент запаса по току k_I',kI,''],['Относительный запас ΔI',dI,'%']];let cur=0;if(v.Idev<v.I){rows.push(['Проверка по току','КРИТИЧНО: Перегрузка фильтра по току','','bad']);cur=2}else if(kI<Number(VF.currentMarginMin)&&(kind==='sine'||v.carrier>Number(freq.emcMax))){rows.push(['Проверка по току','ВНИМАНИЕ: Минимальный запас по току (учтите derating по температуре и ШИМ)','','warn']);cur=Math.max(cur,1)}else{rows.push(['Проверка по току','ОК: Ток фильтра соответствует ЧРП','','ok'])}rows.push(['Приведённая длина кабеля L_экв',Leq,'м',shield?'ok':'warn']);let mot='',motW='';const maxDudt=Number(VF.dudtMaxLengthM);if(Leq<=v.limit){mot='Моторный фильтр по длине кабеля не требуется';motW='ok'}else if(Leq<=maxDudt){mot='Рекомендуется моторный дроссель dU/dt';motW='warn'}else{mot='Рекомендуется синус-фильтр';motW='warn'}rows.push(['Рекомендация по моторному фильтру',mot,'',motW]);if(kind==='dudt'&&Leq>maxDudt){rows.push(['Сверка с выбранным типом','Длина кабеля превышает типичный предел для дросселя dU/dt (150 м), рассмотрите синус-фильтр','','warn']);cur=Math.max(cur||0,1)}if((kind==='emc'||kind==='line_choke')&&Leq>v.limit){rows.push(['Сверка с выбранным типом','Входной фильтр не защищает изоляцию двигателя при длинном кабеле — дополнительно требуется моторный фильтр','','warn']);cur=Math.max(cur||0,1)}let pwm='',pwmW='';if(kind==='sine'){if(v.carrier<Number(freq.sineMin)){pwm='ОШИБКА / РИСК ПЕРЕГРЕВА: частота ниже минимальной для синус-фильтра, возможен перегрев и насыщение сердечника';pwmW='bad'}else if(v.carrier<=Number(freq.sineMax)){pwm='ОК: частота ШИМ в диапазоне синус-фильтра (4…12 кГц)';pwmW='ok'}else{pwm='ВНИМАНИЕ: проверить верхний предел и derating (f_ШИМ > 12 кГц)';pwmW='warn'}}else if(kind==='dudt'||kind==='emc'){if(v.carrier>Number(kind==='dudt'?freq.dudtMax:freq.emcMax)){pwm='ВНИМАНИЕ: растут потери перемагничивания и токи утечки через Y-конденсаторы, требуется derating (f_ШИМ > 8 кГц)';pwmW='warn'}else{pwm='ОК: частота ШИМ допустима для выбранного типа';pwmW='ok'}}else{pwm='ОК: сетевой дроссель работает на основной частоте сети 50/60 Гц';pwmW='ok'}rows.push(['Проверка по частоте ШИМ',pwm,'',pwmW]);if(pwmW==='bad')cur=2;else if(pwmW==='warn')cur=Math.max(cur||0,1);const std=String((VF.standardLabels||{})[v.normProfile==='pue'?'pue':'iec']||''),emc=[];let emcW='ok';if(!shield&&cat!=='C4'){emc.push('Без экранированного моторного кабеля (с заземлением на 360° с двух сторон) требования категории ЭМС по излучаемым помехам не выполняются');emcW='warn'}if((cat==='C1'||cat==='C2')&&v.L>v.limit){emc.push('Превышение допустимой длины кабеля снижает класс ЭМС (например, с C2 до C3)');emcW='warn'}rows.push(['Проверка категории ЭМС',emc.length?emc.join('; '):'Замечаний по категории '+cat+' нет','',emcW],['Норматив для расчёта',std,'']);if(emcW==='warn')cur=Math.max(cur||0,1);const dU=String((VF.voltageDropPercent||{})[kind]||'');rows.push(['Ориентировочное падение напряжения ΔU',dU,'']);if(kind==='line_choke')rows.push(['Снижение гармоник тока (THDi)',String(VF.thdiReduction||''),'']);const status=cur===2?'Не подходит':cur===1?'Есть замечания':'Соответствует';rows.push(['Итог',status,'',cur===2?'bad':cur===1?'warn':'ok']);
  const filterBad=rows.filter(r=>r[3]==='bad').map(r=>r[0]),filterWarn=rows.filter(r=>r[3]==='warn').map(r=>r[0]);
  rows.push(['Причина выбора/проверки фильтра',`Тип «${kinds[kind]}», категория ${cat}: I_ЧРП=${fm(v.I,2)} А, I_ф=${fm(v.Idev,2)} А (k_I=${fm(kI,2)}, ΔI=${fm(dI,1)} %); L_экв=${fm(Leq,1)} м при L_макс=${fm(v.limit,2)} м, ШИМ ${fm(v.carrier,2)} кГц, экран ${shield?'есть':'нет'}. ${filterBad.length?`Не выполнены условия: ${filterBad.join('; ')}.`:'Критических несоответствий нет.'}${filterWarn.length?` Замечания: ${filterWarn.join('; ')}.`:''}`,'',cur===2?'bad':cur===1?'warn':'ok']);
  return rows.concat(CM.methodRows(METHODS.vfd_filter_select),CM.conclusion(cur===2?'fail':cur===1?'preliminary':'ok',cur===2?'имеются критические несоответствия по току, длине кабеля или частоте ШИМ':'есть замечания: проверьте запас по току, длину кабеля, частоту ШИМ, экранирование и категорию ЭМС'))},th:'Инструмент проверяет запас по току (k_I), приведённую длину кабеля L_экв (для неэкранированного — 0,65·L_каб по ёмкостным токам утечки), необходимость моторного фильтра (пороги L_макс и 150 м), допустимость частоты ШИМ по типу устройства и соответствие категории ЭМС C1–C4. ΔU и THDi — ориентировочные. Расчёт предварительный и не заменяет таблицы совместимости, derating и рекомендации изготовителя ЧРП, фильтра и двигателя: универсальных порогов для всех приводов нет.',t:[[{kind:'emc',cat:'C2',I:16,Idev:16,L:50,limit:30,carrier:4,shield:true},0,'Сетевой ЭМС-фильтр'],[{kind:'emc',cat:'C2',I:16,Idev:12,L:20,limit:50,carrier:4,shield:true},4,'КРИТИЧНО: Перегрузка фильтра по току'],[{kind:'dudt',cat:'C2',I:32,Idev:40,L:200,limit:50,carrier:4,shield:true},6,'Рекомендуется синус-фильтр'],[{kind:'sine',cat:'C2',I:32,Idev:40,L:20,limit:50,carrier:2,shield:true},7,'ОШИБКА / РИСК ПЕРЕГРЕВА: частота ниже минимальной для синус-фильтра, возможен перегрев и насыщение сердечника'],[{kind:'emc',cat:'C2',I:32,Idev:40,L:20,limit:50,carrier:4,shield:false},8,'Без экранированного моторного кабеля (с заземлением на 360° с двух сторон) требования категории ЭМС по излучаемым помехам не выполняются']]}

];
/* ---------- Competitor gap closure pack: engineering calculators ---------- */
const COMPETITOR_ADDITIONS = [
{id:'pipe_sizing_flow',adv:["friction","f","rough","K"],s:'kip',w:1,n:'Трубопровод: диаметр, скорость и потери давления',y:'КИПиА трубопровод диаметр скорость потока расход давление Darcy Weisbach число Рейнольдса газ жидкость',m:METHODS.pipe_sizing_flow,show:{f:{field:'friction',equals:'manual'},rough:{field:'friction',equals:'colebrook'}},f:[['friction','Способ определения коэффициента трения','manual','',[['manual','Введённый пользователем'],['colebrook','По формуле Коулбрука–Уайта']]],['Q','Объёмный расход',10,'м³/ч'],['D','Внутренний диаметр трубы',50,'мм'],['vmax','Допустимая скорость',2,'м/с'],['L','Длина прямого участка',50,'м'],['rho','Плотность среды',1000,'кг/м³'],['mu','Динамическая вязкость',0.001,'Па·с'],['f','Коэффициент трения Дарси (введённый пользователем)',.025,''],['rough','Абсолютная шероховатость внутренней поверхности трубы',0.045,'мм'],['K','Сумма коэффициентов местных сопротивлений',3,'']],fn(v){const friction=String(v.friction||'manual');if(!['manual','colebrook'].includes(friction))return[['Ошибка ввода','Неизвестный способ определения коэффициента трения.','','bad']];const nums=[v.Q,v.D,v.vmax,v.L,v.rho,v.mu,v.f,v.K];if(friction==='colebrook'&&(!Number.isFinite(v.rough)||v.rough<0))return[['Ошибка ввода','Шероховатость трубы должна быть неотрицательным числом.','','bad']];if(!nums.every(Number.isFinite)||v.Q<0||v.D<=0||v.vmax<=0||v.L<0||v.rho<=0||v.mu<=0||v.f<0||v.K<0)return[['Ошибка','Расход и длина ≥ 0; диаметр, скорость, плотность, вязкость > 0; коэффициенты ≥ 0','','bad']];const Q=v.Q/3600,D=v.D/1000,A=Math.PI*D*D/4,vel=Q/A,Re=v.rho*vel*D/v.mu;let f=v.f,iterations=0,relative=null,method='Коэффициент трения введён пользователем',note='';if(friction==='colebrook'){ const eps=v.rough/1000;relative=eps/D; if(Re<2300){f=64/Re;method='Ламинарный режим: f = 64/Re (Хаген — Пуазейль)';note='Для ламинарного режима формула Коулбрука–Уайта неприменима.';} else{  const term=relative/3.7;let x=Math.sqrt(f>0?f:0.02);  for(let k=0;k<100;k++){iterations=k+1;const rhs=-2*Math.log10(term+2.51/(Re*x));const next=1/rhs;   if(Math.abs(next-x)<1e-10){x=next;break;}x=next;}  f=x*x;method='Формула Коулбрука–Уайта для круглой трубы';}}const dp=(f*v.L/D+v.K)*v.rho*vel*vel/2,Dreq=Math.sqrt(4*Q/(Math.PI*v.vmax))*1000;const areaUnit=A<0.0001?['мм²',1e6]:A<0.1?['см²',1e4]:['м²',1];return[['Площадь сечения',A*areaUnit[1],areaUnit[0]],['Расчётная средняя скорость',vel,'м/с',vel<=v.vmax?'ok':'warn'],['Минимальный внутренний диаметр по заданной скорости',Dreq,'мм'],['Число Рейнольдса',Re,'',Re<2300?'ok':Re<4000?'warn':''],['Коэффициент трения Дарси',f,''],['Способ определения коэффициента трения',method,''],...(friction==='colebrook'&&Re>=2300?[['Относительная шероховатость ε/D',relative,''],['Итераций до сходимости',iterations,'шт']]:[]),['Линейные и местные потери давления (Дарси—Вейсбах)',dp,'Па'],['Потери давления',dp/1000,'кПа'],['Режим течения (ориентировочно)',Re<2300?'ламинарный':Re<4000?'переходный':'турбулентный',''],['Ограничение','Коэффициент трения Дарси должен быть получен из подходящей корреляции/диаграммы с учётом шероховатости и числа Рейнольдса. Для сжимаемого газа, двухфазной среды, кавитации и критического истечения требуется другая модель.','','warn'],...(note?[['Ограничение по режиму течения',note,'','warn']]:[]),['Отклонённые меньшие диаметры',`Меньше ${fm(Dreq,2)} мм при расходе ${v.Q} м³/ч дадут скорость выше ${v.vmax} м/с`,''],['Причина выбора/проверки диаметра',`Минимальный внутренний диаметр по допустимой скорости vmax=${v.vmax} м/с: Dmin = √(4Q/(π·vmax)) = ${fm(Dreq,2)} мм. Принят D=${v.D} мм → скорость ${fm(vel,3)} м/с ${vel<=v.vmax?'≤':' > '} ${v.vmax} м/с${vel<=v.vmax?' (условие выполняется)':' (нужен диаметр не менее '+fm(Dreq,2)+' мм)'}. Потери давления по Дарси—Вейсбаху: ${fm(dp/1000,2)} кПа; режим ${Re<2300?'ламинарный':Re<4000?'переходный':'турбулентный'}.`,'',vel<=v.vmax?'ok':'warn'],...CM.methodRows(METHODS.pipe_sizing_flow),...CM.conclusion('preliminary','расчёт по уравнению Дарси–Вейсбаха для несжимаемой жидкости; коэффициент трения и режим течения требуют подтверждения исходными данными')]},th:'v=Q/A; Re=ρvD/μ; Δp=(fL/D+ΣK)ρv²/2. Диаметр по скорости D=√(4Q/(πvmax)). Расчёт использует внутренний диаметр и несжимаемую среду; f — коэффициент Дарси, не Фаннинга. Для газов при значительном перепаде давления нужна сжимаемая модель.',t:[[{Q:10,D:50,vmax:2,L:50,rho:1000,mu:.001,f:.025,K:3},1,1.4147106,.01]]},
{id:'process_step_response',s:'asu',w:1,n:'Динамика объекта: переходная характеристика первого порядка',y:'АСУ ТП динамика объекта постоянная времени запаздывание модель переходный процесс предиктор Смита',f:[['K','Статический коэффициент передачи объекта K',2,''],['tau','Постоянная времени τ',10,'с'],['L','Чистое запаздывание L',3,'с'],['du','Ступень изменения входа Δu',1,''],['t','Время наблюдения после изменения входа',15,'с'],['band','Допуск установления относительно конечного изменения',2,'%']],fn(v){if(![v.K,v.tau,v.L,v.du,v.t,v.band].every(Number.isFinite)||v.tau<=0||v.L<0||v.t<0||v.band<=0||v.band>=50)return[['Ошибка','τ > 0; запаздывание и время ≥ 0; допуск в диапазоне (0; 50) %; все значения конечны','','bad']];const elapsed=Math.max(0,v.t-v.L),y=v.K*v.du*(1-Math.exp(-elapsed/v.tau)),yfinal=v.K*v.du,t95=v.L- Math.log(.05)*v.tau,t98=v.L-Math.log(.02)*v.tau,tset=v.L-Math.log(v.band/100)*v.tau;return[['Изменение выхода в заданный момент',y,''],['Конечное изменение выхода',yfinal,''],['Доля от конечного изменения',yfinal!==0?y/yfinal*100:0,'%',yfinal===0?'warn':''],['Время достижения 95 %',t95,'с'],['Время достижения 98 %',t98,'с'],['Время установления до заданного допуска',tset,'с'],['Чистое запаздывание',v.L,'с'],['Ограничение','Модель линейного объекта первого порядка с чистым запаздыванием. Не моделирует нелинейность, ограничения привода, шум, насыщение, обратную связь или устойчивость замкнутого контура; для сложного объекта нужна идентификация модели.','','warn']]},th:'Для t≤L выходное изменение равно 0; для t>L: y(t)=KΔu[1−exp(−(t−L)/τ)]. Время достижения доли p: t=L−τ ln(1−p). Это модель объекта, а не автоматический расчёт безопасных параметров регулятора.',t:[[{K:2,tau:10,L:3,du:1,t:15,band:2},0,2*(1-Math.exp(-1.2)),.0001]]},
{id:'emc_coupling_estimate',s:'kip',w:1,n:'Оценка ёмкостной и индуктивной связи в линиях',y:'КИПиА ЭМС наводки ёмкостная индуктивная связь ток 4-20 мА частота ЧРП экран кабель',m:METHODS.emc_coupling_estimate,f:[['f','Частота помехи',10000,'Гц'],['C','Суммарная взаимная ёмкость',100,'пФ'],['U','Напряжение источника помехи',100,'В RMS'],['M','Взаимная индуктивность',1,'мкГн'],['I','Ток в цепи-источнике',10,'А RMS'],['Z','Импеданс жертвы для оценки ёмкостного тока',250,'Ом']],fn(v){if(![v.f,v.C,v.U,v.M,v.I,v.Z].every(Number.isFinite)||v.f<=0||v.C<0||v.U<0||v.M<0||v.I<0||v.Z<0)return[['Ошибка','Частота > 0; остальные параметры должны быть неотрицательными и конечными','','bad']];const C=v.C*1e-12,M=v.M*1e-6,Ic=2*Math.PI*v.f*C*v.U,Vc=Ic*v.Z,Vm=2*Math.PI*v.f*M*v.I;return[['Ёмкостной ток связи (оценка)',Ic*1e6,'мкА'],['Напряжение на заданном импедансе от ёмкостной связи',Vc*1000,'мВ RMS'],['Индуктивно наведённое напряжение (оценка)',Vm*1000,'мВ RMS'],['Частота помехи',v.f,'Гц'],['Ограничение','Ёмкостная и индуктивная составляющие не суммируются арифметически без фазовой информации. Нужны реальная геометрия, длина параллельного пробега, экран/заземление, спектр ЧРП и импеданс входа; расчёт — оценка порядка величины, не подтверждение ЭМС.','','warn'],...CM.methodRows(METHODS.emc_coupling_estimate),...CM.conclusion('preliminary','оценка порядка величины: реальная геометрия трасс, экраны и заземление не учитываются')]},th:'Ёмкостная связь: I≈2πf Cм Uпомехи, Vжертвы≈I·|Zвх|. Индуктивная связь: V≈2πf M Iисточника. Это оценки синусоидальной составляющей на выбранной частоте; ШИМ-привод создаёт широкополосные фронты, поэтому для точного расчёта нужны спектр и модель кабельной геометрии.',t:[[{f:10000,C:100,U:100,M:1,I:10,Z:250},0,628.3185,.001]]},
{id:'transformer_parallel_compat',adv:["tol","tolRatio"],s:'trafo',w:1,n:'Трансформаторы: предварительная совместимость параллельной работы',m:METHODS.transformer_parallel_compat,y:'трансформатор группа соединения часовой угол параллельная работа коэффициент трансформации uk импеданс распределение нагрузки',f:[['g1','Группа соединения трансформатора 1','Dyn11','',[['Yy0','Yy0'],['Yd1','Yd1'],['Yd11','Yd11'],['Dy1','Dy1'],['Dy11','Dy11'],['Dyn11','Dyn11'],['Yyn0','Yyn0'],['Dd0','Dd0']]],['g2','Группа соединения трансформатора 2','Dyn11','',[['Yy0','Yy0'],['Yd1','Yd1'],['Yd11','Yd11'],['Dy1','Dy1'],['Dy11','Dy11'],['Dyn11','Dyn11'],['Yyn0','Yyn0'],['Dd0','Dd0']]],['U1','Линейное напряжение ВН трансформатора 1',10000,'В'],['U2','Линейное напряжение ВН трансформатора 2',10000,'В'],['V1','Линейное напряжение НН трансформатора 1',400,'В'],['V2','Линейное напряжение НН трансформатора 2',400,'В'],['uk1','Напряжение КЗ трансформатора 1',6,'%'],['uk2','Напряжение КЗ трансформатора 2',6,'%'],['S1','Номинальная мощность трансформатора 1',630,'кВА'],['S2','Номинальная мощность трансформатора 2',400,'кВА'],['tol','Допустимое относительное расхождение uк (введённый критерий)',10,'%'],['tolRatio','Допустимое относительное расхождение коэффициента трансформации (введённый критерий)',0.5,'%'],['Sload','Общая нагрузка параллельной группы (0 — не рассчитывать)',0,'кВА']],fn(v){if(![v.U1,v.U2,v.V1,v.V2,v.uk1,v.uk2,v.S1,v.S2,v.tol,v.tolRatio].every(Number.isFinite)||v.U1<=0||v.U2<=0||v.V1<=0||v.V2<=0||v.uk1<=0||v.uk2<=0||v.S1<=0||v.S2<=0||v.tol<0||v.tolRatio<0)return[['Ошибка','Напряжения, мощности и uк должны быть > 0; допуски ≥ 0','','bad']];const Sload=Number.isFinite(v.Sload)?v.Sload:0;if(Sload<0)return[['Ошибка','Общая нагрузка S_нагр не может быть отрицательной','','bad']];const ratio1=v.U1/v.V1,ratio2=v.U2/v.V2,ratioDiff=Math.abs(ratio1-ratio2)/((ratio1+ratio2)/2)*100,ukDiff=Math.abs(v.uk1-v.uk2)/((v.uk1+v.uk2)/2)*100,group=v.g1===v.g2,ratio=ratioDiff<=v.tolRatio,uk=ukDiff<=v.tol,rows=[['Совпадение группы соединения',group?'совпадает':'НЕ совпадает — параллельное включение запрещено до инженерной проверки','',group?'ok':'bad'],['Относительное расхождение коэффициента трансформации',ratioDiff,'%',ratio?'ok':'bad'],['Относительное расхождение напряжения КЗ',ukDiff,'%',uk?'ok':'warn'],['Номинальная мощность трансформатора 1',v.S1,'кВА'],['Номинальная мощность трансформатора 2',v.S2,'кВА']];
 if(Sload>0){
  if(!(group&&ratio)){rows.push(['Распределение нагрузки','Не рассчитывается: не выполнены совпадение группы и допустимое расхождение коэффициента трансформации','','bad']);}
  else{
   const w1=v.S1/v.uk1,w2=v.S2/v.uk2,wsum=w1+w2,share1=w1/wsum,load1=Sload*share1,load2=Sload-load1,pct1=load1/v.S1*100,pct2=load2/v.S2*100,over=load1>v.S1+1e-9||load2>v.S2+1e-9;
   rows.push(['Коэффициент распределения нагрузки трансформатора 1',share1,''],['Коэффициент распределения нагрузки трансформатора 2',1-share1,''],['Нагрузка трансформатора 1',load1,'кВА',load1<=v.S1+1e-9?'ok':'bad'],['Нагрузка трансформатора 2',load2,'кВА',load2<=v.S2+1e-9?'ok':'bad'],['Загрузка трансформатора 1',pct1,'%',pct1<=100?'ok':'bad'],['Загрузка трансформатора 2',pct2,'%',pct2<=100?'ok':'bad'],['Проверка перегрузки при параллельной работе',over?'Есть перегрузка одного из трансформаторов':'Перегрузки по введённой общей нагрузке нет','',over?'bad':'ok'],['Условие распределения нагрузки','Оценка по S_i/uk_i действительна для одинаковых коэффициентов трансформации и близких uk; при расхождении uk более введённого допуска и разных ответвлениях требуется расчёт по полным импедансам. Циркуляционный ток не рассчитывается.','','warn']);
  }
 }
 rows.push(['Предварительный результат',group&&ratio&&uk?'базовые введённые условия совместимы, нужны дополнительные проверки':'условия не выполнены или требуют проверки','',group&&ratio&&uk?'warn':'bad'],['Ограничение','Перед параллельной работой дополнительно проверить полярность/фазировку, порядок фаз, напряжения ответвлений, частоту, фазовый сдвиг и фактические импедансы. Совпадение обозначения группы, близость коэффициентов и uк не доказывают безопасность параллельного включения.','','warn'],...CM.methodRows(METHODS.transformer_parallel_compat),...CM.conclusion(group&&ratio&&uk?'preliminary':'fail',group&&ratio&&uk?'базовые введённые условия совместимы; фазировка, ответвления и ток циркуляции не проверяются':'условия параллельной работы не выполнены по введённым критериям'));return rows},th:'Предварительные условия: одинаковая группа соединения/часовой угол, близкие коэффициенты трансформации и напряжения КЗ. При заданной общей нагрузке S_нагр распределение между трансформаторами оценивается пропорционально S_i/uk_i; проверяется перегрузка каждого. Не выполнять параллельное включение без проектной проверки фазировки, ответвлений, полных импедансов, тока циркуляции и требований применимого стандарта.',t:[[{g1:'Dyn11',g2:'Dyn11',U1:10000,U2:10000,V1:400,V2:400,uk1:6,uk2:6,S1:630,S2:400,tol:10,tolRatio:0.5,Sload:0},0,'совпадает']]},
{id:'cable_sizing_full',estimate:true,estimateFields:['I','U','ph','L','du','cos','currentType','xkm','mat','install','insulation','ambientC','group','parallel'],estimateAdvanced:['cos','currentType','xkm','insulation','install','ambientC','group','parallel'],s:'cab',w:1,n:'Комплексный подбор кабеля: ток, падение, КЗ и параллельные жилы',y:'кабель подбор сечения нормативный способ прокладки IEC ПУЭ жилы нагруженные проводники изоляция поправочные коэффициенты параллельные кабели ток КЗ молниезащита',adv:['ikSource','ikSourceNote','tSource','tSourceNote','kSource','kSourceNote','xkm','soilRho','pueSoilRho','groundSpacing','pueGroupLayout','utilization','pueMinUse','groupSpacing','cableArrangement','trayCount','cablesPerTray','trayType','thirdHarmonicPct','groupLayout','kt','kg','kother','parallelCurrentSharingConfirmed'],f:[['I','Расчётный ток нагрузки',32,'А'],['U','Напряжение',400,'В'],['ph','Сеть','3','',[['1','Однофазная AC / DC'],['3','Трёхфазная AC']]],['L','Длина в одну сторону',40,'м'],['du','Допустимое падение напряжения',3,'%'],['cos','cosφ',.9,''],['currentType','Род тока для однофазной сети','ac','',[['ac','Переменный ток AC'],['dc','Постоянный ток DC']]],['xkm','Реактивное сопротивление кабеля X',0.08,'Ом/км'],['mat','Материал жилы','cu','',[['cu','Медь'],['al','Алюминий']]],['install','Способ прокладки','', '',[['','Не выбрано'],['air','На воздухе'],['tray','Лоток / кабельная лестница'],['pipe','Труба / канал'],['ground','В земле']]],['normMethod','Способ прокладки по выбранному нормативу','', '',[['','Способ прокладки не выбран']]],['method','Метод прокладки IEC (если применим)','B2','',[['A1','A1 — провод в трубе в теплоизолированной стене'],['A2','A2 — кабель в трубе в теплоизолированной стене'],['B1','B1 — провод в трубе на стене'],['B2','B2 — кабель в трубе на стене'],['C','C — непосредственно на поверхности'],['D1','D1 — кабель в трубе в земле'],['D2','D2 — кабель непосредственно в земле'],['E','E — многожильный кабель в свободном воздухе ({{iec.b52_8.number}}–{{iec.b52_13.number}} по типу изоляции)'],['F','F — одножильные кабели в воздухе; касание/треугольник ({{iec.b52_8.number}}–{{iec.b52_13.number}} по типу изоляции)'],['G','G — одножильные кабели с разносом ({{iec.b52_8.number}}–{{iec.b52_13.number}} по типу изоляции)']]],['variant','Конкретный вариант прокладки IEC (каталог)','','',[['auto','Выбрать по базовому методу ниже'],['1-A1','1 — проводники / одножильный кабель в трубах в теплоизоляционных стенах (A1)'],['2-A2','2 — многожильный кабель в трубах в теплоизоляционных стенах (A2)'],['3-A1','3 — многожильный кабель непосредственно в теплоизоляционной стене (A1)'],['4-B1','4 — проводники / одножильный кабель в трубе у деревянной стены (B1)'],['5-B2','5 — многожильный кабель в трубе у деревянной стены (B2)'],['6-B1','6 — проводники / одножильный кабель в кабельном коробе на стене (B1)'],['8-B2','8 — многожильный кабель в коробе на стене (B2)'],['10-B1','10 — проводники / одножильный кабель в подвесном коробе (B1)'],['11-B2','11 — многожильный кабель в подвесном коробе (B2)'],['12-A1','12 — проводники / одножильный кабель в молдинге (A1)'],['15-A1','15 — кабель в трубах / кабель-каналах в дверном косяке (A1)'],['16-A1','16 — кабель в трубах / кабель-каналах в оконной раме (A1)'],['20-C','20 — кабель закреплён на стене или рядом с ней (C)'],['21-C','21 — кабель закреплён непосредственно под потолком (C)'],['22-E','22 — кабель на расстоянии от потолка (E; {{iec.b52_10.number}}–{{iec.b52_13.number}} для PVC/XLPE/EPR; {{iec.b52_8.number}}/9 для минеральной изоляции)'],['30-C','30 — кабель на неперфорированном лотке (C; нужна поправка таблицы группировки)'],['31-F-touch','31 — кабель на перфорированном лотке, касается соседних кабелей (F; {{iec.b52_10.number}}–{{iec.b52_13.number}} для PVC/XLPE/EPR; {{iec.b52_8.number}}/9 для минеральной изоляции)'],['31-F-trefoil','31 — одножильные кабели на перфорированном лотке, треугольник (F; {{iec.b52_10.number}}–{{iec.b52_13.number}} для PVC/XLPE/EPR; {{iec.b52_8.number}}/9 для минеральной изоляции)'],['31-E','31 — многожильный кабель на перфорированном лотке (E; {{iec.b52_10.number}}–{{iec.b52_13.number}} для PVC/XLPE/EPR; {{iec.b52_8.number}}/9 для минеральной изоляции)'],['32-F-touch','32 — одножильные кабели на кронштейнах/сетчатом лотке, касание (F; {{iec.b52_10.number}}–{{iec.b52_13.number}} для PVC/XLPE/EPR; {{iec.b52_8.number}}/9 для минеральной изоляции)'],['32-F-trefoil','32 — одножильные кабели на кронштейнах/сетчатом лотке, треугольник (F; {{iec.b52_10.number}}–{{iec.b52_13.number}} для PVC/XLPE/EPR; {{iec.b52_8.number}}/9 для минеральной изоляции)'],['32-E','32 — многожильный кабель на кронштейнах/сетчатом лотке (E; {{iec.b52_10.number}}–{{iec.b52_13.number}} для PVC/XLPE/EPR; {{iec.b52_8.number}}/9 для минеральной изоляции)'],['33-F-touch','33 — одножильные кабели на расстоянии от стены, касание (F; {{iec.b52_10.number}}–{{iec.b52_13.number}} для PVC/XLPE/EPR; {{iec.b52_8.number}}/9 для минеральной изоляции)'],['33-E','33 — многожильный кабель на расстоянии от стены (E; {{iec.b52_10.number}}–{{iec.b52_13.number}} для PVC/XLPE/EPR; {{iec.b52_8.number}}/9 для минеральной изоляции)'],['34-F-touch','34 — одножильные кабели на лестничном лотке, касание (F; {{iec.b52_10.number}}–{{iec.b52_13.number}} для PVC/XLPE/EPR; {{iec.b52_8.number}}/9 для минеральной изоляции)'],['34-F-trefoil','34 — одножильные кабели на лестничном лотке, треугольник (F; {{iec.b52_10.number}}–{{iec.b52_13.number}} для PVC/XLPE/EPR; {{iec.b52_8.number}}/9 для минеральной изоляции)'],['34-E','34 — многожильный кабель на лестничном лотке (E; {{iec.b52_10.number}}–{{iec.b52_13.number}} для PVC/XLPE/EPR; {{iec.b52_8.number}}/9 для минеральной изоляции)'],['35-F-trefoil','35 — одножильный кабель на несущем тросе, треугольник (F; {{iec.b52_10.number}}–{{iec.b52_13.number}} для PVC/XLPE/EPR; {{iec.b52_8.number}}/9 для минеральной изоляции)'],['35-E','35 — многожильный кабель на несущем тросе (E; {{iec.b52_10.number}}–{{iec.b52_13.number}} для PVC/XLPE/EPR; {{iec.b52_8.number}}/9 для минеральной изоляции)'],['36-G-H','36 — голые / изолированные проводники на изоляторах, горизонтально (G; {{iec.b52_10.number}}–{{iec.b52_13.number}} для PVC/XLPE/EPR; {{iec.b52_8.number}}/9 для минеральной изоляции)'],['36-G-V','36 — голые / изолированные проводники на изоляторах, вертикально (G; {{iec.b52_10.number}}–{{iec.b52_13.number}} для PVC/XLPE/EPR; {{iec.b52_8.number}}/9 для минеральной изоляции)'],['40-B2-shallow','40 — кабель в пустоте строительной конструкции, 1,5 De ≤ V < 5 De (B2)'],['40-B1-deep','40 — кабель в пустоте строительной конструкции, 5 De ≤ V < 20 De (B1)'],['41-B2','41 — проводники в круглой трубе в пустоте конструкции (B2)'],['41-B1','41 — проводники в круглой трубе в пустоте конструкции, глубокая полость (B1)'],['42-B2','42 — кабель в трубе в пустоте строительной конструкции (B2)'],['42-B1','42 — кабель в трубе в пустоте, глубокая полость (B1)'],['43-B2','43 — проводники в некруглой трубе в пустоте конструкции (B2)'],['43-B1','43 — проводники в некруглой трубе, глубокая полость (B1)'],['44-B2','44 — кабель в специальном коробе в пустоте конструкции (B2)'],['44-B1','44 — кабель в специальном коробе, глубокая полость (B1)'],['45-B2','45 — проводники в круглой трубе в кладке, 1,5 De ≤ V < 5 De (B2)'],['45-B1','45 — проводники в круглой трубе в кладке, 5 De ≤ V < 20 De (B1)'],['46-B2','46 — кабель в специальном коробе в кладке, 1,5 De ≤ V < 20 De (B2)'],['46-B1','46 — кабель в специальном коробе в кладке, V ≥ 20 De (B1)'],['47-B2','47 — кабель в подвесном потолке / полу, 1,5 De ≤ V < 5 De (B2)'],['47-B1','47 — кабель в подвесном потолке / полу, 5 De ≤ V < 50 De (B1)'],['50-B1','50 — изолированные проводники / одножильные кабели в утеплённом канале пола (B1)'],['51-B2','51 — многожильный кабель в утеплённом канале пола (B2)'],['52-B1','52 — проводники в замоноличенном кабельном канале (B1)'],['53-B2','53 — многожильный кабель в замоноличенном канале (B2)'],['54-B2','54 — проводники в невентилируемом канале (узкий канал, B2)'],['54-B1','54 — проводники в невентилируемом канале (широкий канал, B1)'],['55-B1','55 — проводники в открытом / вентилируемом канале (B1)'],['56-B1','56 — кабель в открытом / вентилируемом канале (B1)'],['57-C','57 — кабель непосредственно в кладке без дополнительной защиты (C)'],['58-C','58 — кабель непосредственно в кладке с механической защитой (C)'],['59-B1','59 — проводники в трубе в кладке (B1)'],['60-B2','60 — многожильный кабель в трубе в кладке (B2)'],['70-D1','70 — многожильный кабель в трубе / кабельном канале в земле (D1)'],['71-D1','71 — многожильный кабель в трубе / кабельном канале в земле (D1)'],['72-D2-buried','72 — бронированный кабель непосредственно в земле (D2)'],['73-D2-buried','73 — кабель непосредственно в земле с механической защитой (D2)'],['73-A1-door','73 — кабель в защитной трубке в дверном косяке (A1; альтернативный каталоговый вариант)'],['74-A1-window','74 — кабель в защитной трубке в оконном проёме (A1; альтернативный каталоговый вариант)'],['80-UNSUPPORTED','80 — кабель в воде: применимую таблицу нужно подключить отдельно']]],['objectType','Объект расчёта','cable','',[['cable','Кабель (стандартный кабельный ряд сечений)'],['wire','Провод / шнур (ряд сечений проводов)']]],['cores','Число жил кабеля',4,'',[ [1,'1 жила / отдельный проводник'],[2,'2 жилы'],[3,'3 жилы'],[4,'4 жилы'],[5,'5 и более жил'] ]],['loaded','Количество нагруженных проводников',3,'',[ [1,'1 нагруженный проводник'],[2,'2 нагруженных проводника'],[3,'3 нагруженных проводника'],[4,'4 нагруженных проводника (например, L1/L2/L3/N)'] ]],['insulation','Изоляция','XLPE','',[['PVC','PVC / ПВХ'],['XLPE','XLPE / СПЭ'],['EPR','EPR / резина'],['MINERAL','Минеральная изоляция (MI)']]],['cableRatedVoltage','Номинальное напряжение минерального кабеля','750','В',[['500','500 В'],['750','750 В']]],['mineralSheathTempC','Температура оболочки минерального кабеля',70,'°C',[[70,'70 °C — оболочка с покрытием / открытая, доступная прикосновению'],[105,'105 °C — голая оболочка, не доступная прикосновению']]],['mineralBareExposedTouch','Голая оболочка минерального кабеля доступна прикосновению',false,''],['ambientC','Температура окружающей среды (для земли — температура грунта)',30,'°C'],['soilRho','Тепловое сопротивление грунта для IEC D1/D2 (К·м/Вт)',2.5,'',[['0.5','0,5'],['0.7','0,7'],['1','1,0'],['1.5','1,5'],['2','2,0'],['2.5','2,5 (базовое)'],['3','3,0']]],['group','Количество сгруппированных цепей/кабелей',1,''],['pueSoilRho','Удельное сопротивление земли по ПУЭ (табл. {{pue.soilResistivity.number}}), см·К/Вт',120,'',[[80,'80 — песок >9 %, песчано-глинистая >1 % (коэфф. 1,05)'],[120,'120 — нормальная почва (1,00; база таблиц ПУЭ)'],[200,'200 — песок 4–7 % (0,87)'],[300,'300 — песок до 4 %, каменистая почва (0,75)']]],['groundSpacing','Расстояние в свету между кабелями в земле по ПУЭ (табл. {{pue.groundGrouping.number}})',100,'',[[100,'100 мм'],[200,'200 мм'],[300,'300 мм']]],['pueGroupLayout','Схема группировки по ПУЭ (табл. {{pue.grouping.number}})','multilayer','',[['multilayer','Многослойно и пучками'],['single-layer','Однослойно']]],
  ['utilization','Коэффициент использования (доля фактической нагрузки от номинала)',0.7,'',''],
  ['blockGroup','Группа конфигурации блока по ПУЭ табл. {{pue.blockCables.number}}','I','',[['I','I'],['II','II'],['III','III'],['IV','IV'],['V','V'],['VI','VI'],['VII','VII'],['VIII','VIII'],['IX','IX'],['X','X'],['XI','XI']]],
  ['blockChannel','Номер канала в блоке по ПУЭ табл. {{pue.blockCables.number}}/{{pue.blockSectionFactor.number}}','1','',[['1','1'],['2','2'],['3','3'],['4','4']]],
  ['blockVoltageKv','Номинальное напряжение кабеля в блоке, кВ','10','',[['3','до 3 кВ'],['6','6 кВ'],['10','10 кВ']]],
  ['blockDailyLoad','Среднесуточная загрузка блока Sср.сут/Sном','1','',[['1','1,0 (c = 1,00)'],['0.85','0,85 (c = 1,07)'],['0.7','0,7 (c = 1,16)']]],
  ['blockParallelDistance','Два параллельных блока одинаковой конфигурации: расстояние между блоками (п. ПУЭ {{pue.blockParallelBlocksClause.number}})','none','',[['none','Один блок (поправка не применяется)'],['500','500 мм (коэффициент 0,85)'],['1000','1000 мм (0,89)'],['1500','1500 мм (0,91)'],['2000','2000 мм (0,93)'],['2500','2500 мм (0,95)'],['3000','3000 мм (0,96)']]],
  ['pueMinUse','Назначение проводника для проверки наименьшего сечения: табл. 2.1.1 (п. 2.1.14), табл. 7.1.1','none','',[['none','не проверять'],['cord','шнур для бытового электроприёмника'],['portable','кабель для переносных и передвижных ЭП (пром.)'],['roller2','скрученные двухжильные провода на роликах'],['open-base','провода внутри помещений по основаниям, на роликах, клицах, тросах'],['tray-screw','на лотках и в коробах (кроме глухих), винтовые зажимы'],['insul-in','на изоляторах внутри помещений'],['outdoor-wall','наружные, на изоляторах по стенам и опорам'],['service-entry','вводы от ВЛ под навесами на роликах'],['pipes','в трубах, металлорукавах и глухих коробах'],['cable-fixed','кабели и защищённые провода без труб'],['closed-channels','в замкнутых каналах или замоноличенно'],['res-group','жилой дом: групповые сети'],['res-floor','жилой дом: от этажных до квартирных щитков и к счётчику'],['res-riser','жилой дом: стояки для питания квартир']]],['groupSpacing','Расстояние между кабелями/каналами IEC','touching','',[['touching','Касание / без зазора'],['1D','Один диаметр кабеля'],['0.125','0,125 м'],['0.25','0,25 м'],['0.5','0,5 м'],['1.0','1,0 м']]],['cableArrangement','Расположение одножильных кабелей IEC','','',[['flat','Плоско, в один ряд'],['trefoil','Треугольником / trefoil'],['horizontal','Разнос горизонтально'],['vertical','Разнос вертикально']]],['trayCount','Количество лотков/лестниц',1,'',[[1,'1 лоток'],[2,'2 лотка'],[3,'3 лотка'],[6,'6 лотков']]],['cablesPerTray','Число кабелей/цепей на лотке',1,'',[ [1,'1'],[2,'2'],[3,'3'],[4,'4'],[6,'6'],[9,'9'] ]],['trayType','Тип лотка IEC','ladder','',[['perforated','Перфорированный горизонтальный'],['vertical-perforated','Вертикальный перфорированный'],['unperforated','Неперфорированный'],['ladder','Лестничный/кронштейны']]],['thirdHarmonicPct','3-я гармоника тока, % от основной',0,'%'],['groupLayout','Схема группировки IEC','bunched','',[['bunched','Пучок / закрытый канал (консервативная таблица {{iec.b52_17.number}}, строка 1)'],['single-layer-wall','Один слой на стене/полу (строка 2)'],['single-layer-ceiling','Один слой под деревянным потолком (строка 3)'],['single-layer-perforated-tray','Один слой на перфорированном лотке (строка 4)'],['single-layer-ladder','Один слой на лестничном лотке/креплениях (строка 5)']]],['parallel','Параллельных проводников на фазу',1,''],['kt','Поправка температуры по применимой таблице',1,''],['kg','Поправка группировки по применимой таблице',1,''],['kother','Другой применимый коэффициент (если требуется)',1,''],['Ik','Ток КЗ в месте установки защиты для термической проверки кабеля',6,'кА'],['t','Время отключения защиты при этом токе КЗ',.2,'с'],['k','Коэффициент k: auto — по материалу/изоляции, число — вручную','auto','А·√с/мм²','t'],['ikSource','Происхождение тока КЗ','unspecified','',[['unspecified','Не указано (принято как допущение)'],['project','Проект'],['calculation','Расчёт'],['measurement','Измерение'],['passport','Паспорт / испытание'],['assumption','Допущение пользователя']]],['ikSourceNote','Документ / прибор / точка / дата для тока КЗ','','','t'],['tSource','Происхождение времени отключения','unspecified','',[['unspecified','Не указано (принято как допущение)'],['project','Проект'],['calculation','Расчёт'],['manufacturer_curve','Кривая изготовителя'],['measurement','Измерение'],['assumption','Допущение пользователя']]],['tSourceNote','Документ / кривая / прибор для времени отключения','','','t'],['kSource','Подтверждение коэффициента k','auto','',[['auto','Авто по материалу/изоляции (нормативная методика)'],['confirmed','Подтверждён для типа кабеля/изоляции'],['unspecified','Не подтверждён']]],['kSourceNote','Основание для коэффициента k','','','t']],
 show:{pueGroupLayout:{profile:['pue']},utilization:{profile:['pue'],field:'pueGroupLayout',equals:'single-layer'}},fn(v){if(v.calcMode==='estimate')return estimateCableSizingFull(v);const ikSourceValue=String(v.ikSource||'unspecified'),tSourceValue=String(v.tSource||'unspecified'),kSourceValue=String(v.kSource||'auto');if(!['unspecified','project','calculation','measurement','passport','assumption'].includes(ikSourceValue)||!['unspecified','project','calculation','manufacturer_curve','measurement','assumption'].includes(tSourceValue)||!['auto','confirmed','unspecified'].includes(kSourceValue))return[['Ошибка ввода','Выберите происхождение Iк, t и k из списков','','bad']];const blockGroup=String(v.blockGroup??'I').toUpperCase(),blockChannel=String(v.blockChannel??'1'),blockVoltageKv=String(v.blockVoltageKv??'10'),blockDailyLoad=String(v.blockDailyLoad??'1'),blockParallelDistance=String(v.blockParallelDistance??'none');if(!['I','II','III','IV','V','VI','VII','VIII','IX','X','XI'].includes(blockGroup)||!['1','2','3','4'].includes(blockChannel)||!['3','6','10'].includes(blockVoltageKv)||!['1','0.85','0.7'].includes(blockDailyLoad)||!['none','500','1000','1500','2000','2500','3000'].includes(blockParallelDistance))return[['Ошибка ввода','Проверьте параметры блока ПУЭ: группа I–XI, канал 1–4, напряжение 3/6/10 кВ, среднесуточная загрузка 1; 0,85 или 0,7, расстояние между параллельными блоками 500–3000 мм или один блок.','','bad']];v.xkm=v.xkm==null?0.08:Number(v.xkm);v.currentType=v.currentType||'ac';const objectType=String(v.objectType||'cable')==='wire'?'wire':'cable';const norm0=typeof window!=='undefined'?window.EANormative:(typeof globalThis!=='undefined'?globalThis.EANormative:null);const profile0=String(v.normProfile||'');const blocked0=profile0&&norm0&&norm0.installationProfiles&&norm0.installationProfiles[profile0]&&norm0.installationProfiles[profile0].blocked;if(blocked0)return[['Норматив для расчёта',profile0,''],['Статус','Для выбранного норматива таблицы не встроены в программу. Расчёт остановлен, чтобы не подставить данные другого стандарта.','','bad'],['Что сделать','Введите исходные данные вручную или выберите норматив с встроенными таблицами.','','warn']];const kRaw=String(v.k??'').trim().toLowerCase(),kIsAuto=kRaw===''||kRaw==='auto'||kRaw==='авто',kNumeric=kIsAuto?cableAutoKValue(v.mat,v.insulation):Number(v.k);const nums=[v.I,v.U,v.L,v.du,v.cos,v.xkm,v.ambientC,v.group,v.parallel,v.kt,v.kg,v.kother,v.Ik,v.t];if(!nums.every(Number.isFinite)||!Number.isFinite(kNumeric)||kNumeric<=0||v.I<0||v.U<=0||v.L<0||v.du<=0||v.cos<0||v.cos>1||v.xkm<0||v.group<1||v.parallel<1||!Number.isInteger(v.parallel)||v.kt<=0||v.kg<=0||v.kother<=0||v.Ik<0||v.Ik>200||v.t<=0||(Number(v.ph)===3&&v.currentType==='dc'))return[['Ошибка ввода','Проверьте единицы и диапазоны: ток нагрузки ≥ 0 А; напряжение > 0 В; длина ≥ 0 м; cosφ 0…1; число цепей/параллельных жил — положительное целое; коэффициенты, время и k > 0; ток КЗ должен быть в диапазоне 0…200 кА. Экстремальный ток КЗ отклонён — проверьте единицу (А или кА) и исходные данные.','','bad']];const utilizationRaw=v.utilization;
/* Коэффициент использования применяется только в профиле ПУЭ при однослойной
 * прокладке; в остальных случаях поле скрыто и не проверяется (п. 4.1 ТЗ). */
const utilizationActive=String(v.normProfile||'')==='pue'&&String(v.pueGroupLayout||'multilayer')==='single-layer';
if(utilizationActive&&utilizationRaw!==undefined&&utilizationRaw!==null&&utilizationRaw!==''&&(!Number.isFinite(Number(utilizationRaw))||Number(utilizationRaw)<=0||Number(utilizationRaw)>1))return[['Ошибка ввода','Коэффициент использования должен быть числом от 0 до 1 (доля фактической нагрузки от номинала).','','bad']];const hasIk=v.Ik>0;if(typeof window!=='undefined'&&window.EANormative&&window.EANormative.state.profile==='pue'){const code=String(v.normMethod||''),req=({'pue-air-single-core':1,'pue-air-two-core':2,'pue-ground-two-core':2,'pue-air-three-core':3,'pue-ground-three-core':3})[code],mat=String(v.mat||'cu')==='al'?'al':'cu',nCores=Number(v.cores),nLoaded=Number(v.loaded),multiCoreNeutral=nCores>=4&&nLoaded===3&&['pue-air-three-core','pue-ground-three-core','pue-tray-air'].includes(code),trayGroup=code==='pue-tray-air'&&(([1,2,3].includes(nCores)&&nLoaded<=nCores)||(nCores>=4&&nLoaded===3));if(req&&nCores!==req&&!multiCoreNeutral)return[['Проверка исходных данных',`Выбранная графа ПУЭ рассчитана на ${req} жил(ы). Для кабеля с четырьмя и более жилами и тремя нагруженными жилами выбирайте графу «3 жилы»${mat==='al'?'; для алюминиевого кабеля с пластмассовой изоляцией до 1 кВ применяется коэффициент 0,92 по примечанию к табл. {{pue.cableAl.number}}':' (примечание к табл. {{pue.cableCu.number}}: токи относятся к кабелям с нулевой жилой и без неё)'}.`,'','warn']];if(code==='pue-tray-air'&&!trayGroup)return[['Проверка исходных данных','Для лотка/короба по п. {{pue.bundles.number}}/{{pue.boxes.number}} ПУЭ поддерживается 1-, 2- или 3-жильная группа; для кабеля с четырьмя и более жилами и тремя нагруженными жилами — графа «3 жилы» (для алюминия коэффициент 0,92 по примечанию к табл. {{pue.cableAl.number}}).','','warn']];}if(typeof window!=='undefined'&&window.EANormative&&window.EANormative.state.profile==='iec'&&['F','G'].includes(String(v.normMethod||''))&&Number(v.cores)!==1)return[['Ошибка ввода','IEC F/G — это одножильные кабели. Установите «Число жил кабеля» = 1; число нагруженных проводников задаётся для всей цепи.','','bad']];variant=(typeof window!=='undefined'&&window.EANormative&&window.EANormative.state.profile==='iec'&&(v.normMethod||v.variant))?(()=>{const code=String(v.normMethod||v.variant);let method=null;if(code==='auto')method=v.install==='air'?'C':v.install==='pipe'?(/^(A1|A2|B1|B2)$/.test(v.method)?v.method:'B2'):v.install==='ground'?(/^(D1|D2)$/.test(v.method)?v.method:'D1'):v.install==='tray'?'E':v.method;else{const parts=code.split('-');method=parts.find(x=>/^(A1|A2|B1|B2|C|D1|D2|E|F|G)$/.test(x))||null;/* The live UI stores numeric IEC catalogue IDs. Resolve those IDs against the same catalogue shown to the user; only a single explicit reference method is accepted. Combined/qualified entries such as B1/B2† or C* stay unsupported until their conditions are resolved. */if(!method&&/^\d+$/.test(code)&&window.EAIecInstallationCatalog&&Array.isArray(window.EAIecInstallationCatalog.items)){const item=window.EAIecInstallationCatalog.items.find(q=>String(q.id)===code);if(item&&/^(A1|A2|B1|B2|C|D1|D2|E|F|G)$/.test(String(item.referenceMethod).trim()))method=String(item.referenceMethod).trim();}}method=method||'UNSUPPORTED';const trayCode=/^(30|31|32|33|34|35)(-|$)/.test(code)||(/^\d+$/.test(code)&&[30,31,32,33,34,35].includes(Number(code)));const trayType=/^30(?:-|$)/.test(code)?'unperforated':/^31(?:-|$)/.test(code)?'perforated':/^(32|33|34|35)(-|$)/.test(code)?'ladder':null;const groupLayout=/^30(?:-|$)/.test(code)?'single-layer-wall':/^31(?:-|$)/.test(code)?'single-layer-perforated-tray':/^(32|33|34|35)(-|$)/.test(code)?'single-layer-ladder':null;const groupSpacing=/spaced|single-perforatedFlatSpaced|single-verticalTrefoilSpaced|single-ladderTrefoilSpaced/i.test(code)?'spaced':/touch|trefoil/i.test(code)?'touching':null;const install=/^D[12]$/.test(method)?'ground':/^(A1|A2|B1|B2)$/.test(method)?'pipe':method==='C'?'air':/^[EFG]$/.test(method)?((trayCode||(code==='auto'&&v.install==='tray'))?'tray':'air'):v.install;return {method,install,code,trayType,groupLayout,groupSpacing,traySpecific:trayCode||(code==='auto'&&v.install==='tray')}})():null,method=(typeof window!=='undefined'&&window.EANormative&&['pue','nf'].includes(window.EANormative.state.profile))?String(v.normMethod||v.install||''):variant?variant.method:(v.install==='air'&&!/^C$/.test(v.method)?'C':v.install==='pipe'&&!/^(A1|A2|B1|B2)$/.test(v.method)?'B2':v.install==='ground'&&!/^(D1|D2)$/.test(v.method)?'D1':v.install==='tray'&&!/^[EFG]$/.test(v.method)?'E':v.method),install=(typeof window!=='undefined'&&window.EANormative&&window.EANormative.state.profile==='nf')?((window.EANormative.nfModeInfo?window.EANormative.nfModeInfo(String(v.normMethod||'')).install:'air')||'air'):(typeof window!=='undefined'&&window.EANormative&&window.EANormative.state.profile==='pue')?(({ 'pue-air-single-core':'air','pue-air-two-core':'air','pue-ground-two-core':'ground','pue-air-three-core':'air','pue-ground-three-core':'ground','pue-tray-air':'tray','tray':'tray','pipe':'pipe','parallel':'air'})[String(v.normMethod||'')]||v.install):variant?variant.install:v.install,exId=(typeof window!=='undefined'&&window.EANormative&&typeof window.EANormative.isExtraMethod==='function'&&window.EANormative.isExtraMethod(window.EANormative.state.profile,v.normMethod))?String(v.normMethod):'',exInstall=exId?window.EANormative.extraInstallFamily(window.EANormative.state.profile,exId):'',ctx={ph:Number(v.ph)===3?3:1,install:exInstall||install,installMethod:exId||method,coreCount:Number(v.cores),loadedConductors:(Number(v.thirdHarmonicPct||0)>0&&Number(v.loaded)===4&&window.EANormative&&window.EANormative.state.profile==='iec'?3:Number(v.loaded)),insulation:v.insulation,blockGroup,blockChannel:Number(blockChannel),blockVoltageKv:Number(blockVoltageKv),blockDailyLoad:Number(blockDailyLoad),blockParallelDistance,cableRatedVoltage:v.cableRatedVoltage,mineralSheathTempC:Number(v.mineralSheathTempC||70),mineralBareExposedTouch:v.mineralBareExposedTouch===true||v.mineralBareExposedTouch==='true',ambientC:v.ambientC,conductorTempC:(typeof window!=='undefined'&&window.EANormative&&window.EANormative.state&&window.EANormative.state.profile==='pue')?65:(v.insulation==='PVC'?70:90),soilResistivityKmw:Number(v.soilRho??2.5),soilInstallation:method==='D2'?'direct':'duct',conductors:Number(v.loaded)*Number(v.group)*Number(v.parallel),currentCarryingConductors:Number(v.loaded)*Number(v.group)*Number(v.parallel),circuits:Number(v.group)*Number(v.parallel),groupLayout:(variant&&variant.groupLayout)||v.groupLayout||'bunched',groupSpacing:(variant&&variant.groupSpacing)||v.groupSpacing||'touching',trayCount:Number(v.trayCount||1),cablesPerTray:Number(v.cablesPerTray||v.group||1),trayType:(variant&&variant.trayType)||v.trayType||'ladder',pueSoilRhoCm:Number(v.pueSoilRho??120),groundSpacingMm:Number(v.groundSpacing??100),cableType:((variant&&/F|G/.test(String(v.normMethod||v.variant)))?'single-core':'multicore'),singleCoreFreeAir:['free-air-single','free-air'].includes(String(v.normMethod||'')),cableArrangement:((variant&&/trefoil/.test(String(v.normMethod||v.variant)))?'trefoil':(variant&&/G-V/.test(String(v.normMethod||v.variant)))?'vertical':(variant&&/G-H/.test(String(v.normMethod||v.variant)))?'horizontal':(variant&&/F-touch/.test(String(v.normMethod||v.variant)))?'flat':String(v.cableArrangement||'touching'))},norm=typeof window!=='undefined'&&window.EANormative?window.EANormative:null,ampInfo=norm&&typeof norm.resolveAmpacityContext==='function'?norm.resolveAmpacityContext({...ctx,material:v.mat,objectType}):null,tab=ampInfo?ampInfo.ampacityMap:(norm?norm.ampacityTable(v.mat,ctx):null),origin=norm?norm.ampacityOrigin(v.mat,ctx):'unsupported',sections=Object.keys(tab||{}).map(Number).filter(x=>x>0).sort((a,b)=>a-b).filter(x=>{const list=ampInfo&&Array.isArray(ampInfo.sectionSeries)&&ampInfo.sectionSeries.length?ampInfo.sectionSeries:[1.5,2.5,4,6,10,16,25,35,50,70,95,120,150,185,240,300,400];return !list.length||list.includes(x)}),dry=!(v.normMethod||v.variant||v.install),parallel=v.parallel,autoCorr=(norm&&norm.state&&norm.state.profile==='iec')?(()=>{if(typeof norm.iecCorrectionFactors!=='function')return {tf:Number(v.kt),gf:Number(v.kg),sf:1,valid:true,source:'пользовательские значения (нормативный API не предоставлен тестовым адаптером)',reason:'',detail:null};const f=norm.iecCorrectionFactors({...ctx,nearestAmbient:true});if((['D1','D2'].includes(String(method).toUpperCase())||(['E','F'].includes(String(method).toUpperCase())&&ctx.install==='tray'))&&typeof norm.iecSpecialGroupingFactors==='function'){const sp=norm.iecSpecialGroupingFactors(ctx);return {tf:f.temperature,gf:sp.valid?sp.factor:null,sf:f.soil||1,valid:f.valid&&sp.valid,source:sp.source,reason:sp.reason||f.reason,detail:{temperature:f.temperature,grouping:sp.factor,soil:f.soil||1,source:sp.source,table:sp.table}}}return {tf:f.temperature,gf:f.grouping,sf:f.soil||1,valid:f.valid,source:f.source,reason:f.reason,detail:f}})():(norm&&norm.state&&norm.state.profile==='nf'&&typeof norm.nfCorrectionFactors==='function'?(()=>{const f=norm.nfCorrectionFactors({...ctx,material:v.mat,coreCount:Number(v.cores),loadedConductors:Number(v.loaded),circuits:Number(v.group),ambientC:Number(v.ambientC),insulation:v.insulation,cableType:ctx.cableType});return {tf:f.temperature,gf:f.grouping,sf:1,k1:f.k1,valid:f.valid,source:f.source,reason:f.reason,detail:f}})():(norm&&norm.state&&norm.state.profile==='pue'&&typeof norm.pueCorrectionFactors==='function'?(()=>{const f=norm.pueCorrectionFactors({...ctx,nearestAmbient:true,material:v.mat,coreCount:Number(v.cores),loadedConductors:Number(v.loaded),groupCount:Number(v.group),ambientC:Number(v.ambientC),groupLayout:ctx.groupLayout,pueGroupLayout:String(v.pueGroupLayout||'multilayer'),utilizationFactor:utilizationRaw,cableType:ctx.cableType});return {tf:f.temperature,gf:f.grouping, sf:f.soil||1,valid:f.valid&&f.groupingSupported,source:f.source,reason:f.reason,detail:f}})():{tf:Number(v.kt),gf:Number(v.kg),sf:1,valid:true,source:'пользовательские значения',reason:'',detail:null})),harmonic=(norm&&norm.state&&norm.state.profile==='iec'&&typeof norm.iecHarmonicFactors==='function'?norm.iecHarmonicFactors({thirdHarmonicPct:Number(v.thirdHarmonicPct||0),coreCount:Number(v.cores),loadedConductors:Number(v.loaded)}):{valid:Number(v.thirdHarmonicPct||0)===0,factor:1,basis:'line',neutralCurrentRatio:0,source:'не поддерживается выбранным профилем',reason:Number(v.thirdHarmonicPct||0)>0?'Для выбранного профиля гармонический коэффициент не реализован':''}),fac=(autoCorr.valid?autoCorr.tf*autoCorr.gf*autoCorr.sf*(autoCorr.k1==null?1:autoCorr.k1):0)*Number(v.kother)*(harmonic.valid?harmonic.factor:0),neutralCurrent=Number(v.I)*Number(harmonic.neutralCurrentRatio||0),designI=harmonic.valid&&harmonic.basis==='neutral'?Math.max(Number(v.I),neutralCurrent):Number(v.I),reqI=designI/parallel,condT=ampInfo&&ampInfo.deltaUTempBasis&&Number.isFinite(Number(ampInfo.deltaUTempBasis.conductorC))?Number(ampInfo.deltaUTempBasis.conductorC):(v.insulation==='PVC'?((norm&&norm.state&&norm.state.profile==='pue')?65:70):90),rho=earho(v.mat,condT),sin=Math.sqrt(Math.max(0,1-v.cos*v.cos)),kdrop=Number(v.ph)===3?Math.sqrt(3):2,results=[];const traceAll=[];if(dry)sections=ampInfo&&Array.isArray(ampInfo.sectionSeries)&&ampInfo.sectionSeries.length?ampInfo.sectionSeries:(objectType==='wire'?[1,1.2,1.5,2,2.5,3,4,5,6,8,10,16,25,35,50,70,95,120,150,185,240,300,400]:[1.5,2.5,4,6,10,16,25,35,50,70,95,120,150,185,240,300,400]);for(const S of sections){const base=tab&&tab[S],Iz=base==null?null:base*fac*parallel,drop=kdrop*reqI*v.L*(rho/S*((Number(v.ph)===3||v.currentType!=='dc')?v.cos:1)+((Number(v.ph)===3||v.currentType!=='dc')?Number(v.xkm||0)/1000*sin:0))/(v.U)*100,thermal=hasIk?(v.Ik*1000*Math.sqrt(v.t)<=kNumeric*S*parallel):null;traceAll.push({S,Iz,drop,thermal});if(dry){if(drop<=v.du&&(!hasIk||thermal)){results.push({S,base:null,Iz:null,drop,thermal});break}}else if(autoCorr.valid&&harmonic.valid&&Iz+1e-9>=designI&&drop<=v.du&&(!hasIk||thermal)){results.push({S,base,Iz,drop,thermal});break}}const methodCode=String(v.normMethod||''),methodLabel=(()=>{if(!v.normMethod)return '';const code=methodCode,cat=norm&&norm.state&&typeof norm.installationChoices==='function'?norm.installationChoices(norm.state.profile):null,hit=cat&&(cat.choices||[]).find(q=>String(q.id)===code);if(hit)return hit.short||hit.label;const fb={'pue-air-single-core':'Табл. {{pue.cableCu.number}}/{{pue.cableAl.number}} — «одножильный кабель в воздухе» (токовая графа 1)','pue-air-two-core':'Табл. {{pue.cableCu.number}}/{{pue.cableAl.number}} — «двухжильный кабель в воздухе» (токовая графа 2)','pue-ground-two-core':'Табл. {{pue.cableCu.number}}/{{pue.cableAl.number}} — «двухжильный кабель в земле» (токовая графа 3)','pue-air-three-core':'Табл. {{pue.cableCu.number}}/{{pue.cableAl.number}} — «трёхжильный кабель в воздухе» (токовая графа 4)','pue-ground-three-core':'Табл. {{pue.cableCu.number}}/{{pue.cableAl.number}} — «трёхжильный кабель в земле» (токовая графа 5)','pue-tray-air':'Кабель в лотке/коробе, однорядно'};return fb[code]||code})(),profileId=norm&&norm.state?norm.state.profile:'',activeTableRef=ampInfo&&ampInfo.tableRef?ampInfo.tableRef:(profileId==='pue'?'активная токовая таблица ПУЭ':'активная токовая таблица'),isGroundInstall=install==='ground'||/ground/i.test(String(v.normMethod||'')),isBoxGrouping=install==='tray'||/tray|box/i.test(String(v.normMethod||'')),groupingLabel=profileId==='pue'?(isGroundInstall?'Поправка группировки по ПУЭ (табл. {{pue.groundGrouping.number}}; грунт — табл. {{pue.soilResistivity.number}})':isBoxGrouping?'Поправка группировки по ПУЭ (однорядно — как в воздухе, п. {{pue.boxes.number}}; короба — табл. {{pue.grouping.number}}, п. {{pue.boxes.number}}; п. {{pue.bundles.number}} — пучки проводов в трубах/лотках, 0,68/0,63/0,6 (только для проводов); кабели пучками — как в воздухе без этих коэффициентов)':'Поправка группировки по ПУЭ (одиночная цепь; группы: однорядно — как в воздухе, п. {{pue.boxes.number}}; короба — табл. {{pue.grouping.number}}, п. {{pue.boxes.number}}; п. {{pue.bundles.number}} — пучки проводов в трубах/лотках, 0,68/0,63/0,6 (только для проводов); кабели пучками — как в воздухе без этих коэффициентов; табл. {{pue.groundGrouping.number}} — в земле)'):`Поправка группировки по ${profileId==='iec'?'IEC {{iec.b52_17.number}}':profileId==='nf'?'NF C 15-100 табл. 52N/52R':'—'}`,soilLabel=profileId==='pue'?'Поправка теплового сопротивления грунта по ПУЭ табл. {{pue.soilResistivity.number}}':profileId==='iec'?'Поправка теплового сопротивления грунта IEC {{iec.b52_16.number}}':'Поправка теплового сопротивления грунта',dropTempNote=condT===90?'максимальная температура жилы XLPE/EPR':profileId==='pue'?'температура жилы по ПУЭ для ПВХ':profileId==='iec'&&condT===70?'максимальная температура жилы ПВХ':'рабочая температура жилы',voltageDropModel=(Number(v.ph)===3||v.currentType!=='dc')?`AC: R·cosφ + X·sinφ; R приведено к ${condT} °C (${dropTempNote}) — консервативно`:`DC: только активное сопротивление; R приведено к ${condT} °C (${dropTempNote}) — консервативно`,ampacityTempBase=ampInfo&&ampInfo.temperatureBasis&&ampInfo.temperatureBasis.conductorTempC!=null?Number(ampInfo.temperatureBasis.conductorTempC):65,tempBasesNotice=String(v.normMethod||'')==='pue-block-10kv'?`Для ΔU — ${condT} °C (${dropTempNote}); токовая таблица блока ПУЭ п. {{pue.blockCablesClause.number}} (I = a·b·c·I0) использует коэффициенты a, b и c и не дополняется температурной поправкой табл. {{pue.tempCorrection.number}}.`:profileId==='pue'?(Math.abs(condT-ampacityTempBase)<1e-9?`Для ΔU — температура жилы по ПУЭ для ПВХ (${condT} °C); для токовой таблицы ${activeTableRef} и температурной поправки — та же база ПУЭ ${ampacityTempBase} °C (жилы ${ampacityTempBase} °C). Базы проверок совпадают.`:`Для ΔU — максимальная температура изоляции (${condT} °C); для токовой таблицы ${activeTableRef} и температурной поправки — база ПУЭ ${ampacityTempBase} °C (жилы ${ampacityTempBase} °C). Это разные консервативные базы разных проверок одного расчёта.`):`Для ΔU — ${condT} °C (${dropTempNote}); токовая таблица использует собственную базу температуры жилы.`,kSourceLabel=kIsAuto?`Авто по материалу/изоляции: ${v.mat==='al'?'алюминий':'медь'}, ${v.insulation||'XLPE'} → ${kNumeric} А·√с/мм²`:'Введено вручную';const rows=[...(v.normMethod?[['Выбранный способ прокладки по нормативу',methodLabel||v.normMethod,'']]:[]),...(norm&&norm.state&&norm.state.profile==='iec'&&v.variant?[['Выбранный вариант прокладки IEC',v.variant,'']]:[]),...(norm&&norm.state&&norm.state.profile==='iec'&&!v.variant&&install?[['Применённый метод IEC',method,'']]:[]),['Активный нормативный профиль',norm&&norm.state?norm.state.profile:'не доступен',''],...(hasIk?[['Коэффициент k для термической проверки',kNumeric,'А·√с/мм²'],['Источник k',kSourceLabel,'']]:[]),...(!dry?[ROW.source('Источник таблицы допустимого тока',ampInfo?ampInfo.sourceLabel:(norm?norm.ampacitySourceLabel({...ctx,material:v.mat,conductorTemp:Number(v.conductorTemp||75),coreCount:Number(v.cores),loadedConductors:Number(ctx.loadedConductors)}):'Нормативный модуль недоступен'),'','cable.source.ampacity_table',{},origin==='unsupported'?'bad':'ok')]:[]),...(!dry&&origin==='extra-table'?(()=>{const st=norm.extraReviewStatus?norm.extraReviewStatus(v.mat,ctx):{confirmed:true,text:'Значения таблицы'};return [['Статус данных',st.text,'','ok']]})():[]),...(norm&&norm.state&&['iec','pue','nf'].includes(norm.state.profile)?[[`Поправка температуры по ${norm.state.profile==='iec'?'IEC {{iec.b52_14.number}}/{{iec.b52_15.number}}':norm.state.profile==='nf'?'NF C 15-100 табл. 52K/52L':norm.state.profile==='pue'?'ПУЭ табл. {{pue.tempCorrection.number}}':'—'}`,autoCorr.valid?autoCorr.tf:'не рассчитана','',autoCorr.valid?'ok':'bad'],...(norm.state.profile==='pue'&&autoCorr.detail&&autoCorr.detail.temperatureAssumption?[['Пояснение к температурной поправке ПУЭ',autoCorr.detail.temperatureAssumption,'']]:[]),[groupingLabel,autoCorr.valid?autoCorr.gf:'не рассчитана','',autoCorr.valid?'ok':'bad'],...(install==='ground'?[[soilLabel,autoCorr.valid?autoCorr.sf:'не рассчитана','',autoCorr.valid?'ok':'bad']]:[]),...(norm&&norm.state&&norm.state.profile==='nf'&&autoCorr.k1!=null&&autoCorr.k1!==1?[['Коэффициент режима прокладки k1 (NF C 15-100 табл. 52G)',autoCorr.k1,'']]:[]),['Источник матрицы коэффициентов',autoCorr.source||'не указан',''],...(autoCorr.reason?[['Причина ограничения',autoCorr.reason,'','warn']]:[]),['Прочий коэффициент пользователя',v.kother,''],...(Number(v.thirdHarmonicPct||0)>0?[['Гармоники / IEC Table E.52.1',harmonic.valid?`${harmonic.factor} ×; выбор по ${harmonic.basis==='neutral'?'нейтральному току':'току фазного проводника'}; расчётный нейтральный ток ≈ ${neutralCurrent.toFixed(2)} А`:harmonic.reason,'',harmonic.valid?'warn':'bad']]:[])]:[['Поправочные коэффициенты (пользовательские)',`${v.kt} × ${v.kg} × ${v.kother}`,'','warn']]),...(fac!==1?[['Итоговый коэффициент',fac,'']]:[]),['Параллельные проводники на фазу',parallel,'шт'],...(parallel>1?[['Условия параллельных проводников','Предполагаются одинаковые материал, сечение, длина, трасса, оконцевание и равномерное распределение тока (нагрузки и КЗ) между параллельными проводниками; ΔU и допустимый ток пересчитаны на один проводник, термическая стойкость проверена с множителем n. Проверка взаимного нагрева/расстояний остаётся обязательной.','', 'warn']]:[]),['Расчётный ток на один параллельный проводник',reqI,'А']];if(results.length){const x=results[0],minHeating=dry?null:traceAll.find(c=>autoCorr.valid&&harmonic.valid&&c.Iz!=null&&c.Iz+1e-9>=designI),minDrop=traceAll.find(c=>c.drop<=v.du),minThermal=hasIk?traceAll.find(c=>c.thermal===true):null,smaller=traceAll.filter(c=>c.S<x.S),nearest=smaller.slice(-3),rejectedText=nearest.map(c=>{const fails=[];if(!dry){if(c.Iz==null||!autoCorr.valid||!harmonic.valid)fails.push('допустимый ток не подтверждён таблицей/поправками');else if(c.Iz+1e-9<designI)fails.push(`Iz = ${fm(c.Iz,2)} А < ${fm(designI,2)} А (${marginText(c.Iz,designI,'min')})`)}if(c.drop>v.du)fails.push(`ΔU = ${fm(c.drop,2)} % > ${fm(v.du,2)} % (${marginText(c.drop,v.du,'max')})`);if(hasIk&&!c.thermal)fails.push(`I·√t > k·S·n при S = ${fm(c.S,2)} мм²`);return `${fm(c.S,2)} мм² — ${fails.join(', ')}`}).join('; ')+(smaller.length>nearest.length?`; ещё меньших сечений: ${smaller.length-nearest.length}`:''),minima=dry?`по ΔU — ${minDrop?fm(minDrop.S,2)+' мм²':'не найден'}${hasIk?`, по термической стойкости — ${minThermal?fm(minThermal.S,2)+' мм²':'не найден'}`:''}; длительно допустимый ток не проверялся (способ прокладки не выбран)`:`по длительно допустимому току — ${minHeating?fm(minHeating.S,2)+' мм²':'не найден'}, по ΔU — ${minDrop?fm(minDrop.S,2)+' мм²':'не найден'}${hasIk?`, по термической стойкости — ${minThermal?fm(minThermal.S,2)+' мм²':'не найден'}`:''}`,reason=`Принято ${fm(x.S,2)} мм² (${minima}; определяет наибольшее из минимальных сечений; ΔU ${fm(x.drop,2)} % ≤ ${fm(v.du,2)} % — ${marginText(x.drop,v.du,'max')}). ${rejectedText?`Меньшие сечения не прошли: ${rejectedText}.`:'Меньшие сечения отсутствуют в доступном диапазоне или не прошли проверку.'}`;rows.push(['Минимальное сечение по расчёту',x.S,'мм²'],...(dry?[]:[['Базовый допустимый ток цепи/кабеля по таблице',x.base,'А'],['Допустимый ток после коэффициентов и параллельных жил',x.Iz,'А']]),['Расчётное падение напряжения',x.drop,'%',x.drop<=v.du?'ok':'bad'],['Модель падения напряжения',voltageDropModel,''],['Температурные базы проверок',tempBasesNotice,''],['Принятое реактивное сопротивление X (ввод)',fm(((Number(v.ph)===3||v.currentType!=='dc')?Number(v.xkm||0):0),4),'Ом/км'],['Термическая стойкость I·√t ≤ k·S·n',x.thermal===null?'Не проверена: ток КЗ не задан':x.thermal?'Выполняется':'Не выполняется','',x.thermal===null?'warn':x.thermal?'ok':'bad'],...(dry?[]:[['Минимальное сечение по длительно допустимому току',minHeating?minHeating.S:'не найдено','мм²'],['Минимальное сечение по падению напряжения',minDrop?minDrop.S:'не найдено','мм²']]),...(hasIk?[['Минимальное сечение по термической стойкости КЗ',minThermal?minThermal.S:'не найдено','мм²']]:[]),['Причина выбора сечения',reason,'','ok'],...(ampInfo&&ampInfo.transferToCable?(()=>{const airMethod=Number(v.cores)===1?'pue-air-single-core':Number(v.cores)===2?'pue-air-two-core':'pue-air-three-core',airTab=norm&&typeof norm.ampacityTable==='function'?norm.ampacityTable(v.mat,{...ctx,install:'air',installMethod:airMethod}):null,airVal=airTab?(airTab[String(x.S)]??airTab[x.S]):null,transferInfo=norm&&typeof norm.resolveAmpacityContext==='function'?norm.resolveAmpacityContext({...ctx,material:v.mat,objectType,coreCount:Number(v.cores),selectedSection:x.S,baseCurrent:x.base,airCurrent:airVal}):null;return transferInfo&&Array.isArray(transferInfo.assumptionRows)?transferInfo.assumptionRows:[];})():[]))}else if(dry)rows.push(['Сухой расчёт',(hasIk?'Не найдено сечение, удовлетворяющее проверкам падения напряжения и термической стойкости. Проверка допустимого тока не выполнялась, поскольку способ прокладки не выбран.':'Не найдено сечение по проверке падения напряжения. Ток КЗ не задан, поэтому термическая стойкость не проверялась; допустимый ток по таблице также не подтверждён, поскольку способ прокладки не выбран.'),'','warn']);else if(Number(v.thirdHarmonicPct||0)>0&&!harmonic.valid)rows.push(['Подбор сечения',`Нормативный подбор заблокирован: ${harmonic.reason}`,'','bad']);else if(Number(v.thirdHarmonicPct||0)>0)rows.push(['Подбор сечения','Сечение не найдено с учётом гармонической поправки и выбранных проверок.','','bad']);else if(!autoCorr.valid)rows.push(['Подбор сечения',norm&&norm.state&&norm.state.profile==='pue'?(autoCorr.reason||'Для выбранной температуры/группировки нет точной поправки ПУЭ. Выберите температуру из табл. {{pue.tempCorrection.number}} с шагом 5 °C и проверьте способ прокладки: для коробов — п. {{pue.bundles.number}}/{{pue.boxes.number}} и табл. {{pue.grouping.number}}, для земли — табл. {{pue.groundGrouping.number}}.'):'Нет расчёта: температура вне диапазона встроенной таблицы поправок либо точная матрица условий отсутствует. Экстраполяция запрещена.','','warn']);else if(origin==='unsupported'){let alternatives=[];if(norm&&norm.state&&norm.state.profile==='iec'&&typeof window!=='undefined'&&window.EAIecInstallationCatalog){const allowed=install==='ground'?['D1','D2']:install==='pipe'?['A1','A2','B1','B2']:['C'];alternatives=window.EAIecInstallationCatalog.items.filter(q=>allowed.includes(String(q.referenceMethod).trim())&&['A1','A2','B1','B2','C','D1','D2'].includes(String(q.referenceMethod).trim())).slice(0,3).map(q=>`${q.id}: ${q.description} (${q.referenceMethod})`)}const drySections=[1.5,2.5,4,6,10,16,25,35,50,70,95,120,150,185,240,300,400],dryCandidates=drySections.map(S=>{const drop=kdrop*reqI*v.L*rho/S*(Number(v.ph)===3?v.cos:1)/(v.U)*100,thermal=hasIk?(v.Ik*1000*Math.sqrt(v.t)<=kNumeric*S*parallel):null;return {S,drop,thermal,pass:drop<=v.du&&(!hasIk||thermal)}}),dryPick=dryCandidates.find(x=>x.pass),dryNear=dryPick||dryCandidates.sort((a,b)=>((a.drop>v.du?1:0)+(!a.thermal?1:0))-((b.drop>v.du?1:0)+(!b.thermal?1:0))||Number(b.thermal===true)-Number(a.thermal===true)||Number(a.drop>v.du)-Number(b.drop>v.du)||b.S-a.S)[0];if(dryNear)rows.push(['Предварительное сечение без таблицы допустимого тока',dryNear.S,'мм²',dryPick?'warn':'bad'],['Падение напряжения (предварительно)',dryNear.drop,'%',dryNear.drop<=v.du?'ok':'bad'],['Термическая стойкость I·√t ≤ k·S·n',dryNear.thermal===null?'Не проверена: ток КЗ не задан':dryNear.thermal?'Выполняется':'Не выполняется','',dryNear.thermal===null?'warn':dryNear.thermal?'ok':'bad']);rows.push(['Проверка допустимого тока',`Не подтверждена: для профиля ${norm&&norm.state?norm.state.profile:'норматива'} не найдена таблица для выбранной конструкции. Это не мешает предварительно оценить падение напряжения и стойкость при КЗ, но допустимый длительный ток пока не подтверждён. Совет: выберите ближайший поддерживаемый способ прокладки в активной норме либо сохраните предварительное сечение и сверьте его с таблицей для фактической конструкции кабеля.` ,'','warn']);if(alternatives.length)rows.push(['Близкие варианты каталога IEC',alternatives.join('; '),'','warn']);const profileSuggestions=norm&&norm.state&&typeof norm.recommendCableAlternatives==='function'?norm.recommendCableAlternatives({...ctx,install,installMethod:method},norm.state.profile):[];if(profileSuggestions.length)rows.push(['Ближайшие варианты в активной норме',profileSuggestions.map(x=>`${x.label} — ${x.note}`).join('; '),'','warn']);}else {const near=sections.map(S=>{const base=tab&&tab[S],Iz=base==null?null:base*fac*parallel,drop=kdrop*reqI*v.L*rho/S*(Number(v.ph)===3?v.cos:1)/(v.U)*100,thermal=v.Ik*1000*Math.sqrt(v.t)<=kNumeric*S*parallel;const failed=(Iz==null||Iz+1e-9<v.I?1:0)+(drop>v.du?1:0)+(!thermal?1:0);return {S,Iz,drop,thermal,failed}}).sort((a,b)=>a.failed-b.failed||Number(b.thermal)-Number(a.thermal)||Number(a.drop>v.du)-Number(b.drop>v.du)||b.S-a.S).slice(0,3);rows.push(['Подбор сечения','Подходящего сечения по всем трём проверкам нет. Ближайшие варианты из имеющейся таблицы: '+near.map(x=>`${x.S} мм² (ток ${x.Iz==null?'—':x.Iz.toFixed(1)+' А'}, падение ${x.drop.toFixed(2)}%, термостойкость ${x.thermal?'да':'нет'})`).join('; '),'','warn']);}if(dry)rows.push(ROW.limitation('Проверка длительно допустимого тока','Не выполнялась: способ прокладки не выбран','','cable.limitation.ampacity_unchecked',{limitationText:'не проверен длительно допустимый ток (не выбран способ прокладки)'}),...(!hasIk?[['Статус термической проверки','Не выполнена: ток КЗ не задан. Подбор предварительный и не подтверждён по термической стойкости.','','warn']]:[]));else rows.push(ROW.note('Нормативная проверка',origin==='unsupported'?'Не выполнена: нет таблицы для выбранных условий':(!autoCorr.valid?'Не выполнена: температура вне диапазона таблицы поправок':`Расчёт выполнен по встроенной таблице и поправкам${Number(v.group)>1?'; подтвердите схему группировки':''}`),'','cable.note.normative_check'),...(!hasIk?[['Статус термической проверки','Не выполнена: ток КЗ не задан. Итоговый подбор не подтверждён по всем критериям.','','warn']]:[]));if(hasIk){const tSec=Number(v.t),outsideAd=tSec<0.1-1e-9||tSec>5+1e-9;if(outsideAd)rows.push(ROW.limitation('Применимость адиабатической формулы',`Время отключения ${fm(tSec,2)} с выходит за диапазон применимости адиабатической формулы (примерно 0,1–5 с); результат не подтверждён без проверки по времятоковой характеристике/кривым I²t производителя (при необходимости — по ГОСТ Р МЭК 60949-2009).`,'','thermal.adiabatic_range',{limitationText:'адиабатическая формула вне диапазона'}));rows.push(ROW.note('Примечание по термической проверке',`Адиабатическая формула I·√t ≤ k·S корректна для времени отключения примерно 0,1–5 с (текущее t = ${fm(tSec,2)} с). Для токоограничивающих автоматов реальная пропускаемая энергия I²t по кривым производителя может быть меньше I²t ожидаемого тока КЗ; проверка по I²t производителя может допустить меньшее сечение.`,'','thermal.adiabatic_note'));}
  const ikNote=String(v.ikSourceNote||'').trim(),tNote=String(v.tSourceNote||'').trim(),kNote=String(v.kSourceNote||'').trim();
  const sourceNames={unspecified:'не указано — принято как допущение',project:'проект',calculation:'расчёт',measurement:'измерение',passport:'паспорт / испытание',assumption:'допущение пользователя'};
  const tSourceNames={unspecified:'не указано — принято как допущение',project:'проект',calculation:'расчёт',manufacturer_curve:'кривая изготовителя',measurement:'измерение',assumption:'допущение пользователя'};
  const kSourceNames={auto:'авто по материалу/изоляции (нормативная методика)',confirmed:'подтверждён для типа кабеля/изоляции',unspecified:'не подтверждён'};
  const ikNeedsNote=ikSourceValue==='measurement'||ikSourceValue==='passport',tNeedsNote=tSourceValue==='manufacturer_curve'||tSourceValue==='measurement'||tSourceValue==='passport';
  const ikProv=`Iк = ${fm(v.Ik,2)} кА — ${sourceNames[ikSourceValue]}${ikNote?` (${ikNote})`:''}${ikNeedsNote&&!ikNote?'; укажите прибор/точку/дату или документ':''}`;
  const tProv=`t = ${fm(v.t,2)} с — ${tSourceNames[tSourceValue]}${tNote?` (${tNote})`:''}${tNeedsNote&&!tNote?'; укажите документ/кривую/прибор':''}`;
  const kDesc=kIsAuto?(kSourceValue==='confirmed'?'авто по материалу/изоляции, подтверждён для типа кабеля/изоляции':kSourceNames[kSourceValue]):(kSourceValue==='confirmed'?'введено вручную, подтверждено':`введено вручную, ${kSourceNames[kSourceValue]}`);
  const kProv=`k = ${fm(kNumeric,2)} А·√с/мм² — ${kDesc}${kNote?` (${kNote})`:''}`;
  const provStatus=(ikSourceValue==='unspecified'||ikSourceValue==='assumption'||(ikNeedsNote&&!ikNote)||tSourceValue==='unspecified'||tSourceValue==='assumption'||(tNeedsNote&&!tNote)||kSourceValue!=='confirmed')?'warn':'ok';
  if(hasIk)rows.push(ROW.note('Происхождение исходных данных',`${ikProv}; ${tProv}; ${kProv}. Термическая проверка относится к току КЗ в месте установки защиты, а не к току КЗ в удалённой точке петли.`,'','cable.sizing.provenance',{},provStatus));
  return rows},th:'Кандидат выбирается только среди сечений, присутствующих в таблице активного нормативного профиля. Iz = Iz,табл × kt × kg × kother × число параллельных проводников. Падение напряжения рассчитано по упрощённой активной модели; для точного AC-расчёта добавьте реактивное сопротивление производителя. Термическая проверка: Ik·√t ≤ k·S·n. Этот инструмент не подменяет полный расчёт по выбранному нормативу; при отсутствии применимой таблицы результат явно отмечается как непроверенный.',t:[[{I:32,U:400,L:40,du:3,cos:.9,mat:'cu',install:'air',method:'C',cores:3,loaded:3,insulation:'PVC',ambientC:30,group:1,parallel:1,kt:1,kg:1,kother:1,Ik:6,t:.2,k:115},0,'не доступен'] ]},
{id:'lightning_protection_screen',adv:["sepC3Case","sepC4Pos","sepC4L","sepC4H2","sepC4H3","sepC4H4","sepC5Paths","sepC5Joints","sepC5Pos"],s:'prot',w:1,n:'Молниезащита: предварительная геометрическая оценка',y:'молниезащита молниеприёмник система молниезащиты IEC 62305 катящийся шар радиус защитная зона сетка молния разделительное расстояние ki kc km изоляция токоотвод',m:METHODS.lightning_protection_screen,show:{h:{field:'method',equals:'sphere'},offset:{field:'method',equals:'sphere'},areaL:{field:'method',in:['sphere','mesh']},areaW:{field:'method',in:['sphere','mesh']},downStep:{field:'method',in:['sphere','mesh']},sepL:{field:'method',equals:'separation'},sepKm:{field:'method',equals:'separation'},sepMode:{field:'method',equals:'separation'},sepDowns:{field:'method',equals:'separation'},sepC:[{field:'method',equals:'separation'},{field:'sepMode',in:['c1','c2','c3','c4']}],sepH:[{field:'method',equals:'separation'},{field:'sepMode',in:['c1','c2','c3','c4']}],sepC3Case:[{field:'method',equals:'separation'},{field:'sepMode',equals:'c3'}],sepC4Pos:[{field:'method',equals:'separation'},{field:'sepMode',equals:'c4'}],sepC4L:[{field:'method',equals:'separation'},{field:'sepMode',equals:'c4'}],sepC4H2:[{field:'method',equals:'separation'},{field:'sepMode',equals:'c4'},{field:'sepC4Pos',equals:'f'}],sepC4H3:[{field:'method',equals:'separation'},{field:'sepMode',equals:'c4'},{field:'sepC4Pos',equals:'g'}],sepC4H4:[{field:'method',equals:'separation'},{field:'sepMode',equals:'c4'},{field:'sepC4Pos',equals:'g'}],sepC5Paths:[{field:'method',equals:'separation'},{field:'sepMode',equals:'c5'}],sepC5Joints:[{field:'method',equals:'separation'},{field:'sepMode',equals:'c5'}],sepC5Pos:[{field:'method',equals:'separation'},{field:'sepMode',equals:'c5'}]},f:[['class','Класс LPS по IEC 62305','III','',[['I','I'],['II','II'],['III','III'],['IV','IV']]],['method','Метод оценки','sphere','',[['sphere','Метод катящегося шара'],['mesh','Сетчатый молниеприёмник'],['separation','Разделительное расстояние s (ГОСТ Р 59789-2021, 6.3)']]],['h','Высота расчётной точки над плоскостью молниеприёмников',5,'м'],['offset','Горизонтальное расстояние до точки',4,'м'],['areaL','Длина зоны кровли',20,'м'],['areaW','Ширина зоны кровли',10,'м'],['downStep','Максимальный шаг между спусками (по проектному критерию)',10,'м'],['sepL','Длина l вдоль молниеприёмника/токоотвода до ближайшей точки уравнивания потенциалов',10,'м'],['sepKm','Материал изоляции (таблица 11)', 'air','',[['air','Воздух — km = 1'],['solid','Бетон, кирпич, древесина — km = 0,5']]],['sepMode','Расчёт kc по разделу 6.3.2 / приложению C','simplified','',[['simplified','Упрощённый подход 6.3.2 — таблица 12'],['c1','Приложение C, C.1 — проводная (тросовая) молниеприёмка'],['c2','Приложение C, C.2 — система множественных токоотводов (n ≥ 4)'],['c3','Приложение C, C.3 — наклонная крыша, молниеприёмник на коньке (таблица C.1)'],['c4','Приложение C, C.4 — кольцевые проводники на уровнях'],['c5','Приложение C, C.5 — молниеприёмная сетка']]],['sepDowns','Число токоотводов n (таблица 12 / приложение C)',2,'шт'],['sepC','Расстояние c (пролёт / шаг между токоотводами)',10,'м'],['sepH','Высота h / шаг между кольцевыми проводниками h₁',10,'м'],['sepC3Case','Схема по рисунку C.3 / таблице C.1 (строка сверху вниз)',1,'',[[1,'C.3-1 — схема 1'],[2,'C.3-2 — схема 2'],[3,'C.3-3 — схема 3'],[4,'C.3-4 — схема 4'],[5,'C.3-5 — схема 5'],[6,'C.3-6 — схема 6'],[7,'C.3-7 — схема 7'],[8,'C.3-8 — схема 8'],[9,'C.3-9 — схема 9'],[10,'C.3-10 — схема 10'],[11,'C.3-11 — схема 11'],[12,'C.3-12 — схема 12']]],['sepC4Pos','Позиция точки в схеме C.4','a','',[['a','da — ниже первого уровня'],['b','db — ниже второго уровня'],['c','dc — ниже третьего уровня'],['e','de — ниже четвёртого уровня'],['f','df — между уровнями 1 и 2'],['g','dg — между уровнями 2 и 4']]],['sepC4L','Высота l от точки до ближайшей точки уравнивания потенциалов',5,'м'],['sepC4H2','Шаг h₂ между кольцевыми проводниками',4,'м'],['sepC4H3','Шаг h₃ между кольцевыми проводниками',4,'м'],['sepC4H4','Шаг h₄ между кольцевыми проводниками',4,'м'],['sepC5Paths','Число путей тока в точке удара p',4,'шт'],['sepC5Joints','Число дополнительных узлов сетки до края кровли j',1,'шт'],['sepC5Pos','Точка определения kc в схеме C.5','down','',[['edge','Край кровли'],['down','Токоотвод']]]],fn(v){const L=standardRules('pue','lightning')||{},method=String(v.method||'sphere');
  if(method==='separation'){
   const cls=String(v.class||'III');const ki=Number((L.ki||{})[cls]);
   if(!Number.isFinite(ki))return[['Ошибка','Выберите класс СМ3 I–IV','','bad']];
   const sepL=Number(v.sepL),sepDowns=Number(v.sepDowns),km=v.sepKm==='solid'?Number((L.km||{}).solid):v.sepKm==='air'?Number((L.km||{}).air):null;
   if(!Number.isFinite(sepL)||sepL<0||!Number.isInteger(sepDowns)||sepDowns<1||km==null)return[['Ошибка','Длина l ≥ 0; число токоотводов — целое ≥ 1; выберите материал изоляции','','bad']];
   const sepMode=String(v.sepMode||'simplified'),base=[['Класс системы молниезащиты',cls,'LPS'],['Коэффициент ki по таблице 10 ГОСТ Р 59789-2021',ki,''],['Коэффициент km по таблице 11',km,'']];
   const commonLimit='При железобетонном или металлическом каркасе с электрической непрерывностью разделительное расстояние не требуется. Если сопротивление соседних заземлителей отличается более чем в два раза, принимают kc=1. Проверьте фактическое расстояние и трассу.';
   const conclude=(rows,kc,formula,limit)=>[...rows,['Длина l до ближайшей точки уравнивания потенциалов',sepL,'м'],['Требуемое разделительное расстояние s = ki·kc·l/km',ki*kc*sepL/km,'м','ok'],['Формула',formula,'',''],['Ограничение',limit,'','warn'],...CM.methodRows(METHODS.lightning_protection_screen_separation),...CM.conclusion('preliminary','предварительная оценка разделительного расстояния: проверка фактической трассы и условий заземления не выполняется')];
   if(sepMode==='simplified'){
    const kcr=L.kc||{},kc=sepDowns>=3?Number(kcr.threePlus):sepDowns===2?Number(kcr.two):Number(kcr.one);
    return [...base,['Число токоотводов n',sepDowns,'шт'],['Коэффициент kc по таблице 12',kc,''],['Длина l до ближайшей точки уравнивания потенциалов',sepL,'м'],['Требуемое разделительное расстояние s = ki·kc·l/km',ki*kc*sepL/km,'м','ok'],['Формула','s = ki·kc·l/km — ГОСТ Р 59789-2021 (МЭК 62305-3:2010, MOD), 6.3.1, формула (4); ki — таблица 10, km — таблица 11, kc — таблица 12. Для одного токоотвода kc=1 (только изолированная СМ3); при n=2 — 0,66; при n≥3 — 0,44.','',''],['Ограничение','Упрощённый подход 6.3.2 (таблица 12); для уточнённого kc выберите схему по приложению C (C.1–C.5). '+commonLimit,'','warn'],...CM.methodRows(METHODS.lightning_protection_screen_separation),...CM.conclusion('preliminary','предварительная оценка разделительного расстояния: проверка фактической трассы и условий заземления не выполняется')];
   }
   const annex=L.kcAnnexC||{};
   if(sepMode==='c1'){
    const c=Number(v.sepC),h=Number(v.sepH);
    if(!Number.isFinite(c)||c<=0||!Number.isFinite(h)||h<=0)return[['Ошибка','Для схемы C.1 задайте c > 0 и h > 0','','bad']];
    const kc=(h+c)/(2*h+c);
    return conclude([...base,['Схема приложения C','C.1 — проводная (тросовая) молниеприёмка (рисунок C.1)',''],['Пролёт c',c,'м'],['Высота h',h,'м'],['Коэффициент kc по формуле (C.1)',kc,'']],kc,'kc = (h + c)/(2h + c) — ГОСТ Р 59789-2021, приложение C, рисунок C.1, формула (C.1); IEC 62305-3:2010, Annex C, Figure C.1. s = ki·kc·l/km — 6.3.1, формула (4).',commonLimit);
   }
   if(sepMode==='c2'){
    const c=Number(v.sepC),h=Number(v.sepH),cc=annex.c2||{};
    const nMin=Number(cc.nMin??4),cMin=Number(cc.cMinM??3),cMax=Number(cc.cMaxM??20),hMin=Number(cc.hMinM??3),hMax=Number(cc.hMaxM??20);
    if(sepDowns<nMin)return[['Ошибка',`Схема C.2 применима при n ≥ ${nMin}; введено n = ${sepDowns}`,'','bad']];
    if(!Number.isFinite(c)||!Number.isFinite(h)||c<cMin||c>cMax||h<hMin||h>hMax)return[['Ошибка',`Для схемы C.2 c и h должны быть в диапазоне ${cMin}…${cMax} м`,'','bad']];
    const kc=1/(2*sepDowns)+Number(cc.base??0.1)+Number(cc.cubeFactor??0.2)*Math.cbrt(c/h);
    return conclude([...base,['Число токоотводов n',sepDowns,'шт'],['Расстояние c',c,'м'],['Высота h',h,'м'],['Коэффициент kc по формуле (C.2)',kc,'']],kc,'kc = 1/(2n) + 0,1 + 0,2·∛(c/h) — ГОСТ Р 59789-2021, приложение C, рисунок C.2, формула (C.2); IEC 62305-3:2010, Annex C, Figure C.2. Применено для кубических сооружений, n ≥ 4 и c, h в диапазоне 3–20 м.','Для схемы C.2 применимость ограничена кубическими сооружениями, n ≥ 4 и c, h в диапазоне 3–20 м. '+commonLimit);
   }
   if(sepMode==='c3'){
    const c=Number(v.sepC),h=Number(v.sepH);
    if(!Number.isFinite(c)||c<=0||!Number.isFinite(h)||h<=0)return[['Ошибка','Для схемы C.3 задайте c > 0 и h > 0','','bad']];
    const t=annex.c3||{},ratios=Array.isArray(t.ratios)?t.ratios:[],table=Array.isArray(t.rows)?t.rows:[],caseIdx=Number(v.sepC3Case);
    if(!Number.isInteger(caseIdx)||caseIdx<1||caseIdx>table.length)return[['Ошибка',`Номер схемы C.3 должен быть целым от 1 до ${table.length}`,'','bad']];
    if(!ratios.length)return[['Ошибка','Данные таблицы C.1 не загружены','','bad']];
    const ratio=c/h;
    if(ratio<ratios[0]-1e-12||ratio>ratios[ratios.length-1]+1e-12)return[['Ошибка',`Отношение c/h = ${ratio.toFixed(3)} вне таблицы C.1: допустимо ${ratios[0]}…${ratios[ratios.length-1]}`,'','bad']];
    const vals=table[caseIdx-1]||[];let kc;
    if(ratio<=ratios[0])kc=Number(vals[0]);
    else if(ratio>=ratios[ratios.length-1])kc=Number(vals[vals.length-1]);
    else{let i=0;while(i<ratios.length-2&&ratio>ratios[i+1])i++;const t0=Number(ratios[i]),t1=Number(ratios[i+1]);kc=Number(vals[i])+(ratio-t0)/(t1-t0)*(Number(vals[i+1])-Number(vals[i]));}
    if(!Number.isFinite(kc))return[['Ошибка','Нет значения таблицы C.1 для выбранной схемы','','bad']];
    return conclude([...base,['Схема по таблице C.1',`C.3-${caseIdx}`,''],['Отношение c/h',ratio,''],['Коэффициент kc по таблице C.1 (интерполяция)',kc,'']],kc,'kc — ГОСТ Р 59789-2021, приложение C, таблица C.1 (наклонная крыша с молниеприёмником на коньке; строки таблицы C.1 сверху вниз; линейная интерполяция по c/h); IEC 62305-3:2010, Annex C, Figure C.3.','Схема выбирается по рисунку C.3 / таблице C.1: значения относятся к токоотводу, показанному утолщённой линией, и точке удара; сверьте строку и фактическое c/h. '+commonLimit);
   }
   if(sepMode==='c4'){
    const c=Number(v.sepC),h1=Number(v.sepH),cc=annex.c4||{};
    if(!Number.isFinite(c)||c<=0||!Number.isFinite(h1)||h1<=0)return[['Ошибка','Для схемы C.4 задайте c > 0 и h₁ > 0','','bad']];
    const k1=1/(2*sepDowns)+Number(cc.k1Base??0.1)+Number(cc.k1CubeFactor??0.2)*Math.cbrt(c/h1);
    const k2=1/sepDowns+Number(cc.k2Base??0.1),k3=1/sepDowns+Number(cc.k3Base??0.01),k4=1/sepDowns;
    const pos=String(v.sepC4Pos||'a'),l=Number(v.sepC4L),h2=Number(v.sepC4H2),h3=Number(v.sepC4H3),h4=Number(v.sepC4H4);
    if(!['a','b','c','e','f','g'].includes(pos))return[['Ошибка','Выберите позицию точки в схеме C.4 (a, b, c, e, f или g)','','bad']];
    if(!Number.isFinite(l)||l<0)return[['Ошибка','Высота l должна быть неотрицательной','','bad']];
    if(pos==='f'&&(!Number.isFinite(h2)||h2<0))return[['Ошибка','Для позиции f задайте h₂ ≥ 0','','bad']];
    if(pos==='g'&&((!Number.isFinite(h3)||h3<0)||(!Number.isFinite(h4)||h4<0)))return[['Ошибка','Для позиции g задайте h₃ ≥ 0 и h₄ ≥ 0','','bad']];
    let kc=null,formulaSeg,extraRows=[];
    if(pos==='f'){formulaSeg='s_f = (ki/km)·(kc1·l_f + kc2·h2)';extraRows.push(['Шаг h₂',h2,'м']);}
    else if(pos==='g'){formulaSeg='s_g = (ki/km)·(kc2·l_g + kc3·h3 + kc4·h4)';extraRows.push(['Шаг h₃',h3,'м'],['Шаг h₄',h4,'м']);}
    else{kc={a:k1,b:k2,c:k3,e:k4}[pos];formulaSeg=`s_${pos} = (ki/km)·kc${pos==='a'?1:pos==='b'?2:pos==='c'?3:4}·l_${pos}`;}
    const sVal=pos==='f'?ki*(k1*l+k2*h2)/km:pos==='g'?ki*(k2*l+k3*h3+k4*h4)/km:ki*kc*l/km;
    const rows=[...base,['Число токоотводов n',sepDowns,'шт'],['Расстояние c',c,'м'],['Шаг h₁',h1,'м'],['Коэффициент kc1 по формуле (C.2)',k1,''],['Коэффициент kc2 = 1/n + 0,1',k2,''],['Коэффициент kc3 = 1/n + 0,01',k3,''],['Коэффициент kc4 = 1/n',k4,''],['Позиция точки C.4',pos,''],['Высота l',l,'м'],...extraRows];
    if(kc!=null)rows.push(['Коэффициент kc для выбранной позиции',kc,'']);
    rows.push(['Требуемое разделительное расстояние s по приложению C, C.4',sVal,'м','ok'],['Формула',`${formulaSeg}; kc1 = 1/(2n) + 0,1 + 0,2·∛(c/h₁), kc2 = 1/n + 0,1, kc3 = 1/n + 0,01, kc4 = 1/n — ГОСТ Р 59789-2021, приложение C, рисунок C.3 (IEC 62305-3:2010, Annex C, Figure C.4), формулы (C.3)–(C.13).`,'',''],['Ограничение','Схема C.4: кольцевые проводники на каждом уровне; ток уменьшается в соответствии с выбранной позицией точки. '+commonLimit,'','warn'],...CM.methodRows(METHODS.lightning_protection_screen_separation),...CM.conclusion('preliminary','предварительная оценка разделительного расстояния: проверка фактической трассы и условий заземления не выполняется'));
    return rows;
   }
   if(sepMode==='c5'){
    const paths=Number(v.sepC5Paths),joints=Number(v.sepC5Joints),cc=annex.c5||{},pos=String(v.sepC5Pos||'down');
    if(!Number.isInteger(paths)||paths<2)return[['Ошибка','Число путей тока в точке удара p должно быть целым ≥ 2','','bad']];
    if(!Number.isInteger(joints)||joints<0)return[['Ошибка','Число дополнительных узлов сетки j должно быть целым ≥ 0','','bad']];
    if(!['edge','down'].includes(pos))return[['Ошибка','Выберите точку определения kc: край кровли или токоотвод','','bad']];
    const jf=Number(cc.junctionFactor??0.5),df=Number(cc.downFactor??0.5),mk=Number(cc.minKcFactor??1);
    const kcEdge=(1/paths)*Math.pow(jf,joints),kcDown=Math.max(mk/sepDowns,kcEdge*df),kc=pos==='edge'?kcEdge:kcDown;
    return conclude([...base,['Число токоотводов n',sepDowns,'шт'],['Число путей тока в точке удара p',paths,'шт'],['Число дополнительных узлов сетки до края кровли j',joints,'шт'],['Коэффициент kc на краю кровли',kcEdge,''],['Коэффициент kc на токоотводе (не менее 1/n)',kcDown,''],['Точка определения kc',pos==='edge'?'край кровли':'токоотвод','']],kc,'kc на краю кровли = (1/p)·0,5^j; на токоотводе kc = max(1/n, 0,5·kc_края) — ГОСТ Р 59789-2021, приложение C, рисунок C.4 (IEC 62305-3:2010, Annex C, Figure C.5), правила разделения тока (примечание 1). P — число путей в точке удара, j — число дополнительных узлов сетки до края кровли.','Правила C.5: путь по краю кровли до токоотвода не учитывается; внутренние токоотводы включаются в n. '+commonLimit);
   }
   return[['Ошибка','Неизвестный способ расчёта kc по приложению C','','bad']];
  }
  const sphere=method==='sphere';
  if(!Number.isFinite(v.areaL)||!Number.isFinite(v.areaW)||!Number.isFinite(v.downStep)||v.areaL<=0||v.areaW<=0||v.downStep<=0)return[['Ошибка','Размеры зоны кровли и шаг спусков должны быть положительными числами.','','bad']];
  if(sphere&&(!Number.isFinite(v.h)||!Number.isFinite(v.offset)||v.h<0||v.offset<0))return[['Ошибка','Высота расчётной точки и горизонтальное расстояние должны быть неотрицательными числами.','','bad']];const R=Number((L.sphereRadii||{})[v.class]),mesh=Number((L.meshSizes||{})[v.class]),perimeter=2*(v.areaL+v.areaW),down=Math.ceil(perimeter/v.downStep);if(method==='mesh')return[['Класс системы молниезащиты',v.class,'LPS'],['Предельный размер ячейки сетки в упрощённой таблице',mesh,'м'],['Количество ячеек по длине',Math.ceil(v.areaL/mesh),''],['Количество ячеек по ширине',Math.ceil(v.areaW/mesh),''],['Периметр кровли (прямоугольная модель)',perimeter,'м'],['Оценочное число спусков по заданному шагу',down,'шт'],['Предварительная оценка сетки',v.areaL<=mesh&&v.areaW<=mesh?'размеры кровли укладываются в одну ячейку':'для заданных размеров требуется сетка с несколькими ячейками','',v.areaL<=mesh&&v.areaW<=mesh?'ok':'warn'],['Ограничение','Это только геометрическая предварительная оценка по типовым размерам ячеек; шаг спусков введён пользователем и не является автоматически нормативным. Не проверяются расположение проводников, разделительное расстояние, металл кровли, риск по IEC 62305-2, опасность прикосновения/шага и национальные требования.','','warn'],...CM.methodRows(METHODS.lightning_protection_screen_mesh),...CM.conclusion('preliminary','предварительная геометрическая оценка: расположение молниеприёмников, риск и УЗИП не проверяются')];const x=Math.sqrt(Math.max(0,2*R*v.h-v.h*v.h)),within=v.h<=R&&v.offset<=x;return[['Класс системы молниезащиты',v.class,'LPS'],['Радиус катящегося шара для предварительной оценки',R,'м'],['Геометрическая горизонтальная досягаемость на заданной высоте',x,'м'],['Расстояние до проверяемой точки',v.offset,'м'],['Периметр кровли (прямоугольная модель)',perimeter,'м'],['Оценочное число спусков по заданному шагу',down,'шт'],['Геометрический результат',v.h>R?'Высота точки выше допустимой геометрической области формулы':within?'точка проходит предварительную геометрическую проверку':'точка вне предварительной защитной геометрии','',v.h>R?'bad':within?'ok':'warn'],['Ограничение','Геометрическая проверка не является проектом молниезащиты и не подтверждает соответствие IEC 62305. Не определяет необходимое число/положение молниеприёмников, риск здания, разделительное расстояние, УЗИП, заземление и меры против бокового пробоя. Требуется проектная проверка по применимой редакции стандарта и национальным правилам.','','warn'],...CM.methodRows(METHODS.lightning_protection_screen),...CM.conclusion('preliminary','предварительная геометрическая оценка: расположение молниеприёмников, риск и УЗИП не проверяются')]},th:'Предварительная геометрия метода катящегося шара: радиусы LPS I–IV соответственно 20, 30, 45, 60 м; горизонтальная досягаемость на высоте h: x = √(2Rh − h²), только при 0 ≤ h ≤ R. Для сетки приведены типовые максимальные размеры ячейки 5/10/15/20 м для LPS I/II/III/IV. Разделительное расстояние: s = ki·kc·l/km по ГОСТ Р 59789-2021 (МЭК 62305-3:2010, MOD), 6.3.1, таблицы 10–12; kc — упрощённо по таблице 12 (6.3.2) или по приложению C: C.1 — проводная молниеприёмка, C.2 — множество токоотводов, C.3 — таблица C.1 для наклонной крыши, C.4 — кольцевые проводники на уровнях, C.5 — молниеприёмная сетка. Эти числа — только предварительный screening, не полная проверка соответствия IEC 62305 и не замена расчёту риска/проекту.',t:[[{class:'III',method:'sphere',h:5,offset:4,building:12,areaL:20,areaW:10},1,45,.001],[{class:'III',method:'sphere',h:5,offset:4,building:10,areaL:20,areaW:10},6,'точка проходит предварительную геометрическую проверку']]},

{id:'network_sc',adv:["rho","loop"],s:'cab',w:20,n:'Ток КЗ в конце кабельной линии',y:'короткое замыкание ток кз сопротивление сети трансформатор кабель петля импеданс IEC 60909-3 двойное замыкание на землю коэффициент снижения экран оболочка тросы',show:{U:{field:'mode',in:['three','double-earth']},Ssc:{field:'mode',equals:'three'},S:{field:'mode',equals:'three'},uk:{field:'mode',equals:'three'},L:{field:'mode',equals:'three'},Scond:{field:'mode',equals:'three'},rho:{field:'mode',equals:'three'},loop:{field:'mode',equals:'three'},R1d:{field:'mode',equals:'double-earth'},X1d:{field:'mode',equals:'double-earth'},R1f:{field:'mode',equals:'double-earth'},X1f:{field:'mode',equals:'double-earth'},R0f:{field:'mode',equals:'double-earth'},X0f:{field:'mode',equals:'double-earth'},c:{field:'mode',equals:'double-earth'},kappa:{field:'mode',equals:'double-earth'},nw:{field:'mode',equals:'earth-wire'},RQ:{field:'mode',equals:'earth-wire'},rQ:{field:'mode',equals:'earth-wire'},mu:{field:'mode',equals:'earth-wire'},dQL:{field:'mode',equals:'earth-wire'},dQ12:{field:'mode',equals:'earth-wire'},rhoSoil:{field:'mode',in:['earth-wire','cable-r1','cable-r3']},f:{field:'mode',in:['earth-wire','cable-r1','cable-r3']},Rs:{field:'mode',in:['cable-r1','cable-r3']},rs:{field:'mode',in:['cable-r1','cable-r3']},d12:{field:'mode',equals:'cable-r3'},d13:{field:'mode',equals:'cable-r3'}},f:[['U','Линейное напряжение',400,'В'],['Ssc','Мощность КЗ питающей сети',100,'МВА'],['S','Мощность трансформатора',630,'кВА'],['uk','Напряжение КЗ трансформатора',5.5,'%'],['L','Длина кабеля в одну сторону',100,'м'],['Scond','Сечение жилы',25,'мм²'],['rho','ρ при рабочей температуре',.021,'Ом·мм²/м'],['loop','Коэффициент длины петли (2 для L-N, 1 для 3-фазного приближения)',2,''],['mode','Режим расчёта КЗ','three','',[['three','Трёхфазное КЗ в конце кабельной линии (IEC 60909-0, оценка)'],['double-earth','Два одновременных замыкания на землю (IEC 60909-3, таблица 1, формула 8)'],['earth-wire','Снижение тока в земле ВЛ с 1–2 тросами (IEC 60909-3, раздел 7)'],['cable-r1','Коэффициент снижения r1 трёхжильного кабеля (IEC 60909-3, 8.2.1)'],['cable-r3','Коэффициент снижения r3 трёх одножильных кабелей (IEC 60909-3, 8.3.1)']]],['R1d','R(1)d — активная составляющая Z(1)d',2.35,'Ом'],['X1d','X(1)d — реактивная составляющая Z(1)d',17,'Ом'],['R1f','R(1)f',1.7,'Ом'],['X1f','X(1)f',4,'Ом'],['R0f','R(0)f',3.2,'Ом'],['X0f','X(0)f',14,'Ом'],['c','Коэффициент напряжения c по IEC 60909-0',1.1,''],['kappa','κ для расчёта пикового ipEE (0 — не рассчитывать)',0,''],['nw','Число тросов (1 или 2)',1,'шт'],['RQ','R′Q — сопротивление троса',2.92,'Ом/км'],['rQ','rQ — радиус троса',4.5,'мм'],['mu','μr — относительная магнитная проницаемость',75,''],['dQL','dQL — среднее геометрическое расстояние трос–провода',6,'м'],['dQ12','dQ12 — расстояние между двумя тросами',5,'м'],['rhoSoil','Удельное сопротивление грунта ρ',1000,'Ом·м'],['f','Частота сети',50,'Гц'],['Rs','R′S — сопротивление оболочки/экрана',.714,'Ом/км'],['rs','rS — средний радиус оболочки/экрана',23.6,'мм'],['d12','dL1L2 — расстояние между кабелями 1 и 2',90.1,'мм'],['d13','dL1L3 — расстояние между кабелями 1 и 3',90.1,'мм']],fn:networkSc,th:'Режим three — упрощённая скалярная оценка по IEC 60909-0: Zсети≈U²/Sкз, Zт≈(uк/100)·U²/Sном, Iкз≈Uф/|Zист+Zт+Rкаб|. Режимы IEC 60909-3: формула (8) таблицы 1 для двух одновременных замыканий на землю в простой радиальной линии; коэффициент снижения r ВЛ с тросами по формулам (33)–(36); r1 для трёхжильного кабеля с металлической оболочкой по (37)–(39); r3 для трёх одножильных кабелей по (48). Токи через землю и потенциалы заземлителей требуют дополнительной схемы сети и сопротивлений заземления.',t:[[{U:400,Ssc:100,S:630,uk:5.5,L:0,Scond:25,rho:.021,loop:1,mode:'three'},3,(400/Math.sqrt(3))/(400**2/(100*1e6)+.055*400**2/630000),1]]},
{id:'cable_protect',estimate:true,estimateFields:['Ib','In','Iz','S','mat','insul','install','cores'],estimateAdvanced:['Iz','insul','install','cores'],s:'cab',w:21,n:'Согласование кабеля и защиты',y:'кабель автомат защита перегрузка ток кз термическая стойкость отключение',adv:['std'],f:[['Ib','Расчётный ток нагрузки',32,'А'],['In','Номинал защитного аппарата',32,'А'],['Iz','Допустимый ток кабеля','','А'],['std','Стандарт/тип аппарата для проверки перегрузки','auto','',[['auto','Авто: по выбранному профилю'],['iec60898','Модульный автомат ГОСТ IEC 60898-1 (I2 = 1,45·In)'],['iec60947-2','Автомат по IEC 60947-2 (I2 по документации изготовителя)'],['pue-thermal','ПУЭ 3.1.11 — тепловой расцепитель/обратнозависимая характеристика']]],['Isc','Ток КЗ в точке установки',6000,'А'],['Icu','Отключающая способность аппарата',10,'кА'],['Ik','Ток КЗ для проверки термической стойкости',6000,'А'],['t','Время отключения при этом токе',.1,'с'],['k','Коэффициент k кабеля по применимому стандарту',115,'А·√с/мм²'],['S','Сечение жилы',10,'мм²'],['mat','Материал жилы','cu','',[['cu','Медь'],['al','Алюминий']]],['insul','Изоляция жилы','pvc','',[['pvc','ПВХ, 70 °C'],['xlpe','СПЭ/XLPE, 90 °C']]],['install','Способ прокладки','air','',[['air','На воздухе'],['tray','В лотке / коробе'],['pipe','В трубе'],['ground','В земле']]],['cores','Число нагруженных жил',3,'',[['2','2'],['3','3'],['4','4']]]],fn(v){
  if(v.calcMode==='estimate')return estimateCableProtect(v);
  const izInput=optionalPositiveInput(v.Iz);
  if(izInput.provided&&izInput.invalid)return [ROW.error('Ошибка','Допустимый ток кабеля Iz должен быть положительным числом; оставьте поле пустым для выбора по таблице профиля.','','cable.protect.invalid_current')];
  if(overloadStandard(v.std,cableProfile())===null)return [ROW.error('Ошибка','Выберите стандарт/тип аппарата для проверки перегрузки из списка','','cable.protect.invalid_standard')];
  if(v.Ib<0||v.In<=0||v.Isc<0||v.Icu<=0||v.Ik<0||v.t<=0||v.k<=0||v.S<=0)return [ROW.error('Ошибка','Проверьте токи ≥ 0 и положительные номинал, отключающую способность, время, k и сечение','','cable.protect.error_input')];
  const {N,profile,ampCtx,ampInfo,tableIz,origin}=cableProtectAmpacityContext(v),Iz=izInput.provided?izInput.value:tableIz;
  if(!Iz)return [ROW.error('Ошибка','Не задан допустимый ток кабеля и для выбранного сечения нет строки в таблице профиля — введите Iдоп вручную или выберите другое сечение.','','cable.protect.missing_current')];
  const a=v.Ib<=v.In&&v.In<=Iz,b=v.Isc/1000<=v.Icu,c=v.Ik*Math.sqrt(v.t)<=v.k*v.S;
  const ow=cableOverloadCheck(profile,v.In,Iz,v.std),overloadOk=ow.ok,overloadText=ow.note+(ow.standard==='iec60898'&&ow.ok&&ow.margin<.15?' Малый запас: увеличьте сечение или уменьшите номинал.':'');
  const overloadLabel=ow.standard==='pue-thermal'?'Проверка перегрузки по ПУЭ гл. 3.1, п. 3.1.11':ow.standard==='iec60898'?'Проверка перегрузки I2 ≤ 1,45·Iz':'Проверка перегрузки по IEC 60947-2 (I2 по паспорту)';
  const overloadSummary=ow.standard==='pue-thermal'?'условия ПУЭ гл. 3.1, п. 3.1.11 (In ≤ Iдоп и 1,25·In ≤ Iдоп для теплового расцепителя)':ow.standard==='iec60898'?'I2 ≤ 1,45·Iz для модульного автомата по ГОСТ IEC 60898-1':'проверка перегрузки по IEC 60947-2 требует подтверждённого I2 по паспорту';
  const overloadFail=ow.standard==='pue-thermal'?'ПУЭ гл. 3.1, п. 3.1.11':ow.standard==='iec60898'?'I2 ≤ 1,45·Iz':'IEC 60947-2: I2 не подтверждён';
  const sourceRows=izInput.provided?[ROW.source('Источник допустимого тока',`исходное значение Iдоп = ${fm(Iz,2)} А (введено или передано из связанного расчёта; имеет приоритет над табличной оценкой профиля)`,'','cable.protect.input_current',{},'ok')]:[origin==='manual'?ROW.note('Допустимый ток по ручной таблице',tableIz,'А','cable.protect.manual_table_current'):ROW.source('Источник допустимого тока',ampInfo&&ampInfo.sourceLabel?ampInfo.sourceLabel:(N&&N.ampacitySourceLabel?N.ampacitySourceLabel(ampCtx):'Используется ориентировочная оценка'),'','cable.source.ampacity_table',{},origin==='estimate'||origin==='unsupported'?'warn':'ok')];
  const rows=[ROW.result('Условие нагрузки: Ib ≤ In ≤ Iz',a?'Выполняется':'НЕ выполняется','',a?'ok':'bad','cable.protect.load_condition'),...sourceRows,ROW.result(overloadLabel,overloadText,'',ow.status,'cable.protect.overload_check'),ROW.result('Отключающая способность ≥ ток КЗ',b?'Выполняется':'НЕ выполняется','',b?'ok':'bad','cable.protect.breaking_capacity'),ROW.result('Термическая стойкость I√t ≤ kS',c?'Выполняется':'НЕ выполняется','',c?'ok':'bad','cable.protect.thermal_check')];
  const failed=[];if(!a)failed.push('Ib ≤ In ≤ Iz');if(!ow.unverified&&!overloadOk)failed.push(overloadFail);if(!b)failed.push('Iкз ≤ Icu');if(!c)failed.push('I·√t ≤ k·S');
  const summaryText=failed.length?`Не выполняются условия: ${failed.join('; ')}. Предварительная логическая проверка; требуются характеристика аппарата, минимальный ток повреждения, время по кривой и требования применимого стандарта.`:ow.unverified?`Проверенные условия Ib ≤ In ≤ Iz, Iкз ≤ Icu, I·√t ≤ k·S выполняются, но проверка перегрузки не подтверждена: ${overloadFail}. Предварительная логическая проверка; требуются характеристика аппарата, минимальный ток повреждения, время по кривой и требования применимого стандарта.`:`Проверенные условия выполняются: Ib ≤ In ≤ Iz, ${overloadSummary}, Iкз ≤ Icu, I·√t ≤ k·S. Предварительная логическая проверка; требуются характеристика аппарата, минимальный ток повреждения, время по кривой и требования применимого стандарта.`;
  rows.push(ROW.note('Итог',summaryText,'','cable.protect.summary',{},failed.length?'bad':ow.unverified?'warn':'warn'));
  rows.push(ROW.limitation('Граница проверки','Проверена координация по перегрузке, отключающей способности и термической стойкости по введённым данным. Не проверены минимальный ток КЗ и сопротивление петли, время отключения по времятоковой характеристике, селективность и фактические I²t аппарата — подтвердите по измерению петли и паспорту защиты.','','cable.protect.scope',{limitationText:'полная пригодность защиты не подтверждена: нужны проверка петли фаза–ноль, времятоковая характеристика, селективность и I²t аппарата'}));
  return rows;
},th:'Проверяются базовые условия Ib ≤ In ≤ Iz, проверка перегрузки, Iкз ≤ Icu и I·√t ≤ k·S. В профиле IEC условие перегрузки показано для модульного автомата по ГОСТ IEC 60898-1 (I2 = 1,45·In ≤ 1,45·Iz); для IEC 60947-2 I2 принимается по документации изготовителя. В профиле ПУЭ применяется гл. 3.1, п. 3.1.11: In ≤ Iдоп и дополнительная проверка 1,25·In ≤ Iдоп для аппарата с обратнозависимой характеристикой (теплового расцепителя). Для Iz используется таблица выбранного норматива по сечению, материалу, изоляции, числу нагруженных жил и способу прокладки; если для сочетания нет строки или выбран ручной режим без строки — показывается предупреждение. Коэффициент k и характеристики аппарата требуют проверки по применимому документу. Не проверяет селективность, минимальный ток повреждения и фактическую времятоковую характеристику.',t:[[{Ib:32,In:32,Iz:40,Isc:6000,Icu:10,Ik:6000,t:.1,k:115,S:10},0,'Выполняется']]},
{id:'busbar',s:'cab',w:22,n:'Шины: плотность тока и термическая стойкость',y:'шины медные алюминиевые ток плотность сечение короткое замыкание i2t IEC',f:[['I','Рабочий ток',400,'А'],['A','Суммарная площадь сечения',100,'мм²'],['Ik','Ток КЗ',20,'кА'],['t','Время отключения',.2,'с'],['k','Коэффициент k по материалу и температуре',143,'А·√с/мм²']],fn(v){if(v.I<0||v.A<=0||v.Ik<0||v.t<=0||v.k<=0)return[['Ошибка','Площадь, время и k должны быть положительными; токи неотрицательны','','bad']];const j=v.I/v.A,req=v.Ik*1000*Math.sqrt(v.t)/v.k;return[['Плотность рабочего тока',j,'А/мм²'],['Минимальное сечение по адиабатическому условию',req,'мм²'],['Проверка термической стойкости',v.A>=req?'Выполняется':'Не выполняется','',v.A>=req?'ok':'bad'],['Ограничение','Допустимая плотность тока и электродинамическая стойкость зависят от геометрии, расположения шин, креплений и стандартов; отдельно проверить силы КЗ и нагрев','','warn']]},th:'J = I/A. Для предварительной термической оценки S ≥ Ik·√t/k. Это не даёт нормативный длительно допустимый ток шины и не рассчитывает электродинамические усилия. k должен быть выбран по стандарту и начальной/конечной температуре.',t:[[{I:400,A:100,Ik:20,t:.2,k:143},0,4,.0001]]},



{id:'conductor_heat',s:'cab',w:20,n:'Нагрев проводника от тока',y:'нагрев проводника ток сопротивление температура джоуль потери теплоотвод',f:[['I','Ток',20,'А'],['R','Сопротивление при рабочей температуре',.1,'Ом'],['Tamb','Температура среды',25,'°C'],['Rth','Тепловое сопротивление к среде',2,'К/Вт'],['t','Время нагрузки',3600,'с'],['m','Масса проводника',1,'кг'],['cp','Удельная теплоёмкость',385,'Дж/(кг·К)']],fn(v){if(v.I<0||v.R<0||v.Rth<0||v.t<0||v.m<=0||v.cp<=0)return[['Ошибка','Токи, сопротивление, тепловое сопротивление и время ≥ 0; масса и теплоёмкость > 0','','bad']];const P=v.I*v.I*v.R,E=P*v.t,dT=P*v.Rth,adiabatic=E/(v.m*v.cp);return[['Потери мощности I²R',P,'Вт'],['Выделенная энергия за заданное время',E,'Дж'],['Стационарный перегрев по Rth',dT,'К'],['Оценка температуры в стационарном приближении',v.Tamb+dT,'°C'],['Адиабатическая оценка ΔT без теплоотвода',adiabatic,'К'],['Ограничение','Две оценки — разные предельные модели. Для реального кабеля нужен теплообмен, геометрия, изоляция и зависимость R(T)','','warn']]},th:'P=I²R; E=P·t. В установившемся приближении ΔT≈P·Rth; в адиабатическом пределе ΔT≈E/(m·cp). Это простая тепловая оценка, не нормативный расчёт температуры кабеля.',t:[[{I:20,R:.1,Tamb:25,Rth:2,t:3600,m:1,cp:385},0,40,.001]]},
{id:'current_divider',s:'el',w:20,n:'Делитель тока для параллельных сопротивлений',y:'делитель тока параллельные сопротивления ток ветви',f:[['I','Общий ток',2,'А'],['R1','Сопротивление ветви 1',10,'Ом'],['R2','Сопротивление ветви 2',20,'Ом']],fn(v){if(v.I<0||v.R1<=0||v.R2<=0)return[['Ошибка','Ток ≥ 0; сопротивления должны быть больше нуля','','bad']];const I1=v.I*v.R2/(v.R1+v.R2),I2=v.I*v.R1/(v.R1+v.R2),Req=v.R1*v.R2/(v.R1+v.R2);return[['Ток через R1',I1,'А'],['Ток через R2',I2,'А'],['Проверка суммы токов',I1+I2,'А'],['Эквивалентное сопротивление',Req,'Ом'],['Мощность R1',I1*I1*v.R1,'Вт'],['Мощность R2',I2*I2*v.R2,'Вт']]},th:'Для двух параллельных резисторов I₁=I·R₂/(R₁+R₂), I₂=I·R₁/(R₁+R₂). Ток делится обратно пропорционально сопротивлению.',t:[[{I:2,R1:10,R2:20},0,1.3333333333,.00001]]},
{id:'series_drop',s:'el',w:21,n:'Снижение напряжения последовательным резистором',y:'резистор снизить напряжение нагрузка ток мощность падение',f:[['Uin','Входное напряжение',24,'В'],['Uout','Требуемое напряжение',12,'В'],['I','Ток нагрузки',.5,'А'],['tol','Запас мощности резистора',2,'']],fn(v){if(v.Uin<=v.Uout||v.Uout<0||v.I<0||v.tol<1)return[['Ошибка','Для пассивного снижения Uвх > Uвых ≥ 0; ток ≥ 0; запас мощности ≥ 1','','bad']];const R=(v.Uin-v.Uout)/v.I,P=(v.Uin-v.Uout)*v.I;return[['Требуемое сопротивление',R,'Ом'],['Рассеиваемая мощность',P,'Вт'],['Рекомендуемая номинальная мощность с запасом',P*v.tol,'Вт'],['Ограничение','Напряжение нагрузки и ток должны оставаться почти постоянными. Для изменяющейся нагрузки используйте DC/DC-преобразователь; проверьте допуск и температуру резистора.','','warn']]},th:'R=(Uвх−Uвых)/I; P=(Uвх−Uвых)·I. Резисторный способ не стабилизирует напряжение при изменении тока и часто неэффективен.',t:[[{Uin:24,Uout:12,I:.5,tol:2},0,24,.0001]]},
{id:'battery_runtime',s:'cv',w:20,n:'Время автономной работы аккумулятора',y:'аккумулятор время работы емкость напряжение нагрузка КПД глубина разряда',f:[['Ah','Ёмкость батареи',100,'А·ч'],['U','Номинальное напряжение',12,'В'],['P','Мощность нагрузки',120,'Вт'],['eta','КПД преобразователя',.9,''],['dod','Допустимая доля разряда',.8,''],['k','Коэффициент доступной ёмкости при данном токе/температуре',.9,'']],fn(v){if(v.Ah<=0||v.U<=0||v.P<=0||v.eta<=0||v.eta>1||v.dod<=0||v.dod>1||v.k<=0||v.k>1)return[['Ошибка','Ёмкость, напряжение и мощность > 0; коэффициенты должны быть в диапазоне (0; 1]','','bad']];const E=v.Ah*v.U*v.dod*v.k*v.eta,h=E/v.P,I=v.P/(v.U*v.eta);return[['Доступная энергия на выходе',E,'Вт·ч'],['Оценка времени работы',h,'ч'],['Средний ток батареи',I,'А'],['Ограничение','Не учитывает кривую разряда, просадку напряжения, старение и пиковые нагрузки; коэффициент доступной ёмкости задаётся пользователем','','warn']]},th:'t≈Ah·U·DoD·k·η/Pнагрузки. k учитывает доступную ёмкость при конкретном токе разряда и температуре и задаётся по данным батареи. Для больших токов используйте паспортную кривую/закон Пойкерта.',t:[[{Ah:100,U:12,P:120,eta:.9,dod:.8,k:.9},1,6.48,.0001]]},
{id:'star_delta_res',s:'el',w:22,n:'Эквивалентное преобразование звезда ↔ треугольник',y:'звезда треугольник преобразование сопротивлений delta wye',f:[['mode','Преобразование','y2d','',[['y2d','Звезда → треугольник'],['d2y','Треугольник → звезда']]],['R1','R1 / ветвь AB',10,'Ом'],['R2','R2 / ветвь BC',10,'Ом'],['R3','R3 / ветвь CA',10,'Ом']],fn(v){if([v.R1,v.R2,v.R3].some(x=>x<=0))return[['Ошибка','Все сопротивления должны быть больше нуля','','bad']];if(v.mode==='y2d'){const a=v.R1*v.R2+v.R2*v.R3+v.R3*v.R1;return[['R_AB треугольника',a/v.R3,'Ом'],['R_BC треугольника',a/v.R1,'Ом'],['R_CA треугольника',a/v.R2,'Ом']]}const s=v.R1+v.R2+v.R3;return[['R_A звезды',(v.R1*v.R3)/s,'Ом'],['R_B звезды',(v.R1*v.R2)/s,'Ом'],['R_C звезды',(v.R2*v.R3)/s,'Ом']]},th:'Для Δ→Y: R_A=R_AB·R_CA/ΣRΔ, R_B=R_AB·R_BC/ΣRΔ, R_C=R_BC·R_CA/ΣRΔ. Для Y→Δ каждое сопротивление между двумя узлами равно сумме попарных произведений сопротивлений звезды, делённой на сопротивление противоположной ветви.',t:[[{mode:'y2d',R1:10,R2:10,R3:10},0,30,.0001],[{mode:'d2y',R1:30,R2:30,R3:30},0,10,.0001]]},
{id:'peak_rms',s:'cv',w:21,n:'Преобразование амплитуды, пика и RMS',y:'действующее значение амплитуда пик пик-пик синусоида',f:[['mode','Введённая величина','rms2peak','',[['rms2peak','RMS → пик'],['peak2rms','Пик → RMS'],['pp2rms','Пик-пик → RMS']]],['x','Значение',230,'В']],fn(v){if(v.x<0)return[['Ошибка','Значение должно быть неотрицательным','','bad']];const peak=v.mode==='rms2peak'?v.x*Math.sqrt(2):v.mode==='peak2rms'?v.x:v.x/2;const rms=v.mode==='rms2peak'?v.x:v.mode==='peak2rms'?v.x/Math.sqrt(2):v.x/(2*Math.sqrt(2));return[['Действующее значение синусоиды',rms,'В'],['Пиковое значение',peak,'В'],['Размах пик-пик',2*peak,'В'],['Ограничение','Связи RMS/пик справедливы для синусоиды; для ШИМ и искажённых форм нужны данные формы сигнала или True RMS','','warn']]},th:'Для синусоиды Upeak=√2·Urms; Upp=2·Upeak; Urms=Upeak/√2=Upp/(2√2). Не применяйте к произвольным несинусоидальным сигналам.',t:[[{mode:'rms2peak',x:230},1,325.2691193,.001]]},
{id:'capacitor_kvar',s:'sil',w:26,n:'Конденсатор компенсации: квар ↔ мкФ',show:{Q:{field:'mode',equals:'q2c'},C:{field:'mode',equals:'c2q'}},y:'конденсатор реактивная мощность квар микрофарад напряжение частота звезда треугольник',f:[['mode','Что рассчитываем','q2c','',[['q2c','квар → мкФ'],['c2q','мкФ → квар']]],['Q','Реактивная мощность батареи',10,'квар'],['C','Ёмкость одной фазы',100,'мкФ'],['U','Линейное напряжение',400,'В'],['f','Частота',50,'Гц'],['conn','Соединение','delta','',[['delta','Треугольник'],['star','Звезда']]]],fn(v){const dir=String(v.mode||'q2c');
 /* Реактивная мощность задаётся только в режиме «квар → мкФ», а ёмкость —
  * только в обратном режиме: скрытое поле не проверяется (п. 4.1 ТЗ). */
 if(v.U<=0||v.f<=0||(dir==='q2c'&&v.Q<0)||(dir==='c2q'&&v.C<0))return[['Ошибка','U и f > 0; Q и C ≥ 0','','bad']];const w=2*Math.PI*v.f,per=v.conn==='delta'?v.U:v.U/Math.sqrt(3),c=v.Q*1000/(3*w*per*per)*1e6,q=3*w*(v.C*1e-6)*per*per/1000;return v.mode==='q2c'?[['Ёмкость на фазу',c,'мкФ'],['Суммарная реактивная мощность заданной батареи',v.Q,'квар']]:[['Реактивная мощность батареи',q,'квар'],['Ёмкость на фазу',v.C,'мкФ']]},th:'Для трёхфазной батареи Q=3·ω·Cф·Uф². В звезде Uф=Uл/√3; в треугольнике Uф=Uл. Подстановка должна использовать реактивную мощность именно батареи. Требуются проверки напряжения конденсатора, гармоник, резонанса и производителя перед выбором оборудования.',t:[[{mode:'q2c',Q:10,U:400,f:50,conn:'delta'},0,66.31456,.01]]},
{id:'antenna_length',s:'cv',w:22,n:'Длина волны и четвертьволновой элемент антенны',y:'антенна длина волны частота четвертьволновая',f:[['f','Частота',100,'МГц'],['k','Коэффициент укорочения',.95,'']],fn(v){if(v.f<=0||v.k<=0||v.k>1.5)return[['Ошибка','Частота > 0; коэффициент укорочения должен быть в диапазоне (0; 1,5]','','bad']];const l=299792458/(v.f*1e6)*v.k;return[['Длина волны с коэффициентом укорочения',l,'м'],['Четверть волны',l/4,'м'],['Половина волны',l/2,'м'],['Ограничение','Начальная оценка; реальная настройка зависит от геометрии, среды, земли и согласующей сети','','warn']]},th:'λ=c/f; эффективная длина ≈ k·λ. Четвертьволновый элемент имеет длину около λ/4. Коэффициент k задаётся по типу антенны/проводника и требует настройки измерением.',t:[[{f:100,k:1},0,2.99792458,.0001]]},
{id:'cctv_storage',s:'cv',w:23,n:'Видеонаблюдение: архив и пропускная способность',y:'cctv видеонаблюдение камеры битрейт хранилище архив дни терабайты',f:[['n','Количество камер',8,'шт'],['b','Битрейт одной камеры',4,'Мбит/с'],['h','Запись в сутки',24,'ч'],['days','Срок хранения',30,'сут'],['over','Запас на контейнеры/переменный битрейт',15,'%']],fn(v){if(!Number.isInteger(v.n)||v.n<1||v.b<=0||v.h<=0||v.h>24||v.days<=0||v.over<0||v.over>100)return[['Ошибка','Камер ≥ 1 целое; битрейт и срок > 0; 0 < часов ≤ 24; запас 0…100 %','','bad']];const mb=v.n*v.b,TB=mb*1e6/8*v.h*3600*v.days*(1+v.over/100)/1e12;return[['Суммарный битрейт',mb,'Мбит/с'],['Суммарный битрейт',mb/8,'МБ/с'],['Оценка объёма архива',TB,'ТБ (десятичные)'],['Рекомендуемая полезная полоса сети с запасом 25 %',mb*1.25,'Мбит/с'],['Ограничение','Оценка не учитывает аудио, RAID, файловые системы, VBR и резервирование; уточнить битрейт кодека/камеры','','warn']]},th:'Объём = суммарный битрейт·время/8 с коэффициентом запаса. 1 ТБ здесь = 10¹² байт. Реальный архив зависит от кодека, сцены, кадровой частоты, VBR, аудио и режима записи.',t:[[{n:8,b:4,h:24,days:30,over:0},0,32,.0001]]},
{id:'joule_heat',s:'el',w:23,n:'Закон Джоуля—Ленца: энергия и нагрев',show:{I:{field:'mode',equals:'irt'},R:{field:'mode',equals:'irt'},P:{field:'mode',equals:'vpt'},V:{always:false}},y:'джоуль ленц тепло ток сопротивление время энергия',f:[['mode','Заданные параметры','irt','',[['irt','I, R, t → энергия'],['vpt','V, P, t → энергия']]],['I','Ток',2,'А'],['R','Сопротивление',10,'Ом'],['t','Время',60,'с'],['V','Напряжение',24,'В'],['P','Мощность',100,'Вт']],fn(v){const kind=String(v.mode||'irt');
 /* В режиме «I, R, t» проверяются ток и сопротивление, в режиме «V, P, t» —
  * мощность; скрытые поля не проверяются (п. 4.1 ТЗ). */
 if(v.t<0||(kind==='irt'?(v.I<0||v.R<0):(v.P<0)))return[['Ошибка','Все параметры должны быть неотрицательными','','bad']];const P=v.mode==='irt'?v.I*v.I*v.R:v.P,E=v.mode==='irt'?P*v.t:v.P*v.t;return[['Мощность тепловыделения',P,'Вт'],['Энергия',E,'Дж'],['Энергия',E/3600,'Вт·ч'],['Ограничение','Расчёт энергии не предсказывает температуру без теплоёмкости, геометрии и теплоотвода','','warn']]},th:'Q=I²Rt=P·t. В альтернативной форме при заданной мощности E=P·t. Для температуры дополнительно нужны масса, теплоёмкость и условия теплоотвода.',t:[[{mode:'irt',I:2,R:10,t:60},1,2400,.001]]},
{id:'transformer_winding',s:'trafo',w:20,n:'Трансформатор: отношение витков и токи обмоток',y:'трансформатор витки первичная вторичная обмотка ток напряжение',f:[['U1','Напряжение первичной обмотки',230,'В'],['U2','Напряжение вторичной обмотки',24,'В'],['S','Номинальная мощность',100,'ВА'],['eta','КПД',.9,'']],fn(v){if(v.U1<=0||v.U2<=0||v.S<=0||v.eta<=0||v.eta>1)return[['Ошибка','Напряжения и мощность > 0; КПД в диапазоне (0; 1]','','bad']];return[['Отношение витков N1/N2 (идеально)',v.U1/v.U2,''],['Ток первичной обмотки (оценка)',v.S/(v.U1*v.eta),'А'],['Ток вторичной обмотки',v.S/v.U2,'А'],['Выходная мощность при заданном КПД',v.S*v.eta,'ВА'],['Ограничение','Не рассчитывает число витков по сердечнику, плотность тока, окно, индукцию, изоляцию и охлаждение; для проектирования нужны данные магнитопровода','','warn']]},th:'Для идеального трансформатора N₁/N₂≈U₁/U₂; I₂≈S/U₂; I₁≈S/(U₁·η) при заданной выходной мощности S. Это оценка отношений и токов, не проект обмоток.',t:[[{U1:230,U2:23,S:100,eta:1},0,10,.0001]]},
{id:'voltage_capacitor',s:'el',w:24,n:'Конденсатор: пересчёт реактивной мощности при другом U/f',y:'конденсатор батарея реактивная мощность напряжение частота пересчет',f:[['Q1','Реактивная мощность при исходных условиях',10,'квар'],['U1','Исходное напряжение',400,'В'],['U2','Новое напряжение',380,'В'],['f1','Исходная частота',50,'Гц'],['f2','Новая частота',60,'Гц']],fn(v){if(v.Q1<0||v.U1<=0||v.U2<=0||v.f1<=0||v.f2<=0)return[['Ошибка','Q ≥ 0; напряжения и частоты > 0','','bad']];const ratio=(v.U2/v.U1)**2*(v.f2/v.f1);return[['Новая реактивная мощность',v.Q1*ratio,'квар'],['Коэффициент пересчёта',ratio,''],['Ограничение','Для фиксированной ёмкости Q∝f·U²; проверьте допустимое напряжение, ток, гармоники и частоту конкретного конденсатора','','warn']]},th:'Для фиксированной ёмкости Q=ωCU², поэтому Q₂=Q₁·(f₂/f₁)·(U₂/U₁)². При повышении частоты или напряжения ток конденсатора меняется; учитывайте паспортные ограничения.',t:[[{Q1:10,U1:400,U2:380,f1:50,f2:60},0,10*(380/400)**2*1.2,.0001]]},
{id:'swg_wire',s:'cv',w:24,n:'Провод: SWG ↔ диаметр и сечение',y:'swg standard wire gauge диаметр провод сечение метрический',f:[['g','Размер SWG','10','',[['0','0'],['1','1'],['2','2'],['3','3'],['4','4'],['5','5'],['6','6'],['7','7'],['8','8'],['9','9'],['10','10'],['11','11'],['12','12'],['13','13'],['14','14'],['15','15'],['16','16'],['17','17'],['18','18'],['19','19'],['20','20'],['21','21'],['22','22'],['23','23'],['24','24'],['25','25'],['26','26'],['27','27'],['28','28'],['29','29'],['30','30']]]],fn(v){const d={0:8.23,1:7.62,2:7.01,3:6.401,4:5.893,5:5.385,6:4.877,7:4.470,8:4.064,9:3.658,10:3.251,11:2.946,12:2.642,13:2.337,14:2.032,15:1.829,16:1.626,17:1.422,18:1.219,19:1.016,20:.914,21:.813,22:.711,23:.610,24:.559,25:.508,26:.457,27:.417,28:.376,29:.345,30:.315}[v.g];if(!d)return[['Ошибка','Нет значения в таблице SWG','','bad']];return[['Диаметр по SWG',d,'мм'],['Площадь сечения',Math.PI*d*d/4,'мм²'],['Диаметр в дюймах',d/25.4,'дюйм'],['Примечание','Таблица SWG не эквивалентна AWG; проверьте принятую редакцию и допуски проволоки','','warn']]},th:'Диаметр приведён по распространённой таблице SWG. SWG и AWG — разные системы калибров; не заменяйте одну другой. Для нормативного/производственного применения сверяйте спецификацию поставщика и допуски.',t:[[{g:'10'},0,3.251,.001]]},
 {id:'cable_ampacity_correct',estimate:true,estimateFields:['Ib','In','Iz0','kt','kg','ki','S','mat','insul','install','cores'],estimateAdvanced:['Iz0','kt','kg','ki','insul','install','cores'],adv:["kt","kg","ki"],s:'cab',w:27,n:'Допустимый ток кабеля с поправочными коэффициентами',y:'допустимый ток кабеля поправка температура группировка прокладка IEC',f:[['Iz0','Базовый допустимый ток','','А'],['kt','Коэффициент температуры',.94,''],['kg','Коэффициент группировки',.8,''],['ki','Коэффициент способа прокладки',1,''],['Ib','Расчётный ток нагрузки',25,'А'],['In','Номинал защиты',25,'А'],['S','Сечение жилы',10,'мм²'],['mat','Материал жилы','cu','',[['cu','Медь'],['al','Алюминий']]],['insul','Изоляция жилы','pvc','',[['pvc','ПВХ, 70 °C'],['xlpe','СПЭ/XLPE, 90 °C']]],['install','Способ прокладки','air','',[['air','На воздухе'],['tray','В лотке / коробе'],['pipe','В трубе'],['ground','В земле']]],['cores','Число нагруженных жил',3,'',[['2','2'],['3','3'],['4','4']]]],fn(v){if(v.calcMode==='estimate')return estimateCableAmpacityCorrect(v);const iz0Input=optionalPositiveInput(v.Iz0);if(iz0Input.provided&&iz0Input.invalid)return [ROW.error('Ошибка','Базовый ток Iz0 должен быть положительным числом; оставьте поле пустым для выбора по таблице профиля.','','cable.ampacity.error_input')];if(v.kt<=0||v.kt>1.5||v.kg<=0||v.kg>1.5||v.ki<=0||v.ki>1.5||v.Ib<0||v.In<=0)return [ROW.error('Ошибка','Базовый ток и In > 0; коэффициенты в диапазоне (0; 1,5]; ток нагрузки ≥ 0','','cable.ampacity.error_input')];const N=typeof window!=='undefined'&&window.EANormative?window.EANormative:null,profile=N?N.state.profile:'',ins=String(v.insul||'pvc')==='xlpe'?'XLPE':'PVC',install=String(v.install||'air'),cores=Math.max(2,Math.min(4,Math.round(Number(v.cores)||3))),installMethod=profile==='iec'?({air:'C',tray:'E',pipe:'B2',ground:'D1'})[install]||'C':profile==='pue'?({air:cores>=3?'pue-air-three-core':'pue-air-two-core',tray:'pue-tray-air',ground:cores>=3?'pue-ground-three-core':'pue-ground-two-core'})[install]||'pue-air-three-core':'',ampCtx={ph:cores>=3?3:1,install,material:v.mat,insulation:ins,installMethod,coreCount:cores,loadedConductors:cores,cableType:'multi-core',cableRatedVoltage:'750'},ampInfo=N&&typeof N.resolveAmpacityContext==='function'?N.resolveAmpacityContext({...ampCtx,material:v.mat,objectType:'cable'}):null,raw=ampInfo?ampInfo.ampacityMap:(N?N.ampacityTable(v.mat,ampCtx):null),tab=raw&&Object.keys(raw).length?raw:null,tableIz=tab&&tab[v.S],baseIz=iz0Input.provided?iz0Input.value:tableIz,origin=ampInfo&&ampInfo.origin?ampInfo.origin:(N&&N.ampacityOrigin?N.ampacityOrigin(v.mat,ampCtx):'estimate');if(!baseIz)return [ROW.error('Ошибка','Не задан базовый ток Iz0 и для выбранного сечения нет строки в таблице профиля — введите Iz0 вручную или выберите другое сечение.','','cable.ampacity.missing_base_current')];const Iz=baseIz*v.kt*v.kg*v.ki,ok=v.Ib<=v.In&&v.In<=Iz;const sourceRows=iz0Input.provided?[ROW.source('Источник базового тока',`исходное значение Iz0 = ${fm(baseIz,2)} А (введено или передано из связанного расчёта; имеет приоритет над табличной оценкой профиля)`,'','cable.ampacity.input_current',{},'ok')]:[origin==='manual'?ROW.source('Источник базового тока','ваша таблица допустимого тока','','cable.source.ampacity_table',{},'warn'):ROW.source('Источник базового тока',ampInfo&&ampInfo.sourceLabel?ampInfo.sourceLabel:(N&&N.ampacitySourceLabel?N.ampacitySourceLabel(ampCtx):'Используется ориентировочная оценка'),'','cable.source.ampacity_table',{},origin==='estimate'||origin==='unsupported'?'warn':'ok')];return[ROW.note('Базовый допустимый ток',baseIz,'А','cable.ampacity.base_current',{},!iz0Input.provided&&tableIz?'warn':''),...sourceRows,ROW.result('Допустимый ток после поправок',Iz,'А','','cable.ampacity.corrected_current'),ROW.result('Условие Ib ≤ In ≤ Iz',ok?'Выполняется':'Не выполняется','',ok?'ok':'bad','cable.ampacity.load_condition'),ROW.result('Токовый запас',Iz-v.In,'А','','cable.ampacity.margin'),ROW.note('Оговорка','Базовый Iz и коэффициенты должны быть взяты из одной применимой нормативной таблицы/каталога; коэффициенты kt/kg/ki вводятся по проекту, а таблица Iz учитывает выбранные изоляцию, способ прокладки и число жил','','cable.note.ampacity_scope')]},th:'Iz = Iz₀·kтемп·kгрупп·kпрокл. Если Iz₀ введён или передан из расчёта, используется именно он; если поле пустое — берётся базовый ток из нормативной таблицы выбранного профиля по материалу, изоляции, способу прокладки и числу нагруженных жил. Коэффициенты kt/kg/ki вводятся по применимому стандарту и данным производителя; не смешивайте коэффициенты из разных таблиц.',t:[[{Iz0:40,kt:1,kg:1,ki:1,Ib:25,In:25},0,40,.0001]]},
{id:'selectivity_check',s:'prot',w:28,n:'Проверка селективности защит',show:{It2down:{field:'method',equals:'energy'},It2up:{field:'method',equals:'energy'},Ik:{field:'method',equals:'point'},td:{field:'method',equals:'point'},tu:{field:'method',equals:'point'},margin:{field:'method',equals:'point'}},y:'селективность автоматов предохранители время ток короткого замыкания энергия пропускания I2t координация',m:METHODS.selectivity_check,f:[['method','Метод проверки','point','',[['point','По временному запасу в одной точке'],['energy','По предельной энергии пропускания']]],['Ik','Ток повреждения для сравнения',1000,'А'],['td','Время отключения нижестоящей защиты при этом токе',.05,'с'],['tu','Время отключения вышестоящей защиты при этом токе',.25,'с'],['margin','Минимальный временной запас',.1,'с'],['It2down','Предельная энергия пропускания нижестоящей защиты',100000,'А²·с'],['It2up','Допустимая энергия вышестоящей защиты',250000,'А²·с']],fn(v){const method=String(v.method||'point');if(!['point','energy'].includes(method))return[['Ошибка ввода','Неизвестный метод проверки.','','bad'],...CM.conclusion('missing','неизвестный метод проверки')];const it2down=Number(v.It2down),it2up=Number(v.It2up);if(method==='energy'&&(!Number.isFinite(it2down)||it2down<=0||it2down>1e12||!Number.isFinite(it2up)||it2up<=0||it2up>1e12))return[['Ошибка ввода','Энергии пропускания и стойкости должны быть положительными числами.','','bad'],...CM.conclusion('missing','не заданы энергии пропускания и стойкости')];const crit=typeof window!=='undefined'&&window.EANormative?window.EANormative.criterion('selectivity_margin_s'):null;if(method==='energy'){const down=it2down,up=it2up;const ok=down<=up;return[['Предельная энергия пропускания нижестоящей защиты',down,'А²·с','ok'],['Допустимая энергия вышестоящей защиты',up,'А²·с',ok?'ok':'bad'],['Запас по энергии',up-down,'А²·с',ok?'ok':'bad'],['Проверка энергетического критерия',ok?'Выполняется':'Не выполняется','',ok?'ok':'bad'],...CM.methodRows(METHODS.selectivity_check),['Ограничение','Энергетический критерий проверяет только допустимость энергии пропускания. Полная селективность требует времятоковых кривых конкретных изготовителей на всём диапазоне токов.','','warn'],...CM.conclusion(ok?'ok':'fail',ok?'энергия пропускания нижестоящей защиты не превышает стойкость вышестоящей':'энергия пропускания нижестоящей защиты превышает стойкость вышестоящей')];}if(!Number.isFinite(Number(v.Ik))||!Number.isFinite(Number(v.td))||!Number.isFinite(Number(v.tu))||!Number.isFinite(Number(v.margin))||Number(v.Ik)<=0||Number(v.td)<0||Number(v.tu)<0||Number(v.margin)<0)return[['Ошибка','Ток > 0; времена и запас ≥ 0','','bad'],...CM.conclusion('missing','не заданы ток, времена или запас')];const margin=crit?crit.value:v.margin,dt=v.tu-v.td,ok=dt>=margin;return[['Временной интервал между защитами',dt,'с',ok?'ok':'bad'],['Проверка заданного запаса',ok?'Выполняется':'Не выполняется','',ok?'ok':'bad'],...(crit?[['Применённый пользовательский временной запас',margin,'с','warn']]:[]),['Ток проверки',v.Ik,'А'],...CM.methodRows(METHODS.selectivity_check),['Ограничение','Сравнение в одной точке не доказывает селективность во всём диапазоне. Нужны полные кривые/таблицы производителя, токи min/max и энергия пропускания','','warn'],...CM.conclusion('preliminary','точечная проверка временного запаса; для полной селективности нужны кривые производителя')]},th:'При заданном токе проверяется tверх(I)−tниз(I) ≥ Δt. Это только точечная проверка. Полная селективность требует сопоставления времятоковых характеристик на всём диапазоне, включая мгновенные расцепители и I²t.',t:[[{Ik:1000,td:.05,tu:.25,margin:.1},0,.2,.0001]]},
{id:'spd_check',adv:["wire","dist","sysVoltage","ovCat"],s:'prot',w:29,n:'УЗИП: предварительная проверка параметров',y:'узип защита от импульсных перенапряжений напряжение длительное uc уровень защиты up выдерживаемое импульс IEC 62305 61643 ПУЭ ГОСТ 60364-4-44 table 44.B категория перенапряжений таблица 4 система заземления L-N L-PE N-PE сигнальные линии телекоммуникации 61643-22 категория D1 C2 C1',show:{Uc:{field:'kind',equals:'power'},Umax:{field:'kind',equals:'power'},Up:{field:'kind',equals:'power'},Uw:{field:'kind',equals:'power'},In:{field:'kind',equals:'power'},Ireq:{field:'kind',equals:'power'},system:{field:'kind',equals:'power'},mode:{field:'kind',equals:'power'},wire:{field:'kind',equals:'power'},dist:{field:'kind',equals:'power'},sysVoltage:{field:'kind',equals:'power'},ovCat:{field:'kind',equals:'power'},sigUmax:{field:'kind',equals:'signal'},sigUc:{field:'kind',equals:'signal'},sigUpCM:{field:'kind',equals:'signal'},sigUwCM:{field:'kind',equals:'signal'},sigUpDM:{field:'kind',equals:'signal'},sigUwDM:{field:'kind',equals:'signal'},sigLpz:{field:'kind',equals:'signal'},sigCat:{field:'kind',equals:'signal'},sigIL:{field:'kind',equals:'signal'},sigILmax:{field:'kind',equals:'signal'}},f:[['kind','Вид защищаемой линии','power','',[['power','Силовая линия / сеть'],['signal','Сигнальная или телекоммуникационная линия']]],['Uc','Максимальное длительное рабочее напряжение УЗИП',275,'В'],['Umax','Максимальное длительное напряжение сети с учётом допуска',253,'В'],['Up','Уровень защиты УЗИП',1.5,'кВ'],['Uw','Импульсная выдерживаемая стойкость оборудования',2.5,'кВ'],['In','Номинальный разрядный ток по паспорту',20,'кА'],['Ireq','Требуемый разрядный ток по проекту',10,'кА'],['system','Система заземления','TN-S','',[['TN-S','TN-S'],['TN-C','TN-C'],['TT','TT'],['IT','IT']]],['mode','Вид подключения УЗИП','L-N','',[['L-N','L-N (фаза — нейтраль)'],['L-PE','L-PE (фаза — защитный проводник)'],['L-PEN','L-PEN (фаза — PEN)'],['N-PE','N-PE (нейтраль — защитный проводник)'],['L-L','L-L (фаза — фаза)']]],['wire','Длина соединительных проводников УЗИП',0.5,'м'],['dist','Расстояние от УЗИП до оборудования',5,'м'],['sysVoltage','Номинальное напряжение системы','230/400','',[['120/208','120/208 В'],['230/400','230/400 В'],['277/480','277/480 В'],['400/690','400/690 В'],['1000','1000 В']]],['ovCat','Категория перенапряжений оборудования','II','',[['IV','IV — ввод установки'],['III','III — распределительные щиты и фиксированная проводка'],['II','II — бытовые и аналогичные нагрузки'],['I','I — чувствительное электронное оборудование за УЗИП']]],['sigUmax','Максимальное длительное напряжение сигнальной линии',24,'В'],['sigUc','Uc сигнального УЗИП',30,'В'],['sigUpCM','Up синфазный (линия — земля)',500,'В'],['sigUwCM','Импульсная стойкость ОИТ синфазная',1000,'В'],['sigUpDM','Up дифференциальный (линия — линия)',40,'В'],['sigUwDM','Импульсная стойкость ОИТ дифференциальная',100,'В'],['sigLpz','Граница ЗМЗ для установки УЗИП','1/2','',[['0/1','0/1'],['1/2','1/2'],['2/3','2/3']]],['sigCat','Категория испытаний УЗИП по ГОСТ IEC 61643-21 (таблица 4)','C2','',[['D1','D1'],['C2','C2'],['C1','C1']]],['sigIL','Вносимые потери УЗИП на рабочей частоте (0 — не задано)',0,'дБ'],['sigILmax','Допустимые вносимые потери линии/проекта (0 — не задано)',0,'дБ']],fn:spdCheck,th:'Силовая линия: предварительно сверяются Uc с максимальным длительным напряжением сети и минимальным рекомендуемым Uc по таблице 4 ГОСТ IEC 61643-12-2022 / IEC 61643-12:2020, Up/F — с импульсной стойкостью оборудования с учётом длины выводов (0,5 м и запас 20 %) и расстояния (10 м, удвоение), разрядный ток — с расчётным требованием; для Uw используется таблица 443.2 ГОСТ Р 50571.4.44-2019 или IEC 60364-4-44 Table 44.B. Сигнальная линия: проверяются Uc ≥ максимального рабочего напряжения, Up синфазный/дифференциальный ниже импульсной стойкости ОИТ, категория УЗИП по таблице 4 ГОСТ IEC 61643-22-2022 для границы ЗМЗ (0/1 — D1, 1/2 — C2, 2/3 — C1) и вносимые потери, если заданы. Расчёт риска молнии, координация каскадных УЗИП и параметры передачи (КСВ, NEXT, полоса) не выполняются.',t:[[{kind:'power',Uc:275,Umax:253,Up:1.5,Uw:2.5,In:20,Ireq:10},1,'Выполняется']]},
{id:'phi_trig',s:'cv',w:25,n:'Преобразование cosφ, sinφ, tanφ и угла φ',y:'cos phi sin phi тангенс угол коэффициент мощности тригонометрия',f:[['mode','Исходные данные','cos','',[['cos','cosφ → угол и sin/tan'],['angle','Угол φ → cos/sin/tan']]],['x','Значение',.8,'']],fn(v){let c,sin,phi;if(v.mode==='cos'){if(v.x< -1||v.x>1)return[['Ошибка','cosφ должен быть от −1 до 1','','bad']];c=v.x;phi=Math.acos(c);sin=Math.sin(phi)}else{if(v.x<0||v.x>180)return[['Ошибка','Угол φ должен быть от 0 до 180°','','bad']];phi=v.x*Math.PI/180;c=Math.cos(phi);sin=Math.sin(phi)}return[['Угол φ',phi*180/Math.PI,'°'],['cosφ',c,''],['sinφ',sin,''],['tanφ',Math.abs(c)<1e-12?'не определён':sin/c,''],['Оговорка','Для коэффициента мощности реальной нелинейной нагрузки cosφ displacement не равен истинному PF при гармониках','','warn']]},th:'cosφ=cos(φ); sinφ=sin(φ); tanφ=sinφ/cosφ. Для электрических нагрузок коэффициент сдвига фаз и истинный коэффициент мощности различаются при искажённом токе.',t:[[{mode:'cos',x:.8},0,36.8698976,.0001]]},
{id:'gauss_tesla',s:'cv',w:26,n:'Магнитная индукция: гаусс ↔ тесла',y:'гаусс тесла магнитная индукция gauss tesla',f:[['x','Значение',1000,'Гс']],fn(v){if(v.x<0)return[['Ошибка','Значение должно быть неотрицательным','','bad']];return[['Магнитная индукция',v.x*1e-4,'Тл'],['Магнитная индукция',v.x,'Гс']]},th:'1 Тл = 10 000 Гс; 1 Гс = 10⁻⁴ Тл.',t:[[{x:10000},0,1,.000001]]},
{id:'rpm_linear',s:'cv',w:27,n:'Обороты ↔ угловая и линейная скорость',y:'rpm об мин радиан в секунду линейная скорость диаметр окружность',f:[['n','Скорость вращения',1500,'об/мин'],['D','Диаметр колеса/вала',.2,'м']],fn(v){if(v.n<0||v.D<0)return[['Ошибка','Обороты и диаметр должны быть неотрицательными','','bad']];const w=v.n*2*Math.PI/60,lin=w*v.D/2;return[['Угловая скорость',w,'рад/с'],['Частота вращения',v.n/60,'об/с'],['Линейная скорость по поверхности',lin,'м/с'],['Линейная скорость',lin*3.6,'км/ч'],['Оговорка','Для колеса реальная скорость зависит от эффективного радиуса и проскальзывания','','warn']]},th:'ω=2πn/60; v=ωr=ωD/2. Для привода с редуктором используйте скорость выходного вала и эффективный диаметр.',t:[[{n:60,D:1},0,2*Math.PI,.0001]]},
{id:'data_units',s:'cv',w:28,n:'Данные: бит ↔ байт и объём хранения',y:'бит байт кбайт мегабайт гигабайт терабайт скорость хранения',f:[['x','Количество',8,''],['mode','Единица ввода','bit','',[['bit','бит'],['B','байт'],['kB','кБ (1000 байт)'],['MB','МБ (10⁶ байт)'],['GB','ГБ (10⁹ байт)'],['TB','ТБ (10¹² байт)'],['KiB','КиБ (1024 байт)'],['MiB','МиБ (1024² байт)'],['GiB','ГиБ (1024³ байт)']]]],fn(v){if(v.x<0)return[['Ошибка','Количество должно быть неотрицательным','','bad']];const factors={bit:1/8,B:1,kB:1e3,MB:1e6,GB:1e9,TB:1e12,KiB:1024,MiB:1048576,GiB:1073741824},bytes=v.x*factors[v.mode];return[['Байт',bytes,'B'],['Бит',bytes*8,'bit'],['Десятичные МБ',bytes/1e6,'МБ'],['Десятичные ГБ',bytes/1e9,'ГБ'],['Двоичные МиБ',bytes/1048576,'МиБ']]},th:'В битах и байтах используются десятичные префиксы kB/MB/GB/TB (основание 1000) и двоичные KiB/MiB/GiB (основание 1024). 1 байт = 8 бит.',t:[[{x:8,mode:'bit'},0,1,.0001]]},
{id:'harmonics_thd',estimate:true,estimateFields:['H','H1','mode','kind'],estimateAdvanced:['H1'],s:'sil',w:20,n:'Коэффициент гармоник THD по спектру',y:'гармоники thd thdi thdu качество электроэнергии спектр пределы ГОСТ 32144',f:[['H','Амплитуды гармоник через запятую', '3, 4','','t'],['H1','Амплитуда основной гармоники (для абсолютного режима)',100,''],['mode','Вид расчёта','percent','',[['percent','Значения гармоник в % основной'],['absolute','Амплитуды гармоник в единицах основной']]],['kind','Вид гармоник','voltage','',[['voltage','Напряжение (THDu)'],['current','Ток (THDi)']]],['un','Класс напряжения сети для норм ГОСТ 32144-2013','0.38','',[['0.38','0,38 кВ'],['6-25','6–25 кВ'],['35','35 кВ'],['110-220','110–220 кВ']]],['orders','Порядки гармоник через запятую (необязательно, для проверки по таблицам 1–3)','','','t']],fn(v){if(v.calcMode==='estimate')return estimateHarmonics(v);const r=harmonicsTool(v);return r.error?[['Ошибка ввода',r.error,'','bad']]:r.rows;},th:'THD = √(ΣHₙ²). В режиме процентов значения уже выражены относительно основной гармоники; в абсолютном режиме THD = √(ΣHₙ²)/H₁·100 %. Для напряжения по ГОСТ 32144-2013 (таблицы 4, 5) суммарный коэффициент гармоник K_U не должен превышать 8/12 % (0,38 кВ), 5/8 % (6–25 кВ), 4/6 % (35 кВ), 2/3 % (110–220 кВ) соответственно в течение 95 % и 100 % времени недели; отдельные гармоники проверяются по таблицам 1–3, если заданы их порядки. Измерения — 10-минутные средние по IEC 61000-4-30 класс A. Для тока универсального предела ГОСТ 32144-2013 не устанавливает.',t:[[{H:'3;4',H1:100,mode:'percent'},0,5,.0001],[{H:'5;7',orders:'5,7',un:'0.38'},0,Math.hypot(5,7),.0001]]},
{id:'transformer_turns',s:'trafo',w:22,n:'Трансформатор: оценка числа витков по сердечнику',y:'трансформатор число витков площадь сердечника индукция частота первичная вторичная',f:[['U1','Напряжение первичной обмотки',230,'В'],['U2','Напряжение вторичной обмотки',24,'В'],['f','Частота',50,'Гц'],['B','Максимальная индукция',1.2,'Тл'],['A','Эффективная площадь сердечника',25,'см²'],['J','Допустимая плотность тока',2.5,'А/мм²'],['S','Мощность трансформатора',100,'ВА']],fn(v){if(v.U1<=0||v.U2<=0||v.f<=0||v.B<=0||v.A<=0||v.J<=0||v.S<=0)return[['Ошибка','Все напряжения, частота, индукция, площадь, плотность тока и мощность должны быть > 0','','bad']];const turnsPerVolt=1/(4.44*v.f*v.B*v.A*1e-4),N1=Math.ceil(v.U1*turnsPerVolt),N2=Math.ceil(v.U2*turnsPerVolt),I1=v.S/v.U1,I2=v.S/v.U2;return[['Оценка витков на вольт',turnsPerVolt,'вит/В'],['Первичная обмотка',N1,'витков'],['Вторичная обмотка',N2,'витков'],['Оценка сечения меди первичной',I1/v.J,'мм²'],['Оценка сечения меди вторичной',I2/v.J,'мм²'],['Критическое ограничение','Предварительная оценка по синусоидальному напряжению; не учитывает окно, заполнение, потери, нагрев, изоляционные расстояния и конструкцию магнитопровода. Не использовать как готовый проект','','warn']]},th:'Для синусоидального трансформатора E≈4,44·f·N·Bmax·Acore. Отсюда витков/вольт≈1/(4,44·f·Bmax·Acore). Acore вводится в м² внутри формулы (в интерфейсе см²). Сечение провода оценивается I/J, но требует теплового и конструктивного расчёта.',t:[[{U1:230,U2:23,f:50,B:1,A:20,J:2,S:100},1,519,.1]]},
{id:'voltage_imbalance',estimate:true,estimateFields:['utype','Uab','Ubc','Uca','Ua','Ub','Uc','a1','a2','a3','mode'],s:'sil',w:21,n:'Симметрия и отклонение напряжений трёх фаз',y:'симметрия напряжений фаз отклонение процентов обратная последовательность K2U K0U IEC EN 50160 NEMA ГОСТ 32144',show:{limit:{field:'norm',equals:'custom'},Uab:[{field:'utype',equals:'line'}],Ubc:[{field:'utype',equals:'line'}],Uca:[{field:'utype',equals:'line'}],Ua:[{field:'utype',equals:'phase'}],Ub:[{field:'utype',equals:'phase'}],Uc:[{field:'utype',equals:'phase'}],a1:[{field:'mode',equals:'phasor'}],a2:[{field:'mode',equals:'phasor'}],a3:[{field:'mode',equals:'phasor'}]},f:[['utype','Вид напряжений','line','',[['line','Линейные (L–L)'],['phase','Фазные (L–N)']]],['Uab','Напряжение AB',400,'В'],['Ubc','Напряжение BC',395,'В'],['Uca','Напряжение CA',405,'В'],['Ua','Напряжение фазы A',230,'В'],['Ub','Напряжение фазы B',225,'В'],['Uc','Напряжение фазы C',235,'В'],['a1','Угол вектора 1 (Uab или фазы A)',0,'°'],['a2','Угол вектора 2 (Ubc или фазы B)',-120,'°'],['a3','Угол вектора 3 (Uca или фазы C)',120,'°'],['norm','Критерий сравнения','iec','',[['iec','IEC/EN 50160: U₂/U₁ ≤ 2 %'],['gost','ГОСТ 32144-2013: K₂U и K₀U ≤ 2 %'],['nema','NEMA MG 1: отклонение ≤ 1 % (на клеммах двигателя)'],['custom','Пользовательский предел']]],['limit','Пользовательский предел',2,'%'],['mode','Метод расчёта несимметрии','mag','',[['mag','По модулям напряжений (оценка)'],['phasor','По фазорам с измеренными углами']]]],
 fn(v){
  if(v.calcMode==='estimate')return estimateVoltageImbalance(v);
  const criterion=String(v.norm||'iec'),method=String(v.mode||'mag'),utype=String(v.utype||'line');
  if(!['mag','phasor'].includes(method)||!['line','phase'].includes(utype)||!['iec','gost','nema','custom'].includes(criterion))return[['Ошибка ввода','Выберите вид напряжений, метод расчёта и критерий из списка','','bad']];
  const raw=utype==='phase'?[v.Ua,v.Ub,v.Uc]:[v.Uab,v.Ubc,v.Uca],u=raw.map(Number);
  if(!u.every(x=>Number.isFinite(x)&&x>0)||(criterion==='custom'&&(!Number.isFinite(Number(v.limit))||Number(v.limit)<=0||Number(v.limit)>100)))return[['Ошибка ввода','Напряжения > 0; для критерия «Пользовательский предел» задайте предел в диапазоне (0;100] %','','bad']];
  const angles=method==='phasor'?[Number(v.a1),Number(v.a2),Number(v.a3)]:[0,-120,120];
  if(method==='phasor'&&!angles.every(Number.isFinite))return[['Ошибка ввода','Для фазорного метода углы должны быть числами','','bad']];
  const avg=u.reduce((a,b)=>a+b,0)/3,max=Math.max(...u.map(x=>Math.abs(x-avg))),dev=max/avg*100,seqMag=(Math.max(...u)-Math.min(...u))/(Math.sqrt(3)*avg)*100;
  const rad=Math.PI/180,phas=u.map((m,i)=>({r:m*Math.cos(angles[i]*rad),i:m*Math.sin(angles[i]*rad)}));
  const mul=(z,w)=>({r:z.r*w.r-z.i*w.i,i:z.r*w.i+z.i*w.r});
  const a120={r:-.5,i:Math.sqrt(3)/2},a240={r:-.5,i:-Math.sqrt(3)/2};
  let u1,u2,u0=0,seq;
  if(method==='phasor'&&utype==='line'){
   const ar=-.5,ai=Math.sqrt(3)/2,rot=(z,sgn)=>({r:z.r*ar-z.i*ai*sgn,i:z.r*ai*sgn+z.i*ar});
   const p1=rot(phas[1],1),p2=rot(phas[2],-1),n1=rot(phas[1],-1),n2=rot(phas[2],1);
   const pos={r:(phas[0].r+p1.r+p2.r)/3,i:(phas[0].i+p1.i+p2.i)/3},neg={r:(phas[0].r+n1.r+n2.r)/3,i:(phas[0].i+n1.i+n2.i)/3};
   u1=Math.hypot(pos.r,pos.i);u2=Math.hypot(neg.r,neg.i);seq=u1>1e-9?u2/u1*100:NaN;
  }else if(utype==='phase'){
   const p0=phas[0],p1=phas[1],p2=phas[2];
   const sp={r:(p0.r+mul(a120,p1).r+mul(a240,p2).r)/3,i:(p0.i+mul(a120,p1).i+mul(a240,p2).i)/3};
   const sn={r:(p0.r+mul(a240,p1).r+mul(a120,p2).r)/3,i:(p0.i+mul(a240,p1).i+mul(a120,p2).i)/3};
   const sz={r:(p0.r+p1.r+p2.r)/3,i:(p0.i+p1.i+p2.i)/3};
   u1=Math.hypot(sp.r,sp.i);u2=Math.hypot(sn.r,sn.i);u0=Math.hypot(sz.r,sz.i);seq=u1>1e-9?u2/u1*100:NaN;
  }else{u1=avg;u2=seqMag/100*avg;seq=seqMag;}
  const k0u=utype==='phase'&&u1>1e-9?u0/u1*100:0;
  const crit=typeof window!=='undefined'&&window.EANormative?window.EANormative.criterion('voltage_imbalance_pct'):null;
  const gostUb=((standardRules('pue','power-quality')||{}).voltageUnbalanceGost)||{},gostLimit=Number(gostUb.limit);
  const limit=criterion==='nema'?1:criterion==='custom'?(crit?crit.value:Number(v.limit)):criterion==='gost'?gostLimit:2;
  const measured=criterion==='nema'?dev:seq,ok=Number.isFinite(measured)&&measured<=limit;
  const k0ok=utype!=='phase'?true:Number.isFinite(k0u)&&k0u<=limit;
  const methodLabel=utype==='phase'?(method==='phasor'?'по фазорам фазных напряжений (измеренные углы)':'по фазным напряжениям (модули, углы 0/−120/+120°)'):(method==='phasor'?'по фазорам (измеренные углы)':'по трём модулям (оценка U₂/U₁)');
  const criterionLabel=criterion==='iec'?'IEC/EN 50160: U₂/U₁ ≤ 2 %':criterion==='gost'?String(gostUb.label||'ГОСТ 32144-2013'):criterion==='nema'?'NEMA MG 1: max deviation ≤ 1 %':'Пользовательский предел';
  return[['Среднее '+(utype==='phase'?'фазное':'линейное')+' напряжение',avg,'В'],['Максимальное отклонение от среднего',max,'В'],['Максимальное отклонение модулей',dev,'%'],['Положительная последовательность U₁',u1,'В'],['Обратная последовательность U₂',u2,'В'],['Коэффициент обратной последовательности U₂/U₁',seq,'%'],['Нулевая последовательность U₀',u0,'В'],['Коэффициент несимметрии по нулевой последовательности K₀U',k0u,'%'],['Метод расчёта несимметрии',methodLabel,''],['Выбранный критерий',criterionLabel,'','warn'],['Порог сравнения',limit,'%'],['Сравнение с выбранным критерием',ok?'Предел не превышен':'Предел превышен','',ok?'ok':'bad'],...(utype==='phase'?[['Сравнение K₀U с выбранным критерием',k0ok?'Предел не превышен':'Предел превышен','',k0ok?'ok':'bad']]:[['Примечание по K₀U','Для линейных напряжений нулевая последовательность по определению отсутствует; выберите фазные напряжения для проверки K₀U','','warn']]),...(crit&&criterion==='custom'?[['Источник пользовательского порога',crit.source,'','warn']]:[]),['Оговорка','ГОСТ 32144-2013 и IEC/EN 50160 нормируют K₂U и K₀U по 10-минутным средним: не более 2 % в течение 95 % времени недели и не более 4 % в течение 100 % времени; одно измерение не доказывает соответствие. NEMA MG 1 (1 %) — критерий отклонения напряжений на клеммах двигателя. Для K₀U нужны фазные напряжения и углы; в режиме по модулям углы принимаются номинальными, поэтому результат ориентировочный. Измерения — IEC 61000-4-30 класс A.','','warn']];
 },th:'Отклонение модулей = max(|Uᵢ−Uср|)/Uср·100 %. Для линейных напряжений без углов несимметрия оценивается как U₂/U₁ ≈ (Umax−Umin)/(√3·Uср)·100 %. Фазорный режим рассчитывает симметричные составляющие по измеренным модулям и углам; для фазных напряжений дополнительно определяется U₀ и K₀U = U₀/U₁·100 %. ГОСТ 32144-2013 (п. 4.2.5) нормирует K₂U и K₀U ≤ 2 % (95 % времени) и ≤ 4 % (100 % времени) по 10-минутным средним; IEC/EN 50160 — U₂/U₁ ≤ 2 %; NEMA MG 1 — отклонение ≤ 1 % на клеммах двигателя. Это разные критерии; выбирайте подходящий стандарт и условия применения. Измерения — IEC 61000-4-30 класс A.',t:[[{Uab:400,Ubc:400,Uca:400,utype:'line',a1:0,a2:-120,a3:120,norm:'iec',limit:2,mode:'mag'},5,0,.0001],[{utype:'phase',Ua:230,Ub:230,Uc:230,mode:'phasor',a1:0,a2:-120,a3:120,norm:'gost'},7,0,.0001],[{utype:'phase',Ua:230,Ub:230,Uc:230,mode:'phasor',a1:0,a2:-120,a3:120,norm:'gost',limit:2},11,'Предел не превышен']]},{id:'current_imbalance',estimate:true,estimateFields:['Ia','Ib','Ic','a1','a2','a3','limit'],estimateAdvanced:['a1','a2','a3','limit'],s:'sil',w:22,n:'Симметрия и отклонение токов трёх фаз',y:'симметрия токов фаз отклонение процентов отрицательная последовательность перекос двигателя',f:[['Ia','Ток фазы A',20,'А'],['Ib','Ток фазы B',18,'А'],['Ic','Ток фазы C',22,'А'],['a1','Угол тока A',0,'°'],['a2','Угол тока B',-120,'°'],['a3','Угол тока C',120,'°'],['limit','Порог отклонения для предупреждения',10,'%']],fn(v){if(v.calcMode==='estimate')return estimateCurrentImbalance(v);if([v.Ia,v.Ib,v.Ic].some(x=>x<0)||![v.a1,v.a2,v.a3,v.limit].every(Number.isFinite)||v.limit<=0||v.limit>100)return[['Ошибка','Токи ≥ 0; углы должны быть числами; порог в диапазоне (0;100] %','','bad']];const currents=[v.Ia,v.Ib,v.Ic],avg=currents.reduce((a,b)=>a+b,0)/3,max=Math.max(...currents.map(x=>Math.abs(x-avg))),dev=avg>0?max/avg*100:0,rad=Math.PI/180,z=currents.map((m,i)=>({r:m*Math.cos([v.a1,v.a2,v.a3][i]*rad),i:m*Math.sin([v.a1,v.a2,v.a3][i]*rad)})),ar=-.5,ai=Math.sqrt(3)/2,mul=(q,sgn)=>({r:q.r*ar-q.i*ai*sgn,i:q.r*ai*sgn+q.i*ar}),p1=mul(z[1],1),p2=mul(z[2],-1),n1=mul(z[1],-1),n2=mul(z[2],1),pos={r:(z[0].r+p1.r+p2.r)/3,i:(z[0].i+p1.i+p2.i)/3},neg={r:(z[0].r+n1.r+n2.r)/3,i:(z[0].i+n1.i+n2.i)/3},i1=Math.hypot(pos.r,pos.i),i2=Math.hypot(neg.r,neg.i),seq=i1>1e-9?i2/i1*100:NaN,crit=typeof window!=='undefined'&&window.EANormative?window.EANormative.criterion('current_imbalance_pct'):null,limit=crit?crit.value:v.limit,ok=dev<=limit;return[['Средний фазный ток',avg,'А'],['Максимальное абсолютное отклонение от среднего',max,'А'],['Максимальное отклонение тока',dev,'% ',dev<=limit?'ok':'warn'],['Положительная последовательность I₁',i1,'А'],['Обратная последовательность I₂',i2,'А'],['Коэффициент I₂/I₁',seq,'%'],['Порог сравнения',limit,'%'],['Сравнение с порогом',ok?'Порог не превышен':'Порог превышен','',ok?'ok':'bad'],...(crit?[['Источник пользовательского порога',crit.source,'','warn']]:[]),['Нормативное примечание','Универсального предела несимметрии тока для всех сетей и двигателей нет. По умолчанию 10 % — только предупредительный порог, не норматив. Для оценки причины и допустимости сравните с требованиями изготовителя двигателя и проектными условиями.','','warn']]},th:'Отклонение модулей = max(|Iᵢ−Iср|)/Iср·100 %. При введённых фазовых углах рассчитываются симметричные составляющие I₁ и I₂ и отношение I₂/I₁·100 %. Для достоверной оценки вводите измеренные фазовые углы; номинальные 0/−120/+120° дают только приближение. Порог 10 % — пользовательское предупреждение, а не универсальный норматив.',t:[[{Ia:20,Ib:20,Ic:20,a1:0,a2:-120,a3:120,limit:10},2,0,.0001]]}
,
{id:'power_quality_check',estimate:true,estimateFields:['Unom','U1','U2','U3','fnom','f','K2U','K0U','THDu','THDi','THDiLim','Pst','Plt'],adv:["K2U","K0U","THDu","THDi","THDiLim","Pst","Plt","un"],s:'sil',w:23,n:'Качество электроэнергии: сводная проверка показателей',y:'качество электроэнергии ГОСТ 32144 отклонение напряжения частота несимметрия K2U K0U гармоники THD фликер провал проверка',
 f:[['Unom','Номинальное фазное напряжение U0',230,'В'],['U1','Напряжение фазы L1',230,'В'],['U2','Напряжение фазы L2',230,'В'],['U3','Напряжение фазы L3',230,'В'],['fnom','Номинальная частота',50,'Гц'],['f','Измеренная частота',50,'Гц'],['system','Система электроснабжения','sync','',[['sync','Синхронизированная с ЕЭС'],['isolated','Изолированная с автономными генераторами']]],['K2U','Коэффициент несимметрии по обратной последовательности K₂U',.5,'%'],['K0U','Коэффициент несимметрии по нулевой последовательности K₀U',.5,'%'],['THDu','Суммарный коэффициент гармоник напряжения THDu',3,'%'],['THDi','Суммарный коэффициент гармоник тока THDi',10,'%'],['THDiLim','Проектный предел THDi',15,'%'],['Pst','Кратковременная доза фликера Pst',.5,''],['Plt','Длительная доза фликера Plt',.3,''],['un','Класс напряжения сети для норм гармоник','0.38','',[['0.38','0,38 кВ'],['6-25','6–25 кВ'],['35','35 кВ'],['110-220','110–220 кВ']]]],
 fn(v){
  if(v.calcMode==='estimate')return estimatePowerQuality(v);
  const Unom=Number(v.Unom),U=[Number(v.U1),Number(v.U2),Number(v.U3)],fnom=Number(v.fnom),f=Number(v.f),K2U=Number(v.K2U),K0U=Number(v.K0U),THDu=Number(v.THDu),THDi=Number(v.THDi),THDiLim=Number(v.THDiLim),Pst=Number(v.Pst),Plt=Number(v.Plt);
  const system=String(v.system||'sync'),un=String(v.un||'0.38'),tab=PQ_UN[un];
  if(![Unom,fnom,f,K2U,K0U,THDu,THDi,THDiLim,Pst,Plt].every(Number.isFinite)||U.some(x=>!Number.isFinite(x))||Unom<=0||fnom<=0||f<=0||U.some(x=>x<=0)||K2U<0||K2U>100||K0U<0||K0U>100||THDu<0||THDu>100||THDi<0||THDi>100||THDiLim<=0||THDiLim>100||Pst<0||Pst>10||Plt<0||Plt>10)return[['Ошибка ввода','Напряжения и частоты > 0; K₂U, K₀U, THD в 0…100 %; Pst/Plt ≥ 0; проектный предел THDi в (0;100] %','','bad']];
  if(!['sync','isolated'].includes(system)||!tab)return[['Ошибка ввода','Выберите систему электроснабжения и класс напряжения из списка','','bad']];
  const pqRules=standardRules('pue','power-quality')||{},fr=(pqRules.frequencyHz||{})[system]||{},devLimit=Number((pqRules.voltageDeviationPct||{}).limit95),ub=pqRules.unbalancePct||{},fl=pqRules.flicker||{};
  const fLim95=Number(fr.limit95),fLim100=Number(fr.limit100),ub95=Number(ub.limit95),ub100=Number(ub.limit100),pstLimit=Number(fl.pst),pltLimit=Number(fl.plt);
  const df=f-fnom,adf=Math.abs(df);
  const fStatus=adf<=fLim95?'ok':adf<=fLim100?'warn':'bad';
  const fText=fStatus==='ok'?`в пределах ${fm(fLim95,2)} Гц (норма 95 % времени)`:fStatus==='warn'?`превышает ${fm(fLim95,2)} Гц, но не выше ${fm(fLim100,2)} Гц (100 % времени)`:`превышает ${fm(fLim100,2)} Гц`;
  const dev=U.map(x=>(x-Unom)/Unom*100),maxPos=Math.max(0,...dev),maxNeg=Math.min(0,...dev),vStatus=Math.abs(maxPos)<=devLimit&&Math.abs(maxNeg)<=devLimit?'ok':'bad';
  const kStatus=x=>x<=ub95?'ok':x<=ub100?'warn':'bad';
  const thdStatus=THDu<=tab.thd95?'ok':THDu<=tab.thd100?'warn':'bad';
  const thdiStatus=THDi<=THDiLim?'ok':'bad',pstStatus=Pst<=pstLimit?'ok':'bad',pltStatus=Plt<=pltLimit?'ok':'bad';
  const statuses=[fStatus,fStatus,vStatus,vStatus,kStatus(K2U),kStatus(K2U),kStatus(K0U),kStatus(K0U),thdStatus,thdStatus,thdiStatus,thdiStatus,pstStatus,pstStatus,pltStatus,pltStatus];
  const bad=statuses.filter(x=>x==='bad').length,warn=statuses.filter(x=>x==='warn').length,overall=bad?`не соответствует: превышений ${bad}`:warn?`есть отклонения от нормы 95 % времени (${warn})`:'соответствует проверенным нормам';
  return[['Отклонение частоты',df,'Гц',fStatus],['Проверка частоты',fText,'',fStatus],['Наибольшее положительное отклонение напряжения',maxPos,'%',Math.abs(maxPos)<=devLimit?'ok':'bad'],['Наибольшее отрицательное отклонение напряжения',maxNeg,'%',Math.abs(maxNeg)<=devLimit?'ok':'bad'],['Проверка медленных отклонений напряжения',vStatus==='ok'?`в пределах ±${devLimit} % номинального напряжения`:`превышает ±${devLimit} % номинального напряжения`,'',vStatus],['Коэффициент несимметрии K₂U',K2U,'%',kStatus(K2U)],['Проверка K₂U',K2U<=ub95?`не более ${ub95} % (95 % времени)`:K2U<=ub100?`превышает ${ub95} %, но не более ${ub100} % (100 % времени)`:`превышает ${ub100} %`,'',kStatus(K2U)],['Коэффициент несимметрии K₀U',K0U,'%',kStatus(K0U)],['Проверка K₀U',K0U<=ub95?`не более ${ub95} % (95 % времени)`:K0U<=ub100?`превышает ${ub95} %, но не более ${ub100} % (100 % времени)`:`превышает ${ub100} %`,'',kStatus(K0U)],['Суммарный коэффициент гармоник THDu',THDu,'%',thdStatus],['Проверка THDu',THDu<=tab.thd95?`не более ${tab.thd95} % (${tab.label}, 95 % времени)`:THDu<=tab.thd100?`превышает ${tab.thd95} %, но не более ${tab.thd100} % (100 % времени)`:`превышает ${tab.thd100} %`,'',thdStatus],['Суммарный коэффициент гармоник тока THDi',THDi,'%',thdiStatus],['Проверка THDi по проектному пределу',THDi<=THDiLim?`не более ${fm(THDiLim,1)} %`:`превышает проектный предел ${fm(THDiLim,1)} %`,'',thdiStatus],['Кратковременная доза фликера Pst',Pst,'',pstStatus],['Проверка Pst',Pst<=pstLimit?`не более ${fm(pstLimit,2)}`:`превышает ${fm(pstLimit,2)}`,'',pstStatus],['Длительная доза фликера Plt',Plt,'',pltStatus],['Проверка Plt',Plt<=pltLimit?`не более ${fm(pltLimit,1)}`:`превышает ${fm(pltLimit,1)}`,'',pltStatus],['Общая оценка',overall,'',bad?'bad':warn?'warn':'ok'],['Нормативные документы','ГОСТ 32144-2013 (нормы качества электроэнергии); ГОСТ 29322-2014 (стандартные напряжения 230/400 В); IEC 61000-4-30:2015+AMD1:2021 (методы измерений, класс A)',''],['Какой итог брать','Для заключения по измерениям берите «Общая оценка» и строки проверок; для отчёта — значения отдельных показателей с их пределами. Пределы даны для точки передачи электрической энергии.',''],['Ограничения оценки','Проверка выполнена по одному набору значений; ГОСТ 32144-2013 требует 10-минутных средних и статистики за неделю (95 % и 100 % времени), измерений класса A по IEC 61000-4-30. K₂U/K₀U, THDu, THDi и дозы фликера должны быть получены поверенным анализатором качества электроэнергии; THDi сопоставляется с проектом, так как ГОСТ 32144-2013 нормирует гармоники напряжения. ГОСТ 29322-2014 устанавливает номинальные 230/400 В; в ГОСТ 32144-2013 для низковольтных сетей указаны 220/380 В — используйте U0 по проекту/договору.','','warn']];
 },th:'Сводная проверка по ГОСТ 32144-2013: отклонение частоты для синхронизированной системы — ±0,2 Гц (95 % времени) и ±0,4 Гц (100 % времени), для изолированной — ±1 Гц и ±5 Гц; медленные отклонения напряжения — не более ±10 % U0; K₂U и K₀U — не более 2 % (95 %) и 4 % (100 %); суммарный коэффициент гармоник THDu — по таблицам 4–5 (8/12 % для 0,38 кВ, 5/8 % для 6–25 кВ, 4/6 % для 35 кВ, 2/3 % для 110–220 кВ); Pst ≤ 1,38 и Plt ≤ 1,0. Отдельные гармоники проверяются в расчёте harmonics_thd по порядкам. THDi сравнивается с projektным пределом; универсального предела ГОСТ 32144 не задаёт. ГОСТ 29322-2014 задаёт стандартные напряжения 230/400 В; измерения и усреднение — по IEC 61000-4-30 (10/12 циклов, 150/180 циклов, 10 мин, 2 ч) классом A.',t:[[{},0,0,.001],[{f:50.5},0,.5,.001],[{U1:260},2,260/230*100-100,.001]]},
{id:'cable_max_length_ik',s:'cab',w:21,n:'Максимальная длина кабеля по минимальному току КЗ',y:'максимальная длина кабеля минимальный ток короткого замыкания защита',f:[['Uph','Фазное напряжение',230,'В'],['Imin','Минимальный ток повреждения для отключения',160,'А'],['Zup','Импеданс источника и аппарата до начала кабеля',.15,'Ом'],['rho','Удельное сопротивление жилы при рабочей температуре',.021,'Ом·мм²/м'],['S','Сечение жилы',2.5,'мм²'],['loop','Коэффициент петли (2 для L–N)',2,'']],fn(v){if(v.Uph<=0||v.Imin<=0||v.Zup<0||v.rho<=0||v.S<=0||v.loop<=0)return[['Ошибка','Uф, Imin, ρ, S и коэффициент петли должны быть > 0; Z источника ≥ 0','','bad']];const zmax=v.Uph/v.Imin,available=zmax-v.Zup,perM=v.rho/v.S*v.loop,L=available>0?available/perM:0;return[['Максимальный полный импеданс петли',zmax,'Ом'],['Импеданс, доступный кабелю',Math.max(0,available),'Ом',available>0?'ok':'bad'],['Максимальная длина кабеля',L,'м',available>0?'ok':'bad'],['Проверка','Требуемый Imin должен соответствовать времятоковой характеристике и времени отключения для данной системы заземления; X кабеля не включён','','warn']]},th:'Для предварительной оценки Zmax=Uф/Imin; доступный импеданс кабеля Zкаб=Zmax−Zист; Lmax≈Zкаб·S/(ρ·kпетли). Если Zкаб≤0, допустимой длины в этой модели нет. Для проектного решения учитывайте X, нагрев, минимальный режим источника, характеристики защиты и нормативное время отключения.',t:[[{Uph:230,Imin:160,Zup:.15,rho:.021,S:2.5,loop:2},2,76.63690476,.01]]},
{id:'emergency_lighting',estimate:true,estimateFields:['n','P','t','eta','U','dod','reserve'],estimateAdvanced:['eta','U','dod','reserve'],s:'sil',w:30,n:'Аварийное освещение: нагрузка и резерв батареи',y:'аварийное освещение светильники нагрузка время автономии батарея аккумулятор',f:[['n','Количество светильников',12,'шт'],['P','Мощность одного светильника',3,'Вт'],['t','Требуемая автономия',3,'ч'],['eta','КПД преобразователя',.85,''],['U','Напряжение батареи',24,'В'],['dod','Допустимая доля разряда',.8,''],['reserve','Запас ёмкости',25,'%']],fn(v){if(v.calcMode==='estimate')return estimateEmergencyLighting(v);if(!Number.isInteger(v.n)||v.n<1||v.P<=0||v.t<=0||v.eta<=0||v.eta>1||v.U<=0||v.dod<=0||v.dod>1||v.reserve<0||v.reserve>100)return[['Ошибка','Количество ≥ 1; мощность, время, U > 0; КПД и DoD в (0;1]; запас ≥ 0','','bad']];const P=v.n*v.P,E=P*v.t/(v.eta*v.dod)*(1+v.reserve/100),Ah=E/v.U,crit=typeof window!=='undefined'&&window.EANormative?window.EANormative.criterion('emergency_runtime_h'):null;return[['Суммарная мощность светильников',P,'Вт'],['Энергия нагрузки за автономию',P*v.t,'Вт·ч'],['Требуемая номинальная энергия батареи с учётом КПД, DoD и запаса',E,'Вт·ч'],['Расчётная ёмкость батареи',Ah,'А·ч'],['Средний ток батареи',P/(v.U*v.eta),'А'],...(crit?[['Проверка пользовательской автономности',v.t>=crit.value?'Выполняется':'Не выполняется','',v.t>=crit.value?'ok':'bad'],['Заданный минимум автономности',crit.value,'ч','warn']]:[]),['Оговорка','Проверить пусковые токи драйверов, температурное снижение ёмкости, старение, требования к аварийному освещению и сертификацию системы','','warn'],['Причина выбора батареи',`PΣ=${fm(P,2)} Вт; энергия нагрузки ${fm(P*v.t,1)} Вт·ч; с учётом КПД ${fm(v.eta,2)}, DoD ${fm(v.dod,2)} и запаса ${fm(v.reserve,2)}% требуется номинальная энергия ${fm(E,1)} Вт·ч → ёмкость ${fm(Ah,2)} А·ч при ${fm(v.U,2)} В. Выбирать батарею следует с ближайшей стандартной ёмкостью не ниже ${fm(Ah,2)} А·ч; меньшие не обеспечат автономность.`,'','warn']]},th:'PΣ=n·P; Eнагрузки=PΣ·t; Eном≈Eнагрузки/(η·DoD)·(1+запас); Ah≈Eном/U. Это энергетическая оценка батареи, а не проверка нормативной освещённости, равномерности или автономии по стандарту.',t:[[{n:12,P:3,t:3,eta:1,dod:1,reserve:0,U:24},3,4.5,.0001]]}


,{id:'motor_current_power',s:'mot',w:23,n:'Электродвигатель: ток по мощности и режиму питания',y:'двигатель ток мощность вал вход обратный расчет однофазный трехфазный постоянный ток КПД cos phi',f:[['mode','Что известно','shaft','',[['shaft','Мощность на валу'],['input','Входная активная мощность'],['current','Ток → мощность на валу']]],['ph','Питание',3,'',[[3,'Переменный ток, 3 фазы'],[1,'Переменный ток, 1 фаза'],[0,'Постоянный ток']]],['P','Мощность',15,'кВт'],['I','Линейный ток (для режима «Ток → мощность»)',27,'А'],['U','Напряжение',400,'В'],['cos','cosφ (для DC не используется)',.88,''],['eta','КПД (для входной мощности — для расчёта P на валу)',.91,''] ],fn(v){const c=v.ph===0?1:v.cos,k=v.ph===3?Math.sqrt(3):1;if(v.mode==='current'){if(v.I<0||v.U<=0||v.cos<=0||v.cos>1||v.eta<=0||v.eta>1)return[['Ошибка','I ≥ 0; U > 0; cosφ и КПД в диапазоне (0; 1]','','bad']];const Pin=k*v.U*v.I*c/1000,Pout=Pin*v.eta;return[['Мощность на валу',Pout,'кВт'],['Входная активная мощность',Pin,'кВт'],['Полная мощность',v.ph===0?Pin:Pin/c,'кВА'],['Пояснение','Обратный расчёт по току предполагает симметричную нагрузку для AC и постоянные введённые cosφ/КПД; для DC cosφ не применяется. Это расчётная оценка, для рабочего выбора используйте шильдик.','','warn']]}if(v.P<0||v.U<=0||v.cos<=0||v.cos>1||v.eta<=0||v.eta>1)return[['Ошибка','P ≥ 0; U > 0; cosφ и КПД в диапазоне (0; 1]','','bad']];const Pin=v.mode==='shaft'?v.P/v.eta:v.P,Pout=v.mode==='shaft'?v.P:v.P*v.eta,I=Pin*1000/(k*v.U*c);return[['Расчётный ток',I,'А'],['Входная активная мощность',Pin,'кВт'],['Мощность на валу',Pout,'кВт'],['Полная мощность',v.ph===0?Pin:Pin/c,'кВА'],['Пояснение',v.ph===0?'Для постоянного тока cosφ не применяется; I=P/U.':'Для AC использованы введённые cosφ и КПД; однофазная формула I=P/(U·cosφ·η), трёхфазная I=P/(√3·U·cosφ·η).','','warn']]},th:'Для заданной мощности на валу: I=P₂/(k·U·cosφ·η), где k=√3 для 3 фаз и 1 для 1 фазы; для DC I=P/(U·η). Если задана входная активная мощность, ток считается без деления на КПД, а мощность на валу оценивается как P₂=P₁·η. Если известен ток, мощность на валу оценивается как P₂=k·U·I·cosφ·η (для DC без cosφ), а входная мощность как P₁=k·U·I·cosφ. Это расчётная оценка; для рабочего выбора используйте шильдик.',t:[[{mode:'shaft',ph:3,P:15,U:400,cos:1,eta:1},0,21.6506351,.0001],[{mode:'shaft',ph:1,P:2.2,U:230,cos:1,eta:1},0,9.5652174,.0001],[{mode:'shaft',ph:0,P:2.2,U:220,cos:1,eta:1},0,10,.0001]]}
,{id:'motor_measurements',s:'mot',w:24,n:'Электродвигатель: cosφ, реактивная мощность и КПД по измерениям',y:'двигатель измерение напряжение ток активная мощность коэффициент мощности реактивная мощность КПД потери',f:[['ph','Питание',3,'',[[3,'Переменный ток, 3 фазы'],[1,'Переменный ток, 1 фаза']]],['U','Измеренное напряжение',400,'В'],['I','Измеренный ток',27,'А'],['P','Измеренная активная входная мощность',15000,'Вт'],['Pout','Мощность на валу (0 — не задана)',13.5,'кВт']],fn(v){if(v.U<=0||v.I<0||v.P<0||v.Pout<0)return[['Ошибка','U > 0; I, P и мощность на валу ≥ 0','','bad']];const S=(v.ph===3?Math.sqrt(3):1)*v.U*v.I,cos=S>0?v.P/S:0;if(v.P>S+1e-9)return[['Ошибка','Измеренная активная мощность превышает полную мощность U·I (с учётом числа фаз); проверьте единицы и измерения','','bad']];const Q=Math.sqrt(Math.max(0,S*S-v.P*v.P)),rows=[['Полная мощность',S/1000,'кВА'],['Коэффициент мощности cosφ',cos,'',cos<=1?'ok':'bad'],['Реактивная мощность (по треугольнику мощностей)',Q/1000,'квар']];if(v.Pout>0){const eta=v.Pout*1000/v.P;rows.push(['Оценка КПД',eta*100,'%',eta<=1?'ok':'bad'],['Потери активной мощности',v.P-v.Pout*1000,'Вт',eta<=1?'ok':'bad']);if(eta>1)rows.push(['Проверка','Мощность на валу больше входной активной мощности — проверьте единицы и измерения','','bad'])}else rows.push(['КПД','не рассчитан: введите мощность на валу, если она известна','','warn']);rows.push(['Оговорка','При гармониках S=U·I и Q из треугольника могут не описывать полную мощность искажений; для точного результата нужен анализатор мощности.','','warn']);return rows},th:'S=√3·U·I для 3 фаз, S=U·I для 1 фазы; cosφ=P/S; Q=√(S²−P²); η=P₂/P₁. Вводите активную мощность в ваттах и мощность на валу в кВт. При несинусоидальных токах используйте прибор, измеряющий истинную мощность.',t:[[{ph:3,U:400,I:27,P:15000,Pout:13.5},0,18.7061487,.001],[{ph:1,U:230,I:10,P:2300,Pout:0},1,1,.0001]]}
,{id:'motor_speed_torque',s:'mot',w:25,n:'Электродвигатель: синхронная скорость, скольжение и момент',y:'двигатель частота число полюсов синхронная скорость скольжение момент на валу мощность',f:[['f','Частота питания',50,'Гц'],['poles','Число полюсов',4,'',[[2,'2'],[4,'4'],[6,'6'],[8,'8'],[10,'10'],[12,'12']]],['n','Измеренные обороты',1470,'об/мин'],['P','Мощность на валу',15,'кВт']],fn(v){if(v.f<=0||v.n<0||v.P<0)return[['Ошибка','Частота должна быть > 0; обороты и мощность неотрицательны','','bad']];const ns=120*v.f/v.poles,slip=(ns-v.n)/ns*100,M=v.n>0?9550*v.P/v.n:NaN;return[['Синхронная скорость',ns,'об/мин'],['Измеренная скорость',v.n,'об/мин'],['Скольжение относительно синхронной скорости',slip,'%',slip<0?'warn':'ok'],['Момент на валу',M,'Н·м'],['Проверка режима',slip<0?'скорость выше синхронной — проверьте частоту, число полюсов или генераторный режим':slip>10?'высокое скольжение: проверьте нагрузку и данные шильдика':'проверьте результат по паспорту двигателя','','warn']]},th:'nₛ=120·f/P, где P — число полюсов; s=(nₛ−n)/nₛ·100%; M=9550·P₂/n при мощности в кВт и скорости в об/мин. У асинхронного двигателя нормальное скольжение зависит от конструкции и нагрузки.',t:[[{f:50,poles:4,n:1470,P:15},0,1500,.001],[{f:50,poles:4,n:1470,P:15},3,97.44898,.01]]}

,{id:'motor_select',estimate:true,estimateFields:['Pload','sf','margin','f','poles','U','ph','cos','eta','duty','mount','frame','shaft','mass'],estimateAdvanced:['sf','margin','f','cos','eta','duty','mount','frame','shaft','mass'],adv:["mount","frame","shaft","mass"],s:'mot',w:26,n:'Подбор электродвигателя по нагрузке и режиму',y:'подбор выбор электродвигателя мощность нагрузка кВт номинальная мощность сервис фактор запас мощности скорость обороты полюса IEC NEMA напряжение ток монтаж исполнение масса вал габарит',f:[['Pload','Требуемая мощность на валу нагрузки',11,'кВт'],['sf','Коэффициент запаса / service factor нагрузки',1.15,''],['margin','Дополнительный запас к расчётной мощности',10,'%'],['f','Частота питания',50,'Гц'],['poles','Число полюсов',4,'',[[2,'2 полюса'],[4,'4 полюса'],[6,'6 полюсов'],[8,'8 полюсов'],[10,'10 полюсов'],[12,'12 полюсов']]],['U','Линейное напряжение',400,'В'],['ph','Питание',3,'',[[3,'3-фазный AC'],[1,'1-фазный AC']]],['cos','Ожидаемый cosφ',.84,''],['eta','Ожидаемый КПД',.9,''],['duty','Режим работы', 'S1','',[['S1','S1 — продолжительный'],['S2','S2 — кратковременный'],['S3','S3 — повторно-кратковременный'],['S4','S4 — с пусками']]],['mount','Монтажное исполнение','любое','',[['любое','Не задано / любое'],['B3','B3 — лапы'],['B5','B5 — фланец'],['B35','B35 — лапы и фланец'],['V1','V1 — вертикальный фланец']]],['frame','Высота оси известного места, мм (0 — не задана)',0,'мм'],['shaft','Диаметр имеющегося вала/муфты (0 — не задан)',0,'мм'],['mass','Ограничение массы двигателя, кг (0 — без ограничения)',0,'кг']],fn(v){if(v.calcMode==='estimate')return estimateMotorSelect(v);const powers=[0.06,.09,.12,.18,.25,.37,.55,.75,1.1,1.5,2.2,3,4,5.5,7.5,11,15,18.5,22,30,37,45,55,75,90,110,132,160,200,250,315,355,400,450,500];if(v.Pload<=0||v.sf<=0||v.margin<0||v.f<=0||v.U<=0||v.cos<=0||v.cos>1||v.eta<=0||v.eta>1||v.frame<0||v.shaft<0||v.mass<0)return[['Ошибка ввода','Мощность, запас нагрузки, частота и напряжение должны быть положительными; cosφ и КПД — в (0; 1], остальные ограничения неотрицательны','','bad']];const req=v.Pload*v.sf*(1+v.margin/100),rated=powers.find(p=>p>=req)||null,ns=120*v.f/v.poles,rows=[['Расчётная мощность нагрузки с запасами',req,'кВт'],['Ближайшая стандартная мощность не ниже расчётной',rated===null?'выше встроенного диапазона 500 кВт':rated,'кВт',rated===null?'bad':'ok']];if(rated!==null){const I=rated*1000/(Math.sqrt(v.ph===3?3:1)*v.U*v.cos*v.eta),torque=9550*rated/(ns*.97);rows.push(['Оценочный номинальный ток',I,'А'],['Оценочный вход мощности',rated/v.eta,'кВт'],['Оценочный момент при скорости ≈ 97 % синхронной',torque,'Н·м'],['Запас выбранной мощности относительно расчётной',(rated/req-1)*100,'%'])}rows.push(['Синхронная скорость',ns,'об/мин'],['Режим',v.duty,''],['Монтажное исполнение',v.mount,''],['Размеры и масса',v.frame>0||v.shaft>0||v.mass>0?`Введено: высота оси ${v.frame||'не задана'} мм; диаметр вала ${v.shaft||'не задан'} мм; предел массы ${v.mass||'не задан'} кг`:'не заданы — сравните с каталогом выбранного производителя',''],ROW.limitation('Важное ограничение','Предварительный подбор по мощности, скорости и электропитанию. Размер рамы, вал, масса, КПД-класс, пусковой момент и совместимость с нагрузкой не определяются универсально без каталога конкретного изготовителя. Сверьте напряжение/соединение Δ/Y, режим S2–S4, условия среды, охлаждение, тормоз и допустимую частоту пусков.','', 'motor.select.scope',{limitationText:'предварительный подбор двигателя: каталог, вал, масса, пусковой момент и условия эксплуатации требуют подтверждения'}));const lowerPowers=powers.filter(p=>p<req),nearestLower=lowerPowers[lowerPowers.length-1];
  rows.push(['Отклонённые меньшие стандартные мощности',lowerPowers.length?`ближайшие: ${lowerPowers.slice(-3).map(x=>fm(x,2)).join(', ')} кВт < ${fm(req,2)} кВт`:'нет',''],['Причина выбора мощности двигателя',rated===null?`Требуемая мощность ${fm(req,2)} кВт выше встроенного ряда до 500 кВт — выберите двигатель по каталогу.`:`Расчётная мощность Pрасч = Pнагр·sf·(1+запас/100) = ${fm(v.Pload,2)}·${fm(v.sf,2)}·(1+${fm(v.margin,2)}/100) = ${fm(req,2)} кВт. Принята ближайшая стандартная мощность ${fm(rated,2)} кВт из ряда IEC ≥ расчётной${nearestLower?`; ближайший меньший номинал ${fm(nearestLower,2)} кВт < ${fm(req,2)} кВт отклонён`:''}. Запас относительно расчётной ${fm((rated/req-1)*100,1)} %; проверить момент пуска, режим ${v.duty}, монтаж и каталог изготовителя.`,'',rated===null?'bad':'ok']);
  return rows},th:'Алгоритм: Pвыбора = Pнагрузки × service factor × (1 + запас %); затем выбирается следующая большая мощность из распространённого ряда. Ток — оценка I=P₂/(√3·U·cosφ·η) для 3 фаз или I=P₂/(U·cosφ·η) для 1 фазы. Синхронная скорость nₛ=120f/p; для момента использовано приближение 97 % nₛ. Это не замена каталожному подбору: габарит IEC/NEMA, диаметр вала, масса и монтаж должны подтверждаться по каталогу изготовителя; поле размеров — для проверки совместимости с существующей установкой, а не источник выдуманного соответствия.',t:[[{Pload:11,sf:1,margin:0,f:50,poles:4,U:400,ph:3,cos:1,eta:1,duty:'S1',mount:'любое',frame:0,shaft:0,mass:0},0,11,.001],[{Pload:11,sf:1.15,margin:10,f:50,poles:4,U:400,ph:3,cos:.84,eta:.9,duty:'S1',mount:'любое',frame:0,shaft:0,mass:0},1,15,.001],[{Pload:0},0,'Мощность, запас нагрузки, частота и напряжение должны быть положительными; cosφ и КПД — в (0; 1], остальные ограничения неотрицательны']]} ,
,{id:'voltage_dbm',s:'el',w:30,n:'Напряжение ↔ dBm и мощность',y:'dBm dbm напряжение мощность 50 75 600 ом rms peak peak-to-peak вольт милливольт микровольт',f:[['mode','Направление преобразования','v2dbm','',[['v2dbm','Напряжение → dBm и мощность'],['dbm2v','dBm → напряжение и мощность']]],['Z','Опорное сопротивление',50,'Ом'],['v','Напряжение',1,'В'],['unit','Единицы напряжения','V','',[['V','В'],['mV','мВ'],['uV','мкВ']]],['vtype','Что задано','rms','',[['rms','Действующее RMS'],['peak','Пиковое (от среднего уровня до пика)'],['pp','Размах peak-to-peak']]],['wave','Форма сигнала','sine','',[['sine','Синусоидальная'],['square','Прямоугольная симметричная'],['triangle','Треугольная симметричная']]],['dbm','Уровень мощности',0,'dBm']],fn(v){if(!Number.isFinite(v.Z)||v.Z<=0)return[['Ошибка','Опорное сопротивление должно быть положительным','','bad']];const unit={V:1,mV:1e-3,uV:1e-6}[v.unit]||1;const vrmsFrom=(x)=>{const a=x*unit;if(v.vtype==='rms')return a;const peak=v.vtype==='pp'?a/2:a;return peak/(v.wave==='sine'?Math.sqrt(2):v.wave==='triangle'?Math.sqrt(3):1)};const dbmFrom=(r)=>10*Math.log10((r*r/v.Z)/1e-3);const voltageFrom=(d)=>Math.sqrt(v.Z*1e-3*Math.pow(10,d/10));let rms,dbm,power;if(v.mode==='v2dbm'){if(!Number.isFinite(v.v)||v.v<=0)return[['Ошибка','Напряжение должно быть конечным и больше нуля','','bad']];rms=vrmsFrom(v.v);power=rms*rms/v.Z;dbm=dbmFrom(rms)}else{if(!Number.isFinite(v.dbm))return[['Ошибка','Уровень dBm должен быть конечным числом','','bad']];dbm=v.dbm;rms=voltageFrom(dbm);power=rms*rms/v.Z}const peak=rms*(v.wave==='sine'?Math.sqrt(2):v.wave==='triangle'?Math.sqrt(3):1),rows=[['Опорное сопротивление',v.Z,'Ом'],['Действующее напряжение RMS',rms,'В'],['Пиковое напряжение (для выбранной формы)',peak,'В'],['Напряжение peak-to-peak (симметричная форма)',2*peak,'В'],['Мощность в нагрузке',power,'Вт'],['Мощность в нагрузке',power*1000,'мВт'],['Уровень мощности',dbm,'dBm'],['Определение','dBm = 10·log₁₀(P / 1 мВт); напряжение переводится в мощность только при заданном сопротивлении','','ok']];if(v.mode==='dbm2v')rows.push(['Напряжение с учётом выбранной единицы',rms/unit,v.unit==='V'?'В':v.unit==='mV'?'мВ':'мкВ']);rows.push(['Ограничение','Предполагается чисто активная нагрузка Z и заданная симметричная форма сигнала. При комплексном импедансе, смещении DC или неизвестной форме сигнала требуется другая модель. Для прямоугольного сигнала peak и RMS равны по модулю; для треугольного RMS = Vpeak/√3.','','warn']);return rows},th:'Для активного сопротивления P = Vrms²/R и dBm = 10·log₁₀(P/1 мВт). При синусоиде Vpeak = √2·Vrms; для симметричного прямоугольного сигнала Vpeak = Vrms; для симметричного треугольного Vpeak = √3·Vrms. Для заданного peak-to-peak сначала берётся половина размаха. dBm — уровень мощности относительно 1 мВт, а не единица напряжения.',t:[[{mode:'v2dbm',Z:50,v:1,unit:'V',vtype:'rms',wave:'sine'},6,10*Math.log10((1/50)/.001),.0001],[{mode:'v2dbm',Z:50,v:1,unit:'V',vtype:'rms',wave:'sine'},4,0.02,.0001],[{mode:'dbm2v',Z:50,dbm:0,wave:'sine',vtype:'rms',unit:'V'},1,Math.sqrt(.05),.0001],[{mode:'v2dbm',Z:50,v:0,unit:'V',vtype:'rms',wave:'sine'},0,'Напряжение должно быть конечным и больше нуля','','']]}

,{id:'kip_channel_error',estimate:true,estimateFields:['span','lo','eSensor','eTx','eAI','eDisplay'],estimateAdvanced:['lo'],s:'kip',w:31,n:'Суммарная погрешность измерительного канала',y:'кипиa суммарная погрешность измерительный канал датчик преобразователь аналоговый вход контроллер АРМ RSS ГОСТ 34100.3 JCGM 100 IEC 60051',f:[['span','Полный диапазон измерения',100,'ед.'],['lo','Нижний предел шкалы',0,'ед.'],['eSensor','Погрешность датчика, % диапазона',0.5,'%'],['eTx','Погрешность преобразователя, % диапазона',0.2,'%'],['eAI','Погрешность аналогового входа, % диапазона',0.1,'%'],['eDisplay','Погрешность отображения/масштабирования, % диапазона',0.1,'%']],fn(v){if(v.calcMode==='estimate')return estimateKipChannelError(v);if(![v.span,v.lo,v.eSensor,v.eTx,v.eAI,v.eDisplay].every(Number.isFinite)||v.span<=0||[v.eSensor,v.eTx,v.eAI,v.eDisplay].some(x=>x<0||x>100))return[['Ошибка','Диапазон должен быть > 0; погрешности — от 0 до 100 % диапазона','','bad']];const es=[v.eSensor,v.eTx,v.eAI,v.eDisplay],rss=Math.sqrt(es.reduce((a,x)=>a+x*x,0)),worst=es.reduce((a,x)=>a+x,0),scale=v.span/100;return[['Суммарная погрешность по RSS (независимые составляющие)',rss,'% диапазона'],['Погрешность RSS в инженерных единицах',rss*scale,'ед.'],['Погрешность RSS относительно нижнего предела',`${fm(v.lo-rss*scale,5)} … ${fm(v.lo+v.span+rss*scale,5)}`,'ед. (границы с учётом ошибки)','warn'],['Предельная сумма модулей (worst-case)',worst,'% диапазона'],['Предельная сумма модулей',worst*scale,'ед.'],['Оговорка','Все введённые значения трактуются как погрешности в % полного диапазона. RSS применим только при обоснованной независимости составляющих и сопоставимых статистических интерпретациях; паспортные пределы не следует автоматически считать стандартными неопределённостями.','','warn']]},th:'RSS = √(e₁²+e₂²+…); worst-case = Σ|eᵢ|. Введённые значения — проценты полного диапазона, а не проценты показания. Для метрологически корректной оценки неопределённости нужно учитывать распределения, коэффициенты охвата, корреляцию, разрешение и методику измерений; данный калькулятор даёт инженерную оценку по заданным пределам.',t:[[{span:100,lo:0,eSensor:.5,eTx:.2,eAI:.1,eDisplay:.1},0,Math.sqrt(.31),.0001],[{span:100,lo:0,eSensor:.5,eTx:.2,eAI:.1,eDisplay:.1},3,.9,.0001],[{span:0},0,'Диапазон должен быть > 0; погрешности — от 0 до 100 % диапазона']]}
,{id:'pid_zn_tuning',s:'asu',w:32,n:'ПИД-регулятор: предварительная настройка Циглера—Николса',y:'PID ПИД настройка Ziegler Nichols Циглер Николс коэффициент усиление Kp Ki Kd постоянная времени запаздывание',f:[['mode','Тип регулятора','PID','',[['P','P — пропорциональный'],['PI','PI — пропорционально-интегральный'],['PID','PID — пропорционально-интегрально-дифференциальный']]],['K','Коэффициент усиления объекта K',1,''],['tau','Постоянная времени объекта τ',10,'с'],['L','Время запаздывания L',2,'с']],fn(v){if(!Number.isFinite(v.K)||!Number.isFinite(v.tau)||!Number.isFinite(v.L)||v.K<=0||v.tau<=0||v.L<=0)return[['Ошибка','K, τ и L должны быть конечными положительными значениями','','bad']];const m=v.mode;let Kp,Ti=Infinity,Td=0;if(m==='P')Kp=v.tau/(v.K*v.L);else if(m==='PI'){Kp=.9*v.tau/(v.K*v.L);Ti=3.33*v.L}else{Kp=1.2*v.tau/(v.K*v.L);Ti=2*v.L;Td=.5*v.L}const Ki=Number.isFinite(Ti)?Kp/Ti:0,Kd=Kp*Td;return[['Метод','Циглер—Николс, кривая разгона (реакционная кривая)','','warn'],['Тип регулятора',m,''],['Пропорциональный коэффициент Kp',Kp,''],['Время интегрирования Ti',Number.isFinite(Ti)?Ti:'не используется','с'],['Интегральный коэффициент Ki = Kp/Ti',Ki,'1/с'],['Время дифференцирования Td',Td,'с'],['Дифференциальный коэффициент Kd = Kp·Td',Kd,'с'],['Оговорка','Это начальная эмпирическая настройка для объекта, приближённо описываемого кривой разгона. Метод может давать агрессивные настройки и не гарантирует устойчивость; проверьте направление действия, ограничения исполнительного механизма, насыщение интегратора, шум датчика и безопасность процесса.','','warn']]},th:'Метод Циглера—Николса по кривой разгона: P: Kp=τ/(KL); PI: Kp=0,9τ/(KL), Ti=3,33L; PID: Kp=1,2τ/(KL), Ti=2L, Td=0,5L. Приведены коэффициенты параллельной формы: Ki=Kp/Ti, Kd=Kp·Td. Сверьте форму уравнения и единицы с конкретным контроллером.',t:[[{mode:'P',K:1,tau:10,L:2},2,5,.0001],[{mode:'PI',K:1,tau:10,L:2},2,4.5,.0001],[{mode:'PID',K:1,tau:10,L:2},2,6,.0001],[{mode:'PID',K:0},0,'K, τ и L должны быть конечными положительными значениями']]}

];

/* Standard component nominal selection: only preferred values are emitted, never arbitrary ideal values. */
NEW.push({id:'passive_component_network_select',adv:["series","tol","Ptotal","margin","V","I"],s:'el',w:1,n:'Подбор реальных номиналов R/C/L для последовательной и параллельной цепи',y:'резистор конденсатор индуктивность номинал стандартный ряд E12 E24 E96 мощность напряжение ток последовательное параллельное соединение подбор компонентов',f:[
 ['kind','Тип компонента','R','',[['R','Резистор'],['C','Конденсатор'],['L','Индуктивность']]],
 ['connection','Соединение','series','',[['series','Последовательное'],['parallel','Параллельное']]],
 ['target','Требуемый эквивалентный номинал',200,''],
 ['unit','Единица целевого номинала','ohm','',[['ohm','Ом'],['kohm','кОм'],['Mohm','МОм'],['pF','пФ'],['nF','нФ'],['uF','мкФ'],['mF','мФ'],['F','Ф'],['nH','нГн'],['uH','мкГн'],['mH','мГн'],['H','Гн']]],
 ['count','Количество одинаковых компонентов',2,'шт'],
 ['series','Ряд предпочтительных номиналов','E24','',[['E6','E6 — грубый ряд'],['E12','E12 — распространённый ряд'],['E24','E24 — точнее'],['E96','E96 — точный ряд']]],
 ['tol','Допуск компонента','5','',[['20','±20 %'],['10','±10 %'],['5','±5 %'],['2','±2 %'],['1','±1 %'],['0.5','±0,5 %'],['0.1','±0,1 %']]],
 ['Ptotal','Требуемая суммарная рассеиваемая мощность резисторов',5,'Вт'],
 ['margin','Запас по мощности',2,''],
 ['V','Рабочее напряжение (для выбора рейтинга C; 0 — не задано)',0,'В'],
 ['I','Рабочий ток (для выбора рейтинга L; 0 — не задан)',0,'А']
],fn(v){
 const fail=m=>[['Ошибка ввода',m,'','bad']];
 if(!Number.isFinite(v.target)||v.target<=0||!Number.isInteger(v.count)||v.count<1||v.count>20||!['R','C','L'].includes(v.kind)||!['series','parallel'].includes(v.connection)||!['E6','E12','E24','E96'].includes(v.series)||!Number.isFinite(v.Ptotal)||v.Ptotal<0||!Number.isFinite(v.margin)||v.margin<1||v.margin>5||!Number.isFinite(v.V)||v.V<0||!Number.isFinite(v.I)||v.I<0)return fail('Номинал > 0; число компонентов — целое 1…20; запас мощности 1…5; мощность, напряжение и ток неотрицательны.');
 const units={ohm:1,kohm:1e3,Mohm:1e6,pF:1e-12,nF:1e-9,uF:1e-6,mF:1e-3,F:1,nH:1e-9,uH:1e-6,mH:1e-3,H:1};
 const compatible=v.kind==='R'?['ohm','kohm','Mohm']:v.kind==='C'?['pF','nF','uF','mF','F']:['nH','uH','mH','H'];
 if(!compatible.includes(v.unit))return fail(v.kind==='R'?'Для резистора выберите Ом, кОм или МОм.':v.kind==='C'?'Для конденсатора выберите пФ, нФ, мкФ, мФ или Ф.':'Для индуктивности выберите нГн, мкГн, мГн или Гн.');
 const E={E6:[1,1.5,2.2,3.3,4.7,6.8],E12:[1,1.2,1.5,1.8,2.2,2.7,3.3,3.9,4.7,5.6,6.8,8.2],E24:[1,1.1,1.2,1.3,1.5,1.6,1.8,2,2.2,2.4,2.7,3,3.3,3.6,3.9,4.3,4.7,5.1,5.6,6.2,6.8,7.5,8.2,9.1],E96:[1,1.02,1.05,1.07,1.1,1.13,1.15,1.18,1.21,1.24,1.27,1.3,1.33,1.37,1.4,1.43,1.47,1.5,1.54,1.58,1.62,1.65,1.69,1.74,1.78,1.82,1.87,1.91,1.96,2,2.05,2.1,2.15,2.21,2.26,2.32,2.37,2.43,2.49,2.55,2.61,2.67,2.74,2.8,2.87,2.94,3.01,3.09,3.16,3.24,3.32,3.4,3.48,3.57,3.65,3.74,3.83,3.92,4.02,4.12,4.22,4.32,4.42,4.53,4.64,4.75,4.87,4.99,5.11,5.23,5.36,5.49,5.62,5.76,5.9,6.04,6.19,6.34,6.49,6.65,6.81,6.98,7.15,7.32,7.5,7.68,7.87,8.06,8.25,8.45,8.66,8.87,9.09,9.31,9.53,9.76]};
 const total=v.target*units[v.unit];
 const componentIdeal=v.kind==='R'?(v.connection==='series'?total/v.count:total*v.count):(v.connection==='series'?total*v.count:total/v.count);
 function nearest(raw){if(!Number.isFinite(raw)||raw<=0)return null;const decade=Math.pow(10,Math.floor(Math.log10(raw)));let best=null,err=Infinity;for(const d of [decade/10,decade,decade*10])for(const n of E[v.series]){const x=n*d,e=Math.abs(Math.log(x/raw));if(e<err){best=x;err=e}}return best}
 const chosen=nearest(componentIdeal),equiv=v.kind==='R'?(v.connection==='series'?chosen*v.count:chosen/v.count):(v.connection==='series'?chosen/v.count:chosen*v.count),errPct=(equiv/total-1)*100;
 const pretty=(x,kind)=>{if(kind==='R'){if(x>=1e6)return fm(x/1e6,4)+' МОм';if(x>=1e3)return fm(x/1e3,4)+' кОм';return fm(x,4)+' Ом'}if(kind==='C'){if(x>=1)return fm(x,4)+' Ф';if(x>=1e-3)return fm(x*1e3,4)+' мФ';if(x>=1e-6)return fm(x*1e6,4)+' мкФ';if(x>=1e-9)return fm(x*1e9,4)+' нФ';return fm(x*1e12,4)+' пФ'}if(x>=1)return fm(x,4)+' Гн';if(x>=1e-3)return fm(x*1e3,4)+' мГн';if(x>=1e-6)return fm(x*1e6,4)+' мкГн';return fm(x*1e9,4)+' нГн'};
 const rows=[['Количество и соединение',`${v.count} шт.; ${v.connection==='series'?'последовательно':'параллельно'}`,''],['Идеальный номинал одного элемента',pretty(componentIdeal,v.kind),''],['Рекомендуемый стандартный номинал одного элемента',Number((chosen/units[v.unit]).toPrecision(12)),v.unit==='ohm'?'Ом':v.unit==='kohm'?'кОм':v.unit==='Mohm'?'МОм':v.unit,'ok'],['Реальный эквивалент из выбранных номиналов',Number((equiv/units[v.unit]).toPrecision(12)),v.unit==='ohm'?'Ом':v.unit==='kohm'?'кОм':v.unit==='Mohm'?'МОм':v.unit],['Отклонение эквивалента от цели',errPct,'% ',Math.abs(errPct)<=Number(v.tol)?'ok':'warn'],['Выбранный ряд',v.series,''],['Допуск каждого компонента',`±${v.tol} %`,'']];
 if(v.kind==='R'){
  const ratings=[.0625,.1,.125,.25,.33,.5,.6,1,2,3,5,7,10,15,20,25,50,100,200,300,500];
  const eachP=v.Ptotal/v.count,needed=eachP*v.margin,rec=ratings.find(x=>x>=needed);
  rows.push(['Требуемая суммарная мощность',v.Ptotal,'Вт'],['Расчётная мощность на один одинаковый резистор',eachP,'Вт'],['Требуемый паспортный номинал с запасом',needed,'Вт'],['Рекомендуемая стандартная мощность каждого резистора',rec?pretty(rec,'R').replace(' Ом',' Вт'): 'выше 500 Вт — подобрать по каталогу','',rec?'ok':'warn']);
  rows.push(['Проверка мощности','Для одинаковых номиналов в идеальной цепи мощность делится между элементами; проверьте также рабочее напряжение, импульсную нагрузку, дерейтинг и охлаждение.','','warn']);
 } else if(v.kind==='C'){
  const volts=[2.5,4,6.3,10,16,25,35,50,63,100,160,200,250,275,300,350,400,450,500,630,1000,1600,2000];
  const rec=v.V>0?volts.find(x=>x>=v.V*1.25):null;
  rows.push(['Рабочее напряжение',v.V>0?v.V+' В':'не задано',''],['Рекомендуемое паспортное напряжение',v.V>0?(rec?rec+' В':'выше 2000 В — подобрать по каталогу'):'введите напряжение для подбора','',v.V>0?(rec?'ok':'warn'):'warn'],['Ограничение конденсаторов','Предпочтительный номинал не гарантирует доступность при любом напряжении, диэлектрике, корпусе и допуске. Для последовательного соединения конденсаторов нужен расчёт балансировочных резисторов/напряжений; деление напряжения не гарантировано.','','warn']);
 } else {
  const currents=[.05,.1,.15,.22,.33,.47,.68,1,1.5,2,3,4,5,7,10,15,20,30,50,75,100];
  const rec=v.I>0?currents.find(x=>x>=v.I*1.25):null;
  rows.push(['Рабочий ток',v.I>0?v.I+' А':'не задан',''],['Рекомендуемый паспортный ток дросселя',v.I>0?(rec?rec+' А':'выше 100 А — подобрать по каталогу'):'введите ток для подбора','',v.I>0?(rec?'ok':'warn'):'warn'],['Ограничение индуктивностей','Для параллельных/последовательных катушек формула справедлива для идеальных невзаимосвязанных элементов. Реальные катушки имеют допуск, DCR, ток насыщения, потери и магнитную связь; проверяйте datasheet.','','warn']);
 }
 rows.push(['Доступность','Показаны только распространённые предпочтительные номиналы и типовые рейтинги, а не выдуманная точная деталь. Наличие конкретного компонента, корпус, технология, допуск, мощность/напряжение/ток и производитель подтверждаются каталогом поставщика.','','warn']);
 const pcDecade=Math.pow(10,Math.floor(Math.log10(componentIdeal))),pcCandidates=[];for(const d of [pcDecade/10,pcDecade,pcDecade*10])for(const n of E[v.series])pcCandidates.push(+(n*d).toPrecision(12));const pcSorted=[...new Set(pcCandidates)].sort((a,b)=>a-b),pcBelow=pcSorted.filter(x=>x<componentIdeal).slice(-3),pcAbove=pcSorted.filter(x=>x>componentIdeal).slice(0,3),pcAlt=pcSorted.filter(x=>Math.abs(x-chosen)>1e-12).map(x=>({x,err:Math.abs(Math.log(x/componentIdeal))})).sort((a,b)=>a.err-b.err).slice(0,3);
 rows.push(['Отклонённые меньшие номиналы ряда',pcBelow.length?pcBelow.map(x=>pretty(x,v.kind)).join(', ')+' < '+pretty(componentIdeal,v.kind):'нет',''],['Отклонённые большие номиналы ряда',pcAbove.length?pcAbove.map(x=>pretty(x,v.kind)).join(', ')+' > '+pretty(componentIdeal,v.kind):'нет',''],['Причина выбора номинала',`Идеальный номинал одного элемента ${pretty(componentIdeal,v.kind)}; в ряду ${v.series} выбран ближайший стандартный номинал ${pretty(chosen,v.kind)} (отклонение эквивалента ${fm(errPct,2)} % при допуске ±${v.tol} %). Ближайшие альтернативы: ${pcAlt.map(a=>`${pretty(a.x,v.kind)} — ${fm((Math.exp(a.err)-1)*100,2)} %`).join('; ')}.`,'',Math.abs(errPct)<=Number(v.tol)?'ok':'warn']);
 return rows;
},th:'Для одинаковых элементов: Rпосл=nR, Rпар=R/n; для идеальных C и L без взаимной связи: Xпосл=nX, Xпар=X/n. Поэтому требуемый номинал одного элемента зависит от типа компонента и топологии. Каждый номинал округляется к указанному предпочтительному ряду E6/E12/E24/E96, затем пересчитывается фактический эквивалент и ошибка. Мощность резистора распределяется только для одинаковых номиналов в идеальных условиях; запас по мощности не заменяет проверку температуры, импульсов, рабочего напряжения и дерейтинга. Для реального заказа сверяйте точную деталь с каталогом производителя.',t:[[{kind:'R',connection:'series',target:200,unit:'ohm',count:2,series:'E24',tol:'5',Ptotal:5,margin:2,V:0,I:0},2,100,.0001],[{kind:'R',connection:'parallel',target:200,unit:'ohm',count:2,series:'E24',tol:'5',Ptotal:5,margin:2,V:0,I:0},2,390,.0001],[{kind:'C',connection:'parallel',target:100,unit:'nF',count:2,series:'E12',tol:'10',Ptotal:0,margin:2,V:50,I:0},2,47,.0001],[{kind:'L',connection:'series',target:10,unit:'uH',count:2,series:'E12',tol:'10',Ptotal:0,margin:2,V:0,I:1},2,22,.0001]]});

NEW.forEach(t=>{if(Array.isArray(t.f))t.f.forEach(()=>0)});
T.push(...NEW.filter(Boolean));
T.push(...COMPETITOR_ADDITIONS.filter(Boolean));

// Motor branch circuit per IEC 60947-4-1 and ПУЭ — data in motor-data.js and iec-motor-data.js.
if(typeof module!=='undefined'&&typeof require==='function'){try{require('./motor-data.js')}catch(e){}}
if(typeof module!=='undefined'&&typeof require==='function'){try{require('./iec-motor-data.js')}catch(e){}}
const motorDataOf=()=>(typeof globalThis!=='undefined'&&globalThis.EAMotorData)||(typeof window!=='undefined'&&window.EAMotorData)||null;
const iecMotorDataOf=()=>(typeof globalThis!=='undefined'&&globalThis.EAIecMotorData)||(typeof window!=='undefined'&&window.EAIecMotorData)||null;
const motorHpList=['1/6','1/4','1/3','1/2','3/4','1','1-1/2','2','3','5','7-1/2','10','15','20','25','30','40','50','60','75','100','125','150','200','250','300','350','400','450','500'];

function motorIecRows(v){
 const C=standardRules('iec','motor-annex-g')||iecMotorDataOf();if(!C)return[['Данные недоступны','Таблицы двигателей не загружены','','bad']];
 const ph=String(v.phase);
 if(ph!=='3')return[['Нет таблицы','IEC 60947-4-1, Annex G, Table G.1 содержит только трёхфазные двигатели с короткозамкнутым ротором. Для выбранного типа двигателя таблицы нет; расчёт не выполняется.','','bad']];
 const V=String(v.V),hp=String(v.hp),col=C.threePhase.columns[V];
 if(!col)return[['Нет значения','В IEC 60947-4-1, Annex G, Table G.1 нет столбца для напряжения '+V+' В.','','bad']];
 const i=C.threePhase.hp.indexOf(hp);
 if(i<0)return[['Нет значения','В IEC 60947-4-1, Annex G, Table G.1 нет строки для '+hp+' hp (таблица содержит 1/2…500 hp).','','bad']];
 if(col[i]==null)return[['Нет значения','В таблице нет тока для сочетания «'+hp+' hp, '+V+' В».','','bad']];
 const flc=col[i],In=+v.Ifl||0,design=In>0?In:flc;
 const rows=[['Ток полной нагрузки по таблице (справочно)',flc,'А','ok']];
 const band={'115':'110–120 В','200':'200 В','208':'208 В','230':'220–240 В','460':'440–480 В','575':'550–600 В'}[V];
 if(band&&band!==V+' В')rows.push(['Столбец таблицы для напряжения '+V+' В',band,'','']);
 rows.push(['Статус значения','Ориентировочное значение для выбора коммутационного аппарата; для проводников и защиты используйте паспортный ток двигателя.','','warn']);
 if(In>0)rows.push(['Расчётный ток по паспортной табличке',In,'А','ok']);
 else rows.push(['Расчётный ток','Паспортный ток не задан; принят табличный ток. Для защиты двигателя нужен паспортный ток.','','warn']);
 rows.push(['Длительно допустимый ток проводника ≥ расчётного тока (IEC 60364-5-52, 523.1)',design,'А']);
 const tc=String(v.tripClass||'10'),T=C.tripClasses[tc];
 if(T){
  rows.push(['Класс отключения реле перегрузки (IEC 60947-4-1, таблица 2): '+tc,(T.D||'—')+(T.E?' / '+T.E:''),'']);
  rows.push(['Уставка реле перегрузки (IEC 60947-4-1, 5.7.4)',design,'А (ориентир)','warn']);
  rows.push(['Пояснение к уставке','Стандарт задаёт класс отключения и диапазон уставки, но не процент от тока двигателя. Уставку выбирают по паспортному току и данным изготовителя.','','warn']);
 }else rows.push(['Класс отключения','Выберите класс отключения из таблицы 2 IEC 60947-4-1.','','bad']);
 rows.push(['Защита от короткого замыкания','Номинал и тип аппарата выбирают по таблице координации изготовителя (IEC 60947-4-1, 5.8); стандарт не задаёт процент от тока двигателя.','','warn']);
 rows.push(['Тип координации (IEC 60947-4-1, 8.2.5.1)',String(v.coord||'1')==='2'?'Тип 2: после КЗ пускатель пригоден к дальнейшей работе':'Тип 1: после КЗ допускается замена частей пускателя','']);
 rows.push(['Основание','IEC 60947-4-1: Annex G, Table G.1; Table 2; 5.7.4; 5.8; 8.2.5.1. IEC 60364-5-52: 523.1.','']);
 return rows;
}
function motorPueRows(v){
 const ph=String(v.phase);
 if(ph!=='3')return[['Нет правила','ПУЭ 3.1.12 задаёт длительно допустимый ток проводников ответвлений только к короткозамкнутым (трёхфазным асинхронным) двигателям. Для выбранного типа двигателя этого правила в ПУЭ нет; расчёт не выполняется.','','bad']];
 const In=+v.Ifl||0;
 if(!(In>0))return[['Нет данных','В ПУЭ нет таблицы токов полной нагрузки двигателей. Введите паспортный (номинальный) ток двигателя.','','bad']];
 const rules=standardRules('pue','motor-branch')||{};
 const zone=String(v.pueZone||'normal'),k=Number((rules.zoneFactors||{})[zone]);
 if(!(k>0))return[['Нет правила','Выберите зону установки двигателя из списка.','','bad']];
 const Iz=In*k/100;
 const rows=[['Номинальный ток двигателя (по паспорту)',In,'А','ok'],['Длительно допустимый ток проводника ответвления (ПУЭ 3.1.12): '+k+' % номинального тока',Iz,'А','ok']];
 const trip=String(v.pueTrip||'fuse'),ratio=Number((rules.protectionRatios||{})[trip]||0),label=String((rules.protectionLabels||{})[trip]||'');
 if(!ratio)return[['Нет правила','Выберите тип аппарата защиты из списка.','','bad']];
 const maxDev=Iz*ratio/100;
 rows.push(['Наибольший номинал аппарата защиты по отношению к проводнику (ПУЭ 3.1.9): '+ratio+' % для варианта «'+label+'»',maxDev,'А']);
 const LRC=+v.LRC||0;
 if(trip==='fuse'){
  const start=String(v.pueStart||'light'),sr=rules.startRatios||{};
  if(LRC>0){
   if(start==='light')rows.push(['Минимальный номинал плавкой вставки по пусковому току (ПУЭ 5.3.56): Iпуск / 2,5',LRC/sr.light,'А']);
   else if(start==='heavy')rows.push(['Номинал плавкой вставки по пусковому току (ПУЭ 5.3.56): Iпуск / 2,0 … Iпуск / 1,6',LRC/sr.heavy,'… '+LRC/sr.responsible,'А']);
   else rows.push(['Номинал плавкой вставки по пусковому току (ПУЭ 5.3.56): Iпуск / 1,6',LRC/sr.responsible,'А']);
   const need=LRC/(Number(sr[start])||Number(sr.responsible));
   rows.push(['Совместимость пускового предела с пределом по 3.1.9',need<=maxDev+1e-9?'Выполняется: можно выбрать вставку в допустимом диапазоне':'Не выполняется: пусковой предел превышает предел по 3.1.9, нужно большее сечение проводника','',need<=maxDev+1e-9?'ok':'bad']);
   rows.push(['Проверка','Номинал вставки должен быть не меньше пускового предела и не больше предела по 3.1.9. Если пределы несовместимы, увеличьте сечение проводника.','','warn']);
  }else rows.push(['Пусковой ток','Для выбора плавкой вставки по 5.3.56 нужен пусковой ток двигателя. Без него проверяется только предел по 3.1.9.','','warn']);
 }else rows.push(['Пусковой ток','ПУЭ 5.3.56 не задаёт числового отношения пускового тока к номиналу автоматического выключателя; выключатель проверяют по 3.1.9 и условию отключения КЗ.','','warn']);
 const dev=+v.pueProtI||0;
 if(dev>0){
  rows.push(['Принятый номинал аппарата защиты',dev,'А']);
  rows.push(['Проверка по 3.1.9',dev<=maxDev+1e-9?'Выполняется: номинал не превышает предел':'Не выполняется: номинал превышает предел, нужно большее сечение проводника','',dev<=maxDev+1e-9?'ok':'bad']);
 }
 rows.push(['Уставка теплового реле перегрузки (ПУЭ 5.3.57)',In,'А (по номинальному току)','warn']);
 rows.push(['Пояснение к перегрузке','ПУЭ 5.3.57 требует защиту с выдержкой времени (тепловое реле или другое устройство) и не задаёт процент от номинального тока. Защита не требуется для повторно-кратковременного режима.','','warn']);
 rows.push(['Основание','ПУЭ: 3.1.9, 3.1.12, 5.3.56, 5.3.57.','']);
 return rows;
}
T.push({id:'motor_nec_430',estimate:true,estimateFields:['phase','hp','V','Ifl'],adv:["LRC","tripClass","pueZone","pueStart","pueTrip","pueProtI"],s:'mot',w:1,n:'Двигатель: ток полной нагрузки, проводники, перегрузка и защита от КЗ',
y:'двигатель iec 60947-4-1 пуэ 3.1.9 3.1.12 5.3.56 5.3.57 ток полной нагрузки flc таблица g.1 проводник перегрузка защита короткого замыкания предохранитель автомат hp л.с.',
show:{pueZone:{field:'normProfile',equals:'pue'},pueStart:{field:'normProfile',equals:'pue'},pueTrip:{field:'normProfile',equals:'pue'},pueProtI:{field:'normProfile',equals:'pue'},tripClass:{field:'normProfile',equals:'iec'},coord:{field:'normProfile',equals:'iec'},LRC:{field:'normProfile',equals:'pue'},hp:{field:'normProfile',equals:'iec'},V:{field:'normProfile',equals:'iec'}},f:[['phase','Тип двигателя','3','',[['1','однофазный'],['3','трёхфазный асинхронный'],['3w','трёхфазный с фазным ротором'],['2','двухфазный 4-проводный'],['3s','синхронный']]],
 ['hp','Мощность, л.с. (hp)','10','',motorHpList.map(x=>[x,x+' hp'])],
 ['V','Номинальное напряжение двигателя, В','460','',[['115','115'],['200','200'],['208','208'],['230','230'],['460','460'],['575','575'],['2300','2300']]],
 ['Ifl','Ток по паспортной табличке (для проводников и защиты)',0,'А'],
 ['LRC','Ток заторможенного ротора (LRC), если известен',0,'А'],
 ['tripClass','Класс отключения реле перегрузки IEC (таблица 2)','10','',[['2','класс 2'],['3','класс 3'],['5','класс 5'],['10A','класс 10A'],['10','класс 10'],['20','класс 20'],['30','класс 30'],['40','класс 40']]],
 ['coord','Тип координации с аппаратом защиты от КЗ IEC','1','',[['1','тип 1'],['2','тип 2']]],
 ['pueZone','Зона установки двигателя (ПУЭ 3.1.12)','normal','',[['normal','невзрывоопасная зона (100 %)'],['hazardous','взрывоопасная зона (125 %)']]],
 ['pueStart','Условия пуска механизма (ПУЭ 5.3.56)','light','',[['light','лёгкие условия пуска (отношение ≤ 2,5)'],['heavy','тяжёлые условия пуска (2,0–1,6)'],['responsible','ответственный механизм (1,6)']]],
 ['pueTrip','Аппарат защиты от КЗ по ПУЭ 3.1.9','fuse','',[['fuse','предохранитель (300 %)'],['inst','автомат с мгновенным расцепителем (450 %)'],['nonadj','автомат с нерегулируемой обратнозависимой характеристикой (100 %)'],['adj','автомат с регулируемой обратнозависимой характеристикой (125 %)']]],
 ['pueProtI','Принятый номинал аппарата защиты по ПУЭ, если известен',0,'А']],
fn(v){
 if(v.calcMode==='estimate')return estimateMotorNec430(v);
 const profile=String(v.normProfile||'iec');
 if(profile==='pue')return motorPueRows(v);
 if(profile!=='iec')return[['Норматив не реализован','Для профиля '+profile+' в этом расчёте нет таблиц. Выберите IEC или ПУЭ.','','bad']];
 return motorIecRows(v)},
th:'Для IEC проводник принимается по расчётному току (IEC 60364-5-52, 523.1), класс отключения и уставка реле перегрузки — по IEC 60947-4-1 (таблица 2, 5.7.4), координация с аппаратом защиты от КЗ — по таблице изготовителя (5.8). Для напряжений 115, 230, 460 и 575 В используются соседние полосы таблицы G.1 110–120, 220–240, 440–480 и 550–600 В, и выбранная полоса указывается в результате. Для ПУЭ проводник — 100 % или 125 % номинального тока (3.1.12), плавкая вставка — по пусковому току (5.3.56), соотношение с проводником — по 3.1.9, перегрузка — тепловым реле по номинальному току (5.3.57). Конкретные таблицы и пункты указаны в результате.',
t:[[{phase:'3',hp:'10',V:'460'},0,14,0.001],[{phase:'3',hp:'10',V:'460'},4,14,0.001],[{phase:'3',Ifl:20,normProfile:'pue'},1,20,0.001],[{phase:'3',Ifl:20,normProfile:'pue',pueZone:'hazardous'},1,25,0.001]]});

// ПУЭ {{pue.bareWires.number}} — bare wires (АС / М / А) and ПУЭ {{pue.earthElectrode.number}} — minimum sizes of buried earth electrodes.
function citationTable(alias){return Citations&&typeof Citations.tableByAlias==='function'?Citations.tableByAlias('pue',alias):null;}
function tableEntryByKeys(t,keys){
 if(!t||!t.rows)return null;
 const norm=x=>String(x).replace(',','.');
 if(Array.isArray(t.rows)){
  for(const key of keys){const hit=t.rows.find(r=>Array.isArray(r)&&(String(r[0])===String(key)||norm(r[0])===norm(key)));if(hit)return hit.length===2?hit[1]:hit.slice(1);}
  return null;
 }
 for(const key of keys)if(Object.prototype.hasOwnProperty.call(t.rows,key))return t.rows[key];
 if(!keys.length)return null;
 const wanted=norm(keys[keys.length-1]);
 return Object.entries(t.rows).find(([k])=>norm(k)===wanted)?.[1]??null;
}
function tableEntry(t,key){return tableEntryByKeys(t,[String(key)]);}
function normativeApi(){
 const w=typeof window!=='undefined'?window:null,g=typeof globalThis!=='undefined'?globalThis:null;
 const present=(w&&w.EANormative)||(g&&g.EANormative);if(present)return present;
 if(typeof require==='function'){try{return require('./normative.js')}catch(_){return null}}
 return null;
}
function standardRules(profileOrId,ref){
 const w=typeof window!=='undefined'?window:null,g=typeof globalThis!=='undefined'?globalThis:null;
 const N=(w&&w.EANormative)||(g&&g.EANormative);
 if(N&&typeof N.standardRule==='function'){const found=N.standardRule(profileOrId,ref);if(found)return found.rules||{};}
 let S=(g&&g.EANormativeStandards)||(w&&w.EANormativeStandards);
 if(!S&&typeof require==='function'){try{require('./normative-standards.js')}catch(_){}S=(g&&g.EANormativeStandards)||(w&&w.EANormativeStandards);}
 if(S&&S.standards){
  for(const std of Object.values(S.standards)){
   if(!std||(std.id!==profileOrId&&std.profile!==profileOrId))continue;
   for(const doc of Object.values(std.rulesData||{}))if(doc&&(doc.id===ref||doc.kind===ref))return doc.rules||{};
  }
 }
 return null;
}
function r76Rules(){return standardRules('pue','weighing-scales')||{};}
function r76Config(cls,eG){
 const rows=((r76Rules().classes||{})[cls])||[];
 const c=rows.find(x=>eG>=Number(x.minEGram)-1e-12&&(x.maxEGram==null||eG<=Number(x.maxEGram)+1e-12));
 return c?{minN:Number(c.minN),maxN:c.maxN==null?Infinity:Number(c.maxN),minFactor:Number(c.minFactor)}:null;
}
function r76Factor(cls,q){
 const rows=((r76Rules().mpeFactors||{})[cls])||[];
 const hit=rows.find(x=>x.maxQ==null||q<=Number(x.maxQ)+1e-12);
 return hit?Number(hit.factor):NaN;
}
if(typeof module!=='undefined'&&typeof require==='function'){try{require('./normative-extra-data.js')}catch(e){}}
function pueAsConstructionOptions(v,key){
 if(key!=='construction'||String(v.kind)!=='AS')return null;
 const N=(typeof window!=='undefined'&&window.EANormative)||(typeof globalThis!=='undefined'&&globalThis.EANormative);
 const profile=String(v.normProfile||(N&&N.state&&N.state.profile)||'pue');
 if(profile!=='pue')return null;
 const constructions=((standardRules('pue','overhead-lines')||{}).asConstructions||{})[String(+v.S)];
 return constructions?constructions.map(item=>[item.value,`АС ${item.value} мм² (алюминий/сталь)`]):[];
}
T.push({id:'bare_wire_ampacity_pue',adv:["windSpeed","solarRadiation","maxTempC","emissivity","absorption"],s:'cab',w:1,n:'Неизолированные провода: допустимый длительный ток',
y:'неизолированные провода ас м а допустимый ток пуэ {{pue.bareWires.number}} воздушная линия сталеалюминиевые медные алюминиевые вне помещений внутри помещений поправка температура',
show:{construction:[{field:'normProfile',equals:'pue'},{field:'kind',equals:'AS'}],place:{field:'normProfile',equals:'pue'},windSpeed:{field:'normProfile',equals:'iec'},solarRadiation:{field:'normProfile',equals:'iec'},maxTempC:{field:'normProfile',equals:'iec'},emissivity:{field:'normProfile',equals:'iec'},absorption:{field:'normProfile',equals:'iec'}},
profileOptions:{vde:{kind:[['Cu','Медь (PVC/резина/TPE)'],['Al','Алюминий (PVC/резина/TPE)']],S:[[1.5,'1,5 мм²'],[2.5,'2,5 мм²'],[4,'4 мм²'],[6,'6 мм²'],[10,'10 мм²'],[16,'16 мм²'],[25,'25 мм²'],[35,'35 мм²'],[50,'50 мм²'],[70,'70 мм²'],[95,'95 мм²'],[120,'120 мм²']]},place:[['air','Воздух / открытая прокладка'],['pipe','Труба / канал'],['ground','В землю']]},iec:{kind:[['Cu','Медь'],['Al','Алюминий']],S:[[10,'10 мм²'],[16,'16 мм²'],[25,'25 мм²'],[35,'35 мм²'],[50,'50 мм²'],[70,'70 мм²'],[95,'95 мм²'],[120,'120 мм²'],[150,'150 мм²'],[185,'185 мм²'],[240,'240 мм²'],[300,'300 мм²'],[400,'400 мм²'],[500,'500 мм²']],windSpeed:[[0.5,'0,5 м/с'],[1.0,'1,0 м/с'],[2.0,'2,0 м/с']],solarRadiation:[[0,'В тени / без солнца'],[900,'900 Вт/м² (открытое солнце)']],maxTempC:[[70,'70 °C'],[80,'80 °C'],[90,'90 °C']],emissivity:[[0.5,'0,5'],[0.9,'0,9']],absorption:[[0.5,'0,5'],[0.9,'0,9']]},
profileDefaults:{vde:{kind:'Cu',S:2.5,ta:30,place:'air'},iec:{kind:'Cu',S:70,ta:25,windSpeed:0.5,solarRadiation:900,maxTempC:80,emissivity:0.5,absorption:0.5}},
optionsForField(v,key){return pueAsConstructionOptions(v,key)},
f:[['kind','Марка провода / материал','AS','',[['AS','АС, АСКС, АСК, АСКП (алюминий/сталь)'],['M','М (медь)'],['A','А и АКП (алюминий)']]],
 ['S','Номинальное сечение провода',70,'мм²',[[10,'10'],[16,'16'],[25,'25'],[35,'35'],[50,'50'],[70,'70'],[95,'95'],[120,'120'],[150,'150'],[185,'185'],[240,'240'],[300,'300'],[330,'330'],[400,'400'],[500,'500'],[600,'600'],[700,'700']]],
 ['construction','Конструкция провода АС','', '',[['','Выберите конструкцию']]],
 ['place','Прокладка','out','',[['out','вне помещений'],['in','внутри помещений']]],
 ['ta','Температура воздуха',25,'°C'],['I','Расчётный ток нагрузки (для проверки)',0,'А'],['windSpeed','Скорость ветра',0.5,'м/с',[[0.5,'0,5'],[1.0,'1,0'],[2.0,'2,0']]],['solarRadiation','Солнечная радиация',900,'Вт/м²',[[0,'0 — в тени'],[900,'900 — открытое солнце']]],['maxTempC','Макс. температура проводника',80,'°C',[[70,'70'],[80,'80'],[90,'90']]],['emissivity','Коэффициент излучения',0.5,'',[[0.5,'0,5'],[0.9,'0,9']]],['absorption','Коэффициент поглощения',0.5,'',[[0.5,'0,5'],[0.9,'0,9']]]],
fn(v){
 const norm=String(v.normProfile||'pue');
 if(norm==='vde'){
  const mat=String(v.kind)==='Al'?'al':'cu';
  const mode=String(v.place)||'air';
  const colMap={'air':'A','pipe':'B','ground':'C','buried':'D'};
  const col=colMap[mode]||'A';
  const N=normativeApi(),rows=N&&typeof N.extraTableById==='function'?N.extraTableById('VDE-0100-12-1'):null;if(!rows)return[['Данные недоступны','Таблица VDE 0100 12-1 не загружена','','bad']];
  const row=rows.rows[String(+v.S)];if(!row)return[['Нет значения','Для сечения '+String(v.S)+' мм² в таблице VDE 0100 12-1 нет строки','','bad']];
  const base=row[col];if(base==null)return[['Нет значения','Для выбранного материала и условий прокладки в таблице VDE 0100 12-1 тока нет','','bad']];
  const ta=+v.ta;
  const k=ta===30?1:(N&&N.vdeCorrectionFactors?N.vdeCorrectionFactors({ambientC:ta,insulation:'PVC'}):null);
  if(k==null)return[['Температура воздуха','Нет коэффициента в таблице VDE 0100 12-2 для этой температуры','','bad']];
  const I=base*k;
  const modeLabel={'air':'воздух','pipe':'труба / канал','ground':'земля'}[mode]||mode;
  const rows2=[['Ток по таблице VDE 0100 12-1 ('+modeLabel+', +30 °C)',base,'А'],['Условия прокладки',modeLabel,''],['Поправка на температуру воздуха (табл. 12-2)',k,''],['Допустимый длительный ток',I,'А','ok']];
  if(+v.I>0)rows2.push(['Проверка по нагреву',+v.I<=I?'Выполняется: ток нагрузки не превышает допустимый':'Не выполняется: ток нагрузки больше допустимого','',+v.I<=I?'ok':'bad']);
  rows2.push(['Основание','DIN VDE 0100-430 / VDE 0298 part 4, 2013-06, таблица 12-1: допустимые токи кабелей (база +30 °C); поправка на температуру — табл. 12-2.','']);
  return rows2;
 }
 if(norm==='iec'){
  /* IEC TR 61597:2021 — расчёт допустимого тока неизолированного проводника по тепловому балансу.
   * Вход: сечение S (мм²) → диаметр, материал, температура воздуха, ветер, солнечная радиация,
   * коэффициенты излучения и поглощения, максимальная температура проводника. */
  const N=(typeof window!=='undefined'&&window.EANormative)||(typeof globalThis!=='undefined'&&globalThis.EANormative);
  const mat=String(v.kind)==='Al'?'al':'cu';
  const S=+v.S;
  const diameterMm=2*Math.sqrt(S/Math.PI);
  const ctx={diameterMm:diameterMm,material:mat,ambientC:+v.ta,windSpeed:+v.windSpeed,solarRadiation:+v.solarRadiation,maxTempC:+v.maxTempC,emissivity:+v.emissivity,absorption:+v.absorption};
  const r=N&&N.iec61597Table?N.iec61597Table(mat,ctx):null;
  if(!r)return[['Нет значения','Не удалось рассчитать ток по IEC TR 61597 для заданных условий','','bad']];
  const rows=[['Диаметр проводника (по сечению '+S+' мм²)',fm(diameterMm,2),'мм'],
   ['Ток по IEC TR 61597 (воздух '+ctx.ambientC+' °C, ветер '+ctx.windSpeed+' м/с)',r.current,'А'],
   ['Сечение проводника',r.section,'мм²'],
   ['Материал',mat==='cu'?'медь':'алюминий',''],
   ['Макс. температура проводника',ctx.maxTempC,'°C'],
   ['Допустимый длительный ток',r.current,'А','ok']];
  if(+v.I>0)rows.push(['Проверка по нагреву',+v.I<=r.current?'Выполняется: ток нагрузки не превышает допустимый':'Не выполняется: ток нагрузки больше допустимого','',+v.I<=r.current?'ok':'bad']);
  rows.push(['Основание','IEC TR 61597:2021, clause 5 — расчёт допустимого тока неизолированного проводника по тепловому балансу (Pj + Psol = Prad + Pconv). Условия: ветер '+ctx.windSpeed+' м/с, солнечная радиация '+ctx.solarRadiation+' Вт/м², эмиссивность '+ctx.emissivity+', поглощение '+ctx.absorption+'.','']);
  return rows;
 }
 if(norm!=='pue')return[['Норматив не реализован','Для профиля '+norm+' в этом расчёте нет проверенной таблицы допустимого тока неизолированных проводов. Данные другого стандарта не подставляются. Доступны ПУЭ, DIN VDE 0100 и IEC 61597.','','bad']];
 const t=citationTable('bareWires');if(!t)return[['Данные недоступны','Таблица не загружена','','bad']];
 const row=tableEntry(t,String(+v.S));if(!row)return[['Нет значения','Для этого номинального сечения в таблице нет строки','','bad']];
 const ci=t.columns.indexOf(String(v.kind)+'-'+String(v.place));
 if(!(ci>=0))return[['Нет значения','Для выбранной марки и условий прокладки в таблице ПУЭ {{pue.bareWires.number}} тока нет','','bad']];
 let base=row[ci],constructionLabel='';
 if(String(v.kind)==='AS'){
  const constructions=((standardRules('pue','overhead-lines')||{}).asConstructions||{})[String(+v.S)]||[];
  const requested=String(v.construction||'');
  const construction=requested?constructions.find(item=>item.value===requested):constructions[0];
  if(!construction)return[['Нет значения','Выбранная конструкция АС '+(requested||'')+' не предусмотрена для номинального сечения '+String(v.S)+' мм² в таблице ПУЭ {{pue.bareWires.number}}','','bad']];
  constructionLabel=construction.value;
  if(construction.currents)base=construction.currents[String(v.place)];
 }
 if(base==null)return[
  ...(constructionLabel?[['Конструкция провода АС',constructionLabel+' мм² (алюминий/сталь)','']]:[]),
  ['Нет значения','Для выбранной марки, конструкции, сечения и условий прокладки в таблице ПУЭ {{pue.bareWires.number}} значения тока нет','','bad']
 ];
 const ta=+v.ta;const N=(typeof window!=='undefined'&&window.EANormative)||(typeof globalThis!=='undefined'&&globalThis.EANormative);
 // Table {{pue.tempCorrection.number}} (data of the PUE module): air +25 °C base, conductor +70 °C (bare wires and busbars)
 const k=ta===25?1:(N&&N.pueTemperatureFactor?N.pueTemperatureFactor(ta,25,70):null);if(k==null)return[['Температура воздуха','Нет коэффициента в таблице {{pue.tempCorrection.number}} ПУЭ для этой температуры (допустимы значения таблицы, интерполяция не выполняется)','','bad']];
 const I=base*k,rows=[['Ток по таблице {{pue.bareWires.number}} (воздух +25 °C, провод +70 °C)',base,'А']];
 if(constructionLabel)rows.push(['Конструкция провода АС',constructionLabel+' мм² (алюминий/сталь)','']);
 rows.push(['Поправка на температуру воздуха (табл. {{pue.tempCorrection.number}}, 70 °C)',k,''],['Допустимый длительный ток',I,'А','ok']);
 if(+v.I>0)rows.push(['Проверка по нагреву',+v.I<=I?'Выполняется: ток нагрузки не превышает допустимый':'Не выполняется: ток нагрузки больше допустимого','',+v.I<=I?'ok':'bad']);
 rows.push(['Основание','ПУЭ, глава 1.3: таблица {{pue.bareWires.number}} (неизолированные провода по ГОСТ 839-80).'+(constructionLabel?' Для АС учтена выбранная конструкция '+constructionLabel+' мм² (алюминий/сталь).':''),'']);
 return rows},
th:'Допустимый ток неизолированного провода берётся из таблицы {{pue.bareWires.number}} для марки и сечения; для АС выберите конструкцию алюминиевого и стального сердечников. При температуре воздуха, отличной от +25 °C, применяется поправка по таблице {{pue.tempCorrection.number}} (провод +70 °C).',
t:[[{kind:'AS',S:70,place:'out',ta:25},0,265,0.001],[{kind:'M',S:120,place:'in',ta:25},0,375,0.001]]});

// ПУЭ {{pue.roundBars.number}} (round bars), {{pue.bronzeWires.number}} (bronze / steel-bronze wires), {{pue.steelWires.number}} (steel wires).
T.push({id:'bare_round_misc_ampacity_pue',adv:["windSpeed","solarRadiation","maxTempC","emissivity","absorption"],s:'cab',w:1,n:'Круглые шины, бронзовые и стальные провода: допустимый ток',
y:'круглые шины диаметр медные алюминиевые переменный постоянный ток бронзовые б бс стальные пс псо провода допустимый ток пуэ {{pue.roundBars.number}} {{pue.bronzeWires.number}} {{pue.steelWires.number}}',
show:{windSpeed:{field:'normProfile',equals:'iec'},solarRadiation:{field:'normProfile',equals:'iec'},maxTempC:{field:'normProfile',equals:'iec'},emissivity:{field:'normProfile',equals:'iec'},absorption:{field:'normProfile',equals:'iec'},currentType:{field:'grp',equals:'bus-rect'},position:{field:'grp',equals:'bus-rect'}},
profileOptions:{iec:{grp:[['round-cu-ac','круглая медная шина, переменный ток'],['round-al-ac','круглая алюминиевая шина, переменный ток']],item:[[6,'6 мм'],[7,'7 мм'],[8,'8 мм'],[10,'10 мм'],[12,'12 мм'],[14,'14 мм'],[15,'15 мм'],[16,'16 мм'],[18,'18 мм'],[19,'19 мм'],[20,'20 мм'],[21,'21 мм'],[22,'22 мм'],[25,'25 мм'],[27,'27 мм'],[28,'28 мм'],[30,'30 мм'],[35,'35 мм'],[38,'38 мм'],[40,'40 мм'],[42,'42 мм'],[45,'45 мм']]},windSpeed:[[0.5,'0,5 м/с'],[1.0,'1,0 м/с'],[2.0,'2,0 м/с']],solarRadiation:[[0,'В тени / без солнца'],[900,'900 Вт/м² (открытое солнце)']],maxTempC:[[70,'70 °C'],[80,'80 °C'],[90,'90 °C']],emissivity:[[0.5,'0,5'],[0.9,'0,9']],absorption:[[0.5,'0,5'],[0.9,'0,9']]},
profileDefaults:{iec:{grp:'round-cu-ac',item:'16',ta:25,windSpeed:0.5,solarRadiation:900,maxTempC:80,emissivity:0.5,absorption:0.5}},f:[['grp','Тип проводника','round-cu-ac','',[['round-cu-ac','круглая медная шина, переменный ток'],['round-cu-dc','круглая медная шина, постоянный ток'],['round-al-ac','круглая алюминиевая шина, переменный ток'],['round-al-dc','круглая алюминиевая шина, постоянный ток'],['bronze','бронзовый и сталебронзовый провод'],['steel','стальной провод'],['bus-rect','прямоугольная шина (табл. {{pue.rectBars.number}})']]],
 ['size','Размер шины','15x3','мм'],
 ['strips','Число полос в фазе','1',''],
 ['currentType','Род тока шины','ac','',[['ac','Переменный ток'],['dc','Постоянный ток']]],
 ['position','Расположение шины','flat','',[['flat','Плашмя'],['edge','На ребро']]],
 ['mat','Материал','cu','',[['cu','Медь'],['al','Алюминий']]],
 ['item','Диаметр шины, мм / марка провода','16','',['6','7','8','10','12','14','15','16','18','19','20','21','22','25','27','28','30','35','38','40','42','45','Б-50','Б-70','Б-95','Б-120','Б-150','Б-185','Б-240','Б-300','БС-185','БС-240','БС-300','БС-400','БС-500','ПСО-3','ПСО-3,5','ПСО-4','ПСО-5','ПС-25','ПС-35','ПС-50','ПС-70','ПС-95'].map(x=>[x,x])],
 ['ta','Температура воздуха',25,'°C'],['I','Расчётный ток нагрузки (для проверки)',0,'А'],['windSpeed','Скорость ветра',0.5,'м/с',[[0.5,'0,5'],[1.0,'1,0'],[2.0,'2,0']]],['solarRadiation','Солнечная радиация',900,'Вт/м²',[[0,'0 — в тени'],[900,'900 — открытое солнце']]],['maxTempC','Макс. температура проводника',80,'°C',[[70,'70'],[80,'80'],[90,'90']]],['emissivity','Коэффициент излучения',0.5,'',[[0.5,'0,5'],[0.9,'0,9']]],['absorption','Коэффициент поглощения',0.5,'',[[0.5,'0,5'],[0.9,'0,9']]]],
fn(v){
 const norm=String(v.normProfile||'pue');
 if(norm==='iec'){
  /* IEC TR 61597:2021 — расчёт допустимого тока неизолированного проводника по тепловому балансу.
   * Вход: диаметр, материал (Cu/Al), температура воздуха, ветер, солнечная радиация,
   * коэффициенты излучения и поглощения, максимальная температура проводника. */
  const N=(typeof window!=='undefined'&&window.EANormative)||(typeof globalThis!=='undefined'&&globalThis.EANormative);
  const grp=String(v.grp);
  if(!grp.startsWith('round-'))return[['Нет значения','IEC TR 61597 поддерживает только круглые проводники (круглые шины). Для шин и специальных проводов используйте ПУЭ.','','bad']];
  const mat=grp.includes('-cu-')?'cu':'al';
  const diameterMm=+v.item;
  const ctx={diameterMm:diameterMm,material:mat,ambientC:+v.ta,windSpeed:+v.windSpeed,solarRadiation:+v.solarRadiation,maxTempC:+v.maxTempC,emissivity:+v.emissivity,absorption:+v.absorption};
  const r=N&&N.iec61597Table?N.iec61597Table(mat,ctx):null;
  if(!r)return[['Нет значения','Не удалось рассчитать ток по IEC TR 61597 для заданных условий','','bad']];
  const ac=grp.endsWith('ac')?'переменный':'постоянный';
  const rows=[['Диаметр проводника',r.size,''],
   ['Ток по IEC TR 61597 (воздух '+ctx.ambientC+' °C, ветер '+ctx.windSpeed+' м/с)',r.current,'А'],
   ['Сечение проводника',r.section,'мм²'],
   ['Материал',mat==='cu'?'медь':'алюминий',''],
   ['Тип тока',ac,''],
   ['Макс. температура проводника',ctx.maxTempC,'°C'],
   ['Допустимый длительный ток',r.current,'А','ok']];
  if(+v.I>0)rows.push(['Проверка по нагреву',+v.I<=r.current?'Выполняется: ток нагрузки не превышает допустимый':'Не выполняется: ток нагрузки больше допустимого','',+v.I<=r.current?'ok':'bad']);
  rows.push(['Основание','IEC TR 61597:2021, clause 5 — расчёт допустимого тока неизолированного проводника по тепловому балансу (Pj + Psol = Prad + Pconv). Условия: ветер '+ctx.windSpeed+' м/с, солнечная радиация '+ctx.solarRadiation+' Вт/м², эмиссивность '+ctx.emissivity+', поглощение '+ctx.absorption+'.','']);
  return rows;
 }
 if(norm!=='pue')return[['Норматив не реализован','Для профиля '+norm+' в этом расчёте нет проверенной таблицы допустимого тока шин и специальных проводов. Данные другого стандарта не подставляются. Доступны ПУЭ и IEC 61597.','','bad']];
 const grp=String(v.grp),item=String(v.item);let base=null,src='';
 if(grp.startsWith('round-')){const t=citationTable('roundBars'),row=tableEntry(t,item),cols=t&&(Array.isArray(t.columns)?t.columns:Object.values(t.columns||{}));const ci=cols?cols.indexOf((grp.includes('-cu-')?'Cu':'Al')+'-'+(grp.endsWith('ac')?'ac':'dc')):-1;if(row&&ci>=0)base=row[ci];src='таблица {{pue.roundBars.number}}, круглые шины'}
 else if(grp==='bronze'){const t=citationTable('bronzeWires'),x=tableEntry(t,item);base=x!=null?x:null;src='таблица {{pue.bronzeWires.number}} (бронза с ρ20 = 0,03 Ом·мм²/м)'}
 else if(grp==='steel'){const t=citationTable('steelWires'),x=tableEntry(t,item);base=x!=null?x:null;src='таблица {{pue.steelWires.number}}'}
 if(grp==='bus-rect'){
  const t=citationTable('rectBars');if(!t)return[['Данные недоступны','Таблица {{pue.rectBars.number}} не загружена','','bad']];
  const size=String(v.size);const n=+v.strips;
  const row=tableEntry(t,size);if(!row)return[['Нет значения','Для этого размера шины в таблице {{pue.rectBars.number}} нет данных','','bad']];
  const mat=String(v.mat)==='al'?'al':'cu';
  if(mat==='al'&&t.alUnverified)return[['Данные не подтверждены','Значения допустимого тока алюминиевых шин в таблице {{pue.rectBars.number}} не прошли проверку источника; расчёт остановлен.','','bad']];
  const currentType=String(v.currentType||'ac');
  if(currentType!=='ac'&&currentType!=='dc')return[['Нет значения','Выберите переменный или постоянный ток для таблицы {{pue.rectBars.number}}','','bad']];
  const position=String(v.position||'flat');
  if(position!=='flat'&&position!=='edge')return[['Нет значения','Выберите расположение шины: плашмя или на ребро','','bad']];
  const cell=row[mat]&&row[mat][String(n)];
  const val=cell&&cell[currentType];
  if(val==null)return[['Нет значения','Для выбранного размера, материала и числа полос в таблице {{pue.rectBars.number}} значения нет','','bad']];
  const area=row.area;
  let k=1,note='';
  const width=row.h;
  if(position==='flat'){
   if(width<=60){k=0.95;note='Поправка на расположение плашмя (п. {{pue.soilResistivity.number}}): ток уменьшен на 5 % (ширина полосы до 60 мм)';}
   else{k=0.92;note='Поправка на расположение плашмя (п. {{pue.soilResistivity.number}}): ток уменьшен на 8 % (ширина полосы более 60 мм)';}
  }else note='Поправка по п. {{pue.soilResistivity.number}} не применяется: шина расположена на ребро';
  const base=val*k;
  const ta=+v.ta,N=(typeof window!=='undefined'&&window.EANormative)||(typeof globalThis!=='undefined'&&globalThis.EANormative);
  const kt=ta===25?1:(N&&N.pueTemperatureFactor?N.pueTemperatureFactor(ta,25,70):null);
  if(kt==null)return[['Температура воздуха','Нет коэффициента в таблице {{pue.tempCorrection.number}} ПУЭ для этой температуры','','bad']];
  const I=base*kt;
  const rows=[
   ['Род тока шины',currentType==='ac'?'Переменный ток':'Постоянный ток',''],
   ['Расположение шины',position==='flat'?'плашмя':'на ребро',''],
   ['Ток по таблице {{pue.rectBars.number}} (воздух +25 °C)',val,'А'],
   ['Сечение шины',area,'мм²'],
   ['Число полос в фазе',n,''],
  ];
  if(note)rows.push(['Примечание',note,'']);
  rows.push(['Поправка на размещение плашмя (п. {{pue.soilResistivity.number}})',k,'']);
  rows.push(['Поправка на температуру воздуха (табл. {{pue.tempCorrection.number}}, 70 °C)',kt,'']);
  rows.push(['Допустимый длительный ток',I,'А','ok']);
  if(+v.I>0)rows.push(['Проверка по нагреву',+v.I<=I?'Выполняется: ток нагрузки не превышает допустимый':'Не выполняется: ток нагрузки больше допустимого','',+v.I<=I?'ok':'bad']);
  rows.push(['Основание','ПУЭ, таблица {{pue.rectBars.number}} «Допустимый длительный ток для шин прямоугольного сечения»; поправка на расположение плашмя — п. {{pue.soilResistivity.number}}; поправка на температуру — табл. {{pue.tempCorrection.number}}.','']);
  return rows;
 }
 if(base==null)return[['Нет значения','Для выбранного типа и размера (марки) значения в таблице ПУЭ нет: диаметры шин — 6…45 мм, марки Б, БС, ПСО, ПС — по таблицам {{pue.bronzeWires.number}} и {{pue.steelWires.number}}','','bad']];
 const ta=+v.ta,N=(typeof window!=='undefined'&&window.EANormative)||(typeof globalThis!=='undefined'&&globalThis.EANormative);
 const k=ta===25?1:(N&&N.pueTemperatureFactor?N.pueTemperatureFactor(ta,25,70):null);
 if(k==null)return[['Температура воздуха','Нет коэффициента в таблице {{pue.tempCorrection.number}} ПУЭ для этой температуры (допустимы значения таблицы, интерполяция не выполняется)','','bad']];
 const I=base*k,rows=[['Ток по таблице (воздух +25 °C)',base,'А'],['Поправка на температуру воздуха (табл. {{pue.tempCorrection.number}}, 70 °C)',k,''],['Допустимый длительный ток',I,'А','ok']];
 if(+v.I>0)rows.push(['Проверка по нагреву',+v.I<=I?'Выполняется: ток нагрузки не превышает допустимый':'Не выполняется: ток нагрузки больше допустимого','',+v.I<=I?'ok':'bad']);
 rows.push(['Основание','ПУЭ, глава 1.3: '+src+'.','']);
 return rows},
th:'Допустимый ток берётся из таблиц ПУЭ {{pue.roundBars.number}}, {{pue.bronzeWires.number}}, {{pue.steelWires.number}}; при температуре воздуха, отличной от +25 °C, применяется поправка по таблице {{pue.tempCorrection.number}}.',
t:[[{grp:'round-cu-ac',item:'16',ta:25},0,610,0.001],[{grp:'round-al-dc',item:'16',ta:25},0,475,0.001],[{grp:'bronze',item:'Б-120',ta:25},0,380,0.001],[{grp:'steel',item:'ПС-70',ta:25},0,125,0.001]]});

// ПУЭ {{pue.hollowBars.number}} (четырёхполосные шины, «полый пакет») и {{pue.boxBars.number}} (шины коробчатого сечения).
T.push({id:'busbar_package_box_pue',s:'cab',w:1,n:'Шины: четырёхполосный пакет и коробчатое сечение — допустимый ток',
y:'шины четырёхполосные полый пакет коробчатые шины допустимый ток пуэ {{pue.hollowBars.number}} {{pue.boxBars.number}} медные алюминиевые токопровод',
f:[['type','Тип шин','hollow','',[['hollow','четырёхполосная шина «полый пакет» ({{pue.hollowBars.number}})'],['box','шина коробчатого сечения ({{pue.boxBars.number}})']]],
 ['size','Размеры','100x10','',['80x8','80x10','100x8','100x10','120x10','75x35x4','75x35x5.5','100x45x4.5','100x45x6','125x55x6.5','150x65x7','175x80x8','200x90x10','200x90x12','225x105x12.5','250x115x12.5'].map(x=>[x,x==='80x8'||x==='80x10'||x==='100x8'||x==='100x10'||x==='120x10'?x+' мм (полоса h×b)':x+' мм (a×b×c)'])],
 ['mat','Материал','cu','',[['cu','медь'],['al','алюминий']]],['ta','Температура воздуха',25,'°C'],['I','Расчётный ток нагрузки (для проверки)',0,'А']],
fn(v){
 const t=citationTable(v.type==='box'?'boxBars':'hollowBars');if(!t)return[['Данные недоступны','Таблицы не загружены','','bad']];
 const key=String(v.size).replace('5.5','5,5').replace('4.5','4,5').replace('6.5','6,5').replace('12.5','12,5');
 const row=tableEntryByKeys(t,[key,String(v.size)]);
 if(!row)return[['Нет значения','Для выбранного типа нет такого размера в таблице ПУЭ (полый пакет: 80×8 … 120×10; коробчатые: 75×35×4 … 250×115×12,5)','','bad']];
 const base=row[v.mat==='al'?'al':'cu'];if(base==null)return[['Нет значения','В таблице для этого размера нет значения для выбранного материала','','bad']];
 const ta=+v.ta,N=(typeof window!=='undefined'&&window.EANormative)||(typeof globalThis!=='undefined'&&globalThis.EANormative);
 const k=ta===25?1:(N&&N.pueTemperatureFactor?N.pueTemperatureFactor(ta,25,70):null);
 if(k==null)return[['Температура воздуха','Нет коэффициента в таблице {{pue.tempCorrection.number}} ПУЭ для этой температуры (допустимы значения таблицы, интерполяция не выполняется)','','bad']];
 const I=base*k,rows=[['Поперечное сечение (на пакет / одну шину)',row.area,'мм²'],['Ток по таблице (воздух +25 °C)',base,v.type==='box'?'А на две шины':'А на пакет'],['Поправка на температуру воздуха (табл. {{pue.tempCorrection.number}}, 70 °C)',k,''],['Допустимый длительный ток',I,'А','ok']];
 if(+v.I>0)rows.push(['Проверка по нагреву',+v.I<=I?'Выполняется':'Не выполняется: ток нагрузки больше допустимого','',+v.I<=I?'ok':'bad']);
 rows.push(['Основание','ПУЭ, глава 1.3: '+(v.type==='box'?'таблица {{pue.boxBars.number}}':'таблица {{pue.hollowBars.number}}')+'.','']);
 return rows},
th:'Допустимый ток шин берётся из таблиц ПУЭ {{pue.hollowBars.number}} и {{pue.boxBars.number}}; при температуре воздуха, отличной от +25 °C, применяется поправка по таблице {{pue.tempCorrection.number}}.',
t:[[{type:'hollow',size:'100x10',mat:'cu',ta:25},1,7700,0.001],[{type:'hollow',size:'100x10',mat:'al',ta:25},1,6200,0.001],[{type:'box',size:'200x90x10',mat:'cu',ta:25},1,9900,0.001]]});

// ПУЭ, главы 2.4 и 2.5: overhead lines.
T.push({id:'vl_min_section_pue',s:'cab',w:1,n:'Воздушная линия: наименьшее сечение проводов',
y:'воздушная линия вл провода наименьшее сечение механическая прочность гололёд изолированные провода вли ас ан аж сталеалюминиевые пуэ 2.4.1 2.4.2 2.4.3 2.5.5 2.5.79 грозозащитный трос грозотрос канат 3062 3063 3064 пролёт us en 50341',
show:{kind:{field:'normProfile',equals:'pue'},
 ice:[{field:'normProfile',equals:'pue'},{field:'kind',notEquals:'lightning-rope'}],
 wire:[{field:'normProfile',equals:'pue'},{field:'kind',notEquals:'lightning-rope'}],
 cross:[{field:'normProfile',equals:'pue'},{field:'kind',notEquals:'lightning-rope'}],
 S:[{field:'normProfile',equals:'pue'},{field:'kind',notEquals:'lightning-rope'}],
 iecVoltage:{field:'normProfile',equals:'iec'},iecMaterial:{field:'normProfile',equals:'iec'},iecLineType:{field:'normProfile',equals:'iec'},iecSeparation:[{field:'normProfile',equals:'iec'},{field:'iecMaterial',equals:'steel'}],
 ropeVoltage:[{field:'normProfile',equals:'pue'},{field:'kind',equals:'lightning-rope'}],
 ropeCross:[{field:'normProfile',equals:'pue'},{field:'kind',equals:'lightning-rope'}],
 ropeMulti:[{field:'normProfile',equals:'pue'},{field:'kind',equals:'lightning-rope'}],
 ropeGost:[{field:'normProfile',equals:'pue'},{field:'kind',equals:'lightning-rope'}],
 ropeDia:[{field:'normProfile',equals:'pue'},{field:'kind',equals:'lightning-rope'}]},
kindKey:'kind',
kindOptions:{'vli-1kv':{ice:[['10','ВЛ до 1 кВ: bэ = 10 мм'],['15','ВЛ до 1 кВ: bэ = 15 мм и более']],wire:[['A','алюминий (А), нетермообработанный алюминиевый сплав (АН)'],['AC','сталеалюминий (АС)'],['AJ','термообработанный алюминиевый сплав (АЖ)'],['M','медь (М)']]},'above':{ice:[['II','ВЛ > 1 кВ: до II'],['III','ВЛ > 1 кВ: III–IV'],['V','ВЛ > 1 кВ: V и более']]},'vli-1kv-stress':{wire:[['SIP','самонесущий изолированный провод (СИП)'],['Al','алюминий (А)'],['AlAlloy','термообработанный и нетермообработанный алюминиевый сплав (АЖ, АН)'],['ACSR','сталеалюминий (АС)']]},'bus-rect':{size:[['15x3','15×3 мм'],['20x3','20×3 мм'],['25x3','25×3 мм'],['30x4','30×4 мм'],['40x4','40×4 мм'],['40x5','40×5 мм'],['50x5','50×5 мм'],['50x6','50×6 мм'],['60x6','60×6 мм'],['60x8','60×8 мм'],['80x6','80×6 мм'],['80x8','80×8 мм'],['100x6','100×6 мм'],['100x8','100×8 мм'],['100x10','100×10 мм'],['120x8','120×8 мм']],strips:[['1','1 полоса'],['2','2 полосы'],['3','3 полосы'],['4','4 полосы']]}},
kindDefaults:{'vli-1kv':{wire:'A'},'vli-1kv-stress':{wire:'SIP'},'bus-rect':{size:'15x3',strips:'1',mat:'cu'}},
f:[['kind','Линия','above','',[['vli-main','ВЛИ до 1 кВ: несущая жила на магистрали и линейном ответвлении (2.4.1)'],['vli-branch','ВЛИ до 1 кВ: жила на ответвлениях к вводам (2.4.1)'],['vli-1kv','ВЛ до 1 кВ: неизолированные и изолированные провода (2.4.2)'],['vli-1kv-stress','ВЛ до 1 кВ: допустимое напряжение (2.4.3)'],['above','ВЛ выше 1 кВ: провода по механической прочности (2.5.5)'],['lightning-rope','Грозозащитный трос ВЛ: наименьшее сечение и сортамент (2.5.79)']]],
 ['ice','Район по гололёду / толщина стенки гололёда','II','',[['10','ВЛИ: bэ = 10 мм'],['15','ВЛИ: bэ = 15 мм и более'],['II','ВЛ > 1 кВ: до II'],['III','ВЛ > 1 кВ: III–IV'],['V','ВЛ > 1 кВ: V и более']]],
 ['wire','Материал (для ВЛ > 1 кВ)','AC','',[['A','алюминиевые и из нетермообработанного алюминиевого сплава (А, АН)'],['AJ','из термообработанного алюминиевого сплава (АЖ)'],['AC','сталеалюминиевые (АС)'],['steel','стальные']]],
 ['cross','Условия ВЛ > 1 кВ','none','',[['none','без пересечений'],['cross','пересечение с судоходными реками и инженерными сооружениями'],['multi20','многоцепные опоры до 20 кВ'],['multi35','многоцепные опоры 35 кВ и выше']]],
 ['S','Принятое сечение (алюминия, для АС — по алюминию)',0,'мм²'],
 ['ropeVoltage','Класс напряжения ВЛ для грозотроса','35','',[['35','35 кВ'],['110-150','110–150 кВ'],['220+','220 кВ и выше']]],
 ['ropeCross','Условия трассы для ВЛ 35 кВ','none','',[['none','без пересечений'],['rail-ice','пересечение с ж/д общего пользования и электрифицированными в районах гололеда I–II'],['other','остальные условия / прочие пересечения']]],
 ['ropeMulti','Двухцепные или многоцепные опоры','no','',[['no','нет'],['yes','да']]],
 ['ropeGost','Сортамент стального каната','gost3064','',[['gost3062','ГОСТ 3062-80 — ЛК-О 1×7 (1+6)'],['gost3063','ГОСТ 3063-80 — ТК 1×19 (1+6+12)'],['gost3064','ГОСТ 3064-80 — ТК 1×37 (1+6+12+18)']]],
 ['ropeDia','Принятый диаметр каната по сортаменту (0 — показать минимальный)',0,'мм'],
 ['iecVoltage','Класс напряжения Us (кВ)','55','',[['24','Us ≤ 24 кВ'],['55','24 < Us ≤ 55 кВ'],['84','55 < Us ≤ 84 кВ'],['above84','Us > 84 кВ']]],
 ['iecMaterial','Материал проводника по EN 50341','al-steel','',[['al-steel','Алюминиевый со стальным сердечником'],['al-alloy','Алюминиевый сплав'],['al','Алюминий без стального сердечника'],['steel','Сталь'],['copper','Медь']]],
 ['iecLineType','Тип линии по EN 50341','reinforced','',[['reinforced','Усиленная линия типа 1 и 2 / пролёт присоединения (таблицы 9.1–9.3/SE.1)'],['general','Общее минимальное сечение по материалу (п. 9.2.1/9.3.1/9.4)']]],
 ['iecSeparation','Разделительная структура (separation structure)','no','',[['no','нет'],['yes','да — примечание 2 к таблице 9.2/SE.1 для стали при Us > 84 кВ']]]],
fn(v){
 const norm=String(v.normProfile||'pue');
 if(norm==='iec'){
  const voltageClass=String(v.iecVoltage||'55'),material=String(v.iecMaterial||'al-steel'),lineType=String(v.iecLineType||'reinforced'),separation=String(v.iecSeparation||'no');
  const voltageLabels={'24':'Us ≤ 24 кВ','55':'24 < Us ≤ 55 кВ','84':'55 < Us ≤ 84 кВ',above84:'Us > 84 кВ'};
  const requirements={
   'al-steel':{label:'Алюминиевый провод со стальным сердечником',section:'§9.2.1',table:'9.1/SE.1',areas:{'24':62,'55':62,'84':99,above84:157}},
   'al-alloy':{label:'Алюминиевый сплав',section:'§9.2.1',table:'9.1/SE.1',areas:{'24':99,'55':99,'84':157,above84:241}},
   al:{label:'Алюминий без стального сердечника',section:'§9.2.1',table:'9.1/SE.1',areas:{'24':157,'55':157,'84':241,above84:329}},
   steel:{label:'Стальной провод / грозотрос',section:'§9.3.1',table:'9.2/SE.1',areas:{'24':33,'55':33,'84':33,above84:52}},
   copper:{label:'Медный провод',section:'§9.4',table:'9.3/SE.1',areas:{'24':25,'55':35,'84':50,above84:120}}
  };
  const generalAreas={'al-steel':31,'al-alloy':31,al:31,steel:25,copper:16};
  const requirement=requirements[material];
  if(!requirement||!voltageLabels[voltageClass]||!['reinforced','general'].includes(lineType)||!['no','yes'].includes(separation))return[['Ошибка ввода','Выберите класс напряжения, материал проводника, тип линии и признак разделительной структуры из таблиц EN 50341.','','bad']];
  let area,section=requirement.section,table=requirement.table,basisNote,scopeNote,statusNote;
  if(lineType==='general'){
   area=generalAreas[material];
   section=material==='steel'?'§9.3.1':material==='copper'?'§9.4':'§9.2.1';
   table='общее минимальное сечение';
   basisNote='BS EN 50341-2-18:2016, NNA Sweden, '+section+': общее минимальное сечение для материала «'+requirement.label+'» — '+area+' мм².';
   scopeNote='Общее минимальное сечение для материала проводника (без таблиц усиленных линий и пролётов присоединения).';
   statusNote='Значения общих минимумов сверены с BS EN 50341-2-18:2016 (п. 9.2.1, 9.3.1, 9.4). Для проектных решений проверьте применимые национальные требования.';
  }else{
   area=requirement.areas[voltageClass];
   if(area==null)return[['Ошибка ввода','Для выбранного класса напряжения и материала таблица EN 50341 не содержит значения.','','bad']];
   if(material==='steel'&&separation==='yes'&&voltageClass==='above84'){
    area=33;
    basisNote='BS EN 50341-2-18:2016, NNA Sweden, §9.3.1 / табл. 9.2/SE.1, примечание 2: для разделительной структуры при Us > 84 кВ допускается 33 мм².';
    scopeNote='Разделительная структура (separation structure) для стального провода/троса при Us > 84 кВ.';
    statusNote='Значения сверены с таблицами 9.1/SE.1–9.3/SE.1 BS EN 50341-2-18:2016; применено примечание 2 к таблице 9.2/SE.1. Для проектных решений проверьте применимые национальные требования.';
   }else{
    basisNote='BS EN 50341-2-18:2016, NNA Sweden, '+requirement.section+' / табл. '+requirement.table+'.';
    scopeNote='Минимальное сечение для усиленных линий типов 1 и 2 и пролётов присоединения; расчёт механической прочности, допустимого тока и габаритов не выполняется.';
    statusNote='Значения сверены с таблицами 9.1/SE.1–9.3/SE.1 BS EN 50341-2-18:2016. Для проектных решений проверьте применимые национальные требования.';
   }
  }
  const rows=[
   ['Наименьшее допустимое сечение',area,'мм²'],
   ['Материал проводника',requirement.label,''],
   ['Класс напряжения Us',voltageLabels[voltageClass],''],
   ['Тип линии (EN 50341)',lineType==='general'?'Общее минимальное сечение по материалу':separation==='yes'&&material==='steel'&&voltageClass==='above84'?'Разделительная структура (табл. 9.2/SE.1, примечание 2)':'Усиленная линия типа 1 и 2 / пролёт присоединения',''],
   ['Основание',basisNote,''],
   ['Область применения',scopeNote,''],
   ['Статус данных',statusNote,'','warn']
  ];
  if(voltageClass==='above84'&&!(material==='steel'&&separation==='yes'))rows.push(['Ограничение','Для напряжения выше 84 кВ может потребоваться большее сечение по условию радиопомех; требуется отдельная проверка.','','warn']);
  rows.push(['Отклонённые меньшие сечения',`Сечения меньше ${area} мм² не соответствуют минимальному требованию BS EN 50341-2-18:2016 для ${requirement.label} класса ${voltageLabels[voltageClass]} (${table}).`,''],['Причина выбора наименьшего сечения',`Определяющее ограничение — механическая прочность: материал «${requirement.label}», класс напряжения ${voltageLabels[voltageClass]}, норматив BS EN 50341-2-18:2016 задаёт минимум ${area} мм² (${section}, ${table}). Меньшее сечение не проходит; окончательно сверить национальные требования.`,'','warn']);
  return rows;
 }
 if(norm!=='pue')return[['Норматив не реализован','Для профиля '+norm+' в этом расчёте таблица не реализована: нет проверенных таблиц воздушных линий (наименьшее сечение). Данные другого стандарта не подставляются. Доступны ПУЭ и IEC.','','bad']];
 const O=standardRules('pue','overhead-lines')||{};
 let need=null,label='',src='',minLabel='Расчётное минимальное значение (по алюминию/жиле)';
 if(v.kind==='vli-main'){const a=(O.vliMain||{})[String(v.ice)];if(!a)return[['Проверка исходных данных','Для ВЛИ выберите bэ = 10 мм или 15 мм и более','','bad']];need=a[0];label=a[0]+' мм² (для самонесущих изолированных проводов, скрученных в жгут без несущего провода — '+a[1]+' мм²)';src='ПУЭ, таблица 2.4.1'}
 else if(v.kind==='vli-branch'){need=Number(O.vliBranch);label=need+' мм²';src='ПУЭ, таблица 2.4.1'}
 else if(v.kind==='vli-1kv'){
  const row=(O.minSections2_4_2||{})[String(v.ice)];
  if(!row)return[['Проверка исходных данных','Выберите нормативную толщину стенки гололеда: 10 мм или 15 мм и более','','bad']];
  const value=row[String(v.wire)];
  if(value==null)return[['Нет значения','Для выбранного материала провода в таблице 2.4.2 значение не задано','','bad']];
  need=value;label=value+' мм²';src='ПУЭ, таблица 2.4.2';
  minLabel='Расчётное минимальное значение сечения провода';
 }
 else if(v.kind==='vli-1kv-stress'){
  const entry=(O.stress2_4_3||{})[String(v.wire)];
  if(!entry)return[['Проверка исходных данных','Выберите марку провода по таблице 2.4.3','','bad']];
  let maxLoad=null,sizeLabel='';
  if(entry.size){maxLoad=entry.maxLoad;sizeLabel=entry.size;}
  else{
   const r=entry.ranges[String(v.S)];
   if(r==null)return[['Проверка исходных данных','Укажите сечение провода для таблицы 2.4.3','','bad']];
   maxLoad=r;sizeLabel=String(v.S)+' мм²';
  }
  const rows=[
   ['Допустимое напряжение (при наибольшей нагрузке)',maxLoad,'% предела прочности'],
   ['Температура (среднегодовая)',entry.temp,'°С'],
   ['Сечение провода',sizeLabel,''],
  ];
  rows.push(['Основание','ПУЭ, таблица 2.4.3 «Допустимое механическое напряжение в проводах ВЛ до 1 кВ»; п. 2.4.14 — механический расчёт выполняется по методу допускаемых напряжений (условия гл. 2.5).','']);
  rows.push(['Причина/пояснение результата',`Для провода ${String(v.wire)} сечением ${sizeLabel} при среднегодовой температуре ${entry.temp} °C допустимое напряжение при наибольшей нагрузке — ${maxLoad} % предела прочности по таблице 2.4.3. Это проверка механической прочности, а не выбор минимального сечения.`,'','warn']);
  return rows;
 }
 else if(v.kind==='bus-rect'){
  const t=citationTable('rectBars');if(!t)return[['Данные недоступны','Таблица {{pue.rectBars.number}} не загружена','','bad']];
  const size=String(v.size);const n=+v.strips;
  const row=tableEntry(t,size);if(!row)return[['Нет значения','Для этого размера шины в таблице {{pue.rectBars.number}} нет данных','','bad']];
  const mat=String(v.mat)==='al'?'al':'cu';
  if(mat==='al'&&t.alUnverified)return[['Данные не подтверждены','Значения допустимого тока алюминиевых шин в таблице {{pue.rectBars.number}} не прошли проверку источника; расчёт остановлен.','','bad']];
  const currentType=String(v.currentType||'ac');
  if(currentType!=='ac'&&currentType!=='dc')return[['Нет значения','Выберите переменный или постоянный ток для таблицы {{pue.rectBars.number}}','','bad']];
  const position=String(v.position||'flat');
  if(position!=='flat'&&position!=='edge')return[['Нет значения','Выберите расположение шины: плашмя или на ребро','','bad']];
  const cell=row[mat]&&row[mat][String(n)];
  const val=cell&&cell[currentType];
  if(val==null)return[['Нет значения','Для выбранного размера, материала и числа полос в таблице {{pue.rectBars.number}} значения нет','','bad']];
  const area=row.area;
  let k=1,note='';
  const width=row.h;
  if(position==='flat'){
   if(width<=60){k=0.95;note='Поправка на расположение плашмя (п. {{pue.soilResistivity.number}}): ток уменьшен на 5 % (ширина полосы до 60 мм)';}
   else{k=0.92;note='Поправка на расположение плашмя (п. {{pue.soilResistivity.number}}): ток уменьшен на 8 % (ширина полосы более 60 мм)';}
  }else note='Поправка по п. {{pue.soilResistivity.number}} не применяется: шина расположена на ребро';
  const base=val*k;
  const ta=+v.ta,N=(typeof window!=='undefined'&&window.EANormative)||(typeof globalThis!=='undefined'&&globalThis.EANormative);
  const kt=ta===25?1:(N&&N.pueTemperatureFactor?N.pueTemperatureFactor(ta,25,70):null);
  if(kt==null)return[['Температура воздуха','Нет коэффициента в таблице {{pue.tempCorrection.number}} ПУЭ для этой температуры','','bad']];
  const I=base*kt;
  const rows=[
   ['Род тока шины',currentType==='ac'?'Переменный ток':'Постоянный ток',''],
   ['Расположение шины',position==='flat'?'плашмя':'на ребро',''],
   ['Ток по таблице {{pue.rectBars.number}} (воздух +25 °C)',val,'А'],
   ['Сечение шины',area,'мм²'],
   ['Число полос в фазе',n,''],
  ];
  if(note)rows.push(['Примечание',note,'']);
  rows.push(['Поправка на расположение плашмя (п. {{pue.soilResistivity.number}})',k,'']);
  rows.push(['Поправка на температуру воздуха (табл. {{pue.tempCorrection.number}}, 70 °C)',kt,'']);
  rows.push(['Допустимый длительный ток',I,'А','ok']);
  if(+v.I>0)rows.push(['Проверка по нагреву',+v.I<=I?'Выполняется: ток нагрузки не превышает допустимый':'Не выполняется: ток нагрузки больше допустимого','',+v.I<=I?'ok':'bad']);
  rows.push(['Основание','ПУЭ, таблица {{pue.rectBars.number}} «Допустимый длительный ток для шин прямоугольного сечения»; поправка плашмя — п. {{pue.soilResistivity.number}}; поправка на температуру — табл. {{pue.tempCorrection.number}}.','']);
  rows.push(['Причина/определяющее ограничение',`Допустимый ток определён по таблице {{pue.rectBars.number}} для ${n} полос(ы) ${mat==='al'?'алюминия':'меди'} сечением ${area} мм²: ${val} А для воздуха +25 °C; затем применены поправки: расположение ${position==='flat'?'плашмя':'на ребро'} k=${k} и температура воздуха ${ta} °C kt=${kt}; итог ${fm(I,2)} А.`,'',(+v.I>0?(+v.I<=I?'ok':'bad'):'warn')]);
  return rows;
 }
 else if(v.kind==='lightning-rope'){
  const rule=O.lightningRope2_5_79||{},condBy=rule.minimumByCondition||{};
  const ropeVoltage=String(v.ropeVoltage||'35'),ropeCross=String(v.ropeCross||'none'),ropeMulti=String(v.ropeMulti||'no'),ropeGost=String(v.ropeGost||'gost3064');
  let need=null,cond='';
  if(ropeVoltage==='220+'){need=Number(condBy['220+'])||70;cond='ВЛ 220 кВ и выше';}
  else if(ropeVoltage==='110-150'){need=Number(condBy['110-150'])||50;cond='ВЛ 110–150 кВ';}
  else if(ropeVoltage==='35'){
   const c=condBy['35']||{};
   if(ropeMulti==='yes'){need=Number(c.otherOrMultiCircuit)||50;cond='ВЛ 35 кВ на двухцепных или многоцепных опорах';}
   else if(ropeCross==='none'){need=Number(c.noCrossing)||35;cond='ВЛ 35 кВ без пересечений';}
   else if(ropeCross==='rail-ice'){need=Number(c.specialRailCrossing)||35;cond='ВЛ 35 кВ, пересечение с железными дорогами общего пользования и электрифицированными в районах гололеда I–II';}
   else if(ropeCross==='other'){need=Number(c.otherOrMultiCircuit)||50;cond='ВЛ 35 кВ, остальные условия или прочие пересечения';}
   else return[['Проверка исходных данных','Выберите условия трассы для ВЛ 35 кВ','','bad']];
  }else return[['Проверка исходных данных','Выберите класс напряжения ВЛ для грозотроса','','bad']];
  const assortment=(rule.assortment&&rule.assortment[ropeGost]),N=normativeApi();
  if(!assortment)return[['Проверка исходных данных','Выберите сортамент каната по ГОСТ 3062-80, ГОСТ 3063-80 или ГОСТ 3064-80','','bad']];
  const loaded=N&&typeof N.extraTableById==='function'?N.extraTableById(assortment.tableId):null;
  if(!loaded||!loaded.rows)return[['Данные недоступны','Таблица сортамента '+assortment.standard+' не загружена','','bad']];
  const entries=Object.values(loaded.rows).map(r=>Array.isArray(r)?{dia:Number(r[0]),area:Number(r[1]),mass:Number(r[2])}:null).filter(x=>x&&Number.isFinite(x.dia)&&Number.isFinite(x.area)&&Number.isFinite(x.mass)).sort((a,b)=>a.area-b.area||a.dia-b.dia);
  const minimum=entries.find(e=>e.area+1e-9>=need);
  const rows=[
   ['Наименьшее допустимое сечение грозозащитного троса',need,'мм²','ok'],
   ['Условие по ПУЭ 2.5.79',cond,''],
   ['Требование к тросу','Стальной канат из оцинкованной проволоки для особо жёстких агрессивных условий (ОЖ), нераскручивающийся (Н)',''],
   ['Сортамент',assortment.standard+' — '+assortment.construction,'']
  ];
  if(minimum)rows.push(['Минимальный диаметр по сортаменту',minimum.dia,'мм','ok'],['Расчётная площадь сечения',minimum.area,'мм²'],['Ориентировочная масса 1000 м',minimum.mass,'кг']);
  else rows.push(['Минимальный размер по сортаменту','В сортаменте нет каната расчётной площадью не менее '+need+' мм²','','bad']);
  const compare=[];
  for(const item of Object.values(rule.assortment||{})){
   const tab=N&&typeof N.extraTableById==='function'?N.extraTableById(item.tableId):null;
   if(!tab||!tab.rows)continue;
   const list=Object.values(tab.rows).map(r=>Array.isArray(r)?{dia:Number(r[0]),area:Number(r[1])}:null).filter(x=>x&&Number.isFinite(x.dia)&&Number.isFinite(x.area)).sort((a,b)=>a.area-b.area||a.dia-b.dia);
   const hit=list.find(e=>e.area+1e-9>=need);
   if(hit)compare.push(`${item.standard} (${item.construction}): Ø ${String(hit.dia).replace('.',',')} мм, ${String(hit.area).replace('.',',')} мм²`);
  }
  if(compare.length)rows.push(['Минимальный подходящий размер по ГОСТ 3062/3063/3064',compare.join('; '),'']);
  const rawDia=v.ropeDia===null||v.ropeDia===undefined||v.ropeDia===''?0:Number(v.ropeDia);
  if(!Number.isFinite(rawDia)||rawDia<0)return[['Проверка исходных данных','Диаметр каната должен быть неотрицательным числом (0 — показать минимальный размер)','','bad']];
  if(rawDia>0){
   const picked=entries.find(e=>Math.abs(e.dia-rawDia)<1e-6);
   if(!picked)return rows.concat([['Нет значения','Диаметра '+String(v.ropeDia)+' мм нет в сортаменте '+assortment.standard+'; выберите стандартный диаметр из таблицы.','','bad']]);
   const pass=picked.area+1e-9>=need;
   rows.push(['Принятый диаметр каната',picked.dia,'мм'],['Фактическая расчётная площадь',picked.area,'мм²',pass?'ok':'bad'],['Проверка по ПУЭ 2.5.79',pass?'Выполняется: площадь не меньше '+need+' мм²':'Не выполняется: площадь '+picked.area+' мм² меньше '+need+' мм²','',pass?'ok':'bad']);
  }else rows.push(['Принятый диаметр каната','не задан — показан минимальный подходящий размер','','warn']);
  rows.push(['Основание','ПУЭ 2.5.79; сортамент '+assortment.standard+' ('+assortment.construction+').','']);
  rows.push(['Примечание','ПУЭ 2.5.79 требует оцинкованную проволоку ОЖ и нераскручивающийся канат (Н). По ГОСТ 3241-91: п. 1.1.6 — нераскручивающиеся канаты Н; п. 1.1.12 — оцинкованная проволока групп С, Ж, ОЖ; обозначение каната включает назначение, марку, покрытие ОЖ, способ свивки Н, маркировочную группу и ГОСТ сортамента. Разрывное усилие в расчёте не проверяется.','','warn']);
  return rows;
 }
 else{
  const R=O.mechanicalMin2_5_5||{};
  src='ПУЭ, таблица 2.5.5';
  if(v.cross==='multi20'||v.cross==='multi35'){if(v.wire!=='AC')return[['Нет значения','Для многоцепных опор таблица 2.5.5 задаёт только сталеалюминиевые провода','','bad']];const multi=(O.multiCore||{})[v.cross];label=multi.label;need=multi.need}
  else{const row=R[v.cross]&&R[v.cross][v.ice];if(!row)return[['Проверка исходных данных','Для ВЛ выше 1 кВ выберите район по гололёду: до II, III–IV, V и более','','bad']];const x=row[v.wire];if(x==null)return[['Нет значения','Для выбранного района по гололёду провода этого материала таблицей 2.5.5 не допускаются','','bad']];label=typeof x==='string'?x:String(x);need=typeof x==='string'?+x.split('/')[0].replace(',','.'):x}
  label+=' мм²'+(label.includes('/')?' (алюминий/сталь)':'');
 }
 const rows=[['Наименьшее допустимое сечение',label,''],[minLabel,need,'мм²']];
 if(+v.S>0)rows.push(['Проверка принятого сечения',+v.S>=need?'Выполняется':'Не выполняется: сечение меньше наименьшего','',+v.S>=need?'ok':'bad']);
 const kindText=v.kind==='vli-main'?`ВЛИ до 1 кВ, магистраль/линейное ответвление, толщина стенки гололёда bэ=${v.ice} мм`:v.kind==='vli-branch'?'ВЛИ до 1 кВ, ответвления к вводам':v.kind==='vli-1kv'?`ВЛ до 1 кВ, провод ${v.wire}, гололёд bэ=${v.ice} мм`:`ВЛ выше 1 кВ, материал ${v.wire}, район ${v.ice}, условия ${v.cross}`;
 const acceptedText=+v.S>0?(+v.S>=need?`Принятое сечение ${v.S} мм² проходит (≥ ${need} мм²).`:`Принятое сечение ${v.S} мм² не проходит (< ${need} мм²); требуется увеличить до ${need} мм².`):'Принятое сечение не задано для проверки.';
 rows.push(['Отклонённые меньшие сечения',`Сечения ниже нормативного минимума (${label}) не проходят по механической прочности согласно ${src}.`,''],['Причина выбора наименьшего сечения',`Определяющее ограничение — механическая прочность: ${kindText}. Норматив задаёт минимум ${label} по ${src}. ${acceptedText}`,'',(+v.S>0&&+v.S<need)?'bad':'warn']);
 rows.push(['Основание',src+'. Для пересечений с автомобильными дорогами, троллейбусными и трамвайными линиями допускаются сечения как для ВЛ без пересечений (примечание к 2.5.5).','']);
 return rows},
th:'Наименьшее сечение проводов ВЛ задаётся видом линии, районом по гололёду и материалом провода: для ВЛИ — таблицы 2.4.1, для ВЛ до 1 кВ — таблица 2.4.2, для ВЛ выше 1 кВ — таблица 2.5.5. Допустимое механическое напряжение — по таблице 2.4.3. Для грозозащитных тросов ПУЭ 2.5.79 задаёт минимум 35/50/70 мм² по напряжению и условиям; подбор стандартного диаметра выполняется по сортаменту ГОСТ 3062-80 (ЛК-О 1×7), ГОСТ 3063-80 (ТК 1×19) или ГОСТ 3064-80 (ТК 1×37).',
t:[[{kind:'above',ice:'III',wire:'A',cross:'none'},1,95,0.001],[{kind:'above',ice:'II',wire:'AC',cross:'cross'},1,50,0.001],[{kind:'vli-main',ice:'15'},1,50,0.001]]});

T.push({id:'vl_earthing_limit_pue',s:'prot',w:1,n:'Опоры ВЛ: наибольшее сопротивление заземляющего устройства',
 y:'опоры вл заземляющее устройство наибольшее сопротивление удельное сопротивление грунта пуэ 2.5.129 таблица 2.5.19 молниезащита заземление опоры двухцепные горные 700 м 20 35 кв',
 f:[['supportCase','Случай заземления по п. 2.5.129','p1','',[['p1','Опоры с грозозащитным тросом или устройствами молниезащиты (п. 1)'],['p2','Железобетонные и металлические опоры ВЛ 3–35 кВ (п. 2)'],['p3','Опоры с трансформаторами, разъединителями, предохранителями и другими аппаратами (п. 3)'],['p4','Металлические и железобетонные опоры ВЛ 110–500 кВ без тросов по условиям РЗА (п. 4)'],['wooden','Деревянные опоры без тросов и устройств молниезащиты']]],
  ['voltageKv','Класс напряжения ВЛ','110-500','',[['3-20','3–20 кВ'],['35','35 кВ'],['110-500','110–500 кВ']]],
  ['populated','Населённая местность (для 3–20 кВ, п. 2)','populated','',[['populated','Населённая местность'],['unpopulated','Ненаселённая местность']]],
  ['height','Высота опоры',30,'м'],
  ['multiCircuit','Двухцепные или многоцепные опоры','no','',[['no','нет'],['yes','да']]],
  ['mountain','Горная ВЛ на высоте более 700 м над уровнем моря','no','',[['no','нет'],['yes','да']]],
  ['rho','Удельное эквивалентное сопротивление грунта ρ',200,'Ом·м'],
  ['R','Измеренное или расчётное сопротивление заземления опоры',0,'Ом']],
fn(v){
 const norm=String(v.normProfile||'pue');
 if(norm!=='pue')return[['Норматив не реализован','Для профиля '+norm+' в этом расчёте таблица не реализована: нет проверенных таблиц заземления опор ВЛ. Данные другого стандарта не подставляются. Доступен только ПУЭ.','','bad']];
 const supportCase=String(v.supportCase||'p1'),voltage=String(v.voltageKv||'110-500'),populated=String(v.populated||'populated'),multi=String(v.multiCircuit||'no'),mountain=String(v.mountain||'no');
 const rho=Number(v.rho),height=Number(v.height),R=Number(v.R);
 if(!['p1','p2','p3','p4','wooden'].includes(supportCase)||!['3-20','35','110-500'].includes(voltage)||!['populated','unpopulated'].includes(populated)||!['no','yes'].includes(multi)||!['no','yes'].includes(mountain))return[['Проверка исходных данных','Выберите случай заземления, класс напряжения, тип местности и условия опоры из списка.','','bad']];
 if(!(rho>0)||!Number.isFinite(rho))return[['Проверка исходных данных','Удельное сопротивление грунта должно быть больше нуля','','bad']];
 if(!(height>0)||!Number.isFinite(height))return[['Проверка исходных данных','Высота опоры должна быть больше нуля','','bad']];
 if(!Number.isFinite(R)||R<0)return[['Проверка исходных данных','Сопротивление заземления не может быть отрицательным','','bad']];
 if(supportCase==='p2'&&voltage==='110-500')return[['Проверка исходных данных','Для п. 2 выберите ВЛ 3–20 кВ или 35 кВ.','','bad']];
 if(supportCase==='p4'&&voltage!=='110-500')return[['Проверка исходных данных','Для п. 4 выберите ВЛ 110–500 кВ.','','bad']];
 const er=((standardRules('pue','overhead-lines')||{}).earthingResistance)||{},band=(er.bands||[]).find(b=>rho<=Number(b.max));
 const tableLimit=band?Number(band.value):Number(er.slopeAbove)*rho;
 const heightFactor=Number(er.heightFactor)||0.5,multiFactor=Number(er.multiCircuitRecommendedFactor)||0.5,mountainFactor=Number(er.mountainFactor)||2;
 const p2u=er.p2Unpopulated||{rhoUpTo:100,value:30,slopeAbove:0.3},p3max=Number(er.p3LowVoltageMax)||30;
 const caseLabels={p1:'п. 1 — опоры с грозозащитным тросом или другими устройствами молниезащиты',p2:'п. 2 — железобетонные и металлические опоры ВЛ 3–35 кВ',p3:'п. 3 — опоры с силовыми/измерительными трансформаторами, разъединителями, предохранителями и другими аппаратами',p4:'п. 4 — металлические и железобетонные опоры ВЛ 110–500 кВ без тросов по условиям РЗА',wooden:'деревянные опоры без тросов и устройств молниезащиты'};
 const rows=[['Случай заземления по п. 2.5.129',caseLabels[supportCase],''],['Класс напряжения ВЛ',voltage==='3-20'?'3–20 кВ':voltage==='35'?'35 кВ':'110–500 кВ','']];
 if(supportCase==='wooden'){
  rows.push(['Требование к заземлению','Не требуется: деревянные опоры и деревянные опоры с металлическими траверсами ВЛ без грозозащитных тросов и других устройств молниезащиты не заземляются (ПУЭ 2.5.129).','','warn']);
  rows.push(['Основание','ПУЭ, п. 2.5.129 (абзац о деревянных опорах).','']);
  return rows;
 }
 if(supportCase==='p4'){
  rows.push(['Наибольшее сопротивление заземляющего устройства опоры','не нормируется таблицей: определяется при проектировании ВЛ по условиям обеспечения работы релейной защиты и автоматики','','warn']);
  if(R>0)rows.push(['Измеренное или расчётное сопротивление',R,'Ом'],['Проверка','Числовой предел для п. 4 не задан; проверьте проектное значение по условиям РЗА.','','warn']);
  rows.push(['Основание','ПУЭ, п. 2.5.129, пункт 4.','']);
  rows.push(['Ограничение','Для опор по п. 4 числовое сопротивление определяется проектом ВЛ; автоматическая проверка по таблице 2.5.19 не выполняется.','','warn']);
  return rows;
 }
 let limit=tableLimit,tableBased=true,recommended=null,condition='',basis='';
 if(supportCase==='p1'){
  condition='Опоры п. 1: предел по таблице 2.5.19'+(height>Number(er.heightAbove||50)?'; высота опоры более '+String(er.heightAbove||50)+' м — предел снижается в 2 раза':'')+(mountain==='yes'?'; горная ВЛ выше '+String(er.mountainAbove||700)+' м — допускается увеличение в 2 раза':'');
  basis='ПУЭ, п. 2.5.129, п. 1 и таблица 2.5.19.';
  if(height>Number(er.heightAbove||50)){limit*=heightFactor;rows.push(['Предел с учётом высоты опоры более '+String(er.heightAbove||50)+' м',limit,'Ом']);}
  if(mountain==='yes'){limit*=mountainFactor;rows.push(['Предел с допускаемым увеличением для горных ВЛ выше '+String(er.mountainAbove||700)+' м',limit,'Ом']);}
  if(multi==='yes'){recommended=Math.min(limit,tableLimit*multiFactor);}
 }else if(supportCase==='p2'){
  if(voltage==='3-20'){
   if(populated==='populated'){
    condition='Опоры п. 2, ВЛ 3–20 кВ в населённой местности: предел по таблице 2.5.19'+(mountain==='yes'?'; горная ВЛ выше '+String(er.mountainAbove||700)+' м — допускается увеличение в 2 раза':'');
    basis='ПУЭ, п. 2.5.129, п. 2 и таблица 2.5.19.';
    if(mountain==='yes'){limit*=mountainFactor;rows.push(['Предел с допускаемым увеличением для горных ВЛ выше '+String(er.mountainAbove||700)+' м',limit,'Ом']);}
   }else{
    tableBased=false;
    limit=rho<=Number(p2u.rhoUpTo)?Number(p2u.value):Number(p2u.slopeAbove)*rho;
    condition='Опоры п. 2, ВЛ 3–20 кВ в ненаселённой местности: при ρ до '+String(p2u.rhoUpTo)+' Ом·м — '+String(p2u.value)+' Ом; при ρ выше '+String(p2u.rhoUpTo)+' Ом·м — '+String(p2u.slopeAbove).replace('.',',')+'·ρ Ом';
    basis='ПУЭ, п. 2.5.129, п. 2 (специальное правило для ВЛ 3–20 кВ в ненаселённой местности).';
   }
  }else{
   condition='Опоры п. 2, ВЛ 35 кВ: предел по таблице 2.5.19'+(mountain==='yes'?'; горная ВЛ выше '+String(er.mountainAbove||700)+' м — допускается увеличение в 2 раза':'');
   basis='ПУЭ, п. 2.5.129, п. 2 и таблица 2.5.19 (все ВЛ 35 кВ).';
   if(mountain==='yes'){limit*=mountainFactor;rows.push(['Предел с допускаемым увеличением для горных ВЛ выше '+String(er.mountainAbove||700)+' м',limit,'Ом']);}
  }
 }else if(supportCase==='p3'){
  if(voltage==='110-500'){
   condition='Опоры п. 3, ВЛ 110 кВ и выше: предел по таблице 2.5.19'+(mountain==='yes'?'; горная ВЛ выше '+String(er.mountainAbove||700)+' м — допускается увеличение в 2 раза':'');
   basis='ПУЭ, п. 2.5.129, п. 3 и таблица 2.5.19.';
   if(mountain==='yes'){limit*=mountainFactor;rows.push(['Предел с допускаемым увеличением для горных ВЛ выше '+String(er.mountainAbove||700)+' м',limit,'Ом']);}
  }else{
   const uncapped=mountain==='yes'?tableLimit*mountainFactor:tableLimit;
   limit=Math.min(uncapped,p3max);
   condition='Опоры п. 3, ВЛ 3–35 кВ: сопротивление не должно превышать '+String(p3max)+' Ом (ограничение п. 2.5.129 для ВЛ 3–35 кВ; таблица 2.5.19 даёт '+fm(tableLimit,2)+' Ом)';
   basis='ПУЭ, п. 2.5.129, п. 3; таблица 2.5.19; ограничение 30 Ом для ВЛ 3–35 кВ.';
  }
 }
 rows.unshift(['Наибольшее сопротивление заземляющего устройства опоры',limit,'Ом','ok']);
 if(recommended!=null)rows.push(['Рекомендуемое сопротивление для двухцепных/многоцепных опор',recommended,'Ом']);
 if(R>0){
  rows.push(['Проверка',R<=limit?'Выполняется':'Не выполняется: сопротивление больше допустимого','',R<=limit?'ok':'bad']);
  if(recommended!=null&&R>recommended+1e-9&&R<=limit+1e-9)rows.push(['Рекомендация по двухцепным/многоцепным опорам','Сопротивление выше рекомендуемого (в 2 раза ниже табличного): для двухцепных и многоцепных опор ПУЭ 2.5.129 рекомендует снижение в 2 раза.','','warn']);
 }
 rows.push(['Применённое условие',condition,'']);
 rows.push(['Основание',basis+' Таблица 2.5.19: ρ до 100 Ом·м — 10 Ом; свыше 100 до 500 — 15 Ом; свыше 500 до 1000 — 20 Ом; свыше 1000 до 5000 — 30 Ом; свыше 5000 — 6·10⁻³·ρ.','']);
 rows.push(['Ограничение','Допускается превышение сопротивления части опор по сравнению с нормируемым, если рядом есть опоры с пониженным сопротивлением и ожидаемое число грозовых отключений не превышает допустимого (п. 2.5.129); это проверяется проектом. Измерения выполняют при токах промышленной частоты в период наибольших значений летом; корректировка на промерзание и сезонный коэффициент не моделируется.','','warn']);
 return rows},
th:'Наибольшее сопротивление заземляющего устройства опоры ВЛ по ПУЭ 2.5.129 и таблице 2.5.19: базовые пределы по ρ; для п. 1 при высоте опоры более 50 м предел снижается в 2 раза, для двухцепных/многоцепных опор рекомендуется снижение в 2 раза, для горных ВЛ выше 700 м допускается увеличение в 2 раза; для п. 2 ВЛ 3–20 кВ в населённой местности и всех ВЛ 35 кВ — таблица 2.5.19, для ВЛ 3–20 кВ в ненаселённой местности — 30 Ом при ρ ≤ 100 Ом·м и 0,3·ρ при больших ρ; для п. 3 ВЛ 110 кВ и выше — таблица 2.5.19, для ВЛ 3–35 кВ — не более 30 Ом; для п. 4 значение определяется проектом; деревянные опоры без тросов не заземляются.',
t:[[{rho:100},0,10,0.001],[{rho:101},0,15,0.001],[{rho:800},0,20,0.001],[{rho:6000},0,36,0.001]]});

function coronaIecSolve(A,b){
 const n=b.length,M=A.map((row,i)=>[...row,b[i]]);
 for(let i=0;i<n;i++){
  let p=i;for(let r=i+1;r<n;r++)if(Math.abs(M[r][i])>Math.abs(M[p][i]))p=r;
  if(!Number.isFinite(M[p][i])||Math.abs(M[p][i])<1e-18)return null;
  if(p!==i){const tmp=M[i];M[i]=M[p];M[p]=tmp;}
  const piv=M[i][i];for(let j=i;j<=n;j++)M[i][j]/=piv;
  for(let r=0;r<n;r++)if(r!==i){const f=M[r][i];if(f!==0)for(let j=i;j<=n;j++)M[r][j]-=f*M[i][j];}
 }
 return M.map(row=>row[n]);
}
function coronaIecField(U,n,dMm,bundleGapMm,phaseGapM,heightM,layout){
 if(![U,n,dMm,phaseGapM,heightM].every(Number.isFinite))return null;
 if(!(U>0&&Number.isInteger(n)&&n>=1&&n<=12&&dMm>0&&phaseGapM>0&&heightM>0))return null;
 const d=dMm/1000;
 let b=0,req=d/2;
 if(n>1){
  if(!Number.isFinite(bundleGapMm)||!(bundleGapMm>dMm))return null;
  const gap=bundleGapMm/1000;
  b=gap/Math.sin(Math.PI/n);
  if(!(b>d))return null;
  req=(b/2)*Math.pow(n*d/b,1/n);
 }
 let pos;
 if(layout==='triangle'){
  const low=heightM-Math.sqrt(3)/6*phaseGapM,top=heightM+Math.sqrt(3)/3*phaseGapM;
  if(!(low>0))return null;
  pos=[[-phaseGapM/2,low],[phaseGapM/2,low],[0,top]];
 }else pos=[[-phaseGapM,heightM],[0,heightM],[phaseGapM,heightM]];
 const eps0=1/(36*Math.PI*1e9),k=1/(2*Math.PI*eps0),P=Array.from({length:3},()=>[0,0,0]);
 for(let i=0;i<3;i++)for(let j=0;j<3;j++){
  if(i===j)P[i][j]=k*Math.log(2*pos[i][1]/req);
  else{
   const dx=pos[i][0]-pos[j][0],dy=pos[i][1]-pos[j][1],D=Math.hypot(dx,dy),Di=Math.hypot(dx,pos[i][1]+pos[j][1]);
   if(!(D>0&&Di>0))return null;
   P[i][j]=k*Math.log(Di/D);
  }
 }
 const Uph=U*1000/Math.sqrt(3),re=[Uph,-Uph/2,-Uph/2],im=[0,-Uph*Math.sqrt(3)/2,Uph*Math.sqrt(3)/2];
 const qr=coronaIecSolve(P,re),qi=coronaIecSolve(P,im);if(!qr||!qi)return null;
 const perPhase=[];
 for(let i=0;i<3;i++){
  const qmag=Math.hypot(qr[i],qi[i]),gav=qmag/(Math.PI*eps0*n*d)/1e5;
  const gmax=n===1?gav:gav*(1+(n-1)*d/b);
  if(!Number.isFinite(gmax))return null;
  perPhase.push(gmax);
 }
 return {gmax:Math.max(...perPhase),perPhase:perPhase,b,req};
}
function coronaIecPeek(dMm,delta){const r=dMm/20;return 31*delta*(1+0.308/(delta*r));}
function coronaIecPeekMin(U,n,bundleGapMm,phaseGapM,heightM,layout,delta){
 const hi=n>1?Math.min(200,0.95*bundleGapMm):200;
 const ok=d=>{const f=coronaIecField(U,n,d,bundleGapMm,phaseGapM,heightM,layout);return f?Math.SQRT2*f.gmax<=coronaIecPeek(d,delta):null;};
 const lo0=0.1,o0=ok(lo0);if(o0===null)return null;if(o0)return lo0;
 const oHi=ok(hi);if(oHi===null||!oHi)return null;
 let lo=lo0,high=hi;
 for(let i=0;i<45;i++){const mid=(lo+high)/2,o=ok(mid);if(o===null)return null;if(o)high=mid;else lo=mid;}
 return high;
}
function coronaIecRi(U,n,dMm,bundleGapMm,phaseGapM,heightM,layout){
 const f=coronaIecField(U,n,dMm,bundleGapMm,phaseGapM,heightM,layout);if(!f)return null;
 return 3.5*f.gmax+12*(dMm/20)-30;
}
function coronaIecRiMin(U,n,bundleGapMm,phaseGapM,heightM,layout,limit){
 const hi=n>1?Math.min(200,0.95*bundleGapMm):200;
 for(let d=0.5;d<=hi+1e-9;d+=0.25){const e=coronaIecRi(U,n,d,bundleGapMm,phaseGapM,heightM,layout);if(e!==null&&e<=limit)return d;}
 return null;
}
T.push({id:'vl_corona_diameter_pue',s:'cab',w:1,n:'ВЛ выше 1 кВ: наименьший диаметр проводов по условиям короны',
y:'воздушная линия корона радиопомехи наименьший диаметр провода 110 150 220 330 500 750 кв расщеплённая фаза пуэ 2.5.6 cirsp 18 18-1 18-2 18-3 cigre peek напряжённость поля',
show:{layout:{profile:['iec']},height:{profile:['iec']},phaseGap:{profile:['iec']},bundleGap:[{profile:['iec']},{field:'n',notEquals:'1'}],airDensity:{profile:['iec']},riLimit:{profile:['iec']},altitude:{field:'normProfile',equals:'pue'}},
f:[['U','Напряжение ВЛ','110','кВ',[['110','110'],['150','150'],['220','220'],['330','330'],['500','500'],['750','750'],['1050','1050']]],
 ['n','Число проводов в фазе','1','',[['1','1'],['2','2'],['3','3'],['4','4'],['5','5'],['6','6'],['8','8']]],
 ['d','Принятый диаметр провода',30,'мм'],
 ['altitude','Отметка трассы над уровнем моря (ПУЭ)',0,'м'],
 ['layout','Расположение фаз (IEC)','flat','',[['flat','Горизонтальное (фазы в одной плоскости)'],['triangle','Треугольное (одна фаза сверху)']]],
 ['height','Средняя высота проводов над землёй (IEC)',20,'м'],
 ['phaseGap','Расстояние между фазами (IEC)',10,'м'],
 ['bundleGap','Расстояние между соседними проводами в пучке (IEC)',400,'мм'],
 ['airDensity','Относительная плотность воздуха δ (IEC)',1,''],
 ['riLimit','Предельный уровень радиопомех на 20 м, дБ(мкВ/м) (IEC; 0 — не проверять)',0,'дБ(мкВ/м)']],
fn(v){
 const norm=String(v.normProfile||'pue');
 if(norm==='iec'){
  const U=Number(v.U),n=Number(v.n),d=Number(v.d),height=Number(v.height),phaseGap=Number(v.phaseGap),bundleGap=Number(v.bundleGap),delta=Number(v.airDensity);
  const riRaw=v.riLimit===null||v.riLimit===undefined||v.riLimit===''?0:Number(v.riLimit),riLimit=riRaw;
  const layout=String(v.layout||'flat');
  const empty=[v.U,v.n,v.d,v.height,v.phaseGap,v.airDensity].some(x=>x===null||x===undefined||x==='')||(n>1&&(v.bundleGap===null||v.bundleGap===undefined||v.bundleGap===''));
  if(empty||![U,n,d,height,phaseGap,delta,riLimit].every(Number.isFinite)||!['flat','triangle'].includes(layout)||!(U>0&&Number.isInteger(n)&&n>=1&&n<=12&&d>0&&height>0&&phaseGap>0&&delta>0&&riLimit>=0)||(n>1&&!(Number.isFinite(bundleGap)&&bundleGap>0)))return[['Проверка исходных данных','Для IEC-расчёта задайте положительные напряжение, диаметр, высоту, расстояние между фазами и плотность воздуха; число проводов в фазе — целое 1…12; для пучка из двух и более проводов нужно положительное расстояние между соседними проводами; предел радиопомех ≥ 0 (0 — не проверять).','','bad']];
  const field=coronaIecField(U,n,d,bundleGap,phaseGap,height,layout);
  if(!field)return[['Проверка исходных данных','Геометрические параметры не позволяют рассчитать напряжённость поля: проверьте высоту, расстояния между фазами и проводами в пучке (провод не должен пересекать соседний, фазы должны быть выше земли).','','bad']];
  const gmax=field.gmax,peakGmax=Math.SQRT2*gmax,peakG=coronaIecPeek(d,delta),dMinPeek=coronaIecPeekMin(U,n,bundleGap,phaseGap,height,layout,delta);
  const rows=[
   ['Расположение фаз',layout==='flat'?'Горизонтальное (фазы в одной плоскости)':'Треугольное (одна фаза сверху)',''],
   ['Максимальная напряжённость поля на поверхности провода g_max (RMS)',gmax,'кВ/см'],
   ['Напряжённость поля по фазам (RMS)',field.perPhase.map(x=>fm(x,2)).join(' / '),'кВ/см'],
   ['Начальная напряжённость короны по Пику g_c',peakG,'кВ/см'],
   ['Пиковое значение g_max',peakGmax,'кВ/см'],
   ['Минимальный диаметр по Пику (идеально гладкий провод)',dMinPeek===null?'не найден в диапазоне до 200 мм':dMinPeek,'мм',dMinPeek===null?'warn':'ok'],
   ['Проверка принятого диаметра по Пику',dMinPeek===null?'Не определена':(peakGmax<=peakG?'Выполняется':'Не выполняется: напряжённость выше критической по Пику'),'',dMinPeek===null?'warn':(peakGmax<=peakG?'ok':'bad')]
  ];
  const ri=3.5*gmax+12*(d/20)-30,riValid=U>=200&&U<=765&&gmax>=12&&gmax<=20;
  rows.push(['Прогноз радиопомех на 20 м (CIGRÉ, 500 кГц)',ri,'дБ(мкВ/м)',riValid?'ok':'warn']);
  if(!riValid)rows.push(['Область применимости CIGRÉ','Формула CIGRÉ из CISPR TR 18-3:2017, п. 5.3, получена для 200–765 кВ и g_max 12–20 кВ/см; результат вне этой области — справочный.','','warn']);
  if(riLimit>0){
   const riPass=ri<=riLimit,dMinRi=coronaIecRiMin(U,n,bundleGap,phaseGap,height,layout,riLimit);
   rows.push(['Проверка по пределу радиопомех',riPass?`Выполняется: ${fm(ri,2)} ≤ ${riLimit}`:`Не выполняется: ${fm(ri,2)} > ${riLimit}`,'',riPass?'ok':'bad']);
   rows.push(['Минимальный диаметр по пределу радиопомех',dMinRi===null?'не найден в допустимом диапазоне диаметров':dMinRi,'мм',dMinRi===null?'warn':'ok']);
  }
  rows.push(['Примечание','CISPR TR 18-1:2017, п. 4.2.3: для витых проводов и неблагоприятной погоды критическая напряжённость может быть примерно вдвое ниже идеальной по Пику; для проектных решений проверьте запас. Грозозащитные тросы и арматура не учитываются (тросы могут повысить g_max на 1–3 %).','','warn']);
  rows.push(['Основание','CISPR TR 18-1:2017, приложение A (расчёт g_max) и п. 4.2.3 (формула Пика); CISPR TR 18-3:2017, п. 5.3 (формула CIGRÉ) и п. 7.2 (функция возбуждения); CISPR TR 18-2:2017 не задаёт единый числовой предел — предел задаётся проектом.','']);
  return rows;
 }
 if(norm!=='pue')return[['Норматив не реализован','Для профиля '+norm+' в этом расчёте таблица не реализована: нет проверенных таблиц диаметра по короне. Данные другого стандарта не подставляются. Доступны ПУЭ и IEC.','','bad']];
 const T6=((standardRules('pue','overhead-lines')||{}).corona)||{};
 const altRule=((standardRules('pue','overhead-lines')||{}).coronaAltitude)||{},altMax=Number(altRule.maxTableM)||1000,altCenterKv=Number(altRule.centerPhaseCheckFromKv)||500;
 const pueFieldsActive=String(v.normProfile||toolProfile(v)||'pue')==='pue';
 const altitude=pueFieldsActive?(v.altitude===undefined||v.altitude===null||v.altitude===''?0:Number(v.altitude)):0;
 if(!Number.isFinite(altitude)||altitude<-500||altitude>9000)return[['Проверка исходных данных','Отметка трассы над уровнем моря должна быть числом в диапазоне от −500 до 9000 м.','','bad']];
 const e=(T6[String(v.U)]||{})[+v.n];
 if(!e)return[['Нет значения','Для выбранного напряжения и числа проводов в фазе таблица 2.5.6 значения не содержит','','bad']];
 const rows=[['Наименьший диаметр провода',e[0],'мм','ok'],['Пример провода',e[1],'']];
 if(String(v.U)==='220'&&+v.n===1)rows.push(['Примечание','Диаметр 21,6 мм относится к горизонтальному расположению фаз; в остальных случаях принимают 24,0 мм (АС 300/39) либо проверяют по радиопомехам.','','warn']);
 if(String(v.U)==='330'&&+v.n===3)rows.push(['Примечание','Для 330 кВ с тремя проводами в фазе допускается 3 × АС 150/24 (диаметр 17,1 мм); 15,2 мм относится к одноцепным опорам.','','warn']);
 if(+v.d>0)rows.push(['Проверка принятого диаметра',+v.d>=e[0]?'Выполняется':'Не выполняется: диаметр меньше наименьшего','',+v.d>=e[0]?'ok':'bad']);
 if(altitude>altMax){
  rows.push(['Отметка трассы над уровнем моря',altitude,'м']);
  if(Number(v.U)>=altCenterKv)rows.push(['Ограничение по высоте','ПУЭ 2.5.81: таблица 2.5.6 рекомендована для отметок до '+altMax+' м; при отметках более '+altMax+' м для ВЛ '+altCenterKv+' кВ и выше рекомендуется рассматривать целесообразность изменения конструкции средней фазы по сравнению с крайними. Результат таблицы ниже — исходный минимум для проверки с учётом высоты.','','warn']);
  else rows.push(['Ограничение по высоте','ПУЭ 2.5.81: таблица 2.5.6 рекомендована для отметок до '+altMax+' м; при отметках более '+altMax+' м требуется отдельная проверка по условиям короны и радиопомех.','','warn']);
 }else rows.push(['Условия по высоте','Отметка до '+altMax+' м — таблица 2.5.6 применима (ПУЭ 2.5.81).','']);
 rows.push(['Основание','ПУЭ, таблица 2.5.6 и п. 2.5.81.','']);
 return rows},
th:'ПУЭ: наименьший диаметр провода зависит от напряжения ВЛ и числа проводов в фазе (табл. 2.5.6). IEC: по CISPR TR 18-1:2017 приложение A рассчитывается максимальная напряжённость поля на поверхности провода/расщеплённой фазы, по формуле Пика — начальная напряжённость короны, по CISPR TR 18-3:2017 п. 5.3 — прогноз радиопомех на 20 м на 500 кГц (формула CIGRÉ, действительна для 200–765 кВ и g_max 12–20 кВ/см). CISPR TR 18-2:2017 не задаёт единый числовой предел; при необходимости пользователь задаёт допустимый уровень радиопомех.',
t:[[{U:'110',n:'1'},0,11.4,0.001],[{U:'500',n:'3'},0,24.0,0.001],[{U:'750',n:'4'},0,29.1,0.001]]});

T.push({id:'fire_zone_ip_pue',s:'prot',w:1,n:'Пожароопасные зоны: требования к электрооборудованию',
y:'пожароопасная зона класс п-i п-ii п-iia п-iii степень защиты ip44 ip54 светильники электрические машины аппараты шкафы пуэ 7.4.1 7.4.2 7.4.3 iec 60364-4-482 гост р 50571.17 be2 bd2 bd3 bd4 защита от пожара',
show:{vent:{field:'normProfile',equals:'pue'},iecCondition:{field:'normProfile',equals:'iec'},iecItem:{field:'normProfile',equals:'iec'}},
f:[['zone','Класс пожароопасной зоны','P-I','',[['P-I','П-I'],['P-II','П-II'],['P-IIa','П-IIа'],['P-III','П-III']]],
 ['what','Что устанавливается','machine-spark','',[['machine-spark','электрическая машина, искрящая (или с искрящими частями) — 7.4.1'],['machine-nospark','электрическая машина, не искрящая — 7.4.1'],['machine-mobile','машина на передвижном механизме (краны, тельферы, электротележки) — 7.4.1'],['apparatus-spark','аппарат или прибор, искрящий — 7.4.2'],['apparatus-nospark','аппарат или прибор, не искрящий — 7.4.2'],['cabinet-spark','шкаф с искрящими аппаратами — 7.4.2'],['cabinet-nospark','шкаф с не искрящими аппаратами — 7.4.2'],['terminal-box','коробка сборок зажимов — 7.4.2'],['lamp-incandescent','светильник с лампой накаливания — 7.4.3'],['lamp-drl','светильник с лампой ДРЛ — 7.4.3'],['lamp-fluorescent','светильник с люминесцентной лампой — 7.4.3']]],
 ['vent','П-II с местными нижними отсосами и общеобменной вентиляцией (для светильников)','no','',[['no','нет'],['yes','да']]],
 ['iecCondition','Условие внешней среды по IEC 60364-4-482','BE2','',[['BE2','BE2 — помещения/зоны с горючими веществами или горючей пылью'],['BD2','BD2 — низкая плотность заселения, трудные условия эвакуации'],['BD3','BD3 — высокая плотность заселения, лёгкие условия эвакуации'],['BD4','BD4 — высокая плотность заселения, трудные условия эвакуации']]],
 ['iecItem','Что проверяется (IEC)','device','',[['device','Комплектные устройства, щиты, аппараты защиты и управления'],['luminaire','Светильники'],['cable','Электропроводка и кабели'],['motor','Электродвигатели'],['rcd','Защита при аварийном токе (УЗО/контроль изоляции)'],['pen','Совмещённый PEN-проводник'],['selv','Цепи безопасного сверхнизкого напряжения (БСНН)'],['flammable','Оборудование с горючими жидкостями']]]],
fn(v){
 const norm=String(v.normProfile||'pue');
 if(v.normProfile!=='pue'&&(!['BE2','BD2','BD3','BD4'].includes(String(v.iecCondition||'BE2'))||!['device','luminaire','cable','motor','rcd','pen','selv','flammable'].includes(String(v.iecItem||'device'))))return[['Ошибка ввода','Выберите условие внешней среды и проверяемый элемент из списка IEC 60364-4-482.','','bad']];
 if(norm==='iec'){
  const cond=String(v.iecCondition||'BE2'),item=String(v.iecItem||'device');
  const condLabels={BE2:'BE2 — помещения/зоны с горючими веществами или горючей пылью',BD2:'BD2 — низкая плотность заселения, трудные условия эвакуации',BD3:'BD3 — высокая плотность заселения, лёгкие условия эвакуации',BD4:'BD4 — высокая плотность заселения, трудные условия эвакуации'};
  const itemLabels={device:'Комплектные устройства, щиты, аппараты защиты и управления',luminaire:'Светильники',cable:'Электропроводка и кабели',motor:'Электродвигатели',rcd:'Защита при аварийном токе (УЗО/контроль изоляции)',pen:'Совмещённый PEN-проводник',selv:'Цепи безопасного сверхнизкого напряжения (БСНН)',flammable:'Оборудование с горючими жидкостями'};
  if(!condLabels[cond]||!itemLabels[item])return[['Ошибка ввода','Выберите условие внешней среды и проверяемый элемент из списка IEC 60364-4-482.','','bad']];
  const rows=[['Условие по IEC 60364-4-482',condLabels[cond],''],['Что проверяется',itemLabels[item],'']];
  if(item==='device'){
   if(cond==='BE2')rows.push(['Размещение','В помещениях BE2 допускается только электрооборудование, необходимое для этих помещений (482.2.1). Комплектные устройства защиты, сигнализации и управления следует размещать вне BE2, если их оболочка не обеспечивает степень защиты, удовлетворяющую помещению (482.2.4).','','warn'],['Минимальная степень защиты оболочки','IP4X (ГОСТ 14254 / IEC 60529) для комплектных устройств внутри BE2, если они не вынесены из помещения (482.2.4)','','ok'],['Нагрев и пыль','Исключить скопление горючей пыли на корпусах и нагрев до температуры самовоспламенения; оборудование не должно вызывать пожар в нормальном режиме и при неисправности (482.2.2, 482.2.3).','','warn']);
   else if(cond==='BD3'||cond==='BD4')rows.push(['Доступ','Низковольтные комплектные устройства, аппараты защиты и управления в проходах/на маршрутах эвакуации доступны только уполномоченному обслуживающему персоналу (482.1.2).','','warn'],['Минимальная степень защиты оболочки','IP44 при размещении в проходах в шкафах/оболочках из негорючего материала (482.1.2; ГОСТ 14254 / IEC 60529)','','ok']);
   else rows.push(['Требование 482.1.2','Для условий BD2 отдельное требование IP44 к НКУ в проходах в разделе 482 не установлено; проверьте проект и местные нормы.','','warn']);
  }else if(item==='luminaire'){
   if(cond==='BE2')rows.push(['Минимальная степень защиты оболочки','IP4X (482.2.9; ГОСТ 14254 / IEC 60529)','','ok'],['Защита ламп','Лампы и элементы светильников защитить от механических повреждений (прочные оболочки, решётки); защитные устройства не крепить на патронах, если это не предусмотрено конструкцией (482.2.9).','','warn']);
   else rows.push(['Применимость','Требование IP4X к светильникам по 482.2.9 относится к BE2; для выбранного условия эвакуации отдельного требования к IP светильников раздел 482 не устанавливает.','','warn']);
  }else if(item==='cable'){
   if(cond==='BE2')rows.push(['Распространение горения','Провода и кабели должны быть испытаны на нераспространение горения по ГОСТ Р МЭК 332-1/-2/-3 (IEC 60332-1/-2/-3); исключение — скрытая проводка по негорючим основаниям (482.2.5).','','warn'],['Проводка, пересекающая BE2','Участки, не необходимые для помещения BE2: без соединений внутри помещения (кроме огнестойких оболочек) и с защитой от сверхтока (482.2.6).','','warn'],['Питающие цепи','Цепи питания или пересекающие BE2 защитить от перегрузки и КЗ аппаратами, установленными перед этими помещениями (482.2.11).','','warn']);
   else rows.push(['Маршруты эвакуации','Проводку на маршрутах эвакуации не рекомендуется применять; если это необходимо — защитить оболочками/кожухами, препятствующими возгоранию и распространению огня, трасса максимально короткая, недоступна для руки или защищена от механических повреждений (482.1.1).','','warn']);
  }else if(item==='motor'){
   if(cond==='BE2')rows.push(['Температурная защита','Электродвигатели (кроме серводвигателей с лёгким режимом) с автоматическим/дистанционным управлением и без постоянного наблюдения должны быть защищены устройствами, реагирующими на температуру (482.2.8).','','warn'],['Нагрев и пыль','Исключить нагрев корпусов до температуры самовоспламенения горючей пыли (482.2.2).','','warn']);
   else rows.push(['Применимость','Требование 482.2.8 к двигателям относится к BE2; для условий эвакуации отдельного требования к двигателям раздел 482 не устанавливает.','','warn']);
  }else if(item==='rcd'){
   if(cond==='BE2')rows.push(['Защита при аварийном токе','Цепь должна быть защищена устройством с номинальным рабочим дифференциальным током не более 0,5 А либо контролироваться устройством постоянного контроля изоляции с сигналом опасности (482.2.10).','','ok']);
   else rows.push(['Применимость','Требование 482.2.10 относится к помещениям BE2; для условий эвакуации отдельного требования к УЗО/контролю изоляции раздел 482 не устанавливает.','','warn']);
  }else if(item==='pen'){
   if(cond==='BE2')rows.push(['Совмещённый PEN','Совмещённые нулевые рабочие и защитные проводники (PEN) в помещениях BE2 не разрешаются, кроме цепей, пересекающих такие помещения (482.2.13).','','warn']);
   else rows.push(['Применимость','Запрет PEN по 482.2.13 относится к помещениям BE2; для выбранного условия эвакуации проверьте проект и местные нормы.','','warn']);
  }else if(item==='selv'){
   if(cond==='BE2')rows.push(['Цепи БСНН','Токоведущие части цепей безопасного сверхнизкого напряжения: в оболочках не ниже IP2X или с изоляцией, выдерживающей испытательное напряжение 500 В в течение 1 мин независимо от номинального напряжения цепи (482.2.12).','','ok']);
   else rows.push(['Применимость','Требование 482.2.12 относится к помещениям BE2; для условий эвакуации отдельного требования к цепям БСНН раздел 482 не устанавливает.','','warn']);
  }else if(item==='flammable'){
   if(cond==='BD3'||cond==='BD4')rows.push(['Оборудование с горючими жидкостями','В условиях эвакуации BD3/BD4 и на маршрутах эвакуации запрещается использовать электрооборудование, содержащее воспламеняющиеся жидкости (482.1.3). Примечание: ограничение не распространяется на конденсаторы в составе аппаратуры.','','warn']);
   else if(cond==='BE2')rows.push(['Оборудование с горючими жидкостями','В помещениях BE2 устанавливается только электрооборудование, необходимое для этих помещений; выбор оборудования и условия установки не должны вызывать пожар (482.2.1, 482.2.3).','','warn']);
   else rows.push(['Применимость','Требование 482.1.3 о запрете оборудования с воспламеняющимися жидкостями относится к BD3/BD4 и маршрутам эвакуации; для BD2 проверьте проект.','','warn']);
  }
  if(cond==='BE2'&&item!=='cable'&&item!=='device')rows.push(['Питающие цепи через BE2','Цепи питания или цепи, пересекающие помещения BE2, должны быть защищены от перегрузки и КЗ аппаратами перед этими помещениями (482.2.11).','','warn']);
  rows.push(['Основание','ГОСТ Р 50571.17-2000 (МЭК 60364-4-482:82), раздел 482. Классификация пожароопасных зон ПУЭ 7.4 (П-I…П-III) и IEC 60364-4-482 не взаимозаменяемы; таблица ПУЭ в IEC-ветви не подставляется.','']);
  rows.push(['Примечание','Стандарт задаёт меры защиты от пожара по условиям внешней среды (BE2, BD2–BD4), а не классы пожароопасных зон ПУЭ. Сертификация, выбор Ex-оборудования и проверка конкретной оболочки по IEC 60529 не выполняются.','','warn']);
  return rows;
 }
 if(norm!=='pue')return[['Норматив не реализован','Для профиля '+norm+' в этом расчёте таблица не реализована: нет проверенных требований к оборудованию пожароопасных зон. Данные другого стандарта не подставляются. Доступны ПУЭ и IEC.','','bad']];
 const rules=standardRules('pue','fire-zones')||{},zones=rules.zones||[],col=zones.indexOf(String(v.zone)),entry=(rules.entries||{})[v.what];
 if(!entry||col<0)return[['Проверка исходных данных','Выберите, что устанавливается','','bad']];
 let ip=entry.values[col],src=entry.source||'ПУЭ',note='';
 if(/\*$/.test(ip)){ip=ip.replace('*','');note='До освоения промышленностью оболочек IP54 допускается IP44 (сноска к таблице).'}
 if(entry.lamp&&v.zone==='P-II'&&v.vent==='yes')ip=entry.values[2];
 const rows=[['Наименьшая степень защиты оболочки',ip,'','ok']];
 if(note)rows.push(['Примечание',note,'','']);
 if(entry.lamp)rows.push(['Примечание','Допускается изменять вторую цифру степени защиты (от проникновения воды) в зависимости от условий среды.','','']);
 rows.push(['Основание',src+'.','']);
 return rows},
th:'ПУЭ: наименьшая степень защиты IP по классу пожароопасной зоны и виду установки (7.4.1–7.4.3). IEC: меры защиты от пожара по ГОСТ Р 50571.17-2000 (МЭК 60364-4-482:82), раздел 482 — условия внешней среды BE2 (горючие материалы/пыль) и BD2–BD4 (эвакуация); зоны ПУЭ и IEC не сопоставляются автоматически.',
t:[[{zone:'P-II',what:'machine-spark'},0,'IP54',0],[{zone:'P-I',what:'lamp-drl'},0,'IP53',0],[{zone:'P-III',what:'lamp-fluorescent'},0,'IP23',0]]});

// IEC 60947-2: conventional calibration currents Ic = 1,05 × In and Icn = 1,3 × In, conventional time 1 h (In ≤ 63 A) / 2 h (In > 63 A).
T.push({id:'mccb_calibration_csa_5_16',s:'prot',w:1,n:'Автомат в литом корпусе: испытательные токи и времена срабатывания',show:{tripType:{field:'normProfile',equals:'iec'}},
 y:'автомат в литом корпусе калибровка время срабатывания условный ток неотключения условный ток отключения iec 60947-2 тепловой расцепитель 1,05 1,3',
 f:[['In','Номинальный ток автомата In',100,'А'],['Ii','Уставка регулируемого мгновенного расцепителя (если есть)',0,'А'],['tripType','Тип срабатывания теплового расцепителя','b','',[['b','Тип B (3–5 × In) — для цепей освещения и розеток'],['c','Тип C (5–10 × In) — для общих силовых цепей'],['d','Тип D (10–20 × In) — для цепей с высоким пусковым током']]]],
 fn(v){
  const profile=String(v.normProfile||'iec');
  if(profile!=='iec'&&profile!=='pue')return[['Норматив не реализован','Для профиля '+profile+' в этом расчёте нет таблиц. Доступны IEC 60947-2 и ГОСТ IEC 60947-2-2021.','','bad']];
  const pue=profile==='pue';
  const In=+v.In;if(!(In>0))return[['Проверка исходных данных','Номинальный ток должен быть больше нуля','','bad']];
  const rules=standardRules(pue?'pue':'iec','mccb-calibration')||{},ct=rules.conventionalTime||{},inst=rules.instantaneousRelease||{};
  const tConv=In<=Number(ct.maxCurrentA)?Number(ct.upToHours):Number(ct.aboveHours);
  const ic=Number(rules.nonTrippingFactor)*In,icn=Number(rules.trippingFactor)*In;
  const rows=[['Номинальный ток In',In,'А'],['Условный ток неотключения Ic = 1,05 × In',ic,'А','ok'],['Автомат не должен отключаться при Ic в течение конвенциального времени',tConv+' ч','','ok'],
   ['Условный ток отключения Icn = 1,3 × In',icn,'А'],['Автомат должен отключиться при Icn в течение конвенциального времени',tConv+' ч','','ok']];
  if(!pue){
   const tripLabels={'b':'Тип B: мгновенное срабатывание 3–5 × In','c':'Тип C: мгновенное срабатывание 5–10 × In','d':'Тип D: мгновенное срабатывание 10–20 × In'};
   const tt=String(v.tripType||'b');rows.push(['Тип срабатывания (IEC 60898-1)',tripLabels[tt]||tripLabels.b,'']);
  }
  if(+v.Ii>0)rows.push(['Диапазон срабатывания регулируемого мгновенного расцепителя: от',Number(inst.minFactor)*+v.Ii,'А'],['… до',Number(inst.maxFactor)*+v.Ii,'А']);
  rows.push(['Основание',pue
   ?'ГОСТ IEC 60947-2-2021, таблица 6: условный ток нерасцепления 1,05·In, условный ток расцепления 1,3·In, условное время ' + tConv + ' ч (In ≤ 63 А — 1 ч, In > 63 А — 2 ч). Это условия калибровки при испытаниях, а не защитная характеристика конкретного аппарата. Типы B/C/D относятся к IEC 60898-1 и в ПУЭ/ГОСТ-ветви не выбираются.'
   :'IEC 60947-2: конвенциальные токи калибровки Ic = 1,05 × In и Icn = 1,3 × In, конвенциальное время ' + tConv + ' ч (In ≤ 63 А — 1 ч, In > 63 А — 2 ч). Это условия калибровки при испытаниях, а не защитная характеристика конкретного аппарата. Диапазоны мгновенного срабатывания по типам B/C/D относятся к IEC 60898-1 (автоматические выключатели для бытовых и аналогичных установок) и указаны ориентировочно; точные значения уточняются по паспорту изготовителя.','']);
  return rows},
th:'IEC 60947-2 — условный ток неотключения Ic = 1,05 × In, условный ток отключения Icn = 1,3 × In, конвенциальное время 1 ч (In ≤ 63 А) или 2 ч (In > 63 А). Типы B/C/D и их диапазоны мгновенного срабатывания нормируются IEC 60898-1, а не IEC 60947-2.',
t:[[{In:25},3,32.5,.001],[{In:63},3,81.9,.001],[{In:100},4,'2 ч',0]]});

// IEC 60034-1 clause 4.2: duty types S1–S7 (cyclic duration factor and designation); S8–S10 are described.
T.push({id:'motor_duty_cycle_iec_60034_1',s:'mot',w:1,n:'Режим работы двигателя S1–S10: коэффициент продолжительности включения и обозначение',
y:'режим работы двигателя s1 s2 s3 s4 s5 s6 s7 s8 s9 s10 пв продолжительность включения цикл пуск торможение холостой ход момент инерции iec 60034-1 4.2',
f:[['duty','Режим','S3','',[['S1','S1 — продолжительный'],['S2','S2 — кратковременный'],['S3','S3 — повторно-кратковременный'],['S4','S4 — повторно-кратковременный с пуском'],['S5','S5 — повторно-кратковременный с электрическим торможением'],['S6','S6 — непрерывный периодический'],['S7','S7 — непрерывный периодический с электрическим торможением'],['S8','S8 — непрерывный периодический с взаимосвязанными изменениями нагрузки и частоты'],['S9','S9 — с непериодическими изменениями нагрузки и частоты'],['S10','S10 — с дискретными постоянными нагрузками и частотами']]],
 ['tD','Время пуска (разгона) ΔtD',0,'с'],['tP','Время работы с постоянной нагрузкой ΔtP',5,'мин'],['tF','Время электрического торможения ΔtF',0,'с'],['tR','Время паузы (отключено и в покое) ΔtR',15,'мин'],['tV','Время работы вхолостую ΔtV',0,'мин'],
 ['JM','Момент инерции двигателя JM',0.15,'кг·м²'],['Jext','Момент инерции нагрузки Jext, приведённый к валу двигателя',0.7,'кг·м²']],
fn(v){
 const d=String(v.duty),tD=(+v.tD)/60,tP=+v.tP,tF=(+v.tF)/60,tR=+v.tR,tV=+v.tV,JM=+v.JM,Je=+v.Jext;
 if([tD,tP,tF,tR,tV,JM,Je].some(x=>!Number.isFinite(x)||x<0))return[['Проверка исходных данных','Времена и моменты инерции должны быть неотрицательными числами','','bad']];
 const J=` J_M = ${String(JM).replace('.',',')} кг·м² J_ext = ${String(Je).replace('.',',')} кг·м²`,f2=x=>String(Math.round(x*10)/10).replace('.',',');
 const std=String(v.normProfile||'iec')==='pue'?'ГОСТ IEC 60034-1-2024':'IEC 60034-1';
 const rows=[['Режим',d,'']];
 if(d==='S1'){rows.push(['Обозначение','S1 (если режим не указан, подразумевается S1)',''],['Определение','Работа с постоянной нагрузкой достаточной длительности для достижения теплового равновесия',''],['Основание',std+', п. 4.2: режим S1.','']);return rows}
 if(d==='S2'){if(!(tP>0))return[['Проверка исходных данных','Задайте длительность работы под нагрузкой','','bad']];rows.push(['Обозначение','S2 '+f2(tP)+' мин',''],['Определение','Работа с постоянной нагрузкой в течение времени, меньшего необходимого для теплового равновесия, затем пауза, достаточная для остывания обмоток до температуры, отличающейся от охлаждающей среды не более чем на 2 К',''],['Основание',std+', п. 4.2: режим S2.','']);return rows}
 let Tc,cdf,des;
 if(d==='S3'){Tc=tP+tR;cdf=tP/Tc;des='S3 '+f2(cdf*100)+' %'}
 else if(d==='S4'){Tc=tD+tP+tR;cdf=(tD+tP)/Tc;des='S4 '+f2(cdf*100)+' %'+J}
 else if(d==='S5'){Tc=tD+tP+tF+tR;cdf=(tD+tP+tF)/Tc;des='S5 '+f2(cdf*100)+' %'+J}
 else if(d==='S6'){Tc=tP+tV;cdf=tP/Tc;des='S6 '+f2(cdf*100)+' %'}
 else if(d==='S7'){Tc=tD+tP+tF;cdf=1;des='S7'+J}
 else{rows.push(['Определение',d==='S8'?'Последовательность одинаковых циклов, каждый включает работу с постоянной нагрузкой при заданной частоте вращения и далее работу при другой нагрузке и частоте; паузы нет. Обозначение: S8, моменты инерции, затем для каждой ступени нагрузка, частота вращения и коэффициент продолжительности включения':d==='S9'?'Нагрузка и частота вращения изменяются непериодически в допустимом диапазоне; возможны перегрузки, значительно превышающие номинальную нагрузку. Обозначение: S9 и величина перегрузки':'Не более четырёх дискретных значений нагрузки (или эквивалентных нагрузок), каждое достаточной длительности для теплового равновесия. Обозначение: S10, затем ΔP/P и ΔtP/T для каждой ступени и TL','']);rows.push(['Основание',std+', п. 4.2: определения режимов S8–S10.','']);return rows}
 if(!(Tc>0))return[['Проверка исходных данных','Время цикла должно быть больше нуля','','bad']];
 rows.push(['Время цикла TC',Tc,'мин'],['Коэффициент продолжительности включения',cdf*100,'%'],['Обозначение режима',des,'','ok']);
 rows.push(['Основание',(String(v.normProfile||'iec')==='pue'?'ГОСТ IEC 60034-1-2024, п. 4.2: ':'IEC 60034-1, п. 4.2: ')+(d==='S3'?'ПВ = ΔtP/TC':d==='S4'?'ПВ = (ΔtD + ΔtP)/TC':d==='S5'?'ПВ = (ΔtD + ΔtP + ΔtF)/TC':d==='S6'?'ПВ = ΔtP/TC':'в режиме S7 пауз нет, обозначение содержит моменты инерции')+'.','']);
 return rows},
th:'S3: ПВ = ΔtP/TC; S4: ПВ = (ΔtD+ΔtP)/TC; S5: ПВ = (ΔtD+ΔtP+ΔtF)/TC; S6: ПВ = ΔtP/TC; S7 — без паузы.',
t:[[{duty:'S3',tP:5,tR:15},2,25,0.001],[{duty:'S4',tD:60,tP:4,tR:15},2,25,0.001],[{duty:'S5',tD:60,tP:4,tF:60,tR:14},2,30,0.001],[{duty:'S6',tP:4,tV:6},2,40,0.001]]});

function earthElectrodeMinPue(v){
 const N=normativeApi(),r=N&&typeof N.earthElectrodeMinimum==='function'?N.earthElectrodeMinimum({profile:'pue',material:v.mat,profileType:v.prof}):null;
 if(!r||r.status==='unknown-material')return[['Проверка исходных данных','Выберите материал','','bad']];
 if(r.status!=='covered')return[['Нет значения','Для выбранного материала такого профиля в таблице {{pue.earthElectrode.number}} нет','','bad']];
 const rows=[['Материал',r.materialLabel,''],['Профиль',r.profileLabel,''],['Наименьшие размеры (ПУЭ {{pue.earthElectrode.number}})',r.text,'','ok']];
 if(+v.dia>0&&r.dia)rows.push(['Проверка диаметра',+v.dia>=r.dia?'Выполняется':'Не выполняется: диаметр меньше наименьшего','',+v.dia>=r.dia?'ok':'bad']);
 if(+v.area>0&&r.area)rows.push(['Проверка сечения',+v.area>=r.area?'Выполняется':'Не выполняется: сечение меньше наименьшего','',+v.area>=r.area?'ok':'bad']);
 rows.push(['Основание',r.standard,'']);
 return rows;
}
function earthElectrodeMinIec(v){
 const N=normativeApi(),r=N&&typeof N.earthElectrodeMinimum==='function'?N.earthElectrodeMinimum({profile:'iec',material:v.mat,profileType:v.prof}):null;
 if(!r||r.status==='unknown-material')return[['Проверка исходных данных','Выберите материал','','bad']];
 const base=[['Норматив','IEC 60364-5-54:2011, таблица 54.1','']];
 if(r.status!=='covered'){
  return base.concat([
   ['Материал',r.materialLabel,''],
   ['Профиль',r.profileLabel,''],
   ['Статус','Для этого материала и профиля в грунте IEC 60364-5-54:2011 не устанавливает минимальный размер.','','warn'],
   ['Что учесть',r.reason,''],
   ['Что сделать','Выберите горячеоцинкованную сталь или медь, либо переключите норматив на ПУЭ.','','warn'],
   ['Основание','IEC 60364-5-54:2011, 542.2.1 и таблица 54.1. Программа не подставляет размеры ПУЭ под видом IEC.','']
  ]);
 }
 const rows=base.concat([['Материал',r.materialLabel,''],['Профиль',r.profileLabel,''],['Наименьшие размеры (IEC 60364-5-54, табл. 54.1)',r.text,'','ok']]);
 if(r.coat)rows.push(['Покрытие',r.coat,'']);
 if(+v.dia>0&&r.dia)rows.push(['Проверка диаметра',+v.dia>=r.dia?'Выполняется':'Не выполняется: диаметр меньше наименьшего','',+v.dia>=r.dia?'ok':'bad']);
 if(+v.area>0&&r.area)rows.push(['Проверка сечения',+v.area>=r.area?'Выполняется':'Не выполняется: сечение меньше наименьшего','',+v.area>=r.area?'ok':'bad']);
 if(r.strand)rows.push(['Диаметр проволоки каната',String(r.strand).replace('.',',')+' мм','']);
 if(r.lps)rows.push(['Молниезащита',r.lps,'','warn']);
 rows.push(['Заземляющий проводник',r.conductorMinimum,'']);
 rows.push(['Основание',r.basis,'']);
 return rows;
}
T.push({id:'earth_electrode_min_pue',s:'prot',w:1,n:'Заземлители и заземляющие проводники в земле: наименьшие размеры',
y:'заземлитель размеры сталь оцинкованная медь круглый прямоугольный угловой трубный канат наименьшее сечение диаметр толщина пуэ {{pue.earthElectrode.number}} iec 60364-5-54 54.1 заземляющий проводник в земле',
 f:[['mat','Материал','steel-galv','',[['steel-black','сталь чёрная'],['steel-galv','сталь оцинкованная'],['copper','медь']]],
 ['prof','Профиль','round-h','',[['round-v','круглый, вертикальный (сталь)'],['round-h','круглый, горизонтальный (сталь)'],['round','круглый (медь)'],['rect','прямоугольный'],['angle','угловой (чёрная сталь)'],['tube','трубный'],['rope','канат многопроволочный (медь)']]],
 ['dia','Принятый диаметр (если круглый/трубный)',0,'мм'],['area','Принятая площадь сечения (если прямоугольный/канат)',0,'мм²']],
fn(v){return v.normProfile==='iec'?earthElectrodeMinIec(v):earthElectrodeMinPue(v)},
th:'Для ПУЭ — таблица {{pue.earthElectrode.number}}; для IEC 60364-5-54:2011 — таблица 54.1. Заданы наименьшие диаметр, сечение и толщина по материалу и профилю; непокрытые сочетания показываются явным отказом.',
t:[[{mat:'steel-black',prof:'round-v',dia:16},2,'диаметр 16 мм',0],[{mat:'copper',prof:'rope'},2,'сечение 35 мм², диаметр проволоки 1,8 мм',0]]});

// IEC 60364-5-54 / ПУЭ {{pue.peKOut.number}}–{{pue.peKIn.number}} — protective conductor sizing by the adiabatic equation.
function peAdiabaticSection(Ik,t,mat,place,ins,profile){
  Ik=Number(Ik);t=Number(t);if(!(Ik>0&&t>0))return null;
  const N=normativeApi(),r=N&&typeof N.protectiveConductorK==='function'?N.protectiveConductorK({profile:profile||'iec',material:mat,place,insulation:ins}):null;
  if(!r)return null;
  return {value:Ik*Math.sqrt(t)/r.value,k:r.value,source:r.source};
}
function metricStep(a){return [1.5,2.5,4,6,10,16,25,35,50,70,95,120,150,185,240,300,400,500,630].find(x=>x>=a-1e-9)||'более 630';}
T.push({id:'nec_egc_250_122',s:'prot',w:1,n:'Защитный проводник (PE): минимальное сечение',
 y:'сечение защитного проводника pe заземление оборудования iec 60364-5-54 таблица 54.2 пуэ {{pue.earthSection.number}} {{pue.peKOut.number}} {{pue.peKIn.number}} {{pue.peMechanical.number}} гост 50571.5.54 адиабатическое уравнение s=ik√t/k медь алюминий',
 f:[['Sph','Сечение фазного проводника S',0,'мм²'],['Ik','Ток короткого замыкания',0,'А'],['t','Время отключения',0,'с'],['mat','Материал защитного проводника','cu','',[['cu','медь'],['al','алюминий']]],['place','Расположение защитного проводника','out','',[['out','Вне кабеля (изолированный, не касающийся оболочки)'],['in','Внутри кабеля или в связке с кабелями']]],['mech','Механическая защита PE вне кабеля','yes','',[['yes','Есть (труба, короб, лоток)'],['no','Нет']]],['ins','Изоляция защитного проводника','PVC','',[['PVC','ПВХ'],['XLPE/EPR','XLPE/EPR'],['каучук','Каучук / бутиловая резина'],['минеральная ПВХ','Минеральная изоляция, ПВХ']]]],
 show:{mech:{field:'place',equals:'out'}},
 fn(v){
  const profile=String(v.normProfile||'iec');
  if(profile!=='iec'&&profile!=='pue')return[['Норматив не реализован','Для профиля '+profile+' в этом расчёте нет таблиц. Доступны IEC 60364-5-54 и ПУЭ/ГОСТ Р 50571.5.54-2024.','','bad']];
  const Sph=+v.Sph,Ik=+v.Ik,t=+v.t;
  const hasTable=Sph>0,hasAdiabatic=Ik>0&&t>0;
  if(!hasTable&&!hasAdiabatic)return[['Проверка исходных данных','Укажите сечение фазного проводника и/или ток КЗ и время отключения','','bad']];
  const pue=profile==='pue';
  const rows=[];
  let tableMin=null;
  if(hasTable){
   const N=normativeApi(),minSec=N&&typeof N.protectiveConductorMinSection==='function'?N.protectiveConductorMinSection({profile,phaseSection:Sph}):null;
   tableMin=minSec&&Number.isFinite(Number(minSec.value))?minSec.value:null;
   if(tableMin!=null)rows.push([pue?'Минимальное сечение PE по табл. {{pue.earthSection.number}} ПУЭ':'Минимальное сечение PE по таблице 54.2',tableMin,'мм²','ok']);
   if(pue)rows.push(['Основание таблицы {{pue.earthSection.number}}','ПУЭ {{pue.peSectionClause.number}}, табл. {{pue.earthSection.number}}: S ≤ 16 — PE = S; 16 < S ≤ 35 — 16 мм²; S > 35 — PE = S/2. Значения совпадают с ГОСТ Р 50571.5.54-2024, табл. 54.2 для PE из того же материала.','','']);
  }
  let adiabatic=null;
  if(hasAdiabatic){
   const r=peAdiabaticSection(Ik,t,v.mat,v.place,v.ins,profile);
   if(!r){
    const why=pue&&v.ins==='минеральная ПВХ'?'В таблицах ПУЭ {{pue.peKOut.number}}/{{pue.peKIn.number}} нет коэффициента k для минеральной изоляции; для ПУЭ используйте ПВХ, XLPE/EPR или бутиловую резину.':'Сочетание материала, изоляции и расположения не имеет коэффициента k в таблице.';
    return rows.concat([['Невозможно рассчитать',why,'','bad']]);
   }
   adiabatic=r;
   rows.push(['Ток КЗ Ik',Ik,'А'],['Время отключения t',t,'с'],[pue?'Коэффициент k по ПУЭ (табл. '+(v.place==='out'?'{{pue.peKOut.number}}':'{{pue.peKIn.number}}')+')':'Коэффициент k',r.k,''],[pue?'Расчётное сечение PE по адиабатическому уравнению S = Ik·√t / k':'Расчётное сечение PE по адиабатическому уравнению S = Ik·√t / k',r.value,'мм²']);
   if(pue)rows.push(['Источник коэффициента k',r.source,'','']);
  }
  let mechMin=null;
  if(v.place==='out'){
   if(pue){
    const N=normativeApi(),mm=N&&typeof N.protectiveConductorMechanicalMinimum==='function'?N.protectiveConductorMechanicalMinimum({profile:'pue',material:v.mat,place:v.place,mechanicalProtection:v.mech}):null;
    if(mm){mechMin=mm.value;rows.push(['Минимальное сечение отдельно проложенного PE по ПУЭ {{pue.peMechanical.number}}',mechMin,'мм²','ok']);rows.push(['Основание ПУЭ {{pue.peMechanical.number}}',mm.reason,'','']);}
   }else{
    mechMin=v.mat==='al'?16:(v.mech==='no'?4:2.5);
    rows.push(['Минимальное сечение отдельно проложенного PE по IEC 60364-5-54, 543.1.3',mechMin,'мм²','ok']);
    rows.push(['Основание IEC 543.1.3','PE вне кабеля/общей оболочки: не менее 2,5 мм² Cu (4 мм² Cu без механической защиты) или 16 мм² Al.','']);
   }
  }
  const needed=Math.max(tableMin||0,adiabatic?adiabatic.value:0,mechMin||0);
  rows.push(['Требуемое сечение PE (не менее)',needed,'мм²'],['Ближайшее стандартное сечение не меньше',metricStep(needed),'мм²','ok']);
  const gostPe=standardRules('pue','pe-gost')||{};
  rows.push(['Источник',pue
   ?String(gostPe.source||'ГОСТ Р 50571.5.54-2024, 543.1 и табл. 54.2')
   :'IEC 60364-5-54: таблица 54.2 (минимальное сечение защитного проводника по сечению фазного проводника), адиабатическое уравнение S = Ik·√t / k и 543.1.3 (минимальное сечение PE вне кабеля).','','ok']);
  return rows},
th:'IEC 60364-5-54: минимальное сечение PE по таблице 54.2 (S ≤ 16 — PE = S; 16 < S ≤ 35 — 16 мм²; S > 35 — PE = S/2) и адиабатическая проверка S = Ik·√t / k. ПУЭ {{pue.peSectionClause.number}}/{{pue.earthSection.number}}, коэффициенты k по ПУЭ {{pue.peKOut.number}}/{{pue.peKIn.number}} и минимальное сечение отдельно проложенного PE по ПУЭ {{pue.peMechanical.number}}; значения согласованы с ГОСТ Р 50571.5.54-2024 для того же материала.',
t:[[{Ik:1000,t:0.2,mat:'cu',place:'out',ins:'PVC'},3,1000*Math.sqrt(0.2)/143,.001],[{Sph:10},0,10,.001],[{Sph:50},0,25,.001]]});

// Temperature-rise limits of windings indirectly cooled by air — IEC 60034-1 Tables 8, 10, 11.
T.push({id:'motor_temp_rise_iec_60034_1',s:'mot',w:1,n:'Допустимое превышение температуры обмоток: класс нагревостойкости, охлаждающая среда, высота',
y:'превышение температуры обмотки класс изоляции b f h n 130 155 180 200 метод сопротивления термометр датчик etd высота над уровнем моря температура охлаждающей среды iec 60034-1 таблица 8 10 11 нагрев двигателя',
f:[['cls','Класс нагревостойкости','155','',[['130','130 (B)'],['155','155 (F)'],['180','180 (H)'],['200','200 (N)']]],
 ['item','Часть машины (Table 8)','1b','',[['1a','1a — обмотки перем. тока, ≥ 5 000 кВт'],['1b','1b — обмотки перем. тока, > 200 кВт и < 5 000 кВт'],['1c','1c — обмотки перем. тока, ≤ 200 кВт'],['1d','1d — обмотки перем. тока, < 600 Вт'],['1e','1e — самовентиляция без вентилятора (IC 40) или герметизация'],['2','2 — обмотки якоря с коллектором'],['3','3 — обмотки возбуждения (кроме п. 4)'],['4a','4a — возбуждение неявнополюсного синхронного ротора'],['4b','4b — неподвижные обмотки возбуждения пост. тока, > 1 слоя'],['4c','4c — низкоомные обмотки возбуждения и компенсационные'],['4d','4d — однослойные с открытыми металлическими поверхностями']]],
 ['method','Метод измерения','R','',[['R','сопротивление (R)'],['Th','термометр (Th)'],['ETD','встроенный датчик (ETD)']]],
 ['tc','Максимальная температура охлаждающего воздуха/газа на входе',40,'°C'],
 ['alt','Высота над уровнем моря','1000','',[['1000','до 1000 м'],['2000','до 2000 м'],['3000','до 3000 м'],['4000','до 4000 м']]]],
fn(v){
 const pue=String(v.normProfile||'iec')==='pue';
 const R=standardRules(pue?'pue':'iec','motor-temp-rise')||(motorDataOf()&&motorDataOf().iec60034_1);
 if(!R)return[['Данные недоступны','Таблицы не загружены','','bad']];
 const cls=String(v.cls),it=R.items[v.item],tc=+v.tc,alt=String(v.alt);
 if(!it||!R.classes.includes(cls)||!Number.isFinite(tc))return[['Проверка исходных данных','Проверьте класс, часть машины и температуру','','bad']];
 const mi={Th:0,R:1,ETD:2}[v.method],ref=it[1][cls][mi];
 if(ref==null)return[['Нет значения','Для этой части машины и метода «'+v.method+'» в '+(pue?'таблице 8 ГОСТ IEC 60034-1-2024':'Table 8')+' предела нет','','bad']];
 const thCl=+cls,T40=(R.table11[alt]||R.table11['1000'])[cls],rows=[[pue?'Предел превышения температуры по таблице 8 ГОСТ IEC 60034-1-2024 (40 °C, до 1000 м)':'Предел превышения температуры по Table 8 (40 °C, до 1000 м)',ref,'К']];
 let d=ref,rule='';
 if(tc<0||tc>60)return rows.concat([['Температура охлаждающей среды','Вне диапазона 0…60 °C — по соглашению ('+(pue?'таблица 10':'Table 10')+', п. 1d)','','bad']]);
 if(tc<=T40){ if(thCl-T40-ref<=5){d=ref+(T40-tc);rule='п. 1a: предел увеличен на разность между '+T40+' °C и температурой среды'}else{d=ref*(thCl-tc)/(thCl-T40);rule='п. 1b: Δθ = Δθref·(θ_класса − θc)/(θ_класса − '+T40+')'} }
 else if(tc<=40||T40===40){d=ref-(tc-40);rule='п. 1c: предел уменьшен на превышение температуры среды над 40 °C'}
 else {d=ref;rule='';rows.push(['Температура среды между значением '+(pue?'таблицы 11':'Table 11')+' и 40 °C','Таблица не определяет поправку — по соглашению с изготовителем','','warn'])}
 if(tc>T40&&tc<=40&&T40<40)rows.push(['Температура среды между значением '+(pue?'таблицы 11':'Table 11')+' и 40 °C','Таблица не определяет поправку — по соглашению с изготовителем','','warn']);
 rows.push(['Скорректированный предел превышения температуры',d,'К',d>0?'ok':'bad'],['Правило',rule||'без поправки','']);
 rows.push(['Допустимая температура обмотки (среда + предел)',tc+d,'°C']);
 rows.push([pue?'Принимаемая максимальная температура окружающего воздуха на выбранной высоте (таблица 11)':'Принимаемая максимальная температура окружающего воздуха на выбранной высоте (Table 11)',T40,'°C']);
 if(alt!=='1000')rows.push(['Высота','Выше 1000 м поправка к пределу не вводится ('+(pue?'таблица 10':'Table 10')+', п. 3a): уменьшенное охлаждение компенсируется снижением допустимой температуры среды по '+(pue?'таблице 11':'Table 11'),'','']);
 rows.push(['Основание',pue?'ГОСТ IEC 60034-1-2024: таблица 8 (пределы), таблица 10 (поправки 1a–1c, 3a), таблица 11 (температура среды по высоте). Таблица относится к обмоткам с косвенным воздушным охлаждением.':'IEC 60034-1: Table 8 (пределы), Table 10 (поправки 1a–1c, 3a), Table 11 (температура среды по высоте). Таблица относится к обмоткам с косвенным воздушным охлаждением.','']);
 return rows},
th:'Δθ_ref по Table 8 для класса, части машины и метода. При температуре среды θc ≤ 40 °C: если (θ_класса − 40 − Δθ_ref) ≤ 5 К, предел увеличивается на (40 − θc), иначе Δθ = Δθ_ref·(θ_класса − θc)/(θ_класса − 40). При 40 < θc ≤ 60 °C предел уменьшается на (θc − 40).',
t:[[{cls:'155',item:'1b',method:'R',tc:40,alt:'1000'},1,105,0.001],[{cls:'155',item:'1b',method:'R',tc:30,alt:'1000'},1,114.1,0.1],[{cls:'130',item:'1d',method:'R',tc:30,alt:'1000'},1,95,0.001],[{cls:'155',item:'1b',method:'R',tc:50,alt:'1000'},1,95,0.001]]});

// Making and breaking conditions for contactors and semiconductor controllers — IEC 60947-4-1 Table 7/8, IEC 60947-4-3 Table 10.
T.push({id:'contactor_test_iec_60947_4',s:'mot',w:1,n:'Контактор и полупроводниковый пускатель: испытательные токи включения/отключения по категории применения',
y:'контактор категория применения ac-3 ac-4 ac-1 ac-2 ac-51 ac-55a включающая отключающая способность ic ie cos испытание время паузы iec 60947-4-1 60947-4-3',
f:[['cat','Категория применения','AC-3','',[['AC-1','AC-1 — неиндуктивная нагрузка'],['AC-2','AC-2 — двигатели с фазным ротором'],['AC-3','AC-3 — короткозамкнутые двигатели'],['AC-4','AC-4 — короткозамкнутые, торможение противотоком'],['AC-51','AC-51 — полупроводниковый, неиндуктивная нагрузка'],['AC-55a','AC-55a — полупроводниковый, газоразрядные лампы'],['AC-55b','AC-55b — полупроводниковый, лампы накаливания'],['AC-56a','AC-56a — полупроводниковый, трансформаторы']]],
 ['Ie','Номинальный рабочий ток Ie',63,'А'],['Ue','Номинальное рабочее напряжение Ue',400,'В']],
fn(v){
 const profile=String(v.normProfile||'iec');
 if(profile!=='iec'&&profile!=='pue')return[['Норматив не реализован','Для профиля '+profile+' в этом расчёте нет таблиц. Доступны IEC 60947-4-1/4-3 и ГОСТ IEC 60947-4-1-2021.','','bad']];
 const pue=profile==='pue';
 const R=standardRules(pue?'pue':'iec','contactor-test')||(motorDataOf()&&motorDataOf().iec60947_4_1);
 if(!R||!R.makeBreak)return[['Данные недоступны','Таблицы не загружены','','bad']];
 const c=R.makeBreak[v.cat],Ie=+v.Ie,Ue=+v.Ue;
 if(!c||!(Ie>0)||!(Ue>0))return[['Проверка исходных данных','Выберите категорию; Ie и Ue должны быть больше нуля','','bad']];
 const Ic=c.break*Ie,Im=c.make*Ie,cos=Ie<=100?c.cos[0]:c.cos[1],off=(R.offTime.find(x=>Ic<=x[0])||[,240])[1];
 const rows=[['Отключаемый ток Ic = '+c.break+'·Ie',Ic,'А'],['Включаемый ток I = '+c.make+'·Ie',Im,'А'],['Напряжение восстановления Ur = 1,05·Ue',R.makeBreak[v.cat].ur*Ue,'В'],['cosφ испытательной цепи',cos,''],['Число циклов',50,''],['Пауза между циклами при Ic (Table 8 / Table 10)',off,'с']];
 if(v.cat==='AC-3'||v.cat==='AC-4')rows.push(['Примечание cosφ','cosφ = 0,45 при Ie ≤ 100 А и 0,35 при Ie > 100 А','']);
 if(c.note)rows.push(['Примечание',c.note,'']);
 const srcStd=pue?(c.standard==='60947-4-1'?'ГОСТ IEC 60947-4-1-2021':'IEC 60947-4-3:2014 (ГОСТ-аналог не указан в справочных данных; вспомогательный источник)'):('IEC '+c.standard);
 rows.push(['Основание',srcStd+': условия включения и отключения по категории применения; пауза — по таблице зависимости от отключаемого тока.','']);
 return rows},
th:'Ic/Ie: AC-1 — 1,5; AC-2 — 4,0; AC-3 — 8,0 (включение 10); AC-4 — 10,0 (включение 12); полупроводниковые: AC-51 — 1,5; AC-55a — 3,0; AC-55b — 1,5; AC-56a — 30.',
t:[[{cat:'AC-3',Ie:63,Ue:400},0,504,0.001],[{cat:'AC-3',Ie:63,Ue:400},1,630,0.001],[{cat:'AC-4',Ie:125,Ue:400},3,0.35,0.001],[{cat:'AC-3',Ie:63,Ue:400},5,60,0.001]]});

// Overload relays and utilization categories per IEC 60947-4-1 (Tables 1, 2, 3).
T.push({id:'overload_relay_iec_60947_4_1',s:'mot',w:1,n:'Реле перегрузки двигателя: класс отключения и проверка пуска',
y:'тепловое реле перегрузки класс отключения 10a 10 20 30 пуск двигателя время срабатывания 7,2 iec 60947-4-1 уставка 1,05 1,2 1,5 категория применения ac-3',
f:[['Ir','Уставка реле Ir',25,'А'],['cls','Класс отключения','10','',[['5','5'],['10A','10A'],['10','10'],['20','20'],['30','30'],['40','40 (допуск E)'],['2','2 (допуск E)'],['3','3 (допуск E)']]],['bandE','Узкий допуск (обозначение E)','false','',[['false','нет'],['true','да']]],
 ['m','Кратность пускового тока Iп/Ir',6,''],['ts','Время пуска',8,'с'],['cat','Категория применения контактора','AC-3','',[['AC-1','AC-1'],['AC-2','AC-2'],['AC-3','AC-3'],['AC-4','AC-4'],['AC-5a','AC-5a'],['AC-5b','AC-5b'],['AC-6a','AC-6a'],['AC-6b','AC-6b'],['AC-7a','AC-7a'],['AC-7b','AC-7b'],['AC-8a','AC-8a'],['AC-8b','AC-8b']]]],
fn(v){
 const profile=String(v.normProfile||'iec');
 if(profile!=='iec'&&profile!=='pue')return[['Норматив не реализован','Для профиля '+profile+' в этом расчёте нет таблиц. Доступны IEC 60947-4-1 и ГОСТ IEC 60947-4-1-2021.','','bad']];
 const pue=profile==='pue';
 const R=standardRules(pue?'pue':'iec','contactor-test')||(motorDataOf()&&motorDataOf().iec60947_4_1);
 if(!R)return[['Данные недоступны','Таблицы не загружены','','bad']];
 const Ir=+v.Ir,m=+v.m,ts=+v.ts,cls=String(v.cls),E=v.bandE===true||v.bandE==='true';
 if(!(Ir>0)||!(m>0)||!(ts>=0))return[['Проверка исходных данных','Уставка и кратность должны быть положительными, время пуска неотрицательным','','bad']];
 const c=R.classes[cls];if(!c)return[['Класс не определён','Выберите класс отключения из списка','','bad']];
 const band=E?c.bandE:c.normal;
 if(!band)return[['Нет значения','Для класса '+cls+(E?' нет узкого допуска E':' нет обычного допуска (класс определён только в допуске E)')+' в '+(pue?'таблице 2 ГОСТ IEC 60947-4-1-2021':'Table 2'),'','bad']];
 const M=R.multiples,t15=R.trip15min[cls];
 const rows=[['Ток без отключения в течение 2 ч (A = 1,05·Ir)',M.A*Ir,'А'],['Ток, при котором отключение за < 2 ч (B = 1,2·Ir)',M.B*Ir,'А'],['Ток 1,5·Ir: отключение не позднее',t15,'мин'],['Ток 7,2·Ir (D)',M.D*Ir,'А'],
  ['Время отключения при 7,2·Ir (Table 2): от',band[0]??0,'с'],['Время отключения при 7,2·Ir (Table 2): до',band[1],'с']];
 // I²t scaling from the 7.2·Ir point: conservative check uses the lower bound of Tp (shortest trip time).
 if(m>1){const k=(M.D/m)**2,tmin=(band[0]??0)*k,tmax=band[1]*k;
  rows.push(['Оценка времени отключения при Iп = '+m+'·Ir (масштаб I²t от точки 7,2·Ir): от',tmin,'с'],['… до',tmax,'с']);
  const ok=ts<tmin||tmin===0&&ts<tmax*0.5;
  rows.push(['Проверка пуска (время пуска < минимального времени отключения)',ts<tmin?'Выполняется':band[0]==null||band[0]===0?'Нет нижней границы в таблице — проверьте по кривой производителя':'Реле может отключиться на пуске: выберите больший класс или меньшую уставку пуска','',ts<tmin?'ok':'warn']);void ok}
 else rows.push(['Проверка пуска','Кратность пускового тока должна быть больше 1','','warn']);
 rows.push(['Категория применения '+v.cat,(R.utilization.find(x=>x[0]===v.cat)||[,''])[1],'']);
 rows.push(['Ограничения','Оценка по I²t — приближённая; точные времена берут из кривых производителя. Пределы A, B, C, D и классы — по '+(pue?'ГОСТ IEC 60947-4-1-2021, таблицам 2 и 3':'IEC 60947-4-1, Tables 2 и 3')+' (тепловые реле без температурной компенсации и электронные — при 20 °C).','','warn']);
 return rows},
th:'Table 3: A = 1,05·Ir (без отключения 2 ч), B = 1,2·Ir (отключение < 2 ч), C = 1,5·Ir (отключение < 2/4/8/12/16 мин для классов 2–10A/10/20/30/40), D = 7,2·Ir (время Tp по Table 2).',
t:[[{Ir:25,cls:'10',bandE:'false',m:6,ts:8},0,26.25,0.001],[{Ir:25,cls:'10',bandE:'false',m:6,ts:8},4,4,0.001],[{Ir:25,cls:'20',bandE:'false',m:6,ts:8},5,20,0.001]]});

// IEC 60034-2-2:2010 — separate losses and efficiency of large machines (clauses 6.1, 6.2, 7.2.4–7.2.5, 7.3.4.2–7.3.4.3).
T.push({id:'motor_losses_iec_60034_2_2',estimate:true,estimateFields:['P2','Ps','Pr','Pfw','PFe','PLL','Q','dth','cp','rho','A','dths','hmode','vair','J','nN','dndt'],adv:["Q","dth","cp","rho","A","dths","hmode","vair","J","nN","dndt"],s:'mot',w:1,n:'Потери и КПД крупной машины: сумма потерь, выбег, калориметрия',
y:'кпд потери крупная машина двигатель генератор выбег калориметрический метод суммирование потерь iec 60034-2-2 пк постоянные потери трение вентиляция сталь',
f:[['P2','Полезная мощность на валу (двигатель)',5000,'кВт'],['Ps','Потери в обмотке статора I²R, Ps',45,'кВт'],['Pr','Потери в обмотке ротора I²R, Pr',22,'кВт'],['Pfw','Потери на трение и вентиляцию, Pfw',18,'кВт'],['PFe','Потери в стали, PFe',30,'кВт'],['PLL','Добавочные потери под нагрузкой, PLL',12,'кВт'],
 ['Q','Расход охлаждающей воды (калориметрия)',0.004,'м³/с'],['dth','Нагрев охлаждающей среды Δθ',7.6,'К'],['cp','Удельная теплоёмкость воды cp',4.19,'кДж/(кг·К)'],['rho','Плотность воды ρ',995,'кг/м³'],
 ['A','Площадь поверхности отсчёта A',25,'м²'],['dths','Перегрев поверхности отсчёта над воздухом Δθ',5,'К'],['hmode','Теплоотдача поверхности отсчёта','natural','',[['natural','естественная конвекция (15 Вт/(м²·К))'],['ext','принудительная, внешние поверхности: 11 + 3v'],['int','принудительная, внутри корпуса: 5 + 3v']]],['vair','Скорость воздуха v (для принудительной)',2,'м/с'],
 ['J','Момент инерции вращающихся частей J (выбег)',1200,'кг·м²'],['nN','Номинальная частота вращения nN',1500,'об/мин'],['dndt','Замедление |dn/dt| при nN',0.9,'об/мин/с']],
fn(v){
 if(v.calcMode==='estimate')return estimateMotorLosses(v);
 const profile=String(v.normProfile||'iec');
 if(profile!=='iec'&&profile!=='pue')return[['Норматив не реализован','Для профиля '+profile+' в этом расчёте нет таблиц.','','bad']];
 const pue=profile==='pue';
 const P2=+v.P2,Ps=+v.Ps,Pr=+v.Pr,Pfw=+v.Pfw,PFe=+v.PFe,PLL=+v.PLL;
 const nums=[P2,Ps,Pr,Pfw,PFe,PLL,+v.Q,+v.dth,+v.cp,+v.rho,+v.A,+v.dths,+v.vair,+v.J,+v.nN,+v.dndt];
 if(!(P2>0)||nums.some(x=>!Number.isFinite(x)||x<0))return[['Проверка исходных данных','Мощность на валу должна быть больше нуля; остальные величины — неотрицательные числа','','bad']];
 const Pk=Pfw+PFe,PT=Pk+Ps+Pr+PLL,eta=P2/(P2+PT)*100;
 const rows=[['Постоянные потери Pk = Pfw + PFe',Pk,'кВт'],['Суммарные потери PT = Pk + Ps + Pr + PLL (асинхронная машина, п. 6.2)',PT,'кВт'],['КПД η = P2/(P2 + PT) (п. 6.1)',eta,'%',eta>0&&eta<100?'ok':'warn'],['Потребляемая мощность P1',P2+PT,'кВт']];
 const Pirs1=+v.cp*(+v.Q)*(+v.rho)*(+v.dth);
 if(Pirs1>0){const ht=(standardRules(v.normProfile==='pue'?'pue':'iec','machine-losses')||{}).heatTransfer||{},h=v.hmode==='ext'?Number(ht.forcedExternalBase)+Number(ht.forcedSlope)*(+v.vair):v.hmode==='int'?Number(ht.forcedInternalBase)+Number(ht.forcedSlope)*(+v.vair):Number(ht.natural),Pirs2=h*(+v.A)*(+v.dths)/1000,Pirs=Pirs1+Pirs2;
  rows.push(['Калориметрия: потери в охладителе Pirs,1 = cp·Q·ρ·Δθ (п. 7.3.4.2)',Pirs1,'кВт'],['Коэффициент теплоотдачи h (п. 7.3.4.3)',h,'Вт/(м²·К)'],['Потери через поверхность отсчёта Pirs,2 = h·A·Δθ',Pirs2,'кВт'],['Потери внутри поверхности отсчёта Pirs = Pirs,1 + Pirs,2',Pirs,'кВт']);
  const share=Pirs2/Pirs*100;rows.push(['Доля Pirs,2 в Pirs',share,'%',share<=2.5?'ok':'warn']);
  if(share>2.5)rows.push(['Проверка п. 7.3.4.3','Стандарт допускает учитывать только потери поверхности машины, если Pirs,2 < 2,5 % от Pirs при полной нагрузке (5 % при раздельных потерях): уменьшите утечки через изоляцию поверхности или измеряйте Pirs,2 иначе','','warn'])}
 if(+v.J>0&&+v.nN>0&&+v.dndt>0){const C=4*Math.PI*Math.PI/3600*(+v.J),Pt=C*(+v.nN)*(+v.dndt)/1000;
  rows.push(['Выбег: константа C = (2π/60)²·J (п. 7.2.4.1)',C,'кг·м²·с⁻²'],['Выбег: потери Pt = C·nN·|dn/dt| (п. 7.2.5.1)',Pt,'кВт'])}
 rows.push(['Источник',pue?'ГОСТ IEC 60034-2-2 (редакция IEC 60034-2-2:2010): п. 6.1 (КПД), 6.2 (суммирование потерь), 7.2.4–7.2.5 (выбег), 7.3.4.2–7.3.4.3 (калориметрия). Метод применяется к крупным машинам, когда полная нагрузка недостижима; неопределённость выше, чем по IEC 60034-2-1.':'IEC 60034-2-2:2010: п. 6.1 (КПД), 6.2 (суммирование потерь), 7.2.4–7.2.5 (выбег), 7.3.4.2–7.3.4.3 (калориметрия). Метод применяется к крупным машинам, когда полная нагрузка недостижима; неопределённость выше, чем по IEC 60034-2-1','']);
 return rows},
th:'η = P2/(P2+PT); PT = Pk+Ps+Pr+PLL, Pk = Pfw+PFe. Калориметрия: Pirs,1 = cp·Q·ρ·Δθ; Pirs,2 = h·A·Δθ, h = 11+3v / 5+3v / ≈15 Вт/(м²·К). Выбег: C = (2π/60)²·J ≈ 10,97·10⁻³·J, Pt = C·nN·|dn/dt|.',
t:[[{},2,97.52,0.01],[{},1,127,0.01],[{},10,17.77,0.05]]});

// Inductance measurement by the half-amplitude method or with a shunt (generator + oscilloscope).
T.push({id:'indmeas',s:'el',w:1,n:'Измерение индуктивности: половинная амплитуда и шунт',
y:'индуктивность измерение дроссель катушка генератор осциллограф половина амплитуды частота деккер ортон шунт ток напряжение мкгн неизвестный индуктор',
show:{R:{field:'method',equals:'half'},Rs:{field:'method',equals:'half'},k:{field:'method',equals:'half'},R1:{field:'method',equals:'shunt'},VR1:{field:'method',equals:'shunt'},VL1:{field:'method',equals:'shunt'},RL:{field:'method',equals:'shunt'}},
f:[['method','Метод измерения','half','',[['half','Половинная амплитуда (генератор + осциллограф)'],['shunt','Шунт: ток и напряжение на катушке']]],['f','Частота',46.44,'кГц'],['R','Сопротивление катушки постоянному току (мультиметр)',0,'Ом'],['Rs','Выходное сопротивление генератора',50,'Ом'],['k','Отношение амплитуд Vосц/Vген (по методу 0,5)',0.5,''],['R1','Сопротивление шунта',100,'Ом'],['VR1','Напряжение на шунте',1,'В'],['VL1','Напряжение на катушке',1,'В'],['RL','Сопротивление катушки постоянному току (для шунта)',0,'Ом']],
fn(v){
 const method=String(v.method||'half'),f=+v.f*1000;
 if(method==='shunt'){
  const R1=+v.R1,VR1=+v.VR1,VL1=+v.VL1,RL=+v.RL;
  if(!(f>0)||!(R1>0)||!(VR1>0)||!(VL1>=0)||!(RL>=0))return[['Ошибка ввода','Частота, R1 и напряжение на шунте должны быть больше нуля; напряжение на катушке и R_L — неотрицательные','','bad']];
  const I=VR1/R1,Z=VL1/I,w=2*Math.PI*f;
  let Luh=Z/w*1e6,XL=Z;
  if(RL>0){if(!(Z>RL))return[['Ошибка ввода','Сопротивление R_L не меньше полного сопротивления |Z|: проверьте напряжения, шунт и частоту','','bad']];XL=Math.sqrt(Z*Z-RL*RL);Luh=XL/w*1e6}
  const rows=[['Индуктивность',Luh,'мкГн',Luh>=10&&Luh<=500?'ok':'warn'],['Ток через катушку',I,'А'],['Полное сопротивление катушки |Z|',Z,'Ом'],['Активное сопротивление катушки R_L',RL,'Ом'],['Реактивное сопротивление X_L',XL,'Ом'],['Константа L·f',Luh*f/1e3,'мкГн·кГц'],['Формула','I = V_R1/R1; |Z| = V_L1/I = R1·V_L1/V_R1; L = |Z|/(2πf) или L = √(|Z|² − R_L²)/(2πf)','']];
  if(Luh<10||Luh>500)rows.push(['Диапазон метода','Метод шунта хорошо работает для индуктивностей примерно от 10 до нескольких сотен мкГн; за пределами растёт влияние паразитной ёмкости, активного сопротивления и погрешности вольтметра','','warn']);
  if(f>100e3)rows.push(['Частота','Выше 100 кГц сказываются межвитковая ёмкость и входная ёмкость осциллографа — результат может быть занижен или завышен','','warn']);
  return rows;
 }
 const R=+v.R,Rs=+v.Rs,k=+v.k;
 if(!(f>0)||!(Rs>0)||!(R>=0)||!(k>0&&k<1))return[['Ошибка ввода','Частота и Rs должны быть больше нуля, R ≥ 0, отношение амплитуд в интервале (0; 1)','','bad']];
 const d=k*k*(R+Rs)*(R+Rs)-R*R;
 if(!(d>0))return[['Ошибка ввода','Сопротивление катушки слишком велико относительно Rs: при заданном отношении амплитуд решения нет (нужно R < Rs·k/(1−k)). Измеряйте другим методом (мост/LCR-метр).','','bad']];
 const w=2*Math.PI*f,L=Math.sqrt(d)/(w*Math.sqrt(1-k*k)),Luh=L*1e6;
 const rows=[['Индуктивность',Luh,'мкГн',Luh>=10&&Luh<=500?'ok':'warn'],['Угловая частота ω',w,'рад/с'],['Константа L·f',Luh*f/1e3,'мкГн·кГц'],['Формула','L = √(k²(R+Rs)² − R²) / (ω·√(1−k²)); при k = 0,5 и R = 0: L = Rs/(√3·ω) = 4,594/f','']];
 
 if(Luh<10||Luh>500)rows.push(['Диапазон метода','Метод хорошо работает для индуктивностей примерно от 10 до нескольких сотен мкГн; за пределами растёт погрешность (паразитная ёмкость, потери в сердечнике)','','warn']);
 if(f>100e3)rows.push(['Частота','Выше 100 кГц сказываются межвитковая ёмкость и входная ёмкость осциллографа — результат занижен/завышен','','warn']);
 if(R>0.3*Rs)rows.push(['Сопротивление катушки','R велико относительно Rs: ошибка измерения R сильно влияет на L','','warn']);
 return rows},
th:'Метод половинной амплитуды: генератор с выходным сопротивлением Rs нагружен катушкой (L + R). Отношение амплитуд на осциллографе |jωL+R|/|jωL+R+Rs| = k. Для k = 0,5 получается L = √(Rs²+2·R·Rs−3R²)/(√3·ω); при R = 0 и Rs = 50 Ом: L = Rs/(√3·ω) = 4,594/f. Метод шунта: I = V_R1/R1; |Z| = V_L1/I = R1·V_L1/V_R1; при малом R_L индуктивность L = |Z|/(2πf), уточнённо L = √(|Z|² − R_L²)/(2πf). Оба метода дают оценку для малых индуктивностей; паразитная ёмкость, потери в сердечнике и погрешность приборов не учитываются.',
t:[[{f:46.44,R:0,Rs:50,k:0.5},0,98.93,0.05],[{f:20,R:10,Rs:50,k:0.5},0,259.9,0.2],[{f:20,R:0,Rs:50,k:0.5},2,4594,1],[{method:'shunt',f:46.44,R1:100,VR1:1,VL1:1,RL:0},0,342.71,0.05],[{method:'shunt',f:46.44,R1:100,VR1:1,VL1:1,RL:50},0,296.8,0.05],[{method:'shunt',f:46.44,R1:100,VR1:0,VL1:1,RL:0},0,'Частота, R1 и напряжение на шунте должны быть больше нуля; напряжение на катушке и R_L — неотрицательные']]});

T.push(
{id:'metrology_error_budget_full',estimate:true,estimateFields:['x','ref','lo','hi','cls','res','uA','uB','k'],adv:["lo","hi","uA","uB","k"],s:'met',w:1,n:'Метрология: погрешность, класс точности и неопределённость',y:'метрология абсолютная относительная приведённая погрешность класс точности поправка эталон неопределённость разрешение ГОСТ 34100.3 JCGM 100 IEC 60051',f:[['x','Измеренное значение',48.2,'ед.'],['ref','Эталонное значение',48,'ед.'],['lo','Нижний предел диапазона',0,'ед.'],['hi','Верхний предел диапазона',100,'ед.'],['cls','Класс точности / предел приведённой погрешности',0.5,'%'],['res','Цена младшего разряда / разрешение',0.1,'ед.'],['uA','Стандартная неопределённость типа A (если известна)',0.05,'ед.'],['uB','Стандартная неопределённость типа B (если известна)',0.1,'ед.'],['k','Коэффициент охвата',2,'']],fn(v){if(v.calcMode==='estimate')return estimateMetrologyBudget(v);if(![v.x,v.ref,v.lo,v.hi,v.cls,v.res,v.uA,v.uB,v.k].every(Number.isFinite)||v.hi<=v.lo||v.cls<0||v.res<0||v.uA<0||v.uB<0||v.k<=0)return[['Ошибка','Проверьте диапазон, разрешение, класс и неопределённости: все неотрицательны, hi > lo, k > 0','','bad']];const span=v.hi-v.lo,abs=v.x-v.ref,rel=v.ref!==0?abs/Math.abs(v.ref)*100:NaN,corr=v.ref-v.x,red=abs/span*100,tol=v.cls/100*span,uRes=v.res/Math.sqrt(12),uClass=tol/Math.sqrt(3),u=Math.sqrt(v.uA*v.uA+v.uB*v.uB+uRes*uRes+uClass*uClass);return[['Абсолютная погрешность x − эталон',abs,'ед.'],['Относительная погрешность',Number.isFinite(rel)?rel:'не определена при эталоне 0','%',Number.isFinite(rel)?'':'warn'],['Поправка к показанию (эталон − показание)',corr,'ед.'],['Приведённая погрешность',red,'% диапазона'],['Допуск по заданному классу',tol,'ед.'],['Предел допускаемой погрешности по классу',v.cls,'% диапазона'],['Оценка стандартной неопределённости от разрешения',uRes,'ед.'],['Оценка стандартной неопределённости от класса (прямоугольное распределение)',uClass,'ед.'],['Комбинированная стандартная неопределённость (RSS)',u,'ед.'],['Расширенная неопределённость U = k·uc',v.k*u,'ед.'],['Ограничение','Не смешивайте паспортный предел допускаемой погрешности со стандартной неопределённостью без обоснования распределения. Класс точности может задаваться иначе в конкретном стандарте; эта оценка использует прямоугольное распределение для предела класса и разрешения.','','warn']]},th:'Δ=x−xref; относительная погрешность δ=Δ/|xref|·100%; поправка C=xref−x; приведённая погрешность γ=Δ/(hi−lo)·100%. Для ориентировочного бюджета: ures=q/√12; uclass=tol/√3 при предположении прямоугольного распределения; uc=√(uA²+uB²+ures²+uclass²), U=k·uc. Включайте только применимые и не дублирующие составляющие.',t:[[{x:48.2,ref:48,lo:0,hi:100,cls:.5,res:.1,uA:.05,uB:.1,k:2},0,.2,.0001],[{hi:0},0,'Проверьте диапазон, разрешение, класс и неопределённости: все неотрицательны, hi > lo, k > 0']]},
{id:'resistance_temperature_correction',s:'met',w:4.5,n:'Температурная коррекция электрического сопротивления',m:METHODS.resistance_temperature_correction,y:'сопротивление проводника обмотки температура приведение температурный коэффициент TCR медь алюминий',f:[['mode','Направление расчёта','to_reference','',[['to_reference','Из измеренной температуры к опорной'],['reference_to_measured','Из опорной температуры к заданной']]],['R','Сопротивление',0,'Ом'],['T','Температура объекта',20,'°C'],['Tref','Опорная температура',20,'°C'],['tcr','TCR (по источнику)',0,''],['tcrUnit','Единица TCR','ppm/°C','',[['ppm/°C','ppm/°C'],['1/°C','1/°C']]],['material','Материал / марка (ручной ввод)','','','t'],['source','Источник TCR','','','t'],['sourceStatus','Статус значения','user','',[['manufacturer','Паспорт производителя'],['normative','Нормативный документ'],['reference','Технический справочник'],['experimental','Экспериментально определён'],['user','Пользовательское значение'],['preliminary','Предварительное, требует проверки']]],['point','Где измерена температура','conductor','',[['conductor','Непосредственно проводник'],['winding','Обмотка'],['surface','Поверхность'],['ambient','Окружающий воздух'],['contact','Контакт / соединение'],['custom','Пользовательская точка']]]],fn(v){try{if(!String(v.material||'').trim()||!String(v.source||'').trim())return[['Не хватает происхождения данных','Укажите материал и источник TCR. Неподтверждённое значение не должно применяться как справочный коэффициент.','','bad'],...CM.conclusion('missing','не указаны материал и источник коэффициента TCR')];const out=TEMP_RESISTANCE.linearResistanceCorrection({resistance:v.R,resistanceUnit:'Ом',measuredTemperature:v.T,measuredTemperatureUnit:'°C',referenceTemperature:v.Tref,referenceTemperatureUnit:'°C',coefficient:v.tcr,coefficientUnit:v.tcrUnit,direction:v.mode});const rows=[['Сопротивление при целевой температуре',out.resultOhm,'Ом'],['Абсолютное изменение сопротивления',out.deltaResistanceOhm,'Ом'],['Относительное изменение сопротивления',out.relativeChangePercent,'%'],['Температурный коэффициент α',out.alphaPerCelsius,'1/°C'],['Температурный коэффициент TCR',out.coefficientPpmPerCelsius,'ppm/°C'],['Применённая формула',out.formula,''],['Источник коэффициента',safeResultText(v.source),'']];if(v.sourceStatus==='preliminary')rows.push(['Достоверность коэффициента','Предварительное значение требует независимой проверки','','warn']);if(v.point==='ambient'||v.point==='surface')rows.push(['Предупреждение о температурной точке','Температура воздуха/поверхности не считается температурой проводника автоматически; результат приближённый','','warn']);else if(v.point!=='conductor'&&v.point!=='winding')rows.push(['Температурная точка','Убедитесь, что выбранная точка соответствует фактически измеряемому проводнику','','warn']);rows.push(['Ограничение модели','Линейная модель. Источник, диапазон применимости и неопределённость TCR должны быть проверены отдельно.','','warn']);rows.push(...CM.methodRows(METHODS.resistance_temperature_correction));rows.push(...CM.conclusion(v.sourceStatus==='preliminary'?'preliminary':'ok',v.sourceStatus==='preliminary'?'коэффициент введён как предварительный: требуется независимая проверка':'коэффициент и его источник указаны: поправка рассчитана в пределах линейной модели'));return rows}catch(e){return[['Ошибка расчёта',e.message,'','bad'],...CM.conclusion('missing','исходные данные не позволяют выполнить температурную поправку')]}},th:'Линейная модель: R(T)=R(Tref)·[1+α·(T−Tref)], где α=TCR/1 000 000 для ppm/°C. При направлении «из измеренной температуры к опорной» используется Rref=Rt/[1+α·(Tt−Tref)]. Введите материал, источник, диапазон и значение коэффициента из документации конкретной марки; встроенный справочный коэффициент не подставляется. Температуру окружающего воздуха/поверхности нельзя считать температурой проводника без явного подтверждения.',t:[[{mode:'to_reference',R:.1,T:50,Tref:20,tcr:3930,tcrUnit:'ppm/°C',material:'Медь (контрольный пример ТЗ)',source:'Контрольный пример из ТЗ',sourceStatus:'experimental',point:'conductor'},0,.089453437,1e-8],[{mode:'reference_to_measured',R:.1,T:50,Tref:20,tcr:.00393,tcrUnit:'1/°C',material:'Медь (контрольный пример ТЗ)',source:'Контрольный пример из ТЗ',sourceStatus:'experimental',point:'conductor'},0,.11179,1e-8],[{material:'',source:''},0,'Укажите материал и источник TCR. Неподтверждённое значение не должно применяться как справочный коэффициент.']]},
{id:'resistance_tcr_two_point',s:'met',w:4.6,n:'Экспериментальное определение TCR по двум точкам',y:'эксперимент коэффициент сопротивления температурный TCR две точки материал измерения погрешность',m:METHODS.resistance_tcr_two_point,f:[['R1','Сопротивление первой точки',100,'Ом'],['T1','Температура первой точки',20,'°C'],['R2','Сопротивление второй точки',111.79,'Ом'],['T2','Температура второй точки',50,'°C'],['material','Материал / образец','','','t'],['source','Условия и источник измерений','','','t'],['mode','Режим расчёта','coeff','',[['coeff','Только коэффициент'],['uncertainty','С оценкой погрешности']]],['uR1','Стандартная неопределённость R1',0,'Ом'],['uR2','Стандартная неопределённость R2',0,'Ом'],['uT1','Стандартная неопределённость T1',0,'°C'],['uT2','Стандартная неопределённость T2',0,'°C']],show:{uR1:{field:'mode',equals:'uncertainty'},uR2:{field:'mode',equals:'uncertainty'},uT1:{field:'mode',equals:'uncertainty'},uT2:{field:'mode',equals:'uncertainty'}},fn(v){try{const mode=String(v.mode||'coeff');if(!['coeff','uncertainty'].includes(mode))return[['Ошибка ввода','Неизвестный режим расчёта.','','bad'],...CM.conclusion('missing','неизвестный режим расчёта')];const withUncertainty=mode==='uncertainty';const uncertaintyInputs=[v.uR1,v.uR2,v.uT1,v.uT2];if(withUncertainty&&uncertaintyInputs.some(value=>!Number.isFinite(Number(value))||Number(value)<0||Number(value)>1e6))return[['Ошибка ввода','Неопределённости измерений должны быть неотрицательными числами.','','bad'],...CM.conclusion('missing','неопределённости измерений заданы неверно')];const out=TEMP_RESISTANCE.twoPointTcr([{resistance:v.R1,resistanceUnit:'Ом',temperature:v.T1,uncertainty:withUncertainty?Number(v.uR1)||0:0,temperatureUncertainty:withUncertainty?Number(v.uT1)||0:0},{resistance:v.R2,resistanceUnit:'Ом',temperature:v.T2,uncertainty:withUncertainty?Number(v.uR2)||0:0,temperatureUncertainty:withUncertainty?Number(v.uT2)||0:0}]);const rows=[['TCR',out.coefficientPpmPerCelsius,'ppm/°C'],['α',out.alphaPerCelsius,'1/°C'],['Опорное сопротивление первой точки',out.referenceResistanceOhm,'Ом'],['Опорная температура первой точки',out.referenceTemperatureCelsius,'°C'],['Разность температур',out.temperatureDifferenceCelsius,'°C'],['Статистическая оценка линейности','Не выполняется для двух точек','','warn'],['Материал / образец',safeResultText(v.material),''],['Источник измерений',safeResultText(v.source),'']];if(out.uncertainty){const u=out.uncertainty;rows.push(['Стандартная неопределённость α',u.standardUncertaintyPerCelsius,'1/°C']);rows.push(['Относительная стандартная неопределённость',u.relativeStandardUncertainty*100,'%',u.relativeStandardUncertainty>0.1?'warn':'ok']);rows.push(['Расширенная неопределённость α (k = 2)',u.expandedUncertaintyPerCelsius,'1/°C']);rows.push(['Расширенная неопределённость TCR (k = 2)',u.expandedUncertaintyPpmPerCelsius,'ppm/°C']);if(u.relativeStandardUncertainty>0.1)rows.push(['Предупреждение о погрешности','Относительная неопределённость выше 10 %: разность температур слишком мала или погрешности измерений велики.','','warn']);}if(Math.abs(out.temperatureDifferenceCelsius)<10)rows.push(['Предупреждение о разности температур','Разность температур меньше 10 K: относительная погрешность коэффициента растёт обратно пропорционально разности температур.','','warn']);rows.push(['Ограничение','Коэффициент по двум точкам не подтверждает линейность и не оценивает статистическую неопределённость. Не заменяйте им заводское или нормативное значение автоматически.','','warn']);rows.push(...CM.methodRows(METHODS.resistance_tcr_two_point));rows.push(...CM.conclusion('preliminary','экспериментальная оценка конкретного образца и диапазона; линейность не подтверждена'));return rows}catch(e){return[['Ошибка эксперимента',e.message,'','bad'],...CM.conclusion('missing','исходные данные не позволяют выполнить расчёт')]}},th:'Для двух точек α=(R₂−R₁)/(R₁·(T₂−T₁)); TCR=α·1 000 000. Это экспериментальная оценка конкретного образца и диапазона, а не универсальная характеристика материала. Две точки не позволяют оценить линейность зависимости.',t:[[{R1:100,T1:20,R2:111.79,T2:50,material:'custom',source:'lab'},0,3930,1e-8],[{T2:20,material:'custom',source:'lab'},0,'Температуры измерений должны различаться']]},
{id:'winding_temperature_resistance',s:'met',w:4.7,n:'Средняя температура обмотки по сопротивлению',y:'обмотка двигатель трансформатор сопротивление холодное горячее температура меди алюминия',m:METHODS.winding_temperature_resistance,f:[['R1','Сопротивление холодной обмотки',100,'Ом'],['R2','Сопротивление горячей обмотки',130,'Ом'],['T1','Температура холодной обмотки',20,'°C'],['K','Константа материала K',0,'°C',(WINDING_RULES.materials||[]).map(x=>[Number(x.value),x.label])],['material','Материал / тип обмотки','Медь','','t'],['source','Источник константы / методика','','','t']],fn(v){try{const out=TEMP_RESISTANCE.windingTemperature({coldResistance:v.R1,hotResistance:v.R2,resistanceUnit:'Ом',coldTemperature:v.T1,temperatureUnit:'°C',materialConstantCelsius:v.K});return[['Оценка средней температуры обмотки',out.windingTemperatureCelsius,'°C','warn'],['Отношение горячего и холодного сопротивлений',out.resistanceRatio,''],['Константа материала K',out.materialConstantCelsius,'°C'],['Материал / обмотка',safeResultText(v.material),''],['Методика / источник',safeResultText(v.source),''],[WINDING_RULES.referenceText,String(WINDING_RULES.referenceValue||''),'','warn'],['Ограничение',WINDING_RULES.note,'','warn'],...CM.methodRows(METHODS.winding_temperature_resistance),...CM.conclusion('preliminary','оценка средней температуры обмотки: требуется подтверждённая константа материала и условия измерения')]}catch(e){return[['Ошибка расчёта',e.message,'','bad'],...CM.conclusion('missing','исходные данные не позволяют выполнить расчёт')]}},th:'T₂=(R₂/R₁)·(K+T₁)−K. K зависит от материала и применяемой методики; используйте подтверждённое значение. Время измерения после отключения существенно: остывающая обмотка может дать заниженную оценку температуры в момент отключения. Для трёхфазных обмоток измеряйте и сравнивайте каждую фазу отдельно.',t:[[{R1:100,R2:130,T1:20,K:234.5,material:'copper',source:'iec60034-1'},0,96.35,1e-8],[{R1:0,material:'custom',source:'custom'},0,'Холодное и горячее сопротивления должны быть больше нуля']]},
{id:'signal_scaling_diagnostics',s:'kip',w:1,n:'Масштабирование 4–20 мА / 0–10 В и диагностика сигнала',show:{slo:{field:'type',equals:'custom'},shi:{field:'type',equals:'custom'},under:{field:'type',equals:'4_20'},over:{field:'type',equals:'4_20'}},y:'КИПиА 4-20 мА 0-20 мА 0-10 В масштабирование градуировка zero span обрыв насыщение выход за диапазон линейный сигнал NE43',f:[['mode','Направление','signal_to_eng','',[['signal_to_eng','Электрический сигнал → инженерная величина'],['eng_to_signal','Инженерная величина → электрический сигнал']]],['type','Тип сигнала','4_20','',[['4_20','4–20 мА'],['0_20','0–20 мА'],['0_10','0–10 В'],['1_5','1–5 В'],['custom','Пользовательский диапазон']]],['slo','Нижний предел сигнала',4,'ед.'],['shi','Верхний предел сигнала',20,'ед.'],['elo','Нижний предел шкалы',0,'ед.'],['ehi','Верхний предел шкалы',100,'ед.'],['x','Входной сигнал / инженерное значение',12,'ед.'],['under','Порог диагностики ниже диапазона',3.6,'мА'],['over','Порог диагностики выше диапазона',21,'мА']],fn(v){let slo=v.slo,shi=v.shi;if(v.type==='4_20'){slo=4;shi=20}else if(v.type==='0_20'){slo=0;shi=20}else if(v.type==='0_10'){slo=0;shi=10}else if(v.type==='1_5'){slo=1;shi=5}/* Пороги аварии задаёт только тип 4–20 мА (диагностика NAMUR NE 43), а
 * пользовательский диапазон сигнала — только тип «custom». */
 const needFault=v.type==='4_20';
 if(![slo,shi,v.elo,v.ehi,v.x].every(Number.isFinite)||shi<=slo||v.ehi===v.elo||(needFault&&![v.under,v.over].every(Number.isFinite)))return[['Ошибка','Верхний предел сигнала должен превышать нижний; пределы шкалы должны различаться','','bad']];const val=v.mode==='signal_to_eng'?v.elo+(v.x-slo)/(shi-slo)*(v.ehi-v.elo):slo+(v.x-v.elo)/(v.ehi-v.elo)*(shi-slo),sig=v.mode==='signal_to_eng'?v.x:val,pct=(sig-slo)/(shi-slo)*100;let zone=null;if(v.type==='4_20'){zone=NE43.classify(sig,{lowFault:v.under,lowWork:slo,highWork:shi,highFault:v.over});if(zone.error)return[['Ошибка порогов',zone.error,'','bad']]}let diag='в пределах линейного диапазона',sev='ok';if(zone){diag=zone.label;sev=zone.severity}else if(sig<slo){diag='ниже рабочего диапазона';sev='warn'}else if(sig>shi){diag='выше рабочего диапазона / возможное насыщение';sev='warn'}else if(Math.abs(pct)<1e-9||Math.abs(pct-100)<1e-9){diag='на границе диапазона';sev='warn'}const rows=[['Результат преобразования',val,v.mode==='signal_to_eng'?'инженерные единицы':(v.type==='0_10'?'В':'мА')],['Доля диапазона',pct,'%'],['Zero / нижняя точка',v.elo,'инженерные единицы'],['Span / верхняя точка',v.ehi,'инженерные единицы'],['Зона сигнала',diag,'',sev]];if(v.type==='4_20')rows.push(['Пороги NE43',`рабочий диапазон ${slo}…${shi} мА; аварийные пороги ${v.under} и ${v.over} мА`,'']);rows.push(['Линейная характеристика','Y = Ymin + (X − Xmin)·(Ymax − Ymin)/(Xmax − Xmin)','','ok'],['Ограничение','Для 4–20 мА профиль NE43 — настраиваемый шаблон: рабочий диапазон 4…20 мА, технически используемый 3,6…21 мА; пороги редактируются и должны проверяться по документации передатчика. По одному значению сигнала нельзя установить причину неисправности. Для нелинейного датчика используйте таблицу градуировки и отдельную проверку выходного насыщения.','','warn']);return rows},th:'Линейное масштабирование выполняется между заданными нижним и верхним пределами. В режиме «электрический сигнал → инженерная величина» x — мА/В; в обратном режиме x — инженерная величина. Для 4–20 мА профиль NE43 задаёт рабочий диапазон 4…20 мА и технически используемый 3,6…21 мА; пороги редактируются и должны проверяться по документации передатчика. Не трактуйте зону как доказанную причину неисправности.',t:[[{mode:'signal_to_eng',type:'4_20',slo:4,shi:20,elo:0,ehi:100,x:12,under:3.6,over:21},0,50,.0001],[{mode:'eng_to_signal',type:'0_10',slo:0,shi:10,elo:0,ehi:100,x:50,under:3.6,over:21},0,5,.0001],[{mode:'signal_to_eng',type:'4_20',slo:4,shi:20,elo:0,ehi:100,x:3.5,under:3.6,over:21},4,'низкий аварийный уровень'],[{mode:'signal_to_eng',type:'4_20',slo:4,shi:20,elo:0,ehi:100,x:20.5,under:3.6,over:21},4,'выше рабочего диапазона (неопределённая зона)'],[{mode:'signal_to_eng',type:'4_20',slo:4,shi:20,elo:0,ehi:100,x:21.5,under:3.6,over:21},4,'высокий аварийный уровень']]},
{id:'calibration_curve_points',adv:["x4","y4","x5","y5"],s:'kip',w:1,n:'Градуировка по таблице точек: интерполяция и отклонение',y:'градуировка калибровка таблица точек нелинейная характеристика интерполяция датчик калибровочная кривая отклонение',f:[['x','Вход / сигнал для оценки',12,'мА'],['x1','Точка 1: вход',4,'мА'],['y1','Точка 1: эталонный выход',0,'ед.'],['x2','Точка 2: вход',8,'мА'],['y2','Точка 2: выход',25,'ед.'],['x3','Точка 3: вход',12,'мА'],['y3','Точка 3: выход',52,'ед.'],['x4','Точка 4: вход',16,'мА'],['y4','Точка 4: выход',80,'ед.'],['x5','Точка 5: вход',20,'мА'],['y5','Точка 5: выход',100,'ед.']],fn(v){const pts=[[v.x1,v.y1],[v.x2,v.y2],[v.x3,v.y3],[v.x4,v.y4],[v.x5,v.y5]];if(![v.x,...pts.flat()].every(Number.isFinite)||pts.some((p,i)=>i&&p[0]<=pts[i-1][0]))return[['Ошибка','Все точки должны быть конечными, а входные значения строго возрастать','','bad']];let i=pts.findIndex((p,j)=>j<pts.length-1&&v.x>=p[0]&&v.x<=pts[j+1][0]);if(i<0)i=v.x<pts[0][0]?0:pts.length-2;const [a,b]=[pts[i],pts[i+1]],y=a[1]+(v.x-a[0])*(b[1]-a[1])/(b[0]-a[0]),outside=v.x<pts[0][0]||v.x>pts[pts.length-1][0];return[['Интерполированное значение',y,'ед.',outside?'warn':'ok'],['Использованный интервал',`${a[0]}…${b[0]}`,''],['Статус входа',outside?'экстраполяция за пределами таблицы — повышенный риск ошибки':'интерполяция между заданными точками','',outside?'warn':'ok'],['Точки характеристики',pts.map(p=>`(${p[0]}; ${p[1]})`).join(' · '),''],['Ограничение','Применена линейная интерполяция между точками. Это не сглаживание и не доказательство физической монотонности; при нелинейной характеристике добавьте больше калибровочных точек. Отклонение от эталона оценивается сравнением с фактическим значением в точке поверки.','','warn']]},th:'Для соседних точек (xᵢ,yᵢ), (xᵢ₊₁,yᵢ₊₁): y=yᵢ+(x−xᵢ)(yᵢ₊₁−yᵢ)/(xᵢ₊₁−xᵢ). За пределами крайних точек результат является экстраполяцией и помечается предупреждением.',t:[[{x:12,x1:4,y1:0,x2:8,y2:25,x3:12,y3:52,x4:16,y4:80,x5:20,y5:100},0,52,.0001],[{x1:8,x2:4},0,'Все точки должны быть конечными, а входные значения строго возрастать']]},
{id:'gas_standard_conditions_full',s:'kip',w:1,n:'Газ: приведение к стандартным условиям с коэффициентом сжимаемости',y:'газ стандартные условия нормальные условия давление температура коэффициент сжимаемости Z плотность расход массовый расход',m:METHODS.gas_standard_conditions_full,f:[['Q','Рабочий объёмный расход',100,'м³/ч'],['P','Рабочее абсолютное давление',500,'кПа'],['T','Рабочая температура',40,'°C'],['Z','Коэффициент сжимаемости при рабочих условиях',0.98,''],['Pb','Базовое абсолютное давление',101.325,'кПа'],['Tb','Базовая температура',20,'°C'],['Zb','Коэффициент сжимаемости при базовых условиях',1,''],['rhob','Плотность газа при базовых условиях (0 — не задана)',1.2,'кг/м³']],fn(v){if(![v.Q,v.P,v.T,v.Z,v.Pb,v.Tb,v.Zb,v.rhob].every(Number.isFinite)||v.Q<0||v.P<=0||v.Pb<=0||v.T<=-273.15||v.Tb<=-273.15||v.Z<=0||v.Zb<=0||v.rhob<0)return[['Ошибка','Расход ≥ 0; абсолютные давления, Z > 0; температуры выше абсолютного нуля; плотность ≥ 0','','bad']];const Tk=v.T+273.15,Tbk=v.Tb+273.15,Qb=v.Q*(v.P/v.Pb)*(Tbk/Tk)*(v.Zb/v.Z),qm=v.rhob>0?Qb*v.rhob:NaN,rhow=v.rhob>0?v.rhob*(v.P/v.Pb)*(v.Tb+273.15)/Tk*(v.Zb/v.Z):NaN;return[['Расход при заданных базовых условиях',Qb,'м³/ч'],['Массовый расход (если задана базовая плотность)',qm,'кг/ч'],['Расчётная плотность при рабочих условиях',rhow,'кг/м³'],['Базовые условия',`${v.Pb} кПа abs; ${v.Tb} °C; Zb=${v.Zb}`,''],['Формула приведения','Qb = Q·(P/Pb)·(Tb/T)·(Zb/Z)','','ok'],['Ограничение','Z и базовая плотность должны соответствовать составу газа и указанным условиям. Здесь Z вводится пользователем, а не рассчитывается по уравнению состояния; для точного учёта реального газа нужна валидированная модель состава (например, соответствующая применимому стандарту). Давление только абсолютное.','','warn'],...CM.methodRows(METHODS.gas_standard_conditions_full),...CM.conclusion('preliminary','коэффициенты сжимаемости и плотность введены пользователем; модель состояния газа не валидируется')]},th:'Приведение объёмного расхода идеализированным уравнением с поправкой на сжимаемость: Qb=Q·(P/Pb)·(Tb/T)·(Zb/Z), температуры в K, давления абсолютные. Плотность пропорциональна P/(T·Z). Модель не рассчитывает Z из состава газа; вводите проверенные коэффициенты для обеих точек.',t:[[{Q:100,P:202.65,T:20,Z:1,Pb:101.325,Tb:20,Zb:1,rhob:1.2},0,200,.0001],[{P:0},0,'Расход ≥ 0; абсолютные давления, Z > 0; температуры выше абсолютного нуля; плотность ≥ 0']]}

,{id:'dpflow_iso5167_equation',s:'kip',w:1,n:'Диафрагма / сопло: расчёт по уравнению ISO 5167',y:'ISO 5167 диафрагма сопло расход перепад давления коэффициент расхода расширения beta плотность вязкость',m:METHODS.dpflow_iso5167_equation,f:[['D','Внутренний диаметр трубопровода D',0.1,'м'],['d','Диаметр отверстия / горловины d',0.05,'м'],['dp','Перепад давления Δp',10000,'Па'],['rho','Плотность при рабочих условиях ρ',998,'кг/м³'],['C','Коэффициент расхода C из применимой таблицы/корреляции стандарта',0.61,''],['eps','Коэффициент расширения ε (для жидкости обычно 1; газ — по методике)',1,''],['mu','Динамическая вязкость μ (для проверки Re)',0.001,'Па·с']],fn(v){if(![v.D,v.d,v.dp,v.rho,v.C,v.eps,v.mu].every(Number.isFinite)||v.D<=0||v.d<=0||v.d>=v.D||v.dp<0||v.rho<=0||v.C<=0||v.C>1||v.eps<=0||v.eps>1||v.mu<=0)return[['Ошибка','Проверьте D>d>0; Δp≥0; ρ, μ, C и ε должны быть положительными; C и ε ≤ 1.','','bad']];const beta=v.d/v.D,A=Math.PI*v.d*v.d/4,den=Math.sqrt(1-Math.pow(beta,4)),qm=v.C*v.eps*A/den*Math.sqrt(2*v.dp*v.rho),qv=qm/v.rho,vel=qv/A,re=v.rho*vel*v.d/v.mu;return[['Отношение диаметров β=d/D',beta,''],['Площадь отверстия / горловины',A,'м²'],['Массовый расход по уравнению сужающего устройства',qm,'кг/с'],['Объёмный расход при рабочих условиях',qv*3600,'м³/ч'],['Скорость в отверстии / горловине',vel,'м/с'],['Оценка числа Рейнольдса в отверстии',re,''],['Проверка геометрии','β и D должны попадать в пределы, установленные для выбранного типа устройства и отборов давления. C и ε вводятся только из проверенной корреляции/таблицы для заданной геометрии, Re и свойств среды.','','warn'],['Нормативный статус','Рассчитано по общему уравнению ISO 5167 для установившегося однофазного потока; это НЕ полностью автоматическая проверка соответствия ISO 5167. Коэффициент C здесь вводится пользователем: для диафрагмы и сопла разные корреляции и допустимые диапазоны. Не применять для двухфазного/пульсирующего потока, нестандартных отборов или вне подтверждённой области.','','warn'],...CM.methodRows(METHODS.dpflow_iso5167_equation),...CM.conclusion('preliminary','общее уравнение ISO 5167; коэффициенты C и ε введены пользователем, полная проверка соответствия не выполняется')]},th:'Общее уравнение: qm = C·ε·A₂/√(1−β⁴)·√(2·Δp·ρ₁), β=d/D. Этот калькулятор прозрачно рассчитывает уравнение, но не подменяет нормативный выбор C и ε. Для полного расчёта по ISO 5167 необходимо верифицировать геометрию, отборы давления, число Рейнольдса, шероховатость, диапазоны D и β и корреляцию конкретного устройства.',t:[[{D:.1,d:.05,dp:10000,rho:1000,C:.61,eps:1,mu:.001},0,.5,.0001]]}
,{id:'process_second_order_smith',s:'asu',w:1,n:'Динамика объекта второго порядка и предиктор Смита (учебная модель)',m:METHODS.process_second_order_smith,y:'второй порядок процесс динамика апериодическое звено колебательное звено предиктор Смита dead time',show:{zeta:{field:'model',equals:'under_damped'}},f:[['model','Модель','under','',[['under','Два апериодических звена'],['under_damped','Колебательное звено']]],['K','Коэффициент передачи K',1,''],['tau1','Постоянная времени τ₁',3,'с'],['tau2','Постоянная времени τ₂ / масштаб времени',5,'с'],['zeta','Коэффициент затухания ζ (для колебательной модели)',0.7,''],['L','Чистое запаздывание L',2,'с'],['du','Ступень входа Δu',1,''],['t','Время наблюдения t',10,'с']],fn(v){const damped=String(v.model)==='under_damped';const nums=[v.K,v.tau1,v.tau2,v.L,v.du,v.t];if(damped)nums.push(v.zeta);if(!nums.every(Number.isFinite)||v.tau1<=0||v.tau2<=0||(damped&&v.zeta<=0)||v.L<0||v.t<0)return[['Ошибка','τ₁, τ₂ > 0; ζ > 0 для колебательной модели; L, t ≥ 0; все параметры конечны','','bad']];const x=Math.max(0,v.t-v.L);let g;if(v.model==='under_damped'){if(v.zeta>=1)return[['Ошибка','Для колебательной модели требуется 0 < ζ < 1','','bad']];const wn=1/v.tau2,wd=wn*Math.sqrt(1-v.zeta*v.zeta);g=1-Math.exp(-v.zeta*wn*x)*(Math.cos(wd*x)+v.zeta/Math.sqrt(1-v.zeta*v.zeta)*Math.sin(wd*x))}else{const a=v.tau1,b=v.tau2;g=Math.abs(a-b)<1e-9?1-Math.exp(-x/a)*(1+x/a):1-(a*Math.exp(-x/a)-b*Math.exp(-x/b))/(a-b)}const y=v.K*v.du*g,final=v.K*v.du;return[['Выход в момент t',y,''],['Конечное значение',final,''],['Доля конечного изменения',final?y/final*100:0,'%'],['Чистое запаздывание',v.L,'с'],['Режим модели',v.model==='under_damped'?'Колебательное звено второго порядка':'Последовательность двух апериодических звеньев первого порядка',''],['Предиктор Смита — принцип','Используйте модель объекта без запаздывания внутри прогнозирующего контура и отдельную модель запаздывания. Это аналитический отклик объекта, не симуляция полного замкнутого контура с Smith predictor.','','warn'],['Ограничения','Линейная модель без насыщения, нелинейности, шума, возмущений и ограничений исполнительного механизма. Для корректной настройки предиктора Смита необходима идентифицированная модель и проверка несовпадения модели с процессом.','','warn'],...CM.methodRows(METHODS.process_second_order_smith),...CM.conclusion('preliminary','аналитический отклик линейной модели; замкнутый контур с предиктором Смита не моделируется')]},th:'Для двух разных апериодических звеньев g(t)=1−(τ₁e^(−t/τ₁)−τ₂e^(−t/τ₂))/(τ₁−τ₂); для равных τ: g=1−e^(−t/τ)(1+t/τ). Колебательная модель: g=1−e^(−ζωₙt)[cos(ω_dt)+ζ/√(1−ζ²)sin(ω_dt)]. Входной отклик сдвигается на L. Предиктор Смита требует отдельного моделирования замкнутого контура.',t:[[{model:'under',K:1,tau1:3,tau2:5,zeta:.7,L:0,du:1,t:0},0,0,1e-9]]}

,{id:'smith_predictor_sim',adv:["Km","taum","Lm","umin","umax","dt","duration"],s:'asu',w:1,n:'Предиктор Смита: моделирование PI-контура с запаздыванием',m:METHODS.smith_predictor_sim,y:'предиктор Смита Smith predictor PI моделирование задержка модель объекта сравнение обычный регулятор',show:{Km:{field:'mode',equals:'smith'},taum:{field:'mode',equals:'smith'},Lm:{field:'mode',equals:'smith'}},f:[['mode','Структура обратной связи','smith','',[['smith','Предиктор Смита'],['plain','Обычная обратная связь по запаздывающему измерению']]],['K','Усиление реального объекта',1,''],['tau','Постоянная времени реального объекта',10,'с'],['L','Запаздывание реального объекта',4,'с'],['Km','Усиление модели (для предиктора Смита)',1,''],['taum','Постоянная времени модели (для предиктора Смита)',10,'с'],['Lm','Запаздывание модели (для предиктора Смита)',4,'с'],['kp','Пропорциональный коэффициент PI',1,''],['ki','Интегральный коэффициент PI',0.1,'1/с'],['sp','Задание',1,'ед.'],['umin','Минимум выхода регулятора',0,'ед.'],['umax','Максимум выхода регулятора',10,'ед.'],['dt','Шаг расчёта',0.1,'с'],['duration','Длительность',80,'с']],fn(v){const smith=String(v.mode||'smith')==='smith';const nums=[v.K,v.tau,v.L,v.kp,v.ki,v.sp,v.umin,v.umax,v.dt,v.duration];if(smith)nums.push(v.Km,v.taum,v.Lm);if(!nums.every(Number.isFinite)||v.tau<=0||(smith&&v.taum<=0)||v.L<0||(smith&&v.Lm<0)||v.kp<0||v.ki<0||v.umax<=v.umin||v.dt<=0||v.duration<=0||v.duration/v.dt>20000)return[['Ошибка','τ, шаг и длительность > 0; задержки и коэффициенты ≥ 0; umax > umin; не более 20 000 шагов','','bad']];const n=Math.ceil(v.duration/v.dt),delayN=Math.round(v.L/v.dt),modelDelayN=smith?Math.round(v.Lm/v.dt):0,uq=[],ymq=[];let y=0,ym=0,integ=0,maxY=0,iae=0,sat=0;const rows=[];for(let i=0;i<n;i++){const t=i*v.dt;const ymdel=!smith?0:(modelDelayN===0?ym:(ymq.length>=modelDelayN?ymq[ymq.length-modelDelayN]:0));const yfeedback=smith?ym+(y-ymdel):y;const e=v.sp-yfeedback;const raw=v.kp*e+integ,u=Math.max(v.umin,Math.min(v.umax,raw));if(u!==raw)sat++;if(u===raw||((raw>v.umax&&e<0)||(raw<v.umin&&e>0)))integ+=v.ki*e*v.dt;uq.push(u);const ud=delayN===0?u:(uq.length>delayN?uq[uq.length-1-delayN]:0);y+=(v.K*ud-y)/v.tau*v.dt;if(smith)ym+=(v.Km*u-ym)/v.taum*v.dt;ymq.push(ym);maxY=Math.max(maxY,y);iae+=Math.abs(v.sp-y)*v.dt;if(i%Math.max(1,Math.floor(n/8))===0||i===n-1)rows.push(`${t.toFixed(1)} s: y=${y.toFixed(3)}, yfb=${yfeedback.toFixed(3)}, u=${u.toFixed(3)}`)}return[['Выход объекта в конце',y,'ед.'],['Максимальный выход',maxY,'ед.'],['Перерегулирование относительно задания',Math.max(0,(maxY-v.sp)/Math.max(Math.abs(v.sp),1e-12)*100),'%'],['Интеграл абсолютной ошибки IAE',iae,'ед.·с'],['Состояние','Насыщение выхода наблюдалось в '+sat+' шагах из '+n,''],['Контрольные точки',rows.join(' | '),''],['О модели','В варианте Smith обратная связь формируется как ŷ=ym+(y−ym,delay): недилэйная модель плюс разность реального и задержанного модельного выхода. Для сравнения обычный PI использует запаздывающий выход.','','ok'],['Ограничения','Учебная дискретная симуляция с идеальным измерением и Euler-интегрированием; округление задержки до целого шага, простая anti-windup логика. Нет шума, возмущений, нелинейности, фильтра D или ограничений скорости привода. Результат не гарантирует устойчивость реального процесса; рассогласование модели и объекта может ухудшить поведение.','','warn'],...CM.methodRows(METHODS.smith_predictor_sim),...CM.conclusion('preliminary','учебная симуляция контура; устойчивость и настройка реального процесса не проверяются')]},th:'Предиктор Смита использует оценку недилэйного выхода модели и коррекцию по ошибке между реальным измерением и моделью с запаздыванием: ŷ(t)=ym,0(t)+[y(t)−ym,L(t)]. PI действует по ошибке задания и ŷ. Симуляция сравнивает эту схему с обычной обратной связью по запаздывающему измерению; это учебная модель, а не гарантия устойчивости.',t:[[{mode:'smith',K:1,tau:10,L:0,Km:1,taum:10,Lm:0,kp:1,ki:0,sp:1,umin:0,umax:10,dt:.1,duration:10},0,.4336902221,.001]]}

,{id:'loop_voltage_budget',adv:["Rtx","Rbar","margin"],s:'kip',w:1,n:'Токовая петля 4–20 мА: запас напряжения и предельная длина линии',y:'4-20 мА токовая петля напряжение питания burden resistance запас напряжения длина кабеля предельная длина нагрузка передатчика',f:[['Vs','Напряжение питания петли',24,'В'],['I','Ток петли',20,'мА'],['Rtx','Максимальная нагрузка преобразователя / датчика (0 — не задана)',250,'Ом'],['Rin','Входное сопротивление приёмника',250,'Ом'],['Rbar','Дополнительное сопротивление барьеров/индикаторов',50,'Ом'],['L','Длина линии в одну сторону',500,'м'],['S','Сечение жилы',0.75,'мм²'],['mat','Материал жилы','cu','',[['cu','Медь'],['al','Алюминий']]],['Vmin','Минимальное напряжение на передатчике по паспорту',12,'В'],['margin','Требуемый запас напряжения',2,'В']],fn(v){if(![v.Vs,v.I,v.Rtx,v.Rin,v.Rbar,v.L,v.S,v.Vmin,v.margin].every(Number.isFinite)||v.Vs<=0||v.I<0||v.I>100||v.Rtx<0||v.Rin<0||v.Rbar<0||v.L<0||v.S<=0||v.Vmin<0||v.margin<0)return[['Ошибка','Питание и сечение > 0; ток 0…100 мА; сопротивления, длина, запас ≥ 0; параметры конечны','','bad']];const rho=v.mat==='al'?.0282:.01724,I=v.I/1000,Rloop=2*rho*v.L/v.S,Rfixed=v.Rin+v.Rbar,Rload=Rfixed+Rloop,Vdrop=I*Rload,Vtx=v.Vs-Vdrop,Vneed=v.Vmin+v.margin,voltageHeadroom=(v.Vs-Vneed)/I-Rfixed,LmaxVoltage=voltageHeadroom>0?voltageHeadroom*v.S/(2*rho):0,loadHeadroom=v.Rtx>0?v.Rtx-Rfixed:Infinity,LmaxLoad=v.Rtx>0?(loadHeadroom>0?loadHeadroom*v.S/(2*rho):0):null,Lmax=LmaxLoad===null?LmaxVoltage:Math.min(LmaxVoltage,LmaxLoad),loadOk=v.Rtx<=0||Rload<=v.Rtx,voltageOk=Vtx>=Vneed,rows=[['Сопротивление пары жил',Rloop,'Ом'],['Фактическая нагрузка петли, включая кабель',Rload,'Ом'],['Падение напряжения на линии + приёмнике + барьерах',Vdrop,'В'],['Напряжение, остающееся передатчику (упрощённо)',Vtx,'В',voltageOk?'ok':'bad'],['Запас относительно минимального напряжения и заданного резерва',Vtx-Vneed,'В',voltageOk?'ok':'bad'],['Максимальная длина линии по напряжению',LmaxVoltage,'м',voltageHeadroom>0?'ok':'bad']];rows.push(LmaxLoad===null?['Максимальная длина по допустимой нагрузке передатчика','не ограничена: предел нагрузки не задан (0)','','warn']:['Максимальная длина по допустимой нагрузке передатчика',LmaxLoad,'м',loadHeadroom>0?'ok':'bad']);rows.push(['Допустимая длина линии с учётом обоих ограничений',Lmax,'м',Lmax>0?'ok':'bad']);rows.push(v.Rtx>0?['Проверка нагрузки относительно предела передатчика',loadOk?`${Rload.toFixed(2)} Ом ≤ ${v.Rtx} Ом`:`${Rload.toFixed(2)} Ом > ${v.Rtx} Ом: предел нагрузки превышен${Rfixed>v.Rtx?' уже без кабеля':''}`,'',loadOk?'ok':'bad']:['Проверка нагрузки относительно предела передатчика','Предел нагрузки не задан (0), проверка не выполняется','','warn']);rows.push(['Оговорка','Проверяйте минимальное напряжение именно на датчике при максимальном токе, характеристики барьеров/диодов, пусковые режимы, температуру кабеля и ограничения производителя. Rtx — предел нагрузки передатчика, а не последовательное сопротивление; расчёт использует сопротивление меди/алюминия при 20 °C и двухпроводную петлю.','','warn']);return rows},th:'Rкабеля=2ρL/S. Фактическая нагрузка петли Rн=Rвход+Rбарьеры+Rкабеля; Vдатчика=Vs−I·Rн. Длина по напряжению: L≤((Vs−Vmin−запас)/I−Rвход−Rбарьеры)·S/(2ρ). Rtx — это предел нагрузки передатчика, а не последовательный резистор: фактическая нагрузка не должна превышать Rtx. Итоговая длина ограничена обоими условиями; при Rtx=0 проверка нагрузки не выполняется.',t:[[{Vs:24,I:20,Rtx:250,Rin:250,Rbar:50,L:100,S:.75,Vmin:12,margin:2},0,4.5973333333,.01]]}
,{id:'ammeter_burden_resistance',s:'el',w:1,n:'Амперметр: нагрузка, добавочное сопротивление и шунт',show:{Usrc:{field:'mode',equals:'burden'},Rin:{field:'mode',in:['burden','series']},U:{field:'mode',in:['series','shunt']}},y:'амперметр burden voltage нагрузка измерение тока добавочное сопротивление мультиметр',f:[['mode','Задача','burden','',[['burden','Нагрузка амперметра по падению напряжения'],['series','Добавочное последовательное сопротивление'],['shunt','Шунт']]],['I','Ток',1,'А'],['U','Допустимое / целевое падение напряжения',0.2,'В'],['Rin','Входное сопротивление прибора',0.1,'Ом'],['Usrc','Напряжение источника',24,'В'],['Rload','Сопротивление нагрузки',10,'Ом']],fn(v){const task=String(v.mode||'burden');
 /* Каждая задача использует свой набор данных: скрытые поля не проверяются
  * и не влияют на результат (п. 4.1 ТЗ). */
 const nums=[v.I];if(task==='burden')nums.push(v.Rin,v.Usrc);else if(task==='series')nums.push(v.U,v.Rin);else nums.push(v.U);
 if(!nums.every(Number.isFinite)||v.I<0||(task!=='burden'&&!(v.U>0))||(task==='burden'&&(v.Rin<0||v.Usrc<0)))return[['Ошибка','Ток ≥ 0; целевое напряжение и нагрузка > 0; сопротивления ≥ 0','','bad']];const rows=[];if(v.mode==='burden'){rows.push(['Падение напряжения на амперметре',v.I*v.Rin,'В'],['Мощность на входном сопротивлении',v.I*v.I*v.Rin,'Вт'],['Доля напряжения источника',v.Usrc?v.I*v.Rin/v.Usrc*100:0,'%'])}else if(v.mode==='series'){const R=v.U/v.I;if(v.I<=0)return[['Ошибка','Ток должен быть больше нуля','','bad']];rows.push(['Требуемое добавочное сопротивление',R,'Ом'],['Мощность рассеяния',v.I*v.I*R,'Вт'],['Сопротивление с учётом входа прибора',R+v.Rin,'Ом'])}else{if(v.I<=0)return[['Ошибка','Ток должен быть больше нуля','','bad']];const R=v.U/v.I;rows.push(['Сопротивление шунта',R,'Ом'],['Мощность шунта',v.I*v.U,'Вт'],['Требуется измерять падение',v.U,'В'])}rows.push(['Оговорка','Проверьте диапазон, допустимый burden voltage, мощность, перегрузочную способность, изоляцию и категорию безопасности прибора. Не подключайте амперметр параллельно источнику напряжения.','','warn']);return rows},th:'Нагрузка амперметра: Vburden=I·Rвх, P=I²Rвх. Добавочный резистор/шунт: R=Uцел/I, P=I²R. Расчёт не заменяет проверку рейтинга прибора и схемы подключения.',t:[[{mode:'burden',I:1,Rin:.1},0,.1,.0001]]}
,{id:'temperature_correction_expansion',s:'met',w:1,n:'Температурная поправка сопротивления и тепловое расширение',show:{R0:{field:'mode',equals:'resistance'},alpha:{field:'mode',equals:'resistance'},L0:{field:'mode',equals:'expansion'},lambda:{field:'mode',equals:'expansion'},x:{field:'mode',equals:'sensor'},k:{field:'mode',equals:'sensor'}},y:'температурная коррекция сопротивление медь алюминий платина тепловое расширение линейное расширение',f:[['mode','Расчёт','resistance','',[['resistance','Сопротивление при другой температуре'],['expansion','Линейное тепловое расширение'],['sensor','Температурная поправка измерительного элемента']]],['R0','Сопротивление при опорной температуре',100,'Ом'],['T0','Опорная температура',20,'°C'],['T','Фактическая температура',80,'°C'],['alpha','Температурный коэффициент сопротивления α',0.00393,'1/°C'],['L0','Начальная длина',10,'м'],['lambda','Коэффициент линейного расширения',17e-6,'1/°C'],['x','Измеренное значение датчика',100,'ед.'],['k','Чувствительность / коэффициент поправки',1,'ед./°C']],fn(v){const kind=String(v.mode||'resistance');
 /* Каждому виду поправки соответствует свой набор данных: скрытые поля не
  * проверяются и не влияют на результат (п. 4.1 ТЗ). */
 const nums=[v.T0,v.T];if(kind==='resistance')nums.push(v.R0,v.alpha);else if(kind==='expansion')nums.push(v.L0,v.lambda);else nums.push(v.x,v.k);
 if(!nums.every(Number.isFinite)||(kind==='resistance'&&(v.R0<0||v.alpha<0))||(kind==='expansion'&&(v.L0<0||v.lambda<0)))return[['Ошибка','R₀, α, L₀ и коэффициент расширения должны быть ≥ 0; все значения конечны','','bad']];const dT=v.T-v.T0,R=v.R0*(1+v.alpha*dT),dL=v.L0*v.lambda*dT;let rows=[];if(v.mode==='resistance')rows=[['Сопротивление при температуре T (линейная модель)',R,'Ом'],['Изменение сопротивления',R-v.R0,'Ом'],['Относительное изменение',v.R0?(R/v.R0-1)*100:0,'%']];else if(v.mode==='expansion')rows=[['Изменение длины ΔL=αL₀ΔT',dL,'м'],['Изменение длины',dL*1000,'мм'],['Конечная длина',v.L0+dL,'м']];else rows=[['Поправка измеренного значения (линейная модель)',v.x+v.k*dT,'ед.'],['Добавленная поправка',v.k*dT,'ед.']];rows.push(['Ограничение','Линейные коэффициенты действуют только в заданном диапазоне материала/датчика. Для RTD используйте соответствующую характеристику (например, IEC 60751 для Pt100), для термопар — полином/таблицу типа и компенсацию холодного спая; нельзя применять одну α ко всем датчикам.','','warn']);return rows},th:'R(T)≈R₀[1+α(T−T₀)] и ΔL=λL₀ΔT. Для больших температурных диапазонов и датчиков с нелинейной характеристикой используйте стандартную таблицу/полином конкретного материала. Нормативные ориентиры: ГОСТ 8.050-73 — нормальная температура линейных измерений 20 °C; ГОСТ 6651-2009 / IEC 60751 — НСХ термометров сопротивления; ГОСТ 183-74, IEC 60034-1, ПУЭ гл. 1.8 и ПТЭЭП — применительно к обмоткам, испытаниям и пересчёту сопротивления изоляции; ГОСТ Р 55596-2013 и СП 50.13330.2024 — справочно для тепловых деформаций трубопроводов и строительных конструкций. Табличные значения КЛТР и коэффициентов пересчёта изоляции в программу не встроены: проверяйте материал, диапазон и применимый стандарт.',t:[[{mode:'resistance',R0:100,T0:20,T:80,alpha:.00393},0,123.58,.001]]}

,{id:'cable_routing_planner',s:'cab',w:1,n:'Прокладка кабелей: выбор трассы и проверочный лист',show:{nearPower:{field:'kind',in:['analog','lowlevel','network']},parallel:{field:'kind',in:['analog','lowlevel','network']},cross:{field:'kind',in:['analog','lowlevel','network']},shield:{field:'kind',equals:'vfd'}},y:'прокладка кабелей трасса кабельный лоток труба канал земля открытая прокладка силовой контрольный сигнальный кабель КИП ЧРП пожар влага обслуживание заполнение',m:METHODS.cable_routing_planner,f:[['kind','Назначение кабеля','signal','',[['power','Силовой кабель / питание двигателя'],['vfd','Кабель от частотного преобразователя к двигателю'],['analog','Аналоговые измерительные цепи 4–20 мА / 0–10 В'],['lowlevel','RTD / термопары / милливольтовые сигналы'],['network','Промышленная связь / Ethernet / RS-485'],['safety','Цепи безопасности / аварийного отключения']]],['route','Предполагаемый способ прокладки','tray','',[['tray','Кабельный лоток / лестница'],['conduit','Труба / закрытый канал'],['ground','В земле / траншее'],['air','Открыто по конструкциям'],['mixed','Смешанная трасса']]],['nearPower','Рядом есть силовые кабели или выход ЧРП?','yes','',[['yes','Да'],['no','Нет'],['unknown','Не проверено']]],['parallel','Общий параллельный участок',20,'м'],['cross','Пересечение силовой и сигнальной трассы','right','',[['right','Под прямым углом'],['parallel','Идут параллельно'],['none','Не пересекаются']]],['environment','Условия среды','normal','',[['normal','Сухое помещение'],['wet','Влага / наружная установка'],['hot','Повышенная температура'],['chemical','Масло / химическая среда'],['uv','УФ / открытый воздух'],['fire','Требования к огнестойкости / пожарным зонам']]],['access','Доступность обслуживания','good','',[['good','Есть доступ для осмотра и замены'],['poor','Труднодоступно / закрыто отделкой']]],['shield','Экран / конструкция кабеля','appropriate','',[['appropriate','Тип кабеля и экран выбраны по системе'],['unshielded','Без экрана'],['unknown','Не определено']]],['bond','PE и уравнивание потенциалов','verified','',[['verified','Проверено проектом'],['unverified','Не проверено']]]],fn(v){const rows=[];const sensitive=['analog','lowlevel','network'].includes(v.kind);if(v.kind==='vfd'){rows.push(['Трасса ЧРП','Используйте предназначенный для выхода ЧРП моторный кабель и прокладывайте его отдельно от измерительных/коммуникационных линий. Следуйте руководству конкретного привода и двигателя.','','warn'],['Экран и PE','Проверьте непрерывность экрана, предусмотренное изготовителем 360° оконцевание и низкоимпедансный PE; экран не заменяет защитный проводник.','','warn'])}else if(sensitive){rows.push(['Сигнальная трасса','Предпочтительна отдельная трасса от силовых цепей; для аналоговых и низкоуровневых сигналов используйте подходящую витую пару/экранированный или компенсационный кабель.','','ok']);if(v.nearPower==='yes'&&v.parallel>0)rows.push(['Совместная прокладка','Не прокладывайте параллельно в одном отсеке с силовыми кабелями/выходом ЧРП без проектно подтверждённого разделения. Увеличьте расстояние или примените металлическую перегородку/отдельный канал, если это допускается правилами и конструкцией.','','bad']);if(v.cross==='right')rows.push(['Пересечение трасс','Пересекайте силовые и сигнальные кабели под прямым углом, сокращая общий участок рядом.','','ok']);else if(v.cross==='parallel')rows.push(['Пересечение трасс','Параллельное сближение повышает риск наводок: измените маршрут, разнесите трассы или предусмотрите рассчитанное разделение.','','warn'])}else rows.push(['Силовая трасса','Выбирайте лоток, трубу, канал или заглубление с учётом допустимого тока, теплоотвода, механической защиты и возможности замены. Группировка влияет на токовую нагрузку.','','ok']);if(v.route==='ground')rows.push(['Прокладка в земле','Проверьте тип кабеля для грунта, глубину и защиту по местным правилам, тепловое сопротивление грунта, пересечения с коммуникациями, дренаж и механическую защиту.','','warn']);if(v.route==='conduit')rows.push(['Труба / канал','Проверьте допустимое заполнение, радиус изгиба, усилие протяжки, число изгибов, конденсат и возможность замены кабеля. Не считайте геометрическое заполнение само по себе подтверждением допустимости.','','warn']);if(v.route==='tray')rows.push(['Лоток / лестница','Проверьте ширину/заполнение, массу и нагрузку, крепления, минимальный радиус изгиба, разделение цепей и поправки допустимого тока для группировки.','','ok']);if(v.route==='air')rows.push(['Открытая прокладка','Проверьте стойкость к УФ и температуре, механическую защиту, крепление, провисание, радиус изгиба и доступность осмотра.','','warn']);if(v.environment==='wet')rows.push(['Влага / наружная среда','Выберите оболочку и вводы с подходящей степенью защиты, учтите ультрафиолет, конденсат, коррозию и дренаж. IP кабельного ввода не подтверждает пригодность всего монтажа автоматически.','','warn']);if(v.environment==='hot')rows.push(['Температура','Проверьте температурный класс кабеля и снижение допустимого тока по фактической температуре; не размещайте рядом с горячими поверхностями без расчёта.','','warn']);if(v.environment==='chemical')rows.push(['Химическая среда','Подтвердите химическую совместимость оболочки, уплотнений и вводов с конкретными веществами и температурой.','','warn']);if(v.environment==='uv')rows.push(['УФ / открытый воздух','Нужна подтверждённая стойкость оболочки к УФ и погодным воздействиям либо подходящая защита трассы.','','warn']);if(v.environment==='fire')rows.push(['Пожарные требования','Отдельно проверьте требуемый класс реакции на огонь, огнестойкость цепи при пожаре, проходки и противопожарные уплотнения. Эти свойства не взаимозаменяемы.','','warn']);if(v.access==='poor')rows.push(['Обслуживание','Пересмотрите маршрут: оставьте доступ к соединениям, коробкам и креплениям; обеспечьте возможность диагностики и замены без разрушения конструкций.','','warn']);if(v.shield==='unknown'||(sensitive&&v.shield==='unshielded'))rows.push(['Экран','Подтвердите необходимость экрана и его подключение по типу сигнала, частотам помех, схеме уравнивания потенциалов и документации оборудования. Нет универсального правила заземлять экран только с одного или обоих концов.','','warn']);if(v.bond!=='verified')rows.push(['PE / уравнивание потенциалов','До монтажа подтвердите защитное заземление, непрерывность PE и проектное решение для экранов/металлических лотков. Экран не использовать вместо PE.','','warn']);rows.push(['Обязательные проверки перед выпуском','Допустимый ток с поправками; падение напряжения; термическая стойкость при КЗ; защита и автоматическое отключение; радиус изгиба и протяжка; заполнение/механическая нагрузка; пожарные проходки; маркировка и доступность обслуживания.','','warn']);rows.push(['Статус','Это помощник по выбору трассы и монтажный чек-лист, а не нормативное разрешение на прокладку. Расстояния, заполнение, глубина, противопожарные требования и допустимый ток должны проверяться по применимым нормам, проекту и данным изготовителя.','','warn']);rows.push(...CM.methodRows(METHODS.cable_routing_planner));rows.push(...CM.conclusion('preliminary','проверочный лист маршрута: длины, стоимость, нагрев и нормативные расстояния не считаются'));return rows},th:'Инструмент формирует условные рекомендации по назначению кабеля, типу трассы, среде, соседним силовым цепям, пересечениям, экрану и PE. Он не задаёт универсальные расстояния или глубины без выбранного стандарта и условий объекта. Обязательны расчёты допустимого тока, падения напряжения, КЗ, механики, пожарных проходок и местных требований.',t:[[{kind:'analog',route:'tray',nearPower:'yes',parallel:20,cross:'parallel',environment:'normal',access:'good',shield:'unknown',bond:'unverified'},0,'Предпочтительна отдельная трасса от силовых цепей; для аналоговых и низкоуровневых сигналов используйте подходящую витую пару/экранированный или компенсационный кабель.'],[{kind:'vfd',route:'tray',nearPower:'yes',parallel:30,cross:'parallel',environment:'normal',access:'good',shield:'appropriate',bond:'verified'},0,'Используйте предназначенный для выхода ЧРП моторный кабель и прокладывайте его отдельно от измерительных/коммуникационных линий. Следуйте руководству конкретного привода и двигателя.']]}
,{id:'emc_cable_guidance',s:'kip',w:1,n:'ЭМС измерительных линий: подбор прокладки и экранирования',y:'ЭМС экранирование кабель ЧРП частотный преобразователь прокладка заземление измерительная линия рекомендации',m:METHODS.emc_cable_guidance,f:[['source','Источник помехи','vfd','',[['vfd','Частотный преобразователь / ШИМ'],['power','Силовая линия 50/60 Гц'],['radio','Радиочастотный источник']]],['signal','Тип сигнала','analog','',[['analog','Аналоговый 4–20 мА / 0–10 В'],['rtd','RTD / термопара / милливольтовый сигнал'],['digital','Цифровая связь']]],['parallel','Длина параллельной прокладки',30,'м'],['distance','Расстояние до силового кабеля',0.1,'м'],['shield','Экран','both','',[['none','Без экрана'],['one','Заземление экрана с одного конца'],['both','Экран с обоих концов / 360°'],['unknown','Не определено']]],['route','Прокладка','same','',[['same','В одном лотке / трубе'],['separate','Отдельный лоток / разделение'],['cross','Пересечение под прямым углом']]],['bond','Уравнивание потенциалов','good','',[['good','Проверено, низкоимпедансное'],['poor','Сомнительное / длинные тонкие перемычки'],['unknown','Не проверено']]]],fn(v){const rows=[];const high=v.signal==='rtd';if(v.route==='same')rows.push(['Прокладка','Не вести параллельно силовому/выходному кабелю ЧРП в одном канале.','', 'bad']);else if(v.route==='cross')rows.push(['Прокладка','Пересечение под прямым углом обычно уменьшает взаимную связь; минимизируйте длину общего параллельного участка.','','ok']);else rows.push(['Прокладка','Раздельная трасса — предпочтительно. Сохраняйте расстояние и пересматривайте трассу по требованиям изготовителя ЧРП и стандартам объекта.','','ok']);if(v.distance<.2&&v.parallel>10)rows.push(['Разнос трасс','Малое расстояние при длинном параллельном участке повышает риск наводок; увеличьте разнос насколько возможно и проверьте требования производителя.','','warn']);if(v.shield==='none')rows.push(['Экран','Для малых сигналов/аналоговых цепей рассмотрите витую пару и подходящий экран; выбор точки/способа заземления зависит от частотного диапазона, системы уравнивания потенциалов и инструкций изготовителя.','','warn']);else if(v.shield==='one')rows.push(['Экран','Одностороннее подключение может уменьшать низкочастотные петли, но часто хуже для высокочастотных помех ЧРП. Не является универсальным правилом.','','warn']);else rows.push(['Экран','Для высокочастотных помех ЧРП обычно важны низкоимпедансное 360° оконцевание экрана и непрерывность экрана; двустороннее подключение допустимо только при корректном уравнивании потенциалов и проектном решении.','','warn']);if(v.bond!=='good')rows.push(['Уравнивание потенциалов','Проверьте непрерывность PE/уравнивания потенциалов и высокочастотный импеданс соединений; не используйте экран как защитный проводник.','','warn']);if(high)rows.push(['RTD/термопара','Используйте экранированную витую пару/компенсационный кабель нужного типа, правильную компенсацию холодного спая и трассировку вдали от ШИМ; проверьте заземление по проекту.','','ok']);rows.push(['Безопасность и нормативы','Это инженерные рекомендации для предварительного анализа, не гарантия соответствия ЭМС. Приоритет имеют проект, инструкции конкретного ЧРП/датчика, правила электромонтажа и результаты измерений на объекте.','','warn']);rows.push(...CM.methodRows(METHODS.emc_cable_guidance));rows.push(...CM.conclusion('preliminary','инженерные рекомендации: расчётный уровень помехи и требования привода не проверяются'));return rows},th:'Правила трассировки и экранирования зависят от спектра помех, частоты, длины, типа сигнала и схемы уравнивания потенциалов. Для ЧРП важны раздельная прокладка силовых и сигнальных кабелей, короткие низкоимпедансные соединения экрана и PE, корректное 360° оконцевание там, где оно предусмотрено изготовителем.',t:[[{source:'vfd',signal:'analog',parallel:30,distance:.1,shield:'none',route:'same',bond:'poor'},0,'Не вести параллельно силовому/выходному кабелю ЧРП в одном канале.']]}


,{id:'measurement_circuit_design',s:'el',w:1,n:'Измерительная цепь: шунт, делитель, входная нагрузка и линия',show:{I:{field:'mode',in:['shunt','loop']},target:{field:'mode',equals:'shunt'},Rbot:{field:'mode',equals:'divider'},Rin:{field:'mode',in:['divider','loading']},Rtop:{field:'mode',in:['divider','loading']},L:{field:'mode',equals:'loop'},S:{field:'mode',equals:'loop'},mat:{field:'mode',equals:'loop'},Vmin:{field:'mode',equals:'loop'},U:{field:'mode',in:['divider','loading','loop']}},y:'измерительная цепь шунт добавочный резистор делитель напряжения входное сопротивление нагрузка провода падение напряжения ток',f:[['mode','Расчёт','shunt','',[['shunt','Шунт для измерения тока'],['divider','Делитель напряжения'],['loading','Нагрузка входа прибора'],['loop','Падение напряжения токовой петли']]],['I','Ток цепи',1,'А'],['U','Напряжение источника / измеряемое',24,'В'],['target','Целевое напряжение / падение на шунте',0.1,'В'],['Rin','Входное сопротивление прибора',1000000,'Ом'],['Rtop','Верхний резистор делителя',90000,'Ом'],['Rbot','Нижний резистор делителя',10000,'Ом'],['L','Длина линии в одну сторону',100,'м'],['S','Сечение одной жилы',0.75,'мм²'],['mat','Материал проводника','cu','',[['cu','Медь'],['al','Алюминий']]],['Vmin','Минимальное напряжение на нагрузке / запас источника',18,'В']],fn(v){const scheme=String(v.mode||'shunt');
 /* Каждой схеме соответствует свой набор данных: скрытые поля не проверяются
  * и не влияют на результат (п. 4.1 ТЗ). */
 const nums=[];
 if(scheme==='shunt')nums.push(v.I,v.target);
 else if(scheme==='divider')nums.push(v.U,v.Rbot,v.Rin,v.Rtop);
 else if(scheme==='loading')nums.push(v.U,v.Rin,v.Rtop);
 else nums.push(v.I,v.U,v.L,v.S,v.Vmin);
 if(!nums.every(Number.isFinite)||(scheme!=='divider'&&scheme!=='loading'&&v.I<0)||(scheme==='shunt'&&!(v.target>0))||((scheme==='divider'||scheme==='loading')&&(!(v.U>=0)||!(v.Rin>0)||!(v.Rtop>0)||(scheme==='divider'&&!(v.Rbot>0))))||(scheme==='loop'&&(!(v.U>=0)||v.L<0||!(v.S>0))))return[['Ошибка','Ток и длина ≥ 0; сопротивления, сечение и целевое напряжение > 0; все значения конечны','','bad']];const rho=v.mat==='al'?.0282:.01724,Rline=2*rho*v.L/v.S,rows=[];if(v.mode==='shunt'){const R=v.target/v.I;if(v.I<=0)return[['Ошибка','Для расчёта шунта ток должен быть больше нуля','','bad']];rows.push(['Сопротивление шунта',R,'Ом'],['Падение на шунте',v.target,'В'],['Мощность рассеяния шунта',v.I*v.I*R,'Вт'],['Рекомендуемый тепловой запас','подберите номинал по длительной мощности, температуре, точности и охлаждению','','warn'])}else if(v.mode==='divider'){const Rpar=1/(1/v.Rbot+1/v.Rin),Vout=v.U*Rpar/(v.Rtop+Rpar),ideal=v.U*v.Rbot/(v.Rtop+v.Rbot);rows.push(['Выход делителя с учётом входа прибора',Vout,'В'],['Идеальный выход без нагрузки',ideal,'В'],['Ошибка из-за нагрузки входа',ideal!==0?(Vout-ideal)/ideal*100:0,'%'],['Ток делителя',v.U/(v.Rtop+Rpar),'А'])}else if(v.mode==='loading'){const Vload=v.U*v.Rin/(v.Rin+v.Rtop),I=v.U/(v.Rin+v.Rtop);rows.push(['Напряжение на входе прибора',Vload,'В'],['Ток источника',I,'А'],['Доля напряжения, потерянная на выходном сопротивлении источника',100-Vload/v.U*100,'%'])}else{const Vdrop=v.I*Rline,Vload=v.U-Vdrop;rows.push(['Сопротивление двух проводников линии при 20 °C',Rline,'Ом'],['Падение напряжения в линии',Vdrop,'В'],['Напряжение на нагрузке',Vload,'В',Vload>=v.Vmin?'ok':'bad'],['Доля падения напряжения',v.U>0?Vdrop/v.U*100:0,'%',Vload>=v.Vmin?'ok':'bad'])}rows.push(['Оговорка','Для линии использовано удельное сопротивление при 20 °C; нагрев, контакты, входная защита, реактивность и точность компонентов не учтены. В режиме делителя учтено параллельное влияние Rin только на нижнее плечо.','','warn']);return rows},th:'Шунт: Rsh=Ush/I, P=I²Rsh. Делитель: Uout=Uin·(Rbot∥Rin)/(Rtop+Rbot∥Rin). Двухпроводная линия: Rloop=2ρL/S; ΔU=I·Rloop. Для точного проектирования учитывайте допуски резисторов, нагрев, входные токи и допустимую мощность.',t:[[{mode:'shunt',I:1,target:.1},0,.1,.0001],[{mode:'divider',U:10,Rtop:90000,Rbot:10000,Rin:1000000},0,.9910802775,.001]]}
,{id:'pid_closed_loop_sim',adv:["umin","umax","dt","duration"],s:'asu',w:1,n:'ПИД: моделирование первого порядка, насыщение и anti-windup',m:METHODS.pid_closed_loop_sim,y:'ПИД PID моделирование переходный процесс насыщение исполнительный механизм интегральное насыщение anti windup перерегулирование время установления',f:[['K','Усиление объекта',1,''],['tau','Постоянная времени объекта',10,'с'],['delay','Чистое запаздывание (упрощённо)',1,'с'],['kp','Kp регулятора',2,''],['ki','Ki регулятора',0.2,'1/с'],['kd','Kd регулятора',0,'с'],['sp','Задание / ступень',1,'ед.'],['umin','Минимум исполнительного сигнала',0,'ед.'],['umax','Максимум исполнительного сигнала',100,'ед.'],['dt','Шаг моделирования',0.1,'с'],['duration','Длительность моделирования',60,'с']],fn(v){if(![v.K,v.tau,v.delay,v.kp,v.ki,v.kd,v.sp,v.umin,v.umax,v.dt,v.duration].every(Number.isFinite)||v.tau<=0||v.delay<0||v.kp<0||v.ki<0||v.kd<0||v.umax<=v.umin||v.dt<=0||v.duration<=0||v.duration/v.dt>20000)return[['Ошибка','τ, шаг и длительность > 0; задержка и коэффициенты ≥ 0; umax > umin; не более 20 000 шагов','','bad']];let y=0,integ=0,prevE=v.sp,prevY=0,maxY=0,iae=0,sat=0;const hist=[],n=Math.ceil(v.duration/v.dt),delayN=Math.round(v.delay/v.dt),queue=Array(delayN+1).fill(0);for(let i=0;i<n;i++){const t=i*v.dt,e=v.sp-y,der=-(y-prevY)/v.dt;let raw=v.kp*e+integ+v.kd*der,u=Math.max(v.umin,Math.min(v.umax,raw));if(u!==raw)sat++;if(u===raw||((raw>v.umax&&e<0)||(raw<v.umin&&e>0)))integ+=v.ki*e*v.dt;queue.push(u);const ud=queue.shift(),dy=(v.K*ud-y)/v.tau;y+=dy*v.dt;prevY=y;prevE=e;maxY=Math.max(maxY,y);iae+=Math.abs(v.sp-y)*v.dt;if(i===n-1||i%Math.max(1,Math.floor(n/10))===0)hist.push(`${t.toFixed(1)} s: y=${y.toFixed(4)}, u=${u.toFixed(4)}`)}return[['Выход в конце моделирования',y,'ед.'],['Максимальный выход',maxY,'ед.'],['Перерегулирование относительно задания',Math.max(0,(maxY-v.sp)/Math.max(Math.abs(v.sp),1e-12)*100),'%'],['Интеграл абсолютной ошибки IAE',iae,'ед.·с'],['Шаги с насыщением выхода',sat,'шагов из '+n],['Выборочные точки моделирования',hist.join(' | '),''],['Ограничения модели','Упрощённая дискретная модель объекта первого порядка с чистым запаздыванием; derivative по измерению, без шума и фильтра D. Saturation и условный anti-windup показаны как инженерный эксперимент, а не гарантия устойчивости. Реальный привод, направление действия, deadband, скорость изменения и безопасные пределы нужно моделировать отдельно.','','warn'],...CM.methodRows(METHODS.pid_closed_loop_sim),...CM.conclusion('preliminary','учебная модель контура: настройка и устойчивость реального привода не проверяются')]},th:'Модель объекта: dy/dt=(K·u(t−L)−y)/τ. Выход регулятора ограничен [umin, umax]; интегратор замораживается при насыщении, если ошибка продолжает уводить выход в ограничение. Это упрощённый учебный симулятор, не верификация реального контура.',t:[[{K:1,tau:10,delay:0,kp:1,ki:0,kd:0,sp:1,umin:0,umax:10,dt:.1,duration:10},0,.4337,.01]]}

);

const cableSizingTool = T.find(tool => tool.id === 'cable_sizing_full');
cableSizingTool.f.push(['parallelCurrentSharingConfirmed', 'Подтверждаю одинаковые материал, сечение, длину, трассу, оконцевания и равномерное распределение тока', false, '']);
cableSizingTool.show = {
  ...cableSizingTool.show,
  thirdHarmonicPct: { field: 'normProfile', equals: 'iec' },
  parallelCurrentSharingConfirmed: [
    { field: 'normProfile', equals: 'iec' },
    { field: 'parallel', notEquals: '1' },
  ],
};

/* Профиль расчёта инструмента: собственный выбор в карточке или общий профиль
 * из диалога «Нормы». */
function toolProfile(v){
  if (String(v && v.calcMode || '') === 'estimate') return 'estimate';
  const own = String(v && v.normProfile || '');
  if (own) return own;
  const N = (typeof window !== 'undefined' && window.EANormative) || (typeof globalThis !== 'undefined' ? globalThis.EANormative : null);
  return N && N.state && N.state.profile ? String(N.state.profile) : '';
}
/* Набор вариантов поля: инструмент может объявить
 * optionsForField(v, key) — зависимые от ввода варианты,
 * profileOptions[профиль][поле] — варианты для выбранного норматива,
 * и kindOptions[режим][поле] — варианты для выбранного режима расчёта. */
function fieldOptions(tool, v, key, options){
  const dynamic = tool && typeof tool.optionsForField === 'function' ? tool.optionsForField(v, key) : null;
  if (dynamic !== null && dynamic !== undefined) return dynamic;
  const profile = tool && tool.profileOptions && tool.profileOptions[toolProfile(v)];
  if (profile && profile[key]) return profile[key];
  const kindKey = (tool && tool.kindKey) || 'kind';
  const kind = tool && tool.kindOptions && tool.kindOptions[String((v && v[kindKey]) ?? '')];
  return kind && kind[key] ? kind[key] : options;
}
/* Поле, скрытое правилом `show`, не участвует в выбранной формуле или режиме:
 * его значение не проверяется и не блокирует расчёт (п. 4.1 и 4.3 ТЗ). */
function fieldActive(tool, v, key) {
  const spec = tool.show && tool.show[key];
  if (!spec) return true;
  /* Несколько условий: поле показывается, только если выполнены все. */
  if (Array.isArray(spec)) return spec.every(item => fieldSpecActive(tool, v, item));
  return fieldSpecActive(tool, v, spec);
}
/* Проверка одного условия видимости поля. */
function fieldSpecActive(tool, v, spec) {
  if (!spec) return true;
  if (spec.always === false) return false;
  if (spec.field !== undefined) {
    /* Для нормативного профиля действует профиль самого расчёта: свой выбор
     * в карточке инструмента или общий профиль из диалога «Нормы». */
    const raw = spec.field === 'normProfile' ? (String(v && v.calcMode || '') === 'estimate' ? 'iec' : toolProfile(v)) : v[spec.field];
    const actual = String(raw ?? '');
    /* The mode was not chosen explicitly: nothing is hidden, because the
     * calculation then uses the default of the instrument. */
    if (actual === '') return true;
    if (spec.equals !== undefined && actual !== String(spec.equals)) return false;
    if (spec.notEquals !== undefined && actual === String(spec.notEquals)) return false;
    if (spec.in !== undefined && !spec.in.map(String).includes(actual)) return false;
  }
  if (spec.profile !== undefined) {
    /* The rule must follow the profile of this calculation: a per-calculation
     * override is a deliberate change and must not keep another profile's fields. */
    const TP = (typeof window !== 'undefined' && window.EANormativeToolProfiles) || (typeof globalThis !== 'undefined' ? globalThis.EANormativeToolProfiles : null);
    const profile = TP && typeof TP.selectedProfile === 'function' ? TP.selectedProfile(tool, v) : toolProfile(v);
    if (!spec.profile.includes(profile)) return false;
  }
  return true;
}

function cableAutoKValue(mat,ins){
  const material=mat==='al'?'al':'cu',insulation=String(ins||'XLPE').toUpperCase();
  if(insulation==='PVC'||insulation==='MINERAL')return material==='al'?76:115;
  if(insulation==='XLPE'||insulation==='EPR'||insulation==='XLPE/EPR')return material==='al'?94:143;
  return NaN;
}
const ESTIMATE_TABLE_TOOLS=new Set(['bare_round_misc_ampacity_pue','bare_wire_ampacity_pue','busbar','busbar_package_box_pue','busbarcalc','cable_ampacity_correct','cable_catalog','cable_overload_pue','cable_protect','cable_sizing_full','cablebybreaker','cablebydrop','cablebywire','cablemulti','cablesc','conduitfill','contactor_test_iec_60947_4','current_imbalance','earth_electrode_min_pue','emergency_lighting','fire_zone_ip_pue','harmonics_thd','insnorm','kip_channel_error','lightning_protection_screen','load_cell_select','load_cell_verify','loop','luminaire_check','mcb','mccb_calibration_csa_5_16','metrology_error_budget_full','motor_duty_cycle_iec_60034_1','motor_losses_iec_60034_2_2','motor_nec_430','motor_select','motor_temp_rise_iec_60034_1','nec_egc_250_122','overload_relay_iec_60947_4_1','power_quality_check','quick','rtd','scale_verification_check','selectivity_check','spd_check','tc','vfd_filter_select','vl_corona_diameter_pue','vl_earthing_limit_pue','vl_min_section_pue','voltage_imbalance','weighing_scales_r76']);
function fieldStaticActive(tool, v, key) {
  if (!tool) return true;
  const val = v || {};
  if (String(val.calcMode || '') === 'estimate') {
    if (tool.estimate) {
      if (Array.isArray(tool.estimateFields) && !tool.estimateFields.includes(key)) return false;
      if (Array.isArray(tool.estimateAdvanced) && tool.estimateAdvanced.includes(key) && !(tool.advOpen || val.advOpen)) return false;
    } else if (tool.s !== 'faults' && ESTIMATE_TABLE_TOOLS.has(tool.id)) return false;
  }
  if (Array.isArray(tool.adv) && tool.adv.includes(key) && !(tool.advOpen || val.advOpen)) return false;
  if (tool.id === 'phasebalance' && String(val.src || 'manual') === 'lines' && ['I1','I2','I3','cos1','cos2','cos3'].includes(key)) return false;
  if (tool.id === 'cable_sizing_full' && String(val.calcMode || '') !== 'estimate') {
    if (['install','method','variant'].includes(key)) return false;
    const ph = Number(val.ph), ct = String(val.currentType || 'ac');
    if (key === 'currentType' && ph === 3) return false;
    if (key === 'xkm' && ct === 'dc') return false;
    if (['cableRatedVoltage','mineralSheathTempC','mineralBareExposedTouch'].includes(key) && String(val.insulation || '') !== 'MINERAL') return false;
    const profile = toolProfile(val), ns = String(val.normMethod || '');
    const block = ns === 'pue-block-10kv';
    if (['blockGroup','blockChannel','blockVoltageKv','blockDailyLoad','blockParallelDistance'].includes(key)) return block && profile === 'pue';
    if (block && ['group','pueSoilRho','groundSpacing','pueGroupLayout','utilization','pueMinUse','ambientC'].includes(key)) return false;
    const ground = /ground/i.test(ns) || String(val.install || '') === 'ground' || ['D1','D2'].includes(ns);
    const tray = /tray|box/i.test(ns) || String(val.install || '') === 'tray' || ['E','F','G'].includes(ns) || /^(30|31|32|33|34|35)/.test(ns);
    if (['kt','kg'].includes(key) && ['iec','pue','nf'].includes(profile)) return false;
    if (profile !== 'iec') {
      if (['groupLayout','groupSpacing','trayCount','cablesPerTray','trayType','cableArrangement','thirdHarmonicPct','parallelCurrentSharingConfirmed','soilRho'].includes(key)) return false;
      if (['pueSoilRho','groundSpacing','pueMinUse','pueGroupLayout','utilization'].includes(key) && profile !== 'pue') return false;
    } else if (['pueSoilRho','groundSpacing','pueMinUse','pueGroupLayout','utilization'].includes(key)) return false;
    if (profile === 'pue') {
      if (key === 'pueSoilRho' && !ground) return false;
      if (key === 'groundSpacing' && (!ground || Number(val.group || 1) <= 1)) return false;
      if (['pueGroupLayout','utilization'].includes(key)) {
        if (!(tray && Number(val.group || 1) > 1)) return false;
        if (key === 'utilization' && String(val.pueGroupLayout || 'multilayer') !== 'single-layer') return false;
      }
    }
  }
  return true;
}
function fieldApplicable(tool, v, key) {
  return fieldActive(tool, v, key) && fieldStaticActive(tool, v, key);
}
function applicableFields(tool, v) {
  return (tool && Array.isArray(tool.f) ? tool.f : []).filter(field => fieldApplicable(tool, v, field[0]));
}
function inputFieldLabel(tool, key) {
  const def = tool && Array.isArray(tool.f) ? tool.f.find(f => f[0] === key) : null;
  if (tool && tool.id === 'cable_sizing_full' && key === 'normMethod') {
    const N = (typeof window !== 'undefined' && window.EANormative) || (typeof globalThis !== 'undefined' && globalThis.EANormative);
    const cat = N && N.state && typeof N.installationChoices === 'function' ? N.installationChoices(N.state.profile) : null;
    return 'Способ прокладки по ' + (cat && cat.label ? cat.label : 'выбранному нормативу');
  }
  return def ? (def[1] || key) : key;
}
function inputDisplayValue(tool, v, key) {
  const def = tool && Array.isArray(tool.f) ? tool.f.find(f => f[0] === key) : null;
  const value = v ? v[key] : undefined;
  if (tool && tool.id === 'cable_sizing_full' && key === 'normMethod') {
    const raw = value == null ? '' : String(value);
    if (!raw) return 'Способ прокладки не выбран';
    const N = (typeof window !== 'undefined' && window.EANormative) || (typeof globalThis !== 'undefined' && globalThis.EANormative);
    const cat = N && N.state && typeof N.installationChoices === 'function' ? N.installationChoices(N.state.profile) : null;
    const hit = cat && (cat.choices || []).find(q => String(q.id) === raw);
    if (hit) return hit.label;
    const fallback = {'pue-air-single-core':'Табл. {{pue.cableCu.number}}/{{pue.cableAl.number}} — «одножильный кабель в воздухе» (токовая графа 1)','pue-air-two-core':'Табл. {{pue.cableCu.number}}/{{pue.cableAl.number}} — «двухжильный кабель в воздухе» (токовая графа 2)','pue-ground-two-core':'Табл. {{pue.cableCu.number}}/{{pue.cableAl.number}} — «двухжильный кабель в земле» (токовая графа 3)','pue-air-three-core':'Табл. {{pue.cableCu.number}}/{{pue.cableAl.number}} — «трёхжильный кабель в воздухе» (токовая графа 4)','pue-ground-three-core':'Табл. {{pue.cableCu.number}}/{{pue.cableAl.number}} — «трёхжильный кабель в земле» (токовая графа 5)','pue-tray-air':'Кабель в лотке/коробе, однорядно'};
    return fallback[raw] || raw;
  }
  if (tool && tool.id === 'cable_sizing_full' && key === 'k') {
    const raw = String(value == null ? '' : value).trim().toLowerCase();
    if (raw === '' || raw === 'auto' || raw === 'авто') {
      const auto = cableAutoKValue(v && v.mat, v && v.insulation);
      return Number.isFinite(auto) ? `авто (${auto} по материалу и изоляции)` : 'авто';
    }
    return value;
  }
  if (def && typeof def[2] === 'boolean') return value === true || value === 'true' ? 'да' : value === false || value === 'false' ? 'нет' : value == null || value === '' ? '—' : String(value);
  const op = def ? def[4] : null;
  let options = Array.isArray(op) ? op : null;
  const dynamic = fieldOptions(tool, v || {}, key, options);
  if (Array.isArray(dynamic)) options = dynamic;
  if (Array.isArray(options)) {
    const hit = options.find(o => String(o[0]) === String(value));
    if (hit) return hit[1];
  }
  if (value == null || value === '') return '—';
  if (typeof value === 'number' && !Number.isFinite(value)) return '—';
  return value;
}

// Справочник обмотчика подключается до защитных обёрток: его инструменты
// должны получить общую защиту от NaN/Infinity и общие строки нормативных ссылок.
// В браузере модуль уже загружен тегом <script> до core2.js.
if (typeof module !== 'undefined' && typeof require === 'function') require('./motor-catalog.js');
// Кабельный каталог подключается так же до защитных обёрток. Данные каталога
// (около 7 МБ) модуль читает лениво при первом обращении, поэтому реестр
// инструментов грузится без них.
if (typeof module !== 'undefined' && typeof require === 'function') require('./cable-catalog-panel.js');
// Справочник трансформаторов: регистрация инструмента до защитных обёрток.
if (typeof module !== 'undefined' && typeof require === 'function') require('./transformer-catalog-panel.js');
// Каталог ЧРП: регистрация инструмента до защитных обёрток.
if (typeof module !== 'undefined' && typeof require === 'function') require('./vfd-catalog-panel.js');
// Каталог периферии ЧРП.
if (typeof module !== 'undefined' && typeof require === 'function') require('./vfd-accessories-panel.js');

const CABLE_SIZING_ROW_SPECS=[
 {label:'Норматив для расчёта',kind:'result',code:'cable.sizing.profile'},
 {label:'Статус',kind:'result',code:'cable.sizing.profile_status'},
 {label:'Что сделать',kind:'note',code:'cable.note.profile_unsupported_next'},
 {label:'Ошибка ввода',kind:'error',code:'cable.sizing.error_input'},
 {label:'Проверка исходных данных',kind:'note',code:'cable.note.input_check'},
 {label:'Выбранный способ прокладки по нормативу',kind:'result',code:'cable.sizing.method'},
 {label:'Выбранный вариант прокладки IEC',kind:'result',code:'cable.sizing.iec_variant'},
 {label:'Применённый метод IEC',kind:'result',code:'cable.sizing.iec_method'},
 {label:'Активный нормативный профиль',kind:'result',code:'cable.sizing.profile_id'},
 {label:'Коэффициент k для термической проверки',kind:'result',code:'cable.sizing.k'},
 {label:'Источник k',kind:'source',code:'cable.source.k'},
 {label:'Статус данных',kind:'note',code:'cable.note.extra_data_status'},
 {match:/^Поправка температуры по /,kind:'result',code:'cable.sizing.temperature_factor'},
 {label:'Пояснение к температурной поправке ПУЭ',kind:'result',code:'cable.sizing.temperature_explanation'},
 {match:/^Поправка группировки по /,kind:'result',code:'cable.sizing.grouping_factor'},
 {match:/^Поправка теплового сопротивления грунта/,kind:'result',code:'cable.sizing.soil_factor'},
 {label:'Коэффициент режима прокладки k1 (NF C 15-100 табл. 52G)',kind:'result',code:'cable.sizing.nf_k1'},
 {label:'Источник матрицы коэффициентов',kind:'source',code:'cable.source.coefficient_matrix'},
 {label:'Причина ограничения',kind:'limitation',code:'cable.limitation.correction_reason',extra:{limitationText:'длительно допустимый ток не подтверждён'}},
 {label:'Прочий коэффициент пользователя',kind:'result',code:'cable.sizing.other_factor'},
 {label:'Гармоники / IEC Table E.52.1',kind:'result',code:'cable.sizing.harmonic_factor'},
 {label:'Поправочные коэффициенты (пользовательские)',kind:'note',code:'cable.note.user_coefficients'},
 {label:'Итоговый коэффициент',kind:'result',code:'cable.sizing.total_factor'},
 {label:'Параллельные проводники на фазу',kind:'result',code:'cable.sizing.parallel_count'},
 {label:'Условия параллельных проводников',kind:'assumption',code:'cable.assumption.parallel_sharing'},
 {label:'Расчётный ток на один параллельный проводник',kind:'result',code:'cable.sizing.parallel_current'},
 {label:'Минимальное сечение по расчёту',kind:'result',code:'cable.sizing.selected_section'},
 {label:'Базовый допустимый ток цепи/кабеля по таблице',kind:'result',code:'cable.sizing.base_current'},
 {label:'Допустимый ток после коэффициентов и параллельных жил',kind:'result',code:'cable.sizing.allowed_current'},
 {label:'Расчётное падение напряжения',kind:'result',code:'cable.sizing.voltage_drop'},
 {label:'Модель падения напряжения',kind:'result',code:'cable.sizing.voltage_drop_model'},
 {label:'Температурные базы проверок',kind:'result',code:'cable.sizing.temperature_bases'},
 {label:'Принятое реактивное сопротивление X (ввод)',kind:'result',code:'cable.sizing.reactance_input'},
 {label:'Термическая стойкость I·√t ≤ k·S·n',kind:'result',code:'cable.sizing.thermal_check'},
 {label:'Минимальное сечение по длительно допустимому току',kind:'result',code:'cable.sizing.min_ampacity_section'},
 {label:'Минимальное сечение по падению напряжения',kind:'result',code:'cable.sizing.min_drop_section'},
 {label:'Минимальное сечение по термической стойкости КЗ',kind:'result',code:'cable.sizing.min_thermal_section'},
 {label:'Причина выбора сечения',kind:'result',code:'cable.sizing.selection_reason'},
 {label:'Сухой расчёт',kind:'note',code:'cable.note.dry_summary'},
 {label:'Подбор сечения',kind:'result',code:'cable.sizing.selection'},
 {label:'Предварительное сечение без таблицы допустимого тока',kind:'result',code:'cable.sizing.preliminary_without_table'},
 {label:'Падение напряжения (предварительно)',kind:'result',code:'cable.sizing.preliminary_drop'},
 {label:'Проверка допустимого тока',kind:'limitation',code:'cable.limitation.ampacity_unconfirmed',extra:{limitationText:'длительно допустимый ток не подтверждён'}},
 {label:'Близкие варианты каталога IEC',kind:'note',code:'cable.note.iec_alternatives'},
 {label:'Ближайшие варианты в активной норме',kind:'note',code:'cable.note.profile_alternatives'},
 {label:'Статус термической проверки',kind:'limitation',code:'thermal.limitation.not_checked',extra:{limitationText:'термическая стойкость не проверена (ток КЗ не задан)'}}
];
const ROW_SPECS_BY_TOOL={cable_sizing_full:CABLE_SIZING_ROW_SPECS};

// Общая защита реестра: ни один инструмент не должен передавать NaN/Infinity в UI.
// При ошибке не показываем частичный расчёт как результат; возвращаем диагностическое сообщение.
for (const tool of T) {
  if (!tool || typeof tool.fn !== 'function' || tool.__finiteGuard) continue;
  const original = tool.fn;
  tool.fn = function guardedCalculation(v = {}) {
    // Validate shared schema before entering individual formula branches. This catches
    // non-finite/extreme numeric inputs and invalid enum values even when a formula
    // would otherwise ignore that field in the currently selected mode.
    for (const field of (tool.f || [])) {
      const key = field[0], label = field[1], defaultValue = field[2];
      const options = fieldOptions(tool, v, key, field[4]);
      /* Скрытое поле не участвует в расчёте: некорректное значение в нём
       * не должно блокировать результат (п. 4.1 ТЗ). */
      if (!fieldActive(tool, v, key)) continue;
      if (Array.isArray(options) && options.length > 1 && options.some(option => String(option[0]) === String(defaultValue)) && !(tool.id === 'cable_sizing_full' && ['normMethod','variant'].includes(key)) && !(tool.id === 'bare_wire_ampacity_pue' && String(v.normProfile) === 'iec') && v[key] !== undefined &&
          !options.some(option => String(option[0]) === String(v[key]))) {
        return [ROW.error('Ошибка ввода', `Недопустимое значение поля «${label}». Выберите значение из списка.`, '', 'input.error.invalid_option')];
      }
      if (typeof defaultValue === 'number' && Object.prototype.hasOwnProperty.call(v, key)) {
        const value = v[key];
        if (value === null || value === undefined || value === '' || (typeof value === 'string' && value.trim() === '')) {
          return [ROW.error('Ошибка ввода', `Поле «${label}» не заполнено. Введите число.`, '', 'input.error.required')];
        }
        if (typeof value === 'number' && (!Number.isFinite(value) || (Math.abs(value) > 1e100))) {
          return [ROW.error('Ошибка ввода', `Поле «${label}» содержит нечисловое, бесконечное или чрезмерно большое значение. Проверьте число и единицу измерения.`, '', 'input.error.invalid_number')];
        }
      }
    }
    const hiddenFields = (tool.f || []).filter(field => !fieldActive(tool, v, field[0]));
    const calculationInput = hiddenFields.length ? { ...v } : v;
    for (const [key, , defaultValue] of hiddenFields) calculationInput[key] = defaultValue;
    if (tool.id === 'cable_sizing_full' && toolProfile(calculationInput) === 'iec' && Number(calculationInput.parallel) > 1 &&
        calculationInput.parallelCurrentSharingConfirmed !== true && calculationInput.parallelCurrentSharingConfirmed !== 'true') {
      return [ROW.error('IEC-подбор параллельных кабелей', 'Расчёт остановлен: подтвердите одинаковые материал, сечение, длину, трассу, оконцевания и равномерное распределение тока. Геометрия должна соответствовать выбранным таблицам IEC; взаимный нагрев и расстояния всё равно требуют отдельной проверки.', '', 'cable.error.parallel_confirmation')];
    }
    let rows;
    try {
      rows = original(calculationInput);
      if (ROW_SPECS_BY_TOOL[tool.id]) rows = ROW.tag(rows, ROW_SPECS_BY_TOOL[tool.id]);
    } catch (_) {
      return [
        ROW.error('Расчёт остановлен', 'Внутренняя ошибка вычисления. Результат не сформирован; проверьте выбранный режим и исходные данные.', '', 'runtime.error.internal'),
        ROW.note('Следующий шаг', 'Проверьте, что все обязательные поля заполнены, выбраны допустимые варианты и единицы измерения согласованы.', '', 'runtime.note.next_step')
      ];
    }
    if (!Array.isArray(rows)) {
      return [ROW.error('Расчёт остановлен', 'Инструмент вернул результат в неподдерживаемом формате. Результат не сформирован.', '', 'runtime.error.invalid_format')];
    }
    const badRow = rows.find(row => Array.isArray(row) && (
      (typeof row[1] === 'number' && (!Number.isFinite(row[1]) || Math.abs(row[1]) > 1e100)) ||
      (typeof row[1] === 'string' && /(?:^|[^\w])(?:NaN|Infinity|-Infinity)(?:$|[^\w])/.test(row[1]))
    ));
    if (!badRow) return rows;
    const zeroFields = (tool.f || []).filter(f => {
      const value = v[f[0]];
      return typeof value === 'number' && value === 0;
    }).map(f => f[1]);
    const diagnosis = zeroFields.length
      ? `Поля с нулевым значением, которые стоит проверить на деление: ${zeroFields.join('; ')}.`
      : 'Нулевые поля не обнаружены. Возможна некорректная комбинация исходных данных или ошибка формулы; результат скрыт, чтобы не показывать ложное значение.';
    return [
      ROW.error('Расчёт не выполнен', 'Получено неопределённое числовое значение. Частичный результат скрыт и не должен использоваться для инженерного решения.', '', 'runtime.error.nonfinite'),
      ROW.note('Проверка исходных данных', diagnosis, '', 'runtime.note.diagnosis')
    ];
  };
  Object.defineProperty(tool, '__finiteGuard', { value: true, enumerable: false });
}

// Normative table links: append computed standard-reference rows (ПУЭ k, PE section, disconnection time, c factor, ...).
for (const tool of T) {
  const base = tool.fn;
  if (typeof base !== 'function' || tool.__tableLinks) continue;
  Object.defineProperty(tool, '__tableLinks', { value: true, enumerable: false });
  tool.fn = function (v) {
    const r = base.apply(this, arguments);
    if (v && v.calcMode === 'estimate') return r;
    try {
      const L = typeof globalThis !== 'undefined' && globalThis.EANormativeLinks;
      if (L && Array.isArray(r) && !r.some(x => x && x[3] === 'bad' && /^(Ошибка|Расчёт не выполнен)/.test(String(x[0])))) {
        const x = L.extraRows(tool.id, v, r);
        if (x && x.length) return r.concat(x);
      }
    } catch (e) { /* reference rows are optional */ }
    return r;
  };
}
const temperatureCorrectionTool=T.find(tool=>tool.id==='resistance_temperature_correction');
/* Строки-предостережения добавляются перед строкой «Заключение», чтобы
 * заключение всегда оставалось последним результатом расчёта. */
const insertBeforeConclusion=function(rows,row){
  const index=rows.findIndex(function(item){ return Array.isArray(item)&&item[0]==='Заключение'; });
  if(index<0)rows.push(row);else rows.splice(index,0,row);
  return rows;
};if(temperatureCorrectionTool){temperatureCorrectionTool.th='Выберите ориентировочный TCR из справочного списка, используйте сохранённую модель библиотеки или введите материал и коэффициент вручную. Справочные значения помечены как предварительные: диапазон и точная марка источником не подтверждены. Линейная, полиномиальная и табличная модели из локальной библиотеки требуют проверки источника и применимости; экстраполяция табличной модели запрещена.';const materialField=temperatureCorrectionTool.f.find(field=>field[0]==='material');if(materialField)materialField[1]='Материал / марка (ручной ввод)'}
const temperatureTcrTool=T.find(tool=>tool.id==='resistance_tcr_two_point');
if(temperatureTcrTool){const materialField=temperatureTcrTool.f.find(field=>field[0]==='material');if(materialField&&Array.isArray(materialField[3])){materialField[4]=materialField[3];materialField[3]=''}}
if(temperatureTcrTool){temperatureTcrTool.n='Экспериментальный TCR: две точки и регрессия';temperatureTcrTool.th='Встроенный расчёт по двум точкам даёт коэффициент без проверки линейности и статистической оценки. Материал, прибор, условия и метод измерения можно указать для протокола, но они не обязательны для расчёта по введённым точкам. Дополнительная таблица позволяет выполнить регрессию минимум по трём включённым точкам, сохранить исключённые точки с причинами, проверить остатки/R² и экспортировать график и протокол.';const materialField=temperatureTcrTool.f.find(field=>field[0]==='material'),sourceField=temperatureTcrTool.f.find(field=>field[0]==='source');if(materialField)materialField[1]='Материал / образец (необязательно)';if(sourceField)sourceField[1]='Методика / источник (необязательно)';const calculate=temperatureTcrTool.fn;temperatureTcrTool.fn=function(v){const input=v||{};const missingMaterial=!String(input.material||'').trim(),missingSource=!String(input.source||'').trim();const rows=calculate(input);if(missingMaterial)insertBeforeConclusion(rows,['Материал образца','Не указан; коэффициент рассчитан только по введённым точкам','','warn']);if(missingSource)insertBeforeConclusion(rows,['Условия и методика','Не указаны; при необходимости внесите их в протокол для воспроизводимости','','warn']);return rows}}
const windingTemperatureTool=T.find(tool=>tool.id==='winding_temperature_resistance');
if(windingTemperatureTool){windingTemperatureTool.th='Встроенная формула оценивает среднюю температуру проводника, не hotspot. Материал можно выбрать из списка, а K — ввести вручную или выбрать типовое предварительное значение для меди/алюминия. Укажите источник константы или методику, если они известны; это поле не блокирует расчёт. Дополнительная панель позволяет вводить отдельные результаты фаз и точки охлаждения; экспоненциальная экстраполяция требует минимум четырёх пригодных измерений на фазу и сопровождается предупреждением о неоценённой неопределённости.';const materialField=windingTemperatureTool.f.find(field=>field[0]==='material'),sourceField=windingTemperatureTool.f.find(field=>field[0]==='source');if(materialField)materialField[1]='Материал / тип обмотки (выбор или ручной ввод)';if(sourceField)sourceField[1]='Источник константы / методика (необязательно)';const calculate=windingTemperatureTool.fn;windingTemperatureTool.fn=function(v){const input=v||{};const missingMaterial=!String(input.material||'').trim(),missingSource=!String(input.source||'').trim();const rows=calculate(input);if(missingMaterial)insertBeforeConclusion(rows,['Материал обмотки','Не указан; проверьте применимость K к материалу','','warn']);if(missingSource)insertBeforeConclusion(rows,['Источник константы K','Не указан; подтвердите значение по принятой методике или документации','','warn']);return rows}}
if(windingTemperatureTool){const materialField=windingTemperatureTool.f.find(field=>field[0]==='material'),sourceField=windingTemperatureTool.f.find(field=>field[0]==='source');if(materialField&&Array.isArray(materialField[4]))materialField[4].unshift(['','— не указано —']);if(sourceField&&Array.isArray(sourceField[4]))sourceField[4].unshift(['','— не указано —']);}
// RS-485 / Modbus RTU: тайминг и бюджет шины (расчёт без обмена с оборудованием)
T.push({id:'rs485_modbus_timing',s:'asu',w:30,n:'RS-485 / Modbus RTU: тайминг и бюджет шины',
 y:'rs-485 modbus rtu шина тайминг бюджет шины время ответа тайм-аут длина скорость передачи baud терминаторы число устройств unit load нагрузка шины',
 m:METHODS.rs485_modbus_timing,
 f:[['mode','Режим расчёта','timing','',[['timing','Тайминг и бюджет опроса'],['physical','Пределы физического слоя']]],
  ['baud','Скорость передачи, Бод',9600,'',[['9600','9 600'],['19200','19 200'],['38400','38 400'],['57600','57 600'],['115200','115 200']]],
  ['framing','Формат кадра (бит на символ)','8N1','',[['8N1','8N1 — 10 бит на символ'],['8E1','8E1 — 11 бит (чётность)'],['8O1','8O1 — 11 бит (нечётность)'],['8N2','8N2 — 11 бит (два стоп-бита)']]],
  ['devices','Устройств на шине (включая ведущее)',10,'шт'],
  ['registers','Регистров в одном ответе',2,'шт'],
  ['respTime','Время ответа устройства, мс',20,'мс'],
  ['timeout','Тайм-аут ответа ведущего, мс',1000,'мс'],
  ['length','Длина шины, м',100,'м'],
  ['ul','Единичная нагрузка приёмника, UL',1,''],
  ['ulFail','Единичных нагрузок fail-safe приёмников',0,'']],
 show:{registers:{field:'mode',equals:'timing'},respTime:{field:'mode',equals:'timing'},timeout:{field:'mode',equals:'timing'},framing:{field:'mode',equals:'timing'},length:{field:'mode',equals:'physical'},ul:{field:'mode',equals:'physical'},ulFail:{field:'mode',equals:'physical'}},
 fn(v){
  const mode=String(v.mode||'timing');
  if(!['timing','physical'].includes(mode))return[['Ошибка ввода','Неизвестный режим расчёта.','','bad'],...CM.conclusion('missing','неизвестный режим расчёта')];
  const baud=Number(v.baud),devices=Number(v.devices);
  const framingBits={'8N1':10,'8E1':11,'8O1':11,'8N2':11};
  const bits=Number(framingBits[String(v.framing||'8N1')]);
  if(!Number.isFinite(baud)||baud<=0||baud>1e7)return[['Ошибка ввода','Скорость передачи должна быть положительным числом.','','bad'],...CM.conclusion('missing','не задана скорость передачи')];
  if(!Number.isFinite(devices)||devices<1||devices>1000)return[['Ошибка ввода','Число устройств на шине должно быть от 1 до 1000.','','bad'],...CM.conclusion('missing','не задано число устройств на шине')];
  if(!bits)return[['Ошибка ввода','Формат кадра не распознан.','','bad'],...CM.conclusion('missing','не задан формат кадра')];
  const length=Number(v.length),ul=Number(v.ul),ulFail=Number(v.ulFail);
  const registers=Number(v.registers),respMs=Number(v.respTime),timeoutMs=Number(v.timeout);
  if(mode==='physical'&&(!Number.isFinite(length)||length<0||length>1e5||!Number.isFinite(ul)||ul<=0||ul>1e3||!Number.isFinite(ulFail)||ulFail<0||ulFail>1e3))return[['Ошибка ввода','Длина шины (до 100 000 м) и единичные нагрузки (UL до 1000) должны быть числами в допустимом диапазоне.','','bad'],...CM.conclusion('missing','не заданы длина шины и единичные нагрузки')];
  if(mode==='timing'&&(!Number.isFinite(registers)||registers<1||registers>125))return[['Ошибка ввода','Число регистров в ответе должно быть от 1 до 125.','','bad'],...CM.conclusion('missing','не задано число регистров в ответе')];
  if(mode==='timing'&&(!Number.isFinite(respMs)||respMs<0||respMs>1e6||!Number.isFinite(timeoutMs)||timeoutMs<=0||timeoutMs>1e6))return[['Ошибка ввода','Время ответа и тайм-аут должны быть числами от 0 до 1 000 000 мс.','','bad'],...CM.conclusion('missing','не заданы время ответа и тайм-аут')];
  const rows=[];
  const tChar=bits/baud,t15=1.5*tChar,t35=3.5*tChar;
  if(mode==='timing'){
    const requestTime=8*bits/baud;
    const responseTime=(5+2*registers)*bits/baud;
    /* Время ответа устройства отсчитывается от конца запроса и включает обязательную
     * паузу 3,5 символа перед началом ответа, поэтому она не добавляется повторно. */
    const minResponse=respMs/1000+responseTime;
    const cycle=devices*(requestTime+respMs/1000+responseTime+t35);
    rows.push(['Длительность символа',tChar*1e6,'мкс']);
    rows.push(['Интервал t1,5 между символами',t15*1e6,'мкс']);
    rows.push(['Интервал t3,5 между кадрами',t35*1e6,'мкс']);
    rows.push(['Время кадра запроса',requestTime*1e6,'мкс']);
    rows.push(['Время кадра ответа',responseTime*1e6,'мкс']);
    rows.push(['Минимальный тайм-аут ответа',minResponse*1e3,'мс']);
    rows.push(['Цикл опроса всех устройств',cycle*1e3,'мс']);
    rows.push(['Частота опроса',1/cycle,'Гц']);
    rows.push(...CM.methodRows(METHODS.rs485_modbus_timing));
    const respOk=respMs/1000>=t35;
    rows.push(['Пауза перед ответом устройства',respMs,'мс',respOk?'ok':'bad']);
    const timeoutOk=timeoutMs>=minResponse*1e3;
    rows.push(['Тайм-аут ведущего',timeoutMs,'мс',timeoutOk?'ok':'bad']);
    if(!respOk)rows.push(['Ограничение по Modbus RTU','Устройство не должно начинать ответ раньше чем через 3,5 символа после конца запроса.','','bad']);
    if(!timeoutOk)rows.push(['Ограничение по тайм-ауту','Тайм-аут ведущего меньше минимально необходимого: время ответа устройства плюс кадр ответа и пауза между кадрами.','','bad']);
    rows.push(...CM.conclusion(respOk&&timeoutOk?'ok':'fail',respOk&&timeoutOk?'тайминг шины согласован с тайм-аутом ведущего':'параметры тайминга не согласованы'));
    return rows;
  }
  const limitRate=1e8/baud;
  const lengthMax=Math.min(1200,limitRate);
  const devicesMax=Math.floor((32-20*ulFail)/ul);
  rows.push(['Предел длины по скорости (10⁸ / скорость)',limitRate,'м']);
    rows.push(['Предельная длина шины',lengthMax,'м']);
  rows.push(['Предельное число единичных нагрузок',devicesMax,'шт']);
  rows.push(...CM.methodRows(METHODS.rs485_modbus_timing));
  const lengthOk=length<=lengthMax;
  rows.push(['Длина шины',length,'м',lengthOk?'ok':'bad']);
  const devicesOk=devices<=devicesMax;
  rows.push(['Устройств на шине',devices,'шт',devicesOk?'ok':'bad']);
  if(!lengthOk)rows.push(['Ограничение по длине','Длина шины превышает предел для выбранной скорости передачи.','','bad']);
  if(!devicesOk)rows.push(['Ограничение по нагрузке','Число устройств превышает предел по единичным нагрузкам приёмников.','','bad']);
  rows.push(['Терминаторы','Рекомендуется согласование 120 Ω на обоих концах шины и опорные точки только на концах.','','warn']);
  rows.push(...CM.conclusion(lengthOk&&devicesOk?'ok':'fail',lengthOk&&devicesOk?'длина и нагрузка шины укладываются в пределы':'длина или нагрузка шины превышает пределы'));
  return rows;
 },
th:'Расчёт тайминга и бюджета шины RS-485 с протоколом Modbus RTU. Инструмент считает только: обмена с оборудованием он не выполняет.',
  t:[[{baud:9600,devices:10,registers:2,respTime:20,timeout:1000},0,1041.6666666666667,1e-6],[{baud:115200,devices:10,registers:2,respTime:20,timeout:1000},0,86.80555555555556,1e-6],[{mode:'physical',baud:9600,devices:10,length:100,ul:1,ulFail:0},0,10416.666666666666,1e-6]]});
// RS-485: типичные параметры кабелей (справочные значения, уточнять по паспорту изготовителя)
const RS485_CABLE_TYPES = {
  twisted_pair: { z0: 120, cPerM: 42, rLoopPerM: 0.17 },
  cat5e:        { z0: 100, cPerM: 52, rLoopPerM: 0.17 },
  cat6:         { z0: 100, cPerM: 45, rLoopPerM: 0.14 }
};

T.push({id:'rs485_termination',s:'asu',w:40,n:'RS-485: расчёт терминаторов (R/C)',y:'R-терминатор, Ω; C-терминатор, пФ; длина кабеля, м; тип кабеля; мощность терминатора, Вт',
  m:METHODS.rs485_termination,
  f:[['cable_type','Тип кабеля','twisted_pair','',[['twisted_pair','Витая пара (RS-485)'],['cat5e','Cat5e'],['cat6','Cat6'],['custom','Свой тип (вручную)']]],
  ['length','Длина кабеля, м',100,'м'],
  ['z0','Характеристическое сопротивление Z0, Ω',120,'Ω'],
  ['c_per_meter','Удельная емкость C\' (пФ/м)',50,'пФ/м'],
  ['r_loop_per_m','Погонное сопротивление петли R\' (Ом/м)',0.17,'Ом/м'],
  ['term_type','Тип терминатора','R','',[['R','R-терминатор (120 Ω)'],['RC','RC-терминатор (R + C)']]]],
  show:{z0:{field:'cable_type',equals:'custom'},c_per_meter:{field:'term_type',equals:'RC'},r_loop_per_m:{field:'cable_type',equals:'custom'}},
  fn(v){
    const cableType=String(v.cable_type||'twisted_pair'),termType=String(v.term_type||'R');
    if(!['twisted_pair','cat5e','cat6','custom'].includes(cableType))return[['Ошибка ввода','Неизвестный тип кабеля RS-485. Выберите значение из списка.','','bad'],...CM.conclusion('missing','неизвестный тип кабеля')];
    if(!['R','RC'].includes(termType))return[['Ошибка ввода','Неизвестный тип терминатора. Выберите значение из списка.','','bad'],...CM.conclusion('missing','неизвестный тип терминатора')];
    const length=Number(v.length??0);
    const cable=cableType in RS485_CABLE_TYPES?RS485_CABLE_TYPES[cableType]:null;
    const z0=cable?cable.z0:Number(v.z0??120);
    const cPerM=cable?cable.cPerM:Number(v.c_per_meter??50);
    const rLoop=cable?cable.rLoopPerM:Number(v.r_loop_per_m??0);
    if(!Number.isFinite(length)||length<0||length>1e5)return[['Ошибка ввода','Длина кабеля должна быть числом от 0 до 100 000 м.','','bad'],...CM.conclusion('missing','длина кабеля вне допустимого диапазона')];
    if(!Number.isFinite(z0)||z0<=0||z0>500)return[['Ошибка ввода','Характеристическое сопротивление Z0 должно быть от 1 до 500 Ω.','','bad'],...CM.conclusion('missing','не задано Z0')];
    if(!Number.isFinite(cPerM)||cPerM<=0||cPerM>500)return[['Ошибка ввода','Удельная емкость C\' должна быть положительным числом.','','bad'],...CM.conclusion('missing','не задана удельная емкость')];
    const rows=[];
    if(cable){
      rows.push(['Параметры кабеля (по типу)',cableType,'','']);
      rows.push(['Z0 кабеля',z0,'Ω','']);
      rows.push(['Удельная емкость C\' кабеля',cPerM,'пФ/м','']);
      rows.push(['Погонное сопротивление петли R\'',cable.rLoopPerM,'Ом/м','']);
    }
    const Rloop=rLoop>0?rLoop*length:null;
    if(termType==='R'){
      const r=z0===120?120:z0;
      rows.push(['Тип терминатора','R-терминатор (120 Ω)','','']);
      rows.push(['Длина кабеля L',length,'м','']);
      rows.push(['Характеристическое сопротивление Z0',z0,'Ω','']);
      rows.push(['Сопротивление терминатора R',r,'Ω','']);
      rows.push(['Ёмкость терминатора C','—','пФ','']);
      const p=25/r;
      rows.push(['Мощность терминатора P (при 5 В)',p,'Вт','']);
      rows.push(['Мощность двух терминаторов',2*p,'Вт','']);
      rows.push(['Рекомендация по кабелю','Для витой пары с Z0 = 120 Ω применяйте R = 120 Ω на обоих концах шины.','','ok']);
      rows.push(...CM.methodRows(METHODS.rs485_termination));
      const rOk2=Math.abs(r-z0)<1e-9;
      rows.push(...CM.conclusion(rOk2?'ok':'warn',rOk2?'R = Z0: терминатор согласован с линией':'R ≠ Z0: проверьте согласование'));
      return rows;
    }
    const rc_r=z0;
    const c=Math.max(0.1,length*cPerM/10);
    const p=25/rc_r;
    rows.push(['Тип терминатора','RC-терминатор (R + C)','','']);
    rows.push(['Длина кабеля L',length,'м','']);
    rows.push(['Характеристическое сопротивление Z0',rc_r,'Ω','']);
    rows.push(['Удельная емкость C\' кабеля',cPerM,'пФ/м','']);
    rows.push(['Сопротивление терминатора R',rc_r,'Ω','']);
    rows.push(['Ёмкость терминатора C',c,'пФ','']);
    if(Rloop!=null){
      rows.push(['Сопротивление петли кабеля',Rloop,'Ом','']);
    }
    rows.push(['Мощность терминатора P (при 5 В)',p,'Вт','']);
    rows.push(['Мощность двух терминаторов',2*p,'Вт','']);
    rows.push(['Примечание','RC-терминатор снижает постоянный ток через терминатор, но C рассчитывается по длине и удельной емкости кабеля.','','warn']);
    rows.push(...CM.methodRows(METHODS.rs485_termination));
    const rOk2=Math.abs(rc_r-z0)<1e-9;
    rows.push(...CM.conclusion(rOk2?'ok':'warn',rOk2?'R = Z0, C рассчитана по длине кабеля':'проверьте R = Z0'));
    return rows;
  },
  th:'Расчёт терминаторов RS-485 по ТИА/EIA-485-A: R = Z0 (обычно 120 Ω), C определяется по длине кабеля и удельной емкости кабеля.',
  t:[[{length:100,z0:120,c_per_meter:50,term_type:'R'},7,120,1e-9],[{length:100,z0:120,c_per_meter:50,term_type:'RC'},8,120,1e-9]]});
function cyclicE1(x){
 if(!(x>0)||!Number.isFinite(x))return NaN;
 if(x<1e-5)return -0.5772156649015329-Math.log(x)+x;
 if(x<1){
  let sum=-0.5772156649015329-Math.log(x),term=1;
  for(let n=1;n<500;n++){term*=-x/n;const add=-term/n;sum+=add;if(Math.abs(add)<1e-16*Math.max(1,Math.abs(sum)))break;}
  return sum;
 }
 let b=x+1,c=1e300,d=1/b,h=d;
 for(let i=1;i<500;i++){const a=-i*i;b+=2;d=1/(a*d+b);c=b+a/c;const del=c*d;h*=del;if(Math.abs(del-1)<1e-15)break;}
 return h*Math.exp(-x);
}
// ПУЭ {{pue.overloadEmergency.number}} — допустимая перегрузка в послеаварийном режиме для тех же кабелей
T.push({id:'cable_overload_pue',adv:["voltageClass","serviceLife","restLoad","regimeDays","iecTask","iecIb","iecIn","iecIz","iecDevice","iecI2","cycleVoltage","cycleGroup","cycleCase","mu","cycleCurrents","Wloss","T4","thetaInf","De","L","delta","groupN","groupSpacing","rhoT","emIr","emI1","emR1","emRR","emRmax","emThetaRt","emThetaInf","emR"],s:'cab',w:1,n:'Перегрузка кабеля: кратковременная и послеаварийная',
 y:'перегрузка кабеля бумажная пропитанная изоляция пуэ {{pue.overloadShort.number}} {{pue.overloadEmergency.number}} кратковременная послеаварийная допустимая перегрузка отношение к номинальному циклическая нагрузка циклический фактор IEC 60853 коэффициент загрузки потерь',
 m:METHODS.cable_overload_pue,
 f:[['kind','Тип перегрузки','short','',[['short','Кратковременная перегрузка (табл. {{pue.overloadShort.number}})'],['emergency','Послеаварийная перегрузка (табл. {{pue.overloadEmergency.number}})']]],
  ['insulation','Тип изоляции кабеля','paper','',[['paper','Бумажная пропитанная (в области табл. {{pue.overloadShort.number}} и {{pue.overloadEmergency.number}})'],['pe','Полиэтиленовая (п. {{pue.cableCu.number}}: до 10 % номинального)'],['pvc','Поливинилхлоридная (п. {{pue.cableCu.number}}: до 15 % номинального)']]],
  ['place','Способ прокладки','ground','',[['ground','В земле'],['air','В воздухе'],['pipe','В трубах (в земле)']]],
  ['base','Коэффициент предварительной нагрузки','0.6','',[['0.6','0,6'],['0.8','0,8']]],
  ['t','Длительность перегрузки, ч','0.5','',[['0.5','0,5 ч'],['1','1 ч'],['3','3 ч'],['6','6 ч']]],
  ['mode','Режим расчёта','ratio','',[['ratio','Только допустимое отношение'],['check','Проверка фактической перегрузки']]],
  ['voltageClass','Класс напряжения кабельной линии (ПУЭ)','upTo10','',[['upTo10','До 10 кВ включительно'],['20-35','20–35 кВ — перегрузка не допускается']]],
  ['serviceLife','Срок эксплуатации кабельной линии (ПУЭ)','upTo15','',[['upTo15','До 15 лет'],['over15','Более 15 лет — перегрузка снижается на 10 %']]],
  ['restLoad','Нагрузка в остальные периоды суток (полимерная изоляция)','notAbove','',[['notAbove','Не превышает номинальную'],['above','Превышает номинальную — перегрузка не допускается']]],
  ['regimeDays','Число суток режима перегрузки (не более 5)',5,'сут'],
  ['Irated','Номинальный ток кабеля',100,'А'],
  ['kover','Кратность фактической перегрузки',1.5,''],
  ['iecTask','Задача IEC','protection','',[['protection','Защита от перегрузки (IEC 60364-4-43, п. 433.1)'],['cyclic','Циклическая нагрузка: фактор M (IEC 60853-1)'],['emergency','Послеаварийная перегрузка: ток I2 (IEC 60853-2, п. 8.1)']]],
  ['iecIb','Ток нагрузки Ib (IEC)',16,'А'],
  ['iecIn','Номинальный ток защитного аппарата In (IEC)',20,'А'],
  ['iecIz','Длительно допустимый ток кабеля Iz (IEC)',25,'А'],
  ['iecDevice','Тип защитного аппарата (IEC)','mcb','',[['mcb','Автоматический выключатель по IEC 60898-1 (I2 = 1,45·In)'],['custom','Аппарат с заданным I2 (паспорт/кривая)']]],
  ['iecI2','Ток отключения защитного аппарата I2 (IEC)',0,'А'],
  ['cycleVoltage','Класс напряжения кабеля (IEC 60853-1)','lv','',[['lv','До 18/30 (36) кВ включительно'],['hv','Выше 18/30 (36) кВ — не поддерживается']]],
  ['cycleGroup','Состав цепи IEC 60853-1','single','',[['single','Одиночная изолированная цепь'],['groupNotTouching','Группа N кабелей/труб без соприкосновения (п. 3.2)'],['groupTouching3','Группы по 3 соприкасающихся одножильных кабеля (п. 3.3)']]],
  ['cycleCase','Тип цикла IEC 60853-1','lossFactor','',[['lossFactor','Известен только коэффициент загрузки потерь μ (п. 3.1.4 / 3.2.2)'],['knownCycle','24 часовых тока цикла (п. 3.1.1)']]],
  ['mu','Коэффициент загрузки потерь μ',0.504,''],
  ['cycleCurrents','24 часовых значения тока нагрузки, А (через пробел или ;)','151 124 114 116 118 123 145 300 500 475 470 455 446 385 386 400 427 498 427 395 370 370 361 300','А','t'],
  ['Wloss','Потери в кабеле W при максимальной температуре',48.13,'Вт/м'],
  ['T4','Внешнее тепловое сопротивление T4',0.8,'К·м/Вт'],
  ['thetaInf','Превышение температуры жилы θ(∞) от джоулевых потерь',55,'К'],
  ['De','Наружный диаметр кабеля/трубы De',0.06,'м'],
  ['L','Глубина прокладки L',1,'м'],
  ['delta','Температуропроводность грунта δ × 10⁶',0.5,''],
  ['groupN','Число кабелей/трасс N в группе',3,''],
  ['groupSpacing','Шаг между осями соседних кабелей/трасс в плоском ряду s',0.2,'м'],
  ['rhoT','Удельное тепловое сопротивление грунта ρT',1.2,'К·м/Вт'],
  ['emIr','Длительно допустимый ток IR (нагрев до θR(∞))',1580,'А'],
  ['emI1','Ток перед послеаварийной нагрузкой I1',1195,'А'],
  ['emR1','Сопротивление жилы до перегрузки R1',11.625,'мкОм/м'],
  ['emRR','Сопротивление жилы при длительно допустимом токе RR',12.612,'мкОм/м'],
  ['emRmax','Сопротивление жилы при максимальной температуре Rmax',12.612,'мкОм/м'],
  ['emThetaRt','Превышение температуры жилы θR(t) после вычета диэлектрических потерь',16.9,'К'],
  ['emThetaInf','Превышение температуры θR(∞) после вычета диэлектрических потерь',55.7,'К'],
  ['emR','Отношение r = θmax/θR(∞)',1,'']],
 show:{
  Irated:{field:'mode',equals:'check'},kover:{field:'mode',equals:'check'},base:{field:'insulation',equals:'paper'},
  voltageClass:{field:'normProfile',equals:'pue'},
  serviceLife:{field:'normProfile',equals:'pue'},
  restLoad:[{field:'normProfile',equals:'pue'},{field:'insulation',notEquals:'paper'}],
  regimeDays:[{field:'normProfile',equals:'pue'},{field:'kind',equals:'emergency'}],
  iecTask:{field:'normProfile',equals:'iec'},
  iecIb:[{field:'normProfile',equals:'iec'},{field:'iecTask',equals:'protection'}],
  iecIn:[{field:'normProfile',equals:'iec'},{field:'iecTask',equals:'protection'}],
  iecIz:[{field:'normProfile',equals:'iec'},{field:'iecTask',notEquals:'emergency'}],
  iecDevice:[{field:'normProfile',equals:'iec'},{field:'iecTask',equals:'protection'}],
  iecI2:[{field:'normProfile',equals:'iec'},{field:'iecTask',equals:'protection'},{field:'iecDevice',equals:'custom'}],
  cycleVoltage:[{field:'normProfile',equals:'iec'},{field:'iecTask',equals:'cyclic'}],
  cycleGroup:[{field:'normProfile',equals:'iec'},{field:'iecTask',equals:'cyclic'}],
  cycleCase:[{field:'normProfile',equals:'iec'},{field:'iecTask',equals:'cyclic'}],
  mu:[{field:'normProfile',equals:'iec'},{field:'iecTask',equals:'cyclic'},{field:'cycleCase',equals:'lossFactor'}],
  cycleCurrents:[{field:'normProfile',equals:'iec'},{field:'iecTask',equals:'cyclic'},{field:'cycleCase',equals:'knownCycle'}],
  Wloss:[{field:'normProfile',equals:'iec'},{field:'iecTask',equals:'cyclic'}],
  T4:[{field:'normProfile',equals:'iec'},{field:'iecTask',equals:'cyclic'}],
  thetaInf:[{field:'normProfile',equals:'iec'},{field:'iecTask',equals:'cyclic'}],
  De:[{field:'normProfile',equals:'iec'},{field:'iecTask',equals:'cyclic'}],
  L:[{field:'normProfile',equals:'iec'},{field:'iecTask',equals:'cyclic'}],
  delta:[{field:'normProfile',equals:'iec'},{field:'iecTask',equals:'cyclic'}],
  groupN:[{field:'normProfile',equals:'iec'},{field:'iecTask',equals:'cyclic'},{field:'cycleGroup',notEquals:'single'}],
  groupSpacing:[{field:'normProfile',equals:'iec'},{field:'iecTask',equals:'cyclic'},{field:'cycleGroup',notEquals:'single'}],
  rhoT:[{field:'normProfile',equals:'iec'},{field:'iecTask',equals:'cyclic'},{field:'cycleGroup',notEquals:'single'}],
  emIr:[{field:'normProfile',equals:'iec'},{field:'iecTask',equals:'emergency'}],
  emI1:[{field:'normProfile',equals:'iec'},{field:'iecTask',equals:'emergency'}],
  emR1:[{field:'normProfile',equals:'iec'},{field:'iecTask',equals:'emergency'}],
  emRR:[{field:'normProfile',equals:'iec'},{field:'iecTask',equals:'emergency'}],
  emRmax:[{field:'normProfile',equals:'iec'},{field:'iecTask',equals:'emergency'}],
  emThetaRt:[{field:'normProfile',equals:'iec'},{field:'iecTask',equals:'emergency'}],
  emThetaInf:[{field:'normProfile',equals:'iec'},{field:'iecTask',equals:'emergency'}],
  emR:[{field:'normProfile',equals:'iec'},{field:'iecTask',equals:'emergency'}]
 },
 fn(v){
  const norm=String(v.normProfile||'pue');
  const iecTask=String(v.iecTask||'protection');
  if(v.normProfile!=='pue'){
   if(!['protection','cyclic','emergency'].includes(iecTask))return[['Ошибка ввода','Выберите задачу IEC: защита от перегрузки, циклическая нагрузка или послеаварийная перегрузка.','','bad']];
   if(iecTask==='emergency'){
    const [a,b,r1,rr,rmax,tr,ti,rf]=['emIr','emI1','emR1','emRR','emRmax','emThetaRt','emThetaInf','emR'].map(k=>Number(v[k]));
    if(![a,b,r1,rr,rmax,tr,ti,rf].every(Number.isFinite)||![a,b,r1,rr,rmax,tr,ti,rf].every(x=>x>0))return[['Ошибка ввода','Для расчёта IEC 60853-2 задайте положительные IR, I1, R1, RR, Rmax, θR(t), θR(∞) и r.','','bad']];
    if(b>a+1e-9)return[['Ошибка ввода','Ток перед послеаварийной нагрузкой I1 не должен превышать длительно допустимый ток IR.','','bad']];
    const trRatio=tr/ti;
    if(!(trRatio>0&&trRatio<=1))return[['Ошибка ввода','Отношение θR(t)/θR(∞) должно быть в диапазоне (0; 1].','','bad']];
    const h1=b/a,rad=h1*h1*(r1/rmax)+(rr/rmax)*(rf-h1*h1*(r1/rr))/trRatio;
    if(!Number.isFinite(rad)||rad<=0)return[['Ошибка ввода','Подкоренное выражение формулы (8-1) не положительно: проверьте r, сопротивления и θR(t)/θR(∞).','','bad']];
   }else{
    const zCheck=Number(v.iecIz);
    if(!Number.isFinite(zCheck)||!(zCheck>0&&zCheck<=1e6))return[['Ошибка ввода','Задайте положительный длительно допустимый ток кабеля Iz в диапазоне до 1000 кА.','','bad']];
    if(iecTask==='protection'){
     const checkIb=Number(v.iecIb),checkIn=Number(v.iecIn),checkDev=String(v.iecDevice||'mcb');
     const checkI2=checkDev==='mcb'?1.45*checkIn:Number(v.iecI2);
     if(!['mcb','custom'].includes(checkDev)||![checkIb,checkIn,checkI2].every(Number.isFinite)||![checkIb,checkIn,checkI2].every(x=>x>0&&x<=1e6))return[['Ошибка ввода','Для IEC-проверки защиты от перегрузки задайте положительные Ib, In и Iz в диапазоне до 1000 кА; для аппарата с заданным I2 укажите положительный I2.','','bad']];
    }else{
     const cCase=String(v.cycleCase||'lossFactor');
     if(!['lossFactor','knownCycle'].includes(cCase))return[['Ошибка ввода','Выберите тип цикла IEC 60853-1.','','bad']];
     const cVolt=String(v.cycleVoltage||'lv');
     if(!['lv','hv'].includes(cVolt))return[['Ошибка ввода','Выберите класс напряжения кабеля для IEC 60853-1.','','bad']];
     if(cVolt==='hv')return[['Не поддерживается','IEC 60853-1:1985, Part 1 применим к кабелям с номинальным напряжением до 18/30 (36) кВ включительно. Для более высоких напряжений нужны критерии п. 6 и полный метод с учётом теплоёмкости кабеля (Part 2), которые не реализованы.','','bad']];
     const cGroup=String(v.cycleGroup||'single');
     if(!['single','groupNotTouching','groupTouching3'].includes(cGroup))return[['Ошибка ввода','Выберите состав цепи IEC 60853-1 из списка.','','bad']];
     if(cGroup!=='single'&&cCase==='knownCycle')return[['Не поддерживается','Для группы кабелей по IEC 60853-1 реализован плоский цикл с известным коэффициентом загрузки потерь μ (п. 3.2.2); расчёт произвольного 24-часового цикла по п. 3.2.1 не реализован. Выберите тип цикла μ или одиночную цепь.','','bad']];
     if(cGroup!=='single'){
      const gn=Number(v.groupN),gs=Number(v.groupSpacing),rt=Number(v.rhoT);
      if(!Number.isInteger(gn)||gn<2||gn>20)return[['Ошибка ввода','Число кабелей/трасс N в группе должно быть целым числом от 2 до 20.','','bad']];
      if(!Number.isFinite(gs)||!(gs>0)||!Number.isFinite(rt)||!(rt>0))return[['Ошибка ввода','Шаг между осями s и тепловое сопротивление грунта ρT должны быть положительными числами.','','bad']];
     }
     const cw=Number(v.Wloss),ct4=Number(v.T4),cth=Number(v.thetaInf),cde=Number(v.De),cl=Number(v.L),cd=Number(v.delta);
     if(![cw,ct4,cth,cde,cl,cd].every(Number.isFinite)||![cw,ct4,cth,cde,cl,cd].every(x=>x>0))return[['Ошибка ввода','Для циклического расчёта IEC 60853-1 задайте положительные W, T4, θ(∞), De, L и δ.','','bad']];
     const kk=cw*ct4/cth;
     if(!Number.isFinite(kk)||!(kk>0&&kk<1))return[['Ошибка ввода','Отношение k = W·T4/θ(∞) должно быть в диапазоне (0; 1): проверьте тепловые параметры кабеля.','','bad']];
     if(cCase==='lossFactor'){
      const cmu=Number(v.mu);
      if(!Number.isFinite(cmu)||!(cmu>0&&cmu<=1))return[['Ошибка ввода','Коэффициент загрузки потерь μ должен быть в диапазоне (0; 1].','','bad']];
     }else{
      const nums=String(v.cycleCurrents||'').trim().split(/[\s;]+/).filter(Boolean).map(x=>Number(x.replace(',','.')));
      if(nums.length!==24||nums.some(x=>!Number.isFinite(x)||x<0)||Math.max(...nums)<=0)return[['Ошибка ввода','Введите ровно 24 неотрицательных часовых значения тока нагрузки (через пробел или ;), хотя бы одно больше нуля.','','bad']];
     }
    }
   }
  }
  if(norm==='iec'&&iecTask==='cyclic'){
   const rules=standardRules('iec','cyclic-rating')||{};
   const Iz=Number(v.iecIz),W=Number(v.Wloss),T4v=Number(v.T4),thetaInf=Number(v.thetaInf),De=Number(v.De),L=Number(v.L),delta=Number(v.delta)*1e-6;
   const cCase=String(v.cycleCase||'lossFactor'),cGroup=String(v.cycleGroup||'single');
   if(cGroup!=='single'){
    const N=Number(v.groupN),s=Number(v.groupSpacing),rhoT=Number(v.rhoT);
    const p=Math.floor((N-1)/2);
    let logF=0;
    for(let k=0;k<N;k++){if(k===p)continue;const dp=Math.abs(k-p)*s,dimg=Math.sqrt(dp*dp+4*L*L);logF+=Math.log(dimg/dp);}
    const F=Math.exp(logF),df=4*L/Math.pow(F,1/(N-1)),denom=2*Math.log(4*L*F/De);
    if(!(F>1)||!Number.isFinite(F)||!(df>0)||!(denom>0))return[['Ошибка ввода','Не удалось вычислить геометрический фактор группы F: проверьте N, шаг s, De и L.','','bad']];
    const x1=De*De/(16*3600*6*delta),x2=df*df/(16*3600*6*delta);
    const gamma6=(cyclicE1(x1)+(N-1)*cyclicE1(x2))/denom;
    const factorT=cGroup==='groupTouching3'?3:1;
    const deltaT4=factorT*rhoT*Math.log(F)/(2*Math.PI);
    const k1=W*(T4v+deltaT4)/thetaInf;
    if(!Number.isFinite(k1)||!(k1>0&&k1<1))return[['Ошибка ввода','Коэффициент k1 = W·(T4 + ΔT4)/θ(∞) должен быть в диапазоне (0; 1): проверьте тепловые параметры группы.','','bad']];
    const thetaRatio=1-k1+k1*gamma6,muVal=Number(v.mu),M=1/Math.sqrt(thetaRatio+muVal*(1-thetaRatio));
    if(!Number.isFinite(M)||M<=0)return[['Ошибка ввода','Не удалось вычислить циклический фактор M: проверьте исходные данные группы.','','bad']];
    const groupLabel=cGroup==='groupTouching3'?'Группы по 3 соприкасающихся одножильных кабеля (п. 3.3)':'Группа N кабелей/труб без соприкосновения (п. 3.2)';
    const rows=[
     ['Задача IEC','Циклическая нагрузка группы: фактор M по IEC 60853-1'],
     ['Состав цепи IEC',groupLabel,''],
     ['Тип цикла','Известен коэффициент загрузки потерь μ (п. 3.2.2)',''],
     ['Класс напряжения кабеля','До 18/30 (36) кВ включительно',''],
     ['Длительно допустимый ток Iz',Iz,'А'],
     ['Число кабелей/трасс N',N,''],
     ['Шаг между осями соседних кабелей/трасс s',s,'м'],
     ['Удельное тепловое сопротивление грунта ρT',rhoT,'К·м/Вт'],
     ['Геометрия группы','Плоский ряд с равным шагом s; наиболее нагретый — центральный кабель/трасса; при чётном N — один из двух центральных. Изображения не учитываются (примечание к формуле (10) для t ≤ 6 ч).',''],
     ['Коэффициент группы F',F,''],
     ['Приведённое расстояние df',df,'м'],
     ['Функция γ(6)',gamma6,''],
     ['Приращение внешнего сопротивления ΔT4',deltaT4,'К·м/Вт'],
     ['Внешнее сопротивление T4 изолированного кабеля',T4v,'К·м/Вт'],
     ['Коэффициент k1 = W·(T4 + ΔT4)/θ(∞)',k1,''],
     ['Отношение θR(6)/θR(∞)',thetaRatio,''],
     ['Коэффициент загрузки потерь μ',muVal,''],
     ['Формула','M = 1 / sqrt(θR(6)/θR(∞) + μ·(1 − θR(6)/θR(∞))), где θR(i)/θR(∞) = 1 − k1 + k1·γ(i)',''],
     ['Циклический фактор M',M,'','ok'],
     ['Допустимый пиковый ток цикла M·Iz',M*Iz,'А','ok'],
     ['Область применения',String(rules.scope||'Одиночная изолированная цепь или группа кабелей в однородном грунте; напряжение до 18/30 (36) кВ включительно; теплоёмкость кабеля не учитывается.'),'','warn']
    ];
    if(rules.limitations)rows.push(['Ограничения',String(rules.limitations),'','warn']);
    rows.push(['Основание','IEC 60853-1:1985, Part 1, '+(cGroup==='groupTouching3'?'п. 3.3 (метод п. 3.2, ΔT4 по п. 3.3 iii))':'п. 3.2.2')+', формулы (9)–(15).','']);
    return rows;
   }
   const k=W*T4v/thetaInf,logDen=2*Math.log(4*L/De);
   if(!(logDen>0))return[['Ошибка ввода','Для формул IEC 60853-1 требуется 4L/De > 1: проверьте De и L.','','bad']];
   const beta=[];for(let i=1;i<=6;i++){const x=De*De/(16*3600*i*delta);beta.push(cyclicE1(x)/logDen);}
   const theta=[beta[0],beta[1]-beta[0],beta[2]-beta[1],beta[3]-beta[2],beta[4]-beta[3],beta[5]-beta[4]],beta6=beta[5];
   const baseRows=[
    ['Задача IEC','Циклическая нагрузка: фактор M по IEC 60853-1'],
    ['Состав цепи IEC','Одиночная изолированная цепь',''],
    ['Тип цикла',cCase==='lossFactor'?'Известен только коэффициент загрузки потерь μ (п. 3.1.4)':'24 часовых тока цикла (п. 3.1.1)',''],
    ['Класс напряжения кабеля','До 18/30 (36) кВ включительно',''],
    ['Длительно допустимый ток Iz',Iz,'А'],
    ['Коэффициент k = W·T4/θ(∞)',k,''],
    ['1 − β(6)',1-beta6,''],
    ['Коэффициенты θ0…θ5',theta.map(x=>fm(x,4)).join(' / '),'']
   ];
   let M=null,hour=null,muVal=null,maxI=null,extra=[];
   if(cCase==='lossFactor'){
    muVal=Number(v.mu);M=1/Math.sqrt(1-k*(1-muVal)*(1-beta6));
    if(!Number.isFinite(M)||M<=0)return[['Ошибка ввода','Не удалось вычислить циклический фактор M: проверьте исходные данные.','','bad']];
    extra.push(['Коэффициент загрузки потерь μ',muVal,''],['Формула','M = 1 / sqrt(1 − k·(1 − μ)·(1 − β(6)))','']);
   }else{
    const currents=String(v.cycleCurrents||'').trim().split(/[\s;]+/).filter(Boolean).map(x=>Number(x.replace(',','.')));
    maxI=Math.max(...currents);const Y=currents.map(x=>(x/maxI)*(x/maxI)),mu=Y.reduce((s,x)=>s+x,0)/24;muVal=mu;
    let best=null,bestH=null,bestB=null;
    for(let h=0;h<24;h++){
     const ys=[];for(let i=0;i<6;i++)ys.push(Y[(h-i+24)%24]);
     const B=ys.reduce((s,y,i)=>s+y*theta[i],0);
     const mh=1/Math.sqrt((1-k)*ys[0]+k*(B+mu*(1-beta6)));
     if(Number.isFinite(mh)&&mh>0&&(!best||mh<best)){best=mh;bestH=h;bestB=B;}
    }
    if(!best)return[['Ошибка ввода','Не удалось вычислить циклический фактор M: проверьте исходные данные.','','bad']];
    M=best;hour=bestH+0.5;
    extra.push(['Коэффициент загрузки потерь μ',mu,''],['B = Σ Yi·θi для расчётного часа',bestB,''],['Расчётный час максимума температуры',hour,'ч'],['Пиковый ток цикла',maxI,'А'],['Формула','M = 1 / sqrt((1 − k)·Y0 + k·(B + μ·(1 − β(6))))','']);
   }
   const rows=baseRows.concat(extra,[['Циклический фактор M',M,'','ok'],['Допустимый пиковый ток цикла M·Iz',M*Iz,'А','ok']]);
   if(cCase==='knownCycle'){const pass=maxI<=M*Iz+1e-9;rows.push(['Проверка пикового тока цикла',pass?'Выполняется: пиковый ток не превышает M·Iz':'Не выполняется: пиковый ток больше M·Iz','',pass?'ok':'bad']);}
   rows.push(['Область применения',String(rules.scope||'Одиночная изолированная цепь в однородном грунте; напряжение до 18/30 (36) кВ включительно; теплоёмкость кабеля не учитывается; группы кабелей и послеаварийная часть 2 IEC 60853 не реализованы.'),'','warn']);
   if(rules.limitations)rows.push(['Ограничения',String(rules.limitations),'','warn']);
   rows.push(['Основание',String(rules.standard||'IEC 60853-1:1985, Part 1, п. 3.1.1 и 3.1.4')+'.','']);
   return rows;
  }
  if(norm==='iec'&&iecTask==='emergency'){
   const rules=standardRules('iec','emergency-rating')||{};
   const IR=Number(v.emIr),I1=Number(v.emI1),R1=Number(v.emR1),RR=Number(v.emRR),Rmax=Number(v.emRmax),TRt=Number(v.emThetaRt),TRinf=Number(v.emThetaInf),r=Number(v.emR);
   const h1=I1/IR,ratio=TRt/TRinf,numTerm=r-h1*h1*(R1/RR);
   if(!Number.isFinite(numTerm)||numTerm<0)return[['Ошибка ввода','Отношение r = θmax/θR(∞) должно быть не меньше h1²·R1/RR: иначе температура перед послеаварийной нагрузкой уже выше допустимой.','','bad']];
   const rad=h1*h1*(R1/Rmax)+(RR/Rmax)*numTerm/ratio;
   if(!Number.isFinite(rad)||rad<=0)return[['Ошибка ввода','Подкоренное выражение формулы (8-1) не положительно: проверьте исходные данные.','','bad']];
   const I2=IR*Math.sqrt(rad),outside=I2>2.5*IR+1e-9;
   const rows=[
    ['Задача IEC','Послеаварийная перегрузка: ток I2 по IEC 60853-2, п. 8.1'],
    ['Длительно допустимый ток IR',IR,'А'],
    ['Ток перед перегрузкой I1',I1,'А'],
    ['h1 = I1/IR',h1,''],
    ['Сопротивление жилы R1',R1,'мкОм/м'],
    ['Сопротивление жилы RR',RR,'мкОм/м'],
    ['Сопротивление жилы Rmax',Rmax,'мкОм/м'],
    ['Отношение r = θmax/θR(∞)',r,''],
    ['Отношение θR(t)/θR(∞)',ratio,''],
    ['Послеаварийный ток I2',I2,'А',outside?'warn':'ok'],
    ['Кратность I2/IR',I2/IR,'',''],
    ['Диэлектрические потери','Входные θmax, θR(t) и θR(∞) должны быть заданы после вычитания θΔd = Wd·[T1 + n(T2 + T3 + T4)] по формуле (8-2); сопротивления R1, Rmax, RR при этом не изменяются.','',''],
    ['Проверка области применимости',outside?`Не выполняется: I2 = ${fm(I2,1)} А > 2,5·IR = ${fm(2.5*IR,1)} А — метод п. 8.1 применим при I2 ≤ 2,5·IR`:'Выполняется: I2 ≤ 2,5·IR','',outside?'bad':'ok'],
    ['Область применения',String(rules.scope||'Термически изолированная цепь; кратковременная послеаварийная нагрузка; θR(t)/θR(∞) задаётся из расчёта переходного теплового процесса по IEC 60853-2, раздел 4 (в программе не вычисляется).'),'','warn'],
    ['Ограничения',String(rules.limitations||'Полная тепловая модель кабеля и группы цепей по IEC 60853-2 не реализованы; для групп по п. 8.2 требуется отдельный расчёт взаимного нагрева.'),'','warn'],
    ['Основание','IEC 60853-2:1989, п. 8.1, формула (8-1); диэлектрические потери — формула (8-2).','']
   ];
   return rows;
  }
  if(norm==='iec'){
   const rules=standardRules('iec','overload-protection')||{},conditions=rules.conditions||{},factor=Number(conditions.i2Factor)||1.45;
   const Ib=Number(v.iecIb),In=Number(v.iecIn),Iz=Number(v.iecIz),device=String(v.iecDevice||'mcb');
   const I2=device==='mcb'?(Number(rules.mcbI2Factor)||factor)*In:Number(v.iecI2);
   if(!['mcb','custom'].includes(device)||![Ib,In,Iz,I2].every(Number.isFinite)||![Ib,In,Iz,I2].every(x=>x>0&&x<=1e6))return[['Ошибка ввода','Для IEC-проверки защиты от перегрузки задайте положительные Ib, In и Iz в диапазоне до 1000 кА; для аппарата с заданным I2 укажите положительный I2.','','bad']];
   const c1=Ib<=In+1e-9,c2=In<=Iz+1e-9,c3=I2<=factor*Iz+1e-9,all=c1&&c2&&c3;
   return [
    ['Ток нагрузки Ib',Ib,'А'],
    ['Номинальный ток защитного аппарата In',In,'А'],
    ['Длительно допустимый ток кабеля Iz',Iz,'А'],
    ['Тип защитного аппарата',device==='mcb'?'Автоматический выключатель по IEC 60898-1; I2 = 1,45·In':'Аппарат с заданным I2',''],
    ['Ток отключения защитного аппарата I2',I2,'А'],
    ['Условие Ib ≤ In',c1?'Выполняется':'Не выполняется: ток нагрузки больше номинала аппарата','',c1?'ok':'bad'],
    ['Условие In ≤ Iz',c2?'Выполняется':'Не выполняется: номинал аппарата больше допустимого тока кабеля','',c2?'ok':'bad'],
    [`Условие I2 ≤ ${String(factor).replace('.',',')}·Iz`,c3?`Выполняется: ${fm(I2,2)} ≤ ${fm(factor*Iz,2)} А`:`Не выполняется: ${fm(I2,2)} > ${fm(factor*Iz,2)} А`,'',c3?'ok':'bad'],
    ['Итог',all?'Защита кабеля от перегрузки по IEC 60364-4-43 выполняется':'Защита кабеля от перегрузки по IEC 60364-4-43 не выполняется','',all?'ok':'bad'],
    ['Область применения',String(rules.scope||'IEC-ветвь проверяет защиту от перегрузки по п. 433.1; таблицы кратковременной и послеаварийной перегрузки ПУЭ в IEC не переносятся; циклический расчёт выполняется отдельной задачей по IEC 60853-1; послеаварийные режимы части 2 IEC 60853 не реализованы.'),'','warn'],
    ['Основание',String(rules.standard||'IEC 60364-4-43:2008 / ГОСТ Р 50571.4.43-2012 (IDT), п. 433.1')+': Ib ≤ In ≤ Iz и I2 ≤ 1,45·Iz.','']
   ];
  }
  if(norm!=='pue')return[['Норматив не реализован','Для профиля '+norm+' в этом расчёте нет проверенных таблиц перегрузки кабелей. Доступны ПУЭ и IEC.','','bad'],...CM.conclusion('notApplicable','профиль '+norm+' не поддерживает методику ПУЭ {{pue.wireAl.number}}–{{pue.cableCu.number}}')];
  const mode=String(v.mode||'ratio'),insulationField=String(v.insulation);
  /* Коэффициент предварительной нагрузки выбирает строку таблицы только для
   * бумажной изоляции, а номинальный ток и кратность — только в режиме
   * проверки: скрытые поля не блокируют расчёт (п. 4.1 ТЗ). */
  const baseOk=insulationField!=='paper'||['0.6','0.8'].includes(String(v.base));
  if(!['short','emergency'].includes(String(v.kind))||!['paper','pe','pvc'].includes(insulationField)||!['ground','air','pipe'].includes(String(v.place))||!baseOk||!['0.5','1','3','6'].includes(String(v.t))||!['ratio','check'].includes(mode))return[['Ошибка ввода','Выберите тип перегрузки, тип изоляции, способ прокладки, коэффициент предварительной нагрузки и длительность из доступных вариантов.','','bad'],...CM.conclusion('missing','не все условия выбраны')];
  const kind=String(v.kind),insulation=String(v.insulation),place=String(v.place),base=String(v.base),dur=String(v.t);
  const pueFieldsActive=String(v.normProfile||toolProfile(v)||'pue')==='pue';
  const voltageClass=pueFieldsActive?String(v.voltageClass||'upTo10'):'upTo10',serviceLife=pueFieldsActive?String(v.serviceLife||'upTo15'):'upTo15',restLoad=pueFieldsActive?String(v.restLoad||'notAbove'):'notAbove';
  const rated=Number(v.Irated),overload=Number(v.kover);
  /* Допустимый диапазон (п. 4.4 ТЗ): номинальный ток кабеля до 1000 кА и кратность
   * перегрузки до 1000 — физически осмысленные пределы. */
  if(mode==='check'&&(!Number.isFinite(rated)||rated<=0||rated>1e6||!Number.isFinite(overload)||overload<=0||overload>1e3))return[['Ошибка ввода','Номинальный ток кабеля и кратность перегрузки должны быть положительными числами в допустимом диапазоне.','','bad'],...CM.conclusion('missing','не заданы номинальный ток кабеля и кратность перегрузки')];
  const methodRows=CM.methodRows(METHODS.cable_overload_pue);
  if(!['upTo10','20-35'].includes(voltageClass)||!['upTo15','over15'].includes(serviceLife)||!['notAbove','above'].includes(restLoad))return[['Ошибка ввода','Выберите класс напряжения, срок эксплуатации и условие нагрузки в остальные периоды из доступных вариантов.','','bad'],...CM.conclusion('missing','не все условия выбраны')];
  if(voltageClass==='20-35')return[['Перегрузка не допускается','ПУЭ, гл. 1.3, п. {{pue.cableCu.number}}: перегрузка кабельных линий напряжением 20–35 кВ не допускается.','','bad'],...methodRows,...CM.conclusion('notApplicable','перегрузка кабельных линий 20–35 кВ не допускается')];
  const rules=standardRules('pue','cable-overload-1.3')||{},polymer=rules.polymer||{},paperTables=rules.paperTableIds||{},maxDays=Number(polymer.maxDays)||5,lifeFactor=Number((rules.serviceLife||{}).over15RatioFactor)||0.9;
  if(kind==='emergency'){
   const days=Number(v.regimeDays);
   if(!Number.isInteger(days)||days<1||days>maxDays)return[['Ошибка ввода','Число суток режима перегрузки должно быть целым числом от 1 до '+maxDays+': ПУЭ, гл. 1.3, п. {{pue.cableCu.number}} допускает такой режим не более '+maxDays+' суток.','','bad'],...methodRows,...CM.conclusion('notApplicable','режим перегрузки более '+maxDays+' суток не допускается')];
  }
  /* ПУЭ {{pue.cableCu.number}}: для полиэтиленовой и поливинилхлоридной изоляции кратковременная
   * перегрузка по табл. {{pue.overloadShort.number}} не предусмотрена. */
  if(insulation!=='paper'&&kind==='short'){
    return[['Кратковременная перегрузка по табл. {{pue.overloadShort.number}} не применяется','Таблица {{pue.overloadShort.number}} относится только к кабелям с бумажной пропитанной изоляцией. Для полиэтиленовой и поливинилхлоридной изоляции ПУЭ {{pue.cableCu.number}} допускает только послеаварийную перегрузку.','','bad'],...methodRows,...CM.conclusion('notApplicable','тип изоляции вне области табл. {{pue.overloadShort.number}}')];
  }
  if(insulation!=='paper'&&restLoad==='above')return[['Перегрузка не допускается','ПУЭ, гл. 1.3, п. {{pue.cableCu.number}}: для полимерной изоляции перегрузка допускается только если в остальные периоды суток нагрузка не превышает номинальной.','','bad'],...methodRows,...CM.conclusion('notApplicable','нагрузка в остальные периоды суток превышает номинальную')];
  let ratio=null,basisNote='',limitNote='',lifeNote='';
  if(insulation==='paper'){
    const N0=normativeApi(),tableId=kind==='short'?String(paperTables.short||''):String(paperTables.emergency||'');
    const t=N0&&typeof N0.extraTableById==='function'?N0.extraTableById(tableId):null;
    if(!t)return[['Данные недоступны','Таблица не загружена','','bad'],...CM.conclusion('missing','таблица '+tableId+' не встроена')];
    const cols=Array.isArray(t.columns)?t.columns:Object.values(t.columns||{}),ci=cols.indexOf(place+'-'+dur+'h');
    if(ci<0)return[['Нет значения','Для выбранных условий в таблице нет столбца','','bad'],...CM.conclusion('missing','в таблице нет сочетания «'+place+'» и «'+dur+' ч»')];
    const row=tableEntry(t,base);
    if(!row)return[['Нет значения','Для коэффициента предварительной нагрузки '+base+' нет строки в таблице','','bad'],...CM.conclusion('missing','в таблице нет строки для k='+base)];
    ratio=row[ci];
    if(ratio==null)return[['Нет значения','Для выбранных условий в таблице нет значения','','bad'],...CM.conclusion('missing','в таблице нет значения для выбранных условий')];
    basisNote='ПУЭ, гл. 1.3, таблица '+(kind==='short'?'{{pue.overloadShort.number}}':'{{pue.overloadEmergency.number}}')+'. '+(kind==='short'?'Допустимая кратковременная перегрузка для кабелей напряжением до 10 кВ с бумажной пропитанной изоляцией':'Допустимая перегрузка на период ликвидации послеаварийного режима для кабелей напряжением до 10 кВ с бумажной изоляцией')+'.';
  }else{
    ratio=Number(insulation==='pe'?polymer.peRatio:polymer.pvcRatio);
  }
  if(serviceLife==='over15'){
    ratio=insulation==='paper'?ratio*lifeFactor:1+(ratio-1)*lifeFactor;
    lifeNote='ПУЭ, гл. 1.3, п. {{pue.cableCu.number}}: для кабельных линий, находящихся в эксплуатации более 15 лет, перегрузка снижена на 10 % (коэффициент '+String(lifeFactor).replace('.',',')+').';
  }
  if(insulation!=='paper'){
    const pct=Number(((ratio-1)*100).toFixed(2)),maxHours=Number(polymer.maxHours);
    basisNote='ПУЭ, гл. 1.3, п. {{pue.cableCu.number}}: перегрузка до '+pct+' % номинального тока не более '+maxHours+' ч в сутки в течение 5 суток, если в остальные периоды суток нагрузка не превышает номинальной.';
    limitNote=kind==='emergency'&&Number(dur)>maxHours?'Пункт {{pue.cableCu.number}} допускает перегрузку не более '+maxHours+' ч в сутки; при большей длительности режим неприменим.':null;
  }
  const rows=[['Допустимая перегрузка (отношение к номинальному)',ratio,'',serviceLife==='over15'?'warn':'ok']];
  /* Коэффициент предварительной нагрузки выбирает строку таблицы только для
   * бумажной изоляции; правило п. {{pue.cableCu.number}} от него не зависит. */
  if(insulation==='paper')rows.push(['Коэффициент предварительной нагрузки',base,'']);
  rows.push(['Класс напряжения кабельной линии',voltageClass==='upTo10'?'До 10 кВ включительно':'20–35 кВ','']);
  rows.push(['Длительность перегрузки',dur+' ч','']);
  if(kind==='emergency')rows.push(['Число суток режима перегрузки',Number(v.regimeDays),'сут']);
  if(lifeNote)rows.push(['Снижение за срок эксплуатации более 15 лет',lifeNote,'','warn']);
  if(limitNote)rows.push(['Ограничение по п. {{pue.cableCu.number}}',limitNote,'','warn']);
  rows.push(['Применённое правило',basisNote,'']);
  rows.push(...methodRows);
  if(String(v.mode||'ratio')==='check'){
    const kover=overload;
    const allowed=ratio*rated,actual=kover*rated,ok=kover<=ratio+1e-9,durationOk=!limitNote;
    rows.push(['Допустимый ток перегрузки',allowed,'А','ok']);
    rows.push(['Фактический ток перегрузки',actual,'А',ok?'ok':'bad']);
    rows.push(['Запас по кратности',ratio-kover,'',ok?'ok':'bad']);
    if(!durationOk)rows.push(['Ограничение по длительности',limitNote,'','bad']);
    const reason=!durationOk?limitNote:(ok?'фактическая перегрузка '+kover+' не превышает допустимые '+ratio:'фактическая перегрузка '+kover+' превышает допустимые '+ratio);
    rows.push(...CM.conclusion(ok&&durationOk?'ok':'fail',reason));
    return rows;
  }
  rows.push(...CM.conclusion('preliminary','получено допустимое отношение; для проверки выберите режим «Проверка фактической перегрузки»'));
  return rows},
 th:'ПУЭ: таблица задаёт допустимую перегрузку как отношение к номинальному току кабеля; коэффициент предварительной нагрузки — отношение тока перед перегрузкой к номинальному; допустимая перегрузка зависит от способа прокладки и длительности. IEC: проверка защиты от перегрузки по IEC 60364-4-43:2008 / ГОСТ Р 50571.4.43-2012, п. 433.1 — Ib ≤ In ≤ Iz и I2 ≤ 1,45·Iz; таблицы ПУЭ в IEC не переносятся.',
 t:[[{kind:'short',place:'ground',base:'0.6',t:'0.5'},0,1.35,0.001],[{kind:'short',place:'air',base:'0.8',t:'1'},0,1.1,0.001],[{kind:'emergency',place:'ground',base:'0.6',t:'1'},0,1.5,0.001]]});



// === CHART IMPLEMENTATIONS FOR 9 TOOLS (attached post-definition) ===
(function(){
  const chartRowNum=(rows,re)=>{const row=(Array.isArray(rows)?rows:[]).find(r=>r&&re.test(String(r[0]||'')));if(!row)return null;const n=Number(String(row[1]).replace(',','.'));return Number.isFinite(n)?n:null;};
  const chartEmpty=(title,xLabel,yLabel)=>({title,xLabel,yLabel,series:[]});
  const fmtBig=(value)=>{const n=Number(value);if(!Number.isFinite(n))return '—';return Math.abs(n)>=1000?fm(n,0):fm(n,2);};
  const chartFns = {
    // 1. pid_closed_loop_sim
    pid_closed_loop_sim: function(v){
      if(![v.K,v.tau,v.delay,v.kp,v.ki,v.kd,v.sp,v.umin,v.umax,v.dt,v.duration].every(Number.isFinite)||v.tau<=0||v.delay<0||v.kp<0||v.ki<0||v.kd<0||v.umax<=v.umin||v.dt<=0||v.duration<=0||v.duration/v.dt>20000)return{title:'Ошибка',xLabel:'Время',yLabel:'Выход',series:[]};
      const n=Math.max(1,Math.ceil(v.duration/v.dt)),delayN=Math.round(v.delay/v.dt),queue=Array(delayN+1).fill(0);
      let y=0,integ=0,prevY=0;const points=[],hist=[];
      for(let i=0;i<n;i++){const t=i*v.dt,e=v.sp-y,der=-(y-prevY)/v.dt;let raw=v.kp*e+integ+v.kd*der,u=Math.max(v.umin,Math.min(v.umax,raw));if(u===raw||((raw>v.umax&&e<0)||(raw<v.umin&&e>0)))integ+=v.ki*e*v.dt;queue.push(u);const ud=queue.shift(),dy=(v.K*ud-y)/v.tau;y+=dy*v.dt;prevY=y;if(i===0||i%Math.max(1,Math.floor(n/10))===0){points.push({x:t,y:y});hist.push(`${t.toFixed(1)} s: y=${y.toFixed(4)}`);}}
      const last=points[points.length-1];if(last)last.label=`t = ${fm(last.x,1)} с: y = ${fm(last.y,3)} ед.`;
      return{title:'ПИД: переходный процесс',xLabel:'Время, с',yLabel:'Выход, ед.',series:[{name:'Выход',points:points,current:last},{name:'Уставка',points:[{x:Math.min(v.duration,(v.duration||10)*.1),y:v.sp}]}]};
    },
    // 2. smith_predictor_sim
    smith_predictor_sim: function(v){
      if(![v.K,v.tau,v.L,v.kp,v.ki,v.sp,v.umin,v.umax,v.dt,v.duration].every(Number.isFinite)||v.tau<=0||v.L<0||v.kp<0||v.ki<0||v.umax<=v.umin||v.dt<=0||v.duration<=0||v.duration/v.dt>20000)return{title:'Ошибка',xLabel:'Время',yLabel:'Выход',series:[]};
      const smith=String(v.mode||'smith')==='smith',n=Math.ceil(v.duration/v.dt),delayN=Math.round(v.L/v.dt),modelDelayN=smith?Math.round(v.Lm/v.dt):0;
      let y=0,ym=0,integ=0;const uq=[],ymq=[],pointsY=[],pointsYm=[];
      for(let i=0;i<n;i++){const t=i*v.dt;const ymdel=!smith?0:(modelDelayN===0?ym:(ymq.length>=modelDelayN?ymq[ymq.length-modelDelayN]:0));const yfeedback=smith?ym+(y-ymdel):y;const e=v.sp-yfeedback;const raw=v.kp*e+integ,u=Math.max(v.umin,Math.min(v.umax,raw));if(u===raw||((raw>v.umax&&e<0)||(raw<v.umin&&e>0)))integ+=v.ki*e*v.dt;uq.push(u);const ud=delayN===0?u:(uq.length>delayN?uq[uq.length-1-delayN]:0);y+=(v.K*ud-y)/v.tau*v.dt;if(smith)ym+=(v.Km*u-ym)/v.taum*v.dt;ymq.push(ym);if(i%Math.max(1,Math.floor(n/8))===0||i===n-1){pointsY.push({x:t,y:y});pointsYm.push({x:t,y:ym});}}
      const last=pointsY[pointsY.length-1];if(last)last.label=`t = ${fm(last.x,1)} с: y = ${fm(last.y,3)} ед.`;
      return{title:'Smith predictor: моделирование',xLabel:'Время, с',yLabel:'Выход, ед.',series:[{name:'Выход объекта',points:pointsY,current:last},{name:'Обратная связь (модель)',points:pointsYm}]};
    },
    // 3. calibration_curve_points
    calibration_curve_points: function(v){
      const pts=[[v.x1,v.y1],[v.x2,v.y2],[v.x3,v.y3],[v.x4,v.y4],[v.x5,v.y5]];
      if(![v.x,...pts.flat()].every(Number.isFinite)||pts.some((p,i)=>i&&p[0]<=pts[i-1][0]))return{title:'Градуировка',xLabel:'Вход, мА',yLabel:'Выход, ед.',series:[{name:'Точки',points:pts.map(p=>({x:p[0],y:p[1],label:`(${p[0]}; ${p[1]})`}))}]};
      let i=pts.findIndex((p,j)=>j<pts.length-1&&v.x>=p[0]&&v.x<=pts[j+1][0]);
      if(i<0)i=v.x<pts[0][0]?0:pts.length-2;
      const [a,b]=[pts[i],pts[i+1]],y=a[1]+(v.x-a[0])*(b[1]-a[1])/(b[0]-a[0]);
      const allPts=pts.map(p=>({x:p[0],y:p[1],label:`(${p[0]}; ${p[1]})`}));
      allPts.push({x:v.x,y:y,label:`x=${v.x.toFixed(1)}; y=${y.toFixed(1)}`,current:true});
      return{title:'Градуировка',xLabel:'Вход, мА',yLabel:'Выход, ед.',series:[{name:'Точки',points:allPts}]};
    },
    // 4. ntc
    ntc: function(v){
      const R0=Number(v.R0),T0c=Number(v.T0),B=Number(v.B);
      if(!Number.isFinite(R0)||!Number.isFinite(T0c)||!Number.isFinite(B)||R0<=0||B<=0||T0c<-273.15||T0c>1000)return{title:'Ошибка',xLabel:'Температура',yLabel:'ln(R/R0)',series:[]};
      const T0=T0c+273.15,points=[];
      for(let T=T0c-50;T<=T0c+100;T+=10){const TK=T+273.15;if(TK<=0||TK<=273.15)continue;const R=R0*Math.exp(B*(1/T0-1/TK));if(Number.isFinite(R)&&R>0)points.push({x:T,y:Math.log(R/R0)});}
      const res=[{name:'NTC ln(R/R0)',points:points}];let current=null;
      if(v.m==='rt'&&Number.isFinite(Number(v.R))&&Number(v.R)>0){const R=Number(v.R),ratio=R/R0,T=1/(1/T0+Math.log(ratio)/B)-273.15;if(Number.isFinite(T))current={x:T,y:Math.log(ratio),current:true,label:`T = ${fm(T,1)} °C: R = ${fm(R,1)} Ом`};}
      if(!current){const target=Number(v.T||T0c);let best=null,bd=Infinity;for(const p of points){const d=Math.abs(p.x-target);if(d<bd){bd=d;best=p;}}if(best){best.current=true;best.label=`T = ${fm(best.x,1)} °C: ln(R/R0) = ${fm(best.y,3)}`;current=best;}}
      if(current&&points.includes(current))res[0].current=current;else if(current)res.push({name:'Измеренное R',points:[current]});
      return{title:'NTC: R vs T',xLabel:'Температура, °C',yLabel:'ln(R/R0)',series:res};
    },
    // 5. lvlvol
    lvlvol: function(v){
      const lf={mm:.001,cm:.01,m:1,in:.0254,ft:.3048},vf={mm3:1e-9,cm3:1e-6,l:.001,m3:1,in3:.000016387064,ft3:.028316846592,usgal:.003785411784,ukgal:.00454609,bbl:.158987294928};
      const k=lf[v.du]||1,kh=lf[v.hu]||1,D=v.D*k,a=v.a*k,b=v.b*k,H=v.H*k,Hf=v.sh==='vc'||v.sh==='rc'?H:D;
      const vol=(x)=>{const hh=Math.min(Math.max(0,x),Hf);if(v.sh==='vc')return Math.PI*D*D/4*hh;if(v.sh==='rc')return a*b*hh;if(v.sh==='sp'){const R=D/2;return Math.PI*hh*hh*(3*R-hh)/3;}const R2=(D/2)**2;return a*(R2*Math.acos((D/2-hh)/(D/2))-(D/2-hh)*Math.sqrt(2*D/2*hh-hh*hh));};
      const points=[];for(let i=0;i<=20;i++){const h=Hf*i/20;const V=vol(h);if(Number.isFinite(V))points.push({x:h,y:V});}
      const mode=v.mode||'h';const hval=mode==='i'?(v.x-4)/16*H:v.x*kh;const Vcur=vol(Math.max(0,Math.min(Hf,hval)));
      const unit=v.vu||'m3';const div=vf[unit]||1;
      const yLabel={'mm3':'мм³','cm3':'см³',l:'л','m3':'м³','in3':'in³','ft3':'ft³',usgal:'US gal',ukgal:'UK gal',bbl:'bbl'}[unit]||'м³';
      const curX=Math.max(0,Math.min(Hf,hval)),curY=Vcur/div;
      const xUnit={mm:'мм',cm:'см',m:'м',in:'дюйм (in)',ft:'фут (ft)'}[v.hu]||v.hu||'м';
      return{title:'Объём резервуара',xLabel:'Уровень, '+xUnit,yLabel:yLabel,series:[{name:'Объём',points:points,current:{x:curX,y:curY,current:true,label:`${fm(curX/(kh||1),2)} ${xUnit}: ${fm(curY,2)} ${yLabel}`}}]};
    },
    // 6. loop_voltage_budget
    loop_voltage_budget: function(v){
      if(![v.Vs,v.I,v.Rtx,v.Rin,v.Rbar,v.L,v.S,v.Vmin,v.margin].every(Number.isFinite)||v.Vs<=0||v.I<0||v.I>100||v.Rtx<0||v.Rin<0||v.Rbar<0||v.L<0||v.S<=0||v.Vmin<0||v.margin<0)return{title:'Ошибка',xLabel:'Длина, м',yLabel:'Напряжение, В',series:[]};
      const rho=v.mat==='al'?.0282:.01724,I=v.I/1000,Rfixed=v.Rin+v.Rbar,Vneed=v.Vmin+v.margin;
      const Lmax=((v.Vs-Vneed)/I-Rfixed)*v.S/(2*rho);
      if(Lmax<=0)return{title:'Напряжение падает',xLabel:'Длина, м',yLabel:'Напряжение, В',series:[]};
      const pointsVtx=[],pointsRload=[];for(let i=0;i<=15;i++){const L=Lmax*i/15;const Rload=Rfixed+2*rho*L/v.S;const Vdrop=I*Rload;const Vtx=v.Vs-Vdrop;pointsVtx.push({x:L,y:Vtx});pointsRload.push({x:L,y:Rload});}
      const VneedLine=[{x:0,y:Vneed},{x:Lmax,y:Vneed}];
      const lastVtx=pointsVtx[pointsVtx.length-1];if(lastVtx)lastVtx.label=`L = ${fm(lastVtx.x,1)} м: U = ${fm(lastVtx.y,2)} В`;
      return{title:'Токовая петля 4-20 мА: Vпередатчика и нагрузка',xLabel:'Длина линии, м',yLabel:'Напряжение / сопротивление',series:[{name:'Напряжение на передатчике',points:pointsVtx,current:lastVtx},{name:'Минимальное напряжение + запас',points:VneedLine},{name:'Нагрузка петли (Ом)',points:pointsRload}]};
    },
    // 7. process_second_order_smith
    process_second_order_smith: function(v){
      const damped=String(v.model)==='under_damped';const nums=[v.K,v.tau1,v.tau2,v.L,v.du,v.t];if(damped)nums.push(v.zeta);
      if(!nums.every(Number.isFinite)||v.tau1<=0||v.tau2<=0||(damped&&v.zeta<=0)||v.L<0||v.t<0)return{title:'Ошибка',xLabel:'Время, с',yLabel:'Выход',series:[]};
      const points=[];const n=50;for(let i=0;i<=n;i++){const t=v.t*i/n;const x=Math.max(0,t-v.L);let g;if(v.model==='under_damped'){if(v.zeta>=1)return{title:'Ошибка ζ',xLabel:'Время, с',yLabel:'Выход',series:[]};const wn=1/v.tau2,wd=wn*Math.sqrt(1-v.zeta*v.zeta);g=1-Math.exp(-v.zeta*wn*x)*(Math.cos(wd*x)+v.zeta/Math.sqrt(1-v.zeta*v.zeta)*Math.sin(wd*x));}else{const a=v.tau1,b=v.tau2;g=Math.abs(a-b)<1e-9?1-Math.exp(-x/a)*(1+x/a):1-(a*Math.exp(-x/a)-b*Math.exp(-x/b))/(a-b);}const y=v.K*v.du*g;points.push({x:t,y:y});}
      const last=points[points.length-1];if(last)last.label=`t = ${fm(last.x,2)} с: y = ${fm(last.y,3)}`;
      return{title:'Объект 2-го порядка: переходный процесс',xLabel:'Время, с',yLabel:'Выход',series:[{name:'Отклик',points:points,current:last},{name:'Конечное',points:[{x:0,y:v.K*v.du},{x:v.t,y:v.K*v.du}]}]};
    },
    // 8. rtd
    rtd: function(v){
      const d=RTD[v.s];if(!d)return{title:'Ошибка',xLabel:'Температура',yLabel:'Сопротивление',series:[]};
      const lo=d[4],hi=d[5],points=[];
      for(let T=lo;T<=hi;T+=(hi-lo)/20){const Rs=rtdR(v.s,T);if(Number.isFinite(Rs))points.push({x:T,y:Rs});}
      let current=null;if(v.m==='rt'&&Number.isFinite(v.R)){const Rs=v.R-v.Rl;const T=rtdT(v.s,Rs);if(Number.isFinite(T))current={x:T,y:Rs,current:true,label:`T = ${fm(T,1)} °C: R = ${fm(Rs,2)} Ом`};}
      else if(v.m==='tr'&&Number.isFinite(v.T)){const Rs=rtdR(v.s,v.T);if(Number.isFinite(Rs))current={x:v.T,y:Rs,current:true,label:`T = ${fm(v.T,1)} °C: R = ${fm(Rs,2)} Ом`};}
      return{title:'РТД: R vs T',xLabel:'Температура, °C',yLabel:'Сопротивление, Ом',series:[{name:v.s,points:points,current:current}]};
    },
    // 9. tc
    tc: function(v){
      const ty=v.ty||'K';const [lo,hi]=TCR[ty];if(!lo)return{title:'Ошибка',xLabel:'Температура',yLabel:'ЭДС, мВ',series:[]};
      const cjTc=Number.isFinite(v.Tc)?v.Tc:0;const Tcur=Number.isFinite(v.T)?v.T:0;
      const points=[],pointsE=[];for(let T=lo;T<=hi;T+=(hi-lo)/20){const e=emf(ty,T),cj=emf(ty,cjTc);if(Number.isFinite(e)){points.push({x:T,y:e});pointsE.push({x:T,y:e-cj});}}
      let current=null;if(v.m==='mt'&&Number.isFinite(v.E)){const Et=v.E+emf(ty,cjTc);const T=tcT(ty,Et);if(Number.isFinite(T))current={x:T,y:Et,current:true,label:`T = ${fm(T,1)} °C: ЭДС = ${fm(Et,3)} мВ`};}
      else if(v.m==='tm'&&Number.isFinite(v.T)){const e=emf(ty,Tcur);if(Number.isFinite(e))current={x:Tcur,y:e,current:true,label:`T = ${fm(Tcur,1)} °C: ЭДС = ${fm(e,3)} мВ`};}
      return{title:'Термопара: ЭДС vs T',xLabel:'Температура, °C',yLabel:'ЭДС, мВ',series:[{name:'ЭДС (от 0°C)',points:points},{name:'ЭДС на клеммах (с Тхс)',points:pointsE},{name:'Текущая точка',points:current?[current]:[]}]};
    },
    // 10. cablebydrop — ΔU от длины линии
    cablebydrop: function(v){
      const title='Падение напряжения от длины линии',xLabel='Длина линии, м',yLabel='ΔU, %';
      const estimate=v.calcMode==='estimate',insul=v.insul,Tins=estimate?(insul==='custom'?Number(v.T):insul==='xlpe'?90:70):cableConductorTemp(insul,cableProfile(),v.T),vals=[v.I,v.U,v.S,v.L,v.du,v.cos,v.xkm];
      if(!vals.every(Number.isFinite)||!Number.isFinite(Tins)||v.I<0||v.U<=0||v.S<=0||v.L<0||v.du<=0||v.cos<0||v.cos>1||v.xkm<0||(insul!==undefined&&!['pvc','xlpe','custom'].includes(insul)))return chartEmpty(title,xLabel,yLabel);
      const norm=estimate?null:(typeof window!=='undefined'?window.EANormative:null),dropLimit=estimate?Number(v.du):((norm&&norm.maxVoltageDrop&&norm.maxVoltageDrop())||Number(v.du)),ph=Number(v.ph),k=ph===3?Math.sqrt(3):2,sin=Math.sqrt(Math.max(0,1-Number(v.cos)*Number(v.cos))),xPerM=ph===0?0:Number(v.xkm)/1000*sin;
      const perMFor=rho=>(rho/Number(v.S))*((ph===0)?1:Number(v.cos))+xPerM,rho=earho(v.mat,Tins),rho20=earho(v.mat,20),perM=perMFor(rho),perM20=perMFor(rho20),duAt=(L,pm)=>k*Number(v.I)*L*pm/Number(v.U)*100;
      const Lmax=Number(v.I)>0&&perM>0?dropLimit/100*Number(v.U)/(k*Number(v.I)*perM):null,Lcur=Number(v.L),cur=duAt(Lcur,perM),xMax=Math.max(Lcur,Number.isFinite(Lmax)?Lmax:0,1)*1.15;
      const xs=[...new Set(Array.from({length:41},(_,i)=>xMax*i/40).concat([Lcur]))].sort((a,b)=>a-b);
      const series=[{name:`ΔU при ${cableTempLabel(insul,Tins)}`,points:xs.map(L=>Math.abs(L-Lcur)<1e-9?{x:L,y:cur,current:true,label:`${fm(Lcur,1)} м: ${fm(cur,2)} %`}:{x:L,y:duAt(L,perM)})}];
      if(Math.abs(Tins-20)>1e-9)series.push({name:'ΔU при 20 °C',points:xs.map(L=>({x:L,y:duAt(L,perM20)}))});
      const refs=[{type:'hline',value:dropLimit,label:`Предел ${fm(dropLimit,2)} %`,tone:'warn'}];
      if(Number.isFinite(Lmax)&&Lmax>0)refs.push({type:'vline',value:Lmax,label:`Lмакс ${fm(Lmax,1)} м`,tone:'ok'});
      return{title,xLabel,yLabel,xMin:0,yMin:0,trend:false,series,refs};
    },
    // 11. cablebywire — ΔU при допустимом токе от длины
    cablebywire: function(v){
      const title='Падение напряжения при допустимом токе от длины',xLabel='Длина линии, м',yLabel='ΔU, %';
      let rows;try{rows=T.find(t=>t.id==='cablebywire').fn(v);}catch(e){return chartEmpty(title,xLabel,yLabel);}
      const estimate=v.calcMode==='estimate',insul=v.insul,Iallow=chartRowNum(rows,/^Допустимый ток после поправок/),Tins=estimate?(insul==='custom'?Number(v.condT):insul==='xlpe'?90:70):cableConductorTemp(insul,cableProfile(),v.condT);
      if(!(Iallow>0)||!Number.isFinite(Tins)||!(Number(v.U)>0)||!(Number(v.S)>0))return chartEmpty(title,xLabel,yLabel);
      const norm=estimate?null:(typeof window!=='undefined'?window.EANormative:null),dropLimit=estimate?Number(v.du):((norm&&norm.maxVoltageDrop&&norm.maxVoltageDrop())||Number(v.du)),ph=Number(v.ph),k=ph===3?Math.sqrt(3):2,sin=Math.sqrt(Math.max(0,1-Number(v.cos)*Number(v.cos))),xPerM=ph===0?0:Number(v.xkm)/1000*sin;
      const perMFor=rho=>(rho/Number(v.S))*((ph===0)?1:Number(v.cos))+xPerM,rho=earho(v.mat,Tins),rho20=earho(v.mat,20),perM=perMFor(rho),perM20=perMFor(rho20),duAt=(L,pm)=>k*Iallow*L*pm/Number(v.U)*100;
      const Lcur=Number(v.L),Lmax=chartRowNum(rows,/^Максимальная длина по заданному падению/),curRow=chartRowNum(rows,/^Падение напряжения при Iдоп/),cur=curRow!==null?curRow:duAt(Lcur,perM),xMax=Math.max(Lcur,Number.isFinite(Lmax)&&Lmax>0?Lmax:0,1)*1.15;
      const xs=[...new Set(Array.from({length:41},(_,i)=>xMax*i/40).concat([Lcur]))].sort((a,b)=>a-b);
      const series=[{name:`ΔU при Iдоп = ${fm(Iallow,2)} А, ${cableTempLabel(insul,Tins)}`,points:xs.map(L=>Math.abs(L-Lcur)<1e-9?{x:L,y:cur,current:true,label:`${fm(Lcur,1)} м: ${fm(cur,2)} %`}:{x:L,y:duAt(L,perM)})}];
      if(Math.abs(Tins-20)>1e-9)series.push({name:'ΔU при 20 °C',points:xs.map(L=>({x:L,y:duAt(L,perM20)}))});
      const refs=[{type:'hline',value:dropLimit,label:`Предел ${fm(dropLimit,2)} %`,tone:'warn'}];
      if(Number.isFinite(Lmax)&&Lmax>0)refs.push({type:'vline',value:Lmax,label:`Lмакс ${fm(Lmax,1)} м`,tone:'ok'});
      return{title,xLabel,yLabel,xMin:0,yMin:0,trend:false,series,refs};
    },
    // 12. cablebybreaker — ΔU от сечения при выбранном номинале
    cablebybreaker: function(v){
      const title='Падение напряжения от сечения',xLabel='Сечение, мм²',yLabel='ΔU, %';
      let rows;try{rows=T.find(t=>t.id==='cablebybreaker').fn(v);}catch(e){return chartEmpty(title,xLabel,yLabel);}
      const estimate=v.calcMode==='estimate',chosen=chartRowNum(rows,/^Предварительное сечение/),amp=chartRowNum(rows,/^Номинальный ток автомата/),insul=v.insul,Tins=estimate?(insul==='custom'?Number(v.condT):insul==='xlpe'?90:70):cableConductorTemp(insul,cableProfile(),v.condT);
      if(chosen===null||amp===null||!Number.isFinite(Tins)||!(Number(v.U)>0)||!(Number(v.L)>=0))return chartEmpty(title,xLabel,yLabel);
      const norm=estimate?null:(typeof window!=='undefined'?window.EANormative:null),dropLimit=estimate?Number(v.du):((norm&&norm.maxVoltageDrop&&norm.maxVoltageDrop())||Number(v.du)),ph=Number(v.ph),k=ph===3?Math.sqrt(3):2,cos=ph===0?1:Number(v.cos),rho=earho(v.mat,Tins);
      const sin=Math.sqrt(Math.max(0,1-cos*cos)),xPerM=estimate&&ph!==0?Number(v.xkm||0)/1000*sin:0;
      const duAt=S=>k*amp*(rho/S*cos+xPerM)*Number(v.L)/Number(v.U)*100,curRow=chartRowNum(rows,/^Падение напряжения при (?!20)/),cur=curRow!==null?curRow:duAt(chosen);
      const sections=[1.5,2.5,4,6,10,16,25,35,50,70,95];if(!sections.includes(chosen))sections.push(chosen);sections.sort((a,b)=>a-b);
      const pts=sections.map(S=>({x:S,y:duAt(S)}));
      return{title,xLabel,yLabel,xMin:0,yMin:0,trend:false,series:[{name:`ΔU при ${cableTempLabel(insul,Tins)}`,points:pts.map(p=>Math.abs(p.x-chosen)<1e-9?{x:p.x,y:cur,current:true,label:`${fm(chosen,2)} мм²: ${fm(cur,2)} %`}:p)}],refs:[{type:'hline',value:dropLimit,label:`Предел ${fm(dropLimit,2)} %`,tone:'warn'}]};
    },
    // 13. cablemulti — ΔU от сечения при заданных I, L, cosφ
    cablemulti: function(v){
      const title='Падение напряжения от сечения (при заданных I, L, cosφ)',xLabel='Сечение, мм²',yLabel='ΔU, %';
      let rows;try{rows=T.find(t=>t.id==='cablemulti').fn(v);}catch(e){return chartEmpty(title,xLabel,yLabel);}
      const estimate=v.calcMode==='estimate',chosen=chartRowNum(rows,/^Минимальное найденное сечение/),insul=v.insul==='xlpe'?'xlpe':'pvc',Tins=estimate?(insul==='xlpe'?90:70):cableConductorTemp(insul,cableProfile());
      if(chosen===null||!(Number(v.U)>0)||!(Number(v.L)>=0))return chartEmpty(title,xLabel,yLabel);
      const ph=Number(v.ph),fac=ph===3?Math.sqrt(3):2,cos=ph===0?1:Number(v.cos),rho=earho(v.mat,Tins),duAt=S=>fac*Number(v.I)*rho*Number(v.L)/S*cos/Number(v.U)*100,curRow=chartRowNum(rows,/^Падение напряжения при (?!20)/),cur=curRow!==null?curRow:duAt(chosen);
      const sections=[1.5,2.5,4,6,10,16,25,35,50,70,95,120,150,185,240].filter(S=>S<=Number(v.Smax||240));if(!sections.includes(chosen))sections.push(chosen);sections.sort((a,b)=>a-b);
      const pts=sections.map(S=>({x:S,y:duAt(S)}));
      return{title,xLabel,yLabel,xMin:0,yMin:0,trend:false,series:[{name:`ΔU при ${cableTempLabel(insul,Tins)}`,points:pts.map(p=>Math.abs(p.x-chosen)<1e-9?{x:p.x,y:cur,current:true,label:`${fm(chosen,2)} мм²: ${fm(cur,2)} %`}:p)}],refs:[{type:'hline',value:Number(v.drop),label:`Предел ${fm(v.drop,2)} %`,tone:'warn'}]};
    },
    // 14. cable_sizing_full — ΔU от сечения по выбранной модели
    cable_sizing_full: function(v){
      const title='Падение напряжения от сечения (при заданных I, L и cosφ)',xLabel='Сечение, мм²',yLabel='ΔU, %';
      let rows;try{rows=T.find(t=>t.id==='cable_sizing_full').fn(v);}catch(e){return chartEmpty(title,xLabel,yLabel);}
      const chosen=chartRowNum(rows,/^(Минимальное сечение по расчёту|Предварительное сечение без таблицы допустимого тока)/),cur=chartRowNum(rows,/^(Расчётное падение напряжения|Падение напряжения \(предварительно\))/);
      if(chosen===null||cur===null||!(chosen>0)||!(cur>=0))return chartEmpty(title,xLabel,yLabel);
      const C=cur*chosen,sections=[1.5,2.5,4,6,10,16,25,35,50,70,95,120,150,185,240,300,400];if(!sections.includes(chosen))sections.push(chosen);sections.sort((a,b)=>a-b);
      const pts=sections.map(S=>({x:S,y:C/S}));
      return{title,xLabel,yLabel,xMin:0,yMin:0,trend:false,series:[{name:'ΔU по модели расчёта',points:pts.map(p=>Math.abs(p.x-chosen)<1e-9?{x:p.x,y:cur,current:true,label:`${fm(chosen,2)} мм²: ${fm(cur,2)} %`}:p)}],refs:[{type:'hline',value:Number(v.du),label:`Предел ${fm(v.du,2)} %`,tone:'warn'}]};
    },
    // 15. cable_protect — время-токовая проверка кабеля и защиты
    cable_protect: function(v){
      const title='Время-токовая проверка кабеля и защиты',xLabel='Ток, А',yLabel='Время, с';
      if(v.calcMode==='estimate')return chartEmpty(title,xLabel,yLabel);
      const izInput=optionalPositiveInput(v.Iz),Iz=Number(izInput.provided&&!izInput.invalid?izInput.value:cableProtectAmpacityContext(v).tableIz);
      const Ib=Number(v.Ib),In=Number(v.In),Ik=Number(v.Ik),t=Number(v.t),k=Number(v.k),S=Number(v.S);
      if(![Ib,In,Iz,Ik,t,k,S].every(Number.isFinite)||Ib<0||!(In>0)||!(Iz>0)||!(Ik>0)||!(t>0)||!(k>0)||!(S>0))return chartEmpty(title,xLabel,yLabel);
      const kS=k*S,tAllow=I=>Math.pow(kS/I,2),xMin=Math.max(0.5,Math.min(In*.5,Math.max(Ib*.5,0.5),Ik/100)),xMax=Math.max(Ik,Number(v.Isc)||0,In*2)*1.2;
      const xs=Array.from({length:41},(_,i)=>Math.pow(10,Math.log10(xMin)+i*(Math.log10(xMax)-Math.log10(xMin))/40));
      const limitAtIk=tAllow(Ik),ok=t<=limitAtIk+1e-12;
      const refs=[{type:'hline',value:t,label:`t откл. = ${fm(t,2)} с`,tone:ok?'ok':'bad'},{type:'vline',value:In,label:`In = ${fm(In,0)} А`,tone:'accent'},{type:'vline',value:Iz,label:`Iz = ${fm(Iz,0)} А`,tone:'ok'},{type:'vline',value:Ik,label:`Ik = ${fmtBig(Ik)} А`,tone:'warn'}];
      if(Math.abs(Ib-In)>1e-9)refs.splice(1,0,{type:'vline',value:Ib,label:`Ib = ${fm(Ib,0)} А`,tone:'muted'});
      return{title,xLabel,yLabel,xScale:'log',yScale:'log',trend:false,dots:true,series:[{name:'Допустимое время кабеля (k·S / I)²',points:xs.map(I=>({x:I,y:tAllow(I)}))},{name:'Введённая точка отключения',points:[{x:Ik,y:t,current:true,label:`${fmtBig(Ik)} А: ${fm(t,2)} с ${ok?'✓':'✕'}`}]}],refs,note:'Кривая — допустимое время кабеля по I²t ≤ (k·S)²; точка — введённые ток и время отключения. Точная время-токовая характеристика аппарата не строится: сверяйте её с паспортом защиты.'};
    },
    // 16. cablethermal — допустимое время кабеля от тока КЗ
    cablethermal: function(v){
      const title='Термическая стойкость кабеля: допустимое время от тока',xLabel='Ток КЗ, А',yLabel='Время, с';
      const Ik=Number(v.Ik)*1000,t=Number(v.t),S=Number(v.S),K=Number(v.K),eps=v.epsilon==null?1:Number(v.epsilon);
      if(![Ik,t,S,K,eps].every(Number.isFinite)||!(Ik>0)||!(t>0)||!(S>0)||!(K>0)||!(eps>=1))return chartEmpty(title,xLabel,yLabel);
      const cap=eps*K*S,tAllow=I=>Math.pow(cap/I,2),xMin=Math.max(10,Ik/50),xMax=Math.max(Ik*2,10),xs=Array.from({length:41},(_,i)=>Math.pow(10,Math.log10(xMin)+i*(Math.log10(xMax)-Math.log10(xMin))/40));
      const ok=t<=tAllow(Ik)+1e-12;
      return{title,xLabel,yLabel,xScale:'log',yScale:'log',trend:false,dots:true,series:[{name:`Допустимое время при (ε·K·S)²`,points:xs.map(I=>({x:I,y:tAllow(I)}))},{name:'Введённая точка',points:[{x:Ik,y:t,current:true,label:`${fmtBig(Ik)} А: ${fm(t,2)} с ${ok?'✓':'✕'}`}]}],refs:[{type:'hline',value:t,label:`t = ${fm(t,2)} с`,tone:ok?'ok':'bad'},{type:'vline',value:Ik,label:`Iк = ${fmtBig(Ik)} А`,tone:'warn'}],note:'Линия — допустимое время по адиабатической модели I²t ≤ (ε·K·S)²; точка — введённые ток и время. При I²t защиты используйте паспортную энергию пропускания.'};
    },
    // 17. battery_runtime — время работы от мощности нагрузки
    battery_runtime: function(v){
      const title='Время работы аккумулятора от мощности нагрузки',xLabel='Мощность нагрузки, Вт',yLabel='Время работы, ч';
      const Ah=Number(v.Ah),U=Number(v.U),P=Number(v.P),eta=Number(v.eta),dod=Number(v.dod),k=Number(v.k);
      if(![Ah,U,P,eta,dod,k].every(Number.isFinite)||!(Ah>0)||!(U>0)||!(P>0)||!(eta>0)||eta>1||!(dod>0)||dod>1||!(k>0)||k>1)return chartEmpty(title,xLabel,yLabel);
      const E=Ah*U*dod*k*eta;if(!(E>0))return chartEmpty(title,xLabel,yLabel);
      const xMin=P*.25,xMax=P*2.5,xs=Array.from({length:41},(_,i)=>xMin+(xMax-xMin)*i/40),cur=E/P;
      return{title,xLabel,yLabel,xMin:0,yMin:0,trend:false,dots:true,series:[{name:'Линейная оценка t = E / P',points:xs.map(x=>({x,y:E/x}))},{name:'Текущая нагрузка',points:[{x:P,y:cur,current:true,label:`${fm(P,1)} Вт: ${fm(cur,2)} ч`}]}],refs:[{type:'vline',value:P,label:`P = ${fm(P,1)} Вт`,tone:'accent'}],note:'Упрощённая энергетическая модель: E = Ah·U·DoD·k·η. Не учитывает кривую разряда, просадку напряжения, старение и пиковые нагрузки; для больших токов используйте паспортную кривую/закон Пойкерта.'};
    },
    // 18. asu_dc_ups_select — требуемая ёмкость от автономности
    asu_dc_ups_select: function(v){
      const title='Требуемая ёмкость аккумулятора от автономности',xLabel='Автономность, ч',yLabel='Требуемая ёмкость, А·ч';
      const U=Number(v.U),I=Number(v.I),time=Number(v.time),eta=Number(v.eta),dod=Number(v.DoD),age=Number(v.age);
      if(![U,I,time,eta,dod,age].every(Number.isFinite)||!(U>0)||!(I>0)||!(time>0)||!(eta>0)||eta>1||!(dod>0)||dod>1||!(age>=1))return chartEmpty(title,xLabel,yLabel);
      const rate=I*age/(eta*dod),cur=rate*time,xMax=time*2,xs=Array.from({length:41},(_,i)=>xMax*i/40);
      return{title,xLabel,yLabel,xMin:0,yMin:0,trend:false,dots:true,series:[{name:'Ah(t) = I·t·kстарения /(η·DoD)',points:xs.map(x=>({x,y:rate*x}))},{name:'Заданная автономность',points:[{x:time,y:cur,current:true,label:`${fm(time,2)} ч: ${fm(cur,2)} А·ч`}]}],refs:[{type:'vline',value:time,label:`t = ${fm(time,2)} ч`,tone:'accent'}],note:'Линейная оценка по среднему току: Ah ≈ I·t·kстарения/(η·DoD). Не учитывает разрядную характеристику, температуру, старение сверх коэффициента и пиковые нагрузки; проверьте паспорт батареи и DC-UPS.'};
    },
    // 19. emergency_lighting — требуемая ёмкость батареи от автономности
    emergency_lighting: function(v){
      const title='Ёмкость батареи аварийного освещения от автономности',xLabel='Автономность, ч',yLabel='Требуемая ёмкость, А·ч';
      const n=Number(v.n),P=Number(v.P),t=Number(v.t),eta=Number(v.eta),U=Number(v.U),dod=Number(v.dod),reserve=Number(v.reserve);
      if(!Number.isInteger(n)||n<1||![P,t,eta,U,dod,reserve].every(Number.isFinite)||!(P>0)||!(t>0)||!(eta>0)||eta>1||!(U>0)||!(dod>0)||dod>1||reserve<0)return chartEmpty(title,xLabel,yLabel);
      const totalP=n*P,rate=totalP/(U*eta*dod)*(1+reserve/100),cur=rate*t,xMax=t*2,xs=Array.from({length:41},(_,i)=>xMax*i/40);
      return{title,xLabel,yLabel,xMin:0,yMin:0,trend:false,dots:true,series:[{name:'Ah(t) = PΣ·t·(1+запас)/(U·η·DoD)',points:xs.map(x=>({x,y:rate*x}))},{name:'Заданная автономность',points:[{x:t,y:cur,current:true,label:`${fm(t,2)} ч: ${fm(cur,2)} А·ч`}]}],refs:[{type:'vline',value:t,label:`t = ${fm(t,2)} ч`,tone:'accent'}],note:'Линейная энергетическая оценка для аварийного освещения; не учитывает пусковые токи драйверов, температурное снижение ёмкости, старение и требования к светильникам. Проверьте паспорт батареи и проекта.'};
    }
  };
  T.push({id:'thermal_relay_select',s:'prot',w:32,n:'Подбор теплового реле по току двигателя',y:'тепловое реле перегрузки ртл рти ртт lrd lr9 nr2 tf42 ta25du подбор уставка диапазон двигатель каталог',
   lazyData:{script:'protection-devices-data.js',global:'EAProtectionDevicesData'},
   f:[['I','Номинальный ток двигателя по шильдику',18,'А'],['k','Коэффициент запаса уставки (1,05…1,15)',1.05,''],['mfr','Производитель','all','',[['all','Все производители'],['RTL','РТЛ (КЭАЗ)'],['RTI','РТИ (ИЭК)'],['RTT','РТТ'],['Schneider','Schneider Electric'],['CHINT','CHINT'],['ABB','ABB']]],['st','Статус записей каталога','verified','',[['verified','только подтверждённые каталогом'],['partially_verified','подтверждённые и частично подтверждённые'],['all','все, включая неподтверждённые']]]],
   fn(v){
    const I=Number(v.I),k=Number(v.k),mfr=String(v.mfr),st=String(v.st);
    if(!Number.isFinite(I)||I<=0||I>1000)return[['Ошибка ввода','Ток двигателя должен быть больше 0 и не более 1000 А','','bad']];
    if(!Number.isFinite(k)||k<1||k>1.3)return[['Ошибка ввода','Коэффициент запаса уставки — от 1,0 до 1,3 (обычно 1,05…1,15)','','bad']];
    if(['all','RTL','RTI','RTT','Schneider','CHINT','ABB'].indexOf(mfr)<0)return[['Ошибка ввода','Выберите производителя из списка','','bad']];
    if(['verified','partially_verified','all'].indexOf(st)<0)return[['Ошибка ввода','Выберите фильтр статуса записей из списка','','bad']];
    try{const rows=PD().relayResultRows(I,{factor:k,manufacturer:mfr,status:st});rows.push(ROW.limitation('Граница проверки','Диапазон уставки выбран по встроенной матрице и каталогу; точный класс расцепления, допустимое число пусков и координацию с пускателем сверьте с паспортом конкретного реле и таблицами изготовителя.','', 'thermal.relay.scope',{limitationText:'подбор теплового реле предварительный: сверьте диапазон, класс расцепления и координацию с паспортом изготовителя'}));return rows;}
    catch(e){return[['Расчёт не выполнен','база аппаратов защиты не загружена: '+String(e&&e.message||e),'','bad']];}
   },
   th:'Реле выбирают по каталожному диапазону уставки: он должен включать требуемую уставку 1,05…1,15·Iном. База содержит матрицу 32 диапазонов и 271 запись по каталогам КЭАЗ, ИЭК (РТИ), РТТ, Schneider TeSys, CHINT NR2, ABB TF/TA; у каждой записи свой статус (verified / partially_verified / not_confirmed) и source_key. Неподтверждённые записи не выдаются по умолчанию, снятые с производства помечаются отдельно; позиции, отсутствующие в каталогах, из матрицы выведены. Диапазон и класс расцепления выбранного реле сверяйте с паспортом: матрица не заменяет таблицы изготовителя и координацию с пускателем.',
   t:[[{I:18},0,18,.001],[{I:18},1,18.9,.001],[{I:18},2,'12.0-18.0 А'],[{I:18,mfr:'ABB',st:'all'},2,'12.0-18.0 А']]});
  T.push({id:'rcd_type_select',s:'prot',w:33,n:'УЗО: тип по форме тока и уставка',y:'узо дифавтомат тип ac a b f уставка 30 ма 10 ма 300 ма защита от поражения током селективность',
   lazyData:{script:'protection-devices-data.js',global:'EAProtectionDevicesData'},
   f:[['purpose','Назначение защиты','people','',[['people','Защита людей (прямое и косвенное прикосновение)'],['fire','Защита от возгорания из-за токов утечки'],['equipment','Защита оборудования']]],['currentType','Форма дифференциального тока','ac','',[['ac','Переменный синусоидальный'],['pulsating','Пульсирующий постоянный'],['smooth','Сглаженный постоянный (преобразователи)']]],['sel','Требуется селективность с нижестоящим УЗО',false,'']],
   fn(v){
    const purpose=String(v.purpose),cur=String(v.currentType);
    if(['people','fire','equipment'].indexOf(purpose)<0)return[['Ошибка ввода','Выберите назначение защиты из списка','','bad']];
    if(['ac','pulsating','smooth'].indexOf(cur)<0)return[['Ошибка ввода','Выберите форму дифференциального тока из списка','','bad']];
    try{return PD().rcdResultRows({purpose:purpose,currentType:cur,selectivity:!!v.sel});}
    catch(e){return[['Расчёт не выполнен','база аппаратов защиты не загружена: '+String(e&&e.message||e),'','bad']];}
   },
   th:'Тип УЗО определяется формой дифференциального тока: AC — синусоидальный, A — переменный и пульсирующий постоянный, F — до 1 кГц, B — постоянный и сглаженный выпрямленный. Уставка: для защиты людей в розеточных цепях до 20 А — не более 30 мА (10 мА для особых помещений), для защиты от возгорания — 300 мА. Типы AC и A подтверждены каталогами Acti9 и ABB F200; тип B в базе только описан, каталогом не подтверждён, поэтому результат помечается как требующий сверки.',
   t:[[{purpose:'people'},0,30,0],[{purpose:'fire'},0,300,0],[{currentType:'smooth'},1,'B'],[{currentType:'pulsating'},1,'A']]});
  /* Освещение: нагрузка сети, метод светового потока, LED-лента. */
  T.push({id:'lighting_load',s:'sil',w:31,n:'Освещение: нагрузка осветительной сети',y:'освещение нагрузка светильники лампа мощность ток группа автомат сечение линия расчёт освещения',
   f:[['n','Количество светильников',12,'шт'],['P','Мощность одного светильника',20,'Вт'],['cos','cosφ светильника/драйвера',.95,''],['U','Напряжение сети',230,'В'],['ph','Фазность группы',1,'',[[1,'1 фаза (L–N)'],[3,'3 фазы (L1–L2–L3)']]],['reserve','Запас по току и мощности',10,'%']],
   fn(v){const n=Number(v.n),P=Number(v.P),cos=Number(v.cos),U=Number(v.U),ph=Number(v.ph),reserve=Number(v.reserve);
    if(!Number.isInteger(n)||n<1||n>1e6||![P,cos,U,reserve].every(Number.isFinite)||P<=0||P>1e7||cos<=0||cos>1||U<=0||U>1e6||![1,3].includes(ph)||reserve<0||reserve>100)return[['Ошибка ввода','Количество светильников — целое 1…1 000 000; мощность > 0 до 10 МВт; cosφ в (0;1]; U > 0; фазность 1 или 3; запас 0…100 %','','bad']];
    const Ptotal=n*P/1000,S=Ptotal/cos,Q=Math.sqrt(Math.max(0,S*S-Ptotal*Ptotal)),k=ph===3?Math.sqrt(3):1,I=S*1000/(k*U),Ir=I*(1+reserve/100),Pr=Ptotal*(1+reserve/100),series=[6,10,16,20,25,32,40,50,63,80,100,125,160,200,250],br=series.find(x=>x>=Ir);
    const rows=[['Суммарная активная мощность',Ptotal,'кВт'],['Суммарная полная мощность',S,'кВА'],['Суммарная реактивная мощность',Q,'квар'],['Расчётный ток нагрузки',I,'А'],['Ток с учётом запаса',Ir,'А'],['Активная мощность с запасом',Pr,'кВт'],['Ориентир по номиналу автомата',br==null?'выше 250 А — проверьте вручную':br,br==null?'':'А']];
    if(ph===3)rows.push(['Активная мощность на фазу',Ptotal/3,'кВт'],['Ток линии (на фазу)',I,'А']);
    if(cos<0.9)rows.push(['Коэффициент мощности',`cosφ = ${fm(cos,3)}`,'','warn']);
    rows.push(['Какой итог брать','Для питания группы берите «Расчётный ток нагрузки» и «Ток с учётом запаса»; для выбора автомата — «Ориентир по номиналу автомата», затем проверьте его в расчёте автомата и кабеля.',''],['Допущения расчёта','Все светильники одинаковые и включены одновременно; cosφ принят постоянным; пусковые/бросовые токи LED-драйверов и ток утечки не моделируются — проверьте в связанных расчётах.','']);
    return rows;},
   advice(v){const cos=Number(v.cos),n=Number(v.n),P=Number(v.P),U=Number(v.U);if(!(cos>0&&cos<=1)||!(n>0)||!(P>0)||!(U>0)||cos>=0.9)return'';return '<div class="norm-advice"><b>Что проверить по результату</b><p>Таблица показывает только выявленные особенности расчёта.</p><table class="norm-link-table"><thead><tr><th>Показатель</th><th>Значение</th><th>Что сделать</th></tr></thead><tbody><tr><td><b>Коэффициент мощности</b></td><td>cosφ = '+fm(cos,3)+'</td><td>Проверьте реактивную мощность и возможность её компенсации; для светодиодных драйверов уточните cosφ по паспорту.</td></tr></tbody></table></div>';},
   th:'PΣ=n·P; S=PΣ/cosφ; Q=√(S²−P²); для 1 фазы I=S/(U·cosφ), для симметричных 3 фаз I=S/(√3·U·cosφ). Ток и мощность с запасом умножаются на (1+запас/100). Ориентир автомата — ближайший больший номинал ряда 6…250 А; это не проверка защиты кабеля и пусковых токов. Для выбора автомата и кабеля используйте связанные расчёты.',t:[[{},0,.24,.0001],[{n:1,P:100,U:230,ph:1,cos:1,reserve:0},3,100/230,.0001]]});
  /* Освещение: расширенный метод коэффициента использования (тип помещения,
   * размеры, индекс помещения, отражение и η по таблице) и точечный метод. */
  function lightingFluxState(v){
    const roomId=String(v.room||'custom'),sizing=String(v.sizing||'area'),etaMode=String(v.etaMode||'manual'),lampId=String(v.lamp||'custom');
    if(!LD)return{error:'данные освещения не загружены'};
    if(roomId!=='custom'&&!LD.room(roomId))return{error:'Выберите тип помещения из списка'};
    if(!['area','room'].includes(sizing))return{error:'Выберите способ задания площади из списка'};
    if(!['manual','table'].includes(etaMode))return{error:'Выберите способ задания η из списка'};
    if(lampId!=='custom'&&!LD.LUMINAIRE_BY_ID[lampId])return{error:'Выберите тип светильника из списка'};
    const roomInfo=roomId==='custom'?null:LD.room(roomId);
    let E;
    if(roomId==='custom'){
      E=Number(v.E);
      if(!Number.isFinite(E)||E<=0||E>1e6)return{error:'E > 0 и не более 1 000 000 лк'};
    }else E=roomInfo.E;
    let S,L=null,W=null,H=null,hp=null,h=null,index=null;
    if(sizing==='area'){
      S=Number(v.S);
      if(!Number.isFinite(S)||S<=0||S>1e6)return{error:'S > 0 и не более 1 000 000 м²'};
    }else{
      L=Number(v.L);W=Number(v.W);H=Number(v.H);hp=Number(v.hp);
      if(![L,W,H,hp].every(Number.isFinite)||L<=0||W<=0||H<=0||L>1e5||W>1e5||H>1e4||hp<0||hp>=H)return{error:'Размеры помещения L, W, H > 0; высота рабочей поверхности 0 ≤ hр < H'};
      S=L*W;h=H-hp;index=S/(h*(L+W));
    }
    const MF=Number(v.MF),z=Number(v.z);
    if(!Number.isFinite(MF)||MF<=0||MF>1)return{error:'MF в (0;1]'};
    if(!Number.isFinite(z)||z<=0||z>3)return{error:'z в (0;3]'};
    let eta,lumType=null,reflId=null,refl=null;
    if(etaMode==='manual'){
      eta=Number(v.eta);
      if(!Number.isFinite(eta)||eta<=0||eta>1)return{error:'η в (0;1]'};
    }else{
      if(sizing!=='room')return{error:'Для η по таблице задайте размеры помещения (L, W, H, hр)'};
      lumType=String(v.lumType||'');reflId=String(v.refl||'');
      if(!LD.ETA_TABLES[lumType])return{error:'Выберите тип КСС светильника из списка'};
      refl=LD.REFLECTANCE_BY_ID[reflId];
      if(!refl)return{error:'Выберите пресет отражения поверхностей из списка'};
      eta=LD.utilization(lumType,reflId,index);
      if(!(eta>0))return{error:'Не удалось определить η по индексу помещения'};
    }
    let F,Pl;
    if(lampId==='custom'){
      F=Number(v.F);Pl=Number(v.Pl);
      if(!Number.isFinite(F)||F<=0||F>1e7)return{error:'F > 0 и не более 10 000 000 лм'};
      if(!Number.isFinite(Pl)||Pl<0||Pl>1e6)return{error:'Pl ≥ 0 и не более 1 000 000 Вт'};
    }else{
      const lamp=LD.LUMINAIRE_BY_ID[lampId];F=lamp.F;Pl=lamp.Pl;
    }
    const Nset=Number(v.Nset);
    if(!Number.isInteger(Nset)||Nset<0||Nset>1e7)return{error:'Nset — целое число ≥ 0'};
    const Fsum=E*S*z/(eta*MF),Nreq=Fsum/F,Nrec=Math.max(1,Math.ceil(Nreq-1e-9)),Nuse=Nset>0?Nset:Nrec,Eact=Nuse*F*eta*MF/(S*z),ok=Eact>=E-1e-9,Psp=Nuse*Pl/S;
    return{E,S,L,W,H,hp,h,index,MF,z,eta,lumType,reflId,refl,roomId,roomInfo,sizing,etaMode,lampId,F,Pl,Nset,Fsum,Nreq,Nrec,Nuse,Eact,ok,Psp};
  }
  T.push({id:'lighting_flux',adv:["hp","MF","z","etaMode","lumType","refl","eta","lamp","Nset"],s:'sil',w:32,n:'Освещённость помещения: метод светового потока',y:'освещение освещённость световой поток люмен люкс светильники помещение метод коэффициента использования MF тип помещения размеры индекс помещения отражение η',
   f:[
    ['room','Тип помещения (норма освещённости)','custom','',[['custom','Своя освещённость (ввести E)']].concat(LD.ROOM_OPTIONS)],
    ['E','Нормируемая освещённость',300,'лк'],
    ['sizing','Как задать площадь','area','',[['area','По площади S'],['room','По размерам помещения']]],
    ['S','Площадь помещения',20,'м²'],
    ['L','Длина помещения',5,'м'],
    ['W','Ширина помещения',4,'м'],
    ['H','Высота помещения',3,'м'],
    ['hp','Высота рабочей поверхности',.8,'м'],
    ['MF','Коэффициент эксплуатации MF (1/Kз)',.8,''],
    ['z','Коэффициент неравномерности z',1.15,''],
    ['etaMode','Как задать коэффициент использования η','manual','',[['manual','Вручную'],['table','По индексу помещения и отражению (ориентир)']]],
    ['lumType','Тип КСС светильника','direct','',LD.ETA_OPTIONS],
    ['refl','Отражение потолка/стен/пола','80/50/30','',LD.REFLECTANCE_PRESETS.map(x=>[x.id,x.label])],
    ['eta','Коэффициент использования светового потока η',.5,''],
    ['lamp','Тип светильника (пресет)','custom','',LD.LAMP_OPTIONS],
    ['F','Световой поток одного светильника',3000,'лм'],
    ['Pl','Мощность одного светильника',30,'Вт'],
    ['Nset','Заданное количество светильников (0 — подобрать)',0,'шт']
   ],
   show:{
    E:[{field:'room',equals:'custom'}],
    S:[{field:'sizing',equals:'area'}],
    L:[{field:'sizing',equals:'room'}],
    W:[{field:'sizing',equals:'room'}],
    H:[{field:'sizing',equals:'room'}],
    hp:[{field:'sizing',equals:'room'}],
    lumType:[{field:'etaMode',equals:'table'}],
    refl:[{field:'etaMode',equals:'table'}],
    eta:[{field:'etaMode',equals:'manual'}],
    F:[{field:'lamp',equals:'custom'}],
    Pl:[{field:'lamp',equals:'custom'}]
   },
   fn(v){const s=lightingFluxState(v);if(s.error)return[['Ошибка ввода',s.error,'','bad']];
    const rows=[['Требуемый суммарный световой поток',s.Fsum,'лм'],['Расчётное количество светильников',s.Nreq,'шт'],['Рекомендуемое количество светильников',s.Nrec,'шт'],['Количество светильников для проверки',s.Nuse,'шт'],['Фактическая средняя освещённость',s.Eact,'лк',s.ok?'ok':'bad'],['Проверка нормируемой освещённости',s.ok?'выполняется':'не выполняется — увеличьте количество светильников или световой поток','',s.ok?'ok':'bad'],['Отклонение от нормируемой освещённости',(s.Eact-s.E)/s.E*100,'%'],['Удельная мощность освещения',s.Psp,'Вт/м²']];
    if(s.roomInfo)rows.push(['Тип помещения',s.roomInfo.label,''],['Норма освещённости по типу помещения',s.E,'лк']);
    if(s.sizing==='room')rows.push(['Площадь по размерам',s.S,'м²'],['Расчётная высота h = H − hр',s.h,'м'],['Индекс помещения i = S/(h·(L+W))',s.index,'']);
    if(s.etaMode==='table')rows.push(['η по индексу помещения и отражению',s.eta,''],['Отражение потолка/стен/пола',s.reflId+' ('+Math.round(s.refl.ceiling*100)+'/'+Math.round(s.refl.walls*100)+'/'+Math.round(s.refl.floor*100)+' %)','']);
    rows.push(['Коэффициент запаса Kз = 1/MF',1/s.MF,''],['Какой итог брать','Для проверки помещения берите «Фактическая средняя освещённость» и строку «Проверка нормируемой освещённости»; для закупки — «Рекомендуемое количество светильников». Это средняя освещённость, а не проверка равномерности и слепящего действия.',''],['Допущения расчёта','Метод коэффициента использования светового потока даёт среднюю освещённость; η, MF, z и световой поток должны быть подтверждены фотометрическими данными и условиями эксплуатации. η по таблице — ориентировочная оценка по классу КСС и отражению, а не фотометрия конкретного светильника. Точный расчёт — по КСС и фотометрическому файлу производителя.','']);
    return rows;},
   advice(v){const s=lightingFluxState(v);if(s.error)return'';if(s.Eact>=s.E-1e-9&&s.Eact<=1.5*s.E)return'';const items=[];if(s.Eact<s.E-1e-9)items.push(['Недостаток освещённости',`${fm(s.Eact,1)} лк при норме ${fm(s.E,1)} лк`,'Увеличьте количество светильников или световой поток; для выбранного Nset проверьте η и MF по фактическим данным.']);else items.push(['Избыток освещённости',`${fm(s.Eact,1)} лк при норме ${fm(s.E,1)} лк`,'Проверьте, не завышены ли световой поток/количество; при необходимости уменьшите N или поток для экономии.']);return '<div class="norm-advice"><b>Что проверить по результату</b><p>Таблица показывает только выявленные отклонения.</p><table class="norm-link-table"><thead><tr><th>Показатель</th><th>Значение</th><th>Что сделать</th></tr></thead><tbody>'+items.map(r=>`<tr><td><b>${r[0]}</b></td><td>${r[1]}</td><td>${r[2]}</td></tr>`).join('')+'</tbody></table></div>';},
   th:'Nрасч = E·S·z/(F·η·MF), где F — световой поток одного светильника, η — коэффициент использования светового потока, MF — коэффициент эксплуатации (обратный коэффициенту запаса Kз: MF≈1/Kз), z — коэффициент неравномерности. При задании размеров S=L·W, h=H−hр, индекс помещения i=L·W/(h·(L+W)); η может задаваться вручную или ориентировочно по классу КСС, пресету отражения и индексу помещения. Рекомендуемое количество округляется вверх; фактическая средняя освещённость Eф=N·F·η·MF/(S·z). Нормы типовых помещений приведены по СП 52.13330.2016, СанПиН 1.2.3685-21 и EN 12464-1:2021 (справочно); без фотометрических данных результат ориентировочный и не подтверждает равномерность или норму для конкретного помещения.',t:[[{E:300,S:20,MF:.8,z:1.15,F:3000,eta:.5,Pl:30,Nset:0},0,17250,.001],[{E:300,S:20,MF:.8,z:1.15,F:3000,eta:.5,Pl:30,Nset:0},2,6,0],[{room:'office',S:20},0,300*20*1.15/(.5*.8),.001],[{sizing:'room',L:5,W:4,H:3,hp:.8,etaMode:'table',lumType:'direct',refl:'80/50/30',E:300,MF:.8,z:1.15,F:3000,Pl:30,Nset:0},4,314.295652,.001],[{lamp:'led_panel_36',Nset:0},0,17250,.001]]});
  T.push({id:'lighting_norm',s:'sil',w:34,n:'Норма освещённости по типу помещения: E, UGR, Ra, Kп',y:'освещение норма освещённость тип помещения офис жилая класс склад UGR Ra пульсация Kп СанПиН СП 52 EN 12464 подбор',
   f:[['room','Тип помещения','office','',LD.ROOM_OPTIONS]],
   fn(v){const id=String(v.room||'');const r=LD.room(id);if(!r)return[['Ошибка ввода','Выберите тип помещения из списка','','bad']];
    return [['Тип помещения',r.label,''],['Нормируемая освещённость Eн',r.E,'лк'],['Равномерность U0 (не менее)',r.Uo==null?'не задана отдельно':r.Uo,'',r.Uo==null?'warn':'ok'],['Объединённый показатель ослеплённости UGR (не более)',r.UGR==null?'не нормируется':r.UGR,'',r.UGR==null?'warn':'ok'],['Индекс цветопередачи Ra (не менее)',r.Ra==null?'не нормируется':r.Ra,'',r.Ra==null?'warn':'ok'],['Коэффициент пульсации Kп, % (не более)',r.Kp==null?'не нормируется':r.Kp,'',r.Kp==null?'warn':'ok'],['Расчётная поверхность',r.plane,''],['Высота расчётной поверхности',r.hp,'м'],['Нормативное основание',r.source,''],...(r.note?[['Примечание',r.note,'','warn']]:[]),['Какой итог брать','Используйте Eн как нормируемую среднюю освещённость в расчёте светового потока или Eн как требуемую освещённость в точечном методе. UGR, Ra и Kп проверяйте по паспорту светильника и фотометрическому расчёту.',''],['Оговорка','Таблица справочная и не заменяет задание на проектирование; значения для конкретного помещения уточняйте по действующей редакции СП 52.13330.2016 и СанПиН 1.2.3685-21.','','warn']];},
   th:'Таблица типовых норм освещённости составлена по СП 52.13330.2016 (табл. Л.1, Л.2), СанПиН 1.2.3685-21 и справочно BS EN 12464-1:2021. Для каждого помещения задаются нормируемая средняя освещённость Eн, равномерность U0, ограничение ослеплённости UGR, индекс цветопередачи Ra, коэффициент пульсации Kп, расчётная плоскость и её высота. Если показатель не нормируется в источнике, в результате это показывается явно, а не подставляется значение другого норматива.',t:[[{room:'office'},1,300,0],[{room:'classroom'},4,90,0],[{room:'warehouse'},1,75,0]]});
  function lightingPointState(v){
    const Ereq=Number(v.Ereq),I=Number(v.I),h=Number(v.h),r=Number(v.r),MF=Number(v.MF),n=Number(v.n);
    if(![Ereq,I,h,r,MF,n].every(Number.isFinite)||Ereq<=0||Ereq>1e6||I<=0||I>1e7||h<=0||h>1e4||r<0||r>1e4||MF<=0||MF>1||!Number.isInteger(n)||n<1||n>1e6)return{error:'invalid input'};
    const d=Math.hypot(h,r),cos=h/d,alpha=Math.atan2(r,h)*180/Math.PI,cos3=cos*cos*cos,E1=I*cos3/(h*h*MF),E=n*E1;
    return{Ereq,I,h,r,MF,n,d,cos,cos3,alpha,E1,E,ok:E>=Ereq-1e-9};
  }
  T.push({id:'lighting_point',s:'sil',w:35,n:'Точечный метод освещённости: E = Iα·cos³α/(h²·MF)',y:'освещение точечный метод освещённость сила света кандела угол высота подвеса расчётная точка cos3 MF проверка',
   f:[['Ereq','Требуемая освещённость в точке',300,'лк'],['I','Сила света в направлении точки (Iα)',1000,'кд'],['h','Высота светильника над расчётной поверхностью',2.5,'м'],['r','Горизонтальное расстояние от проекции светильника до точки',0,'м'],['MF','Коэффициент эксплуатации MF',.8,''],['n','Количество одинаковых светильников, дающих свет в точке',1,'шт']],
   fn(v){const Ereq=Number(v.Ereq),I=Number(v.I),h=Number(v.h),r=Number(v.r),MF=Number(v.MF),n=Number(v.n);
    if(![Ereq,I,h,r,MF,n].every(Number.isFinite)||Ereq<=0||Ereq>1e6||I<=0||I>1e7||h<=0||h>1e4||r<0||r>1e4||MF<=0||MF>1||!Number.isInteger(n)||n<1||n>1e6)return[['Ошибка ввода','Ereq > 0; I > 0; h > 0; r ≥ 0; MF в (0;1]; n — целое 1…1 000 000','','bad']];
    const d=Math.hypot(h,r),cos=h/d,alpha=Math.atan2(r,h)*180/Math.PI,cos3=cos*cos*cos,E1=I*cos3/(h*h*MF),E=n*E1,ok=E>=Ereq-1e-9;
    return[['Угол падения луча α',alpha,'°'],['Косинус угла cos α',cos,''],['cos³ α',cos3,''],['Расстояние от светильника до точки',d,'м'],['Освещённость от одного светильника',E1,'лк'],['Суммарная освещённость в точке',E,'лк',ok?'ok':'bad'],['Проверка требуемой освещённости',ok?'выполняется':'не выполняется — увеличьте силу света, количество или уменьшите высоту/относ','',ok?'ok':'bad'],['Отношение E/Eтреб',E/Ereq,''],['Какой итог брать','Для проверки расчётной точки берите «Суммарная освещённость в точке» и строку «Проверка требуемой освещённости»; для подбора светильника — требуемую силу света Iα = Eтреб·h²·MF/(n·cos³α).',''],ROW.limitation('Допущения расчёта','Формула E = Iα·cos³α/(h²·MF) применима для точечного светильника с известной силой света в направлении точки; отражённая составляющая, затенение, протяжённость светящего тела и суммирование разных КСС не учитываются. Для нескольких светильников предполагаются одинаковые Iα, h и r.','', 'lighting.point.scope',{limitationText:'точечный метод: нужны достоверная КСС и учёт отражённой составляющей, затенения и реальной геометрии'})];},
   advice(v){const s=lightingPointState(v);if(s.error)return'';if(s.ok)return'';return '<div class="norm-advice"><b>Что проверить по результату</b><p>Освещённость в расчётной точке ниже требуемой.</p><table class="norm-link-table"><thead><tr><th>Показатель</th><th>Значение</th><th>Что сделать</th></tr></thead><tbody><tr><td><b>Недостаток освещённости</b></td><td>'+fm(s.E,1)+' лк при требуемых '+fm(s.Ereq,1)+' лк</td><td>Увеличьте силу света/число светильников, уменьшите высоту подвеса или приблизьте светильник к точке; проверьте MF.</td></tr></tbody></table></div>';},
   th:'Для точки на горизонтальной поверхности: α = arctan(r/h), cos α = h/√(h²+r²), E = n·Iα·cos³α/(h²·MF), где Iα — сила света светильника в направлении расчётной точки, кд; h — высота над расчётной поверхностью, м; r — горизонтальное расстояние от проекции светильника до точки, м; MF — коэффициент эксплуатации. Метод дополняет метод коэффициента использования и служит для проверки освещённости в конкретной точке; результат зависит от достоверности КСС и не учитывает переотражённый свет.',t:[[{I:1000,h:2.5,r:0,MF:.8,n:1,Ereq:300},5,200,.001],[{I:1000,h:2.5,r:2.5,MF:.8,n:1,Ereq:100},5,1000*Math.pow(Math.cos(Math.PI/4),3)/(6.25*.8),.001],[{n:2,Ereq:300},6,'выполняется']]});
  T.push({id:'luminaire_check',s:'sil',w:36,n:'Проверка светильника: световая отдача, Ra, UGR, Kп, IP',y:'освещение светильник проверка GOST 34819 световая отдача лм вт Ra UGR пульсация Kп IP тип помещения помещение',
   f:[['room','Тип помещения (норма для сравнения)','office','',LD.ROOM_OPTIONS],['Fl','Световой поток светильника',3000,'лм'],['P','Мощность светильника',30,'Вт'],['Ra','Общий индекс цветопередачи Ra',80,''],['UGR','Объединённый показатель ослеплённости UGR',19,''],['Kp','Коэффициент пульсации, %',5,'%'],['IP','Степень защиты IP (число, например 20)',20,''],['env','Условия среды','dry','',LD.IP_ENVIRONMENTS.map(e=>[e.id,e.label])]],
   fn(v){const roomInfo=LD.room(String(v.room||''));if(!roomInfo)return[['Ошибка ввода','Выберите тип помещения из списка','','bad']];
    const Fl=Number(v.Fl),P=Number(v.P),Ra=Number(v.Ra),UGR=Number(v.UGR),Kp=Number(v.Kp),env=LD.IP_ENV_BY_ID[String(v.env||'')];const ip=LD.parseIp(v.IP);
    if(![Fl,P,Ra,UGR,Kp].every(Number.isFinite)||Fl<=0||Fl>1e7||P<=0||P>1e6||Ra<0||Ra>100||UGR<0||UGR>100||Kp<0||Kp>100)return[['Ошибка ввода','Fl > 0; P > 0; Ra 0…100; UGR 0…100; Kп 0…100 %','','bad']];
    if(!ip)return[['Ошибка ввода','IP вводится числом из двух цифр, например 20, 44, 65','','bad']];
    if(!env)return[['Ошибка ввода','Выберите условия среды из списка','','bad']];
    const reqIp=LD.parseIp(env.ip),ipOk=ip.dust>=reqIp.dust&&ip.water>=reqIp.water,efficacy=Fl/P;
    const rows=[['Световая отдача светильника',efficacy,'лм/Вт'],['Норма освещённости помещения для сравнения',roomInfo.label+' — '+roomInfo.E+' лк','']];
    const raOk=roomInfo.Ra==null?null:Ra>=roomInfo.Ra;rows.push(['Проверка Ra',roomInfo.Ra==null?'Ra не нормируется для этого помещения':`Ra = ${fm(Ra,0)} при минимуме ${roomInfo.Ra}`,'',raOk==null?'warn':raOk?'ok':'bad']);
    const ugrOk=roomInfo.UGR==null?null:UGR<=roomInfo.UGR;rows.push(['Проверка UGR',roomInfo.UGR==null?'UGR не нормируется для этого помещения':`UGR = ${fm(UGR,0)} при пределе ${roomInfo.UGR}`,'',ugrOk==null?'warn':ugrOk?'ok':'bad']);
    const kpOk=roomInfo.Kp==null?null:Kp<=roomInfo.Kp;rows.push(['Проверка коэффициента пульсации',roomInfo.Kp==null?'Kп не нормируется для этого помещения':`Kп = ${fm(Kp,1)} % при пределе ${roomInfo.Kp} %`,'',kpOk==null?'warn':kpOk?'ok':'bad']);
    rows.push(['Проверка IP для условий среды',`IP${ip.dust}${ip.water} при требуемом не ниже ${reqIp.text} (${env.label})`,'',ipOk?'ok':'bad'],['Требование к среде',env.note,''],['Какой итог брать','«Световая отдача светильника» используется для сравнения энергоэффективности; проверки Ra, UGR, Kп и IP показывают соответствие нормам выбранного помещения и условий среды.',''],['Оговорка',String((standardRules('pue','luminaire-requirements')||{}).note||''),'','warn']);
    return rows;},
   th:'Световая отдача светильника ηсв = Фсв/P, лм/Вт. Паспортные Ra и Kп сравниваются с нормами выбранного типа помещения, UGR — с предельным значением; для светильников, работающих с экранами, дополнительно учитывают ограничение яркости по EN 12464-1:2021 (5.9.2). Степень защиты IP сравнивается с условиями среды по справочной таблице (сухое IP20, влажное IP24, мокрое IP65, пыльное IP54, наружное IP65). ГОСТ 34819-2021 задаёт светотехнические требования и методы испытаний осветительных приборов, но не заменяет паспорт и протокол испытаний конкретного изделия.',t:[[{room:'office',Fl:3000,P:30,Ra:80,UGR:19,Kp:5,IP:20,env:'dry'},0,100,.001],[{room:'office',Fl:3000,P:30,Ra:80,UGR:19,Kp:5,IP:20,env:'dry'},3,'UGR = 19 при пределе 19'],[{room:'office',Ra:70},2,'Ra = 70 при минимуме 80']]});
  T.push({id:'led_strip_drop',s:'sil',w:37,n:'LED-лента: падение напряжения на ленте и подводе',y:'led лента светодиодная падение напряжения 12 24 вольт сечение дорожек провод подвод допустимое отклонение блок питания',
   f:[['U','Напряжение ленты',24,'В'],['w','Удельная мощность ленты',9.6,'Вт/м'],['L','Длина отрезка ленты',5,'м'],['S','Эквивалентное сечение токоведущих дорожек ленты (на провод)',0.2,'мм²'],['feed','Питание отрезка','one','',[['one','С одного конца'],['both','С двух концов (две линии)']]],['Lc','Длина подводящего кабеля от блока питания',2,'м'],['Sc','Сечение подводящего кабеля',0.75,'мм²'],['dUmax','Допустимое падение напряжения',5,'%']],
   fn(v){const U=Number(v.U),w=Number(v.w),L=Number(v.L),S=Number(v.S),feed=String(v.feed||''),Lc=Number(v.Lc),Sc=Number(v.Sc),dUmax=Number(v.dUmax);
    if(![U,w,L,S,Lc,Sc,dUmax].every(Number.isFinite)||U<=0||U>1000||w<=0||w>1e5||L<=0||L>1e5||S<=0||S>1e4||Lc<0||Lc>1e5||Sc<=0||Sc>1e4||dUmax<=0||dUmax>100)return[['Ошибка ввода','U, w, L, S, Sc, dUmax > 0; Lc ≥ 0; dUmax ≤ 100 %','','bad']];
    if(!['one','both'].includes(feed))return[['Ошибка ввода','Выберите способ питания отрезка из списка','','bad']];
    const rho=0.0175,Pstrip=w*L,I=Pstrip/U,factor=feed==='one'?1:0.25,Icable=I*(feed==='one'?1:0.5),dUstrip=I*rho*L*factor/S,dUcable=2*rho*Lc*Icable/Sc,dUtot=dUstrip+dUcable,dUp=dUtot/U*100,ok=dUp<=dUmax+1e-9,Uend=U-dUtot,Lmax=Math.sqrt(U*dUmax/100*S/(w*rho))*(feed==='one'?1:2),allowedV=U*dUmax/100,needSc=2*rho*Lc*Icable/Math.max(allowedV-dUstrip,1e-12);
    return[['Мощность отрезка ленты',Pstrip,'Вт'],['Ток отрезка',I,'А'],['Падение напряжения на токоведущих дорожках ленты',dUstrip,'В'],['Падение напряжения на подводящем кабеле',dUcable,'В'],['Суммарное падение напряжения',dUtot,'В'],['Падение напряжения',dUp,'%',ok?'ok':'bad'],['Проверка допустимого падения',ok?'выполняется':'не выполняется — сократите отрезок, увеличьте сечение или запитайте с двух концов','',ok?'ok':'bad'],['Напряжение на дальнем конце ленты',Uend,'В'],['Максимальная длина отрезка при заданном ΔU (без подвода)',Lmax,'м'],['Требуемое сечение подводящего кабеля',needSc,'мм²'],['Какой итог брать','Для проверки линии берите «Падение напряжения» и «Напряжение на дальнем конце ленты»; для выбора длины отрезка — «Максимальная длина отрезка при заданном ΔU».',''],['Допущения расчёта','Учтено падение на медных дорожках ленты при распределённой нагрузке и на медном подводящем кабеле (туда и обратно). При питании с двух концов приняты две одинаковые линии и равномерное деление тока; контакты, разъёмы и температурная зависимость сопротивления не моделируются.','']];},
   th:'Pленты = w·L; I = Pленты/U; для распределённой нагрузки по ленте падение на медных дорожках при питании с одного конца ΔUленты = I·ρ·L/S, при питании с двух концов — в 4 раза меньше; ρ = 0,0175 Ом·мм²/м. Падение на подводящем кабеле ΔUкаб = 2·ρ·Lc·Iкаб/Sc. Суммарное ΔU сравнивается с допустимым dUmax·U/100. Это инженерная оценка по постоянному току; проверяйте реальную топологию дорожек и паспорт ленты. Термины и определения светодиодных модулей — ГОСТ Р 54814-2018.',t:[[{},0,48,.001],[{},1,2,.001],[{feed:'both'},6,'выполняется']]});
  T.push({id:'lighting_protect',s:'sil',w:38,n:'Защита освещения: автомат, УЗО и ток утечки драйверов',y:'освещение автомат УЗО дифавтомат ток утечки драйвер led светильники группа защита подбор',
   f:[['n','Количество светильников (драйверов)',12,'шт'],['P','Мощность одного светильника',20,'Вт'],['U','Напряжение сети',230,'В'],['cos','cosφ драйвера/светильника',.95,''],['reserve','Запас по току',10,'%'],['leak','Ток утечки на один драйвер (защитный проводник)',0.5,'мА'],['rcd','Номинальный отключающий дифференциальный ток УЗО',30,'мА',[[10,'10 мА'],[30,'30 мА'],[100,'100 мА'],[300,'300 мА']]],['loadType','Тип нагрузки','led','',[['led','LED-драйверы'],['fluorescent','Люминесцентные светильники'],['incandescent','Лампы накаливания / галоген']]]],
   fn(v){const n=Number(v.n),P=Number(v.P),U=Number(v.U),cos=Number(v.cos),reserve=Number(v.reserve),leak=Number(v.leak),rcd=Number(v.rcd),loadType=String(v.loadType||'');
    if(!Number.isInteger(n)||n<1||n>1e6||![P,U,cos,reserve,leak,rcd].every(Number.isFinite)||P<=0||P>1e7||U<=0||U>1e6||cos<=0||cos>1||reserve<0||reserve>100||leak<0||leak>100||![10,30,100,300].includes(rcd))return[['Ошибка ввода','n — целое 1…1 000 000; P > 0; U > 0; cosφ в (0;1]; запас 0…100 %; утечка 0…100 мА; уставка УЗО 10/30/100/300 мА','','bad']];
    if(!['led','fluorescent','incandescent'].includes(loadType))return[['Ошибка ввода','Выберите тип нагрузки из списка','','bad']];
    const Ptotal=n*P/1000,S=Ptotal/cos,I=S*1000/U,Ir=I*(1+reserve/100),series=[6,10,16,20,25,32,40,50,63,80,100,125],In=series.find(x=>x>=Ir),ItotLeak=n*leak,maxN=leak>0?Math.floor(rcd*0.3/leak):null,groups=maxN&&maxN>0?Math.ceil(n/maxN):null,usePct=ItotLeak/rcd*100,rcdType=loadType==='led'?'A (или B при сглаженном постоянном токе > 6 мА)':loadType==='fluorescent'?'A (учитывать пульсирующий ток ПРА)':'AC (для простых резистивных цепей)';
    return[['Суммарная активная мощность',Ptotal,'кВт'],['Суммарная полная мощность',S,'кВА'],['Расчётный ток нагрузки',I,'А'],['Ток с учётом запаса',Ir,'А'],['Рекомендуемый номинал автомата',In==null?'выше 125 А — проверьте вручную':In,In==null?'':'А'],['Рекомендуемая кривая автомата',loadType==='incandescent'?'B (или C при большом числе ламп)':'C (учесть пусковой ток драйверов/ПРА)',''],['Суммарный ток утечки на PE',ItotLeak,'мА'],['Загрузка УЗО по току утечки',usePct,'%',usePct<=100?'ok':'bad'],['Максимум светильников на одно УЗО (30 % от IΔn)',maxN==null?'не ограничено':maxN,'шт',maxN==null?'warn':(maxN>=1?'ok':'bad')],['Требуемое количество групп УЗО',groups==null?1:groups,'шт'],['Рекомендуемый тип УЗО',rcdType,''],['Какой итог брать','Для щита берите «Рекомендуемый номинал автомата», «Суммарный ток утечки на PE» и «Требуемое количество групп УЗО»; выбранный автомат и кабель проверьте в связанных расчётах.',''],ROW.limitation('Допущения расчёта','Ток утечки драйверов принят по паспорту и одинаковым для всех светильников; правило 30 % от IΔn — инженерная рекомендация против ложных срабатываний, а не нормативный предел. Селективность, пусковые токи и фактический тип УЗО проверяйте по схеме и каталогу.','', 'lighting.protect.scope',{limitationText:'предварительный выбор защиты освещения: проверьте кабель, петлю, пусковые токи, селективность и фактический тип УЗО'})];} ,
   th:'PΣ = n·P; S = PΣ/cosφ; I = S·1000/U; Ir = I·(1+запас/100). Номинал автомата — ближайший больший из ряда 6…125 А; для LED-драйверов рекомендуется кривая C с проверкой пускового тока. Суммарный ток утечки IΔΣ = n·Iут; чтобы избежать ложных срабатываний, рекомендуется загружать УЗО не более чем на 30 % номинального дифференциального тока, откуда максимальное число светильников на группу Nmax = floor(0,3·IΔn/Iут), число групп — ceil(n/Nmax). Тип УЗО: A для LED-драйверов и светильников с электронным ПРА, B — при наличии сглаженного постоянного тока; для простых резистивных цепей допустим AC. Проверяйте требования ПУЭ 7.1.79 и инструкций изготовителя.',t:[[{},4,6,0],[{},2,1.0983981693363845,.001],[{leak:2,rcd:30,n:10},8,4,0],[{leak:2,rcd:30,n:10},9,3,0]]});
  T.push({id:'led_strip',s:'sil',w:33,n:'Светодиодная лента: ток, блок питания и отрезки',y:'led лента светодиодная 12 24 в блок питания драйвер мощность ток отрезок параллельное подключение',f:[['L','Длина ленты',5,'м'],['w','Удельная мощность ленты',9.6,'Вт/м'],['U','Напряжение ленты',24,'В'],['reserve','Запас мощности блока питания',25,'%'],['eta','КПД блока питания',.9,''],['Uac','Напряжение питающей сети',230,'В'],['cos','cosφ блока питания',.95,''],['Lseg','Максимальная длина одного отрезка',5,'м']],
   fn(v){const L=Number(v.L),w=Number(v.w),U=Number(v.U),reserve=Number(v.reserve),eta=Number(v.eta),Uac=Number(v.Uac),cos=Number(v.cos),Lseg=Number(v.Lseg);
    if(![L,w,U,reserve,eta,Uac,cos,Lseg].every(Number.isFinite)||L<=0||L>1e5||w<=0||w>1e5||U<=0||U>1000||reserve<0||reserve>100||eta<=0||eta>1||Uac<=0||Uac>1e6||cos<=0||cos>1||Lseg<=0||Lseg>1e4)return[['Ошибка ввода','Длина ленты и отрезка > 0; w > 0; U > 0; запас 0…100 %; КПД и cosφ в (0;1]; U питающей сети > 0','','bad']];
    const Pstrip=L*w,Ppsu=Pstrip*(1+reserve/100),Istrip=Pstrip/U,Ipsu=Ppsu/U,Nseg=Math.max(1,Math.ceil(L/Lseg-1e-9)),Pseg=Math.min(L,Lseg)*w,Iseg=Pseg/U,Pac=Pstrip/eta,Sac=Pac/cos,Iac=Sac/Uac;
    return[['Мощность ленты',Pstrip,'Вт'],['Требуемая мощность блока питания с запасом',Ppsu,'Вт'],['Ток ленты по стороне DC',Istrip,'А'],['Требуемый ток блока питания по DC',Ipsu,'А'],['Количество параллельных отрезков/точек питания',Nseg,'шт'],['Максимальная мощность одного отрезка',Pseg,'Вт'],['Ток одного отрезка',Iseg,'А'],['Активная мощность из сети',Pac,'Вт'],['Полная мощность из сети',Sac,'ВА'],['Ток из сети',Iac,'А'],['Рекомендация',`Блок питания не менее ${fm(Ppsu,1)} Вт по выходу; отрезки длиннее ${fm(Lseg,1)} м подключайте параллельно отдельными линиями от общего выхода.`,''],['Какой итог брать','Для выбора блока питания берите «Требуемая мощность блока питания с запасом» и «Требуемый ток блока питания по DC»; для подводящей линии — «Ток ленты по стороне DC» и «Ток из сети».',''],['Допущения расчёта','КПД и cosφ блока питания введены по паспорту; падение напряжения на ленте и подводящих проводниках не моделируется — проверьте длину отрезков и сечение отдельно.','']];},
   th:'Pленты=L·w; Pбп=Pленты·(1+запас/100); Iленты=Pленты/Uленты; Iбп.вых=Pбп/Uленты; Nотрезков=ceil(L/Lотрезка); Pсети=Pленты/η; Sсети=Pсети/cosφ; Iсети=Sсети/Uсети. Блок питания выбирается с запасом по мощности; отрезки длиннее допустимой длины подключаются параллельно, а не последовательным шлейфом. Падение напряжения и нагрев проверяйте отдельно по кабелю. Термины и определения по светодиодам и модулям общего освещения — ГОСТ Р 54814-2018 (IEC 62504:2014, NEQ); стандарт не задаёт электрические параметры конкретной ленты, их берите из паспорта.',t:[[{},0,48,.001],[{},1,60,.001],[{},2,2,.001]]});
  /* ---------- Тензометрия, весоизмерительные датчики и весы ---------- */
  const WEIGHING_METHODS={
    strain_gauge_bridge:{
      formula:'ε = ΔL/L; ΔR/R = K·ε; для моста Уитстона: четвертьмостовой Vout/Vпит ≈ K·ε/4 (точное выражение для одного активного плеча x/(4+2x), где x=K·ε), полумост с двумя противоположными активными плечами — K·ε/2, полный мост с четырьмя активными плечами — K·ε',
      basis:'ГОСТ 21616-91 — тензорезисторы: база, сопротивление, чувствительность и предельная измеряемая деформация; ГОСТ 28836-90 — тензорезисторные силоизмерительные датчики; уравнение равновесного моста Уитстона',
      domain:'Линейная модель тензорезистора в пределах упругих деформаций; для четвертьмостовой схемы показана точная нелинейность моста. Не учитываются температура, поперечная чувствительность, сопротивление соединительных проводов, дрейф нуля и предельный рабочий ток тензорезистора — их проверяют по паспорту конкретного датчика и условиям монтажа.',
      sources:['gost-21616-91','gost-28836-90']
    },
    load_cell_verify:{
      formula:'n = Emax/v; допустимое n по классу A/B/C/D — таблица 1; mpe = ±pLC·k·v, где k=0,5/1,0/1,5 по диапазону m/v (таблица 5); Y=Emax/vmin; выход при нагрузке m: (m/Emax)·Sном·Uпит',
      basis:'ГОСТ 8.631-2013 (OIML R 60:2000): классы точности A, B, C, D (4.2–4.3), минимальный поверочный интервал vmin (4.4), пределы допускаемой погрешности (5.1, таблица 5), коэффициент распределения pLC (5.1.1)',
      domain:'Проверка заявленных класса, Emax, v, vmin и mpe по таблицам стандарта для одного диапазона нагрузки. Не выполняется полный комплекс испытаний датчика (температура, влажность, ползучесть, повторяемость, смещение нуля, перегрузка, динамика), не подтверждается свидетельство об утверждении типа и не учитывается конкретная измерительная система; pLC принимается в диапазоне 0,3…0,8 (по умолчанию 0,7).',
      sources:['gost-8-631-2013','gost-28836-90']
    },
    weighing_scales_r76:{
      formula:'n = Max/e; проверка n и e по таблице 3 класса I/II/III/IV; Min = k·d (нижний предел по таблице 3 с заменой e на d, 3.4.3); mpe при первичной поверке = ±k·e для диапазонов m/e по таблице 6; в эксплуатации mpe удваивается (3.5.2)',
      basis:'ГОСТ OIML R 76-1-2011: классы точности I, II, III, IV; поверочный интервал e и число интервалов n=Max/e (3.2, таблица 3); минимальная нагрузка Min (3.4.3); пределы допускаемой погрешности при первичной поверке и в эксплуатации (3.5.1–3.5.2, таблица 6)',
      domain:'Проверка основных метрологических соотношений неавтоматических весов по введённым Max, e, d, m и выбранному классу. Не выполняются испытания на повторяемость, эксцентриситет, чувствительность, влияние температуры/влажности и полную погрешность; для многоинтервальных и многодиапазонных весов каждый поддиапазон проверяется отдельно. Результат не заменяет поверку и утверждение типа.',
      sources:['gost-oiml-r76-1-2011']
    },
    load_cell_calibration:{
      formula:'x = ΔR/R = −R/(R+Rш) при шунтировании одного плеча R шунтом Rш; точный выход моста Уитстона для одного изменённого плеча y = x/(4+2x) ≈ x/4; эквивалентная деформация ε = |ΔR/R|/K; эквивалентная нагрузка mэкв = (|y|·(Uб/Uпит))/S · Emax; для 4-проводной схемы Uб = Uпит·R/(R+2Rлин), для 6-проводной Uб = Uпит',
      basis:'ГОСТ 21616-91 — тензорезисторы (сопротивление, чувствительность, максимальный рабочий ток питания); ГОСТ 28836-90 — силоизмерительные тензорезисторные датчики; уравнение равновесного моста Уитстона',
      domain:'Расчёт шунтовой калибровки одного плеча моста по номинальным параметрам датчика. Не учитываются начальный разбаланс, допуски R и K, температура, нелинейность датчика, сопротивление шунта при нагреве и реальная схема внутренней компенсации; шунт должен подключаться по паспортной методике изготовителя. Для 4-проводной схемы рассматривается падение напряжения только на двух токовых жилах питания; измерительные жилы считаются высокоомными, для 6-проводной — компенсация по sense-жилам полная.',
      sources:['gost-21616-91','gost-28836-90']
    },
    load_cell_select:{
      formula:'Q = (Max + DL + IZSR + NUD + T)/Max; Emax ≥ Q·Max·R/N; nLC ≥ n = Max/e; vmin ≤ e·R/√N; Emin ≤ DL·R/N; класс датчика — по таблице 13 ГОСТ OIML R 76-1-2011',
      basis:'ГОСТ OIML R 76-1-2011, приложение F: F.2.1 (таблица 13 — соответствие классов), F.2.4 (максимальная нагрузка), F.2.5 (минимальная статическая нагрузка), F.2.6 (nLC ≥ n), F.2.7 (vmin ≤ e·R/√N); ГОСТ 8.631-2013 — классы A–D и nmax датчиков',
      domain:'Предварительный подбор и проверка совместимости весоизмерительных датчиков с весами по Max, e, d, числу датчиков, массе грузоприёмного устройства и поправкам. Не заменяет проверку свидетельства об утверждении типа, электрических параметров (Rвх, mV/V, Uпит), температурного диапазона, влагоустойчивости, ползучести и фактической схемы распределения нагрузки; Q, DL, IZSR, NUD, T и R должны соответствовать проекту и условиям эксплуатации.',
      sources:['gost-oiml-r76-1-2011','gost-8-631-2013','gost-28836-90']
    },
    scale_verification_check:{
      formula:'E = I − L (погрешность показания); MPE = ±k·e по таблице 6 ГОСТ OIML R 76-1-2011 для m/e (в эксплуатации 2·MPE); проверка |E| ≤ MPE; размах повторных показаний Rповт = Imax − Imin ≤ MPE',
      basis:'ГОСТ 8.453-82 — методы и операции поверки весов статического взвешивания (порядок нагружения, определение погрешности и повторяемости); численные пределы допускаемой погрешности — по таблице 6 ГОСТ OIML R 76-1-2011 (в ГОСТ 8.453-82 они даны через ГОСТ 29329-92)',
      domain:'Проверка одной контрольной нагрузки по введённым показаниям и эталонной массе. Не выполняются полный цикл поверки, выбор контрольных нагрузок, испытания эксцентриситета, чувствительности, непостоянства показаний ненагруженных весов и влияния среды; для периодической поверки и многоинтервальных весов проверяйте каждый диапазон отдельно и применяйте действующую редакцию ГОСТ 29329/ГОСТ OIML R 76.',
      sources:['gost-8-453-82','gost-oiml-r76-1-2011']
    },
    hook_load_indicator:{
      formula:'W = m·g/1000 (кН, g=9,80665); SΣ = Σ_{k=0}^{n−1} η^k = (1−η^n)/(1−η); T_fast = W/SΣ; T_dead = T_fast·η^(n−1); для индикатора на неподвижной струне W = T_dead·SΣ/η^(n−1), на ходовой — W = T_fast·SΣ',
      basis:'Уравновешивание талевой системы: сумма натяжений n несущих струн с учётом КПД роликов; формула геометрической прогрессии; проверка по паспортной грузоподъёмности талевой системы, крюка и индикатора веса',
      domain:'Инженерная оценка веса на крюке и натяжений ходовой и неподвижной струн по числу струн и КПД. Не учитываются вес неподвижных частей, инерция и динамика подъёма/спуска, трение в направляющих, угол подхода струны, нагрев, износ роликов и фактические тарировочные коэффициенты конкретного индикатора; паспорт оборудования и проектная технология имеют приоритет.'
    }
  };
  const WEIGHING_TOOLS=[
    {id:'strain_gauge_bridge',s:'kip',w:39,n:'Тензорезистор и мост Уитстона: деформация, ΔR/R и выходной сигнал',y:'тензорезистор тензометрия деформация мост уитстона quarter half full gauge factor коэффициент чувствительности мВ/В шунт калибровка',m:WEIGHING_METHODS.strain_gauge_bridge,
     f:[['mode','Схема включения','quarter','',[['quarter','Четвертьмостовой — 1 активное плечо'],['half','Полумост — 2 противоположных активных плеча'],['full','Полный мост — 4 активных плеча']]],['eps','Деформация ε (микродеформация, 10⁻⁶)',500,'мкм/м'],['GF','Коэффициент чувствительности тензорезистора K (GF)',2,''],['R','Номинальное сопротивление тензорезистора R',350,'Ом'],['Uex','Напряжение питания моста Uпит',5,'В']],
     fn(v){const mode=String(v.mode||'');const eps=Number(v.eps),GF=Number(v.GF),R=Number(v.R),Uex=Number(v.Uex);
      if(!['quarter','half','full'].includes(mode)||![eps,GF,R,Uex].every(Number.isFinite)||Math.abs(eps)>1e6||GF<=0||GF>100||R<=0||R>1e6||Uex<=0||Uex>1000)return[['Ошибка ввода','|ε| ≤ 1 000 000 мкм/м; K > 0 (обычно 1,8…2,2); R > 0; Uпит > 0','','bad'],...CM.conclusion('missing','исходные данные тензорезистора заданы неверно')];
      const x=GF*eps*1e-6,active={quarter:1,half:2,full:4}[mode],linear=x*active/4,exact=mode==='quarter'?x/(4+2*x):linear;
      const labels={quarter:'Четвертьмостовой (1 активное плечо)',half:'Полумост (2 противоположных активных плеча)',full:'Полный мост (4 активных плеча)'};
      return[['Схема включения',labels[mode],''],['Деформация ε',eps,'мкм/м'],['Относительное изменение сопротивления ΔR/R',x*100,'%'],['Приращение сопротивления ΔR',R*x,'Ом'],['Выход моста (линейная оценка)',linear*1000,'мВ/В'],['Выход моста (для выбранной схемы)',exact*1000,'мВ/В'],['Напряжение на выходе моста',exact*Uex*1000,'мВ'],['Отклонение точной схемы от линейной оценки',linear!==0?(exact-linear)/linear*100:0,'%',Math.abs(linear!==0?(exact-linear)/linear*100:0)>0.5?'warn':'ok'],['Ограничение','Модель упругой деформации без учёта температуры, поперечной чувствительности, сопротивления кабеля и предельного тока тензорезистора. Для калибровки шунтом и температурной компенсации используйте паспорт датчика и методику поверки.','','warn'],...CM.methodRows(WEIGHING_METHODS.strain_gauge_bridge),...CM.conclusion('preliminary','расчёт моста по линейной модели тензорезистора; параметры конкретного датчика проверить по паспорту')];},
     th:'ε — относительная деформация; ΔR/R = K·ε. Для одного активного плеча (четвертьмост) Vout/Vпит = x/(4+2x) ≈ x/4, x=K·ε; для полумоста с противоположными активными плечами — x/2; для полного моста с четырьмя активными плечами — x. Выход в мВ/В равен Vout/Vпит·1000, напряжение на выходе — Vout/Vпит·Uпит·1000 мВ. Нелинейность четвертьмостовой схемы растёт с деформацией и сопротивлением тензорезистора.',t:[[{mode:'quarter',eps:1000,GF:2,R:350,Uex:5},6,2.4975025,.0001],[{mode:'full',eps:1000,GF:2,R:350,Uex:5},6,10,.0001],[{mode:'quarter',eps:1000001,GF:2,R:350,Uex:5},0,'|ε| ≤ 1 000 000 мкм/м; K > 0 (обычно 1,8…2,2); R > 0; Uпит > 0']]},
    {id:'load_cell_verify',s:'kip',w:40,n:'Весоизмерительный датчик: класс, поверочный интервал и mpe (ГОСТ 8.631)',y:'весоизмерительный датчик load cell тензодатчик класс точности a b c d emax emax v vmin поверочный интервал mpe pLC oiml r60 гост 8.631',m:WEIGHING_METHODS.load_cell_verify,
     f:[['cls','Класс точности датчика','C','',[['A','A — 50 000…неограниченно'],['B','B — 5 000…100 000'],['C','C — 500…10 000'],['D','D — 100…1 000']]],['Emax','Максимальная нагрузка Emax',1000,'кг'],['v','Поверочный интервал датчика v',1,'кг'],['vmin','Минимальный поверочный интервал vmin',0.5,'кг'],['m','Испытательная нагрузка m',500,'кг'],['pLC','Доля пределов допускаемой погрешности весов pLC',0.7,''],['ratedOutput','Номинальный выходной сигнал Sном',2,'мВ/В'],['Uex','Напряжение питания датчика Uпит',10,'В']],
     fn(v){const lc=standardRules('pue','load-cell')||{},ranges=lc.classes||{},pLimit=lc.pLC||{},mult=lc.multipliers||{},cls=String(v.cls||'');const Emax=Number(v.Emax),vint=Number(v.v),vmin=Number(v.vmin),m=Number(v.m),pLC=Number(v.pLC),S=Number(v.ratedOutput),Uex=Number(v.Uex);
      if(!Object.prototype.hasOwnProperty.call(ranges,cls)||![Emax,vint,vmin,m,pLC,S,Uex].every(Number.isFinite)||Emax<=0||Emax>1e12||vint<=0||vint>1e12||vmin<=0||vmin>1e12||m<0||m>1e12||pLC<Number(pLimit.min)||pLC>Number(pLimit.max)||S<=0||S>1e6||Uex<=0||Uex>1e6)return[['Ошибка ввода','Класс A/B/C/D; Emax, v, vmin, Sном, Uпит > 0; m ≥ 0; pLC в диапазоне 0,3…0,8','','bad'],...CM.conclusion('missing','исходные данные датчика заданы неверно')];
      if(m>Emax)return[['Ошибка ввода','Испытательная нагрузка m не может превышать Emax','','bad'],...CM.conclusion('missing','нагрузка вне диапазона датчика')];
      const range=ranges[cls],minN=Number(range.minN),maxN=range.maxN==null?Infinity:Number(range.maxN),n=Emax/vint,nOk=n>=minN-1e-9&&n<=maxN+1e-9,vminOk=vint>=vmin-1e-9,Y=Emax/vmin,mv=m/vint;
      const factors=(lc.factors||{})[cls]||[],k=mv<=Number(factors[0])?Number(mult.low):mv<=Number(factors[1])?Number(mult.mid):Number(mult.high),mpe=pLC*k*vint,ratio=m/Emax;
      const rangeText=cls==='A'?'50 000…без верхнего предела':`${minN}…${maxN}`;
      return[['Класс точности датчика',cls,''],['Максимальная нагрузка Emax',Emax,'кг'],['Поверочный интервал v',vint,'кг'],['Минимальный поверочный интервал vmin',vmin,'кг'],['Число поверочных интервалов n = Emax/v',n,'',nOk?'ok':'bad'],['Допустимый диапазон n для класса',rangeText,'',nOk?'ok':'bad'],['Проверка v ≥ vmin',`v = ${fm(vint,6)} кг, vmin = ${fm(vmin,6)} кг — ${vminOk?'выполняется':'НЕ выполняется'}`,'',vminOk?'ok':'bad'],['Относительный vmin Y = Emax/vmin',Y,''],['Испытательная нагрузка m',m,'кг'],['Нагрузка в единицах v (m/v)',mv,''],['Предел допускаемой погрешности ±mpe (таблица 5)',mpe,'кг'],['Выходной сигнал при нагрузке m (расчёт)',ratio*S,'мВ/В'],['Напряжение на выходе при нагрузке m',ratio*S*Uex,'мВ'],['Коэффициент распределения pLC',pLC,''],['Ограничение','Проверяются класс, n, v≥vmin, mpe и расчётный выход по таблицам 1 и 5 ГОСТ 8.631-2013. Полный комплекс испытаний датчика, температура, влажность, ползучесть, повторяемость, перегрузка и утверждение типа не проверяются; pLC принимается по документации изготовителя (по умолчанию 0,7).','','warn'],...CM.methodRows(WEIGHING_METHODS.load_cell_verify),...CM.conclusion(nOk&&vminOk?'ok':'fail',nOk&&vminOk?'заявленные класс и интервалы соответствуют таблице 1; mpe рассчитан по таблице 5':'класс/интервалы не соответствуют таблице 1 или v < vmin — проверьте маркировку датчика')];},
     th:'n = Emax/v — число поверочных интервалов датчика. Для классов A/B/C/D допустимые диапазоны n: 50 000…∞, 5 000…100 000, 500…10 000, 100…1 000 (ГОСТ 8.631-2013, таблица 1). vmin — минимальный поверочный интервал; v не должен быть меньше vmin. Пределы допускаемой погрешности mpe при первичной поверке по таблице 5: ±pLC·k·v, где k = 0,5; 1,0; 1,5 для диапазонов нагрузки по таблице 5; pLC по умолчанию 0,7 и допускается 0,3…0,8. Выход при нагрузке m: (m/Emax)·Sном·Uпит. Это проверка заявленных параметров, а не полный протокол испытаний.',t:[[{cls:'C',Emax:1000,v:1,vmin:0.5,m:500,pLC:0.7,ratedOutput:2,Uex:10},10,0.35,1e-9],[{cls:'C',Emax:1000,v:1,vmin:0.5,m:600,pLC:0.7,ratedOutput:2,Uex:10},10,0.7,1e-9],[{cls:'C',Emax:1000,v:1,vmin:0.5,m:500,pLC:0.7,ratedOutput:2,Uex:10},12,10,1e-9],[{cls:'D',Emax:1001,v:1,vmin:0.5,m:500,pLC:0.7,ratedOutput:2,Uex:10},4,1001,1e-9]]},
    {id:'weighing_scales_r76',s:'kip',w:41,n:'Весы неавтоматического действия: класс, e, n, Min и mpe (ГОСТ OIML R 76-1)',y:'весы неавтоматического действия oiml r76 гост oiml r76-1 класс точности e d max min поверочный интервал цена деления mpe погрешность поверка',m:WEIGHING_METHODS.weighing_scales_r76,
     f:[['cls','Класс точности весов','III','',[['I','I — специальный'],['II','II — высокий'],['III','III — средний'],['IV','IV — обычный']]],['Max','Максимальная нагрузка Max',3000,'кг'],['e','Поверочный интервал весов e',1,'кг'],['d','Действительная цена деления d',1,'кг'],['m','Проверяемая нагрузка m',1000,'кг']],
     fn(v){const cls=String(v.cls||''),Max=Number(v.Max),e=Number(v.e),d=Number(v.d),m=Number(v.m);
      if(!['I','II','III','IV'].includes(cls)||![Max,e,d,m].every(Number.isFinite)||Max<=0||Max>1e12||e<=0||e>1e12||d<=0||d>1e12||m<0||m>1e12)return[['Ошибка ввода','Класс I/II/III/IV; Max, e, d > 0; m ≥ 0','','bad'],...CM.conclusion('missing','исходные данные весов заданы неверно')];
      if(m>Max)return[['Ошибка ввода','Проверяемая нагрузка m не может превышать Max','','bad'],...CM.conclusion('missing','нагрузка вне диапазона весов')];
      const eG=e*1000,cfg=r76Config(cls,eG);
      if(!cfg)return[['Ошибка ввода',`Для класса ${cls} поверочный интервал e=${fm(e,6)} кг вне диапазонов таблицы 3 ГОСТ OIML R 76-1-2011`,'','bad'],...CM.conclusion('fail','e не соответствует выбранному классу')];
      const classIException=cls==='I'&&d<1e-6,classISmallDivision=cls==='I'&&d<1e-7,minN=classISmallDivision?1:cfg.minN,n=Max/e,nOk=n>=minN-1e-9&&n<=cfg.maxN+1e-9,ratioOk=classIException?Math.abs(e-1e-6)<=1e-12:(d<=e+1e-12&&e<=10*d+1e-9);
      const factor=r76Factor(cls,m/e);
      const mpe=factor*e,minReq=cfg.minFactor*d,q=m/e,nText=cls==='I'?(classISmallDivision?'1…без верхнего предела (3.4.4: при d < 0,1 мг n < 50 000 допускается)':'50 000…без верхнего предела'):`${cfg.minN}…${cfg.maxN}`;
      return[['Класс точности весов',cls,''],['Максимальная нагрузка Max',Max,'кг'],['Поверочный интервал e',e,'кг'],['Действительная цена деления d',d,'кг'],['Число поверочных интервалов n = Max/e',n,'',nOk?'ok':'bad'],['Допустимый диапазон n для класса',nText,'',nOk?'ok':'bad'],['Проверка соотношения d и e (d ≤ e ≤ 10d)',classIException?`d=${fm(d,9)} кг < 1 мг (класс I): принято e = 1 мг = ${fm(e,6)} кг — ${ratioOk?'выполняется':'НЕ выполняется'}`:`d=${fm(d,6)} кг, e=${fm(e,6)} кг — ${ratioOk?'выполняется':'НЕ выполняется'}`,'',ratioOk?'ok':'warn'],['Минимальная нагрузка Min (нижний предел по таблице 3, с заменой e на d)',minReq,'кг'],['Проверяемая нагрузка m',m,'кг'],['Нагрузка в единицах e (m/e)',q,''],['Предел допускаемой погрешности ±mpe при первичной поверке',mpe,'кг'],['Предел допускаемой погрешности в эксплуатации (удвоенный)',2*mpe,'кг'],['Ограничение','Проверяются n, диапазон класса, соотношение e/d, Min и mpe по ГОСТ OIML R 76-1-2011; испытания на повторяемость, эксцентриситет, чувствительность, влияние среды и поверка не заменяются. Для многоинтервальных и многодиапазонных весов проверяйте каждый поддиапазон отдельно; Min по 3.4.3 вычисляется с использованием d.','','warn'],...CM.methodRows(WEIGHING_METHODS.weighing_scales_r76),...CM.conclusion(nOk&&ratioOk?'ok':'fail',nOk&&ratioOk?'класс, e и n соответствуют таблице 3; mpe рассчитан по таблице 6':'n/e не соответствуют выбранному классу — проверьте маркировку весов')];},
     th:'n = Max/e. По ГОСТ OIML R 76-1-2011 таблица 3: класс I — n ≥ 50 000, Min = 100e; класс II — 100…100 000 (e ≤ 0,05 г) или 5 000…100 000 (e ≥ 0,1 г), Min = 20e или 50e; класс III — 100…10 000 или 500…10 000, Min = 20e; класс IV — 100…1 000, Min = 10e. По 3.4.3 нижний предел Min вычисляется с заменой e на d. Для весов класса I с d < 1 мг (таблица 5b) принимается e = 1 мг; при d < 0,1 мг число поверочных интервалов n может быть менее 50 000 (3.4.4). Пределы допускаемой погрешности при первичной поверке по таблице 6: ±0,5e; ±1,0e; ±1,5e для диапазонов m/e: I ≤50 000 / ≤200 000; II ≤5 000 / ≤20 000; III ≤500 / ≤2 000; IV ≤50 / ≤200. В эксплуатации пределы удваиваются (3.5.2).',t:[[{cls:'III',Max:3000,e:1,d:1,m:1000},10,1,1e-9],[{cls:'III',Max:3000,e:1,d:1,m:400},10,0.5,1e-9],[{cls:'III',Max:3000,e:1,d:1,m:2500},10,1.5,1e-9],[{cls:'III',Max:3000,e:1,d:1,m:1000},11,2,1e-9]]},
    {id:'load_cell_calibration',adv:["Rc","Imax"],s:'kip',w:42,n:'Калибровка весоизмерительного датчика шунтом: эквивалентная нагрузка и проверка тракта',y:'калибровка load cell шунт шунтовой резистор rsh мв/в mv/v эквивалентная нагрузка 4-проводная 6-проводная схема сопротивление линии тензодатчик',m:WEIGHING_METHODS.load_cell_calibration,
     f:[['wire','Схема подключения датчика','six','',[['six','6-проводная — sense-жилы компенсируют линию'],['four','4-проводная — питание и сигнал по двум парам']]],['S','Номинальная чувствительность Sном',2,'мВ/В'],['Emax','Максимальная нагрузка Emax',1000,'кг'],['R','Сопротивление плеча/моста R',350,'Ом'],['GF','Коэффициент чувствительности K (GF)',2,''],['Rsh','Шунтовой резистор Rш',100000,'Ом'],['Uex','Напряжение питания Uпит',10,'В'],['Rc','Сопротивление одной жилы кабеля Rлин (для 4-проводной)',0.5,'Ом'],['Imax','Допустимый ток питания датчика по паспорту Imax',30,'мА']],
     fn(v){const wire=String(v.wire||''),S=Number(v.S),Emax=Number(v.Emax),R=Number(v.R),GF=Number(v.GF),Rsh=Number(v.Rsh),Uex=Number(v.Uex),Rc=Number(v.Rc),Imax=Number(v.Imax);
      if(!['six','four'].includes(wire)||![S,Emax,R,GF,Rsh,Uex,Rc,Imax].every(Number.isFinite)||S<=0||S>20||Emax<=0||Emax>1e7||R<10||R>1e5||GF<0.5||GF>10||Rsh<=0||Rsh>1e9||Uex<=0||Uex>100||Rc<0||Rc>1e4||Imax<=0||Imax>1000)return[['Ошибка ввода','Схема 4/6-проводная; S, Emax, R, K, Rш, Uпит, Imax > 0; Rлин ≥ 0; проверьте допустимые диапазоны','','bad'],...CM.conclusion('missing','исходные данные калибровки заданы неверно')];
      const isFour=wire==='four',Ib=isFour?Uex/(R+2*Rc):Uex/R,Ub=isFour?Ib*R:Uex,x=-R/(R+Rsh),y=x/(4+2*x),scaleLine=isFour?Ub/Uex:1,yBridge=Math.abs(y)*1000,yInd=yBridge*scaleLine,mEq=yInd/S*Emax,ratioPct=mEq/Emax*100,epsLin=Math.abs(x)/GF*1e6,dR=R*x,Vout=Math.abs(y)*Ub*1000,Vfs=S*Uex,currentOk=Ib*1000<=Imax+1e-9,rangeOk=mEq<=Emax+1e-9;
      return[['Схема подключения',isFour?'4-проводная (питание и сигнал)':'6-проводная (sense-компенсация)', ''],['Напряжение на мосту с учётом линии Uб',Ub,'В'],['Ток питания моста',Ib*1000,'мА',currentOk?'ok':'bad'],['Проверка тока питания по Imax',`${fm(Ib*1000,3)} мА ${currentOk?'≤':' > '} ${fm(Imax,3)} мА`,'',currentOk?'ok':'bad'],['Изменение сопротивления плеча ΔR',dR,'Ом'],['Относительное изменение ΔR/R',x*100,'%'],['Эквивалентная деформация ε (линейная оценка)',epsLin,'мкм/м'],['Выход моста от шунта (точная схема)',yBridge,'мВ/В'],['Выход на индикаторе с учётом линии',yInd,'мВ/В'],['Эквивалентная масса от шунта',mEq,'кг',rangeOk?'ok':'warn'],['Доля от Emax',ratioPct,'%',rangeOk?'ok':'warn'],['Напряжение на выходе моста при шунте',Vout,'мВ'],['Полный размах выхода при Emax и Uпит',Vfs,'мВ'],['Ограничение','Расчёт по номинальным R, K и S; не учитываются начальный разбаланс, допуски, температура, нелинейность датчика и реальная схема компенсации. Шунт подключайте по паспортной методике; проверьте допустимый ток питания и диапазон индикатора.','','warn'],...CM.methodRows(WEIGHING_METHODS.load_cell_calibration),...CM.conclusion(!currentOk?'fail':(!rangeOk?'preliminary':'ok'),!currentOk?'ток питания превышает паспортный предел — уменьшите Uпит или проверьте датчик':(!rangeOk?'эквивалентная нагрузка от шунта превышает Emax — уменьшите шунт/проверьте схему':'шунтовая калибровка рассчитана; эквивалентная нагрузка и ток питания в допустимых пределах'))];},
     th:'Для шунта Rш, включённого параллельно одному плечу R, сопротивление плеча уменьшается: ΔR/R = −R/(R+Rш). Точный выход моста Уитстона при изменении одного плеча y = x/(4+2x), где x=ΔR/R; линейная оценка y≈x/4. Эквивалентная деформация ε = |ΔR/R|/K. Для 4-проводной схемы напряжение на мосту Uб = Uпит·R/(R+2Rлин), ток I = Uпит/(R+2Rлин); для 6-проводной Uб = Uпит. Эквивалентная нагрузка mэкв = (|y|·Uб/Uпит)/Sном·Emax, где Sном — мВ/В при Emax. Это калибровочная оценка, а не замена поверке и паспортной методике.',t:[[{wire:'six',S:2,Emax:1000,R:350,GF:2,Rsh:100000,Uex:10,Rc:0.5,Imax:30},9,436.7357,0.01],[{wire:'four',S:2,Emax:1000,R:350,GF:2,Rsh:100000,Uex:10,Rc:1,Imax:30},8,0.8685,0.001],[{wire:'six',S:0,Emax:1000,R:350,GF:2,Rsh:100000,Uex:10,Rc:0.5,Imax:30},0,'Схема 4/6-проводная; S, Emax, R, K, Rш, Uпит, Imax > 0; Rлин ≥ 0; проверьте допустимые диапазоны']]},
    {id:'load_cell_select',adv:["IZSR","NUD","T","pLC","candCls","Emax","nmax","vmin","Emin"],s:'kip',w:43,n:'Подбор весоизмерительных датчиков под весы: Emax, nmax, vmin и класс (ГОСТ OIML R 76-1, прил. F)',y:'подбор весоизмерительных датчиков load cell выбор количества датчиков emax nmax vmin class эмax коэффициент q грузоприемное устройство dl deadline r76 приложение f',m:WEIGHING_METHODS.load_cell_select,
     f:[['scaleCls','Класс точности весов','III','',[['I','I — специальный'],['II','II — высокий'],['III','III — средний'],['IV','IV — обычный']]],['Max','Максимальная нагрузка весов Max',3000,'кг'],['e','Поверочный интервал весов e',1,'кг'],['d','Действительная цена деления d',1,'кг'],['N','Число весоизмерительных датчиков N',4,'шт'],['R','Передаточное отношение R (для прямой схемы 1)',1,''],['DL','Статическая нагрузка грузоприёмного устройства DL',500,'кг'],['IZSR','Диапазон установки нуля IZSR',0,'кг'],['NUD','Поправка на неравномерное распределение NUD',0,'кг'],['T','Диапазон компенсации тары T',0,'кг'],['pLC','Доля mpe весов, приходящаяся на датчик pLC',0.7,''],['candCls','Класс проверяемого датчика','C','',[['A','A'],['B','B'],['C','C'],['D','D']]],['Emax','Emax проверяемого датчика',1000,'кг'],['nmax','nmax проверяемого датчика',3000,''],['vmin','vmin проверяемого датчика',0.2,'кг'],['Emin','Минимальная статическая нагрузка Emin датчика',0,'кг']],
     fn(v){const cls=String(v.scaleCls||''),Max=Number(v.Max),e=Number(v.e),d=Number(v.d),N=Number(v.N),R=Number(v.R),DL=Number(v.DL),IZSR=Number(v.IZSR),NUD=Number(v.NUD),T=Number(v.T),pLC=Number(v.pLC),candCls=String(v.candCls||''),Emax=Number(v.Emax),nmax=Number(v.nmax),vmin=Number(v.vmin),Emin=Number(v.Emin);
      if(!['I','II','III','IV'].includes(cls)||!['A','B','C','D'].includes(candCls)||![Max,e,d,N,R,DL,IZSR,NUD,T,pLC,Emax,nmax,vmin,Emin].every(Number.isFinite)||Max<=0||Max>1e12||e<=0||e>1e12||d<=0||d>1e12||!Number.isInteger(N)||N<1||N>100||R<=0||R>100||DL<0||DL>1e12||IZSR<0||IZSR>1e12||NUD<0||NUD>1e12||T<0||T>1e12||pLC<0.3||pLC>0.8||Emax<=0||Emax>1e12||nmax<=0||nmax>1e12||vmin<=0||vmin>1e12||Emin<0||Emin>1e12)return[['Ошибка ввода','Класс весов I–IV, класс датчика A–D; Max, e, d, Emax, nmax, vmin > 0; N — целое 1…100; R > 0; DL, IZSR, NUD, T, Emin ≥ 0; pLC 0,3…0,8','','bad'],...CM.conclusion('missing','исходные данные подбора заданы неверно')];
      const eG=e*1000,cfg=r76Config(cls,eG);
      if(!cfg)return[['Ошибка ввода',`Для класса ${cls} поверочный интервал e=${fm(e,6)} кг вне диапазонов таблицы 3 ГОСТ OIML R 76-1-2011`,'','bad'],...CM.conclusion('fail','e не соответствует выбранному классу')];
      const classIException=cls==='I'&&d<1e-6,classISmallDivision=cls==='I'&&d<1e-7,minN=classISmallDivision?1:cfg.minN,nScale=Max/e,nOk=nScale>=minN-1e-9&&nScale<=cfg.maxN+1e-9,ratioOk=classIException?Math.abs(e-1e-6)<=1e-12:(d<=e+1e-12&&e<=10*d+1e-9);
      const Q=(Max+DL+IZSR+NUD+T)/Max,EmaxReq=Q*Max*R/N,series=[10,20,30,50,100,150,200,250,300,500,750,1000,1500,2000,2500,3000,5000,7500,10000,15000,20000,25000,30000,50000,75000,100000,150000,200000,250000,300000,500000,750000,1000000],rec=series.find(x=>x>=EmaxReq-1e-9)||null;
      const nLcOk=nmax>=nScale-1e-9,vminMax=e*R/Math.sqrt(N),vminOk=vmin<=vminMax+1e-9,EminMax=DL*R/N,eminOk=Emin<=EminMax+1e-9,classes=r76Rules().loadCellClassMap||{},rank={A:0,B:1,C:2,D:3},allowed=classes[cls]||[],allowedMaxRank=Math.max(...allowed.map(x=>rank[x])),classOk=rank[candCls]<=allowedMaxRank,EmaxOk=Emax>=EmaxReq-1e-9,specOk=nOk&&ratioOk,allOk=specOk&&EmaxOk&&nLcOk&&vminOk&&eminOk&&classOk;
      return[['Класс точности весов',cls,''],['Максимальная нагрузка Max',Max,'кг'],['Поверочный интервал e',e,'кг'],['Число поверочных интервалов n = Max/e',nScale,'',nOk?'ok':'bad'],['Проверка n/e по таблице 3',nOk?'выполняется':'НЕ выполняется','',nOk?'ok':'bad'],['Проверка соотношения d и e',ratioOk?'выполняется':'НЕ выполняется','',ratioOk?'ok':'warn'],['Поправочный коэффициент Q',Q,''],['Требуемая максимальная нагрузка на датчик Emax ≥ Q·Max·R/N',EmaxReq,'кг'],['Ближайший стандартный ряд Emax',rec==null?'выше ряда — проверьте вручную':rec,rec==null?'':'кг'],['Проверка Emax датчика',`${fm(Emax,6)} кг ${EmaxOk?'≥':'<'} ${fm(EmaxReq,6)} кг`,'',EmaxOk?'ok':'bad'],['Проверка nLC ≥ n',`${fm(nmax,0)} ${nLcOk?'≥':' < '} ${fm(nScale,3)}`,'',nLcOk?'ok':'bad'],['Предельно допустимый vmin = e·R/√N',vminMax,'кг'],['Проверка vmin датчика',`${fm(vmin,6)} кг ${vminOk?'≤':' > '} ${fm(vminMax,6)} кг`,'',vminOk?'ok':'bad'],['Проверка Emin ≤ DL·R/N',`${fm(Emin,6)} кг ${eminOk?'≤':' > '} ${fm(EminMax,6)} кг`,'',eminOk?'ok':'bad'],['Класс датчика по таблице 13',allowed.join(', '),'',''],['Проверка класса датчика',`${candCls} — ${classOk?'допустим':'НЕ допустим'} для весов класса ${cls}`,'',classOk?'ok':'bad'],['Доля mpe pLC',pLC,''],['Ограничение','Проверка по формулам приложения F ГОСТ OIML R 76-1-2011 для одного диапазона. Не проверяются свидетельство об утверждении типа, электрические параметры (Rвх, mV/V, Uпит), температура, влажность, ползучесть, DR и фактические коэффициенты; для многодиапазонных весов проверяйте каждый диапазон.','','warn'],...CM.methodRows(WEIGHING_METHODS.load_cell_select),...CM.conclusion(allOk?'ok':'fail',allOk?'заявленный датчик удовлетворяет Emax, nmax, vmin, Emin и классу по приложению F R76':'один из критериев подбора не выполнен — проверьте Emax, nmax, vmin, Emin, класс или параметры весов')];},
     th:'По приложению F ГОСТ OIML R 76-1-2011: Q=(Max+DL+IZSR+NUD+T)/Max; Emax ≥ Q·Max·R/N; nLC ≥ n=Max/e; vmin ≤ e·R/√N; Emin ≤ DL·R/N. Класс датчика по таблице 13: весы I — A; II — A/B; III — B/C; IV — C/D (датчик более высокого класса точности допустим). pLC принимают 0,7, если в свидетельстве не указано иное (0,3…0,8). Это предварительный подбор; электрические и эксплуатационные параметры проверяйте по паспорту и свидетельству.',t:[[{scaleCls:'III',Max:3000,e:1,d:1,N:4,R:1,DL:500,IZSR:0,NUD:0,T:0,pLC:0.7,candCls:'C',Emax:1000,nmax:3000,vmin:0.2,Emin:0},8,1000,1e-9],[{scaleCls:'III',Max:3000,e:1,d:1,N:4,R:1,DL:500,IZSR:0,NUD:0,T:0,pLC:0.7,candCls:'C',Emax:750,nmax:3000,vmin:0.2,Emin:0},9,'750 кг < 875 кг'],[{scaleCls:'III',Max:3000,e:0.003,d:0.003,N:4,R:1,DL:500,IZSR:0,NUD:0,T:0,pLC:0.7,candCls:'C',Emax:1000,nmax:3000,vmin:0.2,Emin:0},0,'Для класса III поверочный интервал e=0,003 кг вне диапазонов таблицы 3 ГОСТ OIML R 76-1-2011']]},
    {id:'scale_verification_check',adv:["Imin","Imax"],s:'kip',w:44,n:'Проверка результатов поверки весов: погрешность и повторяемость по ГОСТ 8.453-82 и R 76',y:'поверка весов проверка результатов погрешность показаний повторяемость mpe гост 8.453-82 гост oiml r 76-1 недопустимая погрешность эталонная нагрузка',m:WEIGHING_METHODS.scale_verification_check,
     f:[['cls','Класс точности весов','III','',[['I','I — специальный'],['II','II — высокий'],['III','III — средний'],['IV','IV — обычный']]],['Max','Максимальная нагрузка Max',3000,'кг'],['e','Поверочный интервал e',1,'кг'],['d','Действительная цена деления d',1,'кг'],['m','Испытательная нагрузка m',1000,'кг'],['L','Действительная масса эталонной нагрузки L',1000,'кг'],['I','Показание весов I',1000,'кг'],['kind','Вид проверки','initial','',[['initial','Первичная поверка / приёмка (MPE)'],['operation','Эксплуатация / периодическая проверка (2·MPE)']]],['Imin','Наименьшее показание при повторных нагружениях (необязательно)','','кг'],['Imax','Наибольшее показание при повторных нагружениях (необязательно)','','кг']],
     fn(v){const cls=String(v.cls||''),kind=String(v.kind||''),Max=Number(v.Max),e=Number(v.e),d=Number(v.d),m=Number(v.m),L=Number(v.L),I=Number(v.I);
      if(!['I','II','III','IV'].includes(cls)||!['initial','operation'].includes(kind)||![Max,e,d,m,L,I].every(Number.isFinite)||Max<=0||Max>1e12||e<=0||e>1e12||d<=0||d>1e12||m<=0||m>Max||L<=0||L>Max||I<0||I>1e12)return[['Ошибка ввода','Класс I–IV; Max, e, d, m, L > 0; m, L ≤ Max; I ≥ 0; вид проверки initial/operation','','bad'],...CM.conclusion('missing','исходные данные проверки заданы неверно')];
      const eG=e*1000,cfg=r76Config(cls,eG);
      if(!cfg)return[['Ошибка ввода',`Для класса ${cls} поверочный интервал e=${fm(e,6)} кг вне диапазонов таблицы 3 ГОСТ OIML R 76-1-2011`,'','bad'],...CM.conclusion('fail','e не соответствует выбранному классу')];
      const classIException=cls==='I'&&d<1e-6,classISmallDivision=cls==='I'&&d<1e-7,minN=classISmallDivision?1:cfg.minN,nScale=Max/e,nOk=nScale>=minN-1e-9&&nScale<=cfg.maxN+1e-9,ratioOk=classIException?Math.abs(e-1e-6)<=1e-12:(d<=e+1e-12&&e<=10*d+1e-9);
      const hasMin=Number.isFinite(Number(v.Imin))&&v.Imin!==''&&v.Imin!==null&&v.Imin!==undefined,hasMax=Number.isFinite(Number(v.Imax))&&v.Imax!==''&&v.Imax!==null&&v.Imax!==undefined;
      if(hasMin!==hasMax)return[['Ошибка ввода','Укажите оба повторных показания Imin и Imax или оставьте оба поля пустыми','','bad'],...CM.conclusion('missing','неполные данные повторяемости')];
      const Imin=hasMin?Number(v.Imin):null,Imax=hasMax?Number(v.Imax):null;
      if(hasMin&&(!Number.isFinite(Imin)||!Number.isFinite(Imax)||Imin<0||Imax<0||Imin>Imax||Imin>1e12||Imax>1e12))return[['Ошибка ввода','Повторные показания Imin, Imax должны быть конечными, ≥ 0 и Imin ≤ Imax','','bad'],...CM.conclusion('missing','данные повторяемости заданы неверно')];
      const q=m/e,factor=r76Factor(cls,q),mult=kind==='operation'?Number(r76Rules().operationMultiplier):1,mpe=factor*e*mult,E=I-L,absE=Math.abs(E),errOk=absE<=mpe+1e-12,spread=hasMin?Imax-Imin:null,repOk=hasMin?spread<=mpe+1e-12:null;
      const rows=[['Класс точности весов',cls,''],['Максимальная нагрузка Max',Max,'кг'],['Поверочный интервал e',e,'кг'],['Число поверочных интервалов n = Max/e',nScale,'',nOk?'ok':'bad'],['Проверка n/e по таблице 3',nOk?'выполняется':'НЕ выполняется','',nOk?'ok':'bad'],['Проверка соотношения d и e',ratioOk?'выполняется':'НЕ выполняется','',ratioOk?'ok':'warn'],['Испытательная нагрузка m',m,'кг'],['Эталонная нагрузка L',L,'кг'],['Показание весов I',I,'кг'],['Погрешность показания E = I − L',E,'кг'],['Относительная погрешность E/L',E/L*100,'%'],['Вид проверки',kind==='operation'?'эксплуатация / периодическая (2·MPE)':'первичная поверка / приёмка (MPE)',''],['Нагрузка в единицах e (m/e)',q,''],['Предел допускаемой погрешности ±MPE',mpe,'кг'],['Проверка |E| ≤ MPE',`|${fm(E,6)}| кг ${errOk?'≤':' > '} ${fm(mpe,6)} кг — ${errOk?'выполняется':'НЕ выполняется'}`,'',errOk?'ok':'bad']];
      if(hasMin)rows.push(['Размах повторных показаний Imax − Imin',spread,'кг',repOk?'ok':'bad'],['Проверка повторяемости Rповт ≤ MPE',`${fm(spread,6)} кг ${repOk?'≤':' > '} ${fm(mpe,6)} кг — ${repOk?'выполняется':'НЕ выполняется'}`,'',repOk?'ok':'bad']);
      rows.push(['Ограничение',String((standardRules('pue','scale-verification')||{}).limitText||''),'','warn'],...CM.methodRows(WEIGHING_METHODS.scale_verification_check),...CM.conclusion(nOk&&ratioOk&&errOk&&(repOk!==false)?'ok':'fail',nOk&&ratioOk&&errOk&&(repOk!==false)?'погрешность и повторяемость в пределах MPE; проверьте остальные операции поверки по ГОСТ 8.453-82':'погрешность, повторяемость или параметры весов не соответствуют выбранному критерию'));
      return rows;},
     th:'Погрешность показания E = I − L (I — показание весов, L — действительная масса эталонной нагрузки). MPE при первичной поверке по таблице 6 ГОСТ OIML R 76-1-2011: ±k·e, где k=0,5/1,0/1,5 для диапазонов m/e (класс I: 50 000/200 000; II: 5 000/20 000; III: 500/2 000; IV: 50/200); в эксплуатации MPE удваивается. Проверяется |E| ≤ MPE и размах повторных показаний Imax − Imin ≤ MPE. ГОСТ 8.453-82 задаёт операции и методы поверки; его численные допуски ссылаются на ГОСТ 29329-92, поэтому для MPE используйте действующую редакцию применимого стандарта.',t:[[{cls:'III',Max:3000,e:1,d:1,m:1000,L:1000,I:1000,kind:'initial',Imin:'',Imax:''},13,1,1e-9],[{cls:'III',Max:3000,e:1,d:1,m:400,L:400,I:400,kind:'initial',Imin:'',Imax:''},13,0.5,1e-9],[{cls:'III',Max:3000,e:1,d:1,m:1000,L:1000,I:1000,kind:'operation',Imin:'',Imax:''},13,2,1e-9],[{cls:'III',Max:3000,e:1,d:1,m:1000,L:1000,I:1002,kind:'initial',Imin:999,Imax:1001},13,1,1e-9]]},
    {id:'hook_load_indicator',s:'kip',w:45,n:'Талевая система и индикатор веса: вес на крюке, ходовая и неподвижная струны',y:'талевая система вес на крюке hook load индикатор веса deadline anchor неподвижная струна ходовая струна число струн кпд роликов блок талевый подъём',m:WEIGHING_METHODS.hook_load_indicator,
     f:[['mode','Режим расчёта','forward','',[['forward','По массе груза: масса → вес и натяжения струн'],['inverse','По показанию индикатора: натяжение струны → вес на крюке']]],['m','Масса подвешенного груза (колонна + талевый блок), кг',50000,'кг'],['n','Число несущих струн талевой системы n',10,'шт'],['eta','КПД одного ролика/струны η',0.96,''],['sensor','Струна, на которой установлен индикатор','dead','',[['dead','Неподвижная струна / deadline anchor'],['fast','Ходовая (быстрая) струна']]],['Td','Показание индикатора / натяжение измеряемой струны',40,'кН'],['Wmax','Допустимая нагрузка на крюк/талевую систему',1000,'кН']],
     fn(v){const mode=String(v.mode||''),sensor=String(v.sensor||''),m=Number(v.m),n=Number(v.n),eta=Number(v.eta),Td=Number(v.Td),Wmax=Number(v.Wmax);
      if(!['forward','inverse'].includes(mode)||!['dead','fast'].includes(sensor)||![m,n,eta,Td,Wmax].every(Number.isFinite)||m<0||m>1e8||!Number.isInteger(n)||n<1||n>40||eta<=0.3||eta>1||Td<0||Td>1e9||Wmax<=0||Wmax>1e9)return[['Ошибка ввода','Режим forward/inverse; струна dead/fast; m ≥ 0; n — целое 1…40; η в (0,3; 1]; Td ≥ 0; Wmax > 0','','bad'],...CM.conclusion('missing','исходные данные талевой системы заданы неверно')];
      const g=9.80665,sum=Math.abs(eta-1)<1e-12?n:(1-Math.pow(eta,n))/(1-eta),deadFactor=Math.pow(eta,n-1);
      let W,Tfast,Tdead,mEq,ind;
      if(mode==='forward'){mEq=m;W=m*g/1000;Tfast=W/sum;Tdead=Tfast*deadFactor;ind=sensor==='dead'?Tdead:Tfast;}else{W=sensor==='dead'?Td*sum/deadFactor:Td*sum;mEq=W*1000/g;Tfast=W/sum;Tdead=Tfast*deadFactor;ind=sensor==='dead'?Tdead:Tfast;}
      const usePct=W/Wmax*100,loadOk=W<=Wmax+1e-9,label=sensor==='dead'?'неподвижная струна / deadline anchor':'ходовая (быстрая) струна';
      return[['Режим расчёта',mode==='forward'?'по массе груза':'по показанию индикатора',''],['Число несущих струн n',n,'шт'],['КПД одного ролика/струны η',eta,''],['Суммарный коэффициент струн SΣ = Ση^k',sum,''],['Вес груза на крюке W',W,'кН',loadOk?'ok':'bad'],['Вес на крюке',W/9.80665,'тс'],['Эквивалентная масса на крюке',mEq,'кг'],['Натяжение ходовой (быстрой) струны T_fast',Tfast,'кН'],['Натяжение неподвижной струны / deadline anchor T_dead',Tdead,'кН'],['Струна индикатора',label,''],['Показание индикатора (расчётное)',ind,'кН'],['Допустимая нагрузка на крюк/систему Wmax',Wmax,'кН'],['Использование по нагрузке',usePct,'%',loadOk?'ok':'bad'],['Проверка допустимой нагрузки',`${fm(W,2)} кН ${loadOk?'≤':' > '} ${fm(Wmax,2)} кН — ${loadOk?'выполняется':'НЕ выполняется'}`,'',loadOk?'ok':'bad'],['Ограничение','Расчёт равновесия n несущих струн с КПД роликов; не учитываются вес неподвижных частей, инерция и динамика подъёма/спуска, трение в направляющих, угол подхода струны, нагрев и фактические коэффициенты тарировки индикатора. Паспортная грузоподъёмность талевой системы, крюка и индикатора имеет приоритет; не превышайте Wmax.','','warn'],...CM.methodRows(WEIGHING_METHODS.hook_load_indicator),...CM.conclusion(loadOk?'preliminary':'fail',loadOk?'расчёт талевой системы выполнен; проверьте паспортные нагрузки и динамику подъёма':'расчётная нагрузка на крюк превышает заданный предел Wmax — проверьте грузоподъёмность системы')];},
     th:'Вес груза на крюке W = m·g/1000 (кН), g = 9,80665 м/с². Для n несущих струн и КПД одного ролика η суммарный коэффициент SΣ = 1 + η + … + η^(n−1) = (1−η^n)/(1−η); натяжение ходовой струны T_fast = W/SΣ, неподвижной струны T_dead = T_fast·η^(n−1). Если индикатор установлен на неподвижной струне, W = T_dead·SΣ/η^(n−1); если на ходовой — W = T_fast·SΣ. Вес в тонна-силах равен W/9,80665. Это статическая оценка без динамики, веса неподвижных частей и индивидуальной тарировки индикатора.',t:[[{mode:'forward',m:50000,n:10,eta:0.96,sensor:'dead',Td:40,Wmax:1000},4,490.3325,1e-4],[{mode:'forward',m:50000,n:10,eta:0.96,sensor:'dead',Td:40,Wmax:1000},8,40.524,0.01],[{mode:'inverse',m:50000,n:10,eta:0.96,sensor:'dead',Td:40,Wmax:1000},4,483.99,0.1],[{mode:'forward',m:50000,n:1,eta:1,sensor:'fast',Td:0,Wmax:100},4,490.3325,1e-4],[{mode:'forward',m:50000,n:0,eta:0.96,sensor:'dead',Td:40,Wmax:1000},0,'Режим forward/inverse; струна dead/fast; m ≥ 0; n — целое 1…40; η в (0,3; 1]; Td ≥ 0; Wmax > 0']]}
  ];
  T.push(...WEIGHING_TOOLS);
  // Attach to tools in T
  if(Array.isArray(T)){
    for(const tool of T){
      if(tool && tool.id && chartFns[tool.id]){
        tool.chart = chartFns[tool.id];
      }
    }
  }
})();


/* Раскрытие нормативных ссылок из rules/citations.json стандартов:
 * статические подписи/подсказки и строки результатов. */
const LEGACY_KIND_PRIORITY={result:10,source:20,note:40,assumption:60,limitation:80,error:100};
const LEGACY_NOTE_LABEL=/^(?:Причина|Примечани|Пояснени|Ограничени|Оговорка|Важное ограничение|Важно$|Внимание$|Предупреждение$|Граница|Область применения|Условия применения|Условие$|Методика|Метод$|Основани|Справочная основа|Источник|Статус|Заключение|Итог$|Модель$|Расчёт$|Что сделать|Тепловой режим|Подавление выбросов|Резервирование|Защита и заземление|Проверка отключения при КЗ|Проверка плавления при пуске|Проверка пускового провала|Проверка коммутации|Проверка нагрева|Проверка$|Уставка теплового расцепителя|Перегрузка двигателя|Ток утечки|Нормативн|Обязательные проверки|Доступность|Выбранный критерий|Поправочные коэффициенты|Рекомендация|Рекомендуем|Предварительн|Ориентировочн|Номинал каждого контактора|Минимальный номинал|Минимальное сечение|Базовый допустимый ток|Допустимый ток после оценочных|Допустимый ток после поправок|Дополнительно|Оценка выбранного|Статистическая оценка|Материал образца|Условия и методика|Предиктор|Безопасность и нормативы)/i;
const LEGACY_NOTE_HINT=/(оценочн|упрощённ|упрощенн|предварительн|ориентировочн|справочн|проверьте|проверяйте|проверить|сверить|сверьте|подтверд|требуется отдельно|не заменяет|не является|для точного расчёта|нужн|не требуется|рекомендуется|рассмотреть|предусмотреть|приблизительн|должны попадать|подберите|выбирают|используйте|при необходимости)/i;
const LEGACY_SOFT_NOTE=/(не задано\s*[—–-]\s*проверьте|не задано[^.]*проверьте)/i;
const LEGACY_HARD_WARN=/(не выполняется|недостаточ|недостаточен|превышает|выше заданного|выше\s+1\/3|может отключиться|ложные срабатывания|не найден|не подтвержд|не задан|отсутств|дефицит|перегруз|риск|опасн|критичн|не проходит|не соответствует|не обеспечивает|не защищает|нельзя|запрещ|ошибк|авар|поврежд|неверн)/i;
function legacyNoteLike(label,value){
 if(LEGACY_NOTE_LABEL.test(label))return true;
 if(LEGACY_SOFT_NOTE.test(value))return true;
 if(LEGACY_HARD_WARN.test(value))return false;
 return LEGACY_NOTE_HINT.test(value)||LEGACY_NOTE_HINT.test(label);
}
function legacyRowKind(label,status,value){
 if(status==='bad')return 'error';
 if(status==='warn')return legacyNoteLike(label,value)?'note':'limitation';
 return 'result';
}
function legacyLabelHash(text){
 let h=2166136261;const s=String(text||'');
 for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}
 return (h>>>0).toString(36);
}
function normalizeToolRows(toolId,rows){
 if(!Array.isArray(rows))return rows;
 const counts=new Map();
 return rows.map(row=>{
  if(!Array.isArray(row))return row;
  const existing=row[4]&&typeof row[4]==='object'&&!Array.isArray(row[4])?row[4]:null;
  const meta=existing?Object.assign({},existing):{};
  const label=String(row[0]==null?'':row[0]),status=row[3]||'';
  if(!meta.kind)meta.kind=legacyRowKind(label,status,String(row[1]==null?'':row[1]));
  if(!meta.code){
   const base='legacy.'+toolId+'.'+legacyLabelHash(label||String(row[1]??''));
   const n=(counts.get(base)||0)+1;counts.set(base,n);
   meta.code=base+(n>1?'.'+n:'');
  }
  if(!Number.isFinite(Number(meta.priority))||Number(meta.priority)<=0)meta.priority=LEGACY_KIND_PRIORITY[meta.kind]||10;
  return [row[0],row[1],row[2],row[3],meta];
 });
}
if(Citations){
 for(const tool of T)Citations.resolve(tool);
 for(const tool of T){
  if(typeof tool.fn==='function'&&!tool.__citationWrapped){
   const base=tool.fn;
   tool.fn=function(v){return normalizeToolRows(String(tool.id||''),Citations.resolve(base.call(this,v)));};
   Object.defineProperty(tool,'__citationWrapped',{value:true,configurable:true});
  }
 }
}else{
 for(const tool of T){
  if(typeof tool.fn==='function'&&!tool.__citationWrapped){
   const base=tool.fn;
   tool.fn=function(v){return normalizeToolRows(String(tool.id||''),base.call(this,v));};
   Object.defineProperty(tool,'__citationWrapped',{value:true,configurable:true});
  }
 }
}

/* Признак «в расширенных полях есть изменённые значения» для кнопки-переключателя:
 * скрытые второстепенные поля влияют на расчёт, поэтому пользователь должен видеть,
 * что они отличаются от исходных, даже когда блок свёрнут. */
function advancedFieldsChanged(tool, v) {
  if (!tool) return false;
  const values = v || {};
  const keys = (Array.isArray(tool.adv) ? tool.adv : []).concat(String(values.calcMode || '') === 'estimate' && Array.isArray(tool.estimateAdvanced) ? tool.estimateAdvanced : []);
  if (!keys.length) return false;
  for (const key of keys) {
    const field = (tool.f || []).find(item => item[0] === key);
    if (!field) continue;
    const def = field[2], op = field[4], current = values[key];
    if (typeof def === 'boolean') {
      const flag = typeof current === 'boolean' ? current : String(current ?? '').toLowerCase() === 'true';
      if (flag !== def) return true;
      continue;
    }
    const selectLike = Array.isArray(op) && typeof op[0][0] === 'string';
    if (op === 't' || selectLike) {
      if (String(current ?? '') !== String(def ?? '')) return true;
      continue;
    }
    const emptyDefault = def === '' || def === null || def === undefined;
    const currentEmpty = current === '' || current === null || current === undefined || (typeof current === 'number' && !Number.isFinite(current));
    if (emptyDefault) {
      if (!currentEmpty) return true;
      continue;
    }
    const expected = Number(def), actual = currentEmpty ? 0 : Number(current);
    if (!Number.isFinite(actual) || Math.abs(actual - expected) > 1e-9 * Math.max(1, Math.abs(expected))) return true;
  }
  return false;
}
const EA_FIELD_API={isActive:fieldApplicable,isStaticActive:fieldStaticActive,activeFields:applicableFields,displayValue:inputDisplayValue,labelFor:inputFieldLabel,autoK:cableAutoKValue,advancedFieldsChanged};
if(typeof window!=='undefined')window.EAAdvancedFields={changed:advancedFieldsChanged};
/* Оценочный профиль: инструменты, реально использующие нормативные таблицы,
 * но не имеющие собственной оценочной ветки, не должны молча считать по таблицам.
 * Список охватывает инструменты, обращающиеся к EANormative/standardRules;
 * формульные инструменты без таблиц (например, motor или pump) работают как обычно. */

const ESTIMATE_REFUSAL={
 cable_overload_pue:'требуется нормативная проверка по таблицам стандарта',
 cable_catalog:'нужна таблица допустимого тока или каталог стандарта',
 vl_min_section_pue:'требуется нормативная проверка по таблицам стандарта',
 vl_earthing_limit_pue:'требуется нормативная проверка по таблицам стандарта',
 vl_corona_diameter_pue:'требуется нормативная проверка по таблицам стандарта',
 fire_zone_ip_pue:'требуется нормативная проверка по таблицам стандарта',
 earth_electrode_min_pue:'требуется нормативная проверка по таблицам стандарта',
 nec_egc_250_122:'требуется нормативная проверка по таблицам стандарта',
 selectivity_check:'требуется нормативная проверка по таблицам стандарта',
 spd_check:'требуется нормативная проверка по таблицам стандарта',
 lightning_protection_screen:'требуется нормативная проверка по таблицам стандарта',
 vfd_filter_select:'требуется нормативная проверка по таблицам стандарта',
 luminaire_check:'требуется нормативная проверка по таблицам стандарта',
 motor_duty_cycle_iec_60034_1:'требуется нормативная проверка по таблицам стандарта',
 motor_temp_rise_iec_60034_1:'требуется нормативная проверка по таблицам стандарта',
 contactor_test_iec_60947_4:'требуется нормативная проверка по таблицам стандарта',
 overload_relay_iec_60947_4_1:'требуется нормативная проверка по таблицам стандарта',
 mccb_calibration_csa_5_16:'требуется нормативная проверка по таблицам стандарта',
 rtd:'нужны паспортные данные и таблицы стандарта',
 tc:'нужны паспортные данные и таблицы стандарта',
 load_cell_verify:'нужны паспортные данные и таблицы стандарта',
 load_cell_select:'нужны паспортные данные и таблицы стандарта',
 weighing_scales_r76:'нужны паспортные данные и таблицы стандарта',
 scale_verification_check:'нужны паспортные данные и таблицы стандарта',
 bare_wire_ampacity_pue:'нужна таблица допустимого тока или каталог стандарта',
 bare_round_misc_ampacity_pue:'нужна таблица допустимого тока или каталог стандарта',
 busbar:'нужна таблица допустимого тока или каталог стандарта',
 busbarcalc:'нужна таблица допустимого тока или каталог стандарта',
 busbar_package_box_pue:'нужна таблица допустимого тока или каталог стандарта'
};
for(const [id,reason] of Object.entries(ESTIMATE_REFUSAL)){
 const target=T.find(tool=>tool.id===id);
 if(target&&!target.estimate)target.estimateRefusal=reason;
}
function estimateProfileIsOn(){
 try{if(typeof localStorage!=='undefined'&&localStorage.getItem('ea.estimateMode.v1')==='1')return true}catch(_){}
 return !!(typeof window!=='undefined'&&window.EAEstimateProfileActive===true);
}
function estimateRefusalReason(toolOrId){
 const tool=typeof toolOrId==='string'?T.find(item=>item.id===toolOrId):toolOrId;
 return tool&&tool.estimateRefusal?String(tool.estimateRefusal):'';
}
function estimateIsAvailable(toolOrId){
 const tool=typeof toolOrId==='string'?T.find(item=>item.id===toolOrId):toolOrId;
 if(!tool)return false;
 if(!estimateProfileIsOn())return true;
 return !tool.estimateRefusal;
}
const estimateApi={tableTools:[...ESTIMATE_TABLE_TOOLS],isTableTool:id=>ESTIMATE_TABLE_TOOLS.has(String(id)),refusalReason:estimateRefusalReason,isAvailable:estimateIsAvailable,isProfileActive:estimateProfileIsOn};
if(typeof window!=='undefined')window.EAEstimate=estimateApi;
if(typeof globalThis!=='undefined')globalThis.EAEstimate=estimateApi;
for(const tool of T){
 if(typeof tool.fn!=='function'||tool.__estimateGuard)continue;
 const base=tool.fn;
 Object.defineProperty(tool,'__estimateGuard',{value:true,enumerable:false});
 tool.fn=function(v){
  if(v&&v.calcMode==='estimate'&&!tool.estimate&&tool.s!=='faults'&&ESTIMATE_TABLE_TOOLS.has(tool.id)){
   const refusal=tool.estimateRefusal
    ?[ROW.limitation('Недоступно в оценочном профиле',`Этот расчёт недоступен в оценочном профиле: ${tool.estimateRefusal}. Переключитесь на IEC или ПУЭ/ГОСТ.`,'','estimate.not_available',{limitationText:'расчёт недоступен в оценочном профиле: '+tool.estimateRefusal})]
    :[ROW.limitation('Граница оценочного расчёта','Для этого инструмента оценочная ветка без нормативных таблиц пока не реализована. Расчёт остановлен, чтобы не подставить нормативные таблицы в оценочный режим.','','estimate.not_implemented',{limitationText:'оценочная ветка без нормативных таблиц для этого инструмента пока не реализована'})];
   return normalizeToolRows(String(tool.id||''),[
    ROW.result('Режим расчёта','Оценочный расчёт — нормативные таблицы IEC/ПУЭ не применены','','warn','estimate.mode'),
    ...refusal
   ]);
  }
  return base.apply(this,arguments);
 };
}
/* Готовая сводка для принципиальной схемы разделительного расстояния:
 * единый расчёт kc (упрощённо и по приложению C) вместо дублирования таблиц. */
function lightningSeparationSummary(values){
 try{
  const t=T.find(x=>x.id==='lightning_protection_screen');if(!t)return null;
  const defaults={};
  for(const f of t.f||[]){const d=f[2],op=f[4];defaults[f[0]]=typeof d==='boolean'?d:op==='t'?d:(Array.isArray(op)&&typeof op[0][0]==='string'?d:Number(d));}
  const rows=t.fn(Object.assign(defaults,values||{},{method:'separation'}));
  const get=label=>{const row=rows.find(r=>r[0]===label);return row&&Number.isFinite(Number(row[1]))?Number(row[1]):null;};
  const mode=String(values&&values.sepMode||'simplified');let kc=null,kcLabel='';
  if(mode==='simplified'){kc=get('Коэффициент kc по таблице 12');kcLabel='таблица 12';}
  else if(mode==='c1'){kc=get('Коэффициент kc по формуле (C.1)');kcLabel='C.1';}
  else if(mode==='c2'){kc=get('Коэффициент kc по формуле (C.2)');kcLabel='C.2';}
  else if(mode==='c3'){kc=get('Коэффициент kc по таблице C.1 (интерполяция)');kcLabel='C.3';}
  else if(mode==='c4'){kc=get('Коэффициент kc для выбранной позиции');const pos=String(values&&values.sepC4Pos||'a');if(kc==null&&pos==='f')kc=get('Коэффициент kc1 по формуле (C.2)');if(kc==null&&pos==='g')kc=get('Коэффициент kc2 = 1/n + 0,1');kcLabel='C.4';}
  else if(mode==='c5'){const pos=String(values&&values.sepC5Pos||'down');kc=get(pos==='edge'?'Коэффициент kc на краю кровли':'Коэффициент kc на токоотводе (не менее 1/n)');kcLabel='C.5';}
  let s=get('Требуемое разделительное расстояние s = ki·kc·l/km');
  if(s==null)s=get('Требуемое разделительное расстояние s по приложению C, C.4');
  return {mode,kc,kcLabel,s};
 }catch(_){return null;}
}
if(typeof window!=='undefined')window.EALightningSeparationSummary=lightningSeparationSummary;
else if(typeof globalThis!=='undefined')globalThis.EALightningSeparationSummary=lightningSeparationSummary;
if(typeof module!=='undefined')module.exports=Object.assign({},C,{T,fieldActive,fieldApplicable,fieldStaticActive,applicableFields,fieldOptions,toolProfile,fieldDisplayValue:inputDisplayValue,fieldLabelFor:inputFieldLabel,EAFieldApplicability:EA_FIELD_API,advancedFieldsChanged,lightningSeparationSummary});
/* В браузере core2.js — отдельный classic script: T, N, fm, eng, NE43 и earho
 * уже объявлены в глобальной области core.js. Заглушка обязана повторять весь
 * набор имён, которые IIFE деструктурирует: пропущенное имя (earho) затеняло
 * настоящую функцию и валило кабельные расчёты в браузере, хотя в Node
 * require('./core.js') отдавал полный экспорт и тесты проходили. */
})(typeof module!=='undefined'?require('./core.js'):{T,N,fm,marginText,eng,NE43,earho,cableProfile,cableConductorTemp,cableTempLabel,cableOverloadCheck,overloadStandard,ROW});
