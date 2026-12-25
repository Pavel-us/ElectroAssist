const fs=require('node:fs');const path=require('node:path');
const {T,runTests,SEC}=require('../src/core2.js');
// Диагностические сценарии подключаются так же, как в браузере: они дописывают
// 5 инструментов в тот же реестр T и раздел SEC.faults.
globalThis.window=globalThis;globalThis.T=T;globalThis.SEC=SEC;
require('../src/diagnostics.js');
const diag=T.filter(t=>t.s==='faults');
const calc=T.length-diag.length;
const tests=runTests();const counts={};for(const t of T)counts[t.s]=(counts[t.s]||0)+1;
const specializedRenderers=new Set(['vibration']);
const missing=T.filter(t=>t.s!=='faults'&&(!t.id||!t.n||!t.th||(!t.f?.length&&!specializedRenderers.has(t.id))||!t.t?.length||typeof t.fn!=='function'));
const duplicateIds=T.map(t=>t.id).filter((id,i,a)=>a.indexOf(id)!==i);
const failed=tests.filter(x=>!x[3]);
const out=['# Аудит ElectroAssist','',`Дата: ${new Date().toISOString()}`,'',`- Расчётных инструментов: ${calc}` ,`- Диагностических сценариев: ${diag.length}` ,`- Всего инструментов: ${T.length}` ,`- Контрольные примеры: ${tests.length}` ,`- Неуспешные примеры: ${failed.length}`,`- Инструменты с неполными метаданными: ${missing.length}`,`- Инструменты со специализированным интерфейсом вместо обычной формы: ${[...specializedRenderers].filter(id=>T.some(t=>t.id===id)).join(', ')||'нет'}`,`- Дубликаты ID: ${duplicateIds.length}`,'','## Покрытие по категориям','','| Код | Категория | Инструментов |','|---|---|---:|',...Object.entries(SEC).map(([id,v])=>`| ${id} | ${v[0]} | ${counts[id]||0} |`),'','## Ошибки',...(failed.length?failed.map(x=>`- Тест ${x[0]}: получено ${x[1]}, ожидалось ${x[2]}`):['- Эталонные примеры ядра: нет ошибок']),...(missing.length?missing.map(t=>`- Неполные метаданные: ${t.id}`):['- Обязательные поля инструментов: заполнены']),...(duplicateIds.length?duplicateIds.map(x=>`- Дублирующийся ID: ${x}`):['- ID инструментов: уникальны']),'','Примечание: этот аудит проверяет структуру реестра и эталонные примеры. Он не является доказательством полной нормативной корректности всех инженерных моделей.',''].join('\n');
const target=path.join(__dirname,'../docs/PROJECT_AUDIT.md');fs.writeFileSync(target,out);console.log(out);if(failed.length||missing.length||duplicateIds.length)process.exitCode=1;
