'use strict';
// The program must not carry links or citations of external sources (documents, pages, sites) in user-visible code and data.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const src=path.join(__dirname,'..','src');
const forbidden=[/предоставленных PDF/,/normTables/,/требует проверки инженером/,/проверено инженером/,/PDF стр/,/norm\.zip/,/ABB\.zip/,/dos4ever/i,/Dekker/,/Reuven/i,/user-provided/i,/owner-supplied/i,/sourceUrl/,/webstore\.iec\.ch/];
const files=fs.readdirSync(src).filter(f=>/\.(js|html|json)$/.test(f));
for(const f of files){
 const text=fs.readFileSync(path.join(src,f),'utf8');
 for(const re of forbidden)assert.ok(!re.test(text),`${f} contains forbidden source reference ${re}`);
 const urls=(text.match(/https?:\/\/[^\s'"`)<>\\]+/g)||[]).filter(u=>!/w3\.org/.test(u)&&!/github\.com/.test(u)&&!/^https:\/\/pavel-us\.github\.io\/ElectroAssist\//.test(u));
 assert.deepEqual(urls,[],`${f} contains external URLs`);
}
assert.ok(!fs.existsSync(path.join(src,'normative-source-pdfs')),'source PDFs are not shipped with the program');
assert.ok(!fs.existsSync(path.join(src,'normative-reference-corpus.json.gz')),'source corpus is not shipped with the program');
const html=fs.readFileSync(path.join(src,'index.html'),'utf8');
assert.ok(!/normative-(reference|sources)/.test(html),'index.html does not load source/corpus modules');
console.log('No external source links or citations in the program — PASS');
