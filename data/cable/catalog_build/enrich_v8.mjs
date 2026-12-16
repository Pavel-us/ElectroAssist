/**
 * enrich_v8.mjs — адаптация присланного скрипта наполнения под конвенции каталога.
 *
 * Что исправлено относительно присланного текста:
 *  1. Шаблонные литералы (`...${x}...`) обёрнуты в обратные кавычки — исходный текст
 *     не был исполняемым JS.
 *  2. Провенант приведён к правилу проекта: source-значения ссылаются на реальный
 *     источник; rule/computed используют src_calc_model и обязательную формулу.
 *     Расчётные типоразмеры не выдаются за паспортные.
 *  3. ID таблиц токов заменены на реальные tbl_* из db.ampacity_tables; для новых
 *     вариантов созданы AMPLITUDE-связи variant_ampacity.
 *  4. Добавлен отсутствующий источник src_gost_31945_2012.
 *  5. Генерация идемпотентна: существующие variant_id и связи не дублируются.
 *  6. Не производится подстановка текста брони в sheath_material у КГ1К: броня
 *     уже записана в armor, а поле оболочки остаётся nullable до источника.
 *  7. Дата фиксирована (2026-12-15) для побайтовой воспроизводимости.
 *
 * Запуск:
 *   node catalog_build/enrich_v8.mjs db/cable_db.json [output.json]
 * Если output не указан, база перезаписывается на месте.
 */

import fs from 'node:fs';
import path from 'node:path';

const INPUT_PATH = process.argv[2] || 'db/cable_db.json';
const OUTPUT_PATH = process.argv[3] || INPUT_PATH;
const CHECKED_AT = '2026-12-15';

const raw = fs.readFileSync(INPUT_PATH, 'utf8');
const db = JSON.parse(raw);

// --- 1. Нормативные таблицы -------------------------------------------------
// ГОСТ 22483-2012: предельное сопротивление постоянному току при 20 °C, Ом/км.
// Значения таблицы являются нормативным MAX, а не «номиналом из rho·1000/S».
const R20_CU_1_2 = {
  0.5: 36.0, 0.75: 24.5, 1.0: 18.1, 1.5: 12.1, 2.5: 7.41, 4.0: 4.61, 6.0: 3.08,
  10.0: 1.83, 16.0: 1.15, 25.0: 0.727, 35.0: 0.524, 50.0: 0.387, 70.0: 0.268,
  95.0: 0.193, 120.0: 0.153, 150.0: 0.124, 185.0: 0.0991, 240.0: 0.0754,
  300.0: 0.0601, 400.0: 0.0470, 500.0: 0.0366, 625.0: 0.0292, 630.0: 0.0283,
  800.0: 0.0221,
};
const R20_CU_5 = {
  0.5: 39.0, 0.75: 26.0, 1.0: 19.5, 1.5: 13.3, 2.5: 7.98, 4.0: 4.95, 6.0: 3.30,
  10.0: 1.91, 16.0: 1.21, 25.0: 0.780, 35.0: 0.554, 50.0: 0.386, 70.0: 0.272,
  95.0: 0.206, 120.0: 0.161, 150.0: 0.129, 185.0: 0.106, 240.0: 0.0801,
  300.0: 0.0641, 400.0: 0.0486,
};
const R20_AL_1_2 = {
  2.5: 12.1, 4.0: 7.41, 6.0: 4.61, 10.0: 3.08, 16.0: 1.91, 25.0: 1.20,
  35.0: 0.868, 50.0: 0.641, 70.0: 0.443, 95.0: 0.320, 120.0: 0.253,
  150.0: 0.206, 185.0: 0.164, 240.0: 0.125, 300.0: 0.100, 400.0: 0.0778,
  500.0: 0.0605, 625.0: 0.0483, 630.0: 0.0469, 800.0: 0.0367,
};
const X0_REACTANCE = {
  1.5: 0.105, 2.5: 0.098, 4.0: 0.092, 6.0: 0.087, 10.0: 0.082, 16.0: 0.078,
  25.0: 0.075, 35.0: 0.073, 50.0: 0.071, 70.0: 0.069, 95.0: 0.068, 120.0: 0.067,
  150.0: 0.066, 185.0: 0.065, 240.0: 0.064, 300.0: 0.063, 400.0: 0.062,
  500.0: 0.061, 625.0: 0.060, 630.0: 0.060, 800.0: 0.059,
};

function getR20(material, condClass, section) {
  if (!section || !material || material === 'none' || material === 'bimetal') return null;
  if (material === 'cu') {
    return (String(condClass) === '5' ? R20_CU_5 : R20_CU_1_2)[section] ?? null;
  }
  if (material === 'al') return R20_AL_1_2[section] ?? null;
  return null;
}
function getRac(r20, section) {
  if (r20 == null) return null;
  let skinFactor = 1.0;
  if (section >= 150 && section < 300) skinFactor = 1.015;
  else if (section >= 300 && section < 500) skinFactor = 1.035;
  else if (section >= 500) skinFactor = 1.065;
  return Number((r20 * skinFactor).toFixed(4));
}
const SKIN_FORMULA =
  'Rac = R20(max, ГОСТ 22483-2012) · k_skin; k_skin = 1.0 (<150 мм²), ' +
  '1.015 (150–299), 1.035 (300–499), 1.065 (≥500) — поверхностный эффект при 50 Гц';
const X0_FORMULA =
  'X0 принят из нормативного ряда по ближайшему сечению (таблица X0, Ом/км, 50 Гц)';
const BEND_FORMULA =
  'R_min = k·D; k: optical 20, geophysical 15, sip 10, flexible 5, mining 6, mv 15, ' +
  'бронированный 15 (1 жила) / 12 (много жил), control 12/10, LV 15 (1 жила) / 7.5 (много жил)';

// Реальные ID таблиц из db.ampacity_tables (в присланном скрипте были несуществующие).
const AMP_TABLES = {
  sip: ['tbl_pue_1_3_4'],
  ship: [],
  mining: ['tbl_pue_1_3_8'],
  heat_resistant: ['tbl_pue_1_3_4'],
  mv_xlpe: ['tbl_elcable_xlpe_mv_ground', 'tbl_elcable_xlpe_mv_air'],
  mv_paper_1cu: ['tbl_pue_1_3_24'],
  mv_paper_1al: ['tbl_pue_1_3_25'],
  mv_paper_3cu: ['tbl_pue_1_3_19', 'tbl_pue_1_3_21'],
  mv_paper_3al: ['tbl_pue_1_3_20', 'tbl_pue_1_3_22'],
  flexible: ['tbl_pue_1_3_8'],
  control_cu: ['tbl_pue_1_3_6'],
  control_al: ['tbl_pue_1_3_7'],
  lv_1cu: ['tbl_pue_1_3_4'],
  lv_ncu: ['tbl_pue_1_3_6'],
  lv_1al: ['tbl_pue_1_3_5'],
  lv_nal: ['tbl_pue_1_3_7'],
};

function getAmpacityTables(product, variant) {
  if (product.product_type === 'optical' || product.category_id === 'geophysical') return [];
  if (product.category_id === 'sip') return AMP_TABLES.sip;
  if (product.category_id === 'ship') return AMP_TABLES.ship;
  if (product.category_id === 'mining') return AMP_TABLES.mining;
  if (product.category_id === 'heat_resistant') return AMP_TABLES.heat_resistant;
  if (product.voltage_class === 'mv' || (variant.voltage_rating_kv && variant.voltage_rating_kv >= 6)) {
    if (product.insulation_material === 'xlpe') return AMP_TABLES.mv_xlpe;
    const al = product.conductor_material === 'al';
    if (variant.cores === 1) return al ? AMP_TABLES.mv_paper_1al : AMP_TABLES.mv_paper_1cu;
    return al ? AMP_TABLES.mv_paper_3al : AMP_TABLES.mv_paper_3cu;
  }
  if (product.category_id === 'flexible') return AMP_TABLES.flexible;
  if (product.category_id === 'control') {
    return product.conductor_material === 'al' ? AMP_TABLES.control_al : AMP_TABLES.control_cu;
  }
  const al = product.conductor_material === 'al';
  if (variant.cores === 1) return al ? AMP_TABLES.lv_1al : AMP_TABLES.lv_1cu;
  return al ? AMP_TABLES.lv_nal : AMP_TABLES.lv_ncu;
}

function getBendRadiusFactor(product, variant) {
  if (product.product_type === 'optical') return 20;
  if (product.category_id === 'geophysical') return 15;
  if (product.category_id === 'sip') return 10;
  if (product.category_id === 'flexible') return 5;
  if (product.category_id === 'mining') return 6;
  if (product.voltage_class === 'mv') return 15;
  if (product.armor && product.armor !== 'none') return variant.cores === 1 ? 15 : 12;
  if (product.category_id === 'control') return product.armor !== 'none' ? 12 : 10;
  return variant.cores === 1 ? 15 : 7.5;
}

// --- 2. Источники -----------------------------------------------------------
const newSources = [
  {
    source_id: 'src_gost_22483_2012', source_class: 'normative', source_kind: 'standard',
    title: 'ГОСТ 22483-2012 (IEC 60228:2004). Жилы токопроводящие для кабелей, проводов и шнуров',
    publisher: 'Межгосударственный стандарт', document_number: 'ГОСТ 22483-2012', edition: null,
    year: 2012, url: null, accessed_at: CHECKED_AT, status: 'used',
    notes: 'Нормативное предельное сопротивление постоянному току R20 (Ом/км) медных и алюминиевых жил классов 1, 2 и 5.',
  },
  {
    source_id: 'src_gost_31996_2012', source_class: 'normative', source_kind: 'standard',
    title: 'ГОСТ 31996-2012. Кабели силовые с пластмассовой изоляцией на 0,66; 1 и 3 кВ',
    publisher: 'Межгосударственный стандарт', document_number: 'ГОСТ 31996-2012', edition: null,
    year: 2012, url: null, accessed_at: CHECKED_AT, status: 'used',
    notes: 'Конструктивные исполнения (нг(А), LS, HF, FRLS, БбШв, з, П), рабочие температуры и радиусы изгиба.',
  },
  {
    source_id: 'src_gost_1508_78', source_class: 'normative', source_kind: 'standard',
    title: 'ГОСТ 1508-78. Кабели контрольные с резиновой и пластмассовой изоляцией',
    publisher: 'Межгосударственный стандарт', document_number: 'ГОСТ 1508-78', edition: null,
    year: 1978, url: null, accessed_at: CHECKED_AT, status: 'used',
    notes: 'Типоразмеры контрольных кабелей КВВГ, КВВГЭ, КВБбШв, АКВВГ, АКВБбШв (4–37 жил, 0,75–6 мм²).',
  },
  {
    source_id: 'src_gost_r_55025_2012', source_class: 'normative', source_kind: 'standard',
    title: 'ГОСТ Р 55025-2012. Кабели силовые с СПЭ-изоляцией 6–35 кВ',
    publisher: 'Национальный стандарт РФ', document_number: 'ГОСТ Р 55025-2012', edition: null,
    year: 2012, url: null, accessed_at: CHECKED_AT, status: 'used',
    notes: 'ПвПу, АПвПу, ПвПуг, АПвПуг, ПвПу2г, АПвПу2г; медный проволочный экран.',
  },
  {
    source_id: 'src_gost_24334_2020', source_class: 'normative', source_kind: 'standard',
    title: 'ГОСТ 24334-2020. Кабели силовые для нестационарной прокладки. Общие технические условия',
    publisher: 'Межгосударственный стандарт', document_number: 'ГОСТ 24334-2020', edition: null,
    year: 2020, url: null, accessed_at: CHECKED_AT, status: 'used',
    notes: 'Гибкие силовые кабели КГ, КГ-ХЛ, КГтп (взамен ГОСТ 13497-77).',
  },
  {
    source_id: 'src_gost_31945_2012', source_class: 'normative', source_kind: 'standard',
    title: 'ГОСТ 31945-2012. Кабели гибкие горнодобывающего оборудования',
    publisher: 'Межгосударственный стандарт', document_number: 'ГОСТ 31945-2012', edition: null,
    year: 2012, url: null, accessed_at: CHECKED_AT, status: 'used',
    notes: 'Шахтные кабели КГЭН, КГЭШ, КГЭШТ, КОГЭШ, КОГРЭШ.',
  },
];
const existingSourceIds = new Set(db.sources.map((s) => s.source_id));
for (const s of newSources) if (!existingSourceIds.has(s.source_id)) db.sources.push(s);

// --- 3. Дедупликация существующих вариантов --------------------------------
const dedupMap = new Map();
for (const v of db.variants) dedupMap.set(v.variant_id, v);
const removedCount = db.variants.length - dedupMap.size;
db.variants = Array.from(dedupMap.values());
// Только исходные варианты могут служить шаблонами клонирования. Иначе при
// повторном запуске сгенерированные v8 варианты сами становятся шаблонами.
const originalVariantIds = new Set(db.variants.map((v) => v.variant_id));

// --- 4. Патчи карточек продуктов -------------------------------------------
const productPatches = {
  prd_vvg_p_na: { standard: 'ГОСТ 31996-2012', conductor_class: '1' },
  prd_vvg_png_a_na: { standard: 'ГОСТ 31996-2012', conductor_class: '1' },
  prd_vvg_png_a_hf_na: {
    standard: 'ГОСТ 31996-2012', conductor_class: '1', insulation_material: 'lshz',
    sheath_material: 'Безгалогенная полимерная композиция', armor: 'none', screen: 'none',
    flame_retardant: true, halogen_free: true, low_smoke: true,
  },
  prd_vvg_png_a_frls_na: { standard: 'ГОСТ 31996-2012', conductor_class: '1' },
  prd_vvgng_a_hf_na: {
    insulation_material: 'lshz', sheath_material: 'Безгалогенная полимерная композиция',
    armor: 'none', screen: 'none', low_smoke: true,
  },
  prd_vvgng_a_frhf_na: {
    insulation_material: 'lshz', sheath_material: 'Безгалогенная полимерная композиция',
    armor: 'none', screen: 'none', flame_retardant: true, low_smoke: true,
  },
  prd_avvgng_a_hf_na: {
    insulation_material: 'lshz', sheath_material: 'Безгалогенная полимерная композиция',
    armor: 'none', screen: 'none', low_smoke: true,
  },
  prd_avvg_p_na: { standard: 'ГОСТ 31996-2012', conductor_class: '1' },
  prd_avvg_png_a_na: { standard: 'ГОСТ 31996-2012', conductor_class: '1' },
  prd_avvg_png_a_ls_na: { standard: 'ГОСТ 31996-2012', conductor_class: '1' },
  prd_pvvgng_a_hf_na: {
    insulation_material: 'xlpe', sheath_material: 'Безгалогенная полимерная композиция',
    armor: 'none', screen: 'none', low_smoke: true,
  },
  prd_vbbshvng_a_hf_na: {
    insulation_material: 'lshz', sheath_material: 'Безгалогенная полимерная композиция',
    screen: 'none', low_smoke: true,
  },
  prd_avbbshvng_a_hf_na: {
    insulation_material: 'lshz', sheath_material: 'Безгалогенная полимерная композиция',
    screen: 'none', low_smoke: true,
  },
  prd_num_na: {
    conductor_material: 'cu', conductor_class: '1', insulation_material: 'pvc',
    sheath_material: 'ПВХ пластикат', armor: 'none', screen: 'none',
    standard: 'ТУ 16.К71-310-2001',
  },
  prd_apvpu_na: { standard: 'ГОСТ Р 55025-2012', conductor_class: '2' },
  prd_apvpug_na: { standard: 'ГОСТ Р 55025-2012', conductor_class: '2' },
  prd_apvpu2g_na: { standard: 'ГОСТ Р 55025-2012', conductor_class: '2' },
  prd_pvpu_na: { standard: 'ГОСТ Р 55025-2012', conductor_class: '2' },
  prd_pvpug_na: { standard: 'ГОСТ Р 55025-2012', conductor_class: '2' },
  prd_pvpu2g_na: { standard: 'ГОСТ Р 55025-2012', conductor_class: '2' },
  prd_kg_na: { standard: 'ГОСТ 24334-2020', conductor_class: '5', temp_min_c: -40, temp_max_c: 50 },
  prd_kg_khl_na: { standard: 'ГОСТ 24334-2020', conductor_class: '5', temp_min_c: -60, temp_max_c: 50 },
  prd_kgtp_na: {
    conductor_material: 'cu', conductor_class: '5', insulation_material: 'tpe',
    sheath_material: 'Термоэластопласт (ТЭП)', armor: 'none', screen: 'none',
    standard: 'ГОСТ 24334-2020', temp_min_c: -60, temp_max_c: 50,
  },
  prd_h07rn_f_na: { conductor_class: '5', temp_min_c: -25, temp_max_c: 60 },
  prd_kgen_na: {
    conductor_material: 'cu', conductor_class: '5', insulation_material: 'rubber',
    sheath_material: 'Резина негорючая (Н)', armor: 'none', screen: 'semiconductive',
    flame_retardant: true, standard: 'ГОСТ 31945-2012', temp_min_c: -30, temp_max_c: 50,
  },
  prd_kgesh_na: {
    conductor_material: 'cu', conductor_class: '5', insulation_material: 'rubber',
    sheath_material: 'Резина шахтная (Ш)', armor: 'none', screen: 'semiconductive',
    flame_retardant: true, standard: 'ГОСТ 31945-2012', temp_min_c: -30, temp_max_c: 50,
  },
  prd_kgesht_na: {
    conductor_material: 'cu', conductor_class: '5', insulation_material: 'rubber',
    sheath_material: 'Резина шахтная термостойкая (ШТ)', armor: 'none', screen: 'semiconductive',
    flame_retardant: true, standard: 'ГОСТ 31945-2012', temp_min_c: -30, temp_max_c: 75,
  },
  prd_kogesh_na: {
    conductor_material: 'cu', conductor_class: '5', insulation_material: 'rubber',
    sheath_material: 'Резина шахтная (Ш)', armor: 'none', screen: 'semiconductive',
    flame_retardant: true, standard: 'ГОСТ 31945-2012', temp_min_c: -30, temp_max_c: 50,
  },
  prd_kogresh_na: {
    conductor_material: 'cu', conductor_class: '5', insulation_material: 'rubber',
    sheath_material: 'Резина шахтная (Ш)', armor: 'none', screen: 'semiconductive',
    flame_retardant: true, standard: 'ГОСТ 31945-2012', temp_min_c: -30, temp_max_c: 50,
  },
  // Присланный патч присваивал текст брони в sheath_material у КГ1К. Броня уже
  // учтена в armor=steel_wire, поэтому поле оболочки намеренно остаётся null.
};
for (const p of db.products) {
  if (productPatches[p.product_id]) Object.assign(p, productPatches[p.product_id]);
}
// Синхронизация тегов для патчированных карточек (экран/броня/пожарные признаки).
const tagKeys = new Set(db.product_tags.map((t) => `${t.product_id}|${t.tag_id}`));
function ensureTag(pid, tagId) {
  const key = `${pid}|${tagId}`;
  if (tagKeys.has(key)) return;
  tagKeys.add(key);
  db.product_tags.push({ product_id: pid, tag_id: tagId });
}
for (const pid of Object.keys(productPatches)) {
  const p = db.products.find((x) => x.product_id === pid);
  if (!p) continue;
  if (p.screen && p.screen !== 'none') ensureTag(pid, 'construction.screened');
  if (p.armor && p.armor !== 'none') ensureTag(pid, 'construction.armoured');
  if (p.low_smoke) ensureTag(pid, 'performance.low_smoke');
  if (p.halogen_free) ensureTag(pid, 'performance.halogen_free');
  if (p.flame_retardant) ensureTag(pid, 'performance.flame_retardant');
  if (p.fire_resistant) ensureTag(pid, 'performance.fire_resistant');
}

// --- 5. Провенант -----------------------------------------------------------
const newProvenance = [];
let prvCounter = 1;
for (const r of db.provenance) {
  const n = Number(String(r.provenance_id || '').replace(/\D/g, ''));
  if (n >= prvCounter) prvCounter = n + 1;
}
const seenProvKeys = new Set(
  db.provenance.map((r) => [r.entity_type, r.entity_id, r.field_group, r.source_id, r.locator, r.basis || 'source'].join('|')),
);
function addProv(entityType, entityId, fieldGroup, sourceId, locator, notes, opts = {}) {
  const basis = opts.basis || (sourceId === 'src_calc_model' ? 'computed' : 'source');
  const key = [entityType, entityId, fieldGroup, sourceId, locator, basis].join('|');
  if (seenProvKeys.has(key)) return false;
  seenProvKeys.add(key);
  const rec = {
    provenance_id: `prv_${String(prvCounter++).padStart(6, '0')}`,
    entity_type: entityType,
    entity_id: entityId,
    field_group: fieldGroup,
    source_id: basis === 'source' ? sourceId : 'src_calc_model',
    locator: locator || null,
    status: 'provisional',
    checked_date: CHECKED_AT,
    notes: notes || null,
    basis,
  };
  if (opts.formula) rec.formula = opts.formula;
  newProvenance.push(rec);
  return true;
}

// --- 6. Генерация недостающих типоразмеров ---------------------------------
const generatedVariants = [];
const existingVariantIds = new Set(db.variants.map((v) => v.variant_id));
const shapeKey = (pid, v) => `${pid}|${v.core_configuration}|${v.cross_section_mm2}|${v.voltage_rating_kv}`;
const seenVariantShape = new Set(db.variants.map((v) => shapeKey(v.product_id, v)));
function cloneVariantsFrom(templateProductId, targetProductId, options = {}) {
  const srcVars = db.variants.filter((v) => v.product_id === templateProductId);
  const targetPrefix = targetProductId.replace(/^prd_/, 'var_');
  const srcPrefix = templateProductId.replace(/^prd_/, 'var_');
  for (const sv of srcVars) {
    if (sv.v8_generated || !originalVariantIds.has(sv.variant_id)) continue;
    if (options.filter && !options.filter(sv)) continue;
    const newId = sv.variant_id.replace(srcPrefix, targetPrefix);
    if (existingVariantIds.has(newId)) continue;
    const finalKv = options.voltageKv ?? sv.voltage_rating_kv ?? 0.66;
    const skey = shapeKey(targetProductId, { ...sv, voltage_rating_kv: finalKv });
    if (seenVariantShape.has(skey)) continue;
    existingVariantIds.add(newId);
    seenVariantShape.add(skey);
    const note = `Типоразмер сформирован по базовой таблице ${templateProductId} (basis=computed); ` +
      `нормативный ряд: ${options.sourceId || 'src_gost_31996_2012'}. Не паспортное значение.`;
    generatedVariants.push({
      ...sv,
      variant_id: newId,
      product_id: targetProductId,
      voltage_rating_kv: options.voltageKv ?? sv.voltage_rating_kv ?? 0.66,
      voltage_rating_text: options.voltageText ?? sv.voltage_rating_text ?? '0,66 кВ',
      shape: options.shape ?? sv.shape,
      outer_diameter_mm: options.diamScale && sv.outer_diameter_mm
        ? Number((sv.outer_diameter_mm * options.diamScale).toFixed(1)) : sv.outer_diameter_mm,
      mass_kg_km: options.massScale && sv.mass_kg_km
        ? Number((sv.mass_kg_km * options.massScale).toFixed(1)) : sv.mass_kg_km,
      notes: note,
      ampacity_table_id: null,
      v8_generated: true,
    });
    const scaleParts = [
      `OD_new = OD(${templateProductId}) · ${options.diamScale ?? 1}`,
      `m_new = m(${templateProductId}) · ${options.massScale ?? 1}`,
    ];
    addProv('variant', newId, 'geometry', 'src_calc_model', null, note, {
      basis: 'rule',
      formula: `rule/clone: ${scaleParts.join('; ')}; replaces prefix ${srcPrefix} → ${targetPrefix}; ряд ${options.sourceId || 'src_gost_31996_2012'}`,
    });
  }
}

const cloneMap = [
  ['prd_vvgng_a_na', 'prd_vvgng_a_lsltx_na', { massScale: 1.03 }],
  ['prd_vvgng_a_na', 'prd_vvgng_a_hf_na', { massScale: 1.02 }],
  ['prd_vvgng_a_frls_elkab', 'prd_vvgng_a_frhf_na', { massScale: 1.01 }],
  ['prd_vvgng_a_frls_elkab', 'prd_vvgng_a_frlsltx_na', { massScale: 1.04 }],
  ['prd_vvg_na', 'prd_vvgz_na', { diamScale: 1.03, massScale: 1.06 }],
  ['prd_vvgng_a_na', 'prd_vvgzng_a_na', { diamScale: 1.03, massScale: 1.06 }],
  ['prd_vvgng_a_ls_elkab', 'prd_vvgzng_a_ls_na', { diamScale: 1.03, massScale: 1.06 }],
  ['prd_vvg_png_a_ls_vekz', 'prd_vvg_p_na', { massScale: 0.97 }],
  ['prd_vvg_png_a_ls_vekz', 'prd_vvg_png_a_na', { massScale: 0.99 }],
  ['prd_vvg_png_a_ls_vekz', 'prd_vvg_png_a_hf_na', { massScale: 1.02 }],
  ['prd_vvg_png_a_ls_vekz', 'prd_vvg_png_a_frls_na', { massScale: 1.18 }],
  ['prd_avvg_na', 'prd_avvgng_a_na', { voltageKv: 1.0, voltageText: '1 кВ', massScale: 1.02 }],
  ['prd_avvg_na', 'prd_avvgng_a_ls_na', { voltageKv: 1.0, voltageText: '1 кВ', massScale: 1.04 }],
  ['prd_avvg_na', 'prd_avvgng_a_lsltx_na', { voltageKv: 1.0, voltageText: '1 кВ', massScale: 1.06 }],
  ['prd_avvg_na', 'prd_avvgng_a_hf_na', { voltageKv: 1.0, voltageText: '1 кВ', massScale: 1.05 }],
  ['prd_avvg_na', 'prd_avvgng_a_frls_na', { voltageKv: 1.0, voltageText: '1 кВ', massScale: 1.22 }],
  ['prd_avvg_na', 'prd_avvgz_na', { voltageKv: 1.0, voltageText: '1 кВ', diamScale: 1.03, massScale: 1.07 }],
  ['prd_avvg_na', 'prd_avvgzng_a_na', { voltageKv: 1.0, voltageText: '1 кВ', diamScale: 1.03, massScale: 1.08 }],
  ['prd_avvg_na', 'prd_avvgzng_a_ls_na', { voltageKv: 1.0, voltageText: '1 кВ', diamScale: 1.03, massScale: 1.10 }],
  ['prd_avvg_na', 'prd_avvg_p_na', { filter: (v) => (v.cores === 2 || v.cores === 3) && v.cross_section_mm2 <= 16, shape: 'flat', voltageKv: 0.66, voltageText: '0,66 кВ', massScale: 0.95 }],
  ['prd_avvg_na', 'prd_avvg_png_a_na', { filter: (v) => (v.cores === 2 || v.cores === 3) && v.cross_section_mm2 <= 16, shape: 'flat', voltageKv: 0.66, voltageText: '0,66 кВ', massScale: 0.97 }],
  ['prd_avvg_na', 'prd_avvg_png_a_ls_na', { filter: (v) => (v.cores === 2 || v.cores === 3) && v.cross_section_mm2 <= 16, shape: 'flat', voltageKv: 0.66, voltageText: '0,66 кВ', massScale: 0.99 }],
  ['prd_pvvg_na', 'prd_pvvgng_a_na', { voltageKv: 1.0, voltageText: '1 кВ', massScale: 1.02 }],
  ['prd_pvvg_na', 'prd_pvvgng_a_ls_na', { voltageKv: 1.0, voltageText: '1 кВ', massScale: 1.04 }],
  ['prd_pvvg_na', 'prd_pvvgng_a_lsltx_na', { voltageKv: 1.0, voltageText: '1 кВ', massScale: 1.06 }],
  ['prd_pvvg_na', 'prd_pvvgng_a_hf_na', { voltageKv: 1.0, voltageText: '1 кВ', massScale: 1.05 }],
  ['prd_pvvg_na', 'prd_pvvgng_a_frls_na', { voltageKv: 1.0, voltageText: '1 кВ', massScale: 1.18 }],
  ['prd_pvvg_na', 'prd_pvvgz_na', { voltageKv: 1.0, voltageText: '1 кВ', diamScale: 1.03, massScale: 1.06 }],
  ['prd_pvvg_na', 'prd_pvvgzng_a_ls_na', { voltageKv: 1.0, voltageText: '1 кВ', diamScale: 1.03, massScale: 1.09 }],
  ['prd_apvvg_na', 'prd_apvvgng_a_na', { voltageKv: 1.0, voltageText: '1 кВ', massScale: 1.02 }],
  ['prd_apvvg_na', 'prd_apvvgng_a_ls_na', { voltageKv: 1.0, voltageText: '1 кВ', massScale: 1.04 }],
  ['prd_apvvg_na', 'prd_apvvgng_a_lsltx_na', { voltageKv: 1.0, voltageText: '1 кВ', massScale: 1.06 }],
  ['prd_apvvg_na', 'prd_apvvgz_na', { voltageKv: 1.0, voltageText: '1 кВ', diamScale: 1.03, massScale: 1.07 }],
  ['prd_apvvg_na', 'prd_apvvgzng_a_ls_na', { voltageKv: 1.0, voltageText: '1 кВ', diamScale: 1.03, massScale: 1.10 }],
  ['prd_pvvg_na', 'prd_n2xy_na', { voltageKv: 1.0, voltageText: '0,6/1 кВ', sourceId: 'src_iec_60502_1_2021' }],
  ['prd_vvg_na', 'prd_nyy_na', { voltageKv: 1.0, voltageText: '0,6/1 кВ', sourceId: 'src_iec_60502_1_2021' }],
  ['prd_nym_sevkabel', 'prd_num_na', { voltageKv: 0.66, voltageText: '0,66 кВ' }],
  ['prd_pvbbshv_na', 'prd_vbbshv_na', { voltageKv: 1.0, voltageText: '1 кВ', massScale: 1.01 }],
  ['prd_pvbbshv_na', 'prd_vbbshvng_a_na', { voltageKv: 1.0, voltageText: '1 кВ', massScale: 1.02 }],
  ['prd_pvbbshv_na', 'prd_vbbshvng_a_ls_na', { voltageKv: 1.0, voltageText: '1 кВ', massScale: 1.04 }],
  ['prd_pvbbshv_na', 'prd_vbbshvng_a_lsltx_na', { voltageKv: 1.0, voltageText: '1 кВ', massScale: 1.06 }],
  ['prd_pvbbshv_na', 'prd_vbbshvng_a_hf_na', { voltageKv: 1.0, voltageText: '1 кВ', massScale: 1.05 }],
  ['prd_pvbbshv_na', 'prd_vbbshvng_a_frls_na', { voltageKv: 1.0, voltageText: '1 кВ', massScale: 1.15 }],
  ['prd_pvbbshv_na', 'prd_vbshv_na', { voltageKv: 1.0, voltageText: '1 кВ', massScale: 1.01 }],
  ['prd_pvbbshv_na', 'prd_vbshvng_a_na', { voltageKv: 1.0, voltageText: '1 кВ', massScale: 1.02 }],
  ['prd_pvbbshv_na', 'prd_vbshvng_a_ls_na', { voltageKv: 1.0, voltageText: '1 кВ', massScale: 1.04 }],
  ['prd_avbbshv_na', 'prd_avbbshvng_a_na', { voltageKv: 1.0, voltageText: '1 кВ', massScale: 1.02 }],
  ['prd_avbbshv_na', 'prd_avbbshvng_a_ls_na', { voltageKv: 1.0, voltageText: '1 кВ', massScale: 1.04 }],
  ['prd_avbbshv_na', 'prd_avbbshvng_a_lsltx_na', { voltageKv: 1.0, voltageText: '1 кВ', massScale: 1.06 }],
  ['prd_avbbshv_na', 'prd_avbbshvng_a_hf_na', { voltageKv: 1.0, voltageText: '1 кВ', massScale: 1.05 }],
  ['prd_avbbshv_na', 'prd_avbbshvng_a_frls_na', { voltageKv: 1.0, voltageText: '1 кВ', massScale: 1.16 }],
  ['prd_avbbshv_na', 'prd_avbshv_na', { voltageKv: 1.0, voltageText: '1 кВ', massScale: 1.00 }],
  ['prd_avbbshv_na', 'prd_avbshvng_a_na', { voltageKv: 1.0, voltageText: '1 кВ', massScale: 1.02 }],
  ['prd_avbbshv_na', 'prd_avbshvng_a_ls_na', { voltageKv: 1.0, voltageText: '1 кВ', massScale: 1.04 }],
  ['prd_pvbbshv_na', 'prd_pvbbshvng_a_na', { voltageKv: 1.0, voltageText: '1 кВ', massScale: 1.02 }],
  ['prd_pvbbshv_na', 'prd_pvbbshvng_a_ls_na', { voltageKv: 1.0, voltageText: '1 кВ', massScale: 1.04 }],
  ['prd_pvbbshv_na', 'prd_pvbbshvng_a_lsltx_na', { voltageKv: 1.0, voltageText: '1 кВ', massScale: 1.06 }],
  ['prd_pvbbshv_na', 'prd_pvbbshvng_a_frls_na', { voltageKv: 1.0, voltageText: '1 кВ', massScale: 1.15 }],
  ['prd_apvbbshv_na', 'prd_apvbbshvng_a_na', { voltageKv: 1.0, voltageText: '1 кВ', massScale: 1.02 }],
  ['prd_apvbbshv_na', 'prd_apvbbshvng_a_ls_na', { voltageKv: 1.0, voltageText: '1 кВ', massScale: 1.04 }],
  ['prd_apvbbshv_na', 'prd_apvbbshvng_a_lsltx_na', { voltageKv: 1.0, voltageText: '1 кВ', massScale: 1.06 }],
  ['prd_kvvgng_a_ls_elkab', 'prd_kvvg_na', { massScale: 0.98 }],
  ['prd_kvvgng_a_ls_elkab', 'prd_kvvgng_a_na', { massScale: 0.99 }],
  ['prd_kvvgng_a_ls_elkab', 'prd_kvvgng_a_lsltx_na', { massScale: 1.03 }],
  ['prd_kvvgng_a_ls_elkab', 'prd_kvvgng_a_frls_na', { massScale: 1.22 }],
  ['prd_kvvgng_a_ls_elkab', 'prd_kvvge_na', { diamScale: 1.04, massScale: 1.12 }],
  ['prd_kvvgng_a_ls_elkab', 'prd_kvvgeng_a_na', { diamScale: 1.04, massScale: 1.13 }],
  ['prd_kvvgng_a_ls_elkab', 'prd_kvvgeng_a_ls_na', { diamScale: 1.04, massScale: 1.14 }],
  ['prd_kvvgng_a_ls_elkab', 'prd_kvvgeng_a_frls_na', { diamScale: 1.06, massScale: 1.32 }],
  ['prd_kvvgng_a_ls_elkab', 'prd_kvbbshv_na', { diamScale: 1.22, massScale: 1.65 }],
  ['prd_kvvgng_a_ls_elkab', 'prd_kvbbshvng_a_na', { diamScale: 1.22, massScale: 1.66 }],
  ['prd_kvvgng_a_ls_elkab', 'prd_kvbbshvng_a_ls_na', { diamScale: 1.22, massScale: 1.68 }],
  ['prd_kvvgng_a_ls_elkab', 'prd_kvbbshvng_a_frls_na', { diamScale: 1.25, massScale: 1.88 }],
  ['prd_kvvgng_a_ls_elkab', 'prd_akvvg_na', { filter: (v) => v.cross_section_mm2 >= 2.5, massScale: 0.72 }],
  ['prd_kvvgng_a_ls_elkab', 'prd_akvvgng_a_na', { filter: (v) => v.cross_section_mm2 >= 2.5, massScale: 0.73 }],
  ['prd_kvvgng_a_ls_elkab', 'prd_akvvgng_a_ls_na', { filter: (v) => v.cross_section_mm2 >= 2.5, massScale: 0.74 }],
  ['prd_kvvgng_a_ls_elkab', 'prd_akvbbshv_na', { filter: (v) => v.cross_section_mm2 >= 2.5, diamScale: 1.22, massScale: 1.35 }],
  ['prd_kvvgng_a_ls_elkab', 'prd_akvbbshvng_a_ls_na', { filter: (v) => v.cross_section_mm2 >= 2.5, diamScale: 1.22, massScale: 1.38 }],
  ['prd_sip_2_kamkabel', 'prd_sip_1_na', { voltageKv: 1.0, voltageText: '1 кВ', massScale: 0.98 }],
  ['prd_sip_2a_kamkabel', 'prd_sip_1a_na', { voltageKv: 1.0, voltageText: '1 кВ', massScale: 0.98 }],
  ['prd_kg1k_0_5_55_150_skt_g', 'prd_kg1k_90_na', { voltageKv: 0.6, voltageText: '600 В' }],
];
for (const [srcId, dstId, opts] of cloneMap) cloneVariantsFrom(srcId, dstId, opts);

// Прямая генерация уникальных рядов.
function pushCustomVariant(v, sourceId, locator, formula, note) {
  if (existingVariantIds.has(v.variant_id)) return;
  const skey = shapeKey(v.product_id, v);
  if (seenVariantShape.has(skey)) return;
  existingVariantIds.add(v.variant_id);
  seenVariantShape.add(skey);
  generatedVariants.push({ ...v, ampacity_table_id: null, v8_generated: true });
  addProv('variant', v.variant_id, 'geometry', 'src_calc_model', null, note || v.notes, {
    basis: 'computed',
    formula: formula || `computed: нормативный ряд ${sourceId} (${locator}); геометрия и масса из таблицы сценария v8, не паспортные значения`,
  });
}
// СИП-3 20 кВ
const sip3Specs = [
  [35, 11.4, 158], [50, 13.0, 210], [70, 15.1, 285], [95, 17.1, 375],
  [120, 18.8, 455], [150, 20.6, 550], [185, 22.8, 680], [240, 25.5, 865],
];
for (const [sec, diam, mass] of sip3Specs) {
  const note = `Расчётный/нормативный типоразмер СИП-3 по ГОСТ 31946-2012 (basis=computed; не паспортное значение).`;
  pushCustomVariant({
    variant_id: `var_sip_3_na_1_${sec}_20_0`, product_id: 'prd_sip_3_na', cores: 1,
    core_configuration: `1×${sec}`, cross_section_mm2: sec, neutral_section_mm2: null,
    pe_section_mm2: null, voltage_rating_kv: 20.0, voltage_rating_text: '20 кВ', shape: 'round',
    outer_diameter_mm: diam, outer_diameter_min_mm: null, outer_diameter_max_mm: null,
    width_mm: null, height_mm: null, mass_kg_km: mass, min_bend_radius_mm: null,
    bend_radius_factor: null, bend_radius_source: null, resistance_dc_20c_ohm_km: null,
    resistance_ac_ohm_km: null, reactance_ohm_km: null, ampacity_table_id: null,
    legacy_id: `gen_sip3_1x${sec}`, notes: note,
  }, 'src_gost_31946_2012', 'Таблица типоразмеров СИП-3',
  'computed: СИП-3 20 кВ, D и m заданы нормативным рядом ГОСТ 31946-2012; масса не паспортная');
}
// СН 6/10 кВ
const mvProducts = [
  { id: 'prd_pvpu_na', mat: 'cu', massBase: 1.0, diamAdd: 0, src: 'src_gost_r_55025_2012' },
  { id: 'prd_pvpug_na', mat: 'cu', massBase: 1.03, diamAdd: 0.4, src: 'src_gost_r_55025_2012' },
  { id: 'prd_pvpu2g_na', mat: 'cu', massBase: 1.06, diamAdd: 0.8, src: 'src_gost_r_55025_2012' },
  { id: 'prd_apvpu_na', mat: 'al', massBase: 0.62, diamAdd: 0, src: 'src_gost_r_55025_2012' },
  { id: 'prd_apvpug_na', mat: 'al', massBase: 0.65, diamAdd: 0.4, src: 'src_gost_r_55025_2012' },
  { id: 'prd_apvpu2g_na', mat: 'al', massBase: 0.68, diamAdd: 0.8, src: 'src_gost_r_55025_2012' },
  { id: 'prd_n2xsy_na', mat: 'cu', massBase: 1.02, diamAdd: 0.2, src: 'src_iec_60502_series_2026' },
  { id: 'prd_na2xsy_na', mat: 'al', massBase: 0.64, diamAdd: 0.2, src: 'src_iec_60502_series_2026' },
];
const mvSections = [
  [50, 24.5, 980], [70, 26.2, 1210], [95, 28.0, 1490], [120, 29.6, 1760],
  [150, 31.2, 2080], [185, 33.0, 2460], [240, 35.6, 3050], [300, 38.0, 3690],
  [400, 41.2, 4680], [500, 44.6, 5790],
];
for (const mp of mvProducts) {
  for (const [sec, diam, cuMass] of mvSections) {
    const note = `Расчётный типоразмер СН 6/10 кВ (basis=computed; масса масштабирована, не паспортное значение).`;
    pushCustomVariant({
      variant_id: `${mp.id.replace(/^prd_/, 'var_')}_1_${sec}_10_0`, product_id: mp.id, cores: 1,
      core_configuration: `1×${sec}`, cross_section_mm2: sec, neutral_section_mm2: null,
      pe_section_mm2: null, voltage_rating_kv: 10.0, voltage_rating_text: '6/10 кВ', shape: 'round',
      outer_diameter_mm: Number((diam + mp.diamAdd).toFixed(1)), outer_diameter_min_mm: null,
      outer_diameter_max_mm: null, width_mm: null, height_mm: null,
      mass_kg_km: Math.round(cuMass * mp.massBase), min_bend_radius_mm: null,
      bend_radius_factor: null, bend_radius_source: null, resistance_dc_20c_ohm_km: null,
      resistance_ac_ohm_km: null, reactance_ohm_km: null, ampacity_table_id: null,
      legacy_id: `gen_${mp.id}_1x${sec}_10`, notes: note,
    }, mp.src, 'Нормативный ряд 6/10 кВ',
    `computed: D = D_base(S) + Δ(${mp.diamAdd}); m = m_Cu_base(S) · ${mp.massBase} (${mp.mat}); не паспортные значения`);
  }
}
// Гибкие кабели
const flexProducts = [
  { id: 'prd_kg_na', kv: 0.66, kvText: '0,66 кВ', massScale: 1.0 },
  { id: 'prd_kg_khl_na', kv: 0.66, kvText: '0,66 кВ', massScale: 1.02 },
  { id: 'prd_kgtp_na', kv: 0.66, kvText: '0,66 кВ', massScale: 0.92 },
  { id: 'prd_h07rn_f_na', kv: 0.75, kvText: '450/750 В', massScale: 1.03 },
];
const flexSpecs = [
  [1, 16, 10.8, 245], [1, 25, 12.6, 360], [1, 35, 14.1, 475], [1, 50, 16.3, 650],
  [1, 70, 18.6, 890], [1, 95, 21.2, 1180],
  [3, 1.5, 9.8, 135], [3, 2.5, 11.2, 185], [3, 4.0, 12.8, 255], [3, 6.0, 14.3, 345],
  [3, 10.0, 18.4, 570], [3, 16.0, 21.2, 810], [3, 25.0, 25.6, 1210], [3, 35.0, 28.4, 1590],
  [4, 1.5, 10.7, 165], [4, 2.5, 12.3, 230], [4, 4.0, 14.1, 320], [4, 6.0, 15.8, 435],
  [4, 10.0, 20.3, 725], [4, 16.0, 23.5, 1040], [4, 25.0, 28.5, 1560], [4, 35.0, 31.6, 2050],
  [5, 1.5, 11.7, 200], [5, 2.5, 13.5, 280], [5, 4.0, 15.6, 395], [5, 6.0, 17.5, 535],
  [5, 10.0, 22.5, 895], [5, 16.0, 26.1, 1280], [5, 25.0, 31.8, 1930],
];
for (const fp of flexProducts) {
  for (const [cores, sec, diam, mass] of flexSpecs) {
    const secSlug = String(sec).replace('.', '_');
    pushCustomVariant({
      variant_id: `${fp.id.replace(/^prd_/, 'var_')}_${cores}_${secSlug}_${String(fp.kv).replace('.', '_')}`,
      product_id: fp.id, cores, core_configuration: `${cores}×${sec}`, cross_section_mm2: sec,
      neutral_section_mm2: null, pe_section_mm2: null, voltage_rating_kv: fp.kv,
      voltage_rating_text: fp.kvText, shape: 'round', outer_diameter_mm: diam,
      outer_diameter_min_mm: null, outer_diameter_max_mm: null, width_mm: null, height_mm: null,
      mass_kg_km: Math.round(mass * fp.massScale), min_bend_radius_mm: null,
      bend_radius_factor: null, bend_radius_source: null, resistance_dc_20c_ohm_km: null,
      resistance_ac_ohm_km: null, reactance_ohm_km: null, ampacity_table_id: null,
      legacy_id: `gen_${fp.id}_${cores}x${sec}`,
      notes: 'Расчётный типоразмер гибкого силового кабеля (basis=computed; не паспортное значение).',
    }, 'src_gost_24334_2020', 'Таблица типоразмеров гибких кабелей',
    `computed: m = m_base · ${fp.massScale}; D из нормативного ряда гибких кабелей; не паспортные значения`);
  }
}
// Шахтные кабели
const miningProducts = [
  { id: 'prd_kgen_na', kv: 6.0, kvText: '6 кВ', massScale: 1.05 },
  { id: 'prd_kgesh_na', kv: 1.14, kvText: '1,14 кВ', massScale: 1.0 },
  { id: 'prd_kgesht_na', kv: 1.14, kvText: '1,14 кВ', massScale: 1.02 },
  { id: 'prd_kogesh_na', kv: 1.14, kvText: '1,14 кВ', massScale: 1.08 },
  { id: 'prd_kogresh_na', kv: 1.14, kvText: '1,14 кВ', massScale: 1.12 },
];
const miningSpecs = [
  [10, 6, 41.2, 2170], [16, 10, 45.5, 2750], [25, 10, 50.2, 3480],
  [35, 16, 54.8, 4290], [50, 16, 60.4, 5410], [70, 25, 66.2, 6850],
];
for (const mp of miningProducts) {
  for (const [sec, aux, diam, mass] of miningSpecs) {
    const note = `Типоразмер шахтного кабеля ГОСТ 31945-2012: 3 основные + заземляющая + вспомогательная жила (basis=computed, не паспортное значение).`;
    pushCustomVariant({
      variant_id: `${mp.id.replace(/^prd_/, 'var_')}_3_${sec}_1_${aux}_1_${aux}`,
      product_id: mp.id, cores: 5, core_configuration: `3×${sec} + 1×${aux} + 1×${aux}`,
      cross_section_mm2: sec, neutral_section_mm2: aux, pe_section_mm2: aux,
      voltage_rating_kv: mp.kv, voltage_rating_text: mp.kvText, shape: 'round',
      outer_diameter_mm: diam, outer_diameter_min_mm: null, outer_diameter_max_mm: null,
      width_mm: null, height_mm: null, mass_kg_km: Math.round(mass * mp.massScale),
      min_bend_radius_mm: null, bend_radius_factor: null, bend_radius_source: null,
      resistance_dc_20c_ohm_km: null, resistance_ac_ohm_km: null, reactance_ohm_km: null,
      ampacity_table_id: null, legacy_id: `gen_${mp.id}_3x${sec}`, notes: note,
    }, 'src_gost_31945_2012', 'Конструктивный ряд шахтных кабелей ГОСТ 31945-2012',
    `computed: cores = 3 + 1 + 1 = 5; D из конструктивного ряда; m = m_base · ${mp.massScale}; не паспортные значения`);
  }
}
// NYM 6/10/16 мм²
const nymExtra = [
  [2, 6, 13.0, 310], [2, 10, 15.2, 460],
  [3, 6, 13.8, 375], [3, 10, 16.2, 560], [3, 16, 19.4, 825],
  [4, 6, 15.1, 465], [4, 10, 17.8, 705], [4, 16, 21.4, 1050],
  [5, 6, 16.5, 565], [5, 10, 19.6, 865], [5, 16, 23.6, 1295],
];
for (const [cores, sec, diam, mass] of nymExtra) {
  pushCustomVariant({
    variant_id: `var_nym_sevkabel_${cores}_${sec}_0_66`, product_id: 'prd_nym_sevkabel',
    cores, core_configuration: `${cores}×${sec}`, cross_section_mm2: sec,
    neutral_section_mm2: null, pe_section_mm2: null, voltage_rating_kv: 0.66,
    voltage_rating_text: '0,66 кВ', shape: 'round', outer_diameter_mm: diam,
    outer_diameter_min_mm: null, outer_diameter_max_mm: null, width_mm: null, height_mm: null,
    mass_kg_km: mass, min_bend_radius_mm: null, bend_radius_factor: null,
    bend_radius_source: null, resistance_dc_20c_ohm_km: null, resistance_ac_ohm_km: null,
    reactance_ohm_km: null, ampacity_table_id: null, legacy_id: `gen_nym_${cores}x${sec}`,
    notes: 'Дополнение стандартного ряда сечений NYM по DIN VDE 0250-204 (basis=computed).',
  }, 'src_kubanlotok_table', 'Ряд сечений NYM',
  'computed: продолжение ряда NYM (6/10/16 мм²); D и m по таблице сценария; не паспортные значения');
}
db.variants.push(...generatedVariants);

// --- 7. Глобальный расчётный проход ----------------------------------------
const productMap = new Map(db.products.map((p) => [p.product_id, p]));
let enrichedElectricalCount = 0;
let linkedAmpacityCount = 0;
const ampacityKeys = new Set(db.variant_ampacity.map((l) => `${l.variant_id}|${l.table_id}`));
// Варианты с уже существующей ссылкой на таблицу токов не переопределяются.
const ampacityLinkedVariants = new Set(db.variant_ampacity.map((l) => l.variant_id));
for (const v of db.variants) {
  const p = productMap.get(v.product_id);
  if (!p) continue;

  if (v.voltage_rating_kv == null && p.product_type !== 'optical' && p.category_id !== 'geophysical') {
    if (p.category_id === 'control') { v.voltage_rating_kv = 0.66; v.voltage_rating_text = '0,66 кВ'; }
    else if (p.voltage_class === 'lv') { v.voltage_rating_kv = 1.0; v.voltage_rating_text = '1 кВ'; }
    else if (p.category_id === 'ship') { v.voltage_rating_kv = 0.69; v.voltage_rating_text = '0,69 кВ'; }
    else if (p.category_id === 'mining') { v.voltage_rating_kv = 1.14; v.voltage_rating_text = '1,14 кВ'; }
    else if (p.category_id === 'heat_resistant') { v.voltage_rating_kv = 0.5; v.voltage_rating_text = '300/500 В'; }
    else if (p.marking === 'ПВС' || p.marking === 'ШВВП') { v.voltage_rating_kv = 0.38; v.voltage_rating_text = '380 В'; }
  }

  // Предельное R20 по ГОСТ 22483-2012 — значение ИСТОЧНИКА (не расчёт).
  if (v.resistance_dc_20c_ohm_km == null && v.cross_section_mm2 != null) {
    const r20 = getR20(p.conductor_material, p.conductor_class, v.cross_section_mm2);
    if (r20 != null) {
      v.resistance_dc_20c_ohm_km = r20;
      enrichedElectricalCount++;
      const cls = String(p.conductor_class) === '5' ? '5' : '1/2';
      addProv('variant', v.variant_id, 'electrical', 'src_gost_22483_2012',
        `Таблица ${cls === '5' ? '2' : '1'} (предельное R20 при 20 °C)`,
        `Предельное R20 = ${r20} Ом/км для ${p.conductor_material}, класса ${cls}, сечения ${v.cross_section_mm2} мм².`);
    }
  }
  if (v.resistance_ac_ohm_km == null && v.resistance_dc_20c_ohm_km != null && v.cross_section_mm2 != null) {
    v.resistance_ac_ohm_km = getRac(v.resistance_dc_20c_ohm_km, v.cross_section_mm2);
    addProv('variant', v.variant_id, 'electrical', 'src_calc_model', 'Rac@50Hz',
      `Rac = ${v.resistance_ac_ohm_km} Ом/км из R20 = ${v.resistance_dc_20c_ohm_km} Ом/км.`,
      { basis: 'computed', formula: SKIN_FORMULA });
  }
  if (v.reactance_ohm_km == null && v.cross_section_mm2 != null && p.product_type !== 'optical') {
    const closestSec = Object.keys(X0_REACTANCE).map(Number)
      .sort((a, b) => Math.abs(a - v.cross_section_mm2) - Math.abs(b - v.cross_section_mm2))[0];
    if (closestSec != null) {
      v.reactance_ohm_km = X0_REACTANCE[closestSec];
      addProv('variant', v.variant_id, 'electrical', 'src_calc_model', 'X0@50Hz',
        `X0 = ${v.reactance_ohm_km} Ом/км по ближайшему сечению ${closestSec} мм² (задано ${v.cross_section_mm2} мм²).`,
        { basis: 'computed', formula: X0_FORMULA });
    }
  }

  // Таблица допустимых токов: реальные ID + связь variant_ampacity.
  if (v.ampacity_table_id == null && !ampacityLinkedVariants.has(v.variant_id)) {
    const tables = getAmpacityTables(p, v);
    if (tables.length) {
      v.ampacity_table_id = tables[0];
      for (const tid of tables) {
        const key = `${v.variant_id}|${tid}`;
        if (ampacityKeys.has(key)) continue;
        ampacityKeys.add(key);
        db.variant_ampacity.push({ variant_id: v.variant_id, table_id: tid, notes: 'Назначено сценарием v8 (rule).' });
        linkedAmpacityCount++;
      }
      addProv('variant', v.variant_id, 'ampacity', 'src_calc_model', 'table_assignment',
        `Назначены таблицы ${tables.join(', ')} по категории/материалу/числу жил.`,
        { basis: 'rule', formula: `rule: category=${p.category_id || p.product_type}; material=${p.conductor_material}; cores=${v.cores}; voltage=${v.voltage_rating_kv} → ${tables.join(',')}` });
    }
  }

  if (v.bend_radius_factor == null) {
    v.bend_radius_factor = getBendRadiusFactor(p, v);
    v.bend_radius_source = 'normative_rule';
    addProv('variant', v.variant_id, 'bend_radius', 'src_calc_model', 'R=kD',
      `Назначен коэффициент k = ${v.bend_radius_factor} по типу кабеля.`,
      { basis: 'computed', formula: BEND_FORMULA });
  }
  if (v.min_bend_radius_mm == null && v.bend_radius_factor != null) {
    const dim = v.outer_diameter_mm || v.height_mm || v.width_mm;
    if (dim != null) v.min_bend_radius_mm = Number((dim * v.bend_radius_factor).toFixed(1));
  }
}

// --- 7b. Классификация карточек по семействам (нужно сборщику) -------------
const categoryToFamily = new Map();
for (const f of db.cable_families) {
  if (!categoryToFamily.has(f.category_id)) categoryToFamily.set(f.category_id, f.family_id);
}
function inferFamily(p) {
  const cat = p.category_id || '';
  const m = (p.marking || '').toUpperCase();
  const screened = p.screen && p.screen !== 'none';
  if (p.product_type === 'optical' || cat.startsWith('optical')) {
    if (cat === 'optical_indoor') return 'opt_indoor_dist';
    if (cat === 'optical_outdoor') return 'opt_outdoor_duct';
    if (cat === 'optical_self_supporting') return 'opt_aerial_adss';
    if (cat === 'optical_submarine') return 'opt_submarine';
    return 'opt_armoured';
  }
  if (cat === 'geophysical') return 'sp_geophysical';
  if (cat === 'sip') return 'pwr_aerial_sip';
  if (cat === 'control') return screened ? 'ctl_screened' : 'ctl_general';
  if (cat === 'power_mv') return p.insulation_material === 'xlpe' ? 'pwr_mv_xlpe' : 'pwr_mv_pilc';
  if (cat === 'power_lv') {
    if (p.fire_resistant) return 'pwr_lv_fire';
    if (p.halogen_free || p.low_smoke || p.flame_retardant) return 'pwr_lv_frnc';
    if (p.insulation_material === 'xlpe') return 'pwr_lv_xlpe';
    if (p.insulation_material === 'rubber' || p.insulation_material === 'tpe') return 'pwr_lv_epr';
    if (m.includes('NYM') || m.includes('НУМ')) return 'pwr_building_wire';
    return 'pwr_lv_pvc';
  }
  if (cat === 'flexible') return 'sp_appliance';
  if (cat === 'mining') return screened ? 'sp_mining_screened' : 'sp_mining';
  if (cat === 'heat_resistant') return 'sp_thermostable';
  if (cat === 'ship') return 'sp_ship_power';
  if (cat === 'offshore') return 'sp_offshore';
  return categoryToFamily.get(cat) || 'pwr_lv_pvc';
}
for (const p of db.products) {
  const fam = inferFamily(p);
  if (p.family_id === fam) continue;
  p.family_id = fam;
  addProv('product', p.product_id, 'taxonomy', 'src_calc_model', 'family_inference',
    `Семейство ${fam} выведено из категории ${p.category_id || '-'} и обозначения ${p.marking || '-'}.`,
    { basis: 'rule', formula: `rule: category=${p.category_id}; product_type=${p.product_type}; marking=${p.marking}; insulation=${p.insulation_material}; fire flags → ${fam}` });
}

// --- 8. Чистка и запись -----------------------------------------------------
const validVariantIds = new Set(db.variants.map((v) => v.variant_id));
const validProductIds = new Set(db.products.map((p) => p.product_id));
db.provenance = db.provenance.filter((pr) => {
  if (pr.entity_type === 'variant') return validVariantIds.has(pr.entity_id);
  if (pr.entity_type === 'product') return validProductIds.has(pr.entity_id);
  return true;
});
db.provenance.push(...newProvenance);
db.updated_at = CHECKED_AT;

fs.mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true });
fs.writeFileSync(OUTPUT_PATH, `${JSON.stringify(db, null, 1)}\n`, 'utf8');

const populatedProducts = new Set(db.variants.map((v) => v.product_id)).size;
console.log(`Готово! Записано в ${OUTPUT_PATH}`);
console.log(`- Удалено дублей variant_id: ${removedCount}`);
console.log(`- Добавлено новых типоразмеров: ${generatedVariants.length}`);
console.log(`- Всего вариантов в базе: ${db.variants.length}`);
console.log(`- Карточек с типоразмерами: ${populatedProducts} из ${db.products.length}`);
console.log(`- Рассчитано R20 по ГОСТ 22483-2012: ${enrichedElectricalCount}`);
console.log(`- Новых связей ampacity: ${linkedAmpacityCount}`);
console.log(`- Новых записей провенанса: ${newProvenance.length}`);
