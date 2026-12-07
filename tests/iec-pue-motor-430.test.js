'use strict';
const assert=require('node:assert/strict');
const store=new Map();
global.localStorage={getItem:k=>store.has(k)?store.get(k):null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)};
global.window=global;

const {T}=require('../src/core2.js');
const t=T.find(x=>x.id==='motor_nec_430');
assert.ok(t,'motor calculation exists');
const row=(rows,part)=>rows.find(r=>String(r[0]).includes(part));
const value=(rows,part)=>{const r=row(rows,part);assert.ok(r,`row "${part}" is present`);return r[1]};
const text=rows=>rows.map(r=>String(r[0])+' '+String(r[1])).join(' | ');

// --- IEC 60947-4-1, Annex G, Table G.1: guide full-load currents -------------
const iec=(o={})=>t.fn({phase:'3',hp:'10',V:'460',normProfile:'iec',...o});
assert.equal(value(iec(),'Ток полной нагрузки по таблице'),14);
assert.equal(value(iec({V:'230'}),'Ток полной нагрузки по таблице'),28);
assert.equal(value(iec({hp:'100'}),'Ток полной нагрузки по таблице'),124);
assert.equal(value(iec({hp:'1/2',V:'115'}),'Ток полной нагрузки по таблице'),4.4);
assert.equal(value(iec({hp:'50',V:'115'}),'Ток полной нагрузки по таблице'),260);
assert.equal(value(iec({hp:'250',V:'230'}),'Ток полной нагрузки по таблице'),604);
assert.equal(value(iec({hp:'500',V:'575'}),'Ток полной нагрузки по таблице'),472);

// The hp rows have an empty 230 V column, so the adjacent 220–240 V band is used
// and reported explicitly; the same applies to 115, 460 and 575 V.
assert.equal(value(iec({V:'230'}),'Столбец таблицы для напряжения 230 В'),'220–240 В');
assert.equal(value(iec({V:'460'}),'Столбец таблицы для напряжения 460 В'),'440–480 В');
assert.equal(value(iec({V:'575'}),'Столбец таблицы для напряжения 575 В'),'550–600 В');
assert.equal(value(iec({V:'115'}),'Столбец таблицы для напряжения 115 В'),'110–120 В');
assert.ok(!row(iec({V:'200'}),'Столбец таблицы для напряжения 200 В'),'200 V uses the table column directly');

// The table has no 2300 V column, no single-phase rows and no 1/6 hp row.
assert.ok(iec({V:'2300'}).some(r=>r[3]==='bad'),'IEC refuses 2300 V');
assert.ok(iec({phase:'1'}).some(r=>r[3]==='bad'),'IEC refuses single-phase motors');
assert.ok(iec({phase:'3s'}).some(r=>r[3]==='bad'),'IEC refuses synchronous motors');
assert.ok(iec({hp:'1/6'}).some(r=>r[3]==='bad'),'IEC refuses a horsepower row absent from the table');
assert.ok(iec({hp:'300',V:'208'}).some(r=>r[3]==='bad'),'IEC refuses an empty table cell');

// IEC 60364-5-52 523.1: conductor ampacity is not less than the design current
// (no imported 125 % multiplier).
const iecConductor=iec({Ifl:20});
assert.equal(value(iecConductor,'Длительно допустимый ток проводника'),20);
assert.ok(!iecConductor.some(r=>/125 %/.test(String(r[0]))),'IEC does not add a 125 % conductor multiplier');

// IEC 60947-4-1 5.7.4 does not define a percentage overload setting; the relay
// is designated by current setting and trip class (Table 2).
const iecOverload=iec({Ifl:20,tripClass:'20'});
assert.equal(value(iecOverload,'Уставка реле перегрузки'),20);
assert.match(String(row(iecOverload,'Класс отключения реле перегрузки')[0]),/20/);
assert.match(String(row(iecOverload,'Класс отключения реле перегрузки')[1]),/6 < Tp ≤ 20/);
assert.match(String(row(iecOverload,'Класс отключения реле перегрузки')[1]),/10 < Tp ≤ 20/);
assert.ok(!iecOverload.some(r=>/125 %|115 %|140 %|130 %/.test(text([r]))),'IEC does not borrow foreign overload percentages');

// IEC 60947-4-1 5.8: SCPD rating is selected from the manufacturer's
// coordination table; the standard defines type 1/2 but no numeric percentage.
const iecScpd=iec({coord:'2'});
assert.match(String(row(iecScpd,'Защита от короткого замыкания')[1]),/таблице координации изготовителя/);
assert.match(String(row(iecScpd,'Тип координации')[1]),/Тип 2/);
assert.ok(!iecScpd.some(r=>/300 %|450 %|175 %|250 %/.test(text([r]))),'IEC does not invent an SCPD percentage');

// No foreign standard data leaks into the IEC result.
assert.ok(!/ПУЭ/.test(text(iec())),'IEC result contains no ПУЭ data');

// --- ПУЭ: 3.1.9, 3.1.12, 5.3.56, 5.3.57 ------------------------------------
const pue=(o={})=>t.fn({phase:'3',Ifl:100,normProfile:'pue',...o});
const pueNormal=pue({pueZone:'normal',pueTrip:'fuse',pueStart:'light',LRC:600});
assert.equal(value(pueNormal,'Длительно допустимый ток проводника'),100);
assert.equal(value(pueNormal,'Наибольший номинал аппарата защиты'),300);
assert.equal(value(pueNormal,'Минимальный номинал плавкой вставки'),240);
assert.equal(value(pueNormal,'Уставка теплового реле перегрузки'),100);

const pueHazard=pue({pueZone:'hazardous'});
assert.equal(value(pueHazard,'Длительно допустимый ток проводника'),125);
assert.equal(value(pueHazard,'Наибольший номинал аппарата защиты'),375);

// ПУЭ 5.3.56: light start ≤ 2.5; heavy start 2.0–1.6; responsible mechanism 1.6.
const heavy=pue({LRC:600,pueStart:'heavy'});
assert.equal(value(heavy,'Номинал плавкой вставки по пусковому току'),300);
assert.equal(row(heavy,'Номинал плавкой вставки по пусковому току')[2],'… 375');
const responsible=pue({LRC:600,pueStart:'responsible'});
assert.equal(value(responsible,'Номинал плавкой вставки по пусковому току'),375);

// ПУЭ 3.1.9 device/conductor ratios.
assert.equal(value(pue({pueTrip:'inst'}),'Наибольший номинал аппарата защиты'),450);
assert.equal(value(pue({pueTrip:'nonadj'}),'Наибольший номинал аппарата защиты'),100);
assert.equal(value(pue({pueTrip:'adj'}),'Наибольший номинал аппарата защиты'),125);

// A supplied device rating is checked against the 3.1.9 limit.
assert.equal(row(pue({pueTrip:'nonadj',pueProtI:120}),'Проверка по 3.1.9')[3],'bad');
assert.equal(row(pue({pueTrip:'nonadj',pueProtI:100}),'Проверка по 3.1.9')[3],'ok');

// Starting limit and 3.1.9 limit are checked for compatibility.
assert.equal(row(pue({LRC:700,pueStart:'heavy'}),'Совместимость пускового предела')[3],'bad');
assert.equal(row(pue({LRC:600,pueStart:'heavy'}),'Совместимость пускового предела')[3],'ok');

// ПУЭ has no motor full-load-current table: nameplate current is mandatory.
assert.ok(pue({Ifl:0}).some(r=>r[3]==='bad'&&/паспортный/.test(String(r[1]))));
assert.ok(pue({phase:'3s'}).some(r=>r[3]==='bad'),'ПУЭ 3.1.12 is not extended to non-squirrel-cage motors');

// ПУЭ 5.3.57: time-delay thermal relay, no percentage setting.
assert.match(String(row(pueNormal,'Пояснение к перегрузке')[1]),/не задаёт процент/);
assert.ok(!pueNormal.some(r=>/125 %|115 %|140 %|130 %/.test(text([r]))),'ПУЭ does not borrow foreign overload percentages');

// No foreign standard data leaks into the ПУЭ result.
assert.ok(!/IEC/.test(text(pueNormal)),'ПУЭ result contains no IEC data');

// --- Raw default without the profile module is IEC ---------------------------
const raw=t.fn({phase:'3',hp:'10',V:'460'});
assert.equal(value(raw,'Ток полной нагрузки по таблице'),14);
assert.match(String(row(raw,'Основание')[1]),/IEC 60947-4-1/);
assert.ok(!row(raw,'Проводники ответвления'),'raw default uses the IEC branch');

// --- Profile registry --------------------------------------------------------
require('../src/normative.js');
require('../src/normative-tool-profiles.js');
const N=global.EANormative;
const TP=global.EANormativeToolProfiles;
assert.equal(TP.configFor(t).supported.includes('iec'),true);
assert.equal(TP.configFor(t).supported.includes('pue'),true);
N.save({profile:'iec'});
const iecRaw=t.fn({phase:'3',hp:'1',V:'115'});
assert.equal(value(iecRaw,'Ток полной нагрузки по таблице'),8.4,'global IEC selects IEC data');
assert.match(String(row(iecRaw,'Основание')[1]),/IEC 60947-4-1/);
N.save({profile:'pue'});
assert.equal(value(t.fn({phase:'3',Ifl:80}),'Длительно допустимый ток проводника'),80,'global ПУЭ selects ПУЭ data');
assert.match(N.applicableStandardsFor({id:'motor_nec_430'},'iec')[0].standard,/IEC 60947-4-1/);
assert.match(N.applicableStandardsFor({id:'motor_nec_430'},'pue')[0].standard,/ПУЭ/);

console.log('IEC/ПУЭ motor branch: Table G.1, Table 2, 5.7.4/5.8 and ПУЭ 3.1.9/3.1.12/5.3.56/5.3.57 — PASS');
