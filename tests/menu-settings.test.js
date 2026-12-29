'use strict';
/* Настройки меню: полное дерево разделов, скрытие инструментов/подразделов/
 * разделов, сохранение выбора, контекст скрытого инструмента и тема. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const structure = require('../src/catalog-structure.js');
const { T } = require('../src/core2.js');

const store = new Map();
global.localStorage = {
  getItem: key => store.has(key) ? store.get(key) : null,
  setItem: (key, value) => store.set(key, String(value)),
  removeItem: key => store.delete(key)
};
global.EACatalogStructure = structure;
global.T = T;
global.document = { documentElement: { dataset: {} } };
global.matchMedia = () => ({ matches: false });

const M = require('../src/menu-settings.js');

/* 1. По умолчанию видно всё; скрытие инструмента делает подраздел и раздел частичными. */
assert.equal(M.hiddenCount(), 0, 'nothing is hidden by default');
assert.equal(M.isVisible('quick'), true, 'tool is visible by default');
const silInitial = M.sectionState('sil');
assert.equal(silInitial.total, structure.counts().sil, 'section total matches structure');
assert.equal(silInitial.checked, true, 'section is checked when all tools are visible');
assert.equal(silInitial.indeterminate, false, 'section is not indeterminate initially');

M.setToolHidden('quick', true);
assert.equal(M.isVisible('quick'), false, 'tool can be hidden');
assert.equal(M.hiddenCount(), 1, 'hidden counter counts tools');
const silAfter = M.sectionState('sil');
assert.equal(silAfter.visible, silInitial.total - 1, 'section visible count decreases');
assert.equal(silAfter.indeterminate, true, 'partially hidden section is indeterminate');
assert.equal(silAfter.checked, false, 'partially hidden section is not fully checked');
const quickSub = M.subsectionState('sil', structure.subsectionOf('quick'));
assert.equal(quickSub.total, 2, 'quick and power live in one subsection');
assert.equal(quickSub.visible, 1, 'subsection visible count reflects hidden tool');
assert.equal(quickSub.indeterminate, true, 'partially hidden subsection is indeterminate');
assert.deepEqual(JSON.parse(store.get(M.STORAGE_KEY)), ['quick'], 'hidden IDs are persisted');

M.reload();
assert.equal(M.isVisible('quick'), false, 'hidden state is restored from storage');

/* 2. Скрытие раздела, показ одного инструмента и контекст для чекбокса на месте. */
const motIds = structure.idsForSection('mot');
M.setSectionHidden('mot', true);
assert.ok(motIds.every(id => !M.isVisible(id)), 'hiding a section hides all its tools');
assert.equal(M.sectionState('mot').hidden, true, 'hidden section reports zero visible tools');
assert.equal(M.sectionState('mot').checked, false, 'hidden section is unchecked');

M.setToolHidden('cap1', false);
assert.equal(M.isVisible('cap1'), true, 'one tool can be shown again');
assert.equal(M.sectionState('mot').hidden, false, 'section becomes partially visible');
assert.equal(M.sectionState('mot').indeterminate, true, 'section stays indeterminate');
const motorSub = structure.subsectionOf('motor');
assert.equal(M.hiddenContext('motor').level, 'tool', 'partially hidden subsection reports tool-level context');

for (const id of structure.subsectionIds('mot', motorSub)) M.setToolHidden(id, true);
assert.equal(M.hiddenContext('motor').level, 'section', 'all tools hidden in section reports section context');
const vfdSub = structure.subsectionOf('vfd');
const vfdSubName = vfdSub;
M.setToolHidden('vfd', false);
assert.equal(M.isVisible('vfd'), true, 'vfd can be shown in another subsection');
const ctxSub = M.hiddenContext('motor');
assert.equal(ctxSub.level, 'subsection', 'all tools hidden in one subsection reports subsection context');
assert.equal(ctxSub.title, motorSub, 'subsection context names the subsection');
assert.ok(structure.subsectionIds('mot', vfdSubName).includes('vfd'), 'vfd belongs to its subsection');
M.setSubsectionHidden('mot', motorSub, false);
assert.equal(M.hiddenContext('motor'), null, 'showing subsection makes its tools visible');
M.showAll();
assert.equal(M.hiddenCount(), 0, 'show all clears hidden tools');
assert.equal(M.sectionState('mot').checked, true, 'section is fully checked after show all');

/* 3. Дерево содержит все 12 разделов и диагностику, итог — 249 инструментов. */
const tree = M.tree();
assert.equal(tree.length, 13, 'tree includes 12 calculation sections and diagnostics');
assert.equal(tree.reduce((sum, sec) => sum + sec.total, 0), 265, 'tree covers 260 calculations and 5 diagnostics');
assert.ok(tree.some(sec => sec.key === 'faults'), 'diagnostics section is present in the tree');
assert.ok(tree.every(sec => sec.subsections.every(sub => sub.tools.length === sub.total)), 'subsection tools match counts');

M.setSectionHidden('sil', true);
const silTree = M.tree().find(sec => sec.key === 'sil');
assert.equal(silTree.hidden, true, 'tree reflects hidden section');
assert.equal(silTree.subsections.every(sub => sub.hidden), true, 'tree reflects hidden subsections');
M.showAll();

/* 4. Тема: системная/светлая/тёмная, сохранение и сброс к системной. */
const root = document.documentElement;
assert.equal(M.getTheme(), 'system', 'theme defaults to system');
assert.equal(M.applyTheme('dark'), 'dark');
assert.equal(root.dataset.theme, 'dark', 'dark theme sets data-theme');
assert.equal(store.get(M.THEME_KEY), 'dark', 'theme choice is persisted');
assert.equal(M.getTheme(), 'dark');
assert.equal(M.applyTheme('light'), 'light');
assert.equal(root.dataset.theme, 'light', 'light theme sets data-theme');
assert.equal(M.getTheme(), 'light');
assert.equal(M.applyTheme('system'), 'system');
assert.equal('theme' in root.dataset, false, 'system theme removes data-theme so CSS media query controls it');
assert.equal(store.has(M.THEME_KEY), false, 'system theme removes stored override');
assert.equal(M.normalizeTheme('unknown'), 'system', 'invalid theme falls back to system');
assert.equal(M.resolveTheme('dark'), 'dark', 'resolveTheme respects explicit dark');
assert.equal(M.resolveTheme('light'), 'light', 'resolveTheme respects explicit light');

/* 4b. Панель фильтров скрывается отдельной настройкой и возвращается «Показать все». */
assert.equal(M.filtersHidden(), false, 'filter panel is visible by default');
assert.equal(M.setFiltersHidden(true), true);
assert.equal(M.filtersHidden(), true, 'filter panel can be hidden');
assert.equal(store.get(M.FILTERS_KEY), '1', 'filter panel state is persisted');
M.setFiltersHidden(false);
assert.equal(M.filtersHidden(), false, 'filter panel can be shown again');
assert.equal(store.has(M.FILTERS_KEY), false, 'visible filter panel clears stored flag');
M.setFiltersHidden(true);
M.showAll();
assert.equal(M.filtersHidden(), false, 'show all restores the filter panel');
assert.deepEqual(M.restoreInfo(), { tools: 0, filters: true }, 'show all remembers the hidden filter panel');
assert.equal(M.restoreAll(), true);
assert.equal(M.filtersHidden(), true, 'restore returns the hidden filter panel');
assert.equal(M.restoreInfo(), null, 'restore clears the backup');
M.setFiltersHidden(false);

/* 4c. «Показать все» обратимо: можно вернуть прежнюю настройку меню. */
M.setToolHidden('quick', true);
M.setFiltersHidden(true);
M.showAll();
assert.equal(M.hiddenCount(), 0, 'show all temporarily shows every tool');
assert.equal(M.filtersHidden(), false, 'show all temporarily shows filters');
assert.deepEqual(M.restoreInfo(), { tools: 1, filters: true }, 'show all stores the previous configuration');
M.reload();
assert.deepEqual(M.restoreInfo(), { tools: 1, filters: true }, 'backup survives reload');
assert.equal(M.restoreAll(), true, 'restore returns the previous configuration');
assert.equal(M.isVisible('quick'), false, 'restore brings hidden tools back');
assert.equal(M.filtersHidden(), true, 'restore brings hidden filters back');
assert.equal(M.restoreInfo(), null, 'restore consumes the backup');
M.showAll();
assert.ok(M.restoreInfo(), 'second show all creates a new backup');
M.setToolHidden('power', true);
assert.equal(M.restoreInfo(), null, 'explicit menu change clears stale backup');
M.showAll();
M.setToolHidden('quick', false);
assert.equal(M.hiddenCount(), 0, 'cleanup leaves no hidden tools');
assert.equal(M.filtersHidden(), false, 'cleanup leaves filters visible');
assert.equal(M.restoreInfo(), null, 'cleanup leaves no backup');

/* 4d. Кнопки шапки настраиваются отдельно; справка и настройки не скрываются. */
assert.equal(M.headerButtons().length, 8, 'header settings cover eight optional buttons');
assert.ok(M.headerButtons().every(item => item.visible), 'all optional header buttons are visible by default');
assert.equal(M.isHeaderButtonVisible('jl'), true);
assert.equal(M.setHeaderButtonHidden('jl', true), true);
assert.equal(M.isHeaderButtonVisible('jl'), false, 'journal button can be hidden');
assert.equal(store.get(M.HEADER_KEY), JSON.stringify(['jl']), 'hidden header button is persisted');
assert.equal(M.hiddenHeaderCount(), 1);
assert.equal(M.setHeaderButtonHidden('ab', true), false, 'about/help button is mandatory');
assert.equal(M.setHeaderButtonHidden('settings', true), false, 'settings button is mandatory');
assert.equal(M.isHeaderButtonVisible('ab'), true);
assert.equal(M.isHeaderButtonVisible('settings'), true);
M.setHeaderButtonHidden('norm', true);
assert.deepEqual(M.headerButtons().filter(item => !item.visible).map(item => item.id), ['jl', 'norm']);
M.showAllHeaderButtons();
assert.equal(M.hiddenHeaderCount(), 0, 'show all header buttons restores visibility');
assert.equal(store.has(M.HEADER_KEY), false, 'empty header setting removes storage key');
store.set(M.HEADER_KEY, JSON.stringify(['jl', 'unknown', 42]));
assert.equal(M.hiddenHeaderCount(), 1, 'unknown header button IDs are ignored');
M.showAllHeaderButtons();

/* 5. Повреждённое хранилище и неизвестные ID не ломают настройки. */
store.set(M.STORAGE_KEY, '{bad json');
M.reload();
assert.equal(M.hiddenCount(), 0, 'corrupt storage is ignored');
store.set(M.STORAGE_KEY, JSON.stringify(['quick', 'removed_tool', 42]));
M.reload();
assert.deepEqual(M.getHiddenIds(), ['quick'], 'unknown and non-string IDs are dropped');
M.showAll();

/* 6. Разметка и проводка интерфейса: шестерёнка, диалог, дерево и поиск скрытого. */
const src = path.join(__dirname, '..', 'src');
const html = fs.readFileSync(path.join(src, 'index.html'), 'utf8');
const ui = fs.readFileSync(path.join(src, 'ui.js'), 'utf8');
assert.match(html, /<button id="settings"[^>]*>⚙<\/button>/, 'gear button is in the header');
assert.ok(!html.includes('id="th"'), 'old separate theme toggle is removed from header');
assert.ok(html.includes('<script src="menu-settings.js" defer></script>'), 'menu settings module is loaded');
assert.match(ui, /function openMenuSettings\(\)/, 'settings dialog opener exists');
assert.match(ui, /function menuTreeHtml\(/, 'tree renderer exists');
assert.match(ui, /data-menu-kind="section"/, 'tree has section level');
assert.match(ui, /data-menu-kind="subsection"/, 'tree has subsection level');
assert.match(ui, /data-menu-kind="tool"/, 'tree has tool level');
assert.match(ui, /data-menu-kind="filters"/, 'desktop settings tree has a filter panel toggle');
assert.ok(ui.includes('Панель над списком: раздел, подраздел, теги.') && ui.includes('mobileFilters'), 'filter panel toggle is hidden only in the mobile layout');
assert.match(ui, /menuSettings\(\)\.filtersHidden\(\)/, 'catalog filter bar respects the hide setting');
assert.match(ui, /data-header-button=/ , 'settings dialog renders header button checkboxes');
assert.match(ui, /headerButtonsAll/, 'settings dialog offers showing all header buttons');
assert.match(ui, /function refreshHeaderVisibility\(\)/, 'header visibility is applied from settings');
assert.ok(M.headerButtons().some(item => item.id === 'sch' && item.label === 'Схемы'), 'schemes header button is configurable');
assert.match(ui, /isHeaderButtonVisible\('lib'\)/, 'library button also respects header hide setting');
assert.match(ui, /refreshHeaderVisibility\(\);/, 'header visibility is applied at startup');
assert.ok(html.includes('#hpanel button[hidden]{display:none!important}'), 'hidden header buttons do not render');
assert.match(ui, /data-menu-show-kind=/, 'hidden tool page offers a show-in-menu checkbox');
assert.match(ui, /Показывать раздел «/, 'hidden section checkbox names the section');
assert.match(ui, /menu-hidden-badge/, 'hidden search results are marked');
assert.match(ui, /data-menu-action="restore-menu"/, 'sidebar offers returning to the previous hidden menu');
assert.match(ui, /menuRestoreAll/, 'settings dialog offers returning to the previous hidden menu');
assert.match(ui, /menuFooterHtml\(\)/, 'contextual footer restores hidden tools');
assert.ok(!ui.includes('⚙ Настроить меню'), 'menu settings are not duplicated under sections');
assert.match(ui, /EAMenuSettings[\s\S]*applyTheme|applyTheme\(menuSettings\(\)\.getTheme\(\)\)/, 'stored theme is applied at startup');

console.log('Настройки меню: полное дерево, скрытые разделы, поиск, чекбокс на месте и тема — PASS');
