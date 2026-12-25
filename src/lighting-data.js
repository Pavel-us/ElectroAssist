/* ElectroAssist — справочные данные для расчётов освещения.
 * Единый источник для калькуляторов и переносов между ними: типовые нормы
 * помещений (СП 52.13330.2016, СанПиН 1.2.3685-21, EN 12464-1:2021),
 * коэффициенты отражения, ориентировочные коэффициенты использования по
 * индексу помещения, типовые светильники и требования к IP.
 * Таблицы справочные: для проекта сверяйте действующую редакцию норм и
 * фотометрические данные конкретного светильника. */
(function(root, factory){
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.EALightingData = api;
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this), function(){
  'use strict';

  const ROOMS = Object.freeze([
    {id:'living', group:'Жилые и вспомогательные', label:'Жилая комната', E:150, Uo:0.4, UGR:null, Ra:80, Kp:null, plane:'Г-0,0 (пол)', hp:0, source:'СанПиН 1.2.3685-21; СП 52.13330.2016, табл. Л.1', note:'СанПиН задаёт 150 лк; СП 52 для жилых комнат допускает 200 лк.'},
    {id:'kitchen', group:'Жилые и вспомогательные', label:'Кухня жилого дома', E:150, Uo:0.4, UGR:null, Ra:80, Kp:null, plane:'Г-0,0 (пол)', hp:0, source:'СанПиН 1.2.3685-21; СП 52.13330.2016, табл. Л.1', note:'Для рабочей зоны кухни при необходимости увеличьте E по заданию.'},
    {id:'apartment_bath', group:'Жилые и вспомогательные', label:'Коридор, ванная, уборная жилого дома', E:100, Uo:0.4, UGR:25, Ra:80, Kp:null, plane:'Г-0,0 (пол)', hp:0, source:'СП 52.13330.2016, табл. Л.1', note:''},
    {id:'stairs', group:'Жилые и вспомогательные', label:'Лестницы и площадки жилых домов', E:20, Uo:null, UGR:null, Ra:80, Kp:null, plane:'Г-0,0 (ступени)', hp:0, source:'СП 52.13330.2016, табл. Л.1', note:'Норма для путей эвакуации и аварийного освещения проверяется отдельно.'},
    {id:'office', group:'Общественные и офисные', label:'Офис (работа с ПК)', E:300, Uo:0.6, UGR:19, Ra:80, Kp:5, plane:'Г-0,8 (рабочий стол)', hp:0.8, source:'СП 52.13330.2016; СанПиН 1.2.3685-21; EN 12464-1:2021', note:'СанПиН для экранов может требовать Ra ≥ 85; уточните по заданию.'},
    {id:'open_space', group:'Общественные и офисные', label:'Офис открытой планировки', E:400, Uo:0.6, UGR:19, Ra:80, Kp:10, plane:'Г-0,8 (рабочий стол)', hp:0.8, source:'СП 52.13330.2016; EN 12464-1:2021', note:''},
    {id:'design_hall', group:'Общественные и офисные', label:'Проектный, конструкторский зал', E:500, Uo:0.7, UGR:19, Ra:80, Kp:10, plane:'Г-0,8 (рабочий стол)', hp:0.8, source:'СП 52.13330.2016; EN 12464-1:2021', note:''},
    {id:'meeting', group:'Общественные и офисные', label:'Зал совещаний, переговорная', E:300, Uo:0.6, UGR:19, Ra:80, Kp:10, plane:'Г-0,8 (стол)', hp:0.8, source:'СП 52.13330.2016; EN 12464-1:2021', note:''},
    {id:'public_corridor', group:'Общественные и офисные', label:'Коридор, холл общественного здания', E:100, Uo:0.4, UGR:25, Ra:80, Kp:null, plane:'Г-0,0 (пол)', hp:0, source:'СП 52.13330.2016; EN 12464-1:2021', note:''},
    {id:'bathroom_public', group:'Общественные и офисные', label:'Санузел, душевая', E:100, Uo:0.4, UGR:25, Ra:80, Kp:null, plane:'Г-0,0 (пол)', hp:0, source:'СП 52.13330.2016', note:'Во влажном помещении выбирайте светильник с соответствующим IP.'},
    {id:'classroom', group:'Учебные', label:'Учебный класс, аудитория', E:500, Uo:0.6, UGR:19, Ra:90, Kp:10, plane:'Г-0,8 (парты)', hp:0.8, source:'СП 52.13330.2016, табл. Л.1; СанПиН 1.2.3685-21', note:'Дополнительно нормируется освещённость на доске (В).'},
    {id:'computer_class', group:'Учебные', label:'Кабинет информатики', E:500, Uo:0.6, UGR:14, Ra:90, Kp:10, plane:'Г-0,8 (столы)', hp:0.8, source:'СП 52.13330.2016, табл. Л.1; СанПиН 1.2.3685-21', note:'Экран монитора не должен быть ярче 200 кд/м²; ограничьте яркость потолка.'},
    {id:'laboratory', group:'Производственные и складские', label:'Лаборатория', E:500, Uo:0.6, UGR:19, Ra:80, Kp:10, plane:'Г-0,8 (столы)', hp:0.8, source:'СП 52.13330.2016; EN 12464-1:2021', note:''},
    {id:'workshop', group:'Производственные и складские', label:'Механосборочный цех', E:300, Uo:0.6, UGR:25, Ra:80, Kp:10, plane:'Г-0,8 (рабочая зона)', hp:0.8, source:'СП 52.13330.2016, табл. Л.1; EN 12464-1:2021', note:'Для точных работ и контроля качества норма может быть выше.'},
    {id:'kitchen_public', group:'Производственные и складские', label:'Горячий цех, кухня предприятия', E:300, Uo:0.6, UGR:22, Ra:80, Kp:10, plane:'Г-0,8 (рабочая зона)', hp:0.8, source:'СП 52.13330.2016; EN 12464-1:2021', note:'Повышенная влажность и загрязнения — учитывайте IP и MF.'},
    {id:'shop', group:'Производственные и складские', label:'Торговый зал', E:300, Uo:0.6, UGR:22, Ra:80, Kp:10, plane:'Г-0,8 (товары)', hp:0.8, source:'СП 52.13330.2016; EN 12464-1:2021', note:''},
    {id:'warehouse', group:'Производственные и складские', label:'Склад со стеллажным хранением', E:75, Uo:0.4, UGR:null, Ra:40, Kp:null, plane:'Г-0,0 (пол/ячейки)', hp:0, source:'СП 52.13330.2016, табл. Л.2', note:'Для экспедиции и зон хранения нормы различаются; уточните по заданию.'}
  ]);

  const ROOM_BY_ID = Object.freeze(ROOMS.reduce((acc, room) => { acc[room.id] = room; return acc; }, {}));
  const ROOM_OPTIONS = Object.freeze(ROOMS.map(room => [room.id, room.label + ' — ' + room.E + ' лк']));

  const REFLECTANCE_PRESETS = Object.freeze([
    {id:'80/50/30', label:'Потолок 80 % / стены 50 % / пол 30 %', ceiling:0.8, walls:0.5, floor:0.3, factor:1},
    {id:'70/50/20', label:'Потолок 70 % / стены 50 % / пол 20 %', ceiling:0.7, walls:0.5, floor:0.2, factor:0.94},
    {id:'50/30/10', label:'Потолок 50 % / стены 30 % / пол 10 %', ceiling:0.5, walls:0.3, floor:0.1, factor:0.84},
    {id:'30/10/10', label:'Потолок 30 % / стены 10 % / пол 10 %', ceiling:0.3, walls:0.1, floor:0.1, factor:0.72}
  ]);
  const REFLECTANCE_BY_ID = Object.freeze(REFLECTANCE_PRESETS.reduce((acc, p) => { acc[p.id] = p; return acc; }, {}));

  const ROOM_INDEXES = Object.freeze([0.6, 0.8, 1.0, 1.25, 1.5, 2.0, 2.5, 3.0, 4.0, 5.0]);
  const ETA_TABLES = Object.freeze({
    direct: {label:'Прямой свет (КСС К1/Г)', values:[0.36,0.44,0.50,0.56,0.61,0.67,0.71,0.74,0.78,0.81]},
    diffused: {label:'Рассеянный свет (матовый рассеиватель)', values:[0.28,0.35,0.41,0.47,0.52,0.58,0.62,0.65,0.70,0.73]},
    panel: {label:'Светодиодная панель (косинусная КСС)', values:[0.32,0.39,0.45,0.51,0.56,0.62,0.66,0.69,0.74,0.77]}
  });
  const ETA_OPTIONS = Object.freeze(Object.keys(ETA_TABLES).map(id => [id, ETA_TABLES[id].label]));

  const LUMINAIRES = Object.freeze([
    {id:'led_panel_36', label:'LED-панель 36 Вт, 3600 лм', F:3600, Pl:36},
    {id:'led_down_12', label:'LED-спот 12 Вт, 1080 лм', F:1080, Pl:12},
    {id:'led_linear_40', label:'LED-линейный светильник 40 Вт, 4800 лм', F:4800, Pl:40},
    {id:'led_highbay_150', label:'LED high-bay 150 Вт, 18 000 лм', F:18000, Pl:150},
    {id:'led_bulb_10', label:'LED-лампа 10 Вт, 900 лм', F:900, Pl:10},
    {id:'lum_36', label:'Люминесцентный светильник 36 Вт, 3000 лм', F:3000, Pl:36},
    {id:'drl_250', label:'Светильник ДРЛ 250 Вт, 13 000 лм', F:13000, Pl:250},
    {id:'inc_100', label:'Лампа накаливания 100 Вт, 1200 лм', F:1200, Pl:100}
  ]);
  const LUMINAIRE_BY_ID = Object.freeze(LUMINAIRES.reduce((acc, l) => { acc[l.id] = l; return acc; }, {}));
  const LAMP_OPTIONS = Object.freeze([['custom', 'Свои световой поток и мощность']].concat(LUMINAIRES.map(l => [l.id, l.label])));

  const IP_ENVIRONMENTS = Object.freeze([
    {id:'dry', label:'Сухое помещение', ip:'20', note:'Обычное сухое помещение: IP20.'},
    {id:'damp', label:'Влажное помещение (кухня, санузел)', ip:'24', note:'Возможны капли и брызги: не ниже IP24.'},
    {id:'wet', label:'Мокрое помещение (душевая, мойка)', ip:'65', note:'Струи воды: не ниже IP65.'},
    {id:'dusty', label:'Пыльное производственное помещение', ip:'54', note:'Пыль и брызги: не ниже IP54.'},
    {id:'outdoor', label:'Наружная установка', ip:'65', note:'Осадки и конденсат: не ниже IP65.'}
  ]);
  const IP_ENV_BY_ID = Object.freeze(IP_ENVIRONMENTS.reduce((acc, e) => { acc[e.id] = e; return acc; }, {}));

  function room(id){ return ROOM_BY_ID[String(id || '')] || null; }

  function interpolate(values, x){
    if (!Number.isFinite(x) || x <= ROOM_INDEXES[0]) return values[0];
    const last = ROOM_INDEXES.length - 1;
    if (x >= ROOM_INDEXES[last]) return values[last];
    for (let i = 1; i <= last; i++) {
      if (x <= ROOM_INDEXES[i]) {
        const t = (x - ROOM_INDEXES[i - 1]) / (ROOM_INDEXES[i] - ROOM_INDEXES[i - 1]);
        return values[i - 1] + t * (values[i] - values[i - 1]);
      }
    }
    return values[last];
  }

  /* Ориентировочный коэффициент использования по индексу помещения i,
   * классу КСС и пресету отражения. Не заменяет фотометрическую таблицу
   * конкретного светильника. */
  function utilization(lumType, reflId, roomIndex){
    const table = ETA_TABLES[String(lumType || '')];
    const refl = REFLECTANCE_BY_ID[String(reflId || '')];
    const i = Number(roomIndex);
    if (!table || !refl || !Number.isFinite(i) || i <= 0) return null;
    const value = interpolate(table.values, i) * refl.factor;
    return Math.min(0.95, Math.max(0.05, Math.round(value * 1000) / 1000));
  }

  function formFactor(area, h, perimeter){
    const S = Number(area), H = Number(h), P = Number(perimeter);
    if (!(S > 0) || !(H > 0) || !(P > 0)) return null;
    return S / (H * P);
  }

  function parseIp(value){
    const s = String(value === undefined || value === null ? '' : value).trim().toUpperCase().replace(/^IP/, '');
    const m = /^([0-6])([0-9])$/.exec(s);
    if (!m) return null;
    return {code:Number(m[1] + m[2]), dust:Number(m[1]), water:Number(m[2]), text:'IP' + m[1] + m[2]};
  }

  return {
    ROOMS, ROOM_OPTIONS, room,
    REFLECTANCE_PRESETS, REFLECTANCE_BY_ID,
    ETA_TABLES, ETA_OPTIONS, ROOM_INDEXES, utilization, formFactor,
    LUMINAIRES, LUMINAIRE_BY_ID, LAMP_OPTIONS,
    IP_ENVIRONMENTS, IP_ENV_BY_ID, parseIp
  };
});
