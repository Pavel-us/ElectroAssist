'use strict';
// Stage A duplicate removal keeps old identifiers working through aliases and
// migrates saved favorites/journal entries without changing their format.
const assert = require('node:assert/strict');
const { T } = require('../src/core2.js');
const A = require('../src/tool-aliases.js');

const expected = {
  ma: 'signal_scaling_diagnostics',
  analogscale: 'signal_scaling_diagnostics',
  loop420_budget: 'loop_voltage_budget',
  errsum: 'kip_channel_error',
  cable_zrx: 'cableparams',
  distributed_drop: 'distributed',
  conduit_fill: 'conduitfill',
  neutral_harmonics: 'neutral',
  cable_adiabatic: 'cablethermal',
  motor_reverse: 'motor_current_power',
  capcode: 'cap_marking'
};
assert.deepEqual({ ...A.ALIASES }, expected, 'alias map matches the approved removal list');
for (const [oldId, newId] of Object.entries(expected)) {
  assert.equal(A.resolveId(oldId), newId, `${oldId} resolves to ${newId}`);
  assert.equal(A.isAlias(oldId), true);
  assert.ok(T.some(t => t.id === newId), `${newId} exists in the registry`);
  assert.equal(T.some(t => t.id === oldId), false, `${oldId} is removed from the registry`);
  assert.ok(A.resolve(oldId, T), `${oldId} opens a registered tool`);
  assert.ok(A.searchTerms(oldId).length > 0, `${oldId} keeps searchable legacy terms`);
  assert.ok(A.searchTerms(newId).includes(A.searchTerms(oldId)), `${newId} search includes legacy terms from ${oldId}`);
}
assert.equal(A.resolveId('quick'), 'quick', 'non-alias identifiers are unchanged');
assert.equal(A.isAlias('quick'), false);
assert.equal(A.resolve('missing', T), null);

assert.deepEqual(A.migrateFavorites(['ma', 'quick', 'ma', 'cable_zrx']), ['signal_scaling_diagnostics', 'quick', 'cableparams'], 'favorites migrate and deduplicate');
assert.deepEqual(A.migrateFavorites(null), []);

const journal = A.migrateJournal([
  { id: 'ma', t: '2026-11-10', result: 'old' },
  { id: 'quick', t: '2026-11-10' },
  null
]);
assert.equal(journal[0].id, 'signal_scaling_diagnostics');
assert.equal(journal[0].legacyId, 'ma', 'journal keeps the original identifier for traceability');
assert.equal(journal[0].result, 'old', 'other journal fields are preserved');
assert.equal(journal[1].id, 'quick');
assert.equal(journal[1].legacyId, undefined);
assert.equal(journal[2], null);

const store = new Map([
  ['fav', JSON.stringify(['ma', 'quick'])],
  ['jr', JSON.stringify([{ id: 'cable_adiabatic', note: 'saved' }])]
]);
const storage = {
  getItem: key => (store.has(key) ? store.get(key) : null),
  setItem: (key, value) => store.set(key, String(value))
};
const migrated = A.migrateStorage(storage);
assert.equal(migrated.changed, true, 'legacy storage is rewritten only when it changes');
assert.deepEqual(migrated.favorites, ['signal_scaling_diagnostics', 'quick']);
assert.deepEqual(JSON.parse(store.get('fav')), ['signal_scaling_diagnostics', 'quick']);
assert.deepEqual(JSON.parse(store.get('jr')), [{ id: 'cablethermal', note: 'saved', legacyId: 'cable_adiabatic' }]);
assert.equal(A.migrateStorage(storage).changed, false, 'second migration is idempotent');

console.log('Tool aliases and saved-data migration: 11 removed duplicates, favorites/journal preserved — PASS');
