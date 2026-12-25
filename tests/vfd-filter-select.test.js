'use strict';
/* ТЗ «Модуль расчёта и проверки сетевых и моторных фильтров ЧРП»:
 * эталонные сценарии (нормальный подбор, перегрузка по току, длинный кабель >150 м,
 * низкая f_ШИМ для синус-фильтра, неэкранированный кабель при C2), граничные и
 * некорректные значения (0, <0, NaN) и работа нормативных профилей IEC / ПУЭ-ГОСТ.
 */
const assert=require('node:assert/strict');
const store=new Map();
global.localStorage={getItem:k=>store.has(k)?store.get(k):null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)};
global.window=global;
require('../src/iec-ampacity-db.js');
const {T}=require('../src/core2.js');
require('../src/normative.js');
require('../src/normative-tool-profiles.js');

const tool=T.find(t=>t.id==='vfd_filter_select');
assert.ok(tool,'vfd_filter_select calculator exists');
const row=(rows,label)=>rows.find(r=>r[0]===label);
const TP=global.EANormativeToolProfiles;

const base={kind:'emc',cat:'C2',I:16,Idev:16,L:20,limit:50,carrier:4,shield:true};

/* 1. Нормальный подбор: ток с запасом, короткий кабель, допустимая ШИМ. */
const ok=tool.fn({...base});
assert.equal(row(ok,'Тип устройства')[1],'Сетевой ЭМС-фильтр','type label resolves');
assert.equal(row(ok,'Коэффициент запаса по току k_I')[1],1,'k_I = 1 for equal currents');
assert.equal(row(ok,'Относительный запас ΔI')[1],0,'ΔI = 0 % for equal currents');
assert.equal(row(ok,'Проверка по току')[1],'ОК: Ток фильтра соответствует ЧРП');
assert.equal(row(ok,'Рекомендация по моторному фильтру')[1],'Моторный фильтр по длине кабеля не требуется');
assert.equal(row(ok,'Итог')[1],'Соответствует','normal selection matches');

/* 1a. Небольшой запас при sine и ШИМ > 8 кГц даёт предупреждение. */
const lowMargin=tool.fn({...base,kind:'sine',I:100,Idev:105,carrier:10});
assert.match(row(lowMargin,'Проверка по току')[1],/Минимальный запас по току/);

/* 2. Перегрузка по току: I_ф < I_ЧРП. */
const overload=tool.fn({...base,Idev:12});
assert.equal(row(overload,'Проверка по току')[1],'КРИТИЧНО: Перегрузка фильтра по току');
assert.equal(row(overload,'Итог')[1],'Не подходит','overload is critical');
assert.equal(row(overload,'Итог')[3],'bad');

/* 3. Длинный кабель > 150 м: рекомендуется синус-фильтр, dU/dt выбран — предупреждение. */
const longCable=tool.fn({...base,kind:'dudt',I:32,Idev:40,L:200,limit:50});
assert.equal(row(longCable,'Рекомендация по моторному фильтру')[1],'Рекомендуется синус-фильтр');
assert.ok(longCable.some(r=>r[0]==='Сверка с выбранным типом'&&String(r[1]).includes('превышает типичный предел')),'dU/dt over 150 m warns about sine filter');

/* 3a. Приведённая длина неэкранированного кабеля = 0,65·L. */
const unshieldedLeq=tool.fn({...base,shield:false,L:100});
assert.equal(row(unshieldedLeq,'Приведённая длина кабеля L_экв')[1],65,'L_экв = 0,65·L for unshielded cable');

/* 4. Низкая f_ШИМ для синус-фильтра — ошибка/риск перегрева. */
const lowPwmSine=tool.fn({...base,kind:'sine',I:32,Idev:40,carrier:2});
assert.match(row(lowPwmSine,'Проверка по частоте ШИМ')[1],/ОШИБКА \/ РИСК ПЕРЕГРЕВА/);
assert.equal(row(lowPwmSine,'Итог')[1],'Не подходит','low PWM for sine is critical');

/* 4a. Sine при ШИМ > 12 кГц — предупреждение. */
const highPwmSine=tool.fn({...base,kind:'sine',I:32,Idev:40,carrier:14});
assert.match(row(highPwmSine,'Проверка по частоте ШИМ')[1],/ВНИМАНИЕ/);

/* 5. Неэкранированный кабель при категории C2 — замечание по ЭМС. */
const unshieldedC2=tool.fn({...base,shield:false});
assert.match(row(unshieldedC2,'Проверка категории ЭМС')[1],/Без экранированного моторного кабеля/);

/* 5a. Превышение длины при C1/C2 снижает класс ЭМС. */
const longCatC2=tool.fn({...base,L:60,limit:30});
assert.match(row(longCatC2,'Проверка категории ЭМС')[1],/снижает класс ЭМС/);

/* 5b. Для C4 замечание о неэкранированном кабеле не формируется (только длина). */
const unshieldedC4=tool.fn({...base,cat:'C4',shield:false});
assert.ok(!String(row(unshieldedC4,'Проверка категории ЭМС')[1]).includes('Без экранированного'),'C4 does not add the unshielded-cable EMC warning');

/* 6. Входной фильтр (emc/line_choke) при длинном кабеле требует моторный фильтр. */
const lineChokeLong=tool.fn({...base,kind:'line_choke',L:80,limit:30});
assert.ok(lineChokeLong.some(r=>r[0]==='Сверка с выбранным типом'&&String(r[1]).includes('Входной фильтр не защищает изоляцию')),'input filter warns about missing motor filter');

/* 7. Ориентировочные показатели по типу. */
assert.equal(row(lineChokeLong,'Ориентировочное падение напряжения ΔU')[1],'2…4 %');
assert.equal(row(lineChokeLong,'Снижение гармоник тока (THDi)')[1],'с 75–85 % (без дросселя) до 35–45 % (при uk = 4 %)');
assert.equal(row(tool.fn({...base,kind:'sine'}),'Ориентировочное падение напряжения ΔU')[1],'3…5 %');

/* 8. Граничные и некорректные значения: 0, <0, NaN. */
for(const bad of [
 {...base,I:0}, {...base,Idev:0}, {...base,L:0}, {...base,carrier:0},
 {...base,I:-1}, {...base,Idev:-5}, {...base,L:-10}, {...base,carrier:40},
 {...base,carrier:NaN}, {...base,I:NaN}, {...base,Idev:Infinity}
]){
 const r=tool.fn(bad);
 assert.equal(r.length,1,`invalid input returns a single error row: ${JSON.stringify(bad)}`);
 assert.equal(r[0][3],'bad');
 assert.equal(r[0][0],'Ошибка ввода');
}
/* L_макс = 0 допускается (фильтр обязателен всегда) и не является ошибкой. */
const limitZero=tool.fn({...base,limit:0});
assert.equal(row(limitZero,'Рекомендация по моторному фильтру')[1],'Рекомендуется моторный дроссель dU/dt','L_макс = 0 forces a motor filter');
assert.ok(limitZero.length>1,'L_макс = 0 is accepted');

/* 9. Нормативный профиль: «Норматив для расчёта» зависит от профиля. */
assert.equal(row(tool.fn({...base,normProfile:'iec'}),'Норматив для расчёта')[1],'IEC 61800-3');
assert.match(row(tool.fn({...base,normProfile:'pue'}),'Норматив для расчёта')[1],/ГОСТ IEC 61800-3-2016/);
assert.equal(TP.statusFor(tool,{normProfile:'iec'}).available,true,'IEC profile is supported');
assert.equal(TP.statusFor(tool,{normProfile:'pue'}).available,true,'PUE/GOST profile is supported');

/* 10. Внутренние эталонные тесты инструмента проходят (npm-тест runTests). */
const {runTests}=require('../src/core2.js');
for(const [name,actual,expected,pass] of runTests().filter(r=>r[0]===tool.n))assert.ok(pass,`built-in test for ${tool.n}: "${expected}" failed (got "${actual}")`);

console.log('VFD filter select: ток, длина кабеля, ШИМ, ЭМС категории, профили и граничные значения — PASS');
