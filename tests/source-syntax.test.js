'use strict';
/* Синтаксический страж исходников.
 *
 * Остальные тесты проверяют содержимое файлов по подстрокам и по загруженным
 * модулям, поэтому файл со сломанным синтаксисом, который нигде не require'ится
 * (например, src/wiki.js), проходит весь набор молча. Здесь каждый исходник
 * разбирается целиком: ошибка парсинга означает, что приложение не запустится.
 */
const assert=require('node:assert/strict');
const fs=require('fs');
const path=require('path');

const SRC=path.join(__dirname,'..','src');
const files=fs.readdirSync(SRC).filter(f=>f.endsWith('.js')).sort();

assert.ok(files.length>=40,`expected the full source set, got ${files.length} files`);

/* Файлы, которые подключаются тегами <script> в src/index.html, должны быть
 * перечислены здесь: так новый файл нельзя забыть ни в странице, ни в проверке. */
const html=fs.readFileSync(path.join(SRC,'index.html'),'utf8');
const loaded=new Set([...html.matchAll(/<script src="([^"]+\.js)"[^>]*><\/script>/g)].map(m=>m[1]));
assert.ok(loaded.size>=30,`index.html loads the script bundle, got ${loaded.size} entries`);

for(const name of files){
 const file=path.join(SRC,name);
 const code=fs.readFileSync(file,'utf8');
 assert.doesNotThrow(()=>new Function(code),`${name} must parse as a classic script`);
}

/* Каждый загружаемый страницей файл существует и, наоборот, каждый исходник
 * либо подключён страницей, либо подключается из другого модуля через require. */
for(const name of loaded){
 assert.ok(files.includes(name),`index.html references an existing file: ${name}`);
}
const requiredInSrc=new Set();
const requiredInTests=new Set();
for(const name of files){
 const code=fs.readFileSync(path.join(SRC,name),'utf8');
 for(const m of code.matchAll(/require\(['"]\.\/([^'"]+\.js)['"]\)/g))requiredInSrc.add(m[1]);
}
for(const name of fs.readdirSync(path.join(__dirname)).filter(f=>f.endsWith('.js'))){
 const code=fs.readFileSync(path.join(__dirname,name),'utf8');
 for(const m of code.matchAll(/require\(['"]\.\.\/src\/([^'"]+\.js)['"]\)/g))requiredInTests.add(m[1]);
}
const orphans=files.filter(f=>!loaded.has(f)&&!requiredInSrc.has(f)&&!requiredInTests.has(f));
assert.deepEqual(orphans,[],'every source file is loaded by index.html or required by a module or a test');

console.log(`Синтаксис исходников: ${files.length} файлов разобраны, ${loaded.size} подключены страницей — PASS`);
