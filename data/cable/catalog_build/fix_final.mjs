import fs from 'node:fs';

const [inFile, outFile = 'cables_ready.json'] = process.argv.slice(2);
if (!inFile) {
  console.error('Использование: node fix_final.mjs <input.json> [output.json]');
  process.exit(1);
}

const db = JSON.parse(fs.readFileSync(inFile, 'utf8'));

// 0. Справочник реальных ID таблиц токов — не допускаем битых ссылок.
const validTables = new Set((db.ampacity_tables || []).map((t) => t.table_id));
const usedTables = new Set();
function assignTable(variant, tableId) {
  if (!validTables.has(tableId)) {
    throw new Error(`Некорректный ampacity_table_id ${tableId} для ${variant.variant_id}: такой таблицы нет в ampacity_tables`);
  }
  usedTables.add(tableId);
  variant.ampacity_table_id = tableId;
}

// 1. Дедупликация variants (оставляем последнее/наиболее полное вхождение)
const vMap = new Map();
for (const v of db.variants) {
  vMap.set(v.variant_id, v);
}
const dupVariants = db.variants.length - vMap.size;
db.variants = Array.from(vMap.values());

// 2. Дедупликация product_tags
const tMap = new Map();
for (const t of db.product_tags) {
  tMap.set(`${t.product_id}::${t.tag_id}`, t);
}
const dupTags = db.product_tags.length - tMap.size;
db.product_tags = Array.from(tMap.values());

// 3. Заполнение sheath_material у КГ1К
let filledSheath = 0;
for (const p of db.products) {
  if (p.product_id.startsWith('prd_kg1k_') && !p.sheath_material) {
    p.sheath_material = 'Броня стальная оцинкованная (2 повива)';
    filledSheath++;
  }
}

// 4. Выравнивание ampacity_table_id в базовых силовых вариантах
const pMap = new Map(db.products.map((p) => [p.product_id, p]));
let fixedAmpacity = 0;
let skippedShip = 0;
for (const v of db.variants) {
  if (v.ampacity_table_id) continue;
  const p = pMap.get(v.product_id);
  if (!p || p.product_type === 'optical' || p.category_id === 'geophysical') continue;

  if (p.category_id === 'ship') {
    // В базе нет tbl_gost_7866_2 — оставляем null, чтобы не создавать битовую ссылку.
    skippedShip++;
  } else if (p.category_id === 'sip') {
    assignTable(v, 'tbl_pue_1_3_4');
  } else if (p.voltage_class === 'mv' || (v.voltage_rating_kv && v.voltage_rating_kv >= 6)) {
    assignTable(v, p.insulation_material === 'paper' ? 'tbl_pue_1_3_20' : 'tbl_elcable_xlpe_mv_ground');
  } else if (p.conductor_material === 'cu') {
    assignTable(v, v.cores === 1 ? 'tbl_pue_1_3_4' : 'tbl_pue_1_3_6');
  } else if (p.conductor_material === 'al') {
    assignTable(v, v.cores === 1 ? 'tbl_pue_1_3_5' : 'tbl_pue_1_3_7');
  }
  if (v.ampacity_table_id) fixedAmpacity++;
}

// 5. Очистка висячих ссылок в provenance
const validV = new Set(db.variants.map((v) => v.variant_id));
const validP = new Set(db.products.map((p) => p.product_id));
const provBefore = db.provenance.length;
db.provenance = db.provenance.filter((pr) => {
  if (pr.entity_type === 'variant') return validV.has(pr.entity_id);
  if (pr.entity_type === 'product') return validP.has(pr.entity_id);
  return true;
});
const provRemoved = provBefore - db.provenance.length;

fs.writeFileSync(outFile, JSON.stringify(db, null, 1), 'utf8');
console.log(`Сохранено в ${outFile}`);
console.log(`- Удалено дублей variants: ${dupVariants}`);
console.log(`- Удалено дублей product_tags: ${dupTags}`);
console.log(`- Дозаполнено sheath_material (KG1K): ${filledSheath}`);
console.log(`- Дозаполнено ampacity_table_id: ${fixedAmpacity}`);
console.log(`- Пропущено судовых вариантов (нет tbl_gost_7866_2): ${skippedShip}`);
console.log(`- Удалено висячих ссылок provenance: ${provRemoved}`);
console.log(`- Использованные таблицы: ${Array.from(usedTables).sort().join(', ') || '(нет)'}`);
