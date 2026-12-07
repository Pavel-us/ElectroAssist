'use strict';
const assert = require('node:assert/strict');
const { T, vals } = require('../src/core2.js');
const finite = rows => Array.isArray(rows) && rows.length && rows.every(r => Array.isArray(r) && r.length >= 2 && !(typeof r[1] === 'number' && !Number.isFinite(r[1])) && !(typeof r[1] === 'string' && /\b(?:NaN|Infinity|-Infinity)\b/.test(r[1])));
let fieldCount=0, probeCount=0, enumCount=0, issues=[];
for(const t of T){const base=vals(t);for(const f of t.f||[]){fieldCount++;const [key,,def,,options]=f;let values=[],kind=typeof def;
 if(kind==='number') values=[0,-1,1e-9,1e9,'abc'];
 else if(Array.isArray(options)) {values=options.map(o=>o[0]);enumCount+=values.length;}
 else if(options==='t'||kind==='string') values=['','abc',null];
 for(const value of values){probeCount++;try{const rows=t.fn({...base,[key]:value});if(!finite(rows))issues.push(`${t.id}.${key}: некорректный результат для ${String(value)}`)}catch(e){issues.push(`${t.id}.${key}: исключение для ${String(value)}: ${e.message}`)}}
 }}
assert.equal(T.length,229);assert.equal(issues.length,0,issues.slice(0,20).join('\n'));
console.log(`Input field interaction audit: ${T.length} tools, ${fieldCount} fields, ${probeCount} mutations including ${enumCount} selector options; output finite and no exceptions: PASS.`);
