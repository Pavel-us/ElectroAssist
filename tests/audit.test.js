const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const core=require('../src/core.js');const {T,runTests,SEC}=require('../src/core2.js');
assert.equal(new Set(T.map(t=>t.id)).size,T.length,'IDs must be unique');
const errors=[];for(const t of T){if(!t.id||!t.n||!t.s||!Array.isArray(t.f)||typeof t.fn!=='function'||!t.th)errors.push(`${t.id||'?'}: missing required tool metadata`);const keys=t.f.map(f=>f[0]);if(new Set(keys).size!==keys.length)errors.push(`${t.id}: duplicate field key`);if(!Array.isArray(t.t)||!t.t.length)errors.push(`${t.id}: no reference test cases`);for(const f of t.f)if(!f[0]||!f[1])errors.push(`${t.id}: unnamed input field`);}
const results=runTests();const failed=results.filter(x=>!x[3]);assert.deepEqual(errors,[]);assert.equal(failed.length,0,failed.map(x=>x[0]+': '+x[1]+' != '+x[2]).join('\n'));
/* A broken reference case must not break the whole self-test panel. */
const guard={id:'__selftest_guard',n:'Самотест: защита от неполного результата',s:'el',f:[],fn:()=>[['только одна строка']],th:'',t:[[{},1,'ожидание',0]]};
T.push(guard);const guarded=runTests();T.pop();
const guardRow=guarded[guarded.length-1];
assert.equal(guardRow[3],false,'a missing output row is reported as a failed check');
assert.equal(guardRow[1],undefined,'runTests does not throw when a case points past the result');
for(const [id] of Object.entries(SEC))assert.ok(T.some(t=>t.s===id),`category with no calculators: ${id}`);
const html=fs.readFileSync(path.join(__dirname,'../src/index.html'),'utf8');for(const m of html.matchAll(/<script src="([^"]+)"/g))assert.ok(fs.existsSync(path.join(__dirname,'../src',m[1])),`missing script ${m[1]}`);
const config=JSON.parse(fs.readFileSync(path.join(__dirname,'../src-tauri/tauri.conf.json'),'utf8'));assert.ok(config.build.frontendDist);assert.ok(config.app.windows.length);
const cargo=fs.readFileSync(path.join(__dirname,'../src-tauri/Cargo.toml'),'utf8');assert.ok(cargo.includes('tauri = { version = "2"'));
console.log(`Аудит: ${T.length} уникальных инструментов, ${results.length} контрольных примеров, ${Object.keys(SEC).length} категорий, все обязательные поля заполнены; ошибок 0`);
