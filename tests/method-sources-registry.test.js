'use strict';
/* Registered sources of every declared method.
 *
 * A calculation that declares `m.sources` must point only at identifiers that
 * exist in docs/NORMATIVE_SOURCES_R106.md. Earlier the check ran over a fixed
 * list of pilot tools, so `vfd_filter_select` and `rs485_termination` shipped
 * with four and three unregistered identifiers respectively. This test scans
 * the whole registry instead of a hand-maintained list.
 */
const assert=require('node:assert/strict');
const fs=require('fs');
const path=require('path');

const store=new Map();
global.localStorage={getItem:k=>store.has(k)?store.get(k):null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)};
global.window=global;
require('../src/iec-ampacity-db.js');
const {T}=require('../src/core2.js');

const registry=fs.readFileSync(path.join(__dirname,'..','docs','NORMATIVE_SOURCES_R106.md'),'utf8');

const declared=T.filter(t=>t.m&&Array.isArray(t.m.sources)&&t.m.sources.length);
assert.ok(declared.length>=20,`expected the declared-method set, got ${declared.length} tools`);

/* A row of the registry table, not any mention of the identifier: the section
 * headers also list identifiers, and matching those would hide a missing row. */
const registered=new Set([...registry.matchAll(/^\| `([^`]+)` \|/gm)].map(m=>m[1]));
assert.ok(registered.size>=30,`the registry table lists its identifiers, got ${registered.size}`);

const missing=[];
for(const tool of declared){
 for(const source of tool.m.sources){
  assert.equal(typeof source,'string',`${tool.id} declares a source identifier as a string`);
  assert.ok(source.trim(),`${tool.id} declares no empty source`);
  if(!registered.has(source)) missing.push(`${tool.id} → ${source}`);
 }
}
assert.deepEqual(missing,[],'every declared source identifier has a registry table row');

/* The reverse direction: a registered identifier that no method points at is a
 * stale entry, but it is not an error — the registry also documents sources of
 * tables embedded elsewhere. Reporting the count keeps the check honest. */
assert.ok(registered.size>=30,`the registry lists its identifiers, got ${registered.size}`);
const used=new Set(declared.flatMap(t=>t.m.sources));
const stale=[...registered].filter(id=>!used.has(id));

console.log(`Источники методик: ${declared.length} инструментов, ${used.size} идентификаторов зарегистрированы, ${stale.length} зарегистрированы без прямой ссылки — PASS`);
