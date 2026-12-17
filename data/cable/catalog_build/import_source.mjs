/** import_source.mjs — идемпотентный импорт нормализованной выгрузки источника в cable_db.json.
 *
 *   node catalog_build/import_source.mjs sources/<source_id>.json [--db db/cable_db.json] [--dry-run]
 *
 * Формат файла источника (data/cable/sources/<source_id>.json):
 *   {
 *     "source": { ...полная запись для db.sources (source_id обязателен)... },
 *     "replace_variants": ["prd_..."],          // необязательно: удалить прежние варианты продукта
 *     "products": [ { ...полная запись product... } ],
 *     "variants": [ { ...полная запись variant... } ],
 *     "provenance": [ { entity_type, entity_id, field_group, source_id?, locator,
 *                       status, checked_date, notes?, basis?, formula? } ]
 *   }
 *
 * Повторный запуск обновляет записи по ключам (source_id, product_id, variant_id,
 * entity+field_group+source_id) и не плодит дубликаты. Проверка целостности и
 * вердикт — у validate_cable_db.py.
 */
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
let sourceFile = null;
let dbFile = null;
let dryRun = false;
for (let i = 0; i < args.length; i += 1) {
  const a = args[i];
  if (a === '--db') {
    dbFile = args[++i];
  } else if (a === '--dry-run') {
    dryRun = true;
  } else if (!a.startsWith('--')) {
    sourceFile = a;
  }
}
if (!sourceFile || !dbFile) {
  console.error('Использование: node import_source.mjs <source.json> --db <cable_db.json> [--dry-run]');
  process.exit(1);
}

const imported = JSON.parse(fs.readFileSync(sourceFile, 'utf8'));
const db = JSON.parse(fs.readFileSync(dbFile, 'utf8'));

function fail(msg) {
  console.error(`Ошибка импорта ${sourceFile}: ${msg}`);
  process.exit(1);
}

// ---------- source ----------
const src = imported.source;
if (!src || !src.source_id) fail('source.source_id обязателен');
for (const key of ['source_id', 'source_class', 'source_kind', 'title', 'status']) {
  if (!src[key]) fail(`source.${key} обязателен`);
}
const srcIndex = db.sources.findIndex((s) => s.source_id === src.source_id);
if (srcIndex >= 0) {
  db.sources[srcIndex] = { ...db.sources[srcIndex], ...src };
} else {
  db.sources.push(src);
}
const sourceId = src.source_id;
const checkedDate = imported.checked_date || src.accessed_at || db.updated_at;
if (!checkedDate) fail('нужна дата проверки (checked_date / source.accessed_at)');

// ---------- validation helpers ----------
const productsById = new Map(db.products.map((p) => [p.product_id, p]));
const variantsById = new Map(db.variants.map((v) => [v.variant_id, v]));
const productIds = new Set(productsById.keys());
const familyIds = new Set(db.cable_families.map((f) => f.family_id));
const categoryIds = new Set(db.categories.map((c) => c.category_id));
const ampTableIds = new Set(db.ampacity_tables.map((t) => t.table_id));

// ---------- products ----------
let productsAdded = 0;
let productsUpdated = 0;
for (const p of imported.products || []) {
  if (!p.product_id || !p.marking) fail('у продукта нет product_id/marking');
  if (!categoryIds.has(p.category_id)) fail(`product ${p.product_id}: неизвестная категория ${p.category_id}`);
  if (p.family_id && !familyIds.has(p.family_id)) {
    fail(`product ${p.product_id}: неизвестное семейство ${p.family_id}`);
  }
  const existing = productsById.get(p.product_id);
  if (existing) {
    // Сохраняем порядок полей и дополняем только переданными значениями.
    Object.assign(existing, p);
    productsUpdated += 1;
  } else {
    const record = {
      product_id: p.product_id,
      marking: p.marking,
      brand: p.brand ?? p.marking,
      manufacturer: p.manufacturer ?? 'не указан',
      category_id: p.category_id,
      product_type: p.product_type,
      conductor_material: p.conductor_material ?? null,
      conductor_class: p.conductor_class ?? null,
      insulation_material: p.insulation_material ?? null,
      sheath_material: p.sheath_material ?? null,
      armor: p.armor ?? null,
      screen: p.screen ?? null,
      fire_performance: p.fire_performance ?? null,
      flame_retardant: p.flame_retardant ?? null,
      fire_resistant: p.fire_resistant ?? null,
      halogen_free: p.halogen_free ?? null,
      low_smoke: p.low_smoke ?? null,
      voltage_class: p.voltage_class ?? null,
      max_conductor_temp_c: p.max_conductor_temp_c ?? null,
      short_circuit_temp_c: p.short_circuit_temp_c ?? null,
      temp_min_c: p.temp_min_c ?? null,
      temp_max_c: p.temp_max_c ?? null,
      standard: p.standard ?? null,
      tu: p.tu ?? null,
      legacy_id: p.legacy_id ?? `src_${sourceId}`,
      legacy_category: p.legacy_category ?? p.category_id,
      notes: p.notes ?? null,
      family_id: p.family_id ?? null,
      ...p,
    };
    db.products.push(record);
    productsById.set(record.product_id, record);
    productIds.add(record.product_id);
    productsAdded += 1;
  }
}

// ---------- replace_variants (замена прежних/синтетических вариантов реальными) ----------
const replaceProducts = new Set(imported.replace_variants || []);
let variantsRemoved = 0;
if (replaceProducts.size) {
  for (const pid of replaceProducts) {
    if (!productIds.has(pid)) fail(`replace_variants: продукт ${pid} не найден`);
  }
  const removedVariantIds = new Set(
    db.variants.filter((v) => replaceProducts.has(v.product_id)).map((v) => v.variant_id),
  );
  variantsRemoved = removedVariantIds.size;
  db.variants = db.variants.filter((v) => !replaceProducts.has(v.product_id));
  for (const vid of removedVariantIds) variantsById.delete(vid);
  db.provenance = db.provenance.filter(
    (pr) => !(pr.entity_type === 'variant' && removedVariantIds.has(pr.entity_id)),
  );
}

// ---------- variants ----------
const VARIANT_DEFAULTS = {
  cores: null,
  core_configuration: null,
  cross_section_mm2: null,
  neutral_section_mm2: null,
  pe_section_mm2: null,
  voltage_rating_kv: null,
  voltage_rating_text: null,
  shape: 'round',
  outer_diameter_mm: null,
  outer_diameter_min_mm: null,
  outer_diameter_max_mm: null,
  width_mm: null,
  height_mm: null,
  mass_kg_km: null,
  min_bend_radius_mm: null,
  bend_radius_factor: null,
  bend_radius_source: null,
  resistance_dc_20c_ohm_km: null,
  resistance_ac_ohm_km: null,
  reactance_ohm_km: null,
  ampacity_table_id: null,
  legacy_id: null,
  notes: null,
};
let variantsAdded = 0;
let variantsUpdated = 0;
const seenInFile = new Set();
for (const v of imported.variants || []) {
  if (!v.variant_id || !v.product_id) fail('у варианта нет variant_id/product_id');
  if (seenInFile.has(v.variant_id)) fail(`дубль variant_id в файле: ${v.variant_id}`);
  seenInFile.add(v.variant_id);
  if (!productIds.has(v.product_id)) fail(`variant ${v.variant_id}: продукт ${v.product_id} не найден`);
  if (v.ampacity_table_id && !ampTableIds.has(v.ampacity_table_id)) {
    fail(`variant ${v.variant_id}: неизвестная таблица токов ${v.ampacity_table_id}`);
  }
  const existing = variantsById.get(v.variant_id);
  if (existing) {
    Object.assign(existing, v);
    variantsUpdated += 1;
  } else {
    const record = { ...VARIANT_DEFAULTS, ...v };
    db.variants.push(record);
    variantsById.set(record.variant_id, record);
    variantsAdded += 1;
  }
}

// ---------- provenance ----------
let provSeq = db.provenance.reduce((max, pr) => {
  const m = /^prv_(\d+)$/.exec(pr.provenance_id || '');
  return m ? Math.max(max, Number(m[1])) : max;
}, 0);
const provIndex = new Map(
  db.provenance.map((pr) => [`${pr.entity_type}::${pr.entity_id}::${pr.field_group}::${pr.source_id}`, pr]),
);
let provAdded = 0;
let provUpdated = 0;
for (const pr of imported.provenance || []) {
  if (!pr.entity_type || !pr.entity_id || !pr.field_group) {
    fail('provenance: обязательны entity_type, entity_id, field_group');
  }
  if (pr.entity_type === 'variant' && !variantsById.has(pr.entity_id)) {
    fail(`provenance: вариант ${pr.entity_id} не найден`);
  }
  if (pr.entity_type === 'product' && !productsById.has(pr.entity_id)) {
    fail(`provenance: продукт ${pr.entity_id} не найден`);
  }
  const sid = pr.source_id || sourceId;
  const key = `${pr.entity_type}::${pr.entity_id}::${pr.field_group}::${sid}`;
  const record = {
    entity_type: pr.entity_type,
    entity_id: pr.entity_id,
    field_group: pr.field_group,
    source_id: sid,
    locator: pr.locator ?? null,
    status: pr.status || 'provisional',
    checked_date: pr.checked_date || checkedDate,
    notes: pr.notes ?? null,
  };
  if (pr.basis) record.basis = pr.basis;
  if (pr.formula) record.formula = pr.formula;
  const existing = provIndex.get(key);
  if (existing) {
    Object.assign(existing, record);
    provUpdated += 1;
  } else {
    provSeq += 1;
    const fresh = { provenance_id: `prv_${String(provSeq).padStart(6, '0')}`, ...record };
    db.provenance.push(fresh);
    provIndex.set(key, fresh);
    provAdded += 1;
  }
}

db.updated_at = imported.db_updated_at || db.updated_at;

if (dryRun) {
  console.log(`[dry-run] ${sourceId}: products +${productsAdded}/~${productsUpdated}, variants +${variantsAdded}/~${variantsUpdated} (удалено ${variantsRemoved}), provenance +${provAdded}/~${provUpdated}`);
} else {
  fs.writeFileSync(dbFile, `${JSON.stringify(db, null, 1)}\n`, 'utf8');
  console.log(`Импорт ${sourceId} → ${path.basename(dbFile)}`);
  console.log(`- products: добавлено ${productsAdded}, обновлено ${productsUpdated}`);
  console.log(`- variants: добавлено ${variantsAdded}, обновлено ${variantsUpdated}, удалено ${variantsRemoved}`);
  console.log(`- provenance: добавлено ${provAdded}, обновлено ${provUpdated}`);
}
