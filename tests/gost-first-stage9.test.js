'use strict';
/* Этап 9: ГОСТ-first — машиночитаемая таблица соответствий standardsDocs.
 * Проверяем покрытие всех standardsDocs, реальные алиасы, отсутствие ложных
 * алиасов по разным редакциям и подтверждённые ГОСТ-аналоги IEC/ISO. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const registry = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/normative/registry.json'), 'utf8'));
const map = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/normative/standards-map.json'), 'utf8'));
const schemaPath = path.join(ROOT, 'data/normative/schema/standards-map.schema.json');
const entries = map.entries || {};

assert.ok(fs.existsSync(schemaPath), 'standards-map.schema.json exists');
assert.equal(map.schemaVersion, 1, 'standards map schemaVersion');

/* Build validates the map against its schema and cross-references. */
execFileSync(process.execPath, [path.join(ROOT, 'scripts/normative/build.js'), '--check'], { stdio: 'pipe' });

/* All registry standardsDocs are covered exactly once. */
const referencedDocs = new Set();
for (const tool of Object.values(registry.tools || {})) {
  for (const doc of tool.standardsDocs || []) referencedDocs.add(doc);
}
assert.equal(referencedDocs.size, 97, 'unique standardsDocs count');
assert.deepEqual(Object.keys(entries).sort(), [...referencedDocs].sort(), 'standards map covers all standardsDocs');

const byResolution = resolution => Object.keys(entries).filter(doc => entries[doc].resolution === resolution).sort();
assert.equal(byResolution('exact-card').length, 12, 'exact-card count');
assert.equal(byResolution('alias').length, 19, 'alias count');
assert.equal(byResolution('missing-card').length, 66, 'missing-card count');

const cardsDir = path.join(ROOT, 'data/normative/standards');
const cardIds = fs.readdirSync(cardsDir).filter(name => fs.existsSync(path.join(cardsDir, name, 'standard.json')));
assert.equal(cardIds.length, 53, 'standard cards count');

/* Real aliases: same document and matching base edition, target card exists. */
const expectedAliases = {
  'gost-32144-2013': 'gost-32144',
  'gost-iec-60034-1-2024': 'gost-iec-60034-1',
  'gost-iec-60947-2-2021': 'gost-iec-60947-2',
  'gost-iec-60947-4-1-2021': 'gost-iec-60947-4-1',
  'gost-iec-61643-12-2022': 'gost-iec-61643',
  'gost-iec-61643-22-2022': 'gost-iec-61643',
  'gost-r-50571-4-44-2019': 'gost-r-50571-4-44',
  'gost-r-50571-5-54-2024': 'gost-r-50571-5-54',
  'gost-r-59789-2021': 'gost-r-59789',
  'gost-r-mek-60949-2009': 'gost-r-iec-60949',
  'gost-r-mek-62305-4-2016': 'gost-r-iec-62305-4',
  'iec-60034-2-2-2010': 'iec-60034-2-2',
  'iec-60364-4-43-2008': 'iec-60364-4-43',
  'iec-60364-5-52-2009': 'iec-60364-5-52',
  'iec-60364-5-54-2011': 'iec-60364-5-54',
  'iec-60751-2022-de': 'iec-60751',
  'iec-60853-1-1985': 'iec-60853-1',
  'iec-60853-2-1989': 'iec-60853-2',
  'iec-60909-0-2016': 'iec-60909-0'
};
assert.deepEqual(byResolution('alias'), Object.keys(expectedAliases).sort(), 'alias list');
for (const [doc, card] of Object.entries(expectedAliases)) {
  assert.equal(entries[doc].card, card, `${doc} alias target`);
  assert.ok(cardIds.includes(card), `${doc} alias target card ${card} exists`);
  assert.ok(entries[doc].note && entries[doc].note.trim().length > 0, `${doc} alias has note`);
}

/* Different editions are not aliases and do not get a GOST analog. */
for (const doc of ['iec-60947-2-2016', 'iec-60947-4-1-2012']) {
  assert.equal(entries[doc].resolution, 'missing-card', `${doc} is not an alias`);
  assert.equal(entries[doc].card, null, `${doc} has no alias card`);
  assert.equal(entries[doc].gostAnalog, null, `${doc} has no confirmed GOST analog`);
}
for (const doc of ['iec-60364-5-54-2011', 'iec-61800-3-2017', 'iec-61000-4-30-2021',
  'iec-60051-1-2016', 'iso-5167-6-2019']) {
  assert.equal(entries[doc].gostAnalog, null, `${doc} has no confirmed analog for its edition`);
}

/* Confirmed IEC/ISO -> GOST analogs with edition and relation. */
const expectedAnalogs = {
  'iec-60034-1': ['gost-iec-60034-1-2024', 'IDT', 'gost-iec-60034-1'],
  'iec-60034-2-2-2010': ['gost-iec-60034-2-2', 'unspecified', 'gost-iec-60034-2-2'],
  'iec-60364-4-43-2008': ['gost-r-50571-4-43-2012', 'IDT', null],
  'iec-60364-4-44-2015': ['gost-r-50571-4-44-2019', 'MOD', 'gost-r-50571-4-44'],
  'iec-60364-5-52-2009': ['gost-r-50571-5-52-2011', 'IDT', null],
  'iec-62305-3-2010': ['gost-r-59789-2021', 'MOD', 'gost-r-59789'],
  'iso-5167-1-2003': ['gost-8-586-1-2005', 'unspecified', null]
};
const analogDocs = Object.keys(entries).filter(doc => entries[doc].gostAnalog).sort();
assert.deepEqual(analogDocs, Object.keys(expectedAnalogs).sort(), 'GOST analog list');
for (const [doc, [id, relation, card]] of Object.entries(expectedAnalogs)) {
  const entry = entries[doc];
  const analog = entry.gostAnalog;
  assert.ok(['iec', 'iso'].includes(entry.kind), `${doc} is IEC/ISO`);
  assert.equal(analog.id, id, `${doc} analog id`);
  assert.equal(analog.relation, relation, `${doc} analog relation`);
  assert.equal(analog.card, card, `${doc} analog card`);
  assert.ok(analog.designation.trim().length > 0, `${doc} analog designation`);
  assert.ok(analog.edition.trim().length > 0, `${doc} analog edition`);
  assert.ok(analog.evidence.trim().length > 0, `${doc} analog evidence`);
  assert.ok(entries[id], `${doc} analog id is a standardsDocs entry`);
  assert.equal(entries[id].card, analog.card, `${doc} analog card matches map entry`);
  if (card !== null) assert.ok(cardIds.includes(card), `${doc} analog card exists`);
}
assert.equal(entries['iec-60364-4-44-2015'].gostAnalog.relation, 'MOD', '4-44 relation is MOD');
assert.equal(entries['iec-62305-3-2010'].gostAnalog.relation, 'MOD', '62305-3 relation is MOD');

/* Designations and kinds corrected for stage 9. */
assert.equal(entries['so-153-34-21-122-2003'].designation, 'СО 153-34.21.122-2003', 'SO designation');
assert.equal(entries['gost-r-50571-4-43-2012'].designation, 'ГОСТ Р 50571.4.43-2012/МЭК 60364-4-43:2008', 'GOST 4.43 designation');
assert.equal(entries['en-12464-1-2021'].kind, 'en', 'EN kind');
assert.equal(entries['en-50341-2-18-2016'].kind, 'en', 'EN 50341 kind');
assert.equal(entries['dstu-iso-iec-11801-1-2018'].kind, 'dstu', 'DSTU kind');

/* Backlog report uses the map: aliases reduce positions without a card. */
execFileSync(process.execPath, [path.join(ROOT, 'scripts/normative-backlog.js')], { stdio: 'pipe' });
const report = JSON.parse(fs.readFileSync(path.join(ROOT, '.local-reports/normative-backlog.json'), 'utf8'));
assert.equal(report.counts.referencedStandardsDocs, 97);
assert.equal(report.counts.standardsDocsExactCard, 12);
assert.equal(report.counts.standardsDocsAliases, 19);
assert.equal(report.counts.standardsDocsMissingCard, 66);
assert.equal(report.counts.standardsDocsWithoutExactCard, 66);
assert.equal(report.counts.standardsDocsWithGostAnalog, 7);
assert.equal(report.counts.standardsDocsMissingCardWithGostAnalog, 3);
assert.equal(report.counts.standardsDocsResolvedCards, 29);
assert.equal(report.docsWithoutExactCard.length, 66);
for (const doc of Object.keys(expectedAliases)) assert.ok(!report.docsWithoutExactCard.includes(doc), `${doc} alias excluded from missing-card list`);
assert.equal(report.gostAnalogs.length, 7, 'report lists 7 confirmed GOST analogs');
const md = fs.readFileSync(path.join(ROOT, '.local-reports/normative-backlog.md'), 'utf8');
assert.ok(md.includes('## ГОСТ-first: подтверждённые аналоги IEC/ISO'), 'markdown has GOST-first analog section');
assert.ok(md.includes('алиасы: 19') && md.includes('без карточки: 66'), 'markdown shows stage 9 counts');

console.log('ГОСТ-first этап 9: 97 standardsDocs (12 exact-card, 19 alias, 66 missing-card), 7 ГОСТ-аналогов — PASS');
