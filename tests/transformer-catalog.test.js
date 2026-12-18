'use strict';
/* Справочник трансформаторов: целостность импортированной базы, статусы,
 * провенанс, API отбора/аналогов, блоки под результатами и ленивая загрузка. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const src = path.join(root, 'src');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');

/* 1. Исходная база и сгенерированный модуль. */
const db = JSON.parse(read('data/transformers/transformer_db.json'));
const dataJs = read('src/transformer-catalog-data.js');
const apiJs = read('src/transformer-catalog.js');
assert.equal(db.schema_version, '1.0.0');
assert.equal(db.module, 'transformer_catalog');
assert.ok(!/https?:\/\//.test(dataJs), 'в клиентском модуле данных нет внешних URL');
assert.ok(!/https?:\/\//.test(apiJs), 'в API справочника нет внешних URL');
assert.equal(db.statistics.brands, 98);
assert.equal(db.statistics.categories, 4);
assert.equal(db.statistics.series, 617);
assert.equal(db.statistics.models, 17140);
assert.equal(db.statistics.verified_products, 385);
assert.equal(db.statistics.verified_facts, 8);
assert.equal(db.statistics.sources, 21);
assert.equal(db.categories.length, 4);
assert.equal(db.brands.length, 98);
assert.equal(db.series.length, 617);
assert.equal(db.models.length, 17140);
assert.equal(db.verified_products.length, 385);
assert.equal(db.verification_facts.length, 8);

/* 2. Подтверждённые изделия: статус verified, провенанс, ГОСТ и исключённые бренды. */
const catCounts = {};
for (const p of db.verified_products) {
  catCounts[p.category] = (catCounts[p.category] || 0) + 1;
  assert.equal(p.status, 'verified', p.designation + ': статус verified');
  assert.equal(p.source_status, 'confirmed_from_catalog');
  assert.ok(p.source_key, p.designation + ': source_key');
  assert.ok(p.source_document, p.designation + ': документ-источник');
  assert.ok(p.checked_date, p.designation + ': дата проверки');
  assert.ok(p.parameters && p.parameters.power_or_class != null, p.designation + ': мощность/класс');
  assert.notEqual(p.brand, 'ГОСТ / КПО', 'ГОСТ не отображается как бренд');
  assert.notEqual(p.brand, 'ГОСТ 12965-85', 'стандарт не отображается как бренд');
  if (p.standard) {
    assert.equal(p.brand, 'ГОСТ (стандартное исполнение)');
    assert.equal(p.manufacturer, null);
  }
}
assert.deepEqual(catCounts, {
  'Силовые и распределительные трансформаторы': 350,
  'Специальные трансформаторы': 20,
  'Трансформаторы тока (CT)': 10,
  'Трансформаторы напряжения (VT/PT)': 5
});
assert.equal(db.verified_products.filter(p => p.brand === 'ГОСТ (стандартное исполнение)').length, 133);
assert.equal(db.verified_products.filter(p => p.standard === 'ГОСТ 12965-85').length, 52);
assert.ok(!db.verified_products.some(p => ['ВЭМЗ', 'НИИПТ'].includes(p.brand)), 'ошибочно привязанные бренды исключены');
assert.ok(!db.brands.some(b => ['ВЭМЗ', 'НИИПТ'].includes(b.name)), 'ошибочно привязанные бренды не в реестре');
assert.ok(db.sources.every(s => s.source_key && s.title && s.checked_date));
assert.ok(db.sources.some(s => s.source_key === 'gost_kpo_typical_p17' && s.source_type === 'normative_mirror_pdf'));

/* 3. Факты по семействам. */
assert.ok(db.verification_facts.every(f => f.status === 'verified' && f.source_key && f.checked_date));
assert.equal(db.verification_facts.filter(f => f.category === 'Силовые и распределительные трансформаторы').length, 7);

/* 4. Справочные серии и модели: статус reference_only, типовые параметры сохранены. */
assert.ok(db.series.every(s => s.status === 'reference_only' && s.source_key));
assert.ok(db.models.every(m => m.status === 'reference_only' && m.parameter_origin === 'catalog_template_typical'
  && m.designation_source === 'series_naming_template' && m.source_key && m.parameters));
const modelCats = {};
for (const m of db.models) modelCats[m.category] = (modelCats[m.category] || 0) + 1;
assert.deepEqual(modelCats, {
  'Силовые и распределительные трансформаторы': 7744,
  'Трансформаторы тока (CT)': 5832,
  'Специальные трансформаторы': 2352,
  'Трансформаторы напряжения (VT/PT)': 1212
});

/* 5. API: загрузка, отбор по параметрам и аналоги. */
const catalog = require(path.join(src, 'transformer-catalog.js'));
assert.equal(catalog.loaded(), false, 'до первого обращения данные не загружены');
assert.equal(catalog.ready(), false, 'модуль данных ещё не подключён');
const info = catalog.info();
assert.ok(catalog.ready() && catalog.loaded(), 'данные подхватываются лениво при первом обращении');
assert.equal(info.verifiedProducts, 385);
assert.equal(info.models, 17140);
assert.equal(info.statistics.verified_products, 385);
const around = catalog.rankVerified({ power_kva: 630, voltage_kv: 10 });
assert.ok(around.length > 0 && around.every(x => x.powerValue >= 630 && x.voltageValues.includes(10)));
assert.ok(around.some(x => x.designation === 'ТМГ-630/10'));
const models = catalog.rankModels({ power_kva: 630, hv_kv: 10, lv_kv: 0.4, uk_percent: 5.5 });
assert.ok(models.length > 0 && models.every(m => m.status === 'reference_only' && m.parameters.power_kva >= 630));
assert.ok(models.every(m => m.parameters.hv_kv === 10 && m.parameters.lv_kv === 0.4));
const tmg = catalog.rankModels({ power_kva: 630, hv_kv: 10, lv_kv: 0.4, uk_percent: 5.5 }, { query: 'ТМГ' });
assert.ok(tmg.length > 0 && tmg.every(m => /ТМГ/.test(m.model)));
assert.ok(catalog.filterModels({ query: 'ТМГ-630' }).length > 0);
assert.ok(catalog.filterVerified({ query: 'ТМГ-630' }).length > 0);
assert.equal(catalog.byDesignation('ТМГ-630/10').verified.length > 0, true);
const analogVerified = catalog.analogues('ТМГ-630/10', { limit: 5 });
assert.ok(analogVerified.ok && analogVerified.items.length > 0 && /не является подтверждением прямой замены/.test(analogVerified.note));
const sampleModel = catalog.models().find(m => m.category === 'Силовые и распределительные трансформаторы');
const analogModel = catalog.analogues(sampleModel.model, { limit: 5 });
assert.ok(analogModel.ok && analogModel.items.length > 0 && analogModel.items.every(x => x.kind === 'reference_only'));
assert.equal(analogModel.items.some(x => x.item.model === sampleModel.model), false, 'аналог не совпадает с исходной моделью');
assert.equal(catalog.analogues('').ok, false);
assert.equal(catalog.matchCriterion(10, 10, 'minimum'), true);
assert.equal(catalog.matchCriterion(6, 10, 'minimum'), false);

/* 6. Блоки под результатами и ленивая загрузка. */
const blocks = require(path.join(src, 'result-blocks.js'));
const cr = blocks.transformerCriteria({ id: 'trafo' }, { S: 630, U1: 10, U2: 0.4, uk: 5.5 }, []);
assert.deepEqual(cr, { power_kva: 630, hv_kv: 10, lv_kv: 0.4, uk_percent: 5.5 });
assert.equal(blocks.transformerCriteria({ id: 'trafo' }, { S: 0 }, []), null);
const parallel = blocks.transformerCriteria({ id: 'transformer_parallel_compat' },
  { S1: 630, S2: 400, U1: 10000, V1: 400, uk1: 6, uk2: 6 }, []);
assert.equal(parallel.power_kva, 630);
assert.equal(parallel.hv_kv, 10);
assert.equal(parallel.lv_kv, 0.4);
assert.equal(parallel.uk_percent, 6);
const control = blocks.transformerCriteria({ id: 'control_transformer_select' },
  { Upri: 400, Usec: 24, steady: 60, otherStart: 30, reserve: 25 }, [['Предварительный номинал трансформатора', 250, 'ВА']]);
assert.equal(control.category, 'Специальные трансформаторы');
assert.equal(Object.keys(control).length, 1, 'для специальных трансформаторов показывается категория целиком');
assert.equal(catalog.rankVerified(control).length, 20);
assert.equal(catalog.rankModels(control).length, 2352);
const paramText = blocks.transformerParamText(models[0]);
assert.ok(/P 630/.test(paramText) && /10\/0,4 кВ/.test(paramText) && /гр\./.test(paramText), 'строки параметров содержат ключевые поля');
let got = null;
blocks.ensureTransformerData(api => { got = api; });
assert.ok(got && got.info().verifiedProducts === 385, 'ленивая загрузка в Node возвращает API');

const html = read('src/index.html');
assert.ok(/<script src="transformer-catalog\.js" defer><\/script>/.test(html), 'API справочника подключён в index.html');
assert.ok(!/transformer-catalog-data\.js/.test(html), 'данные справочника не подключаются статически');

console.log('Справочник трансформаторов: 385 подтверждённых изделий, 8 фактов, 617 серий, 17 140 моделей-кандидатов, API и блоки — PASS');
