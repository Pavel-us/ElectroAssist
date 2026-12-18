'use strict';
// Кабельный каталог v2: контракт данных и поведение API выборок.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const src = path.join(__dirname, '..', 'src');
require(path.join(src, 'cable-catalog-data-core.js'));
require(path.join(src, 'cable-catalog-data-variants.js'));
require(path.join(src, 'cable-catalog-reference.js'));
const variantModule = globalThis.EACableCatalogDataVariants;
const catalog = require(path.join(src, 'cable-catalog.js'));

const data = globalThis.EACableCatalogDataCore;
assert.ok(data, 'модуль основных данных загружен');
assert.ok(variantModule && variantModule.variants.length > 0, 'модуль типоразмеров загружен');
catalog.load(Object.assign({}, data, {variants: globalThis.EACableCatalogDataVariants.variants}), globalThis.EACableCatalogReference);

const info = catalog.info();
assert.equal(info.schemaVersion, '2.8.0');
assert.equal(info.products, 1593);
assert.equal(info.variants, 32280);
assert.equal(info.families, 114);
assert.equal(info.placeholders, 51);
assert.equal(info.accessories, 186);

// 1а. Расширенный справочник буровых кабелей (v3): 63 строки, 21 новый типоразмер, 5 новых изделий.
assert.equal(catalog.variants('prd_kgreb_na').length, 15, 'КГРЭБ дополнен сечениями 1,5/120/150/185/240 мм²');
assert.equal(catalog.variants('prd_kgesh_na').length, 21, 'КГЭШ дополнен тремя исполнениями');
assert.equal(catalog.variants('prd_kpbk_160_na').length, 1, 'КПБК-160 добавлен');
assert.equal(catalog.variants('prd_kpbk_230_na').length, 2, 'КПБК-230 добавлен');
assert.equal(catalog.variants('prd_type_w_na').length, 2, 'Type W добавлен');
assert.equal(catalog.variants('prd_type_ggc_na').length, 2, 'Type G-GC добавлен');
assert.equal(catalog.variants('prd_bfou_na').length, 3, 'BFOU дополнен 3×70');
assert.equal(catalog.variants('prd_rfou_na').length, 3, 'RFOU дополнен 3×150');
const kpbp10 = catalog.variant('var_kpbp_90_3_10');
assert.equal(kpbp10.shape, 'flat', 'КПБП-90 3×10 получил плоские размеры из v3');
assert.equal(kpbp10.dimensions.width_mm, 31.5);
assert.equal(kpbp10.dimensions.height_mm, 13.2);
assert.equal(catalog.product('prd_type_w_na').standard_refs.length > 0, true, 'у Type W есть нормативная ссылка');
assert.equal(catalog.product('prd_type_ggc_na').standard_refs.length > 0, true, 'у Type G-GC есть нормативная ссылка');

// 1. Внешних ссылок в данных нет (требование offline-поставки).
for (const file of ['cable-catalog-data-core.js', 'cable-catalog-data-variants.js', 'cable-catalog-reference.js', 'cable-catalog.js']) {
  const text = fs.readFileSync(path.join(src, file), 'utf8');
  assert.ok(!/https?:\/\//.test(text), file + ' не содержит внешних ссылок');
}

// 2. Оптические обозначения починены.
assert.ok(!JSON.stringify(data.products).includes('оптически×'), 'битая строка «оптически×» отсутствует');
assert.ok(!JSON.stringify(variantModule).includes('оптически×'), 'битая строка «оптически×» отсутствует в вариантах');
const optical = catalog.variants('prd_okl_na');
assert.ok(optical.length > 0);
for (const v of optical) {
  assert.ok(v.designation, 'оптический вариант имеет обозначение');
  const count = (v.optical && v.optical.fibre_count) || v.attrs.fibre_count_max || v.attrs.fibre_count_min;
  assert.ok(count, 'у оптического варианта есть число волокон');
}

// 3. Ссылочная целостность на уровне данных.
for (const v of variantModule.variants) {
  assert.ok(catalog.product(v.product_id), 'вариант ссылается на изделие: ' + v.variant_id);
}
for (const p of data.products) {
  assert.ok(catalog.family(p.family_id), 'изделие ссылается на семейство: ' + p.product_id);
}

// 4. Разбор конфигурации жил: 2×2.5+1×1.5 -> 3 жилы, N 1.5.
const withNeutral = catalog.variants('prd_vvg_na', {cores: 3, section: 2.5, voltageKv: 0.66});
assert.equal(withNeutral.length, 2, '3×2.5 и 2×2.5+1×1.5 различаются конфигурацией');
const split = withNeutral.find(v => v.core_configuration.neutral_section_mm2 === 1.5);
assert.ok(split, 'нейтральная жила 1.5 мм² распознана');
assert.equal(split.core_configuration.main_cores, 2);
assert.equal(split.cores, 3);

// 5. Сопротивление жилы берётся из справочника; класс жилы объявлен в карточке изделия (v2.5.0).
const r = catalog.resistance({productId: 'prd_vvg_na', section: 2.5});
assert.equal(r.value, 7.41);
assert.equal(r.basis, 'declared_class');
assert.equal(r.status, 'reference');
assert.equal(r.verify, true);
const declared = data.products.filter(p => p.construction.conductor_class).length;
assert.ok(declared >= 39, 'класс жилы заполнен у большинства изделий: ' + declared);
const rFlex = catalog.resistance({productId: 'prd_pvs_na', section: 1.5});
assert.equal(rFlex.value, 13.3, 'для гибкого кабеля используется класс 5');
const rUnknown = catalog.resistance({productId: 'prd_vvg_na', section: 0.35});
assert.equal(rUnknown.value, null);
assert.equal(rUnknown.status, 'needs_source');

// 5а. Биметаллическая жила: R20 объявлен в источнике, класс не присваивается.
const kspv = catalog.electrical('var_kspv_na_geo_kspv_27_nov');
assert.equal(kspv.available, true);
assert.equal(kspv.r20, 550);
assert.equal(kspv.rMax20, null);
assert.equal(kspv.method, 'computed');
const kspvProduct = catalog.product('prd_kspv_na');
assert.equal(kspvProduct.construction.conductor_material, 'bimetal');
assert.equal(kspvProduct.construction.conductor_class, null);

// 5б. КС-2 / КС-3: сечение жилы 0,22 мм² (скрутка 7×0,2), R20 из источника.
for (const vid of ['var_ks_2_na_geo_ks2_nov', 'var_ks_3_na_geo_ks3_nov']) {
  const v = catalog.variant(vid);
  assert.equal(v.cross_section_mm2, 0.22);
  assert.ok(/0\.22(\s*мм²)?$/.test(v.core_configuration.display), 'сечение 0,22 мм² указано явно');
  const e = catalog.electrical(vid);
  assert.equal(e.available, true);
  assert.equal(e.r20, 250);
  assert.equal(e.rMax20, null, 'класс для биметалла не присваивается');
  assert.equal(e.confidence, 'medium');
  assert.equal(e.r90 > 250, true, 'сопротивление при рабочей температуре выше R20');
}

// 6. Подбор вводов по диаметру и труб по внутреннему диаметру.
const glands = catalog.matchGlands(12);
assert.ok(glands.length > 0);
for (const g of glands) {
  assert.ok(g.cable_od_min_mm <= 12 && g.cable_od_max_mm >= 12, 'ввод попадает в диапазон диаметра');
}
const pg = catalog.matchGlands(12, {threadSystem: 'PG'});
assert.ok(pg.every(g => g.thread_system === 'PG'));
const conduits = catalog.matchConduits(20);
assert.ok(conduits.length > 0);
const hawke = catalog.matchGlands(20).filter(g => g.manufacturer_id === 'mfr_hawke');
assert.ok(hawke.length > 0 && hawke.every(g => g.series === '501/423' && g.ip_rating === 'IP66/IP67/IP68'), 'вводы Hawke 501/423 доступны в подборе');
const semco = catalog.matchGlands(20).filter(g => g.manufacturer_id === 'mfr_semco_maritime');
assert.ok(semco.length > 0 && semco.every(g => g.series === 'C2K'), 'вводы Semco C2K доступны в подборе');
const amp = catalog.matchGlands(20).filter(g => g.manufacturer_id === 'mfr_amphenol');
assert.ok(amp.length > 0 && amp.every(g => g.series === 'EX-20' && g.ip_rating.includes('IP68')), 'вводы Amphenol EX-20 доступны в подборе');
const fort = catalog.matchGlands(12).filter(g => g.manufacturer_id === 'mfr_fortisflex');
assert.ok(fort.length > 0 && fort.every(g => g.ip_rating === 'IP68'), 'вводы Fortisflex MGM/PGM доступны в подборе');
const pfl = catalog.matchGlands(12).filter(g => g.manufacturer_id === 'mfr_pflitsch');
assert.ok(pfl.length > 0 && pfl.some(g => g.series.startsWith('blueglobe')), 'вводы PFLITSCH Ex доступны в подборе');
const ruichi = catalog.matchGlands(12).filter(g => g.manufacturer_id === 'mfr_ruichi');
assert.ok(ruichi.length > 0 && ruichi.every(g => g.thread && g.cable_od_min_mm <= g.cable_od_max_mm), 'вводы RUICHI из XLSX-прайса доступны в подборе');
const dksConduits = catalog.matchConduits(80).filter(c => c.manufacturer_id === 'mfr_dks');
assert.ok(dksConduits.length > 0, 'трубы ДКС из технического описания доступны в подборе');
assert.ok(dksConduits.every(c => c.standard === 'ТУ 2248-015-47022248-2006'), 'у труб ДКС заполнен стандарт');
for (let i = 1; i < conduits.length; i += 1) {
  assert.ok(conduits[i - 1].inner_diameter_mm <= conduits[i].inner_diameter_mm, 'трубы отсортированы по внутреннему диаметру');
}

// 7. Ссылки на таблицы токов без самих таблиц.
assert.deepEqual(catalog.ampacityRefs('var_vvg_na_1_1_5_0_66'), ['tbl_pue_1_3_6']);
assert.ok(catalog.ampacityTables().length > 0);

// 8. Поиск и кросс-таблица обозначений.
const found = catalog.search('ввг');
assert.ok(found.length >= 3);
assert.ok(found.some(hit => hit.product.marking === 'ВВГ'));
const cross = catalog.crosswalk('H07RN-F');
assert.ok(cross, 'обозначение H07RN-F есть в кросс-таблице');
assert.equal(cross.family_id, 'pwr_lv_epr');
assert.ok(cross.product_ids.length > 0 || cross.placeholder_ids.length > 0,
  'обозначение связано с изделием или заготовкой');

// 9. Полнота карточки: профиль семейства применяется к изделию.
const completeness = catalog.completeness('prd_vvg_na');
assert.ok(completeness.required > 0);
assert.ok(completeness.filled < completeness.required, 'неполнота должна быть видна, а не скрыта');
assert.ok(completeness.missing.every(item => typeof item === 'string'));

// 10. Заготовки не смешиваются с изделиями.
assert.ok(catalog.placeholders().every(ph => ph.status === 'draft'));
assert.ok(catalog.placeholders().filter(ph => ph.suggested_family_id).length >= catalog.placeholders().length * 0.8, 'большинству заготовок предложено семейство');
assert.ok(catalog.products().some(p => p.marking === 'H07RN-F'), 'H07RN-F получил типоразмеры и стал изделием');

// 11. Расчётная модель: параметры вычисляются по конструкции, а не берутся у изготовителя.
const el = catalog.electrical('var_vvg_na_3_2_5_0_66');
assert.equal(el.available, true);
assert.ok(el.r20 > 6.8 && el.r20 < 7.0, 'r20 номинальное по сечению 2.5 мм² меди');
assert.equal(el.rMax20, 7.41, 'максимальное сопротивление по IEC 60228');
assert.ok(el.r90 > el.r20, 'сопротивление при 70 °C больше, чем при 20 °C');
assert.ok(el.x > 0.05 && el.x < 0.12, 'x в диапазоне типовых значений для многожильного кабеля');
assert.ok(el.c > 200 && el.c < 500, 'ёмкость в диапазоне типовых значений, нФ/км');
assert.equal(el.method, 'computed');
assert.ok(el.confidence === 'medium' || el.confidence === 'low');
assert.ok(el.tolerancePct > 0);
assert.equal(catalog.electrical('var_okl_na_2_24_opticheski_volokon_nov').available, false, 'оптический кабель не имеет электрической модели');

const bend = catalog.bendRadius('var_vvg_na_3_2_5_0_66');
assert.ok(bend && bend.staticMm > 0);
assert.equal(bend.factorStatic, 7.5, 'для многожильного силового кабеля 7.5D по ГОСТ 31996-2012 (v8)');
assert.equal(bend.basis, 'rule');

const single = catalog.bendRadius('var_vvg_na_1_2_5_0_66');
assert.equal(single.factorStatic, 15, 'для одножильного силового кабеля 15D');

const model = catalog.modelInfo();
assert.ok(model && model.formulas && model.assumption_codes, 'документация модели доступна');
assert.ok(model.assumption_codes.class_default, 'код допущения о классе жилы описан');

console.log('Кабельный каталог v2: контракт и API — PASS');

