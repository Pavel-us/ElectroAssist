const fs=require('fs'),path=require('path'),assert=require('assert');
const root=path.resolve(__dirname,'..');
const ui=fs.readFileSync(path.join(root,'src/ui.js'),'utf8');
const html=fs.readFileSync(path.join(root,'src/index.html'),'utf8');
const wiki=fs.readFileSync(path.join(root,'src/wiki.js'),'utf8');
assert(!html.includes('id="wiki"'),'Wiki should not add a global header button');
assert(html.includes('<script src="wiki.js"></script>'),'offline wiki script must be loaded');
assert(!ui.includes('class="wiki-help" data-wiki-topic='),'section and subgroup headings must not have extra help icons');
assert(ui.includes('data-wiki-tool="${t.id}"'),'calculator heading must link to detailed Wiki article');
for(const x of ['Добро пожаловать в ElectroAssist Wiki','Что вводить в каждое поле','Формула и модель расчёта','Нормативные документы и источники','Связанные расчёты','IEC 60364-5-52','JCGM 100','data-wiki-open','wikiSearch'])assert(wiki.includes(x),'wiki missing expected documentation feature: '+x);
assert(wiki.includes('не означает, что каждая его таблица уже реализована'),'wiki must distinguish references from implemented normative coverage');
assert(wiki.includes('Начальное значение'),'wiki must disclose field defaults');
assert(wiki.includes('Офлайн-справка'),'wiki must be offline-first');
assert(wiki.includes('https://github.com/Pavel-us/ElectroAssist/discussions')&&wiki.includes('>Обсуждения</a>'),'Wiki must link to the project GitHub Discussions');
console.log('Offline Wiki: navigation, section/tool help, field sourcing, formulas, normative caveats and related calculations PASS');

const core=fs.readFileSync(path.join(root,'src/core.js'),'utf8')+'\n'+fs.readFileSync(path.join(root,'src/core2.js'),'utf8')+'\n'+fs.readFileSync(path.join(root,'src/diagnostics.js'),'utf8');
const ids=new Set([...core.matchAll(/\bid\s*:\s*'([^']+)'/g)].map(m=>m[1]));
for(const m of core.matchAll(/tool\('([^']+)'/g))ids.add(m[1]);
const wf=wiki.match(/const workflows=\{([\s\S]*?)\n\};/);
assert(wf,'wiki must define explicit calculation workflows');
for(const m of wf[1].matchAll(/\['([^']+)'\s*,\s*'[^']+'/g))assert(ids.has(m[1]),'workflow references missing calculator id: '+m[1]);
console.log('Offline Wiki calculation workflow links resolve to registered calculator IDs: PASS');

assert(wiki.includes('if(t.th&&String(t.th).trim())return t.th'),'Wiki must use the calculator-specific algorithm notes when available');
assert(ui.includes('data-wiki-tool="${t.id}"'),'Wiki remains available from an open calculator');
console.log('Wiki uses calculator-specific algorithm notes where present: PASS');
