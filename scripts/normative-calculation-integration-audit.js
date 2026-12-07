'use strict';
// Audits whether a tool marked as norm-relevant actually calls the normative calculation API.
// This is a source-level screening aid, not proof of compliance.
const fs=require('node:fs');
const path=require('node:path');
const {T}=require('../src/core2.js');
const src=fs.readFileSync(path.join(__dirname,'../src/normative.js'),'utf8');
const start=src.indexOf('const TOPICS={');
if(start<0)throw new Error('TOPICS registry not found');
const open=src.indexOf('{',start);let depth=0,quote='',esc=false,end=-1;
for(let i=open;i<src.length;i++){
 const c=src[i];
 if(quote){if(esc)esc=false;else if(c==='\\')esc=true;else if(c===quote)quote='';continue;}
 if(c==='\''||c==='"'||c==='`'){quote=c;continue;}
 if(c==='{')depth++;else if(c==='}'&&--depth===0){end=i+1;break;}
}
if(end<0)throw new Error('Could not parse TOPICS object');
const TOPICS=Function(`return (${src.slice(open,end)})`)();
const ids=new Map();
for(const [topic,item] of Object.entries(TOPICS))for(const id of item.ids||[]){if(!ids.has(id))ids.set(id,[]);ids.get(id).push(item.label||topic)}
const tools=new Map(T.map(t=>[t.id,t]));
const rawSources=[fs.readFileSync(path.join(__dirname,'../src/core.js'),'utf8'),fs.readFileSync(path.join(__dirname,'../src/core2.js'),'utf8')];
const rawToolSource=new Map();
for(const raw of rawSources){const re=/\{id:'([^']+)'/g;let m,all=[];while((m=re.exec(raw)))all.push({id:m[1],start:m.index});for(let i=0;i<all.length;i++){const end=i+1<all.length?all[i+1].start:raw.length;rawToolSource.set(all[i].id,(rawToolSource.get(all[i].id)||'')+'\n'+raw.slice(all[i].start,end));}}
const apiPattern=/EANormative|ampacityTable\s*\(|CorrectionFactors\s*\(|CorrectionFactors\s*\(|maxVoltageDrop\s*\(|tripMultiplier\s*\(|criterion\s*\(|criteria\s*\(|normative/i;
const linked=[],registryOnly=[],missing=[];
for(const [id,topics] of ids){const t=tools.get(id);if(!t){missing.push({id,topics});continue;}const fn=rawToolSource.get(id)||'';const record={id,title:t.n,topics:[...new Set(topics)]};if(apiPattern.test(fn))linked.push(record);else registryOnly.push(record)}
const lines=['# ElectroAssist — аудит связи нормативов с расчётным ядром r64','',`Инструментов в реестре: ${tools.size}.`,`Инструментов, отмеченных как нормативно-зависимые: ${ids.size}.`,`В коде расчёта обнаружены вызовы/ссылки на нормативный API: ${linked.length}.`,`Нормативная зависимость зарегистрирована, но прямой вызов API в функции не обнаружен: ${registryOnly.length}.`,`ID из реестра без найденного инструмента: ${missing.length}.`,'','> Это статический аудит исходного кода: наличие ссылки на API не доказывает правильность расчёта, а отсутствие ссылки не доказывает, что нормативные критерии неприменимы. Каждый модуль требует проверки формул, источников и тестов.','', '## Найдены связи с нормативным API','', '| ID | Инструмент | Темы |','|---|---|---|',...linked.sort((a,b)=>a.id.localeCompare(b.id)).map(x=>`| ${x.id} | ${x.title} | ${x.topics.join('; ')} |`),'','## Зарегистрирована нормативная зависимость, но API не обнаружен','', '| ID | Инструмент | Темы |','|---|---|---|',...registryOnly.sort((a,b)=>a.id.localeCompare(b.id)).map(x=>`| ${x.id} | ${x.title} | ${x.topics.join('; ')} |`),'','## ID из реестра без найденного инструмента','',...(missing.length ? ['| ID | Темы |','|---|---|',...missing.map(x=>`| ${x.id} | ${x.topics.join('; ')} |`)] : ['Нет.']),'','## Правило закрытия аудита','','Для каждого инструмента в разделе «API не обнаружен» нужно принять явное решение: (1) базовая физическая формула без нормативного выбора; (2) нормативные значения/критерии должны войти в расчёт; (3) модуль только справочный. Для пункта (2) добавить профиль-специфичные данные, трассировку источника и тесты на независимых эталонных примерах. Не считать появление селектора завершением интеграции.',''];
const out=path.join(__dirname,'../docs/NORMATIVE_CALCULATION_INTEGRATION_AUDIT_R64.md');fs.writeFileSync(out,lines.join('\n'));
console.log(`Normative calculation integration audit: ${tools.size} tools, ${ids.size} norm-linked, ${linked.length} API-linked, ${registryOnly.length} needs review, ${missing.length} missing. Wrote ${out}`);
