'use strict';
/* Дополнительные блоки под результатами: нормативная основа, близкие кабели
 * и близкие электродвигатели. Проверяются чистые функции подбора и подключение
 * в UI; расчётные функции T.fn() не изменяются. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const src = path.join(__dirname, '..', 'src');
const blocks = require(path.join(src, 'result-blocks.js'));

/* 1. Извлечение требований из кабельных расчётов. */
const sizing = blocks.cableCriteria(
  {id: 'cable_sizing_full'},
  {mat: 'cu', insulation: 'XLPE', cores: 4, method: 'B2'},
  [['Минимальное сечение по расчёту', 25, 'мм²'], ['Другое', 10]]
);
assert.deepEqual(sizing && [sizing.section, sizing.mat, sizing.ins, sizing.cores, sizing.method], [25, 'cu', 'xlpe', 4, 'B2']);
const multi = blocks.cableCriteria({id: 'cablemulti'}, {mat: 'al', insul: 'pvc'}, [['Минимальное найденное сечение', 16, 'мм²']]);
assert.deepEqual(multi && [multi.section, multi.mat, multi.ins, multi.cores], [16, 'al', 'pvc', null]);
const breaker = blocks.cableCriteria({id: 'cablebybreaker'}, {mat: 'cu', insul: 'pvc'}, [['Предварительное сечение', 4, 'мм²']]);
assert.equal(breaker && breaker.section, 4);
const drop = blocks.cableCriteria({id: 'cablebydrop'}, {mat: 'cu', insul: 'xlpe', S: 10}, []);
assert.deepEqual(drop && [drop.section, drop.ins], [10, 'xlpe']);
const length = blocks.cableCriteria({id: 'cablelength'}, {mat: 'cu', S: 6}, []);
assert.equal(length && length.section, 6);
assert.equal(blocks.cableCriteria({id: 'motor'}, {P: 15}, []), null, 'некабельный расчёт не получает блок кабелей');
assert.equal(blocks.cableCriteria({id: 'cablebydrop'}, {mat: 'cu', S: 0}, []), null, 'нулевое сечение не даёт блок');

/* 2. Ранжирование близких кабелей: сначала ближайшее сечение не ниже целевого. */
const ranked = blocks.rankRelatedCables([
  {pid: 'a', m: 'А', sec: 50, cores: 4, mat: 'cu', ins: 'pvc', display: '4×50'},
  {pid: 'b', m: 'Б', sec: 16, cores: 4, mat: 'cu', ins: 'pvc', display: '4×16'},
  {pid: 'c', m: 'В', sec: 35, cores: 4, mat: 'cu', ins: 'pvc', display: '4×35'},
  {pid: 'd', m: 'Г', sec: 25, cores: 4, mat: 'cu', ins: 'pvc', display: '4×25'},
  {pid: 'e', m: 'Д', sec: 25, cores: 4, mat: 'cu', ins: 'xlpe', display: '4×25'},
  {pid: 'f', m: 'Е', sec: 25, cores: 4, mat: 'al', ins: 'pvc', display: '4×25'}
], {section: 25, mat: 'cu', ins: 'pvc', cores: 4}, 4);
assert.deepEqual(ranked.map(c => c.sec), [25, 35, 50, 16]);
assert.ok(ranked.every(c => c.mat === 'cu' && c.ins === 'pvc' && c.cores === 4));

/* 3. Компактный веб-индекс каталога. */
require(path.join(src, 'cable-catalog-index.js'));
const index = globalThis.EACableCatalogIndex;
assert.ok(index && index.schema_version === '2.8.0');
assert.ok(index.products.length >= 1500 && index.variants.length >= 30000);
assert.ok(index.variants.every(v => typeof v[2] === 'number' && v[2] > 0));
const indexed = blocks.fromIndex(index, {section: 2.5, mat: 'cu', ins: 'pvc', cores: null}, 6);
assert.ok(indexed.length > 0 && indexed.length <= 6);
assert.ok(indexed.every(c => c.mat === 'cu' && c.ins === 'pvc' && c.sec > 0));
assert.ok(indexed.every((c, i) => i === 0 || c.sec >= 2.5 || indexed[i - 1].sec >= 2.5));
assert.ok(indexed.some(c => c.m && c.display));

/* 4. Извлечение требований и подбор электродвигателей. */
const msel = blocks.motorCriteria({id: 'motor_select'}, {Pload: 11, sf: 1.15, margin: 10, poles: 4}, [
  ['Ближайшая стандартная мощность не ниже расчётной', 15, 'кВт'],
  ['Оценочный номинальный ток', 28.6, 'А'],
  ['Синхронная скорость', 1500, 'об/мин']
]);
assert.deepEqual(msel && [msel.powerKw, msel.currentA, msel.speed], [15, 28.6, 1500]);
const relay = blocks.motorCriteria({id: 'thermal_relay_select'}, {I: 18}, [['Ток двигателя', 18, 'А']]);
assert.equal(relay && relay.currentA, 18);
assert.equal(blocks.motorCriteria({id: 'spd_select'}, {U: 230}, []), null);
const motorData = require(path.join(src, 'motor-catalog-data.js'));
const motors = blocks.rankRelatedMotors(motorData.items, {powerKw: 15, speed: 1500}, 5);
assert.ok(motors.length > 0 && motors.length <= 5);
assert.ok(motors.every(item => item.m && item.P > 0));
assert.ok(Math.abs(motors[0].P - 15) <= Math.min(2, motors[motors.length - 1]?.P || 15));
const byCurrent = blocks.rankRelatedMotors(motorData.items, {currentA: 18}, 5);
assert.ok(byCurrent.length > 0 && byCurrent[0].I > 0);

/* 5. Нормативный блок строится по данным движка и не содержит ссылок. */
const savedN = globalThis.EANormative;
const savedTP = globalThis.EANormativeToolProfiles;
globalThis.EANormativeToolProfiles = {statusFor: () => ({
  profile: {label: 'IEC 60364-5-52:2009'}, message: 'Таблица B.52.4', revision: '2009',
  standards: [{standard: 'IEC 60364-5-52:2009', scope: 'Допустимые токи', clauses: 'Приложение B', embedded: 'таблица B.52.4'}],
  requirements: [{label: 'Допустимый ток'}]
})};
globalThis.EANormative = {normativeClass: () => 'linked'};
const norm = blocks.normativeBlock({id: 'cable_sizing_full', s: 'cab'}, {});
assert.ok(norm && norm.html.includes('Нормативная основа') && norm.html.includes('B.52.4'));
assert.ok(!/https?:\/\//.test(norm.html));
assert.equal(blocks.normativeBlock({id: 'fault_vfd', s: 'faults'}, {}), null);
globalThis.EANormativeToolProfiles = savedTP;
globalThis.EANormative = savedN;

/* 6. UI и index.html подключают блоки автоматически. */
const ui = fs.readFileSync(path.join(src, 'ui.js'), 'utf8');
const html = fs.readFileSync(path.join(src, 'index.html'), 'utf8');
assert.ok(ui.includes('EAResultBlocks.render(t,v,r,'), 'калькулятор вызывает блоки под результатами');
assert.ok(/<script src="result-blocks\.js" defer><\/script>/.test(html), 'result-blocks.js подключён с defer');
assert.ok(/<script src="cable-catalog-index\.js" defer><\/script>/.test(html) === false, 'индекс кабелей не загружается статически');

console.log('Блоки под результатами: нормативная основа, близкие кабели и двигатели — PASS');
