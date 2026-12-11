const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const records = require('../src/temperature-data.js');

const storage = new Map();
global.localStorage = {
  getItem(key) { return storage.has(key) ? storage.get(key) : null; },
  setItem(key, value) { storage.set(key, String(value)); },
  removeItem(key) { storage.delete(key); }
};

assert.deepEqual(records.list(), []);
const saved = records.save('experiment', { name: 'Copper TCR test', points: [{ temperature: 20, resistance: 0.1 }] });
assert.match(saved.id, /^tr-/);
assert.deepEqual(records.get(saved.id), saved);
assert.equal(records.list('experiment').length, 1);
assert.throws(() => records.save('unknown', {}), /Неподдерживаемый/);
assert.throws(() => records.save('experiment', []), /объектом JSON/);
assert.throws(() => records.save('experiment', {}, 'missing-id'), /больше не существует/);

const updated = records.save('experiment', { name: 'Updated test' }, saved.id);
assert.equal(updated.id, saved.id);
assert.equal(updated.createdAt, saved.createdAt);
assert.equal(records.get(saved.id).data.name, 'Updated test');
assert.throws(() => records.remove('missing-id'), /больше не существует/);

const backup = records.exportData();
storage.clear();
assert.deepEqual(records.importData(backup), { added: 1, skipped: 0 });
assert.deepEqual(records.importData(backup), { added: 0, skipped: 1 });
assert.equal(records.get(saved.id).data.name, 'Updated test');

const conflictingBackup = JSON.parse(JSON.stringify(backup));
conflictingBackup.records[0].data.name = 'Conflicting update';
assert.throws(() => records.importData(conflictingBackup), /конфликтует с существующей записью/);
assert.equal(records.get(saved.id).data.name, 'Updated test');
assert.throws(() => records.importData({
  ...backup,
  records: [backup.records[0], backup.records[0]]
}), /некорректную или повторяющуюся запись/);
assert.throws(() => records.importData({ schema: 'wrong', schemaVersion: 1, records: [] }), /Неподдерживаемый/);

records.remove(saved.id);
assert.deepEqual(records.list(), []);
storage.set('ea_temperature_data_v1', '{');
assert.throws(() => records.list(), /некорректный JSON/);
storage.set('ea_temperature_data_v1', JSON.stringify({
  schema: 'wrong', schemaVersion: 1, records: []
}));
assert.throws(() => records.list(), /неподдерживаемый формат/);
storage.clear();

global.localStorage.setItem = () => { throw new Error('quota exceeded'); };
assert.throws(() => records.save('protocol', { object: 'Motor' }), /Не удалось сохранить.*quota exceeded/);

const src = path.join(__dirname, '../src');
const ui = fs.readFileSync(path.join(src, 'ui.js'), 'utf8');
const wiki = fs.readFileSync(path.join(src, 'wiki.js'), 'utf8');
const pueView = fs.readFileSync(path.join(src, 'pue-reference-view.js'), 'utf8');
assert.match(ui, /function openTool\(/, 'calculator navigation must use a non-native global name');
assert.match(ui, /const popup=window\.open\(/, 'saved protocol export must call the browser window API');
for (const source of [ui, wiki, pueView]) {
  assert.doesNotMatch(source, /\bfunction\s+open\s*\(/, 'application scripts must not replace the browser window.open API');
}

console.log('Temperature experiment storage, import/export and failure handling: PASS');
