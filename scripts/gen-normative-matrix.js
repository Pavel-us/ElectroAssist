'use strict';
const fs=require('fs');
const path=require('path');
const store=new Map();
global.localStorage={getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,String(v))};
global.window=global;
require('../src/normative.js');
const N=global.EANormative;
const core=require('../src/core.js');
const core2=require('../src/core2.js');
const tools=core2.T||core.T;
const counts={linked:0,'norm-free':0,gap:0,unclassified:0};
for(const t of tools)counts[N.normativeClass(t)]++;
const lines=['# Матрица применимости нормативных данных ElectroAssist','',`Сформировано автоматически для ${tools.length} инструментов. Это карта тематических зависимостей, а не инвентаризация всех числовых таблиц и не заявление о нормативной сертификации.`,`
Фактический перечень встроенных таблиц, статусы сверки, покрытие и границы области приведены в [NORMATIVE_STATUS.md](NORMATIVE_STATUS.md). Эта матрица помогает определить, какие нормативные темы связаны с инструментом; она не подтверждает, что каждое требование темы полностью реализовано.`,'','## Сводка','',`- Связано с нормативом: **${counts.linked}**` ,`- Явно без норматива: **${counts['norm-free']}**`,`- Известная зависимость без проверенного источника: **${counts.gap}**`,`- Не классифицировано: **${counts.unclassified}**`,'','| ID | Расчёт | Класс | Нормативные зависимости | Статус данных |','|---|---|---|---|---|'];
for(const t of tools){
 const cls=N.normativeClass(t);
 const req=N.requirementsFor(t);
 let topics=req.map(x=>x.label).join('; ');
 let clsLabel='',status='';
 if(cls==='linked'){clsLabel='Связан с нормативом';status='Проверить профиль, редакцию и условия; фактическое покрытие см. NORMATIVE_STATUS.md'}
 else if(cls==='norm-free'){const f=N.normFree(t);clsLabel='Без норматива';status=`Норматив не требуется: ${f?f.label:'чистая формула или преобразование'}`}
 else if(cls==='gap'){const g=N.normativeGaps[t.id];clsLabel='Источник не встроен';topics=N.topics[g.topic]?N.topics[g.topic].label:g.topic;status=`Известная зависимость: ${g.standard}. ${g.reason}`}
 else {clsLabel='Не классифицирован';status='Требуется ручная классификация'}
 lines.push(`| \`${t.id}\` | ${String(t.n||'').replace(/\|/g,'\\|')} | ${clsLabel} | ${(topics||'—').replace(/\|/g,'\\|')} | ${status.replace(/\|/g,'\\|')} |`);
}
lines.push('','## Правила интерпретации','','- Физические формулы и преобразования единиц не становятся нормативными только из-за выбора IEC/ПУЭ.','- Встроенные упрощённые значения, если они есть в калькуляторах, должны быть помечены как ориентировочные.','- Для нормативного вывода нужны применимая редакция, условия установки/эксплуатации, законно доступная таблица или данные производителя и проверочные примеры.','- Ручные критерии влияют только на те расчёты, которые явно подключены к соответствующему ключу; остальные расчёты показывают зависимость и предупреждение, но не получают выдуманных значений.','- Данные IEC и ПУЭ не смешиваются автоматически.','- Строка «Источник не встроен» означает, что зависимость от норматива известна, но проверенный документ/таблица ещё не подключены; значение из другого стандарта не подставляется.');
const out=path.join(__dirname,'..','docs','NORMATIVE_APPLICABILITY_MATRIX.md');
const content=lines.join('\n')+'\n';
if(process.argv.includes('--check')){
 const current=fs.existsSync(out)?fs.readFileSync(out,'utf8'):'';
 if(current!==content){
  console.error(`Матрица нормативных зависимостей устарела: выполните npm run norm-matrix (${out})`);
  process.exit(1);
 }
 console.log(`Матрица нормативных зависимостей: ${tools.length} инструментов; связанных ${counts.linked}, без норматива ${counts['norm-free']}, пробелов ${counts.gap} — PASS`);
}else{
 fs.writeFileSync(out,content,'utf8');
 console.log(`Матрица нормативных зависимостей: ${tools.length} инструментов; связанных ${counts.linked}, без норматива ${counts['norm-free']}, пробелов ${counts.gap}, неклассифицированных ${counts.unclassified}; ${out}`);
}
