'use strict';
/* Stage 2B regression: ID-aware search, section/subsection/tag filters and UI wiring. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { T } = require('../src/core2.js');
const structure = require('../src/catalog-structure.js');
const tags = require('../src/tool-tags.js');
const search = require('../src/catalog-search.js');

const byId = id => T.find(tool => tool.id === id);
const ids = (list) => list.map(tool => tool.id).sort();

assert.equal(search.matches(byId('cable_sizing_full'), 'cable_sizing_full'), true, 'search finds an exact calculator ID');
assert.equal(search.matches(byId('cable_sizing_full'), 'cable sizing'), true, 'multi-word query is matched token by token');
assert.equal(search.matches(byId('cable_sizing_full'), 'CABLE_SIZING'), true, 'search is case-insensitive');
assert.equal(search.matches(byId('quick'), 'быстрый расчёт'), true, 'search finds the calculator description');
assert.equal(search.matches(byId('quick'), 'sil'), true, 'search finds the stable section key');
assert.equal(search.matches(byId('quick'), structure.sectionTitle('sil')), true, 'search finds the displayed section title');
assert.equal(search.matches(byId('quick'), 'Мощность и энергия'), true, 'search finds an approved tag label');

assert.match(search.textFor(byId('spd_check')), /spd_check/, 'search text contains the ID');
assert.match(search.textFor(byId('spd_check')), /молниезащита/, 'search text contains tag labels');
assert.match(search.textFor(byId('spd_check')), /электрическая защита и безопасность/, 'search text contains the section title');

const lightning = T.filter(tool => search.matches(tool, 'lightning'));
assert.ok(lightning.some(tool => tool.id === 'spd_check'), 'tag ID lightning finds the SPD check');
assert.ok(lightning.some(tool => tool.id === 'spd_select'), 'tag ID lightning finds the SPD selector');

const protection = T.filter(tool => search.matches(tool, '', { section: 'prot' }));
assert.equal(protection.length, 21, 'section filter returns all 21 protection tools');
assert.ok(protection.every(tool => tool.s === 'prot'), 'section filter never leaks another section');

const subsection = T.filter(tool => search.matches(tool, '', { section: 'mot', subsection: 'Пуск, пускатели и коммутация' }));
assert.ok(subsection.some(tool => tool.id === 'start'), 'subsection filter finds start in its approved subsection');
assert.ok(subsection.every(tool => structure.subsectionOf(tool.id) === 'Пуск, пускатели и коммутация'), 'subsection filter is exact');
assert.ok(!subsection.some(tool => tool.id === 'vfd'), 'subsection filter excludes a different motor subsection');

assert.equal(search.matches(byId('mov'), '', { tags: ['selection', 'protection'] }), true, 'tag filter uses AND semantics');
assert.equal(search.matches(byId('mov'), '', { tags: ['selection', 'drive'] }), false, 'tool without every selected tag is excluded');
assert.equal(search.matches(byId('vfd'), 'электропривод', { section: 'mot', tags: ['drive'] }), true, 'query and filters combine');
assert.equal(search.matches(byId('vfd'), 'электропривод', { section: 'cab' }), false, 'section filter wins over a text match');

const byTag = T.filter(tool => search.matches(tool, '', { tags: ['cable'] }));
assert.ok(byTag.length >= 20, 'cable tag selects a broad but controlled group');
assert.ok(byTag.every(tool => tags.hasTag(tool.id, 'cable')), 'cable tag results all carry the tag');

for (const tag of tags.TAGS) {
  assert.ok(T.some(tool => search.matches(tool, tag.id)), `tag ${tag.id} is searchable`);
  assert.ok(T.some(tool => search.matches(tool, tag.label)), `tag label ${tag.label} is searchable`);
}

const ui = fs.readFileSync(path.join(__dirname, '..', 'src', 'ui.js'), 'utf8');
const html = fs.readFileSync(path.join(__dirname, '..', 'src', 'index.html'), 'utf8');
const wiki = fs.readFileSync(path.join(__dirname, '..', 'src', 'wiki.js'), 'utf8');
assert.ok(ui.includes('function catalogFilterBar(q)'), 'catalog exposes a filter panel');
assert.ok(ui.includes('data-filter="section"') && ui.includes('data-filter="subsection"'), 'section and subsection selects are rendered');
assert.ok(ui.includes('data-filter-tag="${tag.id}"'), 'all controlled tags are rendered as filter chips');
assert.ok(ui.includes('window.EACatalogSearch') && ui.includes('S.matches(t,q,catalogFilters)'), 'calculator list uses the shared search model');
assert.match(html, /<script src="catalog-search\.js"[^>]*><\/script>/);
assert.match(html, /<script src="catalog-relations\.js"[^>]*><\/script>/, 'search and relation modules are loaded offline');
assert.ok(ui.includes('catalogTagSummary(t.id)') && ui.includes('toolTagsBlock(t)'), 'tags are visible on cards and in the calculator panel');
assert.ok(wiki.includes('window.EACatalogRelations') && wiki.includes('window.EACatalogSearch'), 'Wiki uses curated relations and ID/tag search');

console.log('Catalog search and filters: ID, description, section, subsection, 32 tags, UI wiring and Wiki integration PASS');
