const fs=require('fs');
const {T,vals,SEC}=require('../src/core2.js');
const f=x=>typeof x==='number'?String(+x.toPrecision(6)):String(x);
let md='# Инструменты и эталонные значения\n\nФайл создан командой `npm run docs`. Введите значения по умолчанию и сравните результат с таблицей: расхождение считается ошибкой, о ней можно сообщить через «Ошибка в расчёте».\n';
for(const s in SEC){const ts=T.filter(t=>t.s===s);if(!ts.length)continue;md+=`\n## ${SEC[s][0]}\n`;
 for(const t of ts){const v=vals(t);md+=`\n### ${t.n}\n\n**Ввод по умолчанию:** `+t.f.map(([k,l,d,u,op])=>{let val=d;if(Array.isArray(op)){const o=op.find(x=>String(x[0])===String(d));if(o)val=o[1]}return`${l} = ${val}${u?' '+u:''}`}).join('; ')+'\n\n| Результат | Значение |\n|---|---|\n';
  for(const [l,x,u] of t.fn(v))md+=`| ${l} | ${f(x)}${u?' '+u:''} |\n`;md+=`\n*Формула:* ${t.th}\n`}}
fs.mkdirSync('docs',{recursive:true});fs.writeFileSync('docs/TOOLS.md',md);console.log('docs/TOOLS.md: '+T.length+' инструментов');
