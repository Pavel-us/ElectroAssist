'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const src = path.join(__dirname, '..', 'src');
const html = fs.readFileSync(path.join(src, 'index.html'), 'utf8');
const light = fs.readFileSync(path.join(src, 'ref_light.js'), 'utf8');

assert.ok(html.includes('<script src="ref_light.js" defer></script>'), 'lighting reference is loaded by the page');
for (const id of ['lighting_norms','lighting_sources','lighting_factors','lighting_params','lighting_schemes','lighting_docs']) {
  assert.ok(light.includes(`id:'${id}'`), `lighting reference ${id} exists`);
}
assert.ok(light.includes('СП 52.13330.2016') && light.includes('СанПиН 1.2.3685-21') && light.includes('ПУЭ'), 'lighting references name their normative basis');
assert.ok(light.includes('Eср') && light.includes('Коэффициент эксплуатации MF') && light.includes('N = (Eн · S · z)'), 'lighting reference includes norms and calculation formula');
assert.ok(light.includes('Проходной выключатель') && light.includes('Импульсное') && light.includes('Светодиодная лента'), 'lighting reference includes connection schemes');
assert.ok(!/https?:\/\//.test(light), 'lighting reference does not add external URLs');
assert.ok(!/webstore\.iec\.ch|normTables|sourceUrl/.test(light), 'lighting reference does not carry forbidden source links');

console.log('Справочник освещения: нормы, источники света, MF/отражение, параметры, схемы и документы — PASS');
