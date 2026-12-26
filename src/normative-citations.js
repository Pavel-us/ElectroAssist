/* Резолвер нормативных ссылок из стандартов.
 * Токены вида {{pue.cableCu.number}} или {{iec.b52_14.number}} раскрываются
 * по rules/citations.json соответствующего стандарта; номер таблицы берётся
 * из метаданных таблицы, а не дублируется в расчётном коде. */
(function(root){
'use strict';
if(typeof module==='object'&&typeof require==='function'&&!root.EANormativeStandards){try{require('./normative-standards.js')}catch(_){}}
function findCitations(prefix){
 const S=root.EANormativeStandards;if(!S||!S.standards)return null;
 for(const std of Object.values(S.standards)){
  if(!std||(std.id!==prefix&&std.profile!==prefix))continue;
  const doc=std.rulesData&&std.rulesData.citations;
  if(doc&&doc.rules&&doc.rules.tables)return doc.rules.tables;
 }
 return null;
}
function findTable(id){
 const S=root.EANormativeStandards;if(!S||!S.standards)return null;
 for(const std of Object.values(S.standards)){
  if(std.extraTablesData&&std.extraTablesData[id])return std.extraTablesData[id];
  if(std.tablesData&&std.tablesData[id])return std.tablesData[id];
 }
 return null;
}
function citation(prefix,alias,field){
 const tables=findCitations(prefix);if(!tables)return null;
 const entry=tables[alias];if(!entry)return null;
 if(field==='tableId')return entry.tableId||null;
 if(field==='number'||!field){
  if(entry.number!=null)return String(entry.number);
  const table=entry.tableId?findTable(entry.tableId):null;
  const num=table&&table.table!=null?String(table.table):'';
  return num||null;
 }
 return entry[field]!=null?String(entry[field]):null;
}
function tableByAlias(prefix,alias){
 const id=citation(prefix,alias,'tableId');if(!id)return null;
 return findTable(id)||(root.EAExtraTablesData&&root.EAExtraTablesData.tables&&root.EAExtraTablesData.tables[id])||(root.EANormativeTables&&root.EANormativeTables.tables&&root.EANormativeTables.tables[id])||null;
}
function resolveString(text){
 if(typeof text!=='string'||text.indexOf('{{')<0)return text;
 return text.replace(/\{\{([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)(?:\.([A-Za-z0-9_-]+))?\}\}/g,(match,prefix,alias,field)=>{
  const value=citation(prefix,alias,field||'number');
  return value==null?match:value;
 });
}
function resolve(value,seen){
 if(typeof value==='string')return resolveString(value);
 if(!value||typeof value!=='object')return value;
 const guard=seen||new WeakSet();
 if(guard.has(value))return value;guard.add(value);
 if(Array.isArray(value))return value.map(item=>resolve(item,guard));
 const proto=Object.getPrototypeOf(value);
 if(proto!==Object.prototype&&proto!==null)return value;
 const frozen=Object.isFrozen(value)||!Object.isExtensible(value);
 const out=frozen?{}:value;
 for(const key of Object.keys(value)){
  if(key==='fn'||key==='chart'||typeof value[key]==='function')continue;
  out[key]=resolve(value[key],guard);
 }
 return out;
}
const api={citation,tableByAlias,resolveString,resolve};
if(typeof module==='object'&&module.exports)module.exports=api;
if(typeof globalThis!=='undefined')globalThis.EACitations=api;
else if(typeof window!=='undefined')window.EACitations=api;
})(typeof globalThis!=='undefined'?globalThis:(typeof window!=='undefined'?window:this));
