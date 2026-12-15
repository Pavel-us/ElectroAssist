/* ElectroAssist — per-calculation normative profile selection.
 *
 * Some calculations are built on one specific standard (ПУЭ overhead-line
 * minimums, IEC protective conductors, IEC machine tests, IEC breaker calibration ...).
 * Their titles must not hardcode that standard: the standard is chosen in the
 * calculation itself. This module:
 *   - declares which normative profiles each such calculation can actually use;
 *   - refuses to silently substitute another standard's table;
 *   - exposes a status object for the UI so the selected profile is visible.
 *
 * No table values live here. The calculation functions keep their own data.
 */
(function(){
'use strict';
const root=typeof window!=='undefined'?window:globalThis;

const TOOLS={
 mccb_calibration_csa_5_16:{native:'iec',supported:['iec'],topic:'Испытательные токи и времена срабатывания автоматических выключателей в литом корпусе',
  note:'Расчёт использует калибровочные испытательные токи и времена IEC 60947-2 (условные токи неотключения и отключения, конвенциальные времена).'},
 motor_nec_430:{native:'iec',supported:['iec','pue'],topic:'Двигатели: ток полной нагрузки, проводники, перегрузка и защита от КЗ',
  note:'Расчёт использует таблицы токов полной нагрузки и правила защиты двигателей выбранного норматива (IEC 60947-4-1 или ПУЭ).'},
 nec_egc_250_122:{native:'iec',supported:['iec'],topic:'Заземляющий проводник оборудования (PE)',
  note:'Расчёт использует IEC 60364-5-54: минимальное сечение защитного проводника по сечению фазного проводника (таблица 54.2) и адиабатическую проверку S = Ik·√t / k с коэффициентами k по материалу, изоляции и расположению проводника.'},
 bare_wire_ampacity_pue:{native:'pue',supported:['pue','iec'],topic:'Неизолированные провода: допустимый длительный ток',
  note:'Расчёт использует таблицы допустимого тока неизолированных проводов ПУЭ, гл. 1.3, или тепловой баланс IEC TR 61597:2021 для круглых неизолированных проводников (медь/алюминий).'},
 bare_round_misc_ampacity_pue:{native:'pue',supported:['pue'],topic:'Круглые шины, бронзовые и стальные провода: допустимый ток',
  note:'Расчёт использует таблицы допустимого тока ПУЭ, гл. 1.3 (табл. 1.3.30–1.3.33).'},
 busbar_package_box_pue:{native:'pue',supported:['pue','iec'],topic:'Шины: четырёхполосный пакет и коробчатое сечение',
  note:'Расчёт использует таблицы допустимого тока шин ПУЭ, гл. 1.3. Для IEC 61439-1: Table K.1 — шины из чистой меди (коробчатая шина, тип box); hollow-пакеты IEC 61439-1 не покрываются — явный отказ.'},
 vl_min_section_pue:{native:'pue',supported:['pue','iec'],topic:'Воздушная линия: наименьшее сечение проводов',
  note:'Для ПУЭ реализованы минимальные сечения проводов ВЛ по механической прочности (ПУЭ 2.4.1, 2.5.5); для IEC-профиля — минимальные сечения по материалу и классу Us из BS EN 50341-2-18:2016, NNA Sweden, таблицы 9.1–9.3/SE.1. IEC-ветвь не является полным механическим расчётом линии; выше 84 кВ требуется отдельная проверка радиопомех.'},
 vl_earthing_limit_pue:{native:'pue',supported:['pue','iec'],topic:'Опоры ВЛ: наибольшее сопротивление заземляющего устройства',
  note:'Расчёт использует требования ПУЭ к сопротивлению заземления опор ВЛ (ПУЭ 2.5.6). Для IEC 60364-5-54:2011: R ≤ 50/Idn — предельное сопротивление из дифференциального тока защиты; Table 54.1 — минимальные размеры заземлителей.'},
 vl_corona_diameter_pue:{native:'pue',supported:['pue'],topic:'ВЛ выше 1 кВ: наименьший диаметр проводов по условиям короны',
  note:'Расчёт использует требования ПУЭ к наименьшему диаметру проводов по условиям короны (ПУЭ 2.5.19).'},
 fire_zone_ip_pue:{native:'pue',supported:['pue'],topic:'Пожароопасные зоны: требования к электрооборудованию',
  note:'Расчёт использует требования ПУЭ к степени защиты оболочек в пожароопасных зонах (ПУЭ 7.4.1–7.4.3).'},
 earth_electrode_min_pue:{native:'pue',supported:['pue','iec'],topic:'Заземлители и заземляющие проводники в земле: наименьшие размеры',
  note:'Для ПУЭ используются таблица 1.7.4 и требования главы 1.7. Для IEC 60364-5-54:2011 — таблица 54.1: минимальные размеры обычно применяемых заземлителей в грунте или бетоне. Таблица задаёт размеры для горячеоцинкованной стали и меди; для чёрной стали в грунте IEC размеры не устанавливает — расчёт показывает явный отказ и не подставляет ПУЭ.'},
 motor_duty_cycle_iec_60034_1:{native:'iec',supported:['iec'],topic:'Режим работы двигателя S1–S10',
  note:'Расчёт использует определения и обозначения режимов работы IEC 60034-1.'},
 motor_temp_rise_iec_60034_1:{native:'iec',supported:['iec'],topic:'Допустимое превышение температуры обмоток',
  note:'Расчёт использует пределы превышения температуры и поправки IEC 60034-1.'},
 contactor_test_iec_60947_4:{native:'iec',supported:['iec'],topic:'Контактор и полупроводниковый пускатель: испытательные токи',
  note:'Расчёт использует условия испытаний по категориям применения IEC 60947-4-1 и 60947-4-3.'},
 overload_relay_iec_60947_4_1:{native:'iec',supported:['iec'],topic:'Реле перегрузки двигателя: класс отключения и проверка пуска',
  note:'Расчёт использует классы отключения IEC 60947-4-1.'},
 cable_overload_pue:{native:'pue',supported:['pue'],topic:'Перегрузка кабеля: кратковременная и послеаварийная',
  note:'В этом расчёте реализованы только таблицы ПУЭ 1.3.1 и 1.3.2 для кабелей до 10 кВ с бумажной пропитанной изоляцией.'},
 motor_losses_iec_60034_2_2:{native:'iec',supported:['iec'],topic:'Потери и КПД крупной машины',
  note:'Расчёт использует методы определения потерь и КПД IEC 60034-2-2.'},
 busbarcalc:{native:'pue',supported:['pue','iec'],topic:'Шина: сопротивление, потери и плотность тока',
  note:'Расчёт использует таблицы ПУЭ 1.3.31 (допустимый ток прямоугольных шин) и 1.3.34 (четырёхполосный пакет). Для IEC 61439-1: Annex K Table K.1 — допустимый ток и потери на метр для прямоугольных шин из чистой меди (55°C внутри, 70°C проводник); I²t отдельно не задаётся.'},
 cable_sizing_full:{native:'pue',supported:['pue','iec'],topic:'Комплексный подбор кабеля: ток, падение, КЗ и параллельные жилы',
  note:'Расчёт использует таблицы ПУЭ 1.3.4–1.3.7 (допустимые токи проводов и кабелей), 1.3.31 (прямоугольные шины) и 1.3.33 (механическая прочность). Для IEC 60364-5-52 методы прокладки C/D1/D2/E/F/G через normMethod/variant/install. При выборе IEC без корректного метода или при недостаточных полей — явный отказ без подстановки таблиц другого стандарта.'},
 cable_ampacity_correct:{native:'pue',supported:['pue','iec'],topic:'Допустимый ток кабеля с поправочными коэффициентами',
  note:'Расчёт использует таблицы ПУЭ 1.3.3 (поправочные коэффициенты температуры) и 1.3.12 (снижающий коэффициент для коробов). Для IEC ampacityOrigin возвращает unsupported — расчёт идёт по базовой таблице Iz0 с поправочными коэффициентами, IEC-специфичные таблицы не встроены.'},
 busbar:{native:'pue',supported:['pue','iec'],topic:'Шины: плотность тока и термическая стойкость',
  note:'Расчёт использует таблицы ПУЭ 1.3.31 (допустимый ток прямоугольных шин) и 1.3.33 (механическая прочность). Для IEC 61439-1: Annex K Table K.1 — допустимый ток прямоугольных шин из чистой меди; I²t не задан.'},
 vfd_filter_select:{native:'iec',supported:['iec','pue'],topic:'Выбор и проверка сетевого/моторного фильтра для ЧРП',
   note:'IEC-профиль: IEC 61800-3 (категории ЭМС C1–C4) и IEC 60034-25 (ограничение пиков напряжения и dU/dt). ПУЭ-профиль: ГОСТ IEC 61800-3-2016 (с пометкой о введении ГОСТ IEC 61800-3-2022 с 01.01.2027), ГОСТ IEC 60034-25-2016 и ГОСТ 32144-2013 (справочно для THDu при выборе сетевого дросселя).'},
 spd_check:{native:'iec',supported:['iec','pue'],topic:'УЗИП: предварительная проверка параметров',
  note:'IEC-профиль: IEC 62305-3:2010 (6.2.4–6.2.5) и IEC 60364-4-44:2007+AMD1:2015 (443.3.2, Table 44.B — требуемое Uw по категории перенапряжений). ПУЭ-профиль: ПУЭ 7.1.22 и ГОСТ Р МЭК 62305-3-2006 (6.2.4–6.2.5).'}
};

let activeOverride=null;
function setActiveProfile(id){activeOverride=id||null}
function profiles(){const N=root.EANormative;return (N&&(N.selectableProfiles||N.profiles))||{}}
function profileLabel(id){const p=profiles()[id];return p?p.label:id}
function profileDocs(id){const p=profiles()[id];return p?p.docs:''}
function configFor(t){return t&&t.id?TOOLS[t.id]||null:null}
function isSupported(cfg,id){return !!(cfg&&cfg.supported&&cfg.supported.indexOf(id)>=0)}
function globalProfile(){const N=root.EANormative,id=N&&N.state&&N.state.profile;return profiles()[id]?id:'iec'}
// The profile the calculation is natively built on (its verified tables).
function nativeProfile(t){const cfg=configFor(t);return cfg?cfg.native:globalProfile()}
// Follow the profile chosen in «Нормы» even when this calculation has no table
// for it. Returning the native profile here would silently calculate with ПУЭ
// while the user selected IEC (or vice versa); the wrapper must refuse instead.
function defaultProfile(t){
 const cfg=configFor(t);if(!cfg)return globalProfile();
 const g=globalProfile();return profiles()[g]?g:cfg.native;
}
function selectedProfile(t,v){
 const cfg=configFor(t);if(!cfg)return globalProfile();
 const wanted=(v&&v.normProfile)||defaultProfile(t);
 if(cfg.supported.indexOf(wanted)>=0)return wanted;
 return profiles()[wanted]?wanted:defaultProfile(t);
}
function supportedLabels(cfg){return Object.keys(profiles()).filter(id=>isSupported(cfg,id)).map(profileLabel).join('; ')}

function statusFor(t,v){
 const cfg=configFor(t);if(!cfg)return null;
 const id=selectedProfile(t,v),ok=isSupported(cfg,id);
 let base=null;try{base=root.EANormative&&root.EANormative.status?root.EANormative.status(t):null}catch(_){base=null}
 let standards=[];try{standards=root.EANormative&&root.EANormative.applicableStandardsFor?root.EANormative.applicableStandardsFor(t,id):[]}catch(_){standards=[]}
 const prof=profiles()[id]||{label:id};
 const message=ok
  ? cfg.note
  : 'Для выбранного норматива таблица в этом расчёте не реализована. Программа не подставляет данные другого стандарта. Доступные нормативы: '+supportedLabels(cfg)+'.';
 return {
  relevant:true,
  requirements:(base&&base.requirements)||[],
  standards:standards||[],
  profile:prof,
  profileId:id,
  mode:(base&&base.mode)||((root.EANormative&&root.EANormative.state&&root.EANormative.state.mode)||'database'),
  revision:(base&&base.revision)||profileDocs(id),
  region:(base&&base.region)||'',
  manualTable:!!(base&&base.manualTable),
  pueTable:!!(base&&base.pueTable),
  manualCriteria:!!(base&&base.manualCriteria),
  criteria:(base&&base.criteria)||{},
  usedCriteria:(base&&base.usedCriteria)||[],
  message:message,
  supported:cfg.supported.slice(),
  available:ok
 };
}

function unsupportedRows(cfg,id){
 return [
  ['Норматив для расчёта',profileLabel(id),''],
  ['Статус','Для выбранного норматива таблица в этом расчёте не реализована. Расчёт остановлен, чтобы не подставить данные другого стандарта.','','bad'],
  ['Доступные нормативы',supportedLabels(cfg),''],
  ['Что сделать','Выберите один из доступных нормативов в «Нормах».','','warn']
 ];
}

let wrapped=false;
function wrap(){
 if(wrapped)return;wrapped=true;
 const registry=(typeof T!=='undefined'&&Array.isArray(T))?T:((root.T&&Array.isArray(root.T))?root.T:((typeof require==='function')?require('./core2.js').T:[]));
 for(const t of registry){
  const cfg=configFor(t);if(!cfg||typeof t.fn!=='function'||t.__normToolProfile)continue;
  Object.defineProperty(t,'__normToolProfile',{value:true,enumerable:false});
  const base=t.fn;
  Object.defineProperty(t,'__baseFn',{value:base,enumerable:false,configurable:true});
  t.fn=function(v){
   const id=selectedProfile(t,v);
   if(!isSupported(cfg,id))return unsupportedRows(cfg,id);
   const next=Object.assign({},v||{},{normProfile:id});
   setActiveProfile(id);
   try{return base.call(this,next);}finally{setActiveProfile(null);}
  };
 }
}

wrap();

root.EANormativeToolProfiles={tools:TOOLS,configFor,defaultProfile,nativeProfile,selectedProfile,statusFor,profileLabel,isSupported,wrap,setActiveProfile,get activeProfile(){return activeOverride}};
})();
