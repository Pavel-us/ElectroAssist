const assert=require('node:assert/strict');
const store=new Map();
global.localStorage={getItem:k=>store.has(k)?store.get(k):null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)};
global.window=global;
require('../src/iec-ampacity-db.js');
require('../src/normative.js');
const N=global.EANormative;
// IEC ampacity table for standard raceway installation
N.save({profile:'iec',mode:'database'});
const iecTable=N.ampacityTable('cu',{ph:3,install:'pipe',coreCount:3,loadedConductors:3,conductorTemp:75,ambientC:30});
assert.ok(iecTable['10']>0,'IEC Table B.52.2 returns ampacity for 10 mm²');
assert.ok(iecTable['25']>0,'IEC Table B.52.2 returns ampacity for 25 mm²');
// PUE ampacity table
N.save({profile:'pue',mode:'database'});
const pueTable=N.ampacityTable('cu',{installMethod:'pue-wire-pipe-3x1',coreCount:1,loadedConductors:3});
assert.ok(pueTable['2.5']>0,'PUE table 1.3.6 returns ampacity for 2.5 mm²');
assert.ok(pueTable['10']>0,'PUE table 1.3.6 returns ampacity for 10 mm²');
// Only selectable profiles are exposed
assert.deepEqual(Object.keys(N.profiles).sort(),['iec','pue'],'only IEC and PUE profiles are selectable');
console.log('Standards source coverage — PASS');