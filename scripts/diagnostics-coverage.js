#!/usr/bin/env node
'use strict';
const fs=require('fs'),path=require('path'),vm=require('vm');
const root=path.resolve(__dirname,'..');
const pkg=require(path.join(root,'package.json'));
const sandbox={window:{},console};vm.createContext(sandbox);
for(const f of ['src/core.js','src/lighting-data.js','src/core2.js','src/diagnostics.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),sandbox,{filename:f});
const api=sandbox.window.EADiagnostics;
const areas=[
 {tool:'fault_vfd',key:'drv',name:'Частотные приводы'},
 {tool:'fault_plc',key:'plc',name:'ПЛК и удалённый ввод/вывод'},
 {tool:'fault_kip',key:'kip',name:'КИПиА и измерительные цепи'},
 {tool:'fault_network',key:'net',name:'Промышленные сети'}
];
const rows=[];
for(const a of areas)for(const [maker] of api.options(a.tool,'maker','').slice(1))for(const [model] of api.options(a.tool,'model',maker).slice(1)){
 const cat=api.modelCatalog(maker,model,a.key),codes=cat.records.map(x=>String(x.code).toUpperCase());
 const duplicateCodes=codes.filter((x,i)=>codes.indexOf(x)!==i);
 const missingFields=cat.records.filter(d=>!d.code||!d.title||!d.cause||!Array.isArray(d.checks)||!d.checks.length||!d.measure||!d.safety||!d.source||!d.severityLabel);
 rows.push({area:a.name,maker,model,count:new Set(codes).size,rawCount:codes.length,duplicates:[...new Set(duplicateCodes)],missingFields:missingFields.length,status:cat.status,requiredDocument:cat.requiredDocument});
}
const records=api.records.filter(x=>x.verified);
const uniqueRecords=new Set(records.map(x=>[x.area,x.maker,(x.models||[]).join(','),String(x.code).toUpperCase()].join('|')));
const summaries=areas.map(a=>{const rr=rows.filter(x=>x.area===a.name);return {name:a.name,models:rr.length,withRecords:rr.filter(x=>x.count>0).length,withoutRecords:rr.filter(x=>x.count===0).length,modelCodeRows:rr.reduce((n,x)=>n+x.count,0)}});
const out=['# ElectroAssist '+pkg.version+' — матрица диагностического покрытия r91','','Сгенерировано из селекторов приложения и `src/diagnostics.js`. «Полная база» означает подтверждённую сверку полного списка кодов/состояний с применимым заводским руководством, а не просто наличие нескольких записей.','','## Итог','','| Раздел | Моделей в селекторе | Есть записи | Нет модельных записей | Сумма записей по моделям |','|---|---:|---:|---:|---:|'];
for(const x of summaries)out.push(`| ${x.name} | ${x.models} | ${x.withRecords} | ${x.withoutRecords} | ${x.modelCodeRows} |`);
out.push(`| **Всего** | **${rows.length}** | **${rows.filter(x=>x.count>0).length}** | **${rows.filter(x=>x.count===0).length}** | **${rows.reduce((n,x)=>n+x.count,0)}** |`);
out.push('',`Уникальных подтверждённых записей по области/производителю/списку моделей/коду: **${uniqueRecords.size}**; записей API с признаком verified: **${records.length}**.`, '', '## Статус приёмки по полноте', '');
out.push('- Моделей с доказанно полной базой ошибок: **0**. Для всех серий пока нет завершённой сверки аппаратных исполнений, версий ПО и полного перечня сообщений с первичным руководством.');
out.push(`- Моделей со статусом **НЕИЗВЕСТНО** по полноте: **${rows.length}**.`);
out.push(`- Моделей без единой подтверждённой модельной записи: **${rows.filter(x=>x.count===0).length}**.`);
out.push(`- Модельных карточек с незаполненными обязательными полями в исходной базе: **${rows.reduce((n,x)=>n+x.missingFields,0)}**.`);
out.push(`- Дубликаты кодов внутри модели: **${rows.reduce((n,x)=>n+x.duplicates.length,0)}** обнаружений.`);
out.push('', '## Полный список моделей и недостающих источников', '');
for(const a of areas){out.push(`### ${a.name}`,'','| Производитель | Модель / серия | Уникальных записей | Статус | Требуемый документ для полной сверки |','|---|---|---|---|---|');for(const x of rows.filter(r=>r.area===a.name))out.push(`| ${x.maker} | ${x.model} | ${x.count} | НЕИЗВЕСТНО: ${x.count?'полнота перечня не подтверждена':'нет модельных записей'} | ${x.requiredDocument.replace(/\|/g,'/')} |`);out.push('');}
out.push('## Критерии завершения','','Модель нельзя переводить в статус «полная база», пока в карточке для каждого применимого кода/состояния заполнены код/индикация, название, причина, проверки, измерения/данные для считывания, безопасность, первичный источник и применимость (модель/исполнение/версия ПО), а контрольный список документа полностью сверен. Общие карты неисправностей не считаются заводскими кодами.');
fs.mkdirSync(path.join(root,'.local-reports'),{recursive:true});fs.writeFileSync(path.join(root,'.local-reports/diagnostics-coverage.md'),out.join('\n')+'\n');
console.log(JSON.stringify({summaries,totalModels:rows.length,withRecords:rows.filter(x=>x.count>0).length,withoutRecords:rows.filter(x=>x.count===0).length,fullyVerified:0,apiVerifiedRecords:records.length,uniqueModelRecordKeys:uniqueRecords.size,emptyRequiredFields:rows.reduce((n,x)=>n+x.missingFields,0),duplicateCodeFindings:rows.reduce((n,x)=>n+x.duplicates.length,0)},null,2));
