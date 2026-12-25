const assert = require('node:assert/strict');
const materials = require('../src/temperature-materials.js');

const store = new Map();
global.localStorage = {
  getItem(key) { return store.has(key) ? store.get(key) : null; },
  setItem(key, value) { store.set(key, String(value)); },
  removeItem(key) { store.delete(key); }
};

assert.deepEqual(materials.list(), []);
const referenceTcr = materials.referenceTcr();
assert.deepEqual(Object.fromEntries(referenceTcr.map(material => [material.id, material.coefficient])), {
  aluminum: 3800,
  'brass-58-cu': 1500,
  'brass-63-cu': 1500,
  chromel: 580,
  constantan: 30,
  copper: 3930,
  eureka: 100,
  graphite: -480,
  iron: 6410,
  'mild-steel': 6600,
  nichrome: 400,
  nickeline: 230,
  platinum: 3930,
  silver: 3820,
  tin: 4200,
  tungsten: 4500
});
assert.equal(referenceTcr.find(material => material.id === 'copper').coefficient, 3930);
assert.equal(referenceTcr.find(material => material.id === 'constantan').coefficient, 30);
assert.equal(referenceTcr.find(material => material.id === 'graphite').coefficient, -480);
assert.equal(referenceTcr.find(material => material.id === 'graphite').name, 'Углерод (графит)');
assert.ok(referenceTcr.every(material =>
  material.unit === 'ppm/°C' &&
  material.status === 'preliminary' &&
  material.source === 'Встроенная справочная таблица TCR (предварительные значения)' &&
  material.coefficientReferenceTemperatureC === 20
));
assert.ok(Math.abs(materials.resistivityToOhmMeter(1.72, 'µΩ·cm') - 1.72e-8) < 1e-20);
assert.ok(Math.abs(materials.resistivityToOhmMeter(17.2, 'nΩ·m') - 1.72e-8) < 1e-20);
assert.ok(Math.abs(materials.ohmMeterToResistivity(1.72e-8, 'µΩ·cm') - 1.72) < 1e-12);
assert.throws(() => materials.resistivityToOhmMeter(-1, 'µΩ·cm'), /неотрицательным/);
assert.throws(() => materials.resistivityToOhmMeter(1, 'unknown'), /Неподдерживаемая единица удельного сопротивления/);
assert.notEqual(referenceTcr, materials.referenceTcr());
const saved = materials.save({
  name: 'Copper grade X',
  family: 'winding-material',
  materialState: 'Annealed',
  resistivityValue: 1.72,
  resistivityUnit: 'µΩ·cm',
  coefficient: 3930,
  unit: 'ppm/°C',
  source: 'Manufacturer specification',
  sourceRevision: 'Rev. 2',
  status: 'manufacturer',
  minTemperatureC: -20,
  maxTemperatureC: 120,
  note: 'Sample record'
});
assert.match(saved.id, /^tm-/);
assert.deepEqual(materials.get(saved.id), saved);
assert.equal(saved.family, 'winding-material');
assert.equal(saved.materialState, 'Annealed');
assert.equal(saved.resistivityValue, 1.72);
assert.equal(saved.coefficientReferenceTemperatureC, saved.referenceTemperatureC);

const updated = materials.save({ ...saved, coefficient: 3900, note: 'Updated' }, saved.id);
assert.equal(updated.id, saved.id);
assert.equal(materials.list().length, 1);
assert.equal(materials.get(saved.id).coefficient, 3900);

assert.throws(() => materials.save({ ...saved, name: '' }), /Материал или марка: обязательное поле/);
assert.throws(() => materials.save({ ...saved, coefficient: '' }), /ТКС: обязательное поле/);
assert.throws(() => materials.save({ ...saved, unit: 'unknown' }), /Неподдерживаемая единица ТКС/);
assert.throws(() => materials.save({ ...saved, family: 'unknown' }), /Неподдерживаемое семейство материалов/);
assert.throws(() => materials.save({ ...saved, coefficientReferenceTemperatureC: 25 }), /должна совпадать с опорной температурой модели/);
assert.throws(() => materials.save({ ...saved, resistivityValue: 0 }), /больше нуля/);
assert.throws(() => materials.save({ ...saved, minTemperatureC: 50, maxTemperatureC: 20 }), /Максимальная температура/);
assert.throws(() => materials.save({ ...saved, minTemperatureC: 20, maxTemperatureC: '' }), /оба конца/);
assert.throws(() => materials.save({ ...saved, windingConstantCelsius: 'invalid' }), /Постоянная материала обмотки/);

materials.remove(saved.id);
assert.deepEqual(materials.list(), []);
assert.throws(() => materials.remove(saved.id), /больше не существует/);

store.set('ea_temperature_materials_v1', '{');
assert.throws(() => materials.list(), /некорректный JSON/);
store.set('ea_temperature_materials_v1', JSON.stringify({
  schema: 'wrong',
  schemaVersion: 1,
  materials: []
}));
assert.throws(() => materials.list(), /неподдерживаемый формат/);
store.clear();

const exportRecord = materials.save({
  name: 'Archived alloy',
  coefficient: -25,
  unit: '1/°C',
  source: 'Lab record',
  status: 'experimental'
});
const backup = materials.exportData();
store.clear();
assert.deepEqual(materials.importData(backup), { added: 1, skipped: 0 });
assert.deepEqual(materials.importData(backup), { added: 0, skipped: 1 });
assert.equal(materials.get(exportRecord.id).coefficient, -25);
const conflictingBackup = JSON.parse(JSON.stringify(backup));
conflictingBackup.materials[0].note = 'Conflicting update';
assert.throws(() => materials.importData(conflictingBackup), /конфликтует с существующей записью/);
assert.equal(materials.get(exportRecord.id).note, '');
assert.throws(() => materials.importData({ ...backup, materials: [{ ...backup.materials[0] }, { ...backup.materials[0] }] }), /повторяющийся ID записи/);
assert.throws(() => materials.importData({ schema: 'wrong', schemaVersion: 1, materials: [] }), /Неподдерживаемый/);
store.clear();

const tabular = materials.save({
  name: 'Measured resistance curve',
  modelType: 'table',
  coefficient: '',
  unit: 'ppm/°C',
  referenceTemperatureC: 20,
  tablePoints: [
    { temperature: 0, resistanceRatio: 0.9 },
    { temperature: 40, resistanceRatio: 1.1 }
  ],
  source: 'Laboratory report',
  status: 'experimental'
});
assert.equal(tabular.coefficient, null);
assert.equal(materials.get(tabular.id).tablePoints.length, 2);
assert.deepEqual(materials.calculationModel(tabular), {
  type: 'table',
  alpha: null,
  coefficientUnit: 'ppm/°C',
  beta: 0,
  gamma: 0,
  referenceTemperature: 20,
  points: tabular.tablePoints
});
assert.throws(() => materials.save({
  ...tabular,
  tablePoints: [{ temperature: 20, resistanceRatio: 1 }]
}), /не менее двух точек/);
assert.throws(() => materials.save({
  ...tabular,
  referenceTemperatureC: 80
}), /включать свою опорную температуру/);
materials.remove(tabular.id);

global.localStorage.setItem = () => { throw new Error('quota exceeded'); };
assert.throws(() => materials.save({
  name: 'Test',
  coefficient: -10,
  unit: 'ppm/°C',
  source: 'Test source',
  status: 'user'
}), /Не удалось сохранить.*quota exceeded/);

require('./temperature-data.test.js');

console.log('Temperature material library CRUD, validation and storage errors: PASS');
