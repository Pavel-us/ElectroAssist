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
 mccb_calibration_csa_5_16:{native:'iec',supported:['iec','pue'],topic:'Испытательные токи и времена срабатывания автоматических выключателей в литом корпусе',
  note:'IEC-профиль: IEC 60947-2, условные токи неотключения 1,05·In и отключения 1,3·In, конвенциальное время. ПУЭ/ГОСТ-профиль: ГОСТ IEC 60947-2-2021, таблица 6 — те же условные токи и время; типы B/C/D относятся к IEC 60898-1 и в ПУЭ/ГОСТ-ветви не выбираются.'},
 motor_nec_430:{native:'iec',supported:['iec','pue'],topic:'Двигатели: ток полной нагрузки, проводники, перегрузка и защита от КЗ',
  note:'Расчёт использует таблицы токов полной нагрузки и правила защиты двигателей выбранного норматива (IEC 60947-4-1 или ПУЭ).'},
 nec_egc_250_122:{native:'iec',supported:['iec','pue'],topic:'Заземляющий проводник оборудования (PE)',
  note:'IEC-профиль: IEC 60364-5-54, таблица 54.2 и адиабатическая проверка S = Ik·√t / k с коэффициентами k по материалу, изоляции и расположению. ПУЭ/ГОСТ-профиль: ПУЭ 1.7.126, табл. 1.7.5; коэффициенты k по табл. 1.7.6/1.7.7; минимальное сечение отдельно проложенного PE по ПУЭ 1.7.127. ГОСТ Р 50571.5.54-2024 согласуется по таблице 54.2 для PE из того же материала.'},
 bare_wire_ampacity_pue:{native:'pue',supported:['pue','iec'],topic:'Неизолированные провода: допустимый длительный ток',
  note:'Расчёт использует таблицы допустимого тока неизолированных проводов ПУЭ, гл. 1.3, или тепловой баланс IEC TR 61597:2021 для круглых неизолированных проводников (медь/алюминий).'},
 bare_round_misc_ampacity_pue:{native:'pue',supported:['pue','iec'],topic:'Круглые шины, бронзовые и стальные провода: допустимый ток',
  note:'ПУЭ-профиль: таблицы допустимого тока ПУЭ, гл. 1.3 (табл. 1.3.30–1.3.33) для круглых, прямоугольных шин, бронзовых и стальных проводов. IEC-профиль: IEC TR 61597:2021, п. 5 (тепловой баланс) только для круглых медных и алюминиевых шин/проводников; бронза, сталь и прямоугольные шины в IEC-ветви явно отклоняются.'},
 busbar_package_box_pue:{native:'pue',supported:['pue'],topic:'Шины: четырёхполосный пакет и коробчатое сечение',
  note:'Расчёт использует таблицы допустимого тока шин ПУЭ, гл. 1.3: четырёхполосный пакет (табл. 1.3.34, 5 строк) и коробчатое сечение (табл. 1.3.35, 11 строк) полностью, медь и алюминий; прочерки источника дают явный отказ. Для IEC 61439-1:2020 / ГОСТ IEC 61439-1-2024 эти конструкции шин не нормируются (приложения K/H — только медные прямоугольные шины и кабели), IEC TR 61597:2021 их не покрывает; данные ПУЭ при выборе IEC не подставляются — принятый отказ.'},
 vl_min_section_pue:{native:'pue',supported:['pue','iec'],topic:'Воздушная линия: наименьшее сечение проводов',
  note:'Для ПУЭ реализованы минимальные сечения проводов ВЛ по механической прочности (ПУЭ 2.4.1, 2.4.2, 2.5.5), допустимое механическое напряжение ВЛ до 1 кВ (табл. 2.4.3) и грозозащитные тросы по ПУЭ 2.5.79 (35/50/70 мм² и подбор диаметра по сортаменту ГОСТ 3062-80, ГОСТ 3063-80, ГОСТ 3064-80). Для IEC-профиля — общие минимальные сечения по материалу (31/25/16 мм²) и таблицы 9.1–9.3/SE.1 для усиленных линий и пролётов присоединения из BS EN 50341-2-18:2016, NNA Sweden, включая примечание 2 для разделительной структуры. Полный механический расчёт линии, пролёты, нагрузки и габариты вне области инструмента; выше 84 кВ выводится предупреждение о проверке по радиопомехам.'},
 vl_earthing_limit_pue:{native:'pue',supported:['pue'],topic:'Опоры ВЛ: наибольшее сопротивление заземляющего устройства',
  note:'Расчёт реализует п. 2.5.129 и таблицу 2.5.19 ПУЭ для случаев 1–4: базовые пределы по ρ; для п. 1 — высота более 50 м (÷2), рекомендация для двухцепных/многоцепных опор (÷2), горные ВЛ выше 700 м (допускается ×2); п. 2 — ВЛ 3–20 кВ в населённой местности и все ВЛ 35 кВ по таблице, ВЛ 3–20 кВ в ненаселённой местности — 30 Ом при ρ≤100 Ом·м и 0,3·ρ выше; п. 3 — ВЛ 110 кВ и выше по таблице, ВЛ 3–35 кВ — не более 30 Ом; п. 4 — определяется при проектировании; деревянные опоры без тросов не заземляются. Для IEC-профиля эквивалентная таблица сопротивления заземления опор ВЛ не реализована — данные ПУЭ не подставляются.'},
 vl_corona_diameter_pue:{native:'pue',supported:['pue','iec'],topic:'ВЛ выше 1 кВ: наименьший диаметр проводов по условиям короны',
  note:'ПУЭ-профиль: наименьший диаметр проводов по условиям короны и радиопомех по таблице 2.5.6 с примечаниями 1–2; отметка трассы до 1000 м — таблица применима, выше 1000 м выводится предупреждение, для ВЛ 500 кВ и выше — рекомендация п. 2.5.81 о конструкции средней фазы. IEC-профиль: максимальная напряжённость поля на поверхности провода/расщеплённой фазы по CISPR TR 18-1:2017 приложение A, проверка по формуле Пика и прогноз радиопомех на 20 м на 500 кГц по формуле CIGRÉ из CISPR TR 18-3:2017 п. 5.3; при заданном пределе радиопомех определяется минимальный диаметр. CISPR TR 18-2:2017 не задаёт единый числовой предел — предел задаётся проектом.'},
 fire_zone_ip_pue:{native:'pue',supported:['pue','iec'],topic:'Пожароопасные зоны: требования к электрооборудованию',
  note:'ПУЭ-профиль: минимальная степень защиты оболочек в пожароопасных зонах П-I…П-III (ПУЭ 7.4.1–7.4.3). IEC-профиль: меры защиты от пожара по ГОСТ Р 50571.17-2000 (МЭК 60364-4-482:82), раздел 482 — условия внешней среды BE2 (горючие вещества/пыль) и BD2–BD4 (эвакуация); классы зон ПУЭ не подставляются.'},
 earth_electrode_min_pue:{native:'pue',supported:['pue','iec'],topic:'Заземлители и заземляющие проводники в земле: наименьшие размеры',
  note:'Для ПУЭ используются таблица 1.7.4 и требования главы 1.7. Для IEC 60364-5-54:2011 — таблица 54.1: минимальные размеры обычно применяемых заземлителей в грунте или бетоне. Таблица задаёт размеры для горячеоцинкованной стали и меди; для чёрной стали в грунте IEC размеры не устанавливает — расчёт показывает явный отказ и не подставляет ПУЭ.'},
 motor_duty_cycle_iec_60034_1:{native:'iec',supported:['iec','pue'],topic:'Режим работы двигателя S1–S10',
  note:'IEC-профиль: IEC 60034-1, п. 4.2. ПУЭ/ГОСТ-профиль: ГОСТ IEC 60034-1-2024, п. 4.2 — те же определения и обозначения режимов S1–S10.'},
 motor_temp_rise_iec_60034_1:{native:'iec',supported:['iec','pue'],topic:'Допустимое превышение температуры обмоток',
  note:'IEC-профиль: IEC 60034-1, таблицы 8, 10, 11. ПУЭ/ГОСТ-профиль: ГОСТ IEC 60034-1-2024, таблицы 8, 10, 11 — те же пределы и поправки.'},
 contactor_test_iec_60947_4:{native:'iec',supported:['iec','pue'],topic:'Контактор и полупроводниковый пускатель: испытательные токи',
  note:'IEC-профиль: IEC 60947-4-1 и 60947-4-3. ПУЭ/ГОСТ-профиль: категории AC-1…AC-4 — ГОСТ IEC 60947-4-1-2021; для полупроводниковых категорий AC-51…AC-56a ГОСТ-аналог 60947-4-3 не указан в справочных данных, используется IEC 60947-4-3:2014 как вспомогательный источник.'},
 overload_relay_iec_60947_4_1:{native:'iec',supported:['iec','pue'],topic:'Реле перегрузки двигателя: класс отключения и проверка пуска',
  note:'IEC-профиль: IEC 60947-4-1, таблицы 2 и 3. ПУЭ/ГОСТ-профиль: ГОСТ IEC 60947-4-1-2021, таблицы 2 и 3 — классы отключения и пусковые токи.'},
 cable_overload_pue:{native:'pue',supported:['pue','iec'],topic:'Перегрузка кабеля: кратковременная и послеаварийная',
  note:'ПУЭ-профиль: таблицы 1.3.1 и 1.3.2 для кабелей до 10 кВ с бумажной пропитанной изоляцией и правила для полимерной изоляции. IEC-профиль: защита от перегрузки по IEC 60364-4-43:2008 / ГОСТ Р 50571.4.43-2012, п. 433.1 — Ib ≤ In ≤ Iz и I2 ≤ 1,45·Iz; либо циклический фактор нагрузки M по IEC 60853-1:1985, Part 1 (п. 3.1.1/3.1.4) для одиночной изолированной цепи до 18/30 (36) кВ без учёта теплоёмкости кабеля; кабели выше 18/30 (36) кВ отклоняются. Таблицы ПУЭ в IEC не переносятся; группы кабелей и послеаварийные режимы части 2 IEC 60853 не реализованы.'},
 motor_losses_iec_60034_2_2:{native:'iec',supported:['iec','pue'],topic:'Потери и КПД крупной машины',
  note:'IEC-профиль: IEC 60034-2-2:2010. ПУЭ/ГОСТ-профиль: ГОСТ IEC 60034-2-2 (редакция IEC 60034-2-2:2010) по карточке стандарта профиля ПУЭ/ГОСТ; те же коэффициенты теплоотдачи и методы.'},
 rtd:{native:'iec',supported:['iec','pue'],topic:'Термометры сопротивления: НСХ и классы допуска',
  note:'IEC-профиль: IEC 60751:2022 — НСХ Pt100/Pt1000 и классы точности AA/A/B/C/2/3B; проверка требований по ГОСТ 6651-2009. ПУЭ/ГОСТ-профиль: ГОСТ 6651-2009 — НСХ Pt/П/М/Н/Cu, классы допусков, приёмка/браковка, изоляция и самонагрев; классы IEC 60751 в этом профиле не подставляются.'},
 tc:{native:'iec',supported:['iec','pue'],topic:'Термопары: ЭДС, температура и холодный спай',
  note:'IEC-профиль: IEC 60584-1:2013 — НСХ термопар K, J, N, T, E, S, R, B. ПУЭ/ГОСТ-профиль: ГОСТ Р 8.585-2001 — НСХ ТХА/ТЖК/ТНН/ТМКн/ТХКн/ТПП/ТПР.'},
 kip_channel_error:{native:'iec',supported:['iec','pue'],topic:'Суммарная погрешность измерительного канала',
  note:'IEC-профиль: JCGM 100:2008 (GUM) и IEC 60051-1:2016 — RSS/worst-case и пределы погрешности приборов. ПУЭ/ГОСТ-профиль: ГОСТ 34100.3-2017 и ГОСТ 30012.1-2002. Расчёт является инженерной оценкой по введённым пределам; распределения и корреляция подтверждаются методикой.'},
 metrology_error_budget_full:{native:'iec',supported:['iec','pue'],topic:'Погрешность, класс точности и неопределённость измерений',
  note:'IEC-профиль: JCGM 100:2008 (GUM) и IEC 60051-1:2016. ПУЭ/ГОСТ-профиль: ГОСТ 34100.3-2017 и ГОСТ 30012.1-2002. Оценка использует прямоугольное распределение для предела класса и разрешения; полный бюджет конкретной методики проверяется отдельно.'},
 motor_select:{native:'iec',supported:['iec','pue'],topic:'Подбор двигателя по нагрузке и режиму',
  note:'IEC-профиль: IEC 60034-1 и паспорт изготовителя; ПУЭ/ГОСТ-профиль: ГОСТ IEC 60034-1-2024 и применимые ГОСТ/ТУ. Расчёт предварительный: каталог, габариты, вал, масса и пусковой момент подтверждаются по паспорту изготовителя.'},
 busbarcalc:{native:'pue',supported:['pue','iec'],topic:'Шина: сопротивление, потери и плотность тока',
  note:'Расчёт использует таблицы ПУЭ 1.3.31 (допустимый ток прямоугольных шин) и 1.3.34 (четырёхполосный пакет). Для IEC 61439-1: Annex K Table K.1 — допустимый ток и потери на метр для прямоугольных шин из чистой меди (55°C внутри, 70°C проводник); I²t отдельно не задаётся.'},
 cable_sizing_full:{native:'pue',supported:['pue','iec'],topic:'Комплексный подбор кабеля: ток, падение, КЗ и параллельные жилы',
  note:'Расчёт использует таблицы ПУЭ 1.3.4–1.3.7 (допустимые токи проводов и кабелей), 1.3.11 (провода электрифицированного транспорта), 1.3.31 (прямоугольные шины) и 1.3.33 (механическая прочность). Для IEC 60364-5-52 методы прокладки C/D1/D2/E/F/G через normMethod/variant/install. При выборе IEC без корректного метода или при недостаточных полей — явный отказ без подстановки таблиц другого стандарта.'},
 cable_ampacity_correct:{native:'pue',supported:['pue','iec'],topic:'Допустимый ток кабеля с поправочными коэффициентами',
  note:'Расчёт использует таблицы ПУЭ 1.3.3 (поправочные коэффициенты температуры) и 1.3.12 (снижающий коэффициент для коробов). Для IEC ampacityOrigin возвращает unsupported — расчёт идёт по базовой таблице Iz0 с поправочными коэффициентами, IEC-специфичные таблицы не встроены.'},
 busbar:{native:'pue',supported:['pue','iec'],topic:'Шины: плотность тока и термическая стойкость',
  note:'Расчёт использует таблицы ПУЭ 1.3.31 (допустимый ток прямоугольных шин) и 1.3.33 (механическая прочность). Для IEC 61439-1: Annex K Table K.1 — допустимый ток прямоугольных шин из чистой меди; I²t не задан.'},
 vfd_filter_select:{native:'iec',supported:['iec','pue'],topic:'Выбор и проверка сетевого/моторного фильтра для ЧРП',
   note:'IEC-профиль: IEC 61800-3 (категории ЭМС C1–C4) и IEC 60034-25 (ограничение пиков напряжения и dU/dt). ПУЭ-профиль: ГОСТ IEC 61800-3-2016 (с пометкой о введении ГОСТ IEC 61800-3-2022 с 01.01.2027), ГОСТ IEC 60034-25-2016 и ГОСТ 32144-2013 (справочно для THDu при выборе сетевого дросселя). Пороги длины/частоты ШИМ и derating — инженерные допущения, проверяются по паспорту изготовителя (принятая граница).'},
 spd_check:{native:'iec',supported:['iec','pue'],topic:'УЗИП: предварительная проверка параметров',
  note:'IEC-профиль: IEC 62305-3:2010 (6.2.4–6.2.5), IEC 62305-4:2010 (раздел 7, приложение C), IEC 60364-4-44:2007+AMD1:2015 (443.3.2, Table 44.B) и IEC 61643-12:2020 (таблица 4, 7.4.4–7.4.5, 7.5.2.2–7.5.2.4, 7.5.6) и IEC 61643-22:2015 (сигнальная линия, таблица 4). ПУЭ-профиль: ПУЭ 7.1.22, ГОСТ Р 50571.4.44-2019 (таблица 443.2), ГОСТ Р 59789-2021 (6.2.4–6.2.5), ГОСТ Р МЭК 62305-4-2016, ГОСТ IEC 61643-12-2022, ГОСТ IEC 61643-22-2022 (сигнальная линия) и ГОСТ IEC 61643-11/-21/-22.'},
 lightning_protection_screen:{native:'iec',supported:['iec','pue'],topic:'Молниезащита: геометрическая оценка и разделительное расстояние',
  note:'IEC-профиль: IEC 62305-1:2010, приложение A и IEC 62305-3:2010, 6.3.1–6.3.2, таблицы 10–12, приложение C (kc по рисункам C.1–C.5). ПУЭ/ГОСТ-профиль: ГОСТ Р 59789-2021 (МЭК 62305-3:2010, MOD), 6.3.1–6.3.2, таблицы 10–12, приложение C (рисунки C.1–C.4, таблица C.1) и ГОСТ Р МЭК 62305-1-2010. Расчёт риска 62305-2 и полный проект СМЗ в область инструмента не входят.'}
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
