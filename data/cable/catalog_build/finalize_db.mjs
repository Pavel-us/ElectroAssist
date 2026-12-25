/** finalize_db.mjs — последний шаг перед сборкой: нормализация базы.
 *
 *   node catalog_build/finalize_db.mjs db/cable_db.json [output.json]
 *
 * Шаги (идемпотентны, повторный запуск ничего не меняет):
 *   1. дедупликация variant_id и product_tags;
 *   2. удаление мёртвого поля products[*].country (страна в db.manufacturers);
 *   3. дозаполнение sheath_material у КГ1К;
 *   4. назначение ampacity_table_id по материалу/классу напряжения (только null);
 *   5. сечение нейтрали по конфигурации жил (только силовые, только null);
 *   6. чистка висячих ссылок provenance;
 *   7. пересчёт счётчиков db.validation по фактическим массивам.
 *
 * Порядок конвейера:
 *   db/cable_db.json → finalize_db.mjs → build_v2.py → emit_app_modules.py
 * Слои enrich_v3…v8 — история наполнения. Повторный прогон на готовой базе
 * меняет данные, поэтому в конвейер они не входят (см. data/cable/README.md).
 */
import fs from 'node:fs';

const [inFile, outFile = inFile] = process.argv.slice(2);
if (!inFile) {
  console.error('Использование: node finalize_db.mjs <input.json> [output.json]');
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

// 3. Мёртвое поле products[*].country: всегда null, сборка его не читает.
//    Страна изготовителя хранится в db.manufacturers (с country_source_id).
let removedCountry = 0;
for (const p of db.products) {
  if (Object.prototype.hasOwnProperty.call(p, 'country')) {
    delete p.country;
    removedCountry++;
  }
}

// 4. Заполнение sheath_material у КГ1К
let filledSheath = 0;
for (const p of db.products) {
  if (p.product_id.startsWith('prd_kg1k_') && !p.sheath_material) {
    p.sheath_material = 'Броня стальная оцинкованная (2 повива)';
    filledSheath++;
  }
}

// 5. Выравнивание ampacity_table_id в базовых силовых вариантах
const pMap = new Map(db.products.map((p) => [p.product_id, p]));
let fixedAmpacity = 0;
let skippedShip = 0;
let skippedSpecial = 0;
for (const v of db.variants) {
  if (v.ampacity_table_id) continue;
  const p = pMap.get(v.product_id);
  if (!p || p.product_type === 'optical' || p.category_id === 'geophysical') continue;

  if (p.category_id === 'ship') {
    // В базе нет tbl_gost_7866_2 — оставляем null, чтобы не создавать битовую ссылку.
    skippedShip++;
  } else if (['mining', 'excavator', 'drilling'].includes(p.category_id)) {
    // Гибкие горные/буровые кабели не подчиняются таблицам ПУЭ для стационарных
    // кабелей с СПЭ/ПВХ; конкретную таблицу ставит импорт источника, иначе null.
    skippedSpecial++;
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

// 6. Сечение нейтрали по конфигурации жил.
//    Только силовые кабели и только однозначные конфигурации:
//    4×S / 5×S (S — фазное), 3×S+1×Sn, 3×S+2×Sn. Заполняем только null.
const EQUAL_CONFIG = /^(\d+)[×x](\d+(?:[.,]\d+)?)(?:мс)?$/;
const REDUCED_CONFIG = /^3[×x](\d+(?:[.,]\d+)?)\+([12])[×x](\d+(?:[.,]\d+)?)$/;
function neutralFromConfig(cores, config) {
  const reduced = REDUCED_CONFIG.exec(config || '');
  if (reduced) return Number(reduced[3].replace(',', '.'));
  const equal = EQUAL_CONFIG.exec(config || '');
  if (equal && (Number(equal[1]) === 4 || Number(equal[1]) === 5)) {
    return Number(equal[2].replace(',', '.'));
  }
  return null;
}
let provSeq = db.provenance.reduce((max, pr) => {
  const m = /^prv_(\d+)$/.exec(pr.provenance_id || '');
  return m ? Math.max(max, Number(m[1])) : max;
}, 0);
let filledNeutral = 0;
for (const v of db.variants) {
  if (v.neutral_section_mm2 != null) continue;
  const p = pMap.get(v.product_id);
  if (!p || p.product_type !== 'power') continue;
  const section = neutralFromConfig(v.cores, v.core_configuration);
  if (section == null || !Number.isFinite(section) || section <= 0) continue;
  v.neutral_section_mm2 = section;
  filledNeutral++;
  provSeq += 1;
  db.provenance.push({
    provenance_id: `prv_${String(provSeq).padStart(6, '0')}`,
    entity_type: 'variant',
    entity_id: v.variant_id,
    field_group: 'construction',
    source_id: 'src_calc_model',
    locator: 'сечение нейтрали по конфигурации жил',
    status: 'provisional',
    checked_date: db.updated_at,
    notes: null,
    basis: 'rule',
    formula: `N = Sn из «${v.core_configuration}» (4/5 жил равного сечения или 3+Snn)`,
  });
}

// 7. Очистка висячих ссылок в provenance
const validV = new Set(db.variants.map((v) => v.variant_id));
const validP = new Set(db.products.map((p) => p.product_id));
const provBefore = db.provenance.length;
db.provenance = db.provenance.filter((pr) => {
  if (pr.entity_type === 'variant') return validV.has(pr.entity_id);
  if (pr.entity_type === 'product') return validP.has(pr.entity_id);
  return true;
});
const provRemoved = provBefore - db.provenance.length;

// 7b. Чистка висячих ссылок variant_ampacity (после замены вариантов импортом).
const vaBefore = (db.variant_ampacity || []).length;
db.variant_ampacity = (db.variant_ampacity || []).filter((row) => validV.has(row.variant_id));
const vaRemoved = vaBefore - db.variant_ampacity.length;

// 8. Счётчики в validation — только факты. Вердикт PASS/WARN/FAIL даёт
//    validate_cable_db.py; самооценка «passed_with_documented_coverage_limits»
//    из базы убрана: она разошлась с фактическими массивами.
db.validation = {
  family_count: (db.cable_families || []).length,
  family_profile_count: (db.family_profiles || []).length,
  source_count: (db.sources || []).length,
  standard_count: (db.standards_catalog || []).length,
  manufacturer_count: (db.manufacturers || []).length,
  note: 'Счётчики пересчитаны finalize_db.mjs по фактическим массивам; вердикт даёт validate_cable_db.py.',
};

fs.writeFileSync(outFile, `${JSON.stringify(db, null, 1)}\n`, 'utf8');
console.log(`Сохранено в ${outFile}`);
console.log(`- Удалено дублей variants: ${dupVariants}`);
console.log(`- Удалено дублей product_tags: ${dupTags}`);
console.log(`- Удалено устаревшее поле products.country: ${removedCountry}`);
console.log(`- Дозаполнено sheath_material (KG1K): ${filledSheath}`);
console.log(`- Дозаполнено ampacity_table_id: ${fixedAmpacity}`);
console.log(`- Дозаполнено neutral_section_mm2: ${filledNeutral}`);
console.log(`- Пропущено судовых вариантов (нет tbl_gost_7866_2): ${skippedShip}`);
console.log(`- Пропущено горных/буровых вариантов без явной таблицы токов: ${skippedSpecial}`);
console.log(`- Удалено висячих ссылок provenance: ${provRemoved}`);
console.log(`- Удалено висячих ссылок variant_ampacity: ${vaRemoved}`);
console.log(`- Использованные таблицы: ${Array.from(usedTables).sort().join(', ') || '(нет)'}`);
