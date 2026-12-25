const assert=require('node:assert/strict');
const fs=require('node:fs');
const store=new Map();
global.localStorage={getItem:k=>store.has(k)?store.get(k):null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)};
global.window=global;
require('../src/iec-ampacity-db.js');
require('../src/normative.js');
const db=global.EAIecAmpacityDB;
assert.deepEqual(db,JSON.parse(fs.readFileSync(require.resolve('../src/iec-ampacity-db.json'),'utf8')),'browser and JSON IEC databases stay synchronized');
const full=db.iec2009Complete;
assert.equal(full.standard,'IEC 60364-5-52:2009 + COR1:2011');
assert.equal(Object.keys(full.tables).length,12,'all current-carrying tables B.52.2–B.52.13 are present');assert.equal(Object.keys(full.correctionTables).length,8,'all correction/grouping tables B.52.14–B.52.21 are present');assert.ok(full.normalizedCorrectionData.B52_14_17.air.MINERAL70,'mineral ambient correction factors are normalized');assert.ok(full.normalizedCorrectionData.B52_18_21.B52_20.touching.verticalPerforated,'vertical perforated tray matrix is present');
assert.equal(full.normalizedCorrectionData.B52_18_21.B52_18.rows.length,11,'B.52.18 all circuit-count rows present');assert.equal(full.normalizedCorrectionData.B52_18_21.B52_19_multicore.rows.length,19,'B.52.19 multicore all circuit-count rows present');assert.equal(full.normalizedCorrectionData.B52_18_21.B52_19_singlecore.rows.length,19,'B.52.19 single-core all circuit-count rows present');assert.equal(full.normalizedCorrectionData.B52_18_21.B52_20.spaced.perforated.length,3,'B.52.20 spaced perforated table has exactly three source rows');assert.equal(full.normalizedCorrectionData.B52_18_21.B52_21.verticalPerforatedSpacedTrefoil.length,2,'B.52.21 vertical tray trefoil has two source rows');
const expectedRows={2:31,3:30,4:31,5:31,6:18,7:18,8:18,9:18,10:19,11:18,12:19,13:18};
function assertSourceCellsMatch(tableId){
 const table=full.tables[tableId],seen=new Set();let group=null;
 const number=token=>/^\d+(?:[,.]\d+)?$/.test(token)?Number(token.replace(',','.')):null;
 for(const line of table.rawText.split(/\r?\n/)){
  const text=line.trim();if(['Copper','Aluminium','500 V','750 V'].includes(text)){group=text;continue;}
  const tokens=text.split(/\s+/),area=number(tokens[0]);if(area===null)continue;
  const matches=table.rows.filter(row=>row.areaMm2===area&&(row.group==null||row.group===group));if(matches.length!==1)continue;
  const row=matches[0],sourceValues=[];
  for(let i=1;i<tokens.length;i++){
   if(/^\d$/.test(tokens[i])&&/^\d{3}$/.test(tokens[i+1]||'')){sourceValues.push(Number(tokens[i]+tokens[i+1]));i++;}
   else{const value=number(tokens[i]);if(value!==null)sourceValues.push(value);}
  }
  const expected=row.values.filter(value=>value!==null);
  assert.deepEqual(sourceValues,expected,`${tableId} ${row.group||''} ${area} mm² source cells`);
  seen.add(`${row.group||''}:${area}`);
 }
 assert.equal(seen.size,table.rows.length,`${tableId} every normalized row has source cells`);
}
for(let n=2;n<=13;n++){
 const t=full.tables[`B.52.${n}`];assert.ok(t,`table B.52.${n} exists`);assert.ok(t.rawText.includes(`Table B.52.${n}`),`table B.52.${n} raw source retained`);assert.equal(t.rows.length,expectedRows[n],`table B.52.${n} normalized row count`);
 assertSourceCellsMatch(`B.52.${n}`);
}
for(let n=2;n<=5;n++){
 const src=db.iec[String(n)];for(const r of full.tables[`B.52.${n}`].rows){const mat=r.group==='Copper'?'cu':'al';const key=String(r.areaMm2);const old=src.rows[mat][key]||src.rows[mat][r.areaMm2.toFixed(1)];assert.ok(old,`B.52.${n} ${mat} ${key} exists in operational lookup`);assert.deepEqual(r.values,old,`B.52.${n} ${mat} ${key} all method cells match source transcription`);}
}
for(let n=14;n<=21;n++){
 const t=full.correctionTables[`B.52.${n}`];assert.ok(t,`correction table B.52.${n} exists`);assert.ok(t.rawText.includes(`Table B.52.${n}`),`correction table B.52.${n} raw source retained`);
}
const correctionData=full.normalizedCorrectionData.B52_14_17;
const specialData=full.normalizedCorrectionData.B52_18_21;
const parseSourceFactor=token=>token==='–'||token==='-'?null:/^\d+(?:,\d+)?$/.test(token)?Number(token.replace(',','.')):undefined;
function sourceFactorRows(raw,rowIds,factorCount){
 const rows=[];
 for(const line of raw.split(/\r?\n/)){
  const tokens=line.trim().split(/\s+/),id=Number(tokens[0]);
  if(!rowIds.includes(id))continue;
  const values=tokens.slice(1,factorCount+1).map(parseSourceFactor);
  if(values.length===factorCount&&values.every(value=>value!==undefined))rows.push({id,values});
 }
 return rows;
}
const airTemperatures=[10,15,20,25,30,35,40,45,50,55,60,65,70,75,80,85,90,95];
const airSourceRows=sourceFactorRows(full.correctionTables['B.52.14'].rawText,airTemperatures,4);
assert.deepEqual(airSourceRows.map(row=>row.id),airTemperatures,'B.52.14 every temperature row is transcribed');
for(const [column,key] of ['PVC','XLPE','MINERAL70','MINERAL105'].entries()){
 assert.deepEqual(airSourceRows.map(row=>row.values[column]),correctionData.air[key],`B.52.14 ${key} source cells`);
}
const groundTemperatures=[10,15,20,25,30,35,40,45,50,55,60,65,70,75,80];
const groundSourceRows=sourceFactorRows(full.correctionTables['B.52.15'].rawText,groundTemperatures,2);
assert.deepEqual(groundSourceRows.map(row=>row.id),groundTemperatures,'B.52.15 every temperature row is transcribed');
for(const [column,key] of ['PVC','XLPE'].entries()){
 assert.deepEqual(groundSourceRows.map(row=>row.values[column]),correctionData.ground[key],`B.52.15 ${key} source cells`);
}
const resistivities=[0.5,0.7,1,1.5,2,2.5,3];
for(const [location,label] of [['duct','Correction factor for cables in buried ducts'],['direct','Correction factor for direct buried cables']]){
 const line=full.correctionTables['B.52.16'].rawText.split(/\r?\n/).find(row=>row.includes(label));
 assert.ok(line,`B.52.16 ${location} source row exists`);
 const values=(line.match(/\d+(?:,\d+)?/g)||[]).map(value=>Number(value.replace(',','.')));
 assert.deepEqual(values,resistivities.map(value=>correctionData.soilResistivity[location][String(value)]),`B.52.16 ${location} source cells`);
}
const groupingSourceRows=full.correctionTables['B.52.17'].rawText.split(/\r?\n/)
 .filter(line=>/^\s*[1-5]\s/.test(line)&&/\d+,\d+/.test(line))
 .map(line=>(line.match(/\d+,\d+/g)||[]).map(value=>Number(value.replace(',','.'))));
assert.deepEqual(groupingSourceRows,Object.values(correctionData.grouping),'B.52.17 every grouping row source cells');
function assertCircuitTableMatches(tableId,raw,table,factorCount,corrections=[]){
 const rows=sourceFactorRows(raw,table.circuits,factorCount);
 for(const {circuits,column,sourceValue,correctedValue} of corrections){
  const row=rows.find(item=>item.id===circuits);
  assert.ok(row,`${tableId} corrigendum row ${circuits} exists`);
  assert.equal(row.values[column],sourceValue,`${tableId} corrigendum original source cell`);
  row.values[column]=correctedValue;
 }
 assert.deepEqual(rows.map(row=>row.id),table.circuits,`${tableId} every circuit row is present`);
 assert.deepEqual(rows.map(row=>row.values),table.rows,`${tableId} source cells`);
}
assertCircuitTableMatches('B.52.18',full.correctionTables['B.52.18'].rawText,specialData.B52_18,5,[
 {circuits:16,column:4,sourceValue:.38,correctedValue:.68}
]);
const multicoreSource=full.correctionTables['B.52.19'].rawText;
const singleCoreStart=multicoreSource.indexOf('Number of single-');
assert.notEqual(singleCoreStart,-1,'B.52.19 single-core section is present');
assertCircuitTableMatches('B.52.19 multicore',multicoreSource.slice(0,singleCoreStart),specialData.B52_19_multicore,4);
assertCircuitTableMatches('B.52.19 single-core',multicoreSource.slice(singleCoreStart),specialData.B52_19_singlecore,4);
function assertOrderedTrayMatrices(tableId,raw,rowIds,factorCount,groups){
 const rows=[];
 for(const line of raw.split(/\r?\n/)){
  const tokens=line.trim().split(/\s+/);
  for(let i=0;i<tokens.length;i++){
   const id=Number(tokens[i]);
   if(!rowIds.includes(id))continue;
   const values=tokens.slice(i+1,i+factorCount+1).map(parseSourceFactor);
   if(values.length===factorCount&&values.every(value=>value!==undefined)){rows.push({id,values});break}
  }
 }
 let offset=0;
 for(const [label,matrix] of groups){
  const expectedRows=rowIds.slice(0,matrix.length),actual=rows.slice(offset,offset+matrix.length);
  assert.deepEqual(actual.map(row=>row.id),expectedRows,`${tableId} ${label} tray rows`);
  assert.deepEqual(actual.map(row=>row.values),matrix,`${tableId} ${label} source cells`);
  offset+=matrix.length;
 }
 assert.equal(offset,rows.length,`${tableId} every source matrix row is checked`);
}
const b5220=specialData.B52_20;
assertOrderedTrayMatrices('B.52.20',full.correctionTables['B.52.20'].rawText,b5220.trayCount,6,[
 ['touching perforated',b5220.touching.perforated],
 ['spaced perforated',b5220.spaced.perforated],
 ['touching vertical perforated',b5220.touching.verticalPerforated],
 ['spaced vertical perforated',b5220.spaced.verticalPerforated],
 ['touching unperforated',b5220.touching.unperforated],
 ['touching ladder',b5220.touching.ladder],
 ['spaced ladder',b5220.spaced.ladder]
]);
const b5221=specialData.B52_21;
assertOrderedTrayMatrices('B.52.21',full.correctionTables['B.52.21'].rawText,b5221.trayCount,3,[
 ['touching perforated',b5221.perforatedTouching],
 ['touching vertical perforated',b5221.verticalPerforatedTouching],
 ['touching ladder',b5221.ladderTouching],
 ['spaced perforated flat',b5221.perforatedSpacedFlat],
 ['spaced vertical perforated trefoil',b5221.verticalPerforatedSpacedTrefoil],
 ['spaced ladder trefoil',b5221.ladderSpacedTrefoil]
]);
assert.ok(full.correctionTables['B.52.21'].rawText.length<10000,'B.52.21 source excerpt stops after its notes, not the rest of the standard');
assert.ok(full.correctionTables['B.52.21'].rawText.includes('NOTE 5')&&full.correctionTables['B.52.21'].rawText.includes('NOTE 6'),'B.52.21 retains parallel-cable grouping notes');
assert.deepEqual(db.sources.iec.corrections,[{
 standard:'IEC 60364-5-52:2009/COR1:2011',
 table:'B.52.18',
 circuits:16,
 clearanceM:0.5,
 replaces:0.38,
 with:0.68
}],'IEC COR1 correction is explicitly recorded');
assert.equal(full.normalizedCorrectionData.B52_18_21.B52_18.rows[9][4],.68,'B.52.18 row 16, 0.5 m cell applies COR1 replacement 0.68');
assert.equal(full.tables['B.52.10'].rows.find(r=>r.areaMm2===25).values[1],101,'B.52.10 source E3 cell is transcribed');
assert.equal(full.tables['B.52.12'].rows.find(r=>r.areaMm2===630).values[5],1454,'B.52.12 source G horizontal 630 mm² cell is transcribed');
assert.ok(full.tables['B.52.6'].rows.some(r=>r.group==='750 V'&&r.areaMm2===240&&r.values[2]===457),'B.52.6 750 V row and final column retained');
const N=global.EANormative;N.save({profile:'iec',mode:'database'});
assert.equal(N.ampacityTable('cu',{install:'air',installMethod:'E',loadedConductors:2,coreCount:3,insulation:'PVC',cableType:'multicore'})['25'],119,'PVC copper multicore E2 uses B.52.10');
assert.equal(N.ampacityTable('cu',{install:'air',installMethod:'E',loadedConductors:3,coreCount:3,insulation:'PVC',cableType:'multicore'})['25'],101,'PVC copper multicore E3 uses B.52.10');
assert.equal(N.ampacityTable('cu',{install:'air',installMethod:'F',loadedConductors:3,coreCount:1,insulation:'PVC',cableType:'single-core',cableArrangement:'trefoil'})['25'],110,'PVC copper single-core F trefoil uses B.52.10');
assert.equal(N.ampacityTable('cu',{install:'air',installMethod:'G',loadedConductors:3,coreCount:1,insulation:'PVC',cableType:'single-core',cableArrangement:'vertical'})['25'],130,'PVC copper single-core G vertical uses B.52.10');
assert.equal(N.ampacityTable('cu',{install:'air',installMethod:'C',loadedConductors:3,coreCount:3,insulation:'MINERAL',cableType:'multicore',cableRatedVoltage:'750'})['2.5'],28,'mineral cable method C uses B.52.6 at 750 V');
assert.equal(N.ampacityTable('cu',{install:'air',installMethod:'G',loadedConductors:3,coreCount:1,insulation:'MINERAL',cableType:'single-core',cableArrangement:'horizontal',cableRatedVoltage:'750'})['25'],162,'mineral cable method G horizontal uses B.52.8 at 750 V');
assert.equal(N.ampacityTable('al',{install:'air',installMethod:'E',loadedConductors:3,coreCount:3,insulation:'PVC',cableType:'multicore'})['25'],78,'PVC aluminium E3 uses B.52.11');
const mineral105=N.iecCorrectionFactors({installMethod:'C',insulation:'MINERAL',mineralSheathTempC:105,ambientC:40,circuits:20});assert.equal(mineral105.valid,true,'mineral 105 C table supports no grouping correction per note');assert.equal(mineral105.grouping,1);assert.equal(mineral105.temperature,.92,'mineral sheath 105 C uses B.52.14 mineral column');const mineral105Group=N.iecSpecialGroupingFactors({installMethod:'F',insulation:'MINERAL',mineralSheathTempC:105,circuits:3});assert.equal(mineral105Group.valid,true);assert.equal(mineral105Group.factor,1,'B.52.9 Note 2 suppresses extra grouping correction');
assert.deepEqual(N.iecCorrectionMatrices,correctionData,'active B.52.14–B.52.17 calculation matrices match the normalized source data');
assert.deepEqual(N.iecSpecialGroupingMatrices,specialData,'active B.52.18–B.52.21 calculation matrices match the normalized source data');
const verticalMulti=N.iecSpecialGroupingFactors({installMethod:'E',circuits:2,groupSpacing:'spaced',trayCount:2,cablesPerTray:3,trayType:'vertical-perforated'});assert.equal(verticalMulti.valid,true);assert.equal(verticalMulti.factor,.88,'B.52.20 vertical perforated spaced matrix is used');const verticalTrefoil=N.iecSpecialGroupingFactors({installMethod:'F',circuits:2,groupSpacing:'spaced',trayCount:2,cablesPerTray:2,trayType:'vertical-perforated',cableArrangement:'trefoil'});assert.equal(verticalTrefoil.factor,.90,'B.52.21 vertical perforated spaced trefoil matrix is used');const unsupportedTrefoil=N.iecSpecialGroupingFactors({installMethod:'F',circuits:2,groupSpacing:'spaced',trayCount:2,cablesPerTray:2,trayType:'perforated',cableArrangement:'trefoil'});assert.equal(unsupportedTrefoil.valid,false,'no cross-geometry factor borrowing between horizontal perforated and vertical tray tables');
console.log('IEC complete tables: PASS — B.52.2–B.52.21 source transcription and PVC/mineral ampacity lookups');
